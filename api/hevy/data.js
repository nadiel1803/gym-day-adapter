import { fetchAllPages, handleError, hevyFetch, isConfigured, json, missingEnv } from '../_lib.js';

function inferEquipment(title = '', template = {}) {
  const category = String(template.equipment_category || template.equipment || '').toLowerCase();
  const text = `${title} ${category}`.toLowerCase();
  if (/smith machine|leg press|hack squat|pec deck|chest press machine|shoulder press machine|lat pulldown machine|seated row machine|leg extension|leg curl|calf raise machine|machine/.test(text)) return 'machine';
  if (/cable|rope pushdown|rope extension|face pull|lat pulldown|straight arm pulldown/.test(text)) return 'cable';
  if (/dumbbell|kettlebell/.test(text)) return 'dumbbell';
  if (/barbell|ez[- ]?bar|trap bar|deadlift|back squat|front squat|bench press \(barbell\)|overhead press \(barbell\)|barbell row|barbell curl/.test(text)) return 'barbell';
  if (/resistance band|band /.test(text) || category === 'band') return 'band';
  if (/pull[- ]?up|chin[- ]?up|muscle[- ]?up/.test(text)) return 'pullup';
  if (/bench dip|bench-supported|chest-supported/.test(text)) return 'bench';
  if (category === 'none' || category === 'bodyweight' || /push[- ]?up|bodyweight|dip|plank|dead bug|burpee|mountain climber|glute bridge|bodyweight squat|reverse lunge/.test(text)) return 'bodyweight';
  return 'machine';
}
function muscleLabel(value) {
  return String(value || 'other').replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
function setSummary(sets = []) {
  const first = sets.find((set) => set.type !== 'warmup') || sets[0] || {};
  if (first.rep_range?.start && first.rep_range?.end) return `${first.rep_range.start}–${first.rep_range.end}`;
  if (first.reps) return String(first.reps);
  if (first.duration_seconds) return `${first.duration_seconds}s`;
  if (first.distance_meters) return `${first.distance_meters}m`;
  return '—';
}
function estimateMinutes(exercises = []) {
  const seconds = exercises.reduce((sum, exercise) => {
    const sets = exercise.sets?.length || 0;
    const rest = Number(exercise.rest_seconds || 90);
    return sum + sets * (45 + rest) + 60;
  }, 0);
  return Math.max(5, Math.round(seconds / 60));
}
function cleanSet(set = {}) {
  const out = {
    type: ['warmup', 'normal', 'failure', 'dropset'].includes(set.type) ? set.type : 'normal',
    weight_kg: Number.isFinite(set.weight_kg) ? set.weight_kg : null,
    reps: Number.isFinite(set.reps) ? set.reps : null,
    distance_meters: Number.isFinite(set.distance_meters) ? set.distance_meters : null,
    duration_seconds: Number.isFinite(set.duration_seconds) ? set.duration_seconds : null,
    custom_metric: Number.isFinite(set.custom_metric) ? set.custom_metric : null,
  };
  if (set.rep_range?.start && set.rep_range?.end) out.rep_range = { start: set.rep_range.start, end: set.rep_range.end };
  return out;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  if (!isConfigured()) return json(res, 503, { error: `Server setup required: add ${missingEnv().join(' and ')} in Vercel.`, missingEnv: missingEnv() });
  try {
    const [profile, routinesResult, templatesResult, workoutsResult] = await Promise.all([
      hevyFetch(req, res, '/user/info').catch(() => null),
      fetchAllPages(req, res, '/routines', 'routines', 10, 10),
      fetchAllPages(req, res, '/exercise_templates', 'exercise_templates', 100, 20),
      fetchAllPages(req, res, '/workouts', 'workouts', 10, 3),
    ]);
    const templates = templatesResult.items.map((template) => ({
      id: template.id,
      title: template.title,
      muscle: muscleLabel(template.primary_muscle_group),
      muscleKey: template.primary_muscle_group || 'other',
      secondary: template.secondary_muscle_groups || [],
      equipment: inferEquipment(template.title, template),
      type: template.type || template.exercise_type || null,
      isCustom: Boolean(template.is_custom),
    }));
    const byId = new Map(templates.map((template) => [template.id, template]));
    const history = {};
    for (const workout of workoutsResult.items) {
      const date = workout.start_time || workout.created_at || workout.updated_at || null;
      for (const exercise of workout.exercises || []) {
        const id = exercise.exercise_template_id;
        if (!id) continue;
        history[id] ||= { count: 0, lastAt: null };
        history[id].count += 1;
        if (date && (!history[id].lastAt || date > history[id].lastAt)) history[id].lastAt = date;
      }
    }
    const routines = routinesResult.items.map((routine) => {
      const exercises = (routine.exercises || []).map((exercise, index) => {
        const template = byId.get(exercise.exercise_template_id) || {};
        const title = exercise.title || template.title || 'Exercise';
        const sets = (exercise.sets || []).map(cleanSet);
        const alternatives = templates
          .filter((candidate) => candidate.id !== exercise.exercise_template_id
            && candidate.muscleKey === (template.muscleKey || 'other')
            && candidate.muscleKey !== 'other')
          .sort((a, b) => (history[b.id]?.count || 0) - (history[a.id]?.count || 0) || a.title.localeCompare(b.title))
          .slice(0, 8)
          .map((candidate) => ({ id: candidate.id, name: candidate.title, equipment: candidate.equipment, muscle: candidate.muscle, muscleKey: candidate.muscleKey, secondary: candidate.secondary, historyCount: history[candidate.id]?.count || 0, historyLastAt: history[candidate.id]?.lastAt || null }));
        return {
          templateId: exercise.exercise_template_id,
          name: title,
          muscle: template.muscle || 'Other',
          muscleKey: template.muscleKey || 'other',
          secondary: template.secondary || [],
          equipment: template.equipment || inferEquipment(title),
          sets: Math.max(1, sets.length),
          reps: setSummary(sets),
          minutes: Math.max(2, Math.round((sets.length * (45 + Number(exercise.rest_seconds || 90)) + 60) / 60)),
          priority: Math.max(35, 100 - index * 7 + (history[exercise.exercise_template_id] ? 3 : 0)),
          alternatives,
          payloadSets: sets.length ? sets : [{ type: 'normal', weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null, custom_metric: null }],
          restSeconds: Number.isFinite(Number(exercise.rest_seconds)) ? Number(exercise.rest_seconds) : null,
          notes: exercise.notes || null,
          supersetId: exercise.superset_id ?? exercise.supersets_id ?? null,
          history: history[exercise.exercise_template_id] || null,
        };
      });
      return {
        id: routine.id,
        name: routine.title || 'Untitled routine',
        focus: [...new Set(exercises.map((exercise) => exercise.muscle))].slice(0, 3).join(' · ') || 'Hevy routine',
        minutes: estimateMinutes(routine.exercises || []),
        folderId: routine.folder_id ?? null,
        exercises,
      };
    });
    return json(res, 200, {
      profile: profile?.data || profile || null,
      routines,
      templatesCount: templates.length,
      recentWorkouts: workoutsResult.items.length,
      recentWorkoutList: workoutsResult.items.map((workout) => {
        const start = workout.start_time || workout.created_at || null;
        const end = workout.end_time || null;
        const durationMinutes = start && end ? Math.max(1, Math.round((new Date(end) - new Date(start)) / 60000)) : null;
        const exercises = workout.exercises || [];
        const sets = exercises.reduce((sum, exercise) => sum + (exercise.sets?.length || 0), 0);
        const volumeKg = exercises.reduce((sum, exercise) => sum + (exercise.sets || []).reduce((setSum, set) => setSum + ((set.weight_kg || 0) * (set.reps || 0)), 0), 0);
        return {
          id: workout.id,
          title: workout.title || 'Workout',
          startTime: start,
          durationMinutes,
          exerciseCount: exercises.length,
          setCount: sets,
          volumeKg: Math.round(volumeKg),
          exercises: exercises.slice(0, 4).map((exercise) => exercise.title).filter(Boolean),
        };
      }),
      truncated: routinesResult.truncated || templatesResult.truncated,
    });
  } catch (error) {
    return handleError(res, error, 'Could not load your Hevy data.');
  }
}

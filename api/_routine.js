function numberOrNull(value) {
  return Number.isFinite(value) ? value : null;
}
export function cleanSet(set = {}) {
  const out = {
    type: ['warmup', 'normal', 'failure', 'dropset'].includes(set.type) ? set.type : 'normal',
    weight_kg: numberOrNull(set.weight_kg),
    reps: numberOrNull(set.reps),
    distance_meters: numberOrNull(set.distance_meters),
    duration_seconds: numberOrNull(set.duration_seconds),
    custom_metric: numberOrNull(set.custom_metric),
  };
  const start = Number(set.rep_range?.start);
  const end = Number(set.rep_range?.end);
  if (Number.isFinite(start) && Number.isFinite(end) && start > 0 && end >= start) out.rep_range = { start, end };
  return out;
}
export function cleanExercise(exercise = {}) {
  if (!exercise.exercise_template_id || typeof exercise.exercise_template_id !== 'string') return null;
  const sets = Array.isArray(exercise.sets) ? exercise.sets.slice(0, 20).map(cleanSet) : [];
  if (!sets.length) return null;
  return {
    exercise_template_id: exercise.exercise_template_id.slice(0, 100),
    superset_id: Number.isInteger(exercise.superset_id) ? exercise.superset_id : null,
    rest_seconds: Number.isInteger(exercise.rest_seconds) ? Math.min(1800, Math.max(0, exercise.rest_seconds)) : null,
    notes: typeof exercise.notes === 'string' ? exercise.notes.slice(0, 1000) : null,
    sets,
  };
}
export function buildRoutinePayload(body = {}) {
  const title = String(body.title || '').trim().slice(0, 120);
  const rawExercises = Array.isArray(body.exercises) ? body.exercises.slice(0, 50) : [];
  const exercises = rawExercises.map(cleanExercise).filter(Boolean);
  if (!title) return { error: 'Give the adapted routine a name.', code: 'missing_title', status: 400 };
  if (!rawExercises.length) return { error: 'The adapted routine has no valid exercises to save.', code: 'no_exercises', status: 400 };
  if (exercises.length !== rawExercises.length) return { error: 'One or more exercises could not be saved because their Hevy exercise reference or sets are missing. Review the plan and try again.', code: 'invalid_exercise', status: 400 };
  if (body.confirmed !== true) return { error: 'Review and confirm before creating the routine.', code: 'not_confirmed', status: 400 };
  return {
    payload: {
      routine: {
        title,
        folder_id: Number.isInteger(body.folder_id) ? body.folder_id : null,
        notes: 'Created with Gym-Day Adapter. Original routine unchanged.',
        exercises,
      },
    },
  };
}
export function classifyCreateError(error) {
  const status = Number(error?.status || 500);
  const raw = `${error?.message || ''} ${JSON.stringify(error?.details || {})}`.toLowerCase();
  const routineLimit = /routine.{0,40}(limit|maximum|max|quota)|(?:limit|maximum|max|quota).{0,40}routine|too many routines|free plan.{0,60}routine|upgrade.{0,60}routine|reached.{0,40}(limit|maximum)/.test(raw);
  if (routineLimit) {
    return {
      status: 409,
      code: 'routine_limit',
      error: 'Hevy did not create the routine because your account appears to have reached its routine limit. Your adapted plan is still here and your original routine is untouched. To save it, delete an unused routine in Hevy or upgrade your Hevy plan, then try again.',
      action: 'Delete an unused routine in Hevy or upgrade, then retry.',
    };
  }
  if (status === 429) return { status: 429, code: 'rate_limit', error: 'Hevy is rate-limiting routine creation right now. Wait a few minutes and try again; your adapted plan is still here.', action: 'Wait and retry.' };
  if (status === 401 || status === 403) return { status, code: 'auth', error: 'Your Hevy session could not create routines. Reconnect Hevy and try again; your adapted plan is still here.', action: 'Reconnect Hevy.' };
  if (status === 400 || status === 422) return { status: 422, code: 'hevy_validation', error: 'Hevy rejected part of this adapted routine. Review the exercises and sets, then try again. Nothing was created and your original routine is untouched.', action: 'Review and retry.' };
  return { status: status >= 400 && status < 600 ? status : 502, code: 'hevy_error', error: 'Hevy could not create the adapted routine. Nothing was created and your original routine is untouched. Please try again.', action: 'Retry.' };
}

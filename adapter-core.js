(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GymDayAdapterCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const EQUIPMENT = {
    barbell: 'Barbell', dumbbell: 'Dumbbells', cable: 'Cable station', machine: 'Machines',
    bench: 'Bench', bodyweight: 'Bodyweight', band: 'Resistance bands', pullup: 'Pull-up bar'
  };

  function inferEquipment(title = '', category = '') {
    const cat = String(category || '').toLowerCase().trim();
    const text = `${title} ${cat}`.toLowerCase();
    if (/smith machine|leg press|hack squat|pec deck|chest press machine|shoulder press machine|lat pulldown machine|seated row machine|leg extension|leg curl|calf raise machine|machine/.test(text)) return 'machine';
    if (/cable|rope pushdown|rope extension|face pull|lat pulldown|straight arm pulldown/.test(text)) return 'cable';
    if (/dumbbell|kettlebell/.test(text)) return 'dumbbell';
    if (/barbell|ez[- ]?bar|trap bar|deadlift|back squat|front squat|bench press \(barbell\)|overhead press \(barbell\)|barbell row|barbell curl/.test(text)) return 'barbell';
    if (/resistance band|band /.test(text) || cat === 'band') return 'band';
    if (/pull[- ]?up|chin[- ]?up|muscle[- ]?up/.test(text)) return 'pullup';
    if (/bench dip|bench-supported|chest-supported/.test(text)) return 'bench';
    if (cat === 'none' || cat === 'bodyweight' || /push[- ]?up|bodyweight|dip|plank|dead bug|burpee|mountain climber|glute bridge|bodyweight squat|reverse lunge|walking lunge \(bodyweight\)/.test(text)) return 'bodyweight';
    if (/squat|deadlift|press|row|curl|raise|extension|fly|lunge/.test(text)) return 'machine';
    return 'machine';
  }

  function movementPattern(name = '') {
    const n = String(name).toLowerCase();
    if (/deadlift|romanian|hip hinge|good morning|hip thrust|glute bridge/.test(n)) return 'hinge';
    if (/squat|leg press|hack/.test(n)) return 'squat';
    if (/lunge|split squat|step[- ]?up/.test(n)) return 'single-leg';
    if (/bench press|chest press|push[- ]?up|dip/.test(n)) return 'horizontal-push';
    if (/shoulder press|overhead press|pike push/.test(n)) return 'vertical-push';
    if (/pull[- ]?up|chin[- ]?up|lat pulldown|pulldown/.test(n)) return 'vertical-pull';
    if (/row|face pull/.test(n)) return 'horizontal-pull';
    if (/fly|pec deck|crossover/.test(n)) return 'fly';
    if (/lateral raise/.test(n)) return 'lateral-raise';
    if (/curl/.test(n)) return 'elbow-flexion';
    if (/pushdown|triceps extension|overhead extension|kickback/.test(n)) return 'elbow-extension';
    if (/leg curl|nordic/.test(n)) return 'knee-flexion';
    if (/leg extension/.test(n)) return 'knee-extension';
    if (/calf/.test(n)) return 'calf';
    if (/crunch|plank|dead bug|leg raise/.test(n)) return 'core';
    return 'general';
  }

  const COMPOUND = /squat|deadlift|bench press|overhead press|shoulder press|pull[- ]?up|chin[- ]?up|lat pulldown|barbell row|dumbbell row|seated.*row|leg press|hip thrust|push[- ]?up|dip|lunge|split squat/;
  const FINISHER = /crunch|plank|dead bug|calf|face pull|lateral raise|fly|pushdown|overhead.*extension|curl|leg extension|leg curl/;

  function isCompound(exercise) {
    if (typeof exercise.compound === 'boolean') return exercise.compound;
    return COMPOUND.test(String(exercise.name || '').toLowerCase());
  }
  function historyScore(exercise, now = Date.now()) {
    const h = exercise.history || {};
    const count = Number(h.count || exercise.historyCount || 0);
    let recency = 0;
    const last = h.lastAt || exercise.historyLastAt;
    if (last) {
      const days = (now - new Date(last).getTime()) / 86400000;
      if (Number.isFinite(days)) recency = days <= 7 ? 6 : days <= 21 ? 4 : days <= 45 ? 2 : 0;
    }
    return Math.min(14, count * 2 + recency);
  }
  function scoreExercise(exercise, index, routine, now = Date.now()) {
    const muscle = String(exercise.muscle || 'Other').toLowerCase();
    const unique = routine.exercises.filter(e => String(e.muscle || 'Other').toLowerCase() === muscle).length === 1;
    const compound = isCompound(exercise);
    const base = Number.isFinite(exercise.priority) ? exercise.priority : 100 - index * 7;
    let score = base + (compound ? 16 : 0) + (unique ? 12 : 0) + historyScore(exercise, now) - index * 1.5;
    if (!compound && FINISHER.test(String(exercise.name || '').toLowerCase())) score -= 10;
    score = Math.max(5, Math.min(130, Math.round(score)));
    const protectedExercise = compound || score >= 96 || (unique && index < 3);
    const reasons = [];
    if (compound) reasons.push('compound movement');
    if (unique) reasons.push(`only ${muscle} exercise`);
    if (historyScore(exercise, now) >= 6) reasons.push('trained recently');
    if (index < 2) reasons.push('early in your routine');
    return { score, protected: protectedExercise, unique, compound, scoreReasons: reasons };
  }

  function allowedEquipment(location) {
    if (location === 'home' || location === 'travel') return new Set(['dumbbell', 'bodyweight', 'band']);
    return new Set(Object.keys(EQUIPMENT));
  }
  function equipmentAvailable(equipment, context) {
    return allowedEquipment(context.location).has(equipment) && !context.unavailable.includes(equipment);
  }
  function unavailableReason(equipment, context) {
    if (!allowedEquipment(context.location).has(equipment)) {
      return `${EQUIPMENT[equipment] || equipment} is not available ${context.location === 'travel' ? 'while travelling' : 'at home'}`;
    }
    return `${EQUIPMENT[equipment] || equipment} marked unavailable`;
  }
  function equipmentPreference(equipment, context) {
    if (context.location === 'travel' || context.location === 'home') {
      return { bodyweight: 14, band: 11, dumbbell: 9 }[equipment] || 0;
    }
    return { dumbbell: 8, machine: 7, cable: 6, barbell: 5, bodyweight: 4, band: 3, bench: 2, pullup: 5 }[equipment] || 0;
  }
  function rankAlternatives(exercise, context, usedNames = new Set()) {
    const pattern = movementPattern(exercise.name);
    const secondary = new Set((exercise.secondary || []).map(String));
    return [...(exercise.alternatives || [])]
      .filter(a => equipmentAvailable(a.equipment, context))
      .map(a => {
        let rank = equipmentPreference(a.equipment, context);
        if (movementPattern(a.name) === pattern) rank += 34;
        if (a.muscle && String(a.muscle).toLowerCase() === String(exercise.muscle).toLowerCase()) rank += 22;
        if (a.muscleKey && exercise.muscleKey && a.muscleKey === exercise.muscleKey) rank += 22;
        rank += Math.min(12, Number(a.historyCount || a.history?.count || 0) * 2);
        rank += (a.secondary || []).filter(s => secondary.has(String(s))).length * 3;
        if (usedNames.has(String(a.name).toLowerCase())) rank -= 60;
        if (isCompound({ name: a.name }) === isCompound(exercise)) rank += 6;
        return { ...a, rank };
      })
      .sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));
  }

  function estimate(items) {
    return items.filter(i => i.status !== 'remove')
      .reduce((sum, i) => sum + i.minutes * (i.currentSets / Math.max(1, i.sets)), 0);
  }

  function adaptRoutine(routine, rawContext = {}, now = Date.now()) {
    const context = {
      time: Number(rawContext.time || 45),
      energy: rawContext.energy || 'normal',
      location: rawContext.location || 'gym',
      unavailable: [...(rawContext.unavailable || [])]
    };
    const usedNames = new Set();
    let items = routine.exercises.map((exercise, index) => {
      const scored = scoreExercise(exercise, index, routine, now);
      const item = {
        ...exercise, index, ...scored,
        currentName: exercise.name, currentEquipment: exercise.equipment,
        currentTemplateId: exercise.templateId || null, currentSets: exercise.sets,
        status: 'keep', manual: false,
        reason: scored.protected
          ? `Kept and protected: ${scored.scoreReasons.join(', ') || 'high priority'} (priority ${scored.score}).`
          : `Kept: fits today’s context (priority ${scored.score}).`
      };
      if (!equipmentAvailable(exercise.equipment, context)) {
        const replacement = rankAlternatives(exercise, context, usedNames)[0];
        if (replacement) {
          item.currentName = replacement.name;
          item.currentEquipment = replacement.equipment;
          item.currentTemplateId = replacement.id || null;
          item.status = 'replace';
          item.replacementRank = replacement.rank;
          item.reason = `Replaced: ${unavailableReason(exercise.equipment, context).toLowerCase()}; same primary muscle (${String(exercise.muscle).toLowerCase()}), similar movement pattern${replacement.historyCount ? ', and you have trained it recently' : ''}.`;
        } else {
          item.status = 'remove'; item.currentSets = 0;
          item.reason = `Removed: ${unavailableReason(exercise.equipment, context).toLowerCase()} and no sensible same-muscle replacement is available.`;
        }
      }
      if (item.status !== 'remove') usedNames.add(String(item.currentName).toLowerCase());
      item.rankedAlternatives = rankAlternatives(exercise, context, new Set());
      return item;
    });

    if (context.energy === 'low') {
      items.forEach(item => {
        if (item.status !== 'remove' && !item.protected && item.score < 82 && item.currentSets > 2) {
          item.currentSets -= 1;
          if (item.status === 'keep') item.status = 'reduce';
          item.reason += ' Reduced by 1 set for low energy; protected movements keep their sets.';
        }
      });
    }

    let guard = 0;
    const vulnerability = (a, b) => (a.protected - b.protected) || (a.score - b.score) || (b.index - a.index);
    while (estimate(items) > context.time && guard++ < 120) {
      // 1) trim accessory sets, 2) remove accessories, 3) trim protected, 4) last-resort removal.
      let candidate = items.filter(i => i.status !== 'remove' && !i.protected && i.currentSets > 2).sort(vulnerability)[0];
      let action = 'reduce';
      if (!candidate) {
        candidate = items.filter(i => i.status !== 'remove' && !i.protected).sort(vulnerability)[0];
        action = 'remove';
      }
      if (!candidate) {
        candidate = items.filter(i => i.status !== 'remove' && i.currentSets > 2).sort(vulnerability)[0];
        action = 'reduce-protected';
      }
      if (!candidate) {
        const active = items.filter(i => i.status !== 'remove');
        if (active.length <= 1) break;
        candidate = active.filter(i => !i.unique).sort(vulnerability)[0] || active.sort(vulnerability)[0];
        action = 'remove-last';
      }
      if (!candidate) break;
      if (action.startsWith('reduce')) {
        candidate.currentSets -= 1;
        if (candidate.status === 'keep') candidate.status = 'reduce';
        candidate.reason += action === 'reduce-protected'
          ? ` Trimmed only after accessories to fit ${context.time} minutes.`
          : ` Reduced before protected movements to fit ${context.time} minutes.`;
      } else {
        candidate.status = 'remove'; candidate.currentSets = 0;
        candidate.reason = action === 'remove-last'
          ? `Removed as a last resort to fit ${context.time} minutes; protected and unique-muscle work was preserved first.`
          : `Removed: lowest-priority accessory to fit ${context.time} minutes.`;
      }
    }

    return {
      items,
      estimatedMinutes: Math.round(estimate(items)),
      overTime: estimate(items) > context.time,
      context
    };
  }

  return { EQUIPMENT, inferEquipment, movementPattern, isCompound, scoreExercise, rankAlternatives, adaptRoutine, equipmentAvailable };
});

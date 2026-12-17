import test from 'node:test';
import assert from 'node:assert/strict';
await import('../adapter-core.js');
const core = globalThis.GymDayAdapterCore;

const ex = (name, muscle, equipment, sets, minutes, priority, alternatives = [], extra = {}) =>
  ({ name, muscle, equipment, sets, reps: '8–10', minutes, priority, alternatives, ...extra });
const alt = (name, equipment, extra = {}) => ({ name, equipment, ...extra });
const push = { name: 'Push', exercises: [
  ex('Barbell Bench Press','Chest','barbell',4,14,100,[alt('Dumbbell Bench Press','dumbbell'),alt('Push-Up','bodyweight')]),
  ex('Cable Fly','Chest','cable',3,8,62,[alt('Dumbbell Fly','dumbbell'),alt('Band Fly','band')]),
  ex('Seated Shoulder Press','Shoulders','dumbbell',3,10,84,[alt('Pike Push-Up','bodyweight')]),
  ex('Cable Lateral Raise','Side delts','cable',4,8,58,[alt('Dumbbell Lateral Raise','dumbbell'),alt('Band Lateral Raise','band')]),
  ex('Rope Pushdown','Triceps','cable',3,7,55,[alt('Band Pushdown','band')]),
]};

test('inferência de equipamento cobre nomes comuns e Smith como máquina', () => {
  assert.equal(core.inferEquipment('Smith Machine Squat'), 'machine');
  assert.equal(core.inferEquipment('Lat Pulldown (Cable)'), 'cable');
  assert.equal(core.inferEquipment('Incline Dumbbell Press'), 'dumbbell');
  assert.equal(core.inferEquipment('Push-Up', 'none'), 'bodyweight');
  assert.equal(core.inferEquipment('Pull-Up'), 'pullup');
});

test('protege composto e único músculo; acessórios cedem primeiro no tempo', () => {
  const r = core.adaptRoutine(push, { time: 30, energy: 'normal', location: 'gym', unavailable: ['cable'] });
  const bench = r.items[0];
  assert.equal(bench.protected, true);
  assert.equal(bench.currentSets, 4, 'bench não deve perder séries antes dos acessórios');
  assert.ok(r.estimatedMinutes <= 32);
  assert.ok(r.items.some(i => i.status === 'remove' || i.status === 'reduce'));
  assert.match(bench.reason, /protected/i);
});

test('substituição mesmo músculo, padrão semelhante e sem duplicar', () => {
  const routine = { exercises: [
    ex('Cable Fly','Chest','cable',3,8,62,[alt('Push-Up','bodyweight'),alt('Dumbbell Fly','dumbbell')]),
    ex('Push-Up','Chest','bodyweight',3,8,70,[]),
  ]};
  const r = core.adaptRoutine(routine, { time: 60, energy: 'normal', location: 'gym', unavailable: ['cable'] });
  assert.equal(r.items[0].currentName, 'Dumbbell Fly');
  assert.match(r.items[0].reason, /same primary muscle/);
});

test('viagem limita equipamentos e explica', () => {
  const r = core.adaptRoutine(push, { time: 45, energy: 'normal', location: 'travel', unavailable: [] });
  assert.ok(r.items.filter(i => i.status !== 'remove').every(i => ['dumbbell','bodyweight','band'].includes(i.currentEquipment)));
  assert.ok(r.items.some(i => /travelling|same primary muscle/.test(i.reason)));
});

test('energia baixa reduz acessório, não protegido', () => {
  const r = core.adaptRoutine(push, { time: 90, energy: 'low', location: 'gym', unavailable: [] });
  assert.equal(r.items[0].currentSets, 4);
  assert.ok(r.items.slice(1).some(i => i.currentSets < i.sets));
});

test('histórico recente aumenta prioridade e ranking de alternativa', () => {
  const now = Date.parse('2026-12-17T12:00:00Z');
  const routine = { exercises: [
    ex('Cable Row','Back','cable',3,10,70,[
      alt('Band Row','band'),
      alt('Dumbbell Row','dumbbell',{ historyCount: 5 }),
    ], { history: { count: 6, lastAt: '2026-12-15T12:00:00Z' } }),
    ex('Barbell Curl','Biceps','barbell',3,7,52,[]),
  ]};
  const scored = core.scoreExercise(routine.exercises[0], 0, routine, now);
  assert.ok(scored.score > 90);
  assert.match(scored.scoreReasons.join(' '), /recently/);
  const r = core.adaptRoutine(routine, { time: 60, energy: 'normal', location: 'gym', unavailable: ['cable'] }, now);
  assert.equal(r.items[0].currentName, 'Dumbbell Row');
});

test('sem alternativa remove com explicação; nunca esvazia a rotina', () => {
  const routine = { exercises: [ex('Leg Press','Quads','machine',3,12,90,[])] };
  const r = core.adaptRoutine(routine, { time: 20, energy: 'normal', location: 'travel', unavailable: [] });
  assert.equal(r.items[0].status, 'remove');
  assert.match(r.items[0].reason, /no sensible/);
});

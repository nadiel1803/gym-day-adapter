import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoutinePayload, classifyCreateError } from '../api/_routine.js';

const validBody = {
  confirmed: true,
  title: 'Push — Today 30 min',
  folder_id: 12,
  exercises: [{
    exercise_template_id: 'template-1', superset_id: null, rest_seconds: 90, notes: null,
    sets: [{ type: 'normal', weight_kg: 60, reps: 8, rep_range: { start: 6, end: 8 } }],
  }],
};

test('payload válido preserva estrutura esperada pelo Hevy', () => {
  const built = buildRoutinePayload(validBody);
  assert.equal(built.error, undefined);
  assert.equal(built.payload.routine.title, validBody.title);
  assert.equal(built.payload.routine.folder_id, 12);
  assert.equal(built.payload.routine.exercises[0].sets[0].rep_range.end, 8);
  assert.match(built.payload.routine.notes, /Original routine unchanged/);
});

test('payload inválido é recusado antes de chamar o Hevy', () => {
  assert.equal(buildRoutinePayload({ ...validBody, confirmed: false }).code, 'not_confirmed');
  assert.equal(buildRoutinePayload({ ...validBody, title: ' ' }).code, 'missing_title');
  assert.equal(buildRoutinePayload({ ...validBody, exercises: [] }).code, 'no_exercises');
  assert.equal(buildRoutinePayload({ ...validBody, exercises: [{ sets: [{ reps: 8 }] }] }).code, 'invalid_exercise');
});

test('mock: limite de rotinas do plano grátis vira mensagem acionável', () => {
  const mockHevyError = Object.assign(new Error('Maximum number of routines reached for free plan'), { status: 403, details: { error: 'routine_limit' } });
  const classified = classifyCreateError(mockHevyError);
  assert.equal(classified.status, 409);
  assert.equal(classified.code, 'routine_limit');
  assert.match(classified.error, /delete an unused routine/i);
  assert.match(classified.error, /upgrade/i);
  assert.match(classified.error, /original routine is untouched/i);
});

test('mock: rate limit, validação e auth têm códigos próprios', () => {
  assert.equal(classifyCreateError(Object.assign(new Error('slow down'), { status: 429 })).code, 'rate_limit');
  assert.equal(classifyCreateError(Object.assign(new Error('bad template'), { status: 422 })).code, 'hevy_validation');
  assert.equal(classifyCreateError(Object.assign(new Error('expired'), { status: 401 })).code, 'auth');
});

test('mock de fluxo: sucesso simulado não exige conta real', async () => {
  const mockCreate = async (payload) => ({ routine: { id: 'mock-id', title: payload.routine.title } });
  const built = buildRoutinePayload(validBody);
  const data = await mockCreate(built.payload);
  assert.equal(data.routine.id, 'mock-id');
});

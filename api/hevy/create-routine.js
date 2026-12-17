import { clearSessionCookie, hevyFetch, isConfigured, json, missingEnv, requireSameOrigin } from '../_lib.js';
import { buildRoutinePayload, classifyCreateError } from '../_routine.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!requireSameOrigin(req, res)) return;
  if (!isConfigured()) return json(res, 503, { error: `Server setup required: add ${missingEnv().join(' and ')} in Vercel.`, code: 'setup_required', missingEnv: missingEnv() });
  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return json(res, 400, { error: 'Invalid request body.', code: 'invalid_json' });
  }
  const built = buildRoutinePayload(body);
  if (built.error) return json(res, built.status, { error: built.error, code: built.code });
  try {
    const data = await hevyFetch(req, res, '/routines', {
      method: 'POST',
      body: JSON.stringify(built.payload),
    });
    const routine = Array.isArray(data.routine) ? data.routine[0] : data.routine;
    return json(res, 201, { ok: true, routineId: routine?.id || null, title: routine?.title || built.payload.routine.title });
  } catch (error) {
    const classified = classifyCreateError(error);
    if (classified.code === 'auth' && Number(error?.status) === 401) clearSessionCookie(res);
    return json(res, classified.status, { error: classified.error, code: classified.code, action: classified.action });
  }
}

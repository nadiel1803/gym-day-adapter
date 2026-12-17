import { SCOPES, getSession, isConfigured, json, missingEnv, publicSession } from './_lib.js';

export default function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const session = getSession(req);
  return json(res, 200, {
    configured: isConfigured(),
    missingEnv: isConfigured() ? [] : missingEnv(),
    scopes: SCOPES,
    connected: Boolean(session),
    user: publicSession(session),
  });
}

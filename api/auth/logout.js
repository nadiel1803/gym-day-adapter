import { clearSessionCookie, json, requireSameOrigin } from '../_lib.js';

export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!requireSameOrigin(req, res)) return;
  clearSessionCookie(res);
  return json(res, 200, { ok: true });
}

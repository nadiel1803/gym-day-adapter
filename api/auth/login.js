import { randomBytes } from 'node:crypto';
import { REDIRECT_URI, config, isConfigured, redirect, setStateCookie } from '../_lib.js';

export default function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  if (!isConfigured()) return redirect(res, '/?auth=setup-required#connect');
  const state = randomBytes(32).toString('base64url');
  setStateCookie(res, state);
  const url = new URL('https://hevy.com/oauth/authorize');
  url.searchParams.set('client_id', config().clientId);
  url.searchParams.set('redirect_uri', REDIRECT_URI);
  url.searchParams.set('state', state);
  return redirect(res, url.toString());
}

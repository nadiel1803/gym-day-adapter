import {
  clearStateCookie, exchangeCode, getState, isConfigured, redirect, safeEqual, setSessionCookie,
} from '../_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  clearStateCookie(res);
  if (!isConfigured()) return redirect(res, '/?auth=setup-required#connect');
  const url = new URL(req.url, 'https://gym-day-adapter.vercel.app');
  if (url.searchParams.get('error')) return redirect(res, '/?auth=denied#connect');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !safeEqual(state, getState(req))) return redirect(res, '/?auth=invalid-state#connect');
  try {
    const session = await exchangeCode(code);
    setSessionCookie(res, session);
    return redirect(res, '/?auth=connected#demo');
  } catch {
    return redirect(res, '/?auth=failed#connect');
  }
}

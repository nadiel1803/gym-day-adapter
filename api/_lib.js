import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const SCOPES = ['read-workout', 'modify-routine', 'read-exercise', 'read-profile'];
export const REDIRECT_URI = process.env.HEVY_REDIRECT_URI || 'https://gym-day-adapter.vercel.app/oauth/callback';
const SESSION_COOKIE = 'gda_session';
const STATE_COOKIE = 'gda_oauth_state';
const API_BASE = 'https://api.hevyapp.com/v1';

export function config() {
  return {
    clientId: process.env.HEVY_CLIENT_ID || '',
    clientSecret: process.env.HEVY_CLIENT_SECRET || '',
  };
}
export function isConfigured() {
  const c = config();
  return Boolean(c.clientId && c.clientSecret);
}
export function missingEnv() {
  const c = config();
  return [!c.clientId && 'HEVY_CLIENT_ID', !c.clientSecret && 'HEVY_CLIENT_SECRET'].filter(Boolean);
}

function key() {
  const secret = process.env.SESSION_SECRET || config().clientSecret;
  if (!secret) throw new Error('Server session secret is not configured');
  return createHash('sha256').update(`gym-day-adapter:${secret}`).digest();
}
export function encryptJson(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64url')).join('.');
}
export function decryptJson(value) {
  try {
    const [iv, tag, body] = String(value || '').split('.').map((part) => Buffer.from(part, 'base64url'));
    if (!iv || !tag || !body) return null;
    const decipher = createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8'));
  } catch {
    return null;
  }
}
export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}
function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function setSessionCookie(res, session) {
  appendCookie(res, cookie(SESSION_COOKIE, encryptJson(session), 60 * 60 * 24 * 30));
}
export function clearSessionCookie(res) {
  appendCookie(res, cookie(SESSION_COOKIE, '', 0));
}
export function setStateCookie(res, state) {
  appendCookie(res, cookie(STATE_COOKIE, encryptJson({ state, exp: Date.now() + 10 * 60 * 1000 }), 600));
}
export function clearStateCookie(res) {
  appendCookie(res, cookie(STATE_COOKIE, '', 0));
}
function appendCookie(res, value) {
  const existing = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', existing ? [...(Array.isArray(existing) ? existing : [existing]), value] : value);
}
export function getSession(req) {
  if (!isConfigured() && !process.env.SESSION_SECRET) return null;
  const session = decryptJson(parseCookies(req)[SESSION_COOKIE]);
  if (!session?.accessToken || !session?.refreshToken) return null;
  return session;
}
export function getState(req) {
  const value = decryptJson(parseCookies(req)[STATE_COOKIE]);
  if (!value?.state || value.exp < Date.now()) return null;
  return value.state;
}
export function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && timingSafeEqual(left, right);
}
export function json(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).json(body);
}
export function redirect(res, location) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', location);
  res.status(302).end();
}
export function requireSameOrigin(req, res) {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        json(res, 403, { error: 'Cross-origin request blocked.' });
        return false;
      }
    } catch {
      json(res, 403, { error: 'Invalid origin.' });
      return false;
    }
  }
  if (req.headers['x-gym-day-adapter'] !== '1') {
    json(res, 403, { error: 'Missing app request header.' });
    return false;
  }
  return true;
}

async function tokenRequest(params) {
  const { clientId, clientSecret } = config();
  const response = await fetch('https://hevy.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ ...params, client_id: clientId, client_secret: clientSecret }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token || !data.refresh_token) {
    const error = new Error(data.error_description || data.error || 'Hevy token request failed.');
    error.status = response.status;
    throw error;
  }
  return data;
}
export async function exchangeCode(code) {
  const data = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI });
  return sessionFromToken(data);
}
function sessionFromToken(data, previous = {}) {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Math.max(60, Number(data.expires_in || 3600) - 60) * 1000,
    userId: data.user_id || previous.userId || null,
    username: data.username || previous.username || null,
    profilePic: data.profile_pic || previous.profilePic || null,
  };
}
async function refreshSession(session) {
  const data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refreshToken });
  return sessionFromToken(data, session);
}

export async function hevyFetch(req, res, path, options = {}) {
  let session = getSession(req);
  if (!session) {
    const error = new Error('Connect your Hevy account first.');
    error.status = 401;
    throw error;
  }
  const call = (token) => fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  if (session.expiresAt <= Date.now()) {
    session = await refreshSession(session);
    setSessionCookie(res, session);
  }
  let response = await call(session.accessToken);
  if (response.status === 401) {
    session = await refreshSession(session);
    setSessionCookie(res, session);
    response = await call(session.accessToken);
  }
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
  if (!response.ok) {
    const error = new Error(data.message || data.error || `Hevy API request failed (${response.status}).`);
    error.status = response.status;
    error.details = data;
    throw error;
  }
  return data;
}

export async function fetchAllPages(req, res, path, keyName, pageSize, maxPages) {
  const items = [];
  let page = 1;
  let pageCount = 1;
  while (page <= pageCount && page <= maxPages) {
    const separator = path.includes('?') ? '&' : '?';
    const data = await hevyFetch(req, res, `${path}${separator}page=${page}&pageSize=${pageSize}`);
    const batch = Array.isArray(data[keyName]) ? data[keyName] : [];
    items.push(...batch);
    pageCount = Number(data.page_count || page);
    if (!batch.length) break;
    page += 1;
  }
  return { items, truncated: pageCount > maxPages };
}

export function publicSession(session) {
  if (!session) return null;
  return { username: session.username, profilePic: session.profilePic };
}
export function handleError(res, error, fallback = 'Something went wrong.') {
  const status = Number(error?.status || 500);
  if (status === 401) clearSessionCookie(res);
  json(res, status >= 400 && status < 600 ? status : 500, {
    error: status === 401 ? 'Your Hevy session expired. Connect again.' : (error?.message || fallback),
  });
}

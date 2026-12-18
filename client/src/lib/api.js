import { track } from './activity.js';

// Fetch wrapper for the REST API. Throws an Error that carries status, code and per-field messages.
// Every call counts towards the top progress line while it is in flight, except a background one
// ({ background: true }, such as the notification bell checking in): nobody is waiting on it.
export function api(path, options) {
  return options?.background ? request(path, options) : track(request(path, options));
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw Object.assign(new Error('Cannot reach the server. Is "npm run dev" running?'), { status: 0, fields: {} });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = new Error(data?.error?.message || `Request failed (${res.status})`);
    e.status = res.status;
    e.code = data?.error?.code;
    e.fields = data?.error?.fields ?? {};
    throw e;
  }
  return data;
}

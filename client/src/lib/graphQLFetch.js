import { track } from './activity.js';

// The textbook's graphQLFetch helper. Every query sends variables, never string concatenation.
// Every call counts towards the top progress line while it is in flight.
export function graphQLFetch(query, variables = {}) {
  return track(request(query, variables));
}

async function request(query, variables) {
  let res;
  try {
    res = await fetch('/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    throw Object.assign(new Error('Cannot reach the server. Is "npm run dev" running?'), { fields: {} });
  }
  const body = await res.json().catch(() => ({ errors: [{ message: `Server error (${res.status})` }] }));
  if (body.errors?.length) {
    const [first] = body.errors;
    const e = new Error(first.message);
    e.code = first.extensions?.code;
    e.fields = first.extensions?.fields ?? {}; // the form shows each message under its input
    throw e;
  }
  return body.data;
}

// Counts the requests in flight, so the top progress line can show that something is loading
// (a first load, a quiet refresh, a save) without every caller having to say so.
let pending = 0;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(pending));

export function subscribeActivity(fn) {
  listeners.add(fn);
  fn(pending);
  return () => listeners.delete(fn);
}

export async function track(promise) {
  pending += 1;
  emit();
  try {
    return await promise;
  } finally {
    pending -= 1;
    emit();
  }
}

// The boot splash lives in index.html so it paints before any JavaScript. The app calls this once
// it can show a real screen (auth has resolved, or rendering failed): the splash fades and is removed.
let done = false;

export function dismissSplash() {
  if (done) return;
  done = true;
  const el = document.getElementById('boot-splash');
  if (!el) return;
  el.classList.add('is-leaving');
  const remove = () => el.remove();
  el.addEventListener('transitionend', remove, { once: true });
  setTimeout(remove, 400); // reduced motion has no transition, and transitionend can be missed
}

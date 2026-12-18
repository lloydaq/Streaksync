import { useEffect, useRef, useState } from 'react';
import { subscribeActivity } from '../lib/activity.js';

/*
  A 2px green line across the top of the screen while the app talks to the server. It waits 200ms
  before showing, so quick requests never flash it. While waiting it creeps towards 90% (fast at
  first, then slower), then runs to 100% and fades when the last request finishes.
*/
const SHOW_AFTER = 200;

export default function TopLoader() {
  const [state, setState] = useState({ active: false, pct: 0, leaving: false });
  const t = useRef({ show: 0, trickle: 0, hide: 0, active: false }).current;

  useEffect(() => {
    const clear = () => {
      clearTimeout(t.show);
      clearInterval(t.trickle);
      clearTimeout(t.hide);
    };
    const unsubscribe = subscribeActivity((n) => {
      if (n > 0 && !t.active && !t.show) {
        clearTimeout(t.hide);
        t.show = setTimeout(() => {
          t.show = 0;
          t.active = true;
          setState({ active: true, pct: 8, leaving: false });
          t.trickle = setInterval(() => {
            setState((s) => ({ ...s, pct: s.pct + (90 - s.pct) * 0.12 }));
          }, 250);
        }, SHOW_AFTER);
      } else if (n === 0) {
        clearTimeout(t.show);
        t.show = 0;
        if (!t.active) return;
        t.active = false;
        clearInterval(t.trickle);
        setState((s) => ({ ...s, pct: 100, leaving: true }));
        t.hide = setTimeout(() => setState({ active: false, pct: 0, leaving: false }), 420);
      }
    });
    return () => {
      unsubscribe();
      clear();
    };
  }, [t]);

  return (
    <div
      className="top-loader"
      data-active={state.active && !state.leaving ? 'true' : 'false'}
      data-leaving={state.leaving ? 'true' : 'false'}
      aria-hidden
    >
      <span style={{ transform: `scaleX(${state.pct / 100})`, opacity: state.active ? 1 : 0 }} />
    </div>
  );
}

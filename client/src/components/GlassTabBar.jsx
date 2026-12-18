import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

/*
  The phone tab bar: a floating glass pill. A dark pill sits behind the current tab. Touch the bar
  and that pill turns into a clear glass lens that lifts out of the bar, magnifies what is under it,
  and follows the finger. Let go and it springs onto the nearest tab, and that tab opens.

  Everything that moves is driven by two springs (position, and "pressed-ness") stepped in
  requestAnimationFrame, writing transform/opacity straight to the DOM: no React render per frame.
  The tabs stay real links, so keyboard, screen readers and modifier-click "open in new tab" still work.
*/

const BAR_H = 64; // bar height, px
const INSET = 4; // gap between the resting pill and the bar's edge
const LENS_GROW_X = 1.4; // lens width relative to a tab
const LENS_OVERHANG = 7; // how far the lens pokes out above and below the bar
const MAGNIFY = 1.18; // what the lens does to the icons under it
const DRAG_SLOP = 6; // px of movement before a touch counts as a drag

// Springs as (stiffness, damping) with unit mass. Follow: stiff and critically damped, so the lens
// sticks to the finger without lag. Settle: a touch under-damped, so it lands with one soft wobble.
const FOLLOW = { k: 1400, c: 75 };
const SETTLE = { k: 640, c: 38 };
const PRESS_IN = { k: 760, c: 41 };
const PRESS_OUT = { k: 460, c: 27 };

// Where the pill was when the bar last unmounted, as a fraction of its width. A public profile page
// renders its own copy of the shell, so the bar remounts there; this lets the pill glide over
// from the old tab instead of appearing under the new one.
let lastCenter = null;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

function useReducedMotion() {
  const ref = useRef(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const set = () => (ref.current = mq.matches);
    set();
    mq.addEventListener('change', set);
    return () => mq.removeEventListener('change', set);
  }, []);
  return ref;
}

function TabFace({ icon: Icon, label, active }) {
  return (
    <>
      <Icon size={23} strokeWidth={active ? 2.3 : 1.9} aria-hidden className="glass-tab__icon" />
      <span className="glass-tab__label">{label}</span>
    </>
  );
}

export default function GlassTabBar({ items, activeIndex }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduced = useReducedMotion();

  const navRef = useRef(null);
  const surfaceRef = useRef(null);
  const blobRef = useRef(null);
  const restRef = useRef(null);
  const lensRef = useRef(null);
  const lensRowRef = useRef(null);

  // Mutable animation state, kept out of React.
  const s = useRef({
    w: 0, // bar width
    x: 0, vx: 0, tx: 0, xs: SETTLE, // centre of the blob, its velocity, target, spring
    p: 0, vp: 0, tp: 0, ps: PRESS_OUT, // 0 = resting pill, 1 = lifted lens
    vis: 1, tvis: 1, // fades the pill out on screens that are not a tab
    raf: 0, last: 0,
    pointer: null, // { id, startX, moved, rect, hover }
    suppressUntil: 0,
    placed: false,
  }).current;

  const activeRef = useRef(activeIndex);
  activeRef.current = activeIndex;

  const n = items.length;
  const tabW = () => s.w / n;
  const centerOf = (i) => tabW() * (i + 0.5);
  const indexAt = (x) => clamp(Math.floor(x / tabW()), 0, n - 1);

  const paint = useCallback(() => {
    const blob = blobRef.current;
    if (!blob || !s.w) return;
    const tw = s.w / n;
    const p = clamp(s.p, 0, 1.15);
    // Speed stretches the blob along its motion and thins it a little, like a drop of liquid.
    const speed = Math.min(Math.abs(s.vx) / 2400, 1);
    const stretch = 1 + speed * 0.28 * Math.max(p, 0.35);
    const squash = 1 - speed * 0.1 * Math.max(p, 0.35);

    const restW = tw - INSET * 2;
    const restH = BAR_H - INSET * 2;
    const lensW = tw * LENS_GROW_X;
    const lensH = BAR_H + LENS_OVERHANG * 2;
    const w = lerp(restW, lensW, p) * stretch;
    const h = lerp(restH, lensH, p) * squash;
    const left = clamp(s.x - w / 2, lerp(INSET, -6, p), s.w - lerp(INSET, -6, p) - w);
    const top = (BAR_H - h) / 2;

    blob.style.width = `${w}px`;
    blob.style.height = `${h}px`;
    blob.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    blob.dataset.lifted = p > 0.04 ? 'true' : 'false';

    const pc = clamp(p, 0, 1);
    // Opacity goes on the layers, never on the blob: an ancestor with opacity would cut the lens's
    // backdrop-filter off from the page behind it.
    restRef.current.style.opacity = String((1 - clamp(pc * 1.6, 0, 1)) * s.vis);
    lensRef.current.style.opacity = String(clamp(pc * 1.4, 0, 1) * s.vis);

    // The magnified copy of the tab row inside the lens, lined up with the real one beneath it.
    const cx = left + w / 2;
    const m = lerp(1, MAGNIFY, pc);
    const row = lensRowRef.current;
    row.style.width = `${s.w}px`;
    row.style.transformOrigin = `${cx}px ${BAR_H / 2}px`;
    row.style.transform = `translate3d(${-left}px, ${-top}px, 0) scale(${m})`;

    surfaceRef.current.style.transform = `scale(${1 + pc * 0.014})`;
  }, [n, s]);

  const step = useCallback(
    (now) => {
      const dt = Math.min((now - (s.last || now)) / 1000, 1 / 30);
      s.last = now;
      // Semi-implicit Euler in small sub-steps: stable for stiff springs at any frame rate.
      const sub = 4;
      const h = dt / sub;
      if (reduced.current) {
        s.x = s.tx; s.vx = 0; s.p = s.tp; s.vp = 0; s.vis = s.tvis;
      }
      for (let i = 0; i < sub; i++) {
        s.vx += (-s.xs.k * (s.x - s.tx) - s.xs.c * s.vx) * h;
        s.x += s.vx * h;
        s.vp += (-s.ps.k * (s.p - s.tp) - s.ps.c * s.vp) * h;
        s.p += s.vp * h;
      }
      s.vis += (s.tvis - s.vis) * Math.min(1, dt * 14);
      paint();
      const settled =
        Math.abs(s.x - s.tx) < 0.2 && Math.abs(s.vx) < 2 &&
        Math.abs(s.p - s.tp) < 0.002 && Math.abs(s.vp) < 0.02 &&
        Math.abs(s.vis - s.tvis) < 0.01;
      if (settled && !s.pointer) {
        s.x = s.tx; s.vx = 0; s.p = s.tp; s.vp = 0; s.vis = s.tvis;
        paint();
        s.raf = 0;
        return;
      }
      s.raf = requestAnimationFrame(step);
    },
    [paint, s]
  );

  const kick = useCallback(() => {
    if (reduced.current && !s.pointer) {
      // Reduced motion: jump straight to where things are going.
      s.x = s.tx; s.vx = 0; s.p = s.tp; s.vp = 0; s.vis = s.tvis;
      paint();
      return;
    }
    if (!s.raf) {
      s.last = 0;
      s.raf = requestAnimationFrame(step);
    }
  }, [paint, reduced, s, step]);

  // Measure the bar, and keep measuring (rotation, split view).
  useLayoutEffect(() => {
    const nav = navRef.current;
    const measure = () => {
      s.w = nav.clientWidth;
      const a = activeRef.current;
      const i = a >= 0 ? a : 0;
      if (!s.placed && s.w) {
        s.tx = centerOf(i);
        s.x = lastCenter != null && a >= 0 ? lastCenter * s.w : s.tx;
        s.vis = s.tvis = a >= 0 ? 1 : 0;
        s.placed = true;
        if (s.x !== s.tx) kick();
      } else if (!s.pointer) {
        s.x = s.tx = centerOf(i);
        s.vis = s.tvis = a >= 0 ? 1 : 0;
      }
      paint();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The route changed (a tap, a keyboard shortcut, the back button): glide to the new tab.
  useEffect(() => {
    if (!s.w || s.pointer) return;
    s.tvis = activeIndex >= 0 ? 1 : 0;
    if (activeIndex >= 0) {
      s.tx = centerOf(activeIndex);
      s.xs = SETTLE;
    }
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  // Cleanup must also zero the handle, or a remount (StrictMode does one in dev) never restarts the loop.
  useEffect(
    () => () => {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      lastCenter = s.w ? s.x / s.w : null;
    },
    [s]
  );

  function localX(e) {
    return clamp(e.clientX - s.pointer.rect.left, 0, s.w);
  }

  function tick() {
    // A tiny tap of haptics as the lens crosses into another tab (Android; iOS ignores it).
    try { navigator.vibrate?.(6); } catch { /* not allowed before a gesture on some browsers */ }
  }

  function onPointerDown(e) {
    // Mouse: only a plain left click. Modifier clicks go to the link (open in a new tab, etc.).
    if (s.pointer || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey))) return;
    const rect = navRef.current.getBoundingClientRect();
    s.pointer = { id: e.pointerId, startX: e.clientX, moved: false, rect, hover: -1 };
    try { navRef.current.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    const x = localX(e);
    s.pointer.hover = indexAt(x);
    // Lift the lens where the finger is, but only by a little if it lands far from the pill:
    // the lens slides over rather than teleporting.
    s.tx = x;
    s.xs = FOLLOW;
    s.tp = 1;
    s.ps = PRESS_IN;
    s.tvis = 1;
    if (activeIndex < 0) { s.x = x; s.vis = 0; }
    kick();
  }

  function onPointerMove(e) {
    const ptr = s.pointer;
    if (!ptr || e.pointerId !== ptr.id) return;
    if (!ptr.moved && Math.abs(e.clientX - ptr.startX) > DRAG_SLOP) ptr.moved = true;
    const x = localX(e);
    s.tx = x;
    const i = indexAt(x);
    if (i !== ptr.hover) {
      ptr.hover = i;
      if (ptr.moved) tick();
    }
    kick();
  }

  function finish(e, commit) {
    const ptr = s.pointer;
    if (!ptr || e.pointerId !== ptr.id) return;
    try { navRef.current.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    s.pointer = null;
    const target = commit ? indexAt(localXFrom(e, ptr)) : activeIndex;
    s.tp = 0;
    s.ps = PRESS_OUT;
    s.xs = SETTLE;
    if (target >= 0) s.tx = centerOf(target);
    else s.tvis = 0;
    kick();
    if (!commit) return;
    // We navigate here, so the click the browser is about to send must not navigate again.
    // iOS sends no click after a drag, so this is a short window, not a flag left on.
    s.suppressUntil = performance.now() + 500;
    if (target === activeIndex && pathname === items[target].to) {
      // Tapping the tab you are on takes you back to the top, as on iOS. From a page inside a tab
      // (a habit, a challenge) it goes back to that tab's own screen.
      window.scrollTo({ top: 0, behavior: reduced.current ? 'auto' : 'smooth' });
    } else {
      navigate(items[target].to);
    }
  }

  function localXFrom(e, ptr) {
    return clamp(e.clientX - ptr.rect.left, 0, s.w);
  }

  function onClickCapture(e) {
    // Pointer taps were handled in finish(). Keyboard and screen-reader activation (detail 0,
    // or no preceding pointer gesture) fall through to the link as normal.
    if (e.detail !== 0 && performance.now() < s.suppressUntil) {
      e.preventDefault();
      s.suppressUntil = 0;
    }
  }

  return (
    <nav
      ref={navRef}
      className="glass-bar lg:hidden"
      aria-label="Main"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onLostPointerCapture={(e) => s.pointer && finish(e, false)}
      onClickCapture={onClickCapture}
      onContextMenu={(e) => s.pointer?.moved && e.preventDefault()}
    >
      <div ref={surfaceRef} className="glass-bar__surface" aria-hidden />

      <div ref={blobRef} className="glass-blob" aria-hidden>
        <div ref={restRef} className="glass-blob__rest" />
        <div ref={lensRef} className="glass-blob__lens">
          <div ref={lensRowRef} className="glass-row glass-blob__row">
            {items.map((it, i) => (
              <div key={it.to} className="glass-tab" data-active={i === activeIndex}>
                <TabFace icon={it.icon} label={it.label} active={i === activeIndex} />
              </div>
            ))}
          </div>
          <div className="glass-blob__rim" />
          <div className="glass-blob__sheen" />
        </div>
      </div>

      <div className="glass-row">
        {items.map((it, i) => (
          <Link
            key={it.to}
            to={it.to}
            className="glass-tab"
            data-active={i === activeIndex}
            aria-current={i === activeIndex ? 'page' : undefined}
            draggable={false}
          >
            <TabFace icon={it.icon} label={it.label} active={i === activeIndex} />
          </Link>
        ))}
      </div>
    </nav>
  );
}

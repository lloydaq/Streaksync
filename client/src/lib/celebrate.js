// Small feedback touches. Both do nothing for people who asked for reduced motion.
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SHADES = ['#0e4429', '#006d32', '#26a641', '#39d353'];

// A burst of heatmap squares from a point on the screen, for finishing the day.
// Built with the Web Animations API and removed when done, so React never re-renders.
export function burstFrom(x, y, count = 18) {
  if (reduced()) return;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    const size = 6 + Math.random() * 6;
    Object.assign(el.style, {
      position: 'fixed', left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px`,
      borderRadius: '2px', background: SHADES[i % SHADES.length], pointerEvents: 'none', zIndex: 60,
    });
    document.body.appendChild(el);
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const dist = 50 + Math.random() * 70;
    const anim = el.animate(
      [
        { transform: 'translate(0, 0) rotate(0deg) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist + 30}px) rotate(${Math.random() * 180}deg) scale(0.6)`, opacity: 0 },
      ],
      { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    );
    anim.onfinish = () => el.remove();
  }
}

// A short buzz on phones that support it, when a habit is ticked.
export function tapFeedback() {
  if (!reduced()) navigator.vibrate?.(12);
}

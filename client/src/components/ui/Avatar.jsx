// Stateless component: props in, markup out.
// Without a GitHub picture, each person gets their initials on a dark tint of their own hue,
// taken from their login so it stays the same everywhere.
function hueFor(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export default function Avatar({ user, size = 36 }) {
  const label = user?.name || user?.login || '?';
  const initials = label.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  if (user?.avatarUrl) {
    return <img src={user.avatarUrl} alt="" width={size} height={size} className="shrink-0 rounded-full bg-surface-2" style={{ width: size, height: size }} />;
  }
  const hue = hueFor(user?.login || label);
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-full font-semibold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38), background: `hsl(${hue} var(--avatar-bg))`, color: `hsl(${hue} var(--avatar-fg))` }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

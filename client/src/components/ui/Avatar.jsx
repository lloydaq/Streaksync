// Stateless component: props in, markup out.
export default function Avatar({ user, size = 36 }) {
  const initials = (user?.name || user?.login || '?').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  if (user?.avatarUrl) {
    return <img src={user.avatarUrl} alt="" width={size} height={size} className="rounded-full border border-line" />;
  }
  return (
    <span
      className="inline-grid place-items-center rounded-full border border-line bg-heat-1 font-semibold text-heat-4"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

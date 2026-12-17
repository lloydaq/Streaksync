// An SVG ring: the dashed stroke length is the share done.
export default function ProgressRing({ done, total, size = 56 }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const share = total > 0 ? Math.min(done / total, 1) : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(share * 100)}% done today`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="6" />
      {share > 0 && <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-heat-3)" strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${share * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fill="var(--color-fg)" fontSize="13" fontWeight="600">
        {Math.round(share * 100)}%
      </text>
    </svg>
  );
}

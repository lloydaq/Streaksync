// The StreakSync mark: a flame built from heatmap squares (same drawing as public/favicon.svg).
export default function Logo({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="6 3 20 26" aria-hidden className="shrink-0">
      <rect x="13" y="4" width="6" height="6" rx="1.5" fill="#0e4429" />
      <rect x="8" y="11" width="6" height="6" rx="1.5" fill="#006d32" />
      <rect x="16" y="9" width="6" height="6" rx="1.5" fill="#26a641" />
      <rect x="7" y="19" width="6" height="6" rx="1.5" fill="#26a641" />
      <rect x="14" y="17" width="6" height="6" rx="1.5" fill="#39d353" />
      <rect x="20" y="17" width="5" height="6" rx="1.5" fill="#26a641" />
      <rect x="12" y="24" width="8" height="4" rx="1.5" fill="#39d353" />
    </svg>
  );
}

// An on/off switch: a button with role="switch", so it is announced as one and works with
// Space and Enter. The label comes from the element named by labelledBy.
export default function Switch({ checked, onChange, disabled, labelledBy, describedBy }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-labelledby={labelledBy} aria-describedby={describedBy}
      disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${checked ? 'bg-accent' : 'bg-control'}`}
    >
      <span className={`absolute left-0 top-0.5 size-5 rounded-full transition-transform ${checked ? 'translate-x-[18px] bg-on-accent' : 'translate-x-0.5 bg-fg'}`} />
    </button>
  );
}

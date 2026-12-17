// Passing data using children: <Card title="Today's habits">...any body...</Card>
export default function Card({ title, icon: Icon, action, className = '', children }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-5 ${className}`}>
      {(title || action) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {Icon && <Icon size={18} className="text-link" aria-hidden />}
            {title}
          </h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

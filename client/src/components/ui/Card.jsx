// Passing data using children: <Card title="Today's habits">...any body...</Card>
// A panel is one lightness step above the ground: no border, no shadow, no icon in the title.
export default function Card({ title, meta, action, className = '', children, as: Tag = 'section' }) {
  return (
    <Tag className={`panel ${className}`}>
      {(title || action || meta) && (
        <header className="mb-4 flex min-h-9 items-center justify-between gap-3">
          <div className="flex min-w-0 items-baseline gap-2">
            {title && <h2 className="text-base font-semibold">{title}</h2>}
            {meta && <span className="num truncate text-sm text-faint">{meta}</span>}
          </div>
          {action}
        </header>
      )}
      {children}
    </Tag>
  );
}

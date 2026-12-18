import { useState } from 'react';
import { Plus } from 'lucide-react';
import Card from './ui/Card.jsx';
import HabitRow from './HabitRow.jsx';
import HabitForm from './HabitForm.jsx';
import { EmptyState } from './ui/Feedback.jsx';

// Dynamic composition: one HabitRow per habit, built with map() and keyed by id, in the
// order you chose. "Reorder" swaps the ticks for move buttons and saves the new order.
export default function TodayHabitList({ habits, pendingId, adding, onOpenForm, onCloseForm, onToggle, onArchive, onCreated, onReorder }) {
  const [order, setOrder] = useState(null); // ids while reordering, null otherwise
  const [savingOrder, setSavingOrder] = useState(false);

  const due = habits.filter((h) => h.scheduledToday);
  const done = due.filter((h) => h.doneToday).length;
  const pct = due.length ? Math.round((done / due.length) * 100) : 0;
  const byId = new Map(habits.map((h) => [h.id, h]));
  const rows = order ? order.map((id) => byId.get(id)).filter(Boolean) : habits;

  function move(index, step) {
    const next = [...order];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setOrder(next);
  }

  async function finishReorder() {
    const changed = order.some((id, i) => id !== habits[i]?.id);
    if (!changed) return setOrder(null);
    setSavingOrder(true);
    try {
      await onReorder(order);
      setOrder(null);
    } finally {
      setSavingOrder(false);
    }
  }

  const action = habits.length > 1 && !adding && (
    order ? (
      <div className="-mr-2 flex gap-1">
        <button onClick={() => setOrder(null)} className="btn btn-ghost" disabled={savingOrder}>Cancel</button>
        <button onClick={finishReorder} className="btn btn-secondary" disabled={savingOrder}>{savingOrder ? 'Saving...' : 'Done'}</button>
      </div>
    ) : (
      <button onClick={() => setOrder(habits.map((h) => h.id))} className="btn btn-ghost -mr-3">Reorder</button>
    )
  );

  return (
    <Card title="Today's habits" meta={due.length ? `${done} of ${due.length} done` : null} action={action}>
      {due.length > 0 && (
        <div className="track -mt-1 mb-4" role="progressbar" aria-label="Habits done today" aria-valuenow={done} aria-valuemin={0} aria-valuemax={due.length}>
          <span className="transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      )}
      {habits.length === 0 && !adding ? (
        <EmptyState title="No habits yet">Add your first one with New habit.</EmptyState>
      ) : (
        <ul className="-mx-3 space-y-0.5" aria-label={order ? 'Habits, reorder with the arrow buttons' : 'Habits'}>
          {rows.map((h, i) => (
            <HabitRow
              key={h.id} habit={h} pending={pendingId === h.id} onToggle={onToggle} onArchive={onArchive}
              reordering={Boolean(order)} isFirst={i === 0} isLast={i === rows.length - 1} onMove={(step) => move(i, step)}
            />
          ))}
        </ul>
      )}
      {adding ? (
        <HabitForm onCancel={onCloseForm} onSaved={onCreated} className="mt-4 rounded-2xl bg-surface-2 p-5" />
      ) : habits.length > 0 && !order && (
        <button onClick={onOpenForm} className="-mx-3 mt-0.5 flex min-h-14 w-[calc(100%+1.5rem)] items-center gap-3 rounded-2xl px-3 text-sm text-faint transition-colors hover:bg-surface-2 hover:text-fg">
          <span className="grid size-6 place-items-center rounded-full border-[1.5px] border-dashed border-control"><Plus size={14} aria-hidden /></span>
          Add a habit
        </button>
      )}
    </Card>
  );
}

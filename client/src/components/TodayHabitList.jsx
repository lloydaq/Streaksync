import { useState } from 'react';
import { ListChecks, Plus } from 'lucide-react';
import Card from './ui/Card.jsx';
import HabitRow from './HabitRow.jsx';
import AddHabitForm from './AddHabitForm.jsx';
import { EmptyState } from './ui/Feedback.jsx';

// Dynamic composition: one HabitRow per habit, built with map() and keyed by id.
export default function TodayHabitList({ habits, pendingId, onToggle, onArchive, onCreated }) {
  const [adding, setAdding] = useState(false);
  const due = habits.filter((h) => h.scheduledToday);
  const done = due.filter((h) => h.doneToday).length;

  return (
    <Card
      title="Today's habits"
      icon={ListChecks}
      action={
        <span className="text-sm text-muted">
          {done}/{due.length} done
        </span>
      }
    >
      {habits.length === 0 ? (
        <EmptyState title="No habits yet">Add your first one below.</EmptyState>
      ) : (
        <ul className="space-y-1">
          {habits.map((h) => (
            <HabitRow key={h.id} habit={h} pending={pendingId === h.id} onToggle={onToggle} onArchive={onArchive} />
          ))}
        </ul>
      )}
      {adding ? (
        <AddHabitForm
          onCancel={() => setAdding(false)}
          onCreated={(h) => {
            setAdding(false);
            onCreated(h);
          }}
        />
      ) : (
        <button onClick={() => setAdding(true)} className="mt-4 flex items-center gap-1 text-sm text-link hover:underline">
          <Plus size={16} aria-hidden /> New habit
        </button>
      )}
    </Card>
  );
}

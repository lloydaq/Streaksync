import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { ICON_NAMES, iconFor } from '../lib/icons.js';
import { FieldError } from './ui/Feedback.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Controlled form: every input's value lives in state. The server validates again, and its
// per-field messages show under the inputs (Module 4: displaying errors).
export default function AddHabitForm({ onCreated, onCancel }) {
  const [form, setForm] = useState({ title: '', icon: 'target', kind: 'daily', days: [1, 2, 3, 4, 5] });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggleDay = (d) => set('days', form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d].sort());

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const habit = await api('/api/habits', {
        method: 'POST',
        body: {
          title: form.title,
          icon: form.icon,
          schedule: form.kind === 'daily' ? { kind: 'daily' } : { kind: 'weekdays', days: form.days },
        },
      });
      onCreated(habit);
    } catch (err) {
      setErrors({ ...err.fields, form: Object.keys(err.fields ?? {}).length ? null : err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-lg border border-line bg-bg p-4" noValidate>
      <div>
        <label htmlFor="habit-title" className="mb-1 block text-sm">Habit</label>
        <input
          id="habit-title" autoFocus value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Solve one LeetCode problem"
          aria-invalid={Boolean(errors.title)} aria-describedby="habit-title-error"
          className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-link"
        />
        <FieldError id="habit-title-error" message={errors.title} />
      </div>
      <fieldset>
        <legend className="mb-1 text-sm">Icon</legend>
        <div className="flex flex-wrap gap-1">
          {ICON_NAMES.map((name) => {
            const Icon = iconFor(name);
            return (
              <button
                type="button" key={name} onClick={() => set('icon', name)} aria-label={name} aria-pressed={form.icon === name}
                className={`grid size-8 place-items-center rounded-md border ${form.icon === name ? 'border-link text-link' : 'border-line text-muted'}`}
              >
                <Icon size={16} />
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 text-sm">How often</legend>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="radio" name="kind" checked={form.kind === 'daily'} onChange={() => set('kind', 'daily')} /> Every day</label>
          <label className="flex items-center gap-2"><input type="radio" name="kind" checked={form.kind === 'weekdays'} onChange={() => set('kind', 'weekdays')} /> Some days</label>
        </div>
        {form.kind === 'weekdays' && (
          <div className="mt-2 flex flex-wrap gap-1">
            {DAYS.map((label, d) => (
              <button
                type="button" key={label} onClick={() => toggleDay(d)} aria-pressed={form.days.includes(d)}
                className={`rounded-md border px-2 py-1 text-xs ${form.days.includes(d) ? 'border-link bg-heat-1 text-fg' : 'border-line text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <FieldError message={errors.schedule || errors['schedule.days']} />
      </fieldset>
      <FieldError message={errors.form} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-md px-3 py-2 text-sm text-muted hover:text-fg">Cancel</button>
        <button disabled={saving} className="flex items-center gap-1 rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60">
          <Plus size={16} aria-hidden /> {saving ? 'Saving...' : 'Add habit'}
        </button>
      </div>
    </form>
  );
}

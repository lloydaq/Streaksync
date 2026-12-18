import { useState } from 'react';
import { Plus, Minus, Check } from 'lucide-react';
import { api } from '../lib/api.js';
import { ICON_NAMES, iconFor } from '../lib/icons.js';
import { FieldError } from './ui/Feedback.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function initialForm(habit) {
  const s = habit?.schedule ?? { kind: 'daily', days: [] };
  return {
    title: habit?.title ?? '',
    description: habit?.description ?? '',
    icon: habit?.icon ?? 'target',
    kind: s.kind,
    days: s.kind === 'weekdays' ? s.days : [1, 2, 3, 4, 5],
    timesPerWeek: s.timesPerWeek ?? 3,
  };
}

// Controlled form: every input's value lives in state. The server validates again, and its
// per-field messages show under the inputs (Module 4: displaying errors).
// Without a habit it creates one (POST); with a habit it edits it (PATCH).
export default function HabitForm({ habit, onSaved, onCancel, lockSchedule = false, className = '' }) {
  const editing = Boolean(habit);
  const [form, setForm] = useState(() => initialForm(habit));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggleDay = (d) => set('days', form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d].sort());

  function scheduleBody() {
    if (form.kind === 'daily') return { kind: 'daily' };
    if (form.kind === 'weekly') return { kind: 'weekly', timesPerWeek: form.timesPerWeek };
    return { kind: 'weekdays', days: form.days };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const body = { title: form.title, description: form.description, icon: form.icon };
    if (!lockSchedule) body.schedule = scheduleBody();
    try {
      const saved = editing
        ? await api(`/api/habits/${habit.id}`, { method: 'PATCH', body })
        : await api('/api/habits', { method: 'POST', body });
      onSaved(saved);
    } catch (err) {
      setErrors({ ...err.fields, form: Object.keys(err.fields ?? {}).length ? null : err.message });
    } finally {
      setSaving(false);
    }
  }

  const segment = (active) =>
    `h-8 rounded-full px-4 text-sm font-medium transition-colors ${active ? 'bg-fg text-black' : 'text-muted hover:text-fg'}`;
  const kinds = [['daily', 'Every day'], ['weekdays', 'Some days'], ['weekly', 'Times a week']];

  return (
    <form onSubmit={handleSubmit} className={`space-y-5 ${className}`} noValidate aria-label={editing ? `Edit ${habit.title}` : 'New habit'}>
      <div>
        <label htmlFor="habit-title" className="label">Habit</label>
        <input
          id="habit-title" autoFocus value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Solve one LeetCode problem"
          aria-invalid={Boolean(errors.title)} aria-describedby="habit-title-error" className="field" maxLength={60}
        />
        <FieldError id="habit-title-error" message={errors.title} />
      </div>
      <div>
        <label htmlFor="habit-desc" className="label">Note <span className="font-normal text-faint">(optional)</span></label>
        <input
          id="habit-desc" value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="45 minutes"
          aria-invalid={Boolean(errors.description)} aria-describedby="habit-desc-error" className="field" maxLength={120}
        />
        <FieldError id="habit-desc-error" message={errors.description} />
      </div>
      <fieldset>
        <legend className="label">Icon</legend>
        <div className="flex flex-wrap gap-1.5">
          {ICON_NAMES.map((name) => {
            const Icon = iconFor(name);
            const on = form.icon === name;
            return (
              <button
                type="button" key={name} onClick={() => set('icon', name)} aria-label={name} aria-pressed={on}
                className={`grid size-9 place-items-center rounded-full transition-colors ${on ? 'bg-fg text-black' : 'bg-bg text-muted hover:text-fg'}`}
              >
                <Icon size={16} />
              </button>
            );
          })}
        </div>
      </fieldset>
      {lockSchedule ? (
        <p className="text-sm text-faint">This habit belongs to a challenge, so it stays daily.</p>
      ) : (
        <fieldset>
          <legend className="label">How often</legend>
          <div className="inline-flex flex-wrap rounded-full bg-bg p-1" role="radiogroup" aria-label="How often">
            {kinds.map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={form.kind === value} className={segment(form.kind === value)} onClick={() => set('kind', value)}>
                {label}
              </button>
            ))}
          </div>
          {form.kind === 'weekdays' && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {DAYS.map((label, d) => {
                const on = form.days.includes(d);
                return (
                  <button
                    type="button" key={label} onClick={() => toggleDay(d)} aria-pressed={on}
                    className={`h-8 w-12 rounded-full text-xs font-medium transition-colors ${on ? 'bg-heat-2 text-fg' : 'bg-bg text-muted hover:text-fg'}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {form.kind === 'weekly' && (
            <div className="mt-3 flex items-center gap-3">
              <button type="button" onClick={() => set('timesPerWeek', Math.max(1, form.timesPerWeek - 1))} disabled={form.timesPerWeek <= 1} className="btn btn-secondary btn-icon" aria-label="One fewer time a week">
                <Minus size={16} />
              </button>
              <p className="num min-w-32 text-center text-sm" aria-live="polite">
                <span className="text-base font-medium">{form.timesPerWeek}</span> {form.timesPerWeek === 1 ? 'time' : 'times'} a week
              </p>
              <button type="button" onClick={() => set('timesPerWeek', Math.min(6, form.timesPerWeek + 1))} disabled={form.timesPerWeek >= 6} className="btn btn-secondary btn-icon" aria-label="One more time a week">
                <Plus size={16} />
              </button>
            </div>
          )}
          <FieldError message={errors.schedule || errors['schedule.days']} />
        </fieldset>
      )}
      <FieldError message={errors.form} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn btn-ghost">Cancel</button>
        <button disabled={saving} className="btn btn-primary">
          {editing ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
          {saving ? 'Saving...' : editing ? 'Save changes' : 'Add habit'}
        </button>
      </div>
    </form>
  );
}

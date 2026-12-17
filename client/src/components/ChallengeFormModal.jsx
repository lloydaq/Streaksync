import { useState } from 'react';
import Modal from './ui/Modal.jsx';
import { FieldError } from './ui/Feedback.jsx';
import { graphQLFetch } from '../lib/graphQLFetch.js';

const ADD = `mutation challengeAdd($challenge: ChallengeInput!) {
  challengeAdd(challenge: $challenge) { id title }
}`;

// Create a challenge through GraphQL with query variables. If the server rejects it, every
// field's message comes back in error.extensions.fields and shows under that input.
export default function ChallengeFormModal({ today, onClose, onCreated }) {
  const [form, setForm] = useState({ title: '', description: '', habitTitle: '', startDate: today, durationDays: '30' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const data = await graphQLFetch(ADD, {
        challenge: {
          title: form.title,
          description: form.description || null,
          habitTitle: form.habitTitle,
          startDate: form.startDate,
          durationDays: parseInt(form.durationDays, 10) || 0,
        },
      });
      onCreated(data.challengeAdd);
    } catch (err) {
      setErrors(Object.keys(err.fields ?? {}).length ? err.fields : { form: err.message });
    } finally {
      setSaving(false);
    }
  }

  const input = 'w-full rounded-md border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-link';
  return (
    <Modal title="New challenge" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <div>
          <label htmlFor="c-title" className="mb-1 block text-sm">Title</label>
          <input id="c-title" className={input} value={form.title} onChange={set('title')} placeholder="30 Days LeetCode" autoFocus />
          <FieldError message={errors.title} />
        </div>
        <div>
          <label htmlFor="c-habit" className="mb-1 block text-sm">Daily habit everyone does</label>
          <input id="c-habit" className={input} value={form.habitTitle} onChange={set('habitTitle')} placeholder="Solve one problem" />
          <FieldError message={errors.habitTitle} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="c-start" className="mb-1 block text-sm">Starts</label>
            <input id="c-start" type="date" className={input} value={form.startDate} onChange={set('startDate')} />
            <FieldError message={errors.startDate} />
          </div>
          <div>
            <label htmlFor="c-days" className="mb-1 block text-sm">Days (7 to 100)</label>
            <input id="c-days" type="number" min="7" max="100" className={input} value={form.durationDays} onChange={set('durationDays')} />
            <FieldError message={errors.durationDays} />
          </div>
        </div>
        <div>
          <label htmlFor="c-desc" className="mb-1 block text-sm">Description (optional)</label>
          <textarea id="c-desc" rows={2} className={input} value={form.description} onChange={set('description')} />
          <FieldError message={errors.description} />
        </div>
        <FieldError message={errors.form} />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-md px-3 py-2 text-sm text-muted hover:text-fg">Cancel</button>
          <button disabled={saving} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60">
            {saving ? 'Creating...' : 'Create challenge'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

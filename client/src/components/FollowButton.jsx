import { useState } from 'react';
import { Check, UserPlus } from 'lucide-react';
import { followUser, unfollowUser } from '../lib/follow.js';
import { useToast } from '../context/ToastContext.jsx';

/*
  Follow / Following. The button flips the moment it is pressed and the request catches up;
  if the server says no, it flips back and a toast says why. "Following" reads as a quiet
  secondary button, and pressing it again unfollows (on a computer it says "Unfollow" on hover).
*/
// followLabel replaces "Follow" when not following yet, e.g. "Follow back" on a notification.
export default function FollowButton({ login, name, following, onChange, size = 'md', followLabel = 'Follow' }) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const small = size === 'sm';

  async function toggle(e) {
    if (busy) return;
    const next = !following;
    setBusy(true);
    onChange?.(next, null); // optimistic
    try {
      const res = await (next ? followUser(login) : unfollowUser(login));
      onChange?.(res.following, res.followerCount);
    } catch (err) {
      onChange?.(!next, null); // put it back
      showToast(err.message || `Could not ${next ? 'follow' : 'unfollow'} ${name || login}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  const label = `${following ? 'Unfollow' : followLabel} ${name || login}`;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={following}
      aria-label={label}
      title={label}
      className={`btn group shrink-0 ${following ? 'btn-secondary' : 'btn-primary'} ${small ? 'h-8 px-3 text-[13px]' : ''}`}
    >
      {following ? (
        <>
          <Check size={small ? 13 : 15} aria-hidden className="group-hover:hidden" />
          <span className="group-hover:hidden">Following</span>
          <span className="hidden group-hover:inline">Unfollow</span>
        </>
      ) : (
        <>
          <UserPlus size={small ? 13 : 15} aria-hidden /> {followLabel}
        </>
      )}
    </button>
  );
}

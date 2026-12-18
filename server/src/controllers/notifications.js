// Notifications: "Arjun followed you". The bell polls the unread count; the page lists them.
import * as notificationsRepo from '../repos/notifications.js';
import * as followsRepo from '../repos/follows.js';

const LIST_LIMIT = 50;

// GET /api/me/notifications   Newest first. Someone with a private profile is shown without their
// name ("Someone with a private profile"), the same rule as the follower lists, which count them as hidden.
export async function list(req, res) {
  const [rows, unread] = await Promise.all([
    notificationsRepo.list(req.user._id, LIST_LIMIT),
    notificationsRepo.countUnread(req.user._id),
  ]);
  const visible = rows.filter((n) => n.actor.publicProfile === true);
  const youFollow = await followsRepo.followedAmong(req.user._id, visible.map((n) => n.actor._id));
  res.json({
    unread,
    items: rows.map((n) => {
      const shown = n.actor.publicProfile === true;
      return {
        id: String(n._id),
        type: n.type,
        createdAt: n.createdAt.toISOString(),
        read: n.readAt !== null,
        actor: shown ? { id: String(n.actor._id), login: n.actor.login, name: n.actor.name ?? null, avatarUrl: n.actor.avatarUrl ?? null } : null,
        isFollowing: shown && youFollow.has(String(n.actor._id)),
      };
    }),
  });
}

// GET /api/me/notifications/unread-count   Cheap, for the bell's badge.
export async function unreadCount(req, res) {
  res.json({ unread: await notificationsRepo.countUnread(req.user._id) });
}

// POST /api/me/notifications/read   { upTo?: ISO time }  Marks seen everything up to upTo (default: now).
export async function markRead(req, res) {
  const upTo = req.valid.body.upTo ?? new Date();
  await notificationsRepo.markRead(req.user._id, upTo);
  res.json({ unread: await notificationsRepo.countUnread(req.user._id) });
}

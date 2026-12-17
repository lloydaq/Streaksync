// Numbers about a challenge that are worked out from dates on every read, so they are never stale.
import { randomInt } from 'node:crypto';
import { daysBetween } from '../../../shared/dates.js';

export function status(ch, today) {
  if (today < ch.startDate) return 'UPCOMING';
  if (today > ch.endDate) return 'ENDED';
  return 'ACTIVE';
}

export const daysLeft = (ch, today) => Math.max(0, daysBetween(today, ch.endDate));

// 8 characters from crypto, without look-alikes such as 0/O and 1/l/I.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeInviteCode() {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

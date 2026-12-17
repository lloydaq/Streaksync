// Module 5: buffers and streams. The MongoDB cursor is a readable stream; a Transform stream turns
// each document into a CSV line; pipeline() pushes it all into the HTTP response chunk by chunk,
// so a user with 10,000 check-ins never needs them all in memory at once.
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import * as habitsRepo from '../repos/habits.js';
import * as checkinsRepo from '../repos/checkins.js';

// A cell that starts with = + - @ could run as a formula in Excel. Prefix it with ' to make it text.
export function csvCell(value) {
  let s = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsvTransform(habitTitles) {
  let first = true;
  return new Transform({
    writableObjectMode: true, // objects in (MongoDB documents)...
    transform(doc, _enc, callback) { // ...Buffers/strings out
      let out = '';
      if (first) {
        out += 'date,habit,source,value,ticked_at\n';
        first = false;
      }
      out += [doc.date, habitTitles.get(String(doc.habitId)) ?? 'deleted habit', doc.source, doc.value ?? '', doc.createdAt?.toISOString()]
        .map(csvCell)
        .join(',') + '\n';
      callback(null, Buffer.from(out, 'utf8'));
    },
    flush(callback) {
      if (first) this.push('date,habit,source,value,ticked_at\n'); // no rows: still send the header
      callback();
    },
  });
}

// GET /api/export/checkins.csv
export async function checkinsCsv(req, res) {
  const habits = await habitsRepo.listAll(req.user._id);
  const titles = new Map(habits.map((h) => [String(h._id), h.title]));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="streaksync-checkins.csv"');
  await pipeline(checkinsRepo.cursorForUser(req.user._id).stream(), toCsvTransform(titles), res);
}

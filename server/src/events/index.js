// Module 5: callbacks and events, and the file system.
// Controllers emit 'checkin:done'; this listener appends one line to logs/activity.log.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const bus = new EventEmitter();

const logDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'logs');
export const activityLogPath = path.join(logDir, 'activity.log');

// Callback style on purpose (the syllabus topic): fs.mkdir and fs.appendFile call us back when done.
bus.on('checkin:done', ({ user, habit, date }) => {
  const line = `${new Date().toISOString()}  ${user.login} ticked "${habit.title}" for ${date}\n`;
  fs.mkdir(logDir, { recursive: true }, (mkErr) => {
    if (mkErr) return console.error('[events] could not create logs folder', mkErr.message);
    fs.appendFile(activityLogPath, line, (err) => {
      if (err) console.error('[events] could not write activity.log', err.message);
    });
  });
});

bus.on('checkin:undone', ({ user, habit, date }) => {
  const line = `${new Date().toISOString()}  ${user.login} unticked "${habit.title}" for ${date}\n`;
  fs.mkdir(logDir, { recursive: true }, () => fs.appendFile(activityLogPath, line, () => {}));
});

// Runs the two aggregation pipelines against your database and prints what they return,
// then checks two days by hand with countDocuments. Run after: npm run db:init -- --seed
//   npm run try-stats
import { MongoClient } from 'mongodb';
import { todayIn, addDays } from '../../shared/dates.js';
import { heatmapPipeline, leaderboardPipeline } from '../src/services/stats.js';

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
try {
  await client.connect();
  const db = client.db(process.env.DB_NAME || 'streaksync');
  const user = await db.collection('users').findOne({ login: process.argv[2] || 'demo' });
  if (!user) throw new Error('No demo user. Run: npm run db:init -- --seed');
  const today = todayIn(user.timezone);
  const year = Number(today.slice(0, 4));

  const grouped = await db.collection('checkins').aggregate(heatmapPipeline(user._id, year)).toArray();
  console.log(`\nHeatmap pipeline for ${user.login}, ${year}: ${grouped.length} days with check-ins`);
  console.table(grouped.slice(-7).map((g) => ({ date: g._id, completed: g.completed })));

  for (const d of [addDays(today, -1), addDays(today, -30)]) {
    if (!d.startsWith(String(year))) continue;
    const byHand = await db.collection('checkins').countDocuments({ userId: user._id, date: d });
    const fromPipeline = grouped.find((g) => g._id === d)?.completed ?? 0;
    console.log(`  check ${d}: pipeline ${fromPipeline}, countDocuments ${byHand}  ${byHand === fromPipeline ? 'OK' : 'MISMATCH'}`);
  }

  const ch = await db.collection('challenges').findOne({ 'participants.userId': user._id });
  if (ch) {
    const board = await db.collection('challenges').aggregate(leaderboardPipeline(ch._id)).toArray();
    console.log(`\nLeaderboard for "${ch.title}" (${ch.startDate} to ${ch.endDate}):`);
    console.table(board.map((r) => ({ login: r.user?.login, progressDays: r.progressDays })));
    for (const p of ch.participants) {
      const n = await db.collection('checkins').countDocuments({ habitId: p.habitId, date: { $gte: ch.startDate, $lte: ch.endDate } });
      console.log(`  check ${String(p.userId)}: countDocuments ${n}`);
    }
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}

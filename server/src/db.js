// One MongoClient for the whole process (Module 5: MongoDB Node.js driver).
// The driver keeps a pool of connections inside the client, so we create it once and share it.
import { MongoClient } from 'mongodb';
import { config } from './config.js';

let client;
let db;

export async function connect(uri = config.mongoUri, dbName = config.dbName) {
  if (db) return db;
  // serverSelectionTimeoutMS: fail in 10 s with an error instead of hanging forever
  // (a blocked IP in Atlas Network Access otherwise looks like a hang).
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();
  db = client.db(dbName);
  await db.command({ ping: 1 });
  return db;
}

export function getDb() {
  if (!db) throw new Error('Database not connected yet. Call connect() first.');
  return db;
}

export async function close() {
  if (client) await client.close();
  client = undefined;
  db = undefined;
}

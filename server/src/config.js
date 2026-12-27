// Reads every environment variable once, checks it, and exports a frozen object.
// If something required is missing, the server stops with a clear message instead of failing later.

function fail(msg) {
  console.error(`\n[config] ${msg}\n  Copy server/.env.example to server/.env and fill it in (see README).\n`);
  process.exit(1);
}

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

if (!env.MONGODB_URI && !isTest) fail('MONGODB_URI is missing.');
if (!isTest && (!env.JWT_SECRET || env.JWT_SECRET.length < 32)) fail('JWT_SECRET is missing or shorter than 32 characters.');

const githubEnabled = Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
const demoEnabled = env.ALLOW_DEMO_LOGIN === 'true';

if (!githubEnabled && !demoEnabled && !isTest) {
  fail('Neither GitHub sign-in (GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET) nor ALLOW_DEMO_LOGIN=true is set, so nobody could sign in.');
}
if (isProd && demoEnabled) console.warn('[config] WARNING: ALLOW_DEMO_LOGIN=true in production. Anyone can sign in as the demo user.');

export const config = Object.freeze({
  isProd,
  isTest,
  port: Number(env.PORT) || 3000,
  mongoUri: env.MONGODB_URI,
  dbName: env.DB_NAME || 'streaksync',
  // Optional, e.g. "1.1.1.1,8.8.8.8". For machines where Node cannot resolve the
  // mongodb+srv record with the system DNS (querySrv ECONNREFUSED).
  dnsServers: env.DNS_SERVERS ? env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean) : [],
  jwtSecret: env.JWT_SECRET || 'test-secret-test-secret-test-secret-123',
  appOrigin: env.APP_ORIGIN || 'http://localhost:5173',
  github: {
    enabled: githubEnabled,
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    callbackUrl: env.GITHUB_CALLBACK_URL || 'http://localhost:5173/api/auth/github/callback',
  },
  demoEnabled,
  defaultTimezone: 'Asia/Kolkata',
});

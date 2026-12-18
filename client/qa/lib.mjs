// Shared bits for the QA harnesses (tabbar.mjs, loading.mjs): Playwright loading, the vite
// dev/preview server, an iPhone context, pass/fail bookkeeping and the mock /api + /graphql router.
import { spawn, execFileSync, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { TZ } from './mocks.mjs';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const clientDir = path.resolve(here, '..');
export const outDir = path.join(here, 'out');
mkdirSync(outDir, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Playwright: local install if there is one, else the global one.
export async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const globalRoot = execSync('npm root -g').toString().trim();
    return createRequire(path.join(globalRoot, 'noop.js'))('playwright');
  }
}

// ---------- results ----------
export function createResults() {
  const results = [];
  const log = (tag, name, info) => console.log(`  ${tag}  ${name}${info ? `  (${info})` : ''}`);
  return {
    results,
    pass: (name, info = '') => { results.push({ ok: true, name, info }); log('PASS', name, info); },
    fail: (name, info = '') => { results.push({ ok: false, name, info }); log('FAIL', name, info); },
    warn: (name, info = '') => { results.push({ ok: true, warn: true, name, info }); log('WARN', name, info); },
  };
}

// ---------- dev server ----------
// prod: vite build into qa/<distName> + vite preview (no React StrictMode double effects).
export function createServer({ prod = false, port = 5199, distName = '.dist' } = {}) {
  let vite;
  async function start() {
    if (process.env.QA_URL) return process.env.QA_URL.replace(/\/$/, '');
    const url = `http://localhost:${port}`;
    const dist = path.join(here, distName);
    if (prod) {
      execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { cwd: clientDir, stdio: 'inherit' });
    }
    const viteArgs = prod ? ['vite', 'preview', '--outDir', dist] : ['vite'];
    // Each harness runs on its own port, so Vite's one-dev-server-per-project lock only gets in
    // the way: a suite started right after another would find the previous server still exiting.
    vite = spawn('npx', [...viteArgs, '--port', String(port), '--strictPort', '--bypass-lock'], { cwd: clientDir, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let log = '';
    vite.stdout.on('data', (d) => (log += d));
    vite.stderr.on('data', (d) => (log += d));
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      if (vite.exitCode !== null) throw new Error(`vite exited early:\n${log}`);
      try {
        const r = await fetch(url);
        if (r.ok) return url;
      } catch { /* not up yet */ }
      await sleep(300);
    }
    throw new Error(`vite did not start in 60s:\n${log}`);
  }
  function stop() {
    if (!vite || vite.exitCode !== null) return;
    try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill('SIGTERM'); }
  }
  process.on('exit', stop);
  process.on('SIGINT', () => { stop(); process.exit(130); });
  return { start, stop };
}

// ---------- browser context ----------
export function iphoneContextOptions(devices) {
  const device = devices['iPhone 15 Pro'] ?? { viewport: { width: 393, height: 659 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
  const { defaultBrowserType, ...deviceOpts } = device; // eslint-disable-line no-unused-vars
  return {
    ...deviceOpts, hasTouch: true, isMobile: true, deviceScaleFactor: 3,
    timezoneId: TZ, locale: 'en-US', colorScheme: 'dark', reducedMotion: 'no-preference',
  };
}
export function desktopContextOptions() {
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, timezoneId: TZ, locale: 'en-US', colorScheme: 'dark', reducedMotion: 'no-preference' };
}

// ---------- mocks ----------
export const isApiUrl = (url) => url.pathname.startsWith('/api/') || url.pathname === '/graphql';

// Fulfil one /api or /graphql route from the mock backend. Records unknown REST calls in `unmocked`.
export async function fulfillFromMocks(route, mocks, unmocked = []) {
  const req = route.request();
  const u = new URL(req.url());
  let body;
  try { body = req.postDataJSON(); } catch { body = undefined; }
  if (u.pathname === '/graphql') {
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mocks.graphql(body?.query ?? '', body?.variables)) });
  }
  const r = mocks.rest(req.method(), u.pathname, u.search, body);
  if (!r) {
    unmocked.push(`${req.method()} ${u.pathname}`);
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'not mocked' } }) });
  }
  if (r.status === 204) return route.fulfill({ status: 204, body: '' });
  return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body) });
}

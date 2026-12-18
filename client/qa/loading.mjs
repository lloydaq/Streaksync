#!/usr/bin/env node
// QA harness for loading states: boot splash, top progress bar, page skeletons. No backend needed:
// /api and /graphql are mocked, and each request kind can be HELD (its response parked until released)
// so every loading state can be screenshotted and checked.
//
//   node client/qa/loading.mjs            # dev server (StrictMode: effects run twice)
//   node client/qa/loading.mjs --prod     # production build + vite preview
//   node client/qa/loading.mjs --headed   (debugging)
//   node client/qa/loading.mjs --only=today,about   # run a subset of scenarios
//   QA_URL=http://localhost:5173 node client/qa/loading.mjs   # reuse a running dev server
//
// Screenshots land in client/qa/out/loading-*.png. Exit code is non-zero on any failed check or page error.
import path from 'node:path';
import { buildMocks } from './mocks.mjs';
import {
  outDir, sleep, loadPlaywright, createResults, createServer, iphoneContextOptions, desktopContextOptions,
  isApiUrl, fulfillFromMocks,
} from './lib.mjs';

const argv = process.argv.slice(2);
const args = new Set(argv);
const HEADED = args.has('--headed');
const PROD = args.has('--prod');
const ONLY = argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const PORT = 5198; // not 5199, so it can run next to tabbar.mjs

const { chromium, devices } = await loadPlaywright();
const { results, pass, fail, warn } = createResults();
const server = createServer({ prod: PROD, port: PORT, distName: '.dist-loading' });

const SKELETON = '[role="status"][aria-label^="Loading"]:not(#boot-splash)';

// ---------- request gate ----------
// Kinds: me, habits, habit, profile, badges, rest (other REST), gql:<operationName or top field>.
function classify(req) {
  const u = new URL(req.url());
  if (u.pathname === '/graphql') {
    let q = '';
    try { q = req.postDataJSON()?.query ?? ''; } catch { /* no body */ }
    const op = q.match(/^\s*(?:query|mutation)\s+(\w+)/)?.[1];
    if (op) return `gql:${/heatmap/i.test(op) ? 'heatmap' : op}`;
    if (/\babout\b/.test(q)) return 'gql:about';
    if (/\bheatmap\s*\(/.test(q)) return 'gql:heatmap';
    if (/\bchallenge\s*\(/.test(q)) return 'gql:challenge';
    if (/\bchallengeList\b/.test(q)) return 'gql:challengeList';
    return 'gql:other';
  }
  if (u.pathname === '/api/me' && req.method() === 'GET') return 'me';
  if (u.pathname === '/api/habits' && req.method() === 'GET') return 'habits';
  if (/^\/api\/habits\/[^/]+$/.test(u.pathname) && req.method() === 'GET') return 'habit';
  if (u.pathname.startsWith('/api/public/users/')) return 'profile';
  if (u.pathname === '/api/me/badges') return 'badges';
  return 'rest';
}

function createGate(mocks, unmocked) {
  const held = new Set();
  const queue = []; // { kind, route, t }
  const seen = []; // { kind, t }
  const listeners = new Set();
  const handler = async (route) => {
    const kind = classify(route.request());
    seen.push({ kind, t: Date.now() });
    if (held.has(kind)) queue.push({ kind, route, t: Date.now() });
    for (const l of listeners) l(kind);
    if (held.has(kind)) return;
    await fulfillFromMocks(route, mocks, unmocked).catch(() => {});
  };
  const flush = async (kind) => {
    const mine = queue.filter((q) => kind === '*' || q.kind === kind);
    for (const q of mine) queue.splice(queue.indexOf(q), 1);
    await Promise.all(mine.map((q) => fulfillFromMocks(q.route, mocks, unmocked).catch(() => {})));
  };
  return {
    handler,
    hold: (...kinds) => kinds.forEach((k) => held.add(k)),
    release: async (...kinds) => { for (const k of kinds) { held.delete(k); await flush(k); } },
    releaseAll: async () => { held.clear(); await flush('*'); },
    reset: () => { held.clear(); seen.length = 0; },
    seenKinds: () => [...new Set(seen.map((s) => s.kind))],
    // Resolves true once a request of this kind is parked in the queue.
    waitHeld(kind, timeout = 8000) {
      if (queue.some((q) => q.kind === kind)) return Promise.resolve(true);
      return new Promise((resolve) => {
        const timer = setTimeout(() => { listeners.delete(l); resolve(false); }, timeout);
        const l = (k) => { if (k === kind && held.has(k)) { clearTimeout(timer); listeners.delete(l); resolve(true); } };
        listeners.add(l);
      });
    },
  };
}

// In-page recorder: top-loader transitions, splash leave/removal, first app content, layout shifts.
const RECORDER = `(() => {
  const t = () => Math.round(performance.now());
  const qa = window.__qa = { loader: [], splashLeaving: null, splashGone: null, firstContent: null, shifts: [] };
  let lastActive = null, hadSplash = false;
  const check = () => {
    const tl = document.querySelector('.top-loader');
    const a = tl ? tl.getAttribute('data-active') === 'true' : null;
    if (a !== lastActive) { qa.loader.push({ t: t(), active: a }); lastActive = a; }
    const s = document.getElementById('boot-splash');
    if (s) hadSplash = true;
    if (s && s.classList.contains('is-leaving') && qa.splashLeaving == null) qa.splashLeaving = t();
    if (!s && hadSplash && qa.splashGone == null) { qa.splashGone = t(); if (qa.splashLeaving == null) qa.splashLeaving = t(); }
    if (qa.firstContent == null && document.querySelector('#root h1, #root [role="status"], #root main')) qa.firstContent = t();
  };
  new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-active', 'class'] });
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) qa.shifts.push({ t: Math.round(e.startTime), v: e.value, src: (e.sources || []).map((x) => {
      const n = x.node; const d = !n ? '?' : n.nodeType === 1 ? (n.tagName.toLowerCase() + (n.getAttribute('aria-label') ? '[' + n.getAttribute('aria-label') + ']' : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\\s+/).slice(0, 3).join('.') : '')) : '#text:' + (n.textContent || '').slice(0, 20);
      return d + ' y' + Math.round(x.previousRect.y) + '->' + Math.round(x.currentRect.y) + ' h' + Math.round(x.previousRect.height) + '->' + Math.round(x.currentRect.height);
    }) }); })
      .observe({ type: 'layout-shift', buffered: true });
  } catch {}
})();`;

// ---------- main ----------
const consoleErrors = [];
const pageErrors = [];
const unmocked = [];
let browser;

try {
  const base = await server.start();
  console.log(`server: ${base}${PROD ? ' (prod build)' : ' (dev)'}`);
  browser = await chromium.launch({ headless: !HEADED });

  const mocks = buildMocks();
  const gate = createGate(mocks, unmocked);

  async function makeContext(opts) {
    const ctx = await browser.newContext(opts);
    await ctx.addInitScript(RECORDER);
    await ctx.route(isApiUrl, gate.handler);
    return ctx;
  }
  const mobile = await makeContext(iphoneContextOptions(devices));
  const desktop = await makeContext(desktopContextOptions());

  async function newPage(ctx) {
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      // Google Fonts is not reachable from the sandbox; not an app problem.
      if (/fonts\.(googleapis|gstatic)\.com/.test(m.location()?.url ?? '') || /ERR_(TUNNEL|PROXY|NAME|INTERNET)/.test(m.text())) return;
      let where = '';
      try { where = new URL(page.url()).pathname; } catch { /* about:blank */ }
      consoleErrors.push(`[${where}] ${m.text()}`);
    });
    page.on('pageerror', (e) => pageErrors.push(e.stack || String(e)));
    return page;
  }
  const shot = (page, name, opts = {}) => page.screenshot({ path: path.join(outDir, `loading-${name}.png`), ...opts });
  const qa = (page) => page.evaluate(() => window.__qa);
  const visibleSkeletons = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)]
    .filter((e) => e.checkVisibility()).map((e) => {
      const b = e.getBoundingClientRect();
      return { label: e.getAttribute('aria-label'), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    }), SKELETON);
  const h1Box = (page) => page.evaluate(() => {
    const h = [...document.querySelectorAll('#root h1')].find((e) => e.checkVisibility());
    if (!h) return null;
    const b = h.getBoundingClientRect();
    return { y: Math.round(b.y + scrollY), x: Math.round(b.x), text: h.textContent.trim().slice(0, 40) };
  });
  const splashGone = (page, timeout = 6000) => page.locator('#boot-splash').waitFor({ state: 'detached', timeout }).then(() => true, () => false);

  const scenarios = [];
  const scenario = (name, fn) => scenarios.push({ name, fn });

  // Generic page skeleton check: hold kinds, load, screenshot, release, check content + no jump.
  async function skeletonCheck({ name, ctx = mobile, url, hold, content, partial }) {
    gate.reset();
    gate.hold(...hold);
    const page = await newPage(ctx);
    try {
      await page.goto(`${base}${url}`, { waitUntil: 'commit' });
      if (!(await splashGone(page))) fail(`${name}: boot splash leaves while page data is held`);
      const held = await Promise.all(hold.map((k) => gate.waitHeld(k)));
      hold.forEach((k, i) => { if (!held[i]) fail(`${name}: request "${k}" issued`, `seen: ${gate.seenKinds().join(', ')}`); });
      const sk = page.locator(SKELETON).filter({ visible: true }).first();
      const shown = await sk.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
      await sleep(450); // page-enter animation
      await shot(page, name);
      const boxes = await visibleSkeletons(page);
      if (shown) pass(`${name}: skeleton visible while data pending`, boxes.map((b) => `"${b.label}" ${b.w}x${b.h}@${b.y}`).join('; '));
      else fail(`${name}: skeleton visible while data pending`, 'no visible [role=status][aria-label^=Loading]');
      const before = await h1Box(page);

      if (partial) {
        await gate.release(...partial.release);
        await sleep(500);
        await shot(page, `${name}-partial`);
        const left = await visibleSkeletons(page);
        console.log(`    after releasing ${partial.release.join(',')}: ${left.length} skeleton(s) left: ${left.map((b) => b.label).join('; ')}`);
      }

      const tRelease = await page.evaluate(() => performance.now());
      await gate.releaseAll();
      const contentOk = await content(page).first().waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
      contentOk ? pass(`${name}: real content after release`) : fail(`${name}: real content after release`);
      // Skeletons gone (poll up to 2s for exit transitions).
      let left = [];
      for (let i = 0; i < 20; i++) { left = await visibleSkeletons(page); if (!left.length) break; await sleep(100); }
      left.length ? fail(`${name}: skeleton gone after release`, left.map((b) => b.label).join('; ')) : pass(`${name}: skeleton gone after release`);
      await sleep(600);
      await shot(page, `${name}-loaded`);
      const after = await h1Box(page);
      if (before && after) {
        const dy = Math.abs(after.y - before.y);
        dy <= 4 ? pass(`${name}: page heading does not jump`, `${dy}px`) : fail(`${name}: page heading does not jump`, `"${before.text}" y ${before.y} -> ${after.y}`);
      } else {
        console.log(`    heading: skeleton=${before ? before.text : 'none'} loaded=${after ? after.text : 'none'} (jump not measurable)`);
      }
      const { shifts } = await qa(page);
      const late = shifts.filter((s) => s.t >= tRelease);
      const cls = late.reduce((a, s) => a + s.v, 0);
      if (cls > 0.02) for (const s of late) console.log(`    shift ${s.v.toFixed(3)} @${s.t - Math.round(tRelease)}ms: ${s.src.join(' | ')}`);
      cls <= 0.1 ? pass(`${name}: layout shift after data arrives`, `CLS ${cls.toFixed(3)}`) : warn(`${name}: layout shift after data arrives`, `CLS ${cls.toFixed(3)} (> 0.1)`);
    } finally {
      await gate.releaseAll();
      await page.close();
    }
  }

  // ---- boot splash while /api/me is pending ----
  scenario('splash', async () => {
    gate.reset();
    gate.hold('me');
    const page = await newPage(mobile);
    try {
      await page.goto(`${base}/`, { waitUntil: 'commit' });
      const splash = page.locator('#boot-splash');
      await splash.waitFor({ state: 'visible', timeout: 5000 }).then(() => pass('splash: visible while /api/me pending'), () => fail('splash: visible while /api/me pending'));
      const box = await splash.boundingBox();
      const vp = page.viewportSize();
      box && box.width >= vp.width && box.height >= vp.height ? pass('splash: covers the viewport', `${box.width}x${box.height}`) : fail('splash: covers the viewport', JSON.stringify(box));
      (await gate.waitHeld('me')) || fail('splash: /api/me request issued');
      await sleep(600);
      await shot(page, 'splash');
      await sleep(1000);
      const still = await page.evaluate(() => { const s = document.getElementById('boot-splash'); return !!s && !s.classList.contains('is-leaving') && s.checkVisibility(); });
      still ? pass('splash: stays up while auth pending (1.6s)') : fail('splash: stays up while auth pending (1.6s)');
      const rootKids = await page.evaluate(() => document.getElementById('root').children.length);
      console.log(`    #root children while auth pending: ${rootKids}`);
      await gate.release('me');
      await sleep(120);
      await shot(page, 'splash-fade');
      const gone = await splashGone(page, 3000);
      gone ? pass('splash: removed from DOM after auth resolves') : fail('splash: removed from DOM after auth resolves');
      await page.getByRole('heading', { name: 'Today', level: 1 }).waitFor({ timeout: 5000 }).then(() => pass('splash: app shows after'), () => fail('splash: app shows after'));
      const r = await qa(page);
      if (r.splashLeaving != null && r.firstContent != null) {
        r.firstContent <= r.splashLeaving + 16 ? pass('splash: app content is under the splash before it fades', `content @${r.firstContent}ms, fade @${r.splashLeaving}ms`)
          : warn('splash: app content is under the splash before it fades', `content @${r.firstContent}ms, fade @${r.splashLeaving}ms (blank frame)`);
        console.log(`    fade ${r.splashLeaving}ms -> removed ${r.splashGone}ms (${r.splashGone - r.splashLeaving}ms)`);
      }
    } finally { await gate.releaseAll(); await page.close(); }
  });

  // ---- boot splash while the JS bundle is slow ----
  scenario('splash-bundle', async () => {
    gate.reset();
    const page = await newPage(mobile);
    const isMain = PROD ? /\/assets\/index-[^/]+\.js(\?.*)?$/ : /\/src\/main\.jsx(\?.*)?$/;
    let delayed = 0;
    await page.route(isMain, async (route) => { delayed++; await sleep(1500); await route.continue().catch(() => {}); });
    try {
      const t0 = Date.now();
      await page.goto(`${base}/`, { waitUntil: 'commit' });
      await page.locator('#boot-splash').waitFor({ state: 'visible', timeout: 3000 }).then(() => pass('splash-bundle: splash painted before JS'), () => fail('splash-bundle: splash painted before JS'));
      await sleep(Math.max(0, 700 - (Date.now() - t0)));
      const rootKids = await page.evaluate(() => document.getElementById('root')?.children.length ?? -1);
      await shot(page, 'splash-bundle');
      delayed ? pass('splash-bundle: main module delayed', `${delayed} request(s)`) : fail('splash-bundle: main module delayed', 'route never matched');
      rootKids === 0 ? pass('splash-bundle: screenshot taken before React mounted') : warn('splash-bundle: screenshot taken before React mounted', `#root has ${rootKids} children`);
      const gone = await splashGone(page, 8000);
      gone ? pass('splash-bundle: splash removed once app boots', `${Date.now() - t0}ms after nav`) : fail('splash-bundle: splash removed once app boots');
      await page.getByRole('heading', { name: 'Today', level: 1 }).waitFor({ timeout: 5000 }).then(() => pass('splash-bundle: app shows after'), () => fail('splash-bundle: app shows after'));
    } finally { await page.unroute(isMain); await page.close(); }
  });

  // ---- normal fast load: splash duration, no top-loader flicker ----
  scenario('fast-load', async () => {
    gate.reset();
    const page = await newPage(mobile);
    try {
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      await page.getByText('LeetCode practice').filter({ visible: true }).first().waitFor({ timeout: 8000 });
      await splashGone(page, 3000);
      await sleep(800);
      const r = await qa(page);
      console.log(`    splash fade @${r.splashLeaving}ms, removed @${r.splashGone}ms, first content @${r.firstContent}ms; loader: ${JSON.stringify(r.loader)}`);
      r.splashGone != null && r.splashGone < 3000 ? pass('fast-load: splash gone quickly', `${r.splashGone}ms`) : fail('fast-load: splash gone quickly', `${r.splashGone}`);
      if (r.firstContent != null && r.splashLeaving != null) {
        r.firstContent <= r.splashLeaving + 16 ? pass('fast-load: no blank frame between splash and app') : warn('fast-load: no blank frame between splash and app', `content @${r.firstContent}ms, fade @${r.splashLeaving}ms`);
      }
      r.loader.some((x) => x.active === true) ? warn('fast-load: top loader stays hidden for instant responses', 'went active') : pass('fast-load: top loader stays hidden for instant responses');
      const left = await visibleSkeletons(page);
      left.length ? fail('fast-load: no skeletons left', left.map((b) => b.label).join('; ')) : pass('fast-load: no skeletons left');
      await shot(page, 'fast-load');
    } finally { await page.close(); }
  });

  // ---- top progress bar ----
  scenario('top-loader', async () => {
    gate.reset();
    const page = await newPage(mobile);
    try {
      await page.goto(`${base}/about`, { waitUntil: 'networkidle' });
      await page.getByText(/QA mock backend/).filter({ visible: true }).first().waitFor({ timeout: 8000 });
      await sleep(400);
      const exists = await page.locator('.top-loader').count();
      exists ? pass('top-loader: element present', `${exists}`) : fail('top-loader: element present');
      // Navigate client-side to Challenges with its data held.
      gate.hold('gql:challengeList');
      const tNav = await page.evaluate(() => performance.now());
      await page.locator('nav[aria-label="Main"]').filter({ visible: true }).first().getByRole('link', { name: 'Challenges', exact: true }).click();
      (await gate.waitHeld('gql:challengeList')) || fail('top-loader: challengeList request issued');
      await page.waitForFunction(() => document.querySelector('.top-loader')?.getAttribute('data-active') === 'true', null, { timeout: 2000 })
        .then(() => pass('top-loader: active while a request is pending'), () => fail('top-loader: active while a request is pending'));
      await sleep(400);
      const vp = page.viewportSize();
      await shot(page, 'toploader', { clip: { x: 0, y: 0, width: vp.width, height: 120 } });
      await shot(page, 'toploader-full');
      const vis = await page.evaluate(() => {
        const el = document.querySelector('.top-loader');
        if (!el) return null;
        const b = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height * 10) / 10, opacity: cs.opacity, z: cs.zIndex, visible: el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) };
      });
      console.log(`    top-loader box when active: ${JSON.stringify(vis)}`);
      vis?.visible && vis.y <= 2 ? pass('top-loader: visible at top edge') : warn('top-loader: visible at top edge', JSON.stringify(vis));
      const r1 = await qa(page);
      const on = r1.loader.find((x) => x.active === true && x.t >= tNav);
      if (on) {
        const d = on.t - tNav;
        d >= 120 && d <= 900 ? pass('top-loader: waits ~200ms before showing', `${d}ms after click`) : warn('top-loader: waits ~200ms before showing', `${d}ms after click`);
      }
      await gate.release('gql:challengeList');
      await page.waitForFunction(() => document.querySelector('.top-loader')?.getAttribute('data-active') !== 'true', null, { timeout: 2500 })
        .then(() => pass('top-loader: inactive after requests finish'), () => fail('top-loader: inactive after requests finish'));
      await sleep(800);
      const r2 = await qa(page);
      const toggles = r2.loader.filter((x) => x.t >= tNav);
      console.log(`    loader transitions since click: ${JSON.stringify(toggles)}`);
      toggles.filter((x) => x.active === true).length <= 1 ? pass('top-loader: no flicker (single on/off)') : warn('top-loader: no flicker (single on/off)', `${toggles.length} transitions`);
      await shot(page, 'toploader-done', { clip: { x: 0, y: 0, width: vp.width, height: 120 } });
    } finally { await gate.releaseAll(); await page.close(); }
  });

  // ---- header streak pill (mobile top bar) while stats load ----
  scenario('streak-pill', async () => {
    gate.reset();
    gate.hold('gql:stats');
    const page = await newPage(mobile);
    try {
      await page.goto(`${base}/about`, { waitUntil: 'commit' });
      await splashGone(page);
      (await gate.waitHeld('gql:stats')) || fail('streak-pill: stats request issued', `seen: ${gate.seenKinds().join(', ')}`);
      await page.getByText(/QA mock backend/).filter({ visible: true }).first().waitFor({ timeout: 5000 }).catch(() => {});
      await sleep(400);
      const header = page.locator('header').filter({ visible: true }).first();
      const hb = await header.boundingBox();
      const vp = page.viewportSize();
      const clip = { x: 0, y: 0, width: vp.width, height: Math.ceil((hb?.y ?? 0) + (hb?.height ?? 60)) + 8 };
      await shot(page, 'streak-pill', { clip });
      const info = await page.evaluate(() => {
        const h = [...document.querySelectorAll('header')].find((e) => e.checkVisibility());
        if (!h) return null;
        const sk = [...h.querySelectorAll('[role="status"], [aria-busy="true"], .animate-pulse, [data-skeleton]')].find((e) => e.checkVisibility());
        if (!sk) return { found: false };
        const b = sk.getBoundingClientRect();
        return { found: true, label: sk.getAttribute('aria-label'), w: Math.round(b.width), h: Math.round(b.height) };
      });
      info?.found ? pass('streak-pill: skeleton in mobile top bar while stats pending', `${info.label ?? ''} ${info.w}x${info.h}`) : fail('streak-pill: skeleton in mobile top bar while stats pending', JSON.stringify(info));
      await gate.release('gql:stats');
      const pill = header.locator('[aria-label$="-day streak"]');
      await pill.waitFor({ state: 'visible', timeout: 4000 }).then(() => pass('streak-pill: real pill after release'), () => fail('streak-pill: real pill after release'));
      const pb = await pill.boundingBox().catch(() => null);
      if (info?.found && pb) {
        const dw = Math.abs(pb.width - info.w); const dh = Math.abs(pb.height - info.h);
        const msg = `skeleton ${info.w}x${info.h}, pill ${Math.round(pb.width)}x${Math.round(pb.height)}`;
        dw <= 12 && dh <= 2 ? pass('streak-pill: skeleton matches pill size', msg) : warn('streak-pill: skeleton matches pill size', msg);
      }
      await sleep(400);
      await shot(page, 'streak-pill-loaded', { clip });
    } finally { await gate.releaseAll(); await page.close(); }
  });

  // ---- page skeletons ----
  scenario('today', () => skeletonCheck({
    name: 'today', url: '/', hold: ['habits', 'gql:stats', 'gql:heatmap'],
    content: (p) => p.getByText('LeetCode practice').filter({ visible: true }),
    partial: { release: ['habits'] },
  }));
  scenario('challenges', () => skeletonCheck({
    name: 'challenges', url: '/challenges', hold: ['gql:challengeList'],
    content: (p) => p.getByText('30 days of LeetCode').filter({ visible: true }),
  }));
  scenario('challenge', () => skeletonCheck({
    name: 'challenge', url: '/challenges/c1', hold: ['gql:challenge'],
    content: (p) => p.getByRole('heading', { name: '30 days of LeetCode' }).filter({ visible: true }),
  }));
  scenario('habit', () => skeletonCheck({
    name: 'habit', url: '/habits/h1', hold: ['habit', 'gql:heatmap'],
    content: (p) => p.getByRole('heading', { name: 'LeetCode practice' }).filter({ visible: true }),
    partial: { release: ['habit'] },
  }));
  scenario('about', () => skeletonCheck({
    name: 'about', url: '/about', hold: ['gql:about'],
    content: (p) => p.getByText(/QA mock backend/).filter({ visible: true }),
  }));
  scenario('profile', () => skeletonCheck({
    name: 'profile', url: '/u/demo', hold: ['profile'],
    content: (p) => p.getByRole('heading', { name: 'Demo Student' }).filter({ visible: true }),
  }));
  scenario('desktop-today', () => skeletonCheck({
    name: 'desktop-today', ctx: desktop, url: '/', hold: ['habits', 'gql:stats', 'gql:heatmap'],
    content: (p) => p.getByText('LeetCode practice').filter({ visible: true }),
  }));
  scenario('desktop-challenge', () => skeletonCheck({
    name: 'desktop-challenge', ctx: desktop, url: '/challenges/c1', hold: ['gql:challenge'],
    content: (p) => p.getByRole('heading', { name: '30 days of LeetCode' }).filter({ visible: true }),
  }));

  for (const s of scenarios) {
    if (ONLY && !ONLY.includes(s.name)) continue;
    console.log(`\n[${s.name}]`);
    try { await s.fn(); } catch (e) { fail(`${s.name}: scenario crashed`, e.message.split('\n')[0]); }
  }

  await mobile.close();
  await desktop.close();
} catch (e) {
  fail('harness crashed', e.message);
  console.error(e);
} finally {
  await browser?.close().catch(() => {});
  server.stop();
}

// ---------- report ----------
console.log('\n[errors]');
if (unmocked.length) { console.log('  unmocked requests:'); for (const u of [...new Set(unmocked)]) console.log(`    ${u}`); }
if (consoleErrors.length) { console.log('  console errors:'); for (const e of consoleErrors) console.log(`    ${e}`); }
if (pageErrors.length) { console.log('  page errors:'); for (const e of pageErrors) console.log(`    ${e}`); }
if (!unmocked.length && !consoleErrors.length && !pageErrors.length) console.log('  none');
if (pageErrors.length) fail('no uncaught page errors', `${pageErrors.length}`);
if (consoleErrors.length) fail('no console errors', `${consoleErrors.length}`);

const failed = results.filter((r) => !r.ok);
const warned = results.filter((r) => r.warn);
console.log(`\n${results.length - failed.length - warned.length} passed, ${warned.length} warnings, ${failed.length} failed. Screenshots: ${outDir}/loading-*.png`);
process.exit(failed.length ? 1 : 0);

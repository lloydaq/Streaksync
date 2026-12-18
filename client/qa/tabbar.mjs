#!/usr/bin/env node
// QA harness for the mobile bottom tab bar. No backend needed: /api and /graphql are mocked.
//
//   node client/qa/tabbar.mjs            # strict: drag-and-release must navigate
//   node client/qa/tabbar.mjs --legacy   # old flat bar: drag-to-navigate failure is a warning
//   node client/qa/tabbar.mjs --headed --slow   (debugging)
//   node client/qa/tabbar.mjs --prod     # against a production build (vite build + vite preview)
//   QA_URL=http://localhost:5173 node client/qa/tabbar.mjs   # reuse a running dev server
//
// Screenshots land in client/qa/out/. Exit code is non-zero on any failed check or page error.
import path from 'node:path';
import { buildMocks } from './mocks.mjs';
import { outDir, sleep, loadPlaywright, createResults, createServer, iphoneContextOptions, isApiUrl, fulfillFromMocks } from './lib.mjs';

const args = new Set(process.argv.slice(2));
const LEGACY = args.has('--legacy');
const HEADED = args.has('--headed');
const SLOW = args.has('--slow');
const PROD = args.has('--prod'); // production build + vite preview (no React StrictMode double effects)
const PORT = 5199;

const { chromium, devices } = await loadPlaywright();

// ---------- results ----------
const { results, pass, fail, warn } = createResults();

// ---------- dev server ----------
const server = createServer({ prod: PROD, port: PORT, distName: '.dist' });
const startVite = server.start;
const stopVite = server.stop;

// ---------- main ----------
const consoleErrors = [];
const pageErrors = [];
const unmocked = [];
let browser;

try {
  const base = await startVite();
  console.log(`dev server: ${base}`);

  browser = await chromium.launch({ headless: !HEADED, slowMo: SLOW ? 150 : 0 });
  const context = await browser.newContext(iphoneContextOptions(devices));
  const page = await context.newPage();
  const vw = page.viewportSize().width;
  const vh = page.viewportSize().height;

  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(e.stack || String(e)));

  // ---- mocks ----
  const mocks = buildMocks();
  await context.route(isApiUrl, (route) => fulfillFromMocks(route, mocks, unmocked));

  // ---- helpers ----
  const bar = page.locator('nav[aria-label="Main"]').filter({ visible: true }).first();
  const tab = (name) => bar.getByRole('link', { name, exact: true });
  const crop = { x: 0, y: vh - 140, width: vw, height: 140 };
  const shot = (file, clip = crop) => page.screenshot({ path: path.join(outDir, file), ...(clip ? { clip } : {}) });
  // Visible feedback check: a crop that is byte-identical to the resting crop means nothing moved.
  let restCrop = null;
  const lensState = () => page.evaluate(() => {
    const el = document.querySelector('nav[aria-label="Main"] [data-lifted]');
    return el && el.checkVisibility() !== false ? `lifted=${el.dataset.lifted} transform=${el.style.transform} w=${el.style.width}` : null;
  });
  // The resting indicator (any [data-lifted] element in the bar) should sit under the active tab.
  const expectPillUnder = async (name) => {
    await sleep(700); // let the spring settle
    const r = await page.evaluate((label) => {
      const nav = [...document.querySelectorAll('nav[aria-label="Main"]')].find((n) => n.checkVisibility());
      const pill = nav?.querySelector('[data-lifted]');
      const link = [...(nav?.querySelectorAll('a') ?? [])].find((a) => (a.getAttribute('aria-label') || a.textContent).trim() === label);
      if (!pill || !link) return null;
      const pb = pill.getBoundingClientRect(); const lb = link.getBoundingClientRect();
      return { pill: pb.x + pb.width / 2, tab: lb.x + lb.width / 2 };
    }, name);
    if (!r) return; // old bar has no pill element
    Math.abs(r.pill - r.tab) < 8 ? pass(`indicator settles under ${name}`) : fail(`indicator settles under ${name}`, `pill centre ${Math.round(r.pill)}px, tab centre ${Math.round(r.tab)}px`);
  };
  const expectChanged = async (name, buf) => {
    const info = await lensState();
    if (!restCrop) return;
    if (!buf.equals(restCrop)) pass(name, info ?? '');
    else if (LEGACY) warn(name, 'identical to resting bar (expected on the old bar)');
    else fail(name, `identical to resting bar${info ? `; ${info}` : ''}`);
  };
  const pathname = () => new URL(page.url()).pathname;
  const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

  // Real touch input through CDP, so the page sees pointerType "touch" and touch events.
  const cdp = await context.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1, id: 1 })),
  });

  const expectPath = async (name, want, timeout = 3000) => {
    try {
      await page.waitForURL((u) => u.pathname === want, { timeout });
      pass(name, want);
      return true;
    } catch {
      fail(name, `expected ${want}, got ${pathname()}`);
      return false;
    }
  };

  // ---- 1. rest on Today ----
  console.log('\n[rest]');
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await bar.waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('heading', { name: 'Today', level: 1 }).waitFor();
  await page.getByText('LeetCode practice').filter({ visible: true }).first().waitFor();
  await sleep(500); // page-enter animation
  const names = ['Today', 'Challenges', 'Profile', 'Settings', 'About'];
  for (const n of names) {
    if (await tab(n).count() === 1) pass(`tab "${n}" present`);
    else fail(`tab "${n}" present`, `found ${await tab(n).count()}`);
  }
  const barBox = await bar.boundingBox();
  console.log(`  bar box: ${JSON.stringify(barBox)} (viewport ${vw}x${vh})`);
  if (barBox && barBox.y + barBox.height <= vh + 1 && barBox.y >= vh - 160) pass('bar sits at the bottom of the viewport');
  else fail('bar sits at the bottom of the viewport', JSON.stringify(barBox));
  const current = await tab('Today').getAttribute('aria-current');
  current === 'page' ? pass('Today tab is aria-current=page') : fail('Today tab is aria-current=page', `aria-current=${current}`);
  for (const n of names) {
    const b = await tab(n).boundingBox();
    if (b && b.width >= 44 && b.height >= 44) continue;
    warn(`tab "${n}" touch target >= 44x44`, b ? `${Math.round(b.width)}x${Math.round(b.height)}` : 'no box');
  }
  await shot('rest-today.png', null);
  restCrop = await shot('rest-today-crop.png');

  // ---- 2. press and hold on Challenges ----
  console.log('\n[press]');
  const pChallenges = await center(tab('Challenges'));
  await touch('touchStart', [pChallenges]);
  await sleep(250);
  await expectChanged('press shows visible feedback', await shot('pressed.png'));
  await touch('touchEnd', []);
  await sleep(150);
  // A press that is released in place is a tap: should land on Challenges.
  await expectPath('touch press + release on Challenges navigates', '/challenges');
  await expectPillUnder('Challenges');
  await page.getByRole('heading', { name: 'Challenges', level: 1 }).waitFor({ timeout: 5000 }).catch(() => {});
  await sleep(300);
  await shot('challenges-crop.png');

  // Back to Today for the drag.
  await tab('Today').tap();
  await expectPath('tap Today navigates', '/');
  await page.getByText('LeetCode practice').first().waitFor().catch(() => {});
  await sleep(400);

  // Also exercise the mouse-pointer path (pointerType "mouse"): hold and screenshot.
  const pToday = await center(tab('Today'));
  await page.mouse.move(pToday.x, pToday.y);
  await page.mouse.down();
  await sleep(200);
  await expectChanged('mouse press shows visible feedback', await shot('pressed-mouse.png'));
  await page.mouse.up();
  await sleep(200);

  // ---- 3. slow drag Today -> Settings ----
  console.log('\n[drag]');
  const pSettings = await center(tab('Settings'));
  const STEPS = 20;
  const snaps = { 4: 'drag-1.png', 9: 'drag-2.png', 14: 'drag-3.png', 19: 'drag-4.png' };
  await touch('touchStart', [pToday]);
  await sleep(120);
  for (let i = 1; i <= STEPS; i++) {
    const t = i / STEPS;
    await touch('touchMove', [{ x: pToday.x + (pSettings.x - pToday.x) * t, y: pToday.y }]);
    await sleep(35);
    if (snaps[i]) {
      const buf = await shot(snaps[i]);
      if (i === 9) await expectChanged('mid-drag bar differs from rest', buf);
      else console.log(`  ${snaps[i]}: ${(await lensState()) ?? ''}`);
    }
  }
  await touch('touchEnd', []);
  await sleep(600);
  await shot('released.png');
  const dragOk = await page.waitForURL((u) => u.pathname === '/settings', { timeout: 1500 }).then(() => true, () => false);
  if (dragOk) pass('drag Today -> Settings and release navigates', '/settings');
  else if (LEGACY) warn('drag Today -> Settings and release navigates', `got ${pathname()} (expected on the old bar)`);
  else fail('drag Today -> Settings and release navigates', `expected /settings, got ${pathname()}`);
  // Make sure we are on Settings for the rest regardless.
  if (!dragOk) { await tab('Settings').tap(); await expectPath('tap Settings navigates', '/settings'); }
  await expectPillUnder('Settings');
  await shot('settings-crop.png');

  // ---- 4. quick tap About ----
  console.log('\n[tap]');
  await tab('About').tap();
  await expectPath('quick tap About navigates', '/about');
  await expectPillUnder('About');
  await page.getByText(/QA mock backend/).filter({ visible: true }).first().waitFor({ timeout: 5000 }).then(() => pass('About page rendered mocked GraphQL'), () => fail('About page rendered mocked GraphQL'));

  // Profile is rendered outside the router layout (ProfilePage wraps itself in AppLayout).
  await tab('Profile').tap();
  await expectPath('tap Profile navigates', '/u/demo');
  await page.getByRole('heading', { name: 'Demo Student' }).filter({ visible: true }).first().waitFor({ timeout: 5000 }).then(() => pass('Profile page rendered'), () => fail('Profile page rendered'));
  await sleep(400);
  await shot('profile-crop.png');
  await shot('profile.png', null);

  // ---- 5. keyboard: Tab to a tab link, Enter ----
  console.log('\n[keyboard]');
  await page.goto(`${base}/about`, { waitUntil: 'networkidle' });
  await bar.waitFor({ state: 'visible' });
  await page.locator('body').click({ position: { x: 5, y: 200 } }).catch(() => {});
  let focused = false;
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const name = await page.evaluate(() => {
      const a = document.activeElement;
      const nav = a?.closest('nav[aria-label="Main"]');
      return nav && nav.checkVisibility() ? (a.getAttribute('aria-label') || a.textContent).trim() : null;
    });
    if (name === 'Challenges') { focused = true; break; }
  }
  if (!focused) fail('Tab key reaches the Challenges tab');
  else {
    pass('Tab key reaches the Challenges tab');
    const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none' || getComputedStyle(document.activeElement).boxShadow !== 'none');
    ring ? pass('focused tab shows a focus indicator') : warn('focused tab shows a focus indicator', 'no outline/box-shadow on the link itself');
    await shot('keyboard-focus.png');
    await page.keyboard.press('Enter');
    await expectPath('Enter on focused tab navigates', '/challenges');
  }

  // ---- 6. every tab visible content behind the bar (screens for the glass look) ----
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.mouse.wheel(0, 600);
  await sleep(500);
  await shot('scrolled-today-crop.png');

  await context.close();
} catch (e) {
  fail('harness crashed', e.message);
  console.error(e);
} finally {
  await browser?.close().catch(() => {});
  stopVite();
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
console.log(`\n${results.length - failed.length - warned.length} passed, ${warned.length} warnings, ${failed.length} failed. Screenshots: ${outDir}`);
process.exit(failed.length ? 1 : 0);

// QA harness for the light theme, against the mocked API.
//   node client/qa/theme.mjs [--prod]
// Covers: dark by default, the header toggle, the Settings picker (Light / Dark / System), the
// choice surviving a reload with no dark flash, and System following the device.
// With AXE_PATH=/path/to/axe.min.js it also checks text contrast on every screen in light mode.
import path from 'node:path';
import { buildMocks } from './mocks.mjs';
import { outDir, sleep, loadPlaywright, createResults, createServer, iphoneContextOptions, isApiUrl, fulfillFromMocks } from './lib.mjs';

const PROD = process.argv.includes('--prod');
const { chromium, devices } = await loadPlaywright();
const { results, pass, fail } = createResults();
const server = createServer({ prod: PROD, port: 5195, distName: '.dist-theme' });
const check = (ok, name, info) => (ok ? pass(name, info) : fail(name, info));
const AXE = process.env.AXE_PATH;

let browser;
const errors = [];
const unmocked = [];
try {
  const base = await server.start();
  browser = await chromium.launch();
  const context = await browser.newContext(iphoneContextOptions(devices));
  const mocks = buildMocks();
  await context.route(isApiUrl, (route) => fulfillFromMocks(route, mocks, unmocked));
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.stack || String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const state = () => page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    bg: getComputedStyle(document.documentElement).backgroundColor,
    meta: document.querySelector('meta[name="theme-color"]').content,
    saved: localStorage.getItem('streaksync:theme'),
  }));

  console.log('\n[switching]');
  await page.goto(`${base}/`);
  await page.locator('main h1').first().waitFor();
  let s = await state();
  check(s.theme === 'dark' && s.bg === 'rgb(0, 0, 0)', 'dark by default', `${s.theme} ${s.bg}`);
  await page.locator('header').getByRole('button', { name: 'Switch to light theme' }).click();
  s = await state();
  check(s.theme === 'light' && s.bg === 'rgb(255, 255, 255)' && s.meta === '#ffffff', 'header toggle turns the app white', `${s.theme} ${s.bg} ${s.meta}`);
  check(s.saved === 'light', 'the choice is saved');

  // Record what <html> looked like the moment <body> appeared: before any app code ran.
  await page.addInitScript(() => {
    new MutationObserver((_, o) => {
      if (!document.body) return;
      window.__firstTheme = document.documentElement.dataset.theme;
      o.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await page.locator('main h1').first().waitFor();
  check((await page.evaluate(() => window.__firstTheme)) === 'light', 'reload is light before the first paint');

  console.log('\n[settings]');
  await page.goto(`${base}/settings`);
  const picker = page.getByRole('group', { name: 'Theme' });
  check(await picker.getByRole('radio', { name: 'Light' }).isChecked(), 'Settings shows Light selected');
  await picker.getByText('Dark').click();
  check((await state()).theme === 'dark', 'choosing Dark switches back');
  await picker.getByText('System').click();
  await page.emulateMedia({ colorScheme: 'light' });
  await sleep(100);
  check((await state()).theme === 'light', 'System follows a light device');
  await page.emulateMedia({ colorScheme: 'dark' });
  await sleep(100);
  check((await state()).theme === 'dark', 'and a dark one');
  await picker.getByText('Light').click();

  console.log('\n[screens in light]');
  const screens = [['today', '/'], ['challenges', '/challenges'], ['friends', '/friends'], ['notifications', '/notifications'],
    ['profile', '/u/demo'], ['habit', '/habits/h1'], ['settings', '/settings'], ['about', '/about']];
  for (const [name, url] of screens) {
    await page.goto(`${base}${url}`);
    await page.locator('main h1, main h2').first().waitFor();
    await sleep(900);
    await page.screenshot({ path: path.join(outDir, `theme-${name}.png`) });
    if (!AXE) continue;
    await page.addScriptTag({ path: AXE });
    const found = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: ['color-contrast'] });
      return r.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ')}: ${n.any[0]?.data?.contrastRatio}:1 ${n.any[0]?.data?.fgColor} on ${n.any[0]?.data?.bgColor}`));
    });
    check(found.length === 0, `${name}: text contrast passes WCAG AA`, found.slice(0, 6).join(' | '));
  }
} catch (err) {
  fail('harness', err.stack || String(err));
} finally {
  await browser?.close();
  server.stop();
}

for (const e of errors) fail('console/page error', e.slice(0, 300));
for (const u of unmocked) fail('unmocked request', u);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.filter((r) => r.ok).length} passed, ${failed} failed. Screenshots: ${outDir}/theme-*.png`);
process.exit(failed ? 1 : 0);

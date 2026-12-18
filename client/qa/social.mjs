// QA harness for following and followers, on an iPhone viewport against the mocked API.
//   node client/qa/social.mjs [--prod] [--headed]
// Covers: the Following card on Today, Find people (search + follow), a profile's Follow button and
// counts, the followers / following sheet, and that a failed follow rolls back.
import path from 'node:path';
import { buildMocks } from './mocks.mjs';
import { outDir, sleep, loadPlaywright, createResults, createServer, iphoneContextOptions, isApiUrl, fulfillFromMocks } from './lib.mjs';

const args = new Set(process.argv.slice(2));
const PROD = args.has('--prod');
const { chromium, devices } = await loadPlaywright();
const { results, pass, fail } = createResults();
const server = createServer({ prod: PROD, port: 5197, distName: '.dist-social' });
const check = (ok, name, info) => (ok ? pass(name, info) : fail(name, info));

let browser;
const consoleErrors = [];
const pageErrors = [];
const unmocked = [];
try {
  const base = await server.start();
  console.log(`server: ${base}`);
  browser = await chromium.launch();
  const context = await browser.newContext(iphoneContextOptions(devices));
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 500/.test(m.text())) consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(e.stack || String(e)));

  const mocks = buildMocks();
  let failNextFollow = false;
  await context.route(isApiUrl, (route) => {
    const url = new URL(route.request().url());
    if (failNextFollow && url.pathname.startsWith('/api/me/following/') && route.request().method() === 'PUT') {
      failNextFollow = false;
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' } }) });
    }
    return fulfillFromMocks(route, mocks, unmocked);
  });
  const shot = (file) => page.screenshot({ path: path.join(outDir, file), fullPage: false });
  const main = page.locator('main');

  // ---- Today: the Following card ----
  console.log('\n[today]');
  await page.goto(`${base}/`);
  const card = main.locator('section', { has: page.getByRole('heading', { name: 'Following', exact: true }) });
  await card.waitFor();
  await card.getByRole('link').first().waitFor();
  await card.scrollIntoViewIfNeeded();
  await sleep(300);
  await card.screenshot({ path: path.join(outDir, 'social-today-card.png') });
  const names = await card.getByRole('link').allInnerTexts();
  check(names.length === 3, 'Following card lists the 3 public people you follow', names.map((n) => n.split('\n')[0]).join(', '));
  check(/Riya/.test(names[0]), 'sorted by streak, longest first', names[0].split('\n')[0]);
  const meta = await card.locator('header').innerText();
  check(/2 of 3 done today/.test(meta), 'header counts who ticked today', meta.replace(/\s+/g, ' '));

  // ---- Find people ----
  console.log('\n[find]');
  await card.getByRole('button', { name: 'Find people to follow' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByRole('searchbox').fill('ka');
  await dialog.getByRole('link', { name: /Karthik/ }).waitFor();
  await shot('social-find.png');
  const follow = dialog.getByRole('button', { name: 'Follow Karthik S' });
  check(await follow.isVisible(), 'search finds Karthik with a Follow button');
  await follow.click();
  await dialog.getByRole('button', { name: 'Unfollow Karthik S' }).waitFor();
  check(await dialog.getByRole('button', { name: 'Unfollow Karthik S' }).getAttribute('aria-pressed') === 'true', 'Follow flips to Following (aria-pressed)');
  await dialog.getByRole('searchbox').fill('zzz');
  await dialog.getByText(/Nobody with a public profile matches/).waitFor();
  pass('no-match message');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await card.getByRole('link', { name: /Karthik/ }).waitFor({ timeout: 3000 });
  check(true, 'card refreshes after closing Find (Karthik now listed)');

  // ---- A profile: follow button, counts, sheet ----
  console.log('\n[profile]');
  await page.goto(`${base}/u/riya`);
  const header = main.locator('header').first();
  await header.getByRole('button', { name: /followers?$/ }).waitFor();
  await shot('social-profile.png');
  const followers = () => header.getByRole('button', { name: /followers?$/ }).innerText();
  const before = await followers();
  const btn = header.getByRole('button', { name: 'Unfollow Riya Sharma' });
  check(await btn.isVisible(), 'profile shows Following for someone you follow', before);
  await btn.click();
  await header.getByRole('button', { name: 'Follow Riya Sharma' }).waitFor();
  const after = await followers();
  check(parseInt(after) === parseInt(before) - 1, 'unfollow drops the follower count by one', `${before} -> ${after}`);

  // A failed follow puts the button back and says so.
  failNextFollow = true;
  await header.getByRole('button', { name: 'Follow Riya Sharma' }).click();
  await page.getByText('Something went wrong. Try again.').waitFor({ timeout: 3000 });
  await sleep(200);
  check(await header.getByRole('button', { name: 'Follow Riya Sharma' }).isVisible(), 'failed follow rolls back and shows a toast');
  check(parseInt(await followers()) === parseInt(after), 'count rolls back too', await followers());
  await header.getByRole('button', { name: 'Follow Riya Sharma' }).click();
  await header.getByRole('button', { name: 'Unfollow Riya Sharma' }).waitFor();
  pass('follow again works');

  // Follows-you tag on someone who follows you.
  await page.goto(`${base}/u/demo-friend`);
  await main.getByText('Follows you').waitFor();
  pass('"Follows you" tag on a follower\'s profile');

  // Own profile: the followers sheet, with a private follower hidden.
  console.log('\n[sheet]');
  await page.goto(`${base}/u/demo`);
  await main.locator('header').first().getByRole('button', { name: /followers?$/ }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('link').first().waitFor();
  await sleep(250);
  await shot('social-sheet.png');
  // The sheet must really be on screen (a transformed page wrapper once pushed it off the bottom).
  const box = await sheet.boundingBox();
  const vh = page.viewportSize().height;
  check(box && box.y >= 0 && box.y + box.height <= vh + 1, 'sheet sits inside the viewport', box ? `y=${Math.round(box.y)} h=${Math.round(box.height)} vh=${vh}` : 'no box');
  const onTop = await page.evaluate(() => {
    const d = document.querySelector('[role=dialog]').getBoundingClientRect();
    const el = document.elementFromPoint(d.left + d.width / 2, d.bottom - 10);
    return Boolean(el?.closest('[role=dialog]'));
  });
  check(onTop, 'sheet is above the tab bar (nothing covers its bottom)');
  const rows = await sheet.getByRole('link').count();
  check(rows === 2, 'own followers sheet lists the 2 public followers', `${rows}`);
  check(await sheet.getByText(/1 more with a private profile is not shown/).isVisible(), 'private follower counted, not shown');
  await sheet.getByRole('tab', { name: /Following/ }).click();
  await sheet.getByRole('link', { name: /Riya/ }).waitFor();
  const followingRows = await sheet.getByRole('link').count();
  check(followingRows >= 3, 'switching to the Following tab loads that list', `${followingRows}`);
  check(!(await sheet.getByRole('button', { name: /Follow Demo Student/ }).count()), 'no Follow button on yourself');
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'detached' });
  pass('Escape closes the sheet');

  // Signed-out visitor: Follow leads to sign-in.
  console.log('\n[signed out]');
  const anon = await browser.newContext(iphoneContextOptions(devices));
  await anon.route(isApiUrl, (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/api/me') return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":{"code":"UNAUTHENTICATED","message":"Sign in"}}' });
    return fulfillFromMocks(route, mocks, unmocked);
  });
  const ap = await anon.newPage();
  await ap.goto(`${base}/u/riya`);
  const signin = ap.locator('main header').first().getByRole('link', { name: 'Follow' });
  await signin.waitFor();
  check((await signin.getAttribute('href')) === '/login', 'signed-out Follow links to sign-in');
  await anon.close();
} catch (err) {
  fail('harness', err.stack || String(err));
} finally {
  await browser?.close();
  server.stop();
}

console.log('\n[errors]');
for (const e of [...consoleErrors, ...pageErrors]) fail('console/page error', e.slice(0, 300));
for (const u of unmocked) fail('unmocked request', u);
if (!consoleErrors.length && !pageErrors.length && !unmocked.length) console.log('  none');
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.filter((r) => r.ok).length} passed, ${failed} failed. Screenshots: ${outDir}/social-*.png`);
process.exit(failed ? 1 : 0);

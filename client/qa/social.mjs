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
  await card.locator('li').first().waitFor();
  await card.scrollIntoViewIfNeeded();
  await sleep(300);
  await card.screenshot({ path: path.join(outDir, 'social-today-card.png') });
  const names = await card.locator('li').getByRole('link').allInnerTexts();
  check(names.length === 3, 'Following card lists the 3 public people you follow', names.map((n) => n.split('\n')[0]).join(', '));
  check(/Riya/.test(names[0]), 'sorted by streak, longest first', names[0].split('\n')[0]);
  const meta = await card.locator('header').innerText();
  check(/2 of 3 done today/.test(meta), 'header counts who ticked today', meta.replace(/\s+/g, ' '));

  // ---- Find people ----
  console.log('\n[friends page]');
  await card.getByRole('link', { name: 'Find friends' }).click();
  await page.waitForURL(`${base}/friends`);
  const suggested = main.locator('section', { has: page.getByRole('heading', { name: 'Suggested for you' }) });
  await suggested.getByRole('link').first().waitFor();
  await sleep(500); // let the rows finish rising in
  await shot('social-friends.png');
  const reasons = await suggested.locator('li').allInnerTexts();
  check(reasons.length >= 4, 'suggestions listed', `${reasons.length}`);
  check(/Follows you/.test(reasons[0]), 'strongest reason first ("Follows you")', reasons[0].replace(/\s+/g, ' '));
  check(reasons.some((r) => /You follow them on GitHub/.test(r)), 'GitHub reason shown');
  check(reasons.some((r) => /In 30 days of LeetCode with you/.test(r)), 'challenge reason shown');
  check(reasons.some((r) => /Followed by Riya Sharma and 1 other/.test(r)), 'mutual reason shown');

  // Follow straight from a suggestion.
  await suggested.getByRole('button', { name: 'Follow Sana Khan' }).click();
  await suggested.getByRole('button', { name: 'Unfollow Sana Khan' }).waitFor();
  check(/1 followed/.test(await suggested.locator('header').innerText()), 'header counts who you followed here');

  // Dismiss folds the row away and it stays gone after a reload.
  const rowsBefore = await suggested.locator('li').count();
  await suggested.getByRole('button', { name: 'Hide Dev Patel from suggestions' }).click();
  await page.waitForTimeout(120);
  const midFold = await suggested.locator('li[data-leaving="true"]').count();
  check(midFold === 1, 'dismissed row animates out (data-leaving)');
  await suggested.getByRole('link', { name: /Dev Patel/ }).waitFor({ state: 'detached', timeout: 2000 });
  check((await suggested.locator('li').count()) === rowsBefore - 1, 'dismissed row removed');
  await page.reload();
  await suggested.getByRole('link').first().waitFor();
  check(!(await suggested.getByRole('link', { name: /Dev Patel/ }).count()), 'dismissal remembered after reload');

  // Search replaces suggestions; clearing brings them back.
  const searchBox = page.getByRole('searchbox', { name: 'Search by name or GitHub login' });
  await page.keyboard.press('/');
  check(await searchBox.evaluate((el) => el === document.activeElement), '"/" focuses search');
  await searchBox.fill('ka');
  const results = main.getByRole('region', { name: 'Search results' });
  await results.getByRole('link', { name: /Karthik/ }).waitFor();
  await shot('social-search.png');
  await results.getByRole('button', { name: 'Follow Karthik S' }).click();
  await results.getByRole('button', { name: 'Unfollow Karthik S' }).waitFor();
  check(await results.getByRole('button', { name: 'Unfollow Karthik S' }).getAttribute('aria-pressed') === 'true', 'follow from search (aria-pressed)');
  await searchBox.fill('zzz');
  await results.getByText(/Nobody with a public profile matches/).waitFor();
  pass('no-match message');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await suggested.getByRole('link').first().waitFor();
  check(await searchBox.evaluate((el) => el.value === '' && el === document.activeElement), 'clear empties and keeps focus; suggestions return');

  // Invite card.
  const invite = main.locator('section', { has: page.getByRole('heading', { name: 'Invite friends' }) });
  check(/\/u\/demo/.test(await invite.innerText()), 'invite card shows your profile link');

  // Back on Today, the card picked up the people followed on the Friends page.
  await page.goto(`${base}/`);
  await card.getByRole('link', { name: /Karthik/ }).waitFor({ timeout: 4000 });
  await card.getByRole('link', { name: /Sana Khan/ }).waitFor({ timeout: 4000 });
  pass('Today card lists people followed from Find friends');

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

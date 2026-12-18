// QA harness for notifications ("X followed you"), on an iPhone viewport against the mocked API,
// plus one desktop check for the sidebar badge.
//   node client/qa/notifications.mjs [--prod]
// Covers: the bell's badge and the tab title, the Notifications page (new / earlier, private people,
// Follow back), marking seen, one arriving while the app is open (toast) or while on the page
// (no toast, the list updates), the empty and error states, and the desktop sidebar.
import path from 'node:path';
import { buildMocks } from './mocks.mjs';
import { outDir, sleep, loadPlaywright, createResults, createServer, iphoneContextOptions, isApiUrl, fulfillFromMocks } from './lib.mjs';

const PROD = process.argv.includes('--prod');
const { chromium, devices } = await loadPlaywright();
const { results, pass, fail } = createResults();
const server = createServer({ prod: PROD, port: 5196, distName: '.dist-notifications' });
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

  let mocks = buildMocks();
  let failList = false;
  await context.route(isApiUrl, (route) => {
    const url = new URL(route.request().url());
    if (failList && url.pathname === '/api/me/notifications') {
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' } }) });
    }
    return fulfillFromMocks(route, mocks, unmocked);
  });
  const shot = (file) => page.screenshot({ path: path.join(outDir, file) });
  const header = page.locator('header').first();
  const bell = header.getByRole('link', { name: /^Notifications/ });
  // What the app does every minute and when you come back to the tab.
  const checkIn = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));

  // ---- The bell ----
  console.log('\n[bell]');
  await page.goto(`${base}/`);
  await bell.waitFor();
  await page.waitForFunction(() => document.querySelector('.notif-badge'));
  check(await bell.getAttribute('aria-label') === 'Notifications, 1 unread', 'bell says 1 unread', await bell.getAttribute('aria-label'));
  check((await bell.locator('.notif-badge').innerText()) === '1', 'badge shows 1');
  check((await page.title()).startsWith('(1) '), 'tab title shows the count', await page.title());
  const vw = page.viewportSize().width;
  const [bb, pill, out] = await Promise.all([
    bell.boundingBox(),
    header.getByLabel(/-day streak/).boundingBox(),
    header.getByRole('button', { name: 'Sign out' }).boundingBox(),
  ]);
  check(bb.width >= 44 && bb.height >= 44, 'bell is a 44pt touch target', `${bb.width}x${bb.height}`);
  check(pill.x + pill.width <= bb.x && bb.x + bb.width <= out.x && out.x + out.width <= vw, 'bell sits between the streak pill and sign out, on screen');
  await sleep(800); // let the pop and the ring finish
  await header.screenshot({ path: path.join(outDir, 'notifications-bell.png') });

  // ---- The page ----
  console.log('\n[page]');
  await bell.click();
  await page.waitForURL(`${base}/notifications`);
  const panel = page.getByRole('region', { name: 'Notifications' });
  await panel.locator('li').first().waitFor();
  const headings = await panel.getByRole('heading').allInnerTexts();
  check(headings.join('|') === 'NEW|EARLIER' || headings.join('|') === 'New|Earlier', 'grouped into New and Earlier', headings.join(', '));
  const rows = panel.locator('li');
  const texts = (await rows.allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
  check(texts.length === 3, '3 notifications', String(texts.length));
  check(/^SK Sana Khan followed you .*min\. ago · New Follow back$/.test(texts[0]), 'newest: Sana, minutes ago, New, Follow back', texts[0]);
  check(/^DF Demo Friend followed you 2 days ago Following$/.test(texts[1]), 'seen: Demo Friend, you already follow them', texts[1]);
  check(/^Someone with a private profile followed you/.test(texts[2]) && (await rows.nth(2).getByRole('link').count()) === 0 && (await rows.nth(2).getByRole('button').count()) === 0,
    'a private person: no name, no link, no button', texts[2]);
  check((await rows.nth(0).locator('time').getAttribute('datetime')) === mocks.notifications[0].createdAt, '<time> carries the exact time');
  await page.waitForFunction(() => !document.querySelector('header .notif-badge'));
  check(true, 'opening the page clears the badge');
  check(!(await page.title()).startsWith('('), 'and the tab title', await page.title());
  check(mocks.notifications.every((n) => n.read), 'and tells the server they were seen');
  check((await rows.nth(0).getAttribute('data-new')) === 'true', 'but Sana stays marked New for this visit');
  const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check(noScroll, 'no sideways scrolling');
  await sleep(500);
  await shot('notifications-page.png');

  const back = rows.nth(0).getByRole('button', { name: 'Follow back Sana Khan' });
  await back.click();
  await rows.nth(0).getByRole('button', { name: 'Unfollow Sana Khan' }).waitFor();
  check((await rows.nth(0).getByRole('button').getAttribute('aria-pressed')) === 'true', 'Follow back follows them');
  await rows.nth(0).getByRole('link', { name: 'Sana Khan' }).click();
  await page.waitForURL(`${base}/u/sana`);
  check(true, 'the name opens their profile');

  // ---- One arrives while the app is open ----
  console.log('\n[live]');
  await page.goto(`${base}/`);
  await bell.waitFor();
  await sleep(300);
  check((await header.locator('.notif-badge').count()) === 0, 'nothing new: no badge');
  mocks.pushFollow('vikram');
  await checkIn();
  await header.locator('.notif-badge').waitFor();
  const toast = page.getByRole('status').filter({ hasText: 'Vikram Rao followed you' });
  await toast.waitFor({ timeout: 3000 });
  check(true, 'a new follower: the badge appears and a toast names them');
  check(await bell.getAttribute('aria-label') === 'Notifications, 1 unread', 'bell label updates', await bell.getAttribute('aria-label'));
  await sleep(200);
  await shot('notifications-toast.png');
  mocks.pushFollow('karthik');
  mocks.pushFollow('dev');
  await checkIn();
  await page.getByRole('status').filter({ hasText: 'Dev Patel and 1 other followed you' }).waitFor({ timeout: 3000 });
  check((await header.locator('.notif-badge').innerText()) === '3', 'two at once: one toast for both, badge 3');

  await page.keyboard.press('g');
  await page.keyboard.press('n');
  await page.waitForURL(`${base}/notifications`);
  check(true, 'G then N opens Notifications');
  await panel.locator('li').first().waitFor();
  const newCount = await panel.locator('li[data-new]').count();
  check(newCount === 3, 'the three new ones are under New', String(newCount));
  await page.waitForFunction(() => !document.querySelector('header .notif-badge'));
  mocks.pushFollow('riya');
  await checkIn();
  await panel.getByText('Riya Sharma').waitFor({ timeout: 3000 });
  await sleep(300);
  check((await page.getByRole('status').filter({ hasText: 'Riya' }).count()) === 0, 'on the page: it slides into the list, no toast');
  check((await header.locator('.notif-badge').count()) === 0, 'and the badge stays clear');
  check((await panel.locator('li').first().innerText()).replace(/\s+/g, " ").startsWith("RS Riya Sharma"), 'newest on top');

  // ---- Empty and error ----
  console.log('\n[empty and error]');
  mocks = buildMocks();
  mocks.notifications.length = 0;
  await page.reload();
  await page.getByRole('heading', { name: 'No notifications yet' }).waitFor();
  check((await page.getByRole('link', { name: 'Find friends' }).getAttribute('href')) === '/friends', 'empty: says so and offers Find friends');
  await shot('notifications-empty.png');
  failList = true;
  await page.reload();
  const alert = page.getByRole('alert');
  await alert.waitFor();
  check(/Something went wrong/.test(await alert.innerText()), 'error: says what went wrong');
  failList = false;
  mocks = buildMocks();
  await alert.getByRole('button', { name: 'Try again' }).click();
  await panel.locator('li').first().waitFor();
  check(true, 'Try again loads the list');

  // ---- Computer: the sidebar ----
  console.log('\n[desktop]');
  mocks = buildMocks();
  const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark', timezoneId: 'Asia/Kolkata' });
  await desk.route(isApiUrl, (route) => fulfillFromMocks(route, mocks, unmocked));
  const dp = await desk.newPage();
  dp.on('pageerror', (e) => pageErrors.push(e.stack || String(e)));
  await dp.goto(`${base}/`);
  const side = dp.locator('aside').getByRole('link', { name: /^Notifications/ });
  await side.locator('.notif-badge').waitFor();
  check(await side.getAttribute('aria-label') === 'Notifications, 1 unread', 'sidebar link has the count', await side.getAttribute('aria-label'));
  check(!(await dp.locator('header').first().isVisible()), 'no phone bar on a computer');
  await dp.locator('aside').screenshot({ path: path.join(outDir, 'notifications-sidebar.png') });
  await side.click();
  await dp.getByRole('region', { name: 'Notifications' }).locator('li').first().waitFor();
  await dp.waitForFunction(() => !document.querySelector('aside .notif-badge'));
  check(true, 'opening it clears the sidebar badge');
  await sleep(400);
  await dp.screenshot({ path: path.join(outDir, 'notifications-desktop.png') });
  await desk.close();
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
console.log(`\n${results.filter((r) => r.ok).length} passed, ${failed} failed. Screenshots: ${outDir}/notifications-*.png`);
process.exit(failed ? 1 : 0);

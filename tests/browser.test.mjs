import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { start, account, client, food } from './fixtures.mjs';
import Donation from '../server/src/models/Donation.js';

let browser, baseURL, request, donor, ngo, volunteer;

before(async t => {
  const target = await start(t);
  request = client(target);
  const vite = await createServer({
    root: resolve('client'), configFile: false, envFile: false,
    server: { host: '127.0.0.1', port: 0, hmr: false, proxy: { '/api/v1': target } },
  });
  t.after(() => vite.close());
  await vite.listen();
  baseURL = 'http://127.0.0.1:' + vite.httpServer.address().port;
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'chrome' });
  t.after(() => browser.close());
  const register = async user => (await request('', '/auth/register', 201, user)).cookie;
  donor = await register(account('donor', 'Morgan', '2025550199'));
  ngo = await register(account('ngo'));
  volunteer = await register(account('volunteer'));
});

async function session(t, cookie) {
  const page = await browser.newPage({ baseURL });
  t.after(() => page.close());
  page.setDefaultTimeout(7000);
  await page.context().addCookies([{ name: 'session', value: cookie.split('=')[1],
    domain: '127.0.0.1', path: '/api/v1', httpOnly: true }]);
  return page;
}

async function listing() {
  const { data } = await request(donor, '/donations', 201, food());
  return '/donations/' + data.donation._id;
}

const visible = (page, text) => page.getByText(text).first().waitFor();
const claimButton = page => page.getByRole('button', { name: 'Claim donation', exact: true });
async function claim(page) {
  await claimButton(page).click();
  await page.getByRole('button', { name: 'Yes, claim donation' }).click();
}

test('F01 expired action returns through login without replay', async t => {
  const recipient = account('ngo', 'Recovery');
  const { cookie } = await request('', '/auth/register', 201, recipient);
  const page = await session(t, cookie);
  const path = await listing();
  let attempts = 0;
  page.on('request', req => { if (req.url().endsWith('/claim')) attempts++; });
  await page.goto(path);
  await claimButton(page).waitFor();
  await page.context().clearCookies();
  await claim(page);
  await page.waitForURL('**/login');
  await visible(page, /Your session ended/);
  await page.getByLabel('Email address').fill(recipient.email);
  await page.getByLabel('Password').fill(recipient.password);
  const login = page.waitForResponse(res => res.url().endsWith('/auth/login'));
  await page.getByRole('button', { name: 'Log in' }).click();
  assert.equal((await login).status(), 200);
  await page.waitForURL(baseURL + path);
  await claimButton(page).waitFor();
  assert.equal(attempts, 1);
});

test('F01 server and network failures refresh details before a deliberate retry', async t => {
  const page = await session(t, volunteer);
  const path = await listing();
  const events = [];
  let attempts = 0;
  await page.route('**/api/v1' + path + '**', route => {
    const method = route.request().method();
    events.push(method);
    if (method === 'POST') {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 500, json: { error: 'Service unavailable.' } });
      if (attempts === 2) return route.abort('failed');
    }
    return route.continue();
  });
  await page.goto(path);
  for (const message of [/Service unavailable/, /Could not connect/]) {
    await claim(page);
    await visible(page, message);
    assert.doesNotMatch(await page.locator('main').innerText(), /Claim confirmed|Private entrance/);
    await claimButton(page).waitFor();
    assert.deepEqual(events.slice(-2), ['POST', 'GET']);
  }
  await claim(page);
  await visible(page, /Claim confirmed/);
  await visible(page, 'Private entrance 17');
  assert.equal(attempts, 3);
});

test('F02 two browser sessions compete for the same listing', async t => {
  const path = await listing();
  const winner = await session(t, ngo);
  const loser = await session(t, volunteer);
  for (const page of [winner, loser]) {
    await page.goto(path);
    await claimButton(page).waitFor();
  }
  await claim(winner);
  await visible(winner, 'Private entrance 17');
  await visible(winner, '2025550199');
  const conflict = loser.waitForResponse(res => res.url().endsWith('/claim'));
  await claim(loser);
  assert.equal((await conflict).status(), 409);
  await visible(loser, /someone else claimed it first/);
  await visible(loser, /no longer available/);
  assert.doesNotMatch(await loser.locator('main').innerText(), /Private entrance|Morgan|2025550199|Claim confirmed/);
  assert.equal(await claimButton(loser).count(), 0);
});

test('Navigation identifies each signed-in user on desktop and in the mobile menu', async t => {
  for (const [cookie, name, role] of [[donor, 'Morgan', 'Donor'], [ngo, 'ngo', 'NGO'],
    [volunteer, 'volunteer', 'Volunteer']]) {
    const page = await session(t, cookie);
    await page.goto('/history');
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      if (width === 375) await page.getByRole('button', { name: 'Menu' }).click();
      await nav.getByText(name, { exact: true }).waitFor();
      await nav.getByText(role, { exact: true }).waitFor();
    }
  }
});

test('Cancellation clears the claim notice and identifies the historical claim on refresh', async t => {
  const page = await session(t, ngo);
  const path = await listing();
  await page.goto(path);
  await claim(page);
  await visible(page, /Claim confirmed/);
  await page.getByText('Claim placed', { exact: true }).waitFor();
  await request(donor, path + '/cancel', 200, {});
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await visible(page, 'Claim placed before cancellation');
  assert.doesNotMatch(await page.locator('main').innerText(), /Claim confirmed|Private entrance|2025550199/);
});

test('Acknowledgement replaces collection feedback with an updated pickup timeline', async t => {
  const page = await session(t, volunteer);
  const path = await listing();
  await request(volunteer, path + '/claim', 200, {});
  await page.goto(path);
  await page.getByRole('button', { name: 'Confirm collection' }).click();
  await page.getByRole('button', { name: 'Yes, confirm collection' }).click();
  await visible(page, /Collection confirmed/);
  await visible(page, 'Claim placed before collection');
  await visible(page, 'Collected at');
  await request(donor, path + '/acknowledge', 200, {});
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await visible(page, 'Acknowledged by donor at');
  assert.equal(await page.getByText(/Collection confirmed/).count(), 0);
});

const missing = '/donations/' + 'f'.repeat(24);
for (const [path, endpoint, empty, message] of [
  ['/discover', '/donations', { donations: [] }, /No donations found/],
  ['/history', '/me/donations', { donations: [] }, /No records on this page/],
  ['/impact', '/me/impact', { completedCollections: 0, quantities: [] }, /after your first collection/],
  [missing, missing, null, /no longer available/],
]) {
  test('F03 loading, error, retry and empty state on ' + path, { timeout: 20000 }, async t => {
    const page = await session(t, volunteer);
    const pending = Promise.withResolvers();
    let first = true;
    await page.route('**/api/v1' + endpoint + '**', route => {
      if (first) {
        first = false;
        pending.resolve(route);
        return;
      }
      return empty ? route.fulfill({ json: empty }) : route.fulfill({ status: 404, json: {} });
    });
    await page.goto(path);
    const route = await pending.promise;
    await visible(page, /Loading/);
    assert.equal(await page.getByText(message).count(), 0);
    await route.fulfill({ status: 500, json: { error: 'Temporary outage' } });
    await visible(page, /Temporary outage/);
    assert.equal(await page.getByText(/Loading/).count(), 0);
    await page.getByRole('link', { name: 'Try again' }).click();
    await visible(page, message);
    assert.equal(await page.getByText(/Temporary outage|Loading/).count(), 0);
    if (!empty) await page.getByRole('link', { name: 'Return home' }).waitFor();
  });
}

test('F04 dashboard and paginated active list and history include older donations', async t => {
  const { cookie, data } = await request('', '/auth/register', 201, account('donor', 'History'));
  const page = await session(t, cookie);
  const claimant = (await request(ngo, '/auth/me')).data.user.id;
  const now = Date.now();
  // Seed historical states directly, then page through the real API in Chrome.
  const rows = Array.from({ length: 113 }, (_, i) => {
    const status = i < 90 ? 'collected' : i < 101 ? 'cancelled' : i < 106 ? 'claimed' : 'available';
    const createdAt = new Date(now - (i + 1) * 1000);
    return {
      ...food(), title: 'Listing ' + i, donor: data.user.id, status, createdAt,
      declarationVersion: 'v1', declarationAcceptedAt: createdAt,
      ...(['claimed', 'collected'].includes(status) && { claimant, claimedAt: createdAt }),
      ...(status === 'collected' && { collectedAt: new Date(now) }),
    };
  });
  await Donation.collection.insertMany(rows.map(row => new Donation(row).toObject()));
  await page.goto('/dashboard');
  await page.locator('.stats').waitFor();
  assert.deepEqual(await page.locator('.stats strong').allTextContents(), ['7', '5', '90']);
  const titles = items => items.map(row => row.title);
  assert.deepEqual(await page.locator('.rows h3').allTextContents(), titles(rows.slice(101, 105)));
  for (const [path, expected] of [['/manage', rows.slice(101)], ['/history', rows]]) {
    await page.goto(path);
    const seen = [];
    const next = page.getByRole('link', { name: /Next/ });
    for (let offset = 0; offset < expected.length; offset += 10) {
      if (offset) {
        await next.click();
        await page.waitForURL('**' + path + '?page=' + (offset / 10 + 1));
      }
      await page.locator('.rows').waitFor();
      seen.push(...await page.locator('.rows h3').allTextContents());
    }
    assert.equal(await next.count(), 0);
    assert.deepEqual(seen, titles(expected));
  }
});

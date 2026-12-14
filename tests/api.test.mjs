import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { account, client, food, start } from './fixtures.mjs';
import User from '../server/src/models/User.js';
import Donation from '../server/src/models/Donation.js';

let request;
before(async t => { request = client(await start(t, true)); });

describe('Authentication', () => {
  const user = account('ngo', 'alice');
  const credentials = { email: ' ALICE@EXAMPLE.ORG ', password: user.password };
  const login = (body = credentials, status = 200) => request('', '/auth/login', status, body);
  const register = (body = user, status = 201) => request('', '/auth/register', status, body);
  const me = (cookie, status = 200) => request(cookie, '/auth/me', status);

  let now = Date.now() - 600000;
  beforeEach(async t => {
    t.mock.timers.enable({ apis: ['Date'], now: now += 120000 });
    await User.deleteMany({});
  });

  test('A01 normalized login, restoration, logout and login again', async () => {
    const { data } = await register();
    const { cookie, data: loggedIn } = await login();
    assert.deepEqual(loggedIn, data);
    assert.deepEqual((await me(cookie)).data, data);
    await request(cookie, '/auth/logout', 204, {});
    await me(cookie, 401);
    assert.deepEqual((await me((await login()).cookie)).data, data);
  });

  test('A02 duplicate and invalid credentials issue no cookie', async () => {
    await register();
    await register({ ...user, ...credentials }, 409);
    await login({ ...credentials, password: 'incorrect' }, 401);
    await login({ ...credentials, email: 'missing@example.org' }, 401);
    await login({}, 400);
    await register({ ...user, phone: undefined }, 400);
    await register({ ...user, role: 'admin' }, 400);
  });

  test('A03 production cookie, replacement and seven-day expiry', async t => {
    await register();
    const old = await login();
    const current = await login();
    const header = current.headers.get('set-cookie');
    for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=604800', 'Path=/api/v1']) {
      assert.ok(header.split('; ').includes(attribute), attribute);
    }
    await me(old.cookie, 401);
    t.mock.timers.tick(604800000 - 1);
    await me(current.cookie);
    t.mock.timers.tick(1);
    await me(current.cookie, 401);
  });

  test('A05 independent attempt limits and reset', async t => {
    for (const [send, limit] of [[register, 5], [login, 10]]) {
      for (let i = 0; i < limit; i++) await send({}, 400);
      const { headers } = await send({}, 429);
      assert.equal(headers.get('retry-after'), '60');
    }
    t.mock.timers.tick(60001);
    await register();
    await login();
  });
});

describe('Donations', () => {
  let donor, other, ngo, volunteer;
  before(async () => {
    const cookies = [];
    for (const [role, name] of [['donor', 'Sam'], ['donor', 'Pat'], ['ngo', 'Jo'], ['volunteer', 'Lee']]) {
      const user = account(role, name, '202555010' + cookies.length);
      cookies.push((await request('', '/auth/register', 201, user)).cookie);
    }
    [donor, other, ngo, volunteer] = cookies;
  });
  beforeEach(async () => { await Donation.deleteMany({}); });

  function redacted(data) {
    assert.doesNotMatch(JSON.stringify(data), /pickupAddress|Private entrance|contact|phone|202555010|@example|"(Sam|Pat|Jo|Lee|version|claimant|donor)"/);
  }
  async function summary(...args) {
    const { data } = await request(...args);
    redacted(data);
    return data;
  }
  async function create(fields, owner = donor) {
    const { donation } = await summary(owner, '/donations', 201, food(fields));
    return '/donations/' + donation._id;
  }
  async function action(user, path, name, expected = 200) {
    const { data, status } = await request(user, path + '/' + name, expected, {});
    redacted(data);
    return status;
  }
  const detail = async (user, path) => (await request(user, path)).data.donation;
  const history = async user => (await summary(user, '/me/donations')).donations;
  const impact = user => summary(user, '/me/impact');
  const snapshot = async path => Promise.all([detail(donor, path), history(ngo), impact(donor), impact(ngo)]);

  test('A04 wrong roles cannot mutate available, claimed or completed listings', async () => {
    const path = await create();
    const original = await snapshot(path);
    for (const user of [ngo, volunteer]) {
      if (user === volunteer) await summary(user, '/donations', 403, food());
      await summary(user, path, 403, { version: 0, quantity: 2, declarationAccepted: true }, 'PATCH');
      await action(user, path, 'cancel', 403);
      assert.deepEqual(await history(user), []);
    }
    await action(other, path, 'claim', 403);
    assert.deepEqual(await snapshot(path), original);
    await action(ngo, path, 'claim');
    const claimed = await snapshot(path);
    for (const user of [donor, other]) {
      await action(user, path, 'release', 403);
      await action(user, path, 'collect', 403);
    }
    for (const user of [other, ngo, volunteer]) await action(user, path, 'cancel', 403);
    assert.deepEqual(await snapshot(path), claimed);
    await action(ngo, path, 'collect');
    const collected = await snapshot(path);
    for (const user of [ngo, volunteer]) await action(user, path, 'acknowledge', 403);
    assert.deepEqual(await snapshot(path), collected);
  });

  for (const [id, competing, result] of [['L01', 'cancel', 'cancelled'], ['L02', 'release', 'available']]) {
    for (const order of ['concurrent', 'collect first', competing + ' first']) {
      test(id + ' ' + competing + ' versus collect, ' + order, async () => {
        const path = await create();
        await action(ngo, path, 'claim');
        const initial = await detail(donor, path);
        const compete = status => action(competing === 'cancel' ? donor : ngo, path, competing, status);
        const collect = status => action(ngo, path, 'collect', status);
        let collected;
        if (order === 'concurrent') {
          const statuses = await Promise.all([compete([200, 409]), collect([200, 409])]);
          collected = statuses[1] === 200;
          assert.deepEqual(statuses, collected ? [409, 200] : [200, 409]);
        } else {
          collected = order === 'collect first';
          const [first, second] = collected ? [collect, compete] : [compete, collect];
          await first(200);
          await second(409);
        }
        const row = await detail(donor, path);
        const released = !collected && competing === 'release';
        assert.equal(row.version, initial.version + 1);
        assert.equal(row.status, collected ? 'collected' : result);
        assert.ok(Date.parse(initial.claimedAt));
        assert.equal(row.claimedAt, released ? undefined : initial.claimedAt);
        if (collected) assert.ok(Date.parse(row.collectedAt) >= Date.parse(initial.claimedAt));
        else assert.equal(row.collectedAt, undefined);
        assert.equal(row.pickupAddress, food().pickupAddress);
        assert.deepEqual(row.contact, collected ? { name: 'Jo', phone: '2025550102' } : undefined);
        const recipient = await detail(ngo, path);
        if (collected) {
          assert.equal(recipient.pickupAddress, row.pickupAddress);
          assert.deepEqual(recipient.contact, { name: 'Sam', phone: '2025550100' });
        } else redacted(recipient);
        assert.deepEqual((await history(ngo)).map(r => r.status), released ? [] : [row.status]);
        for (const user of [donor, ngo]) {
          assert.equal((await impact(user)).completedCollections, Number(collected));
        }
      });
    }
  }

  test('L03 repeated transitions leave timestamps, ownership and totals unchanged', async () => {
    for (const sequence of [['claim', 'release', 'cancel'], ['claim', 'collect', 'acknowledge']]) {
      const path = await create();
      for (const name of sequence) {
        const actor = ['cancel', 'acknowledge'].includes(name) ? donor : ngo;
        await action(actor, path, name);
        const saved = await snapshot(path);
        await action(actor, path, name, 409);
        assert.deepEqual(await snapshot(path), saved);
      }
    }
  });

  test('P01 only authorized details disclose pickup data throughout handoffs', async () => {
    const path = await create();
    await summary(donor, path, 200, { version: 0, declarationAccepted: true, quantity: 3 }, 'PATCH');
    for (const step of ['available', 'claim', 'release', 'reclaim', 'cancel']) {
      if (step === 'reclaim') await action(volunteer, path, 'claim');
      else if (step !== 'available') await action(step === 'cancel' ? donor : ngo, path, step);
      const available = ['available', 'release'].includes(step);
      const owner = await detail(donor, path);
      assert.equal(owner.pickupAddress, food().pickupAddress);
      assert.deepEqual(owner.contact, step === 'claim' ? { name: 'Jo', phone: '2025550102' }
        : step === 'reclaim' ? { name: 'Lee', phone: '2025550103' } : undefined);
      for (const user of [donor, ngo, volunteer, other]) {
        const { donations } = await summary(user, '/donations');
        assert.equal(donations.length, Number(available));
        const linked = user === donor || (user === ngo && step === 'claim') ||
          (user === volunteer && ['reclaim', 'cancel'].includes(step));
        assert.equal((await history(user)).length, Number(linked));
        if (user !== donor && (!linked || step === 'cancel')) {
          await summary(user, path, available || linked ? 200 : 404);
        }
      }
    }
  });

  test('V01 input limits and parser failures leave no partial writes', async () => {
    const title = 'x'.repeat(150);
    const path = await create({ title, quantity: 0.125 });
    const initial = await detail(donor, path);
    assert.equal(initial.quantity, 0.125);
    assert.equal(initial.title, title);
    for (const fields of [{ title: undefined }, { description: null }, { title: title + 'x' },
      { quantity: -1 }, { claimant: 'fake' }, { collectedAt: food().pickupEnd }]) {
      await summary(donor, '/donations', 400, food(fields));
      if (fields.title !== undefined || !('title' in fields)) {
        await summary(donor, path, 400, { ...fields, version: 0, declarationAccepted: true }, 'PATCH');
      }
    }
    for (const [raw, code] of [['{', 400], [JSON.stringify(food({ title: 'x'.repeat(32768) })), 413]]) {
      await summary(donor, '/donations', code, raw);
      await summary(donor, path, code, raw, 'PATCH');
    }
    assert.deepEqual(await detail(donor, path), initial);
    assert.equal((await history(donor)).length, 1);
  });

  test('V02 exact expiry, pickup boundaries, UTC offsets and leap days', async t => {
    // MongoDB evaluates $$NOW separately. Freeze Express just behind it so
    // a 1 ms future write is deterministically expired by the database read.
    const now = Date.now() - 5000;
    t.mock.timers.enable({ apis: ['Date'], now });
    const at = ms => new Date(now + ms).toISOString();
    const window = { preparedAt: at(-100), pickupStart: at(-100), pickupEnd: at(0), expiresAt: at(0) };
    for (const fields of [window, { pickupEnd: at(600000), pickupStart: at(600000) },
      { pickupStart: at(-4000000) }, { preparedAt: '2025-02-29T12:00:00+05:30' }]) {
      await summary(donor, '/donations', 400, food(fields));
    }
    assert.deepEqual(await history(donor), []);
    const path = await create({ ...window, pickupEnd: at(1), expiresAt: at(1) });
    t.mock.timers.tick(1);
    const expired = await detail(donor, path);
    assert.equal(expired.expired, true);
    assert.deepEqual((await summary(ngo, '/donations')).donations, []);
    await action(ngo, path, 'claim', 409);
    assert.deepEqual(await detail(donor, path), expired);
    const leap = await create({ preparedAt: '2024-02-29T05:30:00+05:30' });
    assert.equal((await detail(donor, leap)).preparedAt, '2024-02-29T00:00:00.000Z');
    assert.equal((await summary(ngo, '/donations')).donations.length, 1);
    await action(ngo, leap, 'claim');
  });

  test('H01 mixed histories and decimal totals stay isolated across acknowledgement', async () => {
    const available = await create();
    const cancelled = await create();
    await action(ngo, cancelled, 'claim');
    await action(donor, cancelled, 'cancel');
    const separate = await create({ quantity: 99 }, other);
    await action(volunteer, separate, 'claim');
    await action(volunteer, separate, 'collect');
    const paths = [];
    for (const [quantity, unit] of [[0.1, 'KG'], [0.2, 'kg'], [1.5, 'litres']]) {
      const path = await create({ quantity, unit });
      await action(ngo, path, 'claim');
      paths.push(path);
    }
    for (const stage of ['claimed', 'collect', 'acknowledge']) {
      if (stage !== 'claimed') {
        for (const path of paths) await action(stage === 'collect' ? ngo : donor, path, stage);
      }
      for (const user of [donor, ngo, other, volunteer]) {
        const isolated = user === other || user === volunteer;
        const expected = isolated ? [separate] : [cancelled, ...paths];
        if (user === donor) expected.push(available);
        assert.deepEqual((await history(user)).map(row => '/donations/' + row._id).sort(), expected.sort());
        const quantities = isolated ? [{ unit: 'kg', quantity: 99, count: 1 }]
          : stage === 'claimed' ? [] : [{ unit: 'kg', quantity: 0.3, count: 2 }, { unit: 'litres', quantity: 1.5, count: 1 }];
        assert.deepEqual(await impact(user), {
          completedCollections: quantities.reduce((sum, row) => sum + row.count, 0), quantities,
        });
      }
    }
  });
});

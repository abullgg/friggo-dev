import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setServers } from 'node:dns';
import { mock } from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import auth from '../src/auth.js';
import donations from '../src/donations.js';
import Donation from '../src/models/Donation.js';
import User from '../src/models/User.js';

if (process.env.DNS_SERVERS) setServers(process.env.DNS_SERVERS.split(',').map(s => s.trim()));
const dbName = 'phase3_' + randomUUID().slice(0, 24);
const app = express();
app.use('/api/v1/auth', auth);
app.use('/api/v1', donations);
let server;

async function request(cookie, path, status, body, method = body ? 'POST' : 'GET') {
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1' + path;
  const response = await fetch(url, {
    method, headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status);
  assert.doesNotMatch(JSON.stringify(data), /passwordHash|sessionHash|sessionExpiresAt|@example.org/);
  if (path === '/auth/register') return response.headers.get('set-cookie').split(';')[0];
  return data;
}

const readDonation = id => Donation.findById(id).select('+pickupAddress').lean();

async function verifyStaleEdit(id, donor, actor, actions, expectedStatus) {
  const path = '/donations/' + id;
  const original = await readDonation(id);
  const { version } = (await request(donor, path, 200)).donation;
  assert.equal(version, original.__v);
  const competingEdit = actions.includes('edit');
  let committed;
  let paused = false;

  // Pause this PATCH after real validation, while it still holds the original version.
  const validate = Donation.prototype.validate;
  const hook = mock.method(Donation.prototype, 'validate', async function (...args) {
    await validate.apply(this, args);
    if (String(this._id) !== id || paused) return;
    paused = true; // Let the competing PATCH validate and commit normally.
    for (const action of actions) {
      if (action === 'edit') {
        await request(actor, path, 200, { version, quantity: 7, declarationAccepted: true }, 'PATCH');
      } else {
        await request(actor, path + '/' + action, 200, {});
      }
    }
    committed = await readDonation(id);
  });
  try {
    await request(donor, path, 409, { version, quantity: 99, declarationAccepted: true }, 'PATCH');
  } finally {
    hook.mock.restore();
  }
  assert.ok(committed, 'PATCH must reach validation before the competing write');
  assert.equal(committed.status, expectedStatus);
  assert.equal(committed.quantity, competingEdit ? 7 : original.quantity);
  assert.equal(committed.__v, original.__v + actions.length);
  assert.deepEqual(await readDonation(id), committed, 'Stale PATCH changed the committed donation');
  console.log('PASS ' + actions.join(' then ') + ' succeeded, stale PATCH returned 409, record unchanged');
}

async function verify() {
  const contacts = new Map();
  for (const role of ['donor', 'donor', 'ngo', 'volunteer']) {
    const contact = { name: role + ' ' + contacts.size, phone: '202555010' + contacts.size };
    const cookie = await request('', '/auth/register', 201, {
      role, ...contact, email: role + contacts.size + '@example.org',
      password: randomUUID(), city: 'Kolkata', area: 'New Town',
    });
    contacts.set(cookie, contact);
  }
  const [donor, stranger, ngo, volunteer] = contacts.keys();
  const time = minutes => new Date(Date.now() + minutes * 60000).toISOString();
  const food = {
    title: 'Rice', description: 'Sealed packs', category: 'Grains', quantity: 5, unit: 'KG',
    preparedAt: time(-60), storageCondition: 'Dry', expiresAt: time(120),
    city: 'Kolkata', area: 'New Town', pickupAddress: 'Private door 1',
    pickupStart: time(5), pickupEnd: time(60), declarationAccepted: true,
  };
  const create = async fields => (await request(donor, '/donations', 201, { ...food, ...fields })).donation._id;
  const redacted = data => assert.doesNotMatch(JSON.stringify(data), /pickupAddress|Private door|phone|contact|"version"|__v/);
  await request('', '/donations', 401);
  await request(ngo, '/donations', 403, food);
  for (const invalid of [
    { quantity: 0 }, { quantity: '5' }, { declarationAccepted: false }, { donor: 'fake' },
    { version: 0 }, { status: 'claimed' }, { title: ' ' }, { preparedAt: '2026-02-30T12:00:00Z' },
    { expiresAt: time(-1) }, { pickupEnd: time(130) }, { pickupStart: time(65) },
  ]) await request(donor, '/donations', 400, { ...food, ...invalid });
  assert.equal(await Donation.countDocuments(), 0);
  const id = await create();
  const path = '/donations/' + id;
  const action = (user, name, status = 200) => request(user, path + '/' + name, status, {});
  const edit = (user, fields, status) => request(user, path, status, fields, 'PATCH');
  const { version } = (await request(donor, path, 200)).donation;
  assert.equal(version, 0);
  redacted(await request(stranger, path, 200));
  await edit(stranger, { ...food, version }, 403);
  for (const invalid of [undefined, null, '0', -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    await edit(donor, { version: invalid, quantity: 6, declarationAccepted: true }, 400);
  }
  await edit(donor, { version, __v: 2, quantity: 6, declarationAccepted: true }, 400);
  await edit(donor, { version, pickupEnd: time(1), declarationAccepted: true }, 400);
  await edit(donor, { version, quantity: 6, declarationAccepted: true }, 200);
  // A second tab submits only after the first edit has fully committed.
  const saved = await readDonation(id);
  const nextVersion = (await request(donor, path, 200)).donation.version;
  assert.equal(nextVersion, version + 1);
  await edit(donor, { version, quantity: 99, declarationAccepted: true }, 409);
  assert.deepEqual(await readDonation(id), saved);
  console.log('PASS stale form after completed edit rejected, record unchanged');
  const stored = await Donation.findById(id);
  assert.equal(stored.quantity, 6);
  assert.equal(stored.declarationVersion, 'v1');
  assert.ok(stored.declarationAcceptedAt instanceof Date);
  await request(ngo, '/donations/bad', 400);
  await request(ngo, '/donations?limit=101', 400);
  await request(ngo, '/donations?city[$ne]=x', 400);
  const found = await request(ngo, '/donations?city=kolkata&area=new%20town&category=grains', 200);
  assert.equal(found.donations.length, 1);
  redacted(found);
  redacted(await request(ngo, path, 200));
  assert.equal((await request(ngo, '/donations?area=elsewhere', 200)).donations.length, 0);
  console.log('PASS validation, ownership, edit, discovery and redaction');

  await action(donor, 'claim', 403);
  await action(stranger, 'cancel', 403);
  await action(donor, 'acknowledge', 409);
  const recipients = [ngo, volunteer];
  const results = await Promise.all(recipients.map(async cookie => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/v1' + path + '/claim',
      { method: 'POST', headers: { cookie } });
    redacted(await response.json());
    return response.status;
  }));
  assert.deepEqual([...results].sort(), [200, 409]);
  const winner = recipients[results.indexOf(200)];
  const loser = recipients[results.indexOf(409)];
  const claimed = await Donation.findById(id);
  assert.equal(String(claimed.claimant), (await request(winner, '/auth/me', 200)).user.id);
  assert.ok(claimed.claimedAt instanceof Date);
  async function verifyContacts(claimant) {
    for (const [viewer, other] of [[donor, claimant], [claimant, donor]]) {
      const { donation } = await request(viewer, path, 200);
      assert.equal(donation.pickupAddress, food.pickupAddress);
      assert.deepEqual(donation.contact, contacts.get(other));
      assert.equal('version' in donation, viewer === donor);
    }
  }
  await verifyContacts(winner);
  redacted(await request(loser, path, 404));
  redacted(await request(stranger, path, 404));
  await edit(donor, { ...food, version: claimed.__v }, 409);
  await action(loser, 'release', 403);
  await action(loser, 'collect', 403);
  await action(winner, 'release');
  const released = await readDonation(id);
  assert.equal(released.__v, nextVersion + 2);
  await edit(donor, { version: nextVersion, quantity: 99, declarationAccepted: true }, 409);
  assert.deepEqual(await readDonation(id), released);
  console.log('PASS stale form after completed claim and release rejected, record unchanged');
  redacted(await request(winner, path, 200));
  assert.equal((await request(donor, path, 200)).donation.contact, undefined);
  assert.equal((await Donation.findById(id)).claimedAt, undefined);
  assert.equal((await request(winner, '/me/donations', 200)).donations.length, 0);
  console.log('PASS simultaneous claims ' + results.join('/') + ', contact access, locking and release');

  await action(loser, 'claim');
  await verifyContacts(loser);
  redacted(await request(winner, path, 404));
  await action(loser, 'collect');
  await verifyContacts(loser);
  console.log('PASS exact donor and recipient contacts across claim, release, reclaim and collection');
  await action(donor, 'cancel', 409);
  await action(stranger, 'acknowledge', 403);
  await action(donor, 'acknowledge');
  await action(donor, 'acknowledge', 409);
  const completed = await Donation.findById(id);
  assert.ok(completed.acknowledgedAt >= completed.collectedAt);
  for (const unit of ['kg', 'packs']) {
    const other = '/donations/' + await create({ unit });
    await request(loser, other + '/claim', 200, {});
    await request(loser, other + '/collect', 200, {});
  }
  for (const user of [donor, loser]) {
    const impact = await request(user, '/me/impact', 200);
    assert.equal(impact.completedCollections, 3);
    assert.deepEqual(impact.quantities.map(q => [q.unit, q.quantity]), [['kg', 11], ['packs', 5]]);
  }
  assert.equal((await request(winner, '/me/impact', 200)).completedCollections, 0);
  console.log('PASS collection, acknowledgement and personal impact');

  const cancelled = '/donations/' + await create();
  const expired = await create();
  const page = await request(ngo, '/donations?limit=1', 200);
  assert.equal(page.hasMore, true);
  assert.notEqual(page.donations[0]._id, (await request(ngo, '/donations?page=2&limit=1', 200)).donations[0]._id);
  await request(ngo, cancelled + '/claim', 200, {});
  await request(donor, cancelled + '/cancel', 200, {});
  redacted(await request(ngo, cancelled, 200));
  await request(ngo, cancelled + '/collect', 409, {});
  await request(ngo, '/donations/' + expired + '/claim', 200, {});
  // Advance the fixture past expiry without depending on sleep timing.
  await Donation.updateOne({ _id: expired }, { pickupStart: time(-5), pickupEnd: time(-2), expiresAt: time(-1) });
  await request(ngo, '/donations/' + expired + '/release', 200, {});
  const beforeEdit = await readDonation(expired);
  assert.equal(beforeEdit.status, 'available');
  assert.ok(beforeEdit.expiresAt <= Date.now());
  await request(donor, '/donations/' + expired, 409, { version: beforeEdit.__v, quantity: 8, declarationAccepted: true }, 'PATCH');
  assert.deepEqual(await readDonation(expired), beforeEdit, 'Expired PATCH changed the donation');
  console.log('PASS expired donation PATCH returned 409, record unchanged');
  await request(volunteer, '/donations/' + expired + '/claim', 409, {});
  assert.equal((await request(ngo, '/donations', 200)).donations.length, 0);
  const history = await request(donor, '/me/donations', 200);
  assert.ok(history.donations.some(row => row._id === expired && row.expired));
  redacted(history);
  await request(donor, '/donations/' + expired + '/cancel', 200, {});
  console.log('PASS pagination, cancellation, expired release, claim rejection and history');

  await verifyStaleEdit(await create(), donor, donor, ['edit'], 'available');
  await verifyStaleEdit(await create(), donor, ngo, ['claim'], 'claimed');
  await verifyStaleEdit(await create(), donor, donor, ['cancel'], 'cancelled');
  // Status alone cannot protect the edit when a release restores availability.
  await verifyStaleEdit(await create(), donor, volunteer, ['claim', 'release'], 'available');
}

try {
  await mongoose.connect(process.env.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 10000 });
  assert.equal(mongoose.connection.name, dbName);
  await User.init();
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  await verify();
} finally {
  server?.close();
  try {
    if (mongoose.connection.name === dbName && mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      console.log('Removed temporary database', dbName);
    }
  } finally {
    await mongoose.disconnect();
  }
}

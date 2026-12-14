import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import User from '../server/src/models/User.js';

export async function start(t, production = false) {
  process.env.NODE_ENV = production ? 'production' : 'test';
  const mongo = await MongoMemoryServer.create();
  let server;
  t.after(async () => {
    server?.close();
    try { await mongoose.disconnect(); }
    finally { await mongo.stop(); }
  });
  await mongoose.connect(mongo.getUri('phase5_' + randomUUID()));
  await User.init();
  // session.js reads the cookie security setting at import time.
  const app = express();
  app.use('/api/v1/auth', (await import('../server/src/auth.js')).default);
  app.use('/api/v1', (await import('../server/src/donations.js')).default);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

export function account(role, name = role, phone = '2025550100') {
  return { name, phone, role, email: name + '@example.org', password: randomUUID(),
    city: 'Kolkata', area: 'Park Street' };
}

export function food(fields = {}) {
  const time = minutes => new Date(Date.now() + minutes * 60000).toISOString();
  return { title: 'Rice', description: 'Sealed bags', category: 'Grains', quantity: 1, unit: 'kg',
    city: 'Kolkata', area: 'Park Street', pickupAddress: 'Private entrance 17',
    storageCondition: 'Dry', preparedAt: time(-60), pickupStart: time(10),
    pickupEnd: time(60), expiresAt: time(120), declarationAccepted: true, ...fields };
}

export function client(origin) {
  return async (cookie, path, expected = 200, body, method = body === undefined ? 'GET' : 'POST') => {
    const response = await fetch(origin + '/api/v1' + path, {
      method, headers: { cookie, 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json();
    assert.ok([expected].flat().includes(response.status), method + ' ' + path + ' returned ' + response.status);
    assert.doesNotMatch(JSON.stringify(data), /"password(Hash)?"|sessionHash|sessionExpiresAt/);
    const setCookie = response.headers.get('set-cookie');
    if (response.status >= 400) assert.equal(setCookie, null);
    return { data, status: response.status, headers: response.headers, cookie: setCookie?.split(';')[0] };
  };
}

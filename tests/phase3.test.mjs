import test from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

test('Phase 3 regression suite', async t => {
  const mongo = await MongoMemoryServer.create();
  t.after(() => mongo.stop());
  process.env.MONGODB_URI = mongo.getUri();
  process.env.DNS_SERVERS = '';
  await import('../server/scripts/verify-phase-3.js');
});

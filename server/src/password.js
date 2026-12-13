import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const maxConcurrent = 2;
let active = 0;

export class PasswordBusyError extends Error {}

async function derive(password, salt) {
  if (active >= maxConcurrent) throw new PasswordBusyError();
  active++;
  try {
    return await scryptAsync(password, salt, 64, options);
  } finally {
    active--;
  }
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt);
  return salt + ':' + key.toString('hex');
}

export async function matchesPassword(password, hash) {
  // Do the same expensive work for an unknown email.
  const [salt, stored] = hash?.split(':') ?? ['0'.repeat(32), null];
  const key = await derive(password, salt);
  return Boolean(stored) && timingSafeEqual(key, Buffer.from(stored, 'hex'));
}

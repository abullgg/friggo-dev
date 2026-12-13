import { createHash, randomBytes } from 'node:crypto';
import cookie from 'cookie';
import User from './models/User.js';

const lifetime = 7 * 24 * 60 * 60 * 1000;
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1',
};

function digest(token) {
  return createHash('sha256').update(token).digest('hex');
}

function sessionFilter(request) {
  const token = cookie.parse(request.headers.cookie || '').session;
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return { sessionHash: digest(token), sessionExpiresAt: { $gt: new Date() } };
}

export async function startSession(user, response) {
  const token = randomBytes(32).toString('hex');
  user.sessionHash = digest(token);
  user.sessionExpiresAt = new Date(Date.now() + lifetime);
  await user.save();
  response.cookie('session', token, { ...cookieOptions, maxAge: lifetime });
}

export async function logout(request, response) {
  const filter = sessionFilter(request);
  if (filter) {
    await User.updateOne(filter, { $unset: { sessionHash: 1, sessionExpiresAt: 1 } });
  }
  response.clearCookie('session', cookieOptions).status(204).end();
}

export async function requireUser(request, response, next) {
  try {
    const filter = sessionFilter(request);
    const user = filter && await User.findOne(filter);
    if (!user) return response.status(401).json({ error: 'Authentication required.' });
    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

import express from 'express';
import mongoose from 'mongoose';
import User, { emailPattern, roles } from './models/User.js';
import { hashPassword, matchesPassword, PasswordBusyError } from './password.js';
import { logout, requireUser, startSession } from './session.js';

const auth = express.Router();

function limitAttempts(maxAttempts) {
  const attempts = new Map();
  let resetAt = 0;

  return (request, response, next) => {
    const now = Date.now();
    if (now >= resetAt) {
      attempts.clear();
      resetAt = now + 60_000;
    }
    const count = attempts.get(request.ip) || 0;
    if (count >= maxAttempts) {
      response.set('Retry-After', String(Math.ceil((resetAt - now) / 1000)));
      return response.status(429).json({ error: 'Too many attempts. Try again later.' });
    }
    attempts.set(request.ip, count + 1);
    next();
  };
}

auth.use((request, response, next) => {
  response.set('Cache-Control', 'no-store');
  if (request.method === 'POST') {
    if (request.get('Sec-Fetch-Site') === 'cross-site') {
      return response.status(403).json({ error: 'Cross-site request denied.' });
    }
    if (!request.is('application/json')) {
      return response.status(415).json({ error: 'Expected a JSON body.' });
    }
  }
  next();
});
const parseBody = express.json({ limit: '8kb' });

function validateCredentials(request, response, next) {
  const { email, password } = request.body;
  if (typeof email !== 'string' || email.length > 254 || !emailPattern.test(email.trim()) ||
      typeof password !== 'string' || password.length < 8 || password.length > 128 ||
      !password.trim()) {
    return response.status(400).json({ error: 'Provide a valid email and an 8-128 character password.' });
  }
  request.body.email = email.trim().toLowerCase();
  next();
}

async function register(request, response) {
  const { name, email, password, role, phone, city, area } = request.body;
  if (![name, phone, city, area].every(value => typeof value === 'string' && value.trim()) ||
      !roles.includes(role)) {
    return response.status(400).json({ error: 'Provide name, phone, city, area and a valid role.' });
  }
  const user = new User({ name, email, role, phone, city, area });
  await user.validate(['name', 'email', 'role', 'phone', 'city', 'area']);
  user.passwordHash = await hashPassword(password);
  await startSession(user, response);
  response.status(201).json({ user });
}

async function login(request, response) {
  const { email, password } = request.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!await matchesPassword(password, user?.passwordHash)) {
    return response.status(401).json({ error: 'Incorrect email or password.' });
  }
  await startSession(user, response);
  response.json({ user });
}

// Express 4 needs rejected promises forwarded to the error handler.
const handle = handler => (request, response, next) => handler(request, response).catch(next);

auth.post('/register', limitAttempts(5), parseBody, validateCredentials, handle(register));
auth.post('/login', limitAttempts(10), parseBody, validateCredentials, handle(login));
auth.post('/logout', parseBody, handle(logout));
auth.get('/me', requireUser, (request, response) => response.json({ user: request.user }));

auth.use((error, _request, response, _next) => {
  if (error instanceof PasswordBusyError) {
    response.set('Retry-After', '1');
    return response.status(503).json({ error: 'Authentication busy. Try again shortly.' });
  }
  if (error.code === 11000) {
    return response.status(409).json({ error: 'Email already registered.' });
  }
  if (error instanceof mongoose.Error.ValidationError) {
    return response.status(400).json({ error: 'Invalid registration fields.', fields: Object.keys(error.errors) });
  }
  if (error.status >= 400 && error.status < 500) {
    return response.status(error.status).json({ error: 'Invalid request body.' });
  }
  response.status(500).json({ error: 'Unable to complete authentication.' });
});

export default auth;

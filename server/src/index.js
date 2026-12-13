import 'dotenv/config';
import { setServers } from 'node:dns';
import express from 'express';
import mongoose from 'mongoose';
import auth from './auth.js';
import donations from './donations.js';
import User from './models/User.js';

const port = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI;

if (process.env.DNS_SERVERS) {
  setServers(process.env.DNS_SERVERS.split(',').map((server) => server.trim()));
}

if (!mongoUri) {
  console.error('MONGODB_URI is required. See server/.env.example.');
  process.exit(1);
}

const app = express();
app.use('/api/v1/auth', auth);
app.use('/api/v1', donations);

app.get('/health', (_request, response) => {
  const connected = mongoose.connection.readyState === 1;
  response.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'unavailable',
    database: connected ? 'connected' : 'disconnected',
  });
});

try {
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  await User.init();
  console.log('Connected to MongoDB');
  app.listen(port, () => console.log(`Server listening on port ${port}`));
} catch (error) {
  console.error('Failed to start server:', error.message);
  process.exit(1);
}

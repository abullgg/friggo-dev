import express from 'express';
import mongoose from 'mongoose';
import { requireUser } from './session.js';
import Donation from './models/Donation.js';
import User from './models/User.js';
import { listingFields, listOptions } from './donationInput.js';

const router = express.Router();
const handle = handler => (req, res, next) => handler(req, res).catch(next);
const unexpired = { $expr: { $gt: ['$expiresAt', '$$NOW'] } };
const forbidden = res => res.status(403).json({ error: 'Action not permitted.' });
const missing = res => res.status(404).json({ error: 'Donation not found.' });
const conflict = res => res.status(409).json({ error: 'Donation expired or state changed.' });

router.use(['/donations', '/me/donations', '/me/impact'], (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (['POST', 'PATCH'].includes(req.method)) {
    if (req.get('Sec-Fetch-Site') === 'cross-site') return forbidden(res);
    if (req.get('Content-Length') !== '0' && req.is('application/json') === false) {
      return res.status(415).json({ error: 'Expected JSON.' });
    }
  }
  next();
}, requireUser, express.json({ limit: '32kb' }));

router.param('id', (_req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ error: 'Invalid donation ID.' });
  }
  next();
});

// Lists and write responses always use the model's redacted JSON.
function summary(donation) {
  const { __v, donor, claimant, ...data } = donation.toJSON();
  return { ...data, expired: donation.expiresAt <= Date.now() };
}

function personalFilter(user) {
  return user.role === 'donor' ? { donor: user._id } : { claimant: user._id };
}

function list(discovery) {
  return handle(async (req, res) => {
    const options = listOptions(req.query, discovery);
    if (!options) return res.status(400).json({ error: 'Invalid filters or pagination.' });
    const { filters, page, limit } = options;
    const filter = discovery
      ? { ...filters, status: 'available', ...unexpired }
      : personalFilter(req.user);
    const rows = await Donation.find(filter).collation({ locale: 'en', strength: 2 })
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit + 1);
    res.json({ donations: rows.slice(0, limit).map(summary), page, limit, hasMore: rows.length > limit });
  });
}

router.get('/donations', list(true));
router.get('/me/donations', list(false));
router.get('/me/impact', handle(async (req, res) => {
  const quantities = await Donation.aggregate([
    { $match: { ...personalFilter(req.user), status: 'collected' } },
    // Sum decimal quantities before converting the total back to a JSON number.
    { $group: { _id: { $toLower: '$unit' },
      quantity: { $sum: { $toDecimal: { $toString: '$quantity' } } }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, unit: '$_id', quantity: { $toDouble: '$quantity' }, count: 1 } },
  ]);
  const completedCollections = quantities.reduce((total, row) => total + row.count, 0);
  res.json({ completedCollections, quantities });
}));

router.get('/donations/:id', handle(async (req, res) => {
  const row = await Donation.findById(req.params.id).select('+pickupAddress');
  if (!row) return missing(res);
  const donation = summary(row);
  if (row.canViewPrivateDetails(req.user)) {
    donation.pickupAddress = row.pickupAddress;
    if (row.donor.equals(req.user._id)) donation.version = row.__v;
    const other = req.user.role === 'donor' ? row.claimant : row.donor;
    if (other && ['claimed', 'collected'].includes(row.status)) {
      donation.contact = await User.findById(other).select('name phone -_id').lean();
    }
  } else if (!row.claimant?.equals(req.user._id) &&
             (row.status !== 'available' || donation.expired)) {
    return missing(res);
  }
  res.json({ donation });
}));

async function saveListing(req, res) {
  if (req.user.role !== 'donor') return forbidden(res);
  const { version, ...changes } = req.body;
  if (req.params.id && (!Number.isSafeInteger(version) || version < 0)) {
    return res.status(400).json({ error: 'Supply the original donation version.' });
  }
  // Version is a precondition for edits, never a writable field.
  const fields = listingFields(req.params.id ? changes : req.body);
  if (!fields) {
    return res.status(400).json({ error: 'Provide valid listing fields and accept the declaration.' });
  }
  if (!req.params.id) {
    const row = await Donation.create({ ...fields, donor: req.user._id });
    return res.status(201).json({ donation: summary(row) });
  }
  const row = await Donation.findById(req.params.id).select('+pickupAddress');
  if (!row) return missing(res);
  if (!row.donor.equals(req.user._id)) return forbidden(res);
  if (row.__v !== version || row.status !== 'available' || row.expiresAt <= Date.now()) return conflict(res);

  // Validate the merged window using the document hook. Guard against intervening writes.
  row.set(fields);
  await row.validate();
  const updated = await Donation.findOneAndUpdate(
    { _id: row._id, donor: req.user._id, status: 'available', __v: version, ...unexpired },
    { $set: fields, $inc: { __v: 1 } }, { new: true },
  );
  if (!updated) return conflict(res);
  res.json({ donation: summary(updated) });
}

router.post('/donations', handle(saveListing));
router.patch('/donations/:id', handle(saveListing));

function transition(owner, conditions, changes) {
  return handle(async (req, res) => {
    if (owner === 'donor' ? req.user.role !== 'donor' : !['ngo', 'volunteer'].includes(req.user.role)) {
      return forbidden(res);
    }
    if (Array.isArray(req.body) || Object.keys(req.body || {}).length) {
      return res.status(400).json({ error: 'This action takes no fields.' });
    }
    const filter = { _id: req.params.id, ...conditions };
    if (owner) filter[owner] = req.user._id;
    const row = await Donation.findOneAndUpdate(filter,
      { ...changes(req.user), $inc: { __v: 1 } }, { new: true });
    if (row) return res.json({ donation: summary(row) });

    // Only diagnose a failed write. Never read before deciding who wins a claim.
    const existing = await Donation.findById(req.params.id).select('donor claimant');
    if (!existing) return missing(res);
    if (owner && existing[owner] && !existing[owner].equals(req.user._id)) return forbidden(res);
    return conflict(res);
  });
}

router.post('/donations/:id/claim', transition(null, { status: 'available', ...unexpired }, user => ({
  $set: { status: 'claimed', claimant: user._id }, $currentDate: { claimedAt: true },
})));
router.post('/donations/:id/release', transition('claimant', { status: 'claimed' }, () => ({
  $set: { status: 'available' }, $unset: { claimant: 1, claimedAt: 1 },
})));
router.post('/donations/:id/collect', transition('claimant', { status: 'claimed' }, () => ({
  $set: { status: 'collected' }, $currentDate: { collectedAt: true },
})));
router.post('/donations/:id/cancel', transition('donor', {
  status: { $in: ['available', 'claimed'] },
}, () => ({ $set: { status: 'cancelled' } })));
router.post('/donations/:id/acknowledge', transition('donor', {
  status: 'collected', acknowledgedAt: null,
}, () => ({ $currentDate: { acknowledgedAt: true } })));

router.use((error, _req, res, _next) => {
  if (error instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ error: 'Invalid donation fields.', fields: Object.keys(error.errors) });
  }
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Invalid request body.' });
  }
  res.status(500).json({ error: 'Unable to complete donation request.' });
});

export default router;

import mongoose from 'mongoose';

const text = (maxlength) => ({ type: String, required: true, trim: true, maxlength });
const userRef = { type: mongoose.Schema.Types.ObjectId, ref: 'User' };

const donationSchema = new mongoose.Schema({
  donor: { ...userRef, required: true, immutable: true },
  title: text(150),
  description: text(2000),
  category: text(60),
  quantity: { type: Number, required: true, validate: value => Number.isFinite(value) && value > 0 },
  unit: text(30),
  preparedAt: { type: Date, required: true },
  storageCondition: text(300),
  expiresAt: { type: Date, required: true },
  city: text(100),
  area: text(100),
  pickupAddress: { ...text(500), select: false },
  pickupStart: { type: Date, required: true },
  pickupEnd: { type: Date, required: true },
  status: {
    type: String, required: true, default: 'available',
    enum: ['available', 'claimed', 'collected', 'cancelled'],
  },
  claimant: userRef,
  declarationVersion: text(40),
  declarationAcceptedAt: { type: Date, required: true },
  claimedAt: Date,
  collectedAt: Date,
  acknowledgedAt: Date,
}, {
  timestamps: true,
  toJSON: {
    transform(_doc, data) {
      delete data.pickupAddress;
      return data;
    },
  },
});

donationSchema.pre('validate', function () {
  const now = Date.now();
  if (this.preparedAt >= this.expiresAt ||
      (this.isModified('expiresAt') && this.expiresAt <= now)) {
    this.invalidate('expiresAt', 'Expiry must follow preparation and be in the future.');
  }
  if (this.pickupStart < this.preparedAt || this.pickupStart >= this.pickupEnd ||
      this.pickupEnd > this.expiresAt) {
    this.invalidate('pickupEnd', 'Pickup must start and end between preparation and expiry.');
  }
  if (this.declarationAcceptedAt > now) {
    this.invalidate('declarationAcceptedAt', 'Acceptance cannot be in the future.');
  }
  if (this.isNew && this.status !== 'available') {
    this.invalidate('status', 'Donations must start available.');
  }
  const hasClaim = this.status === 'claimed' || this.status === 'collected';
  if (hasClaim && (!this.claimant || !this.claimedAt || this.claimant.equals(this.donor))) {
    this.invalidate('claimant', 'A separate claimant and claim time are required.');
  }
  if (this.status === 'available' && (this.claimant || this.claimedAt)) {
    this.invalidate('claimant', 'Available donations cannot have a claim.');
  }
  if ((this.status === 'collected') !== Boolean(this.collectedAt) ||
      (this.acknowledgedAt && !this.collectedAt)) {
    this.invalidate('collectedAt', 'Collection details must match the status.');
  }
});

donationSchema.methods.canViewPrivateDetails = function (user) {
  if (!user) return false;
  if (user.role === 'donor') return this.donor.equals(user._id);
  return ['ngo', 'volunteer'].includes(user.role) &&
    ['claimed', 'collected'].includes(this.status) && this.claimant?.equals(user._id);
};

export default mongoose.model('Donation', donationSchema);

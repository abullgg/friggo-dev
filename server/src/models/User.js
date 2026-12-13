import mongoose from 'mongoose';

export const roles = ['donor', 'ngo', 'volunteer'];
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: {
    type: String, required: true, unique: true, trim: true, lowercase: true,
    match: emailPattern, maxlength: 254, select: false,
  },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: roles, immutable: true },
  phone: { type: String, required: true, trim: true, match: /^\+?\d{7,15}$/, select: false },
  city: { type: String, required: true, trim: true, maxlength: 100 },
  area: { type: String, required: true, trim: true, maxlength: 100 },
  sessionHash: { type: String, select: false, index: true },
  sessionExpiresAt: { type: Date, select: false },
}, {
  timestamps: true,
  toJSON: {
    transform(_doc, { _id, name, role, city, area }) {
      return { id: _id, name, role, city, area };
    },
  },
});

export default mongoose.model('User', userSchema);

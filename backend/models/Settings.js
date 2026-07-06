const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  shopName: { type: String, default: 'JK Traders' },
  currency: { type: String, default: '₹' },
  darkMode: { type: Boolean, default: false },
  monthlyTarget: { type: Number, default: 50000 },
  adminPins: { type: Object, default: {} }
}, { timestamps: true });

module.exports = mongoose.model('Settings', settingsSchema);

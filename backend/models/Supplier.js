const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phone: { type: String },
  address: { type: String },
  weeklyDueDay: { type: String, default: 'Monday' },
  isDeleted: { type: Boolean, default: false },
  deletedBy: { type: String },
  deletedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Supplier', supplierSchema);

const mongoose = require('mongoose');

const customerTransactionSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  type: { type: String, required: true }, // 'DUE_ADDED', 'PARTIAL_PAYMENT', 'FULL_PAYMENT', 'ADJUSTMENT'
  amount: { type: Number, required: true },
  notes: { type: String },
  addedBy: { type: String, default: 'admin' },
  linkedOcrDoc: { type: String },
  date: { type: String, required: true }, // YYYY-MM-DD
  time: { type: String }, // HH:MM:SS
  isDeleted: { type: Boolean, default: false },
  deletedBy: { type: String },
  deletedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('CustomerTransaction', customerTransactionSchema);

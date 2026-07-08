const mongoose = require('mongoose');

const customerTransactionSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  type: { type: String, required: true }, // 'DUE_ADDED', 'PARTIAL_PAYMENT', 'FULL_PAYMENT', 'ADJUSTMENT'
  amount: { type: Number, required: true },
  notes: { type: String },
  addedBy: { type: String, default: 'admin' },
  date: { type: String, required: true }, // YYYY-MM-DD
  time: { type: String } // HH:MM:SS
}, { timestamps: true });

module.exports = mongoose.model('CustomerTransaction', customerTransactionSchema);

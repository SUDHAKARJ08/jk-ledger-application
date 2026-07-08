const mongoose = require('mongoose');

const supplierTransactionSchema = new mongoose.Schema({
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  type: { type: String, required: true }, // 'BILL_ADDED', 'PAYMENT', 'ADJUSTMENT'
  amount: { type: Number, required: true },
  notes: { type: String },
  addedBy: { type: String, default: 'admin' },
  date: { type: String, required: true } // YYYY-MM-DD
}, { timestamps: true });

module.exports = mongoose.model('SupplierTransaction', supplierTransactionSchema);

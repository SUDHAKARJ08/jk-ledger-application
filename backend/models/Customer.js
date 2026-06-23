const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phone: { type: String },
  address: { type: String },
  notes: { type: String },
  isStar: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },
  deletedBy: { type: String },
  deletedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Customer', customerSchema);

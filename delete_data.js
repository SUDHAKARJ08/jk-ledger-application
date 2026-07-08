require('dotenv').config({ path: './backend/.env' });
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shop_ledger';

mongoose.connect(MONGODB_URI)
  .then(async () => {
    console.log('✅ Connected to MongoDB for cleanup');
    const Customer = require('./backend/models/Customer');
    const SupplierTransaction = require('./backend/models/SupplierTransaction');

    const custResult = await Customer.deleteMany({});
    console.log(`Deleted ${custResult.deletedCount} customers.`);

    const supTxResult = await SupplierTransaction.deleteMany({});
    console.log(`Deleted ${supTxResult.deletedCount} supplier transactions.`);

    mongoose.disconnect();
  })
  .catch(err => {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  });

require('dotenv').config();
const dns = require('dns');
// Set DNS servers to resolve MongoDB Atlas SRV records properly
dns.setServers(['8.8.8.8', '1.1.1.1']);
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Increased limit for OCR images

// Database connection
// By default, it will try to connect to a local MongoDB instance. 
// The user should set MONGO_URI in a .env file to use a cloud database like MongoDB Atlas.
const MONGODB_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shop_ledger';

mongoose.connect(MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Routes
app.use('/api', require('./routes/api'));

// Basic health check
app.get('/', (req, res) => {
  res.send('JK Traders Ledger API is running');
});

const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on port ${PORT}`);
  });
}

module.exports = app;

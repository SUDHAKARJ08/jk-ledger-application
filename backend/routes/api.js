const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const CustomerTransaction = require('../models/CustomerTransaction');
const Supplier = require('../models/Supplier');
const SupplierTransaction = require('../models/SupplierTransaction');
const Settings = require('../models/Settings');

// --- CUSTOMERS ---

// Get all customers with calculated balances
router.get('/customers', async (req, res) => {
  try {
    const customers = await Customer.find({ isDeleted: false });
    const transactions = await CustomerTransaction.find({ isDeleted: false });
    
    const customersWithBalance = customers.map(customer => {
      const custTxs = transactions.filter(t => t.customerId.toString() === customer._id.toString());
      
      const pendingAmount = custTxs.reduce((sum, tx) => {
        if (tx.type === 'DUE_ADDED') return sum + tx.amount;
        if (tx.type === 'PARTIAL_PAYMENT' || tx.type === 'FULL_PAYMENT') return sum - tx.amount;
        if (tx.type === 'ADJUSTMENT') return sum + tx.amount;
        return sum;
      }, 0);

      const sortedTxs = [...custTxs].sort((a, b) => new Date(b.date) - new Date(a.date));
      const lastActivityDate = sortedTxs.length > 0 ? sortedTxs[0].date : (customer.createdAt ? customer.createdAt.toISOString().split('T')[0] : 'N/A');

      return {
        ...customer.toObject(),
        id: customer._id.toString(), // Map _id to id for frontend
        pendingAmount,
        lastActivityDate
      };
    });

    res.json(customersWithBalance);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/customers', async (req, res) => {
  try {
    const newCustomer = new Customer(req.body);
    const saved = await newCustomer.save();
    res.json({ ...saved.toObject(), id: saved._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/customers/:id', async (req, res) => {
  try {
    const updated = await Customer.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ ...updated.toObject(), id: updated._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/customers/:id', async (req, res) => {
  try {
    const deleted = await Customer.findByIdAndUpdate(req.params.id, { isDeleted: true, deletedBy: req.body.deletedBy, deletedAt: new Date() }, { new: true });
    res.json({ ...deleted.toObject(), id: deleted._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CUSTOMER TRANSACTIONS ---

router.get('/customers/:id/transactions', async (req, res) => {
  try {
    const txs = await CustomerTransaction.find({ customerId: req.params.id, isDeleted: false })
      .sort({ date: -1, time: -1 });
    
    res.json(txs.map(t => ({ ...t.toObject(), id: t._id.toString() })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/customers/:id/transactions', async (req, res) => {
  try {
    const newTx = new CustomerTransaction({
      ...req.body,
      customerId: req.params.id,
      date: new Date().toISOString().split('T')[0]
    });
    const saved = await newTx.save();
    res.json({ ...saved.toObject(), id: saved._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- SUPPLIERS ---

router.get('/suppliers', async (req, res) => {
  try {
    const suppliers = await Supplier.find({ isDeleted: false });
    const transactions = await SupplierTransaction.find({ isDeleted: false });
    
    const suppliersWithBalance = suppliers.map(supplier => {
      const supTxs = transactions.filter(t => t.supplierId.toString() === supplier._id.toString());
      
      const pendingAmount = supTxs.reduce((sum, tx) => {
        if (tx.type === 'BILL_ADDED') return sum + tx.amount;
        if (tx.type === 'PAYMENT') return sum - tx.amount;
        if (tx.type === 'ADJUSTMENT') return sum + tx.amount;
        return sum;
      }, 0);

      const sortedTxs = [...supTxs].sort((a, b) => new Date(b.date) - new Date(a.date));
      const lastActivityDate = sortedTxs.length > 0 ? sortedTxs[0].date : (supplier.createdAt ? supplier.createdAt.toISOString().split('T')[0] : 'N/A');

      return {
        ...supplier.toObject(),
        id: supplier._id.toString(),
        payableAmount: pendingAmount,
        lastActivityDate
      };
    });

    res.json(suppliersWithBalance);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/suppliers', async (req, res) => {
  try {
    const newSupplier = new Supplier(req.body);
    const saved = await newSupplier.save();
    res.json({ ...saved.toObject(), id: saved._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/suppliers/:id', async (req, res) => {
  try {
    const updated = await Supplier.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ ...updated.toObject(), id: updated._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/suppliers/:id', async (req, res) => {
  try {
    const deleted = await Supplier.findByIdAndUpdate(req.params.id, { isDeleted: true, deletedBy: req.body.deletedBy, deletedAt: new Date() }, { new: true });
    res.json({ ...deleted.toObject(), id: deleted._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- SUPPLIER TRANSACTIONS ---

router.get('/suppliers/:id/transactions', async (req, res) => {
  try {
    const txs = await SupplierTransaction.find({ supplierId: req.params.id, isDeleted: false })
      .sort({ date: -1, time: -1 });
    res.json(txs.map(t => ({ ...t.toObject(), id: t._id.toString() })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/suppliers/:id/transactions', async (req, res) => {
  try {
    const newTx = new SupplierTransaction({
      ...req.body,
      supplierId: req.params.id,
      date: new Date().toISOString().split('T')[0]
    });
    const saved = await newTx.save();
    res.json({ ...saved.toObject(), id: saved._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- SYSTEM / UTILITIES ---

router.get('/settings', async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = new Settings({});
      await settings.save();
    }
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/settings', async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = new Settings(req.body);
    } else {
      Object.assign(settings, req.body);
    }
    const saved = await settings.save();
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/reset', async (req, res) => {
  try {
    await Customer.deleteMany({});
    await CustomerTransaction.deleteMany({});
    await Supplier.deleteMany({});
    await SupplierTransaction.deleteMany({});
    await Settings.deleteMany({});
    res.json({ success: true, message: 'Database reset successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

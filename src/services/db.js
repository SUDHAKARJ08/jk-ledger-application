import { Platform } from 'react-native';

let SQLite = null;
let nativeDb = null;

// Dynamically import SQLite only on native platforms
if (Platform.OS !== 'web') {
  try {
    SQLite = require('expo-sqlite');
  } catch (err) {
    console.warn('SQLite failed to load, falling back to mock database', err);
  }
}

// -----------------------------------------------------------------------------
// WEB OR FALLBACK STORAGE (LocalStorage-based)
// -----------------------------------------------------------------------------
const WEB_STORAGE_KEYS = {
  ADMINS: 'shop_ledger_admins',
  CUSTOMERS: 'shop_ledger_customers',
  CUSTOMER_TX: 'shop_ledger_customer_transactions',
  SUPPLIERS: 'shop_ledger_suppliers',
  SUPPLIER_TX: 'shop_ledger_supplier_transactions',
  REMINDERS: 'shop_ledger_reminders',
  AUDIT_LOGS: 'shop_ledger_audit_logs',
  OCR_DOCS: 'shop_ledger_ocr_documents',
  SETTINGS: 'shop_ledger_settings',
};

const defaultAdmins = [
  { username: 'jayakumar', pin: '1234', name: 'Jayakumar' },
  { username: 'sudhakar', pin: '1234', name: 'Sudhakar' },
  { username: 'dhivakar', pin: '1234', name: 'Dhivakar' },
];

const defaultSettings = {
  currency: '₹',
  shopName: 'JK Traders',
  darkMode: false,
  supabaseUrl: '',
  supabaseKey: '',
};

function getWebData(key, defaultVal = []) {
  try {
    const val = localStorage.getItem(key);
    return val ? JSON.parse(val) : defaultVal;
  } catch (e) {
    console.error(`Error loading key ${key}:`, e);
    return defaultVal;
  }
}

function setWebData(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.error(`Error saving key ${key}:`, e);
  }
}

// Helper to generate UUID-like IDs
function generateId() {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

// -----------------------------------------------------------------------------
// NATIVE SQLITE SERVICE
// -----------------------------------------------------------------------------
async function initNativeDb() {
  if (!SQLite) return false;
  try {
    nativeDb = await SQLite.openDatabaseAsync('shop_ledger.db');
    
    // Create admins table
    await nativeDb.execAsync(`
      CREATE TABLE IF NOT EXISTS admins (
        username TEXT PRIMARY KEY,
        pin TEXT,
        name TEXT
      );
      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT,
        phone TEXT,
        address TEXT,
        notes TEXT,
        isStar INTEGER DEFAULT 0,
        createdDate TEXT,
        isDeleted INTEGER DEFAULT 0,
        deletedBy TEXT,
        deletedAt TEXT
      );
      CREATE TABLE IF NOT EXISTS customer_transactions (
        id TEXT PRIMARY KEY,
        customerId TEXT,
        type TEXT,
        amount REAL,
        notes TEXT,
        addedBy TEXT,
        linkedOcrDoc TEXT,
        date TEXT,
        time TEXT,
        isDeleted INTEGER DEFAULT 0,
        deletedBy TEXT,
        deletedAt TEXT
      );
      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY,
        name TEXT,
        phone TEXT,
        address TEXT,
        weeklyDueDay TEXT,
        isDeleted INTEGER DEFAULT 0,
        deletedBy TEXT,
        deletedAt TEXT
      );
      CREATE TABLE IF NOT EXISTS supplier_transactions (
        id TEXT PRIMARY KEY,
        supplierId TEXT,
        type TEXT,
        amount REAL,
        notes TEXT,
        addedBy TEXT,
        date TEXT,
        isDeleted INTEGER DEFAULT 0,
        deletedBy TEXT,
        deletedAt TEXT
      );
      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        type TEXT,
        refId TEXT,
        title TEXT,
        dueDate TEXT,
        amount REAL,
        status TEXT DEFAULT 'pending'
      );
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        operation TEXT,
        entity TEXT,
        entityId TEXT,
        oldValue TEXT,
        newValue TEXT,
        editedBy TEXT,
        timestamp TEXT
      );
      CREATE TABLE IF NOT EXISTS ocr_docs (
        id TEXT PRIMARY KEY,
        imageUri TEXT,
        rawText TEXT,
        parsedData TEXT,
        createdDate TEXT
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );
    `);

    // Seed default admins
    const existingAdmins = await nativeDb.getAllAsync('SELECT * FROM admins');
    if (existingAdmins.length === 0) {
      for (const admin of defaultAdmins) {
        await nativeDb.runAsync(
          'INSERT INTO admins (username, pin, name) VALUES (?, ?, ?)',
          [admin.username, admin.pin, admin.name]
        );
      }
    }

    // Seed default settings
    const existingSettings = await nativeDb.getAllAsync('SELECT * FROM settings');
    if (existingSettings.length === 0) {
      for (const [k, v] of Object.entries(defaultSettings)) {
        await nativeDb.runAsync(
          'INSERT INTO settings (key, value) VALUES (?, ?)',
          [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]
        );
      }
    }

    return true;
  } catch (err) {
    console.error('Native database initialization error:', err);
    return false;
  }
}

// -----------------------------------------------------------------------------
// CORE INTERFACES (Dual Engine Wrapper)
// -----------------------------------------------------------------------------
export const dbService = {
  isWeb: Platform.OS === 'web' || !SQLite,

  async initialize() {
    if (this.isWeb) {
      // Seed Web Storage
      const admins = getWebData(WEB_STORAGE_KEYS.ADMINS);
      if (admins.length === 0) {
        setWebData(WEB_STORAGE_KEYS.ADMINS, defaultAdmins);
      }
      const settings = localStorage.getItem(WEB_STORAGE_KEYS.SETTINGS);
      if (!settings) {
        setWebData(WEB_STORAGE_KEYS.SETTINGS, defaultSettings);
      }
      return true;
    } else {
      return await initNativeDb();
    }
  },

  // ----------------------------------------
  // ADMIN AUTHENTICATION
  // ----------------------------------------
  async verifyAdmin(username, pin) {
    if (this.isWeb) {
      const admins = getWebData(WEB_STORAGE_KEYS.ADMINS);
      const match = admins.find(u => u.username.toLowerCase() === username.toLowerCase() && u.pin === pin);
      return match ? { username: match.username, name: match.name } : null;
    } else {
      const result = await nativeDb.getFirstAsync(
        'SELECT * FROM admins WHERE LOWER(username) = LOWER(?) AND pin = ?',
        [username, pin]
      );
      return result ? { username: result.username, name: result.name } : null;
    }
  },

  async updateAdminPin(username, newPin) {
    if (this.isWeb) {
      const admins = getWebData(WEB_STORAGE_KEYS.ADMINS);
      const updated = admins.map(a => a.username === username ? { ...a, pin: newPin } : a);
      setWebData(WEB_STORAGE_KEYS.ADMINS, updated);
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE admins SET pin = ? WHERE username = ?',
        [newPin, username]
      );
      return true;
    }
  },

  // ----------------------------------------
  // CUSTOMER MANAGEMENT
  // ----------------------------------------
  async getCustomers() {
    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.CUSTOMERS);
      const txs = getWebData(WEB_STORAGE_KEYS.CUSTOMER_TX);
      
      // Calculate balances on the fly
      return list
        .filter(c => !c.isDeleted)
        .map(customer => {
          const custTxs = txs.filter(t => t.customerId === customer.id && !t.isDeleted);
          const balance = custTxs.reduce((sum, tx) => {
            if (tx.type === 'DUE_ADDED') return sum + tx.amount;
            if (tx.type === 'PARTIAL_PAYMENT' || tx.type === 'FULL_PAYMENT') return sum - tx.amount;
            if (tx.type === 'ADJUSTMENT') return sum + tx.amount; // Positive or negative
            return sum;
          }, 0);

          const lastTx = custTxs.length > 0 ? custTxs[custTxs.length - 1] : null;

          return {
            ...customer,
            pendingAmount: balance,
            lastActivityDate: lastTx ? lastTx.date : customer.createdDate,
          };
        });
    } else {
      // Dynamic balance computation via SQL JOIN
      const customers = await nativeDb.getAllAsync(`
        SELECT c.*, 
        (
          SELECT COALESCE(SUM(
            CASE 
              WHEN t.type = 'DUE_ADDED' THEN t.amount 
              WHEN t.type = 'PARTIAL_PAYMENT' THEN -t.amount 
              WHEN t.type = 'FULL_PAYMENT' THEN -t.amount
              WHEN t.type = 'ADJUSTMENT' THEN t.amount
              ELSE 0 
            END
          ), 0)
          FROM customer_transactions t 
          WHERE t.customerId = c.id AND t.isDeleted = 0
        ) as pendingAmount,
        (
          SELECT COALESCE(MAX(t.date), c.createdDate)
          FROM customer_transactions t 
          WHERE t.customerId = c.id AND t.isDeleted = 0
        ) as lastActivityDate
        FROM customers c 
        WHERE c.isDeleted = 0
      `);
      return customers.map(c => ({
        ...c,
        isStar: !!c.isStar,
      }));
    }
  },

  async addCustomer({ name, phone, address, notes, isStar = false }) {
    const id = generateId();
    const createdDate = new Date().toISOString().split('T')[0];
    const customer = {
      id,
      name,
      phone: phone || '',
      address: address || '',
      notes: notes || '',
      isStar: isStar ? 1 : 0,
      createdDate,
      isDeleted: 0,
    };

    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.CUSTOMERS);
      list.push(customer);
      setWebData(WEB_STORAGE_KEYS.CUSTOMERS, list);
      return customer;
    } else {
      await nativeDb.runAsync(
        'INSERT INTO customers (id, name, phone, address, notes, isStar, createdDate) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [customer.id, customer.name, customer.phone, customer.address, customer.notes, customer.isStar, customer.createdDate]
      );
      return { ...customer, isStar: !!customer.isStar };
    }
  },

  async updateCustomer(id, { name, phone, address, notes, isStar }) {
    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.CUSTOMERS);
      const idx = list.findIndex(c => c.id === id);
      if (idx > -1) {
        list[idx] = { ...list[idx], name, phone, address, notes, isStar: isStar ? 1 : 0 };
        setWebData(WEB_STORAGE_KEYS.CUSTOMERS, list);
      }
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE customers SET name = ?, phone = ?, address = ?, notes = ?, isStar = ? WHERE id = ?',
        [name, phone, address, notes, isStar ? 1 : 0, id]
      );
      return true;
    }
  },

  async deleteCustomer(id, deletedBy) {
    const timestamp = new Date().toISOString();
    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.CUSTOMERS);
      const idx = list.findIndex(c => c.id === id);
      if (idx > -1) {
        list[idx] = { ...list[idx], isDeleted: 1, deletedBy, deletedAt: timestamp };
        setWebData(WEB_STORAGE_KEYS.CUSTOMERS, list);
      }
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE customers SET isDeleted = 1, deletedBy = ?, deletedAt = ? WHERE id = ?',
        [deletedBy, timestamp, id]
      );
      return true;
    }
  },

  // ----------------------------------------
  // CUSTOMER TRANSACTIONS
  // ----------------------------------------
  async getCustomerTransactions(customerId) {
    if (this.isWeb) {
      const txs = getWebData(WEB_STORAGE_KEYS.CUSTOMER_TX);
      return txs
        .filter(t => t.customerId === customerId && !t.isDeleted)
        .sort((a, b) => new Date(b.date + 'T' + b.time) - new Date(a.date + 'T' + a.time));
    } else {
      return await nativeDb.getAllAsync(
        'SELECT * FROM customer_transactions WHERE customerId = ? AND isDeleted = 0 ORDER BY date DESC, time DESC',
        [customerId]
      );
    }
  },

  async addCustomerTransaction({ customerId, type, amount, notes = '', addedBy = 'admin', linkedOcrDoc = '' }) {
    const id = generateId();
    const date = new Date().toISOString().split('T')[0];
    const time = new Date().toTimeString().split(' ')[0];

    const transaction = {
      id,
      customerId,
      type, // 'DUE_ADDED', 'PARTIAL_PAYMENT', 'FULL_PAYMENT', 'ADJUSTMENT'
      amount: parseFloat(amount) || 0,
      notes,
      addedBy,
      linkedOcrDoc,
      date,
      time,
      isDeleted: 0,
    };

    if (this.isWeb) {
      const txs = getWebData(WEB_STORAGE_KEYS.CUSTOMER_TX);
      txs.push(transaction);
      setWebData(WEB_STORAGE_KEYS.CUSTOMER_TX, txs);
      
      // Auto-trigger reminder check
      if (type === 'DUE_ADDED') {
        const nextDue = new Date();
        nextDue.setDate(nextDue.getDate() + 30); // 30 days default overdue
        await this.addReminder({
          type: 'customer',
          refId: customerId,
          title: `Overdue Payment: ${transaction.notes || 'Dues Added'}`,
          dueDate: nextDue.toISOString().split('T')[0],
          amount: transaction.amount,
        });
      }
      return transaction;
    } else {
      await nativeDb.runAsync(
        'INSERT INTO customer_transactions (id, customerId, type, amount, notes, addedBy, linkedOcrDoc, date, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [transaction.id, transaction.customerId, transaction.type, transaction.amount, transaction.notes, transaction.addedBy, transaction.linkedOcrDoc, transaction.date, transaction.time]
      );
      
      if (type === 'DUE_ADDED') {
        const nextDue = new Date();
        nextDue.setDate(nextDue.getDate() + 30);
        await this.addReminder({
          type: 'customer',
          refId: customerId,
          title: `Overdue Payment: ${transaction.notes || 'Dues Added'}`,
          dueDate: nextDue.toISOString().split('T')[0],
          amount: transaction.amount,
        });
      }
      return transaction;
    }
  },

  async deleteCustomerTransaction(id, deletedBy) {
    const timestamp = new Date().toISOString();
    if (this.isWeb) {
      const txs = getWebData(WEB_STORAGE_KEYS.CUSTOMER_TX);
      const idx = txs.findIndex(t => t.id === id);
      if (idx > -1) {
        txs[idx] = { ...txs[idx], isDeleted: 1, deletedBy, deletedAt: timestamp };
        setWebData(WEB_STORAGE_KEYS.CUSTOMER_TX, txs);
      }
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE customer_transactions SET isDeleted = 1, deletedBy = ?, deletedAt = ? WHERE id = ?',
        [deletedBy, timestamp, id]
      );
      return true;
    }
  },

  // ----------------------------------------
  // SUPPLIER MANAGEMENT
  // ----------------------------------------
  async getSuppliers() {
    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.SUPPLIERS);
      const txs = getWebData(WEB_STORAGE_KEYS.SUPPLIER_TX);

      return list
        .filter(s => !s.isDeleted)
        .map(supplier => {
          const supTxs = txs.filter(t => t.supplierId === supplier.id && !t.isDeleted);
          const balance = supTxs.reduce((sum, tx) => {
            if (tx.type === 'BILL_ADDED') return sum + tx.amount;
            if (tx.type === 'PAYMENT') return sum - tx.amount;
            if (tx.type === 'ADJUSTMENT') return sum + tx.amount;
            return sum;
          }, 0);

          const lastTx = supTxs.length > 0 ? supTxs[supTxs.length - 1] : null;

          return {
            ...supplier,
            payableAmount: balance,
            lastActivityDate: lastTx ? lastTx.date : 'N/A',
          };
        });
    } else {
      const list = await nativeDb.getAllAsync(`
        SELECT s.*,
        (
          SELECT COALESCE(SUM(
            CASE 
              WHEN t.type = 'BILL_ADDED' THEN t.amount 
              WHEN t.type = 'PAYMENT' THEN -t.amount 
              WHEN t.type = 'ADJUSTMENT' THEN t.amount
              ELSE 0 
            END
          ), 0)
          FROM supplier_transactions t 
          WHERE t.supplierId = s.id AND t.isDeleted = 0
        ) as payableAmount,
        (
          SELECT COALESCE(MAX(t.date), 'N/A')
          FROM supplier_transactions t 
          WHERE t.supplierId = s.id AND t.isDeleted = 0
        ) as lastActivityDate
        FROM suppliers s 
        WHERE s.isDeleted = 0
      `);
      return list;
    }
  },

  async addSupplier({ name, phone, address, weeklyDueDay }) {
    const id = generateId();
    const supplier = {
      id,
      name,
      phone: phone || '',
      address: address || '',
      weeklyDueDay: weeklyDueDay || 'Monday',
      isDeleted: 0,
    };

    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.SUPPLIERS);
      list.push(supplier);
      setWebData(WEB_STORAGE_KEYS.SUPPLIERS, list);
      return supplier;
    } else {
      await nativeDb.runAsync(
        'INSERT INTO suppliers (id, name, phone, address, weeklyDueDay) VALUES (?, ?, ?, ?, ?)',
        [supplier.id, supplier.name, supplier.phone, supplier.address, supplier.weeklyDueDay]
      );
      return supplier;
    }
  },

  async updateSupplier(id, { name, phone, address, weeklyDueDay }) {
    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.SUPPLIERS);
      const idx = list.findIndex(s => s.id === id);
      if (idx > -1) {
        list[idx] = { ...list[idx], name, phone, address, weeklyDueDay };
        setWebData(WEB_STORAGE_KEYS.SUPPLIERS, list);
      }
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE suppliers SET name = ?, phone = ?, address = ?, weeklyDueDay = ? WHERE id = ?',
        [name, phone, address, weeklyDueDay, id]
      );
      return true;
    }
  },

  async deleteSupplier(id, deletedBy) {
    const timestamp = new Date().toISOString();
    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.SUPPLIERS);
      const idx = list.findIndex(s => s.id === id);
      if (idx > -1) {
        list[idx] = { ...list[idx], isDeleted: 1, deletedBy, deletedAt: timestamp };
        setWebData(WEB_STORAGE_KEYS.SUPPLIERS, list);
      }
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE suppliers SET isDeleted = 1, deletedBy = ?, deletedAt = ? WHERE id = ?',
        [deletedBy, timestamp, id]
      );
      return true;
    }
  },

  // ----------------------------------------
  // SUPPLIER TRANSACTIONS
  // ----------------------------------------
  async getSupplierTransactions(supplierId) {
    if (this.isWeb) {
      const txs = getWebData(WEB_STORAGE_KEYS.SUPPLIER_TX);
      return txs
        .filter(t => t.supplierId === supplierId && !t.isDeleted)
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    } else {
      return await nativeDb.getAllAsync(
        'SELECT * FROM supplier_transactions WHERE supplierId = ? AND isDeleted = 0 ORDER BY date DESC',
        [supplierId]
      );
    }
  },

  async addSupplierTransaction({ supplierId, type, amount, notes = '', addedBy = 'admin' }) {
    const id = generateId();
    const date = new Date().toISOString().split('T')[0];

    const transaction = {
      id,
      supplierId,
      type, // 'BILL_ADDED', 'PAYMENT', 'ADJUSTMENT'
      amount: parseFloat(amount) || 0,
      notes,
      addedBy,
      date,
      isDeleted: 0,
    };

    if (this.isWeb) {
      const txs = getWebData(WEB_STORAGE_KEYS.SUPPLIER_TX);
      txs.push(transaction);
      setWebData(WEB_STORAGE_KEYS.SUPPLIER_TX, txs);
      
      // Auto-trigger reminder check
      if (type === 'BILL_ADDED') {
        const nextDue = new Date();
        nextDue.setDate(nextDue.getDate() + 7); // Default due in 7 days
        await this.addReminder({
          type: 'supplier',
          refId: supplierId,
          title: `Supplier Bill Due: ${transaction.notes || 'Goods Received'}`,
          dueDate: nextDue.toISOString().split('T')[0],
          amount: transaction.amount,
        });
      }
      return transaction;
    } else {
      await nativeDb.runAsync(
        'INSERT INTO supplier_transactions (id, supplierId, type, amount, notes, addedBy, date) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [transaction.id, transaction.supplierId, transaction.type, transaction.amount, transaction.notes, transaction.addedBy, transaction.date]
      );
      
      if (type === 'BILL_ADDED') {
        const nextDue = new Date();
        nextDue.setDate(nextDue.getDate() + 7);
        await this.addReminder({
          type: 'supplier',
          refId: supplierId,
          title: `Supplier Bill Due: ${transaction.notes || 'Goods Received'}`,
          dueDate: nextDue.toISOString().split('T')[0],
          amount: transaction.amount,
        });
      }
      return transaction;
    }
  },

  async deleteSupplierTransaction(id, deletedBy) {
    const timestamp = new Date().toISOString();
    if (this.isWeb) {
      const txs = getWebData(WEB_STORAGE_KEYS.SUPPLIER_TX);
      const idx = txs.findIndex(t => t.id === id);
      if (idx > -1) {
        txs[idx] = { ...txs[idx], isDeleted: 1, deletedBy, deletedAt: timestamp };
        setWebData(WEB_STORAGE_KEYS.SUPPLIER_TX, txs);
      }
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE supplier_transactions SET isDeleted = 1, deletedBy = ?, deletedAt = ? WHERE id = ?',
        [deletedBy, timestamp, id]
      );
      return true;
    }
  },

  // ----------------------------------------
  // REMINDERS
  // ----------------------------------------
  async getReminders() {
    if (this.isWeb) {
      return getWebData(WEB_STORAGE_KEYS.REMINDERS);
    } else {
      return await nativeDb.getAllAsync('SELECT * FROM reminders ORDER BY dueDate ASC');
    }
  },

  async addReminder({ type, refId, title, dueDate, amount }) {
    const id = generateId();
    const reminder = {
      id,
      type, // 'customer' or 'supplier'
      refId,
      title,
      dueDate,
      amount: parseFloat(amount) || 0,
      status: 'pending',
    };

    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.REMINDERS);
      list.push(reminder);
      setWebData(WEB_STORAGE_KEYS.REMINDERS, list);
      return reminder;
    } else {
      await nativeDb.runAsync(
        'INSERT INTO reminders (id, type, refId, title, dueDate, amount, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [reminder.id, reminder.type, reminder.refId, reminder.title, reminder.dueDate, reminder.amount, reminder.status]
      );
      return reminder;
    }
  },

  async updateReminderStatus(id, status) {
    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.REMINDERS);
      const idx = list.findIndex(r => r.id === id);
      if (idx > -1) {
        list[idx].status = status;
        setWebData(WEB_STORAGE_KEYS.REMINDERS, list);
      }
      return true;
    } else {
      await nativeDb.runAsync(
        'UPDATE reminders SET status = ? WHERE id = ?',
        [status, id]
      );
      return true;
    }
  },

  // ----------------------------------------
  // AUDIT LOGS
  // ----------------------------------------
  async getAuditLogs() {
    if (this.isWeb) {
      return getWebData(WEB_STORAGE_KEYS.AUDIT_LOGS).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } else {
      return await nativeDb.getAllAsync('SELECT * FROM audit_logs ORDER BY timestamp DESC');
    }
  },

  async addAuditLog({ operation, entity, entityId, oldValue = '', newValue = '', editedBy = 'admin' }) {
    const id = generateId();
    const timestamp = new Date().toISOString();
    const log = {
      id,
      operation, // 'CREATE', 'UPDATE', 'SOFT_DELETE'
      entity,    // 'customer', 'supplier', 'transaction'
      entityId,
      oldValue: typeof oldValue === 'object' ? JSON.stringify(oldValue) : String(oldValue),
      newValue: typeof newValue === 'object' ? JSON.stringify(newValue) : String(newValue),
      editedBy,
      timestamp,
    };

    if (this.isWeb) {
      const list = getWebData(WEB_STORAGE_KEYS.AUDIT_LOGS);
      list.unshift(log);
      setWebData(WEB_STORAGE_KEYS.AUDIT_LOGS, list.slice(0, 1000)); // Limit to last 1000 logs
      return log;
    } else {
      await nativeDb.runAsync(
        'INSERT INTO audit_logs (id, operation, entity, entityId, oldValue, newValue, editedBy, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [log.id, log.operation, log.entity, log.entityId, log.oldValue, log.newValue, log.editedBy, log.timestamp]
      );
      return log;
    }
  },

  // ----------------------------------------
  // OCR DOCUMENTS
  // ----------------------------------------
  async getOcrDocuments() {
    if (this.isWeb) {
      return getWebData(WEB_STORAGE_KEYS.OCR_DOCS);
    } else {
      const result = await nativeDb.getAllAsync('SELECT * FROM ocr_docs ORDER BY createdDate DESC');
      return result.map(doc => ({
        ...doc,
        parsedData: JSON.parse(doc.parsedData),
      }));
    }
  },

  async saveOcrDocument({ imageUri, rawText, parsedData }) {
    const id = generateId();
    const createdDate = new Date().toISOString();
    const doc = {
      id,
      imageUri,
      rawText,
      parsedData,
      createdDate,
    };

    if (this.isWeb) {
      const docs = getWebData(WEB_STORAGE_KEYS.OCR_DOCS);
      docs.unshift(doc);
      setWebData(WEB_STORAGE_KEYS.OCR_DOCS, docs);
      return doc;
    } else {
      await nativeDb.runAsync(
        'INSERT INTO ocr_docs (id, imageUri, rawText, parsedData, createdDate) VALUES (?, ?, ?, ?, ?)',
        [doc.id, doc.imageUri, doc.rawText, JSON.stringify(doc.parsedData), doc.createdDate]
      );
      return doc;
    }
  },

  // ----------------------------------------
  // APP SETTINGS
  // ----------------------------------------
  async getSettings() {
    if (this.isWeb) {
      return getWebData(WEB_STORAGE_KEYS.SETTINGS, defaultSettings);
    } else {
      const rows = await nativeDb.getAllAsync('SELECT * FROM settings');
      const settings = { ...defaultSettings };
      for (const row of rows) {
        if (row.key === 'darkMode') {
          settings[row.key] = row.value === 'true';
        } else {
          settings[row.key] = row.value;
        }
      }
      return settings;
    }
  },

  async updateSettings(settings) {
    if (this.isWeb) {
      const curr = await this.getSettings();
      const updated = { ...curr, ...settings };
      setWebData(WEB_STORAGE_KEYS.SETTINGS, updated);
      return updated;
    } else {
      for (const [k, v] of Object.entries(settings)) {
        await nativeDb.runAsync(
          'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
          [k, String(v)]
        );
      }
      return await this.getSettings();
    }
  },

  // ----------------------------------------
  // DATABASE RESET / DEMO DATA SEEDING
  // ----------------------------------------
  async resetAllData() {
    if (this.isWeb) {
      localStorage.removeItem(WEB_STORAGE_KEYS.CUSTOMERS);
      localStorage.removeItem(WEB_STORAGE_KEYS.CUSTOMER_TX);
      localStorage.removeItem(WEB_STORAGE_KEYS.SUPPLIERS);
      localStorage.removeItem(WEB_STORAGE_KEYS.SUPPLIER_TX);
      localStorage.removeItem(WEB_STORAGE_KEYS.REMINDERS);
      localStorage.removeItem(WEB_STORAGE_KEYS.AUDIT_LOGS);
      localStorage.removeItem(WEB_STORAGE_KEYS.OCR_DOCS);
      localStorage.setItem(WEB_STORAGE_KEYS.ADMINS, JSON.stringify(defaultAdmins));
      localStorage.setItem(WEB_STORAGE_KEYS.SETTINGS, JSON.stringify(defaultSettings));
      return true;
    } else {
      await nativeDb.execAsync(`
        DELETE FROM customers;
        DELETE FROM customer_transactions;
        DELETE FROM suppliers;
        DELETE FROM supplier_transactions;
        DELETE FROM reminders;
        DELETE FROM audit_logs;
        DELETE FROM ocr_docs;
        DELETE FROM settings;
        DELETE FROM admins;
      `);
      // Re-seed admins & settings
      for (const admin of defaultAdmins) {
        await nativeDb.runAsync(
          'INSERT INTO admins (username, pin, name) VALUES (?, ?, ?)',
          [admin.username, admin.pin, admin.name]
        );
      }
      for (const [k, v] of Object.entries(defaultSettings)) {
        await nativeDb.runAsync(
          'INSERT INTO settings (key, value) VALUES (?, ?)',
          [k, String(v)]
        );
      }
      return true;
    }
  }
};

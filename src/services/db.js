import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import tunnelConfig from './tunnel_config';

// Local backend IP — update if your machine's IP changes
const LOCAL_IP_FALLBACK = 'http://10.151.90.114:5000/api';

// Resolved dynamically on EVERY request via interceptor below
const getBaseUrl = () => {
  if (Platform.OS === 'web') {
    return `http://${window.location.hostname}:5000/api`;
  }

  // 1. Detect local Wi-Fi connection from Metro host URI
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const hostIp = hostUri.split(':')[0];
    const isTunnel =
      hostIp.includes('expo-proxy') ||
      hostIp.includes('ngrok') ||
      hostIp.includes('loca.lt') ||
      hostIp.includes('exp.direct');

    if (!isTunnel) {
      const localUrl = `http://${hostIp}:5000/api`;
      console.log(`[dbService] Connecting to local backend: ${localUrl}`);
      return localUrl;
    }
  }

  // 2. Use tunnel URL from tunnel_config (read as object so it stays live)
  const activeTunnel = tunnelConfig.tunnelUrl;
  if (activeTunnel) {
    const url = `${activeTunnel}/api`;
    console.log(`[dbService] Connecting to tunnel backend: ${url}`);
    return url;
  }

  // 3. Fallback
  console.log(`[dbService] Falling back to: ${LOCAL_IP_FALLBACK}`);
  return LOCAL_IP_FALLBACK;
};

// Create axios instance WITHOUT a fixed baseURL
const api = axios.create({
  timeout: 15000,
  headers: {
    'Bypass-Tunnel-Reminder': 'true',
    'bypass-tunnel-reminder': 'true',
  },
});

// 🔑 Resolve baseURL dynamically on every request
api.interceptors.request.use((config) => {
  config.baseURL = getBaseUrl();
  return config;
});

export const dbService = {
  isWeb: Platform.OS === 'web',

  async initialize() {
    // With a backend, no initialization is needed on the client side.
    return true;
  },

  // ----------------------------------------
  // ADMIN AUTHENTICATION
  // ----------------------------------------
  async verifyAdmin(username, pin) {
    // Simplified: hardcoded admins for now until we migrate them to MongoDB
    const defaultAdmins = [
      { username: 'jayakumar', pin: '1234', name: 'Jayakumar' },
      { username: 'sudhakar', pin: '1234', name: 'Sudhakar' },
      { username: 'dhivakar', pin: '1234', name: 'Dhivakar' },
    ];
    
    try {
      const settings = await this.getSettings();
      const adminPins = settings.adminPins || {};
      
      const match = defaultAdmins.find(u => u.username.toLowerCase() === username.toLowerCase());
      if (match) {
        const activePin = adminPins[match.username] || match.pin;
        if (activePin === pin) {
          return { username: match.username, name: match.name };
        }
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  },

  async updateAdminPin(username, newPin) {
    try {
      const settings = await this.getSettings();
      const adminPins = settings.adminPins || {};
      adminPins[username] = newPin;
      await this.updateSettings({ ...settings, adminPins });
      return true;
    } catch (e) {
      console.error('Error updating pin:', e);
      return false;
    }
  },

  // ----------------------------------------
  // CUSTOMER MANAGEMENT
  // ----------------------------------------
  async getCustomers() {
    try {
      const response = await api.get('/customers');
      return response.data;
    } catch (error) {
      console.error('Error fetching customers from MongoDB:', error);
      return [];
    }
  },

  async addCustomer({ name, phone, address, notes, isStar = false }) {
    try {
      const response = await api.post('/customers', { name, phone, address, notes, isStar });
      return response.data;
    } catch (error) {
      console.error('Error adding customer to MongoDB:', error);
      throw error;
    }
  },

  async updateCustomer(id, data) {
    try {
      const response = await api.put(`/customers/${id}`, data);
      return response.data;
    } catch (error) {
      console.error('Error updating customer:', error);
      throw error;
    }
  },

  async deleteCustomer(id, deletedBy) {
    try {
      const response = await api.delete(`/customers/${id}`, { data: { deletedBy } });
      return response.data;
    } catch (error) {
      console.error('Error deleting customer:', error);
      throw error;
    }
  },

  // ----------------------------------------
  // CUSTOMER TRANSACTIONS
  // ----------------------------------------
  async getCustomerTransactions(customerId) {
    try {
      const response = await api.get(`/customers/${customerId}/transactions`);
      return response.data;
    } catch (error) {
      console.error('Error fetching customer transactions:', error);
      return [];
    }
  },

  async addCustomerTransaction({ customerId, type, amount, notes = '', addedBy = 'admin', linkedOcrDoc = '' }) {
    try {
      const response = await api.post(`/customers/${customerId}/transactions`, {
        type, amount, notes, addedBy, linkedOcrDoc
      });
      return response.data;
    } catch (error) {
      console.error('Error adding customer transaction:', error);
      throw error;
    }
  },

  async deleteCustomerTransaction(id, deletedBy) {
    return true;
  },

  // ----------------------------------------
  // SUPPLIER & SETTINGS
  // ----------------------------------------
  async getSuppliers() {
    try {
      const response = await api.get('/suppliers');
      return response.data;
    } catch (error) {
      console.error('Error fetching suppliers:', error);
      return [];
    }
  },
  
  async addSupplier(data) {
    try {
      const response = await api.post('/suppliers', data);
      return response.data;
    } catch (error) {
      console.error('Error adding supplier:', error);
      throw error;
    }
  },
  
  async updateSupplier(id, data) {
    try {
      const response = await api.put(`/suppliers/${id}`, data);
      return response.data;
    } catch (error) {
      console.error('Error updating supplier:', error);
      throw error;
    }
  },
  
  async deleteSupplier(id, by) {
    try {
      const response = await api.delete(`/suppliers/${id}`, { data: { deletedBy: by } });
      return response.data;
    } catch (error) {
      console.error('Error deleting supplier:', error);
      throw error;
    }
  },
  
  async getSupplierTransactions(id) {
    try {
      const response = await api.get(`/suppliers/${id}/transactions`);
      return response.data;
    } catch (error) {
      console.error('Error fetching supplier transactions:', error);
      return [];
    }
  },
  
  async addSupplierTransaction(data) {
    try {
      const response = await api.post(`/suppliers/${data.supplierId}/transactions`, data);
      return response.data;
    } catch (error) {
      console.error('Error adding supplier transaction:', error);
      throw error;
    }
  },
  
  async getReminders() { return []; },
  
  async getAuditLogs() { return []; },
  
  async addAuditLog(data) {
    // Currently fire-and-forget or could implement a real endpoint if needed
    console.log('Audit Log:', data);
    return true;
  },

  async resetAllData() {
    try {
      const response = await api.delete('/reset');
      return response.data;
    } catch (error) {
      console.error('Error resetting database:', error);
      throw error;
    }
  },
  
  async getOcrDocuments() { return []; },
  
  async getSettings() {
    try {
      const response = await api.get('/settings');
      return response.data;
    } catch (error) {
      console.error('Error fetching settings:', error);
      return { shopName: 'JK Traders', currency: '₹', darkMode: false, monthlyTarget: 50000 };
    }
  },

  async updateSettings(data) {
    try {
      const response = await api.put('/settings', data);
      return response.data;
    } catch (error) {
      console.error('Error updating settings:', error);
      throw error;
    }
  }
};

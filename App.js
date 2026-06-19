import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  TextInput, 
  SafeAreaView, 
  ActivityIndicator, 
  Modal, 
  ScrollView, 
  StatusBar,
  Platform 
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Database & Themes
import { dbService } from './src/services/db';
import { COLORS, TYPOGRAPHY, SPACING } from './src/styles/theme';

// Screens
import DashboardScreen from './src/screens/DashboardScreen';
import CustomerManagementScreen from './src/screens/CustomerManagementScreen';
import CustomerProfileScreen from './src/screens/CustomerProfileScreen';
import SupplierManagementScreen from './src/screens/SupplierManagementScreen';
import OcrScreen from './src/screens/OcrScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import SettingsScreen from './src/screens/SettingsScreen';

export default function App() {
  const [dbInitialized, setDbInitialized] = useState(false);
  const [theme, setTheme] = useState('light');
  const [currentUser, setCurrentUser] = useState(null); // { username, name }
  const [activeScreen, setActiveScreen] = useState('dashboard'); // 'dashboard', 'customers', 'suppliers', 'calendar', 'ocr', 'reports', 'settings'
  const [activeCustomerId, setActiveCustomerId] = useState(null); // when viewing specific customer detail
  const [initialCustomerFilter, setInitialCustomerFilter] = useState('all');

  // Trigger state updates across screens
  const [triggerRefresh, setTriggerRefresh] = useState(0);

  // Authentication State
  const [selectedUser, setSelectedUser] = useState('jayakumar'); // 'jayakumar', 'sudhakar', 'dhivakar'
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState('');

  // Floating Action Sheets
  const [quickActionModal, setQuickActionModal] = useState(null); // 'addPending' or 'addPayment'
  const [quickAmount, setQuickAmount] = useState('');
  const [quickNotes, setQuickNotes] = useState('');
  const [quickCustId, setQuickCustId] = useState('');
  const [customersList, setCustomersList] = useState([]);

  useEffect(() => {
    initializeApplication();
  }, []);

  const initializeApplication = async () => {
    try {
      await dbService.initialize();
      const settings = await dbService.getSettings();
      if (settings && settings.darkMode) {
        setTheme('dark');
      }
      setDbInitialized(true);
      refreshCustomers();
    } catch (err) {
      console.error('App init error:', err);
    }
  };

  const refreshCustomers = async () => {
    const list = await dbService.getCustomers();
    setCustomersList(list);
  };

  const handleLogin = async () => {
    setAuthError('');
    if (pinInput.length < 4) {
      setAuthError('Please enter a 4-digit PIN');
      return;
    }

    try {
      const match = await dbService.verifyAdmin(selectedUser, pinInput);
      if (match) {
        setCurrentUser(match);
        setPinInput('');
        setActiveScreen('dashboard');
        // Audit log login
        await dbService.addAuditLog({
          operation: 'LOGIN',
          entity: 'admin',
          entityId: match.username,
          newValue: 'Admin session started',
          editedBy: match.name
        });
      } else {
        setAuthError('Incorrect PIN passcode. Please try again.');
      }
    } catch (err) {
      setAuthError('Login error. Please retry.');
    }
  };

  const handleLogout = async () => {
    if (currentUser) {
      await dbService.addAuditLog({
        operation: 'LOGOUT',
        entity: 'admin',
        entityId: currentUser.username,
        newValue: 'Admin session ended',
        editedBy: currentUser.name
      });
    }
    setCurrentUser(null);
    setSelectedUser('jayakumar');
    setPinInput('');
    setAuthError('');
  };

  const toggleTheme = async () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    await dbService.updateSettings({ darkMode: nextTheme === 'dark' });
  };

  const triggerUpdate = () => {
    setTriggerRefresh(prev => prev + 1);
    refreshCustomers();
  };

  const handleQuickActionSave = async () => {
    const parsedAmt = parseFloat(quickAmount);
    if (!quickCustId) {
      alert('Please select a customer');
      return;
    }
    if (!parsedAmt || parsedAmt <= 0) {
      alert('Please enter a valid amount');
      return;
    }

    try {
      const isDue = quickActionModal === 'addPending';
      const createdTx = await dbService.addCustomerTransaction({
        customerId: quickCustId,
        type: isDue ? 'DUE_ADDED' : 'PARTIAL_PAYMENT',
        amount: parsedAmt,
        notes: quickNotes || (isDue ? 'Quick pending dues' : 'Quick payment received'),
        addedBy: currentUser?.name || 'admin'
      });

      await dbService.addAuditLog({
        operation: 'CREATE',
        entity: 'transaction',
        entityId: createdTx.id,
        newValue: createdTx,
        editedBy: currentUser?.name || 'admin'
      });

      setQuickActionModal(null);
      setQuickAmount('');
      setQuickNotes('');
      setQuickCustId('');
      triggerUpdate();
      alert('Transaction updated successfully!');
    } catch (err) {
      alert('Error updating transaction ledger');
    }
  };

  if (!dbInitialized) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1E40AF" />
        <Text style={styles.loadingText}>Loading Shop Ledger AI...</Text>
      </View>
    );
  }

  const colors = COLORS[theme];

  // ---------------------------------------------------------------------------
  // AUTHENTICATION SCREEN VIEW
  // ---------------------------------------------------------------------------
  if (!currentUser) {
    return (
      <SafeAreaView style={[styles.authContainer, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
        <ScrollView contentContainerStyle={styles.authScroll}>
          <View style={styles.authHeader}>
            <View style={[styles.logoBg, { backgroundColor: colors.primary }]}>
              <MaterialCommunityIcons name="finance" size={36} color="#FFFFFF" />
            </View>
            <Text style={[styles.authTitle, { color: colors.text }]}>JK Traders</Text>
            <Text style={[styles.authSubtitle, { color: colors.textMuted }]}>
              Smart Ledger AI application
            </Text>
          </View>

          {/* Selector Grid of 3 Admins */}
          <Text style={[styles.authFieldLabel, { color: colors.text }]}>Select Admin Account</Text>
          <View style={styles.adminSelectorGrid}>
            {[
              { id: 'jayakumar', name: 'Jayakumar', icon: 'account-cog' },
              { id: 'sudhakar', name: 'Sudhakar', icon: 'account-tie' },
              { id: 'dhivakar', name: 'Dhivakar', icon: 'account-star' }
            ].map(admin => {
              const selected = selectedUser === admin.id;
              return (
                <TouchableOpacity
                  key={admin.id}
                  onPress={() => setSelectedUser(admin.id)}
                  style={[
                    styles.adminCard,
                    { 
                      backgroundColor: colors.surface, 
                      borderColor: selected ? colors.primary : colors.border,
                      borderWidth: selected ? 2.5 : 1
                    }
                  ]}
                >
                  <MaterialCommunityIcons 
                    name={admin.icon} 
                    size={32} 
                    color={selected ? colors.primary : colors.textMuted} 
                  />
                  <Text style={[
                    styles.adminCardName, 
                    { color: colors.text, fontWeight: selected ? '800' : '600' }
                  ]}>
                    {admin.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* PIN Input Field */}
          <View style={styles.pinSection}>
            <Text style={[styles.authFieldLabel, { color: colors.text }]}>Enter Security PIN</Text>
            <TextInput
              style={[styles.pinInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface }]}
              placeholder="••••"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry={true}
              value={pinInput}
              onChangeText={setPinInput}
            />

            {authError.length > 0 && (
              <Text style={styles.errorText}>{authError}</Text>
            )}

            <TouchableOpacity 
              style={[styles.loginBtn, { backgroundColor: colors.primary }]}
              onPress={handleLogin}
            >
              <Text style={styles.loginBtnText}>Unlock Terminal</Text>
            </TouchableOpacity>

            <Text style={[styles.hintText, { color: colors.textMuted }]}>
              Default PIN for testing: <Text style={{ fontWeight: '700' }}>1234</Text>
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------------------
  // MAIN CORE APPS SHELL (Tab Controller & Screen Mapper)
  // ---------------------------------------------------------------------------
  const renderActiveScreen = () => {
    // If active customer ID is set, override the customer screen with the customer profile detail page
    if (activeScreen === 'customers' && activeCustomerId) {
      return (
        <CustomerProfileScreen
          theme={theme}
          customerId={activeCustomerId}
          onBack={() => setActiveCustomerId(null)}
          currentUser={currentUser}
          triggerUpdate={triggerUpdate}
        />
      );
    }

    switch (activeScreen) {
      case 'dashboard':
        return (
          <DashboardScreen
            theme={theme}
            currentUser={currentUser}
            navigateTo={(screen, filter) => { 
              setActiveScreen(screen); 
              setActiveCustomerId(null); 
              if (screen === 'customers' && filter) {
                setInitialCustomerFilter(filter);
              } else if (screen === 'customers') {
                setInitialCustomerFilter('all');
              }
            }}
            onQuickAction={(action) => setQuickActionModal(action)}
          />
        );
      case 'customers':
        return (
          <CustomerManagementScreen
            theme={theme}
            currentUser={currentUser}
            onSelectCustomer={(id) => setActiveCustomerId(id)}
            triggerRefresh={triggerRefresh}
            initialFilter={initialCustomerFilter}
            setInitialFilter={setInitialCustomerFilter}
          />
        );
      case 'suppliers':
        return (
          <SupplierManagementScreen
            theme={theme}
            currentUser={currentUser}
            triggerUpdate={triggerUpdate}
            triggerRefresh={triggerRefresh}
          />
        );
      case 'ocr':
        return (
          <OcrScreen
            theme={theme}
            currentUser={currentUser}
            navigateTo={(screen) => { setActiveScreen(screen); setActiveCustomerId(null); }}
            triggerUpdate={triggerUpdate}
          />
        );
      case 'calendar':
        return (
          <CalendarScreen
            theme={theme}
            triggerUpdate={triggerUpdate}
            onSelectCustomer={(id) => {
              setActiveCustomerId(id);
              setActiveScreen('customers');
            }}
          />
        );
      case 'reports':
        return (
          <ReportsScreen
            theme={theme}
            triggerUpdate={triggerUpdate}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            theme={theme}
            currentUser={currentUser}
            onThemeToggle={toggleTheme}
            onLogout={handleLogout}
            triggerUpdate={triggerUpdate}
          />
        );
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={[styles.mainContainer, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
      
      {/* Active screen content render */}
      <View style={styles.screenWrapper}>
        {renderActiveScreen()}
      </View>

      {/* Modern bottom tab navigation bar */}
      <View style={[styles.tabBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        {[
          { id: 'dashboard', label: 'Home', icon: 'view-dashboard-outline' },
          { id: 'customers', label: 'Customers', icon: 'account-multiple-outline' },
          { id: 'ocr', label: 'OCR Read', icon: 'camera-outline' },
          { id: 'suppliers', label: 'Suppliers', icon: 'truck-outline' },
          { id: 'settings', label: 'Settings', icon: 'cog-outline' }
        ].map((tab) => {
          const isSel = activeScreen === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.tabItem}
              onPress={() => {
                setActiveScreen(tab.id);
                setActiveCustomerId(null);
              }}
            >
              <MaterialCommunityIcons 
                name={tab.icon} 
                size={22} 
                color={isSel ? colors.primary : colors.textMuted} 
              />
              <Text style={[
                styles.tabLabel, 
                { color: isSel ? colors.primary : colors.textMuted }
              ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Quick Action overlay sheet for Add Pending / Record Payment */}
      <Modal
        visible={quickActionModal !== null}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setQuickActionModal(null)}
      >
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {quickActionModal === 'addPending' ? 'Record Pending Dues' : 'Record Received Payment'}
              </Text>
              <TouchableOpacity onPress={() => setQuickActionModal(null)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalScroll}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Select Customer *</Text>
              <View style={[styles.selectContainer, { borderColor: colors.border }]}>
                <select
                  style={{
                    width: '100%',
                    padding: 10,
                    border: 'none',
                    background: 'transparent',
                    color: colors.text,
                    fontSize: 14,
                    outline: 'none',
                  }}
                  value={quickCustId}
                  onChange={(e) => setQuickCustId(e.target.value)}
                >
                  <option value="">-- Choose Customer --</option>
                  {customersList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Pending: ₹{c.pendingAmount})
                    </option>
                  ))}
                </select>
              </View>

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Amount (₹) *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, fontSize: 18, fontWeight: '700' }]}
                placeholder="₹ 0.00"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={quickAmount}
                onChangeText={setQuickAmount}
                autoFocus={true}
              />

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Notes / Remarks</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                placeholder="e.g., Grocery buy, monthly clearance"
                placeholderTextColor={colors.textMuted}
                value={quickNotes}
                onChangeText={setQuickNotes}
              />

              <TouchableOpacity
                onPress={handleQuickActionSave}
                style={[
                  styles.submitBtn, 
                  { backgroundColor: quickActionModal === 'addPending' ? colors.danger : colors.success }
                ]}
              >
                <Text style={styles.submitBtnText}>
                  Save {quickActionModal === 'addPending' ? 'Dues' : 'Payment'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '600',
    color: '#1E40AF',
  },
  authContainer: {
    flex: 1,
  },
  authScroll: {
    padding: SPACING.xl,
    paddingTop: 80,
    alignItems: 'center',
  },
  authHeader: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoBg: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  authTitle: {
    fontSize: 26,
    fontWeight: '900',
  },
  authSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
  authFieldLabel: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 12,
  },
  adminSelectorGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 30,
  },
  adminCard: {
    width: '31%',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  adminCardName: {
    fontSize: 12,
    marginTop: 8,
  },
  pinSection: {
    width: '100%',
  },
  pinInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 8,
    marginBottom: 16,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 16,
  },
  loginBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  hintText: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 16,
  },
  // Main core App shell styles
  mainContainer: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0,
  },
  screenWrapper: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: 60,
    borderTopWidth: 1,
    paddingBottom: Platform.OS === 'ios' ? 14 : 0,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  tabItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 9,
    fontWeight: '600',
    marginTop: 4,
  },
  // Modal layout styles
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: SPACING.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalScroll: {
    paddingBottom: 40,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  selectContainer: {
    borderWidth: 1,
    borderRadius: 12,
    marginBottom: 16,
    overflow: 'hidden',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 16,
  },
  submitBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  }
});

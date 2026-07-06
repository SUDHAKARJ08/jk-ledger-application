import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  TextInput, 
  ActivityIndicator, 
  Modal, 
  ScrollView, 
  StatusBar,
  Platform,
  Image,
  KeyboardAvoidingView,
  BackHandler,
  Alert
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Database & Themes
import { dbService } from './src/services/db';
import { COLORS, TYPOGRAPHY, SPACING } from './src/styles/theme';

// Screens
import DashboardScreen from './src/screens/DashboardScreen';
import CustomerManagementScreen from './src/screens/CustomerManagementScreen';
import CustomerProfileScreen from './src/screens/CustomerProfileScreen';
import SupplierManagementScreen from './src/screens/SupplierManagementScreen';
// OCR removed
import CalendarScreen from './src/screens/CalendarScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ModernCalendarPicker from './src/components/ModernCalendarPicker';

Text.defaultProps = Text.defaultProps || {};
Text.defaultProps.maxFontSizeMultiplier = 1.2;
TextInput.defaultProps = TextInput.defaultProps || {};
TextInput.defaultProps.maxFontSizeMultiplier = 1.2;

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
  const [quickStartDate, setQuickStartDate] = useState('');
  const [quickCalendarVisible, setQuickCalendarVisible] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const [customersList, setCustomersList] = useState([]);

  const [streak, setStreak] = useState(1);

  useEffect(() => {
    initializeApplication();
  }, []);

  useEffect(() => {
    const backAction = () => {
      if (!currentUser) return false;
      if (activeScreen === 'dashboard') {
        if (quickActionModal) {
          setQuickActionModal(null);
          return true;
        }
        Alert.alert('Exit App', 'Do you want to exit the app?', [
          { text: 'Cancel', onPress: () => null, style: 'cancel' },
          { text: 'Exit', onPress: () => BackHandler.exitApp() }
        ]);
        return true;
      } else {
        setActiveScreen('dashboard');
        setActiveCustomerId(null);
        return true;
      }
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [currentUser, activeScreen, quickActionModal]);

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

        // Handle streak logic
        const settings = await dbService.getSettings();
        const lastLogin = settings.lastLoginDate;
        const today = new Date().toISOString().split('T')[0];
        let newStreak = settings.streakCount || 1;

        if (lastLogin) {
          const diffDays = Math.floor((new Date(today) - new Date(lastLogin)) / 86400000);
          if (diffDays === 1) {
            newStreak += 1;
          } else if (diffDays > 1) {
            newStreak = 1;
          }
        } else {
          newStreak = 1;
        }
        await dbService.updateSettings({ ...settings, lastLoginDate: today, streakCount: newStreak });
        setStreak(newStreak);
        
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

  const openQuickAction = (action) => {
    setQuickActionModal(action);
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

      const customer = customersList.find(c => c.id === quickCustId);
      if (customer) {
        if (isDue && quickStartDate) {
          await dbService.updateCustomer(quickCustId, { ...customer, alertStartDate: quickStartDate });
        } else if (!isDue && customer.pendingAmount - parsedAmt <= 0) {
          await dbService.updateCustomer(quickCustId, { ...customer, alertStartDate: '' });
        }
      }

      setQuickActionModal(null);
      setQuickAmount('');
      setQuickNotes('');
      setQuickCustId('');
      setQuickStartDate('');
      setQuickSearchQuery('');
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
      <SafeAreaProvider>
        <SafeAreaView style={[styles.authContainer, { backgroundColor: colors.background }]}>
          <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.authUpperSection}>
              <View style={[styles.logoBg, { backgroundColor: 'transparent' }]}>
                <Image 
                  source={require('./image/app logo.jpg')} 
                  style={{ width: '100%', height: '100%', borderRadius: 24 }} 
                  resizeMode="cover" 
                />
              </View>
              <Text style={[styles.authTitle, { color: colors.text }]}>JK Traders</Text>
              <Text style={[styles.authSubtitle, { color: colors.textMuted }]}>
                Secure Access Only
              </Text>
            </View>

            {/* Bottom Card for Login Form */}
            <View style={[styles.authBottomCard, { backgroundColor: colors.surface, ...colors.cardShadow }]}>
              <ScrollView contentContainerStyle={styles.authBottomScroll} showsVerticalScrollIndicator={false}>
                <Text style={[styles.authCardTitle, { color: colors.text }]}>Welcome Back</Text>
                <Text style={[styles.authCardSubtitle, { color: colors.textMuted }]}>Please login to access your store ledger</Text>

                <Text style={[styles.authFieldLabel, { color: colors.text }]}>Username</Text>
                <TextInput
                  style={[styles.authInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                  placeholder="Enter username"
                  placeholderTextColor={colors.textMuted}
                  value={selectedUser}
                  onChangeText={setSelectedUser}
                  autoCapitalize="none"
                />

                <Text style={[styles.authFieldLabel, { color: colors.text }]}>Password PIN</Text>
                <TextInput
                  style={[styles.authInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                  placeholder="••••"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={true}
                  keyboardType="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChangeText={setPinInput}
                />

                {authError.length > 0 && (
                  <Text style={styles.errorText}>{authError}</Text>
                )}

                <TouchableOpacity 
                  style={[styles.loginBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
                  onPress={handleLogin}
                >
                  <Text style={styles.loginBtnText}>Secure Login</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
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
              triggerRefresh={triggerRefresh}
              streak={streak}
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
            triggerUpdate={triggerUpdate}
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
    <SafeAreaProvider>
      <SafeAreaView style={[styles.mainContainer, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
        
        {/* Active screen content render */}
        <View style={styles.screenWrapper}>
          {renderActiveScreen()}
        </View>

        {/* Modern bottom tab navigation bar */}
        <View style={[styles.tabBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          {[
            { id: 'dashboard', label: 'Home', icon: 'view-dashboard' },
            { id: 'customers', label: 'Customers', icon: 'account-multiple' },
            { id: 'suppliers', label: 'Suppliers', icon: 'truck' },
            { id: 'settings', label: 'Settings', icon: 'cog' }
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
                <View style={[styles.tabIconWrapper, isSel && { backgroundColor: colors.primaryLight }]}>
                  <MaterialCommunityIcons 
                    name={isSel ? tab.icon : `${tab.icon}-outline`} 
                    size={24} 
                    color={isSel ? colors.primary : colors.textMuted} 
                  />
                </View>
                <Text style={[
                  styles.tabLabel, 
                  { color: isSel ? colors.primary : colors.textMuted, fontWeight: isSel ? '700' : '500' }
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
          animationType="fade"
          onRequestClose={() => { setQuickActionModal(null); setQuickSearchQuery(''); }}
        >
          <KeyboardAvoidingView style={styles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={[styles.modalCard, { backgroundColor: colors.surface, maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {quickActionModal === 'addPending' ? 'Record Pending Dues' : 'Record Received Payment'}
                </Text>
                <TouchableOpacity style={[styles.modalCloseBtn, { backgroundColor: colors.background }]} onPress={() => { setQuickActionModal(null); setQuickSearchQuery(''); }}>
                  <Ionicons name="close" size={20} color={colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={styles.modalScroll}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Select Customer *</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background, paddingVertical: 10, marginBottom: 10 }]}
                  placeholder="Search customer by name..."
                  placeholderTextColor={colors.textMuted}
                  value={quickSearchQuery}
                  onChangeText={setQuickSearchQuery}
                />
                <View style={[styles.selectContainer, { borderColor: colors.border, backgroundColor: colors.background }]}>
                  <ScrollView style={{ maxHeight: 150 }} nestedScrollEnabled={true}>
                    {(() => {
                      const filteredList = customersList.filter(c => c.name.toLowerCase().includes(quickSearchQuery.toLowerCase()));
                      if (filteredList.length === 0) {
                        return <Text style={{ padding: 14, color: colors.textMuted }}>No customers found</Text>;
                      }
                      return filteredList.map((c) => {
                        const isSelected = quickCustId === c.id;
                        return (
                          <TouchableOpacity
                            key={c.id}
                            style={{
                              padding: 14,
                              backgroundColor: isSelected ? colors.primaryLight : 'transparent',
                              borderBottomWidth: 1,
                              borderBottomColor: colors.border
                            }}
                            onPress={() => setQuickCustId(c.id)}
                          >
                            <Text style={{ color: isSelected ? colors.primary : colors.text, fontWeight: isSelected ? '700' : '500' }}>
                              {c.name} (Pending: ₹{c.pendingAmount})
                            </Text>
                          </TouchableOpacity>
                        );
                      });
                    })()}
                  </ScrollView>
                </View>

                <Text style={[styles.fieldLabel, { color: colors.text }]}>Amount (₹) *</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background, fontSize: 20, fontWeight: '800' }]}
                  placeholder="₹ 0.00"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={quickAmount}
                  onChangeText={setQuickAmount}
                />

                <Text style={[styles.fieldLabel, { color: colors.text }]}>Notes / Remarks</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                  placeholder="e.g., Grocery buy, monthly clearance"
                  placeholderTextColor={colors.textMuted}
                  value={quickNotes}
                  onChangeText={setQuickNotes}
                />

                {quickActionModal === 'addPending' && (
                  <>
                    <Text style={[styles.fieldLabel, { color: colors.text }]}>Alert Start Date (Optional)</Text>
                    <TouchableOpacity 
                      style={[styles.input, { borderColor: colors.border, backgroundColor: colors.background, justifyContent: 'center' }]}
                      onPress={() => setQuickCalendarVisible(true)}
                    >
                      <Text style={{ color: quickStartDate ? colors.text : colors.textMuted }}>
                        {quickStartDate || 'Select Date from Calendar'}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}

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
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <ModernCalendarPicker
          visible={quickCalendarVisible}
          theme={theme}
          initialDate={quickStartDate}
          onSelect={(dateStr) => {
            setQuickStartDate(dateStr);
            setQuickCalendarVisible(false);
          }}
          onClose={() => setQuickCalendarVisible(false)}
        />

      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F7',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '700',
    color: '#3121B6',
  },
  authContainer: {
    flex: 1,
  },
  authUpperSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    flex: 1.1,
  },
  logoBg: {
    width: 90,
    height: 90,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    elevation: 8,
    ...Platform.select({
      web: { boxShadow: '0px 8px 16px rgba(0,0,0,0.15)' }
    })
  },
  authTitle: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  authSubtitle: {
    fontSize: 14,
    fontWeight: '500',
    marginTop: 6,
  },
  authBottomCard: {
    padding: 24,
    paddingTop: 32,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    marginTop: -20,
    minHeight: 400,
    elevation: 10,
    ...Platform.select({
      web: { boxShadow: '0px -4px 16px rgba(0,0,0,0.08)' }
    })
  },
  phoneDisplay: {
    paddingVertical: 20,
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 2,
    borderBottomColor: '#E2E8F0',
  },
  phoneDisplayText: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 2,
  },
  dialPadContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  dialPadRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  dialPadBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
  },
  dialPadText: {
    fontSize: 28,
    fontWeight: '600',
  },
  errorText: {
    color: '#EF4444',
    fontSize: 14,
    marginBottom: 16,
    fontWeight: '600',
  },
  authCardTitle: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 6,
  },
  authBottomScroll: {
    paddingBottom: 40,
  },
  authCardSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 24,
  },
  authFieldLabel: {
    alignSelf: 'flex-start',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  authInput: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 20,
  },
  loginBtn: {
    paddingVertical: 18,
    borderRadius: 20,
    alignItems: 'center',
    elevation: 4,
    ...Platform.select({
      web: { boxShadow: '0px 4px 8px rgba(49,33,182,0.2)' }
    })
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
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
    height: 70,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 20 : 10,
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
    paddingTop: 8,
  },
  tabIconWrapper: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 16,
    marginBottom: 4,
  },
  tabLabel: {
    fontSize: 10,
  },
  
  // Modal layout styles
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    paddingTop: 32,
    elevation: 10,
    ...Platform.select({
      web: { boxShadow: '0px -4px 16px rgba(0,0,0,0.1)' }
    })
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalScroll: {
    paddingBottom: 50,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  selectContainer: {
    borderWidth: 1,
    borderRadius: 16,
    marginBottom: 20,
    overflow: 'hidden',
  },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 20,
  },
  submitBtn: {
    paddingVertical: 18,
    borderRadius: 20,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  }
});

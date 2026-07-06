import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Dimensions, 
  Platform,
  StatusBar,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';

const { width } = Dimensions.get('window');

export default function DashboardScreen({ theme, currentUser, navigateTo, onQuickAction, triggerRefresh, streak }) {
  const colors = COLORS[theme];
  const [monthlyTarget, setMonthlyTarget] = useState(50000);
  const [targetModalVisible, setTargetModalVisible] = useState(false);
  const [newTargetInput, setNewTargetInput] = useState('');

  const handleOpenTargetModal = () => {
    setNewTargetInput(String(monthlyTarget));
    setTargetModalVisible(true);
  };

  const handleSaveTarget = async () => {
    const parsed = parseFloat(newTargetInput);
    if (!parsed || parsed <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid target amount.');
      return;
    }
    try {
      const currentSettings = await dbService.getSettings();
      const updated = { ...currentSettings, monthlyTarget: parsed };
      await dbService.updateSettings(updated);
      setMonthlyTarget(parsed);
      setTargetModalVisible(false);
      Alert.alert('Success', 'Collection target updated successfully!');
      loadDashboardData();
    } catch (err) {
      Alert.alert('Error', 'Failed to update target.');
    }
  };

  const [stats, setStats] = useState({
    totalCustomerPending: 0,
    todayPendingAdded: 0,
    todayCollections: 0,
    totalCollectionsThisMonth: 0,
    totalSupplierPayable: 0,
    overdueCustomers: 0,
    totalCustomers: 0,
  });
  
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [triggerRefresh]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      // Load target from settings
      const settingsList = await dbService.getSettings();
      if (settingsList && settingsList.monthlyTarget) {
        setMonthlyTarget(settingsList.monthlyTarget);
      }
      
      const customers = await dbService.getCustomers();
      const suppliers = await dbService.getSuppliers();
      
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];
      const currentMonth = today.getMonth();
      const currentYear = today.getFullYear();

      let totalCustPending = 0;
      let todayAdded = 0;
      let todayColl = 0;
      let monthColl = 0;
      let overdueCustCount = 0;

      for (const c of customers) {
        totalCustPending += c.pendingAmount;
        
        const txs = await dbService.getCustomerTransactions(c.id);
        
        for (const t of txs) {
          if (t.isDeleted) continue;
          const txDate = new Date(t.date);
          
          if (t.date === todayStr) {
            if (t.type === 'DUE_ADDED') todayAdded += t.amount;
            if (t.type === 'PARTIAL_PAYMENT' || t.type === 'FULL_PAYMENT') todayColl += t.amount;
          }
          
          if (txDate.getMonth() === currentMonth && txDate.getFullYear() === currentYear) {
            if (t.type === 'PARTIAL_PAYMENT' || t.type === 'FULL_PAYMENT') {
              monthColl += t.amount;
            }
          }
        }

        if (c.pendingAmount > 0) {
          const diffTime = Math.abs(new Date() - new Date(c.lastActivityDate));
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          if (diffDays > 30) overdueCustCount++;
        }
      }

      let totalSupPayable = 0;
      for (const s of suppliers) {
        totalSupPayable += s.payableAmount;
      }

      setStats({
        totalCustomerPending: totalCustPending,
        todayPendingAdded: todayAdded,
        todayCollections: todayColl,
        totalCollectionsThisMonth: monthColl,
        totalSupplierPayable: totalSupPayable,
        overdueCustomers: overdueCustCount,
        totalCustomers: customers.length,
      });

    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val) => {
    return '₹' + parseFloat(val).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  const targetProgress = monthlyTarget > 0 ? Math.min((stats.totalCollectionsThisMonth / monthlyTarget) * 100, 100) : 0;
  const remainingTarget = Math.max(monthlyTarget - stats.totalCollectionsThisMonth, 0);
  
  // Calculate days left in month
  const todayDate = new Date();
  const daysInMonth = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - todayDate.getDate();

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
      {loading && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', zIndex: 10 }]}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}
      <ScrollView 
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header bar */}
        <View style={styles.header}>
          <Text style={[styles.pageTitle, { color: colors.text }]}>Target</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity 
              style={[styles.iconButton, { backgroundColor: '#111' }]}
              onPress={() => onQuickAction('addPending')}
            >
              <Ionicons name="add" size={20} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Small Target Progress Card */}
        <TouchableOpacity 
          style={[styles.targetCard, { backgroundColor: colors.surface }]}
          onPress={handleOpenTargetModal}
          activeOpacity={0.8}
        >
          <View style={styles.targetRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.targetMainText, { color: colors.text }]}>
                {Math.round(100 - targetProgress)}% Left of {formatCurrency(monthlyTarget)} Target <Ionicons name="create-outline" size={13} color={colors.primary} />
              </Text>
              <Text style={[styles.targetSubText, { color: colors.textMuted }]}>
                {daysLeft} Days Left ({formatCurrency(remainingTarget / (daysLeft || 1))}/Day)
              </Text>
            </View>
            <View style={styles.miniProgressBarContainer}>
              <View style={[styles.miniProgressBar, { width: `${targetProgress}%`, backgroundColor: colors.primary }]} />
            </View>
          </View>
        </TouchableOpacity>

        {/* Giant Main Card */}
        <View style={[styles.mainCard, { backgroundColor: colors.surface, ...colors.cardShadow }]}>
          <View style={styles.mainCardInner}>
            <Text style={[styles.mainCardTitle, { color: colors.textMuted }]}>Total collections this month</Text>
            <Text style={[styles.mainCardAmount, { color: colors.text }]}>{formatCurrency(stats.totalCollectionsThisMonth)}</Text>
            <TouchableOpacity onPress={handleOpenTargetModal} activeOpacity={0.7}>
              <Text style={[styles.mainCardSubAmount, { color: colors.textMuted }]}>
                out of {formatCurrency(monthlyTarget)} <Ionicons name="create-outline" size={13} color={colors.primary} />
              </Text>
            </TouchableOpacity>
            
            {/* Segmented Progress Bar */}
            <View style={styles.segmentedProgressBg}>
              <View style={[styles.segmentedProgressFill, { width: `${targetProgress}%`, backgroundColor: colors.infoLight }]} />
              {/* Fake dots for the segmented look */}
              <View style={[styles.progressDot, { left: '33%', backgroundColor: colors.info }]} />
              <View style={[styles.progressDot, { left: '66%', backgroundColor: colors.primary }]} />
              <View style={[styles.progressDot, { right: 2, backgroundColor: '#FFF' }]} />
            </View>

            <View style={styles.progressLabelRow}>
              <Text style={[styles.progressLabel, { color: colors.textMuted }]}>Your Progress</Text>
              <Text style={[styles.progressLabelBold, { color: colors.text }]}>{formatCurrency(remainingTarget)} left</Text>
            </View>
          </View>

          {/* Bottom Indigo Banner */}
          <View style={[styles.mainCardBanner, { backgroundColor: colors.primary }]}>
            <Text style={styles.bannerText}>You collected {formatCurrency(stats.totalCollectionsThisMonth)} this month</Text>
            <View style={styles.bannerBadge}>
              <Text style={styles.bannerBadgeText}>🔥 x {streak || 1}</Text>
            </View>
          </View>
        </View>

        {/* Stats Section Header */}
        <View style={styles.statsHeader}>
          <Text style={[styles.statsTitle, { color: colors.text }]}>Your Stats</Text>
          <TouchableOpacity onPress={loadDashboardData}>
            <Text style={[styles.statsAction, { color: colors.textMuted }]}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {/* 2x2 Grid */}
        <View style={styles.gridContainer}>
          {/* Top Left: Daily Collections */}
          <TouchableOpacity 
            style={[styles.gridItem, { backgroundColor: colors.surface }]}
            activeOpacity={0.8}
            onPress={() => navigateTo('reports')}
          >
            <View style={[styles.gridIconBg, { backgroundColor: colors.infoLight }]}>
              <Ionicons name="pie-chart" size={20} color={colors.primary} />
            </View>
            <Text style={[styles.gridItemTitle, { color: colors.text }]}>Daily Collections</Text>
            <Text style={[styles.gridItemSub, { color: colors.textMuted }]}>{formatCurrency(stats.todayCollections)} Achieved</Text>
          </TouchableOpacity>

          {/* Top Right: Pending Accounts */}
          <TouchableOpacity 
            style={[styles.gridItem, { backgroundColor: colors.surface }]}
            activeOpacity={0.8}
            onPress={() => navigateTo('customers', 'overdue')}
          >
            <View style={[styles.gridIconBg, { backgroundColor: colors.primary }]}>
              <MaterialCommunityIcons name="bell-ring" size={20} color="#FFF" />
            </View>
            <Text style={[styles.gridItemTitle, { color: colors.text }]}>Pending Alerts</Text>
            <Text style={[styles.gridItemSub, { color: colors.textMuted }]}>{stats.overdueCustomers} Accounts</Text>
          </TouchableOpacity>

          {/* Bottom Left: Supplier Payables */}
          <TouchableOpacity 
            style={[styles.gridItem, { backgroundColor: colors.surface }]}
            activeOpacity={0.8}
            onPress={() => navigateTo('suppliers')}
          >
            <View style={[styles.gridIconBg, { backgroundColor: colors.infoLight }]}>
              <MaterialCommunityIcons name="text-box-outline" size={20} color={colors.primary} />
            </View>
            <Text style={[styles.gridItemTitle, { color: colors.text }]}>Payables</Text>
            <Text style={[styles.gridItemSub, { color: colors.textMuted }]}>{formatCurrency(stats.totalSupplierPayable)} Due</Text>
          </TouchableOpacity>

          {/* Bottom Right: Total Customers */}
          <TouchableOpacity 
            style={[styles.gridItem, { backgroundColor: colors.surface }]}
            activeOpacity={0.8}
            onPress={() => navigateTo('customers')}
          >
            <View style={[styles.gridIconBg, { backgroundColor: colors.background }]}>
              <Ionicons name="bar-chart" size={20} color={colors.primary} />
            </View>
            <Text style={[styles.gridItemTitle, { color: colors.text }]}>Total Base</Text>
            <Text style={[styles.gridItemSub, { color: colors.textMuted }]}>{stats.totalCustomers} Customers</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>

      {/* ── Edit Target Modal ── */}
      <Modal
        visible={targetModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setTargetModalVisible(false)}
      >
        <KeyboardAvoidingView style={styles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Set Monthly Target</Text>
              <TouchableOpacity onPress={() => setTargetModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Target Collection Amount (₹) *</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              placeholder="e.g. 50000"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={newTargetInput}
              onChangeText={setNewTargetInput}
              autoFocus={true}
            />

            <TouchableOpacity
              onPress={handleSaveTarget}
              style={[styles.submitBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.submitBtnText}>Save Target</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}


const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  content: { padding: 24, paddingTop: 10, paddingBottom: 100 },
  
  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 0,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    ...Platform.select({
      web: { boxShadow: '0px 2px 4px rgba(0,0,0,0.1)' }
    })
  },

  // Target Card
  targetCard: {
    borderRadius: 24,
    padding: 18,
    marginBottom: 20,
  },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  targetMainText: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  targetSubText: {
    fontSize: 12,
    fontWeight: '500',
  },
  miniProgressBarContainer: {
    width: 60,
    height: 6,
    backgroundColor: '#E5E5EA',
    borderRadius: 3,
    overflow: 'hidden',
    marginLeft: 10,
  },
  miniProgressBar: {
    height: '100%',
    borderRadius: 3,
  },

  // Giant Main Card
  mainCard: {
    borderRadius: 28,
    marginBottom: 32,
    overflow: 'hidden', // to clip the bottom banner
  },
  mainCardInner: {
    padding: 24,
    paddingBottom: 28,
  },
  mainCardTitle: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 8,
  },
  mainCardAmount: {
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1,
  },
  mainCardSubAmount: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
    marginBottom: 24,
  },
  segmentedProgressBg: {
    height: 12,
    backgroundColor: '#F5F5F7',
    borderRadius: 6,
    position: 'relative',
    marginBottom: 16,
    justifyContent: 'center',
  },
  segmentedProgressFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 6,
  },
  progressDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    position: 'absolute',
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  progressLabelBold: {
    fontSize: 13,
    fontWeight: '800',
  },
  mainCardBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  bannerBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  bannerBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },

  // Stats Grid
  statsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  statsTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  statsAction: {
    fontSize: 14,
    fontWeight: '500',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 16,
  },
  gridItem: {
    width: '47%',
    borderRadius: 24,
    padding: 20,
    elevation: 1,
    ...Platform.select({
      web: { boxShadow: '0px 4px 10px rgba(0,0,0,0.03)' }
    })
  },
  gridIconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  gridItemTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  gridItemSub: {
    fontSize: 12,
    fontWeight: '500',
  },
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
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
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

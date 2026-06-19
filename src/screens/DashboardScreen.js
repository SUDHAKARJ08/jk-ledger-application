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
  SafeAreaView
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';

const { width } = Dimensions.get('window');

// ── Mini Inline Calendar ──────────────────────────────────────────────────────
function MiniCalendar({ colors, dueDates = [] }) {
  const today = new Date();
  const [displayMonth, setDisplayMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const year = displayMonth.getFullYear();
  const month = displayMonth.getMonth();

  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthName = displayMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  const prevMonth = () => setDisplayMonth(new Date(year, month - 1, 1));
  const nextMonth = () => setDisplayMonth(new Date(year, month + 1, 1));

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isToday = (d) => d === today.getDate() && month === today.getMonth() && year === today.getFullYear();
  const hasDue = (d) => {
    const str = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return dueDates.includes(str);
  };

  const dayLabels = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  return (
    <View style={[calStyles.wrapper, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {/* Header */}
      <View style={calStyles.header}>
        <TouchableOpacity onPress={prevMonth} style={calStyles.navBtn}>
          <Ionicons name="chevron-back" size={18} color={colors.primary} />
        </TouchableOpacity>
        <Text style={[calStyles.monthTitle, { color: colors.text }]}>{monthName}</Text>
        <TouchableOpacity onPress={nextMonth} style={calStyles.navBtn}>
          <Ionicons name="chevron-forward" size={18} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Day labels */}
      <View style={calStyles.dayRow}>
        {dayLabels.map(dl => (
          <Text key={dl} style={[calStyles.dayLabel, { color: colors.textMuted }]}>{dl}</Text>
        ))}
      </View>

      {/* Date grid */}
      <View style={calStyles.grid}>
        {cells.map((d, idx) => {
          if (!d) return <View key={`e-${idx}`} style={calStyles.cell} />;
          const todayCell = isToday(d);
          const dueCell = hasDue(d);
          return (
            <View key={`d-${d}`} style={calStyles.cell}>
              <View style={[
                calStyles.dateCircle,
                todayCell && { backgroundColor: colors.primary },
                dueCell && !todayCell && { borderWidth: 1.5, borderColor: colors.warning }
              ]}>
                <Text style={[
                  calStyles.dateText,
                  { color: todayCell ? '#FFFFFF' : colors.text },
                  dueCell && !todayCell && { color: colors.warning, fontWeight: '700' }
                ]}>
                  {d}
                </Text>
              </View>
              {dueCell && !todayCell && (
                <View style={[calStyles.dueDot, { backgroundColor: colors.warning }]} />
              )}
            </View>
          );
        })}
      </View>

      {/* Legend */}
      <View style={calStyles.legend}>
        <View style={calStyles.legendItem}>
          <View style={[calStyles.legendDot, { backgroundColor: colors.primary }]} />
          <Text style={[calStyles.legendText, { color: colors.textMuted }]}>Today</Text>
        </View>
        <View style={calStyles.legendItem}>
          <View style={[calStyles.legendDot, { backgroundColor: colors.warning }]} />
          <Text style={[calStyles.legendText, { color: colors.textMuted }]}>Due/Reminder</Text>
        </View>
      </View>
    </View>
  );
}

const calStyles = StyleSheet.create({
  wrapper: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    marginBottom: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  dayRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  dayLabel: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    marginBottom: 4,
  },
  dateCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: {
    fontSize: 12,
    fontWeight: '500',
  },
  dueDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 1,
  },
  legend: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
    gap: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
// ─────────────────────────────────────────────────────────────────────────────

export default function DashboardScreen({ theme, currentUser, navigateTo, onQuickAction }) {
  const colors = COLORS[theme];
  
  const [stats, setStats] = useState({
    totalCustomerPending: 0,
    todayPendingAdded: 0,
    todayCollections: 0,
    totalSupplierPayable: 0,
    overdueCustomers: 0,
    overdueSuppliers: 0,
  });
  
  const [recentActivities, setRecentActivities] = useState([]);
  const [calendarDueDates, setCalendarDueDates] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const customers = await dbService.getCustomers();
      const suppliers = await dbService.getSuppliers();
      const logs = await dbService.getAuditLogs();
      
      const todayStr = new Date().toISOString().split('T')[0];

      let totalCustPending = 0;
      let todayAdded = 0;
      let todayColl = 0;
      let overdueCustCount = 0;

      for (const c of customers) {
        totalCustPending += c.pendingAmount;
        
        const txs = await dbService.getCustomerTransactions(c.id);
        const todayTxs = txs.filter(t => t.date === todayStr && !t.isDeleted);
        
        for (const t of todayTxs) {
          if (t.type === 'DUE_ADDED') todayAdded += t.amount;
          if (t.type === 'PARTIAL_PAYMENT' || t.type === 'FULL_PAYMENT') todayColl += t.amount;
        }

        if (c.pendingAmount > 0) {
          const diffTime = Math.abs(new Date() - new Date(c.lastActivityDate));
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          if (diffDays > 30) overdueCustCount++;
        }
      }

      let totalSupPayable = 0;
      let overdueSupCount = 0;
      const dueDates = [];

      for (const s of suppliers) {
        totalSupPayable += s.payableAmount;
        if (s.payableAmount > 0) {
          overdueSupCount++;
          // Mark upcoming due days (next 30 days) in the calendar
          const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
          const targetDay = dayNames.indexOf(s.weeklyDueDay);
          if (targetDay >= 0) {
            for (let i = 0; i <= 30; i++) {
              const d = new Date();
              d.setDate(d.getDate() + i);
              if (d.getDay() === targetDay) {
                dueDates.push(d.toISOString().split('T')[0]);
              }
            }
          }
        }
      }

      setStats({
        totalCustomerPending: totalCustPending,
        todayPendingAdded: todayAdded,
        todayCollections: todayColl,
        totalSupplierPayable: totalSupPayable,
        overdueCustomers: overdueCustCount,
        overdueSuppliers: Math.min(overdueSupCount, suppliers.length),
      });

      setCalendarDueDates([...new Set(dueDates)]);

      setRecentActivities(logs.slice(0, 5));

    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val) => {
    return '₹' + parseFloat(val).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <ScrollView 
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Header bar */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.welcomeText, { color: colors.textMuted }]}>Welcome back,</Text>
          <Text style={[styles.userName, { color: colors.text }]}>{currentUser?.name}</Text>
        </View>
        <TouchableOpacity 
          style={[styles.syncBtn, { backgroundColor: colors.primaryLight }]}
          onPress={loadDashboardData}
        >
          <Ionicons name="refresh" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Hero Financial Summary Card — tappable → customers */}
      <TouchableOpacity 
        style={[styles.heroCard, { backgroundColor: colors.primary }]}
        activeOpacity={0.9}
        onPress={() => navigateTo('customers')}
      >
        <View style={styles.heroRow}>
          <View>
            <Text style={styles.heroTitle}>TOTAL CUSTOMER PENDING</Text>
            <Text style={styles.heroAmount}>{formatCurrency(stats.totalCustomerPending)}</Text>
          </View>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="wallet-outline" size={28} color="#FFFFFF" />
          </View>
        </View>
        
        <View style={styles.heroDivider} />

        <View style={styles.heroSubstats}>
          <View style={styles.substatItem}>
            <Text style={styles.substatLabel}>Today's Pending</Text>
            <Text style={styles.substatValue}>+{formatCurrency(stats.todayPendingAdded)}</Text>
          </View>
          <View style={styles.substatVerticalDivider} />
          <View style={styles.substatItem}>
            <Text style={styles.substatLabel}>Today's Collections</Text>
            <Text style={[styles.substatValue, { color: '#34D399' }]}>{formatCurrency(stats.todayCollections)}</Text>
          </View>
        </View>
        <Text style={styles.tapHint}>Tap to view customers →</Text>
      </TouchableOpacity>

      {/* Supplier & Overdue Grid — both tappable */}
      <View style={styles.gridRow}>
        <TouchableOpacity 
          style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          activeOpacity={0.8}
          onPress={() => navigateTo('suppliers')}
        >
          <View style={[styles.gridIconBg, { backgroundColor: colors.warningLight }]}>
            <MaterialCommunityIcons name="truck-delivery" size={22} color={colors.warning} />
          </View>
          <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Supplier Payable</Text>
          <Text style={[styles.gridValue, { color: colors.text }]}>{formatCurrency(stats.totalSupplierPayable)}</Text>
          <Text style={[styles.tapHintSmall, { color: colors.primary }]}>View →</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          activeOpacity={0.8}
          onPress={() => navigateTo('customers', 'overdue')}
        >
          <View style={[styles.gridIconBg, { backgroundColor: colors.dangerLight }]}>
            <MaterialCommunityIcons name="alert-circle-outline" size={22} color={colors.danger} />
          </View>
          <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Overdue Accounts</Text>
          <Text style={[styles.gridValue, { color: colors.danger }]}>
            {stats.overdueCustomers} Cust
          </Text>
          <Text style={[styles.tapHintSmall, { color: colors.danger }]}>View →</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Action Panel */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick Actions</Text>
      <View style={styles.actionRow}>
        <TouchableOpacity 
          style={[styles.actionButton, { backgroundColor: colors.surface, borderColor: colors.border }]} 
          onPress={() => onQuickAction('addPending')}
        >
          <View style={[styles.actionIconBg, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="add-circle" size={24} color={colors.primary} />
          </View>
          <Text style={[styles.actionLabel, { color: colors.text }]}>Add Pending</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.actionButton, { backgroundColor: colors.surface, borderColor: colors.border }]} 
          onPress={() => navigateTo('ocr')}
        >
          <View style={[styles.actionIconBg, { backgroundColor: colors.successLight }]}>
            <Ionicons name="scan" size={24} color={colors.success} />
          </View>
          <Text style={[styles.actionLabel, { color: colors.text }]}>OCR Scan</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.actionButton, { backgroundColor: colors.surface, borderColor: colors.border }]} 
          onPress={() => onQuickAction('addPayment')}
        >
          <View style={[styles.actionIconBg, { backgroundColor: colors.warningLight }]}>
            <Ionicons name="card-outline" size={24} color={colors.warning} />
          </View>
          <Text style={[styles.actionLabel, { color: colors.text }]}>Record Pay</Text>
        </TouchableOpacity>
      </View>

      {/* ── Inline Calendar (replaces bar chart) ── */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Payments Calendar</Text>
      <MiniCalendar colors={colors} dueDates={calendarDueDates} />

      {/* Recent Activity Feed */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Activities</Text>
      <View style={[styles.activitiesContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {recentActivities.length === 0 ? (
          <Text style={[styles.noActivityText, { color: colors.textMuted }]}>No recent activity logs.</Text>
        ) : (
          recentActivities.map((log) => {
            let logIcon = 'plus-circle-outline';
            let iconColor = colors.success;

            if (log.operation === 'SOFT_DELETE') {
              logIcon = 'delete-outline';
              iconColor = colors.danger;
            } else if (log.operation === 'UPDATE') {
              logIcon = 'pencil-outline';
              iconColor = colors.warning;
            }

            const safeParse = (str) => {
              if (!str) return {};
              try { return JSON.parse(str); } catch (e) { return { name: str }; }
            };

            const cleanNewVal = safeParse(log.newValue);
            const details = cleanNewVal.name || cleanNewVal.notes || `${log.entity} update`;

            return (
              <View key={log.id} style={[styles.activityRow, { borderBottomColor: colors.border }]}>
                <View style={[styles.activityIconBg, { backgroundColor: iconColor + '1A' }]}>
                  <MaterialCommunityIcons name={logIcon} size={20} color={iconColor} />
                </View>
                <View style={styles.activityMeta}>
                  <Text style={[styles.activityTitle, { color: colors.text }]}>
                    {log.operation} {log.entity.toUpperCase()}
                  </Text>
                  <Text style={[styles.activityDesc, { color: colors.textMuted }]} numberOfLines={1}>
                    {details} by {log.editedBy}
                  </Text>
                </View>
                <Text style={[styles.activityTime, { color: colors.textMuted }]}>
                  {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  content: { padding: SPACING.md, paddingBottom: 100 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  welcomeText: { fontSize: 14, fontWeight: '500' },
  userName: { fontSize: 22, fontWeight: '800' },
  syncBtn: {
    width: 44, height: 44, borderRadius: 22,
    justifyContent: 'center', alignItems: 'center',
  },
  heroCard: {
    borderRadius: 24, padding: SPACING.lg, marginBottom: SPACING.lg,
  },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTitle: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  heroAmount: { color: '#FFFFFF', fontSize: 30, fontWeight: '800', marginTop: 4 },
  heroBadge: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    width: 52, height: 52, borderRadius: 26,
    justifyContent: 'center', alignItems: 'center',
  },
  heroDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.15)', marginVertical: SPACING.md },
  heroSubstats: { flexDirection: 'row', justifyContent: 'space-between' },
  substatItem: { flex: 1 },
  substatLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '500' },
  substatValue: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', marginTop: 2 },
  substatVerticalDivider: {
    width: 1, backgroundColor: 'rgba(255,255,255,0.15)', marginHorizontal: SPACING.md,
  },
  tapHint: {
    color: 'rgba(255,255,255,0.6)', fontSize: 10, fontWeight: '600',
    textAlign: 'right', marginTop: 8,
  },
  tapHintSmall: { fontSize: 10, fontWeight: '600', marginTop: 4 },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.lg },
  gridCard: { width: '48%', borderRadius: 18, padding: SPACING.md, borderWidth: 1 },
  gridIconBg: {
    width: 40, height: 40, borderRadius: 20,
    justifyContent: 'center', alignItems: 'center', marginBottom: 10,
  },
  gridLabel: { fontSize: 11, fontWeight: '500' },
  gridValue: { fontSize: 17, fontWeight: '800', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10, marginTop: 4 },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.lg },
  actionButton: { width: '31%', borderRadius: 16, padding: SPACING.md, alignItems: 'center', borderWidth: 1 },
  actionIconBg: {
    width: 44, height: 44, borderRadius: 22,
    justifyContent: 'center', alignItems: 'center', marginBottom: 8,
  },
  actionLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  activitiesContainer: { borderRadius: 20, paddingHorizontal: SPACING.md, borderWidth: 1, marginBottom: 20 },
  activityRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: SPACING.md, borderBottomWidth: 1,
  },
  activityIconBg: {
    width: 34, height: 34, borderRadius: 17,
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  activityMeta: { flex: 1 },
  activityTitle: { fontSize: 12, fontWeight: '700' },
  activityDesc: { fontSize: 11, marginTop: 2 },
  activityTime: { fontSize: 11, fontWeight: '500' },
  noActivityText: { paddingVertical: SPACING.lg, textAlign: 'center', fontSize: 13 },
});

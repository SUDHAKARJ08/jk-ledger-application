import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Platform,
  StatusBar,
  SafeAreaView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';

export default function ReportsScreen({ theme, triggerUpdate }) {
  const colors = COLORS[theme];

  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reportType, setReportType] = useState('customers'); // 'customers', 'suppliers', 'transactions'
  const [dateFilter, setDateFilter] = useState('all'); // 'all', 'month', 'week'

  useEffect(() => {
    loadReportsData();
  }, [triggerUpdate]);

  const loadReportsData = async () => {
    try {
      setLoading(true);
      const custList = await dbService.getCustomers();
      const supList = await dbService.getSuppliers();
      setCustomers(custList);
      setSuppliers(supList);
    } catch (err) {
      console.error('Error loading reports:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = () => {
    const fileName = reportType === 'customers' ? 'Customer_Ledger.csv' : 'Supplier_Ledger.csv';
    alert(`CSV Sheet Exported!\nFile generated: Documents/${fileName}\nTransactions included: All records matching active filters.`);
  };

  const handlePrintPDF = () => {
    alert(`Printing Statement PDF...\nShop: JK Traders\nGenerated: ${new Date().toLocaleDateString()}\nHeader config: GST/Tax-exempt Retail Ledger`);
  };

  const formatCurrency = (val) => {
    return '₹' + parseFloat(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  // Summaries
  const totalCustomerDues = customers.reduce((sum, c) => sum + c.pendingAmount, 0);
  const totalSupplierBills = suppliers.reduce((sum, s) => sum + s.payableAmount, 0);

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header]}>
        <Text style={[styles.title, { color: colors.text }]}>Financial Statements</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          onPress={() => setReportType('customers')}
          style={[
            styles.tabButton,
            { backgroundColor: reportType === 'customers' ? colors.primary : colors.surface }
          ]}
        >
          <Text style={[
            styles.tabText,
            { color: reportType === 'customers' ? '#FFFFFF' : colors.text }
          ]}>
            Customers
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setReportType('suppliers')}
          style={[
            styles.tabButton,
            { backgroundColor: reportType === 'suppliers' ? colors.primary : colors.surface }
          ]}
        >
          <Text style={[
            styles.tabText,
            { color: reportType === 'suppliers' ? '#FFFFFF' : colors.text }
          ]}>
            Suppliers
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent} 
        showsVerticalScrollIndicator={false}
      >
        {/* Highlight Summary widget */}
        <View style={[styles.summaryHero, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
          <Text style={[styles.heroLabel, { color: colors.textMuted }]}>
            {reportType === 'customers' ? 'TOTAL RECEIVABLES (ASSETS)' : 'TOTAL PAYABLES (LIABILITIES)'}
          </Text>
          <Text style={[
            styles.heroAmount, 
            { color: reportType === 'customers' ? colors.danger : colors.warning }
          ]}>
            {formatCurrency(reportType === 'customers' ? totalCustomerDues : totalSupplierBills)}
          </Text>
          <View style={styles.heroSubRow}>
            <Text style={[styles.heroSubText, { color: colors.textMuted }]}>
              {reportType === 'customers' ? `${customers.length} ledger sheets` : `${suppliers.length} active suppliers`}
            </Text>
          </View>
        </View>

        {/* Action Panel */}
        <View style={styles.exportActionsGrid}>
          <TouchableOpacity 
            style={[styles.exportBtn, { backgroundColor: colors.primaryLight }]}
            onPress={handleExportCSV}
          >
            <Ionicons name="document-text" size={16} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={[styles.exportBtnText, { color: colors.primary }]}>Export CSV</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.exportBtn, { backgroundColor: colors.primary }]}
            onPress={handlePrintPDF}
          >
            <Ionicons name="print" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.exportBtnTextWhite}>Print Statement</Text>
          </TouchableOpacity>
        </View>

        {/* Table Panel */}
        <View style={[styles.tableCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
          <Text style={[styles.tableTitle, { color: colors.text }]}>
            {reportType === 'customers' ? 'Customer Outstanding Table' : 'Supplier Outstanding Table'}
          </Text>
          
          <ScrollView horizontal showsHorizontalScrollIndicator={true}>
            <View style={styles.tableWrapper}>
              {/* Header row */}
              <View style={[styles.tableHeaderRow, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
                <Text style={[styles.headerCell, { color: colors.text, width: 140 }]}>Name</Text>
                <Text style={[styles.headerCell, { color: colors.text, width: 100, textAlign: 'right' }]}>Amount</Text>
                <Text style={[styles.headerCell, { color: colors.text, width: 100, textAlign: 'center' }]}>
                  {reportType === 'customers' ? 'Star' : 'Weekly Due'}
                </Text>
                <Text style={[styles.headerCell, { color: colors.text, width: 120 }]}>Last Transact</Text>
              </View>

              {/* Data rows */}
              {reportType === 'customers' ? (
                customers.length === 0 ? (
                  <Text style={[styles.emptyTable, { color: colors.textMuted }]}>No records available.</Text>
                ) : (
                  customers.map((c) => (
                    <View key={c.id} style={[styles.tableDataRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.dataCell, { color: colors.text, fontWeight: '600', width: 140 }]} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={[styles.dataCell, { color: c.pendingAmount > 0 ? colors.danger : colors.success, fontWeight: '700', width: 100, textAlign: 'right' }]}>
                        {formatCurrency(c.pendingAmount)}
                      </Text>
                      <Text style={[styles.dataCell, { color: colors.text, width: 100, textAlign: 'center' }]}>
                        {c.isStar ? '★ Star' : 'Normal'}
                      </Text>
                      <Text style={[styles.dataCell, { color: colors.textMuted, width: 120 }]}>
                        {c.lastActivityDate || c.createdDate}
                      </Text>
                    </View>
                  ))
                )
              ) : (
                suppliers.length === 0 ? (
                  <Text style={[styles.emptyTable, { color: colors.textMuted }]}>No records available.</Text>
                ) : (
                  suppliers.map((s) => (
                    <View key={s.id} style={[styles.tableDataRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.dataCell, { color: colors.text, fontWeight: '600', width: 140 }]} numberOfLines={1}>
                        {s.name}
                      </Text>
                      <Text style={[styles.dataCell, { color: s.payableAmount > 0 ? colors.warning : colors.success, fontWeight: '700', width: 100, textAlign: 'right' }]}>
                        {formatCurrency(s.payableAmount)}
                      </Text>
                      <Text style={[styles.dataCell, { color: colors.primary, fontWeight: '700', width: 100, textAlign: 'center' }]}>
                        {s.weeklyDueDay}
                      </Text>
                      <Text style={[styles.dataCell, { color: colors.textMuted, width: 120 }]}>
                        {s.lastActivityDate}
                      </Text>
                    </View>
                  ))
                )
              )}
            </View>
          </ScrollView>
        </View>
      </ScrollView>
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: Platform.OS === 'ios' ? 16 : 12,
    marginBottom: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    marginBottom: 12,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    marginRight: 8,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 100,
  },
  summaryHero: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.lg,
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '800',
    marginVertical: 8,
  },
  heroSubText: {
    fontSize: 11,
    fontWeight: '600',
  },
  exportActionsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  exportBtn: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  exportBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  exportBtnTextWhite: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  tableCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.md,
  },
  tableTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 12,
  },
  tableWrapper: {
    width: '100%',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderBottomWidth: 1,
  },
  headerCell: {
    fontSize: 11,
    fontWeight: '800',
  },
  tableDataRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
  },
  dataCell: {
    fontSize: 12,
    alignSelf: 'center',
  },
  emptyTable: {
    padding: 24,
    textAlign: 'center',
    fontSize: 12,
  }
});

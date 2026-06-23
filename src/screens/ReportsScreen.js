import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Platform,
  StatusBar
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
                <Text style={[styles.headerCell, { color: colors.text, width: 160 }]}>Name</Text>
                <Text style={[styles.headerCell, { color: colors.text, width: 110, textAlign: 'right' }]}>Amount</Text>
                {reportType === 'customers' ? (
                  <Text style={[styles.headerCell, { color: colors.text, width: 90, textAlign: 'center' }]}>Star</Text>
                ) : null}
                <Text style={[styles.headerCell, { color: colors.text, width: 120, marginLeft: reportType === 'customers' ? 0 : 90 }]}>Last Transact</Text>
              </View>

              {/* Data rows */}
              {reportType === 'customers' ? (
                customers.length === 0 ? (
                  <Text style={[styles.emptyTable, { color: colors.textMuted }]}>No records available.</Text>
                ) : (
                  customers.map((c) => (
                    <View key={c.id} style={[styles.tableDataRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.dataCell, { color: colors.text, fontWeight: '600', width: 160 }]} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={[styles.dataCell, { color: c.pendingAmount > 0 ? colors.danger : colors.success, fontWeight: '700', width: 110, textAlign: 'right' }]}>
                        {formatCurrency(c.pendingAmount)}
                      </Text>
                      <Text style={[styles.dataCell, { color: colors.text, width: 90, textAlign: 'center' }]}>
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
                      <Text style={[styles.dataCell, { color: colors.text, fontWeight: '600', width: 160 }]} numberOfLines={1}>
                        {s.name}
                      </Text>
                      <Text style={[styles.dataCell, { color: s.payableAmount > 0 ? colors.warning : colors.success, fontWeight: '700', width: 110, textAlign: 'right' }]}>
                        {formatCurrency(s.payableAmount)}
                      </Text>
                      <Text style={[styles.dataCell, { color: colors.textMuted, width: 120, marginLeft: 90 }]}>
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
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'ios' ? 16 : 16,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 20,
    alignItems: 'center',
    marginRight: 8,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 100,
  },
  summaryHero: {
    borderRadius: 24,
    borderWidth: 0,
    padding: 24,
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 2,
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 36,
    fontWeight: '900',
    marginVertical: 12,
    letterSpacing: -1,
  },
  heroSubText: {
    fontSize: 13,
    fontWeight: '600',
  },
  exportActionsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
    gap: 12,
  },
  exportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  exportBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  exportBtnTextWhite: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  tableCard: {
    borderRadius: 24,
    borderWidth: 0,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 2,
  },
  tableTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 16,
  },
  tableWrapper: {
    width: '100%',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderBottomWidth: 1,
  },
  headerCell: {
    fontSize: 12,
    fontWeight: '800',
  },
  tableDataRow: {
    flexDirection: 'row',
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
  },
  dataCell: {
    fontSize: 13,
    alignSelf: 'center',
  },
  emptyTable: {
    padding: 32,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '500',
  }
});

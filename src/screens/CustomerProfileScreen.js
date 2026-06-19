import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  Modal, TextInput, Alert, Platform, ActivityIndicator, StatusBar, SafeAreaView
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SPACING } from '../styles/theme';
import { dbService } from '../services/db';
import { exportCustomerStatementPDF } from '../utils/pdfExport';

export default function CustomerProfileScreen({ theme, customerId, onBack, currentUser, triggerUpdate }) {
  const colors = COLORS[theme];
  
  const [customer, setCustomer] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Transaction add modal
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [txType, setTxType] = useState('DUE_ADDED');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [payMode, setPayMode] = useState('Cash'); // Cash | GPay | Bank

  // Card action sheet (tap card → edit/delete)
  const [selectedTx, setSelectedTx] = useState(null);
  const [actionSheetVisible, setActionSheetVisible] = useState(false);

  // Edit transaction modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');

  useEffect(() => { loadProfile(); }, [customerId]);

  const loadProfile = async () => {
    try {
      setLoading(true);
      const customers = await dbService.getCustomers();
      const match = customers.find(c => c.id === customerId);
      if (match) {
        setCustomer(match);
        const txList = await dbService.getCustomerTransactions(customerId);
        setTransactions(txList);
      }
    } catch (err) { console.error('Error loading profile:', err); }
    finally { setLoading(false); }
  };

  const handleStarToggle = async () => {
    try {
      const updatedStar = !customer.isStar;
      await dbService.updateCustomer(customer.id, { ...customer, isStar: updatedStar });
      await dbService.addAuditLog({ operation: 'UPDATE', entity: 'customer', entityId: customer.id, newValue: { isStar: updatedStar }, editedBy: currentUser?.name || 'admin' });
      loadProfile(); triggerUpdate();
    } catch { Alert.alert('Error', 'Failed to update star status'); }
  };

  const handleAddTransaction = async () => {
    const parsedAmt = parseFloat(amount);
    if (!parsedAmt || parsedAmt <= 0) { Alert.alert('Invalid', 'Enter a valid amount greater than 0'); return; }
    try {
      const fullNotes = txType !== 'DUE_ADDED' 
        ? `${notes || 'Payment received'} [${payMode}]`
        : notes || 'Pending due added';

      const createdTx = await dbService.addCustomerTransaction({
        customerId: customer.id, type: txType,
        amount: parsedAmt, notes: fullNotes,
        addedBy: currentUser?.name || 'admin'
      });
      await dbService.addAuditLog({ operation: 'CREATE', entity: 'transaction', entityId: createdTx.id, newValue: createdTx, editedBy: currentUser?.name || 'admin' });
      setTxModalVisible(false); setAmount(''); setNotes(''); setPayMode('Cash');
      await loadProfile(); triggerUpdate();
    } catch { Alert.alert('Error', 'Unable to save transaction. Please retry.'); }
  };

  const handleDeleteTransaction = async (txId) => {
    Alert.alert(
      '⚠️ Permanent Delete',
      'This will permanently delete this transaction and adjust the customer balance. This CANNOT be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete Permanently', style: 'destructive', onPress: async () => {
          try {
            const txToDelete = transactions.find(t => t.id === txId);
            await dbService.deleteCustomerTransaction(txId, currentUser?.name || 'admin');
            await dbService.addAuditLog({ operation: 'SOFT_DELETE', entity: 'transaction', entityId: txId, oldValue: txToDelete, newValue: { isDeleted: 1 }, editedBy: currentUser?.name || 'admin' });
            setActionSheetVisible(false); setSelectedTx(null);
            await loadProfile(); triggerUpdate();
          } catch { Alert.alert('Error', 'Unable to delete transaction'); }
        }}
      ]
    );
  };

  const handleEditTransaction = async () => {
    const parsedAmt = parseFloat(editAmount);
    if (!parsedAmt || parsedAmt <= 0) { Alert.alert('Invalid', 'Enter a valid amount'); return; }
    // Since there's no updateTransaction in db, we delete + recreate
    try {
      const old = selectedTx;
      await dbService.deleteCustomerTransaction(old.id, currentUser?.name || 'admin');
      const newTx = await dbService.addCustomerTransaction({
        customerId: customer.id, type: old.type,
        amount: parsedAmt, notes: editNotes || old.notes,
        addedBy: currentUser?.name || 'admin'
      });
      await dbService.addAuditLog({ operation: 'UPDATE', entity: 'transaction', entityId: newTx.id, oldValue: old, newValue: newTx, editedBy: currentUser?.name || 'admin' });
      setEditModalVisible(false); setActionSheetVisible(false); setSelectedTx(null);
      await loadProfile(); triggerUpdate();
    } catch { Alert.alert('Error', 'Unable to update transaction'); }
  };

  const handleExportPDF = async () => {
    setExporting(true);
    try {
      await exportCustomerStatementPDF(customer, transactions);
    } catch {
      Alert.alert('Export Failed', 'Could not generate PDF. Please try again.');
    } finally { setExporting(false); }
  };

  const formatCurrency = (val) =>
    '₹' + parseFloat(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  const typeLabel = (type) => {
    if (type === 'DUE_ADDED') return 'DUES ADDED';
    if (type === 'PARTIAL_PAYMENT') return 'PARTIAL PAYMENT';
    if (type === 'FULL_PAYMENT') return 'FULL PAYMENT';
    if (type === 'ADJUSTMENT') return 'ADJUSTMENT';
    return type;
  };

  if (!customer) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const overdue = customer.pendingAmount > 0 &&
    (Math.abs(new Date() - new Date(customer.lastActivityDate)) / 86400000) > 30;

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      {/* ── Header ── */}
      <View style={[styles.header]}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>{customer.name}</Text>
          <TouchableOpacity onPress={handleStarToggle}>
            <Ionicons name={customer.isStar ? 'star' : 'star-outline'} size={16}
              color={customer.isStar ? '#FBBF24' : colors.textMuted} style={{ marginLeft: 6 }} />
          </TouchableOpacity>
        </View>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* ── Balance Card (compact) ── */}
        <View style={[styles.balanceCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.balanceRow}>
            <View>
              <Text style={[styles.balanceLabel, { color: colors.textMuted }]}>OUTSTANDING BALANCE</Text>
              <Text style={[styles.balanceAmount, {
                color: customer.pendingAmount > 0 ? (overdue ? colors.danger : colors.warning) : colors.success
              }]}>
                {formatCurrency(customer.pendingAmount)}
              </Text>
            </View>
            <View style={[styles.statusBadge, {
              backgroundColor: customer.pendingAmount > 0
                ? (overdue ? colors.dangerLight : colors.warningLight)
                : colors.successLight
            }]}>
              <Ionicons name={customer.pendingAmount > 0 ? (overdue ? 'alert-circle' : 'time') : 'checkmark-circle'}
                size={13} color={customer.pendingAmount > 0 ? (overdue ? colors.danger : colors.warning) : colors.success} />
              <Text style={[styles.statusText, {
                color: customer.pendingAmount > 0 ? (overdue ? colors.danger : colors.warning) : colors.success
              }]}>
                {customer.pendingAmount > 0 ? (overdue ? 'OVERDUE' : 'PENDING') : 'PAID'}
              </Text>
            </View>
          </View>

          {/* Single-line info row */}
          <View style={[styles.infoRow, { borderTopColor: colors.border }]}>
            <View style={styles.infoItem}>
              <Ionicons name="call-outline" size={12} color={colors.textMuted} />
              <Text style={[styles.infoText, { color: colors.textMuted }]} numberOfLines={1}>
                {customer.phone || 'No phone'}
              </Text>
            </View>
            {!!customer.address && (
              <View style={styles.infoItem}>
                <Ionicons name="location-outline" size={12} color={colors.textMuted} />
                <Text style={[styles.infoText, { color: colors.textMuted }]} numberOfLines={1}>
                  {customer.address}
                </Text>
              </View>
            )}
            {!!customer.notes && (
              <View style={styles.infoItem}>
                <Ionicons name="document-text-outline" size={12} color={colors.textMuted} />
                <Text style={[styles.infoText, { color: colors.textMuted }]} numberOfLines={1} style={{ fontStyle: 'italic' }}>
                  {customer.notes}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* ── Action Buttons ── */}
        <View style={styles.actionGrid}>
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.danger }]}
            onPress={() => { setTxType('DUE_ADDED'); setTxModalVisible(true); }}>
            <Ionicons name="add-circle-outline" size={18} color="#FFF" style={{ marginRight: 6 }} />
            <Text style={styles.actionBtnText}>Add Dues</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.success }]}
            onPress={() => { setTxType('PARTIAL_PAYMENT'); setTxModalVisible(true); }}>
            <Ionicons name="cash-outline" size={18} color="#FFF" style={{ marginRight: 6 }} />
            <Text style={styles.actionBtnText}>Add Payment</Text>
          </TouchableOpacity>
        </View>

        {/* ── Ledger Timeline ── */}
        <View style={styles.ledgerHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Ledger  <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '500' }}>({transactions.length} entries)</Text>
          </Text>
          <Text style={[styles.tapHint, { color: colors.textMuted }]}>Tap entry to edit/delete</Text>
        </View>

        {transactions.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="document-text-outline" size={36} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>No ledger entries yet.</Text>
          </View>
        ) : (
          transactions.map((tx) => {
            const isDue = tx.type === 'DUE_ADDED' || tx.type === 'ADJUSTMENT';
            const tColor = isDue ? colors.danger : colors.success;
            const tBg = isDue ? colors.dangerLight : colors.successLight;
            return (
              <TouchableOpacity
                key={tx.id}
                style={[styles.txCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => { setSelectedTx(tx); setActionSheetVisible(true); }}
                activeOpacity={0.8}
              >
                <View style={[styles.txTypePill, { backgroundColor: tBg }]}>
                  <Text style={[styles.txTypePillText, { color: tColor }]}>{typeLabel(tx.type)}</Text>
                </View>
                <View style={styles.txCardBody}>
                  <View style={styles.txCardLeft}>
                    <Text style={[styles.txAmount, { color: tColor }]}>
                      {isDue ? '+' : '-'}{formatCurrency(tx.amount)}
                    </Text>
                    {!!tx.notes && (
                      <Text style={[styles.txNotes, { color: colors.textMuted }]} numberOfLines={1}>{tx.notes}</Text>
                    )}
                  </View>
                  <View style={styles.txCardRight}>
                    <Text style={[styles.txDate, { color: colors.textMuted }]}>{tx.date}</Text>
                    <Text style={[styles.txBy, { color: colors.textMuted }]}>by {tx.addedBy}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* ── Bottom Export Button Bar ── */}
      <View style={[styles.bottomBar, { borderTopColor: colors.border, backgroundColor: colors.surface }]}>
        <TouchableOpacity 
          style={[styles.bottomExportBtn, { backgroundColor: colors.primary }]} 
          onPress={handleExportPDF} 
          disabled={exporting}
        >
          {exporting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="download-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.bottomExportBtnText}>Export PDF Statement</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Action Sheet: Edit / Delete ── */}
      <Modal visible={actionSheetVisible} transparent animationType="slide" onRequestClose={() => setActionSheetVisible(false)}>
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setActionSheetVisible(false)}>
          <View style={[styles.sheetCard, { backgroundColor: colors.surface }]}>
            <View style={styles.sheetHandle} />
            {selectedTx && (
              <>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  {typeLabel(selectedTx.type)} — {formatCurrency(selectedTx.amount)}
                </Text>
                <Text style={[styles.sheetSub, { color: colors.textMuted }]}>{selectedTx.date}  {selectedTx.notes ? `· ${selectedTx.notes}` : ''}</Text>
                <View style={[styles.sheetDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity style={styles.sheetAction} onPress={() => {
                  setEditAmount(String(selectedTx.amount));
                  setEditNotes(selectedTx.notes || '');
                  setActionSheetVisible(false);
                  setEditModalVisible(true);
                }}>
                  <Ionicons name="pencil-outline" size={20} color={colors.primary} />
                  <Text style={[styles.sheetActionText, { color: colors.primary }]}>Edit Transaction</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.sheetAction} onPress={() => handleDeleteTransaction(selectedTx.id)}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  <Text style={[styles.sheetActionText, { color: colors.danger }]}>Delete Permanently</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.sheetCancelBtn, { borderColor: colors.border }]} onPress={() => setActionSheetVisible(false)}>
                  <Text style={[styles.sheetCancelText, { color: colors.textMuted }]}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Edit Transaction Modal ── */}
      <Modal visible={editModalVisible} transparent animationType="slide" onRequestClose={() => setEditModalVisible(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Transaction</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Amount (INR) *</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              placeholder="₹ 0.00" placeholderTextColor={colors.textMuted}
              keyboardType="numeric" value={editAmount} onChangeText={setEditAmount} autoFocus
            />
            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Notes / Remarks</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              placeholder="Update note..." placeholderTextColor={colors.textMuted}
              value={editNotes} onChangeText={setEditNotes}
            />
            <TouchableOpacity onPress={handleEditTransaction}
              style={[styles.submitBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.submitBtnText}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Add Transaction Modal ── */}
      <Modal visible={txModalVisible} transparent animationType="slide" onRequestClose={() => setTxModalVisible(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {txType === 'DUE_ADDED' ? '📋 Add Pending Dues' : '💵 Record Payment'}
              </Text>
              <TouchableOpacity onPress={() => setTxModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Amount (INR) *</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background, fontSize: 20, fontWeight: '700' }]}
              placeholder="₹ 0.00" placeholderTextColor={colors.textMuted}
              keyboardType="numeric" value={amount} onChangeText={setAmount} autoFocus
            />

            <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
              {txType === 'DUE_ADDED' ? 'Bill / Notes' : 'Remarks'}
            </Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              placeholder={txType === 'DUE_ADDED' ? 'e.g. Rice bags, snacks bill' : 'e.g. Partial recovery'}
              placeholderTextColor={colors.textMuted} value={notes} onChangeText={setNotes}
            />

            {txType !== 'DUE_ADDED' && (
              <>
                <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Payment Mode</Text>
                <View style={styles.payModeRow}>
                  {['Cash', 'GPay', 'Bank'].map(mode => (
                    <TouchableOpacity key={mode} onPress={() => setPayMode(mode)}
                      style={[styles.payModeBtn, {
                        backgroundColor: payMode === mode ? colors.primary : colors.background,
                        borderColor: payMode === mode ? colors.primary : colors.border,
                      }]}>
                      <Text style={[styles.payModeTxt, { color: payMode === mode ? '#FFF' : colors.text }]}>{mode}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <TouchableOpacity onPress={handleAddTransaction}
              style={[styles.submitBtn, { backgroundColor: txType === 'DUE_ADDED' ? colors.danger : colors.success }]}>
              <Text style={styles.submitBtnText}>
                {txType === 'DUE_ADDED' ? 'Confirm Dues Added' : `Confirm Payment · ${payMode}`}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.md, paddingTop: Platform.OS === 'ios' ? 16 : 12, marginBottom: 6,
  },
  backBtn: { padding: 4 },
  headerCenter: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', marginHorizontal: 12,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', maxWidth: '85%' },
  exportBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  scrollContent: { padding: 8, paddingBottom: 100 },

  // Balance card
  balanceCard: { borderRadius: 14, borderWidth: 1, padding: 10, marginBottom: 10 },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  balanceLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  balanceAmount: { fontSize: 20, fontWeight: '800', marginTop: 1 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6, gap: 4 },
  statusText: { fontSize: 9, fontWeight: '800' },
  infoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, borderTopWidth: 1, paddingTop: 8 },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '48%' },
  infoText: { fontSize: 10, fontWeight: '500', flexShrink: 1 },

  // Actions
  actionGrid: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10, gap: 8 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 10 },
  actionBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  // Ledger header
  ledgerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  sectionTitle: { fontSize: 13, fontWeight: '800' },
  tapHint: { fontSize: 9, fontWeight: '500' },

  // Tx cards (no timeline dots/lines)
  txCard: {
    borderRadius: 10, borderWidth: 1, marginBottom: 5,
    overflow: 'hidden',
  },
  txTypePill: { paddingVertical: 2, paddingHorizontal: 8 },
  txTypePillText: { fontSize: 8, fontWeight: '800', letterSpacing: 0.5 },
  txCardBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6 },
  txCardLeft: { flex: 1 },
  txCardRight: { alignItems: 'flex-end' },
  txAmount: { fontSize: 14, fontWeight: '800' },
  txNotes: { fontSize: 10, marginTop: 1, fontWeight: '500' },
  txDate: { fontSize: 10, fontWeight: '600' },
  txBy: { fontSize: 9, marginTop: 1 },

  emptyBox: { borderRadius: 14, borderWidth: 1, padding: 28, alignItems: 'center' },
  emptyText: { fontSize: 13, marginTop: 8 },

  // Action sheet (bottom)
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheetCard: { borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 32 },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#CCC', alignSelf: 'center', marginBottom: 16 },
  sheetTitle: { fontSize: 15, fontWeight: '800', marginBottom: 2 },
  sheetSub: { fontSize: 12, marginBottom: 14 },
  sheetDivider: { height: 1, marginBottom: 10 },
  sheetAction: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  sheetActionText: { fontSize: 15, fontWeight: '600' },
  sheetCancelBtn: { borderTopWidth: 1, marginTop: 8, paddingTop: 14, alignItems: 'center' },
  sheetCancelText: { fontSize: 14, fontWeight: '600' },

  // Modals
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: SPACING.md, paddingBottom: 36 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  fieldLabel: { fontSize: 11, fontWeight: '600', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, marginBottom: 14 },
  payModeRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  payModeBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
  payModeTxt: { fontSize: 13, fontWeight: '700' },
  submitBtn: { paddingVertical: 13, borderRadius: 12, alignItems: 'center', marginTop: 4 },
  submitBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },

  // Bottom Export Bar Styles
  bottomBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomExportBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  bottomExportBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

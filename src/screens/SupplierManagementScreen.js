import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TextInput, 
  TouchableOpacity, 
  TouchableWithoutFeedback,
  Modal, 
  ScrollView, 
  Platform,
  StatusBar,
  Alert,
  KeyboardAvoidingView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';
import ModernCalendarPicker from '../components/ModernCalendarPicker';

export default function SupplierManagementScreen({ theme, currentUser, triggerUpdate, triggerRefresh }) {
  const colors = COLORS[theme];

  const [suppliers, setSuppliers] = useState([]);
  const [filteredSuppliers, setFilteredSuppliers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all', 'payable', 'paid'
  const [loading, setLoading] = useState(true);

  // Selected supplier detail view
  const [selectedSupplierId, setSelectedSupplierId] = useState(null);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [supplierTransactions, setSupplierTransactions] = useState([]);

  // Create Supplier Modal
  const [addSupplierModal, setAddSupplierModal] = useState(false);
  const [newSup, setNewSup] = useState({
    name: '',
    phone: '',
    address: ''
  });

  const [editSupplierModal, setEditSupplierModal] = useState(false);
  const [editSup, setEditSup] = useState(null);

  // Supplier transaction modal
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [txType, setTxType] = useState('BILL_ADDED'); // 'BILL_ADDED', 'PAYMENT'
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [overdueDate, setOverdueDate] = useState('');
  const [calendarVisible, setCalendarVisible] = useState(false);

  // Selected transaction states for action sheet and edit
  const [editTxModalVisible, setEditTxModalVisible] = useState(false);
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);
  const [actionSheetVisible, setActionSheetVisible] = useState(false);

  // Delete transaction confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [contextMenu, setContextMenu] = useState(null);
  const [ledgerFilter, setLedgerFilter] = useState('all');

  useEffect(() => {
    loadSuppliers();
  }, [triggerRefresh]);

  useEffect(() => {
    if (selectedSupplierId) {
      loadSupplierProfile(selectedSupplierId);
    }
  }, [selectedSupplierId]);

  const loadSuppliers = async () => {
    try {
      setLoading(true);
      const list = await dbService.getSuppliers();
      setSuppliers(list);
      applyFilter(list, searchQuery, activeFilter);
    } catch (err) {
      console.error('Error loading suppliers:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadSupplierProfile = async (id) => {
    try {
      const list = await dbService.getSuppliers();
      const match = list.find(s => s.id === id);
      if (match) {
        setSelectedSupplier(match);
        const txs = await dbService.getSupplierTransactions(id);
        setSupplierTransactions(txs);
      }
    } catch (err) {
      console.error('Error loading supplier profile:', err);
    }
  };

  const applyFilter = (list, query, filter) => {
    let result = [...list];

    // Apply Search
    if (query) {
      const q = query.toLowerCase();
      result = result.filter(s => 
        s.name.toLowerCase().includes(q) || 
        (s.phone && s.phone.includes(q))
      );
    }

    // Sorting: Overdue first, then alphabetical Ascending
    const today = new Date().toISOString().split('T')[0];
    result.sort((a, b) => {
      const aIsOverdue = a.payableAmount > 0 && a.overdueDate && a.overdueDate <= today;
      const bIsOverdue = b.payableAmount > 0 && b.overdueDate && b.overdueDate <= today;
      if (aIsOverdue && !bIsOverdue) return -1;
      if (!aIsOverdue && bIsOverdue) return 1;
      
      // Ascending alphabetical sort
      return a.name.localeCompare(b.name);
    });

    setFilteredSuppliers(result);
  };

  const handleSearch = (text) => {
    setSearchQuery(text);
    applyFilter(suppliers, text, activeFilter);
  };

  const handleFilterChange = (filter) => {
    setActiveFilter(filter);
    applyFilter(suppliers, searchQuery, filter);
  };

  const handleCreateSupplier = async () => {
    if (!newSup.name.trim()) {
      alert('Supplier name is required');
      return;
    }

    try {
      const created = await dbService.addSupplier({
        name: newSup.name,
        phone: newSup.phone,
        address: newSup.address
      });

      await dbService.addAuditLog({
        operation: 'CREATE',
        entity: 'supplier',
        entityId: created.id,
        newValue: created,
        editedBy: currentUser?.name || 'admin'
      });

      setAddSupplierModal(false);
      setNewSup({ name: '', phone: '', address: '' });
      await loadSuppliers();
      triggerUpdate();
    } catch (err) {
      alert('Error adding supplier.');
    }
  };

  const handleEditSupplier = async () => {
    if (!editSup.name.trim()) {
      alert('Supplier name is required');
      return;
    }
    try {
      await dbService.updateSupplier(editSup.id, {
        name: editSup.name,
        phone: editSup.phone,
        address: editSup.address
      });
      await dbService.addAuditLog({
        operation: 'UPDATE',
        entity: 'supplier',
        entityId: editSup.id,
        newValue: editSup,
        editedBy: currentUser?.name || 'admin'
      });
      setEditSupplierModal(false);
      setEditSup(null);
      await loadSupplierProfile(selectedSupplier.id);
      await loadSuppliers();
      triggerUpdate();
    } catch (err) {
      alert('Error updating supplier.');
    }
  };

  const handleDeleteSupplier = async (supplier) => {
    Alert.alert(
      'Delete Supplier',
      `Delete "${supplier.name}"? This will soft-delete the record.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await dbService.deleteSupplier(supplier.id, currentUser?.name || 'admin');
              await dbService.addAuditLog({
                operation: 'SOFT_DELETE',
                entity: 'supplier',
                entityId: supplier.id,
                oldValue: supplier,
                newValue: { isDeleted: 1 },
                editedBy: currentUser?.name || 'admin'
              });
              setSelectedSupplierId(null);
              setSelectedSupplier(null);
              await loadSuppliers();
              triggerUpdate();
            } catch (err) {
              alert('Could not delete supplier.');
            }
          }
        }
      ]
    );
  };

  const handleAddTransaction = async () => {
    const parsedAmt = parseFloat(amount);
    if (!parsedAmt || parsedAmt <= 0) {
      alert('Please enter a valid amount');
      return;
    }

    try {
      const createdTx = await dbService.addSupplierTransaction({
        supplierId: selectedSupplier.id,
        type: txType,
        amount: parsedAmt,
        notes: notes || (txType === 'BILL_ADDED' ? 'Goods invoice received' : 'Payment recorded'),
        addedBy: currentUser?.name || 'admin'
      });

      await dbService.addAuditLog({
        operation: 'CREATE',
        entity: 'supplier_transaction',
        entityId: createdTx.id,
        newValue: createdTx,
        editedBy: currentUser?.name || 'admin'
      });

      setTxModalVisible(false);
      setAmount('');
      setNotes('');
      
      await loadSupplierProfile(selectedSupplier.id);
      await loadSuppliers();
      triggerUpdate();
    } catch (err) {
      alert('Error saving record. Please retry.');
    }
  };

  const handleDeleteTransaction = async (txId) => {
    try {
      const txToDelete = supplierTransactions.find(t => t.id === txId);
      await dbService.deleteSupplierTransaction(txId, currentUser?.name || 'admin');

      await dbService.addAuditLog({
        operation: 'SOFT_DELETE',
        entity: 'supplier_transaction',
        entityId: txId,
        oldValue: txToDelete,
        newValue: { isDeleted: 1 },
        editedBy: currentUser?.name || 'admin'
      });

      setConfirmDeleteId(null);
      await loadSupplierProfile(selectedSupplier.id);
      await loadSuppliers();
      triggerUpdate();
    } catch (err) {
      alert('Error deleting transaction');
    }
  };

  const handleEditTransaction = async () => {
    const parsedAmt = parseFloat(editAmount);
    if (!parsedAmt || parsedAmt <= 0) { alert('Please enter a valid amount'); return; }
    try {
      const old = selectedTx;
      await dbService.deleteSupplierTransaction(old.id, currentUser?.name || 'admin');
      const newTx = await dbService.addSupplierTransaction({
        supplierId: selectedSupplier.id,
        type: old.type,
        amount: parsedAmt,
        notes: editNotes || old.notes,
        addedBy: currentUser?.name || 'admin'
      });
      await dbService.addAuditLog({
        operation: 'UPDATE',
        entity: 'supplier_transaction',
        entityId: newTx.id,
        oldValue: old,
        newValue: newTx,
        editedBy: currentUser?.name || 'admin'
      });
      setEditTxModalVisible(false);
      setActionSheetVisible(false);
      setSelectedTx(null);
      await loadSupplierProfile(selectedSupplier.id);
      await loadSuppliers();
      triggerUpdate();
    } catch (err) {
      alert('Error updating transaction');
    }
  };



  const formatCurrency = (val) => {
    return '₹' + parseFloat(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  // Render detail profile page if supplier is selected
  if (selectedSupplierId && selectedSupplier) {
    const overdue = selectedSupplier.payableAmount > 0;
    return (
      <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Detail Header */}
        <View style={[styles.header]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => {
            setSelectedSupplierId(null);
            setSelectedSupplier(null);
          }}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {selectedSupplier.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <TouchableOpacity onPress={() => { setEditSup({ ...selectedSupplier }); setEditSupplierModal(true); }}>
              <Ionicons name="pencil-outline" size={20} color={colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleDeleteSupplier(selectedSupplier)}>
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
            </TouchableOpacity>

          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContentCompact} showsVerticalScrollIndicator={false}>
          {/* Supplier Payable Card */}
          <View style={[styles.balanceCardCompact, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
            <View style={styles.balanceRow}>
              <View>
                <Text style={[styles.balanceLabel, { color: colors.textMuted }]}>TOTAL PAYABLE BALANCE</Text>
                <Text style={[styles.balanceAmountCompact, { color: overdue ? colors.warning : colors.success }]}>
                  {formatCurrency(selectedSupplier.payableAmount)}
                </Text>
              </View>
              
              <View style={[
                styles.statusBadgeCompact, 
                { backgroundColor: overdue ? colors.warningLight : colors.successLight }
              ]}>
                <Ionicons 
                  name={overdue ? "alert-circle-outline" : "checkmark-circle"} 
                  size={12} 
                  color={overdue ? colors.warning : colors.success} 
                />
                <Text style={[styles.statusTextCompact, { color: overdue ? colors.warning : colors.success }]}>
                  {overdue ? 'PAYABLE' : 'ALL PAID'}
                </Text>
              </View>
            </View>

            {/* Details list */}
            <View style={[styles.detailsSectionCompact, { borderTopColor: colors.border }]}>
              <View style={styles.detailRow}>
                <Ionicons name="call" size={13} color={colors.textMuted} style={{ marginRight: 6 }} />
                <Text style={[styles.detailText, { color: colors.text }]} numberOfLines={1}>{selectedSupplier.phone || 'No phone number added'}</Text>
              </View>
              {selectedSupplier.address ? (
                <View style={styles.detailRow}>
                  <Ionicons name="location" size={13} color={colors.textMuted} style={{ marginRight: 6 }} />
                  <Text style={[styles.detailText, { color: colors.text }]} numberOfLines={1}>{selectedSupplier.address}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Action grid */}
          <View style={styles.actionGridCompact}>
            <TouchableOpacity 
              style={[styles.profileActionBtnCompact, { backgroundColor: colors.warning }]}
              onPress={() => {
                setTxType('BILL_ADDED');
                setTxModalVisible(true);
              }}
            >
              <Ionicons name="receipt-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.actionBtnText}>Add Bill</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.profileActionBtnCompact, { backgroundColor: colors.success }]}
              onPress={() => {
                setTxType('PAYMENT');
                setTxModalVisible(true);
              }}
            >
              <Ionicons name="cash-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.actionBtnText}>Pay Supplier</Text>
            </TouchableOpacity>
          </View>

          {/* Transactions */}
          <View style={styles.ledgerHeader}>
            <Text style={[styles.sectionTitleCompact, { color: colors.text }]}>Supplier Bill Ledger</Text>
            <Text style={[styles.tapHint, { color: colors.textMuted }]}>Tap entry to edit/delete</Text>
          </View>
          
          {/* Ledger filters */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, paddingHorizontal: 24 }}>
            {['all', 'bills', 'payments'].map(f => {
              const isSel = ledgerFilter === f;
              const label = f === 'all' ? 'All' : f === 'bills' ? 'Bills' : 'Payments';
              return (
                <TouchableOpacity
                  key={f}
                  onPress={() => setLedgerFilter(f)}
                  style={{
                    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
                    backgroundColor: isSel ? colors.primary : colors.surface,
                    borderColor: isSel ? colors.primary : colors.border, borderWidth: 1
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: isSel ? '#FFF' : colors.text }}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          
          <View style={styles.timelineContainer}>
            {(() => {
              const filteredTxs = supplierTransactions.filter(tx => {
                if (ledgerFilter === 'bills') return tx.type === 'BILL_ADDED' || tx.type === 'ADJUSTMENT';
                if (ledgerFilter === 'payments') return tx.type === 'PAYMENT';
                return true;
              });

              if (filteredTxs.length === 0) {
                return (
                  <View style={[styles.emptyTimelineCompact, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Ionicons name="list-outline" size={32} color={colors.textMuted} />
                    <Text style={[styles.emptyTimelineText, { color: colors.textMuted }]}>
                      No entries for this filter.
                    </Text>
                  </View>
                );
              }

              return filteredTxs.map((tx) => {
                const isBill = tx.type === 'BILL_ADDED' || tx.type === 'ADJUSTMENT';
                const indicatorColor = isBill ? colors.warning : colors.success;
                const typeLabel = tx.type === 'BILL_ADDED' ? 'BILL RECEIVED' : 
                                  tx.type === 'PAYMENT' ? 'PAYMENT MADE' : 'ADJUSTMENT';

                return (
                  <TouchableOpacity
                    key={tx.id}
                    style={[styles.txCardCompact, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={() => { setSelectedTx(tx); setActionSheetVisible(true); }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.txTypePill, { backgroundColor: isBill ? colors.warningLight : colors.successLight }]}>
                      <Text style={[styles.txTypePillText, { color: indicatorColor }]}>{typeLabel}</Text>
                    </View>
                    <View style={styles.txCardBody}>
                      <View style={styles.txCardLeft}>
                        <Text style={[styles.txAmount, { color: indicatorColor }]}>
                          {isBill ? '+' : '-'}{formatCurrency(tx.amount)}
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
              });
            })()}
          </View>
        </ScrollView>

        {/* Add Transaction Modal */}
        <Modal
          visible={txModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setTxModalVisible(false)}
        >
          <KeyboardAvoidingView style={styles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {txType === 'BILL_ADDED' ? 'Add Supplier Bill' : 'Record Supplier Payment'}
                </Text>
                <TouchableOpacity onPress={() => setTxModalVisible(false)}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>

              <View style={styles.modalScroll}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Amount (INR) *</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.text, fontSize: 18, fontWeight: '700' }]}
                  placeholder="₹ 0.00"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                  autoFocus={true}
                />

                <Text style={[styles.fieldLabel, { color: colors.text }]}>Invoice No / Notes</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                  placeholder={txType === 'BILL_ADDED' ? "e.g., Inv #8839 - Wholesale Stock" : "e.g., Paid via Bank Transfer"}
                  placeholderTextColor={colors.textMuted}
                  value={notes}
                  onChangeText={setNotes}
                />

                {txType === 'BILL_ADDED' && (
                  <>
                    <Text style={[styles.fieldLabel, { color: colors.text }]}>Overdue Date (Optional)</Text>
                    <TouchableOpacity 
                      style={[styles.input, { borderColor: colors.border, justifyContent: 'center', minHeight: 52 }]}
                      onPress={() => setCalendarVisible(true)}
                    >
                      <Text style={{ color: overdueDate ? colors.text : colors.textMuted }}>
                        {overdueDate || 'Select Date from Calendar'}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}

                <TouchableOpacity
                  onPress={handleAddTransaction}
                  style={[
                    styles.submitBtn, 
                    { backgroundColor: txType === 'BILL_ADDED' ? colors.warning : colors.success }
                  ]}
                >
                  <Text style={styles.submitBtnText}>
                    Confirm {txType === 'BILL_ADDED' ? 'Bill Record' : 'Payment'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <ModernCalendarPicker
          visible={calendarVisible}
          theme={theme}
          initialDate={overdueDate}
          onSelect={(dateStr) => {
            setOverdueDate(dateStr);
            setCalendarVisible(false);
          }}
          onClose={() => setCalendarVisible(false)}
        />

        {/* Confirmation Delete Alert */}
        <Modal
          visible={confirmDeleteId !== null}
          transparent={true}
          animationType="fade"
        >
          <View style={styles.alertBg}>
            <View style={[styles.alertCard, { backgroundColor: colors.surface }]}>
              <Ionicons name="alert-circle" size={48} color={colors.danger} style={{ marginBottom: 12 }} />
              <Text style={[styles.alertTitle, { color: colors.text }]}>Confirm Ledger Deletion</Text>
              <Text style={[styles.alertDesc, { color: colors.textMuted }]}>
                Are you sure you want to delete this supplier transaction? This changes the supplier payable balance immediately.
              </Text>
              <View style={styles.alertActions}>
                <TouchableOpacity 
                  style={[styles.alertBtn, { borderColor: colors.border, borderWidth: 1 }]}
                  onPress={() => setConfirmDeleteId(null)}
                >
                  <Text style={[styles.alertBtnCancelText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.alertBtn, { backgroundColor: colors.danger }]}
                  onPress={() => handleDeleteTransaction(confirmDeleteId)}
                >
                  <Text style={styles.alertBtnConfirmText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* ── Action Sheet: Edit / Delete ── */}
        <Modal visible={actionSheetVisible} transparent animationType="slide" onRequestClose={() => setActionSheetVisible(false)}>
          <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setActionSheetVisible(false)}>
            <View style={[styles.sheetCard, { backgroundColor: colors.surface }]}>
              <View style={styles.sheetHandle} />
              {selectedTx && (
                <>
                  <Text style={[styles.sheetTitle, { color: colors.text }]}>
                    {selectedTx.type === 'BILL_ADDED' ? 'BILL RECEIVED' : 'PAYMENT MADE'} — {formatCurrency(selectedTx.amount)}
                  </Text>
                  <Text style={[styles.sheetSub, { color: colors.textMuted }]}>{selectedTx.date}  {selectedTx.notes ? `· ${selectedTx.notes}` : ''}</Text>
                  <View style={[styles.sheetDivider, { backgroundColor: colors.border }]} />
                  <TouchableOpacity style={styles.sheetAction} onPress={() => {
                    setEditAmount(String(selectedTx.amount));
                    setEditNotes(selectedTx.notes || '');
                    setActionSheetVisible(false);
                    setEditTxModalVisible(true);
                  }}>
                    <Ionicons name="pencil-outline" size={20} color={colors.primary} />
                    <Text style={[styles.sheetActionText, { color: colors.primary }]}>Edit Transaction</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.sheetAction} onPress={() => {
                    setActionSheetVisible(false);
                    setConfirmDeleteId(selectedTx.id);
                  }}>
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

        {/* ── Edit Supplier Transaction Modal ── */}
        <Modal visible={editTxModalVisible} transparent animationType="slide" onRequestClose={() => setEditTxModalVisible(false)}>
          <KeyboardAvoidingView style={styles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Transaction</Text>
                <TouchableOpacity onPress={() => setEditTxModalVisible(false)}>
                  <Ionicons name="close" size={22} color={colors.text} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Amount (INR) *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="₹ 0.00" placeholderTextColor={colors.textMuted}
                keyboardType="numeric" value={editAmount} onChangeText={setEditAmount} autoFocus
              />
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Invoice No / Notes</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="Update notes..." placeholderTextColor={colors.textMuted}
                value={editNotes} onChangeText={setEditNotes}
              />
              <TouchableOpacity onPress={handleEditTransaction}
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.submitBtnText}>Save Changes</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Edit Supplier Overlay */}
        {editSupplierModal && (
          <Modal
            visible={editSupplierModal}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setEditSupplierModal(false)}
          >
            <KeyboardAvoidingView style={styles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Supplier</Text>
                  <TouchableOpacity onPress={() => setEditSupplierModal(false)}>
                    <Ionicons name="close" size={22} color={colors.text} />
                  </TouchableOpacity>
                </View>
                <ScrollView contentContainerStyle={styles.modalScroll}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Supplier Name *</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    value={editSup.name}
                    onChangeText={(t) => setEditSup({...editSup, name: t})}
                  />
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Phone Number</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    value={editSup.phone}
                    keyboardType="phone-pad"
                    onChangeText={(t) => setEditSup({...editSup, phone: t})}
                  />
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Location / Address</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    value={editSup.address}
                    onChangeText={(t) => setEditSup({...editSup, address: t})}
                  />
                  <TouchableOpacity
                    onPress={handleUpdateSupplier}
                    style={[
                      styles.submitBtn, 
                      { backgroundColor: editSup.name.trim() ? colors.primary : colors.border }
                    ]}
                    disabled={!editSup.name.trim()}
                  >
                    <Text style={styles.submitBtnText}>Save Changes</Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            </KeyboardAvoidingView>
          </Modal>
        )}
      </View>
      </View>
    );
  }

  // Render list view
  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Context Menu Overlay */}
      {contextMenu && (
        <TouchableWithoutFeedback onPress={() => setContextMenu(null)}>
          <View style={styles.contextOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.contextBox, { backgroundColor: colors.surface }]}>
                <Text style={[styles.contextName, { color: colors.text }]} numberOfLines={1}>
                  {contextMenu.supplier.name}
                </Text>
                <View style={[styles.contextDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity 
                  style={styles.contextAction}
                  onPress={() => {
                    setEditSup({ ...contextMenu.supplier });
                    setContextMenu(null);
                    setEditSupplierModal(true);
                  }}
                >
                  <Ionicons name="pencil-outline" size={16} color={colors.primary} />
                  <Text style={[styles.contextActionText, { color: colors.primary }]}>Edit Supplier</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.contextAction}
                  onPress={() => {
                    handleDeleteSupplier(contextMenu.supplier);
                    setContextMenu(null);
                  }}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  <Text style={[styles.contextActionText, { color: colors.danger }]}>Delete Supplier</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.contextCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setContextMenu(null)}
                >
                  <Text style={[styles.contextCancelText, { color: colors.textMuted }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      )}

      {/* List Header */}
      <View style={[styles.header]}>
        <Text style={[styles.title, { color: colors.text }]}>Suppliers Ledger</Text>
        <TouchableOpacity 
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          onPress={() => setAddSupplierModal(true)}
        >
          <Ionicons name="add-circle" size={15} color="#FFFFFF" style={{ marginRight: 5 }} />
          <Text style={styles.addBtnText}>Add Supplier</Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
        <Ionicons name="search" size={20} color={colors.textMuted} style={{ marginRight: 8 }} />
        <TextInput
          placeholder="Search suppliers by name..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={handleSearch}
          style={[styles.searchInput, { color: colors.text }]}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => handleSearch('')}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>



      {/* List */}
      <FlatList
        data={filteredSuppliers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="truck-outline" size={60} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              {loading ? 'Loading suppliers...' : 'No suppliers matching details found.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const today = new Date().toISOString().split('T')[0];
          const isOverdue = item.payableAmount > 0 && item.overdueDate && item.overdueDate <= today;
          let amtColor = colors.success;
          let bgColor = colors.successLight;
          
          if (item.payableAmount > 0) {
            amtColor = isOverdue ? colors.danger : colors.warning;
            bgColor  = isOverdue ? colors.dangerLight : colors.warningLight;
          }

          return (
            <TouchableOpacity
              onPress={() => setSelectedSupplierId(item.id)}
              onLongPress={() => setContextMenu({ supplier: item })}
              delayLongPress={400}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}
              activeOpacity={0.8}
            >
              <View style={styles.cardHeader}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={[styles.custName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
                </View>
                <View style={[
                  styles.badge, 
                  { backgroundColor: bgColor }
                ]}>
                  <Text style={[styles.badgeText, { color: amtColor }]}>
                    {formatCurrency(item.payableAmount)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setContextMenu({ supplier: item })} style={{ padding: 4, marginLeft: 8 }}>
                  <Ionicons name="ellipsis-vertical" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.contactRow}>
                  <Ionicons name="call-outline" size={12} color={colors.textMuted} />
                  <Text style={[styles.cardSub, { color: colors.textMuted, marginLeft: 3 }]}>
                    {item.phone || 'No phone'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {isOverdue && (
                    <View style={{ backgroundColor: colors.danger, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                      <Text style={{ color: '#FFF', fontSize: 9, fontWeight: '800', letterSpacing: 0.5 }}>OVERDUE</Text>
                    </View>
                  )}
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    Last Activity: {item.lastActivityDate}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Add Supplier Overlay */}
      {addSupplierModal && (
        <KeyboardAvoidingView style={styles.absoluteModalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add New Supplier</Text>
              <TouchableOpacity onPress={() => setAddSupplierModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Supplier/Wholesaler Name *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                placeholder="Enter business or supplier name"
                placeholderTextColor={colors.textMuted}
                value={newSup.name}
                onChangeText={(t) => setNewSup({ ...newSup, name: t })}
              />

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Phone Number</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    placeholder="10 digits"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={newSup.phone}
                    onChangeText={(t) => setNewSup({ ...newSup, phone: t.replace(/[^0-9]/g, '') })}
                  />
                </View>

                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Address</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    placeholder="Address"
                    placeholderTextColor={colors.textMuted}
                    value={newSup.address}
                    onChangeText={(t) => setNewSup({ ...newSup, address: t })}
                  />
                </View>
              </View>

              <TouchableOpacity
                onPress={handleCreateSupplier}
                style={[styles.submitBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
              >
                <Text style={styles.submitBtnText}>Create Supplier Record</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Edit Supplier Overlay rendering moved to Profile view so it works in both places */}
      {editSupplierModal && !selectedSupplierId && (
        <KeyboardAvoidingView style={styles.absoluteModalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Supplier</Text>
              <TouchableOpacity onPress={() => setEditSupplierModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Supplier/Wholesaler Name *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="Business name"
                placeholderTextColor={colors.textMuted}
                value={editSup?.name || ''}
                onChangeText={(t) => setEditSup({ ...editSup, name: t })}
              />

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Phone Number</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="10 digits"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={editSup?.phone || ''}
                    onChangeText={(t) => setEditSup({ ...editSup, phone: t.replace(/[^0-9]/g, '') })}
                  />
                </View>

                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Address</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="Location"
                    placeholderTextColor={colors.textMuted}
                    value={editSup?.address || ''}
                    onChangeText={(t) => setEditSup({ ...editSup, address: t })}
                  />
                </View>
              </View>

              <TouchableOpacity onPress={handleEditSupplier} style={[styles.submitBtn, { backgroundColor: colors.primary, marginTop: 12 }]}>
                <Text style={styles.submitBtnText}>Save Changes</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      )}
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    shadowColor: '#3121B6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  exportIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 24,
    marginBottom: 16,
    paddingHorizontal: 16,
    height: 48,
    borderRadius: 24,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  filtersWrapper: {
    marginBottom: 16,
  },
  filtersRow: {
    paddingHorizontal: 24,
    gap: 8,
    flexDirection: 'row',
  },
  filterItem: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 6,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 120,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 15,
    fontWeight: '500',
  },
  card: {
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 2,
    borderWidth: 0,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  custName: {
    fontSize: 16,
    fontWeight: '800',
  },
  weeklyLabel: {
    fontSize: 12,
    marginTop: 4,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.03)',
    paddingTop: 12,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  // Modal layout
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
    maxHeight: '85%',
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
  modalScroll: {
    paddingBottom: 40,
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
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  formCol: {
    width: '48%',
  },
  weeklyDayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  daySelector: {
    width: '23%',
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  daySelectorText: {
    fontSize: 13,
    fontWeight: '700',
  },
  submitBtn: {
    paddingVertical: 18,
    borderRadius: 20,
    alignItems: 'center',
    marginTop: 12,
    shadowColor: '#3121B6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  
  // Selected Profile Styles
  backBtn: {
    padding: 8,
    marginLeft: -8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  scrollContentCompact: {
    padding: 24,
    paddingBottom: 100,
  },
  balanceCardCompact: {
    borderRadius: 24,
    borderWidth: 0,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 2,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  balanceAmountCompact: {
    fontSize: 32,
    fontWeight: '900',
    marginVertical: 4,
    letterSpacing: -1,
  },
  statusBadgeCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 6,
  },
  statusTextCompact: {
    fontSize: 11,
    fontWeight: '800',
  },
  detailsSectionCompact: {
    borderTopWidth: 1,
    width: '100%',
    paddingTop: 16,
    marginTop: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    fontSize: 13,
    fontWeight: '500',
  },
  actionGridCompact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
    gap: 12,
  },
  profileActionBtnCompact: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  ledgerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitleCompact: {
    fontSize: 18,
    fontWeight: '800',
  },
  tapHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  timelineContainer: {
    width: '100%',
  },
  emptyTimelineCompact: {
    borderRadius: 24,
    borderWidth: 0,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTimelineText: {
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
    fontWeight: '500',
  },
  txCardCompact: {
    borderRadius: 20,
    borderWidth: 0,
    marginBottom: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  txTypePill: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  txTypePillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  txCardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  txCardLeft: {
    flex: 1,
  },
  txCardRight: {
    alignItems: 'flex-end',
  },
  txAmount: {
    fontSize: 18,
    fontWeight: '900',
  },
  txNotes: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  txDate: {
    fontSize: 12,
    fontWeight: '600',
  },
  txBy: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
  },

  // Export Btn
  exportBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Action sheet styles
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    paddingBottom: 40,
  },
  sheetHandle: {
    width: 40,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
    marginBottom: 24,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 4,
  },
  sheetSub: {
    fontSize: 13,
    marginBottom: 20,
  },
  sheetDivider: {
    height: 1,
    marginBottom: 12,
  },
  sheetAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 16,
  },
  sheetActionText: {
    fontSize: 16,
    fontWeight: '700',
  },
  sheetCancelBtn: {
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 16,
    alignItems: 'center',
  },
  sheetCancelText: {
    fontSize: 15,
    fontWeight: '700',
  },

  // Alert Styles
  alertBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  alertCard: {
    borderRadius: 32,
    padding: 32,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  alertTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 12,
    textAlign: 'center',
  },
  alertDesc: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  alertActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  alertBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 20,
    alignItems: 'center',
  },
  alertBtnCancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  alertBtnConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  absoluteModalBg: {
    position: 'absolute',
    top: 0,
    bottom: 70,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
    zIndex: 1000,
  },
  contextOverlay: {
    position: 'absolute',
    top: 0, bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  contextBox: {
    width: '80%',
    borderRadius: 24,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
  },
  contextName: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 8,
  },
  contextDivider: {
    height: 1,
    marginVertical: 8,
  },
  contextAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
    gap: 12,
  },
  contextActionText: {
    fontSize: 15,
    fontWeight: '600',
  },
  contextCancelBtn: {
    marginTop: 8,
    borderTopWidth: 1,
    paddingVertical: 16,
    alignItems: 'center',
  },
  contextCancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
});

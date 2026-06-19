import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TextInput, 
  TouchableOpacity, 
  Modal, 
  ScrollView, 
  Platform,
  StatusBar,
  SafeAreaView
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';
import { exportSupplierStatementPDF } from '../utils/pdfExport';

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
    address: '',
    weeklyDueDay: 'Monday'
  });

  // Supplier transaction modal
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [txType, setTxType] = useState('BILL_ADDED'); // 'BILL_ADDED', 'PAYMENT'
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');

  // Selected transaction states for action sheet and edit
  const [editTxModalVisible, setEditTxModalVisible] = useState(false);
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);
  const [actionSheetVisible, setActionSheetVisible] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Delete transaction confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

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
        s.phone.includes(q)
      );
    }

    // Apply Filters
    if (filter === 'payable') {
      result = result.filter(s => s.payableAmount > 0);
    } else if (filter === 'paid') {
      result = result.filter(s => s.payableAmount <= 0);
    }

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
        address: newSup.address,
        weeklyDueDay: newSup.weeklyDueDay
      });

      await dbService.addAuditLog({
        operation: 'CREATE',
        entity: 'supplier',
        entityId: created.id,
        newValue: created,
        editedBy: currentUser?.name || 'admin'
      });

      setAddSupplierModal(false);
      setNewSup({ name: '', phone: '', address: '', weeklyDueDay: 'Monday' });
      await loadSuppliers();
      triggerUpdate();
    } catch (err) {
      alert('Error adding supplier.');
    }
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

  const handleExportPDF = async () => {
    setExporting(true);
    try {
      await exportSupplierStatementPDF(selectedSupplier, supplierTransactions);
    } catch (err) {
      alert('Export Failed. Could not generate PDF.');
    } finally {
      setExporting(false);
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
          <TouchableOpacity style={styles.exportBtn} onPress={handleExportPDF} disabled={exporting}>
            {exporting
              ? <ActivityIndicator size="small" color={colors.primary} />
              : <Ionicons name="download-outline" size={20} color={colors.primary} />
            }
          </TouchableOpacity>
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
                  name={overdue ? "calendar-outline" : "checkmark-circle"} 
                  size={12} 
                  color={overdue ? colors.warning : colors.success} 
                />
                <Text style={[styles.statusTextCompact, { color: overdue ? colors.warning : colors.success }]}>
                  {overdue ? `DUE ${selectedSupplier.weeklyDueDay.toUpperCase()}` : 'ALL PAID'}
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
          
          <View style={styles.timelineContainer}>
            {supplierTransactions.length === 0 ? (
              <View style={[styles.emptyTimelineCompact, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Ionicons name="list-outline" size={32} color={colors.textMuted} />
                <Text style={[styles.emptyTimelineText, { color: colors.textMuted }]}>
                  No entries for this supplier.
                </Text>
              </View>
            ) : (
              supplierTransactions.map((tx) => {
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
              })
            )}
          </View>
        </ScrollView>

        {/* Add Transaction Modal */}
        <Modal
          visible={txModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setTxModalVisible(false)}
        >
          <View style={styles.modalBg}>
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
          </View>
        </Modal>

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
          <View style={styles.modalBg}>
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
          </View>
        </Modal>
      </View>
      </View>
    );
  }

  // Render list view
  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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

      {/* Filter tabs */}
      <View style={styles.filtersWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersRow}>
          {[
            { id: 'all', label: 'All' },
            { id: 'payable', label: 'Payable' },
            { id: 'paid', label: 'Paid' }
          ].map((f) => {
            const isSel = activeFilter === f.id;
            return (
              <TouchableOpacity
                key={f.id}
                onPress={() => handleFilterChange(f.id)}
                style={[
                  styles.filterItem,
                  { 
                    backgroundColor: isSel ? colors.primary : colors.surface,
                    borderColor: isSel ? colors.primary : colors.border
                  }
                ]}
              >
                <Text style={[styles.filterLabel, { color: isSel ? '#FFFFFF' : colors.text }]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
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
          const overdue = item.payableAmount > 0;
          return (
            <TouchableOpacity
              onPress={() => setSelectedSupplierId(item.id)}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}
            >
              <View style={styles.cardHeader}>
                <View>
                  <Text style={[styles.custName, { color: colors.text }]}>{item.name}</Text>
                  <Text style={[styles.weeklyLabel, { color: colors.textMuted }]}>
                    Weekly Due: <Text style={{ color: colors.primary, fontWeight: '700' }}>{item.weeklyDueDay}</Text>
                  </Text>
                </View>
                <View style={[
                  styles.badge, 
                  { backgroundColor: overdue ? colors.warningLight : colors.successLight }
                ]}>
                  <Text style={[styles.badgeText, { color: overdue ? colors.warning : colors.success }]}>
                    {formatCurrency(item.payableAmount)}
                  </Text>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.contactRow}>
                  <Ionicons name="call-outline" size={14} color={colors.textMuted} />
                  <Text style={[styles.cardSub, { color: colors.textMuted, marginLeft: 4 }]}>
                    {item.phone || 'No phone'}
                  </Text>
                </View>
                <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                  Last Activity: {item.lastActivityDate}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Add Supplier Modal */}
      <Modal
        visible={addSupplierModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setAddSupplierModal(false)}
      >
        <View style={styles.modalBg}>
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

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Weekly Due Day (Payment settlement day)</Text>
              <View style={styles.weeklyDayRow}>
                {['Monday', 'Wednesday', 'Friday', 'Saturday'].map((day) => {
                  const selected = newSup.weeklyDueDay === day;
                  return (
                    <TouchableOpacity
                      key={day}
                      onPress={() => setNewSup({ ...newSup, weeklyDueDay: day })}
                      style={[
                        styles.daySelector,
                        { 
                          backgroundColor: selected ? colors.primary : colors.background,
                          borderColor: selected ? colors.primary : colors.border
                        }
                      ]}
                    >
                      <Text style={[styles.daySelectorText, { color: selected ? '#FFFFFF' : colors.text }]}>
                        {day.substring(0, 3)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                onPress={handleCreateSupplier}
                style={[styles.submitBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
              >
                <Text style={styles.submitBtnText}>Create Supplier Record</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingTop: Platform.OS === 'ios' ? 16 : 12,
    marginBottom: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: SPACING.md,
    marginVertical: 10,
    paddingHorizontal: 12,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  filtersWrapper: {
    marginBottom: 8,
  },
  filtersRow: {
    paddingLeft: SPACING.md,
    flexDirection: 'row',
  },
  filterItem: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 6,
  },
  filterLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: 100,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  custName: {
    fontSize: 16,
    fontWeight: '700',
  },
  weeklyLabel: {
    fontSize: 11,
    marginTop: 4,
  },
  badge: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.03)',
    paddingTop: 8,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: SPACING.md,
    maxHeight: '90%',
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
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 16,
  },
  weeklyDayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  daySelector: {
    width: '23%',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  daySelectorText: {
    fontSize: 12,
    fontWeight: '700',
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
  },
  // Selected Profile Styles
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 80,
  },
  balanceCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.lg,
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  balanceAmount: {
    fontSize: 34,
    fontWeight: '800',
    marginVertical: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    marginLeft: 4,
  },
  detailsSection: {
    borderTopWidth: 1,
    width: '100%',
    paddingTop: 16,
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
  actionGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  profileActionBtn: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
  },
  timelineContainer: {
    width: '100%',
  },
  emptyTimeline: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  emptyTimelineText: {
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  timelineConnector: {
    width: 24,
    alignItems: 'center',
    marginRight: 8,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 18,
    zIndex: 1,
  },
  timelineLine: {
    position: 'absolute',
    top: 24,
    bottom: -24,
    width: 2,
  },
  timelineCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: SPACING.md,
  },
  timelineCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  txType: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  txDate: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 2,
  },
  txAmount: {
    fontSize: 16,
    fontWeight: '800',
  },
  txAuthor: {
    fontSize: 9,
    fontWeight: '500',
    marginTop: 2,
  },
  txNotesContainer: {
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
  },
  txNotes: {
    fontSize: 12,
    lineHeight: 16,
  },
  txCardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.03)',
    marginTop: 10,
    paddingTop: 8,
  },
  deleteTxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deleteTxText: {
    fontSize: 11,
    fontWeight: '700',
  },
  alertBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  alertCard: {
    borderRadius: 24,
    padding: SPACING.lg,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  alertTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 8,
  },
  alertDesc: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  alertActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  alertBtn: {
    width: '48%',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  alertBtnCancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  alertBtnConfirmText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  formRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  formCol: { flex: 1 },
  exportBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  // Compact layout styles
  scrollContentCompact: { padding: 8, paddingBottom: 100 },
  balanceCardCompact: { borderRadius: 14, borderWidth: 1, padding: 10, marginBottom: 10, alignItems: 'stretch' },
  balanceAmountCompact: { fontSize: 20, fontWeight: '800', marginTop: 1 },
  statusBadgeCompact: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6, gap: 4, alignSelf: 'flex-start' },
  statusTextCompact: { fontSize: 9, fontWeight: '800' },
  detailsSectionCompact: { borderTopWidth: 1, width: '100%', paddingTop: 8, marginTop: 8 },
  actionGridCompact: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10, gap: 8 },
  profileActionBtnCompact: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 10 },
  sectionTitleCompact: { fontSize: 13, fontWeight: '800' },
  emptyTimelineCompact: { borderRadius: 10, borderWidth: 1, padding: 16, alignItems: 'center' },
  ledgerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  tapHint: { fontSize: 9, fontWeight: '500' },

  // Compact Tx Cards (no connector dots/lines)
  txCardCompact: {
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

  // Action sheet styles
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
});

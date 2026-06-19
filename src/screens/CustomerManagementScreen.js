import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TextInput, 
  TouchableOpacity,
  TouchableWithoutFeedback,
  Modal, 
  Switch, 
  ScrollView,
  Platform,
  Alert,
  Animated,
  StatusBar,
  SafeAreaView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Contacts from 'expo-contacts';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';
import { exportAllCustomersPendingPDF } from '../utils/pdfExport';

export default function CustomerManagementScreen({ 
  theme, onSelectCustomer, triggerRefresh, currentUser, initialFilter, setInitialFilter
}) {
  const colors = COLORS[theme];
  
  const [customers, setCustomers] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState(initialFilter || 'all');
  const [loading, setLoading] = useState(true);
  
  // Date modal state for exporting pendings
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exporting, setExporting] = useState(false);
  
  // Long-press context menu
  const [contextMenu, setContextMenu] = useState(null); // { customer }
  
  // Edit modal
  const [editModal, setEditModal] = useState(false);
  const [editCust, setEditCust] = useState(null);

  // Add Customer Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [newCust, setNewCust] = useState({
    name: '',
    phone: '',
    address: '',
    notes: '',
    isStar: false,
    oldBalance: ''   // optional old balance
  });

  // Contacts integration states
  const [contactsModalVisible, setContactsModalVisible] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [filteredContacts, setFilteredContacts] = useState([]);
  const [contactSearchQuery, setContactSearchQuery] = useState('');
  const [contactsPermission, setContactsPermission] = useState(null);

  useEffect(() => {
    const today = new Date();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(today.getDate() - 30);
    setEndDate(today.toISOString().split('T')[0]);
    setStartDate(thirtyDaysAgo.toISOString().split('T')[0]);
  }, []);

  // Apply initialFilter from dashboard navigation
  useEffect(() => {
    if (initialFilter && initialFilter !== 'all') {
      setActiveFilter(initialFilter);
      if (setInitialFilter) setInitialFilter('all');
    }
  }, [initialFilter]);

  useEffect(() => {
    loadCustomers();
  }, [triggerRefresh]);

  useEffect(() => {
    applyFilter(customers, searchQuery, activeFilter);
  }, [activeFilter]);

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const list = await dbService.getCustomers();
      setCustomers(list);
      applyFilter(list, searchQuery, activeFilter);
    } catch (err) {
      console.error('Error loading customers:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadContacts = async () => {
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      setContactsPermission(status);
      if (status === 'granted') {
        setContactsModalVisible(true);
        const { data } = await Contacts.getContactsAsync({
          fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
          pageSize: 5000,
        });
        const sorted = data.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setContacts(sorted);
        setFilteredContacts(sorted);
      } else {
        Alert.alert('Permission Denied', 'Please enable contacts access in your settings to import contacts.');
      }
    } catch (err) {
      console.error('Error loading contacts:', err);
      Alert.alert('Error', 'Unable to fetch contacts.');
    }
  };

  const handleContactSearch = (text) => {
    setContactSearchQuery(text);
    if (!text) {
      setFilteredContacts(contacts);
      return;
    }
    const filtered = contacts.filter(c => 
      (c.name && c.name.toLowerCase().includes(text.toLowerCase())) ||
      (c.phoneNumbers && c.phoneNumbers.some(p => p.number && p.number.includes(text)))
    );
    setFilteredContacts(filtered);
  };

  const handleSelectContact = (contact) => {
    let phone = '';
    if (contact.phoneNumbers && contact.phoneNumbers.length > 0) {
      phone = contact.phoneNumbers[0].number || '';
      phone = phone.replace(/[^0-9]/g, '');
      if (phone.length > 10) {
        phone = phone.substring(phone.length - 10);
      }
    }
    setNewCust({
      name: contact.name || '',
      phone: phone,
      address: '',
      notes: '',
      isStar: false,
      oldBalance: ''
    });
    setContactsModalVisible(false);
    setModalVisible(true);
  };

  const handleQuickAddContact = async (contact) => {
    let phone = '';
    if (contact.phoneNumbers && contact.phoneNumbers.length > 0) {
      phone = contact.phoneNumbers[0].number || '';
      phone = phone.replace(/[^0-9]/g, '');
      if (phone.length > 10) {
        phone = phone.substring(phone.length - 10);
      }
    }

    try {
      const created = await dbService.addCustomer({
        name: contact.name || 'Unnamed Contact',
        phone: phone,
        address: '',
        notes: 'Quick sync via Contacts list',
        isStar: false
      });

      await dbService.addAuditLog({
        operation: 'CREATE',
        entity: 'customer',
        entityId: created.id,
        newValue: created,
        editedBy: currentUser?.name || 'admin'
      });

      Alert.alert('Success', `Customer "${created.name}" created successfully!`);
      setContactsModalVisible(false);
      loadCustomers();
    } catch (err) {
      console.error(err);
      Alert.alert('Error', 'Unable to create customer profile from contact.');
    }
  };

  const applyFilter = (list, query, filter) => {
    let result = [...list];

    if (query) {
      const q = query.toLowerCase();
      result = result.filter(c => 
        c.name.toLowerCase().includes(q) || 
        c.phone.includes(q) ||
        (c.address && c.address.toLowerCase().includes(q))
      );
    }

    if (filter === 'overdue') {
      result = result.filter(c => {
        if (c.pendingAmount <= 0) return false;
        const diffDays = Math.ceil(Math.abs(new Date() - new Date(c.lastActivityDate)) / 86400000);
        return diffDays > 30;
      });
    } else if (filter === 'star') {
      result = result.filter(c => c.isStar);
    } else if (filter === 'pending') {
      result = result.filter(c => c.pendingAmount > 0);
    } else if (filter === 'paid') {
      result = result.filter(c => c.pendingAmount <= 0);
    }

    result.sort((a, b) => {
      if (a.isStar && !b.isStar) return -1;
      if (!a.isStar && b.isStar) return 1;
      return b.pendingAmount - a.pendingAmount;
    });

    setFilteredCustomers(result);
  };

  const handleSearch = (text) => {
    setSearchQuery(text);
    applyFilter(customers, text, activeFilter);
  };

  const handleFilterChange = (filter) => {
    setActiveFilter(filter);
    applyFilter(customers, searchQuery, filter);
  };

  const handleCreateCustomer = async () => {
    if (!newCust.name.trim()) {
      Alert.alert('Required', 'Customer name is required');
      return;
    }

    try {
      const oldBal = parseFloat(newCust.oldBalance) || 0;
      const created = await dbService.addCustomer({
        name: newCust.name,
        phone: newCust.phone,
        address: newCust.address,
        notes: newCust.notes,
        isStar: newCust.isStar
      });

      // If old balance provided, add an opening balance transaction
      if (oldBal > 0) {
        await dbService.addCustomerTransaction({
          customerId: created.id,
          type: 'DUE_ADDED',
          amount: oldBal,
          notes: 'Opening balance (old dues)',
          addedBy: currentUser?.name || 'admin'
        });
      }

      await dbService.addAuditLog({
        operation: 'CREATE',
        entity: 'customer',
        entityId: created.id,
        newValue: created,
        editedBy: currentUser?.name || 'admin'
      });

      setModalVisible(false);
      setNewCust({ name: '', phone: '', address: '', notes: '', isStar: false, oldBalance: '' });
      loadCustomers();
    } catch (err) {
      Alert.alert('Error', 'Error creating customer. Please try again.');
    }
  };

  const handleDeleteCustomer = async (customer) => {
    Alert.alert(
      'Delete Customer',
      `Delete "${customer.name}"? This will soft-delete the record.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await dbService.deleteCustomer(customer.id, currentUser?.name || 'admin');
              await dbService.addAuditLog({
                operation: 'SOFT_DELETE',
                entity: 'customer',
                entityId: customer.id,
                oldValue: customer,
                newValue: { isDeleted: 1 },
                editedBy: currentUser?.name || 'admin'
              });
              setContextMenu(null);
              loadCustomers();
            } catch (err) {
              Alert.alert('Error', 'Could not delete customer.');
            }
          }
        }
      ]
    );
  };

  const handleEditCustomer = async () => {
    if (!editCust?.name?.trim()) {
      Alert.alert('Required', 'Customer name is required');
      return;
    }
    try {
      await dbService.updateCustomer(editCust.id, {
        name: editCust.name,
        phone: editCust.phone,
        address: editCust.address,
        notes: editCust.notes,
        isStar: editCust.isStar
      });
      await dbService.addAuditLog({
        operation: 'UPDATE',
        entity: 'customer',
        entityId: editCust.id,
        newValue: editCust,
        editedBy: currentUser?.name || 'admin'
      });
      setEditModal(false);
      setEditCust(null);
      loadCustomers();
    } catch (err) {
      Alert.alert('Error', 'Could not update customer. Note: if updateCustomer is not implemented, please update DB service.');
    }
  };

  const handleExportPendings = async () => {
    try {
      setExporting(true);
      const transactionsDict = {};
      for (const customer of customers) {
        if (customer.pendingAmount > 0) {
          const txs = await dbService.getCustomerTransactions(customer.id);
          transactionsDict[customer.id] = txs;
        }
      }
      await exportAllCustomersPendingPDF(customers, startDate, endDate, transactionsDict);
      setDateModalVisible(false);
    } catch (err) {
      console.error(err);
      Alert.alert('Export Failed', 'Could not export pending customers.');
    } finally {
      setExporting(false);
    }
  };

  const isOverdue = (customer) => {
    if (customer.pendingAmount <= 0) return false;
    const diffDays = Math.ceil(Math.abs(new Date() - new Date(customer.lastActivityDate)) / 86400000);
    return diffDays > 30;
  };

  const formatCurrency = (val) => {
    return '₹' + parseFloat(val).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  const filters = [
    { id: 'all',     label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'star',    label: '★ Star' },
    { id: 'paid',    label: 'Paid' },
  ];

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      {/* Context Menu Overlay (long press) */}
      {contextMenu && (
        <TouchableWithoutFeedback onPress={() => setContextMenu(null)}>
          <View style={styles.contextOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.contextBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.contextName, { color: colors.text }]} numberOfLines={1}>
                  {contextMenu.customer.name}
                </Text>
                <View style={[styles.contextDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity 
                  style={styles.contextAction}
                  onPress={() => {
                    setEditCust({ ...contextMenu.customer });
                    setContextMenu(null);
                    setEditModal(true);
                  }}
                >
                  <Ionicons name="pencil-outline" size={16} color={colors.primary} />
                  <Text style={[styles.contextActionText, { color: colors.primary }]}>Edit Customer</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.contextAction}
                  onPress={() => handleDeleteCustomer(contextMenu.customer)}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  <Text style={[styles.contextActionText, { color: colors.danger }]}>Delete Customer</Text>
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

      {/* Top Header */}
      <View style={[styles.header]}>
        <Text style={[styles.title, { color: colors.text }]}>Customers Ledger</Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TouchableOpacity 
            style={[styles.exportIconBtn, { backgroundColor: colors.primaryLight }]}
            onPress={handleLoadContacts}
          >
            <Ionicons name="people-outline" size={20} color={colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
            onPress={() => setModalVisible(true)}
          >
            <Ionicons name="person-add" size={15} color="#FFFFFF" style={{ marginRight: 5 }} />
            <Text style={styles.addBtnText}>Add Customer</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textMuted} style={{ marginRight: 8 }} />
        <TextInput
          placeholder="Search by name or phone..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={handleSearch}
          style={[styles.searchInput, { color: colors.text }]}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => handleSearch('')}>
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filters Row */}
      <View style={styles.filtersWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersRow}>
          {filters.map((f) => {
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
                <Text style={[styles.filterLabel, { color: isSel ? '#FFFFFF' : colors.textMuted }]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Customer List */}
      <FlatList
        data={filteredCustomers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="people-outline" size={52} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              {loading ? 'Loading customers...' : 'No customers found.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const overdue = isOverdue(item);
          let amtColor = colors.success;
          let bgColor = colors.successLight;
          
          if (item.pendingAmount > 0) {
            amtColor = overdue ? colors.danger : colors.warning;
            bgColor  = overdue ? colors.dangerLight : colors.warningLight;
          }

          return (
            <TouchableOpacity
              onPress={() => onSelectCustomer(item.id)}
              onLongPress={() => setContextMenu({ customer: item })}
              delayLongPress={400}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              activeOpacity={0.8}
            >
              <View style={styles.cardHeader}>
                <View style={styles.nameRow}>
                  {!!item.isStar && (
                    <Ionicons name="star" size={12} color="#FBBF24" style={{ marginRight: 4 }} />
                  )}
                  <Text style={[styles.custName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
                </View>
                
                <View style={[styles.badge, { backgroundColor: bgColor }]}>
                  <Text style={[styles.badgeText, { color: amtColor }]}>
                    {formatCurrency(item.pendingAmount)}
                  </Text>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.contactRow}>
                  <Ionicons name="call-outline" size={12} color={colors.textMuted} />
                  <Text style={[styles.cardSub, { color: colors.textMuted, marginLeft: 3 }]}>
                    {item.phone || 'No phone'}
                  </Text>
                </View>
                
                <View style={styles.rightRow}>
                  {overdue && (
                    <View style={[styles.overdueBadge, { backgroundColor: colors.danger }]}>
                      <Text style={styles.overdueText}>OVERDUE</Text>
                    </View>
                  )}
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    {item.lastActivityDate}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Sticky Bottom Actions Container */}
      <View style={[styles.bottomActionsContainer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <TouchableOpacity 
          style={[styles.bottomExportBtn, { backgroundColor: colors.primary }]}
          onPress={() => setDateModalVisible(true)}
        >
          <Ionicons name="download-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.bottomExportBtnText}>Export Outstanding Ledger (PDF)</Text>
        </TouchableOpacity>
      </View>

      {/* ── Add Customer Modal ── */}
      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add New Customer</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Customer Name *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="Enter full name"
                placeholderTextColor={colors.textMuted}
                value={newCust.name}
                onChangeText={(t) => setNewCust({ ...newCust, name: t })}
              />

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Phone Number</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="10 digits"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={newCust.phone}
                    onChangeText={(t) => setNewCust({ ...newCust, phone: t.replace(/[^0-9]/g, '') })}
                  />
                </View>

                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Address</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="Address"
                    placeholderTextColor={colors.textMuted}
                    value={newCust.address}
                    onChangeText={(t) => setNewCust({ ...newCust, address: t })}
                  />
                </View>

                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Notes / Remarks</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="Notes"
                    placeholderTextColor={colors.textMuted}
                    value={newCust.notes}
                    onChangeText={(t) => setNewCust({ ...newCust, notes: t })}
                  />
                </View>
              </View>

              {/* Optional Old Balance */}
              <View style={styles.oldBalRow}>
                <Ionicons name="wallet-outline" size={14} color={colors.warning} style={{ marginRight: 6 }} />
                <Text style={[styles.fieldLabel, { color: colors.textMuted, marginBottom: 0 }]}>
                  Old Balance (Optional)
                </Text>
              </View>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background, marginTop: 6 }]}
                placeholder="₹ Enter existing due amount (leave blank if none)"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={newCust.oldBalance}
                onChangeText={(t) => setNewCust({ ...newCust, oldBalance: t })}
              />

              <View style={styles.switchRow}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted, marginBottom: 0 }]}>Mark as Star Customer</Text>
                <Switch
                  value={newCust.isStar}
                  onValueChange={(v) => setNewCust({ ...newCust, isStar: v })}
                  trackColor={{ false: colors.border, true: colors.primary }}
                />
              </View>

              <TouchableOpacity
                onPress={handleCreateCustomer}
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.submitBtnText}>Create Customer Record</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Edit Customer Modal ── */}
      <Modal
        visible={editModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setEditModal(false)}
      >
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Customer</Text>
              <TouchableOpacity onPress={() => { setEditModal(false); setEditCust(null); }}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Customer Name *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="Enter full name"
                placeholderTextColor={colors.textMuted}
                value={editCust?.name || ''}
                onChangeText={(t) => setEditCust({ ...editCust, name: t })}
              />

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Phone Number</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="10 digits"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={editCust?.phone || ''}
                    onChangeText={(t) => setEditCust({ ...editCust, phone: t.replace(/[^0-9]/g, '') })}
                  />
                </View>

                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Address</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="Address"
                    placeholderTextColor={colors.textMuted}
                    value={editCust?.address || ''}
                    onChangeText={(t) => setEditCust({ ...editCust, address: t })}
                  />
                </View>

                <View style={styles.formCol}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Notes</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="Notes"
                    placeholderTextColor={colors.textMuted}
                    value={editCust?.notes || ''}
                    onChangeText={(t) => setEditCust({ ...editCust, notes: t })}
                  />
                </View>
              </View>

              <View style={styles.switchRow}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted, marginBottom: 0 }]}>Star Customer</Text>
                <Switch
                  value={editCust?.isStar || false}
                  onValueChange={(v) => setEditCust({ ...editCust, isStar: v })}
                  trackColor={{ false: colors.border, true: colors.primary }}
                />
              </View>

              <TouchableOpacity
                onPress={handleEditCustomer}
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.submitBtnText}>Save Changes</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Export Pendings Date Selection Modal ── */}
      <Modal
        visible={dateModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setDateModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Export Pending Statement</Text>
              <TouchableOpacity onPress={() => setDateModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={[styles.modalDesc, { color: colors.textMuted }]}>
                Select the billing date range to retrieve pending dues customer details. Leave blank to retrieve all outstanding dues.
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Start Date (YYYY-MM-DD)</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                value={startDate}
                onChangeText={setStartDate}
              />

              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>End Date (YYYY-MM-DD)</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                value={endDate}
                onChangeText={setEndDate}
              />

              <TouchableOpacity
                onPress={handleExportPendings}
                style={[styles.submitBtn, { backgroundColor: colors.primary, marginTop: 10 }]}
                disabled={exporting}
              >
                {exporting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>Download PDF Statement</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Import Contacts Modal */}
      <Modal
        visible={contactsModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setContactsModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, height: '80%' }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Import from Contacts</Text>
              <TouchableOpacity onPress={() => setContactsModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Search contacts bar */}
            <View style={[styles.searchBar, { backgroundColor: colors.background, borderColor: colors.border, marginBottom: 12 }]}>
              <Ionicons name="search" size={16} color={colors.textMuted} style={{ marginRight: 8 }} />
              <TextInput
                placeholder="Search contact name or number..."
                placeholderTextColor={colors.textMuted}
                value={contactSearchQuery}
                onChangeText={handleContactSearch}
                style={[styles.searchInput, { color: colors.text, fontSize: 13, flex: 1 }]}
              />
              {contactSearchQuery.length > 0 && (
                <TouchableOpacity onPress={() => handleContactSearch('')}>
                  <Ionicons name="close-circle" size={14} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>

            <FlatList
              data={filteredContacts}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const phone = item.phoneNumbers && item.phoneNumbers.length > 0 ? item.phoneNumbers[0].number : 'No number';
                return (
                  <View style={[styles.contactItem, { borderBottomColor: colors.border }]}>
                    <View style={styles.contactItemLeft}>
                      <Text style={[styles.contactItemName, { color: colors.text }]}>{item.name}</Text>
                      <Text style={[styles.contactItemPhone, { color: colors.textMuted }]}>{phone}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity 
                        style={[styles.contactImportBtn, { borderColor: colors.success, backgroundColor: colors.successLight }]}
                        onPress={() => handleQuickAddContact(item)}
                      >
                        <Text style={[styles.contactImportBtnText, { color: colors.success }]}>Quick Add</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={[styles.contactImportBtn, { borderColor: colors.primary, backgroundColor: colors.primaryLight }]}
                        onPress={() => handleSelectContact(item)}
                      >
                        <Text style={[styles.contactImportBtnText, { color: colors.primary }]}>Select</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              }}
              ListEmptyComponent={
                <View style={{ padding: 24, alignItems: 'center' }}>
                  <Text style={{ color: colors.textMuted }}>No contacts found.</Text>
                </View>
              }
            />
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
  /* Context menu */
  contextOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)', zIndex: 999,
    justifyContent: 'center', alignItems: 'center',
  },
  contextBox: {
    width: 260, borderRadius: 18, borderWidth: 1,
    paddingVertical: 8, paddingHorizontal: 16,
    elevation: 10,
  },
  contextName: { fontSize: 14, fontWeight: '700', paddingVertical: 10, textAlign: 'center' },
  contextDivider: { height: 1, marginBottom: 4 },
  contextAction: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 12, gap: 10,
  },
  contextActionText: { fontSize: 14, fontWeight: '600' },
  contextCancelBtn: {
    borderTopWidth: 1, marginTop: 4, paddingTop: 12, paddingBottom: 8, alignItems: 'center',
  },
  contextCancelText: { fontSize: 13, fontWeight: '600' },
  /* Header */
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: SPACING.md, paddingTop: Platform.OS === 'ios' ? 16 : 12, marginBottom: 8,
  },
  title: { fontSize: 19, fontWeight: '800' },
  addBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 7, paddingHorizontal: 12, borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  /* Search */
  searchBar: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: SPACING.md, marginVertical: 8,
    paddingHorizontal: 12, height: 42, borderRadius: 12, borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 13, height: '100%' },
  /* Filters */
  filtersWrapper: { marginBottom: 6 },
  filtersRow: { paddingLeft: SPACING.md, paddingRight: 8 },
  filterItem: {
    paddingVertical: 5, paddingHorizontal: 12,
    borderRadius: 10, borderWidth: 1, marginRight: 6,
  },
  filterLabel: { fontSize: 11, fontWeight: '600' },
  /* List */
  listContent: { paddingHorizontal: SPACING.md, paddingBottom: 160, paddingTop: 4 },
  card: {
    borderRadius: 14, borderWidth: 1,
    paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8,
  },
  cardHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 },
  custName: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  badge: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  cardFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 8, paddingTop: 6,
    borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.04)',
  },
  contactRow: { flexDirection: 'row', alignItems: 'center' },
  rightRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardSub: { fontSize: 10, fontWeight: '500' },
  overdueBadge: { paddingVertical: 2, paddingHorizontal: 5, borderRadius: 4 },
  overdueText: { color: '#FFFFFF', fontSize: 8, fontWeight: '800' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 13, marginTop: 10, textAlign: 'center' },
  /* Modals */
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: SPACING.md, maxHeight: '92%' },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalScroll: { paddingBottom: 40 },
  fieldLabel: { fontSize: 11, fontWeight: '600', marginBottom: 5 },
  oldBalRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 0 },
  input: {
    borderWidth: 1, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 9,
    fontSize: 14, marginBottom: 14,
  },
  switchRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 22,
  },
  submitBtn: { paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  formRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  formCol: { flex: 1 },
  exportIconBtn: {
    width: 36, height: 36, borderRadius: 18,
    justifyContent: 'center', alignItems: 'center',
  },
  exportBtnHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 7, paddingHorizontal: 12, borderRadius: 10,
  },
  modalDesc: { fontSize: 12, lineHeight: 18, marginBottom: 16 },
  contactItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contactItemLeft: {
    flex: 1,
  },
  contactItemName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  contactItemPhone: {
    fontSize: 12,
  },
  contactImportBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  contactImportBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  bottomActionsContainer: {
    paddingHorizontal: SPACING.md,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 84 : 70,
    borderTopWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 5,
  },
  bottomExportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    width: '100%',
  },
  bottomExportBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});

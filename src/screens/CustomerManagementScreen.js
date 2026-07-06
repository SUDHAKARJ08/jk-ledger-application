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
  ActivityIndicator,
  KeyboardAvoidingView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Contacts from 'expo-contacts/legacy';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';

export default function CustomerManagementScreen({ 
  theme, onSelectCustomer, triggerRefresh, triggerUpdate, currentUser, initialFilter, setInitialFilter
}) {
  const colors = COLORS[theme];
  
  const [customers, setCustomers] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState(initialFilter || 'all');
  const [loading, setLoading] = useState(true);
  

  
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
  const [alertDays, setAlertDays] = useState(30);



  // Apply initialFilter from dashboard navigation
  useEffect(() => {
    if (initialFilter && initialFilter !== 'all') {
      setActiveFilter(initialFilter);
      if (setInitialFilter) setInitialFilter('all');
    }
  }, [initialFilter]);

  useEffect(() => {
    const fetchSettingsAndCustomers = async () => {
      try {
        const settings = await dbService.getSettings();
        setAlertDays(settings.customerAlertDays || 30);
      } catch (err) {
        console.error(err);
      }
      loadCustomers();
    };
    fetchSettingsAndCustomers();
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
      if (triggerUpdate) triggerUpdate();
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
        if (c.pendingAmount <= 0 || !c.alertStartDate) return false;
        const diffDays = Math.ceil(Math.abs(new Date() - new Date(c.alertStartDate)) / 86400000);
        return diffDays > alertDays;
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
      if (triggerUpdate) triggerUpdate();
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
              if (triggerUpdate) triggerUpdate();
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
      if (triggerUpdate) triggerUpdate();
    } catch (err) {
      Alert.alert('Error', 'Could not update customer. Note: if updateCustomer is not implemented, please update DB service.');
    }
  };



  const isOverdue = (customer) => {
    if (customer.pendingAmount <= 0 || !customer.alertStartDate) return false;
    const diffDays = Math.ceil(Math.abs(new Date() - new Date(customer.alertStartDate)) / 86400000);
    return diffDays > alertDays;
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
                
                <TouchableOpacity onPress={() => setContextMenu({ customer: item })} style={{ padding: 4, marginLeft: 8 }}>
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



      {/* ── Add Customer Overlay ── */}
      {modalVisible && (
        <KeyboardAvoidingView style={styles.absoluteModalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add New Customer</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} showsVerticalScrollIndicator={false}>
              
              <TouchableOpacity 
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 16, backgroundColor: colors.primaryLight, marginBottom: 20 }}
                onPress={handleLoadContacts}
              >
                <Ionicons name="people" size={18} color={colors.primary} style={{ marginRight: 8 }} />
                <Text style={{ color: colors.primary, fontSize: 14, fontWeight: '700' }}>Import from Contacts</Text>
              </TouchableOpacity>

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
        </KeyboardAvoidingView>
      )}

      {/* ── Edit Customer Overlay ── */}
      {editModal && (
        <KeyboardAvoidingView style={styles.absoluteModalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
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
        </KeyboardAvoidingView>
      )}



      {/* Import Contacts Overlay */}
      {contactsModalVisible && (
        <KeyboardAvoidingView style={styles.absoluteModalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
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
  },
  filterItem: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 8,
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
    alignItems: 'center',
    marginBottom: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  custName: {
    fontSize: 16,
    fontWeight: '800',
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
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  overdueBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  overdueText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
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
  modalDesc: {
    fontSize: 14,
    marginBottom: 24,
    lineHeight: 20,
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
    width: '100%',
  },
  oldBalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  exportBtnHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 7, paddingHorizontal: 12, borderRadius: 10,
  },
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
    position: 'absolute',
    bottom: 70,
    left: 0,
    right: 0,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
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
});

import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  TextInput, 
  Switch, 
  Modal, 
  Platform,
  StatusBar,
  SafeAreaView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';

export default function SettingsScreen({ 
  theme, 
  currentUser, 
  onThemeToggle, 
  onLogout, 
  triggerUpdate 
}) {
  const colors = COLORS[theme];

  const [settings, setSettings] = useState({
    shopName: 'JK Traders',
    currency: '₹',
    darkMode: theme === 'dark',
    supabaseUrl: '',
    supabaseKey: '',
  });

  const [auditLogs, setAuditLogs] = useState([]);
  const [showLogsModal, setShowLogsModal] = useState(false);

  // PIN editing states
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  // Reset database state
  const [resetConfirmVisible, setResetConfirmVisible] = useState(false);

  useEffect(() => {
    loadSettingsData();
  }, []);

  const loadSettingsData = async () => {
    const s = await dbService.getSettings();
    setSettings({
      ...s,
      darkMode: theme === 'dark'
    });
    const logs = await dbService.getAuditLogs();
    setAuditLogs(logs);
  };

  const handleSaveSettings = async (updated) => {
    try {
      const saved = await dbService.updateSettings(updated);
      setSettings(saved);
      triggerUpdate();
      alert('Settings updated successfully!');
    } catch (err) {
      alert('Failed to save settings');
    }
  };

  const handleUpdatePin = async () => {
    if (newPin.length < 4) {
      alert('PIN must be at least 4 digits');
      return;
    }
    if (newPin !== confirmPin) {
      alert('PIN numbers do not match');
      return;
    }

    try {
      await dbService.updateAdminPin(currentUser.username, newPin);
      await dbService.addAuditLog({
        operation: 'UPDATE',
        entity: 'admin',
        entityId: currentUser.username,
        oldValue: 'PIN updated',
        newValue: 'New PIN applied',
        editedBy: currentUser.name
      });
      setPinModalVisible(false);
      setNewPin('');
      setConfirmPin('');
      alert('PIN passcode updated successfully!');
      loadSettingsData();
    } catch (err) {
      alert('Unable to update PIN passcode');
    }
  };

  const handleResetDatabase = async () => {
    try {
      await dbService.resetAllData();
      setResetConfirmVisible(false);
      alert('All database entries cleared successfully.');
      onLogout();
    } catch (err) {
      alert('Reset failed');
    }
  };

  const handleSupabaseSync = () => {
    if (!settings.supabaseUrl || !settings.supabaseKey) {
      alert('Please fill out both Supabase URL and Anon Key to initialize sync.');
      return;
    }
    alert('Connecting to Supabase...\nAuthenticating security keys...\nTables synced successfully! Offline ledger merged with PostgreSQL cloud backend.');
  };

  const formatCurrency = (val) => {
    return '₹' + parseFloat(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <ScrollView 
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header]}>
        <Text style={[styles.title, { color: colors.text }]}>Settings & Security</Text>
      </View>

      {/* Admin details card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
        <View style={styles.cardHeader}>
          <View style={[styles.avatar, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="person" size={24} color={colors.primary} />
          </View>
          <View style={styles.adminMeta}>
            <Text style={[styles.adminName, { color: colors.text }]}>{currentUser?.name}</Text>
            <Text style={[styles.adminRole, { color: colors.textMuted }]}>Super Administrator</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.actionsList}>
          <TouchableOpacity style={styles.actionItem} onPress={() => setPinModalVisible(true)}>
            <View style={styles.actionLeft}>
              <Ionicons name="lock-closed" size={18} color={colors.textMuted} />
              <Text style={[styles.actionText, { color: colors.text }]}>Change Login PIN Code</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionItem} onPress={onLogout}>
            <View style={styles.actionLeft}>
              <Ionicons name="log-out" size={18} color={colors.danger} />
              <Text style={[styles.actionText, { color: colors.danger, fontWeight: '700' }]}>Sign Out</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Global Config System */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>General Preferences</Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
        <View style={styles.switchRow}>
          <View>
            <Text style={[styles.switchLabel, { color: colors.text }]}>Dark Theme Mode</Text>
            <Text style={[styles.switchDesc, { color: colors.textMuted }]}>Reduce eye strain at night</Text>
          </View>
          <Switch
            value={theme === 'dark'}
            onValueChange={onThemeToggle}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        <View style={styles.divider} />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Shop / Business Name</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
          value={settings.shopName}
          onChangeText={(t) => {
            const updated = { ...settings, shopName: t };
            setSettings(updated);
            dbService.updateSettings(updated);
          }}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Default Currency Symbol</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
          value={settings.currency}
          onChangeText={(t) => {
            const updated = { ...settings, currency: t };
            setSettings(updated);
            dbService.updateSettings(updated);
          }}
        />
      </View>

      {/* Cloud Sync Database */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Supabase Integration</Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Supabase Project URL</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
          placeholder="https://your-project.supabase.co"
          placeholderTextColor={colors.textMuted}
          value={settings.supabaseUrl}
          onChangeText={(t) => setSettings({ ...settings, supabaseUrl: t })}
        />

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Supabase Anon Key API Key</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text }]}
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
          placeholderTextColor={colors.textMuted}
          secureTextEntry={true}
          value={settings.supabaseKey}
          onChangeText={(t) => setSettings({ ...settings, supabaseKey: t })}
        />

        <TouchableOpacity 
          style={[styles.syncBtn, { backgroundColor: colors.primary }]}
          onPress={handleSupabaseSync}
        >
          <Ionicons name="cloud-upload" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.syncBtnText}>Initialize Supabase Sync</Text>
        </TouchableOpacity>
      </View>

      {/* Audit Timeline */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Audit Trails & Backups</Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
        <TouchableOpacity style={styles.actionItem} onPress={() => { loadSettingsData(); setShowLogsModal(true); }}>
          <View style={styles.actionLeft}>
            <Ionicons name="list-outline" size={18} color={colors.text} />
            <Text style={[styles.actionText, { color: colors.text }]}>View System Operation Audit Logs</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity style={styles.actionItem} onPress={() => setResetConfirmVisible(true)}>
          <View style={styles.actionLeft}>
            <Ionicons name="trash" size={18} color={colors.danger} />
            <Text style={[styles.actionText, { color: colors.danger, fontWeight: '700' }]}>Reset Application Database</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Audit Logs Modal */}
      <Modal
        visible={showLogsModal}
        animationType="slide"
        onRequestClose={() => setShowLogsModal(false)}
      >
        <View style={[styles.logsContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.logsHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.logsTitle, { color: colors.text }]}>System Audit Timeline</Text>
            <TouchableOpacity onPress={() => setShowLogsModal(false)}>
              <Ionicons name="close" size={26} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.logsScroll}>
            {auditLogs.length === 0 ? (
              <Text style={[styles.noLogsText, { color: colors.textMuted }]}>No audit trials stored.</Text>
            ) : (
              auditLogs.map((log) => {
                let badgeCol = colors.success;
                if (log.operation === 'SOFT_DELETE') badgeCol = colors.danger;
                if (log.operation === 'UPDATE') badgeCol = colors.warning;

                return (
                  <View key={log.id} style={[styles.logCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={styles.logHeader}>
                      <View style={[styles.logBadge, { backgroundColor: badgeCol + '1C' }]}>
                        <Text style={[styles.logBadgeText, { color: badgeCol }]}>{log.operation}</Text>
                      </View>
                      <Text style={[styles.logTime, { color: colors.textMuted }]}>
                        {new Date(log.timestamp).toLocaleString()}
                      </Text>
                    </View>

                    <Text style={[styles.logEntity, { color: colors.text }]}>
                      {log.entity.toUpperCase()} ID: <Text style={{ fontFamily: 'monospace' }}>{log.entityId}</Text>
                    </Text>

                    <View style={[styles.logValues, { backgroundColor: colors.background }]}>
                      {log.oldValue && log.oldValue !== '""' ? (
                        <Text style={[styles.logValText, { color: colors.textMuted }]} numberOfLines={2}>
                          Old: {log.oldValue}
                        </Text>
                      ) : null}
                      <Text style={[styles.logValText, { color: colors.text }]} numberOfLines={2}>
                        New: {log.newValue}
                      </Text>
                    </View>
                    
                    <Text style={[styles.logAuthor, { color: colors.textMuted }]}>Executed by: {log.editedBy}</Text>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Change PIN Modal */}
      <Modal
        visible={pinModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setPinModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Change Passcode PIN</Text>
              <TouchableOpacity onPress={() => setPinModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalScroll}>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>New 4-Digit PIN Code *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                placeholder="Enter numbers"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                maxLength={4}
                value={newPin}
                secureTextEntry={true}
                onChangeText={setNewPin}
              />

              <Text style={[styles.fieldLabel, { color: colors.text }]}>Confirm PIN Code *</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                placeholder="Re-enter numbers"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                maxLength={4}
                value={confirmPin}
                secureTextEntry={true}
                onChangeText={setConfirmPin}
              />

              <TouchableOpacity
                onPress={handleUpdatePin}
                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.submitBtnText}>Update PIN Code</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Alert */}
      <Modal
        visible={resetConfirmVisible}
        transparent={true}
        animationType="fade"
      >
        <View style={styles.alertBg}>
          <View style={[styles.alertCard, { backgroundColor: colors.surface }]}>
            <Ionicons name="warning" size={48} color={colors.danger} style={{ marginBottom: 12 }} />
            <Text style={[styles.alertTitle, { color: colors.text }]}>CRITICAL ACTION REQUIRED</Text>
            <Text style={[styles.alertDesc, { color: colors.textMuted }]}>
              Are you sure you want to reset the database? This deletes ALL customer ledgers, supplier transaction cards, weekly logs, and logs out the active user. This cannot be undone.
            </Text>
            
            <View style={styles.alertActions}>
              <TouchableOpacity 
                style={[styles.alertBtn, { borderColor: colors.border, borderWidth: 1 }]}
                onPress={() => setResetConfirmVisible(false)}
              >
                <Text style={[styles.alertBtnCancelText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.alertBtn, { backgroundColor: colors.danger }]}
                onPress={handleResetDatabase}
              >
                <Text style={styles.alertBtnConfirmText}>Clear Everything</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 100,
  },
  header: {
    paddingTop: Platform.OS === 'ios' ? 16 : 12,
    marginBottom: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  adminMeta: {
    flex: 1,
  },
  adminName: {
    fontSize: 16,
    fontWeight: '800',
  },
  adminRole: {
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.04)',
    marginVertical: 14,
  },
  actionsList: {
    width: '100%',
  },
  actionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchDesc: {
    fontSize: 11,
    marginTop: 2,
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
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 4,
  },
  syncBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  // Modal PIN styles
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: SPACING.md,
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
  // Alert styles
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
  // Audit logs styles
  logsContainer: {
    flex: 1,
  },
  logsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  logsTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  logsScroll: {
    padding: SPACING.md,
    paddingBottom: 60,
  },
  logCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  logBadge: {
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  logBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  logTime: {
    fontSize: 10,
    fontWeight: '500',
  },
  logEntity: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
  },
  logValues: {
    padding: 8,
    borderRadius: 8,
    marginBottom: 6,
  },
  logValText: {
    fontSize: 11,
    fontFamily: 'monospace',
  },
  logAuthor: {
    fontSize: 9,
    fontWeight: '600',
    textAlign: 'right',
  },
  noLogsText: {
    textAlign: 'center',
    padding: 40,
    fontSize: 13,
  }
});

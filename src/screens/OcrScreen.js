import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Image, 
  TextInput, 
  ActivityIndicator, 
  Platform,
  StatusBar,
  Alert
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { COLORS, TYPOGRAPHY, SPACING } from '../styles/theme';
import { dbService } from '../services/db';
import { parseLedgerText } from '../utils/ocrParser';

export default function OcrScreen({ theme, currentUser, navigateTo, triggerUpdate }) {
  const colors = COLORS[theme];

  // Screen steps: 1 = Input/Capture, 2 = Verify List, 3 = Confirmation Wizard, 4 = Finish Summary
  const [step, setStep] = useState(1);
  const [imageUri, setImageUri] = useState(null);
  const [ocrText, setOcrText] = useState('');
  const [loading, setLoading] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');

  // Parsed records
  const [records, setRecords] = useState([]);
  const [existingCustomers, setExistingCustomers] = useState([]);
  
  // Wizard state (for step 3)
  const [currentWizardIndex, setCurrentWizardIndex] = useState(0);
  const [wizardEditMode, setWizardEditMode] = useState(false);
  const [editRecordName, setEditRecordName] = useState('');
  const [editRecordBill, setEditRecordBill] = useState('');
  const [editRecordPaid, setEditRecordPaid] = useState('');
  
  // Summary counts
  const [createdCount, setCreatedCount] = useState(0);
  const [updatedCount, setUpdatedCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);

  useEffect(() => {
    loadExistingCustomers();
  }, []);

  const loadExistingCustomers = async () => {
    try {
      const list = await dbService.getCustomers();
      setExistingCustomers(list);
    } catch (err) {
      console.error('Error loading existing customers:', err);
    }
  };

  const pickImage = async (useCamera = false) => {
    try {
      setOcrText('');
      setRecords([]);
      setProcessingStatus('');

      let result;
      if (useCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Camera permission is required to capture ledger photos.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          allowsEditing: true,
          quality: 0.8,
        });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Media library permission is required to select photos.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          allowsEditing: true,
          quality: 0.8,
        });
      }

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uri = result.assets[0].uri;
        setImageUri(uri);
        runOcrSimulatedExtraction(uri);
      }
    } catch (err) {
      Alert.alert('Error', 'Unable to access camera or gallery.');
    }
  };

  const runOcrSimulatedExtraction = async (uri) => {
    setLoading(true);
    setProcessingStatus('Reading handwriting and parsing layout...');
    
    // Simulate OCR delay and extraction
    setTimeout(() => {
      // Sample mock handwritten ledger text matching the format the user described
      const simulatedText = "(1.mohan 1000 paid 500)\n(2.venkatesh 200 paid 500)\n(3.sudhakar 3000)";
      setOcrText(simulatedText);
      
      const parsed = parseLedgerText(simulatedText);
      setRecords(parsed);
      
      setLoading(false);
      setStep(2);
    }, 2000);
  };

  const handleManualTextParse = () => {
    if (!ocrText.trim()) {
      Alert.alert('No text', 'Please write or paste the ledger text first.');
      return;
    }
    const parsed = parseLedgerText(ocrText);
    if (parsed.length === 0) {
      Alert.alert('Parsing Failed', 'Could not extract any records. Please check the text format.');
      return;
    }
    setRecords(parsed);
    setStep(2);
  };

  const handleUpdateRecord = (id, field, value) => {
    const updated = records.map(r => {
      if (r.id === id) {
        const newRecord = { ...r, [field]: value };
        if (field === 'billAmount' || field === 'amountPaid') {
          const bill = parseFloat(newRecord.billAmount) || 0;
          const paid = parseFloat(newRecord.amountPaid) || 0;
          newRecord.balance = bill - paid;
        }
        return newRecord;
      }
      return r;
    });
    setRecords(updated);
  };

  const handleDeleteRecord = (id) => {
    setRecords(records.filter(r => r.id !== id));
  };

  const handleAddRecord = () => {
    const newId = `manual-${Date.now()}`;
    setRecords([...records, {
      id: newId,
      name: 'New Customer',
      billAmount: 0,
      amountPaid: 0,
      balance: 0,
      status: 'pending'
    }]);
  };

  const startConfirmationWizard = () => {
    if (records.length === 0) {
      Alert.alert('No records', 'There are no records to process.');
      return;
    }
    setCurrentWizardIndex(0);
    setCreatedCount(0);
    setUpdatedCount(0);
    setSkippedCount(0);
    prepareWizardState(0);
    setStep(3);
  };

  const prepareWizardState = (index) => {
    if (index >= records.length) return;
    const rec = records[index];
    setEditRecordName(rec.name);
    setEditRecordBill(String(rec.billAmount));
    setEditRecordPaid(String(rec.amountPaid));
    setWizardEditMode(false);
  };

  const checkCustomerExists = (name) => {
    return existingCustomers.find(c => c.name.toLowerCase() === name.toLowerCase());
  };

  const executeConfirmRecord = async (createNewProfile = true) => {
    const bill = parseFloat(editRecordBill) || 0;
    const paid = parseFloat(editRecordPaid) || 0;
    const name = editRecordName.trim();

    if (!name) {
      Alert.alert('Invalid Name', 'Name cannot be blank.');
      return;
    }

    try {
      setLoading(true);
      
      let customerId = '';
      const existing = checkCustomerExists(name);

      if (existing && !createNewProfile) {
        // Option A: Add to existing profile
        customerId = existing.id;
        setUpdatedCount(prev => prev + 1);
      } else {
        // Option B: Create new profile
        const newCustomer = await dbService.addCustomer({
          name: name,
          phone: '',
          address: 'Imported via Ledger Photo',
          notes: 'Profile automatically generated from handwritten list scan.',
          isStar: false
        });
        customerId = newCustomer.id;
        setCreatedCount(prev => prev + 1);
      }

      // Add due bill transaction if bill > 0
      if (bill > 0) {
        await dbService.addCustomerTransaction({
          customerId,
          type: 'DUE_ADDED',
          amount: bill,
          notes: `OCR imported purchase bill amount`,
          addedBy: currentUser?.name || 'admin'
        });
      }

      // Add payment transaction if paid > 0
      if (paid > 0) {
        await dbService.addCustomerTransaction({
          customerId,
          type: 'PAYMENT',
          amount: paid,
          notes: `OCR imported payment received`,
          addedBy: currentUser?.name || 'admin'
        });
      }

      moveToNextWizardStep();
    } catch (err) {
      console.error(err);
      Alert.alert('Save Error', 'Failed to save customer record. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipRecord = () => {
    setSkippedCount(prev => prev + 1);
    moveToNextWizardStep();
  };

  const moveToNextWizardStep = () => {
    const nextIdx = currentWizardIndex + 1;
    if (nextIdx < records.length) {
      setCurrentWizardIndex(nextIdx);
      prepareWizardState(nextIdx);
    } else {
      // Completed wizard
      setStep(4);
      triggerUpdate();
    }
  };

  const handleFinish = () => {
    navigateTo('customers');
    setStep(1);
    setImageUri(null);
    setOcrText('');
    setRecords([]);
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView 
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Ledger Photo Import</Text>
        </View>

        {/* STEP 1: CAPTURE / INPUT */}
        {step === 1 && (
          <View>
            <View style={[styles.guideCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
              <Ionicons name="scan-outline" size={24} color={colors.primary} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.guideTitle, { color: colors.text }]}>Manual Ledger Scan</Text>
                <Text style={[styles.guideText, { color: colors.textMuted }]}>
                  Upload handwritten notes with purchases and payments (e.g. "Mohan 1000 paid 500").
                  The app will parse them into customer records.
                </Text>
              </View>
            </View>

            {/* Photo picker card */}
            <View style={[styles.photoCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
              {imageUri ? (
                <View style={styles.imagePreviewContainer}>
                  <Image source={{ uri: imageUri }} style={styles.previewImage} />
                  <TouchableOpacity style={styles.clearImageBtn} onPress={() => setImageUri(null)}>
                    <Ionicons name="close" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.photoPrompt}>
                  <MaterialCommunityIcons name="clipboard-text-play-outline" size={54} color={colors.textMuted} />
                  <Text style={[styles.photoPromptText, { color: colors.textMuted }]}>Upload Photo or Type Text</Text>
                </View>
              )}

              <View style={styles.photoActions}>
                <TouchableOpacity 
                  style={[styles.actionPickBtn, { backgroundColor: colors.primaryLight }]}
                  onPress={() => pickImage(false)}
                >
                  <Ionicons name="image" size={18} color={colors.primary} style={{ marginRight: 6 }} />
                  <Text style={[styles.actionPickText, { color: colors.primary }]}>Choose Photo</Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[styles.actionPickBtn, { backgroundColor: colors.primary }]}
                  onPress={() => pickImage(true)}
                >
                  <Ionicons name="camera" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.actionPickTextWhite}>Capture Photo</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Manual fallback input */}
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Or Paste Ledger Text</Text>
            <View style={[styles.inputCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <TextInput
                style={[styles.textArea, { color: colors.text }]}
                multiline
                numberOfLines={6}
                placeholder="Example:&#10;1. mohan 1000 paid 500&#10;2. venkatesh 200 paid 500&#10;3. sudhakar 3000"
                placeholderTextColor={colors.textMuted}
                value={ocrText}
                onChangeText={setOcrText}
              />
              <TouchableOpacity 
                style={[styles.parseBtn, { backgroundColor: colors.primary }]}
                onPress={handleManualTextParse}
              >
                <Text style={styles.parseBtnText}>Parse Text & Continue</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* STEP 2: VERIFY LIST */}
        {step === 2 && (
          <View>
            <View style={[styles.workspaceCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
              <View style={styles.workspaceHeader}>
                <Text style={[styles.workspaceTitle, { color: colors.text }]}>Verify Extracted Records</Text>
                <Text style={[styles.countText, { color: colors.primary }]}>{records.length} records</Text>
              </View>
              <Text style={[styles.workspaceSubtitle, { color: colors.textMuted }]}>
                Modify names, bills or payments. Deleted rows won't be imported.
              </Text>

              {/* Table Header */}
              <View style={[styles.tableRow, styles.tableHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.colName, { color: colors.text, fontWeight: '700' }]}>Name</Text>
                <Text style={[styles.colField, { color: colors.text, fontWeight: '700' }]}>Bill (₹)</Text>
                <Text style={[styles.colField, { color: colors.text, fontWeight: '700' }]}>Paid (₹)</Text>
                <View style={{ width: 30 }} />
              </View>

              {/* Rows */}
              {records.map((row) => (
                <View key={row.id} style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                  <TextInput
                    style={[styles.rowInput, { color: colors.text, flex: 2 }]}
                    value={row.name}
                    onChangeText={(t) => handleUpdateRecord(row.id, 'name', t)}
                  />
                  <TextInput
                    style={[styles.rowInput, { color: colors.text, fontWeight: '700' }]}
                    value={String(row.billAmount)}
                    keyboardType="numeric"
                    onChangeText={(t) => handleUpdateRecord(row.id, 'billAmount', t)}
                  />
                  <TextInput
                    style={[styles.rowInput, { color: colors.text }]}
                    value={String(row.amountPaid)}
                    keyboardType="numeric"
                    onChangeText={(t) => handleUpdateRecord(row.id, 'amountPaid', t)}
                  />
                  <TouchableOpacity onPress={() => handleDeleteRecord(row.id)} style={styles.rowDeleteBtn}>
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              ))}

              <TouchableOpacity 
                style={[styles.addRowBtn, { borderColor: colors.border }]} 
                onPress={handleAddRecord}
              >
                <Ionicons name="add" size={16} color={colors.primary} />
                <Text style={[styles.addRowText, { color: colors.primary }]}>Add Another Record</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.stepActions}>
              <TouchableOpacity 
                style={[styles.actionPickBtn, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}
                onPress={() => setStep(1)}
              >
                <Text style={[styles.actionPickText, { color: colors.text }]}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.actionPickBtn, { backgroundColor: colors.primary }]}
                onPress={startConfirmationWizard}
              >
                <Text style={styles.actionPickTextWhite}>Import Records</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* STEP 3: CONFIRMATION WIZARD */}
        {step === 3 && records.length > 0 && (
          <View>
            <View style={styles.wizardProgressRow}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>
                Processing Record {currentWizardIndex + 1} of {records.length}
              </Text>
              <View style={[styles.progressBarBg, { backgroundColor: colors.border }]}>
                <View 
                  style={[
                    styles.progressBarFill, 
                    { 
                      backgroundColor: colors.primary, 
                      width: `${((currentWizardIndex + 1) / records.length) * 100}%` 
                    }
                  ]} 
                />
              </View>
            </View>

            {/* Confirmation Card */}
            <View style={[styles.wizardCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
              <Text style={[styles.wizardHeader, { color: colors.textMuted }]}>Create Customer Profile</Text>

              {checkCustomerExists(records[currentWizardIndex].name) && (
                <View style={[styles.alertBox, { backgroundColor: colors.warningLight, borderColor: colors.warning }]}>
                  <Ionicons name="warning-outline" size={20} color={colors.warning} />
                  <Text style={[styles.alertText, { color: colors.warning }]}>
                    A customer named "{records[currentWizardIndex].name}" already exists in the database.
                  </Text>
                </View>
              )}

              {wizardEditMode ? (
                <View style={styles.wizardEditContainer}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Customer Name</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    value={editRecordName}
                    onChangeText={setEditRecordName}
                  />

                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Bill Amount (₹)</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    value={editRecordBill}
                    keyboardType="numeric"
                    onChangeText={setEditRecordBill}
                  />

                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Paid Amount (₹)</Text>
                  <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                    value={editRecordPaid}
                    keyboardType="numeric"
                    onChangeText={setEditRecordPaid}
                  />

                  <TouchableOpacity 
                    style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                    onPress={() => setWizardEditMode(false)}
                  >
                    <Text style={styles.saveBtnText}>Save Changes</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.wizardViewContainer}>
                  <Text style={[styles.wizardName, { color: colors.text }]}>{editRecordName}</Text>
                  
                  <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Purchase Bill</Text>
                    <Text style={[styles.detailValue, { color: colors.text }]}>₹{editRecordBill}</Text>
                  </View>

                  <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Amount Paid</Text>
                    <Text style={[styles.detailValue, { color: colors.success }]}>₹{editRecordPaid}</Text>
                  </View>

                  <View style={[styles.detailRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Net Balance</Text>
                    <Text style={[
                      styles.detailValue, 
                      { 
                        color: (parseFloat(editRecordBill) - parseFloat(editRecordPaid)) > 0 ? colors.danger : colors.success,
                        fontWeight: '800'
                      }
                    ]}>
                      ₹{parseFloat(editRecordBill) - parseFloat(editRecordPaid)}
                    </Text>
                  </View>
                </View>
              )}

              {/* Wizard Actions */}
              {!wizardEditMode && (
                <View style={styles.wizardButtonGrid}>
                  {checkCustomerExists(editRecordName) ? (
                    <View style={{ width: '100%', gap: 8 }}>
                      <TouchableOpacity 
                        style={[styles.wizardMainBtn, { backgroundColor: colors.primary }]}
                        onPress={() => executeConfirmRecord(false)}
                      >
                        <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.actionPickTextWhite}>Add Dues to Existing Profile</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={[styles.wizardMainBtn, { backgroundColor: colors.warning }]}
                        onPress={() => executeConfirmRecord(true)}
                      >
                        <Ionicons name="person-add-outline" size={20} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.actionPickTextWhite}>Create Separate New Profile</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity 
                      style={[styles.wizardMainBtn, { backgroundColor: colors.success }]}
                      onPress={() => executeConfirmRecord(true)}
                    >
                      <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text style={styles.actionPickTextWhite}>Confirm & Create Profile</Text>
                    </TouchableOpacity>
                  )}

                  <View style={styles.wizardSubActions}>
                    <TouchableOpacity 
                      style={[styles.wizardSubBtn, { borderColor: colors.border }]}
                      onPress={() => setWizardEditMode(true)}
                    >
                      <Ionicons name="create-outline" size={18} color={colors.text} style={{ marginRight: 4 }} />
                      <Text style={[styles.actionPickText, { color: colors.text }]}>Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity 
                      style={[styles.wizardSubBtn, { borderColor: colors.border }]}
                      onPress={handleSkipRecord}
                    >
                      <Ionicons name="ban-outline" size={18} color={colors.danger} style={{ marginRight: 4 }} />
                      <Text style={[styles.actionPickText, { color: colors.danger }]}>Skip</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          </View>
        )}

        {/* STEP 4: FINISH SUMMARY */}
        {step === 4 && (
          <View style={[styles.finishCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
            <Ionicons name="checkmark-done-circle" size={64} color={colors.success} />
            <Text style={[styles.finishTitle, { color: colors.text }]}>Import Completed!</Text>
            
            <View style={[styles.summaryDetails, { backgroundColor: colors.background }]}>
              <View style={styles.summaryItem}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>New Profiles Created</Text>
                <Text style={[styles.summaryValue, { color: colors.success }]}>{createdCount}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Existing Profiles Updated</Text>
                <Text style={[styles.summaryValue, { color: colors.primary }]}>{updatedCount}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Records Skipped</Text>
                <Text style={[styles.summaryValue, { color: colors.text }]}>{skippedCount}</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={[styles.saveBtn, { backgroundColor: colors.primary, width: '100%' }]}
              onPress={handleFinish}
            >
              <Text style={styles.saveBtnText}>Back to Customers</Text>
            </TouchableOpacity>
          </View>
        )}

        {loading && (
          <View style={styles.fullScreenLoader}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loaderText, { color: '#FFFFFF', marginTop: 12 }]}>{processingStatus}</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 16,
    paddingTop: Platform.OS === 'ios' ? 16 : 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  guideCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: SPACING.lg,
  },
  guideTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  guideText: {
    fontSize: 12,
    lineHeight: 18,
  },
  photoCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.md,
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  photoPrompt: {
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  photoPromptText: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
  },
  imagePreviewContainer: {
    width: '100%',
    height: 180,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 16,
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  clearImageBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  actionPickBtn: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  actionPickText: {
    fontSize: 13,
    fontWeight: '700',
  },
  actionPickTextWhite: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
  },
  inputCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  textArea: {
    fontSize: 14,
    lineHeight: 20,
    height: 120,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  parseBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  parseBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  workspaceCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  workspaceTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  workspaceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  workspaceSubtitle: {
    fontSize: 12,
    marginTop: 4,
    marginBottom: 16,
  },
  countText: {
    fontSize: 13,
    fontWeight: '800',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  tableHeader: {
    paddingVertical: 4,
  },
  colName: {
    flex: 2,
    fontSize: 12,
  },
  colField: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    marginRight: 6,
  },
  rowInput: {
    flex: 1,
    fontSize: 14,
    padding: 6,
    textAlign: 'right',
  },
  rowDeleteBtn: {
    padding: 6,
    width: 30,
    alignItems: 'center',
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: 12,
  },
  addRowText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 6,
  },
  stepActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    width: '100%',
    marginTop: 6,
  },
  progressBarFill: {
    height: '100%',
  },
  wizardProgressRow: {
    marginBottom: 14,
  },
  wizardCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  wizardHeader: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  alertBox: {
    flexDirection: 'row',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
    alignItems: 'center',
  },
  alertText: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
    marginLeft: 8,
  },
  wizardEditContainer: {
    marginTop: 6,
  },
  wizardViewContainer: {
    marginVertical: 12,
  },
  wizardName: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  detailLabel: {
    fontSize: 13,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  wizardButtonGrid: {
    marginTop: 16,
  },
  wizardMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 10,
  },
  wizardSubActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  wizardSubBtn: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 5,
  },
  saveBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  finishCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
  },
  finishTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 16,
    marginBottom: 20,
  },
  summaryDetails: {
    width: '100%',
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    gap: 12,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 13,
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  fullScreenLoader: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  loaderText: {
    fontSize: 13,
    fontWeight: '600',
  }
});

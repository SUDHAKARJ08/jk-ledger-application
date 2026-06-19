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

export default function CalendarScreen({ theme, triggerUpdate, onSelectCustomer }) {
  const colors = COLORS[theme];

  const [currentDate, setCurrentDate] = useState(new Date(2026, 4, 29)); // Default to user system current month (May 2026)
  const [reminders, setReminders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [selectedDateStr, setSelectedDateStr] = useState('2026-05-29');
  const [selectedReminders, setSelectedReminders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadReminders();
  }, [triggerUpdate]);

  useEffect(() => {
    filterRemindersForDate(selectedDateStr, reminders);
  }, [selectedDateStr, reminders]);

  const loadReminders = async () => {
    try {
      setLoading(true);
      const list = await dbService.getReminders();
      const custList = await dbService.getCustomers();
      const supList = await dbService.getSuppliers();
      setReminders(list);
      setCustomers(custList);
      setSuppliers(supList);
      filterRemindersForDate(selectedDateStr, list);
    } catch (err) {
      console.error('Error loading reminders:', err);
    } finally {
      setLoading(false);
    }
  };

  const filterRemindersForDate = (dateStr, allReminders) => {
    const filtered = allReminders.filter(r => r.dueDate === dateStr);
    setSelectedReminders(filtered);
  };

  const handleToggleReminderStatus = async (id, currentStatus) => {
    try {
      const nextStatus = currentStatus === 'pending' ? 'completed' : 'pending';
      await dbService.updateReminderStatus(id, nextStatus);
      await loadReminders();
    } catch (err) {
      alert('Unable to toggle status');
    }
  };

  const getDaysInMonth = (year, month) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year, month) => {
    return new Date(year, month, 1).getDay();
  };

  const handleMonthChange = (direction) => {
    const newDate = new Date(currentDate);
    if (direction === 'prev') {
      newDate.setMonth(newDate.getMonth() - 1);
    } else {
      newDate.setMonth(newDate.getMonth() + 1);
    }
    setCurrentDate(newDate);
  };

  // Build Calendar grid
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDayIndex = getFirstDayOfMonth(year, month);

  const monthName = currentDate.toLocaleString('default', { month: 'long' });

  // Gather days array (with paddings for empty slots at start)
  const daysGrid = [];
  for (let i = 0; i < firstDayIndex; i++) {
    daysGrid.push({ day: null, dateStr: null });
  }
  for (let i = 1; i <= daysInMonth; i++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
    daysGrid.push({ day: i, dateStr });
  }

  // Helper to check what events are on a day
  const getDayEvents = (dateStr) => {
    if (!dateStr) return [];
    return reminders.filter(r => r.dueDate === dateStr);
  };

  const formatCurrency = (val) => {
    return '₹' + parseFloat(val).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
    <ScrollView 
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header]}>
        <Text style={[styles.title, { color: colors.text }]}>Payment Reminders</Text>
      </View>

      {/* Calendar widget card */}
      <View style={[styles.calendarCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}>
        {/* Month Selector Bar */}
        <View style={styles.monthHeader}>
          <TouchableOpacity onPress={() => handleMonthChange('prev')} style={styles.arrowBtn}>
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.monthLabel, { color: colors.text }]}>{monthName} {year}</Text>
          <TouchableOpacity onPress={() => handleMonthChange('next')} style={styles.arrowBtn}>
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* Days of Week label */}
        <View style={styles.weekLabelsRow}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
            <Text key={d} style={[styles.weekLabel, { color: colors.textMuted }]}>{d}</Text>
          ))}
        </View>

        {/* Grid Cells */}
        <View style={styles.daysGrid}>
          {daysGrid.map((cell, idx) => {
            const isSelected = selectedDateStr === cell.dateStr;
            const events = getDayEvents(cell.dateStr);

            // Categorize events
            const hasOverdue = events.some(e => e.type === 'customer' && e.status === 'pending');
            const hasUpcoming = events.some(e => e.type === 'supplier' && e.status === 'pending');
            const hasCompleted = events.length > 0 && events.every(e => e.status === 'completed');

            let dotColor = null;
            if (hasOverdue) dotColor = colors.danger;
            else if (hasUpcoming) dotColor = colors.warning;
            else if (hasCompleted) dotColor = colors.success;

            return (
              <TouchableOpacity
                key={idx}
                disabled={!cell.day}
                onPress={() => setSelectedDateStr(cell.dateStr)}
                style={[
                  styles.dayCell,
                  isSelected && { backgroundColor: colors.primary, borderRadius: 10 }
                ]}
              >
                {cell.day ? (
                  <View style={{ alignItems: 'center' }}>
                    <Text style={[
                      styles.dayText, 
                      { color: isSelected ? '#FFFFFF' : colors.text }
                    ]}>
                      {cell.day}
                    </Text>
                    {/* Small status dot indicator */}
                    {dotColor && (
                      <View style={[styles.eventDot, { backgroundColor: isSelected ? '#FFFFFF' : dotColor }]} />
                    )}
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Date Agenda View */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        Schedule: {selectedDateStr === new Date().toISOString().split('T')[0] ? 'Today' : selectedDateStr}
      </Text>

      <View style={styles.agendaList}>
        {selectedReminders.length === 0 ? (
          <View style={[styles.emptyAgenda, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
            <Text style={[styles.emptyAgendaText, { color: colors.textMuted }]}>
              No events scheduled for this day.
            </Text>
          </View>
        ) : (
          selectedReminders.map((rem) => {
            const isCompleted = rem.status === 'completed';
            const overdue = rem.type === 'customer' && !isCompleted;
            
            let statusColor = colors.success;
            let iconName = 'checkmark-circle';
            
            if (!isCompleted) {
              if (overdue) {
                statusColor = colors.danger;
                iconName = 'alert-circle';
              } else {
                statusColor = colors.warning;
                iconName = 'time';
              }
            }

            const customer = rem.type === 'customer' ? customers.find(c => c.id === rem.refId) : null;
            const supplier = rem.type === 'supplier' ? suppliers.find(s => s.id === rem.refId) : null;
            const entityName = customer ? customer.name : (supplier ? supplier.name : '');
            const entityPhone = customer ? customer.phone : (supplier ? supplier.phone : '');

            return (
              <TouchableOpacity 
                key={rem.id}
                style={[styles.agendaCard, { backgroundColor: colors.surface, borderColor: colors.border }, colors.cardShadow]}
                onPress={() => {
                  if (rem.type === 'customer' && onSelectCustomer) {
                    onSelectCustomer(rem.refId);
                  }
                }}
                activeOpacity={0.85}
              >
                <TouchableOpacity 
                  onPress={() => handleToggleReminderStatus(rem.id, rem.status)}
                  style={{ padding: 4, marginRight: 8 }}
                >
                  <Ionicons 
                    name={isCompleted ? "checkbox" : "square-outline"} 
                    size={24} 
                    color={isCompleted ? colors.success : colors.textMuted} 
                  />
                </TouchableOpacity>
                
                <View style={styles.agendaDetails}>
                  {entityName ? (
                    <Text style={[styles.entityNameText, { color: colors.text }]}>
                      {rem.type === 'customer' ? '👤' : '🏢'} {entityName}
                    </Text>
                  ) : null}
                  
                  {entityPhone ? (
                    <Text style={[styles.entityPhoneText, { color: colors.textMuted }]}>
                      📞 {entityPhone}
                    </Text>
                  ) : null}

                  <Text style={[
                    styles.agendaTitle, 
                    { 
                      color: colors.text,
                      textDecorationLine: isCompleted ? 'line-through' : 'none',
                      marginTop: 2
                    }
                  ]}>
                    {rem.title}
                  </Text>
                  
                  <View style={styles.agendaMeta}>
                    <View style={[styles.typeBadge, { backgroundColor: statusColor + '15' }]}>
                      <Ionicons name={iconName} size={12} color={statusColor} style={{ marginRight: 4 }} />
                      <Text style={[styles.typeLabel, { color: statusColor }]}>
                        {rem.type.toUpperCase()} - {rem.status.toUpperCase()}
                      </Text>
                    </View>
                    
                    {customer && onSelectCustomer ? (
                      <TouchableOpacity 
                        style={[styles.profileLinkBtn, { backgroundColor: colors.primaryLight }]}
                        onPress={() => onSelectCustomer(customer.id)}
                      >
                        <Text style={[styles.profileLinkBtnText, { color: colors.primary }]}>
                          View Ledger Profile →
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                <Text style={[
                  styles.agendaAmount, 
                  { 
                    color: isCompleted ? colors.textMuted : (overdue ? colors.danger : colors.warning),
                    textDecorationLine: isCompleted ? 'line-through' : 'none'
                  }
                ]}>
                  {formatCurrency(rem.amount)}
                </Text>
              </TouchableOpacity>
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
  calendarCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  arrowBtn: {
    padding: 8,
  },
  monthLabel: {
    fontSize: 16,
    fontWeight: '800',
  },
  weekLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  weekLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 2,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
  },
  eventDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
  agendaList: {
    width: '100%',
  },
  emptyAgenda: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  emptyAgendaText: {
    fontSize: 13,
    marginTop: 8,
  },
  agendaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: 10,
  },
  agendaDetails: {
    flex: 1,
  },
  agendaTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  agendaMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  typeLabel: {
    fontSize: 8,
    fontWeight: '800',
  },
  agendaAmount: {
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 8,
  },
  entityNameText: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  entityPhoneText: {
    fontSize: 11,
    marginBottom: 4,
  },
  profileLinkBtn: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    marginLeft: 10,
  },
  profileLinkBtnText: {
    fontSize: 9,
    fontWeight: '700',
  }
});

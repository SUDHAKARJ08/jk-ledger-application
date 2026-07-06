import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../styles/theme';

export default function ModernCalendarPicker({ visible, theme, initialDate, onSelect, onClose }) {
  const colors = COLORS[theme];
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    if (initialDate && visible) {
      setCurrentMonth(new Date(initialDate));
    } else if (visible) {
      setCurrentMonth(new Date());
    }
  }, [initialDate, visible]);

  if (!visible) return null;

  const daysInMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).getDay();
  
  const days = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    days.push(null); // empty slots
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(i);
  }

  const handlePrevMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const handleDaySelect = (day) => {
    if (!day) return;
    const selected = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    // Format YYYY-MM-DD
    const yyyy = selected.getFullYear();
    const mm = String(selected.getMonth() + 1).padStart(2, '0');
    const dd = String(selected.getDate()).padStart(2, '0');
    onSelect(`${yyyy}-${mm}-${dd}`);
  };

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBg}>
        <View style={[styles.calendarCard, { backgroundColor: colors.surface, shadowColor: colors.text }]}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={handlePrevMonth} style={{ padding: 8 }}>
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.monthText, { color: colors.text }]}>
              {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
            </Text>
            <TouchableOpacity onPress={handleNextMonth} style={{ padding: 8 }}>
              <Ionicons name="chevron-forward" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          {/* Weekdays */}
          <View style={styles.weekDaysContainer}>
            {weekDays.map((wd, i) => (
              <Text key={i} style={[styles.weekDayText, { color: colors.textMuted }]}>{wd}</Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.daysGrid}>
            {days.map((day, index) => {
              // check if selected
              let isSelected = false;
              if (day && initialDate) {
                const initDateObj = new Date(initialDate);
                if (initDateObj.getFullYear() === currentMonth.getFullYear() && 
                    initDateObj.getMonth() === currentMonth.getMonth() &&
                    initDateObj.getDate() === day) {
                  isSelected = true;
                }
              }

              return (
                <TouchableOpacity 
                  key={index} 
                  style={[
                    styles.dayCell, 
                    isSelected && { backgroundColor: colors.primary }
                  ]}
                  onPress={() => handleDaySelect(day)}
                  disabled={!day}
                >
                  <Text style={[
                    styles.dayText, 
                    { color: day ? (isSelected ? '#FFF' : colors.text) : 'transparent' },
                    isSelected && { fontWeight: '700' }
                  ]}>
                    {day || ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Cancel Button */}
          <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.background }]}>
            <Text style={[styles.closeBtnText, { color: colors.text }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  calendarCard: {
    width: width - 40,
    borderRadius: 24,
    padding: 24,
    elevation: 10,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  monthText: {
    fontSize: 18,
    fontWeight: '800',
  },
  weekDaysContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 10
  },
  weekDayText: {
    fontSize: 13,
    fontWeight: '700',
    width: 32,
    textAlign: 'center'
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start'
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    marginBottom: 4
  },
  dayText: {
    fontSize: 15,
    fontWeight: '500'
  },
  closeBtn: {
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center'
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '700'
  }
});

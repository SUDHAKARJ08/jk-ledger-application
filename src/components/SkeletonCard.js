import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { COLORS } from '../styles/theme';

export default function SkeletonCard({ theme = 'light', height = 100, count = 1 }) {
  const colors = COLORS[theme];
  const pulseAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.8,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.3,
          duration: 1000,
          useNativeDriver: true,
        })
      ])
    );
    pulse.start();

    return () => pulse.stop();
  }, [pulseAnim]);

  const cards = Array.from({ length: count });

  return (
    <View style={styles.container}>
      {cards.map((_, i) => (
        <View 
          key={i} 
          style={[
            styles.card, 
            { 
              backgroundColor: colors.surface, 
              borderColor: colors.border,
              height: height 
            }
          ]}
        >
          <View style={styles.row}>
            <Animated.View 
              style={[
                styles.circle, 
                { backgroundColor: colors.border, opacity: pulseAnim }
              ]} 
            />
            <View style={styles.textBlock}>
              <Animated.View 
                style={[
                  styles.lineLong, 
                  { backgroundColor: colors.border, opacity: pulseAnim }
                ]} 
              />
              <Animated.View 
                style={[
                  styles.lineShort, 
                  { backgroundColor: colors.border, opacity: pulseAnim }
                ]} 
              />
            </View>
          </View>
          <Animated.View 
            style={[
              styles.lineFull, 
              { backgroundColor: colors.border, opacity: pulseAnim, marginTop: 16 }
            ]} 
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: 8,
  },
  card: {
    width: '100%',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 12,
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  textBlock: {
    flex: 1,
    justifyContent: 'space-between',
    height: 36,
  },
  lineLong: {
    height: 14,
    borderRadius: 7,
    width: '70%',
  },
  lineShort: {
    height: 10,
    borderRadius: 5,
    width: '40%',
  },
  lineFull: {
    height: 12,
    borderRadius: 6,
    width: '90%',
  }
});

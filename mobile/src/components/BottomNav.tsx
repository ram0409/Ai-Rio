import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import React from 'react';

interface BottomNavProps {
  active: string;
  onPress: (screen: string) => void;
}

const TABS = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'health', label: 'Health', icon: '💊' },
  { id: 'assistant', label: 'AI', icon: '🎙️', center: true },
  { id: 'insights', label: 'Insights', icon: '📊' },
  { id: 'profile', label: 'Profile', icon: '👤' },
];

export function BottomNav({ active, onPress }: BottomNavProps) {
  return (
    <View style={styles.container}>
      {TABS.map((tab) => {
        const isActive = active === tab.id;
        const isCenter = tab.center;
        return (
          <TouchableOpacity
            key={tab.id}
            onPress={() => onPress(tab.id)}
            style={[
              styles.tab,
              isCenter && styles.centerTab,
              isActive && (isCenter ? styles.centerActive : styles.active),
            ]}
          >
            <View style={[styles.iconWrap, isCenter && styles.centerIconWrap, isActive && styles.iconActive]}>
              <Text style={{ fontSize: isCenter ? 30 : 24 }}>{tab.icon}</Text>
            </View>
            {!isCenter && (
              <Text style={[styles.label, isActive && styles.labelActive]}>{tab.label}</Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 8,
    paddingBottom: 26,
    backgroundColor: '#0f172a',
    borderTopWidth: 1,
    borderTopColor: '#1f2937',
  },
  tab: { alignItems: 'center', paddingVertical: 4, paddingHorizontal: 10, flex: 1 },
  centerTab: { flex: 0, marginTop: -18 },
  iconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  centerIconWrap: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#6366f1', shadowColor: '#6366f1', shadowRadius: 20, shadowOpacity: 0.4, elevation: 10 },
  iconActive: { backgroundColor: '#6366f1', borderColor: '#6366f1' },
  label: { fontSize: 11, fontWeight: '600', color: '#64748b', marginTop: 4 },
  labelActive: { color: '#6366f1' },
  active: { backgroundColor: '#6366f1', borderColor: '#6366f1' },
  centerActive: { backgroundColor: '#6366f1', borderColor: '#6366f1' },
});

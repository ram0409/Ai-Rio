import { View, Text, StyleSheet, Pressable } from 'react-native';
import React from 'react';

interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
}

export function Chip({ label, active = false, onPress, color = '#6366f1' }: ChipProps) {
  return (
    <Pressable
      style={[styles.chip, active && { backgroundColor: color, borderColor: color }]}
      onPress={onPress}
    >
      <Text style={[styles.text, active && { color: '#ffffff' }, !active && { color: '#94a3b8' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

interface TabButtonProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

export function TabButton({ label, active, onPress }: TabButtonProps) {
  return (
    <Pressable style={[styles.tab, active && styles.tabActive]} onPress={onPress}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#334155' },
  text: { fontSize: 13, fontWeight: '600' },
  tab: { paddingVertical: 10, borderBottomWidth: 2, borderColor: 'transparent', alignItems: 'center' },
  tabActive: { borderBottomColor: '#6366f1' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#94a3b8' },
  tabTextActive: { color: '#6366f1' },
});

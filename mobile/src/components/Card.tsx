import { View, StyleSheet, Text, Image, Platform } from 'react-native';
import React from 'react';

interface CardProps {
  children: React.ReactNode;
  style?: any;
  elevation?: number;
  padding?: number;
  borderColor?: string;
}

const ELEVATION: Record<number, { shadowColor: string; shadowOffset: { width: number; height: number }; shadowOpacity: number; shadowRadius: number; elevation: number }> = {
  1: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  2: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 6, elevation: 3 },
  3: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 10, elevation: 5 },
};

export function Card({ children, style, elevation = 1, padding = 16, borderColor }: CardProps) {
  return (
    <View
      style={[
        styles.base,
        { padding, borderColor: borderColor || '#334155' },
        elevation > 0 && ELEVATION[elevation],
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
}

export function SectionHeader({ title, subtitle, action, children }: SectionHeaderProps) {
  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.title}>{title}</Text>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {action ?? children}
      {children && <View style={styles.action}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: '#1e293b',
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 17, fontWeight: '700', color: '#f8fafc' },
  subtitle: { fontSize: 13, color: '#94a3b8', marginTop: 2 },
  action: { opacity: 0.7 },
});

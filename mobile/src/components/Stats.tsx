import { View, Text, StyleSheet } from 'react-native';
import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  color?: string;
}

export function StatCard({ label, value, sublabel, color = '#6366f1' }: StatCardProps) {
  return (
    <View style={[styles.card, { borderLeftWidth: 4, borderLeftColor: color }]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color }]}>{value}</Text>
      {sublabel && <Text style={styles.sublabel}>{sublabel}</Text>}
    </View>
  );
}

interface ProgressCircleProps {
  percent: number;
  size?: number;
  color?: string;
  label?: string;
}

export function ProgressCircle({ percent, size = 90, color = '#6366f1', label }: ProgressCircleProps) {
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <View style={[styles.circleWrap, { width: size, height: size }]}>
        <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1f2937"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          style={{ strokeDasharray: String(circumference), strokeDashoffset: String(Math.max(0, offset)) }}
        />
      </svg>
      <View style={styles.labelWrap}>
        <Text style={[styles.labelText, { color }]}>{Math.round(percent)}%</Text>
        {label && <Text style={styles.labelCaption}>{label}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#1e293b', borderRadius: 16, padding: 14, alignItems: 'center' },
  label: { fontSize: 12, color: '#94a3b8', marginBottom: 4 },
  value: { fontSize: 24, fontWeight: '800', color: '#f8fafc' },
  sublabel: { fontSize: 11, color: '#64748b', marginTop: 2 },
  circleWrap: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
  svg: { transform: [{ rotate: '-90' }] },
  labelWrap: { position: 'absolute', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  labelText: { fontSize: 18, fontWeight: '800', color: '#f8fafc' },
  labelCaption: { fontSize: 11, color: '#64748b', marginTop: 4 },
});

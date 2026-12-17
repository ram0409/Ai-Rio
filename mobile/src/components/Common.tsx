import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import React from 'react';
interface SkeletonProps {
  width?: number | string;
  height?: number;
  count?: number;
}

export function Skeleton({ width = '100%', height = 14, count = 1 }: SkeletonProps) {  return (
    <View style={styles.wrapper}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.item, { width: typeof width === 'number' ? width : '100%', height }]} />
      ))}
    </View>
  );
}

interface LoadingProps {
  text?: string;
  centered?: boolean;
}

export function Loading({ text = 'Loading…', centered = true }: LoadingProps) {
  return (
    <View style={[styles.container, centered && styles.centered]}>
      <ActivityIndicator size="large" color="#6366f1" />
      {text && <Text style={styles.text}>{text}</Text>}
    </View>
  );
}

interface EmptyStateProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({ title, subtitle, icon, action }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      {icon && <View style={styles.iconWrap}>{icon}</View>}
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      {action && <View style={styles.action}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 8 },
  item: { backgroundColor: '#1f2937', borderRadius: 6, marginBottom: 8 },
  container: { gap: 10, alignItems: 'center', justifyContent: 'center', padding: 24 },
  centered: { flex: 1 },
  text: { color: '#94a3b8', fontSize: 14, fontWeight: '500' },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 40, gap: 10 },
  iconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#1f2937', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700', color: '#f8fafc' },
  subtitle: { fontSize: 14, color: '#94a3b8', textAlign: 'center', paddingHorizontal: 20 },
  action: { marginTop: 12 },
});

interface LoadProps<T = any> {
  query: { data: any; isLoading: boolean; error: unknown };
  children: (data: any) => React.ReactNode;
}

export function Load<T>({ query, children }: LoadProps<T>) {
  if (query.isLoading) return <Loading />;
  if (query.error) return <EmptyState title="Error" subtitle={String(query.error)} />;
  if (!query.data) return <EmptyState title="No data" subtitle="Try again later." />;
  return <>{children(query.data)}</>;
}


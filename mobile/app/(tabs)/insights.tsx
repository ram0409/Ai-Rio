import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card, SectionHeader, StatCard } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { formatDuration } from '@/utils';
import { SCREEN } from '@/constants';

export default function InsightsScreen() {
  const router = useRouter();
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <Text style={styles.title}>Wellness insights</Text>
        <Text style={styles.subtitle}>Daily and weekly reports from your data</Text>
      </View>
      <View style={styles.grid}>
        <StatCard label="Daily report" value="Available" color="#a855f7" />
        <StatCard label="Weekly report" value="Available" color="#6366f1" />
        <StatCard label="AI recommendations" value="0" color="#22d3ee" />
      </View>
      <SectionHeader title="Reports">
        <View style={styles.list}>
          <TouchableOpacity style={styles.item} onPress={() => {}}>
            <View style={styles.itemInfo}>
              <Text style={styles.itemTitle}>Daily wellness report</Text>
              <Text style={styles.itemSub}>Today’s score, water, screen time, sleep</Text>
            </View>
            <Text style={styles.itemArrow}>→</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.item} onPress={() => {}}>
            <View style={styles.itemInfo}>
              <Text style={styles.itemTitle}>Weekly wellness report</Text>
              <Text style={styles.itemSub}>7-day trends and habit compliance</Text>
            </View>
            <Text style={styles.itemArrow}>→</Text>
          </TouchableOpacity>
        </View>
      </SectionHeader>
      <SectionHeader title="AI suggestions">
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No insights yet</Text>
          <Text style={styles.emptySub}>Log some activity to generate AI recommendations.</Text>
        </View>
      </SectionHeader>
      <BottomNav active={SCREEN.INSIGHTS} onPress={(s) => { if (s === SCREEN.ASSISTANT) router.push('/(tabs)/assistant'); else if (s === SCREEN.HEALTH) router.push('/(tabs)/health'); else if (s === SCREEN.PROFILE) router.push('/(tabs)/profile'); else router.replace('/(tabs)'); }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16, paddingBottom: 110 },
  header: { marginBottom: 20 },
  title: { fontSize: 26, fontWeight: '800', color: '#f8fafc' },
  subtitle: { fontSize: 15, color: '#94a3b8', marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  list: { gap: 10 },
  item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  itemInfo: { flex: 1 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#f8fafc' },
  itemSub: { fontSize: 13, color: '#94a3b8' },
  itemArrow: { color: '#6366f1', fontWeight: '700' },
  empty: { alignItems: 'center', padding: 40 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#f8fafc', marginTop: 10 },
  emptySub: { fontSize: 14, color: '#94a3b8', textAlign: 'center', paddingHorizontal: 20 },
});



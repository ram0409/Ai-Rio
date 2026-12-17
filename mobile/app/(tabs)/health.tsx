import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card, SectionHeader, StatCard } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { formatDuration, formatMl } from '@/utils';
import { SCREEN } from '@/constants';

export default function HealthScreen() {
  const router = useRouter();
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <Text style={styles.title}>Health</Text>
        <Text style={styles.subtitle}>Track your daily wellness activities</Text>
      </View>
      <View style={styles.grid}>
        <StatCard label="Water" value="0 ml" color="#22d3ee" />
        <StatCard label="Activity" value="0 min" color="#6366f1" />
        <StatCard label="Sleep" value="0h" color="#22c55e" />
      </View>
      <SectionHeader title="Quick log">
        <View style={styles.row}>
          <TouchableOpacity style={[styles.tile, { borderColor: '#22d3ee' }]} onPress={() => router.push('/water')}>
            <Text style={styles.tileLabel}>💧</Text>
            <Text style={styles.tileValue}>Water</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tile, { borderColor: '#6366f1' }]} onPress={() => router.push('/activity')}>
            <Text style={styles.tileLabel}>🏃</Text>
            <Text style={styles.tileValue}>Activity</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tile, { borderColor: '#22c55e' }]} onPress={() => router.push('/sleep')}>
            <Text style={styles.tileLabel}>🌙</Text>
            <Text style={styles.tileValue}>Sleep</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tile, { borderColor: '#f59e0b' }]} onPress={() => router.push('/meals')}>
            <Text style={styles.tileLabel}>🍱</Text>
            <Text style={styles.tileValue}>Meals</Text>
          </TouchableOpacity>
        </View>
      </SectionHeader>
      <SectionHeader title="Modules">
        <View style={styles.list}>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/water')}>
            <Text style={styles.itemTitle}>Water tracker</Text>
            <Text style={styles.itemSub}>Daily intake & progress</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/screen-time')}>
            <Text style={styles.itemTitle}>Screen time</Text>
            <Text style={styles.itemSub}>Device usage monitoring</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/eye-care')}>
            <Text style={styles.itemTitle}>Eye care</Text>
            <Text style={styles.itemSub}>20-20-20 breaks</Text>
          </TouchableOpacity>
        </View>
      </SectionHeader>
      <BottomNav active={SCREEN.HEALTH} onPress={(s) => { if (s === SCREEN.ASSISTANT) router.push('/(tabs)/assistant'); else if (s === SCREEN.INSIGHTS) router.push('/(tabs)/insights'); else if (s === SCREEN.PROFILE) router.push('/(tabs)/profile'); else router.replace('/(tabs)'); }} />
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
  row: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  tile: { flex: 1, paddingVertical: 22, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 8 },
  tileLabel: { fontSize: 24 },
  tileValue: { fontSize: 13, fontWeight: '700', color: '#f8fafc' },
  list: { gap: 10 },
  item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#f8fafc' },
  itemSub: { fontSize: 13, color: '#94a3b8' },
});



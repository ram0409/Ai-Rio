import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, StatCard, EmptyState, Button } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { formatDuration } from '@/utils';
import { SCREEN } from '@/constants';

export default function ScreenTimeScreen() {
  const router = useRouter();
  const query = useQueryHelpers.useScreenToday();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Screen time</Text>
      </View>
      <Load query={query}>
        {(data: any) => (
          <View style={styles.grid}>
            <StatCard label="Total today" value={formatDuration(data.totalSeconds)} color="#6366f1" />
            <StatCard label="Active" value={formatDuration(data.activeSeconds)} color="#22d3ee" />
            <StatCard label="Idle" value={formatDuration(data.idleSeconds)} color="#94a3b8" />
            <StatCard label="Breaks" value={data.breakCount} color="#a855f7" />
            <SectionHeader title="Tracking status">
              <View style={styles.statusRow}>
                <View style={[styles.statusItem, data.trackingConsent && styles.statusActive]}>
                  <Text style={styles.statusLabel}>Screen monitoring</Text>
                  <Text style={styles.statusValue}>{data.trackingConsent ? 'On' : 'Off'}</Text>
                </View>
                <View style={[styles.statusItem, data.appTrackingConsent && styles.statusActive]}>
                  <Text style={styles.statusLabel}>App tracking</Text>
                  <Text style={styles.statusValue}>{data.appTrackingConsent ? 'On' : 'Off'}</Text>
                </View>
                <View style={styles.statusItem}>
                  <Text style={styles.statusLabel}>Desktop</Text>
                  <Text style={styles.statusValue}>{data.desktopConnected ? 'Connected' : 'Disconnected'}</Text>
                </View>
              </View>
            </SectionHeader>
            <SectionHeader title="Usage by app">
              <EmptyState title="No app usage yet" subtitle="Connect the desktop app to see app-level data." />
            </SectionHeader>
          </View>
        )}
      </Load>
      <BottomNav active={SCREEN.HEALTH} onPress={() => {}} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16, paddingBottom: 110 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  back: { fontSize: 22, color: '#6366f1' },
  title: { flex: 1, fontSize: 22, fontWeight: '800', color: '#f8fafc' },
  grid: { gap: 14 },
  statusRow: { flexDirection: 'row', gap: 10 },
  statusItem: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  statusActive: { backgroundColor: '#1e293b', borderColor: '#22c55e' },
  statusLabel: { fontSize: 12, color: '#94a3b8' },
  statusValue: { fontSize: 14, fontWeight: '700', color: '#f8fafc' },
});



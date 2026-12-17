import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, StatCard, EmptyState } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { formatDuration } from '@/utils';
import { SCREEN } from '@/constants';

export default function ActivityScreen() {
  const router = useRouter();
  const query = useQueryHelpers.useActivityToday();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Activity</Text>
      </View>
      <Load query={query}>
        {(data: any) => (
          <View style={styles.grid}>
            <StatCard label="Sitting" value={data.sittingSeconds === null ? '–' : formatDuration(data.sittingSeconds)} color="#6366f1" />
            <StatCard label="Breaks" value={data.breaks} color="#22d3ee" />
            <StatCard label="Walking" value={`${data.walkMinutes} min`} color="#22c55e" />
            <StatCard label="Steps" value={data.steps?.toLocaleString() ?? '0'} color="#a855f7" />
            <SectionHeader title="Log activity">
              <View style={styles.row}>
                <TouchableOpacity style={[styles.tile, { borderColor: '#6366f1' }]} onPress={() => {}}>
                  <Text style={styles.tileLabel}>🧘</Text>
                  <Text style={styles.tileValue}>Stretch</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tile, { borderColor: '#22c55e' }]} onPress={() => {}}>
                  <Text style={styles.tileLabel}>🚶</Text>
                  <Text style={styles.tileValue}>Walk</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tile, { borderColor: '#a855f7' }]} onPress={() => {}}>
                  <Text style={styles.tileLabel}>🪑</Text>
                  <Text style={styles.tileValue}>Stand</Text>
                </TouchableOpacity>
              </View>
            </SectionHeader>
            <SectionHeader title="History">
              <EmptyState title="No activity logged" subtitle="Log your first stretch or walk." />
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
  row: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, paddingVertical: 22, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 8 },
  tileLabel: { fontSize: 24 },
  tileValue: { fontSize: 13, fontWeight: '700', color: '#f8fafc' },
});



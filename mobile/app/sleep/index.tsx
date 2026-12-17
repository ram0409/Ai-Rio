import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, StatCard, EmptyState } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { sleepTime } from '@/utils';
import { SCREEN } from '@/constants';

export default function SleepScreen() {
  const router = useRouter();
  const query = useQueryHelpers.useSleepToday();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Sleep</Text>
      </View>
      <Load query={query}>
        {(data) => {
          const total = (data.logs || []).reduce((n: number, l: any) => n + (l.durationMinutes || 0), 0);
          return (
            <View style={styles.grid}>
              <StatCard label="Last night" value={sleepTime(total)} color="#22c55e" />
              <StatCard label="Target" value={`${data.targetHours || 8}h`} color="#a855f7" />
              <StatCard label="Nights" value={data.logs.length} color="#6366f1" />
              <SectionHeader title="Log sleep">
                <View style={styles.row}>
                  <TouchableOpacity style={[styles.tile, { borderColor: '#22c55e' }]} onPress={() => {}}>
                    <Text style={styles.tileLabel}>🌙</Text>
                    <Text style={styles.tileValue}>Bedtime</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.tile, { borderColor: '#6366f1' }]} onPress={() => {}}>
                    <Text style={styles.tileLabel}>☀️</Text>
                    <Text style={styles.tileValue}>Wake time</Text>
                  </TouchableOpacity>
                </View>
              </SectionHeader>
              <SectionHeader title="History">
                <EmptyState title="No sleep logged" subtitle="Record your first night." />
              </SectionHeader>
            </View>
          );
        }}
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



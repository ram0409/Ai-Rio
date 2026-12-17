import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers, eyeCareService } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, Button, Toggle, EmptyState } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { SCREEN } from '@/constants';

export default function EyeCareScreen() {
  const router = useRouter();
  const [duration, setDuration] = useState(20);
  const query = useQueryHelpers.useEyeSettings();

  const takeBreak = async () => {
    try {
      await eyeCareService.break({ status: 'completed', durationSeconds: duration });
    } catch (e) {}
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Eye care</Text>
      </View>
      <Load query={query}>
        {(data: any) => (
          <View style={styles.grid}>
            <View style={styles.countdownCard}>
              <Text style={styles.countdownLabel}>20-20-20 rule</Text>
              <Text style={styles.countdownValue}>20s</Text>
              <Text style={styles.countdownSub}>Look 20 feet away every 20 min</Text>
              <Button title="Start break" onPress={takeBreak} fullWidth variant="primary" style={styles.startBtn} />
            </View>
            <SectionHeader title="Settings">
              <Toggle label="Eye breaks enabled" value={data.enabled} onValueChange={() => {}} subtitle="Remind during work hours" />
              <View style={styles.intervalRow}>
                <Text style={styles.intervalLabel}>Interval (min)</Text>
                <Text style={styles.intervalValue}>{data.intervalMinutes}</Text>
              </View>
              <Toggle label="Blink reminders" value={data.blinkReminder} onValueChange={() => {}} />
            </SectionHeader>
            <SectionHeader title="History">
              <EmptyState title="No breaks recorded" subtitle="Complete a 20-second break to log it." />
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
  countdownCard: { backgroundColor: '#1e293b', borderRadius: 22, padding: 20, borderWidth: 1, borderColor: '#334155', alignItems: 'center' },
  countdownLabel: { fontSize: 13, color: '#94a3b8', marginBottom: 6 },
  countdownValue: { fontSize: 48, fontWeight: '800', color: '#22d3ee' },
  countdownSub: { fontSize: 13, color: '#64748b', marginBottom: 16 },
  startBtn: { marginTop: 8 },
  intervalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  intervalLabel: { fontSize: 14, color: '#cbd5e1' },
  intervalValue: { fontSize: 14, fontWeight: '700', color: '#6366f1' },
});



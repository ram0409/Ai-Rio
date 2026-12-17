import { View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar } from 'react-native';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, StatCard, ProgressCircle, EmptyState, Button, Chip } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { Orb } from '@/components/Orb';
import { greeting, formatDuration, formatMl, formatPercent } from '@/utils';
import { SCREEN } from '@/constants';

export default function HomeScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<string>(SCREEN.HOME);
  const query = useQueryHelpers.useDashboard();

  const goTo = (screen: string) => {
    setActiveTab(screen);
    if (screen === SCREEN.ASSISTANT) router.push('/(tabs)/assistant');
    else if (screen === SCREEN.HEALTH) router.push('/(tabs)/health');
    else if (screen === SCREEN.INSIGHTS) router.push('/(tabs)/insights');
    else if (screen === SCREEN.PROFILE) router.push('/(tabs)/profile');
    else router.replace('/(tabs)');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <Text style={styles.greeting}>{greeting()},</Text>
        <Text style={styles.welcome}>Wellness companion</Text>
        <TouchableOpacity style={styles.notif}><Text>🔔</Text></TouchableOpacity>
      </View>
      <Load query={query}>
        {(data: any) => {
          const { today } = data;
          const waterPct = formatPercent(today.waterMl, today.waterTargetMl);
          return (<>
            <View style={styles.grid}>
              <StatCard label="Wellness score" value={today.score ?? '–'} color="#a855f7" />
              <StatCard label="Water today" value={formatMl(today.waterMl)} color="#22d3ee" sublabel={`of ${today.waterTargetMl} ml`} />
              <StatCard label="Screen time" value={formatDuration(today.screenSeconds)} color="#6366f1" />
              <StatCard label="Sleep" value={today.sleepMinutes === null ? '–' : `${today.sleepMinutes}m`} color="#22c55e" />
            </View>
            <SectionHeader title="Quick actions">
              <View style={styles.actions}>
                <TouchableOpacity style={[styles.actionChip, { backgroundColor: '#1e293b' }]} onPress={() => router.push('/water')}>
                  <Text style={styles.actionLabel}>+ Water</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionChip, { backgroundColor: '#1e293b' }]} onPress={() => goTo(SCREEN.ASSISTANT)}>
                  <Text style={styles.actionLabel}>Talk AI</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionChip, { backgroundColor: '#1e293b' }]} onPress={() => router.push('/eye-care')}>
                  <Text style={styles.actionLabel}>Eye break</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionChip, { backgroundColor: '#1e293b' }]} onPress={() => router.push('/meals')}>
                  <Text style={styles.actionLabel}>Log meal</Text>
                </TouchableOpacity>
              </View>
            </SectionHeader>
            <View style={styles.waterCard}>
              <ProgressCircle percent={waterPct} size={110} color="#22d3ee" label="Water intake" />
              <View style={styles.waterBtns}>
                {[100, 200, 250, 500].map((ml) => (
                  <TouchableOpacity key={ml} style={styles.waterBtn} onPress={() => {}}>
                    <Text style={styles.waterBtnText}>{ml}ml</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <SectionHeader title="Upcoming reminders">
              {data.upcoming.length === 0 ? (
                <EmptyState title="No reminders scheduled" subtitle="Set up reminders in Settings." />
              ) : (
                <View style={styles.reminderList}>
                  {data.upcoming.map((r: any) => (
                    <TouchableOpacity key={r.id} style={styles.reminderItem} onPress={() => router.push('/reminders')}>
                      <View style={styles.reminderInfo}>
                        <Text style={styles.reminderTitle}>{r.title}</Text>
                        <Text style={styles.reminderTime}>{r.message}</Text>
                      </View>
                      <Text style={styles.reminderAt}>{new Date(r.nextTriggerAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </SectionHeader>
          </>);
        }}
      </Load>
      <BottomNav active={activeTab} onPress={goTo} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16, paddingBottom: 110 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  greeting: { fontSize: 17, color: '#cbd5e1' },
  welcome: { fontSize: 24, fontWeight: '800', color: '#f8fafc' },
  notif: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  actions: { gap: 10, marginBottom: 16 },
  actionChip: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#334155' },
  actionLabel: { fontSize: 13, fontWeight: '700', color: '#f8fafc' },
  waterCard: { backgroundColor: '#1e293b', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#334155', alignItems: 'center', marginBottom: 16 },
  waterBtns: { flexDirection: 'row', gap: 8, marginTop: 14 },
  waterBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#22d3ee' },
  waterBtnText: { color: '#22d3ee', fontWeight: '700', fontSize: 13 },
  reminderList: { gap: 10 },
  reminderItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  reminderInfo: { flex: 1 },
  reminderTitle: { fontSize: 14, fontWeight: '700', color: '#f8fafc' },
  reminderTime: { fontSize: 13, color: '#94a3b8' },
  reminderAt: { fontSize: 13, fontWeight: '600', color: '#6366f1' },
});


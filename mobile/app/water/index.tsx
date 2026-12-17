import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers, waterService } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, StatCard, ProgressCircle, Button, EmptyState } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { formatMl, formatPercent } from '@/utils';
import { SCREEN } from '@/constants';
import { QUICK_WATER } from '@/constants';

export default function WaterScreen() {
  const router = useRouter();
  const [amount, setAmount] = useState(250);
  const query = useQueryHelpers.useWaterToday();

  const addWater = async (ml: number) => {
    try {
      await waterService.log(ml);
      // refetch handled by query invalidation in a fuller impl
    } catch (e) { /* handled by ui */ }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Water tracker</Text>
      </View>
      <Load query={query}>
        {(data: any) => {
          const pct = formatPercent(data.totalMl, data.targetMl);
          return (<>
            <View style={styles.grid}>
              <View style={styles.waterCard}>
                <ProgressCircle percent={pct} size={150} color="#22d3ee" label="Daily target" />
                <View style={styles.totals}>
                  <Text style={styles.totalsLabel}>Today</Text>
                  <Text style={styles.totalsValue}>{data.totalMl} ml</Text>
                </View>
                <Text style={styles.remaining}>{data.remainingMl} ml remaining</Text>
              </View>
              <View style={styles.actions}>
                {QUICK_WATER.map((ml) => (
                  <TouchableOpacity key={ml} style={[styles.quickBtn, ml === amount && styles.quickBtnActive]} onPress={() => setAmount(ml)}>
                    <Text style={styles.quickBtnText}>{ml}ml</Text>
                  </TouchableOpacity>
                ))}
                <View style={styles.custom}>
                  <Text style={styles.customLabel}>Custom (ml)</Text>
                  <TextInputBox value={amount} onChangeText={(v) => setAmount(Number(v) || 0)} />
                </View>
                <Button title="Add water" onPress={() => addWater(amount)} fullWidth variant="primary" />
              </View>
            </View>
            <SectionHeader title="History">
              <EmptyState title="No water logs yet" subtitle="Start tracking your intake." />
            </SectionHeader>
          </>);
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
  waterCard: { backgroundColor: '#1e293b', borderRadius: 22, padding: 18, borderWidth: 1, borderColor: '#334155', alignItems: 'center' },
  totals: { marginTop: 10 },
  totalsLabel: { fontSize: 13, color: '#94a3b8' },
  totalsValue: { fontSize: 32, fontWeight: '800', color: '#22d3ee' },
  remaining: { fontSize: 14, color: '#64748b', marginTop: 4 },
  actions: { gap: 10 },
  quickBtn: { width: 64, height: 64, borderRadius: 16, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155' },
  quickBtnActive: { backgroundColor: '#22d3ee', borderColor: '#22d3ee' },
  quickBtnText: { fontSize: 14, fontWeight: '700', color: '#f8fafc' },
  custom: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 },
  customLabel: { fontSize: 13, color: '#94a3b8' },
});

function TextInputBox({ value, onChangeText }: { value: number; onChangeText: (v: string) => void }) {
  return (
    <View style={{ borderWidth: 1, borderColor: '#334155', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#0f172a', width: 90 }}>
      <Text style={{ color: '#f8fafc', fontSize: 15 }}>{value}</Text>
    </View>
  );
}



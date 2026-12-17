import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, EmptyState } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { SCREEN } from '@/constants';

export default function RemindersScreen() {
  const router = useRouter();
  const query = useQueryHelpers.useReminders();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Reminders</Text>
      </View>
      <Load query={query}>
        {(data) => (
          <View style={styles.grid}>
            <SectionHeader title="All reminders">
              {data.length === 0 ? (
                <EmptyState title="No reminders" subtitle="Create your first reminder." />
              ) : (
                <View style={styles.list}>
                  {data.map((r: any) => (
                    <TouchableOpacity key={r.id} style={styles.item} onPress={() => {}}>
                      <View style={styles.itemLeft}>
                        <Text style={styles.itemIcon}>🔔</Text>
                        <View>
                          <Text style={styles.itemTitle}>{r.title}</Text>
                          <Text style={styles.itemSub}>{r.message}</Text>
                        </View>
                      </View>
                      <View style={[styles.toggle, r.enabled && styles.toggleActive]}>
                        <Text style={styles.toggleText}>{r.enabled ? 'On' : 'Off'}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </SectionHeader>
            <SectionHeader title="History">
              <EmptyState title="No reminder activity" subtitle="Reminders you complete appear here." />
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
  list: { gap: 10 },
  item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  itemLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemIcon: { fontSize: 24 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#f8fafc' },
  itemSub: { fontSize: 13, color: '#94a3b8' },
  toggle: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#334155' },
  toggleActive: { backgroundColor: '#1e293b', borderColor: '#22c55e' },
  toggleText: { fontSize: 12, fontWeight: '700', color: '#f8fafc' },
});



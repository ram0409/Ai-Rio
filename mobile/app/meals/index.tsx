import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, EmptyState } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { SCREEN } from '@/constants';

export default function MealsScreen() {
  const router = useRouter();
  const query = useQueryHelpers.useMealsToday();

  const MEALS = [
    { id: 'breakfast', label: 'Breakfast', icon: '🍳', time: '08:00' },
    { id: 'lunch', label: 'Lunch', icon: '🥗', time: '13:00' },
    { id: 'dinner', label: 'Dinner', icon: '🍲', time: '20:00' },
    { id: 'snack', label: 'Snack', icon: '🍎', time: '16:00' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Meals</Text>
      </View>
      <Load query={query}>
        {(data: any) => (
          <View style={styles.grid}>
            <SectionHeader title="Today's schedule">
              <View style={styles.list}>
                {MEALS.map((m) => (
                  <TouchableOpacity key={m.id} style={styles.item} onPress={() => {}}>
                    <View style={styles.itemLeft}>
                      <Text style={styles.itemIcon}>{m.icon}</Text>
                      <View>
                        <Text style={styles.itemTitle}>{m.label}</Text>
                        <Text style={styles.itemTime}>{m.time}</Text>
                      </View>
                    </View>
                    <Text style={styles.itemStatus}>Pending</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </SectionHeader>
            <SectionHeader title="History">
              <EmptyState title="No meals logged" subtitle="Log your first meal." />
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
  itemTime: { fontSize: 13, color: '#94a3b8' },
  itemStatus: { fontSize: 13, fontWeight: '600', color: '#f59e0b' },
});



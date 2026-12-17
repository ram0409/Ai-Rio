import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import React from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card, SectionHeader, StatCard } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { SCREEN } from '@/constants';

export default function ProfileScreen() {
  const router = useRouter();
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <View style={styles.profileRow}>
          <View style={styles.avatar}><Text>👤</Text></View>
          <View>
            <Text style={styles.name}>User</Text>
            <Text style={styles.email}>you@example.com</Text>
          </View>
        </View>
        <Text style={styles.settings}>Settings</Text>
      </View>
      <SectionHeader title="Account">
        <View style={styles.list}>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/settings')}>
            <Text style={styles.itemTitle}>Personal profile</Text>
            <Text style={styles.itemSub}>Name, occupation, language</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/settings')}>
            <Text style={styles.itemTitle}>Voice & AI</Text>
            <Text style={styles.itemSub}>Model, language, speech</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/settings')}>
            <Text style={styles.itemTitle}>Notifications</Text>
            <Text style={styles.itemSub}>Reminders, quiet hours</Text>
          </TouchableOpacity>
        </View>
      </SectionHeader>
      <SectionHeader title="Privacy & data">
        <View style={styles.list}>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/settings')}>
            <Text style={styles.itemTitle}>Desktop permissions</Text>
            <Text style={styles.itemSub}>Screen time, microphone</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/settings')}>
            <Text style={styles.itemTitle}>Data export</Text>
            <Text style={styles.itemSub}>Download your data</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.item} onPress={() => router.push('/settings')}>
            <Text style={styles.itemTitle}>Delete account</Text>
            <Text style={styles.itemSub}>Permanently remove data</Text>
          </TouchableOpacity>
        </View>
      </SectionHeader>
      <TouchableOpacity style={styles.logout} onPress={() => {}}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
      <BottomNav active={SCREEN.PROFILE} onPress={(s) => { if (s === SCREEN.ASSISTANT) router.push('/(tabs)/assistant'); else if (s === SCREEN.HEALTH) router.push('/(tabs)/health'); else if (s === SCREEN.INSIGHTS) router.push('/(tabs)/insights'); else router.replace('/(tabs)'); }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16, paddingBottom: 110 },
  header: { marginBottom: 20 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155' },
  name: { fontSize: 18, fontWeight: '700', color: '#f8fafc' },
  email: { fontSize: 13, color: '#94a3b8' },
  settings: { fontSize: 14, fontWeight: '600', color: '#64748b', marginTop: 10 },
  list: { gap: 10 },
  item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#f8fafc' },
  itemSub: { fontSize: 13, color: '#94a3b8' },
  logout: { marginTop: 30, padding: 14, borderRadius: 14, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155', alignItems: 'center' },
  logoutText: { fontSize: 15, fontWeight: '700', color: '#ef4444' },
});



import { View, Text, ScrollView, StyleSheet, StatusBar, TouchableOpacity, Switch } from 'react-native';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { useQueryHelpers } from '@/services/services';
import { Load } from '@/components/Common';
import { Card, SectionHeader, Toggle, Button } from '@/components';
import { BottomNav } from '@/components/BottomNav';
import { LANGUAGES } from '@/constants';
import { SCREEN } from '@/constants';

export default function SettingsScreen() {
  const router = useRouter();
  const [lang, setLang] = useState('en');
  const [muted, setMuted] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [theme, setTheme] = useState('dark');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
      </View>
      <SectionHeader title="Language & voice">
        <View style={styles.row}>
          <Text style={styles.label}>Assistant language</Text>
          <View style={styles.select}>
            <Text style={styles.selectValue}>{LANGUAGES.find((l) => l.code === lang)?.label}</Text>
            <Text style={styles.selectArrow}>▾</Text>
          </View>
        </View>
        <Toggle label="Mute spoken replies" value={muted} onValueChange={setMuted} />
        <Toggle label="Speak typed replies" value={autoSpeak} onValueChange={setAutoSpeak} />
      </SectionHeader>
      <SectionHeader title="AI model">
        <View style={styles.row}>
          <Text style={styles.label}>Provider</Text>
          <Text style={styles.value}>Groq (cloud)</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Model</Text>
          <Text style={styles.value}>qwen/qwen3.8-27b</Text>
        </View>
      </SectionHeader>
      <SectionHeader title="Appearance">
        <View style={styles.row}>
          <Text style={styles.label}>Theme</Text>
          <Switch value={theme === 'dark'} onValueChange={(v) => setTheme(v ? 'dark' : 'light')} />
        </View>
      </SectionHeader>
      <SectionHeader title="Notifications">
        <Toggle label="Browser notifications" value={true} onValueChange={() => {}} />
        <Toggle label="Quiet hours" value={false} onValueChange={() => {}} />
      </SectionHeader>
      <SectionHeader title="Privacy & data">
        <TouchableOpacity style={styles.row} onPress={() => {}}>
          <Text style={styles.label}>Desktop permissions</Text>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.row} onPress={() => {}}>
          <Text style={styles.label}>Data export</Text>
          <Text style={styles.arrow}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.row} onPress={() => {}}>
          <Text style={styles.label}>Delete account</Text>
          <Text style={styles.arrowDanger}>›</Text>
        </TouchableOpacity>
      </SectionHeader>
      <Button title="Logout" variant="danger" fullWidth style={styles.logout} />
      <BottomNav active={SCREEN.PROFILE} onPress={() => {}} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16, paddingBottom: 110 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  back: { fontSize: 22, color: '#6366f1' },
  title: { flex: 1, fontSize: 22, fontWeight: '800', color: '#f8fafc' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: '#1f2937' },
  label: { fontSize: 14, color: '#cbd5e1' },
  value: { fontSize: 14, fontWeight: '600', color: '#f8fafc' },
  select: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#334155', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#0f172a' },
  selectValue: { fontSize: 14, color: '#f8fafc' },
  selectArrow: { fontSize: 12, color: '#64748b' },
  arrow: { color: '#6366f1', fontWeight: '700' },
  arrowDanger: { color: '#ef4444', fontWeight: '700' },
  logout: { marginTop: 24 },
});



import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';

const PAGES = [
  {
    title: 'Your Personal AI Health Assistant',
    body: 'Talk to HealthMate in English or Tamil. Get voice reminders, wellness tips, and daily guidance.',
    icon: '🤖',
  },
  {
    title: 'Stay Hydrated Every Day',
    body: 'Track your water intake with smart reminders and hit your daily target effortlessly.',
    icon: '💧',
  },
  {
    title: 'Protect Your Eyes While Working',
    body: '20-20-20 eye break reminders keep your eyes relaxed during long screen sessions.',
    icon: '👁️',
  },
  {
    title: 'Improve Your Work-Life Balance',
    body: 'Log activity, sleep, and meals. See your wellness score and weekly trends.',
    icon: '⚖️',
  },
  {
    title: 'Your AI Wellness Companion',
    body: 'Smart reminders, offline support, and private data — all in one premium app.',
    icon: '🌙',
  },
];

export default function Welcome() {
  const router = useRouter();
  const index = useRef(new Animated.Value(0)).current;
  const [page, setPage] = useState(0);

  useEffect(() => {
    Animated.timing(index, { toValue: page, duration: 300, useNativeDriver: true }).start();
  }, [page]);

  const next = () => {
    if (page < PAGES.length - 1) setPage(page + 1);
    else router.replace('/(onboarding)/profile-setup');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(onboarding)/profile-setup')}>
          <Text style={styles.skip}>Skip</Text>
        </TouchableOpacity>
      </View>
      <Animated.View style={[styles.page, { opacity: index }]}>
        <View style={styles.icon}>{PAGES[page].icon}</View>
        <Text style={styles.title}>{PAGES[page].title}</Text>
        <Text style={styles.body}>{PAGES[page].body}</Text>
      </Animated.View>
      <View style={styles.dots}>
        {PAGES.map((_, i) => (
          <View key={i} style={[styles.dot, i === page && styles.dotActive]} />
        ))}
      </View>
      <View style={styles.footer}>
        {page < PAGES.length - 1 ? (
          <Button title="Next" onPress={next} fullWidth variant="secondary" />
        ) : (
          <Button title="Get Started" onPress={next} fullWidth variant="primary" />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 24, justifyContent: 'space-between' },
  header: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 10 },
  skip: { color: '#94a3b8', fontSize: 14, fontWeight: '600' },
  page: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  icon: { fontSize: 56, marginBottom: 20 },
  title: { fontSize: 24, fontWeight: '800', color: '#f8fafc', textAlign: 'center', marginBottom: 12 },
  body: { fontSize: 15, color: '#94a3b8', textAlign: 'center', paddingHorizontal: 20, lineHeight: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 26 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#334155' },
  dotActive: { backgroundColor: '#6366f1', width: 24, borderRadius: 12 },
  footer: { gap: 10 },
});

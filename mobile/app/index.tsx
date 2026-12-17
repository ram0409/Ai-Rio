import { View, Text, Animated, Easing, StyleSheet, StatusBar, Platform } from 'react-native';
import React, { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/auth';

const DOT_COUNT = 12;

export default function Splash() {
  const router = useRouter();
  const { isAuthenticated, setLoading } = useAuthStore();
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const dots = Array.from({ length: DOT_COUNT }, (_, i) => {
    const r = useRef(new Animated.Value(0)).current;
    return r;
  });

  useEffect(() => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      ...dots.map((d, i) =>
        Animated.timing(d, { toValue: 1, duration: 500, delay: i * 60, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ),
    ]).start(() => {
      setTimeout(() => {
        setLoading(false);
        if (isAuthenticated) router.replace('/(tabs)');
        else router.replace('/auth/login');
      }, 900);
    });
  }, []);

  const dotStyle = (i: number) => ({
    ...styles.dot,
    transform: [{ scale: dots[i] }],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.orb}>
        <Animated.View style={[styles.core, { transform: [{ scale }] }]} />
        {dots.map((_, i) => (
          <Animated.View key={i} style={dotStyle(i)} />
        ))}
      </View>
      <Text style={styles.title}>HealthMate AI</Text>
      <Text style={styles.subtitle}>Your wellness companion</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', padding: 32 },
  orb: { position: 'relative', width: 120, height: 120 },
  core: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#6366f1', alignSelf: 'center', shadowColor: '#6366f1', shadowRadius: 24, shadowOpacity: 0.5, elevation: 12 },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: '#22d3ee', transform: [{ scale: 0 }] },
  title: { marginTop: 28, fontSize: 26, fontWeight: '800', color: '#f8fafc', letterSpacing: -0.5 },
  subtitle: { marginTop: 6, fontSize: 14, color: '#94a3b8' },
});


import { View, Animated, Easing, StyleSheet } from 'react-native';
import React, { useEffect, useRef } from 'react';

interface OrbProps {
  size?: number;
  state?: 'idle' | 'listening' | 'thinking' | 'speaking';
  color?: string;
}

const STATE_COLORS: Record<string, string> = {
  idle: '#6366f1',
  listening: '#22d3ee',
  thinking: '#a855f7',
  speaking: '#22c55e',
};

export function Orb({ size = 140, state = 'idle', color }: OrbProps) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.linear), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.linear), useNativeDriver: true }),
      ]),
    ).start();
    return () => pulse.stopAnimation();
  }, []);

  const baseColor = color || STATE_COLORS[state] || STATE_COLORS.idle;
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.orb,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: baseColor,
            transform: [{ scale }],
            shadowColor: baseColor,
            shadowRadius: 24,
            shadowOpacity: 0.45,
            elevation: 10,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ring,
          {
            width: size * 1.3,
            height: size * 1.3,
            borderRadius: (size * 1.3) / 2,
            borderWidth: 2,
            borderColor: baseColor,
            opacity: 0.3,
            transform: [{ scale }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  orb: { position: 'absolute' },
  ring: { position: 'absolute', top: '50%', left: '50%', transform: [{ translateX: -50 }, { translateY: -50 }] },
});

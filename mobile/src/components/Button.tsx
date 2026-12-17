import { Pressable, Text, TextStyle, ViewStyle, StyleSheet, Platform } from 'react-native';
import React from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
  style?: ViewStyle;
  textStyle?: TextStyle;
  children?: React.ReactNode;
}

const VARIANT_STYLES: Record<Variant, { bg: string; text: string; border?: string }> = {
  primary: { bg: '#6366f1', text: '#ffffff' },
  secondary: { bg: '#3b82f6', text: '#ffffff' },
  ghost: { bg: 'transparent', text: '#6366f1' },
  danger: { bg: '#ef4444', text: '#ffffff' },
  outline: { bg: 'transparent', text: '#f8fafc', border: '#334155' },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  size = 'md',
  style,
  textStyle,
  children,
}: ButtonProps) {
  const v = VARIANT_STYLES[variant];
  const sizes: Record<string, { py: number; px: number; fontSize: number; gap: number }> = {
    sm: { py: 8, px: 12, fontSize: 13, gap: 6 },
    md: { py: 12, px: 18, fontSize: 15, gap: 8 },
    lg: { py: 16, px: 24, fontSize: 17, gap: 10 },
  };
  const s = sizes[size];

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.container,
        { backgroundColor: disabled || loading ? '#334155' : v.bg, width: fullWidth ? '100%' : 'auto' },
        v.border && { borderWidth: 1, borderColor: v.border },
        s,
        style,
      ]}
    >
      {loading ? (
        <Text style={[styles.text, { color: v.text, fontSize: s.fontSize }, textStyle]}>…</Text>
      ) : (
        <>
          {children || (
            <Text style={[styles.text, { color: v.text, fontSize: s.fontSize }, textStyle]}>{title}</Text>
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  text: {
    fontWeight: '600',
    color: '#ffffff',
  },
});

import { View, Text, TextInput, StyleSheet, TouchableOpacity, Platform, Pressable } from 'react-native';
import React from 'react';

interface InputProps {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: string;
  error?: string;
  editable?: boolean;
  autoCapitalize?: string;
  style?: any;
}

export function Input({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, error, editable = true, autoCapitalize, style }: InputProps) {
  return (
    <View style={styles.wrapper}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={[styles.inputWrap, style]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          secureTextEntry={!!secureTextEntry}
          keyboardType={keyboardType as any}
          autoCapitalize={autoCapitalize as any}
          editable={editable}
          style={[styles.input, style]}
        />
        {secureTextEntry && (
          <TouchableOpacity style={styles.eye} onPress={() => {}}>
            <Text>👁️</Text>
          </TouchableOpacity>
        )}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  subtitle?: string;
}

export function Toggle({ label, value, onValueChange, subtitle }: ToggleProps) {
  return (
    <Pressable style={styles.toggleRow} onPress={() => onValueChange(!value)}>
      <View style={styles.toggleContent}>
        <Text style={[styles.toggleLabel, { color: value ? '#f8fafc' : '#94a3b8' }]}>{label}</Text>
        {subtitle && <Text style={styles.toggleSub}>{subtitle}</Text>}
      </View>
      <View style={[styles.track, value && styles.trackActive]}>
        <View style={[styles.thumb, value && styles.thumbActive]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: '#cbd5e1' },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#334155', borderRadius: 12, backgroundColor: '#0f172a' },
  input: { flex: 1, color: '#f8fafc', padding: 12, fontSize: 15 },
  eye: { padding: 10 },
  error: { fontSize: 12, color: '#ef4444', marginTop: 2 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4 },
  toggleContent: { flex: 1 },
  toggleLabel: { fontSize: 15, fontWeight: '600', color: '#f8fafc' },
  toggleSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  track: { width: 44, height: 24, borderRadius: 12, backgroundColor: '#334155', justifyContent: 'center', alignItems: 'center' },
  trackActive: { backgroundColor: '#6366f1' },
  thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#ffffff' },
  thumbActive: { transform: [{ translateX: 20 }] },
});

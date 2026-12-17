import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Input } from '@/components/Form';
import { useAuthStore } from '@/store/auth';
import { authService } from '@/services/services';

export default function Register() {
  const router = useRouter();
  const { setSession, setLoading } = useAuthStore();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleRegister = async () => {
    setError('');
    if (!fullName.trim()) return setError('Full name is required');
    if (password.length < 6) return setError('Password must be at least 6 characters');
    try {
      const { user, tokens } = await authService.register({ fullName, email, password });
      setSession(user, tokens as any);
      router.replace('/(onboarding)');
    } catch (err: any) {
      setError(err?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Create account</Text>
        <Text style={styles.subtitle}>Join HealthMate AI and start your wellness journey</Text>
      </View>
      <View style={styles.form}>
        <Input label="Full name" value={fullName} onChangeText={setFullName} placeholder="Jane Doe" />
        <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
        <Input label="Password" value={password} onChangeText={setPassword} placeholder="••••••••" secureTextEntry />
        <Button title="Create account" onPress={handleRegister} fullWidth variant="primary" />
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <TouchableOpacity onPress={() => router.replace('/auth/login')}>
          <Text style={styles.link}>Sign in</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 24 },
  header: { marginBottom: 32 },
  title: { fontSize: 28, fontWeight: '800', color: '#f8fafc' },
  subtitle: { fontSize: 15, color: '#94a3b8', marginTop: 6 },
  form: { gap: 14 },
  error: { fontSize: 13, color: '#ef4444', marginTop: 10 },
  footer: { marginTop: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  footerText: { fontSize: 14, color: '#94a3b8' },
  link: { fontSize: 14, color: '#6366f1', fontWeight: '700' },
});

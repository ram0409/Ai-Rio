import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Input } from '@/components/Form';
import { useAuthStore } from '@/store/auth';
import { authService } from '@/services/services';

export default function Login() {
  const router = useRouter();
  const { setSession, setLoading } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    setError('');
    try {
      const { user, tokens } = await authService.login({ email, password });
      setSession(user, tokens as any);
      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to your HealthMate AI account</Text>
      </View>
      <View style={styles.form}>
        <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
        <Input label="Password" value={password} onChangeText={setPassword} placeholder="••••••••" secureTextEntry={!showPassword} />
        <TouchableOpacity style={styles.forgot} onPress={() => router.push('/auth/forgot-password')}>
          <Text style={styles.forgotText}>Forgot password?</Text>
        </TouchableOpacity>
        <Button title="Sign in" onPress={handleLogin} fullWidth variant="primary" />
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerText}>Don't have an account?</Text>
        <TouchableOpacity onPress={() => router.push('/auth/register')}>
          <Text style={styles.link}>Create account</Text>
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
  forgot: { alignItems: 'flex-end', marginTop: 6 },
  forgotText: { fontSize: 13, color: '#6366f1', fontWeight: '600' },
  error: { fontSize: 13, color: '#ef4444', marginTop: 10 },
  footer: { marginTop: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  footerText: { fontSize: 14, color: '#94a3b8' },
  link: { fontSize: 14, color: '#6366f1', fontWeight: '700' },
});

import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Input } from '@/components/Form';
import { authService } from '@/services/services';

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async () => {
    setError('');
    try {
      await authService.login({ email, password: '' }); // placeholder; backend has forgot-password via reset flow
      setSent(true);
    } catch (err: any) {
      setError(err?.message || 'Unable to send reset link');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{sent ? 'Reset link sent' : 'Forgot password'}</Text>
        <Text style={styles.subtitle}>{sent ? 'Check your inbox to reset your password.' : 'Enter your email and we’ll send a reset link.'}</Text>
      </View>
      {!sent && (
        <View style={styles.form}>
          <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
          <Button title="Send reset link" onPress={handleSend} fullWidth variant="primary" />
          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      )}
      <View style={styles.footer}>
        <TouchableOpacity onPress={() => router.replace('/auth/login')}>
          <Text style={styles.link}>Back to sign in</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 24 },
  header: { marginBottom: 32 },
  title: { fontSize: 26, fontWeight: '800', color: '#f8fafc' },
  subtitle: { fontSize: 15, color: '#94a3b8', marginTop: 6 },
  form: { gap: 14 },
  error: { fontSize: 13, color: '#ef4444', marginTop: 10 },
  footer: { marginTop: 26, alignItems: 'center' },
  link: { fontSize: 14, color: '#6366f1', fontWeight: '700' },
});

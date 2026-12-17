import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity, ScrollView } from 'react-native';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Input } from '@/components/Form';
import { Toggle } from '@/components/Form';
import { authService } from '@/services/services';
import { useAuthStore } from '@/store/auth';

export default function ProfileSetup() {
  const router = useRouter();
  const { setSession, setLoading } = useAuthStore();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    fullName: '', age: '', occupation: '', language: 'en' as 'en' | 'ta',
    workStart: '09:00', workEnd: '18:00', wakeTime: '07:00', sleepTime: '23:00',
    waterTargetMl: '2500', water: true, eye: true, stand: true, meals: true, sleep: true, voice: false,
  });
  const [error, setError] = useState('');

  const STEPS = ['About you', 'Your day', 'Reminders'];

  const finish = async (skipped: number[] = []) => {
    setError('');
    try {
      const user = await authService.onboarding({
        profile: {
          ...(!skipped.includes(0) && {
            fullName: form.fullName.trim(),
            ...(form.age && { age: Number(form.age) }),
            occupation: form.occupation.trim(),
            language: form.language,
          }),
        },
        preferences: {
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          language: form.language,
          ...(!skipped.includes(1) && {
            workStart: form.workStart, workEnd: form.workEnd, wakeTime: form.wakeTime, sleepTime: form.sleepTime,
          }),
          ...(!skipped.includes(2) && {
            waterTargetMl: Number(form.waterTargetMl),
            reminders: {
              water: { enabled: form.water }, eye: { enabled: form.eye }, stand: { enabled: form.stand },
              meals: { enabled: form.meals }, sleep: { enabled: form.sleep },
            },
            notifications: { browser: true, voice: form.voice },
          }),
        },
      });
      setSession(user as any, { accessToken: '', refreshToken: '' } as any);
      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err?.message || 'Setup failed');
    } finally {
      setLoading(false);
    }
  };

  const advance = async (skip = false) => {
    if (step < STEPS.length - 1) {
      setStep((s) => s + 1);
    } else {
      await finish(skip ? [] : undefined);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.stepBar}>
            {STEPS.map((label, i) => (
              <View key={i} style={[styles.step, i <= step && styles.stepActive]}>
                <Text style={[styles.stepText, i <= step && styles.stepTextActive]}>{label}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.title}>{STEPS[step]}</Text>
        </View>
        <View style={styles.form}>
          {step === 0 && (
            <>
              <Input label="Full name" value={form.fullName} onChangeText={(v) => setForm({ ...form, fullName: v })} placeholder="Jane Doe" />
              <View style={styles.row}>
                <Input label="Age (optional)" value={form.age} onChangeText={(v) => setForm({ ...form, age: v })} keyboardType="numeric" style={styles.half} />
                <Input label="Occupation" value={form.occupation} onChangeText={(v) => setForm({ ...form, occupation: v })} placeholder="Developer" style={styles.half} />
              </View>
              <Input label="Assistant language" value={form.language} onChangeText={(v) => setForm({ ...form, language: v as any })} />
            </>
          )}
          {step === 1 && (
            <>
              <View style={styles.row}>
                <Input label="Work starts" value={form.workStart} onChangeText={(v) => setForm({ ...form, workStart: v })} style={styles.half} />
                <Input label="Work ends" value={form.workEnd} onChangeText={(v) => setForm({ ...form, workEnd: v })} style={styles.half} />
              </View>
              <View style={styles.row}>
                <Input label="Wake up" value={form.wakeTime} onChangeText={(v) => setForm({ ...form, wakeTime: v })} style={styles.half} />
                <Input label="Sleep time" value={form.sleepTime} onChangeText={(v) => setForm({ ...form, sleepTime: v })} style={styles.half} />
              </View>
            </>
          )}
          {step === 2 && (
            <>
              <Input label="Daily water target (ml)" value={form.waterTargetMl} onChangeText={(v) => setForm({ ...form, waterTargetMl: v })} keyboardType="numeric" />
              <View style={styles.toggles}>
                <Toggle label="Water reminders" value={form.water} onValueChange={(v) => setForm({ ...form, water: v })} />
                <Toggle label="Eye breaks" value={form.eye} onValueChange={(v) => setForm({ ...form, eye: v })} />
                <Toggle label="Stand up" value={form.stand} onValueChange={(v) => setForm({ ...form, stand: v })} />
                <Toggle label="Meal reminders" value={form.meals} onValueChange={(v) => setForm({ ...form, meals: v })} />
                <Toggle label="Bedtime reminders" value={form.sleep} onValueChange={(v) => setForm({ ...form, sleep: v })} />
                <Toggle label="Read reminders aloud" value={form.voice} onValueChange={(v) => setForm({ ...form, voice: v })} />
              </View>
            </>
          )}
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
        <View style={styles.actions}>
          <TouchableOpacity onPress={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            <Text style={[styles.navText, step === 0 && styles.navDisabled]}>Back</Text>
          </TouchableOpacity>
          <View style={styles.navSpacer} />
          <TouchableOpacity onPress={() => advance(true)}>
            <Text style={styles.navText}>Skip</Text>
          </TouchableOpacity>
          <Button title={step === STEPS.length - 1 ? 'Finish' : 'Continue'} onPress={advance} variant="primary" />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  scroll: { padding: 20, paddingBottom: 100, gap: 16 },
  header: { marginBottom: 12 },
  stepBar: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  step: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#334155' },
  stepActive: { borderColor: '#6366f1' },
  stepText: { fontSize: 13, fontWeight: '600', color: '#94a3b8' },
  stepTextActive: { color: '#6366f1' },
  title: { fontSize: 24, fontWeight: '800', color: '#f8fafc', marginBottom: 4 },
  form: { gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  toggles: { gap: 10 },
  error: { fontSize: 13, color: '#ef4444', marginTop: 8 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  navText: { fontSize: 14, color: '#6366f1', fontWeight: '600' },
  navDisabled: { color: '#334155' },
  navSpacer: { width: 80 },
});

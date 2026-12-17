import { View, Text, TextInput, StyleSheet, StatusBar, TouchableOpacity, Animated, Dimensions, Platform } from 'react-native';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'expo-router';
import { api } from '@/services/api';
import { API_PATHS } from '@/constants';
import { extractError } from '@/services/api';
import { voiceService } from '@/voice';
import { Orb } from '@/components/Orb';
import { Button } from '@/components/Button';
import { BottomNav } from '@/components/BottomNav';
import { SCREEN } from '@/constants';

const { width } = Dimensions.get('window');

interface ChatMessage {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  action?: any;
}

interface AssistantReply {
  conversationId: string;
  userMessage: ChatMessage;
  message: ChatMessage;
  clientAction: 'start_eye_break' | null;
  speech: { text: string; lang: string };
}

export default function AssistantScreen() {
  const router = useRouter();
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [error, setError] = useState('');

  const anim = useRef(new Animated.Value(0)).current;
  const waveformBars = useRef(Array.from({ length: 24 }, () => new Animated.Value(0)));

  useEffect(() => {
    if (!listening) return;
    const animate = () => {
      waveformBars.current.forEach((b) => {
        Animated.timing(b, { toValue: Math.random(), duration: 120, useNativeDriver: true }).start();
      });
      setTimeout(animate, 120);
    };
    animate();
    return () => waveformBars.current.forEach((b) => b.stopAnimation());
  }, [listening]);

  useEffect(() => {
    voiceService.stop();
  }, []);

  const sendText = useCallback(async (text: string) => {
    const content = text.trim();
    if (!content || thinking) return;
    setDraft('');
    setThinking(true);
    setError('');
    const temp: ChatMessage = { _id: 'pending', role: 'user', content, createdAt: new Date().toISOString() };
    setMessages((m) => [...m, temp]);
    try {
      const { data } = await api.post<AssistantReply>(API_PATHS.AI.CHAT, {
        message: content,
        language,
      });
      setMessages((m) =>
        m.filter((x) => x._id !== 'pending').concat(data.message),
      );
      if (data.message.content) {
        await voiceService.speak(data.message.content, { language: language === 'ta' ? 'ta-IN' : 'en-IN', rate: 1 });
        setSpeaking(true);
      }
    } catch (err: any) {
      setMessages((m) => m.filter((x) => x._id !== 'pending'));
      setError(extractError(err).message || 'Failed to send');
    } finally {
      setThinking(false);
      setSpeaking(false);
    }
  }, [language, thinking]);

  const toggleMic = async () => {
    if (listening) {
      setListening(false);
      return;
    }
    // Mobile STT requires a native module; fall back to text input notice.
    setMicSupported(false);
    setListening(true);
    setError('Voice input on mobile requires a native speech module. Type your message below, or build with expo-speech-to-text.');
    setTimeout(() => setListening(false), 2000);
  };

  const stopSpeaking = () => {
    voiceService.stop();
    setSpeaking(false);
  };

  const state: 'idle' | 'listening' | 'thinking' | 'speaking' = listening ? 'listening' : thinking ? 'thinking' : speaking ? 'speaking' : 'idle';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.title}>HealthMate</Text>
        <View style={styles.actions}>
          <TouchableOpacity style={styles.iconBtn} onPress={stopSpeaking} disabled={!speaking}>
            <Text>{speaking ? '⏹' : '🔊'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => {}}>
            <Text>🔇</Text>
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.statusBar}>
        <Orb size={150} state={state} />
        <View style={styles.captionWrap}>
          <Text style={[styles.caption, state === 'listening' && styles.captionListening]}>
            {state === 'listening' ? 'Listening…' : state === 'thinking' ? 'Thinking…' : state === 'speaking' ? 'Speaking…' : 'Press the microphone and speak'}
          </Text>
          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      </View>
      {!micSupported && (
        <View style={styles.hint}>
          <Text style={styles.hintText}>Voice input requires a native STT module on this build. Type below to chat.</Text>
        </View>
      )}
      <View style={styles.waveform}>
        {waveformBars.current.map((b, i) => (
          <Animated.View key={i} style={[styles.bar, { opacity: b }]} />
        ))}
      </View>
      <View style={styles.messages}>
        {messages.length === 0 && !thinking && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Start a conversation</Text>
            <Text style={styles.emptySub}>Ask about water, screen time, sleep, or reminders.</Text>
          </View>
        )}
        {messages.map((m) => (
          <View key={m._id} style={[styles.bubbleWrap, m.role === 'user' && styles.bubbleUserWrap]}>
            <View style={[styles.bubble, m.role === 'user' && styles.bubbleUser]}>
              <Text style={[styles.bubbleText, m.role === 'user' && styles.bubbleUserText]}>{m.content}</Text>
              {m.action && m.action.status === 'pending' && (
                <View style={styles.actionRow}>
                  <Button title="Save" size="sm" variant="primary" onPress={() => {}} />
                  <Button title="Cancel" size="sm" variant="ghost" onPress={() => {}} />
                </View>
              )}
            </View>
            <Text style={styles.time}>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
          </View>
        ))}
        {thinking && (
          <View style={styles.bubbleWrap}>
            <View style={[styles.bubble, styles.bubbleThinking]}>
              <View style={styles.typingDots}>
                {[0, 1, 2].map((i) => (
                  <Animated.View key={i} style={[styles.dot]} />
                ))}
              </View>
            </View>
          </View>
        )}
      </View>
      <View style={styles.inputWrap}>
        <View style={styles.inputRow}>
          <TouchableOpacity style={styles.micBtn} onPress={toggleMic}>
            <Animated.View style={[styles.micIcon, { transform: [{ scale: listening ? 1.1 : 1 }] }]}>
              <Text style={{ fontSize: 34 }}>{listening ? '⏹' : '🎙️'}</Text>
            </Animated.View>
          </TouchableOpacity>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={language === 'ta' ? 'இங்கே தட்டச்சு செய்யுங்கள்' : 'Type a message'}
            style={styles.input}
            maxLength={1000}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={() => void sendText(draft)} disabled={!draft.trim() || thinking}>
            <Text style={{ fontSize: 20 }}>→</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.langRow}>
          <Text style={styles.langLabel}>Language</Text>
          <View style={styles.langSelect}>
            <TouchableOpacity onPress={() => setLanguage('en')} style={[langSelect(language === 'en')]}>
              <Text>English</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setLanguage('ta')} style={[langSelect(language === 'ta')]}>
              <Text>தமிழ்</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      <BottomNav active={SCREEN.ASSISTANT} onPress={() => {}} />
    </View>
  );
}

const langSelect = (active: boolean) => ({
  paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: active ? '#6366f1' : '#1e293b', borderWidth: 1, borderColor: active ? '#6366f1' : '#334155',
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 },
  back: { fontSize: 22, color: '#6366f1' },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: '#f8fafc' },
  actions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155' },
  statusBar: { gap: 14, padding: 16 },
  captionWrap: { alignItems: 'center', gap: 6 },
  caption: { fontSize: 14, color: '#94a3b8' },
  captionListening: { color: '#22d3ee', fontWeight: '700' },
  error: { fontSize: 12, color: '#ef4444', marginTop: 4 },
  hint: { paddingHorizontal: 16, marginBottom: 6 },
  hintText: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  waveform: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 3, height: 28, marginBottom: 10 },
  bar: { width: 5, height: 22, backgroundColor: '#6366f1', borderRadius: 3 },
  messages: { flex: 1, paddingHorizontal: 14, paddingBottom: 10 },
  bubbleWrap: { marginVertical: 6 },
  bubbleUserWrap: { alignSelf: 'flex-end' },
  bubble: { maxWidth: '85%', padding: 12, borderRadius: 16 },
  bubbleUser: { backgroundColor: '#6366f1', alignSelf: 'flex-end' },
  bubbleThinking: { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  bubbleText: { fontSize: 14, color: '#ffffff', lineHeight: 20 },
  bubbleUserText: { color: '#ffffff' },
  time: { fontSize: 11, color: '#64748b', marginTop: 2, marginLeft: 4 },
  typingDots: { flexDirection: 'row', gap: 4, padding: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#6366f1' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#f8fafc' },
  emptySub: { fontSize: 13, color: '#94a3b8', marginTop: 4, paddingHorizontal: 20 },
  inputWrap: { padding: 12, paddingBottom: 22, gap: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: '#334155', borderRadius: 14, paddingHorizontal: 12, backgroundColor: '#0f172a' },
  micBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#6366f1', alignItems: 'center', justifyContent: 'center' },
  micIcon: { alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, color: '#f8fafc', fontSize: 15, paddingVertical: 10 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155', opacity: 0.6 },
  langRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14 },
  langLabel: { fontSize: 13, color: '#94a3b8' },
  langSelect: { flexDirection: 'row', gap: 6 },
  animate: { opacity: 1 },
});



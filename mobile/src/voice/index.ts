import * as Speech from 'expo-speech';
import * as SecureStore from 'expo-secure-store';

const SPEAKING_KEY = 'hm_isSpeaking';
let isSpeaking = false;

export const voiceService = {
  async speak(text: string, options?: { language?: string; rate?: number; pitch?: number; volume?: number }) {
    isSpeaking = true;
    await SecureStore.setItemAsync(SPEAKING_KEY, '1');
    return Speech.speak(text, {
      language: options?.language,
      rate: options?.rate ?? 1,
      pitch: options?.pitch ?? 1,
      volume: options?.volume ?? 1,
      onStart: () => { isSpeaking = true; },
      onDone: () => { isSpeaking = false; SecureStore.setItemAsync(SPEAKING_KEY, '0'); },
      onError: () => { isSpeaking = false; SecureStore.setItemAsync(SPEAKING_KEY, '0'); },
    });
  },
  stop() {
    Speech.stop();
    isSpeaking = false;
    SecureStore.setItemAsync(SPEAKING_KEY, '0');
  },
  isSpeaking: () => isSpeaking,
  async getAvailableVoices() {
    try {
      return Speech.getAvailableVoicesAsync();
    } catch {
      return [];
    }
  },
};

export default voiceService;

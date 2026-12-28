/** Browser speech recognition and the desktop bridge exposed by the Electron preload script. */
export {};

declare global {
  interface SpeechRecognitionResultLike {
    readonly isFinal: boolean;
    readonly [index: number]: { transcript: string };
  }
  interface SpeechRecognitionInstance {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechRecognitionResultLike> }) => void) | null;
    onerror: ((event: { error: string }) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
  }

  interface DesktopStatus {
    connected: boolean;
    monitoring: boolean;
    appTracking: boolean;
    platform: string;
    startAtLogin: boolean;
  }

  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    healthmate?: {
      status(): Promise<DesktopStatus>;
      connect(token: string): Promise<DesktopStatus>;
      disconnect(): Promise<void>;
      setMonitoring(options: { monitoring: boolean; appTracking: boolean }): Promise<DesktopStatus>;
      setStartAtLogin(enabled: boolean): Promise<DesktopStatus>;
    };
  }
}

/** Records one spoken request: stops after a pause, without relying on the browser's speech service. */
const LOUD = 0.015;
const PAUSE_MS = 1500;
const WAIT_MS = 7000;
const MAX_MS = 15_000;

/** Resolves with the audio, or null if the microphone picked up no sound. */
export async function recordRequest(signal: AbortSignal): Promise<Blob | null> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext();
  try {
    await context.resume();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.start();

    const started = performance.now();
    let lastSound = 0;
    await new Promise<void>((done) => {
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const level = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
        const now = performance.now();
        if (level > LOUD) lastSound = now;
        const finished = lastSound ? now - lastSound > PAUSE_MS : now - started > WAIT_MS;
        if (finished || now - started > MAX_MS || signal.aborted) {
          clearInterval(timer);
          done();
        }
      }, 100);
    });

    await new Promise<void>((done) => {
      recorder.onstop = () => done();
      recorder.stop();
    });
    return lastSound && !signal.aborted ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : null;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
    void context.close();
  }
}

import { useRef, useState, useCallback } from 'react';

const SAMPLE_RATE = 16000;
const CHUNK_DURATION_MS = 6000; // 6s chunks — more context = better ASR accuracy

export function useAudio(onChunk: (buf: ArrayBuffer) => void) {
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<Float32Array[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval>>();

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: SAMPLE_RATE,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      streamRef.current = stream;
      const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      contextRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const data = e.inputBuffer.getChannelData(0);
        bufferRef.current.push(new Float32Array(data));
      };

      source.connect(processor);
      processor.connect(ctx.destination);

      // Flush buffer every CHUNK_DURATION_MS
      timerRef.current = setInterval(() => {
        if (bufferRef.current.length === 0) return;

        const combined = mergeBuffers(bufferRef.current);
        bufferRef.current = [];

        // Convert Float32 PCM → 16-bit PCM → ArrayBuffer
        const wav = float32ToWav(combined, SAMPLE_RATE);
        onChunk(wav);
      }, CHUNK_DURATION_MS);

      setIsCapturing(true);
      setError(null);
    } catch (err: any) {
      setError(err.message ?? 'Failed to access microphone');
    }
  }, [onChunk]);

  const stop = useCallback(() => {
    clearInterval(timerRef.current);
    processorRef.current?.disconnect();
    contextRef.current?.close();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    bufferRef.current = [];
    setIsCapturing(false);
  }, []);

  return { isCapturing, error, start, stop };
}

function mergeBuffers(bufs: Float32Array[]): Float32Array {
  const len = bufs.reduce((s, b) => s + b.length, 0);
  const out = new Float32Array(len);
  let offset = 0;
  for (const b of bufs) {
    out.set(b, offset);
    offset += b.length;
  }
  return out;
}

function float32ToWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataLen = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataLen);
  const view = new DataView(buf);

  const write = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  write(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);       // PCM
  view.setUint16(22, 1, true);       // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, dataLen, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buf;
}

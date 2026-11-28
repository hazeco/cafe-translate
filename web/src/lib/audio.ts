import type { MicSensitivity } from './utils';

const TARGET_SAMPLE_RATE = 16000;
const SILENCE_MS_SMART_PAUSE = 1100;
const MAX_UTTERANCE_MS = 6000;
const MIN_UTTERANCE_SAMPLES = TARGET_SAMPLE_RATE * 0.4; // 0.4s minimum speech
const MIN_ONSET_FRAMES = 2; // กันเสียงกระทบสั้นๆ (แก้ว/ช้อน/น้ำแข็ง)
const MIN_ONSET_FRAMES_BARGE_IN = 3; // ต้องพูดชัดเจนขึ้นเล็กน้อยเมื่อจะพูดแทรกเสียงอ่าน (barge-in)

const RMS_THRESHOLDS: Record<MicSensitivity, number> = {
  quiet: 0.016,
  normal: 0.028,
  noisy: 0.048,
};

function downsampleTo16k(input: Float32Array, inputRate: number): Int16Array {
  if (inputRate === TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i] ?? 0));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const newLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(newLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < out.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i] ?? 0;
      count++;
    }
    const avg = count > 0 ? accum / count : 0;
    const s = Math.max(-1, Math.min(1, avg));
    out[offsetResult] = s < 0 ? s * 0x8000 : s * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

export function encodeWav16kMono(samples: Int16Array): Blob {
  const byteLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + byteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, byteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(offset, samples[i] ?? 0, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function concatInt16(chunks: Int16Array[]): Int16Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const merged = new Int16Array(total);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return merged;
}

function computeRms(input: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < input.length; i++) {
    const v = input[i] ?? 0;
    sum += v * v;
  }
  return Math.sqrt(sum / Math.max(1, input.length));
}

export class CafeAudioRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;

  private chunks: Int16Array[] = [];
  private preRoll: Int16Array | null = null;
  private sampleCount = 0;
  private consecutiveVoiceFrames = 0;
  private hasSpeech = false;
  private speechStartedAt = 0;
  private lastVoiceAt = 0;
  private active = false;
  private paused = false;
  private ttsSpeaking = false;

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      // ล้างเสียงที่ค้างอยู่เพื่อกันเสียงลำโพงตัวเองหลุดเข้าไปแปล
      this.chunks = [];
      this.preRoll = null;
      this.sampleCount = 0;
      this.consecutiveVoiceFrames = 0;
      this.hasSpeech = false;
      this.speechStartedAt = 0;
    } else if (this.active && this.ctx && this.ctx.state !== 'running') {
      // iOS Safari may suspend/interrupt AudioContext after speechSynthesis plays
      void this.ctx.resume().catch(() => {});
    }
  }

  setTtsSpeaking(speaking: boolean): void {
    this.ttsSpeaking = speaking;
    if (!speaking && this.active && this.ctx && this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
  }

  async start(opts: {
    sensitivity?: MicSensitivity;
    onChunk: (wav: Blob) => void;
    onLevel?: (level: number) => void;
    onBargeIn?: () => void;
  }): Promise<void> {
    if (this.active) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('เบราว์เซอร์นี้ไม่รองรับไมโครโฟน กรุณาเปิดผ่าน Safari (HTTPS)');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);
    // High-pass filter 110Hz ตัดเสียงลม เสียงแอร์ และเสียงหึ่งเครื่องชงกาแฟ
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 110;
    highpass.Q.value = 0.7;

    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    const threshold = RMS_THRESHOLDS[opts.sensitivity ?? 'normal'];

    this.ctx = ctx;
    this.stream = stream;
    this.source = source;
    this.highpass = highpass;
    this.processor = processor;
    this.silentGain = silentGain;
    this.chunks = [];
    this.preRoll = null;
    this.sampleCount = 0;
    this.consecutiveVoiceFrames = 0;
    this.hasSpeech = false;
    this.speechStartedAt = 0;
    this.lastVoiceAt = 0;
    this.active = true;

    const flush = () => {
      if (this.sampleCount === 0) return;
      const merged = concatInt16(this.chunks);
      const hadVoice = this.hasSpeech;
      this.chunks = [];
      this.preRoll = null;
      this.sampleCount = 0;
      this.consecutiveVoiceFrames = 0;
      this.hasSpeech = false;
      this.speechStartedAt = 0;
      if (hadVoice && merged.length >= MIN_UTTERANCE_SAMPLES) {
        opts.onChunk(encodeWav16kMono(merged));
      }
    };

    processor.onaudioprocess = (ev) => {
      if (!this.active || this.paused) {
        opts.onLevel?.(0);
        return;
      }
      const input = ev.inputBuffer.getChannelData(0);
      const rms = computeRms(input);
      opts.onLevel?.(Math.min(1, rms * 10));

      const now = Date.now();
      const activeThreshold = this.ttsSpeaking
        ? Math.max(threshold * 1.8, 0.05)
        : threshold;
      const onsetFramesNeeded = this.ttsSpeaking
        ? MIN_ONSET_FRAMES_BARGE_IN
        : MIN_ONSET_FRAMES;
      const isVoice = rms >= activeThreshold;
      const pcm16 = downsampleTo16k(input, ctx.sampleRate);

      if (!this.hasSpeech) {
        if (isVoice) {
          this.consecutiveVoiceFrames += 1;
          if (this.consecutiveVoiceFrames >= onsetFramesNeeded) {
            if (this.ttsSpeaking) {
              this.ttsSpeaking = false;
              opts.onBargeIn?.();
            }
            this.hasSpeech = true;
            this.speechStartedAt = now;
            this.lastVoiceAt = now;
            if (this.preRoll) {
              this.chunks.push(this.preRoll);
              this.sampleCount += this.preRoll.length;
              this.preRoll = null;
            }
            this.chunks.push(pcm16);
            this.sampleCount += pcm16.length;
          } else {
            this.preRoll = pcm16;
          }
        } else {
          this.consecutiveVoiceFrames = 0;
          this.preRoll = pcm16;
        }
        return;
      }

      if (isVoice) {
        this.lastVoiceAt = now;
      }

      this.chunks.push(pcm16);
      this.sampleCount += pcm16.length;
      const silentFor = now - this.lastVoiceAt;
      const totalDuration = now - this.speechStartedAt;
      if (silentFor >= SILENCE_MS_SMART_PAUSE || totalDuration >= MAX_UTTERANCE_MS) {
        flush();
      }
    };

    source.connect(highpass);
    highpass.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);
  }

  stop(onFinalChunk?: (wav: Blob) => void): void {
    if (!this.active) return;
    this.active = false;

    if (this.hasSpeech && this.sampleCount >= MIN_UTTERANCE_SAMPLES && onFinalChunk) {
      const merged = concatInt16(this.chunks);
      onFinalChunk(encodeWav16kMono(merged));
    }

    this.chunks = [];
    this.preRoll = null;
    this.sampleCount = 0;
    this.consecutiveVoiceFrames = 0;
    this.hasSpeech = false;

    this.processor?.disconnect();
    this.highpass?.disconnect();
    this.source?.disconnect();
    this.silentGain?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();

    this.processor = null;
    this.highpass = null;
    this.source = null;
    this.silentGain = null;
    this.stream = null;
    this.ctx = null;
  }
}

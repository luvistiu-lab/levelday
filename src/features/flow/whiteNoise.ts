/** Browser-only white / rain / brown noise generator + a short completion chime. */
type NoiseKind = 'white' | 'rain' | 'brown';

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export class WhiteNoise {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    this.ctx = new Ctor();
    return this.ctx;
  }

  private buildBuffer(ctx: AudioContext, kind: NoiseKind): AudioBuffer {
    const seconds = 2;
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === 'brown') {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      } else if (kind === 'rain') {
        // Softly low-passed white noise ≈ rain hiss.
        last = 0.98 * last + 0.02 * white;
        data[i] = last * 0.8 + white * 0.2;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  start(kind: NoiseKind, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stop();
    const source = ctx.createBufferSource();
    source.buffer = this.buildBuffer(ctx, kind);
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(ctx.destination);
    source.start();
    void ctx.resume();
    this.source = source;
    this.gain = gain;
  }

  setVolume(volume: number): void {
    if (this.gain) this.gain.gain.value = volume;
  }

  get isPlaying(): boolean {
    return this.source !== null;
  }

  stop(): void {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // already stopped
      }
      this.source.disconnect();
      this.source = null;
    }
    if (this.gain) {
      this.gain.disconnect();
      this.gain = null;
    }
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

/** Short two-note chime for phase completion (best-effort, ignores failures). */
export function playCompletionChime(): void {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  try {
    const ctx = new Ctor();
    const now = ctx.currentTime;
    [880, 1320].forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + index * 0.18;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    // audio unavailable — silent
  }
}

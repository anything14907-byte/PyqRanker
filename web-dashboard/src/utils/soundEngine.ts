/**
 * Study OS — Zero-Dependency Procedural Foley Sound Engine (Web Audio API)
 * Synthesizes realistic, zero-lag physical study & studio sounds with full Mute persistence.
 */

const SOUND_MUTE_STORAGE_KEY = 'studyos_sound_muted_v1';
const SOUND_MUTE_EVENT = 'studyos-sound-mute-changed';

class StudioSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private silentBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private isWarmed: boolean = false;

  constructor() {
    this.muted = this.readMutedFromStorage();
    this.attachGlobalWarmup();
  }

  /**
   * Pre-warm Web Audio hardware on the very first user gesture (pointerdown / keydown)
   * so subsequent button clicks & book opens trigger with zero hardware wake-up latency.
   */
  private attachGlobalWarmup(): void {
    if (typeof window === 'undefined') return;
    const warmAudio = () => {
      if (this.isWarmed) return;
      this.isWarmed = true;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.ctx) {
          this.ctx = new AudioCtx({ latencyHint: 'interactive' });
        }
        if (this.ctx.state === 'suspended' && !this.muted) {
          this.ctx.resume().catch(() => {});
        }
        // Pre-bake pink noise buffer & play a silent 1-sample buffer to keep DAC warm
        this.getNoiseBuffer(this.ctx);
        if (!this.silentBuffer) {
          this.silentBuffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        }
        const silentSrc = this.ctx.createBufferSource();
        silentSrc.buffer = this.silentBuffer;
        silentSrc.connect(this.ctx.destination);
        silentSrc.start(this.ctx.currentTime);
      } catch {
        // ignore warmup errors
      }
    };
    window.addEventListener('pointerdown', warmAudio, { once: true, passive: true });
    window.addEventListener('keydown', warmAudio, { once: true, passive: true });
  }

  private readMutedFromStorage(): boolean {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      return localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = Boolean(mute);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(SOUND_MUTE_STORAGE_KEY, String(this.muted));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SOUND_MUTE_EVENT, { detail: { muted: this.muted } }));
      }
    } catch {
      // ignore storage errors
    }

    // Suspend context immediately if muted so ongoing tails silence cleanly
    if (this.muted && this.ctx && this.ctx.state === 'running') {
      try {
        this.ctx.suspend();
      } catch {
        // ignore
      }
    } else if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      try {
        this.ctx.resume();
      } catch {
        // ignore
      }
    }
  }

  public toggleMute(): boolean {
    const next = !this.muted;
    this.setMuted(next);
    if (!next) {
      this.playSwitchClick();
    }
    return next;
  }

  public subscribeMute(callback: (muted: boolean) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ muted: boolean }>;
      callback(typeof custom.detail?.muted === 'boolean' ? custom.detail.muted : this.muted);
    };
    window.addEventListener(SOUND_MUTE_EVENT, handler);
    return () => window.removeEventListener(SOUND_MUTE_EVENT, handler);
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Generate a reusable 1.2s pink-tinted noise buffer for organic paper foley
   */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet's refined pink noise filter
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * 1. Book Open (140ms zero-lag): Warm low thud (90Hz -> 45Hz) + satin page-brush (bandpass 900Hz, 110ms)
   */
  public playBookOpen(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // Layer 1: Warm low thud (90Hz -> 45Hz)
      const osc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(90, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.095);

      thudGain.gain.setValueAtTime(0.001, now);
      thudGain.gain.linearRampToValueAtTime(0.24, now + 0.008);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.connect(thudGain);
      thudGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);

      // Layer 2: Subtle satin page-brush (bandpass 900Hz, 110ms, starts at now with zero delay)
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(1.2, now);
      bandpass.frequency.setValueAtTime(900, now);
      bandpass.frequency.exponentialRampToValueAtTime(1250, now + 0.06);
      bandpass.frequency.exponentialRampToValueAtTime(750, now + 0.13);

      const paperGain = ctx.createGain();
      paperGain.gain.setValueAtTime(0.001, now);
      paperGain.gain.linearRampToValueAtTime(0.21, now + 0.025);
      paperGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      noise.connect(bandpass);
      bandpass.connect(paperGain);
      paperGain.connect(ctx.destination);
      noise.start(now, 0.08, 0.14);
    } catch {
      // ignore audio context errors
    }
  }

  /**
   * 2. Page / Chapter Turn (95ms): Crisp paper-flick impulse
   */
  public playPageFlip(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.setValueAtTime(1100, now);

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(1.0, now);
      bandpass.frequency.setValueAtTime(1600, now);
      bandpass.frequency.exponentialRampToValueAtTime(2600, now + 0.035);
      bandpass.frequency.exponentialRampToValueAtTime(1150, now + 0.095);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.20, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      noise.connect(highpass);
      highpass.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now, Math.random() * 0.4, 0.10);
    } catch {
      // ignore
    }
  }

  /**
   * 3. Button / Switch Click (14ms): Immediate mechanical micro-click
   */
  public playSwitchClick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1650, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.014);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.015);

      const snap = ctx.createBufferSource();
      snap.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.09, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.01);

      snap.connect(hp);
      hp.connect(snapGain);
      snapGain.connect(ctx.destination);
      snap.start(now, 0.2, 0.012);
    } catch {
      // ignore
    }
  }

  /**
   * 4. Topic Mastered: Subtle, rewarding two-note acoustic chime (523.25Hz -> 659.25Hz)
   */
  public playTopicMastered(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 523.25, delay: 0, duration: 0.28 },
        { freq: 659.25, delay: 0.085, duration: 0.38 }
      ];

      notes.forEach(({ freq, delay, duration }) => {
        const start = now + delay;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2, start);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.15, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

        osc.connect(gain);
        overtone.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + duration + 0.02);
        overtone.stop(start + duration + 0.02);
      });
    } catch {
      // ignore
    }
  }

  /**
   * 5. Upload Success: Clean soft pop confirmation sound
   */
  public playUploadSuccess(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      const pop = ctx.createOscillator();
      const popGain = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(320, now);
      pop.frequency.exponentialRampToValueAtTime(640, now + 0.065);

      popGain.gain.setValueAtTime(0.001, now);
      popGain.gain.linearRampToValueAtTime(0.12, now + 0.01);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      pop.connect(popGain);
      popGain.connect(ctx.destination);
      pop.start(now);
      pop.stop(now + 0.1);

      // Gentle confirmation shimmer
      const ping = ctx.createOscillator();
      const pingGain = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(784, now + 0.06);
      pingGain.gain.setValueAtTime(0.001, now + 0.06);
      pingGain.gain.linearRampToValueAtTime(0.08, now + 0.075);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      ping.connect(pingGain);
      pingGain.connect(ctx.destination);
      ping.start(now + 0.06);
      ping.stop(now + 0.26);
    } catch {
      // ignore
    }
  }

  /**
   * 6. Timer Bell: Calm, resonant desk-bell chime
   */
  public playTimerBell(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const partials = [
        { freq: 880, gain: 0.14, decay: 1.4 },
        { freq: 1760, gain: 0.05, decay: 0.9 },
        { freq: 2637, gain: 0.025, decay: 0.55 }
      ];

      partials.forEach(p => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(p.gain, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + p.decay);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + p.decay + 0.05);
      });
    } catch {
      // ignore
    }
  }
}

export const soundEngine = new StudioSoundEngine();

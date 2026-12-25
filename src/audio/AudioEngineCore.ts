// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Procedural Web Audio Synthesizer & Adaptive Soundscape (Zero External Audio)
// ============================================================================

import type { TowerId } from '../data';

export type GameAudioIntensity = 'title' | 'day' | 'night' | 'boss';

export interface AudioSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
}

const MAX_SIMULTANEOUS_VOICES = 28;
const PICKUP_PENTATONIC_RATIOS: readonly number[] = [
  1.0, 1.122, 1.26, 1.498, 1.682, 2.0, 2.245, 2.52, 2.997, 3.364,
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Settings
  private masterVolume = 0.72;
  private sfxVolume = 0.85;
  private musicVolume = 0.45;
  private muted = false;

  // Polyphony & per-event rate limiting
  private activeVoices = 0;
  private readonly lastPlayedMs = new Map<string, number>();

  // V12.0 Pentatonic Pickup Streak Escalation (650ms sliding window)
  private pickupStreak = 0;
  private lastPickupMs = 0;

  // Adaptive Ambient / Combat Pulse Engine
  private intensity: GameAudioIntensity = 'title';
  private musicTimerId: number | null = null;
  private stepIndex = 0;
  private windNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private padOscA: OscillatorNode | null = null;
  private padOscB: OscillatorNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padGain: GainNode | null = null;

  // --------------------------------------------------------------------------
  // Lazy Initialization & Safe Unlock
  // --------------------------------------------------------------------------

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        this.ctx = new AudioCtx();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.compressor.attack.value = 0.004;
        this.compressor.release.value = 0.16;

        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
        this.applyGainSettings();
        this.startAmbientBeds();
        this.startMusicPulseLoop();
      } catch {
        this.ctx = null;
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Browser autoplay policy — will unlock cleanly on next user gesture
      });
    }

    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private applyGainSettings(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.muted ? 0.0001 : Math.max(0.0001, this.masterVolume);
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(Math.max(0.0001, this.sfxVolume), now, 0.03);
    this.musicGain.gain.setTargetAtTime(Math.max(0.0001, this.musicVolume), now, 0.06);
  }

  // --------------------------------------------------------------------------
  // Volume & Settings API
  // --------------------------------------------------------------------------

  public setMasterVolume(v: number): void {
    this.masterVolume = Math.max(0, Math.min(1, v));
    this.applyGainSettings();
  }

  public setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this.applyGainSettings();
  }

  public setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    this.applyGainSettings();
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.applyGainSettings();
  }

  public getSettings(): AudioSettings {
    return {
      masterVolume: this.masterVolume,
      sfxVolume: this.sfxVolume,
      musicVolume: this.musicVolume,
      muted: this.muted,
    };
  }

  // --------------------------------------------------------------------------
  // Adaptive Procedural Ambient Pad & Tactical Combat Pulse
  // --------------------------------------------------------------------------

  public setGameIntensity(mode: GameAudioIntensity): void {
    this.intensity = mode;
    this.updateAmbientParameters();
  }

  private startAmbientBeds(): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    if (this.windNode || this.padOscA) return;

    const now = this.ctx.currentTime;

    // Soft filtered desert wind noise loop
    this.windNode = this.ctx.createBufferSource();
    this.windNode.buffer = this.noiseBuffer;
    this.windNode.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.setValueAtTime(340, now);
    this.windFilter.Q.setValueAtTime(2.6, now);

    this.windGain = this.ctx.createGain();
    this.windGain.gain.setValueAtTime(0.05, now);

    this.windNode.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.musicGain);
    this.windNode.start(now);

    // Warm low-passed D-fifth atmospheric synth drone (D2 = 73.42 Hz, A2 = 110.0 Hz)
    this.padFilter = this.ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.setValueAtTime(240, now);
    this.padFilter.Q.setValueAtTime(1.2, now);

    this.padGain = this.ctx.createGain();
    this.padGain.gain.setValueAtTime(0.09, now);

    this.padOscA = this.ctx.createOscillator();
    this.padOscA.type = 'sawtooth';
    this.padOscA.frequency.setValueAtTime(73.42, now);

    this.padOscB = this.ctx.createOscillator();
    this.padOscB.type = 'triangle';
    this.padOscB.frequency.setValueAtTime(110.0, now);
    this.padOscB.detune.setValueAtTime(6, now);

    this.padOscA.connect(this.padFilter);
    this.padOscB.connect(this.padFilter);
    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.musicGain);

    this.padOscA.start(now);
    this.padOscB.start(now);

    this.updateAmbientParameters();
  }

  private updateAmbientParameters(): void {
    if (!this.ctx || !this.windFilter || !this.windGain || !this.padFilter || !this.padGain) {
      return;
    }
    const now = this.ctx.currentTime;

    if (this.intensity === 'title') {
      this.windFilter.frequency.setTargetAtTime(320, now, 0.5);
      this.windGain.gain.setTargetAtTime(0.065, now, 0.5);
      this.padFilter.frequency.setTargetAtTime(210, now, 0.5);
      this.padGain.gain.setTargetAtTime(0.09, now, 0.5);
    } else if (this.intensity === 'day') {
      this.windFilter.frequency.setTargetAtTime(420, now, 0.5);
      this.windGain.gain.setTargetAtTime(0.045, now, 0.5);
      this.padFilter.frequency.setTargetAtTime(290, now, 0.5);
      this.padGain.gain.setTargetAtTime(0.075, now, 0.5);
    } else if (this.intensity === 'night') {
      this.windFilter.frequency.setTargetAtTime(260, now, 0.35);
      this.windGain.gain.setTargetAtTime(0.03, now, 0.35);
      this.padFilter.frequency.setTargetAtTime(380, now, 0.35);
      this.padGain.gain.setTargetAtTime(0.095, now, 0.35);
    } else {
      // 'boss'
      this.windFilter.frequency.setTargetAtTime(190, now, 0.25);
      this.windGain.gain.setTargetAtTime(0.025, now, 0.25);
      this.padFilter.frequency.setTargetAtTime(520, now, 0.25);
      this.padGain.gain.setTargetAtTime(0.115, now, 0.25);
    }
  }

  private startMusicPulseLoop(): void {
    if (this.musicTimerId !== null || typeof window === 'undefined') return;
    // 16th/8th step tick (~235ms base, adapts character by intensity)
    this.musicTimerId = window.setInterval(() => {
      if (
        !this.ctx ||
        this.ctx.state !== 'running' ||
        !this.musicGain ||
        this.muted ||
        this.musicVolume <= 0.001
      ) {
        return;
      }
      this.triggerAdaptiveMusicStep();
    }, 235);
  }

  private triggerAdaptiveMusicStep(): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const step = this.stepIndex++ % 16;

    if (this.intensity === 'title' || this.intensity === 'day') {
      // Warm deep harmonic anchor tone on downbeat of each 16-step phrase
      if (step === 0) {
        const rootFreq = this.intensity === 'day' ? 146.83 : 110.0;
        this.scheduleMusicTone(rootFreq, 'triangle', 0.055, 0.14, 1.35, 380);
      }
      // Gentle crystalline sci-fi pentatonic shimmer every 4 or 6 steps (non-fatiguing)
      if (step === 0 || step === 6 || step === 10) {
        const notes =
          this.intensity === 'day'
            ? [293.66, 329.63, 440.0, 523.25, 587.33] // D Dorian hopeful
            : [220.0, 293.66, 349.23, 440.0, 523.25];
        const freq = notes[(this.stepIndex + step) % notes.length];
        this.scheduleMusicTone(freq, 'sine', 0.045, 0.08, 0.95, 920);
      }
      // Slow breathing wind filter modulation
      if (this.windFilter) {
        const targetFreq =
          (this.intensity === 'day' ? 380 : 310) + Math.sin(now * 0.35) * 105;
        this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.2);
      }
      return;
    }

    if (this.intensity === 'night') {
      // Driving low-pass tactical synth bassline (D minor)
      const bassPattern = [
        73.42, 73.42, 146.83, 73.42,
        87.31, 73.42, 110.0, 73.42,
        65.41, 65.41, 130.81, 65.41,
        82.41, 73.42, 110.0, 98.0,
      ];
      const freq = bassPattern[step];
      const accent = step % 4 === 0 ? 0.14 : 0.085;
      this.scheduleMusicTone(freq, 'sawtooth', accent, 0.008, 0.19, step % 4 === 0 ? 540 : 340);

      // Subtle atmospheric dark-synth fifth arp on steps 2, 6, 10, 14
      if (step % 4 === 2) {
        const arpNotes = [293.66, 349.23, 261.63, 329.63];
        const arpFreq = arpNotes[Math.floor(step / 4) % arpNotes.length];
        this.scheduleMusicTone(arpFreq, 'triangle', 0.042, 0.012, 0.26, 760);
      }

      // Subtle muted percussive tick on off-beats
      if (step % 2 === 1) {
        this.scheduleMusicHat(0.032);
      }
      return;
    }

    // 'boss' — Intense dark cinematic pulse + syncopated octave synth stabs + brass tension
    const bossBass = [
      73.42, 73.42, 146.83, 73.42,
      77.78, 73.42, 155.56, 73.42,
      73.42, 146.83, 73.42, 110.0,
      87.31, 77.78, 73.42, 65.41,
    ];
    const freq = bossBass[step];
    const isHit = step % 4 === 0 || step === 10;
    this.scheduleMusicTone(freq, 'sawtooth', isHit ? 0.17 : 0.11, 0.006, 0.21, isHit ? 800 : 430);

    // Dramatic cinematic dark brass/synth harmonic tension stab on bar & syncopated beat
    if (step === 0 || step === 10) {
      const stabFreq = step === 0 ? 220.0 : 233.08; // A3 -> Bb3 Phrygian boss tension
      this.scheduleMusicTone(stabFreq, 'sawtooth', 0.055, 0.018, 0.42, 920);
    }

    if (step % 4 === 0) {
      // Sub-kick pulse
      this.scheduleMusicKick(0.18);
    }
    if (step % 2 === 1) {
      this.scheduleMusicHat(0.045);
    }
  }

  private scheduleMusicTone(
    freq: number,
    type: OscillatorType,
    volume: number,
    attack: number,
    decay: number,
    cutoff: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(90, cutoff * 0.35), now + decay);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(now);
    osc.stop(now + decay + 0.02);
  }

  private scheduleMusicKick(volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private scheduleMusicHat(volume: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicGain);
    src.start(now, Math.random() * 1.2, 0.05);
  }

  // --------------------------------------------------------------------------
  // Rate-Limited Voice Helpers
  // --------------------------------------------------------------------------

  private canPlay(key: string, minCooldownMs: number): AudioContext | null {
    if (this.muted || this.activeVoices >= MAX_SIMULTANEOUS_VOICES) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state !== 'running') return null;

    const nowMs = performance.now();
    const last = this.lastPlayedMs.get(key) ?? 0;
    if (nowMs - last < minCooldownMs) return null;
    this.lastPlayedMs.set(key, nowMs);
    return ctx;
  }

  private trackVoice(durationSec: number): void {
    this.activeVoices++;
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, Math.ceil(durationSec * 1000) + 30);
  }

  private playTone(
    ctx: AudioContext,
    opts: {
      type: OscillatorType;
      startFreq: number;
      endFreq?: number;
      duration: number;
      volume: number;
      delay?: number;
      attack?: number;
      filterFreq?: number;
      filterType?: BiquadFilterType;
    }
  ): void {
    if (!this.sfxGain) return;
    const start = ctx.currentTime + (opts.delay ?? 0);
    const attack = opts.attack ?? 0.004;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.startFreq, start);
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endFreq),
        start + opts.duration
      );
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(opts.volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + opts.duration);

    if (opts.filterFreq !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType ?? 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, start);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + opts.duration + 0.02);
    this.trackVoice((opts.delay ?? 0) + opts.duration);
  }

  private playNoise(
    ctx: AudioContext,
    opts: {
      duration: number;
      volume: number;
      delay?: number;
      filterType: BiquadFilterType;
      startFreq: number;
      endFreq?: number;
      q?: number;
    }
  ): void {
    if (!this.sfxGain || !this.noiseBuffer) return;
    const start = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q ?? 1.2;
    filter.frequency.setValueAtTime(opts.startFreq, start);
    if (opts.endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.endFreq),
        start + opts.duration
      );
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + opts.duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    src.start(start, Math.random() * 1.0, opts.duration + 0.03);
    this.trackVoice((opts.delay ?? 0) + opts.duration);
  }

  // --------------------------------------------------------------------------
  // Procedural Sci-Fi Sound Effects (All 24 Canonical Methods)
  // --------------------------------------------------------------------------

  public playRifleShot(): void {
    const ctx = this.canPlay('rifle', 48);
    if (!ctx) return;
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 680 * jitter,
      endFreq: 145,
      duration: 0.085,
      volume: 0.18,
      filterFreq: 2200,
    });
    this.playNoise(ctx, {
      duration: 0.055,
      volume: 0.13,
      filterType: 'bandpass',
      startFreq: 2600 * jitter,
      endFreq: 900,
      q: 1.5,
    });
  }

  public playTurretShot(towerId: TowerId): void {
    switch (towerId) {
      case 'pulse_turret': {
        const ctx = this.canPlay('turret_pulse', 55);
        if (!ctx) return;
        const j = 0.92 + Math.random() * 0.16;
        this.playTone(ctx, {
          type: 'square',
          startFreq: 860 * j,
          endFreq: 210,
          duration: 0.07,
          volume: 0.12,
          filterFreq: 1900,
        });
        break;
      }
      case 'plasma_mortar': {
        const ctx = this.canPlay('turret_mortar', 95);
        if (!ctx) return;
        this.playTone(ctx, {
          type: 'sine',
          startFreq: 92,
          endFreq: 28,
          duration: 0.28,
          volume: 0.24,
          attack: 0.002,
        });
        this.playTone(ctx, {
          type: 'triangle',
          startFreq: 220,
          endFreq: 52,
          duration: 0.24,
          volume: 0.24,
        });
        this.playNoise(ctx, {
          duration: 0.18,
          volume: 0.14,
          filterType: 'bandpass',
          startFreq: 520,
          endFreq: 180,
          q: 2.0,
        });
        break;
      }
      case 'cryo_pylon': {
        this.playCryoPulse();
        break;
      }
      case 'arc_tesla': {
        this.playTeslaZap();
        break;
      }
      case 'alloy_wall': {
        const ctx = this.canPlay('turret_wall', 90);
        if (!ctx) return;
        this.playTone(ctx, {
          type: 'triangle',
          startFreq: 310,
          endFreq: 160,
          duration: 0.1,
          volume: 0.12,
        });
        break;
      }
      case 'solar_collector': {
        const ctx = this.canPlay('turret_solar', 160);
        if (!ctx) return;
        this.playTone(ctx, {
          type: 'sine',
          startFreq: 660,
          endFreq: 880,
          duration: 0.18,
          volume: 0.1,
        });
        break;
      }
      case 'railgun_spire': {
        this.playRailgunShot();
        break;
      }
      case 'drone_hub': {
        const ctx = this.canPlay('turret_drone_hub', 62);
        if (!ctx) return;
        const j = 0.94 + Math.random() * 0.14;
        // Crisp twin turquoise plasma chirps
        this.playTone(ctx, {
          type: 'triangle',
          startFreq: 1240 * j,
          endFreq: 520 * j,
          duration: 0.055,
          volume: 0.11,
          filterType: 'bandpass',
          filterFreq: 1850,
        });
        this.playTone(ctx, {
          type: 'sine',
          startFreq: 1480 * j,
          endFreq: 660 * j,
          duration: 0.055,
          volume: 0.095,
          delay: 0.042,
        });
        break;
      }
    }
  }

  public playExplosion(big = false): void {
    const ctx = this.canPlay(big ? 'exp_big' : 'exp_small', big ? 90 : 65);
    if (!ctx) return;
    const dur = big ? 0.68 : 0.34;
    if (big) {
      // Rich low-end seismic sub-thump for heavy artillery / detonations
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 76,
        endFreq: 22,
        duration: 0.52,
        volume: 0.34,
        attack: 0.002,
      });
    }
    this.playTone(ctx, {
      type: 'sine',
      startFreq: big ? 130 : 160,
      endFreq: 28,
      duration: dur,
      volume: big ? 0.36 : 0.24,
    });
    this.playNoise(ctx, {
      duration: dur * 1.05,
      volume: big ? 0.32 : 0.2,
      filterType: 'lowpass',
      startFreq: big ? 1400 : 1900,
      endFreq: 140,
      q: 0.9,
    });
  }

  public playTeslaZap(): void {
    const ctx = this.canPlay('tesla', 60);
    if (!ctx) return;
    const j = 0.9 + Math.random() * 0.22;
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 1550 * j,
      endFreq: 340,
      duration: 0.11,
      volume: 0.13,
      filterType: 'bandpass',
      filterFreq: 2100,
    });
    this.playNoise(ctx, {
      duration: 0.085,
      volume: 0.12,
      filterType: 'highpass',
      startFreq: 3600,
      endFreq: 1800,
    });
  }

  public playCryoPulse(): void {
    const ctx = this.canPlay('cryo', 75);
    if (!ctx) return;
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1180,
      endFreq: 1760,
      duration: 0.18,
      volume: 0.11,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1568,
      endFreq: 980,
      duration: 0.22,
      volume: 0.08,
      delay: 0.025,
    });
    this.playNoise(ctx, {
      duration: 0.14,
      volume: 0.07,
      filterType: 'highpass',
      startFreq: 4800,
      endFreq: 7200,
    });
  }

  public playHit(crit = false): void {
    const ctx = this.canPlay(crit ? 'hit_crit' : 'hit', 36);
    if (!ctx) return;
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: crit ? 520 : 280,
      endFreq: 95,
      duration: 0.065,
      volume: crit ? 0.18 : 0.11,
    });
    if (crit) {
      // Crisp metallic high-harmonic crit chime (1320Hz -> 1760Hz quick ping)
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 1320,
        endFreq: 1760,
        duration: 0.075,
        volume: 0.15,
        attack: 0.002,
      });
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: 2640,
        endFreq: 3520,
        duration: 0.055,
        volume: 0.065,
        attack: 0.002,
        filterType: 'bandpass',
        filterFreq: 3100,
      });
    }
  }

  public playEnemyDeath(isBoss = false, comboCount = 0): void {
    const ctx = this.canPlay(isBoss ? 'death_boss' : 'death', isBoss ? 150 : 50);
    if (!ctx) return;
    if (isBoss) {
      // Dramatic multi-stage boss defeat roar + deep sub-bass collapse thump
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 68,
        endFreq: 20,
        duration: 0.95,
        volume: 0.42,
        attack: 0.002,
      });
      this.playTone(ctx, {
        type: 'sawtooth',
        startFreq: 155,
        endFreq: 32,
        duration: 1.05,
        volume: 0.34,
        filterFreq: 640,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 110,
        endFreq: 24,
        duration: 1.15,
        volume: 0.36,
        delay: 0.08,
      });
      this.playNoise(ctx, {
        duration: 0.95,
        volume: 0.28,
        filterType: 'lowpass',
        startFreq: 1600,
        endFreq: 120,
      });
      return;
    }

    const comboBoost = 1 + Math.min(0.35, Math.max(0, comboCount) * 0.008);
    const j = (0.85 + Math.random() * 0.3) * comboBoost;
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 310 * j,
      endFreq: 72 * comboBoost,
      duration: 0.14,
      volume: 0.13,
      filterFreq: 980 * comboBoost,
    });
    this.playNoise(ctx, {
      duration: 0.1,
      volume: 0.09,
      filterType: 'bandpass',
      startFreq: 1100 * comboBoost,
      endFreq: 320 * comboBoost,
    });
  }

  public playMineHit(): void {
    const ctx = this.canPlay('mine', 70);
    if (!ctx) return;
    const j = 0.92 + Math.random() * 0.18;
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 880 * j,
      endFreq: 420 * j,
      duration: 0.1,
      volume: 0.16,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1760 * j,
      endFreq: 1320 * j,
      duration: 0.08,
      volume: 0.09,
    });
  }

  public playPickup(kind: 'scrap' | 'crystal' | 'xp' | 'heal' | string): void {
    const ctx = this.canPlay(`pickup_${kind}`, 35);
    if (!ctx) return;

    const nowMs = performance.now();
    if (nowMs - this.lastPickupMs <= 650) {
      this.pickupStreak = Math.min(24, this.pickupStreak + 1);
    } else {
      this.pickupStreak = 0;
    }
    this.lastPickupMs = nowMs;

    const ratio =
      PICKUP_PENTATONIC_RATIOS[Math.min(this.pickupStreak, PICKUP_PENTATONIC_RATIOS.length - 1)];
    const rootD5 = 587.33 * ratio;

    if (kind === 'crystal') {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: rootD5 * 1.26,
        endFreq: rootD5 * 1.498,
        duration: 0.125,
        volume: 0.135,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: rootD5 * 1.498,
        endFreq: rootD5 * 2.0,
        duration: 0.15,
        volume: 0.105,
        delay: 0.045,
      });
    } else if (kind === 'heal') {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 440.0 * ratio,
        endFreq: rootD5,
        duration: 0.15,
        volume: 0.15,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: rootD5,
        endFreq: rootD5 * 1.498,
        duration: 0.2,
        volume: 0.13,
        delay: 0.055,
      });
    } else if (kind === 'xp') {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: rootD5,
        endFreq: rootD5 * 1.122,
        duration: 0.075,
        volume: 0.095,
      });
    } else {
      // 'scrap' or default
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: rootD5,
        endFreq: rootD5 * 1.26,
        duration: 0.095,
        volume: 0.125,
      });
    }

    // High-streak crystalline octave sparkle (>= 8 consecutive pickups)
    if (this.pickupStreak >= 8) {
      const sparkleFreq = Math.min(3520, rootD5 * 2);
      this.playTone(ctx, {
        type: 'sine',
        startFreq: sparkleFreq,
        endFreq: Math.min(4400, sparkleFreq * 1.122),
        duration: 0.135,
        volume: 0.065,
        delay: 0.024,
        attack: 0.003,
      });
    }
  }

  public playBuild(): void {
    const ctx = this.canPlay('build', 70);
    if (!ctx) return;
    this.playTone(ctx, { type: 'triangle', startFreq: 190, endFreq: 95, duration: 0.12, volume: 0.22 });
    this.playTone(ctx, { type: 'sine', startFreq: 440, endFreq: 660, duration: 0.14, volume: 0.16, delay: 0.05 });
    this.playNoise(ctx, { duration: 0.08, volume: 0.12, filterType: 'bandpass', startFreq: 1600, endFreq: 600 });
  }

  public playUpgrade(): void {
    const ctx = this.canPlay('upgrade', 90);
    if (!ctx) return;
    const freqs = [440, 554.37, 659.25, 880];
    freqs.forEach((f, idx) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: f,
        endFreq: f * 1.03,
        duration: 0.18,
        volume: 0.14,
        delay: idx * 0.055,
      });
    });
  }

  public playSell(): void {
    const ctx = this.canPlay('sell', 80);
    if (!ctx) return;
    this.playTone(ctx, { type: 'triangle', startFreq: 580, endFreq: 340, duration: 0.12, volume: 0.16 });
    this.playTone(ctx, { type: 'triangle', startFreq: 380, endFreq: 210, duration: 0.14, volume: 0.14, delay: 0.06 });
  }

  public playDash(): void {
    const ctx = this.canPlay('dash', 90);
    if (!ctx) return;
    this.playNoise(ctx, {
      duration: 0.22,
      volume: 0.2,
      filterType: 'bandpass',
      startFreq: 750,
      endFreq: 2900,
      q: 1.8,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 340,
      endFreq: 860,
      duration: 0.16,
      volume: 0.14,
    });
  }

  public playOrbitalStrike(): void {
    const ctx = this.canPlay('orbital', 200);
    if (!ctx) return;
    // High-tech orbital charge whine
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 280,
      endFreq: 1680,
      duration: 0.45,
      volume: 0.18,
      filterFreq: 2800,
    });
    // Colossal bass cannon detonation
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 180,
      endFreq: 26,
      duration: 0.85,
      volume: 0.42,
      delay: 0.35,
    });
    this.playNoise(ctx, {
      duration: 0.78,
      volume: 0.34,
      delay: 0.35,
      filterType: 'lowpass',
      startFreq: 2400,
      endFreq: 120,
    });
  }

  public playOverclock(): void {
    const ctx = this.canPlay('overclock', 150);
    if (!ctx) return;
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 220,
      endFreq: 880,
      duration: 0.48,
      volume: 0.18,
      filterFreq: 2200,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 587.33,
      endFreq: 1174.66,
      duration: 0.44,
      volume: 0.16,
      delay: 0.08,
    });
  }

  public playLevelUp(): void {
    const ctx = this.canPlay('levelup', 200);
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: n,
        duration: 0.34,
        volume: 0.17,
        delay: idx * 0.075,
      });
    });
  }

  public playCardPick(): void {
    const ctx = this.canPlay('card', 90);
    if (!ctx) return;
    this.playTone(ctx, { type: 'sine', startFreq: 659.25, endFreq: 987.77, duration: 0.22, volume: 0.16 });
    this.playTone(ctx, { type: 'triangle', startFreq: 987.77, endFreq: 1318.5, duration: 0.28, volume: 0.14, delay: 0.06 });
  }

  public playWaveStart(isBoss = false): void {
    const ctx = this.canPlay('wave_start', 250);
    if (!ctx) return;
    // Deep cinematic sci-fi horn braaam
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: isBoss ? 65.41 : 82.41,
      endFreq: isBoss ? 58.27 : 73.42,
      duration: isBoss ? 1.35 : 0.85,
      volume: isBoss ? 0.32 : 0.24,
      attack: 0.06,
      filterFreq: isBoss ? 540 : 420,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: isBoss ? 98.0 : 123.47,
      endFreq: isBoss ? 92.5 : 110.0,
      duration: isBoss ? 1.25 : 0.78,
      volume: 0.18,
      attack: 0.08,
    });
    if (isBoss) {
      // Menacing boss double-horn roar
      this.playTone(ctx, {
        type: 'sawtooth',
        startFreq: 130.81,
        endFreq: 61.74,
        duration: 0.9,
        volume: 0.24,
        delay: 0.45,
        filterFreq: 720,
      });
    }
  }

  public playWaveClear(): void {
    const ctx = this.canPlay('wave_clear', 250);
    if (!ctx) return;
    const chord = [293.66, 369.99, 440.0, 587.33]; // Warm D major victory resolution
    chord.forEach((f, idx) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: f,
        duration: 0.55,
        volume: 0.15,
        delay: idx * 0.06,
        attack: 0.02,
      });
    });
  }

  public playUiClick(): void {
    const ctx = this.canPlay('ui_click', 35);
    if (!ctx) return;
    // Crisp tactile switch transient + clean subtle confirmation ping
    this.playNoise(ctx, {
      duration: 0.018,
      volume: 0.065,
      filterType: 'bandpass',
      startFreq: 3600,
      endFreq: 2100,
      q: 2.4,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1080,
      endFreq: 720,
      duration: 0.042,
      volume: 0.095,
      attack: 0.002,
      filterType: 'lowpass',
      filterFreq: 2800,
    });
  }

  public playError(): void {
    const ctx = this.canPlay('error', 90);
    if (!ctx) return;
    this.playTone(ctx, { type: 'square', startFreq: 195, endFreq: 165, duration: 0.09, volume: 0.13, filterFreq: 700 });
    this.playTone(ctx, { type: 'square', startFreq: 155, endFreq: 120, duration: 0.12, volume: 0.13, delay: 0.08, filterFreq: 700 });
  }

  public playAlert(): void {
    const ctx = this.canPlay('alert', 160);
    if (!ctx) return;
    this.playTone(ctx, { type: 'sine', startFreq: 880, duration: 0.12, volume: 0.17 });
    this.playTone(ctx, { type: 'sine', startFreq: 1174.66, duration: 0.16, volume: 0.17, delay: 0.13 });
  }

  public playVictory(): void {
    const ctx = this.canPlay('victory', 300);
    if (!ctx) return;
    const fanfare = [
      { f: 293.66, d: 0.0, dur: 0.35 },
      { f: 440.0, d: 0.14, dur: 0.35 },
      { f: 587.33, d: 0.28, dur: 0.45 },
      { f: 739.99, d: 0.44, dur: 0.9 },
      { f: 880.0, d: 0.44, dur: 0.9 },
    ];
    for (const n of fanfare) {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: n.f,
        duration: n.dur,
        volume: 0.18,
        delay: n.d,
        attack: 0.02,
      });
    }
  }

  public playDefeat(): void {
    const ctx = this.canPlay('defeat', 300);
    if (!ctx) return;
    const notes = [293.66, 261.63, 220.0, 146.83];
    notes.forEach((f, idx) => {
      this.playTone(ctx, {
        type: 'sawtooth',
        startFreq: f,
        endFreq: f * 0.94,
        duration: 0.52,
        volume: 0.14,
        delay: idx * 0.2,
        filterFreq: 520,
      });
    });
  }

  // --------------------------------------------------------------------------
  // V4.0 Audio V2 — Railgun, Multi-Mode Weapons, Orbital Rockets & Relays
  // --------------------------------------------------------------------------

  public playRailgunShot(): void {
    const ctx = this.canPlay('railgun', 110);
    if (!ctx) return;
    // Brief electromagnetic coil charge snap
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 420,
      endFreq: 1960,
      duration: 0.048,
      volume: 0.14,
      filterType: 'bandpass',
      filterFreq: 2400,
    });
    // Colossal sub-bass hypersonic rail crack
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 235,
      endFreq: 34,
      duration: 0.34,
      volume: 0.34,
      delay: 0.032,
      attack: 0.002,
    });
    // Supersonic magnetic shockwave transient + harmonic ring
    this.playNoise(ctx, {
      duration: 0.22,
      volume: 0.24,
      delay: 0.032,
      filterType: 'bandpass',
      startFreq: 3800,
      endFreq: 480,
      q: 1.1,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1320,
      endFreq: 290,
      duration: 0.24,
      volume: 0.12,
      delay: 0.036,
    });
  }

  public playShotgunBlast(): void {
    const ctx = this.canPlay('shotgun', 90);
    if (!ctx) return;
    const j = 0.94 + Math.random() * 0.12;
    // Punchy wide low-mid plasma scatter thump
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 195 * j,
      endFreq: 46,
      duration: 0.19,
      volume: 0.3,
      attack: 0.002,
    });
    this.playNoise(ctx, {
      duration: 0.17,
      volume: 0.26,
      filterType: 'lowpass',
      startFreq: 3100 * j,
      endFreq: 380,
      q: 0.85,
    });
    // Crisp high-frequency pellet scatter snap
    this.playNoise(ctx, {
      duration: 0.085,
      volume: 0.14,
      delay: 0.025,
      filterType: 'bandpass',
      startFreq: 4200,
      endFreq: 1600,
      q: 1.4,
    });
  }

  public playBeamTick(): void {
    const ctx = this.canPlay('beam_tick', 95);
    if (!ctx) return;
    // Smooth harmonic thermal cutting laser hum
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 480,
      endFreq: 510,
      duration: 0.12,
      volume: 0.085,
      attack: 0.018,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 720,
      endFreq: 745,
      duration: 0.12,
      volume: 0.055,
      attack: 0.018,
      filterType: 'lowpass',
      filterFreq: 1650,
    });
    this.playNoise(ctx, {
      duration: 0.09,
      volume: 0.035,
      filterType: 'bandpass',
      startFreq: 3400,
      endFreq: 3900,
      q: 3.2,
    });
  }

  public playRocketLaunch(): void {
    const ctx = this.canPlay('rocket_launch', 220);
    if (!ctx) return;
    // Deep ignition sub-rumble
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 96,
      endFreq: 42,
      duration: 0.95,
      volume: 0.28,
      attack: 0.04,
    });
    // Filtered rising rocket turbine roar
    this.playNoise(ctx, {
      duration: 1.15,
      volume: 0.26,
      filterType: 'bandpass',
      startFreq: 260,
      endFreq: 1950,
      q: 1.1,
    });
    // Ascending telemetry booster whine
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 190,
      endFreq: 920,
      duration: 0.92,
      volume: 0.13,
      delay: 0.06,
      attack: 0.08,
      filterFreq: 2100,
    });
  }

  public playRelayCaptured(): void {
    const ctx = this.canPlay('relay_captured', 250);
    if (!ctx) return;
    // Heroic triumphant sci-fi 4-note ascending chord (D4 -> F#4 -> A4 -> D5) + crystalline octave
    const chord = [293.66, 369.99, 440.0, 587.33];
    chord.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        duration: 0.62,
        volume: 0.16,
        delay: idx * 0.085,
        attack: 0.016,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq * 2,
        duration: 0.48,
        volume: 0.075,
        delay: idx * 0.085 + 0.02,
        attack: 0.02,
      });
    });
  }

  public playWeaponSwitch(): void {
    const ctx = this.canPlay('weapon_switch', 45);
    if (!ctx) return;
    // Tactile mechanical latch click + lock snap
    this.playTone(ctx, {
      type: 'square',
      startFreq: 1180,
      endFreq: 640,
      duration: 0.032,
      volume: 0.09,
      filterType: 'bandpass',
      filterFreq: 2200,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 420,
      endFreq: 760,
      duration: 0.055,
      volume: 0.11,
      delay: 0.026,
    });
  }

  public playDroneWhir(): void {
    const ctx = this.canPlay('drone_whir', 140);
    if (!ctx) return;
    const j = 0.94 + Math.random() * 0.12;
    // Gentle soft hi-tech servo chirp
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 640 * j,
      endFreq: 980 * j,
      duration: 0.075,
      volume: 0.075,
      attack: 0.01,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 960 * j,
      endFreq: 780 * j,
      duration: 0.085,
      volume: 0.06,
      delay: 0.055,
      attack: 0.01,
    });
  }

  // --------------------------------------------------------------------------
  // V6.0 Audio V3 — Star Forging, Solaris-0 Solar Lance & Dyson Fusion Matrix
  // --------------------------------------------------------------------------

  public playForgeUpgrade(rank: number): void {
    const ctx = this.canPlay('forge_upgrade', 90);
    if (!ctx) return;
    const clampedRank = Math.max(1, Math.min(3, Math.floor(rank || 1)));
    const pitchScale = 1 + (clampedRank - 1) * 0.12;

    // 1. Crisp metallic anvil strike transient + crystalline bell overtones
    this.playNoise(ctx, {
      duration: 0.06,
      volume: 0.16,
      filterType: 'bandpass',
      startFreq: 3800 * pitchScale,
      endFreq: 1900 * pitchScale,
      q: 3.4,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 587.33 * pitchScale,
      endFreq: 582.0 * pitchScale,
      duration: 0.36,
      volume: 0.2,
      attack: 0.002,
    });
    // Inharmonic metallic anvil ring partials (~2.41x and ~3.82x)
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1415 * pitchScale,
      duration: 0.42,
      volume: 0.12,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 2245 * pitchScale,
      duration: 0.28,
      volume: 0.07,
      attack: 0.002,
    });

    // 2. Rising crystalline harmonic shimmer scaled by forge rank (1..3)
    const shimmerNotes =
      clampedRank === 1
        ? [587.33, 880.0, 1174.66]
        : clampedRank === 2
          ? [587.33, 739.99, 880.0, 1174.66]
          : [587.33, 739.99, 880.0, 1174.66, 1479.98];

    shimmerNotes.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq,
        endFreq: freq * 1.008,
        duration: 0.38 + clampedRank * 0.06,
        volume: 0.11 + (idx === shimmerNotes.length - 1 ? 0.03 : 0),
        delay: 0.05 + idx * 0.052,
        attack: 0.008,
      });
    });
  }

  public playSolarLance(): void {
    const ctx = this.canPlay('solar_lance', 180);
    if (!ctx) return;

    // 1. Bright golden orbital charge-up ignition sweep
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 440,
      endFreq: 1760,
      duration: 0.22,
      volume: 0.16,
      attack: 0.008,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 659.25,
      endFreq: 2217.46,
      duration: 0.24,
      volume: 0.11,
      attack: 0.01,
    });

    // 2. Resonant golden orbital laser sweep & sub-ignition beam core
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 1174.66,
      endFreq: 293.66,
      duration: 0.62,
      volume: 0.2,
      delay: 0.09,
      attack: 0.012,
      filterType: 'bandpass',
      filterFreq: 1950,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 165,
      endFreq: 42,
      duration: 0.56,
      volume: 0.3,
      delay: 0.09,
      attack: 0.004,
    });
    this.playNoise(ctx, {
      duration: 0.52,
      volume: 0.18,
      delay: 0.08,
      filterType: 'bandpass',
      startFreq: 4200,
      endFreq: 950,
      q: 1.6,
    });
  }

  public playDysonMatrix(): void {
    const ctx = this.canPlay('dyson_matrix', 180);
    if (!ctx) return;

    // 1. Warm golden harmonic chord deployment (D major 9th celestial bloom)
    const chord = [293.66, 369.99, 440.0, 659.25];
    chord.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        duration: 0.72,
        volume: 0.13,
        delay: idx * 0.045,
        attack: 0.025,
        filterType: 'lowpass',
        filterFreq: 2200,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq * 2,
        duration: 0.58,
        volume: 0.055,
        delay: idx * 0.045 + 0.02,
        attack: 0.03,
      });
    });

    // 2. Pulsing Dyson resonator hum (two warm harmonic swells)
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 146.83,
      endFreq: 146.83,
      duration: 0.52,
      volume: 0.18,
      delay: 0.06,
      attack: 0.09,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 220.0,
      endFreq: 220.0,
      duration: 0.48,
      volume: 0.1,
      delay: 0.34,
      attack: 0.08,
      filterType: 'lowpass',
      filterFreq: 680,
    });
  }

  // --------------------------------------------------------------------------
  // V7.0 Audio V4 — Orbital Ark Superweapon & Ancient Defense Bastion Cannon
  // --------------------------------------------------------------------------

  public playSuperlaserFire(): void {
    const ctx = this.canPlay('superlaser_fire', 420);
    if (!ctx) return;

    // 1. Sub-bass seismic drop (90Hz -> 28Hz) + deep tectonic sawtooth rumble
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 90,
      endFreq: 28,
      duration: 2.1,
      volume: 0.45,
      attack: 0.025,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 112,
      endFreq: 34,
      duration: 1.8,
      volume: 0.2,
      delay: 0.03,
      attack: 0.04,
      filterType: 'lowpass',
      filterFreq: 240,
    });

    // 2. Roaring filtered plasma beam sweep (staggered <=0.95s noise slices to stay safely inside 2s noiseBuffer)
    this.playNoise(ctx, {
      duration: 0.42,
      volume: 0.28,
      filterType: 'bandpass',
      startFreq: 3800,
      endFreq: 920,
      q: 1.4,
    });
    this.playNoise(ctx, {
      duration: 0.92,
      volume: 0.29,
      delay: 0.06,
      filterType: 'bandpass',
      startFreq: 1950,
      endFreq: 560,
      q: 1.25,
    });
    this.playNoise(ctx, {
      duration: 0.94,
      volume: 0.24,
      delay: 0.72,
      filterType: 'lowpass',
      startFreq: 1200,
      endFreq: 160,
      q: 1.0,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 360,
      endFreq: 128,
      duration: 1.95,
      volume: 0.17,
      delay: 0.05,
      attack: 0.045,
      filterType: 'bandpass',
      filterFreq: 960,
    });

    // 3. Golden crystalline harmonic overtone chord (D5 - A5 - D6 - F#6 celestial ark resonance)
    const chord = [587.33, 880.0, 1174.66, 1479.98];
    chord.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: idx % 2 === 0 ? 'sine' : 'triangle',
        startFreq: freq,
        endFreq: freq * 1.012,
        duration: 1.55 - idx * 0.1,
        volume: 0.105 - idx * 0.012,
        delay: 0.04 + idx * 0.055,
        attack: 0.055,
        filterType: 'lowpass',
        filterFreq: 3200,
      });
    });
  }

  public playBastionFire(): void {
    const ctx = this.canPlay('bastion_fire', 110);
    if (!ctx) return;

    const j = 0.95 + Math.random() * 0.1;

    // 1. Deep ancient artillery bass thump + low-end seismic punch + warm low-mid plasma
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 80 * j,
      endFreq: 24,
      duration: 0.4,
      volume: 0.32,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 185 * j,
      endFreq: 34,
      duration: 0.32,
      volume: 0.32,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 285 * j,
      endFreq: 68,
      duration: 0.22,
      volume: 0.22,
      attack: 0.003,
      filterType: 'lowpass',
      filterFreq: 920,
    });

    // 2. Crisp high-energy rail/plasma discharge crack & harmonic rail whip
    this.playNoise(ctx, {
      duration: 0.18,
      volume: 0.25,
      filterType: 'bandpass',
      startFreq: 4200 * j,
      endFreq: 620,
      q: 1.2,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 1480 * j,
      endFreq: 240,
      duration: 0.16,
      volume: 0.15,
      delay: 0.012,
      attack: 0.002,
      filterType: 'bandpass',
      filterFreq: 2200,
    });
  }

  // --------------------------------------------------------------------------
  // V8.0 Ancient Star-Vault Monolith Audio (Awaken & Unlock)
  // --------------------------------------------------------------------------

  public playVaultAwaken(): void {
    const ctx = this.canPlay('vault_awaken', 360);
    if (!ctx) return;

    // 1. Deep mysterious resonant monolith bass pulse (sub-drop + dark tectonic saw)
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 98.0,
      endFreq: 49.0,
      duration: 1.25,
      volume: 0.36,
      attack: 0.045,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 73.42,
      endFreq: 55.0,
      duration: 1.1,
      volume: 0.17,
      delay: 0.02,
      attack: 0.06,
      filterType: 'lowpass',
      filterFreq: 260,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 73.42,
      endFreq: 46.25,
      duration: 0.85,
      volume: 0.2,
      delay: 0.28,
      attack: 0.05,
    });

    // 2. Ancient obsidian seal resonance sweep
    this.playNoise(ctx, {
      duration: 0.68,
      volume: 0.13,
      delay: 0.04,
      filterType: 'bandpass',
      startFreq: 420,
      endFreq: 1480,
      q: 2.6,
    });

    // 3. Minor-fifth metallic shimmer (D minor / perfect fifth + glassy upper overtones)
    const shimmerNotes: ReadonlyArray<{ freq: number; delay: number; vol: number; type: OscillatorType }> = [
      { freq: 293.66, delay: 0.08, vol: 0.11, type: 'triangle' }, // D4
      { freq: 349.23, delay: 0.15, vol: 0.1, type: 'triangle' },  // F4 (minor 3rd)
      { freq: 440.0, delay: 0.22, vol: 0.12, type: 'sine' },      // A4 (perfect 5th)
      { freq: 880.0, delay: 0.28, vol: 0.075, type: 'sine' },     // A5 metallic shimmer
      { freq: 1318.51, delay: 0.35, vol: 0.055, type: 'triangle' }, // E6 fifth overtone
    ];
    for (const note of shimmerNotes) {
      this.playTone(ctx, {
        type: note.type,
        startFreq: note.freq,
        endFreq: note.freq * 1.008,
        duration: 0.96,
        volume: note.vol,
        delay: note.delay,
        attack: 0.03,
        filterType: 'bandpass',
        filterFreq: Math.min(3400, note.freq * 2.2),
      });
    }
  }

  public playVaultUnlock(): void {
    const ctx = this.canPlay('vault_unlock', 380);
    if (!ctx) return;

    // 1. Warm harmonic burst foundation (D3 + A3 golden swell + airy crystalline shimmer)
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 146.83,
      endFreq: 146.83,
      duration: 1.2,
      volume: 0.24,
      attack: 0.03,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 220.0,
      endFreq: 220.0,
      duration: 1.08,
      volume: 0.16,
      delay: 0.02,
      attack: 0.035,
      filterType: 'lowpass',
      filterFreq: 1150,
    });
    this.playNoise(ctx, {
      duration: 0.56,
      volume: 0.12,
      delay: 0.02,
      filterType: 'bandpass',
      startFreq: 1650,
      endFreq: 5200,
      q: 1.4,
    });

    // 2. Triumphant radiant golden crystalline chord arpeggio (D Major 9th ascending fanfare)
    const arpeggio = [293.66, 369.99, 440.0, 587.33, 739.99, 1174.66];
    arpeggio.forEach((freq, idx) => {
      const delay = 0.035 + idx * 0.058;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        endFreq: freq * 1.005,
        duration: 0.88 - idx * 0.04,
        volume: 0.135 - idx * 0.008,
        delay,
        attack: 0.014,
        filterType: 'lowpass',
        filterFreq: 3600,
      });
      if (idx >= 2) {
        this.playTone(ctx, {
          type: 'sine',
          startFreq: freq * 2,
          endFreq: freq * 2.01,
          duration: 0.72,
          volume: 0.055,
          delay: delay + 0.02,
          attack: 0.018,
        });
      }
    });
  }

  // --------------------------------------------------------------------------
  // V12.0 Dopamine Loops — Combo Milestones, Fever Overdrive & Wave Grades
  // --------------------------------------------------------------------------

  public playComboMilestone(count: number): void {
    const ctx = this.canPlay('combo_milestone', 140);
    if (!ctx) return;

    const notes =
      count >= 50
        ? [587.33, 880.0, 1174.66] // D5 -> A5 -> D6 royal 3-note chime
        : count >= 25
          ? [587.33, 739.99, 1174.66] // D5 -> F#5 -> D6 energetic 3-note chime
          : [587.33, 880.0]; // D5 -> A5 crisp 2-note chime

    for (let idx = 0; idx < notes.length; idx++) {
      const freq = notes[idx];
      const delay = idx * 0.055;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        endFreq: freq * 1.01,
        duration: idx === notes.length - 1 ? 0.34 : 0.2,
        volume: 0.15,
        delay,
        attack: 0.005,
        filterType: 'lowpass',
        filterFreq: 3400,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq * 2,
        duration: 0.22,
        volume: 0.06,
        delay: delay + 0.014,
        attack: 0.004,
      });
    }

    if (count >= 50) {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 1760.0,
        endFreq: 2349.32,
        duration: 0.38,
        volume: 0.08,
        delay: 0.14,
        attack: 0.006,
      });
    }
  }

  public playFeverStart(): void {
    const ctx = this.canPlay('fever_start', 240);
    if (!ctx) return;

    // 1. Sub-bass ignition punch + rising energy sweep
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 146.83,
      endFreq: 48,
      duration: 0.38,
      volume: 0.28,
      attack: 0.003,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 220.0,
      endFreq: 1760.0,
      duration: 0.34,
      volume: 0.15,
      attack: 0.01,
      filterType: 'lowpass',
      filterFreq: 2600,
    });
    this.playNoise(ctx, {
      duration: 0.32,
      volume: 0.14,
      filterType: 'bandpass',
      startFreq: 720,
      endFreq: 4200,
      q: 1.5,
    });

    // 2. High-energy D-major power-chord surge
    const powerChord = [293.66, 440.0, 587.33, 880.0, 1174.66];
    for (let idx = 0; idx < powerChord.length; idx++) {
      const freq = powerChord[idx];
      this.playTone(ctx, {
        type: idx < 2 ? 'sawtooth' : 'triangle',
        startFreq: freq,
        endFreq: freq * 1.012,
        duration: 0.56,
        volume: idx < 2 ? 0.11 : 0.125,
        delay: 0.075 + idx * 0.024,
        attack: 0.008,
        filterType: 'lowpass',
        filterFreq: 3100,
      });
    }
  }

  public playWaveGrade(grade: 'S' | 'A' | 'B'): void {
    const ctx = this.canPlay('wave_grade', 220);
    if (!ctx) return;

    if (grade === 'S') {
      // Triumphant golden D-major arpeggio + warm root foundation
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 146.83,
        duration: 0.85,
        volume: 0.2,
        attack: 0.015,
      });
      const arp = [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0];
      for (let idx = 0; idx < arp.length; idx++) {
        const freq = arp[idx];
        const delay = 0.02 + idx * 0.052;
        this.playTone(ctx, {
          type: 'triangle',
          startFreq: freq,
          endFreq: freq * 1.006,
          duration: idx === arp.length - 1 ? 0.68 : 0.38,
          volume: 0.135 - idx * 0.008,
          delay,
          attack: 0.008,
          filterType: 'lowpass',
          filterFreq: 3800,
        });
        if (idx >= 3) {
          this.playTone(ctx, {
            type: 'sine',
            startFreq: Math.min(3520, freq * 2),
            duration: 0.44,
            volume: 0.055,
            delay: delay + 0.018,
            attack: 0.01,
          });
        }
      }
      return;
    }

    if (grade === 'A') {
      // Crisp ascending chord
      const chord = [440.0, 587.33, 739.99, 880.0];
      for (let idx = 0; idx < chord.length; idx++) {
        const freq = chord[idx];
        this.playTone(ctx, {
          type: 'triangle',
          startFreq: freq,
          duration: 0.44,
          volume: 0.135,
          delay: idx * 0.052,
          attack: 0.01,
          filterType: 'lowpass',
          filterFreq: 3000,
        });
      }
      return;
    }

    // 'B' — Warm resolve
    const resolve = [293.66, 369.99, 440.0];
    for (let idx = 0; idx < resolve.length; idx++) {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: resolve[idx],
        duration: 0.46,
        volume: 0.13,
        delay: idx * 0.055,
        attack: 0.018,
        filterType: 'lowpass',
        filterFreq: 2100,
      });
    }
  }

  // --------------------------------------------------------------------------
  // V12.1 Addiction & Retention — Golden Loot Scarab, Jackpot Draft & Bounties
  // --------------------------------------------------------------------------

  public playGoldenLootSpawn(): void {
    const ctx = this.canPlay('golden_loot_spawn', 320);
    if (!ctx) return;

    // Shimmering high sparkly golden bell arpeggio (B5 -> D#6 -> F#6 -> B6 -> D#7)
    const bellNotes = [987.77, 1244.51, 1479.98, 1975.53, 2489.02];
    for (let idx = 0; idx < bellNotes.length; idx++) {
      const freq = bellNotes[idx];
      const delay = idx * 0.048;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        endFreq: freq * 1.008,
        duration: idx === bellNotes.length - 1 ? 0.56 : 0.3,
        volume: 0.125 - idx * 0.01,
        delay,
        attack: 0.004,
        filterType: 'lowpass',
        filterFreq: 4800,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: Math.min(4400, freq * 2),
        duration: 0.24,
        volume: 0.05,
        delay: delay + 0.014,
        attack: 0.003,
      });
    }

    // Airy golden glitter shimmer
    this.playNoise(ctx, {
      duration: 0.36,
      volume: 0.075,
      delay: 0.03,
      filterType: 'bandpass',
      startFreq: 3200,
      endFreq: 6800,
      q: 2.2,
    });
  }

  public playJackpotFanfare(): void {
    const ctx = this.canPlay('jackpot_fanfare', 320);
    if (!ctx) return;

    // 1. Warm triumphant root foundation (D3 + A3)
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 146.83,
      duration: 0.95,
      volume: 0.24,
      attack: 0.012,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 220.0,
      duration: 0.86,
      volume: 0.15,
      delay: 0.02,
      attack: 0.015,
      filterType: 'lowpass',
      filterFreq: 1400,
    });

    // 2. Golden D-major-9th slot-machine / treasure-chest chord burst
    const chordBurst = [587.33, 739.99, 880.0, 1108.73, 1318.51];
    for (let idx = 0; idx < chordBurst.length; idx++) {
      const freq = chordBurst[idx];
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        endFreq: freq * 1.006,
        duration: 0.72,
        volume: 0.12 - idx * 0.008,
        delay: 0.02 + idx * 0.028,
        attack: 0.006,
        filterType: 'lowpass',
        filterFreq: 4200,
      });
    }

    // 3. Celebratory high sparkle coin cascade
    const sparkles = [1479.98, 1760.0, 2217.46, 2349.32, 2959.96];
    for (let idx = 0; idx < sparkles.length; idx++) {
      const freq = sparkles[idx];
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq,
        endFreq: freq * 1.012,
        duration: idx === sparkles.length - 1 ? 0.52 : 0.26,
        volume: 0.085 - idx * 0.007,
        delay: 0.14 + idx * 0.052,
        attack: 0.003,
      });
    }

    this.playNoise(ctx, {
      duration: 0.44,
      volume: 0.095,
      delay: 0.04,
      filterType: 'bandpass',
      startFreq: 2400,
      endFreq: 6600,
      q: 1.6,
    });
  }

  public playBountyComplete(): void {
    const ctx = this.canPlay('bounty_complete', 180);
    if (!ctx) return;

    // Crisp upbeat 3-note confirmation chime (G5 -> B5 -> D6) + bright octave tail
    const notes = [783.99, 987.77, 1174.66];
    for (let idx = 0; idx < notes.length; idx++) {
      const freq = notes[idx];
      const delay = idx * 0.062;
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        endFreq: freq * 1.005,
        duration: idx === notes.length - 1 ? 0.42 : 0.2,
        volume: 0.15,
        delay,
        attack: 0.004,
        filterType: 'lowpass',
        filterFreq: 3600,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: freq * 2,
        duration: idx === notes.length - 1 ? 0.34 : 0.16,
        volume: 0.055,
        delay: delay + 0.012,
        attack: 0.003,
      });
    }
  }

  // --------------------------------------------------------------------------
  // V15.2 Signature Combat Audio — Elemental Synergies & Orbital Lock-On
  // --------------------------------------------------------------------------

  public playSynergyReaction(kind: 'brittle' | 'thermal'): void {
    const ctx = this.canPlay('synergy_reaction', 110);
    if (!ctx) return;

    const j = 0.96 + Math.random() * 0.08;

    if (kind === 'brittle') {
      // 脆裂过载: Crisp icy-electric crystalline shatter chime + glass-crack transient
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: 1480 * j,
        endFreq: 1590 * j,
        duration: 0.18,
        volume: 0.15,
        attack: 0.002,
        filterType: 'lowpass',
        filterFreq: 5600,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 2217 * j * 1.006,
        endFreq: 2385 * j * 1.006,
        duration: 0.175,
        volume: 0.125,
        delay: 0.006,
        attack: 0.002,
      });
      // High icy-electric harmonic glint
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 3136 * j,
        endFreq: 2960 * j,
        duration: 0.11,
        volume: 0.055,
        delay: 0.012,
        attack: 0.002,
      });
      // Short band-passed white-noise glass-crack transient
      this.playNoise(ctx, {
        duration: 0.07,
        volume: 0.16,
        filterType: 'bandpass',
        startFreq: 5400 * j,
        endFreq: 2600,
        q: 2.6,
      });
      return;
    }

    // 热能蒸爆: Punchy steam-vapor detonation — warm low-mid resonant sine drop + filtered hiss burst
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 190 * j,
      endFreq: 58,
      duration: 0.22,
      volume: 0.28,
      attack: 0.003,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 285 * j,
      endFreq: 92,
      duration: 0.14,
      volume: 0.11,
      attack: 0.002,
      filterType: 'lowpass',
      filterFreq: 780,
    });
    this.playNoise(ctx, {
      duration: 0.2,
      volume: 0.19,
      delay: 0.008,
      filterType: 'bandpass',
      startFreq: 1800 * j,
      endFreq: 600,
      q: 1.5,
    });
  }

  public playSuperlaserLockon(): void {
    const ctx = this.canPlay('superlaser_lockon', 450);
    if (!ctx) return;

    // 1. Rising dual-oscillator orbital capacitor harmonic sweep (0.48s swell, cleanly ending by 0.50s)
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 220,
      endFreq: 880,
      duration: 0.48,
      volume: 0.16,
      attack: 0.43,
      filterType: 'lowpass',
      filterFreq: 2200,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 330,
      endFreq: 1320,
      duration: 0.48,
      volume: 0.13,
      attack: 0.43,
      filterType: 'lowpass',
      filterFreq: 3400,
    });
    // Low-end capacitor charge foundation leading seamlessly into playSuperlaserFire()
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 110,
      endFreq: 220,
      duration: 0.48,
      volume: 0.15,
      attack: 0.42,
    });

    // 2. Crisp 2-pulse orbital telemetry lock chirps at ~0.18s and ~0.36s
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1760,
      endFreq: 1975.53,
      duration: 0.055,
      volume: 0.13,
      delay: 0.18,
      attack: 0.003,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 2217.46,
      endFreq: 2637.02,
      duration: 0.075,
      volume: 0.16,
      delay: 0.36,
      attack: 0.003,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1318.51,
      endFreq: 1760,
      duration: 0.065,
      volume: 0.07,
      delay: 0.36,
      attack: 0.003,
      filterType: 'lowpass',
      filterFreq: 4200,
    });
  }

  public playPrepCountdownTick(secondsLeft: number): void {
    const ctx = this.canPlay('prep_countdown_tick', 400);
    if (!ctx) return;

    if (secondsLeft >= 4) {
      // Soft crisp single sonar ping (D5 = 587.33 Hz)
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 587.33,
        duration: 0.08,
        volume: 0.085,
        attack: 0.002,
      });
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: 587.33,
        duration: 0.055,
        volume: 0.024,
        attack: 0.002,
        filterType: 'lowpass',
        filterFreq: 1800,
      });
      return;
    }

    if (secondsLeft >= 2) {
      // Tighter, elevated tactical radar pulse (G5 784 Hz -> A5 880 Hz)
      const vol = secondsLeft <= 2 ? 0.12 : 0.11;
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 784,
        endFreq: 880,
        duration: 0.09,
        volume: vol,
        attack: 0.002,
      });
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: 1174.66,
        endFreq: 1318.51,
        duration: 0.065,
        volume: 0.03,
        attack: 0.002,
        filterType: 'lowpass',
        filterFreq: 2600,
      });
      return;
    }

    // Imminent wave breach (secondsLeft <= 1): crisp double-pip warning chirp (C6 1046.5 Hz + fifth G6 1568 Hz)
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1046.5,
      duration: 0.065,
      volume: 0.125,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1046.5,
      duration: 0.045,
      volume: 0.032,
      attack: 0.002,
      filterType: 'lowpass',
      filterFreq: 3000,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1046.5,
      duration: 0.13,
      volume: 0.145,
      delay: 0.075,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1568,
      duration: 0.13,
      volume: 0.072,
      delay: 0.075,
      attack: 0.002,
      filterType: 'lowpass',
      filterFreq: 3800,
    });
  }

  // --------------------------------------------------------------------------
  // Clean Shutdown / Disposal
  // --------------------------------------------------------------------------

  public dispose(): void {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    try {
      this.windNode?.stop();
      this.padOscA?.stop();
      this.padOscB?.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    this.windNode = null;
    this.padOscA = null;
    this.padOscB = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

import type { GameSettings } from '../types/game';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private currentMood: 'lobby' | 'high' | 'dark' | 'none' = 'none';
  private chordIndex = 0;
  private arpIndex = 0;
  private autoUnlockBound = false;

  private settings: GameSettings = {
    graphicsQuality: 'high',
    shadowsAndFog: true,
    fpsLimit: 60,
    masterVolume: 0.75,
    bgmVolume: 0.45,
    sfxVolume: 0.8,
    muted: false,
    cameraSensitivity: 1.0,
    autoLockTarget: true,
    showFloatingDamage: true,
  };

  constructor() {
    this.bindFirstInteractionUnlock();
  }

  private bindFirstInteractionUnlock() {
    if (this.autoUnlockBound || typeof window === 'undefined') return;
    this.autoUnlockBound = true;
    const unlock = () => {
      this.init();
      if (this.currentMood !== 'none' && this.bgmTimer === null) {
        this.startBgm(this.currentMood);
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public init() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate 1.5s white noise buffer for swords, explosions, and steps
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public updateSettings(next: GameSettings) {
    this.settings = next;
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.05);
    this.bgmGain.gain.setTargetAtTime(this.settings.bgmVolume * 0.42, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.85, now, 0.05);
  }

  public startBgm(mood: 'lobby' | 'high' | 'dark') {
    this.init();
    if (this.currentMood === mood && this.bgmTimer !== null) return;
    this.currentMood = mood;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }

    // Epic minor orchestral chord progressions (Hz)
    const progressions: Record<'lobby' | 'high' | 'dark', number[][]> = {
      lobby: [
        [220.0, 261.63, 329.63, 440.0], // Am
        [174.61, 220.0, 261.63, 349.23], // F
        [130.81, 196.0, 261.63, 329.63], // C
        [164.81, 246.94, 329.63, 392.0], // Em
      ],
      high: [
        [196.0, 246.94, 293.66, 392.0], // G
        [164.81, 196.0, 246.94, 329.63], // Em
        [130.81, 164.81, 196.0, 261.63], // C
        [146.83, 220.0, 293.66, 369.99], // D
      ],
      dark: [
        [146.83, 174.61, 220.0, 293.66], // Dm
        [116.54, 174.61, 233.08, 293.66], // Bb
        [130.81, 155.56, 196.0, 261.63], // Cm
        [110.0, 164.81, 207.65, 277.18], // A / dark tension
      ],
    };

    const tickMusic = () => {
      if (!this.ctx || !this.bgmGain || this.settings.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const chords = progressions[mood];
      const chord = chords[this.chordIndex % chords.length];

      // Trigger polyphonic warm orchestral pad every 4 beats
      if (this.arpIndex % 4 === 0) {
        const padFilter = this.ctx.createBiquadFilter();
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(mood === 'dark' ? 520 : 880, now);
        padFilter.connect(this.bgmGain);

        chord.forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(idx === 0 ? freq * 0.5 : freq, now);
          osc.detune.setValueAtTime((idx - 1.5) * 6, now);

          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.055, now + 0.9);
          g.gain.exponentialRampToValueAtTime(0.001, now + 3.4);

          osc.connect(g);
          g.connect(padFilter);
          osc.start(now);
          osc.stop(now + 3.5);
        });
        this.chordIndex++;
      }

      // Harp / Celestial bell arpeggio note
      const arpFreq = chord[this.arpIndex % chord.length] * (this.arpIndex % 2 === 1 ? 2 : 1);
      const arpOsc = this.ctx.createOscillator();
      const arpGain = this.ctx.createGain();
      arpOsc.type = 'sine';
      arpOsc.frequency.setValueAtTime(arpFreq, now);
      arpGain.gain.setValueAtTime(0.001, now);
      arpGain.gain.linearRampToValueAtTime(0.085, now + 0.025);
      arpGain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      arpOsc.connect(arpGain);
      arpGain.connect(this.bgmGain);
      arpOsc.start(now);
      arpOsc.stop(now + 1.15);

      this.arpIndex++;
    };

    tickMusic();
    this.bgmTimer = window.setInterval(tickMusic, mood === 'dark' ? 840 : 760);
  }

  public stopBgm() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.currentMood = 'none';
  }

  public playSfx(
    type:
      | 'slash'
      | 'hit'
      | 'magic'
      | 'explosion'
      | 'heal'
      | 'dash'
      | 'coin'
      | 'step'
      | 'gacha'
      | 'legendary'
      | 'chestRiser'
      | 'click'
      | 'warning'
      | 'revive'
  ) {
    this.init();
    if (!this.ctx || !this.sfxGain || this.settings.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    switch (type) {
      case 'click': {
        // Subtle mechanical UI click
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }

      case 'slash': {
        // Bandpass white-noise fast frequency sweep (authentic blade whoosh)
        if (!this.noiseBuffer) break;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(2.6, now);
        bp.frequency.setValueAtTime(2400, now);
        bp.frequency.exponentialRampToValueAtTime(380, now + 0.16);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.36, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.19);
        break;
      }

      case 'hit': {
        // Metallic clang + impact thud when blade hits monster
        const thud = this.ctx.createOscillator();
        const thudGain = this.ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(150, now);
        thud.frequency.exponentialRampToValueAtTime(42, now + 0.12);
        thudGain.gain.setValueAtTime(0.32, now);
        thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        thud.connect(thudGain);
        thudGain.connect(this.sfxGain);
        thud.start(now);
        thud.stop(now + 0.14);

        [1180, 1790].forEach((freq) => {
          if (!this.ctx || !this.sfxGain) return;
          const clang = this.ctx.createOscillator();
          const cGain = this.ctx.createGain();
          clang.type = 'triangle';
          clang.frequency.setValueAtTime(freq, now);
          cGain.gain.setValueAtTime(0.12, now);
          cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          clang.connect(cGain);
          cGain.connect(this.sfxGain);
          clang.start(now);
          clang.stop(now + 0.15);
        });
        break;
      }

      case 'dash': {
        if (this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(450, now);
          hp.frequency.exponentialRampToValueAtTime(1600, now + 0.18);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.24, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          src.connect(hp);
          hp.connect(g);
          g.connect(this.sfxGain);
          src.start(now);
          src.stop(now + 0.22);
        }
        break;
      }

      case 'magic': {
        // High crystalline shimmer + sub pulse
        [660, 990, 1320].forEach((freq, idx) => {
          if (!this.ctx || !this.sfxGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.035);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.28);
          g.gain.setValueAtTime(0.13, now + idx * 0.035);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + idx * 0.035);
          osc.stop(now + 0.36);
        });
        break;
      }

      case 'explosion': {
        // Sub-bass drop (120Hz -> 30Hz) + filtered noise burst + high shimmer
        const sub = this.ctx.createOscillator();
        const subG = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(120, now);
        sub.frequency.exponentialRampToValueAtTime(30, now + 0.42);
        subG.gain.setValueAtTime(0.45, now);
        subG.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        sub.connect(subG);
        subG.connect(this.sfxGain);
        sub.start(now);
        sub.stop(now + 0.48);

        if (this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(1400, now);
          lp.frequency.exponentialRampToValueAtTime(140, now + 0.45);
          const nG = this.ctx.createGain();
          nG.gain.setValueAtTime(0.38, now);
          nG.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          src.connect(lp);
          lp.connect(nG);
          nG.connect(this.sfxGain);
          src.start(now);
          src.stop(now + 0.48);
        }

        const shimmer = this.ctx.createOscillator();
        const shimG = this.ctx.createGain();
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(1760, now);
        shimmer.frequency.exponentialRampToValueAtTime(2637, now + 0.3);
        shimG.gain.setValueAtTime(0.09, now);
        shimG.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        shimmer.connect(shimG);
        shimG.connect(this.sfxGain);
        shimmer.start(now);
        shimmer.stop(now + 0.38);
        break;
      }

      case 'step': {
        // Short low-pass footstep thud synced to stride cycle
        if (this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(240 + Math.random() * 60, now);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.14, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
          src.connect(lp);
          lp.connect(g);
          g.connect(this.sfxGain);
          src.start(now);
          src.stop(now + 0.075);
        }
        break;
      }

      case 'coin': {
        // Two-tone harmonic chime: B5 (987.77Hz) then E6 (1318.51Hz)
        [987.77, 1318.51].forEach((freq, i) => {
          if (!this.ctx || !this.sfxGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.065);
          g.gain.setValueAtTime(0.18, now + i * 0.065);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.24);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + i * 0.065);
          osc.stop(now + i * 0.065 + 0.26);
        });
        break;
      }

      case 'heal':
      case 'revive': {
        const notes = type === 'revive' ? [440, 554.37, 659.25, 880] : [523.25, 659.25, 783.99];
        notes.forEach((freq, i) => {
          if (!this.ctx || !this.sfxGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.07);
          g.gain.setValueAtTime(0.16, now + i * 0.07);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.35);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + i * 0.07);
          osc.stop(now + i * 0.07 + 0.38);
        });
        break;
      }

      case 'gacha': {
        // Tension riser sweep + mystic reveal chord
        const riser = this.ctx.createOscillator();
        const rG = this.ctx.createGain();
        riser.type = 'sawtooth';
        riser.frequency.setValueAtTime(220, now);
        riser.frequency.exponentialRampToValueAtTime(880, now + 0.36);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1400, now);
        rG.gain.setValueAtTime(0.02, now);
        rG.gain.linearRampToValueAtTime(0.16, now + 0.32);
        rG.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        riser.connect(lp);
        lp.connect(rG);
        rG.connect(this.sfxGain);
        riser.start(now);
        riser.stop(now + 0.44);

        [523.25, 659.25, 783.99].forEach((f, i) => {
          if (!this.ctx || !this.sfxGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + 0.36 + i * 0.06);
          g.gain.setValueAtTime(0.15, now + 0.36 + i * 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + 0.36 + i * 0.06);
          osc.stop(now + 0.8);
        });
        break;
      }

      case 'legendary': {
        // Dramatic riser + golden fanfare
        const riser = this.ctx.createOscillator();
        const rG = this.ctx.createGain();
        riser.type = 'triangle';
        riser.frequency.setValueAtTime(196, now);
        riser.frequency.exponentialRampToValueAtTime(1046.5, now + 0.42);
        rG.gain.setValueAtTime(0.04, now);
        rG.gain.linearRampToValueAtTime(0.2, now + 0.38);
        rG.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        riser.connect(rG);
        rG.connect(this.sfxGain);
        riser.start(now);
        riser.stop(now + 0.52);

        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
          if (!this.ctx || !this.sfxGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + 0.38 + i * 0.08);
          g.gain.setValueAtTime(0.22, now + 0.38 + i * 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + 0.38 + i * 0.08);
          osc.stop(now + 1.2);
        });
        break;
      }

      case 'chestRiser': {
        // 1.4s cinematic mystic chest rumble + ascending harmonic riser
        const sub = this.ctx.createOscillator();
        const subG = this.ctx.createGain();
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(72, now);
        sub.frequency.exponentialRampToValueAtTime(290, now + 1.35);
        subG.gain.setValueAtTime(0.03, now);
        subG.gain.linearRampToValueAtTime(0.22, now + 1.25);
        subG.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
        sub.connect(subG);
        subG.connect(this.sfxGain);
        sub.start(now);
        sub.stop(now + 1.48);

        const shimmer = this.ctx.createOscillator();
        const shimG = this.ctx.createGain();
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(240, now);
        shimmer.frequency.exponentialRampToValueAtTime(1180, now + 1.38);
        shimG.gain.setValueAtTime(0.015, now);
        shimG.gain.linearRampToValueAtTime(0.16, now + 1.3);
        shimG.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
        shimmer.connect(shimG);
        shimG.connect(this.sfxGain);
        shimmer.start(now);
        shimmer.stop(now + 1.48);
        break;
      }

      case 'warning': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.linearRampToValueAtTime(160, now + 0.25);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.28);
        break;
      }
    }
  }
}

export const soundEngine = new SoundManager();

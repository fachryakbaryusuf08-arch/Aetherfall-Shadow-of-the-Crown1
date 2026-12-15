import type { GameSettings } from '../types/game';

export type FootstepSurface = 'stone' | 'grass' | 'ice' | 'water' | 'boss';

const BGM_URLS = {
  lobby:
    'https://dbiyltlybzxzqdzoedmh.supabase.co/storage/v1/object/public/game-assets/the_last_sovereign_s_prayer.mp3',
  battle:
    'https://dbiyltlybzxzqdzoedmh.supabase.co/storage/v1/object/public/game-assets/iron_against_the_hide.mp3',
} as const;

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private bossTimer: number | null = null;
  private currentMood: 'lobby' | 'high' | 'dark' | 'none' = 'none';
  private chordIndex = 0;
  private arpIndex = 0;
  private bossBeatIndex = 0;
  private bossActive = false;
  private bossEnraged = false;
  private autoUnlockBound = false;

  private audioTracks: Partial<Record<'lobby' | 'battle', HTMLAudioElement>> = {};
  private failedTracks: Set<'lobby' | 'battle'> = new Set();
  private activeStreamKey: 'lobby' | 'battle' | null = null;
  private fadeTimer: number | null = null;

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
    buttonScale: 1.2,
    buttonOpacity: 0.95,
    edgePadding: 16,
  };

  constructor() {
    this.bindFirstInteractionUnlock();
  }

  private bindFirstInteractionUnlock() {
    if (this.autoUnlockBound || typeof window === 'undefined') return;
    this.autoUnlockBound = true;
    const unlock = () => {
      this.init();
      if (this.currentMood !== 'none') {
        this.ensureActivePlayback();
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public init() {
    if (typeof window === 'undefined') return;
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
    this.settings = { ...this.settings, ...next };
    this.applyVolumes();
  }

  private targetStreamVolume(): number {
    if (this.settings.muted) return 0;
    const bossDuck = this.bossActive ? 0.78 : 1.0;
    return Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.bgmVolume * 0.72 * bossDuck));
  }

  private applyVolumes() {
    if (this.ctx && this.masterGain && this.bgmGain && this.sfxGain) {
      const now = this.ctx.currentTime;
      const master = this.settings.muted ? 0 : this.settings.masterVolume;
      this.masterGain.gain.setTargetAtTime(master, now, 0.05);
      this.bgmGain.gain.setTargetAtTime(this.settings.bgmVolume * 0.42, now, 0.05);
      this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.88, now, 0.05);
    }

    if (this.activeStreamKey) {
      const activeAudio = this.audioTracks[this.activeStreamKey];
      if (activeAudio && !this.failedTracks.has(this.activeStreamKey)) {
        activeAudio.muted = this.settings.muted;
        activeAudio.volume = this.targetStreamVolume();
      }
    }
  }

  private getOrCreateAudioTrack(key: 'lobby' | 'battle'): HTMLAudioElement | null {
    if (typeof Audio === 'undefined' || this.failedTracks.has(key)) return null;
    const existing = this.audioTracks[key];
    if (existing) return existing;

    const audio = new Audio(BGM_URLS[key]);
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = 0;
    audio.addEventListener('error', () => {
      this.failedTracks.add(key);
      if (this.activeStreamKey === key && this.currentMood !== 'none') {
        this.startSynthBgmLoop(this.currentMood);
      }
    });
    this.audioTracks[key] = audio;
    return audio;
  }

  private runVolumeCrossfade(targetKey: 'lobby' | 'battle') {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }

    const otherKey: 'lobby' | 'battle' = targetKey === 'lobby' ? 'battle' : 'lobby';
    const targetAudio = this.audioTracks[targetKey];
    const otherAudio = this.audioTracks[otherKey];

    this.fadeTimer = window.setInterval(() => {
      const goalVol = this.targetStreamVolume();
      let done = true;

      if (targetAudio && !this.failedTracks.has(targetKey)) {
        const diff = goalVol - targetAudio.volume;
        if (Math.abs(diff) > 0.02) {
          targetAudio.volume = Math.max(0, Math.min(1, targetAudio.volume + diff * 0.25));
          done = false;
        } else {
          targetAudio.volume = goalVol;
        }
      }

      if (otherAudio && !otherAudio.paused) {
        if (otherAudio.volume > 0.02) {
          otherAudio.volume = Math.max(0, otherAudio.volume - 0.08);
          done = false;
        } else {
          otherAudio.volume = 0;
          otherAudio.pause();
        }
      }

      if (done && this.fadeTimer !== null) {
        window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
    }, 60);
  }

  private ensureActivePlayback() {
    if (this.currentMood === 'none') return;
    const streamKey: 'lobby' | 'battle' = this.currentMood === 'lobby' ? 'lobby' : 'battle';
    this.activeStreamKey = streamKey;

    if (!this.failedTracks.has(streamKey)) {
      const audio = this.getOrCreateAudioTrack(streamKey);
      if (audio) {
        audio.muted = this.settings.muted;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this.stopSynthBgmLoop();
              this.runVolumeCrossfade(streamKey);
            })
            .catch(() => {
              // Autoplay blocked or network issue: run subtle synth until interaction unlocks or fallback holds
              this.startSynthBgmLoop(this.currentMood === 'none' ? 'lobby' : this.currentMood);
            });
          return;
        }
      }
    }

    this.startSynthBgmLoop(this.currentMood);
  }

  public startBgm(mood: 'lobby' | 'high' | 'dark') {
    this.init();
    if (this.currentMood === mood && (this.activeStreamKey || this.bgmTimer !== null)) {
      this.applyVolumes();
      return;
    }
    this.currentMood = mood;
    this.ensureActivePlayback();
  }

  private stopSynthBgmLoop() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startSynthBgmLoop(mood: 'lobby' | 'high' | 'dark') {
    this.stopSynthBgmLoop();

    const progressions: Record<'lobby' | 'high' | 'dark', number[][]> = {
      lobby: [
        [220.0, 261.63, 329.63, 440.0],
        [174.61, 220.0, 261.63, 349.23],
        [130.81, 196.0, 261.63, 329.63],
        [164.81, 246.94, 329.63, 392.0],
      ],
      high: [
        [196.0, 246.94, 293.66, 392.0],
        [164.81, 196.0, 246.94, 329.63],
        [130.81, 164.81, 196.0, 261.63],
        [146.83, 220.0, 293.66, 369.99],
      ],
      dark: [
        [146.83, 174.61, 220.0, 293.66],
        [116.54, 174.61, 233.08, 293.66],
        [130.81, 155.56, 196.0, 261.63],
        [110.0, 164.81, 207.65, 277.18],
      ],
    };

    const tickMusic = () => {
      if (!this.ctx || !this.bgmGain || this.settings.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const chords = progressions[mood];
      const chord = chords[this.chordIndex % chords.length];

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
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.05, now + 0.9);
          g.gain.exponentialRampToValueAtTime(0.001, now + 3.4);

          osc.connect(g);
          g.connect(padFilter);
          osc.start(now);
          osc.stop(now + 3.5);
        });
        this.chordIndex++;
      }

      const arpFreq = chord[this.arpIndex % chord.length] * (this.arpIndex % 2 === 1 ? 2 : 1);
      const arpOsc = this.ctx.createOscillator();
      const arpGain = this.ctx.createGain();
      arpOsc.type = 'sine';
      arpOsc.frequency.setValueAtTime(arpFreq, now);
      arpGain.gain.setValueAtTime(0.001, now);
      arpGain.gain.linearRampToValueAtTime(0.075, now + 0.025);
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

  public setBossOrchestra(active: boolean, enraged = false) {
    if (this.bossActive === active && this.bossEnraged === enraged) return;
    this.bossActive = active;
    this.bossEnraged = enraged;
    this.applyVolumes();

    if (this.bossTimer !== null) {
      window.clearInterval(this.bossTimer);
      this.bossTimer = null;
    }

    if (!active) return;
    this.init();

    const tickBossLayer = () => {
      if (!this.ctx || !this.bgmGain || this.settings.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const beat = this.bossBeatIndex++;

      // Timpani low pulse
      if (beat % 2 === 0 || (this.bossEnraged && beat % 2 === 1)) {
        const timp = this.ctx.createOscillator();
        const tGain = this.ctx.createGain();
        timp.type = 'sine';
        timp.frequency.setValueAtTime(this.bossEnraged ? 96 : 82, now);
        timp.frequency.exponentialRampToValueAtTime(38, now + 0.28);
        tGain.gain.setValueAtTime(beat % 4 === 0 ? 0.24 : 0.14, now);
        tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        timp.connect(tGain);
        tGain.connect(this.bgmGain);
        timp.start(now);
        timp.stop(now + 0.34);
      }

      // Low brass + dramatic strings swell every 4 beats
      if (beat % 4 === 0) {
        const root = this.bossEnraged ? 110 : 98;
        const brassFilter = this.ctx.createBiquadFilter();
        brassFilter.type = 'lowpass';
        brassFilter.frequency.setValueAtTime(this.bossEnraged ? 780 : 540, now);
        brassFilter.connect(this.bgmGain);

        [root, root * 1.5, root * 2.38].forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = idx === 2 ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.12 : 0.055, now + 0.18);
          g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
          osc.connect(g);
          g.connect(brassFilter);
          osc.start(now);
          osc.stop(now + 1.45);
        });
      }
    };

    tickBossLayer();
    this.bossTimer = window.setInterval(tickBossLayer, enraged ? 440 : 620);
  }

  public stopBgm() {
    this.stopSynthBgmLoop();
    this.setBossOrchestra(false, false);
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    (['lobby', 'battle'] as const).forEach((k) => {
      const a = this.audioTracks[k];
      if (a) {
        a.pause();
        a.volume = 0;
      }
    });
    this.activeStreamKey = null;
    this.currentMood = 'none';
  }

  public playFootstep(surface: FootstepSurface = 'stone') {
    this.init();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    if (surface === 'grass') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920 + Math.random() * 240, now);
      filter.Q.setValueAtTime(1.4, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (surface === 'ice') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1600 + Math.random() * 400, now);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    } else if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650 + Math.random() * 350, now);
      filter.Q.setValueAtTime(0.9, now);
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    } else if (surface === 'boss') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190 + Math.random() * 50, now);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    } else {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320 + Math.random() * 80, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    }

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playSfx(
    type:
      | 'slash'
      | 'hit'
      | 'critClang'
      | 'shieldBlock'
      | 'magic'
      | 'explosion'
      | 'ultimate'
      | 'heal'
      | 'dash'
      | 'coin'
      | 'step'
      | 'gacha'
      | 'legendary'
      | 'chestRiser'
      | 'click'
      | 'warning'
      | 'revive',
    opts?: { comboStep?: 1 | 2 | 3; surface?: FootstepSurface }
  ) {
    if (type === 'step') {
      this.playFootstep(opts?.surface || 'stone');
      return;
    }

    this.init();
    if (!this.ctx || !this.sfxGain || this.settings.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    switch (type) {
      case 'click': {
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
        if (!this.noiseBuffer) break;
        const step = opts?.comboStep || 1;
        const pitchMult = step === 3 ? 1.24 : step === 2 ? 1.08 : 0.95;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(2.6, now);
        bp.frequency.setValueAtTime(2200 * pitchMult, now);
        bp.frequency.exponentialRampToValueAtTime(340 * pitchMult, now + 0.16);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(step === 3 ? 0.42 : 0.34, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.19);
        break;
      }

      case 'hit':
      case 'critClang': {
        const isCrit = type === 'critClang';
        const thud = this.ctx.createOscillator();
        const thudGain = this.ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(isCrit ? 190 : 150, now);
        thud.frequency.exponentialRampToValueAtTime(38, now + (isCrit ? 0.17 : 0.12));
        thudGain.gain.setValueAtTime(isCrit ? 0.42 : 0.32, now);
        thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        thud.connect(thudGain);
        thudGain.connect(this.sfxGain);
        thud.start(now);
        thud.stop(now + 0.19);

        const freqs = isCrit ? [1420, 2140, 2860] : [1180, 1790];
        freqs.forEach((freq) => {
          if (!this.ctx || !this.sfxGain) return;
          const clang = this.ctx.createOscillator();
          const cGain = this.ctx.createGain();
          clang.type = 'triangle';
          clang.frequency.setValueAtTime(freq, now);
          cGain.gain.setValueAtTime(isCrit ? 0.16 : 0.11, now);
          cGain.gain.exponentialRampToValueAtTime(0.001, now + (isCrit ? 0.22 : 0.14));
          clang.connect(cGain);
          cGain.connect(this.sfxGain);
          clang.start(now);
          clang.stop(now + 0.24);
        });
        break;
      }

      case 'shieldBlock': {
        [520, 880, 1340].forEach((freq, i) => {
          if (!this.ctx || !this.sfxGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = i === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.2);
          g.gain.setValueAtTime(0.16, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now);
          osc.stop(now + 0.24);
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

      case 'ultimate': {
        // Dramatic sub impact + ascending orchestral power chord + bell ring
        const sub = this.ctx.createOscillator();
        const subG = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(140, now);
        sub.frequency.exponentialRampToValueAtTime(28, now + 0.72);
        subG.gain.setValueAtTime(0.55, now);
        subG.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
        sub.connect(subG);
        subG.connect(this.sfxGain);
        sub.start(now);
        sub.stop(now + 0.8);

        [220, 329.63, 440, 659.25, 880].forEach((freq, i) => {
          if (!this.ctx || !this.sfxGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = i < 2 ? 'sawtooth' : 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.045);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.8);
          g.gain.setValueAtTime(0.01, now + i * 0.045);
          g.gain.linearRampToValueAtTime(i < 2 ? 0.14 : 0.18, now + i * 0.045 + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + i * 0.045);
          osc.stop(now + 1.0);
        });
        break;
      }

      case 'coin': {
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

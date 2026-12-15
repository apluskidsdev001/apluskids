export type FootstepSurface = "dirt" | "stone" | "grass" | "woodland";

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private breezeSource: AudioBufferSourceNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private brookGain: GainNode | null = null;
  private brookFilter: BiquadFilterNode | null = null;
  private brookSource: AudioBufferSourceNode | null = null;

  private muted: boolean;
  private volume: number;
  private ambienceRequested = false;
  private dawnMode = true;
  private birdChirpTimer = 3.8;
  private owlHootTimer = 8.5;
  private breezePhase = 0;
  private brookProximity = 0;
  private woodlandDepth = 0;
  private nearAncientTree = false;
  private surface: FootstepSurface = "dirt";
  private coinCombo = 0;
  private lastCoinTime = 0;
  private lastStepTime = 0;

  constructor(muted: boolean, volume: number) {
    this.muted = muted;
    this.volume = volume;
  }

  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => undefined);
    }
    if (this.ambienceRequested) {
      this.ensureDawnAmbienceNodes();
      this.updateAmbienceGain();
    }
  }

  setDawnMode(enabled: boolean): void {
    this.dawnMode = enabled;
    this.updateAmbienceGain();
  }

  setAmbienceActive(active: boolean): void {
    this.ambienceRequested = active;
    if (active && this.ctx) {
      this.ensureDawnAmbienceNodes();
    }
    this.updateAmbienceGain();
  }

  /** Feeds real-world positional sound context (surface material, stream proximity, woodland depth). */
  setEnvironmentContext(
    surface: FootstepSurface,
    brookProximity: number,
    woodlandDepth: number,
    nearAncientTree: boolean,
  ): void {
    this.surface = surface;
    this.brookProximity = Math.max(0, Math.min(1, brookProximity));
    this.woodlandDepth = Math.max(0, Math.min(1, woodlandDepth));
    this.nearAncientTree = nearAncientTree;
  }

  private ensureDawnAmbienceNodes(): void {
    if (!this.ctx || !this.masterGain || this.breezeSource) return;
    try {
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 4;

      // 1. Soft pink-filtered dawn valley wind / foliage rustle
      const windBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = windBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.042;
        b6 = white * 0.115926;
      }
      const fadeSamples = Math.floor(sampleRate * 0.18);
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const tailIdx = len - fadeSamples + i;
        data[i] = data[i] * t + data[tailIdx] * (1 - t);
      }

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = windBuffer;
      windSrc.loop = true;

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = "lowpass";
      windFilter.frequency.value = 360;
      windFilter.Q.value = 0.9;

      const windGain = this.ctx.createGain();
      windGain.gain.value = 0.0001;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this.masterGain);
      windSrc.start();

      this.breezeSource = windSrc;
      this.breezeFilter = windFilter;
      this.ambienceGain = windGain;

      // 2. Positional babbling woodland brook / river murmur (bandpass-filtered water shimmer)
      const brookSrc = this.ctx.createBufferSource();
      brookSrc.buffer = windBuffer;
      brookSrc.loop = true;

      const brookFilter = this.ctx.createBiquadFilter();
      brookFilter.type = "bandpass";
      brookFilter.frequency.value = 920;
      brookFilter.Q.value = 1.4;

      const brookGain = this.ctx.createGain();
      brookGain.gain.value = 0.0001;

      brookSrc.connect(brookFilter);
      brookFilter.connect(brookGain);
      brookGain.connect(this.masterGain);
      brookSrc.start();

      this.brookSource = brookSrc;
      this.brookFilter = brookFilter;
      this.brookGain = brookGain;
    } catch {
      // Ignore if AudioContext cannot start background nodes yet
    }
  }

  private updateAmbienceGain(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const baseWind = this.dawnMode ? 0.18 + this.woodlandDepth * 0.06 : 0.1;
    const target = this.ambienceRequested && !this.muted ? baseWind : 0.0001;
    this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.28);

    if (this.brookGain) {
      const brookTarget =
        this.ambienceRequested && !this.muted && this.dawnMode
          ? Math.max(0.0001, this.brookProximity * 0.22)
          : 0.0001;
      this.brookGain.gain.setTargetAtTime(brookTarget, this.ctx.currentTime, 0.22);
    }
  }

  /** Modulates dawn wind, babbling brook & multi-voice morning birdsong/owl ambience while playing. */
  updateAmbience(dt: number, active: boolean): void {
    if (!active || !this.ctx || this.ctx.state !== "running" || this.muted) return;

    this.breezePhase += dt * 0.38;
    if (this.breezeFilter) {
      const baseFreq = 280 + this.woodlandDepth * 140;
      const freq = baseFreq + Math.sin(this.breezePhase) * 110 + Math.cos(this.breezePhase * 0.6) * 50;
      this.breezeFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.25);
    }
    if (this.brookFilter && this.brookProximity > 0.02) {
      const waterFreq = 780 + Math.sin(this.breezePhase * 3.1) * 260;
      this.brookFilter.frequency.setTargetAtTime(waterFreq, this.ctx.currentTime, 0.15);
    }
    this.updateAmbienceGain();

    if (this.dawnMode) {
      this.birdChirpTimer -= dt;
      if (this.birdChirpTimer <= 0) {
        this.birdChirpTimer = 5.2 + Math.random() * 5.2;
        this.playNaturalBirdsong();
      }
      if (this.nearAncientTree) {
        this.owlHootTimer -= dt;
        if (this.owlHootTimer <= 0) {
          this.owlHootTimer = 11.0 + Math.random() * 7.0;
          this.playDistantOwlHoot();
        }
      }
    }
  }

  private playNaturalBirdsong(): void {
    const roll = Math.random();
    if (roll < 0.45) {
      // Soft morning bluebird trill
      const base = 1950 + Math.random() * 480;
      this.playTone(base, base * 1.26, 0.085, 0.022, "sine", 0);
      this.playTone(base * 1.18, base * 0.94, 0.1, 0.018, "sine", 0.1);
      this.playTone(base * 1.06, base * 1.34, 0.09, 0.017, "sine", 0.23);
    } else if (roll < 0.8) {
      // Gentle two-note woodland finch call
      const base = 2400 + Math.random() * 350;
      this.playTone(base, base * 0.86, 0.09, 0.016, "sine", 0);
      this.playTone(base * 1.04, base * 1.18, 0.11, 0.015, "sine", 0.16);
    } else {
      // Soft warm distant dawn dove coo
      this.playTone(540, 490, 0.28, 0.016, "sine", 0);
      this.playTone(495, 465, 0.34, 0.014, "sine", 0.34);
    }
  }

  private playDistantOwlHoot(): void {
    this.playTone(410, 365, 0.26, 0.024, "sine", 0);
    this.playTone(375, 340, 0.42, 0.022, "sine", 0.34);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    this.updateAmbienceGain();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private ready(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== "running") return null;
    return { ctx: this.ctx, out: this.masterGain };
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    type: OscillatorType = "triangle",
    delay = 0,
  ): void {
    const audio = this.ready();
    if (!audio) return;
    const now = audio.ctx.currentTime + delay;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJump(): void {
    this.playTone(240, 480, 0.14, 0.12, "sine");
    this.playTone(360, 620, 0.1, 0.05, "triangle", 0.02);
  }

  playLand(intensity = 0.5): void {
    const peak = Math.min(0.18, 0.07 + intensity * 0.1);
    const freq = this.surface === "stone" ? 165 : this.surface === "grass" ? 110 : 128;
    this.playTone(freq, 52, 0.1, peak, "sine");
  }

  playFootstep(running: boolean): void {
    const audio = this.ready();
    if (!audio) return;
    const now = performance.now();
    const minInterval = running ? 255 : 390;
    if (now - this.lastStepTime < minInterval) return;
    this.lastStepTime = now;
    const jitter = 0.92 + Math.random() * 0.16;

    if (this.surface === "stone") {
      this.playTone((running ? 235 : 195) * jitter, 98, 0.045, running ? 0.052 : 0.036, "triangle");
    } else if (this.surface === "grass" || this.surface === "woodland") {
      this.playTone((running ? 132 : 108) * jitter, 62, 0.065, running ? 0.038 : 0.025, "sine");
    } else {
      this.playTone((running ? 162 : 134) * jitter, 68, 0.055, running ? 0.048 : 0.032, "triangle");
    }
  }

  playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinTime < 1400) {
      this.coinCombo = Math.min(8, this.coinCombo + 1);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinTime = now;
    const semitoneFactor = Math.pow(2, this.coinCombo / 12);
    const base = 660 * semitoneFactor;
    this.playTone(base, base * 1.01, 0.13, 0.16, "triangle", 0);
    this.playTone(base * 1.5, base * 1.51, 0.22, 0.14, "sine", 0.055);
  }

  playCheckpoint(): void {
    const notes = [440.0, 554.37, 659.25, 880.0];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq * 1.004, 0.34, 0.12, "triangle", i * 0.075);
      this.playTone(freq * 0.5, freq * 0.5, 0.36, 0.055, "sine", i * 0.075);
    });
  }

  playGlimmerDiscovery(): void {
    const notes = [587.33, 739.99, 880.0];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq * 1.008, 0.45, 0.09, "sine", i * 0.11);
    });
  }

  playGlimmerInspect(): void {
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
    chord.forEach((freq, i) => {
      this.playTone(freq, freq * 1.003, 0.58, 0.11, "sine", i * 0.085);
      this.playTone(freq * 0.5, freq * 0.5, 0.62, 0.045, "triangle", i * 0.085);
    });
  }

  playLanternPulse(): void {
    const chord = [392.0, 493.88, 587.33, 783.99, 1174.66];
    chord.forEach((freq, i) => {
      this.playTone(freq, freq * 1.01, 0.85, 0.12, "sine", i * 0.09);
      this.playTone(freq * 0.5, freq * 0.5, 0.9, 0.06, "triangle", i * 0.09);
    });
  }

  playLumiChime(): void {
    const notes = [880.0, 1108.73, 1318.51, 1567.98];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq * 1.04, 0.24, 0.085, "sine", i * 0.07);
    });
  }

  playDialogueAdvance(speaker: "Kiro" | "Lumi" | "Elder Rowan"): void {
    if (speaker === "Lumi") {
      this.playTone(940, 1160, 0.11, 0.065, "sine");
    } else if (speaker === "Elder Rowan") {
      this.playTone(310, 350, 0.12, 0.06, "triangle");
    } else {
      this.playTone(510, 600, 0.08, 0.055, "sine");
    }
  }

  playMapOpen(): void {
    this.playTone(420, 560, 0.14, 0.08, "triangle", 0);
    this.playTone(640, 760, 0.18, 0.065, "sine", 0.08);
  }

  playMissionComplete(): void {
    const fanfare = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    fanfare.forEach((freq, i) => {
      this.playTone(freq, freq * 1.003, 0.65, 0.13, "triangle", i * 0.1);
      this.playTone(freq * 0.5, freq * 0.5, 0.72, 0.07, "sine", i * 0.1);
    });
  }

  playRespawn(): void {
    this.playTone(420, 280, 0.2, 0.12, "sine", 0);
    this.playTone(320, 490, 0.22, 0.1, "triangle", 0.14);
  }

  playPortalComplete(): void {
    const melody = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    melody.forEach((freq, i) => {
      this.playTone(freq, freq, 0.42, 0.16, "triangle", i * 0.09);
      this.playTone(freq * 0.5, freq * 0.5, 0.45, 0.08, "sine", i * 0.09);
    });
  }

  playClick(): void {
    this.playTone(520, 640, 0.055, 0.08, "sine");
  }

  dispose(): void {
    try {
      this.breezeSource?.stop();
      this.brookSource?.stop();
    } catch {
      // Already stopped
    }
    this.breezeSource = null;
    this.breezeFilter = null;
    this.ambienceGain = null;
    this.brookSource = null;
    this.brookFilter = null;
    this.brookGain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

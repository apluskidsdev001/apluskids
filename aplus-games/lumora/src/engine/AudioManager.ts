export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted: boolean;
  private volume: number;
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
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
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
    this.playTone(260, 560, 0.16, 0.18, "sine");
    this.playTone(390, 740, 0.12, 0.08, "triangle", 0.02);
  }

  playLand(intensity = 0.5): void {
    const peak = Math.min(0.22, 0.08 + intensity * 0.12);
    this.playTone(135, 58, 0.11, peak, "sine");
  }

  playFootstep(running: boolean): void {
    const audio = this.ready();
    if (!audio) return;
    const now = performance.now();
    const minInterval = running ? 250 : 380;
    if (now - this.lastStepTime < minInterval) return;
    this.lastStepTime = now;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone((running ? 165 : 135) * jitter, 72, 0.055, running ? 0.055 : 0.035, "triangle");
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
    this.playTone(base, base * 1.01, 0.13, 0.18, "triangle", 0);
    this.playTone(base * 1.5, base * 1.51, 0.22, 0.16, "sine", 0.055);
  }

  playCheckpoint(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq * 1.005, 0.28, 0.15, "triangle", i * 0.075);
    });
  }

  playRespawn(): void {
    this.playTone(440, 290, 0.2, 0.14, "sine", 0);
    this.playTone(330, 520, 0.22, 0.12, "triangle", 0.14);
  }

  playPortalComplete(): void {
    const melody = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    melody.forEach((freq, i) => {
      this.playTone(freq, freq, 0.42, 0.18, "triangle", i * 0.09);
      this.playTone(freq * 0.5, freq * 0.5, 0.45, 0.09, "sine", i * 0.09);
    });
  }

  playClick(): void {
    this.playTone(540, 680, 0.06, 0.1, "sine");
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

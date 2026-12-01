class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delaySec = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playSelect(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone(540 * jitter, 0.08, 'triangle', 0.1, 0, 720 * jitter);
  }

  public playMatchAlert(): void {
    this.playTone(523.25, 0.1, 'square', 0.08, 0, 659.25);
    this.playTone(783.99, 0.16, 'triangle', 0.12, 0.09, 987.77);
  }

  public playTick(): void {
    this.playTone(880, 0.045, 'sine', 0.06, 0);
  }

  public playWin(): void {
    this.playTone(523.25, 0.11, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.11, 'triangle', 0.12, 0.08);
    this.playTone(783.99, 0.13, 'triangle', 0.13, 0.16);
    this.playTone(1046.5, 0.28, 'triangle', 0.14, 0.24);
  }

  public playLose(): void {
    this.playTone(392, 0.14, 'sawtooth', 0.07, 0, 311.13);
    this.playTone(293.66, 0.24, 'sawtooth', 0.07, 0.12, 220);
  }

  public playDraw(): void {
    this.playTone(440, 0.09, 'sine', 0.09, 0, 520);
    this.playTone(520, 0.12, 'sine', 0.09, 0.09, 440);
  }

  public playShield(): void {
    this.playTone(698.46, 0.12, 'sine', 0.07, 0, 1046.5);
  }

  public playGameOver(): void {
    this.playTone(392, 0.18, 'sawtooth', 0.08, 0);
    this.playTone(349.23, 0.18, 'sawtooth', 0.08, 0.16);
    this.playTone(311.13, 0.2, 'sawtooth', 0.08, 0.32);
    this.playTone(261.63, 0.45, 'sawtooth', 0.09, 0.48, 196);
  }

  public playVictoryFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.09, 0.18, 0.27, 0.42, 0.52];
    const durs = [0.1, 0.1, 0.1, 0.14, 0.1, 0.4];
    notes.forEach((n, idx) => {
      this.playTone(n, durs[idx], 'triangle', 0.13, delays[idx]);
    });
  }
}

export const soundEngine = new SoundEngine();

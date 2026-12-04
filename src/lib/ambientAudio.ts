import { AmbientSoundType } from '../types/app';

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopCurrent: (() => void) | null = null;
  private currentType: AmbientSoundType | null = null;

  public start(type: AmbientSoundType): void {
    if (this.currentType === type && this.ctx && this.ctx.state === 'running') {
      return;
    }
    this.stop();

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 1.2);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.currentType = type;

    if (type === 'rain') {
      this.stopCurrent = this.buildRain(ctx, masterGain);
    } else if (type === 'wind') {
      this.stopCurrent = this.buildWind(ctx, masterGain);
    } else {
      this.stopCurrent = this.buildBirds(ctx, masterGain);
    }
  }

  public stop(): void {
    if (this.stopCurrent) {
      this.stopCurrent();
      this.stopCurrent = null;
    }
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {
        // Ignore
      }
      this.ctx = null;
    }
    this.masterGain = null;
    this.currentType = null;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
    const bufferSize = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    return buffer;
  }

  private buildRain(ctx: AudioContext, dest: GainNode): () => void {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 4);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.6;

    const lowFilter = ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 2800;

    src.connect(filter);
    filter.connect(lowFilter);
    lowFilter.connect(dest);
    src.start();

    return () => {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    };
  }

  private buildWind(ctx: AudioContext, dest: GainNode): () => void {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 5);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.4;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 210;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(dest);
    src.start();
    lfo.start();

    return () => {
      try {
        src.stop();
        lfo.stop();
      } catch {
        // Ignore
      }
    };
  }

  private buildBirds(ctx: AudioContext, dest: GainNode): () => void {
    const bgSrc = ctx.createBufferSource();
    bgSrc.buffer = this.createNoiseBuffer(ctx, 4);
    bgSrc.loop = true;
    const bgFilter = ctx.createBiquadFilter();
    bgFilter.type = 'lowpass';
    bgFilter.frequency.value = 380;
    const bgGain = ctx.createGain();
    bgGain.gain.value = 0.25;
    bgSrc.connect(bgFilter);
    bgFilter.connect(bgGain);
    bgGain.connect(dest);
    bgSrc.start();

    let active = true;
    const notes = [1318.5, 1567.98, 1760, 2093, 2349.3];
    const scheduleChirp = () => {
      if (!active || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseFreq = notes[Math.floor(Math.random() * notes.length)];
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.96, now + 0.18);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.26);

      window.setTimeout(scheduleChirp, 1400 + Math.random() * 2600);
    };

    const timer = window.setTimeout(scheduleChirp, 500);
    return () => {
      active = false;
      window.clearTimeout(timer);
      try {
        bgSrc.stop();
      } catch {
        // Ignore
      }
    };
  }
}

export const ambientAudio = new AmbientSoundEngine();

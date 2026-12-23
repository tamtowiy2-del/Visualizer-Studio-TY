/**
 * Pure TypeScript radix-2 Cooley-Tukey FFT & offline Web-Audio-compatible
 * frequency/time-domain analyzer used for faster-than-real-time background rendering.
 */

export function nextPowerOfTwo(value: number): number {
  const n = Math.max(1, Math.floor(value));
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * In-place iterative radix-2 FFT. `real` and `imag` must have identical power-of-two length.
 */
export function computeFftInPlace(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  // Butterfly passes
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const theta = (-2 * Math.PI) / size;
    const wStepR = Math.cos(theta);
    const wStepI = Math.sin(theta);

    for (let start = 0; start < n; start += size) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = start + k;
        const oddIdx = evenIdx + half;
        const tr = wr * real[oddIdx] - wi * imag[oddIdx];
        const ti = wr * imag[oddIdx] + wi * real[oddIdx];

        real[oddIdx] = real[evenIdx] - tr;
        imag[oddIdx] = imag[evenIdx] - ti;
        real[evenIdx] += tr;
        imag[evenIdx] += ti;

        const nextWr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextWr;
      }
    }
  }
}

export interface OfflineAudioFrameData {
  freqData: Uint8Array;
  timeData: Uint8Array;
  sampleRate: number;
}

export class OfflineAudioAnalyzer {
  private readonly mono: Float32Array;
  private readonly sampleRate: number;
  private readonly fftSize: number;
  private readonly binCount: number;
  private readonly window: Float32Array;
  private readonly real: Float32Array;
  private readonly imag: Float32Array;
  private readonly smoothFreq: Float32Array;
  private readonly freqData: Uint8Array;
  private readonly timeData: Uint8Array;
  private readonly minDecibels = -95;
  private readonly maxDecibels = -18;

  constructor(monoSamples: Float32Array, sampleRate: number, fftSize = 512) {
    this.mono = monoSamples;
    this.sampleRate = Math.max(8000, sampleRate);
    this.fftSize = Math.max(64, nextPowerOfTwo(fftSize));
    this.binCount = this.fftSize >> 1;

    this.window = new Float32Array(this.fftSize);
    for (let i = 0; i < this.fftSize; i++) {
      // Blackman window matching Web Audio AnalyserNode shape
      const a0 = 0.42;
      const a1 = 0.5;
      const a2 = 0.08;
      const x = (2 * Math.PI * i) / (this.fftSize - 1);
      this.window[i] = a0 - a1 * Math.cos(x) + a2 * Math.cos(2 * x);
    }

    this.real = new Float32Array(this.fftSize);
    this.imag = new Float32Array(this.fftSize);
    this.smoothFreq = new Float32Array(this.binCount);
    this.freqData = new Uint8Array(this.binCount);
    this.timeData = new Uint8Array(this.binCount);
  }

  static fromAudioBuffer(buffer: AudioBuffer, fftSize = 512): OfflineAudioAnalyzer {
    const length = buffer.length;
    const channels = Math.max(1, buffer.numberOfChannels);
    const mono = new Float32Array(length);
    for (let c = 0; c < channels; c++) {
      const chData = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) {
        mono[i] += chData[i] / channels;
      }
    }
    return new OfflineAudioAnalyzer(mono, buffer.sampleRate, fftSize);
  }

  get frequencyBinCount(): number {
    return this.binCount;
  }

  analyzeAt(timeSec: number, smoothing = 0.72): OfflineAudioFrameData {
    const clampedSmoothing = Math.max(0, Math.min(0.98, smoothing));
    const endSample = Math.floor(Math.max(0, timeSec) * this.sampleRate);
    const startSample = endSample - this.fftSize;

    for (let i = 0; i < this.fftSize; i++) {
      const idx = startSample + i;
      const s = idx >= 0 && idx < this.mono.length ? this.mono[idx] : 0;
      this.real[i] = s * this.window[i];
      this.imag[i] = 0;

      if (i < this.binCount) {
        const tIdx = startSample + Math.floor((i * this.fftSize) / this.binCount);
        const ts = tIdx >= 0 && tIdx < this.mono.length ? this.mono[tIdx] : 0;
        this.timeData[i] = Math.max(0, Math.min(255, Math.round(128 + ts * 127)));
      }
    }

    computeFftInPlace(this.real, this.imag);

    const dbRange = this.maxDecibels - this.minDecibels;
    const invFft = 1 / (this.fftSize * 0.42);

    for (let i = 0; i < this.binCount; i++) {
      const mag = Math.hypot(this.real[i], this.imag[i]) * invFft;
      const db = 20 * Math.log10(Math.max(mag, 1e-7));
      const norm = Math.max(0, Math.min(1, (db - this.minDecibels) / dbRange));
      const smoothed =
        this.smoothFreq[i] * clampedSmoothing + norm * (1 - clampedSmoothing);
      this.smoothFreq[i] = smoothed;
      this.freqData[i] = Math.max(0, Math.min(255, Math.round(smoothed * 255)));
    }

    return {
      freqData: this.freqData,
      timeData: this.timeData,
      sampleRate: this.sampleRate,
    };
  }
}

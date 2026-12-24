import type { FftSizeOption } from "../types/studio";
import {
  EQ_BAND_FREQUENCIES,
  REVERB_ROOMS,
  TIME_SIGNATURES,
  clampBpm,
  computeAuxDryWetGains,
  computeStereoWidthGains,
  dbToGain,
  getDelayTimeSeconds,
  getMetronomeTickSeconds,
  resolveActiveFxFlags,
  type MetronomeSound,
  type MetronomeSubdivision,
  type ReverbRoomType,
} from "./audioMath";

export interface MixerEngineConfig {
  bypassFx: boolean;
  preGainDb: number;
  pan: number;
  stereoWidth: number;
  eqEnabled: boolean;
  eqBands10: number[];
  lowCutHz: number;
  highCutHz: number;
  compEnabled: boolean;
  compThresholdDb: number;
  compRatio: number;
  compAttackSec: number;
  compReleaseSec: number;
  reverbEnabled: boolean;
  reverbRoom: ReverbRoomType;
  reverbMix: number;
  delayEnabled: boolean;
  delayTimeMs: number;
  delayFeedback: number;
  delayMix: number;
}

export interface MetronomeConfig {
  bpm: number;
  timeSig: string;
  subdivision: MetronomeSubdivision;
  sound: MetronomeSound;
  volume: number;
  accents: number[];
  includeInExport: boolean;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaElementSource: MediaElementAudioSourceNode | null = null;

  // Core DSP nodes (dynamically connected only when actually active)
  private preGain: GainNode | null = null;
  private lowCut: BiquadFilterNode | null = null;
  private highCut: BiquadFilterNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private compressor: DynamicsCompressorNode | null = null;
  private panner: StereoPannerNode | null = null;
  private widthGainL: GainNode | null = null;
  private widthGainR: GainNode | null = null;
  private widthCrossL: GainNode | null = null;
  private widthCrossR: GainNode | null = null;
  private widthSplitter: ChannelSplitterNode | null = null;
  private widthMerger: ChannelMergerNode | null = null;

  // Parallel Dry / Reverb / Delay buses (disconnected unless explicitly enabled)
  private dryGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedbackGain: GainNode | null = null;
  private delayWetGain: GainNode | null = null;
  private currentReverbRoom: ReverbRoomType = "studio";

  // Tracks active graph topology to avoid unnecessary reconnects
  private activeTopologyKey = "";
  private delayLoopConnected = false;

  // Master & Parallel Read-Only Analysis Taps
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private beatAnalyser: AnalyserNode | null = null;
  private meterSplitter: ChannelSplitterNode | null = null;
  private meterAnalyserL: AnalyserNode | null = null;
  private meterAnalyserR: AnalyserNode | null = null;
  private recordDestination: MediaStreamAudioDestinationNode | null = null;

  // Metronome dedicated bus (completely silent when stopped)
  private metroGain: GainNode | null = null;
  private metroExportGain: GainNode | null = null;
  private metroNoiseBuffer: AudioBuffer | null = null;
  private metroRunning = false;
  private metroTimer: number | null = null;
  private metroNextTime = 0;
  private metroTickIndex = 0;
  private metroBeatListeners = new Set<
    (beatIndex: number, isAccent: boolean, isSub: boolean) => void
  >();
  private metroPendingTimeouts = new Set<number>();

  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private beatFreqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private timeBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private meterBufL: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));
  private meterBufR: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));

  private volume = 0.85;
  private playbackRate = 1.0;
  private fftSize: FftSizeOption = 512;
  private smoothing = 0.85;
  private hasAudioLoaded = false;

  private mixerCfg: MixerEngineConfig = {
    bypassFx: false,
    preGainDb: 0,
    pan: 0,
    stereoWidth: 1,
    eqEnabled: true,
    eqBands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    lowCutHz: 20,
    highCutHz: 20000,
    compEnabled: false,
    compThresholdDb: -18,
    compRatio: 3,
    compAttackSec: 0.015,
    compReleaseSec: 0.22,
    reverbEnabled: false,
    reverbRoom: "studio",
    reverbMix: 0.22,
    delayEnabled: false,
    delayTimeMs: 280,
    delayFeedback: 0.28,
    delayMix: 0.18,
  };

  private metroCfg: MetronomeConfig = {
    bpm: 120,
    timeSig: "4/4",
    subdivision: 1,
    sound: "wood",
    volume: 0.65,
    accents: [2, 1, 1, 1],
    includeInExport: false,
  };

  private setParamSmooth(
    param: AudioParam | undefined,
    target: number,
    timeConst = 0.025,
    immediate = false
  ): void {
    if (!param || !this.ctx) return;
    if (immediate || this.ctx.state !== "running") {
      param.cancelScheduledValues(this.ctx.currentTime);
      param.value = target;
      return;
    }
    if (Math.abs(param.value - target) < 0.0001) return;
    param.setTargetAtTime(target, this.ctx.currentTime, timeConst);
  }

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      let ctx: AudioContext;
      try {
        // Generous playback buffer prevents underrun crackling during heavy 60fps canvas rendering
        ctx = new AudioCtx({ latencyHint: "playback" });
      } catch {
        ctx = new AudioCtx();
      }
      this.ctx = ctx;

      // Create all DSP nodes and initialize EVERY AudioParam synchronously BEFORE any connect()
      // so GainNode defaults (1.0), DelayNode defaults (0s), and Compressor defaults (-24dB/12:1)
      // can NEVER cause startup blasts, screeching feedback loops, or clipping.
      this.preGain = ctx.createGain();
      this.preGain.gain.value = 1;

      this.lowCut = ctx.createBiquadFilter();
      this.lowCut.type = "highpass";
      this.lowCut.frequency.value = 20;
      this.lowCut.Q.value = 0.707;

      this.highCut = ctx.createBiquadFilter();
      this.highCut.type = "lowpass";
      this.highCut.frequency.value = 20000;
      this.highCut.Q.value = 0.707;

      this.eqNodes = EQ_BAND_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0 ? "lowshelf" : idx === EQ_BAND_FREQUENCIES.length - 1 ? "highshelf" : "peaking";
        filter.frequency.value = freq;
        filter.Q.value = 1.4;
        filter.gain.value = 0;
        return filter;
      });

      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = 0;
      this.compressor.ratio.value = 1;
      this.compressor.knee.value = 12;
      this.compressor.attack.value = 0.015;
      this.compressor.release.value = 0.22;

      this.widthSplitter = ctx.createChannelSplitter(2);
      this.widthMerger = ctx.createChannelMerger(2);
      this.widthGainL = ctx.createGain();
      this.widthGainR = ctx.createGain();
      this.widthCrossL = ctx.createGain();
      this.widthCrossR = ctx.createGain();
      this.widthGainL.gain.value = 1;
      this.widthGainR.gain.value = 1;
      this.widthCrossL.gain.value = 0;
      this.widthCrossR.gain.value = 0;

      // Wire fixed internal width matrix (only inserted into main path when stereoWidth < 0.995)
      this.widthSplitter.connect(this.widthGainL, 0);
      this.widthSplitter.connect(this.widthCrossR, 0);
      this.widthSplitter.connect(this.widthGainR, 1);
      this.widthSplitter.connect(this.widthCrossL, 1);
      this.widthGainL.connect(this.widthMerger, 0, 0);
      this.widthCrossL.connect(this.widthMerger, 0, 0);
      this.widthGainR.connect(this.widthMerger, 0, 1);
      this.widthCrossR.connect(this.widthMerger, 0, 1);

      this.panner = ctx.createStereoPanner();
      this.panner.pan.value = 0;

      this.dryGain = ctx.createGain();
      this.dryGain.gain.value = 1;

      this.reverbConvolver = ctx.createConvolver();
      this.reverbConvolver.normalize = true;
      this.reverbWetGain = ctx.createGain();
      this.reverbWetGain.gain.value = 0;

      this.delayNode = ctx.createDelay(1.2);
      this.delayNode.delayTime.value = getDelayTimeSeconds(this.mixerCfg.delayTimeMs);
      this.delayFeedbackGain = ctx.createGain();
      this.delayFeedbackGain.gain.value = 0;
      this.delayWetGain = ctx.createGain();
      this.delayWetGain.gain.value = 0;

      // Master output + strictly parallel read-only analysis taps
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = this.fftSize;
      this.analyser.smoothingTimeConstant = this.smoothing;

      // Dedicated pre-volume, low-smoothing transient tap for drum-bass beat detection
      this.beatAnalyser = ctx.createAnalyser();
      this.beatAnalyser.fftSize = 512;
      this.beatAnalyser.smoothingTimeConstant = 0.2;

      this.meterSplitter = ctx.createChannelSplitter(2);
      this.meterAnalyserL = ctx.createAnalyser();
      this.meterAnalyserR = ctx.createAnalyser();
      this.meterAnalyserL.fftSize = 128;
      this.meterAnalyserR.fftSize = 128;
      this.meterAnalyserL.smoothingTimeConstant = 0.65;
      this.meterAnalyserR.smoothingTimeConstant = 0.65;

      this.recordDestination = ctx.createMediaStreamDestination();

      // Master directly feeds speakers, export stream, and parallel analysers
      this.masterGain.connect(ctx.destination);
      this.masterGain.connect(this.recordDestination);
      this.masterGain.connect(this.analyser);
      this.masterGain.connect(this.meterSplitter);
      this.meterSplitter.connect(this.meterAnalyserL, 0);
      this.meterSplitter.connect(this.meterAnalyserR, 1);

      // Metronome dedicated bus (output strictly muted unless metronome is actively running)
      this.metroGain = ctx.createGain();
      this.metroGain.gain.value = this.metroCfg.volume;
      this.metroExportGain = ctx.createGain();
      this.metroExportGain.gain.value = this.metroCfg.includeInExport ? 1 : 0;
      this.metroGain.connect(ctx.destination);
      this.metroGain.connect(this.metroExportGain);
      this.metroExportGain.connect(this.recordDestination);

      this.metroNoiseBuffer = this.createNoiseBuffer(ctx);
      this.syncBuffers();

      // Build clean minimal routing immediately (bit-transparent direct path when FX are off)
      this.activeTopologyKey = "";
      this.applyMixerConfig(true);
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private buildImpulseResponse(ctx: AudioContext, room: ReverbRoomType): AudioBuffer {
    const def = REVERB_ROOMS.find((r) => r.id === room) ?? REVERB_ROOMS[0];
    const duration = def.decay;
    const rate = ctx.sampleRate;
    const preDelaySamples = Math.min(Math.floor(rate * 0.08), Math.floor((def.preDelayMs / 1000) * rate));
    const tailLength = Math.max(128, Math.floor(rate * duration));
    const length = preDelaySamples + tailLength;
    const fadeInSamples = Math.min(tailLength, Math.floor(rate * 0.008));
    const impulse = ctx.createBuffer(2, length, rate);
    const damp = Math.max(0.15, Math.min(0.92, def.damping));
    const spread = Math.max(0.4, Math.min(1.0, def.stereoSpread));
    const isSpring = room === "spring";
    const isShimmer = room === "ethereal";

    for (let ch = 0; ch < 2; ch += 1) {
      const channel = impulse.getChannelData(ch);
      let prev = 0;
      const chGain = ch === 0 ? 1.0 : 0.92 + (1 - spread) * 0.08;
      const springFreq = ch === 0 ? 44 : 49;
      for (let i = 0; i < tailLength; i += 1) {
        const white = Math.random() * 2 - 1;
        prev = prev * damp + white * (1 - damp);
        const fadeIn = i < fadeInSamples ? i / fadeInSamples : 1;
        const decayEnv = Math.pow(1 - i / tailLength, def.curve);
        let sample = prev;
        if (isSpring) {
          // Subtle metallic boing modulation characteristic of vintage spring tanks
          sample *= 0.78 + 0.22 * Math.sin((i / rate) * springFreq * Math.PI * 2);
        } else if (isShimmer) {
          // Airy harmonic sparkle blended lightly into the long tail
          sample += Math.sin((i / rate) * (ch === 0 ? 880 : 1320) * Math.PI * 2) * 0.03 * (1 - i / tailLength);
        }
        channel[preDelaySamples + i] = sample * decayEnv * fadeIn * 0.35 * chGain;
      }
    }
    return impulse;
  }

  private syncBuffers(): void {
    if (this.analyser) {
      const binCount = this.analyser.frequencyBinCount;
      if (this.freqBuffer.length !== binCount) {
        this.freqBuffer = new Uint8Array(new ArrayBuffer(binCount));
        this.timeBuffer = new Uint8Array(new ArrayBuffer(binCount));
      }
    }
    if (this.beatAnalyser) {
      const beatBins = this.beatAnalyser.frequencyBinCount;
      if (this.beatFreqBuffer.length !== beatBins) {
        this.beatFreqBuffer = new Uint8Array(new ArrayBuffer(beatBins));
      }
    }
  }

  private safeDisconnect(node: AudioNode | null): void {
    if (!node) return;
    try {
      node.disconnect();
    } catch {
      // Ignore disconnect errors if node was not connected
    }
  }

  private disconnectFxChain(): void {
    this.safeDisconnect(this.preGain);
    this.safeDisconnect(this.lowCut);
    this.safeDisconnect(this.highCut);
    for (const band of this.eqNodes) this.safeDisconnect(band);
    this.safeDisconnect(this.compressor);
    this.safeDisconnect(this.widthMerger);
    this.safeDisconnect(this.panner);
    this.safeDisconnect(this.dryGain);
    this.safeDisconnect(this.reverbConvolver);
    this.safeDisconnect(this.reverbWetGain);
    this.safeDisconnect(this.delayNode);
    this.safeDisconnect(this.delayFeedbackGain);
    this.safeDisconnect(this.delayWetGain);
    this.delayLoopConnected = false;
  }

  private rebuildSignalChain(flags: ReturnType<typeof resolveActiveFxFlags>): void {
    if (!this.ctx || !this.preGain || !this.masterGain || !this.dryGain) return;

    this.disconnectFxChain();

    // Always keep the read-only pre-volume beat tap fed directly from preGain
    if (this.beatAnalyser) {
      this.preGain.connect(this.beatAnalyser);
    }

    // Fast bit-transparent path when no FX are enabled
    if (flags.isPureBypass) {
      this.preGain.connect(this.masterGain);
      return;
    }

    let tail: AudioNode = this.preGain;

    if (flags.useLowCut && this.lowCut) {
      tail.connect(this.lowCut);
      tail = this.lowCut;
    }

    if (flags.useHighCut && this.highCut) {
      tail.connect(this.highCut);
      tail = this.highCut;
    }

    if (flags.useEq && this.eqNodes.length > 0) {
      for (const band of this.eqNodes) {
        tail.connect(band);
        tail = band;
      }
    }

    if (flags.useComp && this.compressor) {
      tail.connect(this.compressor);
      tail = this.compressor;
    }

    if (flags.useWidth && this.widthSplitter && this.widthMerger) {
      tail.connect(this.widthSplitter);
      tail = this.widthMerger;
    }

    if (flags.usePan && this.panner) {
      tail.connect(this.panner);
      tail = this.panner;
    }

    // Dry bus
    if (flags.useReverb || flags.useDelay) {
      tail.connect(this.dryGain);
      this.dryGain.connect(this.masterGain);
    } else {
      tail.connect(this.masterGain);
    }

    // Parallel Reverb bus (only connected when enabled; impulse response lazily generated)
    if (flags.useReverb && this.reverbConvolver && this.reverbWetGain) {
      if (!this.reverbConvolver.buffer || this.currentReverbRoom !== this.mixerCfg.reverbRoom) {
        this.reverbConvolver.buffer = this.buildImpulseResponse(this.ctx, this.mixerCfg.reverbRoom);
        this.currentReverbRoom = this.mixerCfg.reverbRoom;
      }
      tail.connect(this.reverbConvolver);
      this.reverbConvolver.connect(this.reverbWetGain);
      this.reverbWetGain.connect(this.masterGain);
    }

    // Parallel Delay bus (feedback loop strictly connected only when Delay is ON)
    if (
      flags.useDelay &&
      this.delayNode &&
      this.delayFeedbackGain &&
      this.delayWetGain
    ) {
      tail.connect(this.delayNode);
      this.delayNode.connect(this.delayFeedbackGain);
      this.delayFeedbackGain.connect(this.delayNode);
      this.delayNode.connect(this.delayWetGain);
      this.delayWetGain.connect(this.masterGain);
      this.delayLoopConnected = true;
    }
  }

  private flushDelayTail(): void {
    if (!this.ctx || !this.delayFeedbackGain || !this.delayWetGain) return;
    this.setParamSmooth(this.delayFeedbackGain.gain, 0, 0.01, true);
    this.setParamSmooth(this.delayWetGain.gain, 0, 0.01, true);
    if (this.delayLoopConnected) {
      this.activeTopologyKey = "";
      this.applyMixerConfig(true);
    }
  }

  private applyMixerConfig(immediate = false): void {
    if (!this.ctx) return;
    const c = this.mixerCfg;
    const flags = resolveActiveFxFlags(c);

    // Pre-gain trim (strictly 1.0 when bypassed)
    const targetPreGain = c.bypassFx ? 1 : dbToGain(Math.max(-12, Math.min(12, c.preGainDb)));
    this.setParamSmooth(this.preGain?.gain, targetPreGain, 0.025, immediate);

    // Filters
    this.setParamSmooth(
      this.lowCut?.frequency,
      flags.useLowCut ? Math.max(20, Math.min(400, c.lowCutHz)) : 20,
      0.03,
      immediate
    );
    this.setParamSmooth(
      this.highCut?.frequency,
      flags.useHighCut ? Math.max(2000, Math.min(20000, c.highCutHz)) : 20000,
      0.03,
      immediate
    );

    // 10-band EQ
    this.eqNodes.forEach((node, idx) => {
      const target = flags.useEq ? Math.max(-12, Math.min(12, c.eqBands10[idx] ?? 0)) : 0;
      this.setParamSmooth(node.gain, target, 0.03, immediate);
    });

    // Compressor
    if (this.compressor) {
      this.setParamSmooth(
        this.compressor.threshold,
        flags.useComp ? Math.max(-48, Math.min(0, c.compThresholdDb)) : 0,
        0.025,
        immediate
      );
      this.setParamSmooth(
        this.compressor.ratio,
        flags.useComp ? Math.max(1, Math.min(20, c.compRatio)) : 1,
        0.025,
        immediate
      );
      this.setParamSmooth(
        this.compressor.attack,
        Math.max(0.001, Math.min(0.25, c.compAttackSec)),
        0.02,
        immediate
      );
      this.setParamSmooth(
        this.compressor.release,
        Math.max(0.05, Math.min(1.0, c.compReleaseSec)),
        0.02,
        immediate
      );
    }

    // Stereo Width (sums cleanly to 1.0 — never boosts/clips)
    const { main, cross } = computeStereoWidthGains(flags.useWidth ? c.stereoWidth : 1);
    this.setParamSmooth(this.widthGainL?.gain, main, 0.025, immediate);
    this.setParamSmooth(this.widthGainR?.gain, main, 0.025, immediate);
    this.setParamSmooth(this.widthCrossL?.gain, cross, 0.025, immediate);
    this.setParamSmooth(this.widthCrossR?.gain, cross, 0.025, immediate);

    // Pan
    this.setParamSmooth(
      this.panner?.pan,
      flags.usePan ? Math.max(-1, Math.min(1, c.pan)) : 0,
      0.025,
      immediate
    );

    // Dry / Reverb / Delay return gains with safe headroom protection
    const aux = computeAuxDryWetGains(flags.useReverb, c.reverbMix, flags.useDelay, c.delayMix);
    this.setParamSmooth(this.dryGain?.gain, aux.dry, 0.03, immediate);

    if (flags.useReverb && this.reverbConvolver && this.currentReverbRoom !== c.reverbRoom) {
      this.reverbConvolver.buffer = this.buildImpulseResponse(this.ctx, c.reverbRoom);
      this.currentReverbRoom = c.reverbRoom;
    }
    this.setParamSmooth(this.reverbWetGain?.gain, aux.reverbWet, 0.03, immediate);

    // Delay parameters
    this.setParamSmooth(
      this.delayNode?.delayTime,
      getDelayTimeSeconds(c.delayTimeMs),
      0.05,
      immediate || !flags.useDelay
    );
    this.setParamSmooth(
      this.delayFeedbackGain?.gain,
      flags.useDelay ? Math.max(0, Math.min(0.72, c.delayFeedback)) : 0,
      0.03,
      immediate || !flags.useDelay
    );
    this.setParamSmooth(
      this.delayWetGain?.gain,
      aux.delayWet,
      0.03,
      immediate || !flags.useDelay
    );

    // Reconnect graph topology only when active FX membership changes
    const nextTopologyKey = [
      flags.useLowCut ? 1 : 0,
      flags.useHighCut ? 1 : 0,
      flags.useEq ? 1 : 0,
      flags.useComp ? 1 : 0,
      flags.useWidth ? 1 : 0,
      flags.usePan ? 1 : 0,
      flags.useReverb ? 1 : 0,
      flags.useDelay ? 1 : 0,
    ].join("");

    if (nextTopologyKey !== this.activeTopologyKey) {
      this.rebuildSignalChain(flags);
      this.activeTopologyKey = nextTopologyKey;
    }
  }

  public setMixerConfig(patch: Partial<MixerEngineConfig>): void {
    const prev = this.mixerCfg;
    this.mixerCfg = { ...prev, ...patch };
    this.applyMixerConfig(false);
  }

  public setMetronomeConfig(patch: Partial<MetronomeConfig>): void {
    this.metroCfg = { ...this.metroCfg, ...patch };
    if (this.ctx) {
      this.setParamSmooth(
        this.metroGain?.gain,
        Math.max(0, Math.min(1, this.metroCfg.volume)),
        0.02
      );
      this.setParamSmooth(
        this.metroExportGain?.gain,
        this.metroCfg.includeInExport ? 1 : 0,
        0.02
      );
    }
  }

  public onMetronomeBeat(
    cb: (beatIndex: number, isAccent: boolean, isSub: boolean) => void
  ): () => void {
    this.metroBeatListeners.add(cb);
    return () => {
      this.metroBeatListeners.delete(cb);
    };
  }

  public async startMetronome(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    if (this.metroRunning) return;
    this.metroRunning = true;
    this.metroTickIndex = 0;
    this.metroNextTime = ctx.currentTime + 0.04;
    this.metroTimer = window.setInterval(() => this.scheduleMetronomeTicks(), 25);
  }

  public stopMetronome(): void {
    this.metroRunning = false;
    if (this.metroTimer !== null) {
      window.clearInterval(this.metroTimer);
      this.metroTimer = null;
    }
    for (const id of this.metroPendingTimeouts) {
      window.clearTimeout(id);
    }
    this.metroPendingTimeouts.clear();
  }

  public isMetronomeRunning(): boolean {
    return this.metroRunning;
  }

  public async playCountIn(bars: number): Promise<void> {
    if (bars <= 0) return;
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") await ctx.resume();

    const ts = TIME_SIGNATURES.find((t) => t.label === this.metroCfg.timeSig) ?? TIME_SIGNATURES[2];
    const beatSec = getMetronomeTickSeconds(this.metroCfg.bpm, ts.beatUnit, 1);
    const totalBeats = bars * ts.beatsPerBar;
    const startTime = ctx.currentTime + 0.05;

    for (let i = 0; i < totalBeats; i += 1) {
      const beatIdx = i % ts.beatsPerBar;
      const t = startTime + i * beatSec;
      const accent = beatIdx === 0;
      this.triggerMetronomeClick(t, accent ? 2 : 1, false);
      const delayMs = Math.max(0, (t - ctx.currentTime) * 1000);
      const tid = window.setTimeout(() => {
        this.metroPendingTimeouts.delete(tid);
        for (const cb of this.metroBeatListeners) cb(beatIdx, accent, false);
      }, delayMs);
      this.metroPendingTimeouts.add(tid);
    }

    await new Promise<void>((resolve) => {
      const tid = window.setTimeout(() => {
        this.metroPendingTimeouts.delete(tid);
        resolve();
      }, totalBeats * beatSec * 1000 + 30);
      this.metroPendingTimeouts.add(tid);
    });
  }

  private scheduleMetronomeTicks(): void {
    if (!this.ctx || !this.metroRunning) return;
    const lookAhead = 0.12;
    const ts = TIME_SIGNATURES.find((t) => t.label === this.metroCfg.timeSig) ?? TIME_SIGNATURES[2];
    const sub = Math.max(1, Math.min(4, this.metroCfg.subdivision)) as MetronomeSubdivision;
    const tickSec = getMetronomeTickSeconds(clampBpm(this.metroCfg.bpm), ts.beatUnit, sub);

    while (this.metroNextTime < this.ctx.currentTime + lookAhead) {
      const isSub = this.metroTickIndex % sub !== 0;
      const beatIndex = Math.floor(this.metroTickIndex / sub) % ts.beatsPerBar;
      const accentLevel = this.metroCfg.accents[beatIndex] ?? (beatIndex === 0 ? 2 : 1);

      if (accentLevel > 0) {
        this.triggerMetronomeClick(this.metroNextTime, accentLevel, isSub);
      }

      if (!isSub) {
        const delayMs = Math.max(0, (this.metroNextTime - this.ctx.currentTime) * 1000);
        const tid = window.setTimeout(() => {
          this.metroPendingTimeouts.delete(tid);
          if (!this.metroRunning) return;
          for (const cb of this.metroBeatListeners) {
            cb(beatIndex, accentLevel === 2, false);
          }
        }, delayMs);
        this.metroPendingTimeouts.add(tid);
      }

      this.metroNextTime += tickSec;
      this.metroTickIndex += 1;
    }
  }

  private triggerMetronomeClick(time: number, accentLevel: number, isSub: boolean): void {
    if (!this.ctx || !this.metroGain) return;
    const ctx = this.ctx;
    const sound = this.metroCfg.sound;
    const gainScale = isSub ? 0.34 : accentLevel === 2 ? 1.0 : 0.62;

    if (sound === "hihat" && this.metroNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.metroNoiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(accentLevel === 2 ? 8200 : 6200, time);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainScale * 0.65, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + (isSub ? 0.035 : 0.065));
      src.connect(hp);
      hp.connect(g);
      g.connect(this.metroGain);
      src.start(time);
      src.stop(time + 0.08);
      return;
    }

    if (sound === "rimshot") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(accentLevel === 2 ? 520 : 390, time);
      osc.frequency.exponentialRampToValueAtTime(160, time + 0.045);
      g.gain.setValueAtTime(gainScale * 0.7, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      osc.connect(g);
      g.connect(this.metroGain);
      osc.start(time);
      osc.stop(time + 0.07);
      return;
    }

    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    if (sound === "digital") {
      osc.type = "square";
      osc.frequency.setValueAtTime(isSub ? 760 : accentLevel === 2 ? 1560 : 1040, time);
      g.gain.setValueAtTime(gainScale * 0.25, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.048);
    } else if (sound === "bell") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(isSub ? 1175 : accentLevel === 2 ? 1760 : 1320, time);
      g.gain.setValueAtTime(gainScale * 0.52, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(isSub ? 640 : accentLevel === 2 ? 1240 : 880, time);
      osc.frequency.exponentialRampToValueAtTime(accentLevel === 2 ? 480 : 340, time + 0.032);
      g.gain.setValueAtTime(gainScale * 0.78, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    }

    osc.connect(g);
    g.connect(this.metroGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  public setFftSize(size: FftSizeOption): void {
    this.fftSize = size;
    if (this.analyser) {
      this.analyser.fftSize = size;
      this.syncBuffers();
    }
  }

  public setSmoothing(value: number): void {
    this.smoothing = Math.max(0, Math.min(0.96, value));
    if (this.analyser) {
      this.analyser.smoothingTimeConstant = this.smoothing;
    }
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1.5, value));
    if (this.masterGain && this.ctx) {
      this.setParamSmooth(this.masterGain.gain, this.volume, 0.02);
    }
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.5, Math.min(1.5, rate));
    if (this.audioEl) {
      this.audioEl.playbackRate = this.playbackRate;
    }
  }

  public getRecordAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.recordDestination?.stream ?? null;
  }

  public loadAudioUrl(url: string): HTMLAudioElement {
    const ctx = this.ensureContext();
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = "anonymous";
      this.audioEl.preload = "auto";
      this.mediaElementSource = ctx.createMediaElementSource(this.audioEl);
      if (this.preGain) {
        this.mediaElementSource.connect(this.preGain);
      }
    } else {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }

    // Flush any leftover delay tail & re-verify clean DSP parameters before new song plays
    this.flushDelayTail();
    this.applyMixerConfig(true);

    this.audioEl.src = url;
    this.audioEl.playbackRate = this.playbackRate;
    this.audioEl.load();
    this.hasAudioLoaded = true;
    return this.audioEl;
  }

  public hasAudio(): boolean {
    return this.hasAudioLoaded;
  }

  public async play(): Promise<void> {
    if (!this.audioEl || !this.hasAudioLoaded) return;
    const ctx = this.ensureContext();
    // Apply exact DSP gains synchronously before waking suspended AudioContext
    if (ctx.state === "suspended") {
      this.applyMixerConfig(true);
      await ctx.resume();
    }
    await this.audioEl.play();
  }

  public pause(): void {
    this.audioEl?.pause();
  }

  public seek(seconds: number): void {
    if (!this.audioEl || !Number.isFinite(this.audioEl.duration)) return;
    const clamped = Math.max(0, Math.min(this.audioEl.duration, seconds));
    this.audioEl.currentTime = clamped;
  }

  public getCurrentTime(): number {
    return this.audioEl?.currentTime ?? 0;
  }

  public getDuration(): number {
    const dur = this.audioEl?.duration ?? 0;
    return Number.isFinite(dur) ? dur : 0;
  }

  public isPlaying(): boolean {
    return Boolean(this.audioEl && !this.audioEl.paused && !this.audioEl.ended);
  }

  public getStereoMeters(): { peakL: number; peakR: number; compReductionDb: number } {
    if (!this.meterAnalyserL || !this.meterAnalyserR) {
      return { peakL: 0, peakR: 0, compReductionDb: 0 };
    }
    this.meterAnalyserL.getByteTimeDomainData(this.meterBufL);
    this.meterAnalyserR.getByteTimeDomainData(this.meterBufR);

    let maxL = 0;
    let maxR = 0;
    for (let i = 0; i < this.meterBufL.length; i += 1) {
      const vl = Math.abs((this.meterBufL[i] - 128) / 128);
      const vr = Math.abs((this.meterBufR[i] - 128) / 128);
      if (vl > maxL) maxL = vl;
      if (vr > maxR) maxR = vr;
    }

    return {
      peakL: Math.min(1, maxL * 1.15),
      peakR: Math.min(1, maxR * 1.15),
      compReductionDb: this.mixerCfg.compEnabled ? (this.compressor?.reduction ?? 0) : 0,
    };
  }

  public getAnalysisData(): { freq: Uint8Array; time: Uint8Array; beatFreq: Uint8Array } {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.freqBuffer);
      this.analyser.getByteTimeDomainData(this.timeBuffer);
    }
    if (this.beatAnalyser) {
      this.beatAnalyser.getByteFrequencyData(this.beatFreqBuffer);
    }
    return { freq: this.freqBuffer, time: this.timeBuffer, beatFreq: this.beatFreqBuffer };
  }

  public dispose(): void {
    this.stopMetronome();
    this.disconnectFxChain();
    this.safeDisconnect(this.beatAnalyser);
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = "";
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

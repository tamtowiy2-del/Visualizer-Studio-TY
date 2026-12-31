import {
  createDefaultTrackAudioProcessing,
  createDefaultTrackMixer,
  type EditorClip,
  type EditorTrack,
  type TrackAudioProcessing,
} from "../types/videoEditor";
import { resolveActiveAudioClips } from "../utils/videoEditorEngine";
import { evaluateKeyframeProperty } from "../utils/keyframeEngine";
import {
  computeDuckingFactor,
  computeMeterSnapshot,
  computeNoiseGateFactor,
  dbToLinear,
  fillImpulseResponseChannel,
} from "../utils/audioMixerEngine";
import { evaluateSpeedAtNormalizedTime } from "../utils/speedRampEngine";

interface MeterReading {
  rms: number;
  peak: number;
  peakDb: number;
  clipping: boolean;
}

interface TrackAudioBus {
  input: GainNode;
  bassFilter: BiquadFilterNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  trebleFilter: BiquadFilterNode;
  nrHighpass: BiquadFilterNode;
  nrLowpass: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  limiter: DynamicsCompressorNode;
  reverbSend: GainNode;
  reverbNode: ConvolverNode;
  delaySend: GainNode;
  delayNode: DelayNode;
  delayFeedback: GainNode;
  dryGain: GainNode;
  busSum: GainNode;
  panner: StereoPannerNode;
  fader: GainNode;
  analyser: AnalyserNode;
  timeData: Float32Array<ArrayBuffer>;
}

interface PlayingVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  trackId: string;
  clipId: string;
  assetId: string;
  reverse: boolean;
  loop: boolean;
  speed: number;
  startTimelineTime: number;
}

/**
 * Multi-track Web Audio mixer & DSP processor synchronized with the Video Editor timeline clock.
 * Supports track volume/gain/pan/balance, mute/solo, 5-band EQ, bass/treble, compressor, limiter,
 * reverb, delay/echo, manual noise reduction, noise gate, audio ducking, speed ramps, and live peak meters.
 */
export class VideoEditorAudioMixer {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private reversedBuffers = new Map<string, AudioBuffer>();
  private voices = new Map<string, PlayingVoice>();
  private trackBuses = new Map<string, TrackAudioBus>();
  private masterBus: TrackAudioBus | null = null;
  private sharedImpulse: AudioBuffer | null = null;
  private lastTrackMeters = new Map<string, MeterReading>();
  private lastMasterMeter: MeterReading = { rms: 0, peak: 0, peakDb: -96, clipping: false };

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const Ctor =
      typeof window !== "undefined"
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getSharedImpulse(ctx: AudioContext): AudioBuffer {
    if (this.sharedImpulse) return this.sharedImpulse;
    const len = Math.max(1024, Math.floor(ctx.sampleRate * 1.4));
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    fillImpulseResponseChannel(ir.getChannelData(0), ctx.sampleRate, 1.5);
    fillImpulseResponseChannel(ir.getChannelData(1), ctx.sampleRate + 137, 1.65);
    this.sharedImpulse = ir;
    return ir;
  }

  private createBus(ctx: AudioContext, destination: AudioNode): TrackAudioBus {
    const input = ctx.createGain();
    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = "lowshelf";
    bassFilter.frequency.value = 80;

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = "peaking";
    eqLow.frequency.value = 140;
    eqLow.Q.value = 1;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = "peaking";
    eqMid.frequency.value = 1000;
    eqMid.Q.value = 1.1;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = "peaking";
    eqHigh.frequency.value = 5500;
    eqHigh.Q.value = 1;

    const trebleFilter = ctx.createBiquadFilter();
    trebleFilter.type = "highshelf";
    trebleFilter.frequency.value = 9000;

    const nrHighpass = ctx.createBiquadFilter();
    nrHighpass.type = "highpass";
    nrHighpass.frequency.value = 20;

    const nrLowpass = ctx.createBiquadFilter();
    nrLowpass.type = "lowpass";
    nrLowpass.frequency.value = 20000;

    const compressor = ctx.createDynamicsCompressor();
    compressor.attack.value = 0.01;
    compressor.release.value = 0.16;

    const limiter = ctx.createDynamicsCompressor();
    limiter.attack.value = 0.002;
    limiter.release.value = 0.08;
    limiter.knee.value = 0;

    const dryGain = ctx.createGain();
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0;
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = this.getSharedImpulse(ctx);

    const delaySend = ctx.createGain();
    delaySend.gain.value = 0;
    const delayNode = ctx.createDelay(1.5);
    delayNode.delayTime.value = 0.25;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.35;

    const busSum = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const fader = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;

    // Main serial chain
    input.connect(bassFilter);
    bassFilter.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(trebleFilter);
    trebleFilter.connect(nrHighpass);
    nrHighpass.connect(nrLowpass);
    nrLowpass.connect(compressor);
    compressor.connect(limiter);

    // Parallel wet/dry FX
    limiter.connect(dryGain);
    dryGain.connect(busSum);

    limiter.connect(reverbSend);
    reverbSend.connect(reverbNode);
    reverbNode.connect(busSum);

    limiter.connect(delaySend);
    delaySend.connect(delayNode);
    delayNode.connect(busSum);
    delayNode.connect(delayFeedback);
    delayFeedback.connect(delayNode);

    busSum.connect(panner);
    panner.connect(fader);
    fader.connect(analyser);
    analyser.connect(destination);

    return {
      input,
      bassFilter,
      eqLow,
      eqMid,
      eqHigh,
      trebleFilter,
      nrHighpass,
      nrLowpass,
      compressor,
      limiter,
      reverbSend,
      reverbNode,
      delaySend,
      delayNode,
      delayFeedback,
      dryGain,
      busSum,
      panner,
      fader,
      analyser,
      timeData: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
    };
  }

  private ensureMasterBus(ctx: AudioContext): TrackAudioBus {
    if (!this.masterBus) {
      this.masterBus = this.createBus(ctx, ctx.destination);
    }
    return this.masterBus;
  }

  private ensureTrackBus(ctx: AudioContext, trackId: string): TrackAudioBus {
    const existing = this.trackBuses.get(trackId);
    if (existing) return existing;
    const bus = this.createBus(ctx, this.ensureMasterBus(ctx).input);
    this.trackBuses.set(trackId, bus);
    return bus;
  }

  private applyProcessingToBus(
    ctx: AudioContext,
    bus: TrackAudioBus,
    proc: TrackAudioProcessing,
    volumeLinear: number,
    panValue: number,
  ): void {
    const t = ctx.currentTime;
    bus.bassFilter.gain.setTargetAtTime(proc.bass, t, 0.025);
    bus.eqLow.gain.setTargetAtTime(proc.eqLow, t, 0.025);
    bus.eqMid.gain.setTargetAtTime(proc.eqMid, t, 0.025);
    bus.eqHigh.gain.setTargetAtTime(proc.eqHigh, t, 0.025);
    bus.trebleFilter.gain.setTargetAtTime(proc.treble, t, 0.025);

    const nr = Math.max(0, Math.min(1, proc.noiseReduction));
    bus.nrHighpass.frequency.setTargetAtTime(20 + nr * 210, t, 0.03);
    bus.nrLowpass.frequency.setTargetAtTime(20000 - nr * 11000, t, 0.03);

    bus.compressor.threshold.setTargetAtTime(proc.compressorEnabled ? proc.compressorThreshold : 0, t, 0.02);
    bus.compressor.ratio.setTargetAtTime(proc.compressorEnabled ? Math.max(1, proc.compressorRatio) : 1, t, 0.02);

    bus.limiter.threshold.setTargetAtTime(proc.limiterEnabled ? proc.limiterThreshold : 0, t, 0.01);
    bus.limiter.ratio.setTargetAtTime(proc.limiterEnabled ? 20 : 1, t, 0.01);

    const rev = Math.max(0, Math.min(1, proc.reverbMix));
    const echo = Math.max(0, Math.min(1, proc.echoMix));
    bus.reverbSend.gain.setTargetAtTime(rev * 0.85, t, 0.03);
    bus.delaySend.gain.setTargetAtTime(echo * 0.8, t, 0.03);
    bus.delayNode.delayTime.setTargetAtTime(Math.max(0.03, Math.min(1.2, proc.delayTimeSec)), t, 0.04);
    bus.delayFeedback.gain.setTargetAtTime(Math.max(0, Math.min(0.85, proc.delayFeedback)), t, 0.03);
    bus.dryGain.gain.setTargetAtTime(Math.max(0.35, 1 - (rev + echo) * 0.3), t, 0.03);

    bus.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, panValue)), t, 0.02);
    bus.fader.gain.setTargetAtTime(Math.max(0, Math.min(4, volumeLinear)), t, 0.02);
  }

  private sampleBusMeter(bus: TrackAudioBus): MeterReading {
    bus.analyser.getFloatTimeDomainData(bus.timeData);
    const snap = computeMeterSnapshot(bus.timeData);
    return { rms: snap.rms, peak: snap.peak, peakDb: snap.peakDb, clipping: snap.clipping };
  }

  getMeterReadings(): {
    tracks: Record<string, MeterReading>;
    master: MeterReading;
  } {
    const out: Record<string, MeterReading> = {};
    for (const [id, m] of this.lastTrackMeters.entries()) {
      out[id] = m;
    }
    return { tracks: out, master: this.lastMasterMeter };
  }

  async loadAudioBlob(assetId: string, blob: Blob): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      const arrayBuf = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      this.buffers.set(assetId, decoded);
      this.reversedBuffers.delete(assetId);
      return true;
    } catch {
      return false;
    }
  }

  hasBuffer(assetId: string): boolean {
    return this.buffers.has(assetId);
  }

  removeAsset(assetId: string): void {
    this.buffers.delete(assetId);
    this.reversedBuffers.delete(assetId);
    for (const [clipId, voice] of this.voices.entries()) {
      if (voice.assetId === assetId) {
        this.stopVoice(clipId);
      }
    }
  }

  private getBuffer(assetId: string, reverse: boolean): AudioBuffer | null {
    const forward = this.buffers.get(assetId);
    if (!forward) return null;
    if (!reverse) return forward;

    const cached = this.reversedBuffers.get(assetId);
    if (cached) return cached;

    const ctx = this.ensureContext();
    if (!ctx) return null;
    const rev = ctx.createBuffer(forward.numberOfChannels, forward.length, forward.sampleRate);
    for (let ch = 0; ch < forward.numberOfChannels; ch++) {
      const src = forward.getChannelData(ch);
      const dst = rev.getChannelData(ch);
      for (let i = 0; i < src.length; i++) {
        dst[i] = src[src.length - 1 - i];
      }
    }
    this.reversedBuffers.set(assetId, rev);
    return rev;
  }

  private stopVoice(clipId: string): void {
    const v = this.voices.get(clipId);
    if (!v) return;
    try {
      v.source.onended = null;
      v.source.stop();
      v.source.disconnect();
      v.gain.disconnect();
    } catch {
      // already stopped
    }
    this.voices.delete(clipId);
  }

  private computeClipEnvelopeGain(clip: EditorClip, timeSec: number): number {
    const local = timeSec - clip.startTime;
    const rem = clip.startTime + clip.duration - timeSec;
    let env = 1;
    if (clip.playback.fadeInSec > 0.01 && local < clip.playback.fadeInSec) {
      env *= Math.max(0, Math.min(1, local / clip.playback.fadeInSec));
    }
    if (clip.playback.fadeOutSec > 0.01 && rem < clip.playback.fadeOutSec) {
      env *= Math.max(0, Math.min(1, rem / clip.playback.fadeOutSec));
    }
    const animatedVol = evaluateKeyframeProperty(
      clip.keyframes,
      "volume",
      Math.max(0, local),
      clip.playback.volume,
    );
    return Math.max(0, Math.min(2, animatedVol * env));
  }

  syncPlayback(params: {
    isPlaying: boolean;
    timelineTimeSec: number;
    tracks: EditorTrack[];
    clips: EditorClip[];
    masterVolume?: number;
    masterProcessing?: TrackAudioProcessing;
  }): void {
    const {
      isPlaying,
      timelineTimeSec,
      tracks,
      clips,
      masterVolume = 1,
      masterProcessing,
    } = params;

    if (!isPlaying) {
      this.stopAll();
      // Decay meters smoothly to silence when paused
      for (const id of Array.from(this.lastTrackMeters.keys())) {
        this.lastTrackMeters.set(id, { rms: 0, peak: 0, peakDb: -96, clipping: false });
      }
      this.lastMasterMeter = { rms: 0, peak: 0, peakDb: -96, clipping: false };
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const masterBus = this.ensureMasterBus(ctx);
    this.applyProcessingToBus(
      ctx,
      masterBus,
      masterProcessing ?? createDefaultTrackAudioProcessing(),
      masterVolume,
      0,
    );

    // Measure sidechain energy across non-ducked tracks for audio ducking
    let sidechainPeak = 0;
    for (const track of tracks) {
      if (track.type !== "audio" && track.type !== "video") continue;
      const bus = this.ensureTrackBus(ctx, track.id);
      const reading = this.sampleBusMeter(bus);
      this.lastTrackMeters.set(track.id, reading);
      const mixer = track.mixer ?? createDefaultTrackMixer();
      if (!mixer.processing.duckingEnabled && reading.rms > sidechainPeak) {
        sidechainPeak = reading.rms;
      }
    }
    this.lastMasterMeter = this.sampleBusMeter(masterBus);

    // Apply per-track mixer & DSP parameters
    for (const track of tracks) {
      if (track.type !== "audio" && track.type !== "video") continue;
      const bus = this.ensureTrackBus(ctx, track.id);
      const mixer = track.mixer ?? createDefaultTrackMixer();
      const reading = this.lastTrackMeters.get(track.id) ?? {
        rms: 0,
        peak: 0,
        peakDb: -96,
        clipping: false,
      };
      const gateFactor = computeNoiseGateFactor(reading.peak, mixer.processing.noiseGateThreshold);
      const duckFactor = mixer.processing.duckingEnabled
        ? computeDuckingFactor(
            sidechainPeak,
            mixer.processing.duckingThreshold,
            mixer.processing.duckingAmount,
          )
        : 1;
      const linearVol = mixer.volume * dbToLinear(mixer.gainDb) * gateFactor * duckFactor;
      const combinedPan = Math.max(-1, Math.min(1, mixer.pan + mixer.balance * 0.5));
      this.applyProcessingToBus(ctx, bus, mixer.processing, linearVol, combinedPan);
    }

    const active = resolveActiveAudioClips(tracks, clips, timelineTimeSec);
    const activeIds = new Set(active.map((a) => a.clip.id));

    for (const clipId of Array.from(this.voices.keys())) {
      if (!activeIds.has(clipId)) {
        this.stopVoice(clipId);
      }
    }

    for (const { clip, track } of active) {
      if (!clip.assetId || clip.playback.freezeFrame) {
        this.stopVoice(clip.id);
        continue;
      }

      const buf = this.getBuffer(clip.assetId, clip.playback.reverse);
      if (!buf) continue;

      const localTime = Math.max(0, timelineTimeSec - clip.startTime);
      const u = Math.max(0, Math.min(1, localTime / Math.max(0.01, clip.duration)));
      const speed =
        clip.playback.speedRampEnabled && clip.playback.speedRampPoints
          ? evaluateSpeedAtNormalizedTime(clip.playback.speedRampPoints, u, clip.playback.speed)
          : Math.max(0.25, Math.min(4, clip.playback.speed || 1));

      const gainValue = this.computeClipEnvelopeGain(clip, timelineTimeSec);
      const existing = this.voices.get(clip.id);
      const wantLoop = Boolean(clip.playback.loop);

      if (
        existing &&
        existing.assetId === clip.assetId &&
        existing.reverse === clip.playback.reverse &&
        existing.loop === wantLoop &&
        existing.trackId === track.id
      ) {
        existing.gain.gain.setTargetAtTime(gainValue, ctx.currentTime, 0.02);
        if (Math.abs(existing.speed - speed) > 0.01) {
          existing.source.playbackRate.setTargetAtTime(
            Math.max(0.1, Math.min(6, speed)),
            ctx.currentTime,
            0.03,
          );
          existing.speed = speed;
        }
        continue;
      }

      if (existing) {
        this.stopVoice(clip.id);
      }

      const syncOffset = clip.playback.audioSyncOffsetSec ?? 0;
      const adjustedLocal = Math.max(0, localTime + syncOffset);
      const remTimeline = Math.max(0, clip.duration - localTime);
      if (remTimeline <= 0.02) continue;

      let sourceOffset = clip.playback.reverse
        ? Math.max(0, buf.duration - clip.sourceOut + adjustedLocal * speed)
        : Math.max(0, clip.sourceIn + adjustedLocal * speed);

      if (wantLoop && buf.duration > 0.05) {
        sourceOffset = ((sourceOffset % buf.duration) + buf.duration) % buf.duration;
      }
      if (sourceOffset >= buf.duration - 0.01) continue;

      const srcDuration = wantLoop
        ? undefined
        : Math.min(buf.duration - sourceOffset, remTimeline * speed);
      if (srcDuration !== undefined && srcDuration <= 0.01) continue;

      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = wantLoop;
      if (wantLoop) {
        source.loopStart = Math.max(0, Math.min(buf.duration - 0.05, clip.sourceIn));
        source.loopEnd = Math.max(source.loopStart + 0.05, Math.min(buf.duration, clip.sourceOut));
      }
      source.playbackRate.value = Math.max(0.1, Math.min(6, speed));

      const gain = ctx.createGain();
      gain.gain.value = gainValue;

      const trackBus = this.ensureTrackBus(ctx, track.id);
      source.connect(gain);
      gain.connect(trackBus.input);

      source.onended = () => {
        if (this.voices.get(clip.id)?.source === source) {
          this.voices.delete(clip.id);
        }
      };

      try {
        if (wantLoop) {
          source.start(0, sourceOffset);
        } else {
          source.start(0, sourceOffset, srcDuration);
        }
        this.voices.set(clip.id, {
          source,
          gain,
          trackId: track.id,
          clipId: clip.id,
          assetId: clip.assetId,
          reverse: clip.playback.reverse,
          loop: wantLoop,
          speed,
          startTimelineTime: timelineTimeSec,
        });
      } catch {
        this.stopVoice(clip.id);
      }
    }
  }

  /** Called when user scrubs or jumps playhead during playback to re-align all active voices. */
  resyncAfterSeek(): void {
    this.stopAll();
  }

  stopAll(): void {
    for (const clipId of Array.from(this.voices.keys())) {
      this.stopVoice(clipId);
    }
  }

  dispose(): void {
    this.stopAll();
    this.trackBuses.clear();
    this.masterBus = null;
    this.sharedImpulse = null;
    this.buffers.clear();
    this.reversedBuffers.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

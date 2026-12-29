import { computeFadeEnvelope, type TrimRange } from "./audioTrim";
import { encodeAudioBufferToWavBlob } from "./packageValidation";

/**
 * Decodes an audio file and renders a trimmed 16-bit PCM WAV clip with fade envelopes
 * so Content Package Manager can optionally include `02_AUDIO/Trimmed_Audio.wav`.
 */
export async function renderTrimmedAudioWav(
  audioFile: File,
  range: TrimRange,
): Promise<{ blob: Blob; durationSec: number } | null> {
  if (!audioFile || !range.isTrimmed || range.duration <= 0.2) return null;
  if (typeof window === "undefined") return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const arrayBuffer = await audioFile.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const sampleRate = decoded.sampleRate;
    const channels = Math.min(2, Math.max(1, decoded.numberOfChannels));
    const startFrame = Math.max(0, Math.floor(range.start * sampleRate));
    const maxFrames = Math.max(0, decoded.length - startFrame);
    const clipFrames = Math.min(maxFrames, Math.max(1, Math.floor(range.duration * sampleRate)));
    if (clipFrames <= 0) return null;

    const offline = new OfflineAudioContext(channels, clipFrames, sampleRate);
    const outBuffer = offline.createBuffer(channels, clipFrames, sampleRate);

    for (let c = 0; c < channels; c += 1) {
      const src = decoded.getChannelData(c);
      const dst = outBuffer.getChannelData(c);
      for (let i = 0; i < clipFrames; i += 1) {
        const localSec = i / sampleRate;
        const gain = computeFadeEnvelope(
          localSec,
          clipFrames / sampleRate,
          range.fadeInSec,
          range.fadeOutSec,
        );
        dst[i] = src[startFrame + i] * gain;
      }
    }

    const blob = encodeAudioBufferToWavBlob(outBuffer);
    return { blob, durationSec: clipFrames / sampleRate };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

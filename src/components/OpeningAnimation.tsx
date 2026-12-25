import { useEffect, useRef, useState } from "react";
import { DEFAULT_LOGO_URL } from "../constants/presets";
import {
  computeFallbackBeatFrame,
  OPENING_DURATION_MS,
  OPENING_EXIT_START_MS,
  startOpeningAudio,
} from "../utils/openingSound";

interface OpeningAnimationProps {
  onComplete: () => void;
  customSoundFile?: File | null;
  soundEnabled?: boolean;
}

const BAR_COUNT = 11;

export function OpeningAnimation({
  onComplete,
  customSoundFile = null,
  soundEnabled = true,
}: OpeningAnimationProps) {
  const [exiting, setExiting] = useState(false);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);

  const logoWrapRef = useRef<HTMLDivElement>(null);
  const titleWrapRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const pulseRingRef = useRef<HTMLDivElement>(null);
  const outerRingRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const controller = soundEnabled ? startOpeningAudio(customSoundFile) : null;
    const startTs = performance.now();
    let rafId = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let polarity = 1;
    let lastKickTs = -999;
    let lastUnlockHint = false;

    const unlock = () => {
      controller?.tryResume();
    };
    if (controller) {
      window.addEventListener("pointerdown", unlock, { passive: true });
      window.addEventListener("touchstart", unlock, { passive: true });
      window.addEventListener("click", unlock, { passive: true });
      window.addEventListener("keydown", unlock, { passive: true });
    }

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const frame = controller ? controller.getBeatFrame(elapsed) : computeFallbackBeatFrame(elapsed);

      const showHint =
        Boolean(controller) &&
        !frame.isAudioPlaying &&
        elapsed > 650 &&
        elapsed < OPENING_EXIT_START_MS;
      if (showHint !== lastUnlockHint) {
        lastUnlockHint = showHint;
        setNeedsAudioUnlock(showHint);
      }

      // Snappy attack, smooth musical release
      smoothBass += (frame.bass - smoothBass) * (frame.bass > smoothBass ? 0.58 : 0.16);
      smoothMid += (frame.mid - smoothMid) * (frame.mid > smoothMid ? 0.45 : 0.18);

      if (frame.bass > 0.62 && now - lastKickTs > 320) {
        polarity = -polarity;
        lastKickTs = now;
      }

      if (logoWrapRef.current) {
        const s = 1 + smoothBass * 0.15;
        const tilt = smoothBass > 0.35 ? polarity * smoothBass * 2.2 : 0;
        const glowAlpha = (0.28 + smoothBass * 0.52).toFixed(3);
        const glowPx = Math.round(40 + smoothBass * 58);
        logoWrapRef.current.style.transform = `scale(${s.toFixed(4)}) rotate(${tilt.toFixed(2)}deg)`;
        logoWrapRef.current.style.boxShadow = `0 0 ${glowPx}px rgba(245, 158, 11, ${glowAlpha}), 0 0 ${Math.round(
          16 + smoothMid * 26
        )}px rgba(255, 255, 255, ${(0.18 + smoothMid * 0.25).toFixed(3)})`;
      }

      if (titleWrapRef.current) {
        const ts = 1 + smoothBass * 0.055;
        titleWrapRef.current.style.transform = `scale(${ts.toFixed(4)})`;
      }

      if (glowRef.current) {
        const gScale = 0.92 + smoothBass * 0.42;
        glowRef.current.style.transform = `scale(${gScale.toFixed(4)})`;
        glowRef.current.style.opacity = (0.48 + smoothBass * 0.52).toFixed(3);
      }

      if (pulseRingRef.current) {
        const rs = 0.95 + smoothBass * 0.52;
        pulseRingRef.current.style.transform = `scale(${rs.toFixed(4)})`;
        pulseRingRef.current.style.opacity = (0.2 + smoothBass * 0.65).toFixed(3);
      }

      if (outerRingRef.current) {
        const os = 1 + smoothMid * 0.14;
        outerRingRef.current.style.transform = `scale(${os.toFixed(4)}) rotate(${(
          elapsed * 0.025
        ).toFixed(2)}deg)`;
      }

      if (progressRef.current) {
        const pct = Math.min(100, (elapsed / OPENING_EXIT_START_MS) * 100);
        progressRef.current.style.width = `${pct.toFixed(2)}%`;
      }

      for (let i = 0; i < BAR_COUNT; i += 1) {
        const el = barRefs.current[i];
        if (!el) continue;
        const h = frame.bars[i] ?? 0.12;
        el.style.transform = `scaleY(${Math.max(0.14, h).toFixed(3)})`;
        el.style.opacity = (0.55 + h * 0.45).toFixed(3);
      }

      if (elapsed < OPENING_DURATION_MS) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    const tExit = window.setTimeout(() => setExiting(true), OPENING_EXIT_START_MS);
    const tDone = window.setTimeout(() => onCompleteRef.current(), OPENING_DURATION_MS);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
      if (controller) {
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("touchstart", unlock);
        window.removeEventListener("click", unlock);
        window.removeEventListener("keydown", unlock);
        controller.stop();
      }
    };
  }, [customSoundFile, soundEnabled]);

  return (
    <div
      role="dialog"
      aria-label="Opening TY Visualizer Studio"
      data-testid="opening-animation"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#070709] text-zinc-100 transition-opacity duration-500 ${
        exiting ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Beat-reactive radial studio glow */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(245,158,11,0.34)_0%,rgba(245,158,11,0.12)_38%,transparent_68%)] will-change-transform sm:h-[640px] sm:w-[640px]"
      />

      {/* Center Emblem + Beat Rings */}
      <div className="relative flex items-center justify-center">
        <div
          ref={outerRingRef}
          className="pointer-events-none absolute h-64 w-64 rounded-full border border-dashed border-amber-400/35 will-change-transform sm:h-72 sm:w-72"
        />
        <div
          ref={pulseRingRef}
          className="pointer-events-none absolute h-44 w-44 rounded-full border-2 border-amber-400/55 will-change-transform sm:h-52 sm:w-52"
        />

        {/* Fast spring pop-in wrapper */}
        <div className="opening-pop-fast">
          <div
            ref={logoWrapRef}
            className="relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-3xl border border-white/30 bg-white shadow-[0_0_50px_rgba(245,158,11,0.38)] will-change-transform sm:h-36 sm:w-36"
          >
            <img
              src={DEFAULT_LOGO_URL}
              alt="TY Visualizer Studio"
              className="h-full w-full object-contain p-2"
            />
            <div className="opening-shimmer pointer-events-none absolute inset-0" />
          </div>
        </div>
      </div>

      {/* App Name & Tagline — fast pop-in + beat bounce */}
      <div className="opening-title-pop mt-9">
        <div
          ref={titleWrapRef}
          className="flex flex-col items-center text-center will-change-transform"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.42em] text-amber-400">
            TY Music Studio
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_18px_rgba(245,158,11,0.3)] sm:text-4xl">
            TY Visualizer Studio
          </h1>
          <p className="mt-2 text-xs tracking-wide text-zinc-400">
            Audio Visualizer · Karaoke Lirik · Ekspor Video HD–4K
          </p>
        </div>
      </div>

      {/* Beat-synced 11-bar live equalizer */}
      <div className="mt-7 flex h-9 items-end gap-1.5" aria-hidden="true">
        {Array.from({ length: BAR_COUNT }).map((_, i) => (
          <span
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            className="w-1.5 origin-bottom rounded-full bg-gradient-to-t from-amber-600 via-amber-300 to-white will-change-transform"
            style={{
              height: `${i === 5 ? 36 : i === 4 || i === 6 ? 32 : i === 3 || i === 7 ? 28 : 24}px`,
              transform: "scaleY(0.18)",
            }}
          />
        ))}
      </div>

      {/* Exact 5-second progress bar (no skip button) */}
      <div className="mt-7 h-0.5 w-52 overflow-hidden rounded-full bg-white/10">
        <div
          ref={progressRef}
          className="h-full rounded-full bg-gradient-to-r from-zinc-200 via-amber-400 to-amber-500"
          style={{ width: "0%" }}
        />
      </div>

      {/* Subtle hint only when browser autoplay policy pauses sound before first gesture */}
      <p
        className={`mt-3 text-[11px] tracking-wide text-amber-300/85 transition-opacity duration-300 ${
          needsAudioUnlock ? "opacity-100" : "opacity-0"
        }`}
      >
        Ketuk layar untuk mengaktifkan suara opening
      </p>
    </div>
  );
}

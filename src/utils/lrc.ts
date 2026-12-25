import type { LyricLine, LyricWord } from "../types/studio";

let lyricSeq = 1;
export function createLyricId(): string {
  lyricSeq += 1;
  return `lyr-${Date.now()}-${lyricSeq}`;
}

export function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatLrcTimestamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalCs = Math.round(safe * 100);
  const mins = Math.floor(totalCs / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function parseTimestampToken(mins: string, secs: string, fracRaw?: string): number {
  const f = fracRaw ?? "0";
  const frac =
    f.length === 1 ? Number(f) / 10 : f.length === 2 ? Number(f) / 100 : Number(f) / 1000;
  return Math.max(0, Number(mins) * 60 + Number(secs) + frac);
}

/**
 * Parses inline Enhanced LRC word tags like:
 * "<00:12.40> Aku <00:12.90> menunggu <00:13.60> senja"
 */
export function parseInlineWordTags(content: string): { plainText: string; words?: LyricWord[] } {
  const wordTagRegex = /<(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?>\s*([^<]+)/g;
  const matches = Array.from(content.matchAll(wordTagRegex));
  if (matches.length === 0) {
    return { plainText: content.replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, "").trim() };
  }

  const words: LyricWord[] = [];
  for (const m of matches) {
    const time = parseTimestampToken(m[1], m[2], m[3]);
    const chunk = m[4].trim();
    if (!chunk) continue;
    // Handle multi-word chunks attached to one inline timestamp cleanly
    const subWords = chunk.split(/\s+/).filter(Boolean);
    subWords.forEach((sw, idx) => {
      words.push({
        time: idx === 0 ? time : Number((time + idx * 0.22).toFixed(3)),
        text: sw,
      });
    });
  }

  if (words.length === 0) {
    return { plainText: content.replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, "").trim() };
  }

  return {
    plainText: words.map((w) => w.text).join(" "),
    words,
  };
}

/**
 * Breaks a single overly long lyric line (for example when AI puts an entire verse
 * or song under one [mm:ss.xx] tag) into sequential short single-sentence lines.
 * Preserves exact Enhanced LRC word timestamps when present.
 */
export function splitLongLyricLine(
  line: LyricLine,
  options: { maxWords?: number; maxChars?: number; pauseGapSec?: number } = {}
): LyricLine[] {
  const maxWords = options.maxWords ?? 14;
  const maxChars = options.maxChars ?? 92;
  const pauseGapSec = options.pauseGapSec ?? 2.0;

  // Case 1: Enhanced LRC word tags present -> split ONLY on sentence endings, clear vocal pauses, or truly merged paragraphs
  if (line.words && line.words.length > 0) {
    const groups: LyricWord[][] = [];
    let current: LyricWord[] = [];
    let charLen = 0;

    for (let i = 0; i < line.words.length; i += 1) {
      const word = line.words[i];
      const prev = current.length > 0 ? current[current.length - 1] : null;
      const wordLen = word.text.length;
      const projectedLen = prev ? charLen + 1 + wordLen : wordLen;
      const gap = prev ? word.time - prev.time : 0;
      const prevEndedSentence = prev ? /[.!?;]$/.test(prev.text) : false;
      const prevEndedClause = prev ? /[,:]$/.test(prev.text) : false;

      const shouldBreak =
        current.length > 0 &&
        (prevEndedSentence ||
          gap >= pauseGapSec ||
          current.length >= maxWords ||
          projectedLen > maxChars ||
          (prevEndedClause && (current.length >= 9 || charLen >= 60)));

      if (shouldBreak) {
        groups.push(current);
        current = [word];
        charLen = wordLen;
      } else {
        current.push(word);
        charLen = projectedLen;
      }
    }
    if (current.length > 0) groups.push(current);

    return groups.map((group) => ({
      id: createLyricId(),
      time: Math.max(0, Number(group[0].time.toFixed(3))),
      text: group.map((w) => w.text).join(" "),
      words: group.map((w) => ({ ...w })),
    }));
  }

  // Case 2: Plain line text -> split merged sentences/paragraphs into concise lines
  const segments = splitIntoSingleSentences(line.text, maxChars);
  if (segments.length <= 1) {
    return [{ ...line, text: segments[0] ?? line.text.trim() }];
  }

  // Distribute ascending timestamps proportional to word count (~0.42s/word, min 2.2s/line)
  let cursor = line.time;
  return segments.map((seg, idx) => {
    const start = Number(cursor.toFixed(2));
    const wordsCount = seg.split(/\s+/).filter(Boolean).length;
    const estDur = Math.max(2.2, Math.min(5.2, wordsCount * 0.44 + 0.6));
    cursor += estDur;
    return {
      id: idx === 0 ? line.id : createLyricId(),
      time: start,
      text: seg,
    };
  });
}

function splitInlineTimestampSegments(rawLine: string): Array<{ time: number; content: string }> {
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const matches = Array.from(rawLine.matchAll(tagRegex));
  if (matches.length === 0) return [];

  const result: Array<{ time: number; content: string }> = [];
  let pendingTimes: number[] = [];

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    const time = parseTimestampToken(match[1], match[2], match[3]);
    const contentStart = (match.index ?? 0) + match[0].length;
    const contentEnd = i + 1 < matches.length ? (matches[i + 1].index ?? rawLine.length) : rawLine.length;
    const segmentText = rawLine.slice(contentStart, contentEnd).trim();

    if (!segmentText) {
      // Standard repeated chorus shorthand like [00:12.00][01:05.00] Lyric text
      pendingTimes.push(time);
      continue;
    }

    const timesForSegment = [...pendingTimes, time];
    pendingTimes = [];
    for (const t of timesForSegment) {
      result.push({ time: t, content: segmentText });
    }
  }

  return result;
}

export function parseLrc(rawText: string): LyricLine[] {
  const normalizedRaw = rawText.replace(/\\r\\n|\\n/g, "\n");
  const lines = normalizedRaw.split(/\r?\n/);
  const parsed: LyricLine[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Skip metadata tags like [ar:Artist], [ti:Title], [by:Author]
    if (/^\[(ti|ar|al|by|offset|length|re|ve):/i.test(trimmed)) continue;

    const segments = splitInlineTimestampSegments(trimmed);
    if (segments.length === 0) continue;

    for (const seg of segments) {
      const { plainText, words } = parseInlineWordTags(seg.content);
      if (!plainText) continue;

      const baseLine: LyricLine = {
        id: createLyricId(),
        time: seg.time,
        text: plainText,
        ...(words && words.length > 0 ? { words: words.map((w) => ({ ...w })) } : {}),
      };

      const splitLines = splitLongLyricLine(baseLine);
      parsed.push(...splitLines);
    }
  }

  return parsed.sort((a, b) => a.time - b.time);
}

/**
 * Ensures any multi-line or merged plain-text lyric line is strictly redistributed
 * with non-overlapping timestamps relative to the next line when possible.
 */
export function normalizeLyricLines(lines: LyricLine[]): LyricLine[] {
  const sorted = [...lines].sort((a, b) => a.time - b.time);
  const output: LyricLine[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    const next = i + 1 < sorted.length ? sorted[i + 1] : null;
    const parts = splitLongLyricLine(current);
    if (parts.length <= 1) {
      output.push(parts[0] ?? current);
      continue;
    }

    // If word timestamps existed, trust them as-is
    if (current.words && current.words.length > 0) {
      output.push(...parts);
      continue;
    }

    // Otherwise fit inside [current.time, next.time) when a next line exists
    if (next && next.time > current.time + 0.5) {
      const span = next.time - current.time;
      const weights = parts.map((p) => Math.max(1, p.text.split(/\s+/).filter(Boolean).length));
      const total = weights.reduce((a, b) => a + b, 0);
      let cursor = current.time;
      parts.forEach((p, idx) => {
        output.push({ ...p, time: Number(cursor.toFixed(2)) });
        cursor += (weights[idx] / total) * span;
      });
    } else {
      output.push(...parts);
    }
  }

  return output.sort((a, b) => a.time - b.time);
}

export function updateLyricLineText(lines: LyricLine[], id: string, nextText: string): LyricLine[] {
  const clean = nextText.replace(/\s+/g, " ").trim();
  return lines.map((line) => {
    if (line.id !== id) return line;
    // Drop old word timestamps if word count changed so rendering stays synced cleanly
    const oldCount = line.words?.length ?? 0;
    const newTokens = clean.split(/\s+/).filter(Boolean);
    const updatedWords =
      line.words && oldCount === newTokens.length && newTokens.length > 0
        ? line.words.map((w, idx) => ({ ...w, text: newTokens[idx] }))
        : undefined;
    return {
      ...line,
      text: clean,
      words: updatedWords,
    };
  });
}

export function hasLrcTimestamps(rawText: string): boolean {
  return /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(rawText);
}

export function hasWordLevelTimestamps(lines: LyricLine[]): boolean {
  return lines.some((l) => Array.isArray(l.words) && l.words.length > 0);
}

/**
 * Splits accidentally merged long paragraphs into sequential concise sentence lines
 * (never dumps all lyrics onto the video at the same time).
 */
export function splitIntoSingleSentences(rawLine: string, maxChars = 64): string[] {
  const clean = rawLine.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  // Prefer natural sentence boundaries first
  const bySentence = clean
    .split(/(?<=[.!?;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const output: string[] = [];
  for (const part of bySentence) {
    if (part.length <= maxChars) {
      output.push(part);
      continue;
    }
    // Break on commas if that produces clean phrases
    const byClause = part
      .split(/(?<=,)\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const clause of byClause) {
      if (clause.length <= maxChars) {
        output.push(clause);
        continue;
      }
      // Otherwise break neatly at word boundaries (~7-9 words per line)
      const words = clause.split(/\s+/);
      let chunk = "";
      for (const w of words) {
        const next = chunk ? `${chunk} ${w}` : w;
        if (next.length > maxChars && chunk) {
          output.push(chunk);
          chunk = w;
        } else {
          chunk = next;
        }
      }
      if (chunk) output.push(chunk);
    }
  }
  return output;
}

export function plainTextToDraftLyrics(rawText: string, stepSeconds = 5): LyricLine[] {
  const normalizedRaw = rawText.replace(/\\r\\n|\\n/g, "\n");
  const rawLines = normalizedRaw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const lines: string[] = [];
  for (const rl of rawLines) {
    lines.push(...splitIntoSingleSentences(rl));
  }

  return lines.map((text, index) => ({
    id: createLyricId(),
    time: index * stepSeconds,
    text,
  }));
}

/**
 * Converts pasted full-song plain lyrics (without timestamps) into one LyricLine
 * per non-empty line, preserving exact line order. Each line is marked timeUnset
 * so users can manually pick timestamps per row inside Daftar Lirik.
 */
export function plainLyricsToUnassignedLines(rawText: string): LyricLine[] {
  const normalized = rawText.replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  return normalized
    .split("\n")
    .map((line) =>
      line
        .replace(/\[\s*\d{1,3}:\d{2}(?:[.,]\d{1,3})?\s*\]/g, "")
        .replace(/<\s*\d{1,3}:\d{2}(?:[.,]\d{1,3})?\s*>/g, "")
        .replace(/^\s*\[(?:ti|ar|al|au|by|re|ve|offset):[^\]]*\]\s*$/i, "")
        .replace(/\s{2,}/g, " ")
        .trim()
    )
    .filter(Boolean)
    .map((text) => ({
      id: createLyricId(),
      time: 0,
      timeUnset: true,
      text,
    }));
}

/**
 * Keeps timed lines sorted chronologically at the top and keeps unassigned
 * (timeUnset) lines neatly grouped after them in their original relative order.
 */
export function compareLyricLines(a: LyricLine, b: LyricLine): number {
  const aUnset = Boolean(a.timeUnset);
  const bUnset = Boolean(b.timeUnset);
  if (aUnset && bUnset) return 0;
  if (aUnset) return 1;
  if (bUnset) return -1;
  return a.time - b.time;
}

export function serializeLrc(lines: LyricLine[], includeWordTags = true): string {
  const sorted = [...lines].sort(compareLyricLines);
  return sorted
    .map((line) => {
      const lineTag = `[${formatLrcTimestamp(line.time)}]`;
      if (includeWordTags && line.words && line.words.length > 0) {
        const inline = line.words
          .map((w) => `<${formatLrcTimestamp(w.time)}> ${w.text.trim()}`)
          .join(" ");
        return `${lineTag} ${inline}`;
      }
      return `${lineTag} ${line.text.trim()}`;
    })
    .join("\n");
}

function shiftWords(words: LyricWord[] | undefined, deltaSeconds: number): LyricWord[] | undefined {
  if (!words || words.length === 0) return undefined;
  return words.map((w) => ({
    ...w,
    time: Math.max(0, Number((w.time + deltaSeconds).toFixed(2))),
  }));
}

export function shiftLineTime(
  lines: LyricLine[],
  id: string,
  deltaSeconds: number
): LyricLine[] {
  return lines
    .map((line) => {
      if (line.id !== id) return line;
      const nextTime = Math.max(0, Number((line.time + deltaSeconds).toFixed(2)));
      const appliedDelta = nextTime - line.time;
      return {
        ...line,
        time: nextTime,
        timeUnset: undefined,
        endTime:
          typeof line.endTime === "number"
            ? Math.max(nextTime + 0.5, Number((line.endTime + appliedDelta).toFixed(2)))
            : undefined,
        words: shiftWords(line.words, appliedDelta),
      };
    })
    .sort(compareLyricLines);
}

export function setLineTimeExact(
  lines: LyricLine[],
  id: string,
  exactSeconds: number
): LyricLine[] {
  const clamped = Math.max(0, Number(exactSeconds.toFixed(2)));
  return lines
    .map((line) => {
      if (line.id !== id) return line;
      const appliedDelta = clamped - line.time;
      return {
        ...line,
        time: clamped,
        timeUnset: undefined,
        endTime:
          typeof line.endTime === "number"
            ? Math.max(clamped + 0.5, Number((line.endTime + appliedDelta).toFixed(2)))
            : undefined,
        words: shiftWords(line.words, appliedDelta),
      };
    })
    .sort(compareLyricLines);
}

export function shiftAllLyrics(lines: LyricLine[], offsetSeconds: number): LyricLine[] {
  return lines
    .map((line) => {
      if (line.timeUnset) return line;
      const nextTime = Math.max(0, Number((line.time + offsetSeconds).toFixed(2)));
      const appliedDelta = nextTime - line.time;
      return {
        ...line,
        time: nextTime,
        endTime:
          typeof line.endTime === "number"
            ? Math.max(nextTime + 0.5, Number((line.endTime + appliedDelta).toFixed(2)))
            : undefined,
        words: shiftWords(line.words, appliedDelta),
      };
    })
    .sort(compareLyricLines);
}

/**
 * Returns active line index strictly based on assigned line timestamps.
 * Returns -1 when currentTime is BEFORE the first assigned lyric timestamp.
 */
export function findActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].timeUnset) continue;
    if (currentTime + 0.03 >= lines[i].time) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function getLyricLineEndTime(
  lines: LyricLine[],
  index: number,
  fallbackDuration = 5.5
): number {
  const line = lines[index];
  if (!line) return 0;
  if (typeof line.endTime === "number" && line.endTime > line.time) {
    return line.endTime;
  }
  const nextLine = index + 1 < lines.length ? lines[index + 1] : null;
  if (nextLine) {
    // Allow generous natural phrasing while avoiding lingering during long instrumentals
    return Math.min(nextLine.time, line.time + Math.max(fallbackDuration, 8.5));
  }
  if (line.words && line.words.length > 0) {
    const lastWordTime = line.words[line.words.length - 1].time;
    return Math.max(line.time + fallbackDuration, lastWordTime + 1.8);
  }
  return line.time + fallbackDuration;
}

/**
 * Checks whether a lyric line is actively inside the singer's vocal window.
 * Used when strict gating is active to hide lyrics before the singer starts
 * and fade out cleanly during long instrumental breaks after a line finishes.
 */
export function isLyricLineActiveWindow(
  lines: LyricLine[],
  index: number,
  currentTime: number,
  fallbackDuration = 5.5
): boolean {
  if (index < 0 || index >= lines.length) return false;
  const line = lines[index];
  if (currentTime + 0.03 < line.time) return false;
  const end = getLyricLineEndTime(lines, index, fallbackDuration);
  return currentTime <= end + 0.35;
}

export function getLyricLineProgress(
  lines: LyricLine[],
  activeIndex: number,
  currentTime: number,
  fallbackDuration = 5.0
): number {
  if (activeIndex < 0 || activeIndex >= lines.length) return 0;
  const start = lines[activeIndex].time;
  const nextStart =
    activeIndex + 1 < lines.length
      ? lines[activeIndex + 1].time
      : start + fallbackDuration;
  const span = Math.max(0.8, Math.min(10, nextStart - start - 0.25));
  return Math.max(0, Math.min(1, (currentTime - start) / span));
}

export interface TimedWord {
  text: string;
  start: number;
  end: number;
}

/**
 * Returns exact per-word timing schedule for a lyric line.
 * Uses Enhanced LRC word tags when present; otherwise distributes duration
 * proportionally to word length so singing cadence feels natural.
 */
export function computeWordSchedule(
  line: LyricLine,
  nextLineTime: number | null,
  fallbackDuration = 4.6
): TimedWord[] {
  const lineStart = line.time;
  const lineEnd =
    typeof line.endTime === "number" && line.endTime > lineStart
      ? line.endTime
      : nextLineTime !== null && nextLineTime > lineStart
        ? Math.min(nextLineTime - 0.15, lineStart + 8.5)
        : lineStart + fallbackDuration;

  if (line.words && line.words.length > 0) {
    return line.words.map((w, idx) => {
      const start = Math.max(0, w.time);
      const nextWord = idx + 1 < line.words!.length ? line.words![idx + 1] : null;
      const naturalEnd = nextWord
        ? Math.max(start + 0.08, nextWord.time)
        : Math.max(start + 0.45, lineEnd);
      return { text: w.text, start, end: naturalEnd };
    });
  }

  const tokens = line.text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const totalSpan = Math.max(0.8, lineEnd - lineStart);
  // Weight slightly by character count + minimal base beat per word
  const weights = tokens.map((tok) => 1.2 + Math.min(10, tok.replace(/[^a-zA-Z0-9]/g, "").length) * 0.45);
  const weightSum = weights.reduce((a, b) => a + b, 0);

  let cursor = lineStart;
  return tokens.map((text, idx) => {
    const dur = (weights[idx] / weightSum) * totalSpan;
    const start = cursor;
    cursor += dur;
    return { text, start, end: cursor };
  });
}

/**
 * Returns the index of the currently sung word, or -1 if playback has NOT
 * yet reached the first word's timestamp.
 */
export function getActiveWordIndex(schedule: TimedWord[], currentTime: number): number {
  if (schedule.length === 0) return -1;
  if (currentTime + 0.025 < schedule[0].start) return -1;
  let active = 0;
  for (let i = 0; i < schedule.length; i += 1) {
    if (currentTime + 0.025 >= schedule[i].start) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function stripToPlainText(rawText: string): string {
  if (!hasLrcTimestamps(rawText)) {
    return rawText.replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, "").trim();
  }
  return parseLrc(rawText)
    .map((line) => line.text)
    .join("\n");
}

import test from "node:test";
import assert from "node:assert/strict";
import {
  computeWordSchedule,
  findActiveLyricIndex,
  formatLrcTimestamp,
  formatTime,
  getActiveWordIndex,
  getLyricLineProgress,
  hasLrcTimestamps,
  hasWordLevelTimestamps,
  isLyricLineActiveWindow,
  parseLrc,
  plainLyricsToUnassignedLines,
  plainTextToDraftLyrics,
  serializeLrc,
  setLineTimeExact,
  shiftAllLyrics,
  shiftLineTime,
  splitIntoSingleSentences,
  splitLongLyricLine,
  stripToPlainText,
  updateLyricLineText,
} from "./lrc";

test("formatTime formats mm:ss cleanly and clamps negative values", () => {
  assert.equal(formatTime(0), "00:00");
  assert.equal(formatTime(65.4), "01:05");
  assert.equal(formatTime(-12), "00:00");
});

test("formatLrcTimestamp formats mm:ss.xx with centisecond precision", () => {
  assert.equal(formatLrcTimestamp(12.4), "00:12.40");
  assert.equal(formatLrcTimestamp(125.05), "02:05.05");
});

test("parseLrc parses metadata-stripped chronological lyric lines", () => {
  const sample = [
    "[ti:Senja]",
    "[ar:TY MUSIC STUDIO]",
    "[00:13.00] Baris kedua",
    "[00:06.50] Baris pertama",
    "[00:20.125] Baris ketiga",
  ].join("\n");

  const parsed = parseLrc(sample);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].text, "Baris pertama");
  assert.equal(parsed[0].time, 6.5);
  assert.equal(parsed[1].text, "Baris kedua");
  assert.equal(Math.abs(parsed[2].time - 20.125) < 0.001, true);
});

test("shiftLineTime, setLineTimeExact, and shiftAllLyrics clamp at 0 and keep order", () => {
  const lines = plainTextToDraftLyrics("Satu\nDua\nTiga", 5);
  const clamped = shiftLineTime(lines, lines[1].id, -6);
  const dua = clamped.find((l) => l.text === "Dua");
  assert.equal(dua?.time, 0);

  const reordered = shiftLineTime(lines, lines[2].id, -6);
  assert.equal(reordered[1].text, "Tiga");
  assert.equal(reordered[1].time, 4);

  const exact = setLineTimeExact(lines, lines[0].id, 12.75);
  assert.equal(exact[exact.length - 1].text, "Satu");
  assert.equal(exact[exact.length - 1].time, 12.75);

  const offsetDown = shiftAllLyrics(lines, -3);
  assert.equal(offsetDown[0].time, 0);
  assert.equal(offsetDown[1].time, 2);
  assert.equal(offsetDown[2].time, 7);
});

test("findActiveLyricIndex picks the right active lyric line", () => {
  const lines = parseLrc("[00:05.00] A\n[00:10.00] B\n[00:18.00] C");
  assert.equal(findActiveLyricIndex(lines, 1.0), -1);
  assert.equal(findActiveLyricIndex(lines, 5.0), 0);
  assert.equal(findActiveLyricIndex(lines, 14.5), 1);
  assert.equal(findActiveLyricIndex(lines, 25.0), 2);
});

test("serializeLrc round-trips cleanly and stripToPlainText removes timestamps", () => {
  const input = "[00:02.00] Awal\n[00:08.50] Akhir";
  assert.equal(hasLrcTimestamps(input), true);
  assert.equal(stripToPlainText(input), "Awal\nAkhir");
  const roundTrip = serializeLrc(parseLrc(input));
  assert.equal(roundTrip, input);
});

test("getLyricLineProgress computes smooth karaoke sweep progress and clamps bounds", () => {
  const lines = parseLrc("[00:05.00] Satu\n[00:10.25] Dua");
  assert.equal(getLyricLineProgress(lines, -1, 6), 0);
  assert.equal(getLyricLineProgress(lines, 0, 5), 0);
  // span = (10.25 - 5.0) - 0.25 = 5.0s
  assert.equal(getLyricLineProgress(lines, 0, 7.5), 0.5);
  assert.equal(getLyricLineProgress(lines, 0, 11), 1);
  // last line uses fallbackDuration (5.0 - 0.25 = 4.75s)
  const lastMid = getLyricLineProgress(lines, 1, 10.25 + 2.375, 5.0);
  assert.equal(Math.abs(lastMid - 0.5) < 0.001, true);
  assert.equal(getLyricLineProgress(lines, 1, 20, 5.0), 1);
});

test("Enhanced LRC word-level tags parse, serialize, shift, and strip cleanly", () => {
  const input = "[00:04.00] <00:04.00> Lampu <00:04.80> kota <00:05.60> meredup";
  const parsed = parseLrc(input);
  assert.equal(parsed.length, 1);
  assert.equal(hasWordLevelTimestamps(parsed), true);
  assert.equal(parsed[0].text, "Lampu kota meredup");
  assert.equal(parsed[0].words?.length, 3);
  assert.equal(parsed[0].words?.[1].time, 4.8);
  assert.equal(serializeLrc(parsed), input);
  assert.equal(stripToPlainText(input), "Lampu kota meredup");

  const shifted = shiftLineTime(parsed, parsed[0].id, 1.5);
  assert.equal(shifted[0].time, 5.5);
  assert.equal(shifted[0].words?.[0].time, 5.5);
  assert.equal(shifted[0].words?.[1].time, 6.3);
});

test("isLyricLineActiveWindow and getActiveWordIndex strictly gate before singer timestamp", () => {
  const lines = parseLrc(
    "[00:04.00] <00:04.00> Satu <00:04.70> dua\n[00:15.00] <00:15.00> Tiga <00:15.80> empat"
  );
  // Strictly hidden before first lyric timestamp at 00:04.00
  assert.equal(findActiveLyricIndex(lines, 0), -1);
  assert.equal(findActiveLyricIndex(lines, 3.8), -1);
  assert.equal(isLyricLineActiveWindow(lines, 0, 3.5), false);
  // Active during sung phrase
  assert.equal(isLyricLineActiveWindow(lines, 0, 4.5), true);
  // Hidden during long instrumental gap after phrase finishes
  assert.equal(isLyricLineActiveWindow(lines, 0, 14.0), false);

  const sched = computeWordSchedule(lines[0], lines[1].time);
  assert.equal(getActiveWordIndex(sched, 3.2), -1);
  assert.equal(getActiveWordIndex(sched, 4.05), 0);
  assert.equal(getActiveWordIndex(sched, 4.85), 1);

  // Proportional fallback for plain line-level LRC
  const plainLines = parseLrc("[00:05.00] Halo dunia musik");
  const fallbackSched = computeWordSchedule(plainLines[0], 9.0);
  assert.equal(fallbackSched.length, 3);
  assert.equal(getActiveWordIndex(fallbackSched, 4.2), -1);
  assert.equal(getActiveWordIndex(fallbackSched, 5.05), 0);
});

test("splitIntoSingleSentences and plainTextToDraftLyrics break merged paragraphs into sequential single lines", () => {
  const merged =
    "Malam ini begitu sunyi di antara cahaya kota yang mulai meredup perlahan. Aku masih menunggu suara lembutmu kembali menyapa hati ini. Semoga lagu ini menemani langkahmu sampai fajar tiba.";
  const split = splitIntoSingleSentences(merged, 64);
  assert.equal(split.length >= 3, true);
  assert.equal(split.every((line) => line.length <= 64), true);

  const drafts = plainTextToDraftLyrics(merged, 4);
  assert.equal(drafts.length, split.length);
  for (let i = 1; i < drafts.length; i += 1) {
    assert.equal(drafts[i].time > drafts[i - 1].time, true);
  }
  assert.equal(drafts[0].time, 0);
});

test("parseLrc splits inline multiple [mm:ss.xx] timestamps on one line without duplicating lyrics", () => {
  const merged =
    "[00:04.00] Lampu kota meredup [00:09.50] Menyisakan bayangmu diam [00:15.20] Angin malam berhembus pelan";
  const parsed = parseLrc(merged);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].text, "Lampu kota meredup");
  assert.equal(parsed[0].time, 4);
  assert.equal(parsed[1].text, "Menyisakan bayangmu diam");
  assert.equal(parsed[1].time, 9.5);
  assert.equal(parsed[2].text, "Angin malam berhembus pelan");
  assert.equal(parsed[2].time, 15.2);
});

test("parseLrc splits chorus shorthand [t1][t2] text properly", () => {
  const input = "[00:12.00][01:02.50] Aku masih menunggumu pulang";
  const parsed = parseLrc(input);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].time, 12);
  assert.equal(parsed[1].time, 62.5);
  assert.equal(parsed[0].text, "Aku masih menunggumu pulang");
  assert.equal(parsed[1].text, "Aku masih menunggumu pulang");
});

test("parseLrc splits a whole song merged into one Enhanced LRC line using vocal pauses and length", () => {
  const oneGiantLine =
    "[00:04.00] <00:04.00> Lampu <00:04.45> kota <00:04.90> mulai <00:05.35> meredup " +
    "<00:08.50> Menyisakan <00:09.00> bayangmu <00:09.45> yang <00:09.90> diam " +
    "<00:14.20> Angin <00:14.65> malam <00:15.10> membawa <00:15.60> kenangan " +
    "<00:16.05> lama <00:16.50> yang <00:16.95> tak <00:17.30> pernah <00:17.75> usai";
  const parsed = parseLrc(oneGiantLine);
  assert.equal(parsed.length >= 3, true);
  assert.equal(parsed[0].text, "Lampu kota mulai meredup");
  assert.equal(parsed[0].time, 4);
  assert.equal(parsed[1].text, "Menyisakan bayangmu yang diam");
  assert.equal(parsed[1].time, 8.5);
  assert.equal(parsed[2].time, 14.2);
  // Preserves word-level tags on each split line while keeping full sentences intact
  assert.equal(hasWordLevelTimestamps(parsed), true);
  assert.equal(parsed.every((l) => (l.words?.length ?? 0) <= 14), true);
});

test("parseLrc splits literal escaped newlines and giant plain-text paragraphs into ascending lines", () => {
  const escaped = "[00:03.00] Baris satu\\n[00:07.50] Baris dua";
  const parsedEscaped = parseLrc(escaped);
  assert.equal(parsedEscaped.length, 2);
  assert.equal(parsedEscaped[0].text, "Baris satu");
  assert.equal(parsedEscaped[1].text, "Baris dua");

  const giantPlain =
    "[00:05.00] Lampu kota mulai meredup pelan di ujung malam ini. Menyisakan bayangmu yang tak pernah hilang dari ingatan. Angin malam berhembus pelan membawa doa.";
  const parsedPlain = parseLrc(giantPlain);
  assert.equal(parsedPlain.length >= 3, true);
  for (let i = 1; i < parsedPlain.length; i += 1) {
    assert.equal(parsedPlain[i].time > parsedPlain[i - 1].time, true);
  }
  assert.equal(splitLongLyricLine(parsedPlain[0]).length, 1);
});

test("updateLyricLineText edits text and keeps or resets word timestamps accurately", () => {
  const parsed = parseLrc("[00:04.00] <00:04.00> Satu <00:04.50> dua");
  const sameCount = updateLyricLineText(parsed, parsed[0].id, "Tiga empat");
  assert.equal(sameCount[0].text, "Tiga empat");
  assert.equal(sameCount[0].words?.length, 2);
  assert.equal(sameCount[0].words?.[0].text, "Tiga");

  const diffCount = updateLyricLineText(parsed, parsed[0].id, "Tiga empat lima");
  assert.equal(diffCount[0].text, "Tiga empat lima");
  assert.equal(diffCount[0].words, undefined);
});

test("plainLyricsToUnassignedLines keeps exact line order, strips tags, and leaves timestamps unset", () => {
  const input = [
    "[ti:Lagu Baru]",
    "",
    "  Baris pertama lagu  ",
    "[00:12.00] Baris kedua tanpa waktu",
    "   ",
    "Baris ketiga <00:25.00> utuh",
  ].join("\n");

  const lines = plainLyricsToUnassignedLines(input);
  assert.equal(lines.length, 3);
  assert.deepEqual(
    lines.map((l) => l.text),
    ["Baris pertama lagu", "Baris kedua tanpa waktu", "Baris ketiga utuh"],
  );
  assert.equal(lines.every((l) => l.time === 0 && l.timeUnset === true), true);

  // Unset lines must never trigger falsely at 00:00.00
  assert.equal(findActiveLyricIndex(lines, 0), -1);
  assert.equal(findActiveLyricIndex(lines, 15), -1);

  // Setting row 1 manually moves it to timed section while rows 2 & 3 stay in exact original order after it
  const afterRow1 = setLineTimeExact(lines, lines[0].id, 12.5);
  assert.equal(afterRow1[0].text, "Baris pertama lagu");
  assert.equal(afterRow1[0].time, 12.5);
  assert.equal(afterRow1[0].timeUnset, undefined);
  assert.equal(afterRow1[1].text, "Baris kedua tanpa waktu");
  assert.equal(afterRow1[1].timeUnset, true);
  assert.equal(afterRow1[2].text, "Baris ketiga utuh");
  assert.equal(afterRow1[2].timeUnset, true);

  // Setting row 3 earlier than row 1 sorts timed lines chronologically while row 2 stays unset below
  const afterRow3 = setLineTimeExact(afterRow1, afterRow1[2].id, 4.2);
  assert.deepEqual(
    afterRow3.map((l) => ({ text: l.text, time: l.time, unset: Boolean(l.timeUnset) })),
    [
      { text: "Baris ketiga utuh", time: 4.2, unset: false },
      { text: "Baris pertama lagu", time: 12.5, unset: false },
      { text: "Baris kedua tanpa waktu", time: 0, unset: true },
    ],
  );

  // Global shift leaves unset lines untouched
  const shifted = shiftAllLyrics(afterRow3, 2);
  assert.equal(shifted[0].time, 6.2);
  assert.equal(shifted[1].time, 14.5);
  assert.equal(shifted[2].time, 0);
  assert.equal(shifted[2].timeUnset, true);
  assert.equal(findActiveLyricIndex(shifted, 7.0), 0);
  assert.equal(findActiveLyricIndex(shifted, 15.0), 1);

  // Shifting an unset line directly clears timeUnset
  const shiftedUnset = shiftLineTime(shifted, shifted[2].id, 0.5);
  const resolved = shiftedUnset.find((l) => l.text === "Baris kedua tanpa waktu");
  assert.equal(resolved?.time, 0.5);
  assert.equal(resolved?.timeUnset, undefined);
});



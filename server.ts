import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/ogg",
  "audio/webm",
  "audio/flac",
  "audio/x-flac",
  "application/octet-stream",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".mp3": "audio/mp3",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
  ".flac": "audio/flac",
};

const MAX_BASE64_BYTES = 22 * 1024 * 1024; // ~16MB raw audio

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function formatLrcTs(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalCs = Math.round(safe * 100);
  const mins = Math.floor(totalCs / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function parseTsToken(mins: string, secs: string, fracRaw?: string): number {
  const f = fracRaw ?? "0";
  const frac =
    f.length === 1 ? Number(f) / 10 : f.length === 2 ? Number(f) / 100 : Number(f) / 1000;
  return Math.max(0, Number(mins) * 60 + Number(secs) + frac);
}

function splitLongPlainText(text: string, maxChars = 56): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const bySentence = clean
    .split(/(?<=[.!?;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const part of bySentence) {
    if (part.length <= maxChars) {
      out.push(part);
      continue;
    }
    const byClause = part
      .split(/(?<=,)\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const clause of byClause) {
      if (clause.length <= maxChars) {
        out.push(clause);
        continue;
      }
      const words = clause.split(/\s+/);
      let chunk = "";
      for (const w of words) {
        const next = chunk ? `${chunk} ${w}` : w;
        if (next.length > maxChars && chunk) {
          out.push(chunk);
          chunk = w;
        } else {
          chunk = next;
        }
      }
      if (chunk) out.push(chunk);
    }
  }
  return out;
}

interface ParsedEntry {
  time: number;
  text: string;
  words?: Array<{ time: number; text: string }>;
}

function sanitizeLrcOutput(raw: string): string {
  const cleaned = raw
    .replace(/^```(?:lrc|text|plaintext)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .replace(/\\r\\n|\\n/g, "\n")
    .trim();

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const entries: ParsedEntry[] = [];
  const lineTagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const wordTagRegex = /<(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?>\s*([^<]+)/g;

  for (const rawLine of rawLines) {
    if (/^\[(ti|ar|al|by|offset|length|re|ve):/i.test(rawLine)) continue;
    const matches = Array.from(rawLine.matchAll(lineTagRegex));
    if (matches.length === 0) continue;

    let pendingTimes: number[] = [];
    for (let i = 0; i < matches.length; i += 1) {
      const m = matches[i];
      const time = parseTsToken(m[1], m[2], m[3]);
      const startIdx = (m.index ?? 0) + m[0].length;
      const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? rawLine.length) : rawLine.length;
      const content = rawLine.slice(startIdx, endIdx).trim();

      if (!content) {
        pendingTimes.push(time);
        continue;
      }

      const times = [...pendingTimes, time];
      pendingTimes = [];

      const wordMatches = Array.from(content.matchAll(wordTagRegex));
      if (wordMatches.length > 0) {
        const words: Array<{ time: number; text: string }> = [];
        for (const wm of wordMatches) {
          const wt = parseTsToken(wm[1], wm[2], wm[3]);
          const chunk = wm[4].trim();
          if (!chunk) continue;
          const sub = chunk.split(/\s+/).filter(Boolean);
          sub.forEach((sw, idx) => {
            words.push({ time: idx === 0 ? wt : Number((wt + idx * 0.22).toFixed(3)), text: sw });
          });
        }
        if (words.length === 0) continue;

        for (const baseTime of times) {
          const shift = baseTime - words[0].time;
          const applyShift = times.length > 1;
          let group: Array<{ time: number; text: string }> = [];
          let charLen = 0;
          const flushGroup = () => {
            if (group.length === 0) return;
            entries.push({
              time: group[0].time,
              text: group.map((w) => w.text).join(" "),
              words: group,
            });
            group = [];
            charLen = 0;
          };

          for (const w of words) {
            const adj = applyShift ? Math.max(0, Number((w.time + shift).toFixed(3))) : w.time;
            const prev = group.length > 0 ? group[group.length - 1] : null;
            const projected = prev ? charLen + 1 + w.text.length : w.text.length;
            const gap = prev ? adj - prev.time : 0;
            const prevEndSentence = prev ? /[.!?;]$/.test(prev.text) : false;
            const prevEndClause = prev ? /[,:]$/.test(prev.text) : false;
            if (
              prev &&
              (prevEndSentence ||
                gap >= 2.0 ||
                group.length >= 14 ||
                projected > 92 ||
                (prevEndClause && (group.length >= 9 || charLen >= 60)))
            ) {
              flushGroup();
            }
            group.push({ time: adj, text: w.text });
            charLen = group.length === 1 ? w.text.length : charLen + 1 + w.text.length;
          }
          flushGroup();
        }
      } else {
        const plain = content.replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, "").trim();
        if (!plain) continue;
        const segments = splitLongPlainText(plain, 92);
        for (const t of times) {
          let cursor = t;
          for (const seg of segments) {
            entries.push({ time: Number(cursor.toFixed(2)), text: seg });
            const wc = seg.split(/\s+/).filter(Boolean).length;
            cursor += Math.max(2.2, Math.min(5.2, wc * 0.44 + 0.6));
          }
        }
      }
    }
  }

  entries.sort((a, b) => a.time - b.time);

  return entries
    .map((entry) => {
      const tag = `[${formatLrcTs(entry.time)}]`;
      if (entry.words && entry.words.length > 0) {
        return `${tag} ${entry.words.map((w) => `<${formatLrcTs(w.time)}> ${w.text}`).join(" ")}`;
      }
      return `${tag} ${entry.text}`;
    })
    .join("\n");
}

function resolveAudioMime(rawMime: unknown, fileName: unknown): string | null {
  const cleanMime = typeof rawMime === "string" ? rawMime.toLowerCase().split(";")[0].trim() : "";
  const cleanName = typeof fileName === "string" ? fileName.toLowerCase().trim() : "";

  if (cleanMime && cleanMime !== "application/octet-stream") {
    if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) return null;
    if (cleanMime === "audio/x-m4a" || cleanMime === "audio/m4a") return "audio/mp4";
    if (cleanMime === "audio/x-wav" || cleanMime === "audio/wave") return "audio/wav";
    if (cleanMime === "audio/x-flac") return "audio/flac";
    if (cleanMime === "audio/mpeg") return "audio/mp3";
    return cleanMime;
  }

  for (const [ext, mime] of Object.entries(EXT_TO_MIME)) {
    if (cleanName.endsWith(ext)) return mime;
  }

  return "audio/mp3";
}

function getErrorStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "status" in err) {
    const val = (err as { status?: unknown }).status;
    if (typeof val === "number") return val;
  }
  return undefined;
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "26mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    });
  });

  app.post("/api/lyrics/sync", async (req, res) => {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
      res.status(503).json({
        error:
          "Kunci Gemini AI belum tersedia di server. Silakan atur GEMINI_API_KEY pada panel Settings > Secrets.",
      });
      return;
    }

    const body = req.body as {
      audioBase64?: unknown;
      mimeType?: unknown;
      fileName?: unknown;
      mode?: unknown;
      lyricsText?: unknown;
      duration?: unknown;
      wordLevel?: unknown;
    };

    if (typeof body.audioBase64 !== "string" || body.audioBase64.trim().length === 0) {
      res.status(400).json({ error: "Data audio tidak ditemukan. Silakan unggah file audio terlebih dahulu." });
      return;
    }

    const strippedBase64 = body.audioBase64.replace(/^data:[^;]+;base64,/, "").trim();
    if (strippedBase64.length > MAX_BASE64_BYTES) {
      res.status(413).json({
        error: "Ukuran file audio terlalu besar untuk diproses langsung (maksimal sekitar 15 MB).",
      });
      return;
    }

    const resolvedMime = resolveAudioMime(body.mimeType, body.fileName);
    if (!resolvedMime) {
      res.status(400).json({
        error: "Format audio tidak didukung. Gunakan MP3, WAV, M4A, OGG, FLAC, atau WebM.",
      });
      return;
    }

    const mode = body.mode === "guided" ? "guided" : "transcribe";
    const wordLevel = body.wordLevel !== false;
    const lyricsText = typeof body.lyricsText === "string" ? body.lyricsText.trim() : "";
    const durationHint =
      typeof body.duration === "number" && Number.isFinite(body.duration) && body.duration > 0
        ? `Durasi total audio sekitar ${body.duration.toFixed(1)} detik. JANGAN memberi timestamp melewati durasi total audio.`
        : "";

    if (mode === "guided" && !lyricsText) {
      res.status(400).json({
        error: "Mode Sinkronkan Lirik membutuhkan teks lirik di kolom editor terlebih dahulu.",
      });
      return;
    }

    const formatRule = wordLevel
      ? [
          "1. Gunakan format Enhanced LRC PER KATA & PER KALIMAT UTUH (setiap kalimat lagu di satu baris baru menggunakan ENTER/newline).",
          "CONTOH FORMAT WAJIB:",
          "[00:08.20] <00:08.20> Lampu <00:08.85> kota <00:09.40> mulai <00:09.95> meredup",
          "[00:13.50] <00:13.50> Menyisakan <00:14.40> bayangmu <00:15.30> yang <00:15.90> diam",
        ].join("\n")
      : [
          "1. Gunakan format LRC PER KALIMAT UTUH (setiap kalimat lagu di satu baris baru menggunakan ENTER/newline).",
          "CONTOH FORMAT WAJIB:",
          "[00:08.20] Lampu kota mulai meredup",
          "[00:13.50] Menyisakan bayangmu yang diam",
        ].join("\n");

    const systemInstruction = [
      "Anda adalah transkriber dan penyinkron lirik musik profesional berstandar studio rekaman.",
      "ATURAN KETAT:",
      formatRule,
      "2. JAGA SETIAP KALIMAT TETAP UTUH! DILARANG memisahkan kata dari kalimatnya atau memotong satu kalimat lagu ke baris berikutnya. Setiap baris [mm:ss.xx] adalah SATU frasa/kalimat lagu yang dinyanyikan secara utuh (biasanya 4-12 kata). Pisahkan antar kalimat dengan karakter baris baru (newline). DILARANG menggabungkan seluruh lagu menjadi satu paragraf!",
      "3. AKURASI EJAAN & ZERO TYPO: Transkripsikan SETIAP kata yang benar-benar dinyanyikan dengan ejaan baku yang tepat (KBBI untuk Bahasa Indonesia, ejaan kamus standar untuk Bahasa Inggris). DILARANG salah ketik (typo), memutus kata majemuk/kata ulang (mis. 'pelan-pelan', bukan 'pelan pelan' atau 'pe lan'), menggabungkan dua kata, atau menambahkan kata yang tidak dinyanyikan.",
      "4. DILARANG menambahkan teks pembuka, penutup, penjelasan, label [Verse]/[Chorus], nomor baris, atau markdown code fence.",
      "5. Urutkan semua timestamp secara kronologis ketat dari awal sampai akhir lagu.",
      "6. JANGAN menampilkan lirik di intro instrumental sebelum suara penyanyi benar-benar terdengar! Timestamp kata & baris pertama WAJIB tepat pada serangan vokal pertama.",
      "7. Jika audio sepenuhnya instrumental tanpa vokal penyanyi, HANYA kembalikan baris: [00:00.00] ♪ (Instrumental).",
      "8. Format timestamp wajib dua digit menit, dua digit detik, dan dua digit centiseconds: [mm:ss.xx] dan <mm:ss.xx>.",
    ].join("\n");

    const promptText =
      mode === "guided"
        ? `Dengarkan audio ini dengan ketelitian tinggi dan cocokkan setiap ${wordLevel ? "kata tepat pada awal pengucapannya dan setiap baris kalimat" : "baris kalimat"} lirik berikut persis dengan suara penyanyi. Jangan pisahkan kata dari kalimatnya. Pertahankan ejaan asli yang diberikan. Lewati intro instrumental sebelum vokal terdengar.\n${durationHint}\n\nLirik acuan:\n${lyricsText}`
        : `Dengarkan audio ini dari awal hingga akhir dengan ketelitian sangat tinggi. Deteksi SETIAP kata yang dinyanyikan tanpa ada yang terlewat dan tanpa typo, lalu susun dalam ${wordLevel ? "Enhanced LRC per kata dengan kalimat utuh per baris" : "LRC per kalimat utuh per baris"}. Jangan sampai ada kata yang terpisah dari kalimatnya. Lewati intro instrumental sebelum vokal terdengar.\n${durationHint}`;

    // Use instruction-following multimodal models (gemini-3.5-transcribe rejects both thinking_level and system_instruction)
    const candidateModels = ["gemini-3.5-flash-lite", "gemini-helium"];
    let lastError: unknown = null;

    for (const model of candidateModels) {
      try {
        const interaction = await ai.interactions.create({
          model,
          system_instruction: systemInstruction,
          input: [
            {
              type: "audio",
              mime_type: resolvedMime,
              data: strippedBase64,
            },
            {
              type: "text",
              text: promptText,
            },
          ],
          generation_config: {
            thinking_level: "low",
          },
          store: false,
        });

        const rawOutput = (interaction.output_text ?? "").trim();
        let lrc = sanitizeLrcOutput(rawOutput);

        if (!lrc) {
          res.status(422).json({
            error:
              "Tidak ada lirik vokal yang terdeteksi jelas pada file audio ini. Coba mode Guided Sync atau file audio bervokal lebih jelas.",
          });
          return;
        }

        // Lightweight 2nd-pass spelling & typo proofread (text-only, keeps all timestamps verbatim)
        let proofreadApplied = false;
        if (mode === "transcribe" && !lrc.includes("♪ (Instrumental)")) {
          try {
            const proofInteraction = await ai.interactions.create({
              model: "gemini-3.5-flash-lite",
              system_instruction: [
                "Anda adalah editor ejaan lirik musik profesional (Bahasa Indonesia & Inggris).",
                "Perbaiki HANYA typo/salah ketik, kata yang terbelah tidak wajar, atau ejaan tidak baku.",
                "ATURAN MUTLAK:",
                "- JANGAN mengubah, menambah, menghapus, atau menggeser satupun tag timestamp [mm:ss.xx] maupun <mm:ss.xx>.",
                "- JANGAN mengubah jumlah baris maupun memisahkan kata dari kalimatnya.",
                "- JANGAN menggabungkan baris menjadi satu paragraf.",
                "- Kembalikan HANYA teks LRC yang sudah bersih tanpa komentar atau markdown.",
              ].join("\n"),
              input: lrc,
              generation_config: { thinking_level: "minimal" },
              store: false,
            });
            const candidate = sanitizeLrcOutput((proofInteraction.output_text ?? "").trim());
            const origTagCount = (lrc.match(/[\[<]\d{1,2}:\d{2}(?:[.:]\d{1,3})?[\]>]/g) ?? []).length;
            const newTagCount = (candidate.match(/[\[<]\d{1,2}:\d{2}(?:[.:]\d{1,3})?[\]>]/g) ?? []).length;
            if (candidate && origTagCount === newTagCount) {
              lrc = candidate;
              proofreadApplied = true;
            }
          } catch {
            // Silently retain pass 1 result if optional proofread pass fails
          }
        }

        const lineCount = lrc.split("\n").filter(Boolean).length;
        const hasWordTags = /<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/.test(lrc);
        res.json({ lrc, lineCount, hasWordTags, proofreadApplied, model });
        return;
      } catch (err: unknown) {
        lastError = err;
        const status = getErrorStatus(err);
        const msg = err instanceof Error ? err.message.toLowerCase() : "";
        console.error(`Error /api/lyrics/sync (${model}, status=${status}):`, err instanceof Error ? err.message : err);

        // Retry next model for quota/rate-limit, transient overload, or unsupported model error
        if (
          status === 429 ||
          status === 503 ||
          status === 404 ||
          msg.includes("rate limit") ||
          msg.includes("resource_exhausted") ||
          msg.includes("not found") ||
          msg.includes("not supported")
        ) {
          continue;
        }
        break;
      }
    }

    const finalStatus = getErrorStatus(lastError);
    const finalMsg = lastError instanceof Error ? lastError.message : "";
    const lower = finalMsg.toLowerCase();

    if (finalStatus === 429 || lower.includes("rate limit") || lower.includes("resource_exhausted")) {
      res.status(429).json({
        error:
          "Kuota Gemini AI sedang mencapai batas harian/menit. Tunggu beberapa saat atau gunakan API key dengan kuota lebih tinggi di Settings > Secrets.",
      });
      return;
    }

    if (finalStatus === 403 || lower.includes("api_key") || lower.includes("permission_denied")) {
      res.status(403).json({
        error: "Kunci Gemini API tidak valid atau ditolak. Periksa kembali pengaturan Secrets Anda.",
      });
      return;
    }

    if (finalStatus === 400 || lower.includes("invalid_argument")) {
      res.status(400).json({
        error:
          "File audio tidak bisa dibaca oleh model AI. Coba konversi ke MP3 atau WAV standar lalu unggah ulang.",
      });
      return;
    }

    res.status(502).json({
      error: "Gagal menganalisis audio dengan Gemini AI. Pastikan format audio valid lalu coba lagi.",
    });
  });

  app.post("/api/ai/generate-content", async (req, res) => {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
      res.status(503).json({
        error:
          "Kunci Gemini AI belum tersedia di server. Silakan atur GEMINI_API_KEY pada panel Settings > Secrets.",
      });
      return;
    }

    const body = (req.body ?? {}) as {
      songTitle?: unknown;
      lyrics?: unknown;
      theme?: unknown;
      genre?: unknown;
      mood?: unknown;
      targetPlatform?: unknown;
      durationSec?: unknown;
      audioName?: unknown;
      hasAudioAnalysis?: unknown;
      audioHighlights?: unknown;
    };

    const sanitize = (v: unknown, maxLen: number): string =>
      typeof v === "string" ? v.replace(/\0/g, "").trim().slice(0, maxLen) : "";

    const songTitle = sanitize(body.songTitle, 140);
    const lyrics = sanitize(body.lyrics, 8000);
    const theme = sanitize(body.theme, 400);
    const genre = sanitize(body.genre, 80);
    const mood = sanitize(body.mood, 120);
    const targetPlatform = sanitize(body.targetPlatform, 40) || "TikTok";
    const audioName = sanitize(body.audioName, 160);
    const durationSec =
      typeof body.durationSec === "number" && Number.isFinite(body.durationSec) && body.durationSec > 0
        ? Math.min(3600, body.durationSec)
        : 0;

    if (!songTitle && !lyrics && !theme) {
      res.status(400).json({
        error: "Isi minimal Judul Lagu, Lirik, atau Tema terlebih dahulu.",
      });
      return;
    }

    const rawHighlights = Array.isArray(body.audioHighlights) ? body.audioHighlights : [];
    const audioHighlights = rawHighlights
      .slice(0, 5)
      .map((item) => {
        const h = (item ?? {}) as Record<string, unknown>;
        const startSec = Number(h.startSec);
        const endSec = Number(h.endSec);
        const score = Number(h.score);
        if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) {
          return null;
        }
        return {
          startSec: Number(Math.max(0, startSec).toFixed(1)),
          endSec: Number(Math.min(durationSec > 0 ? durationSec : 3600, endSec).toFixed(1)),
          score: Number.isFinite(score) ? Number(score.toFixed(2)) : 0.8,
          label: sanitize(h.label, 80) || "Puncak Energi",
        };
      })
      .filter((x): x is { startSec: number; endSec: number; score: number; label: string } => x !== null);

    const hasAudioAnalysis = Boolean(body.hasAudioAnalysis) && audioHighlights.length > 0;

    const systemInstruction = [
      "Anda adalah asisten kreatif musik, penulis cerita emosional, dan sutradara konten pendek profesional untuk TY MUSIC STUDIO.",
      "Selalu jawab dalam Bahasa Indonesia yang alami, puitis namun tetap membumi dan mudah diedit pengguna.",
      "ATURAN KETAT:",
      "1. DILARANG menjanjikan atau mengklaim bahwa suatu konten 'pasti viral', 'dijamin FYP', atau menjamin jumlah tayangan.",
      "2. Gunakan informasi yang diberikan (judul, lirik, tema, genre, mood, target platform). Jangan mengarang fakta pribadi penyanyi.",
      "3. Untuk storyboard, berikan 4 sampai 5 scene berurutan dengan durationSec antara 3 sampai 7 detik.",
      "4. Untuk hashtags, berikan 8 sampai 12 tagar relevan diawali tanda #.",
      hasAudioAnalysis
        ? "5. Data timestamp puncak energi audio tersedia. Gunakan salah satu rentang timestamp tersebut pada musicSegmentRecommendation dengan basis 'audio_analysis', dan berikan catatan bahwa pengguna tetap dapat mengonfirmasi ulang di pemutar audio."
        : "5. Analisis audio tidak tersedia. Wajib isi musicSegmentRecommendation.basis = 'lyrics_structure', startSec = null, endSec = null, serta jelaskan bagian lirik mana yang paling kuat secara emosional dan minta pengguna mengonfirmasi timestamp audio secara manual.",
    ].join("\n");

    const promptParts = [
      `Judul Lagu: ${songTitle || "(belum diisi)"}`,
      `Genre: ${genre || "(bebas)"}`,
      `Mood: ${mood || "(bebas)"}`,
      `Tema: ${theme || "(ambil dari lirik)"}`,
      `Target Platform: ${targetPlatform}`,
      durationSec > 0 ? `Durasi Audio: ${durationSec.toFixed(1)} detik` : "Durasi Audio: belum tersedia",
      audioName ? `File Audio: ${audioName}` : "File Audio: belum dimuat",
      hasAudioAnalysis
        ? `Kandidat Puncak Energi Audio (lokal):\n${audioHighlights
            .map((h) => `- ${h.startSec}s sampai ${h.endSec}s (skor ${h.score}, ${h.label})`)
            .join("\n")}`
        : "Kandidat Timestamp Audio: tidak tersedia.",
      lyrics ? `\nLirik Lagu:\n${lyrics}` : "\nLirik Lagu: belum diisi (susun berdasarkan judul, tema, dan mood).",
      "\nHasilkan paket konten kreatif terstruktur sesuai skema JSON yang diminta.",
    ];

    const responseSchema = {
      type: "object",
      properties: {
        songAnalysis: {
          type: "object",
          properties: {
            mainTheme: { type: "string" },
            lyricMeaning: { type: "string" },
            dominantEmotion: { type: "string" },
            songAtmosphere: { type: "string" },
            mostEmotionalPart: { type: "string" },
          },
          required: [
            "mainTheme",
            "lyricMeaning",
            "dominantEmotion",
            "songAtmosphere",
            "mostEmotionalPart",
          ],
        },
        emotionalQuotes: {
          type: "object",
          properties: {
            shortQuotes: { type: "array", items: { type: "string" } },
            touchingLines: { type: "array", items: { type: "string" } },
            reflectiveSentences: { type: "array", items: { type: "string" } },
            openingHooks: { type: "array", items: { type: "string" } },
          },
          required: ["shortQuotes", "touchingLines", "reflectiveSentences", "openingHooks"],
        },
        videoIdeas: {
          type: "object",
          properties: {
            shortConcept: { type: "string" },
            storyArc: { type: "string" },
            recommendedVisuals: { type: "array", items: { type: "string" } },
            storyboard: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  sceneTitle: { type: "string" },
                  durationSec: { type: "integer" },
                  overlayText: { type: "string" },
                  subtitle: { type: "string" },
                  visualDirection: { type: "string" },
                  mood: { type: "string" },
                },
                required: [
                  "sceneTitle",
                  "durationSec",
                  "overlayText",
                  "subtitle",
                  "visualDirection",
                  "mood",
                ],
              },
            },
          },
          required: ["shortConcept", "storyArc", "recommendedVisuals", "storyboard"],
        },
        socialMediaContent: {
          type: "object",
          properties: {
            youtubeCaption: { type: "string" },
            tiktokCaption: { type: "string" },
            instagramCaption: { type: "string" },
            facebookCaption: { type: "string" },
            hashtags: { type: "array", items: { type: "string" } },
          },
          required: [
            "youtubeCaption",
            "tiktokCaption",
            "instagramCaption",
            "facebookCaption",
            "hashtags",
          ],
        },
        musicSegmentRecommendation: {
          type: "object",
          properties: {
            basis: { type: "string", enum: ["audio_analysis", "lyrics_structure"] },
            startSec: { type: ["number", "null"] },
            endSec: { type: ["number", "null"] },
            sectionLabel: { type: "string" },
            reason: { type: "string" },
            confirmationNote: { type: "string" },
          },
          required: [
            "basis",
            "startSec",
            "endSec",
            "sectionLabel",
            "reason",
            "confirmationNote",
          ],
        },
      },
      required: [
        "songAnalysis",
        "emotionalQuotes",
        "videoIdeas",
        "socialMediaContent",
        "musicSegmentRecommendation",
      ],
    };

    const candidateModels = ["gemini-helium", "gemini-3.5-flash-lite"];
    let lastError: unknown = null;

    for (const model of candidateModels) {
      try {
        const interaction = await ai.interactions.create({
          model,
          system_instruction: systemInstruction,
          input: promptParts.join("\n"),
          generation_config: {
            thinking_level: "low",
          },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: responseSchema,
          },
          store: false,
        });

        const rawText = (interaction.output_text ?? "").trim();
        if (!rawText) {
          throw new Error("Respons AI kosong.");
        }
        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        res.json({
          result: parsed,
          model,
          hasAudioAnalysis,
        });
        return;
      } catch (err: unknown) {
        lastError = err;
        const status = getErrorStatus(err);
        const msg = err instanceof Error ? err.message.toLowerCase() : "";
        console.error(
          `Error /api/ai/generate-content (${model}, status=${status}):`,
          err instanceof Error ? err.message : err,
        );
        if (
          status === 429 ||
          status === 503 ||
          status === 404 ||
          msg.includes("rate limit") ||
          msg.includes("resource_exhausted") ||
          msg.includes("not found")
        ) {
          continue;
        }
        break;
      }
    }

    const finalStatus = getErrorStatus(lastError);
    const finalMsg = lastError instanceof Error ? lastError.message : "";
    const lower = finalMsg.toLowerCase();

    if (finalStatus === 429 || lower.includes("rate limit") || lower.includes("resource_exhausted")) {
      res.status(429).json({
        error:
          "Kuota Gemini AI sedang mencapai batas. Tunggu sebentar lalu coba klik Regenerate.",
      });
      return;
    }

    if (finalStatus === 403 || lower.includes("api_key") || lower.includes("permission_denied")) {
      res.status(403).json({
        error: "Kunci Gemini API tidak valid atau ditolak. Periksa kembali Settings > Secrets.",
      });
      return;
    }

    res.status(502).json({
      error: "Gagal menghasilkan konten dari Gemini AI. Periksa koneksi server lalu coba kembali.",
    });
  });

  if (!IS_PROD) {
    // Self-destructing SW script so any browser still stuck with an older dev-sw.js
    // immediately purges stale caches, unregisters itself, and reloads cleanly.
    const selfDestructSw = `
self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {}
    try {
      await self.registration.unregister();
    } catch {}
    try {
      const clients = await self.clients.matchAll({ type: "window" });
      for (const client of clients) {
        if ("navigate" in client) {
          client.navigate(client.url);
        }
      }
    } catch {}
  })());
});
`;
    app.get(["/dev-sw.js", "/sw.js"], (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Service-Worker-Allowed", "/");
      res.type("application/javascript").send(selfDestructSw);
    });
    app.get("/manifest.webmanifest", (_req, res) => {
      res.status(404).end();
    });
    app.use((req, res, next) => {
      if (req.path === "/" || req.path.endsWith(".html")) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      }
      next();
    });

    // Vite 8 still injects /@vite/client that tries ws://host:24678 even when
    // middlewareMode has hmr:false & ws:false. Serve a minimal style/hot-context
    // shim so dev loads cleanly with zero WebSocket errors behind proxies.
    app.get("/@vite/client", (_req, res) => {
      res.type("application/javascript").send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || !queryToInject) return url;
  const sep = url.includes("?") ? "&" : "?";
  return url + sep + queryToInject;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer } = await import("vite");
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders(res, filePath) {
            if (
              filePath.endsWith("index.html") ||
              filePath.endsWith("sw.js") ||
              filePath.endsWith("manifest.webmanifest")
            ) {
              res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
            }
          },
        }),
      );
      app.get("*", (_req, res) => {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TY MUSIC STUDIO berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Gagal menjalankan server:", error);
  process.exit(1);
});

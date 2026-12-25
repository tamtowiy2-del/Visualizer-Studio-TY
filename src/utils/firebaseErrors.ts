export interface ParsedAuthError {
  code: string;
  message: string;
  friendlyMessage: string;
}

export function extractFirebaseErrorCode(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    const raw = (err as { code?: unknown }).code;
    if (typeof raw === "string") return raw.trim();
  }
  if (err instanceof Error) {
    const match = err.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return "";
}

export function extractFirebaseErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return String(err ?? "");
}

export function isStructuredFirestoreError(err: unknown): boolean {
  const msg = extractFirebaseErrorMessage(err);
  return msg.includes('"operationType"') && msg.includes('"authInfo"');
}

export function parseGoogleAuthError(
  err: unknown,
  currentHostname = "",
): ParsedAuthError {
  const code = extractFirebaseErrorCode(err).toLowerCase();
  const message = extractFirebaseErrorMessage(err);
  const hostLabel = currentHostname.trim() || "domain ini";

  switch (code) {
    case "auth/popup-closed-by-user":
      return {
        code,
        message,
        friendlyMessage: "Popup login Google ditutup sebelum selesai.",
      };
    case "auth/cancelled-popup-request":
      return {
        code,
        message,
        friendlyMessage: "Permintaan login sebelumnya dibatalkan. Silakan klik Masuk Google sekali lagi.",
      };
    case "auth/popup-blocked":
      return {
        code,
        message,
        friendlyMessage:
          "Popup login diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.",
      };
    case "auth/unauthorized-domain":
      return {
        code,
        message,
        friendlyMessage: `Domain "${hostLabel}" belum terdaftar di Firebase Console > Authentication > Settings > Authorized domains.`,
      };
    case "auth/operation-not-allowed":
      return {
        code,
        message,
        friendlyMessage:
          "Provider login Google belum diaktifkan di Firebase Console > Authentication > Sign-in method.",
      };
    case "auth/configuration-not-found":
    case "auth/invalid-api-key":
    case "auth/app-not-authorized":
      return {
        code,
        message,
        friendlyMessage: `Konfigurasi Firebase Auth tidak cocok (${code}). Periksa pengaturan proyek Firebase.`,
      };
    case "auth/network-request-failed":
      return {
        code,
        message,
        friendlyMessage:
          "Koneksi ke server Google/Firebase gagal. Periksa internet atau nonaktifkan pemblokir iklan, lalu coba lagi.",
      };
    case "auth/web-storage-unsupported":
    case "auth/cookie-disabled":
      return {
        code,
        message,
        friendlyMessage:
          "Penyimpanan browser/cookie diblokir. Izinkan cookie pihak ketiga atau buka aplikasi di tab browser utama (bukan mode ketat/incognito).",
      };
    case "auth/too-many-requests":
      return {
        code,
        message,
        friendlyMessage:
          "Terlalu banyak percobaan login dalam waktu singkat. Tunggu beberapa menit lalu coba lagi.",
      };
    case "auth/user-disabled":
      return {
        code,
        message,
        friendlyMessage: "Akun Google ini dinonaktifkan di Firebase Authentication.",
      };
    case "auth/account-exists-with-different-credential":
      return {
        code,
        message,
        friendlyMessage:
          "Email ini sudah terdaftar dengan metode login berbeda di Firebase Authentication.",
      };
    case "auth/internal-error":
    case "auth/missing-initial-state":
      return {
        code,
        message,
        friendlyMessage: `Terjadi kendala sesi popup Google (${code}). Pastikan cookie tidak diblokir dan coba muat ulang halaman.`,
      };
    default: {
      if (isStructuredFirestoreError(err)) {
        return {
          code: "firestore/error",
          message,
          friendlyMessage:
            "Login Google berhasil, namun sinkronisasi profil Cloud gagal. Coba tekan tombol Coba Lagi.",
        };
      }
      const lower = message.toLowerCase();
      if (lower.includes("cross-origin") || lower.includes("popup")) {
        return {
          code: code || "auth/popup-error",
          message,
          friendlyMessage:
            "Browser membatasi jendela popup login di iframe ini. Buka aplikasi langsung di tab baru atau izinkan popup lalu coba lagi.",
        };
      }
      const detail = code ? ` (${code})` : "";
      return {
        code: code || "auth/unknown",
        message,
        friendlyMessage: `Gagal masuk dengan Google${detail}. Periksa izin popup/cookie browser lalu coba lagi.`,
      };
    }
  }
}

export function formatCloudProfileError(err: unknown): string {
  const raw = extractFirebaseErrorMessage(err);
  const lower = raw.toLowerCase();

  if (lower.includes("quota exceeded") || lower.includes("resource-exhausted")) {
    return "Kuota harian Firestore tercapai (reset tengah malam waktu Pasifik). Login tetap aktif & data lokal aman.";
  }
  if (lower.includes("permission-denied") || lower.includes("insufficient permissions")) {
    return "Akses profil Cloud ditolak oleh aturan keamanan Firestore. Pastikan email Google terverifikasi lalu tekan Coba Lagi.";
  }
  if (lower.includes("client is offline") || lower.includes("unavailable") || lower.includes("network")) {
    return "Firestore sedang tidak terjangkau (offline). Login tetap aktif & data lokal aman.";
  }
  return "Profil Cloud belum tersinkron. Tekan Coba Lagi untuk menghubungkan ke Firestore.";
}

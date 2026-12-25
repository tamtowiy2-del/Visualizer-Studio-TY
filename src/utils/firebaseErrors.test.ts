import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractFirebaseErrorCode,
  formatCloudProfileError,
  isStructuredFirestoreError,
  parseGoogleAuthError,
} from "./firebaseErrors";

describe("firebaseErrors", () => {
  it("extracts auth error code from FirebaseError object and error message", () => {
    assert.equal(extractFirebaseErrorCode({ code: "auth/popup-blocked" }), "auth/popup-blocked");
    assert.equal(
      extractFirebaseErrorCode(new Error("Firebase: Error (auth/unauthorized-domain).")),
      "auth/unauthorized-domain",
    );
    assert.equal(extractFirebaseErrorCode(new Error("Generic error")), "");
  });

  it("includes hostname on auth/unauthorized-domain and maps common codes", () => {
    const unauth = parseGoogleAuthError(
      { code: "auth/unauthorized-domain", message: "unauthorized" },
      "custom.example.com",
    );
    assert.equal(unauth.code, "auth/unauthorized-domain");
    assert.ok(unauth.friendlyMessage.includes("custom.example.com"));

    assert.equal(
      parseGoogleAuthError({ code: "auth/operation-not-allowed" }).code,
      "auth/operation-not-allowed",
    );
    assert.ok(
      parseGoogleAuthError({ code: "auth/popup-blocked" }).friendlyMessage.includes("popup"),
    );
    assert.ok(
      parseGoogleAuthError({ code: "auth/internal-error" }).friendlyMessage.includes("auth/internal-error"),
    );
    assert.ok(
      parseGoogleAuthError({ code: "auth/web-storage-unsupported" }).friendlyMessage.includes("cookie"),
    );
  });

  it("detects structured Firestore JSON errors and never misreports them as Google login failure", () => {
    const err = new Error(
      JSON.stringify({
        error: "Missing or insufficient permissions.",
        operationType: "write",
        path: "users/abc",
        authInfo: { userId: "abc", email: "user@gmail.com" },
      }),
    );
    assert.equal(isStructuredFirestoreError(err), true);
    const parsed = parseGoogleAuthError(err);
    assert.equal(parsed.code, "firestore/error");
    assert.ok(parsed.friendlyMessage.includes("Login Google berhasil"));
  });

  it("formats Firestore profile errors clearly for quota, permission, and offline states", () => {
    assert.ok(
      formatCloudProfileError(new Error("Quota exceeded for Firestore")).includes("Kuota"),
    );
    assert.ok(
      formatCloudProfileError(new Error("Missing or insufficient permissions.")).includes(
        "ditolak",
      ),
    );
    assert.ok(
      formatCloudProfileError(new Error("Failed to get document because the client is offline.")).includes(
        "offline",
      ),
    );
  });

  it("includes fallback error code when unknown auth error occurs", () => {
    const parsed = parseGoogleAuthError({ code: "auth/custom-weird-code", message: "boom" });
    assert.equal(parsed.code, "auth/custom-weird-code");
    assert.ok(parsed.friendlyMessage.includes("auth/custom-weird-code"));
  });
});

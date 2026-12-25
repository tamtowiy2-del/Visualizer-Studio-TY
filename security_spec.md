# Security Specification — TY Visualizer Studio (Firestore)

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified Firestore path (including `/test/connection`) denies all reads and writes.
2. **Owner-Only PII Isolation**: `/users/{userId}` stores email and Google profile metadata and is readable/writable strictly by the authenticated, email-verified owner (`request.auth.uid == userId`).
3. **No Self-Assigned Privilege**: `role` on `/users/{userId}` is locked strictly to `'user'` on both create and update.
4. **Master Gate Relationship**: A `CloudSession` (`/users/{userId}/session/current`), `CloudProject` (`/users/{userId}/projects/{projectId}`), or `CloudBrandingPreset` (`/users/{userId}/brandingPresets/{presetId}`) cannot be created unless the parent `/users/{userId}` document exists.
5. **Identity & Temporal Integrity**: `uid`, `ownerId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Payloads & Strict Schemas**: All string fields have explicit `.size()` bounds matching `firebase-blueprint.json`; document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars); `hasAll` + `hasOnly` reject ghost/shadow fields on create; `affectedKeys().hasOnly(...)` restricts update actions. `CloudSession` is strictly constrained to `sessionId == 'current'` with `allow list: if false` and bounded `sourceOrigin` (<= 120 chars), `clientId` (<= 128 chars, alphanumeric/dash/underscore), and `clientUpdatedAtMs`.
7. **Query Enforcer**: All `allow list` rules explicitly evaluate `resource.data.ownerId == request.auth.uid` (no blanket `isSignedIn()` list access).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write** to `/users/alice/projects/p1` -> `PERMISSION_DENIED`.
2. **Cross-user read** of `/users/alice` (PII email leak) by `bob` -> `PERMISSION_DENIED`.
3. **Unverified email write** (`email_verified: false`) to `/users/alice` -> `PERMISSION_DENIED`.
4. **Self-escalation role** `{ role: "admin" }` on `/users/alice` create -> `PERMISSION_DENIED`.
5. **Shadow/ghost field injection** `{ isVerified: true }` on `/users/alice/projects/p1` create -> `PERMISSION_DENIED`.
6. **Identity spoofing** `{ ownerId: "alice" }` written by `bob` into `/users/bob/projects/p1` -> `PERMISSION_DENIED`.
7. **Orphaned subcollection write** creating `/users/alice/projects/p1` before `/users/alice` exists -> `PERMISSION_DENIED`.
8. **ID poisoning** writing to `/users/alice/projects/${"a".repeat(200)}` -> `PERMISSION_DENIED`.
9. **String resource poisoning** setting `rawLyricsText` > 200,000 chars or `name` > 120 chars -> `PERMISSION_DENIED`.
10. **Client-forged timestamp** sending `createdAt: new Date(0)` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Immutable field mutation** updating `ownerId` or `createdAt` on an existing project -> `PERMISSION_DENIED`.
12. **Blanket list query scraping** listing `/users/alice/projects` as `bob` without owner ownership match -> `PERMISSION_DENIED`.

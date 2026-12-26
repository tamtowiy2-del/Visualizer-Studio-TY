import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const RULES_PATH = path.resolve("firestore.rules");
const BLUEPRINT_PATH = path.resolve("firebase-blueprint.json");

describe("firestore.rules security audit invariants", () => {
  const rules = fs.readFileSync(RULES_PATH, "utf8");
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, "utf8")) as {
    entities: Record<string, { properties: Record<string, { maxLength?: number; pattern?: string }> }>;
    firestore: Record<string, unknown>;
  };

  it("defines default-deny catch-all, rules_version 2, and covers every blueprint collection", () => {
    assert.ok(rules.includes("rules_version = '2';"));
    assert.ok(rules.includes("match /{document=**}"));
    assert.ok(rules.includes("allow read, write: if false;"));
    for (const collectionPath of Object.keys(blueprint.firestore)) {
      const leaf = collectionPath.split("/").slice(-2).join("/");
      assert.ok(
        rules.includes(`match /${collectionPath.replace(/^\//, "")}`) || rules.includes(`match /${leaf}`),
        `Missing match block for ${collectionPath}`,
      );
    }
  });

  it("enforces all Dirty Dozen guards (verified auth, ID regex, role lock, Master Gate, immutable fields, list scope)", () => {
    assert.ok(rules.includes("request.auth.token.email_verified == true"));
    assert.ok(rules.includes("request.auth.token.firebase.sign_in_provider == 'google.com'"));
    assert.ok(rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
    assert.ok(rules.includes("data.role == 'user'"));
    assert.ok(rules.includes("exists(/databases/$(database)/documents/users/$(userId))"));
    assert.ok(rules.includes("incoming().ownerId == existing().ownerId"));
    assert.ok(rules.includes("incoming().createdAt == existing().createdAt"));
    assert.ok(rules.includes("incoming().createdAt == request.time"));
    assert.ok(rules.includes("incoming().updatedAt == request.time"));
    assert.ok(rules.includes("allow list: if isOwner(userId) && existing().ownerId == request.auth.uid;"));
    assert.ok(rules.includes("isValidCloudProject(incoming(), userId)"));
    assert.ok(rules.includes("isValidCloudBrandingPreset(incoming(), userId)"));
    assert.ok(rules.includes("isValidCloudSession(incoming(), userId)"));
    assert.ok(rules.includes("isValidUserProfile(incoming())"));
  });

  it("keeps blueprint maxLength limits synchronized verbatim in firestore.rules", () => {
    assert.equal(blueprint.entities.CloudProject.properties.name.maxLength, 120);
    assert.equal(blueprint.entities.CloudProject.properties.rawLyricsText.maxLength, 200000);
    assert.equal(blueprint.entities.CloudSession.properties.sourceOrigin.maxLength, 120);
    assert.ok(rules.includes("data.name.size() <= 120"));
    assert.ok(rules.includes("isOptionalBoundedString(data, 'rawLyricsText', 200000)"));
    assert.ok(rules.includes("isOptionalBoundedString(data, 'sourceOrigin', 120)"));
    assert.ok(rules.includes("isOptionalBoundedString(data, 'email', 254)"));
    assert.ok(rules.includes("isOptionalBoundedString(data, 'photoURL', 500)"));
  });
});

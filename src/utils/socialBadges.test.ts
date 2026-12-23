import assert from "node:assert/strict";
import test from "node:test";
import { formatSocialHandle, getActiveSocialBadges } from "./socialBadges";

test("formatSocialHandle normalizes URLs and handles for all 4 platforms", () => {
  assert.equal(formatSocialHandle("instagram", "tymusic"), "@tymusic");
  assert.equal(formatSocialHandle("instagram", "https://www.instagram.com/tymusic/?hl=id"), "@tymusic");
  assert.equal(formatSocialHandle("tiktok", "@tymusic.id"), "@tymusic.id");
  assert.equal(formatSocialHandle("tiktok", "https://tiktok.com/@tymusic.id/"), "@tymusic.id");
  assert.equal(formatSocialHandle("facebook", "https://facebook.com/TYMusicStudio/"), "TYMusicStudio");
  assert.equal(formatSocialHandle("youtube", "https://www.youtube.com/@TYMusicStudio"), "@TYMusicStudio");
});

test("getActiveSocialBadges returns only filled platforms and respects showSocialBadges", () => {
  const active = getActiveSocialBadges({
    showSocialBadges: true,
    socialInstagram: "tymusic.ig",
    socialTiktok: "   ",
    socialFacebook: "",
    socialYoutube: "@TYMusic",
  });
  assert.equal(active.length, 2);
  assert.deepEqual(
    active.map((b) => b.id),
    ["instagram", "youtube"]
  );
  assert.equal(active[0].label, "@tymusic.ig");
  assert.equal(active[1].label, "@TYMusic");

  const hidden = getActiveSocialBadges({
    showSocialBadges: false,
    socialInstagram: "@tymusic",
    socialYoutube: "@TYMusic",
  });
  assert.equal(hidden.length, 0);
});

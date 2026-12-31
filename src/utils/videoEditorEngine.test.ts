import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDefaultPlayback,
  createDefaultTracks,
  createDefaultTransform,
  type EditorClip,
  type MediaAsset,
} from "../types/videoEditor.ts";
import {
  chooseRulerStep,
  formatTimecode,
  frameToSeconds,
  resolveClipSourceTime,
  secondsToFrame,
  snapToFrame,
  stepFrame,
} from "./timelineClock.ts";
import {
  addTrack,
  applyPipPreset,
  applySpeedToClip,
  createClipFromAsset,
  deleteClips,
  deleteTrack,
  duplicateClips,
  expandSelectionWithGroupsAndLinks,
  groupClips,
  linkClips,
  pasteClipsAtTime,
  reorderTrack,
  resolveActiveAudioClips,
  resolveActiveVisualLayers,
  slideClip,
  slipClip,
  snapTimeToTargets,
  splitClipsAtTime,
  trimClip,
  ungroupClips,
  unlinkClips,
} from "./videoEditorEngine.ts";

function makeClip(overrides: Partial<EditorClip> & { id: string; trackId: string }): EditorClip {
  return {
    assetId: "asset_1",
    kind: "video",
    label: overrides.id,
    startTime: 0,
    duration: 5,
    sourceIn: 0,
    sourceOut: 5,
    sourceDuration: 20,
    groupId: null,
    linkId: null,
    transform: createDefaultTransform("contain"),
    playback: createDefaultPlayback(),
    effects: [],
    transitionIn: { type: "none", durationSec: 0 },
    transitionOut: { type: "none", durationSec: 0 },
    ...overrides,
  };
}

describe("timelineClock", () => {
  it("converts frames/seconds accurately and formats SMPTE timecode", () => {
    assert.equal(secondsToFrame(1, 30), 30);
    assert.equal(frameToSeconds(45, 30), 1.5);
    assert.equal(formatTimecode(0, 30), "00:00:00:00");
    assert.equal(formatTimecode(65.5, 30), "00:01:05:15");
    assert.equal(snapToFrame(1.01, 30), 1);
    assert.equal(stepFrame(1, 1, 30, 10), 31 / 30);
    assert.equal(stepFrame(0, -1, 30, 10), 0);
    assert.ok(chooseRulerStep(150).majorSec <= 1);
  });

  it("resolves source time with speed, reverse, and freeze frame", () => {
    assert.equal(
      resolveClipSourceTime({
        timelineTimeSec: 2,
        startTime: 1,
        duration: 4,
        sourceIn: 3,
        sourceOut: 11,
        speed: 2,
        reverse: false,
        freezeFrame: false,
        freezeAtSec: 0,
      }),
      5,
    );
    assert.equal(
      resolveClipSourceTime({
        timelineTimeSec: 2,
        startTime: 1,
        duration: 4,
        sourceIn: 3,
        sourceOut: 11,
        speed: 1,
        reverse: true,
        freezeFrame: false,
        freezeAtSec: 0,
      }),
      10,
    );
    assert.equal(
      resolveClipSourceTime({
        timelineTimeSec: 3,
        startTime: 1,
        duration: 4,
        sourceIn: 3,
        sourceOut: 11,
        speed: 1,
        reverse: false,
        freezeFrame: true,
        freezeAtSec: 6.5,
      }),
      6.5,
    );
  });
});

describe("videoEditorEngine", () => {
  it("manages tracks (add, reorder, delete with cascade)", () => {
    const base = createDefaultTracks();
    const added = addTrack(base, "video", "Video Top");
    assert.equal(added.tracks.length, base.length + 1);
    assert.equal(added.tracks[0].name, "Video Top");

    const moved = reorderTrack(added.tracks, added.track.id, "down");
    assert.equal(moved[1].id, added.track.id);

    const clip = makeClip({ id: "c1", trackId: added.track.id });
    const deleted = deleteTrack(moved, [clip], added.track.id);
    assert.equal(deleted.tracks.length, base.length);
    assert.equal(deleted.clips.length, 0);
  });

  it("splits clips non-destructively and keeps source offsets continuous", () => {
    const clip = makeClip({ id: "c1", trackId: "t1", startTime: 2, duration: 6, sourceIn: 1, sourceOut: 7 });
    const res = splitClipsAtTime([clip], 5, new Set(["c1"]), 30);
    assert.equal(res.clips.length, 2);
    assert.equal(res.clips[0].duration, 3);
    assert.equal(res.clips[0].sourceOut, 4);
    assert.equal(res.clips[1].startTime, 5);
    assert.equal(res.clips[1].duration, 3);
    assert.equal(res.clips[1].sourceIn, 4);
  });

  it("trims left/right and performs ripple trim, slip, slide, and ripple delete", () => {
    const c1 = makeClip({ id: "c1", trackId: "t1", startTime: 0, duration: 5, sourceIn: 2, sourceOut: 7, sourceDuration: 20 });
    const c2 = makeClip({ id: "c2", trackId: "t1", startTime: 5, duration: 5, sourceIn: 0, sourceOut: 5, sourceDuration: 20 });
    const c3 = makeClip({ id: "c3", trackId: "t1", startTime: 10, duration: 4, sourceIn: 0, sourceOut: 4, sourceDuration: 20 });

    // Trim right with ripple
    const rTrimmed = trimClip([c1, c2], "c1", "right", 3, 30, true);
    assert.equal(rTrimmed[0].duration, 3);
    assert.equal(rTrimmed[1].startTime, 3);

    // Slip keeps timeline position & duration identical while sliding sourceIn/Out
    const slipped = slipClip([c1], "c1", 2);
    assert.equal(slipped[0].startTime, 0);
    assert.equal(slipped[0].duration, 5);
    assert.equal(slipped[0].sourceIn, 4);
    assert.equal(slipped[0].sourceOut, 9);

    // Slide keeps total span constant while trimming neighbors
    const slid = slideClip([c1, c2, c3], "c2", 1, 30);
    assert.equal(slid[0].duration, 6);
    assert.equal(slid[1].startTime, 6);
    assert.equal(slid[2].startTime, 11);
    assert.equal(slid[2].duration, 3);

    // Ripple delete shifts downstream clip left
    const rDeleted = deleteClips([c1, c2, c3], new Set(["c1"]), true, 30);
    assert.equal(rDeleted.length, 2);
    assert.equal(rDeleted[0].startTime, 0);
    assert.equal(rDeleted[1].startTime, 5);
  });

  it("supports group/ungroup, link/unlink, duplicate, paste, snap, speed, and PiP", () => {
    const c1 = makeClip({ id: "c1", trackId: "tv" });
    const c2 = makeClip({ id: "c2", trackId: "ta", kind: "audio", startTime: 0, duration: 5 });

    const grouped = groupClips([c1, c2], new Set(["c1", "c2"]));
    assert.ok(grouped[0].groupId);
    assert.equal(grouped[0].groupId, grouped[1].groupId);
    const expandedG = expandSelectionWithGroupsAndLinks(grouped, new Set(["c1"]));
    assert.equal(expandedG.size, 2);
    assert.equal(ungroupClips(grouped, new Set(["c1"]))[1].groupId, null);

    const linked = linkClips([c1, c2], new Set(["c1", "c2"]));
    assert.equal(expandSelectionWithGroupsAndLinks(linked, new Set(["c2"])).size, 2);
    assert.equal(unlinkClips(linked, new Set(["c1"]))[0].linkId, null);

    const dup = duplicateClips([c1], new Set(["c1"]), 30);
    assert.equal(dup.clips.length, 2);
    assert.equal(dup.clips[1].startTime, 5);

    const pasted = pasteClipsAtTime([c1], [c1], 12, 30);
    assert.equal(pasted.clips[1].startTime, 12);

    const snap = snapTimeToTargets(4.92, [0, 5, 10], 0.15, 30, true);
    assert.equal(snap.time, 5);
    assert.equal(snap.snappedTo, 5);

    const sped = applySpeedToClip(c1, 2, 30);
    assert.equal(sped.duration, 2.5);

    const pip = applyPipPreset(c1.transform, "bottom-right", 1920, 1080);
    assert.ok(pip.positionX > 0 && pip.positionY > 0);
    assert.equal(pip.scaleX, 0.34);
  });

  it("resolves active visual layers bottom-to-top and respects hide/mute/solo", () => {
    const tracks = createDefaultTracks();
    const asset: MediaAsset = {
      id: "a1",
      name: "Clip",
      originalName: "clip.mp4",
      kind: "video",
      mimeType: "video/mp4",
      sizeBytes: 1024,
      durationSec: 10,
      width: 1920,
      height: 1080,
      folderId: null,
      createdAt: 0,
      missing: false,
    };
    const vClip = createClipFromAsset({ asset, trackId: "trk_video_1", startTime: 0, fps: 30 });
    const oClip = makeClip({ id: "ov", trackId: "trk_overlay_1", kind: "overlay", startTime: 0, duration: 5 });
    const aClip = makeClip({ id: "au", trackId: "trk_audio_1", kind: "audio", startTime: 0, duration: 5 });

    const layers = resolveActiveVisualLayers(tracks, [oClip, vClip, aClip], 2);
    assert.equal(layers.length, 2);
    assert.equal(layers[0].clip.id, vClip.id); // painted first (background)
    assert.equal(layers[1].clip.id, oClip.id); // painted second (foreground)

    const soloTracks = tracks.map((t) => (t.id === "trk_overlay_1" ? { ...t, solo: true } : t));
    assert.equal(resolveActiveVisualLayers(soloTracks, [oClip, vClip], 2).length, 1);

    const mutedTracks = tracks.map((t) => (t.id === "trk_audio_1" ? { ...t, muted: true } : t));
    assert.equal(resolveActiveAudioClips(mutedTracks, [aClip], 2).length, 0);
  });
});

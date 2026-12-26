import type { BgPresetId } from "../types/studio";

export interface SyncBgGuardInput {
  localPreset: BgPresetId;
  remotePreset: BgPresetId | undefined;
  sanitizedRemotePreset: BgPresetId;
  defaultPreset: BgPresetId;
  hasLocalBgImage: boolean;
  hasLocalBgVideo: boolean;
  isHydrated: boolean;
  isPhotoPreset: (id: BgPresetId) => boolean;
}

/**
 * Prevents remote Cloud Sync snapshots (which cannot carry local image/video blobs)
 * or premature hydration states from silently replacing an active background image
 * or photo preset with a gradient fallback.
 */
export function resolveSyncedBgPreset(input: SyncBgGuardInput): BgPresetId {
  const {
    localPreset,
    remotePreset,
    sanitizedRemotePreset,
    defaultPreset,
    hasLocalBgImage,
    hasLocalBgVideo,
    isHydrated,
    isPhotoPreset,
  } = input;

  const localUsesCustomImage =
    localPreset === "custom_image" && (hasLocalBgImage || !isHydrated);
  const localUsesCustomVideo =
    localPreset === "custom_video" && (hasLocalBgVideo || !isHydrated);

  // Never let a remote snapshot clobber an active local custom image or video
  if (localUsesCustomImage || localUsesCustomVideo) {
    return localPreset;
  }

  // If the remote snapshot itself refers to custom media we do not have locally,
  // keep the user's current local background instead of snapping to dusk_gradient.
  if (
    (remotePreset === "custom_image" && !hasLocalBgImage) ||
    (remotePreset === "custom_video" && !hasLocalBgVideo)
  ) {
    return localPreset;
  }

  // Protect a chosen photographic preset from being overwritten by the default gradient
  if (isPhotoPreset(localPreset) && remotePreset === defaultPreset) {
    return localPreset;
  }

  return sanitizedRemotePreset;
}

/**
 * Determines whether a local custom background preset should be preserved
 * while applying a Quick Preset.
 */
export function shouldPreserveCustomBgOnPreset(params: {
  currentPreset: BgPresetId;
  hasLocalBgImage: boolean;
  hasLocalBgVideo: boolean;
}): boolean {
  return (
    (params.currentPreset === "custom_image" && params.hasLocalBgImage) ||
    (params.currentPreset === "custom_video" && params.hasLocalBgVideo)
  );
}

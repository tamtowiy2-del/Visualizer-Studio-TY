import {
  AudioWaveform,
  Image as ImageIcon,
  Redo2,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  Subtitles,
  Type,
  Undo2,
} from "lucide-react";
import type {
  AudioMeterLevels,
  LyricLine,
  QuickPresetId,
  SidebarTab,
  StudioState,
} from "../types/studio";
import type { SavedBrandingPreset } from "../utils/studioStorage";
import { TAB_RESET_LABELS } from "../utils/tabReset";
import { AudioEffectsTab } from "./tabs/AudioEffectsTab";
import { BackgroundTab } from "./tabs/BackgroundTab";
import { LyricsTab } from "./tabs/LyricsTab";
import { MixerEqMetronomeTab } from "./tabs/MixerEqMetronomeTab";
import { TextLogoTab } from "./tabs/TextLogoTab";
import { VisualTab } from "./tabs/VisualTab";

interface ControlSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  state: StudioState;
  bgImageName: string;
  bgVideoName: string;
  logoName: string;
  lyrics: LyricLine[];
  rawLyricsText: string;
  currentTime: number;
  meterLevels: AudioMeterLevels;
  hasUploadedAudio: boolean;
  aiStatus: "idle" | "converting" | "analyzing" | "success" | "error";
  aiMessage: string | null;
  onUpdate: (patch: Partial<StudioState>) => void;
  onApplyPreset: (id: QuickPresetId) => void;
  onReset: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  undoCount?: number;
  redoCount?: number;
  onUndo?: () => void;
  onRedo?: () => void;
  onUploadBgImage: (file: File) => void;
  onUploadBgVideo: (file: File) => void;
  onClearBgMedia: () => void;
  onUploadLogo: (file: File) => void;
  onClearLogo: () => void;
  onRawLyricsChange: (text: string) => void;
  onApplyRawLyrics: () => void;
  onApplyPlainLyrics: (plainText: string) => void;
  onShiftLine: (id: string, delta: number) => void;
  onTapSyncLine: (id: string) => void;
  onDeleteLine: (id: string) => void;
  onEditLineText: (id: string, nextText: string) => void;
  onGlobalOffset: (offset: number) => void;
  onSeekToLine: (time: number) => void;
  onDownloadLrc: () => void;
  onRunAiSync: (mode: "transcribe" | "guided", wordLevel: boolean) => void;
  volume: number;
  isMuted: boolean;
  isMetroPlaying: boolean;
  activeBeat: number;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleMetronome: () => void;
  brandingPresets?: SavedBrandingPreset[];
  onSaveBrandingPreset?: (name: string) => Promise<boolean>;
  onApplyBrandingPreset?: (id: string) => Promise<void>;
  onOverwriteBrandingPreset?: (id: string, name: string) => Promise<void>;
  onDeleteBrandingPreset?: (id: string) => Promise<void>;
}

const TABS: Array<{ id: SidebarTab; label: string; icon: typeof SlidersHorizontal }> = [
  { id: "visual", label: "Visual", icon: SlidersHorizontal },
  { id: "background", label: "Background", icon: ImageIcon },
  { id: "text", label: "Teks", icon: Type },
  { id: "lyrics", label: "Lirik", icon: Subtitles },
  { id: "mixer", label: "Mixer", icon: Sliders },
  { id: "audio", label: "Reaksi", icon: AudioWaveform },
];

export function ControlSidebar(props: ControlSidebarProps) {
  const { activeTab, onTabChange, state, onReset } = props;

  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col overflow-hidden border-t border-zinc-800/80 bg-[#101014] lg:h-full lg:w-[356px] lg:flex-none lg:border-l lg:border-t-0">
      {/* Tab Navigation Bar */}
      <nav
        aria-label="Panel pengaturan visualizer"
        className="grid shrink-0 grid-cols-6 border-b border-zinc-800/80 bg-[#0d0d11]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 border-b-2 px-1 py-2.5 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 ${
                active
                  ? "border-amber-500 bg-zinc-900/70 text-amber-200"
                  : "border-transparent text-zinc-400 hover:bg-zinc-900/40 hover:text-zinc-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Scrollable Control Content */}
      <div className="studio-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
        {activeTab === "visual" && (
          <VisualTab
            state={state}
            onUpdate={props.onUpdate}
            onApplyPreset={props.onApplyPreset}
          />
        )}

        {activeTab === "background" && (
          <BackgroundTab
            state={state}
            bgImageName={props.bgImageName}
            bgVideoName={props.bgVideoName}
            onUpdate={props.onUpdate}
            onUploadImage={props.onUploadBgImage}
            onUploadVideo={props.onUploadBgVideo}
            onClearMedia={props.onClearBgMedia}
          />
        )}

        {activeTab === "text" && (
          <TextLogoTab
            state={state}
            logoName={props.logoName}
            onUpdate={props.onUpdate}
            onUploadLogo={props.onUploadLogo}
            onClearLogo={props.onClearLogo}
            brandingPresets={props.brandingPresets}
            onSaveBrandingPreset={props.onSaveBrandingPreset}
            onApplyBrandingPreset={props.onApplyBrandingPreset}
            onOverwriteBrandingPreset={props.onOverwriteBrandingPreset}
            onDeleteBrandingPreset={props.onDeleteBrandingPreset}
          />
        )}

        {activeTab === "lyrics" && (
          <LyricsTab
            state={state}
            lyrics={props.lyrics}
            rawLyricsText={props.rawLyricsText}
            currentTime={props.currentTime}
            vocalLevel={props.meterLevels.vocal}
            hasUploadedAudio={props.hasUploadedAudio}
            aiStatus={props.aiStatus}
            aiMessage={props.aiMessage}
            onUpdate={props.onUpdate}
            onRawLyricsChange={props.onRawLyricsChange}
            onApplyRawLyrics={props.onApplyRawLyrics}
            onApplyPlainLyrics={props.onApplyPlainLyrics}
            onShiftLine={props.onShiftLine}
            onTapSyncLine={props.onTapSyncLine}
            onDeleteLine={props.onDeleteLine}
            onEditLineText={props.onEditLineText}
            onGlobalOffset={props.onGlobalOffset}
            onSeekToLine={props.onSeekToLine}
            onDownloadLrc={props.onDownloadLrc}
            onRunAiSync={props.onRunAiSync}
          />
        )}

        {activeTab === "mixer" && (
          <MixerEqMetronomeTab
            state={state}
            meterLevels={props.meterLevels}
            volume={props.volume}
            isMuted={props.isMuted}
            isMetroPlaying={props.isMetroPlaying}
            activeBeat={props.activeBeat}
            onVolumeChange={props.onVolumeChange}
            onToggleMute={props.onToggleMute}
            onToggleMetronome={props.onToggleMetronome}
            onUpdate={props.onUpdate}
          />
        )}

        {activeTab === "audio" && (
          <AudioEffectsTab
            state={state}
            meterLevels={props.meterLevels}
            onUpdate={props.onUpdate}
          />
        )}
      </div>

      {/* Footer Undo / Redo & Scoped Reset Actions */}
      <div className="flex shrink-0 items-center gap-1.5 border-t border-zinc-800/80 bg-[#0d0d11] px-3 py-2 sm:px-4 sm:py-2.5">
        {props.onUndo && props.onRedo && (
          <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Riwayat editan">
            <button
              type="button"
              data-testid="undo-btn"
              disabled={!props.canUndo}
              onClick={props.onUndo}
              aria-label="Undo perubahan terakhir"
              title={
                props.canUndo
                  ? `Undo perubahan terakhir (${props.undoCount ?? 1} langkah) · Ctrl+Z`
                  : "Belum ada perubahan untuk di-undo · Ctrl+Z"
              }
              className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-500/60 hover:bg-zinc-900 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Undo2 className="h-3.5 w-3.5 shrink-0" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              data-testid="redo-btn"
              disabled={!props.canRedo}
              onClick={props.onRedo}
              aria-label="Redo perubahan"
              title={
                props.canRedo
                  ? `Redo perubahan (${props.redoCount ?? 1} langkah) · Ctrl+Y`
                  : "Belum ada perubahan untuk di-redo · Ctrl+Y"
              }
              className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-500/60 hover:bg-zinc-900 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Redo2 className="h-3.5 w-3.5 shrink-0" />
              <span>Redo</span>
            </button>
          </div>
        )}

        <button
          type="button"
          data-testid="reset-active-tab-btn"
          onClick={onReset}
          className="inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Reset {TAB_RESET_LABELS[activeTab]}</span>
        </button>
      </div>
    </aside>
  );
}

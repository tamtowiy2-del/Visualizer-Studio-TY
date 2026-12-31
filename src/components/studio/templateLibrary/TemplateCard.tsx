import { useState } from "react";
import {
  Copy,
  Download,
  Eye,
  Film,
  Heart,
  History,
  Pencil,
  Play,
  Trash2,
} from "lucide-react";
import type { LibraryTemplate } from "../../../types/templateLibrary";
import { getCategoryMeta } from "../../../utils/templateLibraryCatalog";
import { formatTemplateDuration } from "../../../utils/templateLibraryEngine";

interface TemplateCardProps {
  template: LibraryTemplate;
  onPreview: (template: LibraryTemplate) => void;
  onUse: (template: LibraryTemplate) => void;
  onToggleFavorite: (templateId: string) => void;
  /** Shown only inside My Templates view */
  showManageActions?: boolean;
  onEdit?: (template: LibraryTemplate) => void;
  onDuplicate?: (template: LibraryTemplate) => void;
  onDelete?: (template: LibraryTemplate) => void;
  onVersions?: (template: LibraryTemplate) => void;
  onExport?: (template: LibraryTemplate) => void;
  onRename?: (template: LibraryTemplate) => void;
}

export function TemplateCard({
  template,
  onPreview,
  onUse,
  onToggleFavorite,
  showManageActions = false,
  onEdit,
  onDuplicate,
  onDelete,
  onVersions,
  onExport,
  onRename,
}: TemplateCardProps) {
  const [imgError, setImgError] = useState(false);
  const categoryMeta = getCategoryMeta(template.category);
  const hasValidImage = Boolean(template.thumbnail) && !imgError;
  const gradA = template.previewGradient?.[0] ?? "#18181b";
  const gradB = template.previewGradient?.[1] ?? "#27272a";

  return (
    <article
      data-testid={`template-card-${template.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 transition-colors hover:border-zinc-700"
    >
      {/* Thumbnail stage */}
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
        <button
          type="button"
          onClick={() => onPreview(template)}
          aria-label={`Pratinjau ${template.name}`}
          className="block h-full w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
        >
          {hasValidImage ? (
            <img
              src={template.thumbnail}
              alt={template.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center"
              style={{
                background: `linear-gradient(135deg, ${gradA}, ${gradB})`,
              }}
            >
              <Film className="h-6 w-6 text-white/75" />
              <span className="line-clamp-1 text-xs font-medium text-white/85">
                {template.name}
              </span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-80 transition-opacity group-hover:opacity-100" />
          <span className="pointer-events-none absolute bottom-2 left-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 font-mono-num text-[11px] font-medium text-white backdrop-blur-sm">
            {formatTemplateDuration(template.duration)}
          </span>
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/80 text-white backdrop-blur-sm">
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </span>
          </span>
        </button>

        {/* Favorite button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(template.id);
          }}
          aria-label={
            template.isFavorite
              ? `Hapus ${template.name} dari favorit`
              : `Tambahkan ${template.name} ke favorit`
          }
          aria-pressed={template.isFavorite}
          data-testid={`template-fav-${template.id}`}
          className={`absolute top-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full backdrop-blur-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 ${
            template.isFavorite
              ? "bg-rose-500 text-white"
              : "bg-black/60 text-zinc-200 hover:bg-black/80 hover:text-white"
          }`}
        >
          <Heart className={`h-4 w-4 ${template.isFavorite ? "fill-current" : ""}`} />
        </button>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-zinc-100">
            {template.name}
          </h3>
          <p className="mt-0.5 truncate text-xs text-zinc-400">
            <span>{categoryMeta.shortName}</span>
            <span className="mx-1.5 text-zinc-600">·</span>
            <span className="font-mono-num">{template.aspectRatios.join(" / ")}</span>
            <span className="mx-1.5 text-zinc-600">·</span>
            <span className="font-mono-num">
              {template.requiredMedia === 0
                ? "0 media"
                : `${template.requiredMedia} media`}
            </span>
          </p>
        </div>

        {/* Actions */}
        <div className="mt-auto flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onPreview(template)}
            data-testid={`template-preview-${template.id}`}
            className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-700 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={() => onUse(template)}
            data-testid={`template-use-${template.id}`}
            className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
          >
            <span>Use Template</span>
          </button>
        </div>

        {showManageActions && (
          <div className="space-y-1.5 border-t border-zinc-800 pt-2">
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <span className="font-mono-num font-semibold text-amber-400">
                v{template.version}
              </span>
              <span className="font-mono-num">
                Dipakai {template.usageCount}×
              </span>
              <span>
                {new Date(template.updatedAt).toLocaleDateString("id-ID", {
                  day: "2-digit",
                  month: "short",
                })}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1">
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(template)}
                  aria-label={`Edit ${template.name}`}
                  data-testid={`template-edit-${template.id}`}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              )}
              {onRename && (
                <button
                  type="button"
                  onClick={() => onRename(template)}
                  aria-label={`Ganti nama ${template.name}`}
                  data-testid={`template-rename-${template.id}`}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <span>Rename</span>
                </button>
              )}
              {onVersions && (
                <button
                  type="button"
                  onClick={() => onVersions(template)}
                  aria-label={`Riwayat versi ${template.name}`}
                  data-testid={`template-versions-${template.id}`}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <History className="h-3 w-3" />
                  <span>Versi</span>
                </button>
              )}
              {onExport && (
                <button
                  type="button"
                  onClick={() => onExport(template)}
                  aria-label={`Ekspor ${template.name}`}
                  data-testid={`template-export-${template.id}`}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-sky-400 transition-colors hover:bg-zinc-800"
                >
                  <Download className="h-3 w-3" />
                  <span>Export</span>
                </button>
              )}
              {onDuplicate && (
                <button
                  type="button"
                  onClick={() => onDuplicate(template)}
                  aria-label={`Duplikat ${template.name}`}
                  data-testid={`template-dup-${template.id}`}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <Copy className="h-3 w-3" />
                  <span>Duplikat</span>
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(template)}
                  aria-label={`Hapus ${template.name}`}
                  data-testid={`template-del-${template.id}`}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] font-medium text-rose-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

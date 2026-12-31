import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type {
  LibraryTemplate,
  TemplateAspectRatio,
  TemplateCategoryId,
  TemplateType,
} from "../../../types/templateLibrary";
import { TEMPLATE_CATEGORIES } from "../../../utils/templateLibraryCatalog";
import type { UserTemplateDraftInput } from "../../../utils/templateLibraryEngine";

interface MyTemplateModalProps {
  isOpen: boolean;
  editingTemplate: LibraryTemplate | null;
  onClose: () => void;
  onSubmit: (input: UserTemplateDraftInput, editingId: string | null) => void;
}

const ALL_RATIOS: TemplateAspectRatio[] = ["16:9", "9:16", "1:1", "4:5"];

const TEMPLATE_TYPES: Array<{ id: TemplateType; label: string }> = [
  { id: "video", label: "Video" },
  { id: "lyric", label: "Lirik" },
  { id: "promo", label: "Promo" },
  { id: "intro", label: "Intro / Outro" },
  { id: "slideshow", label: "Slideshow" },
  { id: "social", label: "Sosial Media" },
];

export function MyTemplateModal({
  isOpen,
  editingTemplate,
  onClose,
  onSubmit,
}: MyTemplateModalProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<TemplateCategoryId>("social_content");
  const [subcategory, setSubcategory] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [duration, setDuration] = useState(12);
  const [requiredMedia, setRequiredMedia] = useState(2);
  const [templateType, setTemplateType] = useState<TemplateType>("video");
  const [aspectRatios, setAspectRatios] = useState<TemplateAspectRatio[]>(["9:16"]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingTemplate) {
      setName(editingTemplate.name);
      setCategory(editingTemplate.category);
      setSubcategory(editingTemplate.subcategory);
      setDescription(editingTemplate.description);
      setTagsText(editingTemplate.tags.join(", "));
      setDuration(editingTemplate.duration);
      setRequiredMedia(editingTemplate.requiredMedia);
      setTemplateType(editingTemplate.templateType);
      setAspectRatios(editingTemplate.aspectRatios);
    } else {
      setName("");
      setCategory("social_content");
      setSubcategory("Daily Vlog");
      setDescription("");
      setTagsText("");
      setDuration(12);
      setRequiredMedia(2);
      setTemplateType("social");
      setAspectRatios(["9:16"]);
    }
    setError(null);
  }, [isOpen, editingTemplate]);

  if (!isOpen) return null;

  const selectedCatMeta =
    TEMPLATE_CATEGORIES.find((c) => c.id === category) ?? TEMPLATE_CATEGORIES[0];

  const toggleRatio = (ratio: TemplateAspectRatio) => {
    setAspectRatios((prev) => {
      if (prev.includes(ratio)) {
        return prev.length === 1 ? prev : prev.filter((r) => r !== ratio);
      }
      return [...prev, ratio];
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Nama template wajib diisi.");
      return;
    }
    onSubmit(
      {
        name: name.trim(),
        category,
        subcategory: subcategory.trim() || selectedCatMeta.subcategories[0],
        description: description.trim(),
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        duration,
        requiredMedia,
        templateType,
        aspectRatios,
        thumbnail: editingTemplate?.thumbnail,
        editorTemplateId: editingTemplate?.editorTemplateId,
      },
      editingTemplate?.id ?? null,
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingTemplate ? "Edit Template Saya" : "Buat Draf Template"}
      data-testid="my-template-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#0d0d11] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <h2 className="text-base font-semibold text-zinc-100">
            {editingTemplate ? "Edit Template Saya" : "Buat Draf Template Baru"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-5">
          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
            <span>Nama Template</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Reel Promo Akhir Pekan"
              data-testid="my-template-name-input"
              className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
              <span>Kategori</span>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as TemplateCategoryId;
                  setCategory(nextCat);
                  const meta = TEMPLATE_CATEGORIES.find((c) => c.id === nextCat);
                  if (meta) setSubcategory(meta.subcategories[0]);
                }}
                className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
              <span>Subkategori</span>
              <select
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                {selectedCatMeta.subcategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
            <span>Deskripsi</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan singkat gaya dan kegunaan template..."
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
              <span>Durasi (dtk)</span>
              <input
                type="number"
                min={1}
                max={600}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 font-mono-num text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
              <span>Jumlah Media</span>
              <input
                type="number"
                min={0}
                max={50}
                value={requiredMedia}
                onChange={(e) => setRequiredMedia(Number(e.target.value))}
                className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 font-mono-num text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
              <span>Jenis</span>
              <select
                value={templateType}
                onChange={(e) => setTemplateType(e.target.value as TemplateType)}
                className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                {TEMPLATE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
            <span>Rasio Video</span>
            <div className="flex flex-wrap gap-2">
              {ALL_RATIOS.map((ratio) => {
                const active = aspectRatios.includes(ratio);
                return (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => toggleRatio(ratio)}
                    className={`h-8 cursor-pointer rounded-lg border px-3 font-mono-num text-xs font-medium transition-colors ${
                      active
                        ? "border-amber-500 bg-amber-500/20 text-amber-300"
                        : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {ratio}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
            <span>Tag (pisahkan dengan koma)</span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="promo, reels, cepat"
              className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-800 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-4 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            Batal
          </button>
          <button
            type="submit"
            data-testid="my-template-save-btn"
            className="h-9 cursor-pointer rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
          >
            {editingTemplate ? "Simpan Perubahan" : "Simpan Draf"}
          </button>
        </div>
      </form>
    </div>
  );
}

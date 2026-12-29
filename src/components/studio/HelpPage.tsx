import { useState } from "react";
import { BookOpen, Search } from "lucide-react";
import { BRAND_NAME, BRAND_TAGLINE } from "../../utils/studioRoutes";
import { GUIDE_SECTIONS } from "../GuideModal";

export function HelpPage() {
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string>(GUIDE_SECTIONS[0].id);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? GUIDE_SECTIONS.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.summary.toLowerCase().includes(q) ||
          (s.tip?.toLowerCase().includes(q) ?? false) ||
          s.steps.some((st) => st.toLowerCase().includes(q)),
      )
    : GUIDE_SECTIONS;

  const activeSection =
    filtered.find((s) => s.id === activeId) ?? filtered[0] ?? GUIDE_SECTIONS[0];

  return (
    <div className="space-y-6 pb-6">
      <div className="space-y-1.5 border-b border-zinc-800/80 pb-6">
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <BookOpen className="h-4 w-4 text-amber-400" />
          <span>{BRAND_NAME} · {GUIDE_SECTIONS.length} bab panduan</span>
        </div>
        <h1 className="font-display-serif text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
          Help & Panduan Studio
        </h1>
        <p className="text-sm text-zinc-400">{BRAND_TAGLINE}</p>
      </div>

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari topik (mis: dashboard, paket zip, lirik, trim, cloud)..."
          className="h-10 w-full rounded-lg border border-zinc-800 bg-[#101014] pl-10 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none sm:text-sm"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <nav
          aria-label="Daftar bab panduan"
          className="flex gap-1.5 overflow-x-auto pb-1 lg:col-span-4 lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {filtered.map((section) => {
            const Icon = section.icon;
            const active = section.id === activeSection.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveId(section.id)}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors lg:w-full ${
                  active
                    ? "border-amber-500/40 bg-amber-600/15 text-amber-200"
                    : "border-zinc-800/80 bg-[#101014] text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="truncate">{section.title}</span>
              </button>
            );
          })}
        </nav>

        <section className="rounded-xl border border-zinc-800/80 bg-[#101014] p-5 sm:p-6 lg:col-span-8">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-400">
              Tidak ditemukan panduan untuk &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-zinc-100">
                  {activeSection.title}
                </h2>
                <p className="text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {activeSection.summary}
                </p>
              </div>

              <ol className="divide-y divide-zinc-800/70">
                {activeSection.steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex gap-3 py-3 text-xs leading-relaxed text-zinc-200 sm:text-sm"
                  >
                    <span className="font-mono-num shrink-0 text-xs font-semibold text-amber-400">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              {activeSection.tip && (
                <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
                  <strong>Tips:</strong> {activeSection.tip}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

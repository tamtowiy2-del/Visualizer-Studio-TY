import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  rightSlot?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  variant?: "default" | "accent";
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  subtitle,
  icon,
  badge,
  rightSlot,
  defaultOpen = true,
  open,
  onToggle,
  variant = "default",
  children,
  className = "",
  bodyClassName = "",
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = typeof open === "boolean";
  const isOpen = isControlled ? open : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (!isControlled) setInternalOpen(next);
    onToggle?.(next);
  };

  const containerCls =
    variant === "accent"
      ? "rounded-xl border border-accent-500/35 bg-gradient-to-br from-accent-600/12 via-zinc-900/90 to-zinc-900/80 shadow-sm shadow-accent-900/10"
      : "rounded-xl border border-zinc-800/90 bg-zinc-900/50";

  return (
    <section className={`${containerCls} overflow-hidden transition-colors ${className}`}>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 select-none">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-2 text-left transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/50 rounded-md"
        >
          {icon && (
            <span className="flex shrink-0 items-center justify-center text-accent-400">
              {icon}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
                {title}
              </span>
              {badge && <span className="shrink-0">{badge}</span>}
            </span>
            {subtitle && (
              <span className="mt-0.5 block truncate text-[10px] font-normal normal-case tracking-normal text-zinc-500">
                {subtitle}
              </span>
            )}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {rightSlot && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center">
              {rightSlot}
            </div>
          )}
          <button
            type="button"
            onClick={handleToggle}
            aria-label={isOpen ? `Tutup ${title}` : `Buka ${title}`}
            aria-expanded={isOpen}
            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800/80 hover:text-zinc-100"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                isOpen ? "rotate-180" : "rotate-0"
              }`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          className={`border-t border-zinc-800/70 px-3 pb-3 pt-2.5 ${bodyClassName}`}
        >
          {children}
        </div>
      )}
    </section>
  );
};

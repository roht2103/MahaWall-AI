import { ArrowRight } from "lucide-react";

export default function GenerateBar({ styleName, disabled, onGenerate }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-paper/95 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.1em] text-stone-500">Selected style</p>
          <p className="truncate text-sm font-medium text-ink">{styleName || "Choose a style"}</p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onGenerate}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 bg-terracotta px-5 text-sm font-medium text-white transition-colors hover:bg-[#9d4634] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-700"
        >
          Generate
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

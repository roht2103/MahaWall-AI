import { Download, RotateCcw } from "lucide-react";
import ErrorNotice from "./ErrorNotice.jsx";

export default function ResultActions({
  onDownload,
  onRegenerate,
  onTryAnotherStyle,
  onStartOver,
  downloadError,
  downloading,
}) {
  return (
    <div className="mt-5">
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onDownload}
          disabled={downloading}
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-60"
        >
          <Download size={17} strokeWidth={1.7} aria-hidden="true" />
          {downloading ? "Preparing download…" : "Download"}
        </button>
        <button
          type="button"
          onClick={onRegenerate}
          className="min-h-11 border border-stone-300 px-5 text-sm font-medium transition-colors hover:border-ink"
        >
          <RotateCcw size={15} className="mr-2 inline" aria-hidden="true" />
          Regenerate
        </button>
        <button
          type="button"
          onClick={onTryAnotherStyle}
          className="min-h-11 border border-stone-300 px-5 text-sm font-medium transition-colors hover:border-ink"
        >
          Try another style
        </button>
        <button
          type="button"
          onClick={onStartOver}
          className="inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm text-stone-700 underline decoration-stone-300 underline-offset-4 hover:text-ink"
        >
          <RotateCcw size={15} strokeWidth={1.7} aria-hidden="true" />
          Start over
        </button>
      </div>
      <ErrorNotice>{downloadError}</ErrorNotice>
    </div>
  );
}

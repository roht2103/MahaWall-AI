import { useState } from "react";
import { Check } from "lucide-react";

export default function StyleCard({ style, selected, tabStop, index, onSelect, onKeyDown }) {
  const [hasThumbnail, setHasThumbnail] = useState(true);

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`${style.name}, ${style.region}`}
      data-style-index={index}
      tabIndex={tabStop ? 0 : -1}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={`group relative min-w-0 text-left transition-colors ${
        selected ? "ring-2 ring-terracotta ring-offset-2 ring-offset-paper" : ""
      }`}
    >
      <span className="relative block aspect-[4/5] overflow-hidden bg-stone-100">
        {hasThumbnail && style.thumbnail ? (
          <img
            src={style.thumbnail}
            alt={`${style.name} art from ${style.region}`}
            loading="lazy"
            onError={() => setHasThumbnail(false)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-full w-full items-end border border-stone-200 bg-[#eee8df] p-3"
          >
            <span className="font-serif text-lg text-stone-500">{style.name}</span>
          </span>
        )}
        {selected && (
          <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center bg-paper text-terracotta">
            <Check size={17} strokeWidth={2} aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="mt-2 block text-sm font-medium leading-5 text-ink">{style.name}</span>
      <span className="mt-0.5 block text-xs leading-5 text-stone-500">{style.region}</span>
    </button>
  );
}

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import StyleCard from "./StyleCard.jsx";

export default function StyleGrid({ styles, selectedStyle, onSelect }) {
  const [query, setQuery] = useState("");
  const [medium, setMedium] = useState("All");
  const filters = useMemo(
    () => ["All", ...new Set(styles.map((style) => style.medium).filter(Boolean))],
    [styles],
  );
  const filteredStyles = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return styles.filter((style) => {
      const matchesMedium = medium === "All" || style.medium === medium;
      const matchesQuery =
        !normalizedQuery ||
        `${style.name} ${style.region}`.toLowerCase().includes(normalizedQuery);
      return matchesMedium && matchesQuery;
    });
  }, [medium, query]);
  const selectedStyleIsVisible = filteredStyles.some((style) => style.id === selectedStyle);

  function handleCardKeyDown(event, index) {
    const keyDirections = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const direction = keyDirections[event.key];
    if (direction === undefined || filteredStyles.length === 0) return;
    event.preventDefault();
    const nextIndex = (index + direction + filteredStyles.length) % filteredStyles.length;
    document.querySelector(`[data-style-index="${nextIndex}"]`)?.focus();
    onSelect(filteredStyles[nextIndex].id);
  }

  return (
    <section aria-labelledby="style-heading">
      <div className="mb-6">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
          Step 2
        </p>
        <h1 id="style-heading" className="font-serif text-3xl leading-tight sm:text-4xl">
          Choose an art style
        </h1>
        <p className="mt-3 text-sm leading-6 text-stone-700">
          Explore traditional painting styles from across India.
        </p>
      </div>

      <label className="mb-5 block max-w-md">
        <span className="mb-1 block text-xs font-medium uppercase tracking-[0.1em] text-stone-500">
          Art style
        </span>
        <select
          value={selectedStyle}
          onChange={(event) => onSelect(event.target.value)}
          className="min-h-11 w-full border border-stone-300 bg-paper px-3 text-sm"
        >
          <option value="">Choose a style</option>
          {styles.map((style) => (
            <option key={style.id} value={style.id}>
              {style.name} · {style.region}
            </option>
          ))}
        </select>
      </label>

      <label className="relative block max-w-md">
        <span className="sr-only">Search styles or regions</span>
        <Search
          size={17}
          strokeWidth={1.7}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search styles or regions"
          className="min-h-11 w-full border border-stone-300 bg-transparent pl-10 pr-3 text-sm placeholder:text-stone-500"
        />
      </label>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-2" aria-label="Filter styles by medium">
        {filters.map((filter) => (
          <button
            key={filter}
            type="button"
            aria-pressed={medium === filter}
            onClick={() => setMedium(filter)}
            className={`min-h-10 shrink-0 border px-3 text-xs transition-colors ${
              medium === filter
                ? "border-ink bg-ink text-white"
                : "border-stone-300 text-stone-700 hover:border-ink"
            }`}
          >
            {filter}
          </button>
        ))}
      </div>

      <div
        role="radiogroup"
        aria-labelledby="style-heading"
        className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6"
      >
        {filteredStyles.map((style, index) => (
          <StyleCard
            key={style.id}
            style={style}
            index={index}
            selected={selectedStyle === style.id}
            tabStop={selectedStyle === style.id || (!selectedStyleIsVisible && index === 0)}
            onSelect={() => onSelect(style.id)}
            onKeyDown={(event) => handleCardKeyDown(event, index)}
          />
        ))}
      </div>
      {filteredStyles.length === 0 && (
        <p className="border border-stone-200 px-4 py-8 text-sm text-stone-700">
          No styles match that search. Try another name or region.
        </p>
      )}
    </section>
  );
}

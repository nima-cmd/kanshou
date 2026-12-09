"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RateLimitError } from "@/lib/anilist";
import { browse, emptyFilters, isEmpty, loadVocabulary, SORTS, type DiscoverMedia, type Filters, type Vocabulary } from "@/lib/discover";
import { parseQuery } from "@/lib/parseQuery";
import { useKanshou, type State } from "@/lib/store";
import { startSync } from "@/lib/sync";
import { DetailSheet } from "./DetailSheet";
import { FilterPanel, filterChips } from "./FilterPanel";
import { ResultCard } from "./ResultCard";

const SAVED_KEY = "kanshou:discover";

const STARTERS = [
  "Yuri on Crunchyroll",
  "Comfy slice of life on our services",
  "Top rated 90s mecha",
  "Airing romcom on our services",
  "Isekai with a female lead",
  "Best psychological thrillers above 80",
];

function loadSaved(): Filters {
  try {
    const raw = sessionStorage.getItem(SAVED_KEY);
    if (raw) return { ...emptyFilters(), ...(JSON.parse(raw) as Partial<Filters>) };
  } catch {}
  return emptyFilters();
}

export function Discover() {
  const state = useKanshou();
  // Null until on the device, so the saved search (sessionStorage) loads without a flash.
  if (!state) return <div className="min-h-dvh" />;
  return <DiscoverPage state={state} />;
}

function DiscoverPage({ state }: { state: State }) {
  const [vocab, setVocab] = useState<Vocabulary | null>(null);
  const [filters, setFilters] = useState<Filters>(loadSaved);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DiscoverMedia[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(startSync, []);
  useEffect(() => {
    loadVocabulary()
      .then(setVocab)
      .catch(() => setError("Couldn't load AniList's genres and tags. Search still works by title."));
  }, []);

  // Fetch page 1 whenever the filters change, debounced for quick filter taps.
  useEffect(() => {
    try {
      sessionStorage.setItem(SAVED_KEY, JSON.stringify(filters));
    } catch {}
    // An empty search shows the starters instead of results.
    if (isEmpty(filters)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const r = await browse(filters, 1, controller.signal);
        setResults(r.media);
        setHasMore(r.hasNextPage);
        setPage(1);
      } catch (e) {
        if (controller.signal.aborted) return;
        setError(e instanceof RateLimitError ? "AniList asked us to slow down. Try again in a minute." : "Couldn't reach AniList. Check the connection.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters]);

  const loadMore = async () => {
    setLoading(true);
    try {
      const r = await browse(filters, page + 1);
      setResults((prev) => [...prev, ...r.media.filter((m) => !prev.some((p) => p.id === m.id))]);
      setHasMore(r.hasNextPage);
      setPage(page + 1);
    } catch {
      setError("Couldn't load more. Try again.");
    } finally {
      setLoading(false);
    }
  };

  /** Each search refines what's already there; Clear starts over. */
  const run = (text: string, base: Filters = filters) => {
    if (!text.trim()) return;
    setFilters(parseQuery(text, vocab, { ...base, text: "" }).filters);
    setQuery("");
    inputRef.current?.blur();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(query);
  };

  const chips = filterChips(filters);
  // "Best match" needs title text to match against; without it AniList sorts by popularity.
  const hasText = !!filters.text.trim();
  const effectiveSort = filters.sort === "relevance" && !hasText ? "popular" : filters.sort;
  const activeCount = chips.length;
  const statusOf = (id: number) => {
    if (state.slots.includes(id)) return "In slate";
    const e = state.entries[id];
    if (!e) return undefined;
    return e.status === "completed" ? "Finished" : `Ep ${e.progress}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8">
      <header className="flex items-center gap-4 py-4">
        <Link href="/" className="flex h-12 items-center gap-2 rounded-full bg-white/5 px-4 text-paper-dim ring-1 ring-white/10 active:bg-white/15">
          ← <span className="font-mincho text-lg text-paper">鑑賞</span>
          <span className="hidden sm:inline">Today&apos;s slate</span>
        </Link>
      </header>

      <div className="mb-5 mt-2">
        <p className="font-mincho text-sm text-paper-faint">探す</p>
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Discover</h1>
      </div>

      <form onSubmit={submit} className="flex gap-2">
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={activeCount ? "Refine: add “on netflix”, “from 2020”, a tag…" : "Try “all yuri anime on crunchyroll”"}
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="off"
          className="h-16 min-w-0 flex-1 rounded-2xl bg-ink-raised px-5 text-lg text-paper ring-1 ring-ink-line placeholder:text-paper-faint focus:outline-none focus:ring-2 focus:ring-shu/70"
        />
        <button type="submit" className="hidden h-16 rounded-2xl bg-shu px-6 font-semibold text-ink active:scale-95 sm:block">
          Search
        </button>
        <button
          type="button"
          onClick={() => setPanel(true)}
          className="relative h-16 shrink-0 rounded-2xl bg-white/5 px-5 text-paper ring-1 ring-white/10 active:bg-white/15"
        >
          Filters
          {activeCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-shu text-xs font-semibold text-ink">
              {activeCount}
            </span>
          )}
        </button>
      </form>

      {activeCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button
              key={c.key}
              onClick={() => setFilters(c.remove(filters))}
              className="min-h-10 rounded-full bg-white/10 px-3.5 text-sm text-paper active:bg-white/20"
            >
              {c.label} <span className="ml-1 text-paper-faint">✕</span>
            </button>
          ))}
          <select
            value={effectiveSort}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value as Filters["sort"] })}
            aria-label="Sort"
            className="min-h-10 rounded-full bg-transparent px-3 text-sm text-paper-dim ring-1 ring-white/15"
          >
            {Object.entries(SORTS)
              .filter(([k]) => k !== "relevance" || hasText)
              .map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <button onClick={() => setFilters(emptyFilters())} className="min-h-10 px-3 text-sm text-paper-faint underline-offset-2 active:underline">
            Clear
          </button>
        </div>
      )}

      <div className="mt-6">
        {error && <p className="py-6 text-center text-paper-dim">{error}</p>}

        {isEmpty(filters) ? (
          <div className="py-10">
            <p className="text-sm text-paper-faint">Try one of these, or type your own:</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => run(s, emptyFilters())}
                  className="min-h-12 rounded-2xl bg-ink-raised px-4 text-left text-paper ring-1 ring-ink-line active:scale-[0.98]"
                >
                  {s}
                </button>
              ))}
            </div>
            <p className="mt-8 max-w-xl text-sm leading-relaxed text-paper-faint">
              Words like a service (“crunchyroll”, “our services”), a genre or any AniList tag (“yuri”, “iyashikei”, “time loop”),
              a year (“2019”, “90s”, “fall 2024”), a format (“movies”) or an order (“top rated”, “newest”) become filters.
              Anything else is matched against titles.
            </p>
          </div>
        ) : (
          <>
            {!loading && !error && results.length === 0 && (
              <p className="py-16 text-center text-paper-dim">Nothing matches all of that. Try removing a filter.</p>
            )}
            <ul className={`grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6 ${loading && page === 1 ? "opacity-60" : ""}`}>
              {results.map((m) => (
                <li key={m.id}>
                  <ResultCard media={m} status={statusOf(m.id)} onOpen={() => setOpenId(m.id)} />
                </li>
              ))}
            </ul>
            {hasMore && (
              <button
                onClick={loadMore}
                disabled={loading}
                className="mx-auto mt-8 block h-14 rounded-2xl bg-white/5 px-8 text-paper ring-1 ring-white/10 active:bg-white/15 disabled:opacity-50"
              >
                {loading ? "Loading…" : `Show more (${results.length} so far)`}
              </button>
            )}
            {results.length > 0 && <p className="mt-6 text-center text-xs text-paper-faint">Anime data from AniList.</p>}
          </>
        )}
      </div>

      {panel && <FilterPanel filters={filters} vocab={vocab} onChange={setFilters} onClose={() => setPanel(false)} />}
      {openId !== null && <DetailSheet id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

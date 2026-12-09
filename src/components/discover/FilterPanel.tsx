"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_TAG_STRENGTH,
  FORMATS,
  SORTS,
  STATUSES,
  type Filters,
  type Season,
  type SortKey,
  type Vocabulary,
} from "@/lib/discover";
import { SERVICES, UNTRACKED_OURS } from "@/lib/services";

type Chip = { key: string; label: string; remove: (f: Filters) => Filters };

const without = <T,>(list: T[], v: T) => list.filter((x) => x !== v);
const SEASON_LABEL: Record<Season, string> = { WINTER: "Winter", SPRING: "Spring", SUMMER: "Summer", FALL: "Fall" };

/** One removable chip per active filter, for the bar under the search box. */
export function filterChips(f: Filters): Chip[] {
  const chips: Chip[] = [];
  if (f.text.trim()) chips.push({ key: "text", label: `“${f.text.trim()}”`, remove: (x) => ({ ...x, text: "" }) });
  for (const s of f.services) {
    const name = SERVICES.find((x) => x.key === s)?.name ?? s;
    chips.push({ key: `s-${s}`, label: `On ${name}`, remove: (x) => ({ ...x, services: without(x.services, s) }) });
  }
  for (const g of f.genres) chips.push({ key: `g-${g}`, label: g, remove: (x) => ({ ...x, genres: without(x.genres, g) }) });
  for (const t of f.tags) chips.push({ key: `t-${t}`, label: `${t} ≥${f.tagStrength}%`, remove: (x) => ({ ...x, tags: without(x.tags, t) }) });
  for (const fm of f.formats)
    chips.push({ key: `f-${fm}`, label: FORMATS[fm] ?? fm, remove: (x) => ({ ...x, formats: without(x.formats, fm) }) });
  for (const st of f.statuses)
    chips.push({ key: `st-${st}`, label: STATUSES[st] ?? st, remove: (x) => ({ ...x, statuses: without(x.statuses, st) }) });
  if (f.season) chips.push({ key: "season", label: `${SEASON_LABEL[f.season]} ${f.yearFrom ?? ""}`.trim(), remove: (x) => ({ ...x, season: null }) });
  if (f.yearFrom !== null || f.yearTo !== null) {
    const label =
      f.yearFrom === f.yearTo ? `${f.yearFrom}` : f.yearTo === null ? `${f.yearFrom}+` : f.yearFrom === null ? `≤ ${f.yearTo}` : `${f.yearFrom}–${f.yearTo}`;
    if (!f.season) chips.push({ key: "years", label, remove: (x) => ({ ...x, yearFrom: null, yearTo: null }) });
  }
  if (f.minScore !== null) chips.push({ key: "score", label: `Score ${f.minScore}+`, remove: (x) => ({ ...x, minScore: null }) });
  return chips;
}

function Section({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className="border-t border-ink-line py-5 first:border-t-0 first:pt-0">
      <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-paper-faint">{title}</h3>
      <div className="mt-3">{children}</div>
      {note && <p className="mt-2 text-xs text-paper-faint">{note}</p>}
    </section>
  );
}

function Toggle({ on, onClick, children, color }: { on: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`min-h-11 rounded-full px-4 text-sm transition active:scale-95 ${
        on ? "font-semibold text-ink" : "bg-white/5 text-paper-dim ring-1 ring-white/10"
      }`}
      style={on ? { background: color ?? "var(--shu)" } : undefined}
    >
      {children}
    </button>
  );
}

const flip = <T,>(list: T[], v: T) => (list.includes(v) ? without(list, v) : [...list, v]);

type Props = { filters: Filters; vocab: Vocabulary | null; onChange: (f: Filters) => void; onClose: () => void };

export function FilterPanel({ filters: f, vocab, onChange, onClose }: Props) {
  const [tagQuery, setTagQuery] = useState("");
  const set = (patch: Partial<Filters>) => onChange({ ...f, ...patch });

  const tagMatches = useMemo(() => {
    const q = tagQuery.trim().toLowerCase();
    if (!q || !vocab) return [];
    return vocab.tags
      .filter((t) => t.name.toLowerCase().includes(q) && !f.tags.includes(t.name))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
      .slice(0, 12);
  }, [tagQuery, vocab, f.tags]);

  const years = (v: string) => (v.trim() === "" ? null : Math.max(1940, Math.min(2100, Number(v) || 0)) || null);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/60" onClick={onClose}>
      <aside
        className="animate-sheet-in flex h-full w-full max-w-md flex-col bg-ink-raised ring-1 ring-ink-line"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pb-3 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <h2 className="text-xl font-semibold">Filters</h2>
          <button onClick={onClose} className="h-12 rounded-2xl bg-shu px-6 font-semibold text-ink">
            Done
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <Section title="Sort">
            <select
              value={f.sort}
              onChange={(e) => set({ sort: e.target.value as SortKey })}
              className="h-12 w-full rounded-xl bg-white/5 px-3 text-paper ring-1 ring-white/10"
            >
              {Object.entries(SORTS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Section>

          <Section
            title="Streaming on"
            note={`Shows on any picked service match. AniList doesn't track ${UNTRACKED_OURS.join(" or ")} yet.`}
          >
            <div className="flex flex-wrap gap-2">
              <Toggle
                on={SERVICES.filter((s) => s.ours).every((s) => f.services.includes(s.key))}
                onClick={() => {
                  const ours = SERVICES.filter((s) => s.ours).map((s) => s.key);
                  const allOn = ours.every((k) => f.services.includes(k));
                  set({ services: allOn ? f.services.filter((k) => !ours.includes(k)) : [...new Set([...f.services, ...ours])] });
                }}
              >
                All of ours
              </Toggle>
              {SERVICES.map((s) => (
                <Toggle key={s.key} on={f.services.includes(s.key)} color={s.color} onClick={() => set({ services: flip(f.services, s.key) })}>
                  {s.name}
                  {!s.ours && <span className="ml-1 opacity-60">·not ours</span>}
                </Toggle>
              ))}
            </div>
          </Section>

          <Section title="Genres" note="A show must have every picked genre.">
            <div className="flex flex-wrap gap-2">
              {(vocab?.genres ?? []).map((g) => (
                <Toggle key={g} on={f.genres.includes(g)} onClick={() => set({ genres: flip(f.genres, g) })}>
                  {g}
                </Toggle>
              ))}
            </div>
          </Section>

          <Section title="Tags" note="A show must have every picked tag, at least as strongly as set below.">
            <div className="flex flex-wrap gap-2">
              {f.tags.map((t) => (
                <Toggle key={t} on onClick={() => set({ tags: without(f.tags, t) })}>
                  {t} ✕
                </Toggle>
              ))}
            </div>
            <input
              value={tagQuery}
              onChange={(e) => setTagQuery(e.target.value)}
              placeholder="Find a tag: yuri, iyashikei, time loop…"
              className="mt-3 h-12 w-full rounded-xl bg-white/5 px-4 text-paper ring-1 ring-white/10 placeholder:text-paper-faint focus:outline-none focus:ring-2 focus:ring-shu/70"
            />
            {tagMatches.length > 0 && (
              <ul className="mt-2 overflow-hidden rounded-xl ring-1 ring-white/10">
                {tagMatches.map((t) => (
                  <li key={t.name}>
                    <button
                      onClick={() => {
                        set({ tags: [...f.tags, t.name] });
                        setTagQuery("");
                      }}
                      className="block w-full px-4 py-3 text-left active:bg-white/10"
                    >
                      <span className="text-paper">{t.name}</span>
                      <span className="ml-2 text-xs text-paper-faint">{t.category}</span>
                      <span className="mt-0.5 line-clamp-1 block text-xs text-paper-faint">{t.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex gap-2">
              {[
                [20, "Any"],
                [DEFAULT_TAG_STRENGTH, "Major (60%+)"],
                [75, "Central (75%+)"],
              ].map(([v, label]) => (
                <Toggle key={v} on={f.tagStrength === v} onClick={() => set({ tagStrength: v as number })}>
                  {label}
                </Toggle>
              ))}
            </div>
          </Section>

          <Section title="Format">
            <div className="flex flex-wrap gap-2">
              {Object.entries(FORMATS).map(([k, label]) => (
                <Toggle key={k} on={f.formats.includes(k)} onClick={() => set({ formats: flip(f.formats, k) })}>
                  {label}
                </Toggle>
              ))}
            </div>
          </Section>

          <Section title="Status">
            <div className="flex flex-wrap gap-2">
              {Object.entries(STATUSES).map(([k, label]) => (
                <Toggle key={k} on={f.statuses.includes(k)} onClick={() => set({ statuses: flip(f.statuses, k) })}>
                  {label}
                </Toggle>
              ))}
            </div>
          </Section>

          <Section title="Years" note="For a season, set both years the same.">
            <div className="flex items-center gap-3">
              <input
                inputMode="numeric"
                placeholder="From"
                value={f.yearFrom ?? ""}
                onChange={(e) => set({ yearFrom: years(e.target.value) })}
                className="h-12 w-28 rounded-xl bg-white/5 px-3 text-center text-paper ring-1 ring-white/10"
              />
              <span className="text-paper-faint">to</span>
              <input
                inputMode="numeric"
                placeholder="To"
                value={f.yearTo ?? ""}
                onChange={(e) => set({ yearTo: years(e.target.value) })}
                className="h-12 w-28 rounded-xl bg-white/5 px-3 text-center text-paper ring-1 ring-white/10"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(SEASON_LABEL) as Season[]).map((s) => (
                <Toggle key={s} on={f.season === s} onClick={() => set({ season: f.season === s ? null : s })}>
                  {SEASON_LABEL[s]}
                </Toggle>
              ))}
            </div>
          </Section>

          <Section title="Minimum score">
            <div className="flex items-center gap-4">
              <input
                type="range"
                min={0}
                max={90}
                step={5}
                value={f.minScore ?? 0}
                onChange={(e) => set({ minScore: Number(e.target.value) || null })}
                className="flex-1 accent-[var(--shu)]"
              />
              <span className="w-14 text-right font-display text-2xl tabular">{f.minScore ? `${f.minScore}+` : "Any"}</span>
            </div>
          </Section>
        </div>
      </aside>
    </div>
  );
}

"use client";

import { useEffect, useState, type ReactNode } from "react";
import { pickMedia } from "@/lib/anilist";
import { FORMATS, STATUSES, mediaDetail, type DiscoverMedia, type MediaDetail } from "@/lib/discover";
import { accentFor, inkFor } from "@/lib/color";
import { serviceForSite } from "@/lib/services";
import { addToRotation, useKanshou } from "@/lib/store";
import { ServiceBadge } from "./ServiceBadges";

const SOURCE: Record<string, string> = {
  ORIGINAL: "Original",
  MANGA: "Manga",
  LIGHT_NOVEL: "Light novel",
  WEB_NOVEL: "Web novel",
  NOVEL: "Novel",
  VISUAL_NOVEL: "Visual novel",
  VIDEO_GAME: "Video game",
  WEB_MANGA: "Web manga",
  GAME: "Game",
  OTHER: "Other",
};

const RELATION: Record<string, string> = {
  PREQUEL: "Prequel",
  SEQUEL: "Sequel",
  PARENT: "Parent story",
  SIDE_STORY: "Side story",
  SPIN_OFF: "Spin-off",
  ALTERNATIVE: "Alternative",
  SUMMARY: "Summary",
  COMPILATION: "Compilation",
  CONTAINS: "Contains",
  CHARACTER: "Shares characters",
  OTHER: "Other",
};

const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

function Info({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="flex gap-3 py-1.5 text-sm">
      <dt className="w-24 shrink-0 text-paper-faint">{label}</dt>
      <dd className="text-paper">{children}</dd>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="min-w-0 flex-1 px-4 py-3 text-center first:pl-0 sm:text-left">
      <p className="text-[11px] uppercase tracking-[0.2em] text-paper-faint">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold tabular text-paper">{value}</p>
      {sub && <p className="text-xs text-paper-faint">{sub}</p>}
    </div>
  );
}

function Row({ title: heading, items, onOpen }: { title: string; items: { media: DiscoverMedia; label?: string }[]; onOpen: (id: number) => void }) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-paper-faint">{heading}</h3>
      <div className="-mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-2">
        {items.map(({ media, label }) => (
          <button key={media.id} onClick={() => onOpen(media.id)} className="w-28 shrink-0 text-left active:scale-[0.97]">
            {/* eslint-disable-next-line @next/next/no-img-element -- served directly from AniList's CDN */}
            <img src={media.cover} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-lg object-cover ring-1 ring-white/10" />
            {label && <p className="mt-1.5 text-[11px] uppercase tracking-wider text-paper-faint">{label}</p>}
            <p className="line-clamp-2 text-xs text-paper">{media.title}</p>
          </button>
        ))}
      </div>
    </section>
  );
}

export function DetailSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const [stack, setStack] = useState([id]);
  const current = stack[stack.length - 1];
  // Results are keyed by show id, so switching shows needs no reset.
  const [loaded, setLoaded] = useState<{ id: number; detail?: MediaDetail; error?: string } | null>(null);
  const detail = loaded?.id === current ? (loaded.detail ?? null) : null;
  const error = loaded?.id === current ? (loaded.error ?? null) : null;
  const [showSpoilers, setShowSpoilers] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [addedTo, setAddedTo] = useState<{ id: number; slot: number } | null>(null);
  const added = addedTo?.id === current ? `Added to slot ${addedTo.slot + 1} of today's slate.` : null;
  const state = useKanshou();

  useEffect(() => {
    const controller = new AbortController();
    mediaDetail(current, controller.signal)
      .then((d) => setLoaded({ id: current, detail: d }))
      .catch(
        (e) =>
          !controller.signal.aborted &&
          setLoaded({ id: current, error: e instanceof Error ? e.message : "Couldn't load this show." }),
      );
    return () => controller.abort();
  }, [current]);

  const open = (next: number) => setStack((s) => [...s, next]);
  const back = () => (stack.length > 1 ? setStack((s) => s.slice(0, -1)) : onClose());

  const inRotation = !!state && state.slots.includes(current);
  const entry = state?.entries[current];

  const add = (slot: number) => {
    if (!detail) return;
    addToRotation(pickMedia(detail), slot);
    setChoosing(false);
    setAddedTo({ id: current, slot });
  };
  const onAdd = () => {
    if (!state) return;
    const open = state.slots.indexOf(null);
    if (open >= 0) add(open);
    else setChoosing(true);
  };

  const accent = accentFor(detail?.color ?? null);
  // AniList synonyms include many languages; the native title is already shown, so keep Latin-script ones.
  const latinSynonyms = (detail?.synonyms ?? []).filter((x) => /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u.test(x));
  const rated = detail?.rankings.find((r) => r.type === "RATED" && r.allTime);
  const popular = detail?.rankings.find((r) => r.type === "POPULAR" && r.allTime);

  const links = (detail?.streaming ?? [])
    .map((l) => ({ ...l, service: serviceForSite(l.siteId) }))
    .sort((a, b) => Number(!!b.service?.ours) - Number(!!a.service?.ours));

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-ink">
      <div className="animate-sheet-in">
        {/* Banner */}
        <div className="relative h-56 sm:h-72">
          {detail && (
            // eslint-disable-next-line @next/next/no-img-element -- served directly from AniList's CDN
            <img
              src={detail.banner ?? detail.cover}
              alt=""
              className={`absolute inset-0 h-full w-full object-cover opacity-60 ${detail.banner ? "" : "scale-125 blur-2xl"}`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/20" />
          <button
            onClick={back}
            className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] h-12 rounded-full bg-ink/80 px-5 text-paper ring-1 ring-white/15 backdrop-blur active:scale-95"
          >
            ← {stack.length > 1 ? "Back" : "Results"}
          </button>
        </div>

        <div className="mx-auto -mt-28 max-w-6xl px-4 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-8">
          {error && <p className="relative py-20 text-center text-paper-dim">{error}</p>}
          {!detail && !error && <div className="relative h-96 animate-pulse rounded-3xl bg-ink-raised" />}
          {detail && (
            <div className="relative grid gap-8 md:grid-cols-[240px_1fr]">
              {/* Sidebar */}
              <aside>
                {/* eslint-disable-next-line @next/next/no-img-element -- served directly from AniList's CDN */}
                <img
                  src={detail.cover}
                  alt=""
                  className="mx-auto aspect-[2/3] w-44 rounded-2xl object-cover shadow-2xl shadow-black/70 ring-1 ring-white/10 md:w-full"
                />
                <div className="mt-4">
                  {inRotation ? (
                    <p className="rounded-2xl bg-white/5 py-4 text-center text-sm text-paper-dim ring-1 ring-white/10">
                      In today&apos;s slate · ep {entry?.progress ?? 0}
                    </p>
                  ) : (
                    <button
                      onClick={onAdd}
                      className="h-16 w-full rounded-2xl text-lg font-semibold active:scale-[0.98]"
                      style={{ background: accent, color: inkFor(accent) }}
                    >
                      + Add to slate
                    </button>
                  )}
                  {entry && !inRotation && (
                    <p className="mt-2 text-center text-xs text-paper-faint">
                      {entry.status === "completed" ? "You finished this. Adding starts a rewatch." : `Paused at ep ${entry.progress}.`}
                    </p>
                  )}
                  {added && <p className="mt-2 text-center text-sm text-paper-dim">{added}</p>}
                </div>

                <section className="mt-6">
                  <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-paper-faint">Where to watch</h3>
                  {links.length ? (
                    <ul className="mt-2 space-y-1.5">
                      {links.map((l) => (
                        <li key={l.url}>
                          <a
                            href={l.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-3 text-sm ring-1 ring-white/10 active:bg-white/15"
                          >
                            {l.service ? <ServiceBadge service={l.service} size="md" /> : <span className="w-8" />}
                            <span className="flex-1 truncate text-paper">{l.site}</span>
                            <span className="text-paper-faint">↗</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-paper-faint">AniList has no streaming links for this one.</p>
                  )}
                  <p className="mt-2 text-[11px] leading-snug text-paper-faint">
                    From AniList: licensed somewhere, not checked for the US yet.
                  </p>
                </section>

                <section className="mt-6">
                  <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-paper-faint">Information</h3>
                  <dl className="mt-2">
                    <Info label="Type">{detail.format ? FORMATS[detail.format] ?? detail.format : null}</Info>
                    <Info label="Episodes">{detail.episodes ?? (detail.nextEpisode ? `${detail.nextEpisode - 1} aired` : null)}</Info>
                    <Info label="Length">{detail.duration ? `${detail.duration} min` : null}</Info>
                    <Info label="Status">{detail.status ? STATUSES[detail.status] ?? title(detail.status) : null}</Info>
                    <Info label="Aired">{detail.startDate ? `${detail.startDate}${detail.endDate && detail.endDate !== detail.startDate ? ` – ${detail.endDate}` : ""}` : null}</Info>
                    <Info label="Season">{detail.season && detail.seasonYear ? `${title(detail.season)} ${detail.seasonYear}` : null}</Info>
                    <Info label="Studio">{detail.studio}</Info>
                    <Info label="Source">{detail.source ? SOURCE[detail.source] ?? title(detail.source) : null}</Info>
                    <Info label="Genres">{detail.genres.join(", ")}</Info>
                  </dl>
                </section>
              </aside>

              {/* Main column */}
              <main className="min-w-0 md:pt-24">
                <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">{detail.title}</h2>
                {detail.titleNative && <p className="mt-1 font-mincho text-lg text-paper-dim">{detail.titleNative}</p>}
                {latinSynonyms.length > 0 && (
                  <p className="mt-1 line-clamp-1 text-sm text-paper-faint">Also: {latinSynonyms.slice(0, 3).join(" · ")}</p>
                )}

                <div className="mt-6 flex divide-x divide-ink-line rounded-2xl bg-ink-raised py-1 ring-1 ring-ink-line">
                  <Stat label="Score" value={detail.score !== null ? `${detail.score}%` : "–"} sub={detail.meanScore ? `mean ${detail.meanScore}%` : undefined} />
                  <Stat label="Ranked" value={rated ? `#${rated.rank}` : "–"} sub={rated ? "all time" : undefined} />
                  <Stat label="Popularity" value={popular ? `#${popular.rank}` : "–"} sub={`${detail.popularity.toLocaleString()} members`} />
                  <Stat label="Favourites" value={detail.favourites.toLocaleString()} />
                </div>

                <section className="mt-8">
                  <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-paper-faint">Synopsis</h3>
                  <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-paper-dim">{detail.description || "No synopsis yet."}</p>
                </section>

                {detail.tagList.length > 0 && (
                  <section className="mt-8">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-medium uppercase tracking-[0.2em] text-paper-faint">Tags</h3>
                      {detail.tagList.some((t) => t.spoiler) && (
                        <button onClick={() => setShowSpoilers((s) => !s)} className="text-xs text-paper-faint underline-offset-2 active:underline">
                          {showSpoilers ? "Hide spoilers" : "Show spoiler tags"}
                        </button>
                      )}
                    </div>
                    <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      {detail.tagList
                        .filter((t) => showSpoilers || !t.spoiler)
                        .map((t) => (
                          <li key={t.name} title={t.description} className="text-sm">
                            <div className="flex justify-between">
                              <span className={t.spoiler ? "text-shu" : "text-paper"}>{t.name}</span>
                              <span className="tabular text-paper-faint">{t.rank}%</span>
                            </div>
                            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                              <div className="h-full rounded-full" style={{ width: `${t.rank}%`, background: accent }} />
                            </div>
                          </li>
                        ))}
                    </ul>
                  </section>
                )}

                <Row
                  title="Related"
                  items={detail.relations.map((r) => ({ media: r.media, label: RELATION[r.relationType] ?? title(r.relationType) }))}
                  onOpen={open}
                />
                <Row title="If you like this" items={detail.recommendations.map((m) => ({ media: m }))} onOpen={open} />

                <p className="mt-10 text-xs text-paper-faint">
                  Data from{" "}
                  <a href={detail.siteUrl} target="_blank" rel="noreferrer" className="underline">
                    AniList
                  </a>
                  .
                </p>
              </main>
            </div>
          )}
        </div>
      </div>

      {choosing && state && detail && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-6" onClick={() => setChoosing(false)}>
          <div className="animate-sheet-in w-full max-w-md rounded-3xl bg-ink-raised p-6 ring-1 ring-ink-line" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">Swap out which show?</h3>
            <p className="mt-1 text-sm text-paper-dim">{detail.title} takes its slot. The other show is paused with its progress kept.</p>
            <div className="mt-4 space-y-2">
              {state.slots.map((sid, i) =>
                sid === null ? null : (
                  <button key={i} onClick={() => add(i)} className="flex w-full items-center gap-3 rounded-2xl bg-white/5 p-3 text-left active:bg-white/15">
                    {/* eslint-disable-next-line @next/next/no-img-element -- served directly from AniList's CDN */}
                    <img src={state.media[sid]?.cover} alt="" className="h-14 w-10 rounded-md object-cover" />
                    <span className="flex-1 truncate">{state.media[sid]?.title}</span>
                    <span className="text-sm text-paper-faint">Ep {state.entries[sid]?.progress ?? 0}</span>
                  </button>
                ),
              )}
            </div>
            <button onClick={() => setChoosing(false)} className="mt-4 h-12 w-full rounded-2xl text-paper-dim active:bg-white/10">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

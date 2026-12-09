// Discover: AniList browse/search with real filters, called from the browser.
// Pure TypeScript with no Next.js or database code, so it can move into
// Work-Hub's Home unchanged.
//
// How AniList combines filters (checked 2026-12-09): genres and tags are AND
// (Yuri + Idol narrows), streaming services are OR (on any of them).

import { RateLimitError, toMedia, type Media, type RawMedia } from "./anilist";
import { anilistIdsFor } from "./services";

const ENDPOINT = "https://graphql.anilist.co";
const PER_PAGE = 30;

export type SortKey = "relevance" | "popular" | "score" | "trending" | "newest" | "title";
export type Season = "WINTER" | "SPRING" | "SUMMER" | "FALL";

export type Filters = {
  /** Free text matched against titles. */
  text: string;
  genres: string[];
  tags: string[];
  /** Minimum tag strength in %: how central the tag is to the show. */
  tagStrength: number;
  /** Service keys from services.ts; a show on any of them matches. */
  services: string[];
  formats: string[];
  statuses: string[];
  yearFrom: number | null;
  yearTo: number | null;
  season: Season | null;
  /** AniList average score, 0–100. */
  minScore: number | null;
  sort: SortKey;
};

export const DEFAULT_TAG_STRENGTH = 60;

export const emptyFilters = (): Filters => ({
  text: "",
  genres: [],
  tags: [],
  tagStrength: DEFAULT_TAG_STRENGTH,
  services: [],
  formats: [],
  statuses: [],
  yearFrom: null,
  yearTo: null,
  season: null,
  minScore: null,
  sort: "relevance",
});

export const isEmpty = (f: Filters) =>
  !f.text.trim() &&
  !f.genres.length &&
  !f.tags.length &&
  !f.services.length &&
  !f.formats.length &&
  !f.statuses.length &&
  f.yearFrom === null &&
  f.yearTo === null &&
  f.season === null &&
  f.minScore === null;

export const FORMATS: Record<string, string> = {
  TV: "TV",
  TV_SHORT: "TV short",
  MOVIE: "Movie",
  OVA: "OVA",
  ONA: "ONA",
  SPECIAL: "Special",
};

export const STATUSES: Record<string, string> = {
  RELEASING: "Airing",
  FINISHED: "Finished",
  NOT_YET_RELEASED: "Upcoming",
};

export const SORTS: Record<SortKey, string> = {
  relevance: "Best match",
  popular: "Most popular",
  score: "Highest rated",
  trending: "Trending",
  newest: "Newest",
  title: "Title A–Z",
};

const SORT_VALUES: Record<SortKey, string[]> = {
  relevance: ["SEARCH_MATCH", "POPULARITY_DESC"],
  popular: ["POPULARITY_DESC"],
  score: ["SCORE_DESC", "POPULARITY_DESC"],
  trending: ["TRENDING_DESC", "POPULARITY_DESC"],
  newest: ["START_DATE_DESC"],
  title: ["TITLE_ROMAJI"],
};

export type DiscoverMedia = Media & {
  score: number | null;
  popularity: number;
  /** Streaming links AniList knows about. */
  streaming: { siteId: number | null; site: string; url: string }[];
};

type RawDiscover = RawMedia & {
  averageScore: number | null;
  popularity: number | null;
  externalLinks: { siteId: number | null; site: string; url: string; type: string | null }[] | null;
};

const CARD_FIELDS = `
  id
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage
  episodes
  duration
  format
  status
  seasonYear
  genres
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { episode }
  averageScore
  popularity
  externalLinks { siteId site url type }
`;

const toDiscover = (m: RawDiscover): DiscoverMedia => ({
  ...toMedia(m),
  score: m.averageScore,
  popularity: m.popularity ?? 0,
  streaming: (m.externalLinks ?? [])
    .filter((l) => l.type === "STREAMING")
    .map(({ siteId, site, url }) => ({ siteId, site, url })),
});

const BROWSE_QUERY = `
query (
  $page: Int, $search: String, $genres: [String], $tags: [String], $tagRank: Int,
  $sites: [Int], $formats: [MediaFormat], $statuses: [MediaStatus],
  $from: FuzzyDateInt, $to: FuzzyDateInt, $season: MediaSeason, $seasonYear: Int,
  $minScore: Int, $sort: [MediaSort]
) {
  Page(page: $page, perPage: ${PER_PAGE}) {
    pageInfo { hasNextPage }
    media(
      type: ANIME, isAdult: false, search: $search, genre_in: $genres, tag_in: $tags,
      minimumTagRank: $tagRank, licensedById_in: $sites, format_in: $formats, status_in: $statuses,
      startDate_greater: $from, startDate_lesser: $to, season: $season, seasonYear: $seasonYear,
      averageScore_greater: $minScore, sort: $sort
    ) { ${CARD_FIELDS} }
  }
}`;

/** AniList ignores variables that are left out, so only set what's filtered. */
export function toVariables(f: Filters, page: number) {
  const text = f.text.trim();
  const v: Record<string, unknown> = { page };
  if (text) v.search = text;
  if (f.genres.length) v.genres = f.genres;
  if (f.tags.length) {
    v.tags = f.tags;
    v.tagRank = f.tagStrength;
  }
  if (f.services.length) v.sites = anilistIdsFor(f.services);
  if (f.formats.length) v.formats = f.formats;
  if (f.statuses.length) v.statuses = f.statuses;
  if (f.season && f.yearFrom !== null && f.yearFrom === f.yearTo) {
    v.season = f.season;
    v.seasonYear = f.yearFrom;
  } else {
    // FuzzyDateInt is YYYYMMDD; both bounds are exclusive.
    if (f.yearFrom !== null) v.from = f.yearFrom * 10000;
    if (f.yearTo !== null) v.to = (f.yearTo + 1) * 10000;
  }
  if (f.minScore !== null) v.minScore = f.minScore - 1;
  // "Best match" only means something when there's text to match.
  const sort = f.sort === "relevance" && !text ? "popular" : f.sort;
  v.sort = SORT_VALUES[sort];
  return v;
}

const cache = new Map<string, { media: DiscoverMedia[]; hasNextPage: boolean }>();

async function graphql<T>(query: string, variables: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (res.status === 429) throw new RateLimitError("AniList rate limit hit");
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (!res.ok || !json.data) throw new Error(json.errors?.[0]?.message ?? `AniList error ${res.status}`);
  return json.data;
}

export async function browse(f: Filters, page: number, signal?: AbortSignal) {
  const variables = toVariables(f, page);
  const key = JSON.stringify(variables);
  const hit = cache.get(key);
  if (hit) return hit;
  const data = await graphql<{ Page: { pageInfo: { hasNextPage: boolean }; media: RawDiscover[] } }>(
    BROWSE_QUERY,
    variables,
    signal,
  );
  const result = { media: data.Page.media.map(toDiscover), hasNextPage: data.Page.pageInfo.hasNextPage };
  cache.set(key, result);
  return result;
}

// ---- Detail page ----

export type Ranking = { rank: number; type: "RATED" | "POPULAR"; allTime: boolean; context: string; year: number | null; season: Season | null };
export type Related = { relationType: string; media: DiscoverMedia };

export type MediaDetail = DiscoverMedia & {
  description: string;
  synonyms: string[];
  meanScore: number | null;
  favourites: number;
  source: string | null;
  season: Season | null;
  startDate: string | null;
  endDate: string | null;
  tagList: { name: string; rank: number; spoiler: boolean; description: string }[];
  rankings: Ranking[];
  relations: Related[];
  recommendations: DiscoverMedia[];
  siteUrl: string;
};

type FuzzyDate = { year: number | null; month: number | null; day: number | null };

const DETAIL_QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    ${CARD_FIELDS}
    description(asHtml: false)
    synonyms
    meanScore
    favourites
    source(version: 3)
    season
    siteUrl
    startDate { year month day }
    endDate { year month day }
    tags { name rank isMediaSpoiler description }
    rankings { rank type allTime context year season }
    relations { edges { relationType(version: 2) node { ${CARD_FIELDS} type } } }
    recommendations(perPage: 10, sort: RATING_DESC) { nodes { mediaRecommendation { ${CARD_FIELDS} } } }
  }
}`;

const fuzzy = (d: FuzzyDate | null) =>
  d?.year
    ? new Date(d.year, (d.month ?? 1) - 1, d.day ?? 1).toLocaleDateString(undefined, {
        year: "numeric",
        month: d.month ? "short" : undefined,
        day: d.day ? "numeric" : undefined,
      })
    : null;

/** AniList descriptions carry light HTML (<br>, <i>); show them as plain text. */
const plain = (html: string | null) =>
  (html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const detailCache = new Map<number, MediaDetail>();

export async function mediaDetail(id: number, signal?: AbortSignal): Promise<MediaDetail> {
  const hit = detailCache.get(id);
  if (hit) return hit;
  type Raw = RawDiscover & {
    description: string | null;
    synonyms: string[] | null;
    meanScore: number | null;
    favourites: number | null;
    source: string | null;
    season: Season | null;
    siteUrl: string;
    startDate: FuzzyDate | null;
    endDate: FuzzyDate | null;
    tags: { name: string; rank: number; isMediaSpoiler: boolean; description: string }[] | null;
    rankings: Ranking[] | null;
    relations: { edges: { relationType: string; node: RawDiscover & { type: string } }[] } | null;
    recommendations: { nodes: { mediaRecommendation: RawDiscover | null }[] } | null;
  };
  const { Media: m } = await graphql<{ Media: Raw }>(DETAIL_QUERY, { id }, signal);
  const detail: MediaDetail = {
    ...toDiscover(m),
    description: plain(m.description),
    synonyms: m.synonyms ?? [],
    meanScore: m.meanScore,
    favourites: m.favourites ?? 0,
    source: m.source,
    season: m.season,
    siteUrl: m.siteUrl,
    startDate: fuzzy(m.startDate),
    endDate: fuzzy(m.endDate),
    tagList: (m.tags ?? []).map((t) => ({ name: t.name, rank: t.rank, spoiler: t.isMediaSpoiler, description: t.description })),
    rankings: m.rankings ?? [],
    relations: (m.relations?.edges ?? [])
      .filter((e) => e.node.type === "ANIME")
      .map((e) => ({ relationType: e.relationType, media: toDiscover(e.node) })),
    recommendations: (m.recommendations?.nodes ?? [])
      .map((n) => n.mediaRecommendation)
      .filter((r): r is RawDiscover => r !== null)
      .map(toDiscover),
  };
  detailCache.set(id, detail);
  return detail;
}

// ---- Vocabulary (genres and tags), cached on the device for a week ----

export type Vocabulary = { genres: string[]; tags: { name: string; category: string; description: string }[] };

const VOCAB_KEY = "kanshou:anilist-vocab";
const VOCAB_TTL = 7 * 86_400_000;

export async function loadVocabulary(): Promise<Vocabulary> {
  try {
    const raw = localStorage.getItem(VOCAB_KEY);
    if (raw) {
      const { at, vocab } = JSON.parse(raw) as { at: number; vocab: Vocabulary };
      if (Date.now() - at < VOCAB_TTL) return vocab;
    }
  } catch {}
  const data = await graphql<{
    GenreCollection: string[];
    MediaTagCollection: { name: string; category: string; description: string; isAdult: boolean }[];
  }>("{ GenreCollection MediaTagCollection { name category description isAdult } }", {});
  const vocab: Vocabulary = {
    genres: data.GenreCollection.filter((g) => g !== "Hentai"),
    tags: data.MediaTagCollection.filter((t) => !t.isAdult).map(({ name, category, description }) => ({
      name,
      category,
      description,
    })),
  };
  try {
    localStorage.setItem(VOCAB_KEY, JSON.stringify({ at: Date.now(), vocab }));
  } catch {}
  return vocab;
}

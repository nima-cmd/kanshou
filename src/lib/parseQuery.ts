// Turns a plain-English search like "all yuri anime on crunchyroll from 2020"
// into Discover filters. Rule-based (no AI calls, no cost): known phrases
// become filters, and whatever is left over is searched as a title.

import { emptyFilters, type Filters, type Season, type SortKey, type Vocabulary } from "./discover";
import { OUR_SERVICE_KEYS, SERVICES } from "./services";

const SERVICE_WORDS: Record<string, string[]> = {
  crunchyroll: ["crunchyroll", "crunchy roll", "crunchy", "cr"],
  prime: ["prime video", "amazon prime", "prime", "amazon"],
  disney: ["disney plus", "disney+", "disney"],
  hulu: ["hulu"],
  max: ["hbo max", "max", "hbo"],
  apple: ["apple tv+", "apple tv plus", "apple tv", "apple"],
  netflix: ["netflix"],
  hidive: ["hidive"],
  tubi: ["tubi"],
  youtube: ["youtube"],
};

const OUR_SERVICES_PHRASES = ["our services", "services we have", "our streaming", "we can watch", "we have"];

const GENRE_ALIASES: Record<string, string> = {
  "sci fi": "Sci-Fi",
  scifi: "Sci-Fi",
  "science fiction": "Sci-Fi",
  "magical girl": "Mahou Shoujo",
  "magical girls": "Mahou Shoujo",
  "slice-of-life": "Slice of Life",
  sol: "Slice of Life",
  romcom: "Romance",
  "rom com": "Romance",
  "rom-com": "Romance",
  scary: "Horror",
  funny: "Comedy",
  sad: "Drama",
  musical: "Music",
  robots: "Mecha",
  robot: "Mecha",
  sport: "Sports",
};

const TAG_ALIASES: Record<string, string> = {
  gl: "Yuri",
  "girls love": "Yuri",
  "girls' love": "Yuri",
  "shoujo ai": "Yuri",
  "shojo ai": "Yuri",
  wlw: "Yuri",
  lesbian: "Yuri",
  bl: "Boys' Love",
  "boys love": "Boys' Love",
  "shounen ai": "Boys' Love",
  "shonen ai": "Boys' Love",
  yaoi: "Boys' Love",
  cgdct: "Cute Girls Doing Cute Things",
  comfy: "Iyashikei",
  cozy: "Iyashikei",
  healing: "Iyashikei",
  "slow life": "Iyashikei",
  "time loop": "Time Loop",
  "found family": "Found Family",
  "villainess": "Villainess",
  reincarnation: "Reincarnation",
  "another world": "Isekai",
  vampires: "Vampire",
  idols: "Idol",
  "female lead": "Female Protagonist",
  "girl lead": "Female Protagonist",
};

const FORMAT_WORDS: Record<string, string> = {
  movie: "MOVIE",
  movies: "MOVIE",
  film: "MOVIE",
  films: "MOVIE",
  "tv series": "TV",
  "tv shows": "TV",
  tv: "TV",
  ova: "OVA",
  ovas: "OVA",
  ona: "ONA",
  onas: "ONA",
  shorts: "TV_SHORT",
  special: "SPECIAL",
  specials: "SPECIAL",
};

const STATUS_WORDS: Record<string, string> = {
  "currently airing": "RELEASING",
  airing: "RELEASING",
  ongoing: "RELEASING",
  "this season": "RELEASING",
  finished: "FINISHED",
  completed: "FINISHED",
  complete: "FINISHED",
  upcoming: "NOT_YET_RELEASED",
  unreleased: "NOT_YET_RELEASED",
};

const SORT_WORDS: [string, SortKey][] = [
  ["highest rated", "score"],
  ["best rated", "score"],
  ["top rated", "score"],
  ["best", "score"],
  ["top", "score"],
  ["greatest", "score"],
  ["most popular", "popular"],
  ["popular", "popular"],
  ["trending", "trending"],
  ["newest", "newest"],
  ["latest", "newest"],
  ["recent", "newest"],
  ["new", "newest"],
];

/** Words that carry no meaning for the search. */
const FILLER = new Set(
  "a an all any anime animes series show shows on in at the with from that are is me find list lists of and or some good great streaming stream available watch to for by which what give recommend recommendations by".split(
    " ",
  ),
);

const SEASONS: Record<string, Season> = { winter: "WINTER", spring: "SPRING", summer: "SUMMER", fall: "FALL", autumn: "FALL" };

/** Lowercase, keep word characters, + and ', and pad with spaces for whole-phrase matching. */
const normalize = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}+']+/gu, " ").trim()} `;

export type Parsed = { filters: Filters; understood: string[] };

export function parseQuery(input: string, vocab: Vocabulary | null, base: Filters = emptyFilters()): Parsed {
  const f: Filters = { ...base, genres: [...base.genres], tags: [...base.tags], services: [...base.services], formats: [...base.formats], statuses: [...base.statuses] };
  const understood: string[] = [];
  let rest = normalize(input);

  /** Removes a whole phrase from the remaining text; true if it was there. */
  const take = (phrase: string) => {
    const p = ` ${phrase} `;
    if (!rest.includes(p)) return false;
    rest = rest.replace(p, " ");
    return true;
  };
  const add = <T,>(list: T[], value: T) => !list.includes(value) && list.push(value);

  // Years first, so "2020" isn't left behind as title text.
  const between = /\b(\d{4})\s+(?:to|through|and)\s+(\d{4})\b/.exec(rest);
  if (between) {
    f.yearFrom = Number(between[1]);
    f.yearTo = Number(between[2]);
    rest = rest.replace(between[0], " ");
    understood.push(`${f.yearFrom}–${f.yearTo}`);
  }
  const yearRange = /\b(?:from|since|after)\s+(\d{4})\b/.exec(rest);
  if (yearRange) {
    f.yearFrom = Number(yearRange[1]);
    rest = rest.replace(yearRange[0], " ");
    understood.push(`from ${f.yearFrom}`);
  }
  const before = /\b(?:before|until|pre)\s+(\d{4})\b/.exec(rest);
  if (before) {
    f.yearTo = Number(before[1]) - 1;
    rest = rest.replace(before[0], " ");
    understood.push(`before ${before[1]}`);
  }
  const decade = /\b(?:(19|20)?(\d)0)'?s\b/.exec(rest);
  if (decade) {
    const century = decade[1] ?? (Number(decade[2]) >= 6 ? "19" : "20");
    f.yearFrom = Number(`${century}${decade[2]}0`);
    f.yearTo = f.yearFrom + 9;
    rest = rest.replace(decade[0], " ");
    understood.push(`${f.yearFrom}s`);
  }
  const seasonYear = /\b(winter|spring|summer|fall|autumn)\s+(\d{4})\b/.exec(rest);
  if (seasonYear) {
    f.season = SEASONS[seasonYear[1]];
    f.yearFrom = f.yearTo = Number(seasonYear[2]);
    rest = rest.replace(seasonYear[0], " ");
    understood.push(`${seasonYear[1]} ${seasonYear[2]}`);
  }
  const year = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(rest);
  if (year) {
    f.yearFrom = f.yearTo = Number(year[1]);
    rest = rest.replace(year[0], " ");
    understood.push(year[1]);
  }

  const score = /\b(?:score|rated|rating)?\s*(?:above|over|at least|>=?)\s*(\d{1,2}(?:\.\d)?|100)\s*%?/.exec(rest);
  if (score) {
    const n = Number(score[1]);
    f.minScore = n <= 10 ? Math.round(n * 10) : n;
    rest = rest.replace(score[0], " ");
    understood.push(`score ${f.minScore}+`);
  }

  if (OUR_SERVICES_PHRASES.some((p) => take(p))) {
    OUR_SERVICE_KEYS.forEach((k) => add(f.services, k));
    understood.push("on our services");
  }
  for (const [key, words] of Object.entries(SERVICE_WORDS)) {
    if (words.some((w) => take(w))) {
      add(f.services, key);
      understood.push(`on ${SERVICES.find((s) => s.key === key)!.name}`);
    }
  }

  for (const [phrase, key] of SORT_WORDS) {
    if (take(phrase)) {
      f.sort = key;
      understood.push(phrase);
      break;
    }
  }

  for (const [phrase, status] of Object.entries(STATUS_WORDS)) {
    if (take(phrase)) {
      add(f.statuses, status);
      understood.push(phrase);
    }
  }
  for (const [phrase, format] of Object.entries(FORMAT_WORDS)) {
    if (take(phrase)) {
      add(f.formats, format);
      understood.push(phrase);
    }
  }

  // Tags and genres: aliases, then real names, longest first so "time loop"
  // wins over "time". A tag that is also a genre name goes to the genre.
  const phrases: [string, "genre" | "tag", string][] = [
    ...Object.entries(GENRE_ALIASES).map(([p, g]) => [p, "genre", g] as [string, "genre", string]),
    ...Object.entries(TAG_ALIASES).map(([p, t]) => [p, "tag", t] as [string, "tag", string]),
    ...(vocab?.genres ?? []).map((g) => [g.toLowerCase(), "genre", g] as [string, "genre", string]),
    ...(vocab?.tags ?? []).map((t) => [normalize(t.name).trim(), "tag", t.name] as [string, "tag", string]),
  ];
  const knownTags = new Set(vocab?.tags.map((t) => t.name));
  phrases.sort((a, b) => b[0].length - a[0].length);
  for (const [phrase, kind, value] of phrases) {
    if (phrase.length < 2 || !(take(phrase) || take(`${phrase}s`))) continue;
    if (kind === "genre") add(f.genres, value);
    else if (!vocab || knownTags.has(value)) add(f.tags, value);
    else continue;
    understood.push(value);
  }

  f.text = rest
    .split(" ")
    .filter((w) => w && !FILLER.has(w))
    .join(" ");
  if (f.text) understood.push(`title “${f.text}”`);
  return { filters: f, understood };
}

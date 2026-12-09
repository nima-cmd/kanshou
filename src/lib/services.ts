// Streaming services as AniList knows them (ExternalLinkSourceCollection ids,
// checked 2026-12-09). AniList's links say a show is licensed on a service,
// not that it streams in the US: Phase 5's TMDB lookup is the US check.

export type Service = {
  key: string;
  name: string;
  /** Short label for badges on posters. */
  short: string;
  /** AniList external-link source ids; some services have more than one. */
  anilistIds: number[];
  ours: boolean;
  color: string;
};

export const SERVICES: Service[] = [
  { key: "crunchyroll", name: "Crunchyroll", short: "CR", anilistIds: [5], ours: true, color: "#f47521" },
  { key: "prime", name: "Prime Video", short: "Prime", anilistIds: [21, 261], ours: true, color: "#1399ff" },
  { key: "disney", name: "Disney+", short: "D+", anilistIds: [118], ours: true, color: "#3d6bff" },
  { key: "hulu", name: "Hulu", short: "Hulu", anilistIds: [7], ours: true, color: "#1ce783" },
  { key: "max", name: "Max", short: "Max", anilistIds: [211], ours: true, color: "#8f6bff" },
  { key: "apple", name: "Apple TV+", short: "TV+", anilistIds: [250], ours: true, color: "#d9d9d9" },
  { key: "netflix", name: "Netflix", short: "N", anilistIds: [10], ours: false, color: "#e50914" },
  { key: "hidive", name: "HIDIVE", short: "HD", anilistIds: [20], ours: false, color: "#00aeef" },
  { key: "tubi", name: "Tubi", short: "Tubi", anilistIds: [30], ours: false, color: "#fa541c" },
  { key: "youtube", name: "YouTube", short: "YT", anilistIds: [13], ours: false, color: "#ff3d3d" },
];

/** Ours, but AniList has no link source for them, so they can't be filtered on yet. */
export const UNTRACKED_OURS = ["Paramount+", "Peacock"];

const byAnilistId = new Map(SERVICES.flatMap((s) => s.anilistIds.map((id) => [id, s] as const)));

export function serviceForSite(siteId: number | null | undefined): Service | undefined {
  return siteId == null ? undefined : byAnilistId.get(siteId);
}

export const OUR_SERVICE_KEYS = SERVICES.filter((s) => s.ours).map((s) => s.key);

export function anilistIdsFor(keys: string[]): number[] {
  return SERVICES.filter((s) => keys.includes(s.key)).flatMap((s) => s.anilistIds);
}

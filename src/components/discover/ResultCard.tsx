import type { DiscoverMedia } from "@/lib/discover";
import { FORMATS } from "@/lib/discover";
import { accentFor } from "@/lib/color";
import { ServiceBadges } from "./ServiceBadges";

export function ResultCard({ media, status, onOpen }: { media: DiscoverMedia; status?: string; onOpen: () => void }) {
  const meta = [
    media.seasonYear,
    media.format ? FORMATS[media.format] ?? media.format : null,
    media.episodes ? (media.episodes === 1 ? (media.format === "MOVIE" ? null : "1 ep") : `${media.episodes} eps`) : media.status === "RELEASING" ? "Airing" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <button onClick={onOpen} className="group block w-full text-left active:scale-[0.97]">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-ink-raised ring-1 ring-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element -- served directly from AniList's CDN */}
        <img src={media.cover} alt="" loading="lazy" className="h-full w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: accentFor(media.color) }} />
        {media.score !== null && (
          <span className="absolute right-2 top-2 rounded-full bg-ink/85 px-2 py-0.5 font-display text-sm font-semibold tabular text-paper">
            {media.score}
            <span className="text-[10px] text-paper-faint">%</span>
          </span>
        )}
        {status && (
          <span className="absolute left-2 top-2 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-medium text-paper">
            {status}
          </span>
        )}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug text-paper">{media.title}</p>
      <p className="mb-1.5 text-xs text-paper-faint">{meta}</p>
      <ServiceBadges media={media} />
    </button>
  );
}

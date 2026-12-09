import type { DiscoverMedia } from "@/lib/discover";
import { serviceForSite, type Service } from "@/lib/services";

/** Known services a show streams on, ours first, de-duplicated. */
export function servicesOf(media: DiscoverMedia): Service[] {
  const seen = new Map<string, Service>();
  for (const link of media.streaming) {
    const s = serviceForSite(link.siteId);
    if (s && !seen.has(s.key)) seen.set(s.key, s);
  }
  return [...seen.values()].sort((a, b) => Number(b.ours) - Number(a.ours));
}

export function ServiceBadge({ service, size = "sm" }: { service: Service; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs";
  return service.ours ? (
    <span className={`rounded-md font-semibold text-ink ${cls}`} style={{ background: service.color }} title={service.name}>
      {service.short}
    </span>
  ) : (
    <span className={`rounded-md font-medium text-paper-dim ring-1 ring-white/25 ${cls}`} title={`${service.name} (we don't have it)`}>
      {service.short}
    </span>
  );
}

export function ServiceBadges({ media, max = 4 }: { media: DiscoverMedia; max?: number }) {
  const services = servicesOf(media);
  if (!services.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {services.slice(0, max).map((s) => (
        <ServiceBadge key={s.key} service={s} />
      ))}
      {services.length > max && <span className="px-1 text-[10px] text-paper-faint">+{services.length - max}</span>}
    </div>
  );
}

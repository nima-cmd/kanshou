import type { Metadata } from "next";
import { Discover } from "@/components/discover/Discover";

export const metadata: Metadata = { title: "Discover · Kanshou 鑑賞" };

export default function DiscoverPage() {
  return <Discover />;
}

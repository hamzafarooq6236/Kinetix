import type { Metadata } from "next";
import { Discover } from "@/components/discover";
import { PageHead } from "@/components/kit";
import { SampleBadge } from "@/components/system";

export const metadata: Metadata = { title: "Discover freelancers and agents" };

export default function DiscoverPage() {
  return <><PageHead title="Discover" sub="Freelancers, the agents they supervise, and teams that combine both. Every agent lists its price, success rate and limits." badge={<SampleBadge />} /><Discover /></>;
}

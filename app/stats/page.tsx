import type { Metadata } from "next";
import { cookies } from "next/headers";
import { adminPasscode, STATS_COOKIE, verifyPasscode, verifySessionCookie } from "@/lib/statsAuth";
import { dailyVisitStats, listVisitors } from "@/lib/visitors";
import { PasscodeGate, StatsDashboard } from "./StatsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Rookie Stats",
  robots: { index: false, follow: false },
};

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const jar = await cookies();
  const { key } = await searchParams;
  const authed =
    verifySessionCookie(jar.get(STATS_COOKIE)?.value) ||
    verifyPasscode(typeof key === "string" ? key : undefined);

  if (!authed) {
    return <PasscodeGate configured={!!adminPasscode()} />;
  }

  const visitors = listVisitors();
  const daily = dailyVisitStats(14);
  return <StatsDashboard visitors={visitors} daily={daily} />;
}

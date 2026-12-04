import type { Metadata } from "next";
import StatsPage from "@/app/stats/page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Rookie Stats",
  robots: { index: false, follow: false },
};

export default StatsPage;

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import StatsPage from "@/app/stats/page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Rookie Stats",
  robots: { index: false, follow: false },
};

export default async function AdminVisitorsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StatsPage />;
}

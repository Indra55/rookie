import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ScoutsLab from "./ScoutsLab";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Character Casting Studio · Match Companion",
  description: "Audition animated companion mascots across live match states and sample dialogue.",
  robots: { index: false, follow: false },
};

export default function ScoutsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ScoutsLab />;
}

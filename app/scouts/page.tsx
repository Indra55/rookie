import type { Metadata } from "next";
import ScoutsLab from "./ScoutsLab";

export const metadata: Metadata = {
  title: "Character Casting Studio · Match Companion",
  description: "Audition 5 animated companion mascots — Keep, Scout, #12, Tally, and Chalk — across live match states and sample dialogue.",
};

export default function ScoutsPage() {
  return <ScoutsLab />;
}

import type { Metadata } from "next";
import { featuredBundle } from "@/lib/featured";
import Watch from "./Watch";

export const metadata: Metadata = { title: "Rookie · Argentina v France, World Cup final 2022" };
export default function Page() { return <Watch bundle={featuredBundle()} />; }

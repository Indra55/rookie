import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archivo, IBM_Plex_Mono, Newsreader } from "next/font/google";
import { Explorer } from "./Explorer";
import "./ht-engine.css";
import "./screens.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rookie: every screen, every direction", robots: { index: false, follow: false } };

const archivo = Archivo({ variable: "--f-archivo", subsets: ["latin"], axes: ["wdth"] });
const newsreader = Newsreader({ variable: "--f-news", subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"] });
const plex = IBM_Plex_Mono({ variable: "--f-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <div className={`${archivo.variable} ${newsreader.variable} ${plex.variable}`}><Explorer /></div>;
}

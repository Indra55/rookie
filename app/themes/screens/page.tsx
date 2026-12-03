import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono, Newsreader } from "next/font/google";
import { Explorer } from "./Explorer";
import "./ht-engine.css";
import "./screens.css";

export const metadata: Metadata = { title: "Rookie: every screen, every direction" };

const archivo = Archivo({ variable: "--f-archivo", subsets: ["latin"], axes: ["wdth"] });
const newsreader = Newsreader({ variable: "--f-news", subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"] });
const plex = IBM_Plex_Mono({ variable: "--f-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

export default function Page() {
  return <div className={`${archivo.variable} ${newsreader.variable} ${plex.variable}`}><Explorer /></div>;
}

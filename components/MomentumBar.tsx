"use client";
import { motion } from "motion/react";
import { momentumAt, momentumLabel } from "@/lib/tension";
import { useMatch } from "@/lib/useMatch";
import type { Lang } from "@/lib/types";

/** Who is on top, as a row of dots in each team's colour. */
export function MomentumBar({ matchT, lang }: { matchT: number; lang: Lang }) {
  const mx = useMatch();
  const v = momentumAt(mx, matchT);
  const home = 50 + v * 50;
  const coarse = mx.b.series.momentumBasis === "moments";
  return (
    <div className="flex items-center gap-3" aria-label={`Momentum: ${momentumLabel(mx, v, lang)}`}>
      <span className="label text-chalk">{mx.code("home")}</span>
      <div className="dotbar relative h-2 flex-1 bg-away">
        <motion.div className="absolute inset-y-0 left-0 bg-home" animate={{ width: `${home}%` }} transition={{ type: "spring", stiffness: 50, damping: 15 }} />
      </div>
      <span className="label text-chalk">{mx.code("away")}</span>
      <span className="label min-w-32">{momentumLabel(mx, v, lang)}{coarse && <span className="block normal-case tracking-normal text-dim">{lang === "hi" ? "key moments ke hisaab se" : "based on key moments"}</span>}</span>
    </div>
  );
}

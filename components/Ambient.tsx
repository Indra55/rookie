"use client";
import { useEffect, useRef } from "react";
import type { PlayerHandle } from "@/components/Player";

const W = 48, H = 27; // tiny on purpose: the blur hides everything but colour
const BLEND = 0.12; // each sample moves the glow 12% towards the frame, so cuts fade instead of flashing

/**
 * A soft glow behind the player that takes on the colours of the picture.
 * The local file is sampled live onto a tiny canvas. A YouTube iframe can't be read
 * (it's cross-origin), so it glows with the video's thumbnail instead.
 * Render it inside a positioned, isolated wrapper: it sits at z -10 and spills past the edges.
 */
export function Ambient({ player, mode, youtubeId, on }: {
  player: React.RefObject<PlayerHandle | null>; mode: "local" | "youtube" | "tracker"; youtubeId: string; on: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!on || mode !== "local") return;
    const ctx = canvas.current?.getContext("2d", { willReadFrequently: false });
    if (!ctx) return;
    let raf = 0, last = 0, first = true;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 66) return; // ~15 samples a second is plenty for a glow
      last = now;
      const v = player.current?.video();
      if (!v || v.readyState < 2) return;
      ctx.globalAlpha = first ? 1 : BLEND;
      first = false;
      try { ctx.drawImage(v, 0, 0, W, H); } catch { /* frame not ready */ }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, mode, player]);

  if (mode === "tracker") return null;
  const glow = "pointer-events-none absolute inset-0 -z-10 size-full scale-x-[1.08] scale-y-[1.18] blur-[60px] saturate-150 transition-opacity duration-700";
  return mode === "local"
    ? <canvas ref={canvas} width={W} height={H} aria-hidden className={`${glow} ${on ? "opacity-60" : "opacity-0"}`} />
    : <img src={`https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`} alt="" aria-hidden className={`${glow} object-cover ${on ? "opacity-45" : "opacity-0"}`} />;
}

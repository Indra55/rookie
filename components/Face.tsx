"use client";
import { photoOf, useCutout } from "@/lib/cutout";
import { useMatch } from "@/lib/useMatch";

/**
 * A player's face, cut out, standing in a disc of the team colour with the head breaking out of the top.
 * The shirt number sits on the disc. No photo: the number on its own, the way it looked before.
 */
export function Face({ id, size = 40, number = true, className = "" }: { id: number; size?: number; number?: boolean; className?: string }) {
  const mx = useMatch();
  const p = mx.player(id);
  const src = useCutout(photoOf(mx, p));
  if (!p) return null;
  const home = p.team === "home";
  const disc = home ? "bg-home text-home-ink" : "bg-away text-away-ink";
  const r = size / 2, tall = Math.round(size * 1.22);
  // the photo shows above the disc, and inside it below its centre line
  const mask = `linear-gradient(#000, #000) top / 100% ${tall - r}px no-repeat, radial-gradient(circle at 50% ${tall - r}px, #000 ${r - 0.5}px, transparent ${r}px)`;
  return (
    <span className={`relative inline-block shrink-0 ${className}`} style={{ width: size, height: tall }} aria-hidden>
      <span className={`absolute bottom-0 left-0 rounded-full ${disc}`} style={{ width: size, height: size }} />
      {src ? (
        <img src={src} alt="" draggable={false} className="absolute bottom-0 left-0 object-cover object-top"
          style={{ width: size, height: tall, WebkitMask: mask, mask }} />
      ) : (
        <span className={`display absolute bottom-0 left-0 grid place-items-center rounded-full font-bold ${disc}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>{p.number || "?"}</span>
      )}
      {number && src && p.number > 0 && (
        <span className="display absolute -bottom-0.5 -right-1 grid min-w-[1.5em] place-items-center rounded-full border border-black bg-chalk px-1 font-bold leading-none text-black tabular"
          style={{ fontSize: Math.max(9, size * 0.26), height: Math.max(14, size * 0.38) }}>{p.number}</span>
      )}
    </span>
  );
}

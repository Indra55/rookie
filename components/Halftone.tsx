import type { CSSProperties, ReactNode } from "react";

/**
 * A real halftone screen. `children` is the picture (white shapes on black, usually blurred);
 * every dot grows with how bright the picture is under it. `tint` colours the dots.
 */
export function HT({ cell = 10, blur = 14, tint, className = "", style, children }: {
  cell?: number; blur?: number; tint?: string; className?: string; style?: CSSProperties; children: ReactNode;
}) {
  return (
    <div className={`ht-wrap ${className}`} style={style}>
      <div className="ht" style={{ ["--cell" as string]: `${cell}px` }}>
        <div className="ht-src" style={{ ["--blur" as string]: `${blur}px` }}>{children}</div>
      </div>
      {tint && <div className="ht-tint" style={{ background: tint }} aria-hidden />}
    </div>
  );
}

/** A soft white spot for building pictures: position and size in % of the box. */
export function Spot({ x, y, size, opacity = 1, className = "" }: { x: number; y: number; size: number; opacity?: number; className?: string }) {
  return <i className={`spot ${className}`} style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, opacity }} />;
}

/** Ten dots that grow left to right; `n` of them lit. */
export function DotMeter({ n, of = 10, className = "" }: { n: number; of?: number; className?: string }) {
  return (
    <div className={`flex items-center gap-[5px] ${className}`} role="img" aria-label={`${n} out of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={`block rounded-full transition-colors duration-500 ${i < n ? "bg-chalk" : "bg-white/15"}`} style={{ width: 4 + i * 1.2, height: 4 + i * 1.2 }} />
      ))}
    </div>
  );
}

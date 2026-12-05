"use client";
import { Children, useRef, useState, type ReactNode } from "react";

/**
 * Below md: a sideways swipe row with the next card peeking in, plus position dots.
 * From md up: whatever grid `className` describes, so desktop layouts stay as they were.
 */
export function SwipeRow({ children, className = "", label }: { children: ReactNode; className?: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const count = Children.count(children);

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const kids = Array.from(el.children) as HTMLElement[];
    const left = el.scrollLeft + el.clientWidth * 0.3;
    let i = 0;
    kids.forEach((k, j) => { if (k.offsetLeft - el.offsetLeft <= left) i = j; });
    // the last card can't snap to the left edge, so count reaching the end as the last card
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) i = kids.length - 1;
    setAt(i);
  };

  const go = (i: number) => {
    const el = ref.current;
    const kid = el?.children[i] as HTMLElement | undefined;
    if (el && kid) el.scrollTo({ left: kid.offsetLeft - el.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft), behavior: "smooth" });
  };

  return (
    <>
      <div
        ref={ref}
        onScroll={onScroll}
        role="region"
        aria-label={label}
        className={`-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto overscroll-x-contain px-5 pb-1 [scrollbar-width:none] *:w-[85%] *:shrink-0 *:snap-start sm:-mx-8 sm:scroll-px-8 sm:px-8 sm:*:w-[60%] md:mx-0 md:grid md:snap-none md:overflow-visible md:px-0 md:pb-0 md:*:w-auto [&::-webkit-scrollbar]:hidden ${className}`}
      >
        {children}
      </div>
      <div className="mt-3 flex justify-center md:hidden">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => go(i)}
            aria-label={`Show card ${i + 1} of ${count}`}
            aria-current={i === at}
            className="grid h-8 place-items-center px-1"
          >
            <span className={`block h-1.5 rounded-full transition-all duration-300 ${i === at ? "w-6 bg-chalk" : "w-1.5 bg-white/25"}`} />
          </button>
        ))}
      </div>
    </>
  );
}

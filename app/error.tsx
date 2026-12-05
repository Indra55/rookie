"use client";
import Link from "next/link";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-black px-5 text-center text-chalk">
      <div className="max-w-md rounded-3xl border hair bg-turf p-8">
        <p className="label text-heat">Match paused</p>
        <h1 className="display mt-2 text-4xl font-black uppercase leading-none">Something went wrong</h1>
        <p className="serif mt-3 text-[16px] leading-snug text-mist">
          Rookie hit an unexpected snag. Try reloading this view, or head back to the home page.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-11 items-center justify-center rounded-full bg-chalk px-5 text-sm font-bold text-black transition hover:bg-white"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-full border hair px-5 text-sm font-semibold text-chalk transition hover:border-white/35"
          >
            Back home
          </Link>
        </div>
      </div>
    </main>
  );
}

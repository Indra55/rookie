import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-black px-5 text-center text-chalk">
      <div className="max-w-md rounded-3xl border hair bg-turf p-8">
        <p className="label text-heat">404 · Offside</p>
        <h1 className="display mt-2 text-4xl font-black uppercase leading-none">Match not found</h1>
        <p className="serif mt-3 text-[16px] leading-snug text-mist">
          That page or indexed match isn&apos;t here anymore. Start with the 2022 World Cup Final or paste a YouTube highlight.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/watch"
            className="inline-flex h-11 items-center justify-center rounded-full bg-chalk px-5 text-sm font-bold text-black transition hover:bg-white"
          >
            Watch the final
          </Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-full border hair px-5 text-sm font-semibold text-chalk transition hover:border-white/35"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}

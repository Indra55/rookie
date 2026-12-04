import { timingSafeEqual } from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listVisitors } from "@/lib/visitors";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visitors", robots: { index: false, follow: false } };

const keyOk = (given: string | undefined) => {
  const want = process.env.ROOKIE_ADMIN_KEY;
  if (!want || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

const device = (ua: string) =>
  /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "—";

/** Private list of everyone who opened the match menu. Open /admin/visitors?key=<ROOKIE_ADMIN_KEY>; anything else is a 404. */
export default async function Visitors({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const { key } = await searchParams;
  if (!keyOk(typeof key === "string" ? key : undefined)) notFound();
  const rows = listVisitors();
  const visits = rows.reduce((n, r) => n + r.visits, 0);

  return (
    <main className="mx-auto max-w-5xl px-5 py-16 sm:px-8">
      <p className="label">Private · not linked anywhere</p>
      <h1 className="display mt-2 text-5xl font-black uppercase leading-none">Who&apos;s been in</h1>
      <p className="label mt-4 tabular">{rows.length} people · {visits} visits · times in IST</p>

      <table className="mt-10 w-full text-left">
        <thead className="label border-b border-white/10">
          <tr><th className="py-3 font-medium">Name</th><th className="font-medium">Visits</th><th className="font-medium">First seen</th><th className="font-medium">Last seen</th><th className="font-medium">Device</th></tr>
        </thead>
        <tbody className="divide-y divide-white/[.07]">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="display py-3 text-xl font-bold">{r.name}</td>
              <td className="tabular text-mist">{r.visits}</td>
              <td className="tabular text-sm text-mist">{when(r.first_seen)}</td>
              <td className="tabular text-sm text-chalk">{when(r.last_seen)}</td>
              <td className="text-sm text-mist" title={r.user_agent}>{device(r.user_agent)}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={5} className="serif py-10 text-mist">Nobody yet.</td></tr>}
        </tbody>
      </table>
    </main>
  );
}

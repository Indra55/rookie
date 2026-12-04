"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { DailyCount, Visitor } from "@/lib/visitors";

const fmtIst = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

const fmtDay = (ymd: string) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
};

function parseOs(ua: string, platform: string): string {
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Mac OS X|macOS/i.test(ua) || /mac/i.test(platform)) return "macOS";
  if (/Windows/i.test(ua) || /win/i.test(platform)) return "Windows";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Linux/i.test(ua) || /linux/i.test(platform)) return "Linux";
  return "Other";
}

function parseBrowser(ua: string): string {
  if (!ua) return "Other";
  if (/Edg\//i.test(ua)) return "Edge";
  if (/OPR\/|Opera/i.test(ua)) return "Opera";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/CriOS|Chrome\//i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua)) return "Safari";
  return "Other";
}

function parseReferrer(ref: string): string {
  if (!ref) return "Direct";
  try {
    const u = new URL(ref);
    const host = u.hostname.replace(/^www\./, "");
    if (host.includes("rookie.hitanshu.xyz") || host === "localhost" || host === "127.0.0.1") return "Direct";
    return host;
  } catch {
    return ref.slice(0, 40);
  }
}

function topCounts(items: string[], limit = 6): [string, number][] {
  const map = new Map<string, number>();
  for (const item of items) {
    const key = item || "Unknown";
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

export function PasscodeGate({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/stats/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: code.trim() }),
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!r.ok || !d.ok) {
        setError(d.error || "Wrong passcode.");
        setCode("");
      } else {
        router.refresh();
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-[85vh] place-items-center px-5 py-16">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-turf p-8 shadow-2xl">
        <p className="label text-heat">Private · Rookie Stats</p>
        <h1 className="display mt-2 text-4xl font-black uppercase leading-none">Enter Passcode</h1>
        <p className="serif mt-3 text-sm text-mist">
          {configured
            ? "Passcode-protected visitor and device analytics."
            : "Set ROOKIE_ADMIN_KEY in .env.local to unlock this page."}
        </p>

        <form onSubmit={submit} className="mt-7 space-y-3">
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            autoComplete="current-password"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            disabled={!configured || busy}
            placeholder="••••"
            className="h-13 w-full rounded-2xl border border-white/10 bg-black/50 px-5 text-center text-2xl tracking-[0.4em] text-chalk outline-none transition focus:border-heat/70"
          />
          <button
            type="submit"
            disabled={!configured || !code.trim() || busy}
            className="h-12 w-full rounded-full bg-chalk text-sm font-bold text-black transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Checking…" : "Unlock stats"}
          </button>
          {error && (
            <p className="text-center text-xs text-heat" role="alert">
              {error}
            </p>
          )}
        </form>
      </div>
    </main>
  );
}

function BreakdownCard({ title, rows, total }: { title: string; rows: [string, number][]; total: number }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-turf p-5">
      <p className="label">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {rows.map(([label, count]) => {
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <li key={label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate text-chalk">{label}</span>
                <span className="tabular text-xs text-mist">
                  {count} <span className="text-dim">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[.06]">
                <div className="h-full rounded-full bg-heat/80" style={{ width: `${Math.max(4, pct)}%` }} />
              </div>
            </li>
          );
        })}
        {rows.length === 0 && <li className="text-sm text-mist">No data yet.</li>}
      </ul>
    </div>
  );
}

export function StatsDashboard({ visitors, daily }: { visitors: Visitor[]; daily: DailyCount[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [locking, setLocking] = useState(false);

  const totalVisits = useMemo(() => visitors.reduce((n, v) => n + v.visits, 0), [visitors]);
  const returningCount = useMemo(() => visitors.filter((v) => v.visits > 1).length, [visitors]);
  const returningPct = visitors.length > 0 ? Math.round((returningCount / visitors.length) * 100) : 0;
  const todayStats = daily[daily.length - 1] ?? { day: "", visits: 0, unique: 0 };
  const maxDaily = Math.max(1, ...daily.map((d) => d.visits));

  const osBreakdown = useMemo(() => topCounts(visitors.map((v) => parseOs(v.user_agent, v.platform))), [visitors]);
  const browserBreakdown = useMemo(() => topCounts(visitors.map((v) => parseBrowser(v.user_agent))), [visitors]);
  const locationBreakdown = useMemo(
    () =>
      topCounts(
        visitors.map((v) => {
          if (v.city && v.country) return `${v.city}, ${v.country}`;
          if (v.country) return v.country;
          if (v.timezone) return v.timezone;
          return "Unknown";
        }),
      ),
    [visitors],
  );
  const referrerBreakdown = useMemo(() => topCounts(visitors.map((v) => parseReferrer(v.referrer))), [visitors]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visitors;
    return visitors.filter((v) =>
      [v.name, v.country, v.city, v.timezone, v.ip, v.referrer, v.user_agent, v.screen, v.platform]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [visitors, query]);

  const lock = async () => {
    setLocking(true);
    await fetch("/api/stats/auth", { method: "DELETE" }).catch(() => {});
    router.refresh();
  };

  return (
    <main className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label text-heat">Private · Rookie Analytics</p>
          <h1 className="display mt-2 text-5xl font-black uppercase leading-none">Visitor Stats</h1>
          <p className="label mt-3 tabular">Times in IST · Auto-saved to SQLite</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.refresh()}
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-chalk transition hover:bg-white/10"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={lock}
            disabled={locking}
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-mist transition hover:border-heat/50 hover:text-heat"
          >
            {locking ? "Locking…" : "Lock"}
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <section className="mt-8 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          { label: "Unique People", value: visitors.length, sub: "By browser ID" },
          { label: "Total Visits", value: totalVisits, sub: "Across all sessions" },
          { label: "Today (IST)", value: todayStats.visits, sub: `${todayStats.unique} unique today` },
          { label: "Returning", value: `${returningPct}%`, sub: `${returningCount} visited 2+ times` },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-white/10 bg-turf p-5">
            <p className="label">{kpi.label}</p>
            <p className="display mt-2 text-4xl font-black tabular text-chalk">{kpi.value}</p>
            <p className="mt-1 text-xs text-mist">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* 14-day visits chart */}
      <section className="mt-6 rounded-2xl border border-white/10 bg-turf p-5">
        <div className="flex items-baseline justify-between">
          <p className="label">Last 14 Days</p>
          <p className="label tabular">{daily.reduce((n, d) => n + d.visits, 0)} visits</p>
        </div>
        <div className="mt-5 grid h-32 grid-cols-14 items-end gap-1.5">
          {daily.map((d) => {
            const h = d.visits > 0 ? Math.max(10, Math.round((d.visits / maxDaily) * 100)) : 3;
            return (
              <div key={d.day} className="group flex h-full flex-col items-center justify-end gap-1.5" title={`${fmtDay(d.day)}: ${d.visits} visits (${d.unique} unique)`}>
                <span className="tabular text-[10px] text-mist opacity-0 transition group-hover:opacity-100">{d.visits}</span>
                <div
                  className={`w-full rounded-t-md transition ${d.visits > 0 ? "bg-heat/85 group-hover:bg-heat" : "bg-white/[.06]"}`}
                  style={{ height: `${h}%` }}
                />
                <span className="text-[10px] text-dim">{d.day.slice(8)}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Breakdowns */}
      <section className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <BreakdownCard title="OS / Device" rows={osBreakdown} total={visitors.length} />
        <BreakdownCard title="Browser" rows={browserBreakdown} total={visitors.length} />
        <BreakdownCard title="Location / TZ" rows={locationBreakdown} total={visitors.length} />
        <BreakdownCard title="Source / Referrer" rows={referrerBreakdown} total={visitors.length} />
      </section>

      {/* Visitor table */}
      <section className="mt-8 rounded-2xl border border-white/10 bg-turf p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="label">
            All Visitors <span className="ml-1 text-chalk tabular">({filtered.length})</span>
          </p>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, city, OS, IP…"
            className="h-9 w-full rounded-full border border-white/10 bg-black/40 px-4 text-sm text-chalk outline-none placeholder:text-mist focus:border-heat/60 sm:w-72"
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead className="label border-b border-white/10">
              <tr>
                <th className="py-3 pr-4 font-medium">Name</th>
                <th className="pr-4 font-medium">Visits</th>
                <th className="pr-4 font-medium">Last Seen</th>
                <th className="pr-4 font-medium">Location &amp; TZ</th>
                <th className="pr-4 font-medium">Device &amp; Specs</th>
                <th className="pr-4 font-medium">Source</th>
                <th className="font-medium">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[.07] text-sm">
              {filtered.map((r) => {
                const os = parseOs(r.user_agent, r.platform);
                const browser = parseBrowser(r.user_agent);
                const loc = [r.city, r.country].filter(Boolean).join(", ");
                const specs = [
                  r.screen,
                  r.cores ? `${r.cores}c` : "",
                  r.memory_gb ? `${r.memory_gb}GB` : "",
                  r.touch ? "touch" : "",
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <tr key={r.id} className="align-top">
                    <td className="py-3.5 pr-4">
                      <p className="display text-xl font-bold leading-none text-chalk">{r.name}</p>
                      <p className="mt-1 text-xs text-dim">First: {fmtIst(r.first_seen)}</p>
                    </td>
                    <td className="py-3.5 pr-4 tabular text-chalk">{r.visits}</td>
                    <td className="py-3.5 pr-4 tabular text-chalk">
                      <p>{fmtIst(r.last_seen)}</p>
                      {r.last_path && <p className="mt-0.5 text-xs text-dim">{r.last_path}</p>}
                    </td>
                    <td className="py-3.5 pr-4">
                      <p className="text-chalk">{loc || "—"}</p>
                      <p className="mt-0.5 text-xs text-mist">
                        {[r.timezone, r.language].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4" title={r.user_agent}>
                      <p className="text-chalk">
                        {os} · {browser}
                      </p>
                      <p className="mt-0.5 text-xs tabular text-mist">{specs || "—"}</p>
                    </td>
                    <td className="py-3.5 pr-4 text-mist" title={r.referrer}>
                      {parseReferrer(r.referrer)}
                    </td>
                    <td className="py-3.5 font-mono text-xs text-mist">{r.ip || "—"}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="serif py-10 text-center text-mist">
                    {visitors.length === 0 ? "Nobody yet." : "No matching visitors."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

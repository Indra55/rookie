import "server-only";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

/**
 * Tiny key-value store. Upstash Redis (Vercel KV) when its env vars are set, otherwise JSON files
 * under .cache/kv so the whole flow works on a laptop. Values are JSON. No TTL unless asked.
 */
export interface Store {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ttlSec?: number }): Promise<void>;
  del(key: string): Promise<void>;
  /** Atomic counter with a TTL set on first increment. */
  incr(key: string, ttlSec: number): Promise<number>;
  /** List unexpired keys starting with `prefix`. */
  keys(prefix: string): Promise<string[]>;
}

const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

class RedisStore implements Store {
  private r = new Redis({ url: url!, token: token! });
  async get<T>(key: string) { return (await this.r.get<T>(key)) ?? null; }
  async set(key: string, value: unknown, opts?: { ttlSec?: number }) {
    if (opts?.ttlSec) await this.r.set(key, value, { ex: opts.ttlSec });
    else await this.r.set(key, value);
  }
  async del(key: string) { await this.r.del(key); }
  async incr(key: string, ttlSec: number) {
    const n = await this.r.incr(key);
    if (n === 1) await this.r.expire(key, ttlSec);
    return n;
  }
  async keys(prefix: string) {
    return (await this.r.keys(`${prefix}*`)) ?? [];
  }
}

/** Development fallback. On a read-only filesystem (a deploy without KV) it degrades to memory. */
class FileStore implements Store {
  private mem = new Map<string, { v: unknown; exp: number | null }>();
  private dir = process.env.VERCEL ? "/tmp/rookie-kv" : join(process.cwd(), ".cache", "kv");
  private path = (key: string) => join(this.dir, createHash("sha1").update(key).digest("hex") + ".json");
  async get<T>(key: string): Promise<T | null> {
    const hit = this.mem.get(key);
    if (hit) return hit.exp && hit.exp < Date.now() ? null : (hit.v as T);
    try {
      const { v, exp } = JSON.parse(await readFile(this.path(key), "utf8"));
      if (exp && exp < Date.now()) return null;
      this.mem.set(key, { v, exp });
      return v as T;
    } catch { return null; }
  }
  async set(key: string, v: unknown, opts?: { ttlSec?: number }) {
    const exp = opts?.ttlSec ? Date.now() + opts.ttlSec * 1000 : null;
    this.mem.set(key, { v, exp });
    try { await mkdir(this.dir, { recursive: true }); await writeFile(this.path(key), JSON.stringify({ key, v, exp })); } catch { /* memory only */ }
  }
  async del(key: string) { this.mem.delete(key); try { await rm(this.path(key)); } catch { /* gone */ } }
  async incr(key: string, ttlSec: number) {
    const cur = (await this.get<number>(key)) ?? 0;
    await this.set(key, cur + 1, cur === 0 ? { ttlSec } : { ttlSec: Math.max(1, Math.round(((this.mem.get(key)?.exp ?? Date.now() + ttlSec * 1000) - Date.now()) / 1000)) });
    return cur + 1;
  }
  async keys(prefix: string): Promise<string[]> {
    const now = Date.now();
    const out = new Set<string>();
    try {
      const files = await readdir(this.dir);
      await Promise.all(
        files.filter((f) => f.endsWith(".json")).map(async (f) => {
          try {
            const raw = JSON.parse(await readFile(join(this.dir, f), "utf8")) as { key?: string; exp?: number | null };
            if (typeof raw.key === "string" && raw.key.startsWith(prefix) && (!raw.exp || raw.exp >= now)) {
              out.add(raw.key);
            }
          } catch { /* skip unreadable */ }
        }),
      );
      return [...out];
    } catch {
      for (const [k, hit] of this.mem) {
        if (k.startsWith(prefix) && (!hit.exp || hit.exp >= now)) out.add(k);
      }
      return [...out];
    }
  }
}

export const hasKv = Boolean(url && token);
export const store: Store = hasKv ? new RedisStore() : new FileStore();

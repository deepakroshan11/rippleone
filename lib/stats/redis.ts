/**
 * Storage for usage statistics: a tiny Redis client.
 * - Live site: Upstash Redis over its REST API (one HTTP request per batch of commands).
 * - Development and tests: an in-memory stand-in, so local testing never writes to the real database.
 */

export type Cmd = Array<string | number>;
export interface StatsBackend {
  kind: 'upstash' | 'memory';
  /** Runs commands in order and returns each result (null for a failed command). */
  run(cmds: Cmd[]): Promise<unknown[]>;
}

export function upstashBackend(url: string, token: string): StatsBackend {
  return {
    kind: 'upstash',
    async run(cmds) {
      if (!cmds.length) return [];
      const res = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(cmds),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`Stats database returned ${res.status}`);
      const out = (await res.json()) as Array<{ result?: unknown; error?: string } | null>;
      return cmds.map((_, i) => (out[i] && !out[i]!.error ? out[i]!.result ?? null : null));
    },
  };
}

/** Supports exactly the commands the stats code uses, with Redis semantics. */
export function memoryBackend(): StatsBackend {
  const lists = new Map<string, string[]>();
  const hashes = new Map<string, Map<string, number>>();
  const sets = new Map<string, Set<string>>();
  const range = (len: number, start: number, stop: number): [number, number] => {
    const s = start < 0 ? Math.max(0, len + start) : start;
    const e = stop < 0 ? len + stop : Math.min(stop, len - 1);
    return [s, e];
  };
  const one = (cmd: Cmd): unknown => {
    const [op, key, ...args] = cmd;
    const k = String(key);
    switch (String(op).toUpperCase()) {
      case 'LPUSH': {
        const list = lists.get(k) ?? [];
        for (const value of args) list.unshift(String(value));
        lists.set(k, list);
        return list.length;
      }
      case 'LTRIM': {
        const list = lists.get(k) ?? [];
        const [s, e] = range(list.length, Number(args[0]), Number(args[1]));
        lists.set(k, list.slice(s, e + 1));
        return 'OK';
      }
      case 'LRANGE': {
        const list = lists.get(k) ?? [];
        const [s, e] = range(list.length, Number(args[0]), Number(args[1]));
        return list.slice(s, e + 1);
      }
      case 'PFADD': {
        const set = sets.get(k) ?? new Set<string>();
        const before = set.size;
        for (const value of args) set.add(String(value));
        sets.set(k, set);
        return set.size > before ? 1 : 0;
      }
      case 'PFCOUNT': {
        const union = new Set<string>();
        for (const name of [key, ...args]) for (const value of sets.get(String(name)) ?? []) union.add(value);
        return union.size;
      }
      case 'HINCRBY': {
        const hash = hashes.get(k) ?? new Map<string, number>();
        const next = (hash.get(String(args[0])) ?? 0) + Number(args[1]);
        hash.set(String(args[0]), next);
        hashes.set(k, hash);
        return next;
      }
      case 'HGETALL':
        return [...(hashes.get(k) ?? new Map<string, number>())].flatMap(([field, value]) => [field, String(value)]);
      case 'EXPIRE':
        return 1;
      default:
        throw new Error(`memoryBackend: unsupported command ${String(op)}`);
    }
  };
  return { kind: 'memory', run: async cmds => cmds.map(one) };
}

const globalStats = globalThis as typeof globalThis & { __rippleStatsMemory?: StatsBackend };

/**
 * Where statistics go. Development always uses memory (kept across hot reloads); the live site uses
 * Upstash when Vercel has connected it (KV_REST_API_* names) or it was set up by hand (UPSTASH_REDIS_REST_*).
 * Returns null on the live site until a database is connected, so nothing is recorded.
 */
export function statsBackend(): StatsBackend | null {
  if (process.env.NODE_ENV !== 'production') return (globalStats.__rippleStatsMemory ??= memoryBackend());
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? upstashBackend(url, token) : null;
}

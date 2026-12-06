// In-memory sliding-window limiter: max N submissions per IP per 10 minutes.
// Phase 1 only: each Vercel instance has its own memory, so the real limit is
// "N per instance". Upgrade to a shared store (e.g. Upstash Redis) later; see README.

const WINDOW_MS = 10 * 60 * 1000;
const MAX_KEYS = 20_000;
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max: number, now = Date.now()): { ok: boolean; retryAfterSec: number } {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= max) {
    hits.set(key, recent);
    return { ok: false, retryAfterSec: Math.ceil((WINDOW_MS - (now - recent[0]!)) / 1000) };
  }
  recent.push(now);
  hits.delete(key); // re-insert to keep Map order = least recently used first
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) {
    const oldest = hits.keys().next().value;
    if (oldest !== undefined) hits.delete(oldest);
  }
  return { ok: true, retryAfterSec: 0 };
}

export function _resetRateLimit() {
  hits.clear();
}

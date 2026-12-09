// Probabilistic feed ordering: restaurants appear with probability tied to how
// recently they joined the site, but the exact order changes on every visit
// (a fresh seed per page load), so the feed feels alive instead of static.

export interface FeedOrderInput {
  id?: string | null;
  created_at?: string | null;
}

// Days until a place's sampling weight halves. 30 keeps recent additions on
// top while older places still surface occasionally.
export const FEED_HALF_LIFE_DAYS = 30;

// Weight for places with a missing/unparseable created_at: treated as old.
const UNKNOWN_AGE_WEIGHT = 0.05;

const DAY_MS = 24 * 60 * 60 * 1000;

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  }
  return h;
}

// Deterministic pseudo-random in [0,1) for a (key, seed) pair. Same pair
// always yields the same value, so the order is stable within a visit and
// only changes when the seed changes (next visit).
function unitRandom(key: string, seed: number): number {
  const x = Math.sin(hashString(key) + seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

export function parseCreatedAtMs(createdAt: string | null | undefined): number {
  if (!createdAt) return NaN;
  // "YYYY-MM-DD HH:MM:SS" -> local time
  return Date.parse(createdAt.replace(' ', 'T'));
}

// Sampling weight: halves every FEED_HALF_LIFE_DAYS days of age.
export function recencyWeight(createdAt: string | null | undefined, nowMs: number): number {
  const t = parseCreatedAtMs(createdAt);
  if (!isFinite(t)) return UNKNOWN_AGE_WEIGHT;
  const ageDays = Math.max(0, (nowMs - t) / DAY_MS);
  return Math.pow(0.5, ageDays / FEED_HALF_LIFE_DAYS);
}

// Efraimidis-Spirakis weighted shuffle: each item's key is u^(1/w) with u a
// deterministic per-item random in (0,1] and w the recency weight. Sorting by
// key gives a random permutation where item i is picked first with
// probability proportional to w_i.
export function recencyWeightedOrder<T extends FeedOrderInput>(
  items: T[],
  seed: number,
  nowMs: number
): T[] {
  return items
    .map((item, i) => {
      const w = recencyWeight(item.created_at, nowMs);
      const u = Math.max(unitRandom(item.id ?? `idx-${i}`, seed), 1e-9);
      return { item, key: Math.pow(u, 1 / w) };
    })
    .sort((a, b) => b.key - a.key)
    .map(({ item }) => item);
}

export interface SeedStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const FEED_SEED_KEY = 'w2e-feed-seed';

// One seed per browser tab: going back from a restaurant page or refreshing
// keeps the same order (and scroll position), while a new tab or a later
// visit gets a fresh mix. Falls back to a fresh seed when storage is blocked.
export function getFeedSeed(storage?: SeedStorage | null): number {
  try {
    const raw = storage?.getItem(FEED_SEED_KEY);
    if (raw && Number.isFinite(Number(raw))) return Number(raw);
  } catch {
    // storage unavailable: use a fresh seed
  }
  const seed = Math.floor(Math.random() * 1e9);
  try {
    storage?.setItem(FEED_SEED_KEY, String(seed));
  } catch {
    // ignore
  }
  return seed;
}

// Stable partition: pinned items first, then the rest, each group keeping its
// order. Used so the cards already on screen from the first feed page stay on
// top when the full list arrives, instead of being pushed down by newcomers.
export function pinFirst<T extends FeedOrderInput>(ordered: T[], pinnedIds: Set<string> | null): T[] {
  if (!pinnedIds || pinnedIds.size === 0) return ordered;
  const pinned: T[] = [];
  const rest: T[] = [];
  for (const item of ordered) {
    (item.id && pinnedIds.has(item.id) ? pinned : rest).push(item);
  }
  return [...pinned, ...rest];
}

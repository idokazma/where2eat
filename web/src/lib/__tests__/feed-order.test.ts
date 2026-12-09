import {
  FEED_HALF_LIFE_DAYS,
  recencyWeight,
  recencyWeightedOrder,
  parseCreatedAtMs,
  pinFirst,
  getFeedSeed,
} from '../feed-order';

const NOW = Date.parse('2026-12-08T12:00:00');
const DAY = 24 * 60 * 60 * 1000;

function daysAgo(n: number): string {
  const d = new Date(NOW - n * DAY);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
}

const item = (id: string, created?: string | null) => ({ id, created_at: created });

describe('parseCreatedAtMs', () => {
  it('parses the API format', () => {
    expect(isFinite(parseCreatedAtMs('2026-12-08 09:30:00'))).toBe(true);
  });
  it('returns NaN for missing or bad values', () => {
    expect(parseCreatedAtMs(null)).toBeNaN();
    expect(parseCreatedAtMs(undefined)).toBeNaN();
    expect(parseCreatedAtMs('not a date')).toBeNaN();
  });
});

describe('recencyWeight', () => {
  it('gives a brand-new place weight 1', () => {
    expect(recencyWeight(daysAgo(0), NOW)).toBeCloseTo(1, 5);
  });
  it('halves the weight every half-life', () => {
    expect(recencyWeight(daysAgo(FEED_HALF_LIFE_DAYS), NOW)).toBeCloseTo(0.5, 2);
    expect(recencyWeight(daysAgo(FEED_HALF_LIFE_DAYS * 2), NOW)).toBeCloseTo(0.25, 2);
  });
  it('treats missing created_at as old', () => {
    expect(recencyWeight(null, NOW)).toBeLessThan(0.1);
  });
  it('never goes above 1 for future dates', () => {
    expect(recencyWeight(daysAgo(-5), NOW)).toBeLessThanOrEqual(1);
  });
});

describe('recencyWeightedOrder', () => {
  const items = [
    item('new', daysAgo(1)),
    item('month', daysAgo(30)),
    item('old', daysAgo(365)),
    item('ancient', daysAgo(730)),
    item('unknown', null),
  ];

  it('returns a permutation of the input', () => {
    const out = recencyWeightedOrder(items, 42, NOW);
    expect(out.map((i) => i.id).sort()).toEqual(items.map((i) => i.id).sort());
  });

  it('is deterministic for the same seed', () => {
    const a = recencyWeightedOrder(items, 7, NOW).map((i) => i.id);
    const b = recencyWeightedOrder(items, 7, NOW).map((i) => i.id);
    expect(a).toEqual(b);
  });

  it('produces a different order for a different seed', () => {
    const orders = new Set(
      Array.from({ length: 10 }, (_, s) =>
        recencyWeightedOrder(items, s + 1, NOW).map((i) => i.id).join(',')
      )
    );
    expect(orders.size).toBeGreaterThan(1);
  });

  it('ranks the newest place first for every seed in a range', () => {
    // new (w=1) vs old (w=0.5^12): the old one winning is ~1/5000 per seed.
    for (let seed = 1; seed <= 20; seed++) {
      const out = recencyWeightedOrder([item('new', daysAgo(0)), item('old', daysAgo(365))], seed, NOW);
      expect(out[0].id).toBe('new');
    }
  });

  it('mostly keeps old places below recent ones across many seeds', () => {
    let oldAboveMonth = 0;
    const seeds = 50;
    for (let seed = 1; seed <= seeds; seed++) {
      const out = recencyWeightedOrder(items, seed, NOW).map((i) => i.id);
      if (out.indexOf('old') < out.indexOf('month')) oldAboveMonth++;
    }
    // old (w=0.5^12) beats month (w=0.5) with probability ~1/2000 per seed.
    expect(oldAboveMonth).toBeLessThan(seeds * 0.1);
  });
});

describe('getFeedSeed', () => {
  const memoryStorage = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => { m.set(k, v); },
    };
  };

  it('keeps the same seed for the tab, so back and refresh keep the order', () => {
    const s = memoryStorage();
    expect(getFeedSeed(s)).toBe(getFeedSeed(s));
  });

  it('gives a new tab (fresh storage) its own seed', () => {
    const seeds = new Set(Array.from({ length: 5 }, () => getFeedSeed(memoryStorage())));
    expect(seeds.size).toBeGreaterThan(1);
  });

  it('still returns a seed when storage throws', () => {
    const broken = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(Number.isFinite(getFeedSeed(broken))).toBe(true);
  });

  it('ignores a stored value that is not a number', () => {
    const s = memoryStorage();
    s.setItem('w2e-feed-seed', 'abc');
    expect(Number.isFinite(getFeedSeed(s))).toBe(true);
  });
});

describe('pinFirst', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));

  it('moves the pinned items to the top, keeping the relative order of both groups', () => {
    const r = pinFirst(items, new Set(['d', 'b']));
    expect(r.map((i) => i.id)).toEqual(['b', 'd', 'a', 'c', 'e']);
  });

  it('returns the order unchanged when nothing is pinned', () => {
    expect(pinFirst(items, null).map((i) => i.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

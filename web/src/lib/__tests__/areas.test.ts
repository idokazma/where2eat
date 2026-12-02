import { buildAreas, isTelAviv, telAvivAreaSlug, MIN_PLACES } from "../areas";
import type { Restaurant } from "@/types/restaurant";

function r(id: string, city: string, lat: number, lng: number): Restaurant {
  return {
    id,
    name_hebrew: id,
    location: { city, lat, lng },
  } as unknown as Restaurant;
}

describe("areas", () => {
  it("treats Tel Aviv spellings and Jaffa as Tel Aviv", () => {
    expect(isTelAviv("תל אביב-יפו")).toBe(true);
    expect(isTelAviv("יפו")).toBe(true);
    expect(isTelAviv("חיפה")).toBe(false);
  });

  it("places by coordinates, not by the sparse neighborhood field", () => {
    expect(telAvivAreaSlug(r("a", "תל אביב", 32.0565, 34.77))).toBe("florentin-levinsky");
    expect(telAvivAreaSlug(r("b", "תל אביב", 32.0489, 34.7575))).toBe("jaffa");
    expect(telAvivAreaSlug(r("c", "תל אביב", 31.5, 34.5))).toBeNull();
  });

  it("hides areas below the minimum and folds them into one tile", () => {
    const list = [
      ...[0, 1, 2].map((i) => r(`f${i}`, "תל אביב", 32.0565 + i * 0.0005, 34.77)),
      r("j1", "יפו", 32.0489, 34.7575),
      r("h1", "חיפה", 32.8, 34.99),
      r("m1", "מצפה רמון", 30.6, 34.8),
      r("m2", "נצרת", 32.7, 35.3),
    ];
    const areas = buildAreas(list);
    const slugs = areas.map((a) => a.slug);
    expect(slugs).toContain("florentin-levinsky");
    expect(slugs).not.toContain("jaffa");
    expect(slugs).not.toContain("city-חיפה");
    const total = areas.reduce((n, a) => n + a.restaurants.length, 0);
    expect(total).toBeLessThanOrEqual(list.length);
    areas.forEach((a) => expect(a.restaurants.length).toBeGreaterThanOrEqual(MIN_PLACES));
  });

  it("gives a big city its own tile", () => {
    const list = [0, 1, 2].map((i) => r(`h${i}`, "חיפה", 32.8 + i * 0.001, 34.99));
    expect(buildAreas(list).map((a) => a.slug)).toEqual(["city-חיפה"]);
  });
});

describe("areas dedupe", () => {
  it("counts a place once even when it has several rows", () => {
    const list = [0, 1, 2].map(() => r("same", "חיפה", 32.8, 34.99));
    expect(buildAreas(list)).toEqual([]);
  });
});

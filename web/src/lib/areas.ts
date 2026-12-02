import type { Restaurant } from "@/types/restaurant";
import { getCoordinates } from "@/types/restaurant";
import { haversineDistance } from "@/lib/geo-utils";

/** An area shown on the "where are you?" screen. */
export interface Area {
  slug: string;
  name: string;
  /** Short line under the name. */
  hint?: string;
  kind: "neighborhood" | "city" | "rest";
  restaurants: Restaurant[];
}

interface Center {
  slug: string;
  name: string;
  hint: string;
  lat: number;
  lng: number;
}

/**
 * A friendly, merged list of Tel Aviv areas. The stored neighborhood field is
 * sparse and inconsistent (נוה/נווה צדק, לב העיר/מרכז העיר), so Tel Aviv places
 * are placed by their coordinates: nearest area center within MAX_KM.
 */
export const TEL_AVIV_AREAS: Center[] = [
  { slug: "florentin-levinsky", name: "פלורנטין ולוינסקי", hint: "שוק לוינסקי, הברים והבורקסים", lat: 32.058, lng: 34.771 },
  { slug: "neve-tzedek", name: "נווה צדק ופארק המסילה", hint: "שבזי, התחנה, אהרון שלוש", lat: 32.0612, lng: 34.7655 },
  { slug: "jaffa", name: "יפו", hint: "העיר העתיקה, חומוס ושוק הפשפשים", lat: 32.049, lng: 34.757 },
  { slug: "carmel-market", name: "שוק הכרמל וכרם התימנים", hint: "שוק הכרמל, בצלאל, נחלת בנימין", lat: 32.0705, lng: 34.77 },
  { slug: "city-center", name: "לב העיר", hint: "רוטשילד, אלנבי, אחד העם", lat: 32.0655, lng: 34.7745 },
  { slug: "old-north", name: "דיזנגוף והצפון הישן", hint: "דיזנגוף, בן גוריון, שלמה המלך", lat: 32.083, lng: 34.7755 },
  { slug: "sea-front", name: "החוף והירקון", hint: "טיילת, הירקון, מלונות", lat: 32.076, lng: 34.767 },
  { slug: "port", name: "הנמל והצפון", hint: "נמל תל אביב, דיזנגוף צפון", lat: 32.0975, lng: 34.775 },
  { slug: "sarona-gabirol", name: "שרונה ואבן גבירול", hint: "שרונה, הקריה, אבן גבירול", lat: 32.0745, lng: 34.785 },
  { slug: "begin-kirya", name: "בגין והדרום-מזרח", hint: "דרך בגין, יגאל אלון, הקריה", lat: 32.073, lng: 34.793 },
  { slug: "ramat-aviv", name: "רמת אביב", hint: "רמת אביב, נוה אביבים", lat: 32.119, lng: 34.7975 },
  { slug: "north-tlv", name: "צפון תל אביב", hint: "צהלה, אפקה, נווה שרת", lat: 32.1215, lng: 34.83 },
];

export const MAX_KM = 1.6;
/** Neighborhoods and cities with fewer places than this stay hidden. */
export const MIN_PLACES = 3;

const TEL_AVIV_NAMES = new Set(["תל אביב", "תל אביב-יפו", "יפו", "תל אביב יפו", "tel aviv", "tel aviv-yafo", "jaffa"]);

/** Spellings of one city that the data uses interchangeably. */
const CITY_ALIASES: Record<string, string> = {
  "פרדס חנה-כרכור": "פרדס חנה",
  "פרדס חנה כרכור": "פרדס חנה",
  "מודיעין מכבים רעות": "מודיעין",
  "מודיעין-מכבים-רעות": "מודיעין",
  "אפולה": "עפולה",
};

export function normalizeCity(city?: string | null): string {
  const clean = (city || "").replace(/[״"]/g, "").replace(/\s+/g, " ").trim();
  return CITY_ALIASES[clean] ?? clean;
}

export function isTelAviv(city?: string | null): boolean {
  return TEL_AVIV_NAMES.has(normalizeCity(city).toLowerCase());
}

/** Friendly Tel Aviv area slug for a restaurant, or null when it is not placed. */
export function telAvivAreaSlug(r: Restaurant): string | null {
  const c = getCoordinates(r.location);
  if (!c) return null;
  let best: { slug: string; km: number } | null = null;
  for (const a of TEL_AVIV_AREAS) {
    const km = haversineDistance(
      { lat: c.latitude, lng: c.longitude },
      { lat: a.lat, lng: a.lng },
    );
    if (!best || km < best.km) best = { slug: a.slug, km };
  }
  return best && best.km <= MAX_KM ? best.slug : null;
}

export const REST_SLUG = "elsewhere";

/**
 * Build the area list: Tel Aviv neighborhoods, one tile per city with at least
 * MIN_PLACES places (biggest first), and a single tile for everything else. Areas below MIN_PLACES are hidden, except
 * that their places fall into the Tel Aviv city tile or "elsewhere".
 */
export function buildAreas(all: Restaurant[]): Area[] {
  // The same place can appear as several rows (one per episode mention).
  const seen = new Set<string>();
  const listed = all.filter((r) => {
    const c = getCoordinates(r.location);
    const key = `${r.name_hebrew}|${c ? c.latitude.toFixed(4) + "," + c.longitude.toFixed(4) : r.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const byArea = new Map<string, Restaurant[]>();
  const push = (slug: string, r: Restaurant) =>
    byArea.set(slug, [...(byArea.get(slug) || []), r]);
  // Cities are kept apart from the Tel Aviv neighbourhood slugs (one of which is "city-center").
  const byCity = new Map<string, Restaurant[]>();
  for (const r of listed) {
    const city = normalizeCity(r.location?.city);
    if (isTelAviv(city)) {
      push(telAvivAreaSlug(r) ?? "tel-aviv-other", r);
    } else if (city) {
      byCity.set(city, [...(byCity.get(city) || []), r]);
    } else {
      push(REST_SLUG, r);
    }
  }
  const areas: Area[] = [];
  const leftovers: Restaurant[] = [];
  for (const c of TEL_AVIV_AREAS) {
    const list = byArea.get(c.slug) || [];
    if (list.length >= MIN_PLACES)
      areas.push({ slug: c.slug, name: c.name, hint: c.hint, kind: "neighborhood", restaurants: list });
    else leftovers.push(...list);
  }
  leftovers.push(...(byArea.get("tel-aviv-other") || []));
  if (leftovers.length >= MIN_PLACES)
    areas.push({ slug: "tel-aviv-other", name: "שאר תל אביב", hint: "מקומות מחוץ לאזורים למעלה", kind: "neighborhood", restaurants: leftovers });
  const rest: Restaurant[] = [...(leftovers.length < MIN_PLACES ? leftovers : [])];
  // Every other city with enough places gets its own tile, biggest first.
  const cities = [...byCity.entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "he"),
  );
  for (const [city, list] of cities) {
    if (list.length >= MIN_PLACES)
      areas.push({ slug: `city-${city}`, name: city, kind: "city", restaurants: list });
    else rest.push(...list);
  }
  rest.push(...(byArea.get(REST_SLUG) || []));
  if (rest.length >= MIN_PLACES)
    areas.push({ slug: REST_SLUG, name: "שאר הארץ", hint: "מחוץ לתל אביב ולערים הגדולות", kind: "rest", restaurants: rest });
  return areas;
}

export function findArea(areas: Area[], slug: string): Area | undefined {
  return areas.find((a) => a.slug === decodeURIComponent(slug));
}

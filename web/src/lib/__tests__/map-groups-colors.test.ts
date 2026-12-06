import { clusterTapAction, cuisineColor, CUISINE_COLORS, MAP_MAX_ZOOM } from "../map-discovery";
import type { Restaurant } from "@/types/restaurant";

const at = (lat: number, lng: number, name = "x") =>
  ({ name_hebrew: name, location: { lat, lng, city: "תל אביב" } }) as unknown as Restaurant;

describe("tapping a group of places on the map", () => {
  it("lists the places when they are at the same spot (zooming would never separate them)", () => {
    // Dizengoff 99: three places in one building, same coordinates.
    const same = [at(32.0779, 34.7742, "דיזנגוף 99"), at(32.0779, 34.7742, "בר אסיאתי"), at(32.0779, 34.7742, "מסעדה איטלקית")];
    expect(clusterTapAction(same, 13, MAP_MAX_ZOOM)).toBe("list");
    // A few metres apart counts as the same spot too.
    expect(clusterTapAction([at(32.0779, 34.7742), at(32.07792, 34.77422)], 15, MAP_MAX_ZOOM)).toBe("list");
  });

  it("zooms in on places that are apart", () => {
    expect(clusterTapAction([at(32.0779, 34.7742), at(32.0815, 34.7807)], 13, MAP_MAX_ZOOM)).toBe("zoom");
  });

  it("lists them at the deepest zoom", () => {
    expect(clusterTapAction([at(32.0779, 34.7742), at(32.0781, 34.7745)], MAP_MAX_ZOOM, MAP_MAX_ZOOM)).toBe("list");
  });

  it("has a real maximum zoom (the vector map has none of its own)", () => {
    expect(MAP_MAX_ZOOM).toBe(19);
  });
});

describe("marker colours by cuisine", () => {
  it("gives the main kinds of food different colours", () => {
    const kinds = ["פיצה", "המבורגר", "יפני", "מאפייה", "דגים", "שף"].map(cuisineColor);
    expect(new Set(kinds).size).toBe(6);
  });

  it("groups related cuisines together", () => {
    expect(cuisineColor("איטלקי")).toBe(cuisineColor("פיצה"));
    expect(cuisineColor("בשרים")).toBe(cuisineColor("המבורגר"));
    expect(cuisineColor("שווארמה")).toBe(cuisineColor("המבורגר"));
    expect(cuisineColor("תאילנדי")).toBe(cuisineColor("יפני"));
    expect(cuisineColor("בית קפה")).toBe(cuisineColor("מאפייה"));
    expect(cuisineColor("ים-תיכוני")).toBe(cuisineColor("ישראלי"));
  });

  it("knows the cuisines the site actually has, so few places stay grey", () => {
    for (const c of ["בוכרי", "תימני", "עיראקי", "מרוקאי", "טורקי", "בלקני", "ערבי"]) expect(cuisineColor(c)).toBe(cuisineColor("ישראלי"));
    for (const c of ["שוארמה", "אוכל רחוב", "סנדוויצ'ים", "שניצל", "עוף ורוטיסרי", "דיינר אמריקאי", "מקסיקני"]) expect(cuisineColor(c)).toBe(cuisineColor("המבורגר"));
    for (const c of ["בר יין", "ביסטרו", "צרפתי", "גסטרופאב", "מעדנייה", "בר קוקטיילים"]) expect(cuisineColor(c)).toBe(CUISINE_COLORS.bar);
    expect(new Set(Object.values(CUISINE_COLORS)).size).toBe(Object.keys(CUISINE_COLORS).length);
  });

  it("uses a neutral colour for anything else or nothing", () => {
    expect(cuisineColor("משהו אחר")).toBe(CUISINE_COLORS.other);
    expect(cuisineColor("מגוון")).toBe(CUISINE_COLORS.other);
    expect(cuisineColor(null)).toBe(CUISINE_COLORS.other);
  });
});

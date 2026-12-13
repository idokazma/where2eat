import fs from "fs";
import path from "path";
import { MAP_START, STICKER_COLORS, clusterRadius, stickerColors } from "../map-discovery";
import type { Restaurant } from "@/types/restaurant";

const style = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/map/poster-style.json"), "utf8"));

describe("poster map", () => {
  it("opens at the same view as before (central Tel Aviv, zoom 13), so the city fits on a phone", () => {
    expect(MAP_START).toEqual({ center: [32.0853, 34.7818], zoom: 13 });
  });

  it("keeps neighbourhood names in the background: modest size, faint, gone when zoomed in", () => {
    const layer = style.layers.find((l: { id: string }) => l.id === "neighborhood-labels");
    const size = layer.layout["text-size"] as unknown[];
    // ["interpolate", ["linear"], ["zoom"], z1, s1, z2, s2, ...]
    const sizes = size.slice(3).filter((_, i) => i % 2 === 1) as number[];
    expect(Math.max(...sizes)).toBeLessThanOrEqual(30);
    expect(layer.paint["text-opacity"]).toBeLessThanOrEqual(0.3);
    expect(layer.maxzoom).toBeLessThanOrEqual(16);
  });

  it("never groups by less than a marker's width, so zoomed-in markers do not pile up", () => {
    // Markers are 34 px (groups 40 px): two places closer than that would be drawn on top
    // of each other and be hard to tap (seen at zoom 15 with a 12 px radius).
    for (const zoom of [13, 14, 15, 16, 18]) expect(clusterRadius(zoom)).toBeGreaterThanOrEqual(36);
  });

  it("merges fewer pins the closer the map is zoomed", () => {
    const radii = [11, 12, 13, 14, 15, 18].map(clusterRadius);
    for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeLessThanOrEqual(radii[i - 1]);
    expect(clusterRadius(13)).toBeLessThan(48);
  });

  it("gives the most common sources distinct colours, most common first", () => {
    const r = (source: string) => ({ episode_info: { channel_name: source } }) as unknown as Restaurant;
    const colors = stickerColors([r("א"), r("א"), r("א"), r("ב"), r("ב"), r("ג")]);
    expect(colors["א"]).toBe(STICKER_COLORS[0]);
    expect(new Set([colors["א"], colors["ב"], colors["ג"]]).size).toBe(3);
  });
});

#!/usr/bin/env python3
"""Regenerates public/map/poster-style.json: a deliberately minimal poster
style (water, land, parks, a few roads, soft neighborhood type). Everything
else from OpenMapTiles is left out on purpose."""
import json, pathlib
p = pathlib.Path(__file__).resolve().parent.parent / "public/map/poster-style.json"
old = json.loads(p.read_text())
LAND, WATER, PARK = "#fbf2df", "#a9d6ea", "#cfe6b4"
ROAD, ROAD_EDGE = "#ffffff", "#eedfbb"
MAIN, MAIN_EDGE = "#ffd27d", "#f2b659"
INK = "#a98238"
src = lambda sl, flt=None, **kw: dict(source="openmaptiles", **{"source-layer": sl}, **({"filter": flt} if flt else {}), **kw)
HE = ["coalesce", ["get", "name:he"], ["get", "name"]]
w = lambda *stops: ["interpolate", ["exponential", 1.4], ["zoom"], *stops]
line = lambda id, flt, color, width, minzoom=0, op=1, extra=None: dict(
    id=id, type="line", **src("transportation", flt, minzoom=minzoom),
    layout={"line-cap": "round", "line-join": "round"},
    paint={"line-color": color, "line-width": width, "line-opacity": op, **(extra or {})})
cls = lambda *c: ["match", ["get", "class"], list(c), True, False]
nobridge = ["match", ["get", "brunnel"], ["tunnel"], False, True]
layers = [
  dict(id="background", type="background", paint={"background-color": LAND}),
  dict(id="sand", type="fill", **src("landcover", ["==", ["get", "class"], "sand"], minzoom=8), paint={"fill-color": "#f6e7c4"}),
  dict(id="grass", type="fill", **src("landcover", cls("grass", "wood"), minzoom=8), paint={"fill-color": PARK, "fill-opacity": 0.55}),
  dict(id="park", type="fill", **src("park", ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], True, False]), paint={"fill-color": PARK}),
  dict(id="water", type="fill", **src("water", ["!=", ["get", "brunnel"], "tunnel"]), paint={"fill-color": WATER}),
  dict(id="water-waves", type="fill", **src("water", ["!=", ["get", "brunnel"], "tunnel"], minzoom=9), paint={"fill-pattern": "poster-wave", "fill-opacity": 0.55}),
  dict(id="waterway", type="line", **src("waterway", ["==", ["get", "class"], "river"], minzoom=8), paint={"line-color": WATER, "line-width": w(8, 1, 16, 10)}),
  dict(id="coast", type="line", **src("water", ["!=", ["get", "brunnel"], "tunnel"], minzoom=8), paint={"line-color": "#7fb7d4", "line-width": 1.6, "line-opacity": 0.85}),
  # minor streets: pale, thin, only when zoomed in
  line("road_minor_edge", ["all", nobridge, cls("minor", "service")], ROAD_EDGE, w(14, 0, 15, 2.6, 20, 14), 14, 0.55),
  line("road_minor", ["all", nobridge, cls("minor", "service")], ROAD, w(14, 0, 15, 1.8, 20, 11), 14),
  line("road_secondary_edge", ["all", nobridge, cls("secondary", "tertiary")], ROAD_EDGE, w(11, 0, 13, 3, 20, 20), 11),
  line("road_secondary", ["all", nobridge, cls("secondary", "tertiary")], ROAD, w(11, 0.4, 13, 2.2, 20, 17), 11),
  # main roads: thick, warm
  line("road_main_edge", ["all", nobridge, cls("motorway", "trunk")], MAIN_EDGE, w(6, 0.5, 12, 4, 16, 11, 20, 24), 6),
  line("road_main", ["all", nobridge, cls("motorway", "trunk")], MAIN, w(6, 0.2, 12, 2.6, 16, 8, 20, 20), 6),
  line("road_primary_edge", ["all", nobridge, cls("primary")], ROAD_EDGE, w(12, 0, 14, 4, 20, 22), 12),
  line("road_primary", ["all", nobridge, cls("primary")], ROAD, w(12, 0.5, 14, 3, 20, 18), 12),
  line("bridge_main_edge", ["all", ["==", ["get", "brunnel"], "bridge"], cls("motorway", "trunk")], MAIN_EDGE, w(6, 0.5, 12, 4, 16, 11, 20, 24), 6),
  line("bridge_main", ["all", ["==", ["get", "brunnel"], "bridge"], cls("motorway", "trunk")], MAIN, w(6, 0.2, 12, 2.6, 16, 8, 20, 20), 6),
  # labels: very few
  dict(id="park-label", type="symbol", **src("park", ["match", ["geometry-type"], ["Point", "MultiPoint"], True, False], minzoom=13),
       layout={"text-field": HE, "text-font": ["Noto Sans Regular"], "text-size": 12, "text-max-width": 6},
       paint={"text-color": "#6f9a58", "text-halo-color": PARK, "text-halo-width": 1}),
  dict(id="water-label", type="symbol", **src("water_name", None, minzoom=8),
       layout={"text-field": HE, "text-font": ["Noto Sans Italic"], "text-size": 13, "text-letter-spacing": 0.2},
       paint={"text-color": "#5a9cc0"}),
  dict(id="road-label-main", type="symbol", **src("transportation_name", cls("motorway", "trunk", "primary"), minzoom=13),
       layout={"text-field": HE, "text-font": ["Noto Sans Regular"], "text-size": 11, "symbol-placement": "line"},
       paint={"text-color": "#b07a24", "text-halo-color": MAIN, "text-halo-width": 1.2}),
  dict(id="city-label", type="symbol", **src("place", ["==", ["get", "class"], "city"], minzoom=5, maxzoom=11),
       layout={"text-field": HE, "text-font": ["Noto Sans Bold"], "text-size": w(5, 12, 10, 22)},
       paint={"text-color": INK, "text-opacity": 0.55}),
  # Background type: modest and faint so markers stay readable; gone when zoomed in to streets.
  dict(id="neighborhood-labels", type="symbol", source="neighborhoods", minzoom=10, maxzoom=16,
       layout={"text-field": ["get", "name"], "text-font": ["Noto Sans Bold"],
               "text-size": ["interpolate", ["linear"], ["zoom"], 10, 13, 12, 18, 14, 24, 16, 30],
               "text-letter-spacing": 0.04, "text-max-width": 7, "text-padding": 6, "symbol-sort-key": ["get", "rank"]},
       paint={"text-color": INK, "text-opacity": 0.26}),
]
for i, f in enumerate(old["sources"]["neighborhoods"]["data"]["features"]):
    f["properties"]["rank"] = i
style = dict(version=8, sources={"openmaptiles": old["sources"]["openmaptiles"], "neighborhoods": old["sources"]["neighborhoods"]},
             glyphs=old["glyphs"], layers=layers,
             metadata={"concept": "F poster map", "base": "openmaptiles (minimal poster restyle)", "labels": "name:he first"})
p.write_text(json.dumps(style, ensure_ascii=False, separators=(",", ":")))
print(len(layers), "layers", p.stat().st_size, "bytes")

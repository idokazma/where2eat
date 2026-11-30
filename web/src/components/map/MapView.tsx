"use client";

import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Restaurant } from "@/types/restaurant";
import { getCoordinates } from "@/types/restaurant";
import { UserLocationMarker } from "./UserLocationMarker";
import {
  groupMapPoints,
  mapId,
  restaurantSources,
} from "@/lib/map-discovery";
import { haversineDistance, type GeoCoords } from "@/lib/geo-utils";

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const POSTER_ATTRIBUTION = `${OSM_ATTRIBUTION} &copy; <a href="https://openmaptiles.org">OpenMapTiles</a> &middot; <a href="https://openfreemap.org">OpenFreeMap</a>`;

function RasterBaseLayer() {
  return (
    <TileLayer
      attribution={OSM_ATTRIBUTION}
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      maxZoom={19}
    />
  );
}

function webglSupported(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Poster-style vector base map (concept F): MapLibre GL rendered through the
 * Leaflet bridge, with our own Hebrew-first style JSON. Falls back to the
 * plain raster OSM layer when WebGL or the style/tiles fail to load.
 */
function PosterBaseLayer() {
  const map = useMap();
  const [failed, setFailed] = useState(() => !webglSupported());
  // react-leaflet applies MapContainer className only at mount, so the
  // "poster-vector" marker class is toggled on the container element itself.

  useEffect(() => {
    let cancelled = false;
    let glLayer: { removeFrom: (m: L.Map) => void; getMaplibreMap: () => { once: (e: string, f: () => void) => void } } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (failed) return; // no WebGL: raster fallback is already rendered

    (async () => {
      try {
        // Turbopack/Webpack can't resolve MapLibre's bundled worker URL;
        // serve the worker as a static asset instead.
        const { setWorkerUrl } = await import("maplibre-gl");
        await setWorkerUrl("/map/maplibre-gl-worker.mjs");
        const { maplibreGL } = await import(
          "@maplibre/maplibre-gl-leaflet"
        );
        if (cancelled) return;
        const layer = maplibreGL({
          style: "/map/poster-style.json",
          attributionControl: {
            compact: true,
            customAttribution: POSTER_ATTRIBUTION,
          },
        });
        layer.addTo(map);
        glLayer = layer as never;
        const mlMap = layer.getMaplibreMap() as { loaded: () => boolean };
        // Poll instead of events: the style can finish loading before any
        // listener attaches, and "load" waits on every source.
        const started = Date.now();
        const poll = () => {
          if (cancelled) return;
          let isLoaded = false;
          try {
            isLoaded = mlMap.loaded();
          } catch {
            return; // layer torn down; nothing to do
          }
          if (isLoaded) {
            map.getContainer().classList.add("poster-vector");
            return;
          }
          if (Date.now() - started > 15000) {
            // Vector style never finished loading: drop to raster tiles.
            try {
              map.removeLayer(layer as never);
            } catch {
              /* already gone */
            }
            setFailed(true);
            return;
          }
          timer = setTimeout(poll, 500);
        };
        poll();
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (glLayer) {
        try {
          glLayer.removeFrom(map);
        } catch {
          /* map may already be gone */
        }
      }
    };
  }, [map, failed]);

  return failed ? <RasterBaseLayer /> : null;
}

export type MapRestaurant = Restaurant;

interface MapViewProps {
  restaurants: Restaurant[];
  favoriteIds?: Set<string>;
  userCoords?: GeoCoords | null;
  userAccuracy?: number | null;
  selectedRestaurantId?: string | null;
  onMarkerClick?: (id: string) => void;
  onDismiss?: () => void;
  onClusterSelect?: (restaurants: Restaurant[]) => void;
  locationLoading?: boolean;
  onLocateMe?: () => void;
}

function DiscoveryLayers({
  restaurants,
  favoriteIds,
  userCoords,
  userAccuracy,
  selectedRestaurantId,
  onMarkerClick,
  onDismiss,
  onClusterSelect,
}: MapViewProps) {
  const [, setRevision] = useState(0);
  const locatedAt = useRef<GeoCoords | null>(null);
  const map = useMapEvents({
    zoomend: () => setRevision((n) => n + 1),
    moveend: () => setRevision((n) => n + 1),
    click: () => onDismiss?.(),
  });
  // Recompute screen-space groups after map movement, not on every pointer move.
  const groups = groupMapPoints(
    restaurants,
    (lat, lng) => map.project([lat, lng], map.getZoom()),
    selectedRestaurantId,
  );

  useEffect(() => {
    if (!userCoords || locatedAt.current === userCoords) return;
    locatedAt.current = userCoords;
    const nearest = restaurants
      .map((r) => getCoordinates(r.location))
      .filter((c): c is { latitude: number; longitude: number } => c !== null)
      .sort(
        (a, b) =>
          haversineDistance(userCoords, { lat: a.latitude, lng: a.longitude }) -
          haversineDistance(userCoords, { lat: b.latitude, lng: b.longitude }),
      )
      .slice(0, 10);
    if (!nearest.length) {
      map.flyTo([userCoords.lat, userCoords.lng], 14);
      return;
    }
    map.fitBounds(
      L.latLngBounds([
        [userCoords.lat, userCoords.lng],
        ...nearest.map((c) => [c.latitude, c.longitude] as [number, number]),
      ]),
      { paddingTopLeft: [55, 120], paddingBottomRight: [55, 180], maxZoom: 16 },
    );
  }, [userCoords, restaurants, map]);

  useEffect(() => {
    const r = restaurants.find((r) => mapId(r) === selectedRestaurantId);
    const c = r && getCoordinates(r.location);
    if (!c) return;
    // Keep the pin in the exposed area above the preview card.
    const point = map.project([c.latitude, c.longitude], map.getZoom());
    map.panTo(map.unproject(point.add([0, 100]), map.getZoom()), {
      animate: true,
    });
  }, [selectedRestaurantId, restaurants, map]);

  return (
    <>
      {userCoords && (
        <UserLocationMarker coords={userCoords} accuracy={userAccuracy} />
      )}
      {groups.map((group) => {
        const restaurant = group.items[0];
        const id = mapId(restaurant);
        const cluster = group.items.length > 1;
        const selected = id === selectedRestaurantId;
        const saved =
          favoriteIds?.has(
            restaurant.id ||
              restaurant.google_places?.place_id ||
              restaurant.name_hebrew,
          ) ||
          favoriteIds?.has(
            restaurant.google_places?.place_id || restaurant.name_hebrew,
          );
        const size = cluster ? 42 : 30;
        const recommender = restaurantSources(restaurant)[0]?.trim();
        const letter = recommender ? [...recommender][0] : "";
        const icon = L.divIcon({
          html: `<span class="discovery-dot discovery-sticker ${cluster ? "discovery-cluster" : ""} ${selected ? "discovery-selected" : ""} ${saved && !cluster ? "discovery-saved" : ""}">${cluster ? group.items.length : letter}</span>`,
          className: "discovery-marker",
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        return (
          <Marker
            key={group.items.map(mapId).join("|")}
            position={[group.lat, group.lng]}
            icon={icon}
            title={
              cluster
                ? `${group.items.length} מסעדות, לחצו להתקרבות`
                : restaurant.name_hebrew
            }
            alt={
              cluster ? `${group.items.length} מסעדות` : restaurant.name_hebrew
            }
            zIndexOffset={selected ? 1000 : 0}
            eventHandlers={{
              click: () => {
                if (!cluster) {
                  onMarkerClick?.(id);
                  return;
                }
                if (map.getZoom() >= map.getMaxZoom()) {
                  onClusterSelect?.(group.items);
                  return;
                }
                map.fitBounds(
                  L.latLngBounds(
                    group.items.map((r) => {
                      const c = getCoordinates(r.location)!;
                      return [c.latitude, c.longitude] as [number, number];
                    }),
                  ),
                  {
                    paddingTopLeft: [55, 110],
                    paddingBottomRight: [55, 110],
                    maxZoom: Math.min(map.getZoom() + 3, map.getMaxZoom()),
                  },
                );
              },
            }}
          >
            {!cluster && (selected || map.getZoom() >= 16) && (
              <Tooltip
                permanent
                direction="bottom"
                className="discovery-label"
                offset={[0, 14]}
              >
                {restaurant.name_hebrew}
              </Tooltip>
            )}
          </Marker>
        );
      })}
    </>
  );
}

function ZoomControls({ onLocateMe, locationLoading }: MapViewProps) {
  const map = useMap();
  return (
    <div className="discovery-map-controls">
      <button
        aria-label="המיקום שלי"
        disabled={locationLoading}
        onClick={onLocateMe}
      >
        {locationLoading ? "…" : "◎"}
      </button>
      <div>
        <button aria-label="התקרבות" onClick={() => map.zoomIn()}>
          +
        </button>
        <button aria-label="התרחקות" onClick={() => map.zoomOut()}>
          −
        </button>
      </div>
    </div>
  );
}

export default function MapView(props: MapViewProps) {
  return (
    <MapContainer
      center={[32.0853, 34.7818]}
      zoom={13}
      className="w-full h-full discovery-map"
      zoomControl={false}
      scrollWheelZoom
    >
      {/* Poster-style vector tiles (concept F); raster OSM layer is the fallback. */}
      <PosterBaseLayer />
      <DiscoveryLayers {...props} />
      <ZoomControls {...props} />
    </MapContainer>
  );
}

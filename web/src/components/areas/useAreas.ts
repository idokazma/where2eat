"use client";

import { useEffect, useMemo, useState } from "react";
import { endpoints } from "@/lib/config";
import { isListed } from "@/lib/restaurant-visibility";
import { buildAreas, type Area } from "@/lib/areas";
import type { Restaurant } from "@/types/restaurant";

/** Loads the same listed restaurants as the home page and groups them into areas. */
export function useAreas(): { areas: Area[]; loading: boolean; error: boolean } {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(
      endpoints.restaurants.search({
        page: "1",
        limit: "500",
        sort_by: "published_at",
        sort_direction: "desc",
      }),
      { signal: controller.signal },
    )
      .then((res) => {
        if (!res.ok) throw new Error("fetch failed");
        return res.json();
      })
      .then((data) => {
        setRestaurants(data.restaurants || []);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(true);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);
  const areas = useMemo(
    () => buildAreas(restaurants.filter(isListed)),
    [restaurants],
  );
  return { areas, loading, error };
}

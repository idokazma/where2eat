"use client";

/* eslint-disable @next/next/no-img-element -- Stored direct URLs only, no image optimizer or paid photo proxy. */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronRight, Loader2, Star } from "lucide-react";
import { PageLayout } from "@/components/layout";
import { useAreas } from "@/components/areas/useAreas";
import { findArea } from "@/lib/areas";
import { getMapPreviewImage } from "@/lib/map-discovery";

export default function AreaPage() {
  const params = useParams<{ slug: string }>();
  const { areas, loading } = useAreas();
  const [cuisine, setCuisine] = useState("");
  const area = findArea(areas, params.slug);
  const cuisines = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of area?.restaurants || []) {
      if (r.cuisine_type) counts.set(r.cuisine_type, (counts.get(r.cuisine_type) || 0) + 1);
    }
    return [...counts.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([c]) => c);
  }, [area]);
  const shown = (area?.restaurants || []).filter(
    (r) => !cuisine || r.cuisine_type === cuisine,
  );
  return (
    <PageLayout title={area?.name || "איפה אתה?"} showHeader showBottomNav showSettings={false}>
      <div dir="rtl" className="px-4 py-4">
        <Link href="/areas" className="mb-3 inline-flex items-center gap-1 text-sm font-bold">
          <ChevronRight className="h-4 w-4" />
          כל האזורים
        </Link>
        {loading && (
          <div className="flex items-center justify-center gap-2 py-16">
            <Loader2 className="animate-spin" />
          </div>
        )}
        {!loading && !area && <p className="py-16 text-center">האזור לא נמצא.</p>}
        {area && (
          <>
            <h1 className="text-xl font-bold">{area.name}</h1>
            {area.hint && (
              <p className="text-sm text-[var(--color-ink-muted)]">{area.hint}</p>
            )}
            <p className="mt-1 text-sm">{shown.length} מקומות</p>
            {cuisines.length > 0 && (
              <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
                {["", ...cuisines].map((c) => (
                  <button
                    key={c || "all"}
                    type="button"
                    onClick={() => setCuisine(c)}
                    className={`shrink-0 rounded-full border-2 border-[var(--color-ink)] px-3 py-1 text-sm font-bold ${
                      cuisine === c ? "bg-[var(--color-ink)] text-white" : "bg-white"
                    }`}
                  >
                    {c || "הכול"}
                  </button>
                ))}
              </div>
            )}
            <ul className="mt-4 space-y-3">
              {shown.map((r) => {
                const photo = getMapPreviewImage(r);
                const navId = String(r.google_places?.place_id || r.id);
                const rating = r.rating?.google_rating;
                return (
                  <li key={r.id}>
                    <Link
                      href={`/restaurant/${encodeURIComponent(navId)}`}
                      className="flex items-center gap-3 rounded-2xl border-2 border-[var(--color-ink)] bg-white p-2"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[var(--color-surface)]">
                        {photo && (
                          <img src={photo} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold">{r.name_hebrew}</div>
                        <div className="truncate text-xs text-[var(--color-ink-muted)]">
                          {r.cuisine_type}
                        </div>
                        {r.episode_info?.channel_name && (
                          <div className="mt-1 text-xs">{r.episode_info.channel_name}</div>
                        )}
                      </div>
                      {rating ? (
                        <div className="flex shrink-0 items-center gap-0.5 text-xs font-bold">
                          <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                          {rating.toFixed(1)}
                        </div>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </PageLayout>
  );
}

"use client";

/* eslint-disable @next/next/no-img-element -- Stored direct URLs only, no image optimizer or paid photo proxy. */

import Link from "next/link";
import { ChevronLeft, Loader2 } from "lucide-react";
import { PageLayout } from "@/components/layout";
import { useAreas } from "@/components/areas/useAreas";
import { getMapPreviewImage } from "@/lib/map-discovery";
import type { Area } from "@/lib/areas";

function AreaTile({ area }: { area: Area }) {
  const photo = area.restaurants.map(getMapPreviewImage).find(Boolean) || null;
  return (
    <Link
      href={`/areas/${encodeURIComponent(area.slug)}`}
      className="relative block overflow-hidden rounded-2xl border-2 border-[var(--color-ink)] bg-[var(--color-surface)] aspect-[4/5] text-right"
    >
      {photo && (
        <img
          src={photo}
          alt=""
          loading="lazy"
          onError={(e) => { e.currentTarget.style.display = "none"; }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3 text-white">
        <div className="text-base font-bold leading-tight">{area.name}</div>
        {area.hint && (
          <div className="mt-0.5 text-[11px] leading-snug opacity-85">{area.hint}</div>
        )}
        <div className="mt-1.5 inline-block rounded-full bg-white px-2 py-0.5 text-xs font-bold text-black">
          {area.restaurants.length} מקומות
        </div>
      </div>
    </Link>
  );
}

export default function AreasPage() {
  const { areas, loading, error } = useAreas();
  const neighborhoods = areas.filter((a) => a.kind === "neighborhood");
  const others = areas.filter((a) => a.kind !== "neighborhood");
  return (
    <PageLayout title="איפה אתה?" showHeader showBottomNav showSettings={false}>
      <div dir="rtl" className="px-4 py-4">
        <p className="mb-4 text-sm text-[var(--color-ink-muted)]">
          בחרו שכונה או עיר ותראו מה אכלו שם.
        </p>
        {loading && (
          <div className="flex items-center justify-center gap-2 py-16 text-[var(--color-ink-muted)]">
            <Loader2 className="animate-spin" />
            <span>טוען אזורים…</span>
          </div>
        )}
        {error && (
          <p className="py-16 text-center">שגיאה בטעינת האזורים. נסו לרענן את העמוד.</p>
        )}
        {!loading && !error && (
          <>
            {neighborhoods.length > 0 && (
              <>
                <h2 className="mb-2 text-sm font-bold">תל אביב לפי שכונות</h2>
                <div className="grid grid-cols-2 gap-3">
                  {neighborhoods.map((a) => (
                    <AreaTile key={a.slug} area={a} />
                  ))}
                </div>
              </>
            )}
            {others.length > 0 && (
              <>
                <h2 className="mb-2 mt-6 text-sm font-bold">ערים נוספות</h2>
                <div className="grid grid-cols-2 gap-3">
                  {others.map((a) => (
                    <AreaTile key={a.slug} area={a} />
                  ))}
                </div>
              </>
            )}
            <Link
              href="/map"
              className="mt-6 flex items-center justify-between rounded-xl border-2 border-[var(--color-ink)] p-3 text-sm font-bold"
            >
              <span>מעדיפים מפה? פתחו את המפה</span>
              <ChevronLeft className="h-4 w-4" />
            </Link>
          </>
        )}
      </div>
    </PageLayout>
  );
}

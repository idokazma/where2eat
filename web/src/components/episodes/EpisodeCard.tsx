'use client';

import Image from 'next/image';
import Link from 'next/link';
import { UtensilsCrossed, MessageCircle, ChevronLeft, Newspaper } from 'lucide-react';
import { isArticleId } from '@/lib/source';
import type { EpisodeSummary } from '@/types/restaurant';

/** One episode (or article) in the episodes list. */
export function EpisodeCard({ episode }: { episode: EpisodeSummary }) {
  const date = episode.published_at
    ? new Date(episode.published_at).toLocaleDateString('he-IL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <Link href={`/episode/${episode.video_id}`}>
      <div className="pop-card relative overflow-hidden hover:-translate-y-0.5 transition-transform">
        {/* Thumbnail */}
        <div className="relative aspect-video bg-[var(--color-ink-faint)]">
          {!episode.thumbnail_url && isArticleId(episode.video_id) && (
            // An article with no stored place photo: say what it is instead of a blank box.
            <div
              data-testid="article-cover-placeholder"
              className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--color-accent-subtle)] text-[var(--color-ink)]"
            >
              <Newspaper className="w-8 h-8" aria-hidden="true" />
              <span className="text-xs font-black">כתבה · {episode.channel_name}</span>
            </div>
          )}
          {episode.thumbnail_url && (
            <Image
              src={episode.thumbnail_url}
              alt={episode.title || 'Episode thumbnail'}
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 50vw"
            />
          )}
          {/* Mention count overlay */}
          <div className="absolute bottom-2 right-2 flex gap-1.5">
            {episode.tasted_count > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-full bg-[var(--color-accent-subtle)] text-[var(--color-ink)] border-2 border-[var(--color-ink)]">
                <UtensilsCrossed className="w-3 h-3" />
                {episode.tasted_count}
              </span>
            )}
            {episode.mentioned_count > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-full bg-[var(--color-accent)] text-[var(--color-on-accent)] border-2 border-[var(--color-ink)]">
                <MessageCircle className="w-3 h-3" />
                {episode.mentioned_count}
              </span>
            )}
          </div>
        </div>

        {/* Info */}
        <div className="p-3">
          <h3 className="font-black text-[var(--color-ink)] line-clamp-2 text-sm leading-snug mb-1">
            {episode.title || 'פרק ללא כותרת'}
          </h3>
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--color-ink-muted)]">
              {episode.channel_name}
            </span>
            {date && (
              <span className="text-xs text-[var(--color-ink-muted)]">
                {date}
              </span>
            )}
          </div>
          {/* Summary counts */}
          <div className="mt-2 flex items-center gap-3 text-xs text-[var(--color-ink-muted)]">
            <span>{episode.add_to_page_count} מסעדות</span>
            {episode.reference_only_count > 0 && (
              <span>· {episode.reference_only_count} אזכורים</span>
            )}
          </div>
        </div>

        {/* Arrow */}
        <div className="absolute top-1/2 left-2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
          <ChevronLeft className="w-5 h-5 text-[var(--color-ink-muted)]" />
        </div>
      </div>
    </Link>
  );
}

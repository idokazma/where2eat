'use client';

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageLayout } from '@/components/layout';
import { fetchEpisodes } from '@/lib/api/episodes';
import type { EpisodeSummary } from '@/types/restaurant';
import { EpisodeCard } from '@/components/episodes/EpisodeCard';

export default function EpisodesPage() {
  const [episodes, setEpisodes] = useState<EpisodeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchEpisodes(200)
      .then((data) => {
        setEpisodes(data.episodes);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  return (
    <PageLayout title="פרקים" showHeader showBottomNav>
      <div className="px-4 py-4">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <RefreshCw className="w-8 h-8 animate-spin text-[var(--color-accent)]" />
          </div>
        ) : error ? (
          <div className="text-center py-20">
            <p className="text-[var(--color-ink-muted)]">שגיאה בטעינת הפרקים</p>
            <p className="text-sm text-[var(--color-ink-faint)] mt-1">{error}</p>
          </div>
        ) : episodes.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-[var(--color-ink-muted)]">אין פרקים עדיין</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-[var(--color-ink-muted)] mb-4">
              {episodes.length} פרקים
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {episodes.map((episode, index) => (
                <div
                  key={episode.video_id}
                  className="animate-fade-up"
                  style={{ animationDelay: `${index * 50}ms`, opacity: 0 }}
                >
                  <EpisodeCard episode={episode} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </PageLayout>
  );
}

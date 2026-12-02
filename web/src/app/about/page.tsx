'use client';

import { listedCount } from '@/lib/restaurant-visibility';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronRight, Youtube, Sparkles, MapPin } from 'lucide-react';
import { PageLayout } from '@/components/layout';
import { endpoints } from '@/lib/config';

// Public contact address. The section stays hidden until this is set in the
// deployment environment, so no address is ever hard-coded or guessed.
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || '';

export default function AboutPage() {
  const [restaurantCount, setRestaurantCount] = useState<number | null>(null);
  const [episodeCount, setEpisodeCount] = useState<number | null>(null);

  useEffect(() => {
    fetch(endpoints.restaurants.list())
      .then(res => res.json())
      .then(data => {
        const restaurants = data.restaurants || [];
        setRestaurantCount(listedCount(restaurants));
        const episodes = new Set(
          restaurants.map((r: { episode_info?: { video_id?: string } }) => r.episode_info?.video_id).filter(Boolean)
        );
        setEpisodeCount(episodes.size);
      })
      .catch(() => {
        // Show 0 on error rather than stuck loading state
        setRestaurantCount(0);
        setEpisodeCount(0);
      });
  }, []);

  const formatStat = (count: number | null) => {
    if (count === null) return '...';
    return count.toLocaleString();
  };

  return (
    <PageLayout showHeader showBottomNav showSettings={false}>
      {/* Back button */}
      <div className="px-4 py-3 border-b border-[var(--color-border)]">
        <Link
          href="/more"
          className="flex items-center gap-2 text-[var(--color-accent)]"
        >
          <ChevronRight className="w-5 h-5" />
          <span>חזרה</span>
        </Link>
      </div>

      <div className="px-4 py-6">
        <h1 className="text-2xl font-bold text-[var(--color-ink)] mb-6">אודות Where2Eat</h1>

        <div className="space-y-6">
          {/* Intro */}
          <p className="text-[var(--color-ink)] leading-relaxed">
            Where2Eat הוא מנוע גילוי מסעדות המבוסס על המלצות מפודקאסטים ותוכניות אוכל ישראליות.
          </p>

          {/* How it works */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--color-ink)]">איך זה עובד?</h2>

            <div className="space-y-4">
              <div className="flex gap-4">
                <div className="w-10 h-10 rounded-full bg-[var(--color-accent)]/10 flex items-center justify-center flex-shrink-0">
                  <Youtube className="w-5 h-5 text-[var(--color-accent)]" />
                </div>
                <div>
                  <h3 className="font-medium text-[var(--color-ink)]">אוספים תוכן</h3>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    אנחנו מאזינים לפודקאסטים ותוכניות אוכל פופולריות בעברית
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="w-10 h-10 rounded-full bg-[var(--color-gold)]/10 flex items-center justify-center flex-shrink-0">
                  <Sparkles className="w-5 h-5 text-[var(--color-gold)]" />
                </div>
                <div>
                  <h3 className="font-medium text-[var(--color-ink)]">מנתחים עם AI</h3>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    בינה מלאכותית מחלצת המלצות למסעדות מתוך התוכן
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="w-10 h-10 rounded-full bg-[var(--color-positive)]/10 flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5 text-[var(--color-positive)]" />
                </div>
                <div>
                  <h3 className="font-medium text-[var(--color-ink)]">מציגים לכם</h3>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    המסעדות מוצגות עם כל המידע הרלוונטי - מיקום, דירוג, ופרטי קשר
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 p-4 bg-[var(--color-surface)] rounded-xl">
            <div className="text-center">
              <p className="text-2xl font-bold text-[var(--color-accent)]">{formatStat(restaurantCount)}</p>
              <p className="text-sm text-[var(--color-ink-muted)]">מסעדות</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-[var(--color-gold)]">{formatStat(episodeCount)}</p>
              <p className="text-sm text-[var(--color-ink-muted)]">פרקים</p>
            </div>
          </div>

          {/* Origin story */}
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--color-ink)]">הסיפור שלנו</h2>
            <p className="text-[var(--color-ink)] leading-relaxed">
              הפרויקט מבוסס על הפודקאסט{' '}
              <span className="font-bold">״מדברים מהבטן״</span>
              , פודקאסט אוכל ישראלי פופולרי שמביא המלצות אותנטיות למסעדות מכל רחבי הארץ.
            </p>
            <p className="text-[var(--color-ink)] leading-relaxed">
              בנוסף לפודקאסט, האתר מלקט המלצות מיוצרי תוכן אוכל נוספים, למשל גיל הראל.
              זהו פרויקט עצמאי, ואין לו שיוך רשמי לפודקאסט או ליוצרים שמופיעים בו.
            </p>
            <p className="text-[var(--color-ink)] leading-relaxed">
              בגלגול הקודם שלו, הפרויקט נקרא{' '}
              <span className="font-bold">״מדברים מהbotן״</span>
              {' '}(או{' '}
              <span className="font-bold">״מדברים מהבוטן״</span>
              ) — שם שמשלב את שם הפודקאסט המקורי עם הבוט שמאחורי הקלעים, שמאזין, מנתח ומחלץ את ההמלצות באופן אוטומטי.
            </p>
          </div>

          {/* Contact */}
          {CONTACT_EMAIL && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--color-ink)]">צור קשר</h2>
              <p className="text-[var(--color-ink)] leading-relaxed">
                מצאתם טעות, יש מסעדה שחסרה או שיש לכם המלצה? נשמח לשמוע.
              </p>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="inline-block font-bold text-[var(--color-accent)] underline"
                dir="ltr"
              >
                {CONTACT_EMAIL}
              </a>
            </div>
          )}

          {/* Version */}
          <div className="pt-6 border-t border-[var(--color-border)] text-center">
            <p className="text-sm text-[var(--color-ink-muted)]">
              Where2Eat
            </p>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}

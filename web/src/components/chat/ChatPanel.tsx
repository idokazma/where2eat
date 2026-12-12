'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MapPin, Send } from 'lucide-react';
import { useLocationFilter } from '@/contexts/location-filter-context';
import { NearMeToggle } from '@/components/filters/NearMeToggle';
import {
  areaFromLocation,
  ChatError,
  historyForApi,
  sendChat,
  type ChatCard,
  type ChatTurn,
} from '@/lib/chat';

const SUGGESTIONS = [
  'מה חדש באזור שלי?',
  'איפה אוכלים חומוס טוב?',
  'מה נטעם החודש בתל אביב?',
  'מקומות חדשים בחיפה?',
];

interface Message extends ChatTurn {
  restaurants?: ChatCard[];
}

function distanceLabel(km: number): string {
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} ק״מ`;
}

function PlaceCard({ card }: { card: ChatCard }) {
  const where = [card.neighborhood, card.city].filter(Boolean).join(', ');
  return (
    <Link
      href={card.url}
      className="flex items-center gap-3 p-2 rounded-xl bg-[var(--color-surface-elevated)] border-2 border-[var(--color-ink)] text-[var(--color-ink)]"
    >
      {card.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.image_url} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" loading="lazy" />
      ) : (
        <div className="w-12 h-12 rounded-lg bg-[var(--color-accent)] flex-shrink-0" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <div className="font-bold truncate">{card.name}</div>
        <div className="text-xs text-[var(--color-ink-muted)] truncate">
          {[card.cuisine, where].filter(Boolean).join(' · ')}
          {card.closing ? ' · נסגר בקרוב' : ''}
        </div>
      </div>
      {typeof card.distance_km === 'number' && (
        <span className="text-xs font-medium whitespace-nowrap">{distanceLabel(card.distance_km)}</span>
      )}
    </Link>
  );
}

export function ChatPanel() {
  const location = useLocationFilter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const area = areaFromLocation(location);
  const areaLabel =
    location.mode === 'nearby' && location.userCoords
      ? 'המיקום שלך'
      : location.mode === 'manual' && location.city
        ? [location.city, location.neighborhood].filter(Boolean).join(' · ')
        : null;

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages, waiting]);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || waiting) return;
    const next: Message[] = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setInput('');
    setError(null);
    setWaiting(true);
    try {
      const turns = historyForApi(next.map(({ role, content }) => ({ role, content })));
      const answer = await sendChat(turns, area);
      setMessages([...next, { role: 'assistant', content: answer.reply, restaurants: answer.restaurants }]);
    } catch (e) {
      setError(e instanceof ChatError ? e.message : "הצ'אט לא זמין כרגע. נסו שוב בעוד כמה דקות.");
    } finally {
      setWaiting(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    ask(input);
  };

  return (
    <div className="flex flex-col gap-3 px-4 pb-4" dir="rtl">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1 text-[var(--color-ink-muted)] min-w-0">
          <MapPin className="w-4 h-4 flex-shrink-0" aria-hidden />
          <span className="truncate">{areaLabel ? `האזור שלך: ${areaLabel}` : 'לא נבחר אזור'}</span>
        </span>
        <NearMeToggle
          isActive={location.mode === 'nearby'}
          onActivate={location.setNearbyMode}
          onDeactivate={location.clearLocation}
        />
      </div>

      <div role="log" aria-live="polite" aria-label="שיחה" className="flex flex-col gap-3 min-h-[40vh]">
        {messages.length === 0 && (
          <div className="flex flex-col gap-3 py-4">
            <p className="text-[var(--color-ink)]">
              שאלו על מסעדות מהפודקאסטים והערוצים באתר: מה חדש באזור, איפה לאכול מנה מסוימת, או מה אמרו על מקום.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => ask(s)}
                  className="px-3 py-1.5 rounded-full border-2 border-[var(--color-ink)] bg-[var(--color-surface-elevated)] text-sm text-[var(--color-ink)]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex flex-col gap-2 ${m.role === 'user' ? 'items-start' : 'items-end'}`}>
            <div
              className={`max-w-[85%] px-3 py-2 rounded-2xl border-2 border-[var(--color-ink)] whitespace-pre-line ${
                m.role === 'user'
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                  : 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
              }`}
            >
              {m.content}
            </div>
            {m.restaurants && m.restaurants.length > 0 && (
              <div className="flex flex-col gap-2 w-full">
                {m.restaurants.map((card) => (
                  <PlaceCard key={card.id} card={card} />
                ))}
              </div>
            )}
          </div>
        ))}

        {waiting && <div className="self-end text-sm text-[var(--color-ink-muted)]">חושב…</div>}
        {error && (
          <div role="alert" className="text-sm text-[var(--color-negative)]">
            {error}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={onSubmit} className="flex items-center gap-2 sticky bottom-20">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          placeholder="מה בא לכם לאכול?"
          aria-label="שאלה לצ'אט"
          className="flex-1 h-11 px-3 rounded-full border-2 border-[var(--color-ink)] bg-[var(--color-surface-elevated)] text-[var(--color-ink)]"
        />
        <button
          type="submit"
          aria-label="שליחה"
          disabled={waiting || !input.trim()}
          className="w-11 h-11 flex items-center justify-center rounded-full border-2 border-[var(--color-ink)] bg-[var(--color-accent)] text-[var(--color-on-accent)] disabled:opacity-50"
        >
          <Send className="w-4 h-4 -scale-x-100" aria-hidden />
        </button>
      </form>
      <p className="text-xs text-[var(--color-ink-muted)]">
        התשובות נכתבות אוטומטית מתוך המידע באתר ועלולות לטעות. השיחה לא נשמרת.
      </p>
    </div>
  );
}

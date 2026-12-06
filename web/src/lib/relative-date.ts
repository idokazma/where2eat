const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight of the local calendar day of `d`. */
function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * How long ago an episode came out, in Hebrew, up to one calendar month
 * ("היום", "אתמול", "לפני 3 ימים", "לפני שבועיים", "לפני חודש"). Older than that,
 * the date itself. Days are calendar days in the viewer's time zone.
 */
export function episodeDateLabel(dateStr: string | null | undefined, now: Date = new Date()): string | null {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;

  const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  if (startOfDay(date) < monthAgo.getTime()) {
    return date.toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  const days = Math.max(0, Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS));
  if (days === 0) return 'היום';
  if (days === 1) return 'אתמול';
  if (days === 2) return 'לפני יומיים';
  if (days < 7) return `לפני ${days} ימים`;
  if (days < 14) return 'לפני שבוע';
  if (days < 21) return 'לפני שבועיים';
  if (days < 28) return 'לפני 3 שבועות';
  return 'לפני חודש';
}

import { episodeDateLabel } from '../relative-date';

// Local noon, so day boundaries are clear in any time zone the tests run in.
const now = new Date(2026, 11, 6, 12, 0, 0);
const daysAgo = (n: number, hour = 12) => new Date(2026, 11, 6 - n, hour, 0, 0).toISOString();

describe('episodeDateLabel', () => {
  it.each([
    [0, 'היום'],
    [1, 'אתמול'],
    [2, 'לפני יומיים'],
    [3, 'לפני 3 ימים'],
    [6, 'לפני 6 ימים'],
    [7, 'לפני שבוע'],
    [13, 'לפני שבוע'],
    [14, 'לפני שבועיים'],
    [21, 'לפני 3 שבועות'],
    [28, 'לפני חודש'],
    [30, 'לפני חודש'],
  ])('%i days ago reads "%s"', (n, label) => {
    expect(episodeDateLabel(daysAgo(n), now)).toBe(label);
  });

  it('counts calendar days, not 24-hour blocks', () => {
    // Late last night is "yesterday", even if less than 24 hours ago.
    expect(episodeDateLabel(daysAgo(1, 23), now)).toBe('אתמול');
    expect(episodeDateLabel(daysAgo(0, 1), now)).toBe('היום');
  });

  it('shows the date once it is more than a month old', () => {
    const old = new Date(2026, 10, 5, 12).toISOString(); // a month and a day before
    expect(episodeDateLabel(old, now)).toBe(new Date(old).toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric' }));
    expect(episodeDateLabel(new Date(2026, 10, 6, 12).toISOString(), now)).toBe('לפני חודש');
  });

  it('treats a date slightly in the future (time zones) as today', () => {
    expect(episodeDateLabel(new Date(2026, 11, 6, 20).toISOString(), now)).toBe('היום');
  });

  it('returns null for a missing or broken date', () => {
    expect(episodeDateLabel(undefined, now)).toBeNull();
    expect(episodeDateLabel('not a date', now)).toBeNull();
  });
});

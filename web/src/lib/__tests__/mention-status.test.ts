import { isMentionClosed } from '../mention-status';

describe('isMentionClosed', () => {
  it('is closed when the linked restaurant is marked closed', () => {
    expect(isMentionClosed({ is_closing: 1 })).toBe(true);
    expect(isMentionClosed({ is_closing: true })).toBe(true);
  });
  it('is closed for a closed status in Hebrew or English', () => {
    for (const status of ['נסגר', 'סגור', 'closed']) expect(isMentionClosed({ status })).toBe(true);
  });
  it('is open otherwise', () => {
    for (const m of [{}, { is_closing: 0 }, { status: 'open' }, { status: 'פתוח' }, { status: 'closing_soon' }, { status: null }]) {
      expect(isMentionClosed(m)).toBe(false);
    }
  });
});

const CLOSED_STATUSES = new Set(['נסגר', 'סגור', 'closed']);

/** A mention is closed when its restaurant is marked closed (is_closing) or its status says so. */
export function isMentionClosed(m: { is_closing?: boolean | number | null; status?: string | null }): boolean {
  return !!m.is_closing || CLOSED_STATUSES.has((m.status || '').trim());
}

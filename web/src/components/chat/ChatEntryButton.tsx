'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { fetchChatEnabled } from '@/lib/chat';

/** Floating link to the chat. Shown only when the API says the chat is on. */
export function ChatEntryButton() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchChatEnabled().then((on) => {
      if (!cancelled) setEnabled(on);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!enabled) return null;
  return (
    <Link
      href="/chat"
      className="fixed bottom-24 left-4 z-40 flex items-center gap-2 h-11 px-4 rounded-full border-2 border-[var(--color-ink)] bg-[var(--color-accent)] text-[var(--color-on-accent)] font-medium shadow-[3px_3px_0_var(--color-ink)]"
    >
      <MessageCircle className="w-5 h-5" aria-hidden />
      <span>שאלו את where2eat</span>
    </Link>
  );
}

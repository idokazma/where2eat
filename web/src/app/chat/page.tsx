'use client';

import { useEffect, useState } from 'react';
import { PageLayout } from '@/components/layout';
import { ChatPanel } from '@/components/chat';
import { fetchChatEnabled } from '@/lib/chat';

export default function ChatPage() {
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchChatEnabled().then((on) => {
      if (!cancelled) setEnabled(on);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <PageLayout title="שאלו את where2eat" showHeader showBottomNav>
      {enabled === null && <p className="px-4 py-8 text-[var(--color-ink-muted)]">טוען…</p>}
      {enabled === false && (
        <p className="px-4 py-8 text-[var(--color-ink)]">הצ&apos;אט עוד לא פתוח. בינתיים אפשר לחפש בדף הבית.</p>
      )}
      {enabled && <ChatPanel />}
    </PageLayout>
  );
}

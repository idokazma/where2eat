'use client';

import Link from 'next/link';
import { Settings, Info, ChevronLeft, MapPin } from 'lucide-react';
import { PageLayout } from '@/components/layout';

const menuItems = [
  { icon: MapPin, label: 'איפה אתה? לפי שכונות', href: '/areas' },
  { icon: Info, label: 'מקורות מידע', href: '/data-sources' },
  {
    icon: Settings,
    label: 'הגדרות',
    href: '/settings',
  },
  {
    icon: Info,
    label: 'אודות',
    href: '/about',
  },
];

export default function MorePage() {
  return (
    <PageLayout title="עוד" showHeader showBottomNav showSettings={false}>
      <div className="py-4">
        <nav className="space-y-1 px-4">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between p-4 rounded-lg hover:bg-[var(--color-surface)] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-5 h-5 text-[var(--color-ink-muted)]" />
                  <span className="text-[var(--color-ink)]">{item.label}</span>
                </div>
                <ChevronLeft className="w-4 h-4 text-[var(--color-ink-subtle)]" />
              </Link>
            );
          })}
        </nav>

        {/* Version */}
        <div className="mt-8 text-center">
          <p className="text-xs text-[var(--color-ink-subtle)]">
            Where2Eat
          </p>
        </div>
      </div>
    </PageLayout>
  );
}

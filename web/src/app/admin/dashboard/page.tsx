import Link from 'next/link';
import { TrafficLink } from '@/components/admin/dashboard/traffic-link';

const tile = 'flex flex-col gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-6';

export default function DashboardPage() {
  return (
    <section dir="rtl" lang="he" className="mx-auto max-w-5xl space-y-7 text-[var(--color-ink)]">
      <header className="rounded-2xl bg-[var(--color-accent)] p-6 text-[var(--color-on-accent)] sm:p-8">
        <p className="text-sm font-bold text-[var(--color-on-accent)]!">Where2Eat Admin</p>
        <h1 className="mt-2 text-3xl font-black text-[var(--color-on-accent)]! sm:text-4xl">מרכז הניהול</h1>
        <p className="mt-2 text-[var(--color-on-accent)]!">ניהול כרטיסי המסעדות ובדיקת פעילות הגולשים באתר.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <article className={tile}>
          <h2 className="text-xl font-black">מסעדות</h2>
          <p className="flex-1">חיפוש מסעדה, עריכת פרטי הכרטיס ושמירת שינויים באתר.</p>
          <Link href="/admin/dashboard/restaurants" className="w-fit rounded-xl bg-[var(--color-accent)] px-4 py-2 font-bold text-[var(--color-on-accent)]">פתיחת רשימת המסעדות</Link>
        </article>
        <article className={tile}>
          <h2 className="text-xl font-black">תנועת גולשים</h2>
          <p className="flex-1">מבקרים, צפיות, דפים מובילים ומקורות תנועה. נפתח בלשונית חדשה בחשבון Vercel.</p>
          <TrafficLink />
        </article>
        <article className={tile}>
          <h2 className="text-xl font-black">פיד האתר</h2>
          <p>תצוגת הכרטיסים בפיד, כולל כרטיסים שמוסתרים מהגולשים.</p>
          <Link href="/admin/dashboard/feed" className="w-fit font-bold underline">פתיחת הפיד לניהול</Link>
        </article>
      </div>
    </section>
  );
}

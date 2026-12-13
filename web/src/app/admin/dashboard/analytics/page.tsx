import { TrafficLink } from '@/components/admin/dashboard/traffic-link';

export default function AnalyticsPage() {
  return (
    <section dir="rtl" lang="he" className="mx-auto max-w-5xl space-y-6 text-[var(--color-ink)]">
      <h1 className="text-3xl font-black">תנועת גולשים</h1>
      <div className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-white p-6">
        <p>ב־Vercel Analytics אפשר לראות מבקרים, צפיות, דפים מובילים, מקורות תנועה ומדינות לפי תקופה.</p>
        <p>הנתונים לא מוצגים כאן. הקישור נפתח בלשונית חדשה, וצריך להתחבר לחשבון Vercel של הפרויקט.</p>
        <TrafficLink />
      </div>
    </section>
  );
}

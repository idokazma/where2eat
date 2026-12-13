'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { restaurantsApi } from '@/lib/admin/api';

const path = '/admin/dashboard/restaurants';

export default function RestaurantsPage() {
  const [page, setPage] = useState(1);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const results = useQuery({
    queryKey: ['restaurants', page, search],
    queryFn: () => restaurantsApi.list({ page, limit: 25, sort: '-published_at', search }),
  });
  const data = results.data;
  const updateSearch = (value: string) => { setSearch(value.trim()); setPage(1); };

  return (
    <section dir="rtl" lang="he" className="mx-auto max-w-5xl space-y-6 text-[var(--color-ink)]">
      <header>
        <h1 className="text-3xl font-black">מסעדות</h1>
        <p className="mt-2 text-[var(--color-ink-muted)]">מצאו מסעדה באתר ופתחו את הכרטיס שלה לעריכה.</p>
      </header>
      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-4" onSubmit={(e) => { e.preventDefault(); updateSearch(input); }}>
        <label className="min-w-52 flex-1 font-bold">חיפוש מסעדה
          <input className="mt-2 block w-full rounded-xl border border-[var(--color-border)] px-3 py-2 font-normal" value={input} onChange={(e) => setInput(e.target.value)} placeholder="שם, עיר, כתובת או סוג מטבח" />
        </label>
        <button className="rounded-xl bg-[var(--color-accent)] px-5 py-2.5 font-bold text-[var(--color-on-accent)]">חיפוש</button>
        {search && <button type="button" className="px-3 py-2.5 underline" onClick={() => { setInput(''); updateSearch(''); }}>ניקוי</button>}
      </form>
      {results.isPending && <p role="status">טוען מסעדות…</p>}
      {results.isError && <p role="alert">לא הצלחנו לטעון את הרשימה. <button className="underline" onClick={() => void results.refetch()}>ניסיון חוזר</button></p>}
      {data && (
        <div className="rounded-2xl border border-[var(--color-border)] bg-white">
          <p className="border-b border-[var(--color-border)] p-4 text-sm font-bold" role="status">{data.pagination.total} תוצאות{search && <> עבור <bdi>{search}</bdi></>}</p>
          {data.restaurants.length === 0 && <p className="p-5">לא נמצאו מסעדות. נסו שם או עיר אחרים.</p>}
          <ul className="divide-y divide-[var(--color-border)]">
            {data.restaurants.map((r) => r.id && (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-bold"><bdi>{r.name_hebrew}</bdi></p>
                  <p className="text-sm text-[var(--color-ink-muted)]">{[r.location?.city, r.cuisine_type, r.is_hidden ? 'מוסתרת מהאתר' : null].filter(Boolean).join(' · ')}</p>
                </div>
                <Link className="rounded-full border border-current px-4 py-1.5 text-sm font-bold hover:bg-[var(--color-accent-subtle)]" href={`${path}/${encodeURIComponent(r.id)}/edit`} aria-label={`עריכה: ${r.name_hebrew}`}>עריכה</Link>
              </li>
            ))}
          </ul>
          {data.pagination.totalPages > 1 && <nav aria-label="דפי תוצאות" className="flex items-center justify-between p-4 text-sm">
            <button disabled={page === 1} className="underline disabled:opacity-40" onClick={() => setPage(page - 1)}>הקודם</button>
            <span>{page} מתוך {data.pagination.totalPages}</span>
            <button disabled={page === data.pagination.totalPages} className="underline disabled:opacity-40" onClick={() => setPage(page + 1)}>הבא</button>
          </nav>}
        </div>
      )}
    </section>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { restaurantsApi } from '@/lib/admin/api';
import { useAuth } from '@/lib/admin/auth-context';
import type { Restaurant } from '@/types/admin/restaurant';

const listPath = '/admin/dashboard/restaurants';
const fieldClass = 'mt-2 block w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 font-normal';
const fields = [
  ['name_hebrew', 'שם בעברית'], ['name_english', 'שם באנגלית'],
  ['cuisine_type', 'סוג מטבח'], ['city', 'עיר'], ['neighborhood', 'שכונה'], ['address', 'כתובת'],
  ['contact_website', 'אתר המסעדה'], ['instagram_url', 'קישור לאינסטגרם'], ['contact_phone', 'טלפון'],
] as const;

function formValues(r: Restaurant) {
  return {
    name_hebrew: r.name_hebrew ?? '', name_english: r.name_english ?? '',
    cuisine_type: r.cuisine_type ?? '', city: r.location?.city ?? '', neighborhood: r.location?.neighborhood ?? '',
    address: r.location?.address ?? '', contact_website: r.contact_info?.website ?? '',
    instagram_url: r.instagram_url ?? '', contact_phone: r.contact_info?.phone ?? '', host_comments: r.host_comments ?? '',
  };
}

function Editor({ id, restaurant }: { id: string; restaurant: Restaurant }) {
  const { user } = useAuth();
  const canEdit = !!user && user.role !== 'viewer';
  const client = useQueryClient();
  const [draft, setDraft] = useState(() => formValues(restaurant));
  const [saved, setSaved] = useState(() => formValues(restaurant));
  const [closed, setClosed] = useState(() => !!restaurant.is_closing);
  const [savedClosed, setSavedClosed] = useState(() => !!restaurant.is_closing);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const changed = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value.trim() !== saved[key as keyof typeof saved].trim()).map(([key, value]) => [key, value.trim()]));
  const closedChanged = closed !== savedClosed;
  const dirty = Object.keys(changed).length > 0 || closedChanged;
  const save = useMutation({
    mutationFn: async (patch: Record<string, string | boolean>) => {
      const result = await restaurantsApi.patch(id, patch);
      if (!result.success) throw new Error('Save was not confirmed');
      return patch;
    },
    onSuccess: (patch) => {
      const { is_closing: savedClosing, ...text } = patch;
      const values = { ...saved, ...(text as Record<string, string>) };
      setSaved(values);
      setDraft(values);
      if (typeof savedClosing === 'boolean') { setSavedClosed(savedClosing); setClosed(savedClosing); }
      void client.invalidateQueries({ queryKey: ['admin-restaurant', id] });
      void client.invalidateQueries({ queryKey: ['restaurants'] });
      setMessage('השינויים נשמרו');
    },
    onError: () => setError('השמירה לא אושרה. נסו שוב. השינויים שהקלדתם נשארו בטופס.'),
  });
  const set = (key: keyof typeof draft, value: string) => {
    setDraft((d) => ({ ...d, [key]: value })); setMessage(''); setError('');
  };
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      if (!canEdit || !dirty || save.isPending) return;
      if (!draft.name_hebrew.trim()) { setError('צריך להזין שם בעברית.'); return; }
      for (const key of ['contact_website', 'instagram_url'] as const) {
        if (!changed[key]) continue;
        try {
          if (new URL(changed[key]).protocol !== 'https:') throw new Error('insecure link');
        } catch {
          setError(key === 'instagram_url' ? 'קישור לאינסטגרם צריך להיות כתובת מלאה שמתחילה ב־https://.' : 'קישור לאתר צריך להיות כתובת מלאה שמתחילה ב־https://.');
          return;
        }
      }
      setMessage(''); setError('');
      save.mutate(closedChanged ? { ...changed, is_closing: closed } : changed);
    }} className="space-y-5">
      <fieldset disabled={!canEdit || save.isPending} className="grid gap-4 rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:grid-cols-2">
        <legend className="rounded-full bg-[var(--color-accent-subtle)] px-3 py-1 text-sm font-bold">פרטי הכרטיס</legend>
        {fields.map(([key, label]) => <label key={key} className="font-bold">{label}
          <input value={draft[key]} onChange={(e) => set(key, e.target.value)} required={key === 'name_hebrew'} dir="auto" className={fieldClass} />
        </label>)}
        <label className="flex items-center gap-2 font-bold sm:col-span-2">
          <input type="checkbox" checked={closed} onChange={(e) => { setClosed(e.target.checked); setMessage(''); setError(''); }} className="size-5" />
          נסגר לצמיתות (מוצג בכרטיס באתר)
        </label>
        <label className="font-bold sm:col-span-2">תיאור הביקורת בכרטיס
          <textarea rows={4} value={draft.host_comments} onChange={(e) => set('host_comments', e.target.value)} className={fieldClass} />
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        {canEdit && <button disabled={!dirty || save.isPending} className="rounded-xl bg-[var(--color-accent)] px-5 py-2.5 font-bold text-[var(--color-on-accent)] disabled:opacity-55">{save.isPending ? 'שומר…' : 'שמירת שינויים'}</button>}
        {canEdit && dirty && <button type="button" disabled={save.isPending} className="underline" onClick={() => { setDraft(saved); setClosed(savedClosed); setError(''); }}>ביטול שינויים</button>}
        {!canEdit && <p>לחשבון הזה יש הרשאת צפייה בלבד.</p>}
        {message && <p role="status" className="font-bold text-green-800">{message}</p>}
        {error && <p role="alert" className="font-bold text-red-800">{error}</p>}
      </div>
    </form>
  );
}

function ImageInfo({ restaurant }: { restaurant: Restaurant }) {
  const image = restaurant.image_url;
  return (
    <details className="rounded-2xl border border-[var(--color-border)] bg-white p-4">
      <summary className="cursor-pointer font-bold">תמונה וקרדיט</summary>
      <p className="mt-3 text-sm">זו התמונה שהוגדרה לכרטיס. הפיד עשוי לתת עדיפות לתמונה אחרת שכבר נשמרה באתר.</p>
      {image?.startsWith('https://') ? (
        <a href={image} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-bold underline">פתיחת התמונה השמורה</a>
      ) : <p className="mt-2">לא הוגדרה כתובת HTTPS לתמונה.</p>}
      {restaurant.image_credit && <p className="mt-2 text-sm">קרדיט: {restaurant.image_credit}</p>}
      <p className="mt-2 text-sm text-[var(--color-ink-muted)]">החלפת תמונה אינה זמינה במסך הזה.</p>
    </details>
  );
}

export default function EditRestaurantPage() {
  const { id } = useParams<{ id: string }>();
  const result = useQuery({ queryKey: ['admin-restaurant', id], queryFn: () => restaurantsApi.get(id), enabled: id !== 'new' });
  return (
    <section dir="rtl" lang="he" className="mx-auto max-w-4xl space-y-6 text-[var(--color-ink)]">
      <Link href={listPath} className="text-sm font-bold underline">חזרה לרשימת המסעדות</Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-black">{result.data ? <>עריכת כרטיס: <bdi>{result.data.name_hebrew}</bdi></> : 'עריכת כרטיס'}</h1>
        {result.data && !result.data.is_hidden && <Link href={`/restaurant/${encodeURIComponent(id)}`} target="_blank" rel="noopener noreferrer" className="text-sm underline">פתיחת הכרטיס באתר (בלשונית חדשה)</Link>}
      </header>
      {id === 'new' ? <p>המסך הזה מיועד לעריכת מסעדות קיימות.</p> : result.isError ? <p role="alert">לא הצלחנו לטעון את הכרטיס. <button className="underline" onClick={() => void result.refetch()}>ניסיון חוזר</button></p> : result.data ? <Editor key={id} id={id} restaurant={result.data} /> : <p role="status">טוען כרטיס…</p>}
      {result.data && <ImageInfo restaurant={result.data} />}
    </section>
  );
}

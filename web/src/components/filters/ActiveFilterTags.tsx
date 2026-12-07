'use client';

import { X } from 'lucide-react';

export interface ActiveFilterTag {
  key: string;
  label: string;
  clear: () => void;
}

/** The filters that are on, as tags under the search row. Tapping a tag turns that filter off. */
export function ActiveFilterTags({ tags }: { tags: ActiveFilterTag[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="px-4 pt-1 pb-1 flex flex-wrap gap-2">
      {tags.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={t.clear}
          className="filter-chip selected !py-1 !px-3 text-xs"
          aria-label={`הסר סינון: ${t.label}`}
        >
          <span>{t.label}</span>
          <X className="w-3.5 h-3.5" />
        </button>
      ))}
    </div>
  );
}

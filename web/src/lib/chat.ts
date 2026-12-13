import { endpoints } from '@/lib/config';
import type { LocationFilterState } from '@/contexts/location-filter-context';

/** One turn of the conversation, as plain text. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** A place the answer names, shown as a card under it. */
export interface ChatCard {
  id: string;
  name: string;
  name_english?: string;
  city?: string;
  neighborhood?: string;
  cuisine?: string;
  google_rating?: number;
  closing?: boolean;
  distance_km?: number;
  image_url?: string;
  url: string;
}

export interface ChatAnswer {
  reply: string;
  restaurants: ChatCard[];
}

export type ChatArea = { lat: number; lng: number } | { city: string; neighborhood?: string };

export class ChatError extends Error {}

const MAX_TURNS = 20;
const MAX_CHARS = 10000;
const GENERIC_ERROR = "הצ'אט לא זמין כרגע. נסו שוב בעוד כמה דקות.";

/** The visitor's area as the site knows it: their location in near-me mode, or the picked city. */
export function areaFromLocation(
  state: Pick<LocationFilterState, 'mode' | 'userCoords' | 'city' | 'neighborhood'>,
): ChatArea | undefined {
  if (state.mode === 'nearby' && state.userCoords) {
    return { lat: state.userCoords.lat, lng: state.userCoords.lng };
  }
  if (state.mode === 'manual' && state.city) {
    return state.neighborhood ? { city: state.city, neighborhood: state.neighborhood } : { city: state.city };
  }
  return undefined;
}

/** The recent part of the conversation that fits the API's limits, starting with a visitor message. */
export function historyForApi(turns: ChatTurn[]): ChatTurn[] {
  let out = turns.slice(-MAX_TURNS);
  const size = (t: ChatTurn[]) => t.reduce((n, x) => n + x.content.length, 0);
  while (out.length > 1 && size(out) > MAX_CHARS) out = out.slice(1);
  while (out.length > 1 && out[0].role !== 'user') out = out.slice(1);
  return out;
}

export async function fetchChatEnabled(): Promise<boolean> {
  try {
    const res = await fetch(endpoints.chat.status());
    if (!res.ok) return false;
    const data = await res.json();
    return data?.enabled === true;
  } catch {
    return false;
  }
}

export async function sendChat(turns: ChatTurn[], area?: ChatArea): Promise<ChatAnswer> {
  let res: Response;
  try {
    res = await fetch(endpoints.chat.send(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(area ? { messages: turns, area } : { messages: turns }),
    });
  } catch {
    throw new ChatError(GENERIC_ERROR);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : GENERIC_ERROR;
    throw new ChatError(detail);
  }
  return { reply: data?.reply ?? '', restaurants: Array.isArray(data?.restaurants) ? data.restaurants : [] };
}

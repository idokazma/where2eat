'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, Search, Shuffle, X } from 'lucide-react';
import { Restaurant, getCoordinates } from '@/types/restaurant';
import { PageLayout } from '@/components/layout';
import { LocationFilter, CreatorFilter, ActiveFilterTags, type ActiveFilterTag } from '@/components/filters';
import { DiscoveryFeed } from '@/components/feed';
import { HomeHero } from '@/components/HomeHero';
import { EpisodeCircles } from '@/components/stories/EpisodeCircles';
import { ChatEntryButton } from '@/components/chat';
import { PageLoadingSkeleton } from '@/components/ui/skeleton';
import { useLocationFilter } from '@/contexts/location-filter-context';
import { isListed } from '@/lib/restaurant-visibility';
import { recencyWeightedOrder, pageLoadFeedSeed, pinFirst } from '@/lib/feed-order';
import { useSettings } from '@/contexts/settings-context';
import { useFavorites } from '@/contexts/favorites-context';
import { endpoints } from '@/lib/config';

// Israeli cities/regions for filtering
const ISRAEL_REGIONS = ['צפון', 'מרכז', 'דרום', 'ירושלים', 'שרון', 'north', 'center', 'south', 'jerusalem', 'sharon'];
const ISRAEL_CITIES = ['תל אביב', 'ירושלים', 'חיפה', 'באר שבע', 'אשדוד', 'נתניה', 'ראשון לציון', 'פתח תקווה', 'הרצליה', 'רמת גן', 'גבעתיים', 'כפר סבא', 'רעננה', 'הוד השרון', 'רמת השרון', 'בני ברק', 'חולון', 'בת ים', 'אילת', 'טבריה', 'עכו', 'נצרת', 'קיסריה', 'זכרון יעקב', 'יפו', 'רמלה', 'לוד', 'מודיעין', 'אשקלון', 'דימונה', 'ערד', 'עפולה', 'נהריה', 'כרמיאל'];

function isInIsrael(restaurant: Restaurant): boolean {
  const region = restaurant.location?.region?.toLowerCase();
  if (region && ISRAEL_REGIONS.includes(region)) return true;
  const city = restaurant.location?.city;
  if (city && ISRAEL_CITIES.some(c => city.includes(c))) return true;
  const lat = restaurant.location?.lat;
  const lng = restaurant.location?.lng;
  if (lat && lng && lat >= 29.5 && lat <= 33.4 && lng >= 34.2 && lng <= 35.9) return true;
  return false;
}

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// How many cards to render initially / per scroll batch
const RENDER_BATCH = 15;

export function HomePageNew() {
  const router = useRouter();

  // All restaurants loaded once
  const [allRestaurants, setAllRestaurants] = useState<Restaurant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Total listed restaurants from the API, known from the first page on
  const [feedTotal, setFeedTotal] = useState<number | null>(null);
  // Cards from the first feed page: kept on top when the full list arrives
  const [firstPageIds, setFirstPageIds] = useState<Set<string> | null>(null);

  // Progressive rendering — how many to show
  const [renderCount, setRenderCount] = useState(RENDER_BATCH);

  // Search (instant, client-side)
  const [searchQuery, setSearchQuery] = useState('');

  // Creator/channel filter (client-side)
  const [selectedCreator, setSelectedCreator] = useState<string | null>(null);

  // Feeling Lucky — shuffle seed (null = default order, number = shuffled)
  const [shuffleSeed, setShuffleSeed] = useState<number | null>(null);

  // Probabilistic feed seed: fresh on every page load (every visit and every
  // refresh shows a different mix), but kept when coming back to the feed
  // from a restaurant page, so the visitor finds the same order.
  const [feedSeed] = useState(pageLoadFeedSeed);
  // "Now" for recency weights, fixed per mount so the order doesn't drift.
  const [feedNow] = useState(() => Date.now());

  // Sort: 'feed' is the default probabilistic feed (recency-weighted);
  // 'added' shows places by when they joined the site (created_at), newest first
  const [sortMode, setSortMode] = useState<'feed' | 'added'>('feed');

  const handleShuffle = useCallback(() => {
    setShuffleSeed(Date.now());
    setRenderCount(RENDER_BATCH);
  }, []);

  // Location filter
  const locationFilter = useLocationFilter();

  // User settings
  const { settings } = useSettings();

  // Favorites context
  const { setAllRestaurants: setFavoriteContext } = useFavorites();

  // First feed page: small enough that cards render almost immediately.
  // Preloaded from the HTML (see the <link rel="preload"> below), so the
  // request usually starts while the JS is still downloading.
  const FIRST_PAGE_PARAMS: Record<string, string> = { page: '1', limit: '30' };

  // Fetch the feed in two stages: a small first page for instant cards,
  // then the full slim list in the background so search and filters cover
  // every restaurant.
  // The slim feed endpoint, or the full search endpoint when the feed isn't
  // available (e.g. the frontend deployed before the API).
  const fetchFeed = async (params: Record<string, string>) => {
    const res = await fetch(endpoints.restaurants.feed(params));
    if (res.ok) return res.json();
    const fallback = await fetch(endpoints.restaurants.search(params));
    if (!fallback.ok) throw new Error(`feed ${res.status}, search ${fallback.status}`);
    return fallback.json();
  };

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const firstData = await fetchFeed(FIRST_PAGE_PARAMS);
      if (firstData.restaurants) {
        setAllRestaurants(firstData.restaurants);
        setFavoriteContext(firstData.restaurants);
        setFirstPageIds(new Set(firstData.restaurants.map((r: Restaurant) => r.id)));
      }
      if (typeof firstData.total === 'number') setFeedTotal(firstData.total);
      setIsLoading(false);
    } catch {
      setError('לא ניתן לטעון מסעדות');
      setIsLoading(false);
      return;
    }

    // Stage 2: if it fails, the first page stays on screen.
    try {
      const data = await fetchFeed({ page: '1', limit: '500' });
      if (data.restaurants) {
        setAllRestaurants(data.restaurants);
        setFavoriteContext(data.restaurants);
      }
      if (typeof data.total === 'number') setFeedTotal(data.total);
    } catch {
      // keep the first page
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setFavoriteContext]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Reset render count when filters change
  useEffect(() => {
    setRenderCount(RENDER_BATCH);
  }, [searchQuery, selectedCreator, locationFilter.mode, locationFilter.city, locationFilter.neighborhood]);

  // Distinct creators across episodes and per-mention attribution
  const creators = useMemo(() => {
    const names = new Set<string>();
    for (const r of allRestaurants) {
      const main = r.episode_info?.channel_name?.trim();
      if (main) names.add(main);
      for (const m of r.mentions ?? []) {
        const cn = m.channel_name?.trim();
        if (cn) names.add(cn);
      }
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'he'));
  }, [allRestaurants]);

  // Restaurants per source (a restaurant counts once per source, whether the
  // source is its main episode or one of its extra mentions)
  const creatorCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const r of allRestaurants) {
      if (!isListed(r)) continue;
      total += 1;
      const names = new Set<string>();
      const main = r.episode_info?.channel_name?.trim();
      if (main) names.add(main);
      for (const m of r.mentions ?? []) {
        const cn = m.channel_name?.trim();
        if (cn) names.add(cn);
      }
      names.forEach((n) => { counts[n] = (counts[n] ?? 0) + 1; });
    }
    return { counts, total };
  }, [allRestaurants]);

  // Stable references for memo deps
  const locMode = locationFilter.mode;
  const locCity = locationFilter.city;
  const locNeighborhood = locationFilter.neighborhood;
  const locLat = locationFilter.userCoords?.lat ?? null;
  const locLng = locationFilter.userCoords?.lng ?? null;

  // Client-side filter + sort (instant)
  const processedRestaurants = useMemo(() => {
    let result = allRestaurants.filter(isListed);

    // Search by name, English name, cuisine, host comments
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (r) =>
          r.name_hebrew?.toLowerCase().includes(q) ||
          r.name_english?.toLowerCase().includes(q) ||
          r.cuisine_type?.toLowerCase().includes(q) ||
          r.host_comments?.toLowerCase().includes(q)
      );
    }

    // Filter by creator/channel (episode or any of its mentions)
    if (selectedCreator) {
      result = result.filter(
        (r) =>
          r.episode_info?.channel_name === selectedCreator ||
          (r.mentions ?? []).some((m) => m.channel_name === selectedCreator)
      );
    }

    // Filter by city
    if (locMode === 'manual' && locCity) {
      const city = locCity.toLowerCase();
      result = result.filter(
        (r) => (r.location?.city || '').toLowerCase().includes(city)
      );
    }

    // Filter by neighborhood
    if (locMode === 'manual' && locNeighborhood) {
      result = result.filter(
        (r) => r.location?.neighborhood === locNeighborhood
      );
    }

    // Settings: show only Israel
    if (settings.showOnlyIsrael) {
      result = result.filter(isInIsrael);
    }

    // Sort by distance when nearby (only when we have coords)
    if (locMode === 'nearby' && locLat !== null && locLng !== null) {
      result = [...result].sort((a, b) => {
        const coordsA = getCoordinates(a.location);
        const distA = coordsA ? calculateDistance(locLat, locLng, coordsA.latitude, coordsA.longitude) : Infinity;
        const coordsB = getCoordinates(b.location);
        const distB = coordsB ? calculateDistance(locLat, locLng, coordsB.latitude, coordsB.longitude) : Infinity;
        return distA - distB;
      });
    } else if (shuffleSeed !== null) {
      // Feeling Lucky — stable shuffle: each item gets a deterministic random
      // value derived from both its index AND the seed, so every click produces
      // a different order but the same seed always gives the same order (no
      // re-shuffle on re-render).
      result = result.map((r, i) => ({
        r,
        rand: Math.sin(shuffleSeed + i * 127.1) * 43758.5453 % 1,
      })).sort((a, b) => a.rand - b.rand).map(({ r }) => r);
    } else if (sortMode === 'added') {
      // Last added: when the place joined the site, newest first. created_at
      // is "YYYY-MM-DD HH:MM:SS", so plain string compare is chronological.
      result = [...result].sort((a, b) =>
        (b.created_at || '').localeCompare(a.created_at || '')
      );
    } else {
      // Default: recency-weighted probabilistic order. Recently added places
      // are more likely to appear near the top, but the mix changes on every
      // visit (fresh feedSeed per page load) so the feed stays alive.
      // Cards already shown from the first page stay on top (same order).
      result = pinFirst(recencyWeightedOrder(result, feedSeed, feedNow), firstPageIds);
    }

    return result;
  }, [allRestaurants, searchQuery, selectedCreator, locMode, locCity, locNeighborhood, locLat, locLng, settings.showOnlyIsrael, shuffleSeed, sortMode, feedSeed, feedNow, firstPageIds]);

  // Slice for progressive rendering
  const visibleRestaurants = useMemo(
    () => processedRestaurants.slice(0, renderCount),
    [processedRestaurants, renderCount]
  );

  const hasMore = renderCount < processedRestaurants.length;

  const handleLoadMore = useCallback(() => {
    setRenderCount((prev) => Math.min(prev + RENDER_BATCH, processedRestaurants.length));
  }, [processedRestaurants.length]);

  const handleRestaurantClick = (restaurant: Restaurant) => {
    const id = restaurant.google_places?.place_id || restaurant.id;
    if (id) {
      router.push(`/restaurant/${encodeURIComponent(id)}`);
    }
  };

  const activeTags: ActiveFilterTag[] = [];
  if (locationFilter.mode === 'nearby') {
    activeTags.push({ key: 'loc', label: 'קרוב אליי', clear: locationFilter.clearLocation });
  } else if (locationFilter.mode === 'manual' && locationFilter.isActive) {
    activeTags.push({ key: 'loc', label: locationFilter.getDisplayLabel(), clear: locationFilter.clearLocation });
  }
  if (selectedCreator) {
    activeTags.push({ key: 'creator', label: selectedCreator, clear: () => setSelectedCreator(null) });
  }

  // Starts the first feed request while the JS is still downloading: React
  // hoists this <link> into <head>, including in the prerendered HTML.
  const feedPreload = (
    <link
      rel="preload"
      as="fetch"
      href={endpoints.restaurants.feed(FIRST_PAGE_PARAMS)}
      crossOrigin="anonymous"
    />
  );

  if (isLoading) {
    return (
      <PageLayout showHeader showBottomNav>
        {feedPreload}
        <PageLoadingSkeleton />
      </PageLayout>
    );
  }

  if (error) {
    return (
      <PageLayout showHeader showBottomNav>
        {feedPreload}
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center px-4">
            <p className="text-lg font-medium text-[var(--color-negative)]">{error}</p>
            <button
              onClick={loadAll}
              className="mt-4 px-6 py-3 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-lg font-medium"
            >
              נסה שוב
            </button>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      showHeader
      showBottomNav
      showSearch={false}
      headerRightContent={<span className="count-pill" aria-label="מספר מסעדות">{feedTotal ?? allRestaurants.length}</span>}
    >
      {/* Episode story circles: the top of the main screen, Instagram-style */}
      <EpisodeCircles restaurants={allRestaurants} />

      {/* Floating entry to the chat; renders only when the server has chat turned on */}
      <ChatEntryButton />

      {/* Hero */}
      <HomeHero />

      {/* Search + filters: one compact row. Filters are icon buttons; what is active shows as
          removable tags underneath (only when something is on). */}
      <div className="animate-fade-up stagger-section-1">
        <div className="px-4 pt-3 pb-1 flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-ink-subtle)]" />
            <input
              id="search"
              type="text"
              placeholder="חיפוש מסעדה..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 pr-9 pl-4 bg-[var(--color-surface-elevated)] border-2 border-[var(--color-ink)] rounded-full text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
          </div>
          <LocationFilter iconOnly />
          <CreatorFilter
            iconOnly
            creators={creators}
            selected={selectedCreator}
            onSelect={setSelectedCreator}
            counts={creatorCounts.counts}
            totalCount={creatorCounts.total}
          />
        </div>
        <ActiveFilterTags tags={activeTags} />
      </div>

      {/* Discovery Feed — progressive render */}
      <div className="animate-fade-up stagger-section-2">
        <DiscoveryFeed
          restaurants={visibleRestaurants}
          onRestaurantClick={handleRestaurantClick}
          showDistances={locationFilter.mode === 'nearby'}
          userCoords={locationFilter.userCoords}
          hasMore={hasMore}
          isLoadingMore={false}
          onLoadMore={handleLoadMore}
          className="mt-2 pb-8"
          headerActions={
            <div className="flex items-center shrink-0 gap-2">
              <button
                onClick={() => setSortMode((m) => (m === 'added' ? 'feed' : 'added'))}
                aria-label={sortMode === 'added' ? 'בטל מיון לפי נוספו לאחרונה' : 'מיין לפי נוספו לאחרונה'}
                aria-pressed={sortMode === 'added'}
                className={`flex items-center justify-center h-9 gap-1.5 text-sm font-medium transition-colors ${
                  sortMode === 'added'
                    ? 'px-3 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-full border-2 border-[var(--color-ink)]'
                    : 'w-9 bg-[var(--color-surface-elevated)] text-[var(--color-ink)] border-2 border-[var(--color-ink)] rounded-full'
                }`}
              >
                <CalendarClock className="w-4 h-4" />
                {sortMode === 'added' && <span>נוסף לאחרונה</span>}
              </button>
              <button
                onClick={handleShuffle}
                aria-label="ערבב"
                className={`flex items-center justify-center h-9 text-sm font-medium transition-colors ${
                  shuffleSeed !== null
                    ? 'w-9 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-r-none rounded-l-full border-2 border-[var(--color-ink)]'
                    : 'w-9 bg-[var(--color-surface-elevated)] text-[var(--color-ink)] border-2 border-[var(--color-ink)] rounded-full font-bold'
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>
              {shuffleSeed !== null && (
                <button
                  onClick={() => setShuffleSeed(null)}
                  className="flex items-center h-9 px-2 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-l-none rounded-r-full border-2 border-r-0 border-[var(--color-ink)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          }
        />
      </div>

    </PageLayout>
  );
}

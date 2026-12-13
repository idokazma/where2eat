import { screen } from '@testing-library/react';
import { renderWithProviders, createMockRestaurant } from '@/test-utils';
import { RestaurantCardNew } from '../RestaurantCardNew';

describe('RestaurantCardNew', () => {
  it('renders restaurant name', () => {
    const restaurant = createMockRestaurant({ name_hebrew: 'מסעדת טסט', name_english: undefined });
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);

    expect(screen.getByRole('heading', { name: 'מסעדת טסט' })).toBeInTheDocument();
  });

  it('titles the card with the English name when the restaurant has one', () => {
    const restaurant = createMockRestaurant({ name_hebrew: 'מסעדת טסט', name_english: 'Test Place' });
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);

    expect(screen.getByRole('heading', { name: 'Test Place' })).toBeInTheDocument();
  });

  it('renders image when imageUrl provided', () => {
    const restaurant = createMockRestaurant();
    renderWithProviders(
      <RestaurantCardNew restaurant={restaurant} imageUrl="https://example.com/photo.jpg" />
    );

    const img = screen.getByAltText('מסעדת טסט');
    expect(img).toHaveAttribute('src', expect.stringContaining('photo.jpg'));
  });

  it('shows gradient fallback when no imageUrl', () => {
    const restaurant = createMockRestaurant({ cuisine_type: 'Italian' });
    renderWithProviders(
      <RestaurantCardNew restaurant={restaurant} />
    );

    // Cuisine type text appears in the gradient fallback and meta items
    const italianElements = screen.getAllByText('Italian');
    expect(italianElements.length).toBeGreaterThanOrEqual(1);
  });

  it('shows photo count badge when multiple photos', () => {
    const restaurant = createMockRestaurant({
      photos: [
        { photo_reference: 'ref1', photo_url: '', width: 400, height: 300 },
        { photo_reference: 'ref2', photo_url: '', width: 400, height: 300 },
        { photo_reference: 'ref3', photo_url: '', width: 400, height: 300 },
      ],
    });
    renderWithProviders(
      <RestaurantCardNew restaurant={restaurant} imageUrl="https://example.com/photo.jpg" />
    );

    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('does not show photo count badge when 0 or 1 photos', () => {
    const restaurant = createMockRestaurant({
      photos: [{ photo_reference: 'ref1', photo_url: '', width: 400, height: 300 }],
    });
    renderWithProviders(
      <RestaurantCardNew restaurant={restaurant} imageUrl="https://example.com/photo.jpg" />
    );

    // Only 1 photo - no badge
    expect(screen.queryByText('1')).not.toBeInTheDocument();
  });

  it('shows host quote when opinion is positive', () => {
    const restaurant = createMockRestaurant({
      host_opinion: 'positive',
      host_comments: 'Amazing food!',
    });
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);

    expect(screen.getByText(/Amazing food!/)).toBeInTheDocument();
  });

  it('shows meta items (city, cuisine, price)', () => {
    const restaurant = createMockRestaurant({
      location: { city: 'Tel Aviv', neighborhood: 'Neve Tzedek', address: '123 Test', region: 'Center' },
      cuisine_type: 'Italian',
      price_range: 'expensive',
    });
    renderWithProviders(
      <RestaurantCardNew restaurant={restaurant} imageUrl="https://example.com/photo.jpg" />
    );

    expect(screen.getAllByText('Tel Aviv').length).toBeGreaterThan(0);
    expect(screen.getByText('₪₪₪')).toBeInTheDocument();
    // Cuisine type appears in meta items
    expect(screen.getByText('Italian')).toBeInTheDocument();
  });

  it('links an article review as a written source, not a video slide', () => {
    const restaurant = createMockRestaurant({
      episode_info: { video_id: 'yt1', video_url: 'https://www.youtube.com/watch?v=yt1', channel_name: 'פודקאסט' },
      mentions: [
        { id: 'm1', video_id: 'yt1', youtube_url: 'https://www.youtube.com/watch?v=yt1&t=10s', channel_name: 'פודקאסט', episode_title: 'פרק', timestamp_seconds: 10 },
        { id: 'm2', video_id: 'article-a1', youtube_url: 'https://www.mako.co.il/a.htm', channel_name: 'mako Eats', episode_title: 'ביקורת', timestamp_seconds: null },
      ],
    } as never);
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);
    const link = screen.getByRole('link', { name: /כתבה · mako Eats/ });
    expect(link).toHaveAttribute('href', 'https://www.mako.co.il/a.htm');
    expect(screen.queryByText(/צפה · mako Eats/)).not.toBeInTheDocument();
  });
  it('does not call a non-YouTube video link an article', () => {
    const restaurant = createMockRestaurant({
      episode_info: { video_id: 'yt1', video_url: 'https://www.youtube.com/watch?v=yt1', channel_name: 'פודקאסט' },
      mentions: [
        { id: 'm1', video_id: 'ig1', youtube_url: 'https://www.instagram.com/reel/ig1/', channel_name: 'אינסטגרם', episode_title: 'ריל', timestamp_seconds: null },
      ],
    } as never);
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);
    expect(screen.queryByTestId('article-sources')).not.toBeInTheDocument();
    expect(screen.queryByText(/כתבה ·/)).not.toBeInTheDocument();
  });

  it('names the outlet once when an article is the main source', () => {
    const restaurant = createMockRestaurant({
      episode_info: { video_id: 'article-a1', video_url: 'https://www.mako.co.il/a.htm', channel_name: 'mako Eats', title: 'ביקורת' },
      mention_timestamp_seconds: null,
      mentions: [
        { id: 'm2', video_id: 'article-a1', youtube_url: 'https://www.mako.co.il/a.htm', channel_name: 'mako Eats', episode_title: 'ביקורת', timestamp_seconds: null },
      ],
    } as never);
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);
    expect(screen.getAllByText(/mako Eats/)).toHaveLength(1);
    expect(screen.getByRole('link', { name: /כתבה · mako Eats/ })).toHaveAttribute('href', 'https://www.mako.co.il/a.htm');
  });

  it('links the article when it is the main source and has no mention row', () => {
    const restaurant = createMockRestaurant({
      episode_info: { video_id: 'article-a1', video_url: 'https://www.mako.co.il/a.htm', channel_name: 'mako Eats', title: 'ביקורת' },
      mention_timestamp_seconds: null,
      mentions: [],
    } as never);
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);
    expect(screen.getByRole('link', { name: /כתבה · mako Eats/ })).toHaveAttribute('href', 'https://www.mako.co.il/a.htm');
  });
  describe('episode date', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(2026, 11, 6, 12, 0, 0));
    });
    afterEach(() => jest.useRealTimers());

    it('says how long ago when it is under a month', () => {
      const restaurant = createMockRestaurant({ published_at: new Date(2026, 11, 3, 12).toISOString() } as never);
      renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);
      expect(screen.getByText('לפני 3 ימים')).toBeInTheDocument();
    });

    it('shows the date when it is over a month old', () => {
      const old = new Date(2026, 8, 1, 12).toISOString();
      const restaurant = createMockRestaurant({ published_at: old } as never);
      renderWithProviders(<RestaurantCardNew restaurant={restaurant} />);
      expect(screen.getByText(new Date(old).toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric' }))).toBeInTheDocument();
      expect(screen.queryByText(/^לפני /)).not.toBeInTheDocument();
    });
  });
  describe('compact grid card', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(2026, 11, 6, 12, 0, 0));
    });
    afterEach(() => jest.useRealTimers());

    it('shows the creator and how long ago', () => {
      const restaurant = createMockRestaurant({
        cuisine_type: 'רומני',
        published_at: new Date(2026, 11, 3, 12).toISOString(),
        episode_info: { video_id: 'yt1', video_url: 'https://www.youtube.com/watch?v=yt1', channel_name: 'נדב בורנשטיין' },
      } as never);
      renderWithProviders(<RestaurantCardNew restaurant={restaurant} variant="compact" />);
      expect(screen.getByText(/רומני · נדב בורנשטיין/)).toBeInTheDocument();
      expect(screen.getByText('לפני 3 ימים')).toBeInTheDocument();
    });

    it('names the outlet when an article is the source', () => {
      const restaurant = createMockRestaurant({
        cuisine_type: 'ים תיכוני',
        episode_info: { video_id: 'article-a1', video_url: 'https://www.mako.co.il/a.htm', channel_name: 'mako Eats' },
      } as never);
      renderWithProviders(<RestaurantCardNew restaurant={restaurant} variant="compact" />);
      expect(screen.getByText(/ים תיכוני · mako Eats/)).toBeInTheDocument();
    });
  });
  it('keeps the rating away from the city tag (both would sit in the top corner)', () => {
    const restaurant = createMockRestaurant({
      location: { city: 'תל אביב-יפו' },
      rating: { google_rating: 4.3 },
    } as never);
    renderWithProviders(<RestaurantCardNew restaurant={restaurant} imageUrl="https://example.com/p.jpg" />);
    const sticker = screen.getAllByText('4.3').find((el) => el.classList.contains('sticker-badge'));
    expect(sticker).toBeDefined();
    expect(sticker!.closest('[data-testid="card-bottom-badges"]')).not.toBeNull();
    expect(screen.getAllByText('תל אביב-יפו')[0].closest('[data-testid="card-bottom-badges"]')).toBeNull();
  });
});

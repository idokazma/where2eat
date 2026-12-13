import { render, screen } from '@testing-library/react';
import { EpisodeCard } from '../EpisodeCard';
import type { EpisodeSummary } from '@/types/restaurant';

const base: EpisodeSummary = {
  id: '1', video_id: 'yzgNbXnB7k0', title: 'מדברים מהבטן 176', channel_name: 'מדברים מהבטן',
  thumbnail_url: 'https://img.youtube.com/vi/yzgNbXnB7k0/hqdefault.jpg',
  add_to_page_count: 3, reference_only_count: 0, tasted_count: 2, mentioned_count: 1,
};

describe('EpisodeCard', () => {
  it('shows the cover when there is one', () => {
    render(<EpisodeCard episode={base} />);
    expect(screen.getByRole('img', { name: 'מדברים מהבטן 176' })).toBeInTheDocument();
    expect(screen.queryByTestId('article-cover-placeholder')).not.toBeInTheDocument();
  });

  it('shows an article placeholder, not a blank box, for an article without a photo', () => {
    render(<EpisodeCard episode={{ ...base, video_id: 'article-a1', title: 'כתבה', channel_name: 'mako Eats', thumbnail_url: undefined }} />);
    const ph = screen.getByTestId('article-cover-placeholder');
    expect(ph).toHaveTextContent('כתבה');
    expect(screen.queryByRole('img', { name: 'כתבה' })).not.toBeInTheDocument();
  });

  it('links to the episode page', () => {
    render(<EpisodeCard episode={base} />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/episode/yzgNbXnB7k0');
  });
});

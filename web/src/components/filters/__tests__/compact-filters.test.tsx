import { render, screen, fireEvent } from '@testing-library/react';
import { MapPin } from 'lucide-react';
import { FilterChip } from '../FilterChip';
import { NearMeToggle } from '../NearMeToggle';
import { ActiveFilterTags } from '../ActiveFilterTags';

jest.mock('@/hooks/useGeolocation', () => ({
  useGeolocation: () => ({ loading: false, error: null, getCurrentPosition: jest.fn(), clearError: jest.fn() }),
}));

describe('icon-only filter buttons', () => {
  it('FilterChip keeps its label as the accessible name but shows only the icon', () => {
    render(<FilterChip label="מיקום" icon={<MapPin />} iconOnly isSelected onClear={() => {}} />);
    const btn = screen.getByRole('button', { name: 'מיקום' });
    expect(btn).toHaveClass('icon-only');
    expect(btn).not.toHaveTextContent('מיקום');
  });

  it('FilterChip with a label still shows the text', () => {
    render(<FilterChip label="מיקום" icon={<MapPin />} />);
    expect(screen.getByRole('button', { name: 'מיקום' })).toHaveTextContent('מיקום');
  });

  it('NearMeToggle icon-only is named and shows its pressed state', () => {
    render(<NearMeToggle iconOnly isActive onActivate={() => {}} onDeactivate={() => {}} />);
    const btn = screen.getByRole('button', { name: 'קרוב אליי' });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(btn).not.toHaveTextContent('קרוב אליי');
  });
});

describe('ActiveFilterTags', () => {
  it('shows nothing when no filter is on', () => {
    const { container } = render(<ActiveFilterTags tags={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows each active filter and clears it on tap', () => {
    const clear = jest.fn();
    render(<ActiveFilterTags tags={[{ key: 'loc', label: 'קרוב אליי', clear }, { key: 'c', label: 'mako Eats', clear: jest.fn() }]} />);
    expect(screen.getByRole('button', { name: 'הסר סינון: mako Eats' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'הסר סינון: קרוב אליי' }));
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

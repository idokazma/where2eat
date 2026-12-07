import { render, screen } from '@testing-library/react';
import { BottomNav } from '../BottomNav';

let mockPath = '/';
jest.mock('next/navigation', () => ({ usePathname: () => mockPath }));
jest.mock('@/contexts/LanguageContext', () => ({ useLanguage: () => ({ language: 'he' }) }));

const labels = () => screen.getAllByRole('link').map((a) => a.textContent?.trim());

describe('BottomNav', () => {
  it('starts with the home page and keeps saved places', () => {
    mockPath = '/';
    render(<BottomNav />);
    expect(labels()).toEqual(['בית', 'אזורים', 'מפה', 'סטוריז', 'שמורים']);
    expect(screen.getByRole('link', { name: 'בית' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'שמורים' })).toHaveAttribute('href', '/saved');
  });

  it.each(['/', '/home'])('marks בית as the current tab on %s', (path) => {
    mockPath = path;
    render(<BottomNav />);
    expect(screen.getByRole('link', { name: 'בית' })).toHaveClass('active');
    expect(screen.getByRole('link', { name: 'בית' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'מפה' })).not.toHaveClass('active');
  });

  it('marks only the tab of the page in view', () => {
    mockPath = '/areas/jaffa';
    render(<BottomNav />);
    expect(screen.getByRole('link', { name: 'אזורים' })).toHaveClass('active');
    expect(screen.getByRole('link', { name: 'בית' })).not.toHaveClass('active');
  });
});

/** @jest-environment jsdom */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { HomeHero } from '../HomeHero';

describe('HomeHero', () => {
  it('shows the street-sign banner headline and subline', () => {
    render(<HomeHero />);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('מה אוכלים פה?');
    expect(screen.getByText('ציטוטים מיוצרי אוכל, לפי רחוב')).toBeInTheDocument();
  });

  it('no longer leads with a restaurant count', () => {
    render(<HomeHero />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toMatch(/\d|מסעדות|פספוסים/);
  });
});

describe('HomeHero stories button', () => {
  it('links to the location stories from the top of the home page', () => {
    render(<HomeHero />);
    const link = screen.getByRole('link', { name: /סטוריז/ });
    expect(link).toHaveAttribute('href', '/stories');
  });
});

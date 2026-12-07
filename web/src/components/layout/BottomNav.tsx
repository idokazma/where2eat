'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Home, Heart, Map, MapPinned, PlayCircle } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

interface NavItem {
  href: string;
  label: string;
  labelHe: string;
  icon: React.ReactNode;
  badge?: number;
}

export function BottomNav() {
  const pathname = usePathname();
  const { language } = useLanguage();

  const navItems: NavItem[] = [
    {
      href: '/',
      label: 'Home',
      labelHe: 'בית',
      icon: <Home className="w-6 h-6" />,
    },
    {
      href: '/areas',
      label: 'Areas',
      labelHe: 'אזורים',
      icon: <MapPinned className="w-6 h-6" />,
    },
    {
      href: '/map',
      label: 'Map',
      labelHe: 'מפה',
      icon: <Map className="w-6 h-6" />,
    },
    {
      href: '/stories',
      label: 'Stories',
      labelHe: 'סטוריז',
      icon: <PlayCircle className="w-6 h-6" />,
    },
    {
      href: '/saved',
      label: 'Saved',
      labelHe: 'שמורים',
      icon: <Heart className="w-6 h-6" />,
    },
  ];

  const isActive = (href: string) => {
    // The home page is served at "/" and at "/home".
    if (href === '/') {
      return pathname === '/' || pathname === '/home';
    }
    return pathname.startsWith(href);
  };

  return (
    <nav className="bottom-nav">
      {navItems.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`bottom-nav-item ${isActive(item.href) ? 'active' : ''}`}
          aria-current={isActive(item.href) ? 'page' : undefined}
        >
          <span className="relative">
            {item.icon}
            {item.badge && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center bg-[var(--color-accent)] text-[var(--color-on-accent)] text-[10px] font-bold rounded-full px-1">
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            )}
          </span>
          <span>{language === 'he' ? item.labelHe : item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

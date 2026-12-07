import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

/** Home page street-sign banner (styles: .street-sign in globals.css). Opens the areas page. */
export function HomeHero() {
  return (
    <div className="home-hero animate-fade-up">
      <Link href="/areas" className="street-sign" aria-label="מה אוכלים פה? מסעדות לפי שכונה ועיר">
        <span className="street-sign-inner">
          <span className="street-sign-text">
            <h1>מה אוכלים פה?</h1>
            <p>ציטוטים מיוצרי אוכל, לפי שכונה ועיר</p>
          </span>
          <span className="street-sign-arrow" aria-hidden="true">
            <ChevronLeft className="w-7 h-7" strokeWidth={3} />
          </span>
        </span>
      </Link>
    </div>
  );
}

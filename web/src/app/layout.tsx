import type { Metadata, Viewport } from "next";
import "./globals.css";
import { FavoritesProvider } from "@/contexts/favorites-context";
import { SettingsProvider } from "@/contexts/settings-context";
import { LocationFilterProvider } from "@/contexts/location-filter-context";
import { ClientLayout } from "@/components/client-layout";
import { Analytics } from "@vercel/analytics/next";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.where2eat.rest"),
  title: "Where2Eat - Discover Recommended Restaurants from Podcasts",
  description: "The advanced system that analyzes food podcasts and brings you the most recommended restaurants",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Where2Eat",
  },
  openGraph: {
    type: "website",
    siteName: "Where2Eat",
    title: "Where2Eat",
    description: "מסעדות מומלצות מתוך פודקאסטים, מה שהפודיז אהבו ישר למפה",
    locale: "he_IL",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Where2Eat - מסעדות מומלצות מתוך פודקאסטים",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Where2Eat",
    description: "מסעדות מומלצות מתוך פודקאסטים, מה שהפודיז אהבו ישר למפה",
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0B3FA8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0B3FA8" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        {/* Preconnect to Google Fonts */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Preload Space Grotesk accent font */}
        <link
          rel="preload"
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap"
          as="style"
        />
      </head>
      <body className="antialiased">
        <ClientLayout>
          <SettingsProvider>
            <LocationFilterProvider>
              <FavoritesProvider>
                {children}
              </FavoritesProvider>
            </LocationFilterProvider>
          </SettingsProvider>
        </ClientLayout>
        <Analytics />
      </body>
    </html>
  );
}

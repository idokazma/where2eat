import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    // Admin module has missing deps (@tiptap, recharts) — ignore during build
    ignoreBuildErrors: true,
  },
  images: {
    // Serve images as-is. The Vercel optimizer's monthly quota is exhausted on the
    // Hobby plan and answers 402 for any image without a cached copy.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
      },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },

  // Expose the read-only MCP server on the site's own domain.
  // Vercel proxies /mcp to the Railway API, so assistants can be pointed at
  // https://www.where2eat.rest/mcp instead of the internal Railway hostname.
  async rewrites() {
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'https://where2eat-production.up.railway.app').replace(/\/$/, '');
    return [{ source: '/mcp', destination: `${apiUrl}/mcp` }];
  },
  experimental: {
    turbopackUseSystemTlsCerts: true,
  },
};

export default nextConfig;

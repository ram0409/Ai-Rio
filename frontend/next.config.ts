import type { NextConfig } from 'next';

const backend = (process.env.BACKEND_URL ?? 'http://localhost:4000').replace(/\/$/, '');

const config: NextConfig = {
  // The browser calls /api/v1 on this origin, so the refresh cookie stays first-party.
  rewrites: async () => [{ source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*` }],
  // Local models on a CPU can take well over the default 30s.
  experimental: { proxyTimeout: 180_000 },
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=()' },
      ],
    },
  ],
};

export default config;

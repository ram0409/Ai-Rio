import type { NextConfig } from 'next';

const config: NextConfig = {
  // Loaded from node_modules at run time rather than bundled.
  serverExternalPackages: ['mongodb-memory-server', 'bullmq', 'ioredis', 'swagger-ui-dist'],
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

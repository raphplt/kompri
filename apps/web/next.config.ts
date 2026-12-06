import path from 'node:path';
import type { NextConfig } from 'next';
import { sandboxPath, sandboxPolicy } from './src/lib/sandbox/policy';
import { parseEnvironment, webEnvSchema } from '@kompri/shared/env';
import { loadEnvironment } from '@kompri/shared/load-env';
loadEnvironment();
parseEnvironment(webEnvSchema, process.env);

const production = process.env.NODE_ENV === 'production';

// Next.js inlines its bootstrap scripts, hence 'unsafe-inline' for scripts and
// styles. Everything else is restricted to this origin; no third party is loaded.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  // Production image only (see Dockerfile): a self-contained server traced from the
  // workspace root. `next start`, used locally and by the e2e tests, needs the default.
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? {
        output: 'standalone' as const,
        outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
      }
    : {}),
  transpilePackages: ['@kompri/shared'],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
          // Development needs eval for fast refresh, so the policy is production only.
          ...(production
            ? [
                {
                  key: 'Content-Security-Policy',
                  value: contentSecurityPolicy,
                },
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=31536000; includeSubDomains',
                },
              ]
            : []),
        ],
      },
      // The code sandbox is framed by the lesson pages; these keys override the above.
      {
        source: sandboxPath,
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: sandboxPolicy },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'public, max-age=300' },
        ],
      },
    ];
  },
};
export default config;

// Security headers for every response (deploy/SECURITY.md F10). Caddy adds HSTS on top.
// Video and uploads go straight to presigned R2 URLs, so R2 is allowed for media and connect.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https://*.r2.cloudflarestorage.com",
  "connect-src 'self' https://*.r2.cloudflarestorage.com",
  "font-src 'self' data:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // local test builds use NEXT_DIST_DIR (e.g. .next-local) so a `next dev` in the same folder can't wipe them
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  serverExternalPackages: ['pg', 'bcryptjs'],
  // slide renderer fonts + the carousel research rules Claude drafts with, shipped inside the standalone build
  outputFileTracingIncludes: {
    '/**': ['./assets/fonts/**', './assets/depthme/**', './research/CAROUSEL_STORYTELLING.md'],
  },
};
export default nextConfig;

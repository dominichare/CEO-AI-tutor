import type { NextConfig } from 'next'

const dev = process.env.NODE_ENV === 'development'
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${dev ? ' ws:' : ''}`,
  'frame-src https://www.youtube-nocookie.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  `form-action 'self' https://accounts.google.com${process.env.GOOGLE_API_TEST_ORIGIN ? ' http://localhost:4010' : ''}`,
].join('; ')

const config: NextConfig = {
  poweredByHeader: false,
  // The host allows 4.5 MB a request; files added in the studio are capped just below that.
  experimental: { serverActions: { bodySizeLimit: '4.4mb' } },
  images: { remotePatterns: [{ protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**' }] },
  headers: async () => [{
    source: '/(.*)',
    headers: [
      { key: 'Content-Security-Policy', value: csp },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ],
  }],
}
export default config

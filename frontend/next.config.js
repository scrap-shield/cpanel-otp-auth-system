/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export produces an `out/` directory you can upload directly to cPanel `public_html`.
  // This avoids running a memory-heavy Next.js Node.js process on shared hosting.
  // If your cPanel plan explicitly supports persistent Node.js for Next.js, set NEXT_OUTPUT=server.
  output: process.env.NEXT_OUTPUT === 'server' ? undefined : 'export',
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  poweredByHeader: false,
  reactStrictMode: true,
};

module.exports = nextConfig;

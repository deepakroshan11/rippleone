import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Allow SVG images from the public folder
  images: {
    remotePatterns: [],
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Disable powered-by header
  poweredByHeader: false,

  // Strict mode for better error detection
  reactStrictMode: true,

  // AI keys (GEMINI_API_KEY, GROQ_API_KEY, ...) are read server-side from .env.local.
  // Do not list them in `env` here: that would inline them into the client bundle.
};

export default nextConfig;

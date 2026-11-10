/** @type {import('next').NextConfig} */
const nextConfig = {
  // All API routes are dynamic (hit MongoDB) — never prerender them
  experimental: {
    dynamicIO: false,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
};

export default nextConfig;

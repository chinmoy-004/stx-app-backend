/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    // Type errors are checked locally; skip during Vercel build to deploy faster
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

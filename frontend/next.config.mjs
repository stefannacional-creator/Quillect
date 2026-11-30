/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // Transpile ESM-only packages so Next.js can bundle them
  transpilePackages: ["react-markdown", "remark-gfm"],
  webpack: (config) => {
    // pdf.js looks for the optional "canvas" package when run in Node; the browser build never needs it.
    config.resolve.alias.canvas = false;
    return config;
  },
  // Proxy all /api/* calls to the backend (avoids CORS in both dev and Docker)
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8000";
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;

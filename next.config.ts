import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // свои картинки героев загружаются через server action, стандартный лимит — 1 МБ
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
  devIndicators: { position: "bottom-right" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The projects page became the experience page.
  redirects() {
    return [{ source: "/projects", destination: "/experience", permanent: true }];
  },
};

export default nextConfig;

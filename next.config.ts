import type { NextConfig } from "next";

// Every page is written to out/ at build time. src/worker.ts serves those files and answers /api and /admin.
const nextConfig: NextConfig = { output: "export" };

export default nextConfig;

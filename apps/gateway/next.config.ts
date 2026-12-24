import type { NextConfig } from 'next';
import { existsSync } from 'node:fs';
// The existing workspace keeps Lakebase CLI settings in web/.env.local.
// Server environment variables and gateway/.env.local always take precedence.
if (existsSync('../web/.env.local')) process.loadEnvFile('../web/.env.local');
const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ['pg'],
  poweredByHeader: false,
};
export default config;

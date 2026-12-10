import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@poc/block-schema', '@poc/data', '@poc/blocks'],
  devIndicators: false,
};

export default config;

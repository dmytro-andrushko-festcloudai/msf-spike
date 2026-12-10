import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@msf/block-schema', '@msf/data', '@msf/blocks'],
  devIndicators: false,
};

export default config;

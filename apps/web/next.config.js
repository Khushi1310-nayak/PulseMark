const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@pulsemark/shared'],
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@pulsemark/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    };
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
      '.cjs': ['.cts', '.cjs'],
    };
    return config;
  },
  async rewrites() {
    // Only proxy /api/* externally when explicitly opted into a standalone Fastify backend.
    if (process.env.USE_EXTERNAL_API !== 'true' || !process.env.NEXT_PUBLIC_API_URL) {
      return [];
    }

    let cleanBaseUrl = process.env.NEXT_PUBLIC_API_URL.replace(/\/api\/?$/, '').replace(/\/+$/, '');
    if (cleanBaseUrl.startsWith('httmp://')) {
      cleanBaseUrl = cleanBaseUrl.replace('httmp://', 'http://');
    } else if (!cleanBaseUrl.startsWith('http://') && !cleanBaseUrl.startsWith('https://')) {
      cleanBaseUrl = `http://${cleanBaseUrl}`;
    }

    return [
      {
        source: '/api/:path*',
        destination: `${cleanBaseUrl}/api/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;

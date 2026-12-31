import type { NextConfig } from 'next';

const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: SECURITY_HEADERS,
      },
    ];
  },
  async redirects() {
    return [
      { source: '/apresentacao', destination: '/', permanent: true },
      { source: '/pricing', destination: '/planos', permanent: true },
      { source: '/assistente', destination: '/assistant', permanent: true },
      { source: '/assistente/:path*', destination: '/assistant/:path*', permanent: true },
      { source: '/financas', destination: '/finances', permanent: true },
      { source: '/financas/:path*', destination: '/finances/:path*', permanent: true },
      { source: '/financeiro', destination: '/finances', permanent: true },
      { source: '/financeiro/:path*', destination: '/finances/:path*', permanent: true },
      // Treinos e Estudos eram uma rota só
      { source: '/routine/plans', destination: '/routine/workouts', permanent: true },
      { source: '/rotina', destination: '/routine', permanent: true },
      { source: '/rotina/:path*', destination: '/routine/:path*', permanent: true },
      { source: '/metas', destination: '/goals', permanent: true },
      { source: '/metas/:path*', destination: '/goals/:path*', permanent: true },
      { source: '/configuracoes/aparencia', destination: '/settings/appearance', permanent: true },
      { source: '/configuracoes/regras', destination: '/settings/rules', permanent: true },
      { source: '/configuracoes/dados', destination: '/settings/data', permanent: true },
      { source: '/configuracoes/plano', destination: '/settings/plan', permanent: true },
      { source: '/configuracoes/ia', destination: '/settings/ai', permanent: true },
      { source: '/configuracoes/integracoes', destination: '/settings/integrations', permanent: true },
      { source: '/configuracoes', destination: '/settings', permanent: true },
      { source: '/configuracoes/:path*', destination: '/settings/:path*', permanent: true },
    ];
  },
};

export default nextConfig;

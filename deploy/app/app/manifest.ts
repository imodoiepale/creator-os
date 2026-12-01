import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/home',
    name: 'Creator OS',
    short_name: 'Creator OS',
    description: 'Swipe-review finished pieces for every brand and post the good ones.',
    scope: '/',
    start_url: '/home',
    display: 'standalone',
    orientation: 'any',
    categories: ['productivity', 'social'],
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    scope: '/',
    name: 'FlowBoard',
    short_name: 'FlowBoard',
    description: 'Ruang kerja Kanban & kolaborasi proyek yang dapat dipasang di desktop dan berjalan lokal/WiFi LAN.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#5b55ea',
    lang: 'id',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
    shortcuts: [
      {
        name: 'Workspace & Projects',
        short_name: 'Workspace',
        url: '/dashboard',
      },
      {
        name: 'Local Offline Board',
        short_name: 'Local Board',
        url: '/board?local=1',
      },
    ],
  };
}

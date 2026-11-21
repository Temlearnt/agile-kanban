import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FlowBoard', short_name: 'FlowBoard', description: 'Ruang kerja kolaborasi proyek FlowBoard',
    start_url: '/dashboard', display: 'standalone', background_color: '#f6f7fb', theme_color: '#5b55ea', lang: 'id',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}

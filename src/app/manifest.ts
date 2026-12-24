import type { MetadataRoute } from 'next';
import { BASE_PATH, SITE_DESCRIPTION, SITE_NAME } from '@/lib/site';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: `${BASE_PATH}/decks/`,
    scope: `${BASE_PATH}/`,
    display: 'standalone',
    background_color: '#f1f4f3',
    theme_color: '#f1f4f3',
    icons: [
      { src: `${BASE_PATH}/icon.svg`, sizes: 'any', type: 'image/svg+xml' },
      { src: `${BASE_PATH}/icons/192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${BASE_PATH}/icons/512.png`, sizes: '512x512', type: 'image/png' },
    ],
  };
}

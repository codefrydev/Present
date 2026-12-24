import type { Metadata } from 'next';

export const SITE_NAME = 'ZUI Canvas';
export const SITE_TAGLINE = 'Presentations you travel through by zooming';
export const SITE_DESCRIPTION =
  'Nest slides inside slides at any scale and fly between them. A free presentation editor that runs in your browser and keeps your decks on your device.';
export const AUTHOR = { name: 'Codefrydev', url: 'https://codefrydev.in' };

/** Sub-path the site is served from, such as "/present". Empty at a domain root. */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
const ORIGIN = (process.env.NEXT_PUBLIC_SITE_ORIGIN ?? 'http://localhost:3000').replace(/\/+$/, '');

/** Absolute URL with the trailing slash that trailingSlash builds expect. */
export function absoluteUrl(path = '/'): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${ORIGIN}${BASE_PATH}${p.includes('.') || p.endsWith('/') ? p : `${p}/`}`;
}

export function pageMetadata(o: { title?: string; description?: string; path: string; index?: boolean }): Metadata {
  const title = o.title ?? `${SITE_NAME}: ${SITE_TAGLINE.toLowerCase()}`;
  const description = o.description ?? SITE_DESCRIPTION;
  const url = absoluteUrl(o.path);
  return {
    title: o.title ?? { absolute: title },
    description,
    alternates: { canonical: url },
    robots: o.index === false ? { index: false, follow: true } : undefined,
    openGraph: { type: 'website', siteName: SITE_NAME, title, description, url, images: [{ url: absoluteUrl('/og.png'), width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description, images: [absoluteUrl('/og.png')] },
  };
}

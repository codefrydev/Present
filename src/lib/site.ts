import type { Metadata } from 'next';

export const SITE_NAME = 'ZUI Canvas';
export const SITE_TAGLINE = 'Free zooming presentation maker';
export const SITE_DESCRIPTION =
  'Make zooming presentations on an infinite canvas: slides inside slides, at any scale. Free, no account, and your decks stay in your own browser.';
export const AUTHOR = { name: 'Codefrydev', url: 'https://codefrydev.in' };
export const PRIVACY_URL = 'https://codefrydev.in/tncprivacy/';
export const HOW_TO_URL = 'https://codefrydev.in/blog/how-to-make-a-zooming-presentation-free/';

/** Sub-path the site is served from, such as "/present". Empty at a domain root. */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
const ORIGIN = (process.env.NEXT_PUBLIC_SITE_ORIGIN ?? 'http://localhost:3000').replace(/\/+$/, '');

/** Absolute URL with the trailing slash that trailingSlash builds expect. */
export function absoluteUrl(path = '/'): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${ORIGIN}${BASE_PATH}${p.includes('.') || p.endsWith('/') ? p : `${p}/`}`;
}

export function pageMetadata(o: { title?: string; description?: string; path: string; index?: boolean; image?: string }): Metadata {
  const title = o.title ?? `${SITE_NAME}: ${SITE_TAGLINE.toLowerCase()}`;
  const description = o.description ?? SITE_DESCRIPTION;
  const url = absoluteUrl(o.path);
  const image = { url: absoluteUrl(`/og/${o.image ?? 'home'}.png`), width: 1200, height: 630, alt: title };
  return {
    title: o.title ?? { absolute: title },
    description,
    alternates: { canonical: url },
    robots: o.index === false ? { index: false, follow: true } : undefined,
    openGraph: { type: 'website', siteName: SITE_NAME, title, description, url, locale: 'en_GB', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

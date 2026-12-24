import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';
import { TEMPLATES } from '@/templates';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/templates/', ...TEMPLATES.filter((t) => t.slug !== 'blank').map((t) => `/templates/${t.slug}/`), '/docs/'].map((p) => ({ url: absoluteUrl(p) }));
}

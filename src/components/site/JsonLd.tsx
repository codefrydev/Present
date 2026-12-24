import { SITE_NAME, absoluteUrl } from '@/lib/site';

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c') }} />;
}

/** Where a page sits, for search results. Each entry is a name and a path. */
export function Breadcrumbs({ trail }: { trail: [string, string][] }) {
  const items = [[SITE_NAME, '/'] as [string, string], ...trail];
  return <JsonLd data={{ '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absoluteUrl(path) })) }} />;
}

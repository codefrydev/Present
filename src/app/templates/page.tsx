import Link from 'next/link';
import { SitePage } from '@/components/site/Frame';
import { Breadcrumbs, JsonLd } from '@/components/site/JsonLd';
import { TemplateStill } from '@/components/site/TemplateStill';
import { buttonStyle } from '@/components/ui/styles';
import { absoluteUrl, pageMetadata } from '@/lib/site';
import { TEMPLATES } from '@/templates';

export const metadata = pageMetadata({ title: 'Zooming presentation templates', description: 'Free templates for zooming presentations: software architecture, product walkthroughs, a plant cell lesson and powers of ten. Open a copy and edit it in your browser.', path: '/templates/' });

export default function TemplatesPage() {
  return (
    <SitePage>
      <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
        <Breadcrumbs trail={[['Templates', '/templates/']]} />
        <JsonLd data={{ '@type': 'ItemList', itemListElement: TEMPLATES.filter((t) => t.slug !== 'blank').map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: absoluteUrl(`/templates/${t.slug}/`) })) }} />
        <h1 className="text-[32px] leading-tight font-bold tracking-[-0.01em]">Templates</h1>
        <p className="mt-2 max-w-[36rem] text-ink-2">Opening one makes a copy in your browser. Change anything; the original stays here.</p>
        <ul className="mt-8 border-t border-rule">
          {TEMPLATES.map((t) => (
            <li key={t.slug} className="grid gap-x-8 gap-y-4 border-b border-rule py-7 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
              <Link href={`/templates/${t.slug}/`} aria-label={`Preview ${t.name}`} className="block self-start border border-rule-2 hover:border-ink"><TemplateStill slug={t.slug} /></Link>
              <div>
                <h2 className="text-[22px] leading-tight font-semibold"><Link href={`/templates/${t.slug}/`} className="hover:underline">{t.name}</Link></h2>
                <p className="mt-2 max-w-[36rem]">{t.summary}</p>
                <p className="mt-2 max-w-[36rem] text-ink-2">{t.about}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/studio/?template=${t.slug}`} className={buttonStyle('solid')}>Open a copy</Link>
                  {t.slug !== 'blank' && <Link href={`/present/?template=${t.slug}`} className={buttonStyle('plain')}>Present it</Link>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SitePage>
  );
}

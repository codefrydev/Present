import Link from 'next/link';
import { DeckStage } from '@/components/site/DeckStage';
import { SitePage } from '@/components/site/Frame';
import { JsonLd } from '@/components/site/JsonLd';
import { TemplateStill } from '@/components/site/TemplateStill';
import { buttonStyle } from '@/components/ui/styles';
import { AUTHOR, SITE_DESCRIPTION, SITE_NAME, absoluteUrl, pageMetadata } from '@/lib/site';
import { TEMPLATES } from '@/templates';

export const metadata = pageMetadata({ path: '/' });

const org = { '@type': 'Organization', '@id': `${AUTHOR.url}/#organization`, name: AUTHOR.name, url: AUTHOR.url };
const jsonLd = {
  '@graph': [
    org,
    { '@type': 'WebSite', '@id': absoluteUrl('/#website'), name: SITE_NAME, url: absoluteUrl('/'), inLanguage: 'en', publisher: { '@id': org['@id'] } },
    {
      '@type': 'WebApplication',
      name: SITE_NAME,
      url: absoluteUrl('/'),
      description: SITE_DESCRIPTION,
      image: absoluteUrl('/og/home.png'),
      applicationCategory: 'DesignApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      featureList: ['Infinite canvas', 'Slides nested at any scale', 'Speaker notes window', 'Offline HTML export', 'PNG export', 'Touch editing'],
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@id': org['@id'] },
    },
  ],
};

/** One drawing, seen from five depths. Slide numbers in the plant cell deck. */
const DEPTHS: [number, string, string][] = [
  [0, 'The cell', 'Everything on one slide, so the class sees how the parts fit together.'],
  [1, 'Its nucleus', 'Fly into the brown spot and there is a full slide waiting inside it.'],
  [2, 'A chloroplast', 'Back out, across, and in again. Nobody loses their place on the way.'],
  [3, 'Its grana', 'A slide inside a slide inside a slide.'],
  [4, 'A question', 'Parked in a corner of the first slide until you need it.'],
];

export default function Home() {
  return (
    <SitePage>
      <JsonLd data={jsonLd} />
      <section className="mx-auto max-w-[1240px] px-4 pt-8 pb-14 sm:px-6 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <h1 className="max-w-[17ch] text-[clamp(2.1rem,5.2vw,3.9rem)] leading-[1.04] font-bold tracking-[-0.02em]">Put the detail inside the big picture</h1>
          <div className="max-w-[27rem]">
            <p className="text-[17px] leading-snug text-ink-2">Draw slides inside other slides, as small as you like, and fly between them. This deck goes from the Earth to a hydrogen atom, all at true scale.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/studio/?template=blank" className={buttonStyle('solid')}>Start a deck</Link>
              <Link href="/studio/?template=scale" className={buttonStyle('plain')}>Open this one in the studio</Link>
            </div>
          </div>
        </div>
        <DeckStage slug="scale" className="mt-8 h-[21rem] sm:h-[min(38rem,74dvh)] sm:min-h-[24rem]" />
      </section>

      <section className="border-y border-rule bg-panel">
        <div className="mx-auto max-w-[1240px] px-4 py-14 sm:px-6">
          <h2 className="max-w-[24ch] text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.01em]">Five slides, one drawing</h2>
          <p className="mt-3 max-w-[38rem] text-ink-2">Ordinary slides replace one another. These sit where they belong in a single drawing, so moving to the next one also shows how the two are related.</p>
          <ol className="mt-9 border-l-2 border-ink">
            {DEPTHS.map(([slide, title, body], i) => (
              <li key={title} className="relative grid gap-x-8 gap-y-3 pb-8 pl-6 last:pb-0 sm:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] sm:items-center">
                <span aria-hidden className="absolute top-[4.9rem] left-0 h-0.5 w-4 bg-ink" />
                <TemplateStill slug="plant-cell" slide={slide} className="border border-rule-2" />
                <div style={{ marginLeft: `calc(${[0, 1, 1, 2, 1][i]} * clamp(0rem, 3vw, 2.5rem))` }}>
                  <h3 className="text-[19px] font-semibold">{title}</h3>
                  <p className="mt-1 max-w-[30rem] text-ink-2">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-[1240px] px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.01em]">Start from one of these</h2>
          <Link href="/templates/" className="text-route underline underline-offset-3">All templates</Link>
        </div>
        <div className="mt-7 grid gap-x-6 gap-y-9 md:grid-cols-[1.35fr_1fr]">
          {TEMPLATES.filter((t) => t.slug === 'architecture' || t.slug === 'walkthrough').map((t) => (
            <Link key={t.slug} href={`/templates/${t.slug}/`} className="group flex flex-col">
              <TemplateStill slug={t.slug} width={760} className="border border-rule-2 group-hover:border-ink" />
              <h3 className="mt-3 text-[18px] font-semibold group-hover:underline">{t.name}</h3>
              <p className="text-ink-2">{t.summary}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-t border-rule">
        <div className="mx-auto grid max-w-[1240px] gap-x-16 gap-y-6 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.4fr]">
          <h2 className="max-w-[18ch] text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.01em]">When a zooming presentation helps</h2>
          <div className="max-w-[38rem] space-y-4 text-[16.5px]">
            <p>A zooming presentation puts everything on one infinite canvas and moves a camera around it, instead of swapping one page for the next. The audience can see where each part belongs.</p>
            <p>It suits subjects made of parts inside parts: a software system, a map, a building, a cell, a product screen, a plan that breaks down into smaller plans.</p>
            <p>It is a poor fit for a list you read from top to bottom. If the slides have no natural place in one picture, an ordinary slide deck is quicker to make.</p>
          </div>
        </div>
      </section>

      <section className="border-t border-rule bg-panel">
        <div className="mx-auto grid max-w-[1240px] gap-x-16 gap-y-6 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.4fr]">
          <h2 className="max-w-[16ch] text-[clamp(1.6rem,3vw,2.3rem)] leading-tight font-bold tracking-[-0.01em]">Your decks stay on your device</h2>
          <div className="max-w-[38rem] space-y-4 text-[16.5px]">
            <p>There is no account and no server. Decks are saved in this browser as you work, and nothing you make is uploaded.</p>
            <p>That also means clearing your browser’s site data deletes them, and another computer will not have them. Export a deck file to keep a backup or to move it.</p>
            <p>To share a deck, export it as a web page. You get one HTML file that plays anywhere, including on a laptop with no connection. <Link href="/docs/#share" className="text-route underline underline-offset-3">How sharing works</Link></p>
          </div>
        </div>
      </section>
    </SitePage>
  );
}

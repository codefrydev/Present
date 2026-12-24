import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeckStage } from '@/components/site/DeckStage';
import { SitePage } from '@/components/site/Frame';
import { Breadcrumbs } from '@/components/site/JsonLd';
import { buttonStyle } from '@/components/ui/styles';
import type { SlideNode } from '@/engine/types';
import { pageMetadata } from '@/lib/site';
import { TEMPLATES, findTemplate } from '@/templates';

export const dynamicParams = false;
export const generateStaticParams = () => TEMPLATES.map((t) => ({ slug: t.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = findTemplate((await params).slug);
  // The blank deck has nothing on its page worth finding in a search.
  const blank = t?.slug === 'blank';
  return t ? pageMetadata({ ...t.seo, path: `/templates/${t.slug}/`, index: !blank, image: blank ? undefined : t.slug }) : {};
}

export default async function TemplatePage({ params }: Props) {
  const t = findTemplate((await params).slug);
  if (!t) notFound();
  const { scene } = t.build();
  const slides = scene.slideOrder.map((id) => scene.nodes.find((n): n is SlideNode => n.id === id && n.type === 'slide')!);
  return (
    <SitePage>
      <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
        <Breadcrumbs trail={[['Templates', '/templates/'], [t.name, `/templates/${t.slug}/`]]} />
        <p className="text-[14px]"><Link href="/templates/" className="text-route underline underline-offset-3">Templates</Link></p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.01em]">{t.name}</h1>
            <p className="mt-1.5 max-w-[38rem] text-ink-2">{t.about}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/present/?template=${t.slug}`} className={buttonStyle('plain')}>Present it</Link>
            <Link href={`/studio/?template=${t.slug}`} className={buttonStyle('solid')}>Open a copy</Link>
          </div>
        </div>
        <DeckStage slug={t.slug} className="mt-6 h-[21rem] sm:h-[min(40rem,72dvh)] sm:min-h-[22rem]" />
        {slides.length > 1 && (
          <section className="mt-10">
            <h2 className="text-[20px] font-semibold">Slides and speaker notes</h2>
            <ol className="mt-3 border-t border-rule">
              {slides.map((s, i) => (
                <li key={s.id} className="grid gap-x-6 gap-y-1 border-b border-rule py-3 sm:grid-cols-[2rem_12rem_1fr]">
                  <span className="text-ink-2 tabular-nums max-sm:hidden">{i + 1}</span>
                  <span className="font-semibold">{s.title}</span>
                  <span className="max-w-[40rem] text-ink-2">{s.notes}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </SitePage>
  );
}

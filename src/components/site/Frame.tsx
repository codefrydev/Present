import Link from 'next/link';
import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { AUTHOR, PRIVACY_URL, SITE_NAME } from '@/lib/site';
import { CookieSettings } from './Analytics';
import { CodefrydevLogo } from './CodefrydevLogo';

const NAV: [string, string][] = [['/templates/', 'Templates'], ['/docs/', 'Guide'], ['/decks/', 'Your decks']];

/** Three frames, each inside the last: what the product does. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="1.5" y="4.5" width="21" height="15" stroke="currentColor" strokeWidth="2" />
      <rect x="11" y="10.5" width="8.5" height="6" stroke="currentColor" strokeWidth="1.5" />
      <rect x="15.4" y="13.2" width="2.8" height="2" fill="var(--c-mark)" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-rule bg-panel">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-1 px-4 sm:px-6">
        <Link href="/" className="mr-auto flex items-center gap-2.5 text-[17px] font-semibold whitespace-nowrap"><Mark />{SITE_NAME}</Link>
        <nav aria-label="Main" className="flex items-center">
          {NAV.map(([href, label], i) => (
            <Link key={href} href={href} className={`rounded-md px-3 py-2 text-[15px] whitespace-nowrap hover:bg-sunk ${i < 2 ? 'max-sm:hidden' : ''}`}>{label}</Link>
          ))}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-rule bg-panel">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-6 text-[14px] sm:px-6">
        <a href={AUTHOR.url} className="mr-auto flex items-center gap-2 hover:underline"><CodefrydevLogo className="size-7" />Made by {AUTHOR.name}</a>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {NAV.map(([href, label]) => <Link key={href} href={href} className="hover:underline">{label}</Link>)}
          <Link href="/docs/#storage" className="hover:underline">Where decks are stored</Link>
          <a href={PRIVACY_URL} className="hover:underline">Privacy</a>
          <CookieSettings className="hover:underline" />
        </nav>
      </div>
    </footer>
  );
}

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="absolute -top-12 left-2 z-50 rounded-md bg-ink px-3 py-2 text-paper focus:top-2">Skip to content</a>
      <SiteHeader />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}

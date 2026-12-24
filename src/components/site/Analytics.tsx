'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/controls';
import { GA_ID, getConsent, onConsent, setConsent, trackPage, type Consent } from '@/lib/analytics';
import { PRIVACY_URL } from '@/lib/site';

const useConsent = () => useSyncExternalStore<Consent | 'unknown'>(onConsent, getConsent, () => 'unknown');

/** Counts page views once allowed to, and asks for that where it will not be in the way. */
export function Analytics() {
  const path = usePathname();
  const consent = useConsent();
  useEffect(() => {
    if (consent === 'accepted') trackPage();
  }, [path, consent]);

  // Never over someone's slides, and not while they are working on them.
  const busy = /^\/(studio|present)\b/.test(path);
  if (!GA_ID || consent !== null || busy) return null;
  return (
    <section aria-label="Cookies" className="fixed inset-x-0 bottom-0 z-40 border-t border-rule-2 bg-panel pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-6 gap-y-2.5 px-4 py-3 sm:px-6">
        <p className="max-w-[46rem] flex-1 basis-72 text-[15px] leading-snug">
          May we count your visit? Google Analytics would set a cookie and tell us which pages get used. It is never told anything about your decks. <a href={PRIVACY_URL} className="text-route underline underline-offset-3">Privacy policy</a>
        </p>
        <div className="flex gap-2">
          <Button onClick={() => setConsent('declined')}>No thanks</Button>
          <Button onClick={() => setConsent('accepted')}>Yes, that’s fine</Button>
        </div>
      </div>
    </section>
  );
}

/** Lets a visitor change their answer. */
export function CookieSettings({ className }: { className?: string }) {
  if (!GA_ID) return null;
  return <button type="button" onClick={() => setConsent(null)} className={className}>Cookie settings</button>;
}

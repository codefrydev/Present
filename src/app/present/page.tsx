import { Suspense } from 'react';
import { Present, PresentFallback } from '@/components/present/Present';
import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata({ title: 'Present', description: 'Play a deck.', path: '/present/', index: false });

export default function PresentPage() {
  return (
    <Suspense fallback={<PresentFallback />}>
      <Present />
    </Suspense>
  );
}

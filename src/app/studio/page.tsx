import { Suspense } from 'react';
import { Studio, StudioFallback } from '@/components/studio/Studio';
import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata({ title: 'Studio', description: 'Edit a deck.', path: '/studio/', index: false });

export default function StudioPage() {
  return (
    <Suspense fallback={<StudioFallback />}>
      <Studio />
    </Suspense>
  );
}

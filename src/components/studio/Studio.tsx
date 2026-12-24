'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { buttonStyle } from '@/components/ui/styles';
import { AssetCache } from '@/engine/assets';
import { track } from '@/lib/analytics';
import { assetIds, listDecks, loadDeck, type DeckRecord } from '@/storage/db';
import { importDeck } from '@/storage/files';
import { findTemplate } from '@/templates';
import { loadAssets } from '@/storage/open';
import { Workspace } from './Workspace';

type Status = { kind: 'loading' } | { kind: 'missing' } | { kind: 'blocked' } | { kind: 'ready'; record: DeckRecord; assets: AssetCache };

async function openDeck(id: string): Promise<Status> {
  const record = await loadDeck(id);
  if (!record) return { kind: 'missing' };
  const assets = new AssetCache();
  await loadAssets(assets, assetIds(record.scene));
  return { kind: 'ready', record, assets };
}

/** Opens ?deck=, or makes one from ?template=, or falls back to the latest deck. */
export function Studio() {
  const params = useSearchParams();
  const router = useRouter();
  const deck = params.get('deck');
  const template = params.get('template');
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const creating = useRef(false);

  useEffect(() => {
    const fail = () => setStatus({ kind: 'blocked' });
    if (deck) {
      let alive = true;
      openDeck(deck).then((s) => alive && setStatus(s), fail);
      return () => {
        alive = false;
      };
    }
    // Development mounts twice; one visit should still make one deck.
    if (creating.current) return;
    creating.current = true;
    const pick = async () => {
      const latest = template ? undefined : (await listDecks())[0];
      const from = findTemplate(template) ?? findTemplate('blank')!;
      if (!latest) track('deck_create', { template: from.slug });
      const id = latest?.id ?? (await importDeck(from.build())).id;
      router.replace(`/studio/?deck=${id}`);
    };
    pick().catch(fail).finally(() => (creating.current = false));
  }, [deck, template, router]);

  if (status.kind === 'ready') {
    const { record, assets } = status;
    return <Workspace key={`${record.id}:${record.rev}`} record={record} assets={assets} onReload={() => void openDeck(record.id).then(setStatus)} />;
  }
  if (status.kind === 'loading') return <StudioFallback />;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="text-[26px] leading-tight font-semibold">{status.kind === 'missing' ? 'This deck is not in this browser' : 'This browser is blocking storage'}</h1>
      <p className="text-ink-2">
        {status.kind === 'missing'
          ? 'Decks stay on the device and browser where they were made. If you have its deck file, import it from the decks page.'
          : 'Decks are kept in your browser’s own storage, which is switched off here. Allow site data for this page, or leave the private window, then reload.'}
      </p>
      <p className="mt-2"><Link href="/decks/" className={buttonStyle('solid')}>Go to your decks</Link></p>
    </main>
  );
}

export function StudioFallback() {
  return <main className="flex h-dvh items-center justify-center text-ink-2"><p role="status">Opening the deck</p></main>;
}

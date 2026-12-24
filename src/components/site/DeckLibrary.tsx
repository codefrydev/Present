'use client';

import { Copy, Download, Ellipsis, FileUp, PencilLine, Play, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Dialog, IconButton, Menu, MenuItem, TextInput } from '@/components/ui/controls';
import { buttonStyle } from '@/components/ui/styles';
import { deleteDeck, duplicateDeck, listDecks, loadDeck, renameDeck, sweepAssets, type DeckMeta } from '@/storage/db';
import { buildDeckFile, download, fileName, importDeckText } from '@/storage/files';

const when = (t: number) => {
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const d = new Date(t);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `Today, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};

export function DeckLibrary() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [decks, setDecks] = useState<DeckMeta[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState<DeckMeta | null>(null);

  const refresh = useCallback(() => listDecks().then(setDecks, () => setProblem('This browser is blocking storage, so decks cannot be shown or saved. Allow site data for this page, or leave the private window.')), []);
  useEffect(() => {
    void refresh();
    void sweepAssets().catch(() => {});
    const again = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [refresh]);

  const run = (job: () => Promise<unknown>) => () => {
    setProblem(null);
    job().then(refresh, (e: unknown) => setProblem(e instanceof Error ? e.message : 'That did not work. Try again.'));
  };
  const importFiles = (files: File[]) =>
    run(async () => {
      let last = '';
      for (const f of files) last = (await importDeckText(await f.text())).id;
      if (files.length === 1 && last) router.push(`/studio/?deck=${last}`);
    })();
  const exportDeck = async (id: string) => {
    const d = await loadDeck(id);
    if (d) download(new Blob([JSON.stringify(await buildDeckFile(d.title, d.scene))], { type: 'application/json' }), `${fileName(d.title)}.json`);
  };

  return (
    <div
      className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-[32px] leading-tight font-bold tracking-[-0.01em]">Your decks</h1>
        <Button onClick={() => picker.current?.click()}><FileUp size={16} aria-hidden />Import</Button>
        <Link href="/studio/?template=blank" className={buttonStyle('solid')}><Plus size={16} aria-hidden />New deck</Link>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          multiple
          hidden
          aria-label="Choose deck files"
          onChange={(e) => {
            importFiles([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
      </div>
      {problem && <p role="alert" className="mt-5 border-l-3 border-warn bg-panel px-3 py-2.5 text-warn">{problem}</p>}

      {decks?.length === 0 && (
        <div className="mt-8 max-w-[34rem] border-t border-rule pt-6">
          <p className="text-[17px]">Nothing here yet. Start with a blank deck, or <Link href="/templates/" className="text-route underline underline-offset-3">pick a template</Link>.</p>
          <p className="mt-2 text-ink-2">If you have a deck file from another device, import it or drop it on this page.</p>
        </div>
      )}

      {decks && decks.length > 0 && (
        <>
          <ul className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-x-6 gap-y-8">
            {decks.map((d) => {
              const title = d.title || 'Untitled deck';
              return (
                <li key={d.id} className="flex flex-col">
                  <Link href={`/studio/?deck=${d.id}`} aria-label={`Edit ${title}`} className="block border border-rule-2 bg-panel hover:border-ink">
                    <Thumb blob={d.thumb} />
                  </Link>
                  <div className="mt-2 flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[16px] font-semibold"><Link href={`/studio/?deck=${d.id}`} tabIndex={-1} className="hover:underline">{title}</Link></h2>
                      <p className="text-[14px] text-ink-2">{d.slides} {d.slides === 1 ? 'slide' : 'slides'}, {when(d.updatedAt).replace(/^(Just|Today)/, (m) => m.toLowerCase())}</p>
                    </div>
                    {d.slides > 0 && <Link href={`/present/?deck=${d.id}`} aria-label={`Present ${title}`} title="Present" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-sunk"><Play size={16} aria-hidden /></Link>}
                    <Menu label={`Actions for ${title}`} align="right" trigger={(p) => <IconButton icon={Ellipsis} label={`Actions for ${title}`} {...p} />}>
                      <MenuItem onClick={() => setRenaming({ id: d.id, title: d.title })}><span className="flex items-center gap-2.5"><PencilLine size={15} aria-hidden />Rename</span></MenuItem>
                      <MenuItem onClick={run(() => duplicateDeck(d.id))}><span className="flex items-center gap-2.5"><Copy size={15} aria-hidden />Duplicate</span></MenuItem>
                      <MenuItem onClick={run(() => exportDeck(d.id))}><span className="flex items-center gap-2.5"><Download size={15} aria-hidden />Export deck file</span></MenuItem>
                      <MenuItem onClick={() => setDeleting(d)}><span className="flex items-center gap-2.5 text-warn"><Trash2 size={15} aria-hidden />Delete</span></MenuItem>
                    </Menu>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-10 max-w-[44rem] border-t border-rule pt-4 text-[14px] text-ink-2">These decks are stored only in this browser. Clearing its site data deletes them, so export a deck file for anything you would miss.</p>
        </>
      )}

      {renaming && (
        <Dialog
          title="Rename deck"
          onClose={() => setRenaming(null)}
          actions={
            <>
              <Button onClick={() => setRenaming(null)}>Cancel</Button>
              <Button tone="solid" onClick={() => { run(() => renameDeck(renaming.id, renaming.title.trim()))(); setRenaming(null); }}>Rename</Button>
            </>
          }
        >
          <TextInput label="Title" value={renaming.title} onChange={(title) => setRenaming({ ...renaming, title })} />
        </Dialog>
      )}
      {deleting && (
        <Dialog
          title={`Delete “${deleting.title || 'Untitled deck'}”?`}
          onClose={() => setDeleting(null)}
          actions={
            <>
              <Button onClick={() => setDeleting(null)}>Keep it</Button>
              <Button tone="danger" onClick={() => { run(() => deleteDeck(deleting.id))(); setDeleting(null); }}>Delete deck</Button>
            </>
          }
        >
          <p>This cannot be undone. There is no copy anywhere else unless you exported one.</p>
        </Dialog>
      )}
    </div>
  );
}

function Thumb({ blob }: { blob: Blob | null }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!blob || !img.current) return;
    const url = URL.createObjectURL(blob);
    img.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  // eslint-disable-next-line @next/next/no-img-element -- a local blob; there is nothing to optimise
  return <div className="aspect-video overflow-hidden">{blob && <img ref={img} alt="" className="size-full object-cover" />}</div>;
}

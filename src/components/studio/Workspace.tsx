'use client';

import { ArrowLeft, Download, Layers, PanelLeft, PanelRight, Play, Redo2, SlidersHorizontal, Undo2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Button, Check, Dialog, IconButton, Menu, MenuItem } from '@/components/ui/controls';
import { DepthRuler } from '@/components/ui/DepthRuler';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { Editor } from '@/editor/editor';
import { Input, type WheelMode } from '@/editor/input';
import { handleKey, typing } from '@/editor/keys';
import type { AssetCache } from '@/engine/assets';
import { Scene } from '@/engine/scene';
import { stillBlob } from '@/engine/still';
import type { Point, TextNode } from '@/engine/types';
import { track } from '@/lib/analytics';
import { cx } from '@/lib/cx';
import { useEditorVersion, useMedia } from '@/lib/hooks';
import { BASE_PATH } from '@/lib/site';
import { Autosave, type SaveState } from '@/storage/autosave';
import { setThumb, type DeckRecord } from '@/storage/db';
import { buildDeckFile, download, fileName, storeImage } from '@/storage/files';
import { fitTexts, loadAssets } from '@/storage/open';
import { parseClip } from '@/storage/schema';
import { Inspector } from './Inspector';
import { SlidePath } from './SlidePath';
import { TextOverlay } from './TextOverlay';
import { ToolStrip } from './ToolStrip';

const WHEEL_KEY = 'zui-canvas:wheel';
const CLIP_TYPE = 'application/x-zui-canvas';

interface Live {
  ed: Editor;
  input: Input;
  save: Autosave;
  wheel: WheelMode;
}

export function Workspace({ record, assets, onReload }: { record: DeckRecord; assets: AssetCache; onReload: () => void }) {
  const router = useRouter();
  const wide = useMedia('(min-width: 900px)');
  const canvas = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const titleRef = useRef(record.title);
  const [title, setTitle] = useState(record.title);
  const [live, setLive] = useState<Live | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [toast, setToast] = useState<string | null>(null);
  const [panels, setPanels] = useState({ left: true, right: true });
  const [sheet, setSheet] = useState<'slides' | 'style' | null>(null);
  const [askHtml, setAskHtml] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.title = `${title || 'Untitled deck'} | ZUI Canvas`;
  }, [title]);

  // The editor lives as long as the canvas does.
  useEffect(() => {
    const el = canvas.current!;
    const scene = Scene.from(record.scene);
    fitTexts(scene);
    const ed = new Editor(el, scene, assets);
    const input = new Input(ed, el);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const takeThumb = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const first = scene.slideOrder[0];
        const blob = first ? await stillBlob(scene, first, assets, 640) : null;
        if (blob) await setThumb(record.id, blob).catch(() => {});
      }, 1200);
    };
    const save = new Autosave(record.id, record.rev, () => ({ title: titleRef.current, scene: scene.toData() }), (s) => {
      setSaveState(s);
      if (s === 'saved') takeThumb();
    });
    if (record.rev === 1) takeThumb();
    ed.notify = setToast;
    ed.onChange = () => save.touch();
    if (scene.slideOrder[0]) ed.view.jumpToNode(scene.slideOrder[0]);
    try {
      if (localStorage.getItem('zui-canvas:debug')) Object.assign(window, { zui: ed });
      if (localStorage.getItem(WHEEL_KEY) === 'pan') input.wheelMode = 'pan';
    } catch {
      // Storage can be blocked. The defaults work.
    }
    setLive({ ed, input, save, wheel: input.wheelMode });
    return () => {
      ed.finishText();
      ed.commit();
      save.dispose();
      input.destroy();
      ed.destroy();
      setLive(null);
    };
  }, [record, assets]);

  const insertImages = useCallback(async (files: Iterable<File>, at?: Point) => {
    if (!live) return;
    let n = 0;
    for (const f of files) {
      try {
        const a = await storeImage(f, f.name.replace(/\.[^.]+$/, '') || 'Image');
        await loadAssets(assets, [a.id]);
        const img = assets.get(a.id);
        if (!img?.ready) throw new Error(`${f.name} could not be opened as an image.`);
        const p = at ?? { x: live.ed.view.vw / 2, y: live.ed.view.vh / 2 };
        live.ed.addImage(a.id, a.name, img.w, img.h, { x: p.x + n * 24, y: p.y + n * 24 });
        n++;
      } catch (e) {
        setToast(e instanceof Error ? e.message : 'That image could not be added.');
      }
    }
  }, [live, assets]);

  const present = useCallback(async () => {
    if (!live) return;
    const { ed, save } = live;
    if (ed.scene.slideOrder.length === 0) {
      setToast('Add a slide before presenting.');
      return;
    }
    ed.finishText();
    await save.flush();
    const n = Math.max(0, ed.scene.slideOrder.indexOf(ed.activeSlide?.id ?? '')) + 1;
    router.push(`/present/?deck=${record.id}&slide=${n}`);
  }, [live, record.id, router]);

  useEffect(() => {
    if (!live) return;
    const { ed, input, save } = live;
    const abort = new AbortController();
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => window.addEventListener(type, fn, { signal: abort.signal });
    on('keydown', (e) => {
      if (handleKey(e, ed, input, present)) e.preventDefault();
    });
    on('keyup', (e) => e.key === ' ' && input.holdSpace(false));
    on('blur', () => input.holdSpace(false));
    const take = (e: ClipboardEvent, cut: boolean) => {
      if (typing(e.target) || !e.clipboardData) return;
      const clip = cut ? ed.cut() : ed.copy();
      if (!clip) return;
      e.preventDefault();
      e.clipboardData.setData(CLIP_TYPE, JSON.stringify(clip));
      e.clipboardData.setData('text/plain', clip.nodes.filter((n): n is TextNode => n.type === 'text').map((n) => n.text).join('\n\n'));
    };
    on('copy', (e) => take(e, false));
    on('cut', (e) => take(e, true));
    on('paste', async (e) => {
      const data = e.clipboardData;
      if (typing(e.target) || !data) return;
      e.preventDefault();
      const own = data.getData(CLIP_TYPE);
      const images = [...data.files].filter((f) => f.type.startsWith('image/'));
      const text = data.getData('text/plain').trim();
      if (own) {
        const clip = parseClip(own);
        if (!clip) return;
        await loadAssets(assets, clip.nodes.flatMap((n) => (n.type === 'image' ? [n.assetId] : [])));
        ed.pasteFrom(own, clip);
      } else if (images.length) await insertImages(images);
      else if (text) ed.addText(text);
    });
    on('beforeunload', (e) => {
      if (save.state === 'failed' || save.state === 'conflict') e.preventDefault();
    });
    return () => abort.abort();
  }, [live, assets, insertImages, present]);

  const run = (job: () => Promise<unknown>) => () =>
    void job().catch((e: unknown) => setToast(e instanceof Error ? e.message : 'The export did not work.'));
  const exportFile = async () => {
    if (!live) return;
    const file = await buildDeckFile(title, live.ed.scene.toData());
    track('deck_export', { format: 'deck_file' });
    download(new Blob([JSON.stringify(file)], { type: 'application/json' }), `${fileName(title)}.json`);
  };
  const exportHtml = async (notes: boolean) => {
    if (!live) return;
    const [{ buildStandaloneHtml }, viewer, file] = await Promise.all([
      import('@/export/html'),
      fetch(`${BASE_PATH}/viewer/viewer.js`).then((r) => (r.ok ? r.text() : Promise.reject(new Error('The player could not be loaded. Check your connection and try again.')))),
      buildDeckFile(title, live.ed.scene.toData()),
    ]);
    track('deck_export', { format: 'web_page' });
    download(new Blob([buildStandaloneHtml(file, viewer, notes)], { type: 'text/html' }), `${fileName(title)}.html`);
  };
  const exportMenu = live && (
    <Tracked ed={live.ed}>{() => (
    <Menu label="Export" align="right" trigger={(p) => (wide ? <Button tone="quiet" {...p}><Download size={16} aria-hidden />Export</Button> : <IconButton icon={Download} label="Export" {...p} />)}>
      <MenuItem onClick={() => setAskHtml(true)} detail="Plays anywhere, even offline">Web page</MenuItem>
      <MenuItem onClick={run(exportFile)} detail="To back up or move to another device">Deck file</MenuItem>
      <MenuItem
        disabled={!live.ed.scene.slideOrder.length}
        detail="One per slide, in a zip"
        onClick={run(async () => {
          await (await import('@/export/png')).exportAllPngs(live.ed.scene, assets, title);
          track('deck_export', { format: 'images' });
        })}
      >
        Images of every slide
      </MenuItem>
      <MenuItem
        disabled={!live.ed.activeSlide}
        detail="PNG, 2560 pixels wide"
        onClick={run(async () => {
          await (await import('@/export/png')).exportSlidePng(live.ed.scene, live.ed.activeSlide!.id, assets);
          track('deck_export', { format: 'image' });
        })}
      >
        Image of this slide
      </MenuItem>
    </Menu>
    )}</Tracked>
  );

  const onDrop = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    void insertImages([...e.dataTransfer.files], { x: e.clientX - r.left, y: e.clientY - r.top });
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-paper">
      <h1 className="sr-only">Studio</h1>
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-rule bg-panel px-1.5">
        <Link href="/decks/" aria-label="All decks" title="All decks" className="inline-flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-sunk"><ArrowLeft size={18} strokeWidth={1.75} aria-hidden /></Link>
        {wide && <IconButton icon={PanelLeft} label={panels.left ? 'Hide slides' : 'Show slides'} active={false} onClick={() => setPanels((p) => ({ ...p, left: !p.left }))} />}
        <input
          aria-label="Deck title"
          value={title}
          placeholder="Untitled deck"
          onChange={(e) => {
            setTitle(e.target.value);
            titleRef.current = e.target.value;
            live?.save.touch();
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="h-9 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 text-[15px] font-semibold text-ellipsis hover:border-rule-2 min-[900px]:max-w-80"
        />
        {live && <SaveNote state={saveState} />}
        <span className="flex-1 max-[899px]:hidden" />
        {live && <UndoButtons ed={live.ed} />}
        {exportMenu}
        {wide && <ThemeToggle />}
        {wide && <IconButton icon={PanelRight} label={panels.right ? 'Hide properties' : 'Show properties'} active={false} onClick={() => setPanels((p) => ({ ...p, right: !p.right }))} />}
        <Button tone="solid" onClick={() => void present()} disabled={!live} title="Present (Ctrl or Cmd+Enter)" className="ml-1 max-[899px]:px-2.5"><Play size={15} aria-hidden /><span className="max-[420px]:sr-only">Present</span></Button>
      </header>

      {live && saveState === 'conflict' && (
        <Banner text="This deck was changed in another tab or on another page. Nothing here is being saved until you choose.">
          <Button onClick={onReload}>Load the other version</Button>
          <Button onClick={() => void live.save.flush(true)}>Keep this version</Button>
        </Banner>
      )}
      {live && saveState === 'failed' && (
        <Banner text="Your browser would not store this deck. It may be out of space, or in a private window. Export it so nothing is lost.">
          <Button onClick={run(exportFile)}>Export deck file</Button>
          <Button onClick={() => void live.save.flush()}>Try again</Button>
        </Banner>
      )}

      <div className="relative flex min-h-0 flex-1">
        {live && (
          <Panel title="Slides" side="left" wide={wide} open={wide ? panels.left : sheet === 'slides'} onClose={() => setSheet(null)}>
            <Tracked ed={live.ed}>{() => <SlidePath ed={live.ed} onDone={wide ? undefined : () => setSheet(null)} />}</Tracked>
          </Panel>
        )}
        {live && wide && <Tracked ed={live.ed}>{() => <ToolStrip ed={live.ed} onImage={() => picker.current?.click()} />}</Tracked>}
        <main className="relative min-w-0 flex-1 overflow-hidden" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          <canvas ref={canvas} tabIndex={-1} aria-label="Deck canvas" className="absolute inset-0 size-full outline-none" />
          {live && <Tracked ed={live.ed}>{() => <CanvasNotes ed={live.ed} />}</Tracked>}
        </main>
        {live && (
          <Tracked ed={live.ed}>
            {(v) => <DepthRuler view={live.ed.view} version={v} current={live.ed.current} onPick={(id) => live.ed.flyToSlide(id)} onFit={() => live.ed.fit('all')} />}
          </Tracked>
        )}
        {live && (
          <Panel title="Properties" side="right" wide={wide} open={wide ? panels.right : sheet === 'style'} onClose={() => setSheet(null)}>
            <Tracked ed={live.ed}>
              {() => (
                <Inspector
                  ed={live.ed}
                  wheel={live.wheel}
                  onWheel={(m) => {
                    live.input.setWheelMode(m);
                    setLive({ ...live, wheel: m });
                    try {
                      localStorage.setItem(WHEEL_KEY, m);
                    } catch {
                      // Not remembered, but it applies now.
                    }
                  }}
                />
              )}
            </Tracked>
          </Panel>
        )}
      </div>

      {live && !wide && (
        <nav aria-label="Editor" className="flex shrink-0 items-center border-t border-rule bg-panel pb-[env(safe-area-inset-bottom)]">
          <IconButton icon={Layers} label="Slides" active={sheet === 'slides'} className="mx-1" onClick={() => setSheet((s) => (s === 'slides' ? null : 'slides'))} />
          <div className="min-w-0 flex-1 border-x border-rule"><Tracked ed={live.ed}>{() => <ToolStrip ed={live.ed} onImage={() => picker.current?.click()} />}</Tracked></div>
          <IconButton icon={SlidersHorizontal} label="Properties" active={sheet === 'style'} className="mx-1" onClick={() => setSheet((s) => (s === 'style' ? null : 'style'))} />
        </nav>
      )}

      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Choose images"
        onChange={(e) => {
          void insertImages([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      {askHtml && <HtmlDialog hasNotes={live?.ed.scene.slideOrder.some((id) => live.ed.scene.slide(id)?.notes) ?? false} onClose={() => setAskHtml(false)} onExport={(notes) => { setAskHtml(false); run(() => exportHtml(notes))(); }} />}
      {toast && (
        <div role="status" className="fixed bottom-20 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-md bg-ink py-2 pr-2 pl-3.5 text-[14px] text-paper shadow-menu min-[900px]:bottom-5">
          {toast}
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)} className="p-1"><X size={15} aria-hidden /></button>
        </div>
      )}
    </div>
  );
}

/** Re-renders its contents whenever the editor changes. */
function Tracked({ ed, children }: { ed: Editor; children: (version: number) => ReactNode }) {
  return children(useEditorVersion(ed));
}

function UndoButtons({ ed }: { ed: Editor }) {
  useEditorVersion(ed);
  return (
    <>
      <IconButton icon={Undo2} label="Undo" keys="Ctrl or Cmd+Z" disabled={!ed.history.canUndo} onClick={() => ed.undo()} />
      <IconButton icon={Redo2} label="Redo" keys="Ctrl or Cmd+Shift+Z" disabled={!ed.history.canRedo} onClick={() => ed.redo()} />
    </>
  );
}

function SaveNote({ state }: { state: SaveState }) {
  const text = { saved: 'Saved in this browser', pending: 'Saving', saving: 'Saving', conflict: 'Not saving', failed: 'Not saved' }[state];
  return (
    <span role="status" data-save={state} className={cx('px-1 text-[13px] whitespace-nowrap max-[1099px]:sr-only', state === 'failed' || state === 'conflict' ? 'text-warn' : 'text-ink-2')}>
      {text}
    </span>
  );
}

function Banner({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-warn bg-panel px-3 py-2 text-[14px]">
      <p className="mr-auto max-w-prose text-warn">{text}</p>
      {children}
    </div>
  );
}

/** A docked column on wide screens and a bottom sheet on narrow ones. */
function Panel({ title, side, wide, open, onClose, children }: { title: string; side: 'left' | 'right'; wide: boolean; open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  if (wide) {
    return <aside aria-label={title} className={cx('flex shrink-0 flex-col bg-panel', side === 'left' ? 'w-[248px] border-r border-rule' : 'w-[272px] border-l border-rule')}>{children}</aside>;
  }
  return (
    <aside aria-label={title} className="absolute inset-x-0 bottom-0 z-20 flex h-[min(24rem,62%)] flex-col border-t border-rule-2 bg-panel shadow-menu">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-rule pr-1 pl-3.5">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <IconButton icon={X} label={`Close ${title.toLowerCase()}`} onClick={onClose} />
      </div>
      {children}
    </aside>
  );
}

function CanvasNotes({ ed }: { ed: Editor }) {
  const empty = !ed.scene.hasContent();
  return (
    <>
      <TextOverlay ed={ed} />
      {empty && (
        <p className="pointer-events-none absolute inset-0 m-auto h-fit max-w-72 text-center text-[15px]" style={{ color: ed.accent }}>
          Nothing here yet. Press S and drag to draw a slide.
        </p>
      )}
      {ed.picking && (
        <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-1 border-b border-rule bg-panel py-1 pr-1 pl-3.5 text-[14px]">
          <span className="mr-auto">{ed.selection.size} selected. Tap to add more.</span>
          <Button tone="quiet" onClick={() => ed.duplicate()}>Duplicate</Button>
          <Button tone="quiet" onClick={() => ed.remove()}>Delete</Button>
          <Button tone="quiet" onClick={() => ed.select([])}>Done</Button>
        </div>
      )}
    </>
  );
}

function HtmlDialog({ hasNotes, onClose, onExport }: { hasNotes: boolean; onClose: () => void; onExport: (notes: boolean) => void }) {
  const [notes, setNotes] = useState(false);
  return (
    <Dialog title="Export as a web page" onClose={onClose} actions={<><Button onClick={onClose}>Cancel</Button><Button tone="solid" onClick={() => onExport(notes)}>Export</Button></>}>
      <p>You get one HTML file with the slides, images and player inside. Send it to anyone, and it opens in their browser without a connection.</p>
      {hasNotes && <div className="mt-3 text-ink"><Check label="Include speaker notes" checked={notes} onChange={setNotes} />{notes && <p className="text-[14px] text-ink-2">Anyone with the file will be able to read them.</p>}</div>}
    </Dialog>
  );
}

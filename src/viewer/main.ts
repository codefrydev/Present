import { AssetCache } from '@/engine/assets';
import { isDark } from '@/engine/color';
import { Player } from '@/engine/player';
import { Scene } from '@/engine/scene';
import { refitText } from '@/engine/text';
import type { TextNode } from '@/engine/types';
import type { DeckFile } from '@/storage/schema';

// Everything an exported deck needs, with no network and no framework.
const deck = JSON.parse(document.getElementById('deck')!.textContent!) as DeckFile;
const scene = Scene.from(deck.scene);
for (const n of scene.nodes.values()) if (n.type === 'text') scene.update<TextNode>(n.id, refitText(n));

const dark = isDark(deck.scene.background);
const [paper, ink, rule] = dark ? ['#182026', '#e4eae8', '#3a474f'] : ['#ffffff', '#1b2430', '#cbd3d1'];

const style = document.createElement('style');
style.textContent = `
html,body{margin:0;height:100%;overflow:hidden;background:${deck.scene.background};font:14px "Helvetica Neue",Arial,sans-serif;color:${ink}}
canvas{position:fixed;inset:0;width:100%;height:100%}
nav{position:fixed;inset:auto 0 0;display:flex;align-items:center;gap:4px;height:44px;padding:0 8px env(safe-area-inset-bottom);background:${paper};border-top:1px solid ${rule};transition:opacity .2s}
nav.idle:not(:focus-within){opacity:0;pointer-events:none}
button{font:inherit;color:inherit;background:none;border:0;border-radius:3px;height:36px;min-width:36px;padding:0 10px;cursor:pointer}
button:hover{background:${rule}}button:disabled{opacity:.35;cursor:default;background:none}
button:focus-visible{outline:2px solid ${dark ? '#84b6ec' : '#1f5fa8'};outline-offset:1px}
b{flex:1;font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 8px;opacity:.8}
span{min-width:56px;text-align:center;font-variant-numeric:tabular-nums}
.read{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media (prefers-reduced-motion:reduce){nav{transition:none}}`;
document.head.append(style);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), props);
const canvas = el('canvas');
canvas.setAttribute('aria-hidden', 'true');
const nav = el('nav');
const read = el('div', { className: 'read' });
read.setAttribute('aria-live', 'polite');
const back = el('button', { textContent: 'Back', type: 'button' });
const count = el('span');
const next = el('button', { textContent: 'Next', type: 'button' });
const name = el('b');
const all = el('button', { textContent: 'Overview', type: 'button' });
const full = el('button', { textContent: 'Full screen', type: 'button' });
nav.append(back, count, next, name, all, full);
document.body.append(canvas, read, nav);

let timer = 0;
const wake = () => {
  nav.classList.remove('idle');
  clearTimeout(timer);
  timer = window.setTimeout(() => nav.classList.add('idle'), 2600);
};

const assets = new AssetCache();
void assets.loadAll(Object.fromEntries(Object.entries(deck.assets).map(([id, a]) => [id, a.src])));
const total = scene.slideOrder.length;
const label = (i: number) => {
  const id = scene.slideOrder[i];
  const slide = scene.slide(id);
  count.textContent = `${total ? i + 1 : 0} of ${total}`;
  name.textContent = slide?.title ?? '';
  back.disabled = i <= 0;
  next.disabled = i >= total - 1;
  const words = id ? scene.childrenOf(id).map((c) => scene.get(c)).filter((n): n is TextNode => n?.type === 'text').map((n) => n.text) : [];
  read.textContent = [`Slide ${i + 1} of ${total}: ${slide?.title ?? ''}`, ...words].join('. ');
  if (total) history.replaceState(null, '', `#${i + 1}`);
};
const player = new Player(canvas, scene, assets, { tapToStep: true, onTouch: wake, onSlide: label });
const go = (i: number) => player.show(Math.max(0, Math.min(total - 1, i)));
const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});

player.index = Math.max(0, Math.min(total - 1, (Number(location.hash.slice(1)) || 1) - 1));
player.show(player.index, false);
label(player.index);
if (!document.documentElement.requestFullscreen) full.remove();

back.onclick = () => player.step(-1);
next.onclick = () => player.step(1);
all.onclick = () => player.overview();
full.onclick = toggleFull;
addEventListener('pointermove', wake);
addEventListener('hashchange', () => go((Number(location.hash.slice(1)) || 1) - 1));
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLButtonElement) return;
  const keys: Record<string, () => void> = {
    ArrowRight: () => player.step(1), ArrowDown: () => player.step(1), PageDown: () => player.step(1), ' ': () => player.step(1), Enter: () => player.step(1),
    ArrowLeft: () => player.step(-1), ArrowUp: () => player.step(-1), PageUp: () => player.step(-1),
    Home: () => go(0), End: () => go(total - 1), o: () => player.overview(), f: toggleFull,
  };
  const fn = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!fn) return;
  e.preventDefault();
  fn();
});
wake();

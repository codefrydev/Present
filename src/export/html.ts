import type { DeckFile } from '@/storage/schema';

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** One HTML file holding the player and the deck. Opens from disk with no network. */
export function buildStandaloneHtml(deck: DeckFile, viewerJs: string, includeNotes: boolean): string {
  const nodes = includeNotes ? deck.scene.nodes : deck.scene.nodes.map((n) => (n.type === 'slide' ? { ...n, notes: '' } : n));
  // "<" is escaped so no text in the deck can close the script element early.
  const json = JSON.stringify({ ...deck, scene: { ...deck.scene, nodes } }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="generator" content="ZUI Canvas">
<title>${escapeHtml(deck.title)}</title>
</head>
<body>
<noscript>This presentation needs JavaScript to run.</noscript>
<script type="application/json" id="deck">${json}</script>
<script>${viewerJs.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`;
}

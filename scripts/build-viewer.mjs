// Bundles the React-free player that gets inlined into exported HTML decks.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/viewer/main.ts'],
  outfile: 'public/viewer/viewer.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2022', 'safari16'],
  alias: { '@': './src' },
  legalComments: 'none',
});

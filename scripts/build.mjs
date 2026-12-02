import { cp, mkdir, rm } from 'node:fs/promises';

const output = new URL('../dist/', import.meta.url);
const siteEntries = [
  'index.html',
  'styles.css',
  'r2-config.css',
  'ambient.js',
  'app.js',
  'corona.js',
  'engine.js',
  'r2-sync.js',
  'scene-runtime.js',
  'share.js',
  'assets',
  'scenes',
  'vendor',
];

await rm(output, { recursive: true, force: true });
await mkdir(output);
await Promise.all(siteEntries.map(entry =>
  cp(new URL('../' + entry, import.meta.url), new URL(entry, output), { recursive: true })
));
console.log('Built the static site in dist/');

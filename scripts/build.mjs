import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { publishMedia } from './media.mjs';

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
const siteEntries = [
  'index.html',
  'styles.css',
  'r2-config.css',
  'ambient.js',
  'app.js',
  'corona.js',
  'engine.js',
  'r2-sync.js',
  'scene-media.js',
  'scene-runtime.js',
  'share.js',
  'assets',
  'scenes',
  'vendor',
];

const cdnFiles = process.argv.includes('--publish-media') ? await publishMedia(root) : null;
await rm(output, { recursive: true, force: true });
await mkdir(output);
await Promise.all(siteEntries.map(entry => {
  const destination = new URL(entry, output);
  if (cdnFiles && Object.hasOwn(cdnFiles, entry)) return writeFile(destination, cdnFiles[entry]);
  if (cdnFiles && entry === 'assets') return;
  return cp(new URL(entry, root), destination, { recursive: true });
}));
console.log('Built the static site in dist/');

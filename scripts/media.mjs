import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cacheControl = 'public, max-age=31536000, immutable';
const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ogg': 'audio/ogg' };
const siteOrigin = 'https://timer.broyustudio.com';
const audioSource = /https:\/\/commons\.wikimedia\.org\/wiki\/Special:Redirect\/file\/([\w.-]+\.ogg)/g;
const scenePath = /assets\/scenes\/([\w.-]+)(?:\?[^"\s]+)?/g;

function fingerprint(bytes) {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 24);
}

async function readRecording(source, filename, directory) {
  if (directory) return readFile(join(directory, filename));
  const response = await fetch(source, {
    signal: AbortSignal.timeout(60000),
    headers: { 'User-Agent': 'BroYu Timer media publisher (https://github.com/winglight/timer)' }
  });
  if (!response.ok) throw new Error(`Could not download ${filename} from Wikimedia (${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}

export async function publishMedia(root) {
  const { MEDIA_CDN_ORIGIN, MEDIA_R2_BUCKET, MEDIA_AUDIO_DIR } = process.env;
  const cdn = URL.parse(MEDIA_CDN_ORIGIN || '');
  if (!cdn || cdn.protocol !== 'https:' || cdn.href !== cdn.origin + '/' || !/^[a-z0-9.-]+$/.test(cdn.hostname) ||
      cdn.origin === siteOrigin || /(?:^|\.)(?:r2\.dev|workers\.dev)$/.test(cdn.hostname) || !MEDIA_R2_BUCKET) {
    throw new Error('Set MEDIA_CDN_ORIGIN to the HTTPS custom domain of MEDIA_R2_BUCKET.');
  }

  const sceneDir = new URL('assets/scenes/', root);
  const [html, ambient, filenames] = await Promise.all([
    readFile(new URL('index.html', root), 'utf8'),
    readFile(new URL('ambient.js', root), 'utf8'),
    readdir(sceneDir)
  ]);
  const sceneURLs = new Map();
  const soundURLs = new Map();
  const staging = await mkdtemp(join(tmpdir(), 'timer-media-'));

  async function upload(kind, filename, bytes) {
    const extension = extname(filename);
    const key = `timer/${kind}/${fingerprint(bytes)}/${filename}`;
    const file = join(staging, filename);
    const url = new URL(key, cdn).href;
    const contentType = types[extension];
    await writeFile(file, bytes);
    await run('wrangler', ['r2', 'object', 'put', `${MEDIA_R2_BUCKET}/${key}`, '--remote',
      '--file', file, '--content-type', contentType, '--cache-control', cacheControl]);

    const response = await fetch(url, {
      method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(20000), headers: { Origin: siteOrigin }
    });
    const directives = response.headers.get('cache-control')?.split(',').map(value => value.trim().toLowerCase()) || [];
    const allowedOrigin = response.headers.get('access-control-allow-origin');
    if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== contentType ||
        !['public', 'max-age=31536000', 'immutable'].every(value => directives.includes(value)) ||
        (allowedOrigin !== '*' && allowedOrigin !== siteOrigin)) {
      throw new Error(`CDN verification failed for ${url} (${response.status}). Check Content-Type, Cache-Control and the R2 CORS policy.`);
    }
    return url;
  }

  try {
    for (const filename of filenames.filter(name => /\.(jpg|png|webp)$/.test(name))) {
      sceneURLs.set(filename, await upload('scenes', filename, await readFile(new URL(filename, sceneDir))));
    }
    for (const [source, filename] of ambient.matchAll(audioSource)) {
      if (soundURLs.has(filename)) continue;
      const bytes = await readRecording(source, filename, MEDIA_AUDIO_DIR);
      if (bytes.toString('ascii', 0, 4) !== 'OggS') throw new Error(`Invalid Ogg audio for ${filename}.`);
      soundURLs.set(filename, await upload('audio', filename, bytes));
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }

  const builtAmbient = ambient.replace(audioSource, (_, filename) => soundURLs.get(filename));
  const builtHtml = html.replace(/<img\b[^>]*>/g, tag =>
    tag.includes('src="assets/scenes/') ? tag.replace('<img', '<img crossorigin="anonymous"') : tag
  ).replace(scenePath, (_, filename) => {
    const url = sceneURLs.get(filename);
    if (!url) throw new Error(`Missing scene media: ${filename}`);
    return url;
  }).replace(/src="ambient\.js(?:\?[^"]*)?"/, `src="ambient.js?v=${fingerprint(builtAmbient)}"`);
  const builtSceneMedia = `const sceneURLs = ${JSON.stringify(Object.fromEntries(sceneURLs), null, 2)};\n` +
    'export function sceneMediaURL(filename) {\n' +
    '  if (!Object.hasOwn(sceneURLs, filename)) throw new Error(`Missing scene media: ${filename}`);\n' +
    '  return sceneURLs[filename];\n' +
    '}\n';

  console.log(`Published ${sceneURLs.size} scene assets and ${soundURLs.size} recordings to ${cdn.origin}`);
  return { 'index.html': builtHtml, 'ambient.js': builtAmbient, 'scene-media.js': builtSceneMedia };
}

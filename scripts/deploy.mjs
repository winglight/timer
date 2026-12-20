import { execFileSync } from 'node:child_process';
import { access, cp, mkdir, mkdtemp, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const officialCDN = 'https://timer-media.broyustudio.com';
const production = URL.parse(process.env.MEDIA_CDN_ORIGIN || '')?.origin === officialCDN;
const shared = resolve(root, process.env.TIMER_SHARED_PLATFORM_DIR || '../shared-platform');
const builder = join(shared, 'scripts/build-static-product.mjs');
const secretsFile = process.env.TIMER_HUB_SECRETS_FILE
  ? resolve(root, process.env.TIMER_HUB_SECRETS_FILE)
  : join(shared, '.secrets/timer-production.json');

if (production) {
  await access(builder).catch(() => {
    throw new Error('Set TIMER_SHARED_PLATFORM_DIR to the BroYu shared-platform checkout for the production Timer site.');
  });
  await access(secretsFile).catch(() => {
    throw new Error('Set TIMER_HUB_SECRETS_FILE to the existing protected Timer account secrets file.');
  });
}

execFileSync(process.execPath, ['scripts/build.mjs', '--publish-media'], { cwd: root, stdio: 'inherit' });

if (!production) {
  execFileSync('wrangler', ['deploy'], { cwd: root, stdio: 'inherit' });
} else {
  // The production Worker also serves BroYu account APIs and assets.
  const staging = await mkdtemp(join(tmpdir(), 'timer-production-'));
  try {
    const source = join(staging, 'source');
    const target = join(staging, 'product');
    await cp(join(root, 'dist'), source, { recursive: true });
    // The shared static builder expects an assets directory in the input.
    await mkdir(join(source, 'assets'), { recursive: true });
    execFileSync(process.execPath, [builder, 'timer', source], {
      cwd: shared,
      env: {
        ...process.env,
        HUB_PRODUCT_BUILD_DIR: target,
        HUB_PRODUCT_WORKER: 'timer',
        HUB_PRODUCT_ORIGIN: 'https://timer.broyustudio.com',
        HUB_ORIGIN: 'https://hub.broyustudio.com'
      },
      stdio: 'inherit'
    });
    await cp(join(source, 'scene-media.js'), join(target, 'assets', 'scene-media.js'));
    await rmdir(join(target, 'assets', 'assets'));
    execFileSync('wrangler', ['deploy', '--config', join(target, 'wrangler.json'), '--keep-vars', '--secrets-file', secretsFile], {
      cwd: root,
      stdio: 'inherit'
    });
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

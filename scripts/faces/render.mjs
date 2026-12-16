// Renders the still face of every avatar from its 3D head into client/src/assets/faces.
// Run after changing a head in client/src/components/finale3d/cast.ts: node scripts/faces/render.mjs
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const client = fileURLToPath(new URL('../../client', import.meta.url));
const load = createRequire(join(client, 'package.json'));
const { chromium } = load('@playwright/test');
const { createServer } = await import(load.resolve('vite').replace(/index\.cjs$/, 'dist/node/index.js'));
const out = join(client, 'src/assets/faces');

const server = await createServer({ root: client, configFile: join(client, 'vite.config.ts'), logLevel: 'error', server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.goto(`${server.resolvedUrls.local[0]}?finale3d=faces`);
  await page.locator('img[data-avatar]').first().waitFor();
  const faces = await page.locator('img[data-avatar]').evaluateAll((images) => images.map((image) => [image.dataset.avatar, image.src.split(',')[1]]));
  mkdirSync(out, { recursive: true });
  for (const old of readdirSync(out)) rmSync(join(out, old));
  for (const [id, data] of faces) writeFileSync(join(out, `${id}.webp`), Buffer.from(data, 'base64'));
  console.log(`wrote ${faces.length} faces`);
} finally {
  await browser.close();
  await server.close();
}

// Regenerates docs/screenshots: plays short games in every mode with scripted players.
// Build first (client and server), then: node scripts/screenshots/capture.mjs
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART } from './art.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'docs/screenshots');
const { chromium } = createRequire(join(root, 'client/package.json'))('@playwright/test');
const PORT = 3311;
// A made-up host name, so no screenshot or QR code carries a real address.
const BASE = `http://party.example:${PORT}`;
const PHONE = { width: 844, height: 390 };
const UPRIGHT = { width: 390, height: 780 };
const NAMES = ['Maya', 'Sam', 'Priya'];

const server = spawn('node', ['server/dist/server.mjs'], {
  cwd: root,
  env: { ...process.env, SUPPOSED_DOG_BIND: `127.0.0.1:${PORT}`, SUPPOSED_DOG_STATIC_DIR: 'client/dist' },
  stdio: 'ignore',
});
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP party.example 127.0.0.1', '--enable-unsafe-swiftshader', ...(process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : [])] });
const frames = mkdtempSync(join(tmpdir(), 'dog-gif-'));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const shot = async (page, name, animations = 'disabled', wait = 700) => {
  await sleep(wait);
  const png = join(frames, `${name}.png`);
  await page.screenshot({ path: png, animations });
  // 256 colors keeps every still small without visible loss on this flat art.
  execFileSync('magick', [png, '-strip', '-resize', '1280x1280>', '-colors', '256', `PNG8:${join(out, `${name}.png`)}`]);
  console.log('captured', name);
};

async function open(viewport, path, mobile) {
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile });
  await context.addInitScript(() => {
    sessionStorage.setItem('supposed-dog-no-fullscreen', '1');
    // Always the 3D finale, even on a slow computer.
    sessionStorage.setItem('supposed-dog-stage', '3d');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.goto(BASE + path);
  return page;
}

async function room(mode) {
  const tv = await open({ width: 1280, height: 720 }, '/', false);
  const code = (await tv.locator('.room-code').first().innerText()).trim();
  const phones = [];
  for (const name of NAMES) {
    const phone = await open(UPRIGHT, `/join/${code}`, true);
    await phone.getByPlaceholder('Your name').fill(name);
    await phone.getByRole('button', { name: 'Join the Party' }).click();
    phones.push(phone);
  }
  // Mode and prompts are chosen on the host phone, the first one to join.
  const [host] = phones;
  if (mode) await host.getByRole('button', { name: mode }).click();
  await host.getByPlaceholder(/Grandma/).fill(Object.keys(ART).join('\n'));
  await host.getByRole('button', { name: 'Use these prompts' }).click();
  await sleep(500);
  return { tv, phones };
}

const close = (game) => Promise.all([game.tv, ...game.phones].map((page) => page.context().close()));

// Draws the doodle with the same controls and pointer events a player uses.
async function draw(page, word, afterStroke) {
  const canvas = page.locator('canvas.draw-canvas');
  await canvas.waitFor();
  const menu = page.locator('.tools-summary');
  // A real tap, so anything covering the button fails the run.
  const toggle = () => menu.click();
  for (const stroke of ART[word]) {
    await toggle();
    const preset = { '#111111': 'black', '#ff595e': 'red', '#ffca3a': 'yellow', '#34d399': 'green', '#1982c4': 'blue', '#6a4c93': 'purple', '#f957a8': 'pink' }[stroke.color];
    if (preset) await page.getByRole('button', { name: `Use ${preset} ink` }).click();
    else await page.getByLabel('Make your own color').fill(stroke.color);
    const bucket = page.getByRole('button', { name: 'Fill with color' });
    if (((await bucket.getAttribute('aria-pressed')) === 'true') !== Boolean(stroke.fill)) await bucket.click();
    await toggle();
    await canvas.evaluate((element, points) => {
      const box = element.getBoundingClientRect();
      const fire = (type, [x, y]) => element.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: 1, pointerType: 'pen', isPrimary: true, buttons: type === 'pointerup' ? 0 : 1,
        clientX: box.left + (box.width * x) / 1024, clientY: box.top + (box.height * y) / 768,
      }));
      fire('pointerdown', points[0]);
      for (let i = 1; i < points.length; i += 1) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 40));
        for (let s = 1; s <= steps; s += 1) fire('pointermove', [ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps]);
      }
      fire('pointerup', points.at(-1));
    }, stroke.points);
    await afterStroke?.();
  }
}

const promptOf = async (page) => {
  const prompt = page.locator('#prompt-text, .prompt').first();
  await prompt.waitFor();
  return (await prompt.innerText()).trim().toLowerCase();
};

async function fakeIt() {
  const game = await room();
  await shot(game.tv, 'tv-lobby');
  await game.phones[1].getByText('Change your face').click();
  await shot(game.phones[1], 'phone-faces');
  await game.phones[1].getByText('Change your face').click();
  await game.tv.getByRole('button', { name: /Start/ }).first().click();
  let first = true;
  const drawRound = async () => {
    for (const phone of game.phones) {
      if (!(await phone.locator('canvas.draw-canvas').count())) continue;
      await phone.setViewportSize(PHONE);
      await draw(phone, await promptOf(phone));
      if (first) {
        await shot(phone, 'phone-drawing');
        await phone.locator('.tools-summary').click();
        await shot(phone, 'phone-colors');
        await phone.locator('.tools-summary').click();
        first = false;
      }
      await phone.getByRole('button', { name: 'Submit Drawing' }).click();
      await phone.setViewportSize(UPRIGHT);
    }
  };
  await sleep(1500);
  await drawRound();
  const fakes = ['a sleepy potato', 'grandma on a scooter', 'spicy cloud', 'angry teapot', 'moon sandwich', 'wizard hat'];
  let used = 0;
  for (let turn = 0; turn < 12; turn += 1) {
    await sleep(1200);
    await drawRound();
    await sleep(800);
    if (await game.tv.getByText(/Final Podium|wins/i).count()) break;
    if (turn === 0) await shot(game.tv, 'tv-guessing');
    for (const phone of game.phones) {
      const title = phone.getByPlaceholder('Invent a title…');
      if (await title.count()) {
        await title.fill(fakes[used++ % fakes.length]);
        await phone.getByRole('button', { name: 'Submit Fake Title' }).click();
      }
    }
    await sleep(1200);
    if (turn === 0) await shot(game.tv, 'tv-voting');
    for (const [i, phone] of game.phones.entries()) {
      const options = phone.locator('.vote-option:not([disabled])');
      if (!(await options.count())) continue;
      // The first voter finds the truth; the others fall for a fake.
      const truth = options.filter({ hasText: new RegExp(`\\b(${Object.keys(ART).join('|')})$`, 'i') });
      await (i < 2 && (await truth.count()) ? truth : options).first().click();
    }
    await sleep(9000);
    if (turn === 0) await shot(game.tv, 'tv-results');
    const next = game.tv.getByRole('button', { name: /Continue|Next|Final/ });
    if (await next.count()) await next.first().click();
  }
  await sleep(8000);
  await finale(game);
  await close(game);
}

// Everyone lobs something, then the screens are caught mid-flight.
async function finale({ tv, phones }) {
  const items = ['Tomatoes', 'Eggs', 'Confetti gun', 'Fireworks'];
  const volley = () => Promise.all(phones.map((phone, i) => phone.getByRole('button', { name: items[i] }).click()));
  await volley();
  await phones[1].getByRole('button', { name: 'Ride a bird' }).click();
  await phones[2].getByRole('button', { name: 'Unleash the cats' }).click();
  await shot(tv, 'tv-final-scores', 'allow', 2100);
  await shot(phones[0], 'phone-final-scores', 'allow', 200);
}

async function liveDraw() {
  const game = await room(/Live Draw/);
  await game.tv.getByRole('button', { name: /Start/ }).first().click();
  await sleep(1500);
  let artist;
  for (const phone of game.phones) if (await phone.getByRole('heading', { name: 'Pick a word to draw' }).count()) artist = phone;
  const word = (await artist.locator('.glass-panel button.btn').first().innerText()).trim().toLowerCase();
  const guessers = game.phones.filter((phone) => phone !== artist);
  await artist.locator('.glass-panel button.btn').first().click();
  await artist.setViewportSize(PHONE);
  let frame = 0;
  const snap = async () => {
    await sleep(250);
    await game.tv.screenshot({ path: join(frames, `live-${String(frame++).padStart(3, '0')}.png`) });
  };
  let strokes = 0;
  await snap();
  await draw(artist, word, async () => {
    strokes += 1;
    if (strokes === 3 || strokes === 6) {
      const phone = guessers[strokes === 3 ? 0 : 1];
      await phone.getByLabel('Your guess').fill(strokes === 3 ? 'potato' : 'pumpkin');
      await phone.getByRole('button', { name: 'Guess' }).click();
    }
    await snap();
    if (strokes === 4) {
      // The paint menu must open with guesses on screen and close from its own cross.
      await artist.locator('.tools-summary').click();
      await artist.getByRole('button', { name: 'Erase an area' }).waitFor();
      if (process.env.PROBE) await artist.screenshot({ path: process.env.PROBE });
      await artist.getByRole('button', { name: 'Close paint menu' }).click();
      await artist.getByRole('button', { name: 'Erase an area' }).waitFor({ state: 'hidden' });
    }
  });
  await shot(guessers[0], 'phone-guessing');
  await guessers[0].getByRole('button', { name: 'Play a sound' }).click();
  await shot(guessers[0], 'phone-sounds');
  await guessers[0].getByRole('button', { name: 'Close sounds' }).click();
  await guessers[0].getByLabel('Your guess').fill(word);
  await guessers[0].getByRole('button', { name: 'Guess' }).click();
  await snap();
  await shot(game.tv, 'tv-live-draw');
  execFileSync('magick', ['-delay', '60', join(frames, 'live-*.png'), '-delay', '300', join(frames, `live-${String(frame - 1).padStart(3, '0')}.png`),
    '-resize', '640x', '-loop', '0', '-layers', 'Optimize', join(out, 'live-draw.gif')]);
  console.log('captured live-draw.gif');
  await close(game);
}

async function drawChain() {
  const game = await room(/Draw Chain/);
  await game.tv.getByRole('button', { name: /Start/ }).first().click();
  const starts = ['car', 'boat', 'snail'];
  for (let step = 0; step < 3; step += 1) {
    await sleep(1500);
    for (const [i, phone] of game.phones.entries()) {
      const text = phone.getByLabel('Your text');
      if (await text.count()) {
        // The last writer sees a drawing and describes it, a little wrongly.
        await text.fill(step === 0 ? `a ${starts[i]}` : ['a very fast snail', 'a car going fishing', 'a pirate balloon'][i]);
        await phone.locator('button[type=submit]').click();
      } else {
        await phone.setViewportSize(PHONE);
        await draw(phone, (await promptOf(phone)).replace(/^a /, ''));
        await phone.getByRole('button', { name: /Submit|Done|Send/ }).click();
        await phone.setViewportSize(UPRIGHT);
      }
    }
  }
  await sleep(1500);
  for (let i = 0; i < 2; i += 1) {
    await game.phones[0].getByRole('button', { name: 'Next' }).click();
    await sleep(500);
  }
  await shot(game.tv, 'tv-draw-chain');
  // On to the vote.
  for (let i = 0; i < 9; i += 1) {
    const next = game.phones[0].getByRole('button', { name: /^(Next|Finish)$/ });
    if (!(await next.count())) break;
    await next.click();
    await sleep(300);
  }
  await game.phones[1].locator('.story-card').first().waitFor();
  await shot(game.tv, 'tv-chain-vote');
  await game.phones[1].locator('.story-card').first().click();
  await game.phones[1].locator('.story-open').waitFor();
  await shot(game.phones[1], 'phone-chain-story');
  await close(game);
}

try {
  await sleep(800);
  for (const play of [fakeIt, liveDraw, drawChain]) if (!process.argv[2] || process.argv[2] === play.name) await play();
} finally {
  await browser.close();
  server.kill();
  rmSync(frames, { recursive: true, force: true });
}

import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import { AVATARS } from '../../shared/avatars';
import { defaultRoomSettings, THROW_ITEMS, type RoomSnapshot, type ThrowItem } from '../src/protocol';
import { expect, test } from './fixtures';
import { assertAllWithinViewport } from './helpers';

// Without a graphics card the browser draws WebGL in software.
test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

const TV = { viewport: { width: 1280, height: 720 } };

interface Show {
  page: Page;
  errors: string[];
  throwItem: (item: ThrowItem, player: number) => void;
  setPhase: (phase: RoomSnapshot['phase']) => void;
}

/** A shared screen showing the finale of a made-up game. `before` runs before the page loads. */
async function openFinale(browser: Browser, baseURL: string | undefined, options: BrowserContextOptions & { players?: number; tied?: boolean }, before?: (page: Page) => Promise<unknown>): Promise<Show> {
  const { players: count = 3, tied = false, ...contextOptions } = options;
  const context = await browser.newContext({ serviceWorkers: 'block', ...contextOptions });
  await context.addInitScript(() => {
    sessionStorage.setItem('supposed-dog-stage', '3d');
    sessionStorage.setItem('supposed-dog-no-fullscreen', '1');
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await before?.(page);
  const players = Array.from({ length: count }, (_, i) => ({
    id: `player-${i}`, name: `Alexandria ${i}`, score: tied ? 500 : 1000 - i * 10, avatar: AVATARS[i].id, connected: true, spectator: false, isHost: i === 0
  }));
  let turnToken = 7;
  const snapshot = (phase: RoomSnapshot['phase']): RoomSnapshot => ({
    roomCode: 'SHOW', phase, players, minPlayers: 3, maxPlayers: 20, currentRound: 2, totalRounds: 2, settings: defaultRoomSettings(),
    turnToken, serverNowMs: Date.now(), deadlineMs: Date.now() - 1, gameMode: 'party', votingOptions: [],
    finalScores: players.map(({ id, name, score, avatar }) => ({ playerId: id, name, score, avatar })),
    drawingSubmittedIds: [], guessSubmittedIds: [], voteSubmittedIds: [], gameAwards: []
  });
  let send: (message: unknown) => void = () => {};
  await page.routeWebSocket('**/ws?*', (socket) => {
    send = (message) => socket.send(JSON.stringify(message));
    socket.onMessage((message) => {
      if (JSON.parse(String(message)).type === 'createRoom') send({ type: 'roomCreated', snapshot: snapshot('finalScores'), hostToken: 'fixture-host' });
    });
  });
  await page.goto(`${baseURL}/`);
  return {
    page,
    errors,
    throwItem: (item, player) => send({ type: 'throwBurst', playerId: players[player].id, name: players[player].name, item, atMs: Date.now() }),
    setPhase: (phase) => {
      turnToken += 1;
      send({ type: 'roomSnapshot', snapshot: snapshot(phase) });
    }
  };
}

const drawn = (page: Page) => expect(page.locator('.stage3d.is-drawn canvas')).toBeVisible({ timeout: 30_000 });
const flat = async (page: Page, players = 3) => {
  await expect(page.locator('.podium-row')).toBeVisible();
  await expect(page.locator('.stage3d')).toHaveCount(0);
  await expect(page.locator('.contender')).toHaveCount(players);
  await expect(page.locator('.scoreboard li')).toHaveCount(players);
};

test('the lobby shows the faces without downloading the 3D code, and the speed test opens without a room', async ({ page, baseURL }) => {
  const scripts: string[] = [];
  const sockets: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  page.on('websocket', (socket) => sockets.push(socket.url()));
  const heavy = () => scripts.filter((path) => /Stage3D|SpeedTest|cast/.test(path));

  await page.goto(`${baseURL}/`);
  await expect(page.locator('.room-code')).toHaveText(/[A-Z]{4}/);
  expect(heavy()).toEqual([]);

  sockets.length = 0;
  await page.goto(`${baseURL}/?finale3d`);
  await expect(page.getByRole('button', { name: '20 characters' })).toBeVisible();
  expect(heavy().length).toBeGreaterThan(0);
  expect(sockets).toEqual([]);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 3840, height: 2160 }]) {
  test(`3D stage keeps every name and button on a ${viewport.width} px screen`, async ({ browser, baseURL }, testInfo) => {
    for (const tied of [true, false]) {
      const { page, errors } = await openFinale(browser, baseURL, { viewport, reducedMotion: 'reduce', players: 20, tied });
      await drawn(page);
      await expect(page.locator('.podium-row')).toHaveCount(0);
      await expect(page.locator('.contender')).toHaveCount(20);
      await assertAllWithinViewport(page, ['.finale-stage', '.contender', '.scoreboard li', '.tv-finale-actions']);
      await page.screenshot({ path: testInfo.outputPath(`finale-${tied ? 'tied' : 'ranked'}.png`) });
      expect(errors).toEqual([]);
      await page.context().close();
    }
  });
}

test('the flat stage takes over when 3D is missing, cannot load, crashes or loses the graphics card', async ({ browser, baseURL }) => {
  const missing = await openFinale(browser, baseURL, TV, (page) =>
    page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest]);
      } as typeof original;
    }));
  await flat(missing.page);
  await missing.page.context().close();

  const aborted: string[] = [];
  const unloaded = await openFinale(browser, baseURL, TV, (page) =>
    page.route('**/assets/Stage3D*.js', (route) => {
      aborted.push(route.request().url());
      return route.abort();
    }));
  await expect.poll(() => aborted.length).toBeGreaterThan(0);
  await flat(unloaded.page);
  await unloaded.page.context().close();

  const crashed = await openFinale(browser, baseURL, TV, (page) =>
    page.addInitScript(() => {
      WebGL2RenderingContext.prototype.drawElements = WebGL2RenderingContext.prototype.drawArrays = () => {
        throw new Error('test crash');
      };
    }));
  const warning = crashed.page.waitForEvent('console', (message) => message.text().includes('3D stage stopped'));
  await warning;
  await flat(crashed.page);
  await crashed.page.context().close();

  const lost = await openFinale(browser, baseURL, TV);
  await drawn(lost.page);
  await lost.page.locator('.stage3d canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await flat(lost.page);
  lost.throwItem('egg', 1);
  await expect(lost.page.locator('.fx-egg')).toHaveCount(1);
  await lost.page.context().close();
});

test('a device that stays slow gets less detail and then the flat stage', async ({ browser, baseURL }) => {
  const { page } = await openFinale(browser, baseURL, TV, (page) =>
    page.addInitScript(() => {
      // Runs after the line that forces 3D, so slow frames count again.
      sessionStorage.removeItem('supposed-dog-stage');
      const original = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => original(() => setTimeout(() => callback(performance.now()), 120));
    }));
  await expect(page.locator('.stage3d[data-quality="Low"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.podium-row')).toBeVisible({ timeout: 30_000 });
  await flat(page);
  await page.context().close();
});

test('every throw plays in 3D, and reduced motion holds the picture still', async ({ browser, baseURL }, testInfo) => {
  const moving = await openFinale(browser, baseURL, TV);
  await drawn(moving.page);
  for (const [i, item] of THROW_ITEMS.entries()) moving.throwItem(item, i % 3);
  await expect(moving.page.locator('.bird-name')).toHaveCount(1);
  await expect(moving.page.locator('.contender.is-away')).toHaveCount(1);
  await moving.page.screenshot({ path: testInfo.outputPath('throws.png') });
  await expect(moving.page.locator('.contender.is-away')).toHaveCount(0, { timeout: 20_000 });
  expect(moving.errors).toEqual([]);
  await moving.page.context().close();

  const still = await openFinale(browser, baseURL, { ...TV, reducedMotion: 'reduce' });
  await drawn(still.page);
  const picture = () => still.page.locator('.finale-stage').screenshot();
  const before = await picture();
  await still.page.waitForTimeout(400);
  expect((await picture()).equals(before)).toBe(true);
  for (const [i, item] of THROW_ITEMS.entries()) still.throwItem(item, i % 3);
  await expect(still.page.locator('.bird-name')).toHaveCount(1);
  await still.page.waitForTimeout(2000);
  expect((await picture()).equals(before)).toBe(false);
  // One more than the limit: the oldest goes, and so do the six throws before them.
  for (let i = 0; i < 31; i += 1) still.throwItem('egg', 1);
  await expect(still.page.locator('.fx-name')).toHaveCount(30);
  expect(still.errors).toEqual([]);
  await still.page.context().close();
});

test('ten rematches keep one graphics context and do not upload more each time', async ({ browser, baseURL }) => {
  const { page, setPhase, errors } = await openFinale(browser, baseURL, { ...TV, reducedMotion: 'reduce' }, (page) =>
    page.addInitScript(() => {
      const contexts = new Set<WebGL2RenderingContext>();
      const counts = { buffers: 0 };
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
        const context = Reflect.apply(original, this, args);
        if (context instanceof WebGL2RenderingContext) contexts.add(context);
        return context;
      } as typeof original;
      const createBuffer = WebGL2RenderingContext.prototype.createBuffer;
      WebGL2RenderingContext.prototype.createBuffer = function () {
        counts.buffers += 1;
        return createBuffer.call(this);
      };
      Object.assign(window, { glStats: () => ({ live: [...contexts].filter((context) => !context.isContextLost()).length, buffers: counts.buffers }) });
    }));
  const stats = () => page.evaluate(() => (window as unknown as { glStats: () => { live: number; buffers: number } }).glStats());
  const uploads: number[] = [];
  let total = 0;
  for (let game = 0; game < 10; game += 1) {
    await drawn(page);
    await expect.poll(async () => (await stats()).live).toBe(1);
    const { buffers } = await stats();
    uploads.push(buffers - total);
    total = buffers;
    setPhase('lobby');
    await expect(page.locator('.finale')).toHaveCount(0);
    await expect.poll(async () => (await stats()).live).toBe(0);
    setPhase('finalScores');
  }
  expect(Math.max(...uploads)).toBeLessThanOrEqual(uploads[0]);
  expect(errors).toEqual([]);
  await page.context().close();
});

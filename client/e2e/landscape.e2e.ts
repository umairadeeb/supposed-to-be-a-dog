import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createPlayers, drawStroke, makeAppUrl } from './helpers';

const LANDSCAPE = { width: 844, height: 390 };
const PORTRAIT = { width: 390, height: 844 };

const cover = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body, '::after').content);

test('phones draw sideways: canvas fills the screen, tools sit behind one menu button', async ({ baseURL, browser }) => {
  const contexts: BrowserContext[] = [];
  const appUrl = makeAppUrl(baseURL);
  try {
    const hostContext = await browser.newContext({ hasTouch: true, isMobile: true, viewport: LANDSCAPE });
    contexts.push(hostContext);
    // Keep the test window out of full screen so it can be resized below.
    await hostContext.addInitScript(() => sessionStorage.setItem('supposed-dog-no-fullscreen', '1'));
    const host = await hostContext.newPage();
    await host.goto(appUrl('/join'));
    await host.getByPlaceholder('Your name').fill('Ada');
    await host.getByRole('button', { name: 'Host a new game' }).click();
    const roomCode = (await host.locator('.mini-room-code').innerText()).trim();
    await createPlayers(browser, contexts, appUrl, roomCode, ['Bo']);
    await host.getByRole('button', { name: 'Start Party' }).click();

    const canvas = host.locator('.draw-canvas');
    await expect(canvas).toBeVisible();
    const box = (await canvas.boundingBox())!;
    expect(Math.round(box.height)).toBe(LANDSCAPE.height);
    await expect(host.locator('.topbar')).toBeHidden();
    const menu = host.locator('.tools-summary');
    await expect(host.getByRole('button', { name: 'Undo last stroke' })).toBeHidden();
    await menu.click();
    await expect(host.getByRole('button', { name: 'Undo last stroke' })).toBeVisible();
    await expect(host.getByRole('button', { name: 'Full screen' })).toBeVisible();
    await menu.click();

    expect(await cover(host)).toBe('none');
    await host.setViewportSize(PORTRAIT);
    await expect.poll(() => cover(host)).toContain('Turn your phone sideways');
    await host.setViewportSize(LANDSCAPE);

    await drawStroke(host);
    await host.getByRole('button', { name: 'Submit Drawing' }).click();
    await expect(host.locator('html.has-draw-pad')).toHaveCount(0);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test('bucket fill in a custom color reaches the guesser, and the host can end the game', async ({ baseURL, browser }) => {
  test.setTimeout(120_000);
  const contexts: BrowserContext[] = [];
  const appUrl = makeAppUrl(baseURL);
  const pixel = (page: Page, selector: string): Promise<string> =>
    page.evaluate((query) => {
      const canvas = document.querySelector(query) as HTMLCanvasElement | null;
      return canvas ? canvas.getContext('2d')!.getImageData(20, 20, 1, 1).data.slice(0, 3).join(',') : '';
    }, selector);
  try {
    const phone = async (): Promise<Page> => {
      const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: LANDSCAPE });
      contexts.push(context);
      await context.addInitScript(() => sessionStorage.setItem('supposed-dog-no-fullscreen', '1'));
      const page = await context.newPage();
      await page.goto(appUrl('/join'));
      return page;
    };
    const host = await phone();
    await host.getByPlaceholder('Your name').fill('Ada');
    await host.getByRole('button', { name: 'Host a new game' }).click();
    const roomCode = (await host.locator('.mini-room-code').innerText()).trim();
    const [guest] = await createPlayers(browser, contexts, appUrl, roomCode, ['Bo'], [{ ...LANDSCAPE, isMobile: true }], (context) =>
      context.addInitScript(() => sessionStorage.setItem('supposed-dog-no-fullscreen', '1'))
    );

    await host.getByRole('button', { name: 'Live Draw' }).click();
    await host.getByRole('button', { name: 'Start Party' }).click();
    const artist = await Promise.race(
      [host, guest].map(async (page) => {
        await page.getByRole('heading', { name: 'Pick a word to draw' }).waitFor();
        return page;
      })
    );
    const watcher = artist === host ? guest : host;
    await artist.locator('.glass-panel button.btn').first().click();

    await artist.locator('.tools-summary').click();
    await artist.getByLabel('Make your own color').fill('#8b5a2b');
    await artist.getByRole('button', { name: 'Fill with color' }).click();
    await artist.locator('.tools-summary').click();
    const box = (await artist.locator('.draw-canvas').boundingBox())!;
    await artist.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => pixel(artist, '.draw-canvas')).toBe('139,90,43');
    await expect.poll(() => pixel(watcher, 'canvas.reveal-canvas')).toBe('139,90,43');
    await artist.screenshot({ path: 'test-results/fill-artist.png' });

    // Undo takes the fill away on both screens.
    await artist.locator('.tools-summary').click();
    await artist.getByRole('button', { name: 'Undo last stroke' }).click();
    await expect.poll(() => pixel(watcher, 'canvas.reveal-canvas')).toBe('255,255,255');
    await artist.screenshot({ path: 'test-results/fill-menu.png' });

    if (artist === host) {
      // End game is hidden on the drawing screen; guessing the word moves everyone on.
      const word = (await artist.locator('.prompt').innerText()).trim();
      await watcher.getByLabel('Your guess').fill(word);
      await watcher.getByRole('button', { name: 'Guess' }).click();
    }
    await expect(guest.getByRole('button', { name: 'End game' })).toHaveCount(0);
    // A phone that drops pauses the game; coming back resumes it.
    const guestUrl = guest.url();
    await guest.goto('about:blank');
    const paused = host.getByRole('dialog', { name: 'Game paused' });
    await expect(paused.getByRole('button', { name: 'Back to lobby' })).toBeInViewport();
    await host.screenshot({ path: 'test-results/paused.png', animations: 'disabled' });
    await guest.goto(guestUrl);
    await expect(paused).toHaveCount(0);
    await host.getByRole('button', { name: 'End game' }).click();
    await expect(host.getByRole('button', { name: 'Keep playing' })).toBeInViewport();
    await host.screenshot({ path: 'test-results/end-game.png', animations: 'disabled' });
    await host.getByRole('button', { name: 'Main menu (closes room)' }).click();
    await expect(host.getByRole('button', { name: 'Host a new game' })).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Host a new game' })).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

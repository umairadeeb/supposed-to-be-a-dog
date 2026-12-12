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

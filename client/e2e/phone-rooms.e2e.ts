import { expect, test } from './fixtures';
import { type BrowserContext, type Page } from '@playwright/test';
import { createPlayers, drawStroke, makeAppUrl } from './helpers';

test('three phones play Draw Chain with no TV: create, play, reveal', async ({ baseURL, browser }) => {
  test.setTimeout(120_000);
  const contexts: BrowserContext[] = [];
  const appUrl = makeAppUrl(baseURL);
  try {
    // The host phone creates the room.
    const hostContext = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    contexts.push(hostContext);
    const host = await hostContext.newPage();
    await host.goto(appUrl('/join'));
    await host.getByPlaceholder('Your name').fill('Ada');
    await host.getByRole('button', { name: 'Host a new game' }).click();
    await expect(host.locator('.mini-room-code')).toBeVisible();
    const roomCode = (await host.locator('.mini-room-code').innerText()).trim();
    expect(roomCode).toMatch(/^[A-Z0-9]{4}$/);

    const guests = await createPlayers(browser, contexts, appUrl, roomCode, ['Bo', 'Cy']);
    const phones: Page[] = [host, ...guests];

    await host.getByRole('button', { name: 'Draw Chain' }).click();
    await expect(host.getByRole('button', { name: 'Start Party' })).toBeEnabled();
    await host.getByRole('button', { name: 'Start Party' }).click();

    const writeStep = async (word: string) => {
      for (const [i, page] of phones.entries()) {
        await page.getByLabel('Your text').fill(`${word} ${i}`);
        await page.getByRole('button', { name: 'Submit' }).click();
      }
    };
    await writeStep('dog');
    for (const page of phones) {
      await drawStroke(page);
      await page.getByRole('button', { name: 'Submit Drawing' }).click();
    }
    await writeStep('guess');

    // Reveal: the host steps through all nine items.
    await expect(host.getByRole('button', { name: 'Next' })).toBeVisible();
    for (let i = 0; i < 9; i += 1) {
      await host.getByRole('button', { name: i === 8 ? 'Finish' : 'Next' }).click();
    }
    // Everyone votes for a favourite chain (never their own); that ends the game and scores it.
    for (const page of phones) {
      await page.locator('.story-card', { hasNotText: "Yours" }).first().click();
      await page.getByRole('button', { name: 'Vote for this story' }).click();
    }
    await expect(host.getByText('That was the chain.')).toBeVisible();
    await expect(host.locator('.scoreboard-score').first()).toContainText('300');
    await expect(guests[0].getByText('That was the chain.')).toBeVisible();
    // Anyone can leave the finished room and land on the join screen to host or join again.
    await guests[0].getByRole('button', { name: 'Leave room' }).click();
    await expect(guests[0].getByRole('button', { name: 'Host a new game' })).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test('Live Draw streams the stroke to guessers and scores a correct guess', async ({ baseURL, browser }) => {
  test.setTimeout(120_000);
  const contexts: BrowserContext[] = [];
  const appUrl = makeAppUrl(baseURL);
  try {
    const hostContext = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    contexts.push(hostContext);
    const host = await hostContext.newPage();
    await host.goto(appUrl('/join'));
    await host.getByPlaceholder('Your name').fill('Ada');
    await host.getByRole('button', { name: 'Host a new game' }).click();
    const roomCode = (await host.locator('.mini-room-code').innerText()).trim();
    const guests = await createPlayers(browser, contexts, appUrl, roomCode, ['Bo', 'Cy']);
    const phones: Page[] = [host, ...guests];

    await host.getByRole('button', { name: 'Live Draw' }).click();
    await host.getByRole('button', { name: 'Start Party' }).click();

    // Whoever sees word buttons is the artist.
    const artist = await Promise.race(
      phones.map(async (page) => {
        await page.getByRole('heading', { name: 'Pick a word to draw' }).waitFor();
        return page;
      })
    );
    const guessers = phones.filter((page) => page !== artist);
    await artist.locator('.glass-panel button.btn').first().click();
    const word = (await artist.locator('.prompt').innerText()).trim();
    expect(word.length).toBeGreaterThan(2);

    await drawStroke(artist);
    // The stroke is relayed when the pen lifts; the guesser canvas must show ink.
    await expect
      .poll(async () =>
        guessers[0].evaluate(() => {
          const canvas = document.querySelector('canvas.reveal-canvas') as HTMLCanvasElement | null;
          if (!canvas) return false;
          const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
          for (let i = 0; i < data.length; i += 4) if (data[i] < 200 || data[i + 1] < 200) return true;
          return false;
        })
      )
      .toBe(true);

    // Wrong guesses show below the canvas upright, and right of it sideways and on the TV.
    const tvContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    contexts.push(tvContext);
    const tv = await tvContext.newPage();
    await tv.goto(appUrl(`/tv/${roomCode}`));
    const wrongGuess = 'averyveryverylongwrongguesswithoutspaces';
    await guessers[1].getByLabel('Your guess').fill(wrongGuess);
    await guessers[1].getByRole('button', { name: 'Guess' }).click();
    const feedSide = async (page: Page): Promise<string> => {
      await expect(page.locator('.skribbl-feed')).toContainText(wrongGuess);
      const canvas = (await page.locator('canvas.reveal-canvas').boundingBox())!;
      const feed = (await page.locator('.skribbl-feed').boundingBox())!;
      const pageFits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      if (!pageFits) return 'overflow';
      if (feed.y >= canvas.y + canvas.height) return 'below';
      const besideCanvas = feed.x >= canvas.x + canvas.width && feed.y + feed.height <= canvas.y + canvas.height + 1;
      return besideCanvas ? 'right' : 'overlap';
    };
    expect(await feedSide(guessers[0])).toBe('below');
    await guessers[0].setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => feedSide(guessers[0])).toBe('right');
    await guessers[0].screenshot({ path: 'test-results/live-draw-sideways.png', fullPage: true });
    await guessers[0].setViewportSize({ width: 390, height: 844 });
    await guessers[0].screenshot({ path: 'test-results/live-draw-upright.png', fullPage: true });
    expect(await feedSide(tv)).toBe('right');
    await tv.screenshot({ path: 'test-results/live-draw-tv.png', fullPage: true });

    for (const guesser of guessers) {
      await guesser.getByLabel('Your guess').fill(word);
      await guesser.getByRole('button', { name: 'Guess' }).click();
    }
    await expect(guessers[0].getByText(`It was “${word}”`)).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test('a TV can attach to a phone-created room by code and shows the lobby', async ({ baseURL, browser }) => {
  const contexts: BrowserContext[] = [];
  const appUrl = makeAppUrl(baseURL);
  try {
    const hostContext = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    contexts.push(hostContext);
    const host = await hostContext.newPage();
    await host.goto(appUrl('/join'));
    await host.getByPlaceholder('Your name').fill('Ada');
    await host.getByLabel('I will use a shared screen (TV)').check();
    await host.getByRole('button', { name: 'Host a new game' }).click();
    const roomCode = (await host.locator('.mini-room-code').innerText()).trim();
    await expect(host.getByText(`/tv/${roomCode}`)).toBeVisible();

    const tvContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    contexts.push(tvContext);
    const tv = await tvContext.newPage();
    await tv.goto(appUrl(`/tv/${roomCode}`));
    await expect(tv.getByText(roomCode).first()).toBeVisible();

    const missing = await tvContext.newPage();
    await missing.goto(appUrl('/tv/ZZZZ'));
    await expect(missing.getByText('That room was not found')).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test('the host phone turns the TV reminder off and removes a player, who can join again', async ({ baseURL, browser }) => {
  const contexts: BrowserContext[] = [];
  const appUrl = makeAppUrl(baseURL);
  try {
    const hostContext = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    contexts.push(hostContext);
    const host = await hostContext.newPage();
    await host.goto(appUrl('/join'));
    await host.getByPlaceholder('Your name').fill('Ada');
    await host.getByLabel('I will use a shared screen (TV)').check();
    await host.getByRole('button', { name: 'Host a new game' }).click();
    const roomCode = (await host.locator('.mini-room-code').innerText()).trim();
    await expect(host.getByText('On the TV, open')).toBeVisible();
    // The box follows the room, so it only changes once the server has answered.
    await host.getByLabel('I will use a shared screen (TV)').click();
    await expect(host.getByLabel('I will use a shared screen (TV)')).not.toBeChecked();
    await expect(host.getByText('On the TV, open')).toHaveCount(0);

    const [bo] = await createPlayers(browser, contexts, appUrl, roomCode, ['Bo']);
    await host.getByText('Remove a player').click();
    await host.getByRole('button', { name: 'Remove Bo' }).click();
    await expect(bo.getByText('The host removed you from the room. You can join again.')).toBeVisible();
    await expect(bo.getByPlaceholder('Your name')).toBeVisible();
    await expect(host.getByRole('button', { name: 'Remove Bo' })).toHaveCount(0);

    await bo.goto(appUrl(`/join/${roomCode}`));
    await bo.getByPlaceholder('Your name').fill('Bo');
    await bo.getByRole('button', { name: 'Join the Party' }).click();
    await expect(bo.locator('.app-shell.player .brand')).toHaveText('Lobby');
    await host.getByText('Remove a player').click();
    await expect(host.getByRole('button', { name: 'Remove Bo' })).toHaveCount(1);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

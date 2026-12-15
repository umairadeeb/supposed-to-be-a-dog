import { expect, test } from './fixtures';

test('the game does not download the 3D code, and the speed test page opens without a room', async ({ page, baseURL }) => {
  const scripts: string[] = [];
  const sockets: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  page.on('websocket', (socket) => sockets.push(socket.url()));

  await page.goto(`${baseURL}/join`);
  await expect(page.getByPlaceholder('Your name')).toBeVisible();
  expect(scripts.filter((url) => url.includes('Prototype'))).toEqual([]);

  sockets.length = 0;
  await page.goto(`${baseURL}/?finale3d`);
  await expect(page.getByRole('button', { name: '20 characters' })).toBeVisible();
  expect(scripts.filter((url) => url.includes('Prototype'))).toHaveLength(1);
  expect(sockets).toEqual([]);
});

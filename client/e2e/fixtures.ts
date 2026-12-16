// The game blocks drawing on an upright phone (design/landscape.css). The older flows below drive
// portrait phones to check everything else, so they switch that cover off; landscape.e2e.ts covers
// the real behaviour.
//
// CI has no graphics card, so the finale uses its flat stage here; finale-3d.e2e.ts covers the 3D one.
import { test as base, type BrowserContext } from '@playwright/test';

async function prepare(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    sessionStorage.setItem('supposed-dog-stage', '2d');
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = 'html.has-draw-pad body::after { content: none !important; display: none !important; }';
      document.head.append(style);
    });
  });
}

export const test = base.extend<object, { portraitDrawing: void }>({
  portraitDrawing: [
    async ({ browser }, use) => {
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        await prepare(context);
        return context;
      };
      await use();
      browser.newContext = newContext;
    },
    { scope: 'worker', auto: true }
  ]
});

export { expect } from '@playwright/test';

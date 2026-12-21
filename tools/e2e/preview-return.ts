import type { Browser, Page } from 'playwright';
import { type Pattern } from '../../src/engine/pattern';
import { fillRegion } from '../../src/engine/regions';
import { seed, seedWork } from './seed';

/** Увеличение, видимая карта, короткий экран. После отказа сверяем каждый пиксель рабочей канвы. */
export async function checkPreviewReturn(browser: Browser, base: string, p: Pattern,
  check: (ok: boolean, what: string) => void, capture?: (page: Page, name: string) => Promise<void>) {
  const ctx = await browser.newContext({
    viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, colorScheme: 'dark',
  });
  try {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await ctx.route('**/uzory/v1/**', (r) => r.abort('internetdisconnected'));
    const id = (k: string) => page.getByTestId(k);
    await page.goto(base);
    const empty = new Uint8Array(p.cells.length);
    const cell = p.cells.findIndex((t, i) => t === 0 && fillRegion(p, empty, i).length >= 33);
    const group = fillRegion(p, empty, cell);
    // В центре заранее лежит один стежок. Повторный жест не может его продублировать.
    const at = { x: cell % p.w + 0.5, y: Math.floor(cell / p.w) + 0.5, map: true, scale: 44, big: false, thread: 0 };
    const work = seed('w-fill-back', p, [{ thread: 0, cells: [cell] }], at);
    await seedWork(page, work, { 'uzory.settings.v1': JSON.stringify({ hints: false }) });
    await id('continue').tap();
    await id('thread-1').waitFor();
    await page.waitForTimeout(1500);
    const canvas = id('canvas');
    const b = (await canvas.boundingBox())!;
    const before = await canvas.screenshot();
    const count = await id('where').innerText();
    await capture?.(page, 'zoom');
    const cdp = await ctx.newCDPSession(page);
    const t = Date.now() / 1000;
    for (const delta of [0, 0.095]) {
      const point = { id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t + delta, touchPoints: [point] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + delta + 0.025, touchPoints: [] });
    }
    await id('dialog-preview').waitFor({ timeout: 4500 });
    const amount = group.length - 1;
    check((await id('dialog').innerText()).includes(String(amount)), 'просмотр с увеличением доступен при отключённых подсказках');
    await id('dialog-preview').tap();
    await id('fill-preview').waitFor();
    await page.waitForTimeout(1000);
    const preview = (await id('fill-preview').boundingBox())!;
    const decline = (await id('dialog-decline').boundingBox())!;
    check(preview.height > 100 && decline.y + decline.height <= 568, 'группа и отказ помещаются на 320 × 568');
    await capture?.(page, 'dark');
    await page.keyboard.press('0');
    await page.keyboard.press('ArrowLeft');
    await id('dialog-decline').tap();
    await page.waitForTimeout(1000);
    await capture?.(page, 'returned');
    check(before.equals(await canvas.screenshot()) && count === await id('where').innerText()
      && (await id('toggle-map').innerText()).includes('Убрать карту') && !errors.length,
      'после просмотра сохранены карта, центр и масштаб, снимок рабочей канвы совпал до пикселя');
  } finally {
    await ctx.close();
  }
}

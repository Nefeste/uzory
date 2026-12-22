import type { Browser } from 'playwright';
import type { Pattern } from '../../src/engine/pattern';
import { allStrokes, seed, seedWork } from './seed';

/** На общем плане два касания — одно приближение. Даже если второе доставили уже после него. */
export async function checkZoomTap(browser: Browser, base: string, first: Pattern, check: (ok: boolean, what: string) => void) {
  const center = Math.floor(first.cells.length / 2);
  const cross = new Set([center, center - 1, center + 1, center - first.w, center + first.w]);
  const strokes = allStrokes(first).filter((s) => s.thread === 0)
    .map((s) => ({ ...s, cells: s.cells.filter((i) => !cross.has(i)) })).filter((s) => s.cells.length);
  const work = seed('w-e2e-zoom-tap', first, strokes, { x: first.w / 2, y: first.h / 2 });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await seedWork(page, work, {});
    await page.getByTestId('first-stitch').tap();
    await page.getByTestId('thread-1').waitFor();
    await page.waitForTimeout(1100);
    const box = (await page.getByTestId('canvas').boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const cdp = await ctx.newCDPSession(page);
    await page.keyboard.press('0');
    await page.waitForTimeout(650);
    const left = async () => Number((await page.getByTestId('where').innerText()).match(/(\d+)\s*$/)?.[1]);
    const start = await left();
    const overview = page.getByTestId('hint-overview');
    check(await overview.isVisible() && (await overview.innerText()).includes('номера'),
      'общий план подсказывает, как вернуть номера');
    const t = Date.now() / 1000;
    for (const delay of [0, 0.095]) {
      if (delay) await page.waitForTimeout(400);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t + delay, touchPoints: [{ id: 1, x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + delay + 0.025, touchPoints: [] });
    }
    await page.waitForTimeout(600);
    const zoomed = await left();
    check(!await overview.isVisible(), 'после приближения подсказка общего плана уходит');
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(600);
    const stitched = await left();
    check(start === 5 && zoomed === start && stitched === 4 && !errors.length,
      `двойное касание на общем плане, затем один стежок вблизи — ${start} → ${zoomed} → ${stitched}${errors.length ? ' · ' + errors[0] : ''}`);
    await page.keyboard.press('0');
    await page.waitForTimeout(650);
    check(!await overview.isVisible() && await left() === 4, 'возврат к общему плану не повторяет совет о номерах');
  } finally {
    await ctx.close();
  }
}

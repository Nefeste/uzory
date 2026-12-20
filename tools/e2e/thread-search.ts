import type { Browser } from 'playwright';
import type { Pattern } from '../../src/engine/pattern';
import { allStrokes, seed, seedWork } from './seed';

/** На первой картинке остался один зелёный крест в углу и золотая середина. */
export async function checkThreadSearch(browser: Browser, base: string, first: Pattern, check: (ok: boolean, what: string) => void) {
  const center = (first.h - 3) * first.w + first.w - 3;
  const cross = new Set([center, center - 1, center + 1, center - first.w, center + first.w]);
  const strokes = allStrokes(first).filter((s) => s.thread < 2)
    .map((s) => ({ ...s, cells: s.cells.filter((i) => !cross.has(i)) })).filter((s) => s.cells.length);
  const work = seed('w-e2e-search', first, strokes, { x: first.w - 2.5, y: first.h - 2.5 });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    const id = (name: string) => page.getByTestId(name);
    const cdp = await ctx.newCDPSession(page);
    for (const autoNext of [true, false]) {
      await seedWork(page, work, { 'uzory.settings.v1': JSON.stringify({ autoNext }) });
      await id('first-stitch').tap();
      await id('thread-2').waitFor();
      await page.waitForTimeout(1100);
      const box = (await id('canvas').boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const where = id('where');
      const before = await where.innerText();
      const t = Date.now() / 1000;
      for (const delta of [0, 0.095]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t + delta, touchPoints: [{ id: 1, x, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + delta + 0.025, touchPoints: [] });
      }
      await id('thread-2').getByText('✓').waitFor({ timeout: 5000 });
      await page.waitForTimeout(1300);
      const after = await where.innerText();
      await id('thread-2').tap();
      await page.waitForTimeout(300);
      const again = await where.innerText();
      const expected = autoNext ? 'Где ещё? 20' : 'Найти нить 3';
      check(before === 'Где ещё? 5' && after === expected && again === expected,
        `после заливки и касания галочки, автопереход ${autoNext} — «${before}» → «${after}» → «${again}»`);
      await where.tap();
      await page.waitForTimeout(950);
      const found = await where.innerText();
      // После поиска невышитая клетка находится прямо в центре, даже у кольца.
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(600);
      const sewn = await where.innerText();
      check(found === 'Где ещё? 20' && sewn === 'Где ещё? 19', `поиск и стежок третьей нитью — «${found}» → «${sewn}»`);
    }
    check(!errors.length, `переход между нитями без ошибок страницы${errors.length ? ' · ' + errors[0] : ''}`);
  } finally {
    await ctx.close();
  }
}

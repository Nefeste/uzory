import type { Browser } from 'playwright';
import type { Pattern } from '../../src/engine/pattern';
import { canvasReady } from './canvas-ready';
import { allStrokes, seed, seedWork } from './seed';

/** Последний красный стежок «Берегини». Целимся в старое место третьей нити, не ищем кнопку заново. */
export async function checkThreadBar(browser: Browser, base: string, pattern: Pattern, check: (ok: boolean, what: string) => void) {
  const strokes = allStrokes(pattern).filter((s) => s.thread === 0);
  const last = strokes[strokes.length - 1].cells.pop()!;
  const at = { x: last % pattern.w + 0.5, y: Math.floor(last / pattern.w) + 0.5 };
  const work = seed('w-e2e-palette', pattern, strokes.filter((s) => s.cells.length), at);
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    const failures: string[] = [];
    page.on('pageerror', (error) => failures.push(error.message));
    await page.goto(base);
    for (const pause of [0, 1600]) {
      await seedWork(page, work, {});
      await page.getByTestId('continue').tap();
      await page.getByTestId('thread-3').waitFor();
      await canvasReady(page);
      const canvas = (await page.getByTestId('canvas').boundingBox())!;
      const green = (await page.getByTestId('thread-3').boundingBox())!;
      const x = green.x + green.width / 2;
      const y = green.y + green.height / 2;
      await page.touchscreen.tap(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
      await page.getByTestId('thread-1').getByText('✓').waitFor({ timeout: 5000 });
      if (pause) await page.waitForTimeout(pause);
      await page.touchscreen.tap(x, y);
      const where = page.getByTestId('where');
      const left = pattern.cells.filter((t) => t === 2).length;
      const picked = await where.filter({ hasText: new RegExp('\\D' + left + '$') }).waitFor({ timeout: 3000 }).then(() => true, () => false);
      check(picked, `короткая палитра, пауза ${pause} мс — по прежним координатам № 3 ожидаем ${left}, видно «${await where.innerText()}»`);
    }
    check(!failures.length, `палитра без ошибок страницы${failures.length ? ' — ' + failures[0] : ''}`);
  } finally {
    await context.close();
  }
}

import type { Browser, Page } from 'playwright';

/** Чистая установка. Находим уголки одним поиском, исправность масштаба проверяем стежками. */
export async function checkCorners(browser: Browser, base: string, check: (ok: boolean, what: string) => void,
  doubleTap: (page: Page, x: number, y: number) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    await ctx.route('**/uzory/v1/**', (r) => r.abort('internetdisconnected'));
    const page = await ctx.newPage();
    const id = (key: string) => page.getByTestId(key);
    const wait = () => page.waitForTimeout(750);
    const left = async () => Number((await id('where').innerText()).match(/\d+$/)?.[0]);
    await page.goto(base);
    await id('first-stitch').tap();
    await id('thread-1').waitFor();
    await page.waitForTimeout(1500);
    check((await id('hint-start').innerText()).includes('ведите по ряду'), 'совет про ряд до первого стежка');
    const box = (await id('canvas').boundingBox())!;
    const tip = (await id('hint-start').boundingBox())!;
    const last = (await id('thread-3').boundingBox())!;
    check(tip.y >= box.y + box.height && tip.x >= last.x + last.width && tip.y + tip.height <= 740,
      'совет помещается рядом с тремя нитями и не заслоняет ромб');
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const twice = async (dx: number, dy: number) => {
      await doubleTap(page, x + dx, y + dy);
      await wait();
    };
    await twice(0, -9 * 28);
    await id('dialog-accept').tap();
    await wait();
    await twice(0, 0);
    await twice(0, -6 * 28);
    await id('dialog-accept').tap();
    await wait();
    await id('where').tap();
    await wait();
    check(await left() === 20, 'поиск не добавляет стежков в углах');
    const delta = box.width * 7 / 19;
    await twice(-delta, -delta);
    check(await left() === 15, 'вышит первый уголок');
    await twice(delta, delta);
    check(await left() === 10, 'противоположный уголок без нового поиска');
    await id('where').tap();
    await wait();
    check(await left() === 10, 'повторный поиск не меняет счётчик');
    await page.touchscreen.tap(x, y);
    await wait();
    check(await left() === 9, 'повторный поиск вернул доступ к одной клетке в центре');
    await id('toggle-map').tap();
    await wait();
    await id('where').tap();
    await wait();
    check((await id('toggle-map').innerText()).includes('Убрать карту') && await left() === 9,
      'поиск оставляет карту открытой');
    // Обе оставшиеся детали расположены между картой и советом. В одной уже вышит центр.
    const dy = (110 - 72) / 2;
    await twice(delta, dy - delta);
    await twice(-delta, dy + delta);
    check((await id('thread-2').innerText()).includes('✓') && await left() === 20,
      'оба уголка доступны с картой, осталась только последняя нить');
  } finally {
    await ctx.close();
  }
}

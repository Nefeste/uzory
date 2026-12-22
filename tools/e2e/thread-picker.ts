import type { Browser, Page } from 'playwright';
import type { Pattern } from '../../src/engine/pattern';
import { canvasReady } from './canvas-ready';
import { seed, seedWork } from './seed';

/** Длинная палитра с чистого места в центре неба. Открытие списка не вышивает и не переносит канву. */
export async function checkThreadPicker(browser: Browser, base: string, p: Pattern, check: (ok: boolean, what: string) => void,
  capture?: (page: Page, name: string) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = (s: string) => page.getByTestId(s);
    await page.goto(base);
    const work = seed('w-picker', p, [], { x: p.w / 2, y: p.h / 2 });
    await seedWork(page, work, {});
    await id('continue').tap();
    await id('active-thread').waitFor();
    await canvasReady(page);
    const first = await id('where').innerText();
    await id('hint-outside').waitFor({ timeout: 5000 });
    check((await id('hint-outside').innerText()).includes('№ 1.'), 'в центре неба впервые предлагаем поиск для нити 1');
    await capture?.(page, 'long');
    const rail = (await id('threads').boundingBox())!;
    await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height / 2);
    await page.mouse.wheel(0, 320);
    await page.waitForTimeout(750);
    const firstPos = (await id('thread-1').boundingBox())!;
    check(firstPos.x + firstPos.width < 0 && await id('active-thread').innerText() === '1',
      'первую нить больше не видно в полосе, её номер остаётся рядом с поиском');
    await capture?.(page, 'scroll');
    await id('all-threads').tap();
    await id('thread-picker').waitFor();
    await capture?.(page, 'all');
    await id('threads-close').tap();
    check(first === await id('where').innerText() && !await id('thread-picker').count(), 'закрытие списка сохранило выбор');
    await id('all-threads').tap();
    await id('pick-thread-11').tap();
    await page.waitForTimeout(900);
    check(!await id('hint-outside').count(), 'после смены номера совет о поиске не повторяется');
    const settings = async () => {
      await id('menu').tap();
      await id('menu-settings').tap();
      await id('settings').waitFor();
    };
    const back = async () => {
      await id('back').tap();
      await id('active-thread').waitFor();
      await canvasReady(page);
    };
    await settings();
    await id('set-outside-hint').tap();
    await id('set-hints').tap();
    await id('set-hints').tap();
    check((await id('set-outside-hint').getAttribute('aria-checked')) === 'false',
      'перезапуск обучения сохранил отдельный запрет подсказки вне экрана');
    await back();
    await id('hint-start').waitFor({ timeout: 5000 });
    await page.waitForTimeout(900); // дать пройти задержке проверки видимой части
    check(!await id('hint-outside').count() && await id('hint-start').isVisible(),
      'при выключенном совете о поиске остальные работают');
    await settings();
    await id('set-outside-hint').tap();
    await back();
    await id('hint-outside').waitFor({ timeout: 5000 });
    const before = await id('where').innerText();
    check(await id('active-thread').innerText() === '11' && (await id('hint-outside').innerText()).includes('11')
      && before.endsWith(String(p.cells.filter(t => t === 10).length)), 'отдельное включение вернуло совет для № 11');
    await capture?.(page, 'outside');
    await id('where').tap();
    await page.waitForTimeout(1250);
    check(!await id('hint-outside').count() && before === await id('where').innerText(), 'после перелёта предложение о поиске исчезло, число стежков прежнее');
    await capture?.(page, 'found');
    const box = (await id('canvas').boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(700);
    check((await id('where').innerText()).endsWith(String(p.cells.filter(t => t === 10).length - 1)),
      'после поиска можно сразу вышить центральную клетку');
    await page.setViewportSize({ width: 320, height: 680 });
    await id('toggle-map').tap();
    await page.waitForTimeout(850);
    const tools = await Promise.all(['where', 'toggle-map', 'all-threads'].map((k) => id(k).boundingBox()));
    check(tools.every((b) => b && b.x >= 0 && b.x + b.width <= 320 && b.height >= 40) && !errors.length, 'на 320 точках видны поиск, закрытие карты и выбор нитей');
    await capture?.(page, 'compact');
  } finally {
    await ctx.close();
  }
}

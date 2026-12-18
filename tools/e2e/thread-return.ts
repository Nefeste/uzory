import type { Browser, Page } from 'playwright';
import type { Pattern } from '../../src/engine/pattern';
import { fillRegion } from '../../src/engine/regions';
import { seed, seedWork } from './seed';

/** «Берегиня» после платья и полосы. Воспроизведение P34–P40 проверки 1.1.9. */
export async function checkThreadReturn(browser: Browser, base: string, p: Pattern,
  check: (ok: boolean, what: string) => void, capture?: (page: Page, name: string) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    await ctx.route('**/uzory/v1/**', (r) => r.abort('internetdisconnected'));
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = (key: string) => page.getByTestId(key);
    const wait = (ms: number) => page.waitForTimeout(ms);
    const tap = async (key: string) => {
      await id(key).tap({ timeout: 7000 });
      await wait(450);
    };
    const left = async () => Number((await id('where').innerText()).match(/\d+$/)?.[0]);
    const percent = async () => parseInt(await id('percent').innerText(), 10);
    const group = (thread: number, count: number) => {
      const empty = new Uint8Array(p.cells.length);
      for (let i = 0; i < p.cells.length; i++) {
        if (p.cells[i] !== thread) continue;
        const cells = fillRegion(p, empty, i);
        if (cells.length === count) return { thread, cells };
      }
      throw Error('Не найдена группа из ' + count + ' клеток');
    };
    await page.goto(base);
    const at = { x: p.w / 2, y: p.h / 2 };
    const work = seed('w-e2e-return', p, [group(0, 295), group(2, 46)], at);
    const open = async () => {
      await tap('continue');
      await id('thread-3').waitFor({ timeout: 15000 });
      await wait(1000);
    };
    await seedWork(page, work, {});
    await open();
    check(await left() === 28, 'при первом входе выбрана первая незаконченная нить');
    await tap('thread-3');
    await capture?.(page, 'before');
    check(await left() === 16 && await percent() === 75, 'третья нить до настроек — осталось ' + await left());
    for (const option of ['set-highlight-hatch', 'set-highlight-tint', 'set-fill', 'unchanged', 'looks']) {
      await tap('menu');
      await tap(option === 'looks' ? 'menu-looks' : 'menu-settings');
      await id(option === 'looks' ? 'looks' : 'settings').waitFor();
      if (option.startsWith('set-')) await tap(option);
      if (option === 'set-highlight-hatch') await capture?.(page, 'hatch');
      await tap('back');
      await id('thread-3').waitFor();
      await wait(850);
      await capture?.(page, option);
      const n = await left();
      check(n === 16 && await percent() === 75, 'возврат к нити после ' + option + ' — осталось ' + n);
    }
    await tap('where');
    await wait(800);
    await capture?.(page, 'search');
    const box = (await id('canvas').boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await wait(850);
    await capture?.(page, 'stitch');
    check(await left() === 15, 'стежок после возврата и поиска — осталось ' + await left());
    await seedWork(page, seed('w-e2e-other', p, [], at), {});
    await open();
    check(await left() === 323 && await percent() === 0, 'у другой работы своя нить — осталось ' + await left());
    check(!errors.length, 'возврат без ошибок страницы, каталог недоступен');
  } finally {
    await ctx.close();
  }
}

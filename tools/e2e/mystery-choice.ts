import type { Browser, Page } from 'playwright';
import type { Pattern } from '../../src/engine/pattern';
import { firstThreadPosition } from '../../src/engine/regions';
import { seed, seedWork } from './seed';

/** Случай из 1.1.39 на «Водяных лилиях». Начало тёмной группы поверх первой, до первого процента. */
export async function checkMysteryChoice(browser: Browser, base: string, p: Pattern,
  check: (ok: boolean, what: string) => void, capture?: (page: Page, name: string) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    await ctx.route('**/uzory/v1/**', (route) => route.abort('internetdisconnected'));
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    const id = (key: string) => page.getByTestId(key);
    const wait = (ms = 780) => page.waitForTimeout(ms);
    const text = async (key: string) => (await id(key).innerText({ timeout: 7000 })).replace(/\s+/g, ' ');
    const tap = async (key: string) => { await id(key).tap(); await wait(); };
    const twice = async (x: number, y: number) => {
      const t = Date.now() / 1000;
      for (const d of [0, 0.095]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t + d, touchPoints: [{ id: 1, x, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + d + 0.025, touchPoints: [] });
      }
      await wait();
    };
    await page.goto(base);
    const work = seed('w-olive', p, [], firstThreadPosition(p, 0)!);
    await seedWork(page, { ...work, mystery: true }, {});
    await tap('continue');
    await id('mystery-amount').waitFor();
    await wait(1100);
    await twice(236, 330);
    check(await text('mystery-amount') === '31 из 180 900', 'первая группа без вопроса');
    await page.touchscreen.tap(262, 218);
    await wait();
    await capture?.(page, 'other');
    const hint = await text('hint');
    check(hint.includes('39') && hint.includes('тёмно-оливковая'), 'подсказка о тёмной нити — ' + hint);
    await tap('pick');
    await twice(262, 218);
    const prompt = await text('dialog');
    check(prompt.includes('47 клеток') && prompt.includes('79 из 180 900'), 'прогноз до первого процента — ' + prompt);
    await capture?.(page, 'predict');
    await tap('dialog-preview');
    await id('fill-preview').waitFor();
    const description = await text('dialog');
    check(description.includes('тёмно-оливковая') && description.includes('79 из 180 900'),
      'в просмотре та же нить и точное число');
    await capture?.(page, 'olive');
    await tap('dialog-decline');
    check(await text('mystery-amount') === '32 из 180 900', 'после отказа оставлен первый стежок');
    await twice(262, 218);
    check(await text('dialog') === prompt, 'повторный прогноз на той же клетке совпал');
    await tap('dialog-accept');
    await capture?.(page, 'actual');
    check(await text('mystery-amount') === '79 из 180 900', 'точное совпадение с прогнозом');
    await tap('all-threads');
    await capture?.(page, 'names');
    check((await text('thread-picker')).includes('тёмно-оливковая'), 'список называет выбранную нить тем же именем');
    for (const key of [37, 38, 39]) {
      const label = await id('pick-thread-' + key).getAttribute('aria-label');
      check(!!label?.includes('оливковая') && label.includes(String(key)), 'подпись для диктора — ' + label);
    }
    await page.reload();
    await tap('continue');
    await id('mystery-amount').waitFor();
    await wait(1100);
    check(await text('mystery-amount') === '79 из 180 900' && await text('active-thread') === '39', 'продолжение тайны после просмотра');
    await capture?.(page, 'after-olive');
    await cdp.detach();
  } finally {
    await ctx.close();
  }
}

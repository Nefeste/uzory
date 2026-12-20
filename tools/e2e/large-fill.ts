import type { Browser, Page } from 'playwright';
import type { Pattern } from '../../src/engine/pattern';
import { seed, seedWork } from './seed';

/** Большая красная группа на «Берегине». Одна клетка уже легла, заливка требует выбора. */
export async function checkLargeFill(browser: Browser, base: string, p: Pattern,
  check: (ok: boolean, what: string) => void, capture?: (page: Page, name: string) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = (s: string) => page.getByTestId(s);
    const open = async () => {
      await id('continue').tap({ timeout: 12000 });
      await id('thread-1').waitFor();
      await page.waitForTimeout(1000);
    };
    const left = async () => (await id('where').innerText()).match(/\d+$/)?.[0];
    const dialog = async () => (await id('dialog').innerText({ timeout: 4000 })).replace(/\s+/g, ' ');
    const cdp = await ctx.newCDPSession(page);
    const double = async (y = 203) => {
      const t = Date.now() / 1000;
      for (const delta of [0, 0.095]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t + delta, touchPoints: [{ id: 1, x: 150, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + delta + 0.025, touchPoints: [] });
      }
      await page.waitForTimeout(800);
    };
    await page.goto(base);
    const work = seed('w-e2e-fill', p, [], { x: p.w / 2, y: p.h / 2 });
    await seedWork(page, work, {});
    await open();
    const initial = await left();
    await capture?.(page, 'start');
    await double();
    await capture?.(page, 'choice');
    const prompt = await dialog();
    await id('dialog-preview').tap();
    await id('fill-preview').waitFor();
    await page.waitForTimeout(900);
    await capture?.(page, 'plan');
    check(await left() === '322' && (await dialog()).includes('294 клетки'), 'просмотр ничего не вышил, показано прежнее число клеток');
    await page.keyboard.press('+');
    await id('preview-back').tap();
    check(await dialog() === prompt, 'возврат из просмотра к тому же выбору');
    await id('dialog-preview').tap();
    await id('fill-preview').waitFor();
    await id('dialog-decline').tap();
    await page.waitForTimeout(600);
    const declined = await left();
    await capture?.(page, 'manual');
    check(initial === '323' && prompt.includes('294 клетки') && prompt.includes('65 %') && declined === '322',
      `большая заливка, вручную — ${initial} → ${declined}, ${prompt}`);
    await id('thread-2').tap();
    await id('thread-1').tap();
    await page.touchscreen.tap(176, 203);
    await page.waitForTimeout(600);
    await double();
    const next = await dialog();
    await id('dialog-preview').tap();
    await id('fill-preview').waitFor();
    await page.waitForTimeout(700);
    check((await dialog()).includes('293 клетки'), 'пересчёт и при просмотре после ручного стежка');
    await capture?.(page, 'recount');
    await id('dialog-accept').tap();
    await page.waitForTimeout(900);
    const filled = await left();
    const percent = await id('percent').innerText();
    await capture?.(page, 'filled');
    check(next.includes('293 клетки') && next.includes('65 %') && filled === '28' && percent.startsWith('65'),
      `после ручного стежка и выбора — ${next}, остаток ${filled}, готово ${percent}`);
    await id('back').tap();
    await id('home-library').waitFor();
    await page.reload();
    await open();
    const returned = await left();
    check(returned === '28' && !(await id('dialog').count()), `повторное открытие после большой заливки — ${returned}`);
    // Второе касание попадает туда, где появляется кнопка «Вышить сразу».
    await seedWork(page, work, {});
    await open();
    await double(372);
    const button = (await id('dialog-accept').boundingBox({ timeout: 5000 }))!;
    const over = button.x <= 150 && button.x + button.width >= 150 && button.y <= 372 && button.y + button.height >= 372;
    await page.touchscreen.tap(20, 100);
    await page.waitForTimeout(450);
    check(over && await left() === '322' && !await id('dialog').count(), 'отпускание над кнопкой не приняло заливку, фон закрыл окно');
    await double(372);
    await id('dialog').waitFor({ timeout: 4000 });
    await id('dialog-preview').tap();
    await id('fill-preview').waitFor();
    await page.reload();
    await open();
    check(await left() === '322' && !await id('dialog').count(), 'после перезагрузки без выбора остался один стежок');
    await seedWork(page, work, { 'uzory.settings.v1': JSON.stringify({ fill: false }) });
    await open();
    await double();
    const off = await left();
    check(off === '322' && !await id('dialog').count() && !errors.length, `заливка выключена — ${off}, ошибок ${errors.length}`);
  } finally {
    await ctx.close();
  }
}

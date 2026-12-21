import type { Browser, Page } from 'playwright';
import { canvasReady } from './canvas-ready';

/** Обновление с настройками до 1.2. Касания в портретном окне, без каталога. */
export async function checkCanvasSettings(browser: Browser, base: string, check: (ok: boolean, what: string) => void,
  doubleTap: (page: Page, x: number, y: number) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  try {
    await ctx.route('**/uzory/v1/**', r => r.abort('internetdisconnected'));
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const id = (s: string) => page.getByTestId(s);
    const wait = (ms = 650) => page.waitForTimeout(ms);
    const checked = async (name: string) => {
      const state = await id(name).getAttribute('aria-checked');
      if (state === null) throw new Error(name + ' — не указано состояние переключателя');
      return state === 'true';
    };
    const left = async () => Number((await id('where').innerText()).match(/\d+$/)?.[0]);
    const learned = () => page.evaluate(() => JSON.parse(localStorage.getItem('uzory.player.v1')!).hints as string[]);
    const open = async () => {
      await id('first-stitch').tap();
      await id('thread-1').waitFor();
      await canvasReady(page);
    };
    // Между появлением катушек, показом совета и записью в хранилище бывает несколько кадров.
    const firstTip = async () => {
      await id('hint-start').waitFor({ timeout: 5000 });
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('uzory.player.v1') ?? '{}').hints?.includes('start'),
        null, { timeout: 5000 });
      return await id('hint-start').isVisible() && (await learned()).includes('start');
    };
    await page.addInitScript(() => {
      if (!localStorage.getItem('uzory.settings.v1')) {
        localStorage.setItem('uzory.settings.v1', JSON.stringify({ sound: false, music: false, fill: true, hints: true }));
      }
    });
    await page.goto(base);
    await open();
    check(await firstTip(), 'первый совет записан до первого стежка');
    await page.reload();
    await open();
    await wait();
    check(!await id('hint-start').count() && (await learned()).includes('start') && await left() === 73, 'проигнорированный совет не вернулся после перезапуска');
    const b = (await id('canvas').boundingBox())!;
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    const other = y - 6 * 18, top = y - 9 * 18;
    await page.touchscreen.tap(x, other);
    await id('hint-hold').waitFor({ timeout: 5000 });
    check((await id('hint-hold').innerText()).includes('Удерживайте номер') && await id('pick').isVisible(),
      'при первом касании другой цифры видны совет и кнопка выбора');
    await id('thread-1').tap();
    await wait();
    await page.touchscreen.tap(x, other);
    await wait();
    check(!await id('hint-hold').count() && await id('pick').isVisible(), 'повторное касание предлагает только выбор');
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: other, id: 1 }] });
    await wait(820);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await wait();
    check(await left() === 64 && !await id('pick').count(), 'удержание цифры выбрало нить без стежка');
    await id('thread-1').tap();
    await wait();
    await doubleTap(page, x, top);
    await id('dialog-skip-confirm').waitFor({ timeout: 6000 });
    await wait();
    check(!await checked('dialog-skip-confirm') && !(await learned()).includes('brush') && !await id('hint-brush').count(),
      'без новой настройки вопрос включён, под окном совет о кисти не показан и не списан');
    await id('dialog-skip-confirm').tap();
    await id('dialog-preview').tap();
    await id('fill-preview').waitFor();
    check(await checked('dialog-skip-confirm'), 'при просмотре группы отметка сохранилась');
    await id('dialog-skip-confirm').tap();
    await id('preview-back').tap();
    check(!await checked('dialog-skip-confirm'), 'снять отметку можно до решения');
    await id('dialog-skip-confirm').tap();
    await id('dialog-decline').tap();
    await wait(1600);
    check(await left() === 72, 'флажок и ручное продолжение оставили один стежок');
    await page.reload();
    await id('home-settings').tap();
    check(!await checked('set-confirm-fill') && await checked('set-fill') && !await checked('set-sound'),
      'после перезапуска вопрос отключён, прежние настройки жеста и звука сохранены');
    await id('set-hints').tap();
    await id('back').tap();
    await open();
    await doubleTap(page, x, top);
    await wait(950);
    check(!await id('dialog').count() && await left() === 5 && !await id('hint-where').count(),
      'без вопроса вышит только контур, без обучения нет совета о поиске');
    await id('menu').tap();
    await id('menu-settings').tap();
    await id('set-hints').tap();
    check(!await checked('set-confirm-fill') && !(await learned()).length, 'начать обучение заново можно отдельно от вопроса');
    await id('set-confirm-fill').tap();
    await id('set-fill').tap();
    check(!await checked('set-fill') && await checked('set-confirm-fill'), 'выключение жеста не сбивает выбор подтверждения');
    await id('set-fill').tap();
    await id('back').tap();
    await id('thread-1').waitFor();
    await canvasReady(page);
    check(await firstTip(), 'после повторного включения первый совет снова показан и записан');
    await id('thread-2').tap();
    await wait();
    await doubleTap(page, x, other);
    await id('dialog-skip-confirm').waitFor({ timeout: 6000 });
    check(!await checked('dialog-skip-confirm') && !errors.length, 'после включения вопрос вернулся на следующей нити без ошибок');
  } finally {
    await ctx.close();
  }
}

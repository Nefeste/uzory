import type { Browser, Page } from 'playwright';

/** Оба контура, экран 360 × 740. Повтор P02–P03 проверки 1.1.7 и P11–P12 проверки 1.1.8 без доступа к каталогу. */
export async function checkFirstFill(browser: Browser, base: string, check: (ok: boolean, what: string) => void,
  capture?: (page: Page, name: string) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    await ctx.route('**/uzory/v1/**', (route) => route.abort('internetdisconnected'));
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const id = (name: string) => page.getByTestId(name);
    const wait = (ms: number) => page.waitForTimeout(ms);
    const left = async () => Number((await id('where').innerText()).match(/\d+$/)?.[0]);
    const percent = async () => parseInt(await id('percent').innerText(), 10);
    const open = async () => {
      await id('first-stitch').tap({ timeout: 30000 });
      await id('thread-1').waitFor();
      await wait(1200);
    };
    const cdp = await ctx.newCDPSession(page);
    const double = async (x: number, y: number) => {
      const t = Date.now() / 1000;
      for (const d of [0, 0.095]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t + d, touchPoints: [{ x, y, id: 1 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + d + 0.025, touchPoints: [] });
      }
      await wait(750);
    };
    await page.goto(base);
    await open();
    await capture?.(page, 'start');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 186, id: 1 }] });
    for (let i = 1; i <= 15; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 160 + 40 * i / 15, y: 186, id: 1 }] });
      await wait(21);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(850);
    const row = await left();
    await capture?.(page, 'row');
    await double(144, 204);
    await capture?.(page, 'choice');
    const prompt = (await id('dialog').innerText({ timeout: 5000 })).replace(/\s+/g, ' ');
    await id('dialog-decline').tap();
    await wait(600);
    const manual = await left();
    await capture?.(page, 'manual');
    check(row === 70 && prompt.includes('64 клетки') && prompt.includes('43 %') && manual === 69 && await percent() === 2,
      `первый контур, вручную — ${row} → ${manual}, ${prompt}`);
    await double(144, 204);
    const repeated = (await id('dialog').innerText({ timeout: 5000 })).replace(/\s+/g, ' ');
    await id('dialog-accept').tap();
    await wait(900);
    const filled = await left();
    await capture?.(page, 'filled');
    check(prompt === repeated && filled === 5 && await percent() === 43, `повтор на том же стежке — осталось ${filled}, итог ${await percent()} %`);
    await double(180, 330);
    await wait(600);
    const next = await left();
    await capture?.(page, 'cross');
    check(!await id('dialog').count() && next === 64 && await percent() === 46, `малый крест без вопроса — следующая нить, осталось ${next}`);
    await page.reload();
    await open();
    const saved = await left();
    await capture?.(page, 'resume');
    check(saved === 64 && await percent() === 46 && !await id('dialog').count() && !errors.length,
      `контур и крест после перезагрузки без каталога — ${await percent()} %, осталось ${saved}, ошибок ${errors.length}`);

    // После углового креста воспроизводим положение P11 перед вторым контуром.
    await double(306, 204);
    await wait(650);
    check(!await id('dialog').count() && await left() === 59 && await percent() === 49,
      'зелёный уголок без вопроса — 49 %, осталось ' + await left());
    await page.reload();
    await open();
    await capture?.(page, 'green');
    check(await left() === 59 && await percent() === 49, 'уголок после перезагрузки — осталось ' + await left());
    const question = async () => (await id('dialog').innerText({ timeout: 6000 })).replace(/\s+/g, ' ');
    await double(180, 222);
    const green = await question();
    await capture?.(page, 'offer');
    await id('dialog-decline').tap();
    await wait(600);
    const after = await left();
    await capture?.(page, 'declined');
    check(green.includes('43 клетки') && green.includes('77 %') && after === 58 && await percent() === 50,
      'второй контур, вручную — 59 → ' + after + ', ' + green);
    await id('thread-3').tap();
    await wait(500);
    check(await left() === 20, 'золотая нить — осталось ' + await left());
    await id('thread-2').tap();
    await wait(550);
    check(await left() === 58 && !await id('dialog').count(), 'зелёная нить после возврата — осталось ' + await left());
    await double(180, 222);
    const again = await question();
    await id('dialog-accept').tap();
    await wait(900);
    await capture?.(page, 'accepted');
    check(again === green && await left() === 15 && await percent() === 77, 'повтор второго контура — ' + again);
    await page.reload();
    await open();
    await capture?.(page, 'saved');
    check(await left() === 15 && await percent() === 77 && !await id('dialog').count() && !errors.length,
      'оба контура без каталога — ' + await percent() + ' %, осталось ' + await left() + ', ошибок ' + errors.length);
  } finally {
    await ctx.close();
  }
}

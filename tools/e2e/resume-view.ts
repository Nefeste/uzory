import type { Browser } from 'playwright';

/** Возврат после изменения только вида, когда нового штриха для автосохранения нет. */
export async function checkResumeView(browser: Browser, base: string, check: (ok: boolean, what: string) => void) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  try {
    await ctx.route('**/uzory/v1/**', (r) => r.abort('internetdisconnected'));
    // Сравниваем канву и карту до пикселя. Скруглённый край совета браузер
    // сглаживает по-разному. Сам совет проверяет zoom-tap.ts.
    await ctx.addInitScript(() => {
      localStorage.setItem('uzory.settings.v1', JSON.stringify({ hints: false }));
    });
    const page = await ctx.newPage();
    const id = (name: string) => page.getByTestId(name);
    const open = async () => {
      await id('first-stitch').tap({ timeout: 30000 });
      await id('thread-3').waitFor();
      await page.waitForTimeout(1000);
    };
    await page.goto(base);
    await open();
    const canvas = id('canvas');
    const box = (await canvas.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(1000);
    await id('thread-3').tap();
    await id('toggle-map').tap();
    await page.keyboard.press('0');
    await page.waitForTimeout(600);
    await page.touchscreen.tap(box.x + box.width - 87, box.y + 20);
    await page.waitForTimeout(1250);
    const before = await canvas.screenshot();
    const selected = await id('where').innerText();
    await page.reload();
    await open();
    check((await id('toggle-map').innerText()).includes('Убрать') && selected.endsWith('20')
      && (await id('where').innerText()) === selected, 'после перезагрузки без каталога вернулись карта и третья нить');
    check(before.equals(await canvas.screenshot()), 'после перезагрузки совпали масштаб и угол узора до пикселя');
  } finally {
    await ctx.close();
  }
}

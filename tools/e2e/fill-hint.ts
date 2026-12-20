import type { Browser, Page } from 'playwright';
import { openCamera } from '../../src/canvas/camera';

/** Первый стежок без каталога. Проверяем реальную подсказку до первой заливки. */
export async function checkFillHint(browser: Browser, base: string, check: (ok: boolean, what: string) => void,
  capture?: (page: Page, name: string) => Promise<void>) {
  for (const mode of ['touch', 'mouse', 'off']) {
    const mouse = mode === 'mouse';
    const ctx = await browser.newContext({
      viewport: mouse ? { width: 720, height: 860 } : { width: 320, height: 680 },
      hasTouch: !mouse, isMobile: !mouse,
    });
    try {
      await ctx.route('**/uzory/v1/**', (r) => r.abort('internetdisconnected'));
      await ctx.addInitScript((fill) => {
        localStorage.setItem('uzory.settings.v1', JSON.stringify({ bigNumbers: true, fill }));
      }, mode !== 'off');
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const id = (name: string) => page.getByTestId(name);
      await page.goto(base);
      if (mouse) await id('first-stitch').click();
      else await id('first-stitch').tap();
      await id('thread-1').waitFor();
      await page.waitForTimeout(1200);
      const box = (await id('canvas').boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      if (mouse) await page.mouse.click(x, y);
      else await page.touchscreen.tap(x, y);
      await page.waitForTimeout(800);
      const hint = id('hint-fill');
      const left = (await id('where').innerText()).trim();
      await capture?.(page, mode);
      check(left.endsWith('72') && !errors.length, 'первый стежок ' + mode + ' — ' + left);
      if (mode === 'off') {
        check(!await hint.count(), 'без заливки нет совета о двойном касании');
        continue;
      }
      const brush = await id('hint-brush').innerText({ timeout: 5000 });
      check(!await hint.count() && brush.includes(mouse ? 'мышью' : 'пальцем'),
        'после первого стежка сначала кисть — ' + mode);
      const { s } = openCamera(19, 19, box.width, box.height, true);
      const cross = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      const edges = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) =>
        [[3 * i, 5 * j], [4 * i, 5 * j], [4 * i, 4 * j]]));
      for (const [n, [dx, dy]] of [...cross, ...edges].slice(0, 15).entries()) {
        if (mouse) await page.mouse.click(x + dx * s, y + dy * s);
        else await page.touchscreen.tap(x + dx * s, y + dy * s);
        await page.waitForTimeout(320);
        if (n === 13) check(!await hint.count() && (await id('where').innerText()).trim().endsWith('58'),
          'на 15-м стежке ещё нет совета о заливке — ' + mode);
      }
      const words = (await hint.innerText({ timeout: 5000 })).replace(/\s+/g, ' ');
      const rect = (await hint.boundingBox())!;
      const inside = rect.x >= box.x && rect.x + rect.width <= box.x + box.width
        && rect.y > y && rect.y + rect.height <= box.y + box.height;
      check(inside && !errors.length && (await id('where').innerText()).trim().endsWith('57')
        && words.includes(mouse ? 'Один щелчок' : 'Два касания')
        && words.includes('вся группа') && words.includes('за краем') && rect.height <= 60,
      'совет о заливке ' + mode + ', высота ' + rect.height + ' — ' + words);
    } finally {
      await ctx.close();
    }
  }
}

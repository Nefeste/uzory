import type { Browser, Page } from 'playwright';
import sharp from 'sharp';
import type { Pattern } from '../../src/engine/pattern';
import { seed, seedWork } from './seed';

/** На первой схеме один красный крестик. Берём центр его пикселей, а не координаты камеры из кода. */
async function mark(page: Page) {
  const { data, info } = await sharp(await page.getByTestId('canvas').screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let x = 0, y = 0, n = 0;
  for (let i = 0; i < data.length; i += 3) {
    if (data[i] < 100 || data[i + 1] > 65 || data[i + 2] > 90) continue;
    x += (i / 3) % info.width;
    y += Math.floor(i / 3 / info.width);
    n++;
  }
  if (n < 100) throw Error('Не нашли контрольный стежок');
  return { x: x / n, y: y / n, pixels: n };
}

/** Симметричный щипок не должен одновременно двигать канву правой кнопкой мыши. */
export async function checkPinch(browser: Browser, base: string, first: Pattern, check: (ok: boolean, what: string) => void,
  capture?: (page: Page, name: string) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    await ctx.route('**/uzory/v1/**', (r) => r.abort('internetdisconnected'));
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    const id = (key: string) => page.getByTestId(key);
    await page.goto(base);
    // Сохраняем условия воспроизведения даже когда новая работа открывается целиком.
    const at = { x: first.w / 2, y: first.h / 2, scale: 28, big: false };
    await seedWork(page, seed('w-anchor', first, [], at), {});
    await id('first-stitch').tap();
    await id('thread-1').waitFor();
    await page.waitForTimeout(1500);
    const box = (await id('canvas').boundingBox())!;
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(900);
    const before = await mark(page);
    const left = await id('where').innerText();
    await capture?.(page, 'anchor');
    const gesture = async (r1: number, r2: number, dx = 0) => {
      for (let j = 0; j <= 12; j++) {
        const r = r1 + (r2 - r1) * j / 12;
        const cx = x + dx * j / 12;
        await cdp.send('Input.dispatchTouchEvent', { type: j === 0 ? 'touchStart' : 'touchMove',
          touchPoints: [{ x: cx - r, y, id: 0 }, { x: cx + r, y, id: 1 }] });
        await page.waitForTimeout(30);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(950);
      return mark(page);
    };
    const close = await gesture(155, 98);
    await capture?.(page, 'pinch-in');
    const apart = await gesture(95, 150);
    check(close.pixels < before.pixels * 0.85 && apart.pixels > close.pixels * 1.1, 'щипок действительно уменьшает и увеличивает крестик');
    await capture?.(page, 'pinch-out');
    for (const [name, at] of [['сведение', close], ['разведение', apart]] as const) {
      const d = Math.hypot(at.x - before.x, at.y - before.y);
      check(d < 8, `${name} пальцев вокруг стежка, смещение ${d.toFixed(1)} точки`);
    }
    const moved = await gesture(70, 70, 54);
    check(moved.x - apart.x > 20 && Math.abs(moved.y - apart.y) < 8, 'два пальца переносят тот же стежок');
    await capture?.(page, 'two-pan');
    check(await id('where').innerText() === left, 'жесты двух пальцев не добавили стежков');
    await cdp.detach();
  } finally {
    await ctx.close();
  }
}

// Кисть и камера (docs/06-testing.md, «Канва»): обход сетки против перебора, пределы камеры,
// размер номера на клетке.
import { describe, expect, test } from 'bun:test';
import { canvasPosition, inMap, mapRect, showDetail, clampScale, clampX, fittedCamera, fitScale, MAX_DP, NUMBERS_DP, OPEN_BIG_DP, openCamera, wheelFactor, zoomAround } from '../../src/canvas/camera';
import { DIGIT_FONT_SIZE, GLYPH_H } from '../../src/canvas/glyphs';
import { SKSL } from '../../src/canvas/shader';
import { traverse } from '../../src/canvas/traverse';
import { rng } from '../../src/engine/seed';

/** Пересекает ли отрезок клетку (открытый квадрат) — точная проверка отсечением. */
function hits(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const clip = (p: number, q: number) => {
    if (p === 0) return q > 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  return clip(-dx, x0 - cx) && clip(dx, cx + 1 - x0) && clip(-dy, y0 - cy) && clip(dy, cy + 1 - y0) && t0 <= t1;
}

describe('кисть: обход сетки', () => {
  test('проходит все клетки, которые пересекает отрезок, и только их', () => {
    const r = rng(5);
    const w = 40;
    const h = 30;
    for (let k = 0; k < 3000; k++) {
      const x0 = r() * 44 - 2;
      const y0 = r() * 34 - 2;
      const len = k % 3 === 0 ? r() * 2 : r() * 25;
      const a = r() * Math.PI * 2;
      const x1 = x0 + Math.cos(a) * len;
      const y1 = y0 + Math.sin(a) * len;
      const got: number[] = [];
      traverse(x0, y0, x1, y1, w, h, got);
      const want = new Set<number>();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (hits(x0, y0, x1, y1, x, y)) want.add(y * w + x);
      expect(new Set(got)).toEqual(want);
      expect(new Set(got).size).toBe(got.length);
    }
  });

  test('клетки — в порядке движения пальца', () => {
    const out: number[] = [];
    traverse(0.5, 0.5, 5.5, 0.5, 10, 10, out);
    expect(out).toEqual([0, 1, 2, 3, 4, 5]);
    const back: number[] = [];
    traverse(5.5, 0.5, 0.5, 0.5, 10, 10, back);
    expect(back).toEqual([5, 4, 3, 2, 1, 0]);
  });

  test('касание без движения — одна клетка; за краем узора — ничего', () => {
    const out: number[] = [];
    traverse(3.2, 4.7, 3.2, 4.7, 10, 10, out);
    expect(out).toEqual([43]);
    const none: number[] = [];
    traverse(-3, -3, -1, -2, 10, 10, none);
    expect(none).toEqual([]);
  });
});

describe('камера', () => {
  test('масштаб не выходит за пределы', () => {
    const fit = fitScale(120, 120, 400, 700);
    expect(clampScale(0.1, 120, 120, 400, 700)).toBe(fit);
    expect(clampScale(1000, 120, 120, 400, 700)).toBe(MAX_DP);
  });

  test('канву нельзя увести за край дальше половины экрана', () => {
    expect(clampX(10000, 30, 120, 400)).toBe(200);
    expect(clampX(-10000, 30, 120, 400)).toBe(200 - 120 * 30);
  });

  test('малая картинка открывается целиком, большая — в рабочем масштабе', () => {
    const small = openCamera(17, 17, 400, 700, false);
    expect(small.s).toBeGreaterThanOrEqual(NUMBERS_DP);
    expect(small.tx).toBeCloseTo((400 - 17 * small.s) / 2);
    expect(openCamera(120, 120, 400, 700, false).s).toBe(28);
    expect(openCamera(120, 120, 400, 700, true).s).toBe(36);
  });

  test('масштаб вокруг точки: клетка под курсором остаётся под ним', () => {
    const c = { s: 20, tx: -300, ty: -500 };
    const z = zoomAround(c, 130, 240, 1.5, 120, 120, 400, 700);
    expect(z.s).toBe(30);
    expect((130 - z.tx) / z.s).toBeCloseTo((130 - c.tx) / c.s);
    expect((240 - z.ty) / z.s).toBeCloseTo((240 - c.ty) / c.s);
    // дальше «всего узора» и ближе предела — нельзя
    expect(zoomAround(c, 0, 0, 0.001, 120, 120, 400, 700).s).toBe(fitScale(120, 120, 400, 700));
    expect(zoomAround(c, 0, 0, 1000, 120, 120, 400, 700).s).toBe(MAX_DP);
  });

  test('колёсико: щелчок — в 1,22 раза, обратно — столько же; строки и страницы — в точках', () => {
    expect(wheelFactor(-100, 0, false, 700)).toBeCloseTo(1.2214, 3);
    expect(wheelFactor(-100, 0, false, 700) * wheelFactor(100, 0, false, 700)).toBeCloseTo(1);
    expect(wheelFactor(-3, 1, false, 700)).toBeCloseTo(wheelFactor(-48, 0, false, 700));
    expect(wheelFactor(1, 2, false, 700)).toBeCloseTo(wheelFactor(700, 0, false, 700));
    // щипок на тачпаде: мелкие шаги с Ctrl
    expect(wheelFactor(-10, 0, true, 700)).toBeCloseTo(Math.exp(0.1));
  });
});

describe('номер на клетке (docs/08-game-design.md, «Для старшей аудитории»)', () => {
  // Номер рисует шейдер: ячейка атласа (GLYPH_H точек, шрифт DIGIT_FONT_SIZE) встаёт в долю gh
  // высоты клетки. Номера видны с клетки NUMBERS_DP, и мельче всего номер на ней. Здесь dp — это sp:
  // номера на канве растут с масштабом, а не со шрифтом телефона.
  const gh = Number(/float gh = ([\d.]+);/.exec(SKSL)?.[1]);
  const sp = (cell: number) => (DIGIT_FONT_SIZE * gh * cell) / GLYPH_H;

  test('в рабочем масштабе номер не мельче 13 sp; «Крупные номера» — клетка 36 dp', () => {
    expect(gh).toBeGreaterThan(0);
    expect(sp(NUMBERS_DP)).toBeGreaterThanOrEqual(13);
    expect(OPEN_BIG_DP).toBe(36);
  });
});

test('закрытая карта пропускает касания, открытую можно вызвать даже при виде целиком', () => {
  for (const width of [360, 412]) {
    const fit = fitScale(19, 19, width, 600);
    expect(mapRect(19, 19, width, 600, fit)).toBeNull();
    expect(inMap(null, width - 50, 50)).toBe(false);
    expect(inMap(mapRect(19, 19, width, 600, fit, true), width - 50, 50)).toBe(true);
  }
});

test('готовая вышивка сохраняет фактуру без изменения масштаба номеров', () => {
  expect(showDetail(14, 1, true)).toBe(true);
  expect(showDetail(6, 2, true)).toBe(true);
  expect(showDetail(5, 2, true)).toBe(true);
  expect(showDetail(144 / 19, 1, true)).toBe(true);
  expect(showDetail(3.5, 2, true)).toBe(true);
  expect(showDetail(6.99, 1, true)).toBe(false);
  expect(showDetail(7, 1, false)).toBe(false);
  expect(showDetail(14, 3, false)).toBe(false);
  expect(showDetail(NUMBERS_DP, 1, false)).toBe(true);
});

test('продолжение у края, смена масштаба в настройках и старый указатель', () => {
  const camera = { s: 44, tx: 70, ty: 192 };
  const at = canvasPosition(camera, 360, 560, false, true, 2, { w: 19, h: 19 });
  expect(at).toMatchObject({ x: 2.5, y: 2, map: true, thread: 2 });
  expect(openCamera(19, 19, 360, 560, false, at)).toEqual(camera);
  expect(openCamera(80, 80, 360, 560, true, at).s).toBe(OPEN_BIG_DP);
  expect(openCamera(80, 80, 360, 560, false, { x: 2.5, y: 2 }).s).toBe(28);
  expect(openCamera(19, 19, 430, 760, false, { ...at, scale: 2 }).s).toBe(fitScale(19, 19, 430, 760));
  expect(openCamera(80, 80, 360, 560, false, { ...at, x: NaN })).toEqual(openCamera(80, 80, 360, 560, false));
});

test('отпускание на общем плане показывает все углы, крупный план не сбрасывается', () => {
  const s = fitScale(19, 19, 360, 480);
  const fit = fittedCamera(s, 19, 19, 360, 480);
  expect(fit?.tx).toBeCloseTo(12);
  expect(fit?.ty).toBeCloseTo(72);
  expect(fittedCamera(s + 1, 19, 19, 360, 480)).toBeNull();
  expect(fittedCamera(1, 720, 19, 360, 480)).toBeNull();
  expect(fittedCamera(1, 19, 500, 360, 480)).toBeNull();
});

test('высота изменилась после записи вида до первого стежка — общий план по-прежнему целый', () => {
  const p = { w: 23, h: 23 };
  const initial = openCamera(p.w, p.h, 720, 678, false);
  const saved = canvasPosition(initial, 720, 678, false, false, 0, p);
  expect(saved.fit).toBe(true);
  expect(openCamera(p.w, p.h, 720, 578, false, saved)).toEqual(openCamera(p.w, p.h, 720, 578, false));
  const shifted = canvasPosition({ ...initial, ty: initial.ty + 35 }, 720, 678, false, true, 1, p);
  expect(shifted.fit).toBe(false);
  expect(openCamera(p.w, p.h, 720, 578, false, shifted).s).toBe(initial.s);
});

import { expect, test } from 'bun:test';
import { cornerView, NUMBERS_DP, OPEN_DP, openCamera, canvasPosition } from '../../src/canvas/camera';
import { separateCorners } from '../../src/engine/regions';
import type { Pattern } from '../../src/engine/pattern';
import { ru } from '../../src/i18n/ru';

test('два угла, одна деталь и незаконченный контур', () => {
  const cells = new Uint8Array(19 * 19).fill(255);
  const p = { w: 19, h: 19, cells } as Pattern;
  const done = new Uint8Array(cells.length);
  cells[40] = cells[41] = cells[320] = cells[180] = 1;
  expect(separateCorners(p, done, 1)).toBe(false);
  done[180] = 1;
  expect(separateCorners(p, done, 1)).toBe(true);
  done[320] = 1;
  expect(separateCorners(p, done, 1)).toBe(false);
  expect(separateCorners(p, done, 0)).toBe(false);
});

test('уголки помещаются с номерами, после возврата доступны те же клетки', () => {
  const w = 19 * NUMBERS_DP;
  const c = cornerView(19, 19, w, 530, OPEN_DP, false, false)!;
  expect(c).toEqual({ s: NUMBERS_DP, tx: 0, ty: 94 });
  const at = canvasPosition(c, w, 530, false, false, 1, { w: 19, h: 19 });
  expect(openCamera(19, 19, w, 530, false, at)).toEqual(c);
  expect(cornerView(19, 19, w - 1, 530, OPEN_DP, false, false)).toBeUndefined();
  expect(cornerView(19, 19, w, 530, c.s, false, false)).toBeUndefined();
});

test('сохраняем точный поиск при увеличении, на коротком экране и с крупными номерами', () => {
  expect(cornerView(19, 19, 360, 558, OPEN_DP, false, false)).toBeDefined();
  expect(cornerView(19, 19, 360, 558, OPEN_DP + 1, false, false)).toBeUndefined();
  expect(cornerView(19, 19, 360, 460, OPEN_DP, false, false)).toBeUndefined();
  expect(cornerView(19, 19, 360, 558, OPEN_DP, true, false)).toBeUndefined();
  expect(cornerView(19, 19, 360, 510, OPEN_DP, false, true)).toBeUndefined();
  expect(ru.stitch.corners(5)).toContain('5 клеток');
  expect(ru.stitch.hints.start).toContain('ведите по ряду');
});

test('четыре угла между картой и подсказкой, повторный поиск приближает', () => {
  const c = cornerView(19, 19, 360, 558, OPEN_DP, false, true)!;
  expect(c.s).toBeGreaterThanOrEqual(NUMBERS_DP);
  expect(c.ty).toBeGreaterThanOrEqual(110);
  expect(c.ty + c.s * 19).toBeLessThanOrEqual(558 - 72);
  expect(cornerView(19, 19, 360, 558, c.s, false, true)).toBeUndefined();
  expect(ru.stitch.allCorners).toContain('Где ещё?');
});

test('узкие поля только для нового первого ромба и только если номера помещаются', () => {
  const start = (width: number, big = false) => openCamera(19, 19, width, 557, big, undefined, true);
  expect(start(360)).toEqual({ s: 18, tx: 9, ty: 107.5 });
  expect(start(342).s).toBe(NUMBERS_DP);
  expect(start(341).s).toBe(OPEN_DP);
  expect(start(360, true).s).toBe(36);
  expect(start(412)).toEqual(openCamera(19, 19, 412, 557, false));
  expect(openCamera(19, 19, 360, 557, false).s).toBe(OPEN_DP);
  const at = { x: 3.5, y: 5.5, scale: 37, big: false };
  expect(openCamera(19, 19, 360, 557, false, at, true)).toEqual(openCamera(19, 19, 360, 557, false, at));
  const shown = cornerView(19, 19, 360, 557, start(360).s, false, false)!;
  expect(shown.s).toBeCloseTo(360 / 19);
  expect(cornerView(19, 19, 360, 557, shown.s, false, false)).toBeUndefined();
});

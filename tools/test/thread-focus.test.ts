import { firstThreadPosition } from '../../src/engine/regions';
import type { Pattern } from '../../src/engine/pattern';
import { expect, test } from 'bun:test';
import { openingThread, threadFocus } from '../../src/engine/threadFocus';

test('поиск ведёт к третьей нити сразу после последней зелёной группы', () => {
  const left = Uint32Array.of(0, 5, 20);
  expect(threadFocus(left, 1, true)).toEqual({ selected: 1, target: 1 });
  left[1] = 0;
  expect(threadFocus(left, 1, true)).toEqual({ selected: 2, target: 2 });
  expect(threadFocus(left, 1, false)).toEqual({ selected: 1, target: 2 });
});

test('поиск переходит через конец ряда, последняя галочка не даёт ложной цели', () => {
  expect(threadFocus([1, 0, 0], 2, true)).toEqual({ selected: 0, target: 0 });
  expect(threadFocus([1, 0, 0], 2, false)).toEqual({ selected: 2, target: 0 });
  expect(threadFocus([0], 0, true)).toEqual({ selected: 0, target: -1 });
  expect(threadFocus([0, 0], 1, false)).toEqual({ selected: 1, target: -1 });
});

test('возврат к третьей нити не меняет начальный выбор другой работы', () => {
  const left = Uint32Array.of(28, 38, 16, 26);
  expect(openingThread(left, 2)).toBe(2);
  expect(openingThread(left)).toBe(0);
  for (const choice of [-1, 2, 0.5, NaN, undefined]) expect(openingThread([0, 7], choice)).toBe(1);
  expect(openingThread([0, 0])).toBe(0);
});

test('после настроек галочка остаётся вручную, автоматически выбирается следующая нить', () => {
  const left = [28, 38, 0, 26];
  const choice = openingThread(left, 2);
  expect(threadFocus(left, choice, false)).toEqual({ selected: 2, target: 3 });
  expect(threadFocus(left, choice, true)).toEqual({ selected: 3, target: 3 });
  expect(openingThread(left, 0)).toBe(0);
});

test('начало большой работы при пустом центре — на ближайшей клетке выбранной нити', () => {
  const cells = new Uint8Array(21 * 17).fill(1);
  const p: Pattern = { key: 'flower@1', w: 21, h: 17, threads: [{ name: 'лён', rgb: 1 }, { name: 'мак', rgb: 2 }], cells };
  expect(firstThreadPosition(p, 0)).toBeUndefined();
  cells[0] = cells[8 * p.w + 19] = 0;
  expect(firstThreadPosition(p, 0)).toEqual({ x: 19.5, y: 8.5 });
  cells[8 * p.w + 11] = 0;
  expect(firstThreadPosition(p, 0)).toBeUndefined();
});

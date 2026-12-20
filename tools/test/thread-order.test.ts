import { expect, test } from 'bun:test';
import { THREAD_ITEM, THREAD_PADDING, scrolls, threadOrder } from '../../src/canvas/threadOrder';

test('Берегиня на 360 dp — после последнего красного стежка на x=153 остаётся зелёная № 3', () => {
  const left = new Uint16Array([1, 38, 62, 26]);
  const pos = Math.floor((153 - THREAD_PADDING) / THREAD_ITEM);
  expect(threadOrder(left, 360)[pos]).toBe(2);
  left[0] = 0;
  for (const stay of [0, null]) {
    const t = threadOrder(left, 360, stay)[pos];
    expect(t).toBe(2);
    expect(left[t]).toBe(62);
  }
});

test('оба края учитываются, прокрутка начинается только при нехватке места', () => {
  const left = [0, 38, 62, 26];
  const width = left.length * THREAD_ITEM + 2 * THREAD_PADDING;
  expect(threadOrder(left, 0)).toEqual([0, 1, 2, 3]);
  expect(threadOrder(left, width)).toEqual([0, 1, 2, 3]);
  expect(threadOrder(left, width - 1, 0)).toEqual([0, 1, 2, 3]);
  expect(threadOrder(left, width - 1)).toEqual([1, 2, 3, 0]);
  expect(threadOrder(left, width + 1)).toEqual([0, 1, 2, 3]);
});

test('в длинном ряду в конец уходят только готовые нити, остальные сохраняют порядок', () => {
  const left = [0, 1, 0, 2, 3, 4, 5];
  expect(threadOrder(left, 360, 2)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  expect(threadOrder(left, 360)).toEqual([1, 3, 4, 5, 6, 0, 2]);
});

test('при переполнении показываем активную нить, на точной границе всё помещается', () => {
  const width = 6 * THREAD_ITEM + 2 * THREAD_PADDING;
  expect(scrolls(6, width)).toBe(false);
  expect(scrolls(6, width - 1)).toBe(true);
  expect(scrolls(18, 360)).toBe(true);
  expect(scrolls(3, 320)).toBe(false);
  expect(scrolls(18, 0)).toBe(false);
});

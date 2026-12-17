import { expect, test } from 'bun:test';
import { scrollDirection } from '../../src/engine/scrollBench';

test('край первой порции рядов не завершает спуск, даже при задержке следующей', () => {
  expect(scrollDirection(1, 0, 0, false)).toBe(1);
  expect(scrollDirection(1, 990, 990, false)).toBe(1);
  expect(scrollDirection(1, 990, 990, false)).toBe(1);
  expect(scrollDirection(1, 990, 2800, false)).toBe(1);
  expect(scrollDirection(1, 2800, 2800, false)).toBe(1);
});

test('последний ряд близко, разворот на границе, остановка только наверху', () => {
  expect(scrollDirection(1, 20000, 20001, true)).toBe(1);
  expect(scrollDirection(1, 20001, 20001, true)).toBe(-1);
  expect(scrollDirection(-1, 1, 20001, true)).toBe(-1);
  expect(scrollDirection(-1, 0, 20001, true)).toBe(0);
});

import { expect, test } from 'bun:test';
import { threadFocus } from '../../src/engine/threadFocus';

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

import { expect, test } from 'bun:test';
import { repeatsZoomTap } from '../../src/canvas/zoomTap';

test('после приближения второе касание в той же точке относится к первому жесту', () => {
  expect(repeatsZoomTap(70, 106 - 106, 350 - 350)).toBe(true);
  expect(repeatsZoomTap(0, 0, 0)).toBe(true);
  expect(repeatsZoomTap(249, 0, 0)).toBe(true);
  expect(repeatsZoomTap(250, 0, 0)).toBe(false);
  expect(repeatsZoomTap(-1, 0, 0)).toBe(false);
});

test('отклонение в пределах одного касания допустимо, другая точка действует сразу', () => {
  expect(repeatsZoomTap(70, -6, 0)).toBe(true);
  expect(repeatsZoomTap(70, 0, 6.1)).toBe(false);
  expect(repeatsZoomTap(70, 5, -5)).toBe(false);
});

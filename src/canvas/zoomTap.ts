export const DOUBLE_TAP_MS = 250;
export const HOLD_DP = 6;

/** Сравниваем точки на экране. Пока камера летит, под пальцем меняется клетка. */
export function repeatsZoomTap(gap: number, dx: number, dy: number): boolean {
  'worklet';
  return gap >= 0 && gap < DOUBLE_TAP_MS && Math.hypot(dx, dy) <= HOLD_DP;
}

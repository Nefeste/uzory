/** У виртуального списка нижняя граница растёт по мере отрисовки рядов.
 * До сигнала о последнем ряде ждём на текущей границе, сохраняя направление. */
export function scrollDirection(direction: 1 | -1, y: number, limit: number, lastRow: boolean): 1 | -1 | 0 {
  'worklet';
  if (direction === -1) return y <= 0 ? 0 : -1;
  return lastRow && limit > 0 && y >= limit ? -1 : 1;
}

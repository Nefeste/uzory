export const THREAD_ITEM = 58;
export const THREAD_PADDING = 8;

/** Признак общий у строки поиска и полосы с перестановкой готовых нитей. */
export function scrolls(count: number, width: number): boolean {
  return width > 0 && count * THREAD_ITEM + 2 * THREAD_PADDING > width;
}

/** Пока ширина неизвестна или всё помещается, оставляем исходный порядок номеров. */
export function threadOrder(left: ArrayLike<number>, width: number, stay?: number | null): number[] {
  const order = Array.from({ length: left.length }, (_, t) => t);
  if (!scrolls(left.length, width)) return order;
  const gone = (t: number) => left[t] === 0 && t !== stay;
  return order.sort((a, b) => Number(gone(a)) - Number(gone(b)) || a - b);
}

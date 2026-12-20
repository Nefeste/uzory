import { FIRST_PICTURE, FREE_FIRST, type Picture } from './library';

/** Вторая короткая работа, когда сегодняшняя картинка рассчитана на долгий сеанс. */
export function shortOrnament<P extends Picture & { palette: readonly unknown[] }>(
  all: readonly P[], daily: string, dailyMinutes: number, minutes: (p: P) => number,
): P | undefined {
  if (dailyMinutes <= 5) return undefined;
  return all.find((p) => !p.hidden && !p.trial && p.id !== FIRST_PICTURE && p.id !== daily
    && p.collection === 'ornaments' && p.size === 'S' && p.palette.length <= 3
    && (p.free || p.order < FREE_FIRST) && minutes(p) <= 5);
}

import { nextThread } from './regions';

/** Галочка может остаться выбранной при ручной смене цвета. Поиск всегда ведёт к доступным клеткам. */
export function threadFocus(left: ArrayLike<number>, choice: number, autoNext: boolean) {
  const target = left[choice] > 0 ? choice : nextThread(left, choice);
  const selected = autoNext && target >= 0 ? target : choice;
  return { selected, target };
}

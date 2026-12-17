import { nextThread } from './regions';

/** Галочка может остаться выбранной при ручной смене цвета. Поиск всегда ведёт к доступным клеткам. */
export function threadFocus(left: ArrayLike<number>, choice: number, autoNext: boolean) {
  const target = left[choice] > 0 ? choice : nextThread(left, choice);
  const selected = autoNext && target >= 0 ? target : choice;
  return { selected, target };
}

/** Выбор при возврате с другого экрана. Завершённую нить обрабатывает threadFocus. */
export function openingThread(left: ArrayLike<number>, previous?: number): number {
  if (previous !== undefined && Number.isInteger(previous) && previous >= 0 && previous < left.length) return previous;
  for (let i = 0; i < left.length; i++) if (left[i] > 0) return i;
  return 0;
}

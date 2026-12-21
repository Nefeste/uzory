// Заливка связной области и «Где ещё?» (docs/08-game-design.md, «Управление»). Соседи —
// только по сторонам: по диагонали область не переходит, клетки канвы — граница.
import { CANVAS, type Pattern } from './pattern';

/** Клетки, связанные с `start` по сторонам через клетки, для которых `joins` — да; обход в ширину. */
function flood(p: Pattern, start: number, joins: (i: number) => boolean): number[] {
  const seen = new Uint8Array(p.cells.length);
  const out: number[] = [start];
  seen[start] = 1;
  for (let head = 0; head < out.length; head++) {
    const i = out[head];
    const x = i % p.w, y = (i - x) / p.w;
    const push = (j: number) => {
      if (!seen[j] && joins(j)) { seen[j] = 1; out.push(j); }
    };
    if (x > 0) push(i - 1);
    if (x < p.w - 1) push(i + 1);
    if (y > 0) push(i - p.w);
    if (y < p.h - 1) push(i + p.w);
  }
  return out;
}

/**
 * Заливка: невышитые клетки области `start` — связной по сторонам области той же нити.
 * Вышитые клетки область не разрывают: двойное касание приходит по клетке, которую только
 * что вышило первое касание. Порядок — обход в ширину от `start` (для «Как вышивалось»
 * заливка расходится кругами). Канва — пусто.
 */
export function fillRegion(p: Pattern, stitched: Uint8Array, start: number): number[] {
  if (start < 0 || start >= p.cells.length) return [];
  const t = p.cells[start];
  if (t === CANVAS) return [];
  return flood(p, start, (j) => p.cells[j] === t).filter((i) => !stitched[i]);
}

/** Крупная заливка (docs/08-game-design.md, «Управление»). Первый стежок уже учтён в done. */
export function fillPreview(total: number, done: number, extra: number, confirm = true): number | null {
  if (!confirm || extra < 32) return null;
  return Math.floor(((done + extra) * 100) / total);
}

export interface Group {
  /** центр группы в клетках (дробный) */
  cx: number;
  cy: number;
  /** рамка группы, включительно */
  x0: number; y0: number; x1: number; y1: number;
  cells: number[];
}

/**
 * «Где ещё?»: связная группа невышитых клеток нити `thread`, чей центр ближе всего к точке
 * (x, y) в клетках — обычно к центру экрана. Нить закончена — null.
 */
export function nearestGroup(p: Pattern, stitched: Uint8Array, thread: number, x: number, y: number): Group | null {
  const seen = new Uint8Array(p.cells.length);
  let best: Group | null = null;
  let bestD = Infinity;
  for (let i = 0; i < p.cells.length; i++) {
    if (seen[i] || p.cells[i] !== thread || stitched[i]) continue;
    const cells = flood(p, i, (j) => p.cells[j] === thread && !stitched[j]);
    let sx = 0, sy = 0, x0 = p.w, y0 = p.h, x1 = -1, y1 = -1;
    for (const c of cells) {
      seen[c] = 1;
      const cx = c % p.w, cy = (c - cx) / p.w;
      sx += cx; sy += cy;
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
      if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
    }
    const g: Group = { cx: sx / cells.length + 0.5, cy: sy / cells.length + 0.5, x0, y0, x1, y1, cells };
    const d = (g.cx - x) ** 2 + (g.cy - y) ** 2;
    if (d < bestD) { bestD = d; best = g; }
  }
  if (!best) return null;
  // В кольце или дуге среднее может попасть на фон либо на чужую нить.
  // Выбираем по центру, но останавливаемся над реальной клеткой победившей группы.
  let distance = Infinity;
  let target = best.cells[0];
  for (const cell of best.cells) {
    const dx = cell % p.w + 0.5 - best.cx;
    const dy = Math.floor(cell / p.w) + 0.5 - best.cy;
    const d = dx * dx + dy * dy;
    if (d < distance) {
      distance = d;
      target = cell;
    }
  }
  return { ...best, cx: target % p.w + 0.5, cy: Math.floor(target / p.w) + 0.5 };
}

/** Следующая нить с оставшимися клетками после `thread` по кругу; все закончены — -1. */
export function nextThread(left: ArrayLike<number>, thread: number): number {
  const n = left.length;
  for (let k = 1; k <= n; k++) {
    const t = (thread + k) % n;
    if (left[t] > 0) return t;
  }
  return -1;
}

/** Опора для новой работы. Не смещаем привычный центр, если нить уже рядом. */
export function firstThreadPosition(p: Pattern, thread: number): { x: number; y: number } | undefined {
  let best = Infinity;
  let nearest = -1;
  for (let i = 0; i < p.cells.length; i++) {
    if (p.cells[i] !== thread) continue;
    const x = i % p.w;
    const dx = x + 0.5 - p.w / 2;
    const dy = (i - x) / p.w + 0.5 - p.h / 2;
    if (Math.abs(dx) <= 3 && Math.abs(dy) <= 3) return undefined;
    const d = dx * dx + dy * dy;
    if (d < best) {
      nearest = i;
      best = d;
    }
  }
  return nearest < 0 ? undefined : { x: nearest % p.w + 0.5, y: Math.floor(nearest / p.w) + 0.5 };
}

/** Для маленькой учебной схемы. Нить ещё не начата, вся она — одна область. */
export function wholeThreadFill(p: Pattern, stitched: Uint8Array, thread: number, remaining: number): boolean {
  if (thread < 0 || remaining < 2 || fillWillAsk(remaining)) return false;
  let start = -1;
  for (let i = 0; i < p.cells.length; i++) {
    if (p.cells[i] !== thread) continue;
    if (stitched[i]) return false;
    start = i;
  }
  return fillRegion(p, stitched, start).length === remaining;
}

/** Прогноз по ещё пустой клетке. Один стежок ляжет до проверки порога. */
export function fillWillAsk(group: number, confirm = true): boolean {
  return fillPreview(group, 1, group - 1, confirm) !== null;
}

/** Учебный ромб. Вышиты все клетки контура, остались детали в разных углах. */
export function separateCorners(p: Pattern, stitched: Uint8Array, thread: number): boolean {
  let corners = 0;
  for (let i = 0; i < p.cells.length; i++) {
    if (p.cells[i] !== thread || stitched[i]) continue;
    const x = i % p.w;
    const y = Math.floor(i / p.w);
    if (Math.min(x, p.w - 1 - x) >= 4 || Math.min(y, p.h - 1 - y) >= 4) return false;
    corners |= 1 << ((x < p.w / 2 ? 0 : 1) + (y < p.h / 2 ? 0 : 2));
  }
  return (corners & (corners - 1)) !== 0;
}

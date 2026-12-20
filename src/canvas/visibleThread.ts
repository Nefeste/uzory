import type { Pattern } from '../engine/pattern';
import { type Camera, inMap, mapRect, NUMBERS_DP } from './camera';

/** Только после остановки камеры в масштабе с номерами. Проверяем центры видимых клеток. */
export function threadInView(p: Pattern, sewn: Uint8Array, thread: number, c: Camera, w: number, h: number, showMap: boolean) {
  if (c.s < NUMBERS_DP) return false;
  const x0 = Math.max(0, Math.ceil(-c.tx / c.s - 0.5));
  const y0 = Math.max(0, Math.ceil(-c.ty / c.s - 0.5));
  const x1 = Math.min(p.w, Math.ceil((w - c.tx) / c.s - 0.5));
  const y1 = Math.min(p.h, Math.ceil((h - c.ty) / c.s - 0.5));
  const map = showMap ? mapRect(p.w, p.h, w, h, c.s, true) : null;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * p.w + x;
      if (p.cells[i] === thread && !sewn[i] && !inMap(map, (x + 0.5) * c.s + c.tx, (y + 0.5) * c.s + c.ty)) return true;
    }
  }
  return false;
}

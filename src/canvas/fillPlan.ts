import { CANVAS, type Pattern } from '../engine/pattern';

/**
 * Отдельная схема только для просмотра. Состав группы уже известен из вопроса.
 * Берём именно эти клетки, включая тонкие границы, и оставляем немного места вокруг.
 * Рабочие стежки, палитра и камера не меняются.
 */
export function fillPlan(source: Pattern, sewn: Uint8Array, group: readonly number[], mystery: boolean) {
  if (!group.length) throw new Error('empty fill plan');
  let x0 = source.w, y0 = source.h, x1 = 0, y1 = 0;
  for (const i of group) {
    const x = i % source.w, y = Math.floor(i / source.w);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const margin = Math.max(2, Math.ceil(Math.max(x1 - x0, y1 - y0) / 6));
  x0 = Math.max(0, x0 - margin);
  y0 = Math.max(0, y0 - margin);
  const w = Math.min(source.w, x1 + margin + 1) - x0;
  const h = Math.min(source.h, y1 + margin + 1) - y0;
  const cells = new Uint8Array(w * h).fill(CANVAS);
  const stitched = new Uint8Array(w * h);
  // Оттенки серого для окружения и отдельный кумач для группы даже при полной палитре.
  const tones = source.threads.map(({ rgb }) =>
    Math.round(((rgb >> 16) * 3 + ((rgb >> 8) & 255) * 6 + (rgb & 255)) / 170));
  const threads = Array.from({ length: 16 }, (_, i) => ({ rgb: (112 + 7 * i) * 0x010101, name: String(i) }));
  const accent = threads.length;
  threads.push({ rgb: 0xb3162f, name: String(accent) });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y + y0) * source.w + x + x0;
      const t = source.cells[i];
      if (t === CANVAS || (mystery && !sewn[i])) continue;
      cells[y * w + x] = tones[t];
      stitched[y * w + x] = sewn[i];
    }
  }
  for (const i of group) {
    const j = (Math.floor(i / source.w) - y0) * w + i % source.w - x0;
    cells[j] = accent;
    stitched[j] = 1;
  }
  const pattern: Pattern = { key: source.key, w, h, cells, threads };
  return { pattern, stitched, x0, y0, accent };
}

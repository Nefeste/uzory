import { expect, test } from 'bun:test';
import { fillPlan } from '../../src/canvas/fillPlan';
import { threadInView } from '../../src/canvas/visibleThread';
import { CANVAS, type Pattern } from '../../src/engine/pattern';
import { fillPreview, fillRegion } from '../../src/engine/regions';

function fabric(w: number, h: number): Pattern {
  return {
    key: 'sample@1', w, h, cells: new Uint8Array(w * h).fill(CANVAS),
    threads: Array.from({ length: 64 }, (_, i) => ({ name: String(i), rgb: i ? 0xffffff : 0xb3162f })),
  };
}

function highlighted(plan: ReturnType<typeof fillPlan>, width: number) {
  const { pattern, x0, y0, accent, stitched } = plan;
  const result: number[] = [];
  pattern.cells.forEach((t, i) => {
    if (t === accent && stitched[i]) result.push((y0 + Math.floor(i / pattern.w)) * width + x0 + i % pattern.w);
  });
  return result;
}

test('на пороге видны ровно 32 будущих стежка, отрезанный участок той же нити не подсвечен', () => {
  const p = fabric(55, 18);
  const start = p.w * 9 + 12;
  p.cells.fill(0, start, start + 33);
  p.cells[start + 33] = 63;
  p.cells[start + 34] = 0;
  const original = p.cells.slice();
  const stitched = new Uint8Array(p.cells.length);
  stitched[start + 15] = 1;
  const cells = fillRegion(p, stitched, start + 15);
  expect(fillPreview(35, 1, cells.length)).not.toBeNull();
  const plan = fillPlan(p, stitched, cells, false);
  expect(plan.pattern.w).toBeLessThan(p.w);
  expect(highlighted(plan, p.w)).toEqual([...cells].sort((a, b) => a - b));
  expect(p.cells).toEqual(original);
  expect(stitched.reduce((n, v) => n + v, 0)).toBe(1);
  stitched[start + 2] = 1;
  const rest = fillRegion(p, stitched, start);
  expect(fillPreview(35, 2, rest.length)).toBeNull();
  expect(highlighted(fillPlan(p, stitched, rest, false), p.w)).not.toContain(start + 2);
});

test('верхний и нижний края группы на последней нити, в «Тайне» другие пустые клетки скрыты', () => {
  const p = fabric(15, 63);
  p.cells.fill(0);
  const path = Array.from({ length: p.h }, (_, i) => i * p.w + 14);
  for (const i of path) p.cells[i] = 63;
  const sewn = new Uint8Array(p.cells.length);
  sewn[13] = 1;
  const plan = fillPlan(p, sewn, fillRegion(p, sewn, 14), true);
  expect(highlighted(plan, p.w)).toEqual(path);
  expect(plan.pattern.cells.filter((t) => t !== CANVAS).length).toBe(path.length + 1);
  expect(plan.pattern.cells.some((t) => t !== CANVAS && t >= plan.pattern.threads.length)).toBe(false);
  expect(plan.pattern.cells[plan.pattern.w - 2]).not.toBe(plan.accent);
  expect(plan.pattern.cells[plan.pattern.w - 2]).not.toBe(CANVAS);
  expect(plan.stitched[plan.pattern.w - 2]).toBe(1);
});

test('у пустой клетки за границей, под картой и после стежка разный результат поиска', () => {
  const p = fabric(20, 20);
  p.cells[10] = p.cells[18] = 1;
  const sewn = new Uint8Array(p.cells.length);
  const camera = { s: 20, tx: 0, ty: 0 };
  const visible = (tx: number, map = false) => threadInView(p, sewn, 1, { ...camera, tx }, 360, 558, map);
  expect(visible(0)).toBe(true);
  sewn[10] = 1;
  expect(visible(0)).toBe(false);
  expect(visible(-10)).toBe(false);
  expect(visible(-11)).toBe(true);
  expect(visible(-40, true)).toBe(false);
  expect(visible(-160, true)).toBe(true);
  sewn[18] = 1;
  expect(visible(-160)).toBe(false);
});

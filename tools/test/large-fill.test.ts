import { expect, test } from 'bun:test';
import { type Pattern } from '../../src/engine/pattern';
import { fillPreview, fillRegion, fillWillAsk, wholeThreadFill } from '../../src/engine/regions';
import { Stitching } from '../../src/engine/work';
import { ru } from '../../src/i18n/ru';

test('выбор нужен от 32 новых стежков независимо от размера работы', () => {
  expect(fillPreview(93, 1, 31)).toBeNull();
  expect(fillPreview(96, 1, 32)).toBe(34);
  expect(fillPreview(97, 1, 32)).toBe(34);
  expect(fillPreview(128, 1, 32)).toBe(25);
  expect(fillPreview(129, 1, 32)).toBe(25);
  expect(fillPreview(301, 1, 100)).toBe(33);
  expect(fillPreview(401, 1, 100)).toBe(25);
  expect(fillPreview(300, 1, 100)).toBe(33);
  expect(fillPreview(449, 1, 294)).toBe(65);
  expect(fillPreview(449, 2, 293)).toBe(65);
  expect(fillPreview(449, 295, 0)).toBeNull();
});

test('крупный рисунок: даже при округлении до нуля решение остаётся за игроком', () => {
  expect(fillPreview(12000, 1, 830)).toBe(6);
  expect(fillPreview(12000, 1, 32)).toBe(0);
  expect(ru.stitch.fillAmount(32, 0)).toContain('меньше 1');
  expect(fillPreview(12000, 1, 31)).toBeNull();
});

test('на короткой работе контур предлагает выбор, отдельный крест вышивается сразу', () => {
  expect(fillPreview(157, 1, 67)).toBe(43);
  expect(fillPreview(157, 4, 64)).toBe(43);
  expect(fillPreview(157, 15, 53)).toBe(43);
  expect(fillPreview(157, 16, 52)).toBe(43);
  expect(fillPreview(157, 69, 4)).toBeNull();
  expect(fillPreview(221, 1, 83)).toBe(38);
});

test('зелёный ромб после уголка и после нескольких ручных стежков', () => {
  expect(fillPreview(157, 79, 43)).toBe(77);
  expect(fillPreview(157, 82, 40)).toBe(77);
  expect(fillPreview(157, 83, 39)).toBe(77);
  expect(fillPreview(157, 122, 0)).toBeNull();
  expect(fillPreview(221, 1, 67)).toBe(30);
  expect(fillPreview(221, 1, 43)).toBe(19);
});

test('выбор не пишет стежки, прежняя клетка соединяет половины, повтор не добавляет клеток', () => {
  const p: Pattern = { key: 'row@1', w: 101, h: 1, threads: [{ name: 'лён', rgb: 0 }], cells: new Uint8Array(101) };
  const s = new Stitching(p);
  s.apply({ thread: 0, cells: [50] });
  const cells = fillRegion(p, s.stitched, 50);
  expect(cells).toHaveLength(100);
  expect(cells).not.toContain(50);
  const percent = fillPreview(s.total, s.done, cells.length);
  expect(percent).toBe(100);
  expect(s.done).toBe(1);
  expect(s.left[0]).toBe(100);
  expect(s.apply({ thread: 0, cells })).toHaveLength(100);
  expect(s.apply({ thread: 0, cells })).toHaveLength(0);
  expect(percent).toBe(s.percent);
  expect(s.finished).toBe(true);
});

test('число добавочных клеток в вопросе и склонение', () => {
  for (const [count, noun] of [[101, 'клетка'], [294, 'клетки'], [111, 'клеток']] as const) {
    expect(ru.stitch.fillAmount(count, 65)).toContain(String(count) + '\u00a0' + noun);
  }
});

test('первый стежок виден даже до полного процента, последний не засчитываем заранее', () => {
  expect(ru.common.percent(0)).toBe('0 %');
  expect(ru.common.percent(100 / 5000)).toBe('<1 %');
  expect(ru.home.continue(0.99)).toContain('<1 %');
  expect(ru.common.percent(1)).toBe('1 %');
  expect(ru.common.percent(99.999)).toBe('99 %');
  expect(ru.common.percent(100)).toBe('100 %');
});

test('предупреждаем о финале только перед целой последней группой без диалога', () => {
  const row = (w: number): Pattern => ({ key: 'row@1', w, h: 1, threads: [{ name: 'лён', rgb: 0 }], cells: new Uint8Array(w) });
  const s = new Uint8Array(33);
  expect(wholeThreadFill(row(20), s, 0, 20)).toBe(true);
  expect(wholeThreadFill(row(32), s, 0, 32)).toBe(true);
  expect(wholeThreadFill(row(33), s, 0, 33)).toBe(false);
  expect(wholeThreadFill(row(1), s, 0, 1)).toBe(false);
  const split = row(3);
  split.cells[1] = 255;
  expect(wholeThreadFill(split, s, 0, 2)).toBe(false);
  s[1] = 1;
  expect(wholeThreadFill(row(20), s, 0, 19)).toBe(false);
});

test('первой можно взять цельную нить, даже если до финала ещё далеко', () => {
  const row: Pattern = { key: 'pair@1', h: 1, w: 22, cells: new Uint8Array(22),
    threads: [{ name: 'лён', rgb: 1 }, { name: 'мёд', rgb: 2 }] };
  row.cells.fill(1, 1, 21);
  const empty = new Uint8Array(22);
  expect(wholeThreadFill(row, empty, 1, 20)).toBe(true);
  expect(wholeThreadFill(row, empty, 0, 2)).toBe(false);
  for (const tips of [ru.stitch.hints, ru.stitch.hintsMouse]) {
    expect(tips.whole).toContain('без вопроса');
    expect(tips.finish).toContain('завершит узор');
  }
});

test('после отказа на 32 новый стежок оставит 31 и вопроса уже не будет', () => {
  expect(fillWillAsk(33)).toBe(true);
  expect(fillWillAsk(32)).toBe(false);
  expect(fillWillAsk(31)).toBe(false);
  expect(ru.stitch.group(5, fillWillAsk(5))).toContain('5 клеток');
  expect(ru.stitch.group(32, fillWillAsk(32))).toContain('без вопроса');
  expect(ru.stitch.group(33, fillWillAsk(33))).toContain('спросим');
});

test('отказ от вопроса не меняет порог по умолчанию и прогноз соответствует действию', () => {
  for (const count of [2, 32, 33, 34, 2048]) {
    expect(fillPreview(2048, 1, count - 1, false)).toBeNull();
    expect(fillWillAsk(count, false)).toBe(false);
    expect(ru.stitch.group(count, fillWillAsk(count, false))).toContain('без вопроса');
    expect(fillWillAsk(count, true)).toBe(count >= 33);
    expect(fillWillAsk(count)).toBe(fillPreview(2048, 1, count - 1) !== null);
  }
});

test('на большой схеме незаметную в процентах группу видно в стежках', () => {
  const text = (done: number, more: number) =>
    ru.stitch.fillAmount(more, fillPreview(180900, done, more)!, done, 180900).replace(/\s/g, ' ');
  expect(text(32, 47)).toContain('79 из 180 900');
  expect(text(79, 33)).toContain('112 из 180 900');
  expect(text(1860, 47)).toContain('1907 из 180 900');
  expect(text(1800, 32)).toContain('1 %');
  expect(ru.stitch.fillAmount(64, 43, 4, 157)).toEqual(ru.stitch.fillAmount(64, 43));
});

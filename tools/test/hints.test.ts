// Подсказки первой картинки и запись игрока (docs/specs/2026-09-first-picture.md, «Первый запуск»,
// «Данные», «Неудачные случаи»).
import { describe, expect, test } from 'bun:test';
import { mouseHints, currentHint, HINT_HALF, HINT_TAPS, HINT_WHERE_LEFT, type HintId, hintsAfter, HINTS, nextHint, rememberHints, strokeAction } from '../../src/engine/hints';
import { ru } from '../../src/i18n/ru';
import { normalizePlayer } from '../../src/engine/player';

describe('подсказки', () => {
  const at = (done: HintId[], taps = 0, percent = 0, left = 50) => currentHint({ done, taps, percent, left });

  test('от первого стежка до заметной части узора, в том числе после возврата', () => {
    const state = { done: hintsAfter([], 'tap'), taps: 1, percent: 0, left: 72, teachFill: true };
    expect(currentHint(state)).toBe('brush');
    const row = { ...state, done: hintsAfter([], 'brush'), taps: 0 };
    expect(currentHint({ ...row, percent: Math.floor(100 * 15 / 157) })).toBeNull();
    expect(currentHint({ ...row, percent: Math.floor(100 * 16 / 157) })).toBe('fill');
    expect(currentHint({ ...state, taps: 0, percent: 9 })).toBe('brush');
    expect(currentHint({ ...state, taps: 16, percent: 10 })).toBe('fill');
    expect(currentHint({ ...state, done: hintsAfter([], 'fill'), percent: 10 })).toBeNull();
  });

  test('совет о заливке, только когда доступна и есть что заполнять', () => {
    const state = { done: hintsAfter([], 'tap'), taps: 1, percent: 10, left: 72, teachFill: true };
    expect(currentHint({ ...state, done: [] })).toBe('start');
    expect(currentHint(state)).toBe('fill');
    expect(currentHint({ ...state, done: hintsAfter([], 'brush') })).toBe('fill');
    expect(currentHint({ ...state, teachFill: false })).toBeNull();
    expect(currentHint({ ...state, left: 1, done: ['start', 'where'] })).toBeNull();
    expect(currentHint({ ...state, left: 0 })).toBeNull();
    expect(currentHint({ ...state, left: 4 })).toBe('where');
    expect(currentHint({ ...state, teachFill: false, taps: HINT_TAPS })).toBe('brush');
    expect(currentHint({ ...state, percent: HINT_HALF })).toBe('zoom');
  });

  test('успешную заливку помним после перезапуска, старое сохранение читается', () => {
    const old = normalizePlayer({ hints: ['start', 'brush'] }, '2026-12-17');
    const saved = normalizePlayer({ hints: hintsAfter(old.hints, 'fill') }, '2026-12-17');
    expect(saved.hints).toEqual(['start', 'fill', 'brush']);
    expect(currentHint({ done: saved.hints, teachFill: true, left: 32, percent: 10, taps: 0 })).toBeNull();
  });

  test('первая картинка по порядку: касание → кисть → два пальца → «Где ещё?»', () => {
    let done: HintId[] = [];
    // открыли экран — «коснитесь клетки»; касание её снимает
    expect(at(done)).toBe('start');
    done = hintsAfter(done, 'tap');
    expect(at(done, 1)).toBeNull();
    // пять стежков касаниями — про кисть; штрих кистью её снимает
    expect(at(done, HINT_TAPS - 1)).toBeNull();
    expect(at(done, HINT_TAPS)).toBe('brush');
    done = hintsAfter(done, 'brush');
    expect(at(done, HINT_TAPS)).toBeNull();
    // половина вышита — про два пальца; приблизили — ушла
    expect(at(done, HINT_TAPS, HINT_HALF - 1)).toBeNull();
    expect(at(done, HINT_TAPS, HINT_HALF)).toBe('zoom');
    done = hintsAfter(done, 'camera');
    // у нити осталось меньше десяти клеток — про «Где ещё?»; нажали — подсказок больше нет
    expect(at(done, HINT_TAPS, 70, HINT_WHERE_LEFT)).toBeNull();
    expect(at(done, HINT_TAPS, 70, HINT_WHERE_LEFT - 1)).toBe('where');
    done = hintsAfter(done, 'where');
    expect(at(done, HINT_TAPS, 90, 1)).toBeNull();
    expect(done).toEqual(['start', 'brush', 'zoom', 'where']);
  });

  test('кто сделал раньше подсказки — её не увидит', () => {
    // сразу провели кистью: и «коснитесь», и «проведите» не нужны
    const done = hintsAfter([], 'brush');
    expect(done).toEqual(['start', 'brush']);
    expect(at(done, HINT_TAPS + 3)).toBeNull();
    // приблизили до половины — про два пальца не будет
    expect(at(hintsAfter(done, 'camera'), 0, 80)).toBeNull();
  });

  test('сохраняем первый показ, даже если игрок закрыл работу, ничего не сделав', () => {
    const s = { taps: 0, percent: 0, left: 50, done: [] as HintId[] };
    expect(nextHint(s, null)).toBe('start');
    const done = rememberHints(s.done, 'start');
    expect(nextHint({ ...s, done }, 'start')).toBe('start');
    expect(nextHint({ ...s, done }, null)).toBeNull();
    expect(nextHint({ ...s, done }, null, 'outside')).toBe('outside');
    const after = normalizePlayer({ hints: rememberHints(done, 'outside') }, '2026-12-21');
    expect(nextHint({ ...s, done: after.hints }, null, 'outside')).toBeNull();
  });

  test('все виды советов общие для разных работ и нитей, свой выбор цвета снимает совет об удержании', () => {
    const s = { done: [] as HintId[], taps: 9, percent: 60, left: 50 };
    expect(nextHint(s, null, null)).toBeNull();
    expect(nextHint({ ...s, done: hintsAfter([], 'hold') }, null, 'hold')).toBeNull();
    for (const id of HINTS) {
      const done = rememberHints(rememberHints([], id), id);
      expect(done).toEqual([id]);
      expect(nextHint({ ...s, done }, id, id)).toBe(id);
      expect(nextHint({ ...s, done }, null, id)).toBeNull();
    }
    expect(at(['start', 'brush', 'zoom'], 9, 60, 5)).toBe('where');
    expect(at(['start', 'brush', 'zoom', 'where'], 9, 60, 5)).toBeNull();
  });

  test('касание или кисть — по числу клеток во всём штрихе', () => {
    expect(strokeAction(1)).toBe('tap');
    expect(strokeAction(0)).toBe('tap');
    expect(strokeAction(2)).toBe('brush');
  });
});

describe('игрок', () => {
  test('первый запуск: календарь — с сегодняшнего дня, подсказки — сначала', () => {
    expect(normalizePlayer(null, '2026-10-05')).toEqual({
      installed: '2026-10-05', seen: '2026-10-05', pinned: {}, firstDone: false, hints: [],
    });
  });

  test('испорченная запись приводится в порядок, а не роняет игру', () => {
    const p = normalizePlayer({
      installed: '2026-02-30', seen: 'вчера', pinned: { '2026-10-01': 'a', 'x': 'b', '2026-10-02': 7 },
      firstDone: 'да', hints: ['zoom', 'nope', 'start', 'zoom'],
    }, '2026-10-05');
    expect(p).toEqual({ installed: '2026-10-05', seen: '2026-10-05', pinned: { '2026-10-01': 'a' }, firstDone: false, hints: ['start', 'zoom'] });
  });

  test('`seen` только растёт: часы назад не отнимают виденных дней', () => {
    const p = normalizePlayer({ installed: '2026-09-20', seen: '2026-10-09', firstDone: true, hints: ['start'] }, '2026-10-05');
    expect(p.seen).toBe('2026-10-09');
    expect(p.installed).toBe('2026-09-20');
    expect(p.firstDone).toBe(true);
    // и дата раньше дня установки — не раньше него
    expect(normalizePlayer({ installed: '2026-09-20' }, '2026-09-01').seen).toBe('2026-09-20');
  });
});

test('мышь, палец и перо на одном экране', () => {
  expect(mouseHints('touch', true)).toBe(false);
  expect(mouseHints('pen', true)).toBe(false);
  expect(mouseHints('mouse', false)).toBe(true);
  expect(mouseHints('', false)).toBe(false);
  expect(mouseHints('', true)).toBe(true);
});

test('на канве короткий совет, подробные условия остаются в настройках', () => {
  const { hints, hintsMouse } = ru.stitch;
  expect(hints.start).toContain('двумя пальцами');
  expect(hints.fill).toContain('Два касания');
  expect(hintsMouse.fill).toContain('Один щелчок — стежок');
  for (const advice of [hints.fill, hintsMouse.fill]) {
    expect(advice).toContain('вся группа');
    expect(advice).toContain('за краем');
    expect(advice).not.toContain('32');
  }
  expect(ru.settings.confirmFillNote).toContain('не меньше 32 клеток');
  expect(ru.settings.confirmFillNote).not.toContain('четверть');
});

test('доля на главной совпадает с канвой и до первого целого процента', () => {
  for (const n of [1, 10, 156]) {
    const p = n * 100 / 157;
    const label = ru.common.percent(p).replace(/\s/g, ' ');
    expect(ru.home.continue(p)).toEndWith(label);
    expect(ru.home.last('Узор', p)).toEndWith(label);
  }
  expect(ru.home.continue(100 / 157)).toContain('<1 %');
  expect(ru.home.continue(1000 / 157)).toEndWith('6 %');
});

test('заливка после касания не засчитывает кисть вместо игрока', () => {
  const tapped = hintsAfter([], 'tap');
  const filled = hintsAfter(tapped, 'fill');
  expect(filled).toEqual(['start', 'fill']);
  const state = { taps: HINT_TAPS, left: 60, percent: 45, teachFill: true };
  expect(currentHint({ ...state, done: filled })).toBe('brush');
  expect(currentHint({ ...state, done: hintsAfter(filled, 'brush') })).toBeNull();
  expect(currentHint({ ...state, done: rememberHints(filled, 'brush') })).toBeNull();
});

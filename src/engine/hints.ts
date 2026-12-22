// Советы канвы общие для всех работ. Игрок мог увидеть совет или сам освоить жест.
// Старые идентификаторы сохраняем при обновлении (src/engine/player.ts).
export const HINTS = [
  'start', 'fill', 'brush', 'zoom', 'where', 'hold', 'overview', 'outside', 'whole', 'finish',
  'allCorners', 'boundary', 'corners', 'group',
] as const;
export type HintId = typeof HINTS[number];
export type LineHint = 'allCorners' | 'boundary' | 'corners' | 'group';

/** Стежков касаниями до подсказки про кисть. */
export const HINT_TAPS = 5;
/** К знакомству с заливкой уже видна часть узора, в том числе после перезапуска. */
export const HINT_FILL_PERCENT = 10;
/** Процент вышитого, с которого — подсказка про два пальца. */
export const HINT_HALF = 50;
/** Меньше стольких клеток выбранной нити — подсказка про «Где ещё?». */
export const HINT_WHERE_LEFT = 10;

export interface HintState {
  /** Уже показанные советы и освоенные приёмы. */
  done: readonly HintId[];
  /** стежков касаниями с открытия экрана */
  taps: number;
  /** Заливка включена на первой картинке. */
  teachFill?: boolean;
  percent: number;
  /** клеток выбранной нити осталось */
  left: number;
}

/**
 * Какая подсказка нужна сейчас. Первая — всегда «коснитесь клетки»; дальше — самая поздняя
 * из тех, чьё время пришло: подсказку, которую игроку не на чем выполнить (два пальца на
 * узоре, который и так целиком на экране), сменяет следующая, а не держит на месте.
 */
export function currentHint(s: HintState): HintId | null {
  const open = (h: HintId) => !s.done.includes(h);
  if (open('start')) return 'start';
  if (open('where') && s.left > 0 && s.left < HINT_WHERE_LEFT) return 'where';
  if (open('zoom') && s.percent >= HINT_HALF) return 'zoom';
  if (s.teachFill && s.left > 1 && open('fill')) {
    if (s.percent >= HINT_FILL_PERCENT) return 'fill';
    if (open('brush')) return 'brush';
  }
  if (open('brush') && s.taps >= HINT_TAPS) return 'brush';
  return null;
}

/** Что делает игрок — и какие подсказки после этого больше не нужны. */
export type HintAction = 'tap' | 'fill' | 'brush' | 'camera' | 'where' | 'hold';

const DONE_BY: Record<HintAction, readonly HintId[]> = {
  tap: ['start'],
  fill: ['start', 'fill'],
  brush: ['start', 'brush'],
  camera: ['zoom'],
  where: ['where'],
  hold: ['hold'],
};

/** Штрих из `cells` клеток — касание или кисть. */
export const strokeAction = (cells: number): HintAction => (cells > 1 ? 'brush' : 'tap');

/** Порядок тот же, что при чтении с телефона. */
export function rememberHints(done: readonly HintId[], ...ids: HintId[]): HintId[] {
  return HINTS.filter(h => done.includes(h) || ids.includes(h));
}

export function hintsAfter(done: readonly HintId[], a: HintAction): HintId[] {
  return rememberHints(done, ...DONE_BY[a]);
}

/**
 * Показ уже записан. Только текущая строка остаётся до конца чтения.
 * null — строка занята или закрыта, undefined — обычное обучение по ходу вышивания.
 */
export function nextHint(state: HintState, active: HintId | null, topic?: HintId | null): HintId | null {
  if (topic !== undefined) return topic && (active === topic || !state.done.includes(topic)) ? topic : null;
  return currentHint(active ? { ...state, done: state.done.filter(h => h !== active) } : state);
}

/** На гибридном экране подсказка следует за последним указателем. */
export function mouseHints(pointer: string, fallback: boolean): boolean {
  if (pointer === 'mouse') return true;
  if (pointer === 'pen' || pointer === 'touch') return false;
  return fallback;
}

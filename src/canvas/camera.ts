// Камера канвы: масштаб — размер клетки в dp, сдвиг — где на экране левый верхний угол
// узора. Числа масштабов — docs/08-game-design.md, «Масштабы». Все функции — ворклеты.

/** С этого размера клетки видны номера и работает кисть. */
export const NUMBERS_DP = 18;
/** В рамке нет мелких номеров. Фактура нужна и на небольшом экране без повышенной плотности. */
export function showDetail(s: number, dpr: number, framed: boolean): boolean {
  'worklet';
  return s >= NUMBERS_DP || (framed && s * dpr >= 7);
}
/** Масштаб открытия; «Крупные номера» — крупнее. */
export const OPEN_DP = 28;
export const OPEN_BIG_DP = 36;
/** Ближе всего. */
export const MAX_DP = 64;
/** Поля вокруг узора, когда он виден целиком. */
export const MARGIN_DP = 12;

export interface Camera {
  s: number;
  tx: number;
  ty: number;
}

/** Масштаб «весь узор на экране с полями» — он же самый дальний. */
export function fitScale(w: number, h: number, vw: number, vh: number): number {
  'worklet';
  return Math.min(MAX_DP, Math.max(1, (vw - 2 * MARGIN_DP) / w), Math.max(1, (vh - 2 * MARGIN_DP) / h));
}

/**
 * Весь узор с полями — для просмотра («Готово»): без нижнего предела масштаба, большая картина
 * на маленьком экране — мельче точки на клетку, как у мини-карты.
 */
export function viewFit(w: number, h: number, vw: number, vh: number): Camera {
  'worklet';
  const s = Math.min(MAX_DP, (vw - 2 * MARGIN_DP) / w, (vh - 2 * MARGIN_DP) / h);
  return { s, tx: (vw - w * s) / 2, ty: (vh - h * s) / 2 };
}

export function clampScale(s: number, w: number, h: number, vw: number, vh: number): number {
  'worklet';
  return Math.min(MAX_DP, Math.max(fitScale(w, h, vw, vh), s));
}

/** Канву нельзя увести за край дальше половины экрана. */
export function clampX(tx: number, s: number, w: number, vw: number): number {
  'worklet';
  return Math.min(vw / 2, Math.max(vw / 2 - w * s, tx));
}

export function clampY(ty: number, s: number, h: number, vh: number): number {
  'worklet';
  return Math.min(vh / 2, Math.max(vh / 2 - h * s, ty));
}

/** Масштаб в f раз вокруг точки экрана (fx, fy): клетка под ней остаётся на месте. */
export function zoomAround(c: Camera, fx: number, fy: number, f: number, w: number, h: number, vw: number, vh: number): Camera {
  'worklet';
  const s = clampScale(c.s * f, w, h, vw, vh);
  return { s, tx: clampX(fx - ((fx - c.tx) * s) / c.s, s, w, vw), ty: clampY(fy - ((fy - c.ty) * s) / c.s, s, h, vh) };
}

/**
 * Колёсико в браузере: во сколько раз приблизить. Щелчок колёсика (100 точек) — в 1,22 раза;
 * щипок на тачпаде приходит колёсиком с Ctrl мелкими шагами — он чувствительнее.
 */
export function wheelFactor(deltaY: number, deltaMode: number, ctrl: boolean, vh: number): number {
  'worklet';
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * vh : deltaY;
  return Math.exp(-px * (ctrl ? 0.01 : 0.002));
}

/** Мини-карта (docs/08-game-design.md, «Экран вышивания»): длинная сторона картинки в ней, dp. */
export const MAP_DP = 96;
/** Отступ мини-карты от края канвы и поля вокруг картинки в ней, dp. */
export const MAP_MARGIN = 8;
export const MAP_PAD = 3;
/** Рамка «где я» на мини-карте — не меньше стольких dp: у большой картины она иначе в точку. */
export const MAP_FRAME = 7;

/** Картинка мини-карты на канве (без полей) и сколько dp в ней на клетку. */
export interface MapRect {
  x: number;
  y: number;
  w: number;
  h: number;
  k: number;
}

/**
 * Мини-карта — в правом верхнем углу канвы: внизу строка подсказок и полоса нитей. Её нет,
 * когда весь узор и так на экране, кроме явного запроса игрока.
 */
export function mapRect(w: number, h: number, vw: number, vh: number, s: number, requested = false): MapRect | null {
  'worklet';
  if (!requested && w * s <= vw && h * s <= vh) return null;
  const side = Math.min(MAP_DP, vw * 0.3, vh * 0.3);
  const k = side / Math.max(w, h);
  return { x: vw - MAP_MARGIN - MAP_PAD - w * k, y: MAP_MARGIN + MAP_PAD, w: w * k, h: h * k, k };
}

/** Касание (px, py) пришлось на мини-карту, вместе с её полями. */
export function inMap(m: MapRect | null, px: number, py: number): boolean {
  'worklet';
  return !!m && px >= m.x - MAP_PAD && px <= m.x + m.w + MAP_PAD && py >= m.y - MAP_PAD && py <= m.y + m.h + MAP_PAD;
}

/** Касание мини-карты — камера, у которой это место узора в центре экрана. */
export function mapJump(m: MapRect, px: number, py: number, s: number, w: number, h: number, vw: number, vh: number): Camera {
  'worklet';
  const cx = Math.min(w, Math.max(0, (px - m.x) / m.k));
  const cy = Math.min(h, Math.max(0, (py - m.y) / m.k));
  return { s, tx: clampX(vw / 2 - cx * s, s, w, vw), ty: clampY(vh / 2 - cy * s, s, h, vh) };
}

/** Камера, при которой клетка (cx, cy) — в центре экрана при масштабе s. */
export function centerOn(cx: number, cy: number, s: number, vw: number, vh: number): Camera {
  'worklet';
  return { s, tx: vw / 2 - cx * s, ty: vh / 2 - cy * s };
}

/** Отпускание двух пальцев на общем плане. Огромное полотно должно остаться подвижным. */
export function fittedCamera(s: number, w: number, h: number, vw: number, vh: number): Camera | null {
  'worklet';
  const fit = fitScale(w, h, vw, vh);
  if (Math.abs(s - fit) > 0.0001 || w * fit > vw || h * fit > vh) return null;
  return centerOn(w / 2, h / 2, fit, vw, vh);
}

export interface CanvasPosition {
  x: number;
  y: number;
  scale?: number;
  fit?: boolean;
  big?: boolean;
  map?: boolean;
  thread?: number;
}

export function isWholeView(c: Camera, w: number, h: number, vw: number, vh: number): boolean {
  'worklet';
  const whole = fittedCamera(c.s, w, h, vw, vh);
  return !!whole && Math.abs(c.tx - whole.tx) < 0.001 && Math.abs(c.ty - whole.ty) < 0.001;
}

export function canvasPosition(c: Camera, width: number, height: number, big: boolean, map: boolean, thread: number,
  pattern: { w: number; h: number }): CanvasPosition {
  return { x: (width / 2 - c.tx) / c.s, y: (height / 2 - c.ty) / c.s, scale: c.s, fit: isWholeView(c, pattern.w, pattern.h, width, height), big, map, thread };
}

/**
 * Камера открытия: малая картинка, которая целиком помещается в рабочем масштабе, —
 * целиком; иначе — масштаб открытия там, где вышивали в прошлый раз, или в центре.
 */
export function openCamera(w: number, h: number, vw: number, vh: number, big: boolean, at?: CanvasPosition, first = false): Camera {
  'worklet';
  const fit = fitScale(w, h, vw, vh);
  const pos = at && Number.isFinite(at.x) && Number.isFinite(at.y) ? at : undefined;
  if (pos?.fit === true && pos.big === big) return centerOn(w / 2, h / 2, fit, vw, vh);
  const scale = pos?.big === big ? pos.scale : undefined;
  const saved = scale !== undefined && Number.isFinite(scale) && scale > 0;
  if (!saved && fit >= NUMBERS_DP) return centerOn(w / 2, h / 2, fit, vw, vh);
  // На первой картинке уступаем часть полей, если иначе за краем окажутся уголки.
  if (first && !big && !at && w * NUMBERS_DP <= vw && h * NUMBERS_DP <= vh) {
    return centerOn(w / 2, h / 2, NUMBERS_DP, vw, vh);
  }
  const s = saved ? clampScale(scale, w, h, vw, vh) : big ? OPEN_BIG_DP : OPEN_DP;
  const c = pos ?? { x: w / 2, y: h / 2 };
  return { s, tx: clampX(vw / 2 - c.x * s, s, w, vw), ty: clampY(vh / 2 - c.y * s, s, h, vh) };
}

/** На первой схеме оставшиеся уголки можно вышить в любом порядке из одного положения.
 * Повторный поиск из этого положения возвращает привычный размер и ближайшую клетку. */
export function cornerView(w: number, h: number, vw: number, vh: number, current: number,
  big: boolean, map: boolean): Camera | undefined {
  if (big || current > OPEN_DP) return;
  const bottom = 72; // две строки совета с отступами
  const top = map ? MAP_DP + MAP_MARGIN + 2 * MAP_PAD : bottom;
  const scale = Math.min(OPEN_DP, vw / w, (vh - top - bottom) / h);
  if (scale < NUMBERS_DP || scale < fitScale(w, h, vw, vh)) return;
  // Из начального вида с узкими полями тоже показываем все уголки при первом поиске.
  if (current <= scale + 0.001 && !(current === NUMBERS_DP && scale > current + 0.001)) return;
  return centerOn(w / 2, h / 2, scale, vw, vh + top - bottom);
}

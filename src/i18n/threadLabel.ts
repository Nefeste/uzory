import { NAMES } from '../engine/build/names';
import { labToLch, rgbToLab } from '../engine/color';
import { parseHex, type Thread } from '../engine/pattern';

const swatches = new Map(NAMES.map(([hex, name]) => [name, labToLch(rgbToLab(parseHex(hex)!))]));

// В плотной палитре запасное имя из словаря иногда относится к другому цвету.
// В такой подсказке важнее верный оттенок. Близкие нити различает номер рядом с ним.
function shade(l: number, c: number, h: number): string {
  if (c < 0.02) return l < 0.25 ? 'чёрная' : l < 0.45 ? 'тёмно-серая' : l > 0.93 ? 'белая' : l > 0.75 ? 'светло-серая' : 'серая';
  if (l < 0.46 && h >= 40 && h < 97) return 'коричневая';
  const color = h < 12 ? 'малиновая' : h < 40 ? 'красная' : h < 75 ? 'оранжевая' : h < 109 ? 'жёлтая'
    : h < 135 ? 'оливковая' : h < 166 ? 'зелёная' : h < 207 ? 'бирюзовая' : h < 250 && l > 0.58 ? 'голубая'
      : h < 285 ? 'синяя' : h < 330 ? 'фиолетовая' : 'малиновая';
  return l < 0.45 ? `тёмно-${color}` : l > 0.82 ? `светло-${color}` : color;
}

/** Только для надписей. Версия узора, цвет нити и записанное в наборе имя не меняются. */
export function threadLabel({ name, rgb }: Thread): string {
  const sample = swatches.get(name.replace(/^(светло|тёмно|бледно|ярко)-/, ''));
  if (!sample) return name;
  const [l, c, h] = labToLch(rgbToLab(rgb));
  const [, sampleC, sampleH] = sample;
  const gap = Math.abs(h - sampleH);
  // У почти серого нет устойчивого угла тона. Не сопоставляем углы около серой оси.
  if ((c < 0.02 && sampleC > 0.065)
    || (c >= 0.035 && (sampleC < 0.015 || Math.min(gap, 360 - gap) > 60))) {
    return shade(l, c, h);
  }
  return name;
}

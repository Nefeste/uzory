// Локальная проверка темпа. Разобрать каждый узор встроенного набора по группам
// в порядке чтения. Для каждой группы положить один стежок и принять заливку.
// Сравнить показанный процент с реальным. Не моделирует предпочтения людей.
import { BASE_PACK } from '../../src/content/generated/pack';
import { base64Decode } from '../../src/engine/base64';
import { openPack, packPattern } from '../../src/engine/pack';
import { CANVAS } from '../../src/engine/pattern';
import { fillPreview, fillRegion } from '../../src/engine/regions';
import { Stitching } from '../../src/engine/work';

const pack = openPack(base64Decode(BASE_PACK));
let choices = 0, pictures = 0, regions = 0, max = 0;
for (const card of pack.json.pictures) {
  const pattern = packPattern(pack, card);
  const work = new Stitching(pattern);
  let asks = 0, largest = 0;
  for (let i = 0; i < pattern.cells.length; i++) {
    const thread = pattern.cells[i];
    if (thread === CANVAS || work.stitched[i]) continue;
    work.apply({ thread, cells: [i] });
    const cells = fillRegion(pattern, work.stitched, i);
    const predicted = fillPreview(work.total, work.done, cells.length);
    largest = Math.max(largest, cells.length + 1);
    if (predicted !== null) asks++;
    regions++;
    work.apply({ thread, cells });
    if (predicted !== null && predicted !== work.percent) throw Error(card.id);
  }
  if (!work.finished) throw Error(card.id);
  choices += asks;
  if (asks) pictures++;
  max = Math.max(max, asks);
  if (['bereginya', 'first-picture', 'romb-koltsa'].includes(card.id)) console.log(card.id, { total: work.total, largest, asks });
}
console.log({ catalog: pack.json.pictures.length, regions, choices, pictures, max });

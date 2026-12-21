// Снимки RuStore и сайта. См. store/README.md и docs/specs/2026-12-store-update.md.
// bun tools/content/build.ts --release && bun tools/store/shots.ts
// Затем bun tools/content/build.ts, чтобы вернуть набор для проверок.
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, sep } from 'node:path';
import { type Browser, chromium, type Page } from 'playwright';
import sharp from 'sharp';
import { BASE_PACK } from '../../src/content/generated/pack';
import { base64Decode } from '../../src/engine/base64';
import { Daily } from '../../src/engine/calendar';
import { addDays } from '../../src/engine/dates';
import { mergedCalendar, openPack, packPattern } from '../../src/engine/pack';
import { estimateMinutes, stitchable, type Pattern } from '../../src/engine/pattern';
import { fillPreview, fillRegion } from '../../src/engine/regions';
import type { Stroke } from '../../src/engine/work';
import { allButLast, type Seed, seed, seedDone, seedWork, seedWorks } from '../e2e/seed';
import { exportPhone } from './phone-export';

const ROOT = join(import.meta.dir, '..', '..');
const SHOTS = join(ROOT, 'store', 'screenshots', 'ru');
const pack = openPack(base64Decode(BASE_PACK));
if (pack.json.pictures.some((p) => p.trial)) {
  throw new Error('Сначала нужен набор выпуска. Выполните bun tools/content/build.ts --release');
}
const get = (id: string): Pattern => {
  const pic = pack.json.pictures.find((p) => p.id === id && !p.hidden);
  if (!pic) throw new Error(`картинки ${id} нет в наборе выпуска`);
  return packPattern(pack, pic);
};

const settings = { hints: false, haptics: false, sound: false, music: false, style: 'cross' };
const local = { 'uzory.settings.v1': JSON.stringify(settings) };

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf' };

function serve(dist: string) {
  return Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(req) {
      const path = decodeURIComponent(new URL(req.url).pathname);
      const name = join(dist, path === '/' ? 'index.html' : path);
      // Не загружаем каталог и наборы по сети. Только файлы экспорта.
      if (path.startsWith('/uzory/v1/') || !name.startsWith(dist + sep) || !(await Bun.file(name).exists())) {
        return new Response('', { status: 404 });
      }
      return new Response(Bun.file(name), { headers: { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' } });
    },
  });
}

/** Работа «вышита до строки»: клетки выше `share` высоты — штрихами по строкам. */
function progress(p: Pattern, share: number): Stroke[] {
  const out: Stroke[] = [];
  const edge = Math.floor(p.h * share);
  for (let t = 0; t < p.threads.length; t++) {
    for (let y = 0; y < edge; y++) {
      const cells: number[] = [];
      for (let x = 0; x < p.w; x++) {
        const i = y * p.w + x;
        if (p.cells[i] === t) cells.push(i);
      }
      if (cells.length) out.push({ thread: t, cells });
    }
  }
  return out;
}

async function open(page: Page, work: Seed) {
  await seedWork(page, work, local);
  const button = page.getByTestId(work.key.startsWith('first-picture@') ? 'first-stitch' : 'continue');
  await button.tap({ timeout: 60_000 });
  await page.getByTestId('canvas').waitFor();
  await page.waitForTimeout(2500);
}

/**
 * Вся картинка без последней клетки, она — в центре экрана: касание кладёт её, и открывается «Готово».
 * Минут со стежками — сколько обещает карточка картинки (docs/08-game-design.md, «Размеры узоров»).
 */
async function finish(page: Page, id: string, p: Pattern) {
  const { strokes, last } = allButLast(p);
  const x = last % p.w;
  const y = (last - x) / p.w;
  await open(page, { ...seed(id, p, strokes, { x: x + 0.5, y: y + 0.5 }), minutes: estimateMinutes(p) - 1 });
  const box = (await page.getByTestId('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await Promise.all(['replay', 'done-frame'].map((id) => page.getByTestId(id).waitFor({ timeout: 60_000 })));
  await page.waitForTimeout(1500);
}

// Игрок открыл игру 1 декабря. Завершил часть картинок дня, одну начал, три пропустил.
const INSTALLED = '2026-12-01';
const dayN = (n: number) => addDays(INSTALLED, n);
const TODAY = dayN(20);
const SKIPPED = [dayN(9), dayN(13), dayN(17)];
const STARTED = dayN(18);
const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+03:00`);
function december(): Seed[] {
  const daily = new Daily({ calendar: mergedCalendar([pack]), pictures: pack.json.pictures });
  const out: Seed[] = [seedDone('w-shot-first', get('first-picture'), at(INSTALLED, '18:10'), at(INSTALLED, '18:14'))];
  for (let d = INSTALLED; d < TODAY; d = addDays(d, 1)) {
    const id = daily.on(d);
    if (!id) throw new Error(`в календаре нет дня ${d}`);
    if (SKIPPED.includes(d)) continue;
    const p = get(id);
    out.push(d === STARTED
      ? { ...seed(`w-shot-${d}`, p, progress(p, 0.6), { x: p.w / 2, y: p.h / 2 }), started: at(d, '19:00') }
      : seedDone(`w-shot-${d}`, p, at(d, '19:00'), at(d, '19:35')));
  }
  out.push(seedDone('w-shot-girls', get('pg-krestyanskie-devushki'), at(dayN(2), '20:00'), at(dayN(11), '21:10')));
  out.push(seedDone('w-shot-ship', get('ayvazovsky-korabl-v-lunnuyu-noch'), at(dayN(11), '21:30'), at(dayN(19), '20:40')));
  const sunset = get('kuindzhi-krasnyy-zakat');
  out.push({ ...seed('w-shot-sunset', sunset, progress(sunset, 0.23), { x: sunset.w / 2, y: sunset.h * 0.2 }), started: at(dayN(19), '21:00') });
  return out;
}

async function collection(page: Page, works: Seed[]) {
  await seedWorks(page, works, {
    ...local,
    'uzory.player.v1': JSON.stringify({ installed: INSTALLED, seen: TODAY, pinned: {}, firstDone: true, hints: [] }),
  });
}

async function gallery(page: Page) {
  const names = [
    'kuindzhi-krasnyy-zakat', 'van-gogh-irisy', 'pg-krestyanskie-devushki', 'pg-devushka-s-zemlyanikoy',
    'zvezda-alatyr', 'first-picture', 'rozetka',
  ];
  await collection(page, names.map((id, i) =>
    seedDone(`w-wall-${i}`, get(id), at(dayN(18 - 3 * i), '10:00'), at(dayN(19 - 3 * i), '22:00'))));
  await page.getByTestId('home-svetlitsa').tap();
  await page.getByTestId('svetlitsa-wall-image').first().waitFor({ timeout: 55_000 });
  await page.waitForTimeout(2200);
}

// Касаемся уже начатой группы дважды. Заранее заданные метки времени не зависят от нагрузки на машину.
async function group(page: Page) {
  const p = get('bereginya');
  const total = stitchable(p);
  const empty = new Uint8Array(p.cells.length);
  const cell = p.cells.findIndex((t, i) => t === 0 && fillPreview(total, 1, fillRegion(p, empty, i).length - 1) !== null);
  if (cell < 0) throw new Error('В узоре нет группы для предварительного просмотра');
  const view = { x: cell % p.w + 0.5, y: Math.floor(cell / p.w) + 0.5, scale: 36, big: false, thread: 0 };
  await open(page, seed('w-view', p, [{ thread: 0, cells: [cell] }], view));
  const box = (await page.getByTestId('canvas').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const point = { id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const time = Date.now() / 1000;
  for (const delta of [0, 0.095]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: time + delta, touchPoints: [point] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: time + delta + 0.025, touchPoints: [] });
  }
  await page.getByTestId('dialog-preview').tap({ timeout: 12_000 });
  await page.getByTestId('fill-preview').waitFor();
  await page.waitForTimeout(1800);
}

async function capture(browser: Browser, url: string, staging: string) {
  const files: string[] = [];
  async function shot(name: string, width: number, play: (page: Page) => Promise<void>) {
    const ctx = await browser.newContext({
      hasTouch: true, isMobile: true, viewport: { width, height: width * 16 / 9 }, deviceScaleFactor: 1080 / width,
      locale: 'ru-RU', timezoneId: 'Europe/Moscow',
    });
    try {
      const errors: Error[] = [];
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(e));
      if (['02-svetlitsa', '04-library', '07-calendar'].includes(name)) await ctx.clock.setFixedTime(at(TODAY, '16:00'));
      await page.goto(url);
      await page.getByTestId('home-library').waitFor({ timeout: 60_000 });
      if (await page.getByTestId('home-bench').count()) throw new Error('На главной видны средства проверки');
      await play(page);
      const png = await page.screenshot();
      if (errors.length) throw errors[0];
      const file = name + '.png';
      const info = await sharp(png).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(join(staging, file));
      if (info.width !== 1080 || info.height !== 1920 || info.size > 3_000_000) throw new Error(`Проверьте размер ${file}`);
      files.push(file);
      console.log(file, info.size);
    } finally {
      await ctx.close();
    }
  }

  await shot('01-stitch', 486, async (page) => {
    const p = get('first-picture');
    const view = { x: p.w / 2, y: p.h / 2, scale: 23, big: false, map: false };
    await open(page, seed('w-first', p, progress(p, 0.71), view));
  });
  await shot('02-svetlitsa', 432, gallery);
  await shot('03-done', 486, (page) => finish(page, 'w-done', get('pg-krestyanskie-devushki')));
  await shot('04-library', 504, async (page) => {
    await collection(page, december());
    await page.getByTestId('home-library').tap();
    await page.getByTestId('library').waitFor();
    await page.waitForTimeout(4000);
  });
  await shot('05-group', 486, group);
  await shot('06-far', 405, async (page) => {
    const p = get('renoir-khrizantemy');
    await open(page, seed('w-far', p, progress(p, 0.76), { x: p.w / 2, y: p.h / 2 }));
    await page.keyboard.press('0'); // Уместить всю работу.
    await page.waitForTimeout(1200);
  });
  await shot('07-calendar', 360, async (page) => {
    await collection(page, december());
    await page.getByTestId('home-calendar').tap();
    await page.getByTestId(`day-${TODAY}`).waitFor();
    await page.waitForTimeout(4000);
  });
  await shot('08-about', 486, async (page) => {
    await finish(page, 'w-about', get('kuindzhi-krasnyy-zakat'));
    await page.getByTestId('done-about').tap();
    await page.getByTestId('done-about-panel').waitFor();
    await page.waitForTimeout(950);
  });
  return files;
}

const scratch = mkdtempSync(join(tmpdir(), 'uzory-shots-'));
try {
  const dist = exportPhone(ROOT, scratch, BASE_PACK);
  const server = serve(dist);
  let browser: Browser | undefined;
  try {
    // Одна и та же тройка «Тайны» при повторной съёмке.
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--js-flags=--random-seed=20261221'] });
    const files = await capture(browser, `http://127.0.0.1:${server.port}`, scratch);
    // Прежние снимки целы, пока не отработали все восемь сценариев.
    mkdirSync(SHOTS, { recursive: true });
    for (const file of files) copyFileSync(join(scratch, file), join(SHOTS, file));
    for (const old of ['02-far.png', '05-calendar.png', '06-about.png']) rmSync(join(SHOTS, old), { force: true });
  } finally {
    server.stop(true);
    await browser?.close();
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

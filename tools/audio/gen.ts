// из anamnez: tools/audio/gen.ts @ f4c68f1 (WAV, фильтр, шум, нота, нормировка, затухание)
// bun tools/audio/gen.ts — звуки «Узоров», синтезированные кодом (docs/09-content.md, «Звук и
// музыка»: свои или со свободной лицензией): стежок, нить готова, картинка готова. Шум — из
// генератора игры с фиксированным зерном, поэтому файлы при каждой сборке те же до байта.
//
// На динамике телефона слышны и середина шороха, и вторая гармоника колокольчика.
// Все фильтры и огибающие считаются здесь, до упаковки игры.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hash32, rng } from '../../src/engine/seed';

export const RATE = 22050;
const OUT = join(import.meta.dir, '../../assets/audio');

export function wav(samples: Float32Array): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const len = (sec: number) => new Float32Array(Math.round(sec * RATE));

/** Двухполюсный фильтр по «поваренной книге» RBJ. */
export function biquad(input: Float32Array, kind: 'lp' | 'hp' | 'bp', hz: number, q: number): Float32Array {
  const w = (2 * Math.PI * hz) / RATE;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  const [b0, b1, b2] = kind === 'lp' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
    : kind === 'hp' ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
      : [alpha, 0, -alpha];
  const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

export function noise(n: number, name: string): Float32Array {
  const r = rng(hash32(`uzory-audio-${name}`));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = r() * 2 - 1;
  return out;
}

/** От нулевого отсчёта до полной атаки без скачка и резкого излома. */
const rise = (t: number, attack: number) => t < attack ? 0.5 - 0.5 * Math.cos(Math.PI * t / attack) : 1;

/** Нота с обертонами: [множитель частоты, громкость, время затухания в секундах]. */
function note(out: Float32Array, at: number, hz: number, gain: number, partials: [number, number, number][], attack = 0.003) {
  const s0 = Math.round(at * RATE);
  for (let i = 0; s0 + i < out.length; i++) {
    const t = i / RATE;
    const a = rise(t, attack);
    let v = 0;
    for (const [mul, amp, tau] of partials) v += amp * Math.exp(-t / tau) * Math.sin(2 * Math.PI * hz * mul * t);
    out[s0 + i] += gain * a * v;
  }
}

export function normalize(x: Float32Array, peak: number): Float32Array {
  let m = 0;
  for (const v of x) {
    if (!Number.isFinite(v)) throw new Error('gen: NaN or Infinity in a sound');
    m = Math.max(m, Math.abs(v));
  }
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

/** Мягкое затухание в конце — без щелчка при обрыве. */
export function fadeOut(x: Float32Array, sec: number): Float32Array {
  const n = Math.min(x.length, Math.round(sec * RATE));
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
  return x;
}

/** Шесть оттенков одной ткани. Ритм и громкость долгой кисти задаёт src/engine/tick.ts. */
export const STITCH_PITCH = [1, 0.94, 0.97, 1.03, 1.06, 1.09] as const;

/**
 * В каждом стежке свой рисунок волокон. Сначала тихий прокол, чуть позже
 * шорох нити с коротким откликом ткани. Без отдельного звенящего «тука».
 */
export function makeStitch(pitch = 1): Float32Array {
  const out = len(0.09 / pitch);
  const layer = (name: string, hz: number, q: number) =>
    biquad(noise(out.length, name + pitch), 'bp', hz * pitch, q);
  const needle = layer('needle', 2560, 1.1);
  const thread = layer('thread', 1720, 1.15);
  const linen = layer('linen', 785, 1.65);
  for (let i = 0; i < out.length; i++) {
    const t = i * pitch / RATE;
    const pull = Math.max(0, t - 0.008);
    out[i] = 0.34 * needle[i] * rise(t, 0.0018) * Math.exp(-t / 0.005)
      + 0.84 * thread[i] * rise(pull, 0.011) * Math.exp(-pull / 0.026)
      + linen[i] * rise(t, 0.005) * Math.exp(-t / 0.019);
  }
  // Случайный высокий пик не должен делать целый вариант тише соседних.
  const sound = fadeOut(biquad(out, 'lp', 3380, 0.7), 0.018);
  const rms = Math.sqrt(sound.reduce((sum, v) => sum + v * v, 0) / sound.length);
  const peak = sound.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return normalize(sound, Math.min(0.46, peak * 0.054 / rms));
}

/** Короткое мягкое касание и основной тон. Верхние обертоны гаснут раньше нижних. */
function chime(out: Float32Array, at: number, hz: number, gain: number, sustain: number) {
  note(out, at, hz, gain, [
    [1, 1, sustain], [1.006, 0.14, 0.26], [2.003, 0.32, 0.18], [2.76, 0.155, 0.085], [4.07, 0.06, 0.05],
  ], 0.009);
  const start = Math.round(at * RATE);
  const felt = biquad(noise(Math.round(RATE * 0.03), 'felt' + at), 'bp', 1750, 1.1);
  for (let i = 0; i < felt.length && start + i < out.length; i++) {
    const t = i / RATE;
    out[start + i] += gain * 0.26 * rise(t, 0.002) * Math.exp(-t / 0.004) * felt[i];
  }
}

/** Нить закончена. Короткая восходящая квинта не заглушает следующий стежок. */
export function makeThread(): Float32Array {
  const out = len(1);
  chime(out, 0, 523.25, 0.8, 0.32);
  chime(out, 0.135, 784, 0.62, 0.28);
  return fadeOut(normalize(out, 0.42), 0.18);
}

/** Картинка готова. Четыре ноты, последняя чуть позже и с более длинным затуханием. */
export function makeDone(): Float32Array {
  const out = len(1.9);
  chime(out, 0, 523.25, 0.73, 0.53);
  chime(out, 0.16, 659.25, 0.65, 0.48);
  chime(out, 0.315, 784, 0.63, 0.46);
  chime(out, 0.53, 1046.5, 0.7, 0.6);
  return fadeOut(normalize(out, 0.47), 0.35);
}

export const SOUNDS: Record<string, () => Float32Array> = {
  ...Object.fromEntries(STITCH_PITCH.map((k, i) => [i ? `stitch-${i + 1}.wav` : 'stitch.wav', () => makeStitch(k)])),
  'thread.wav': makeThread,
  'done.wav': makeDone,
};

if (import.meta.main) {
  for (const [name, make] of Object.entries(SOUNDS)) writeFileSync(join(OUT, name), wav(make()));
  console.log('звуки готовы:', Object.keys(SOUNDS).join(', '));
}

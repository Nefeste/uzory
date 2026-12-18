export type MediaEvent = { src: string; what: 'play' | 'pause' | 'volume'; v: number; t: number };

/** resume() запускает fadeTo сразу после play. Первый тик громкости может запоздать. */
export function musicRise(events: readonly MediaEvent[]) {
  const index = events.findLastIndex((e) => e.what === 'play');
  const start = events[index];
  if (!start || start.v > 0.01) return null;
  for (const e of events.slice(index + 1)) {
    if (e.src !== start.src) continue;
    if (e.what === 'pause') return null;
    if (e.what === 'volume' && e.v === 0.5) return e.t - start.t;
  }
  return null;
}

export const riseInTime = (ms: number | null) => ms !== null && ms >= 4500 && ms < 7000;

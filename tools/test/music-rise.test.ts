import { expect, test } from 'bun:test';
import { type MediaEvent, musicRise, riseInTime } from '../e2e/music-rise';

const event = (what: MediaEvent['what'], t: number, v = 0, src = 'a.webm'): MediaEvent => ({ what, t, v, src });

test('музыка после включения в меню — от последнего play, даже если первый тик опоздал', () => {
  const events = [
    event('play', 0), event('volume', 5000, 0.5), event('pause', 6200),
    event('play', 7000), event('volume', 7800, 0.0128), event('volume', 12000, 0.5),
  ];
  expect(musicRise(events)).toBe(5000);
  expect(riseInTime(musicRise(events))).toBe(true);
});

test('слишком короткий и затянутый переходы не проходят, границы прежние', () => {
  for (const ms of [4499, 4500, 6999, 7000]) {
    const dt = musicRise([event('play', 100), event('volume', 100 + ms, 0.5)]);
    expect(riseInTime(dt)).toBe(ms === 4500 || ms === 6999);
  }
});

test('нет тихого старта, другая запись, пауза и незавершённое нарастание не засчитываются', () => {
  const play = event('play', 0);
  const half = event('volume', 5000, 0.5);
  for (const events of [[half], [event('play', 0, 0.5), half], [play, event('volume', 5000, 0.5, 'b.webm')],
    [play, event('pause', 2000), half], [play, event('volume', 5000, 0.49)], [play, half, event('play', 6000)]]) {
    expect(musicRise(events)).toBeNull();
    expect(riseInTime(musicRise(events))).toBe(false);
  }
});

import { expect, test } from 'bun:test';
import { threadLabel } from '../../src/i18n/threadLabel';

test('выпущенные «Водяные лилии», три последние нити в палитре', () => {
  const threads = [
    { name: 'светло-угольная', rgb: 0x1f2e08 },
    { name: 'ярко-угольная', rgb: 0x1c2606 },
    { name: 'бордовая', rgb: 0x141d06 },
  ];
  const before = JSON.stringify(threads);
  for (const t of threads) expect(threadLabel(t)).toContain('оливковая');
  expect(JSON.stringify(threads)).toBe(before);
});

test('не подменяем верное название, собственное имя или спокойный серый', () => {
  for (const [name, rgb] of [['бордовая', 0x5e1624], ['кумачовая', 0xb3162f], ['тёмно-еловая', 0x1f3c34],
    ['серая', 0x8e8e8a], ['моя пряжа', 0x1c2606]] as const) {
    expect(threadLabel({ name, rgb })).toBe(name);
  }
  expect(threadLabel({ name: 'бордовая', rgb: 0x111111 })).toBe('чёрная');
  expect(threadLabel({ name: 'голубая', rgb: 0xc8102e })).toBe('красная');
});

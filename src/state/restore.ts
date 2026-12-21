// из durak: src/state/restore.ts @ 52382ec — правила для хранилища «Узоров» (ADR 0015).
import { sha256Hex } from '../engine/sign';
import { utf8Encode } from '../engine/utf8';
import { KEYS } from './storageKeys';

// В копии одна база. До обращения к кэшу проверяем, с какого телефона она вернулась.
export const PHONE_KEYS = ['plus', 'looks'] as const;
export const TRAVEL_KEYS = [
  'settings', 'crashlog', 'player', 'net', 'counters', 'picks', 'notes', 'tunes', 'sessions', 'gift', 'phone',
] as const;

interface Store {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  multiRemove(keys: string[]): Promise<void>;
}

const purchases = PHONE_KEYS.map((key) => KEYS[key]);

function matches(saved: string | null, id: string): boolean {
  if (!saved) return false;
  try {
    const mark = JSON.parse(saved);
    return mark?.v === 1 && mark.id === id;
  } catch {
    return false;
  }
}

/** Только на Android. Перенос файла работ и анонимные счётчики отметки не получают. */
export function protectPurchases(db: Store, androidId: (() => string | null) | null) {
  let ready: Promise<boolean> | undefined;

  async function check(readId: () => string | null): Promise<boolean> {
    const raw = readId();
    // Пустое или служебное значение может оказаться одинаковым на разных телефонах.
    if (typeof raw !== 'string' || !/^[0-9a-f]{1,16}$/i.test(raw) || /^0+$/.test(raw)) return false;
    const id = sha256Hex(utf8Encode(`uzory-phone:${raw}`));
    if (matches(await db.getItem(KEYS.phone), id)) return true;

    // До 1.1.41 копия уже была включена. Без отметки обновление и перенос неразличимы.
    // Пишем отметку последней, чтобы после сбоя не принять остаток кэша за проверенный.
    await db.multiRemove(purchases);
    await db.setItem(KEYS.phone, JSON.stringify({ v: 1, id }));
    return true;
  }

  function allowed(key: string): boolean | Promise<boolean> {
    if (!androidId || !purchases.includes(key)) return true;
    // При сбое оставляем покупки только в памяти до следующего запуска. Ошибку чтения
    // ANDROID_ID не передаём в отчёт о сбое.
    return ready ??= check(androidId).catch(() => false);
  }

  return {
    async getItem(key: string) {
      return await allowed(key) ? db.getItem(key) : null;
    },
    async setItem(key: string, value: string) {
      if (await allowed(key)) await db.setItem(key, value);
    },
    async removeItem(key: string) {
      if (await allowed(key)) await db.removeItem(key);
    },
  };
}

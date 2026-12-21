// из votchina: src/state/storage.ts @ 1242776
// Хранилище настроек (перенос из «Вотчины»): JSON поверх AsyncStorage, который никогда
// не бросает — испорченное хранилище не должно ронять приложение.
import { phoneStorage } from './phone';

export { KEYS } from './storageKeys';

export async function loadJson<T>(key: string): Promise<T | null> {
  try {
    const s = await phoneStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

export async function saveJson(key: string, value: unknown): Promise<void> {
  try {
    await phoneStorage.setItem(key, JSON.stringify(value));
  } catch {
    // хранилище переполнено или недоступно: игра работает, теряется только настройка
  }
}

export async function remove(key: string): Promise<void> {
  try {
    await phoneStorage.removeItem(key);
  } catch {
    // нечего удалять — не страшно
  }
}

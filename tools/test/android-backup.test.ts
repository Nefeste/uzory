// из durak: tools/test/backup.test.ts @ 52382ec — проверяем и файлы работ, и поведение кэша (ADR 0015).
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { XML } from 'expo/config-plugins';
import { NO_COUNTERS, takeCounters } from '../../src/engine/counters';
import { LOOK_PRODUCTS, ownedOf } from '../../src/engine/looks';
import { normalizePlus, plusOpen } from '../../src/engine/plus';
import { PHONE_KEYS, protectPurchases, TRAVEL_KEYS } from '../../src/state/restore';
import { APP_VERSION } from '../../src/version';
import { KEYS } from '../../src/state/storageKeys';

const root = join(import.meta.dir, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const phoneA = 'a123000000000001';
const phoneB = 'b123000000000002';
const active = JSON.stringify({ status: 'active', checkedAt: 100, until: 250 });
const looks = JSON.stringify([LOOK_PRODUCTS[0]]);
const mark = (id: string) => JSON.stringify({
  v: 1, id: createHash('sha256').update('uzory-phone:' + id).digest('hex'),
});

// Имитируем одну базу, возвращённую Android из копии. Доступ идёт через тот же
// адаптер, что и в приложении. Отдельно виден порядок операций с правами.
function restored() {
  const data = new Map<string, string>([
    ...TRAVEL_KEYS.map((k) => [KEYS[k], 'данные ' + k] as const),
    [KEYS.phone, mark(phoneA)], [KEYS.plus, active], [KEYS.looks, looks],
  ]);
  const calls: string[] = [];
  const db = {
    async getItem(k: string) {
      calls.push('read ' + k);
      return data.get(k) ?? null;
    },
    async setItem(k: string, v: string) {
      calls.push('write ' + k);
      data.set(k, v);
    },
    async removeItem(k: string) {
      calls.push('remove ' + k);
      data.delete(k);
    },
    async multiRemove(keys: string[]) {
      for (const k of keys) await db.removeItem(k);
    },
  };
  return { db, data, calls };
}

type Cache = ReturnType<typeof protectPurchases>;

async function snapshot(cache: Cache) {
  const [a, b, c] = await Promise.all([
    cache.getItem(KEYS.plus), cache.getItem(KEYS.looks), cache.getItem(KEYS.plus),
  ]);
  const open = (v: string | null) => plusOpen(normalizePlus(JSON.parse(v ?? 'null')), 200);
  const { query } = takeCounters(NO_COUNTERS, {
    v: APP_VERSION, store: 'rustore', installed: '2026-12-21', today: '2026-12-21', plus: open(c),
  });
  return { plus: open(a), owned: ownedOf(JSON.parse(b ?? 'null')), query };
}

const closed = { plus: false, owned: [], query: `v=${APP_VERSION}&s=rustore&c=2026-12-21&d=0&p=0&f=0&m=0` };
const confirmed = { plus: true, owned: [LOOK_PRODUCTS[0]], query: closed.query.replace('p=0', 'p=1') };

describe('покупки после восстановления Android', () => {
  test('тот же телефон сохраняет оба ответа, сроки подписки и прежние параметры каталога', async () => {
    const { db, calls } = restored();
    const cache = protectPurchases(db, () => phoneA);
    expect(await snapshot(cache)).toEqual(confirmed);
    expect(plusOpen(normalizePlus(JSON.parse((await cache.getItem(KEYS.plus))!)), 251)).toBe(false);
    expect(calls.filter((c) => c === 'read ' + KEYS.phone)).toHaveLength(1);
    expect(calls.every((c) => c.startsWith('read '))).toBe(true);
  });

  test('новый телефон очищает оба ответа один раз до всех трёх чтений и принимает свежие ответы', async () => {
    const { db, data, calls } = restored();
    let n = 0;
    const cache = protectPurchases(db, () => { n++; return phoneB; });
    expect(await snapshot(cache)).toEqual(closed);
    expect(n).toBe(1);
    expect(calls.slice(0, 4)).toEqual([
      'read ' + KEYS.phone, 'remove ' + KEYS.plus, 'remove ' + KEYS.looks, 'write ' + KEYS.phone,
    ]);
    expect(data.get(KEYS.phone)).toBe(mark(phoneB));
    expect(data.has(KEYS.plus)).toBe(false);
    expect(data.has(KEYS.looks)).toBe(false);
    for (const k of TRAVEL_KEYS) if (k !== 'phone') expect(data.get(KEYS[k])).toBe('данные ' + k);

    // Перезапуск до ответа RuStore не возвращает старые покупки.
    const next = protectPurchases(db, () => phoneB);
    expect(await snapshot(next)).toEqual(closed);
    await next.setItem(KEYS.plus, active);
    expect((await snapshot(next)).owned).toEqual([]);
    await next.setItem(KEYS.looks, looks);
    expect(await snapshot(protectPurchases(db, () => phoneB))).toEqual(confirmed);
  });

  test('даже первый ответ магазина до загрузки кэша проходит после очистки', async () => {
    const { db, data, calls } = restored();
    const cache = protectPurchases(db, () => phoneB);
    const fresh = JSON.stringify({ status: 'closed', checkedAt: 200 });
    await Promise.all([cache.setItem(KEYS.plus, fresh), cache.setItem(KEYS.looks, '[]')]);
    expect(calls.indexOf('write ' + KEYS.plus)).toBeGreaterThan(calls.indexOf('write ' + KEYS.phone));
    expect(data.get(KEYS.plus)).toBe(fresh);
    expect(data.get(KEYS.looks)).toBe('[]');
  });

  test('копия 1.0.1 или 1.1.40 без отметки, испорченная отметка и незнакомая версия требуют сверки', async () => {
    for (const saved of [null, '{', 'null', '{}', mark(phoneA).replace('"v":1', '"v":2')]) {
      const { db, data } = restored();
      if (saved === null) data.delete(KEYS.phone);
      else data.set(KEYS.phone, saved);
      expect(await snapshot(protectPurchases(db, () => phoneA))).toEqual(closed);
      expect(data.get(KEYS.phone)).toBe(mark(phoneA));
      expect(data.get(KEYS.phone)).not.toContain(phoneA);
    }
  });

  test('служебные значения ANDROID_ID не могут подтвердить сохранённые покупки', async () => {
    for (const id of ['', 'unknown', '0000000000000000', 'a'.repeat(17)]) {
      const { db, data, calls } = restored();
      data.set(KEYS.phone, mark(id));
      expect(await snapshot(protectPurchases(db, () => id))).toEqual(closed);
      expect(calls).toEqual([]);
    }
  });

  test('при ошибке нельзя прочесть или обновить старый кэш, остальные ключи работают', async () => {
    for (const problem of ['нет ANDROID_ID', 'сбой ANDROID_ID', 'чтение', 'частичное удаление', 'запись']) {
      const { db, data, calls } = restored();
      const fail = async (): Promise<never> => { throw new Error('сбой'); };
      const cache = protectPurchases({
        ...db,
        getItem: (k) => k === KEYS.phone && problem === 'чтение' ? fail() : db.getItem(k),
        multiRemove: async (keys) => {
          if (problem === 'частичное удаление') {
            await db.removeItem(keys[0]);
            return fail();
          }
          await db.multiRemove(keys);
        },
        setItem: (k, v) => k === KEYS.phone && problem === 'запись' ? fail() : db.setItem(k, v),
      }, () => {
        if (problem === 'сбой ANDROID_ID') throw new Error('сбой');
        return problem === 'нет ANDROID_ID' ? null : phoneB;
      });
      expect(await snapshot(cache), problem).toEqual(closed);
      await cache.setItem(KEYS.plus, active);
      expect(calls).not.toContain('read ' + KEYS.plus);
      expect(calls).not.toContain('read ' + KEYS.looks);
      expect(calls).not.toContain('write ' + KEYS.plus);
      expect(data.get(KEYS.phone)).toBe(mark(phoneA));
      await cache.setItem(KEYS.settings, 'ok');
      expect(await cache.getItem(KEYS.settings)).toBe('ok');
      expect(await snapshot(protectPurchases(db, () => phoneB))).toEqual(closed);
      expect(data.get(KEYS.phone)).toBe(mark(phoneB));
    }
  });

  test('интернет-версия не меняет покупки и не создаёт отметку Android', async () => {
    const { db, data, calls } = restored();
    data.delete(KEYS.phone);
    expect(await snapshot(protectPurchases(db, null))).toEqual(confirmed);
    expect(data.has(KEYS.phone)).toBe(false);
    expect(calls).not.toContain('read ' + KEYS.phone);
  });
});

describe('ключи хранилища и все пути к правам', () => {
  test('у каждого ключа одно назначение, таблица в спецификации совпадает', () => {
    expect(Object.keys(KEYS).sort()).toEqual([...PHONE_KEYS, ...TRAVEL_KEYS].sort());
    expect(new Set(Object.values(KEYS)).size).toBe(Object.keys(KEYS).length);
    expect(PHONE_KEYS).toEqual(['plus', 'looks']);
    const text = read('docs/specs/2026-12-android-backup.md');
    const rows = [...text.matchAll(/^\| `([^`]+)` \|[^|]*\| (переезжает|только этот телефон) \|/gm)];
    expect(rows.length).toBe(Object.keys(KEYS).length);
    const policy = Object.fromEntries(rows.map((m) => [m[1], m[2]]));
    for (const k of PHONE_KEYS) expect(policy[KEYS[k]]).toBe('только этот телефон');
    for (const k of TRAVEL_KEYS) expect(policy[KEYS[k]]).toBe('переезжает');
  });

  test('ни кэш, ни сведения о подписке в каталоге не читаются в обход проверки', () => {
    const src = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
      .filter((p) => /\.tsx?$/.test(p) && !p.startsWith('content/generated/'))
      .map((p) => [p, read('src/' + p)] as const);
    const files = (pattern: RegExp) => src.filter(([, s]) => pattern.test(s)).map(([p]) => p).sort();
    expect(files(/@react-native-async-storage\/async-storage|expo-application/)).toEqual(['state/phone.ts']);
    expect(files(/KEYS\.phone\b|uzory\.phone\.v1/)).toEqual(['state/restore.ts', 'state/storageKeys.ts']);
    expect(files(/KEYS\.(looks|plus)\b/)).toEqual(['state/looks.ts', 'state/net.ts', 'state/plus.tsx']);
    expect(read('src/state/phone.ts')).toContain('protectPurchases(AsyncStorage');
    expect(read('src/state/storage.ts')).toContain('phoneStorage.getItem(key)');
    expect(read('src/state/storage.ts')).toContain('phoneStorage.setItem(key,');
  });
});

describe('встроенные правила резервной копии', () => {
  type Model = { manifest: { $: Record<string, string>; application: { $: Record<string, string> }[] } };
  const { transforms } = require('../../plugins/with-backup.js') as {
    transforms: { manifest: (m: Model) => Model; writeRules: (path: string) => void };
  };

  test('плагин подключён, манифест сохраняет и прежние замены, и оба ресурса', () => {
    const config = JSON.parse(read('app.json')).expo;
    expect(config.android.allowBackup).toBe(true);
    // expo-application тянет installreferrer. Список разрешений APK не расширяем.
    const permission = 'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE';
    expect(config.android.blockedPermissions).toContain(permission);
    expect(read('.github/apk-permissions.txt')).not.toContain(permission);
    expect(config.plugins).toContain('./plugins/with-backup');
    expect(read('.github/workflows/android.yml')).toContain("backup: 'on'");
    const before = { 'android:name': '.MainApplication', 'android:allowBackup': 'false', 'tools:replace': 'android:label, android:allowBackup' };
    const m = transforms.manifest({ manifest: { $: {}, application: [{ $: before }] } });
    const app = transforms.manifest(m).manifest.application[0].$;
    expect(m.manifest.$['xmlns:tools']).toBe('http://schemas.android.com/tools');
    expect(app['android:allowBackup']).toBe('true');
    expect(app['android:fullBackupContent']).toBe('@xml/uzory_backup_rules');
    expect(app['android:dataExtractionRules']).toBe('@xml/uzory_data_extraction_rules');
    expect(app['tools:replace'].split(',').sort()).toEqual([
      'android:allowBackup', 'android:dataExtractionRules', 'android:fullBackupContent', 'android:label',
    ]);
  });

  test('все три списка включений содержат только RKStorage, два журнала и работы', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'uzory-backup-'));
    try {
      transforms.writeRules(dir);
      const xml = (name: string) => XML.readXMLAsync({ path: join(dir, 'app/src/main/res/xml', name + '.xml') });
      const rules = {
        include: [
          { $: { domain: 'database', path: 'RKStorage' } },
          { $: { domain: 'database', path: 'RKStorage-journal' } },
          { $: { domain: 'database', path: 'RKStorage-wal' } },
          { $: { domain: 'file', path: 'works/' } },
        ],
      };
      expect(await xml('uzory_backup_rules')).toEqual({ 'full-backup-content': rules });
      expect(await xml('uzory_data_extraction_rules')).toEqual({
        'data-extraction-rules': { 'cloud-backup': [rules], 'device-transfer': [rules] },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

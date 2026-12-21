# 0015. Копия Android сохраняет работы, права зависят от телефона

21 декабря 2026 года · [№ 168](https://github.com/Nefeste/uzory/issues/168) ·
[Правило студии](https://github.com/Nefeste/gornitsa/blob/798917ca9a2e62a9d38e03160a437add28614c46/docs/07-privacy.md#резервная-копия-android).

## Решение

В 1.1.41 оставляем `allowBackup` включённым. Плагин Expo пишет список включений для
`fullBackupContent` и обеих секций `dataExtractionRules`. В него входят только
`database/RKStorage`, `database/RKStorage-journal`, `database/RKStorage-wal` и `file/works/`.
Посмотреть [решение для каждого ключа](../specs/2026-12-android-backup.md#состав-данных).

- В AsyncStorage 2.2.0 основной драйвер — `ReactDatabaseSupplier` на SQLiteOpenHelper,
  `AsyncStorage_useNextStorage` выключен. Имя базы взято из `DATABASE_NAME`.
- В [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/sdk/filesystem/) путь
  `Paths.document` на Android идёт через `FileSystemModule.filesDirectory`,
  `AppContext.persistentFilesDirectory` и `AppDirectoriesService` к `context.filesDir`.
  В [правилах Android](https://developer.android.com/identity/data/autobackup)
  это область `file`. В неё включена только папка [работ](../../src/state/files.ts).
  Соседнюю папку [наборов](../../src/state/packfiles.ts) и файлы RuStore Pay не переносим.

Ориентиры — [«Нарды», ADR 0024](https://github.com/Nefeste/nardy/blob/2e8dc5367d322a30f4a034466877fc4dbe112af9/docs/adr/0024-backup-game-data.md)
и [«Козырь», ADR 0017](https://github.com/Nefeste/durak/blob/52382ecdd7f9399191c11ec966a242a13cfc79a9/docs/adr/0017-backup-game-data.md).
Проверяем телефон по [ANDROID_ID](https://developer.android.com/reference/android/provider/Settings.Secure#ANDROID_ID)
через [expo-application](https://docs.expo.dev/versions/v57.0.0/sdk/application/).
С Android 8 значение зависит от устройства, пользователя и ключа подписи. В базе хранится только
SHA-256 строки с префиксом игры и этим значением. Сам идентификатор не сохраняется.
Игра не отправляет их студии и магазину. Отпечаток входит в системную копию вместе с базой.

## Почему

Правила Android действуют на файлы. У настроек и кэша покупок общая база. До обращения к кэшу
сравниваем отпечаток. При несовпадении удаляем оба ответа магазина, затем записываем отметку
нового телефона. Это не даёт перенести подписку или оформления через копию и сохраняет настройки.
Системная копия отличается от файла работ, который сам игрок передаёт через «Поделиться».

## Цена и пересмотр

- В 1.0.1 и 1.1.40 копия была включена без отметки телефона. Отличить перенос от обычного
  обновления без отметки невозможно. После обновления понадобится однократная сверка с RuStore
  для покупок. После сброса телефона возможна та же ситуация.
- [Облако Android](https://developer.android.com/identity/data/autobackup) ограничено 25 МБ
  на приложение. Даже без скачанных наборов большая коллекция может не поместиться.
  Поэтому оставляем ручной экспорт работ.
- При смене драйвера AsyncStorage, пути работ, способа оплаты или ключа подписи сверить правила,
  проверить перенос и обновить политику до выпуска. При изменении состава данных пересмотреть
  [ADR 0012](0012-stats-from-manifest.md), если меняются счётчики.

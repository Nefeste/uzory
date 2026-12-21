# Страница «Узоров» на gornitsa.games

[`page.ru.md`](page.ru.md) и [`page.en.md`](page.en.md) — страница игры на сайте студии и её
карточка на главной: поля и текст по формату устава студии (`Nefeste/gornitsa`,
`docs/08-publishing.md`, раздел «Сайт»; ADR студии 0015). Картинки — из `../graphics/` и
`../screenshots/ru/`, те же, что в карточке RuStore; WebP нужных размеров сайт делает сам.
Обложка страницы (`cover`, 3 : 1, без надписей) — `../graphics/cover.png`, её рисует
`bun tools/store/graphics.ts`.
Сайт забирает эту папку с `main` раз в сутки и открывает PR в свой репозиторий — сливает
владелец. Формат проверяет `tools/test/site.test.ts`, а что страница не обещает коллекций без картинок
в выпуске и музыки без «да» на пьесы — `tools/test/store.test.ts`.

Меняется видимое игроку — снимки, возможности, цена, статус, ссылка на предзаказ, — в том же PR
правится и `page.*.md`. С 07.11.2026 игра в RuStore (`status: live`): ссылка на карточку
https://www.rustore.ru/catalog/app/games.gornitsa.uzory — в поле `links` обеих страниц (сайт рисует её
официальной кнопкой «Скачайте из RuStore» под названием) и в `card.links` (карточка на главной).

[Раздел «Узоры» в политике](https://gornitsa.games/privacy.html#uzory) ведётся на сайте студии
в [оригинале](https://github.com/Nefeste/gornitsagames/blob/main/src/privacy.html) и
[переводе](https://github.com/Nefeste/gornitsagames/blob/main/src/en/privacy.html).
Для 1.1.41 подготовлено [уточнение правил копии Android](https://github.com/Nefeste/gornitsagames/pull/144).

[`terms-uzory.ru.html`](terms-uzory.ru.html) — черновик условий подписки «Узоры+», публичной
оферты ИП владельца (`docs/10-money.md`, «Подписка и закон»). Это отдельная страница сайта студии,
адрес выбирает владелец. Сначала черновик проверяет юрист (В10), потом заполняются места в
квадратных скобках и страница публикуется. После публикации её адрес вписывается в `TERMS_URL`
(`src/screens/PlusScreen.tsx`), и на экране «Узоры+» появляется ссылка «Условия». Сайт этот файл
не читает.

Строки nginx для раздачи наборов (`/uzory/v1/…`) — отдельная правка сайта, этап 0.4
(`docs/specs/2026-09-packs.md`).

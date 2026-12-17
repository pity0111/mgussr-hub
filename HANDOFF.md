# HANDOFF — Dota Guesser (перенос контекста в новый чат)

> Это самодостаточная шпаргалка. Прочитай целиком, не тратя токены на разведку кода.
> **Статус задачи №1** (раздел 8, самый низ): выполнена — сборки расширены до 123
> героев (611 сборок) и задеплоены; осталось добить 4 самых редких героя.

---

## 0. Кто мы и что делаем

Проект **Dota Guesser** — викторина по героям Dota 2. Не копия чужих викторин: свой код,
своя вёрстка, никаких сторонних ассетов/текстов. Данные — из игровых файлов Valve
(`odota/dotaconstants`) и Dota 2 Wiki.

- **Язык интерфейса, цитат и игровых описаний — русский.** Описания способностей и
  предметов берутся из Valve-фида с `language=russian` (названия Valve в своей
  локализации оставляет английскими, так что ответ не выдаётся).
- **17 режимов**, бесконечные попытки (не «раз в день»).
- Репозиторий: **не git** (просто папка). Коммитов нет, деплой — прямой заливкой.

### Стек
Vue 3 + Pinia + Vue Router + Vite 6. Node >= 20. Никакого бэкенда — статический SPA.

---

## 1. Пути и команды

```
Проект:  C:\Users\dimdo\OneDrive\Documents 1\Default Project\dotadaily
Прод:    https://dota-guesser.pages.dev           (Cloudflare Pages, основной)
Временно:https://<hash>.dota-guesser.pages.dev    (отдаёт новый бандл мгновенно)
Запасной: Vercel (dota-guesser.vercel.app, может не открываться из РФ)
```

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # 4 набора: logic/catalog/aliases/builds
npm run build          # -> dist/
npm run preview        # локально проверить dist (порт 4173)
npm run test:e2e       # headless Chrome по всем 17 режимам (нужен preview на 4173)
npm run cf:deploy      # build + заливка в Cloudflare Pages (основной способ деплоя)
npm run cf:deploy:preview
# данные:
npm run fetch:data        # статы + способности + даты выхода
npm run fetch:quotes      # русские цитаты с русской вики
npm run fetch:items       # предметы
npm run fetch:builds      # <-- сборки из реальных матчей OpenDota (СМ. ЗАДАЧУ №1)
npm run verify            # сверка статов с фидом Valve
npm run verify:images     # проверка всех URL картинок
```

`cf:deploy` = `npm run build && node scripts/deploy.mjs pages deploy dist --project-name=dota-guesser --branch=main`.
Скрипты `deploy*.mjs` оборачивают npx-пакеты через `scripts/ipv4-run.mjs`.

---

## 2. Среда и подводные камни (ВАЖНО)

- **OS: Windows, shell: PowerShell 5.1.** Не используй `&&`; используй `cmd1; if ($?) { cmd2 }`.
- **IPv6 ломает входы в CLI** (`ECONNRESET` от Cloudflare/Node). Всегда:
  `$env:NODE_OPTIONS="--dns-result-order=ipv4first"` перед node/npm.
- **PowerShell портит UTF-8/кириллицу.** Файлы с кириллицей писать через Node
  `fs.writeFileSync(path, text, 'utf8')`, а не `Set-Content`/here-string.
- **Browser automation:** только своя headless Chrome с отдельным
  `--user-data-dir` (не трогать браузер пользователя). Chrome:
  `C:\Program Files\Google\Chrome\Application\chrome.exe`. CDP-порт обычно 9222.
- **Временные скрипты** кладём в `$env:TEMP\opencode\` (эта папка предодобрена). Они
  **не в репозитории** и могут исчезнуть — при надобности пересоздать.
- **Cloudflare Pages:** URL деплоя отдаёт новый бандл сразу, **основной домен —
  ~20–25 с позже**. Проверять основной домен с `?cb=<random>`, иначе отдаст старый из
  edge-кэша.
- **Steam CDN не поддерживает HEAD** (403) — проверять только GET.
- **Vite warning «chunks > 500 kB»** — нормально (это `hero-data`). Не «фиксить».
- **`npm test` иногда пишет красный `node.exe : ... RemoteException`** от stderr
  Vite — это косметика, смотреть на строку «N checks passed».

---

## 3. Данные (`src/data/`)

- `heroes.json` — **127** героев. Поля: `id, internal, name, icon, image, wideImage,
  loadingScreen, abilities[], quotes[], releaseYear, stats{...}`.
  - `internal` — с подчёркиваниями (`crystal_maiden`, `wisp`=Io, `furion`=Nature's Prophet).
  - `stats` включает `primaryAttribute, attackType, legs, projectileSpeed, weaponDamage,
    attackRange, health, armor, moveSpeed, attackRate, primaryAttributeValue,
    primaryAttributeGrowth, damage, roles, race`.
  - `quotes[]` = `{text, section, target}`; `target` — внутреннее имя адресата или null.
  - `abilities[]` = `{id, name, description, behavior, damageType, isPassive, isUltimate,
    image, kind, displayName, maxLevel, cooldowns, manaCosts, damages, durations,
    castRanges, damageValue, specialValues}`. Описания — **русские** (Valve, `desc_loc`,
    `language=russian`); названия способностей — английские.
- `items.json` — `{items:[...]}`, **208** предметов. Поля: `id, internal, name, cost,
  category, neutral, image, stats, hasActive, activeCooldown, upgradedByScepter,
  upgradedByShard, description`. Компонентов/рецептов НЕТ. Описания русские.
- `hero-builds.json` — сборки из реальных матчей. **Сейчас 123 героя, 611 сборок**
  (у каждого героя >= 3 сборки, иначе в пул не попадает). Ключ = `internal`, значение
  `{builds:[{key, items[], won, duration, playedAt, match, position}], top:[{id,share}]}`.
- `hero-races.json` — раса героя (собрана вручную, у большинства `Unknown`).
- `hero-lore-names.json` — лор-имена/сокращения/русские ники (алиасы).
- `quote-en-ru.json` — перевод английских реплик.
- `loadingscreens.json`, `valve-stats.json` (кэш фида Valve, эталон для `verify`),
  `broken-images.json` (битые URL иконок способностей).
- Кэш сборок: `.cache/build-pool.json` (накопительный пул матчей).

---

## 4. Архитектура

### Stores (`src/stores/`)
- `game.js` — сердце: `MODES`, `MODE_LIST`, `MODE_IDS`, state, getters, `start()`,
  `resolve()`, `guess()`, `pickLetter()`, `surrender()`, `shareText()`. Константы
  `MAX_GUESSES=8`, `HANGMAN_LIVES=8`. Русские плюрализаторы — через таблицы
  `PLURAL_TWO`/`PLURAL_MANY`.
- `catalog.js` — предметы и способности, автодополнение. Геттеры `priceableItems`,
  `guessableAbilities`, `describedAbilities`, `describedItems`, `itemIdMap`.
- `heroes.js` — `heroes`, `byKey`, `byInternal`, `find()`, `suggest()`, и геттеры пулов:
  `withAbilities, withQuotes, withYear, incomingLines, withAddressee, withBuilds,
  withLoadingScreens, selfQuotes, withSelfQuotes`.

### Libs (`src/lib/`)
- `text.js` — `normalize`, `matchScore`, `fromRussianLayout` (ЙЦУКЕН), `initials`.
- `names.js` — `INTERNAL_NAMES`, `RUSSIAN_NAMES`.
- `compare.js` — сравнение героев; `attributeLabel`, `raceLabel`, `attackTypeLabel`.
- `compare-catalog.js` — сравнение предметов/способностей.
- `draw.js` — `pickFresh`, `pickBuild`, `hasFreshBuild`, `remember`; `RECENT_MEMORY=12`,
  `BUILD_RECENT_MEMORY` (вдвое больше).
- `prose.js` — `cleanAbilityText`, `cleanItemText` (режимы «Диспетчер»/«Предмет словами»:
  срезает HTML, `<h1>Active: …</h1>`, `%token%`, имена; `MIN_TEXT=45`).
- `oddone.js` — `makeOddRound`, `shuffle` (режим «Пятый лишний»).
- `intruder.js` — `intruderPool`, `makeIntruderRound` (режим «Чужак»).
- `addressee.js` — `buildIncomingLines`, `pickAddressLines` (режим «Адресат») и
  **`cleanSelfQuotes`** (свои чистые русские реплики — для «Виселицы»).
- `crops.js` — `heroCrop(internal)` (вырезанный портрет для «Силуэта»).

### Views / Components (`src/views/`, `src/components/`)
- Views: `MenuView.vue` (меню + `poolSize`), `PlayView.vue` (игровой экран, вся
  диспетчеризация режимов), `StatsView.vue` (статистика — хранится в localStorage).
- Ввод: `HeroInput.vue`, `CatalogInput.vue`.
- Подсказки (17 видов), по режимам:
  `ClueAbility, ClueStats/CatalogClue, ClueQuote, ClueLoadingScreen, ClueItem,
  ClueAbilityNumbers, ClueBuild, ClueAddressee, ClueIntruder, ClueSilhouette,
  CluePixel, ClueAnatomy, ClueHangman, ClueFacts (dispatcher+itemText),
  ClueOddHero, ClueRace`.
- Прочее: `HeroGallery.vue` («Все герои», оверлей), `StatProfile.vue`, `TriedHero.vue`,
  `StatIcon.vue`, `EmberLayer.vue`.
- `src/router/index.js` — один маршрут с regex всех режимов:
  `ability|stats|quote|loadingscreen|item|ability-numbers|build|addressee|intruder|silhouette|pixel|anatomy|hangman|dispatcher|odd-hero|race|item-text`.
  `toModeId` конвертит kebab→camel (`odd-hero`→`oddHero`).
- `src/styles/main.css` — все стили. `.panel { overflow: hidden }` + `.suggestions
  { overflow-y:auto }` (порядок правил важен).

---

## 5. 17 режимов (id / путь / сущность / пул / особенности)

| # | id | путь | entity | unit | пул / фишка |
|---|----|------|--------|------|-------------|
| 1 | `ability` | /play/ability | hero | способность | иконки способностей (withAbilities) |
| 2 | `stats` | /play/stats | hero | попытка | Wordle по статам |
| 3 | `quote` | /play/quote | hero | цитата | русские реплики героя (withQuotes) |
| 4 | `loadingscreen` | /play/loadingscreen | hero | попытка | экраны загрузки (withLoadingScreens, 113/127) |
| 5 | `item` | /play/item | item | предмет | цена (priceableItems) |
| 6 | `abilityNumbers` | /play/ability-numbers | ability | способность | числа скилла (guessableAbilities, ~645) |
| 7 | `build` | /play/build | hero | предмет | сборки из матчей (withBuilds, 123 героя) |
| 8 | `addressee` | /play/addressee | hero | цитата | реплики В адрес героя (withAddressee) |
| 9 | `intruder` | /play/intruder | item | предмет | «Чужак»: 4 своих предмета + 1 лишний |
| 10 | `silhouette` | /play/silhouette | hero | попытка | портрет-тень (crops) |
| 11 | `pixel` | /play/pixel | hero | попытка | сетка пикселей (canvas) |
| 12 | `anatomy` | /play/anatomy | hero | попытка | ноги/снаряд/урон оружия |
| 13 | `hangman` | /play/hangman | hero | буква | **своя русская реплика** + пустые клетки; пул `withSelfQuotes` = **123/127**; `HANGMAN_LIVES=8`; клик по клавиатуре, без текстового ввода |
| 14 | `dispatcher` | /play/dispatcher | ability | способность | русское описание механики без имени (describedAbilities, 724) |
| 15 | `oddHero` | /play/odd-hero | hero | герой | «Пятый лишний» (oddone.js) |
| 16 | `race` | /play/race | race | раса | ответ-строка; 4 кнопки; **`maxAttempts: 3`**; пул = герои с известной расой |
| 17 | `itemText` | /play/item-text | item | предмет | русское описание предмета без названия (describedItems, 131) |

Режимы без текстового ввода (клик/буквы): `intruder, oddHero, race, hangman` — в
`PlayView` это `CLICK_MODES`/`isClick`, вместо поля показывается `pickHint`.

Память повторов: последние 12 разыгранных не выпадают (у `build` — конкретная сборка,
память вдвое длиннее).

---

## 6. ТЕКУЩЕЕ СОСТОЯНИЕ (на момент передачи)

- **Всё задеплоено и проверено на проде.**
- Прод-домен отдаёт бандл **`index-BEHIUNZm.js`** (последний деплой:
  `https://2f404f7a.dota-guesser.pages.dev`). Чанк `hero-data-DCAvXQ68.js` совпал
  с локальным `dist` байт-в-байт (123 героя со сборками, русские описания).
- `npm test`: 37 + 21 + 37 + 8 = **все зелёные**. `npm run test:e2e`: 17 сценариев + 2
  русских ввода — чисто.
- Меню: 17 карточек, tagline «17 режимов»; тег карточки — число **вопросов**
  (вариантов подсказок), а не ответов (см. п.10 ниже).

### Что сделано в этой сессии (последние изменения)
1. **ЗАДАЧА №1 выполнена и продолжена — сборки расширены.** Пул `build`
   («Герой по сборке») вырос с **62 героев / 259 сборок** до **123 героев /
   611 сборок**. Пул `.cache/build-pool.json` — **5444 строки из 811 рейтинговых
   матчей** (было 2718 строк из 403). Сессия добира 2: три прогона по
   1200 + 550 (первый прогон на 1500 был убит по таймауту и потерян до того, как
   появились чекпоинты). Не хватает 4 самых редких героев (Chen, Lycan, Lone
   Druid, Treant Protector) — добор продолжить в следующий лимит-день.
   Деплой: `index-ebGf2iGn.js`.
2. **Галерея «Все герои» не скроллилась** — починено (`HeroGallery.vue`):
   `.roster`/`.skills`/`.skill-list` были `height:100%` внутри flex-родителя без явной
   высоты → схлопывались в высоту контента (roster 1672 вместо 589). Теперь
   `position:absolute; inset:0` внутри `.gallery-body` (у него `position:relative`).
   Проверено: колесо скроллит (scrollTop 300), обе вкладки.
3. **«Виселица»: убран портрет, подсказка теперь русская реплика героя.**
   - `addressee.js` → `cleanSelfQuotes(hero, loreFor)`: только русские реплики
     (`/[а-яё]/i`), не называющие самого героя (правило `giveawayNames`). Пример
     отсева: «В Аксе нет команды!», «No escaping Axe!».
   - `heroes.js` → геттеры `selfQuotes` (карта internal→строки) и `withSelfQuotes`.
   - `game.js`: пул `hangman` = `withSelfQuotes`; в `start()` в `this.hangman`
     добавлено поле `quote` (случайная чистая реплика, зафиксирована на раунд).
   - `ClueHangman.vue`: вместо `<img>` — `blockquote` с репликой; проп `quote`.
   - `PlayView.vue`: прокинут `:quote="game.hangman?.quote"`.
   - `MenuView.vue`: `hangman: heroStore.withSelfQuotes.length`.
   - Пул: **123/127**, утечек имени в подсказке — 0.
4. **«Герой по сборке»: подсказки в случайном порядке.** В `game.js` добавлен
   `state.buildFactOrder` (перемешивается один раз в `start()` через `shuffle` из
   `oddone.js`); `buildStats` сортирует факты (`outcome/duration/playedAt/top`) по нему.
   Стабильно в пределах раунда, не трясётся при рендере. Проверено: первым выпадают
   разные факты.
5. Мелкие консистентности: обновлён blurb «Виселицы» («Реплика…», был «Портрет…»);
   `MODE_IDS` дополнен `'loadingscreen'` (был пропущен; список нигде не используется,
   но был неполным).
6. **«Диспетчер» и «Предмет словами» переведены на русский.** Valve-фиды
   (`fetch-data.mjs` → `herodata`, `fetch-items.mjs` → `itemdata`) переключены на
   `language=russian`, откуда берётся локализованный `desc_loc`; названия Valve в
   своей локализации оставляет английскими, поэтому ответ не выдаётся. `prose.js`
   теперь подставляет русские слова вместо имени (`эта способность`/`герой`/
   `этот предмет`). Пул: **724/131** (было 841/130 на английском; тесты требуют
   ≥700/≥100). Заодно `hasActive` у предметов стало явным boolean (было `undefined`
   у 107 из 208 из-за `||` с пустым `behavior`), а детект активки учитывает русский
   заголовок (`Активное`/`Использование`/`Переключаемое`).
7. **Сборщик сборок перестал сжигать лимит зря** (`scripts/fetch-builds.mjs`).
   Раньше каждый прогон заново покупал один и тот же верх `parsedMatches`, а у
   прерванного прогона терялось всё купленное.
   - **Пустой прогресс не повторяется.** Файл пула теперь несёт второе поле —
     `seen: [match_id, …]` (все когда-либо купленные матчи, включая
     нерейтинговые). `harvest` пропускает известные id, не тратя на них запрос,
     поэтому прогон №2 идёт вперёд, а не по кругу. Старый файл без `seen`
     читается как есть.
   - **Чекпоинт на каждой странице.** Пул переписывается после каждых ~100
     запросов, так что убитый по таймауту процесс сохраняет доброе (первый
     прогон на 1500 и потерял ~1000 запросов именно до этого).
   - **Дневной лимит останавливает сразу.** `getJson` кидает `DailyLimitError`
     при `429` с `x-rate-limit-remaining-day: 0` (вместо 3×65 с ожидания);
     добор прекращается, накопленное пишется.
   - Побочно поправлена метрика `skippedKnown` (считала и «за бюджетом» тоже).
8. **Карточка «Герой по сборке» показывает число сборок, а не героев.** В меню тег
   читал `heroStore.withBuilds.length` (= 123 героя); теперь читает новый геттер
   `heroStore.totalBuilds` — сумму сборок по всем героям (**611**), то есть число
   реальных матчей/вариантов, из которых режим раздаёт. `heroes.js` + `MenuView.vue`.
9. **Статистика игрока переживает перезагрузку (F5).** Раньше талли жил только в
   памяти вкладки. Теперь последние 50 раундов (`game.history`) пишутся в
   `localStorage` под ключом `dota-guesser:history` через новый безопасный
   враппер `src/lib/storage.js` (`loadList`/`save`/`wipe`, всё в try/catch —
   приватный режим или полное хранилище не роняют игру). `game.js`: `history`
   инициализируется из `loadList('history')`, `record()` сохраняет после каждой
   записи, добавлено действие `resetHistory()` (чистит память и хранилище);
   `StatsView.vue` зовёт его, заголовок «Раунды за сессию» → «Раунды».
   Проверено headless: «Сдаться» → в хранилище `[{mode:'stats',…}]` → reload →
   содержимое на месте → `/stats` показывает «Сыграно 1».
10. **Меню показывает число ВОПРОСОВ, а не ответов.** Тег на карточке режима
    раньше читал размер пула ответов (герои/предметы). Теперь `MenuView.vue`
    берёт для каждого режима метрику «число различных подсказок» и подписывает
    её с плюрализацией «вопрос / вопроса / вопросов»:
    - `ability` → **804** (иконки способностей, `heroes.abilityIconCount`);
    - `stats` → **334** (сумма различных значений по 12 сравниваемым статам,
      `heroes.statVariants`; `compare.js` `STAT_FIELDS`+`cellText`);
    - `quote` → **1474** реплик (`quoteLineCount`); `loadingscreen` → 113;
    - `item` → **110** различных цен (`catalog.priceVariantCount`);
    - `abilityNumbers` → **331** (сумма различных значений по полям способности,
      `catalog.abilityNumberVariantCount`);
    - `build` → 611; `addressee` → **243** реплики (`incomingLineCount`);
    - `intruder` → 110 (наборы героев, из которых строится доска);
    - `silhouette`/`pixel` → 127; `anatomy` → **77** (`anatomyVariants`);
    - `hangman` → **1356** реплик (`selfQuoteLineCount`);
    - `dispatcher` → 724; `oddHero` → **16** (различные значения признака,
      `oddTraitVariants`); `race` → 92; `itemText` → 131.
    Попутно анатомические факты вынесены в `src/lib/anatomy.js`
    (`ANATOMY_FIELDS`/`anatomyFactsFor`, используются и подсказкой, и счётчиком),
    а `src/lib/oddone.js` получил `traitVariantCount`. Проверено headless: все 17
    карточек отдают новые числа; `npm test` и `test:e2e` зелёные.

### Бэклог / известные ограничения
- **OpenDota: анонимный лимит** 60 запросов/мин и **3000/сутки**. Заголовок
  `x-rate-limit-remaining-day` показывает остаток; после исчерпания — `429
  {"error":"daily api limit exceeded"}`, ждать сброса (UTC). Ключ `OPEN_DOTA_KEY` (env)
  снимает суточный потолок (платный, не бесплатный). См. ЗАДАЧУ №1.
- Покрытие сборок растёт со временем (`fetch:builds` добирает срез и пересобирает из
  накопленного). Сейчас 123/127 героев (не хватает 4 редких) — цель: закрыть остаток.
- Раса (`hero-races.json`) собрана вручную, у большинства `Unknown`; пополняется не
  автоматически.
- Steam-ключ `42B9F1C2E427517DD628FF31F2420EF8` засвечен в истории — **рекомендовано
  перевыпустить**. `GetMatchDetails` (нужен для `item_0..item_5`) у Valve не работает —
  поэтому сборки идут через OpenDota, а не через Steam API.
- 14 героев без экранов загрузки (не выпадают в режиме `loadingscreen`).
- 4 героя без чистой русской реплики не выпадают в `hangman`.

---

## 7. Как проверять (без лишних токенов)

1. `npm test` — быстрые проверки данных/логики (в т.ч. prose без утечек, oddone, race).
2. `npm run test:e2e` — headless Chrome: нужен `npm run preview` на 4173; гоняет все 17
   режимов + русский ввод, ловит runtime-ошибки и битые картинки.
3. Точечные CDP-пробы (пересоздать в `$env:TEMP\opencode\`, если пропали):
   - `verify-newmodes.mjs` — dispatcher/itemText/oddHero/race/hangman/menu (раньше
     спотыкался на hangman: он читал ответ с портрета; теперь портрета нет — брать hero
     по совпадению текста реплики с `cleanSelfQuotes`).
   - `hangman-probe.mjs` — проверка реплики + победа спеллингом.
   - `probe-gallery.mjs` — скролл галереи.
   - `probe-skills-build.mjs` — скролл вкладки «Скиллы» + случайный порядок фактов сборки.
   В пробу подставлять `BASE=https://dota-guesser.pages.dev` для проверки прода.
4. После деплоя: подождать ~25 с, GET основного домена с `?cb=`, сверить хэш бандла.

---

## 8. ЗАДАЧА №1 (выполнена; при желании — добить остаток): залить новые сборки в «Герой по сборке»

> **Статус:** выполнено дважды. Пул вырос с 62 до **123 героев / 611 сборок**,
> задеплоено (`index-BKFT_VDh.js`). Не хватает 4 самых редких героев (Chen, Lycan,
> Lone Druid, Treant Protector). Ниже — как продолжить добор в следующий
> лимит-день.

**Цель:** расширить пул режима **`build` («Герой по сборке»)** — добить недостающих
героев, добрать матчей и пересобрать данные.

**Что сделать:**

1. Убедиться, что нет дневного лимита OpenDota. Проверка:
   ```powershell
   $env:NODE_OPTIONS="--dns-result-order=ipv4first"
   node -e "fetch('https://api.opendota.com/api/parsedMatches').then(r=>console.log(r.status)).catch(e=>console.log('ERR',e.message))"
   ```
   Если `429` / `daily api limit exceeded` — ждать сброса (сутки, UTC), не долбить.
   Если нет `OPEN_DOTA_KEY` в окружении — сбор идёт анонимно (~3000 матчей/сутки).
2. Запустить сбор (добирает новый срез истории + пересобирает из всего накопленного):
   ```powershell
   $env:NODE_OPTIONS="--dns-result-order=ipv4first"
   npm run fetch:builds
   ```
   Полезные флаги (см. `scripts/fetch-builds.mjs`):
   - `--matches=600` — сколько матчей тянуть за запуск (по умолчанию 400);
   - `--dry` — только отчёт, без записи;
   - `--rebuild` — не ходить в сеть, пересобрать из `.cache/build-pool.json`;
   - `--hero=axe` — пересобрать одного героя (для отладки).
   **Важно про бюджет:** теперь повторный запуск идёт вперёд, а не по кругу —
   уже оплаченные матчи лежат в `seen` внутри `.cache/build-pool.json` и
   пропускаются даром. Прогон сам останавливается, когда дневной лимит
   исчерпан (`429` + остаток 0). Пул чекпоинтится каждую страницу, поэтому
   длинный прогон безопасно резать на батчи (`--matches=1200` и т.п.), если
   боишься таймаута оболочки. Остаток на сутки видно в заголовке
   `x-rate-limit-remaining-day` (см. п.1).
3. Проверить результат:
   ```powershell
   node -e "const b=require('./src/data/hero-builds.json'); const e=Object.entries(b); console.log('heroes',e.length,'builds',e.reduce((n,[,v])=>n+v.builds.length,0));"
   npm test        # test-builds.mjs не должен упасть
   ```
   Убедиться: у каждого героя в файле >= 3 сборок (иначе в пул не попадёт), у сборок
   валидные `won/duration/playedAt/match`, предметы отсортированы по цене.
4. Пересобрать и задеплоить (данные попадают в бандл `hero-data-*.js`):
   ```powershell
   $env:NODE_OPTIONS="--dns-result-order=ipv4first"
   npm run cf:deploy
   ```
   Затем подождать ~25 с и проверить прод (хэш бандла + меню: у режима «Герой по сборке»
   тег показывает число сборок, сейчас 611, а не число героев).

**Важно:** не выдумывать сборки. Пул только из реальных проанализированных матчей
OpenDota (`/api/parsedMatches` + `/api/matches/{id}`). Explorer/SQL-зеркало не
использовать (там одни боты, `lobby_type=1`).

---

## 9. Файлы, к которым чаще всего возвращаться

```
package.json
README.md                                  # описание режимов/данных; обновлять при изменениях
src/stores/game.js                         # MODES, state, start/resolve/guess, плюрализаторы
src/stores/heroes.js                       # пулы и геттеры (withSelfQuotes, withBuilds, ...)
src/stores/catalog.js
src/lib/prose.js  src/lib/oddone.js  src/lib/intruder.js  src/lib/addressee.js
src/components/HeroGallery.vue             # «Все герои» + скролл
src/components/ClueHangman.vue             # виселица (реплика вместо портрета)
src/components/ClueBuild.vue               # «Герой по сборке»
src/views/PlayView.vue  src/views/MenuView.vue
src/router/index.js
scripts/fetch-builds.mjs                   # ЗАДАЧА №1
scripts/test-logic.mjs  scripts/test-catalog.mjs  scripts/test-aliases.mjs
scripts/test-builds.mjs  scripts/e2e-guess.mjs
```

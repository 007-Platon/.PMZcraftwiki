# Дизайн-система PMZ Craft Wiki (Bedrock Ore UI Dark)

Цей файл описує єдиний візуальний стандарт для всіх сторінок PMZ Craft Wiki (`index.html`, `empty.html`, Зачарування, Айсберг, Еволюція, Лор, `map/index.html` та будь-яких нових розділів).

Стиль спирається на інтерфейс **Minecraft Bedrock (Ore UI)** у темній темі зі смарагдовим акцентом `#137342` та знайомою структурою Minecraft Wiki. Усі спільні CSS-змінні, скролбари, тумблери та базові класи живуть у [`pmz_design.css`](pmz_design.css) — підключай його на кожній HTML-сторінці.

---

## 1. Базові принципи

- **Жодних заокруглень (`border-radius: 0`)** — усі кнопки, картки, поля вводу, вкладки, перемикачі, бейджі, модалки, блоки коду, скролбари й елементи діаграм мають гострі кути.
- **Чіткі 2px-рамки** — основні елементи обводяться темною рамкою `2px solid var(--pmz-border-dark)`.
- **Піксельна графіка** — іконки предметів, голови гравців, банери, скіни й спрайти рендеряться через `image-rendering: pixelated`.
- **Єдині токени замість випадкових hex-кодів** — завжди бери кольори з CSS-змінних `--pmz-*` із `pmz_design.css`.
- **Доступність і плавність** — кожен інтерактивний елемент має чіткий `:focus-visible` (`2px solid var(--pmz-green-focus)`) і поважає `prefers-reduced-motion: reduce`.

---

## 2. Палітра та CSS-токени (`pmz_design.css`)

### Поверхні (темна тема)
| Токен | Колір | Призначення |
|---|---|---|
| `--pmz-bg-canvas` | `#121315` | Глибокий фон полотна, графів, карти, лайтбоксу |
| `--pmz-bg-slot` | `#181a1e` | Втоплені поля вводу, слоти іконок, блоки коду |
| `--pmz-bg-panel` | `#222428` | Панелі інструментів, інфобокси, сайдбари, шапки модалок |
| `--pmz-bg-card` | `#282a2f` | Картки каталогів, модальні вікна |
| `--pmz-bg-card-hover` | `#30333a` | Стан наведення для карток та інтерактивних рядків |
| `--pmz-section-wiki` | `#4c4e522e` | Напівпрозора світліша панель `.mp-section` поверх середньо-сірого фону `#content` на Головній |
| `--pmz-slot-wiki` | `#ffffff10` | Напівпрозорий слот іконки `.mp-icon-img` на Головній |
| `--pmz-btn-bg` | `#48494a` | Базова темно-сіра 3D-кнопка й неактивна половинка перемикача |
| `--pmz-btn-bg-hover` | `#56585a` | Ховер для базової кнопки |

### Контури та розділювачі
| Токен | Колір | Призначення |
|---|---|---|
| `--pmz-border-dark` | `#16181c` | Зовнішня рамка `2px` для кнопок, карток, панелей, полів |
| `--pmz-border-subtle` | `#343840` | Внутрішні лінії, рамки чіпсів, бейджів і таблиць |
| `--pmz-border-mid` | `#454952` | Акцентна рамка при ховері на дрібних контролах |

### Текст і посилання
| Токен | Колір | Призначення |
|---|---|---|
| `--pmz-text-bright` | `#ffffff` | Заголовки, активні вкладки, текст на кнопках |
| `--pmz-text` | `#eef1f5` | Основний текст статей і карток |
| `--pmz-text-muted` | `#9da4b0` | Підписи, метадані, підказки, неактивні вкладки |
| `--pmz-link` | `#8bb3f8` | Посилання в тексті (ховер `--pmz-link-hover: #b7d1ff`) |

### Акцентні та статус-кольори
| Роль | Основний | Ховер | Нижня фаска | Верхній блік | Де використовується |
|---|---|---|---|---|---|
| **PMZ Emerald Green (Primary)** | `#137342` | `#178a4f` | `#0d4a2b` | `rgba(80, 220, 140, 0.5)` | Усі головні кнопки, активні перемикачі, тумблер ON, акценти |
| **Emerald Focus / Text** | `#2ecc71` / `#4ade80` | — | — | — | Обведення `:focus-visible`, активні рамки, акцентний текст і бейджі |
| **Discord / Edit Mode** | `#5865f2` / `#4752c4` | `#6773f5` | `#313a96` | `rgba(145, 156, 255, 0.42)` | Портал Discord, кнопки Discord, режим редагування Айсберга |
| **Bedrock Purple (Special)** | `#7345e5` | `#855af0` | `#4b29a3` | `rgba(176, 145, 255, 0.42)` | Спецакценти Зачарувань, скарби/рідкісні бейджі |
| **Danger / Spoiler** | `#9e2a2b` | `#b83233` | `#63191a` | `rgba(255, 135, 135, 0.36)` | Видалення, скидання, попередження `[!terakt]` |
| **Gold / Brand Accent** | `#f1c40f` / `#facc15` | — | — | — | Логотип-назва `ПМЗ МАПА`, титули, попередження, конфлікти |

---

## 3. Типографіка

- **`MinecraftSeven`** (`--pmz-font-body`):
  - **Усі кнопки, вкладки та подвійні перемикачі** (як у Minecraft Bedrock Ore UI і на Мапі) — чіткий, охайний, не перевантажує ширину панелей.
  - Текст статей, списки, таблиці, поля вводу, селекти, підписи, бейджі, чіпси, фільтри.
- **`MinecraftTen`** (`--pmz-font-display`):
  - Тільки для **головних назв, акцентів Головної та заголовків розділів**: вкладки порталів Головної (`Minecraft`, `Discord`), кнопка `Наш Discord`, бренд `ПМЗ МАПА` (золотий `#f1c40f`), заголовки блоків у бічній панелі (`Навігація`, `Розділи`), заголовки секцій каталогів.
  - `font-weight: normal`, легкий `letter-spacing: 0.4px`.
- **Перемикач шрифтів (`pmz_font_mode`)**:
  - Зберігається в `localStorage` під ключем `pmz_font_mode` (`'minecraft'` за замовчуванням або `'default'`).
  - Усі сторінки, включно з `map/index.html`, зчитують цей ключ при завантаженні та синхронно перемикають шрифти.

---

## 4. Готові шаблони компонентів у `pmz_design.css`

**Головне правило:** ніколи не пиши стилі кнопок, перемикачів, тумблерів або полів вводу з нуля на окремій сторінці. Усі 4 базові компоненти живуть як **єдині шаблони** в [`pmz_design.css`](pmz_design.css) — просто додай готовий клас в HTML і, якщо потрібно, підкрути розмір через CSS-змінні (`--btn-*` або `--seg-*`).

### 4.1. Шаблон 3D-кнопки (`.pmz-btn` — єдиний `hard-light` двигун із Головної)
```html
<button class="pmz-btn">Звичайна</button>
<button class="pmz-btn pmz-btn--primary">Головна дія (#137342)</button>
<button class="pmz-btn pmz-btn--sm">Компактна</button>
<button class="pmz-btn pmz-btn--discord">Discord</button>
<button class="pmz-btn pmz-btn--purple">Спецдія</button>
<button class="pmz-btn pmz-btn--danger">Видалити</button>
```
- Змінні розміру (перевизначай лише їх, не чіпай рамки й фаски): `--btn-py` (вертикальний відступ, `7px`), `--btn-px` (горизонтальний, `13px`), `--btn-lip` (товщина нижньої фаски, `4px`), `--btn-font` (`13px`), `--btn-gap` (`6px`).
- Усі існуючі класи кнопок по сайту (`.pmz-ench-btn`, `.pmz-ib-btn`, `.pmz-action-btn`, `.pmz-list-doc-btn`, `.pmz-sort-dir-btn`, `.pmz-lore-pager-btn`, `.pmz-gallery-expand-btn`, `.pmz-open-full-map-btn`, `.pmz-search-page-btn`, `.pmz-modal-ok`, `.pmz-lore-mentions-more-btn`, `.pmz-spoiler-open-btn`, `.tool-btn`, `.hud-btn`) автоматично наслідують цей самий шаблон у `pmz_design.css`.
- Шрифт — **`MinecraftSeven`** (окрім порталів `Minecraft` / `Discord` та кнопки `Наш Discord` на Головній, де `MinecraftTen`).

### 4.2. Шаблон тихої / допоміжної кнопки (`.pmz-ctrl-btn`)
Для неголовних робочих кнопок, які не мають перетягувати увагу (панель Еволюції, керування 3D-скіном, дрібні фільтри/копіювання):
```html
<button class="pmz-ctrl-btn">Допоміжна дія</button>
<button class="pmz-ctrl-btn is-active">Увімкнено</button>
```
- Плаский темний прямокутник (`#23262b`, рамка `1px solid #363a42`), без 3D-фаски; активний стан — стриманий темно-смарагдовий (`#1c3d2d`, текст `#6ee7a8`, рамка `#267a50`).

### 4.3. Шаблон подвійного / сегментованого перемикача (`.pmz-seg` + `.pmz-seg-btn`)
```html
<div class="pmz-seg">
  <button class="pmz-seg-btn is-active">Варіант 1</button>
  <button class="pmz-seg-btn">Варіант 2</button>
</div>
```
- Змінні розміру: `--seg-py` (`6px`), `--seg-px` (`11px`), `--seg-lip` (`4px`), `--seg-font` (`12px`), `--seg-gap` (`6px`).
- Неактивна кнопка — піднята темно-сіра 3D-плитка (`#48494a`) із `hard-light` фаскою; активна — вдавлюється вниз (`margin-top: 3px`), заливається смарагдовим `#137342` (або `#4752c4` для режиму редагування Айсберга) і має білу риску `2px` впритул до нижнього краю (`bottom: 0`).
- Усі існуючі перемикачі (`.pmz-mode-pills` / `.pmz-pill-btn`, `.pmz-ench-segmented` / `.pmz-ench-seg-btn`, `.pmz-ib-mode-switch` / `.pmz-ib-mode-btn`, `.pmz-ib-zoom-group` / `.pmz-ib-zoom-btn`, `.pmz-map-hud-modes` / `.pmz-map-hud-pill`, `.pmz-lore-month-btn`, `.mode-switcher` / `.mode-btn`, `.pmz-lore-year-pill`) уже прив'язані до цього єдиного шаблону в `pmz_design.css`.

### 4.4. Шаблон вкладок бічних панелей і розділів (`.pmz-panel-tabs` + `.pmz-panel-tab-btn`)
```html
<div class="pmz-panel-tabs">
  <button class="pmz-panel-tab-btn is-active">Вкладка 1</button>
  <button class="pmz-panel-tab-btn">Вкладка 2</button>
</div>
```
- Використовує той самий `hard-light` 3D-двигун фаски, що й усі кнопки, плюс втиснутий темний фон `#222428` та білу смужку `2px` на `bottom: 0` для активної вкладки. Обслуговує вкладки інспектора Мапи (`.panel-tabs`), сайдбар Айсберга (`.pmz-ib-tabs`) і вкладки розділів.

### 4.5. Шаблон тумблера вкл/викл (`.pmz-mc-switch-*`)
```html
<label class="pmz-mc-switch-label is-compact">
  <span class="pmz-mc-switch-text">Підпис</span>
  <input type="checkbox" class="pmz-mc-switch-input" role="switch" checked>
  <span class="pmz-mc-switch-track" aria-hidden="true">
    <span class="pmz-mc-switch-icon-on"></span>
    <span class="pmz-mc-switch-icon-off"><svg width="8" height="8" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1b1c1d" d="M1 0h5v1H1zM1 6h5v1H1zM0 1h1v5H0zM6 1h1v5H6z"/></svg></span>
    <span class="pmz-mc-switch-thumb"></span>
  </span>
</label>
```
- Єдиний шаблон у `pmz_design.css`: OFF — сірий `#8c8d8f` із `O`, ON — смарагдовий `#137342` із `I`, об'ємний квадратний бігунок `#d0d1d4`. Модифікатор `.is-compact` зменшує розмір для шапки й тулбарів.

### 4.6. Шаблон полів вводу та селектів (`.pmz-input`, `.pmz-select`)
- Просто додавай клас `.pmz-input` (втоплений темний слот `#181a1e`, рамка `2px`, смарагдовий фокус `#2ecc71`) або `.pmz-select` (темна 3D-поверхня `#222428`), і вказуй на сторінці лише `width` / `padding` / `font-size`.
- Існуючі класи (`.player-filter-input`, `.pmz-search-page-input`, `.pmz-ench-input`, `.pmz-ib-input`, `.pmz-lore-entity-select`, `.pmz-ib-select`, `.form-input`, `.form-select`) уже прив'язані до цього шаблону в `pmz_design.css`.
- **Скролбари**: прямокутні піксельні скролбари Bedrock задані глобально в `pmz_design.css`.

### 4.7. Шаблон згортального блоку / акордеона (`.pmz-collapse`)
Працює так само, як згортальні меню на Minecraft Wiki: плавне розкриття/згортання за `200ms` (`grid-template-rows: 1fr ↔ 0fr`), плавний поворот стрілки `-90° ↔ 0°`, втиснутий темний заголовок у відкритому стані й піднята 3D-кнопка у згорнутому. Автоматично підключається через `wiki_common.js` (а для динамічного контенту викликай `window.PMZCollapse.init(container)`):
```html
<!-- Додай унікальне значення в data-pmz-collapse="ключ", якщо стан треба зберігати в localStorage -->
<div class="pmz-collapse" data-pmz-collapse="my_section">
  <button type="button" class="pmz-collapse-head" aria-expanded="true">
    <span>Назва блоку</span>
  </button>
  <div class="pmz-collapse-body">
    <div class="pmz-collapse-inner">
      Вміст блоку...
    </div>
  </div>
</div>
```
- Цей же шаблон автоматично обслуговує бічне меню `#p-useful-pages` (`▼ РОЗДІЛИ`) і будь-який портал із класом `.pmz-collapsible`.

### 4.8. Картки та панелі
- **На Головній (`.mp-section` поверх `#content`)**: зберігається оригінальна напівпрозора заливка `#4c4e522e` (рамка `2px solid #202125`) та слоти `.mp-icon-img` із `#ffffff10`, щоб блоки не виглядали «темними ямами» на середньо-сірому фоні вікі.
- **Картки каталогів** (Гравці, Локації, Лор, Зачарування, Пошук): фон `var(--pmz-bg-card)`, рамка `2px solid var(--pmz-border-dark)`, внутрішній скос, при `:hover` — підйом `translateY(-2px)`, фон `var(--pmz-bg-card-hover)` і підсвітка рамки смарагдовим `#2ecc71` (або акцентом локації/лору).

### 4.9. Шаблон модального вікна (`.pmz-dialog`) та кнопки закриття (`.pmz-close-btn`)
```html
<dialog class="pmz-dialog">
  <div class="pmz-dialog-head">
    <h3 class="pmz-dialog-title">Заголовок</h3>
    <button type="button" class="pmz-close-btn" aria-label="Закрити">&times;</button>
  </div>
  <div class="pmz-dialog-body">...</div>
  <div class="pmz-dialog-foot">
    <button type="button" class="pmz-btn pmz-btn--primary">OK</button>
  </div>
</dialog>
```
- **Кнопка закриття (`.pmz-close-btn`)**: квадрат `30×30` (змінна `--close-size`), темний слот `#181a1e`, рамка `1px solid #343840`, **червоний ховер** (`#9e2a2b`, рамка `#ef4444`, білий `×`). Прив'язана до `.pmz-modal-close`, `.pmz-dlg-close`, `.panel-close-btn`, `.pmz-evo-drawer-close`.
- **Модальне вікно (`.pmz-dialog`)**: фон `var(--pmz-bg-card)`, рамка `2px solid var(--pmz-border-dark)`, шапка й футер `var(--pmz-bg-panel)`, затемнений бекдроп із легким `blur(2px)`. Прив'язана до `dialog.pmz-modal`, `dialog.pmz-ench-dialog` і `.modal-box` на Мапі.
- Зберігаємо тематичні елементи: рамку мапи (`images/icons/map-frame.png`) для скриншотів і лайтбоксу, подвійні плитки `.mp-icon`, піксельні голови гравців, 3D-переглядач скінів і золотий бренд `ПМЗ МАПА` (`#f1c40f`).

### 4.10. Шаблон плашок титулів та ролей Discord (`.pmz-title-plate`)
```html
<span class="pmz-title-plate" style="--plate-bg:#d6bf2e;">
  <span class="pmz-title-plate-text">Emperor (лат. Imperator)</span>
</span>
```
- **Стиль**: прямокутна піксельна плашка у стилі серверів Minecraft Bedrock (`border-radius: 0`, зовнішня рамка `2px solid #16181c`, двохтонова заливка, світлий верхній блік + темна `3px` нижня 3D-ступінька, білий текст `MinecraftSeven` із чіткою тінню). Для дуже світлих фонів автоматично додається `.is-light-bg` із темним текстом, для дуже темних — `.is-dark-bg`.
- **Модифікатори розміру**: `.pmz-title-plate--sm` (для футера картки гравця та дерева локацій) і `.pmz-title-plate--hero` (головний титул під іменем у профілі гравця). Розміри налаштовуються через `--plate-py`, `--plate-px`, `--plate-font`, `--plate-bg`.
- **Кольори титулів із локацій**: за замовчуванням беруть колір локації на мапі (`fillColor`), але перевизначаються в Obsidian через `title_color: "#hex"` у локації або суфікс `| #hex` прямо в назві титулу (`Назва титулу | #e67e22`).
- **Ролі Discord**: задаються в YAML гравця полем `discord_roles:` (списком або через кому); колір підтягується автоматично зі словника ролей PMZ Discord або задається вручну через `Назва ролі | #hex`.

---

## 5. Чеклист перед додаванням нових стилів

1. Чи підключено `pmz_design.css` і чи використано змінні `--pmz-*` зі смарагдовим `#137342`?
2. Чи немає ніде `border-radius` більше `0`?
3. Чи використовують кнопки й вкладки `MinecraftSeven`, а `MinecraftTen` — лише для головних заголовків/бренду?
4. Чи оформлено перемикачі режимів у стилі Bedrock Dual Toggle (неактивна виступає вище, активна втоплена зеленою з білою рискою знизу)?
5. Чи не дублюються тумблери `.pmz-mc-switch-*` або мобільна шторка?
6. Якщо додано новий CSS/JS-файл — чи додано його в `$versionedAssets` у `sync_pages.ps1`?
7. Чи перевірено сторінку в обох режимах шрифтів (`Minecraft` та `Звичайний`) і на мобільній ширині (`<= 820px`)?

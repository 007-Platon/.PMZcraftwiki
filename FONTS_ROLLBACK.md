# Нотатка про шрифти PMZ Craft Wiki (як повернутися до попереднього шрифту)

## Що було до змін (попередній шрифт)
- Весь інтерфейс використовував стандартні системні шрифти теми MediaWiki Vector (`style.css` залишився **повністю без змін**):
  - Основний текст, меню та кнопки: системний `sans-serif` (Arial / Segoe UI).
  - Головний заголовок сторінки (`#firstHeading`): `'Linux Libertine', 'Georgia', 'Times', serif`.
- На сторінці `empty.html` локально використовувалися `MinecraftSeven` / `MinecraftFive` лише всередині блоку переглядача скінів, а решта інтерфейсу була на системному `sans-serif`.

## Що змінено зараз
- Створено окремий файл стилів **`minecraft_fonts.css`**:
  - **Кнопки та вкладки** → `MinecraftTen` (`MinecraftTen.ttf`).
  - **Простий текст та решта інтерфейсу** → `MinecraftSeven` (`MinecraftSeven.ttf`).
- Файл підключено одним рядком у `<head>` у двох файлах:
  1. `index.html`:
     ```html
     <link rel="stylesheet" href="minecraft_fonts.css" id="pmz-minecraft-fonts">
     ```
  2. `empty.html`:
     ```html
     <link rel="stylesheet" href="minecraft_fonts.css" id="pmz-minecraft-fonts">
     ```

## Як швидко повернутися до попереднього шрифту
1. **Через чат:** просто напишіть *"верни попередні шрифти"* (посилаючись на `FONTS_ROLLBACK.md`), і зміни будуть миттєво скасовані.
2. **Вручну (за 5 секунд):** видаліть або закоментуйте рядок `<link rel="stylesheet" href="minecraft_fonts.css" id="pmz-minecraft-fonts">` у файлах `index.html` та `empty.html` (або видаліть `minecraft_fonts.css`). Усі стандартні шрифти з `style.css` автоматично повернуться.

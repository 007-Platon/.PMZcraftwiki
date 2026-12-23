/**
 * PMZ Craft Wiki — Minecraft Enchantments & Items Database
 * Includes Java (uk_ua) and Bedrock (uk_ua) translations, compatibility,
 * mutual exclusion rules, xali's Enchanted Books icons (+ vanilla fallback for Lunge),
 * and corrected Mace & Spear enchantment sets.
 */
(function (global) {
  'use strict';

  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

  var ENCHANTMENTS = [
    // ==================== UNIVERSAL / CURSES ====================
    {
      id: 'mending',
      javaUk: 'Лагодження',
      bedrockUk: 'Ремонт',
      en: 'Mending',
      maxLevel: 1,
      icon: 'images/enchantments/books/mending.png',
      category: 'universal',
      accent: '#f59e0b',
      treasure: true,
      tradable: true,
      source: 'Жителі-бібліотекарі, риболовля, скрині в структурах',
      desc: 'Відновлює міцність предмета за рахунок підібраних сфер досвіду.',
      conflicts: ['infinity'],
      items: [
        'helmet', 'chestplate', 'leggings', 'boots', 'elytra', 'shield',
        'pickaxe', 'shovel', 'hoe', 'axe', 'shears', 'flint_and_steel', 'brush',
        'carrot_on_a_stick', 'warped_fungus_on_a_stick',
        'sword', 'spear', 'mace', 'bow', 'crossbow', 'trident', 'fishing_rod'
      ]
    },
    {
      id: 'unbreaking',
      javaUk: 'Незламність',
      bedrockUk: 'Незламність',
      en: 'Unbreaking',
      maxLevel: 3,
      icon: 'images/enchantments/books/unbreaking.png',
      category: 'universal',
      accent: '#38bdf8',
      tradable: true,
      source: 'Стіл зачарувань, жителі, скрині',
      desc: 'Дає шанс не витрачати міцність предмета при використанні.',
      conflicts: [],
      items: [
        'helmet', 'chestplate', 'leggings', 'boots', 'elytra', 'shield',
        'pickaxe', 'shovel', 'hoe', 'axe', 'shears', 'flint_and_steel', 'brush',
        'carrot_on_a_stick', 'warped_fungus_on_a_stick',
        'sword', 'spear', 'mace', 'bow', 'crossbow', 'trident', 'fishing_rod'
      ]
    },
    {
      id: 'binding_curse',
      javaUk: "Прокляття прив'язування",
      bedrockUk: "Прокляття зв'язування",
      en: 'Curse of Binding',
      maxLevel: 1,
      icon: 'images/enchantments/books/binding_curse.png',
      category: 'curse',
      accent: '#ef4444',
      curse: true,
      treasure: true,
      tradable: true,
      source: 'Жителі, риболовля, скрині в структурах',
      desc: 'Надягнений предмет неможливо зняти до смерті або його поломки.',
      conflicts: [],
      items: ['helmet', 'chestplate', 'leggings', 'boots', 'elytra', 'carved_pumpkin']
    },
    {
      id: 'vanishing_curse',
      javaUk: 'Прокляття зникнення',
      bedrockUk: 'Прокляття щезнення',
      en: 'Curse of Vanishing',
      maxLevel: 1,
      icon: 'images/enchantments/books/vanishing_curse.png',
      category: 'curse',
      accent: '#ef4444',
      curse: true,
      treasure: true,
      tradable: true,
      source: 'Жителі, риболовля, скрині в структурах',
      desc: 'Предмет зникає після смерті гравця замість того, щоб випасти.',
      conflicts: [],
      items: [
        'helmet', 'chestplate', 'leggings', 'boots', 'elytra', 'shield',
        'pickaxe', 'shovel', 'hoe', 'axe', 'shears', 'flint_and_steel', 'brush',
        'carrot_on_a_stick', 'warped_fungus_on_a_stick', 'compass', 'carved_pumpkin',
        'sword', 'spear', 'mace', 'bow', 'crossbow', 'trident', 'fishing_rod'
      ]
    },

    // ==================== ARMOR ====================
    {
      id: 'protection',
      javaUk: 'Захист',
      bedrockUk: 'Захист',
      en: 'Protection',
      maxLevel: 4,
      icon: 'images/enchantments/books/protection.png',
      category: 'armor',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Зменшує більшість видів отримуваної шкоди (+4% за рівень на кожній частині броні).',
      conflicts: ['projectile_protection', 'blast_protection', 'fire_protection'],
      conflictGroup: 'protection',
      items: ['helmet', 'chestplate', 'leggings', 'boots']
    },
    {
      id: 'projectile_protection',
      javaUk: 'Захист від снарядів',
      bedrockUk: 'Захист від снарядів',
      en: 'Projectile Protection',
      maxLevel: 4,
      icon: 'images/enchantments/books/projectile_protection.png',
      category: 'armor',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Зменшує шкоду від стріл, тризубів, вогняних куль та інших снарядів.',
      conflicts: ['protection', 'blast_protection', 'fire_protection'],
      conflictGroup: 'protection',
      items: ['helmet', 'chestplate', 'leggings', 'boots']
    },
    {
      id: 'blast_protection',
      javaUk: 'Захист від вибухів',
      bedrockUk: 'Захист від вибуху',
      en: 'Blast Protection',
      maxLevel: 4,
      icon: 'images/enchantments/books/blast_protection.png',
      category: 'armor',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Зменшує шкоду та відкидання від вибухів (кріпери, ТНТ, кристали).',
      conflicts: ['protection', 'projectile_protection', 'fire_protection'],
      conflictGroup: 'protection',
      items: ['helmet', 'chestplate', 'leggings', 'boots']
    },
    {
      id: 'fire_protection',
      javaUk: 'Захист від вогню',
      bedrockUk: 'Вогнестійкість',
      en: 'Fire Protection',
      maxLevel: 4,
      icon: 'images/enchantments/books/fire_protection.png',
      category: 'armor',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Зменшує шкоду від вогню та лави й скорочує час горіння.',
      conflicts: ['protection', 'projectile_protection', 'blast_protection'],
      conflictGroup: 'protection',
      items: ['helmet', 'chestplate', 'leggings', 'boots']
    },
    {
      id: 'thorns',
      javaUk: 'Шипи',
      bedrockUk: 'Шипи',
      en: 'Thorns',
      maxLevel: 3,
      icon: 'images/enchantments/books/thorns.png',
      category: 'armor',
      accent: '#a78bfa',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Завдає шкоди нападнику при ударі, але швидше витрачає міцність броні.',
      conflicts: [],
      items: ['helmet', 'chestplate', 'leggings', 'boots']
    },
    {
      id: 'respiration',
      javaUk: 'Дихання',
      bedrockUk: 'Дихання під водою',
      en: 'Respiration',
      maxLevel: 3,
      icon: 'images/enchantments/books/respiration.png',
      category: 'armor',
      accent: '#60a5fa',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Подовжує час перебування під водою (+15 сек за рівень) і сповільнює удушення.',
      conflicts: [],
      items: ['helmet']
    },
    {
      id: 'aqua_affinity',
      javaUk: 'Рідність води',
      bedrockUk: 'Підводник',
      en: 'Aqua Affinity',
      maxLevel: 1,
      icon: 'images/enchantments/books/aqua_affinity.png',
      category: 'armor',
      accent: '#60a5fa',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Прибирає штраф швидкості копання блоків під водою.',
      conflicts: [],
      items: ['helmet']
    },
    {
      id: 'swift_sneak',
      javaUk: 'Біг крадькома',
      bedrockUk: 'Швидке прокрадання',
      en: 'Swift Sneak',
      maxLevel: 3,
      icon: 'images/enchantments/books/swift_sneak.png',
      category: 'armor',
      accent: '#2dd4bf',
      treasure: true,
      tradable: false,
      source: 'Тільки скрині у Стародавніх містах (не продається у жителів)',
      desc: 'Збільшує швидкість пересування навприсядки (до 75% від звичайної ходьби).',
      conflicts: [],
      items: ['leggings']
    },
    {
      id: 'soul_speed',
      javaUk: 'Швидкість душ',
      bedrockUk: 'Швидкість душ',
      en: 'Soul Speed',
      maxLevel: 3,
      icon: 'images/enchantments/books/soul_speed.png',
      category: 'armor',
      accent: '#38bdf8',
      treasure: true,
      tradable: false,
      source: 'Тільки бастіони та бартер із піґлінами (не продається у жителів)',
      desc: 'Прискорює рух по піску душ і ґрунту душ, трохи витрачаючи міцність чобіт.',
      conflicts: [],
      items: ['boots']
    },
    {
      id: 'frost_walker',
      javaUk: 'Льодохід',
      bedrockUk: 'Ходіння на морозі',
      en: 'Frost Walker',
      maxLevel: 2,
      icon: 'images/enchantments/books/frost_walker.png',
      category: 'armor',
      accent: '#38bdf8',
      treasure: true,
      tradable: true,
      source: 'Жителі, риболовля, скрині',
      desc: 'Заморожує воду під ногами в танучий лід і прибирає шкоду від магмових блоків.',
      conflicts: ['depth_strider'],
      conflictGroup: 'boots_water',
      items: ['boots']
    },
    {
      id: 'depth_strider',
      javaUk: 'Глибинний бігун',
      bedrockUk: 'Підкорювач глибин',
      en: 'Depth Strider',
      maxLevel: 3,
      icon: 'images/enchantments/books/depth_strider.png',
      category: 'armor',
      accent: '#38bdf8',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Прискорює рух під водою (на III рівні — як на суші).',
      conflicts: ['frost_walker'],
      conflictGroup: 'boots_water',
      items: ['boots']
    },
    {
      id: 'feather_falling',
      javaUk: 'Невагомість',
      bedrockUk: "М'яке приземлення",
      en: 'Feather Falling',
      maxLevel: 4,
      icon: 'images/enchantments/books/feather_falling.png',
      category: 'armor',
      accent: '#e2e8f0',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Сильно зменшує шкоду від падіння та телепортації перлами Енду.',
      conflicts: [],
      items: ['boots']
    },

    // ==================== TOOLS ====================
    {
      id: 'efficiency',
      javaUk: 'Ефективність',
      bedrockUk: 'Ефективність',
      en: 'Efficiency',
      maxLevel: 5,
      icon: 'images/enchantments/books/efficiency.png',
      category: 'tools',
      accent: '#a3e635',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Прискорює добування блоків відповідним інструментом (на ножицях — ковадлом).',
      conflicts: [],
      items: ['pickaxe', 'shovel', 'hoe', 'axe', 'shears']
    },
    {
      id: 'fortune',
      javaUk: 'Удача',
      bedrockUk: 'Везіння',
      en: 'Fortune',
      maxLevel: 3,
      icon: 'images/enchantments/books/fortune.png',
      category: 'tools',
      accent: '#c084fc',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Збільшує кількість ресурсів із руд, врожаю, гравію та листя.',
      conflicts: ['silk_touch'],
      conflictGroup: 'mining_drop',
      items: ['pickaxe', 'shovel', 'hoe', 'axe']
    },
    {
      id: 'silk_touch',
      javaUk: 'Шовковий дотик',
      bedrockUk: 'Ніжний дотик',
      en: 'Silk Touch',
      maxLevel: 1,
      icon: 'images/enchantments/books/silk_touch.png',
      category: 'tools',
      accent: '#c084fc',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Дозволяє добувати крихкі блоки та руди в первинному вигляді.',
      conflicts: ['fortune'],
      conflictGroup: 'mining_drop',
      items: ['pickaxe', 'shovel', 'hoe', 'axe']
    },

    // ==================== MELEE WEAPONS ====================
    {
      id: 'sharpness',
      javaUk: 'Гострота',
      bedrockUk: 'Гострота',
      en: 'Sharpness',
      maxLevel: 5,
      icon: 'images/enchantments/books/sharpness.png',
      category: 'melee',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Збільшує шкоду по всіх мобах і гравцях. Не накладається на булаву.',
      conflicts: ['smite', 'bane_of_arthropods'],
      conflictGroup: 'melee_damage',
      items: ['sword', 'axe', 'spear']
    },
    {
      id: 'smite',
      javaUk: 'Небесна кара',
      bedrockUk: 'Святість',
      en: 'Smite',
      maxLevel: 5,
      icon: 'images/enchantments/books/smite.png',
      category: 'melee',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Додає +2.5 шкоди за рівень по нежиті (зомбі, скелети, візер, фантоми).',
      conflicts: ['sharpness', 'bane_of_arthropods', 'density', 'breach'],
      conflictGroup: 'melee_damage',
      items: ['sword', 'axe', 'spear', 'mace']
    },
    {
      id: 'bane_of_arthropods',
      javaUk: 'Загибель членистоногих',
      bedrockUk: 'Смерть членистоногих',
      en: 'Bane of Arthropods',
      maxLevel: 5,
      icon: 'images/enchantments/books/bane_of_arthropods.png',
      category: 'melee',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Додає +2.5 шкоди за рівень по павуках, лусочницях, бджолах та ендермітах і сповільнює їх.',
      conflicts: ['sharpness', 'smite', 'density', 'breach'],
      conflictGroup: 'melee_damage',
      items: ['sword', 'axe', 'spear', 'mace']
    },
    {
      id: 'looting',
      javaUk: 'Грабунок',
      bedrockUk: 'Мародерство',
      en: 'Looting',
      maxLevel: 3,
      icon: 'images/enchantments/books/looting.png',
      category: 'melee',
      accent: '#fb923c',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Збільшує кількість дропу та шанс рідкісних предметів із мобів.',
      conflicts: [],
      items: ['sword', 'spear']
    },
    {
      id: 'sweeping_edge',
      javaUk: 'Нищівне лезо',
      bedrockUk: 'Нищівне лезо',
      en: 'Sweeping Edge',
      maxLevel: 3,
      icon: 'images/enchantments/books/sweeping_edge.png',
      category: 'melee',
      accent: '#c084fc',
      javaOnly: true,
      tradable: true,
      source: 'Стіл зачарувань, жителі (тільки Java Edition)',
      desc: 'Збільшує шкоду від розмашистого удару мечем по сусідніх мобах.',
      conflicts: [],
      items: ['sword']
    },
    {
      id: 'fire_aspect',
      javaUk: 'Сила вогню',
      bedrockUk: 'Сила вогню',
      en: 'Fire Aspect',
      maxLevel: 2,
      icon: 'images/enchantments/books/fire_aspect.png',
      category: 'melee',
      accent: '#fb923c',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Підпалює ціль (4 сек на I рівні, 8 сек на II). Працює на мечі, списі та булаві.',
      conflicts: [],
      items: ['sword', 'spear', 'mace']
    },
    {
      id: 'knockback',
      javaUk: 'Відкидання',
      bedrockUk: 'Відкидання',
      en: 'Knockback',
      maxLevel: 2,
      icon: 'images/enchantments/books/knockback.png',
      category: 'melee',
      accent: '#f472b6',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Сильніше відштовхує ціль назад при ударі.',
      conflicts: [],
      items: ['sword', 'spear']
    },
    {
      id: 'lunge',
      javaUk: 'Випад',
      bedrockUk: 'Випад',
      en: 'Lunge',
      maxLevel: 3,
      icon: 'images/enchantments/books/lunge.png',
      usesVanillaBook: true,
      isNew: true,
      category: 'melee',
      accent: '#2dd4bf',
      tradable: true,
      source: 'Стіл зачарувань, жителі, скрині (ексклюзив для Списа)',
      desc: 'Ривок уперед під час колючої атаки списом (витрачає ситість; далі летить у стрибку).',
      conflicts: [],
      items: ['spear']
    },

    // ==================== MACE ====================
    {
      id: 'density',
      javaUk: 'Щільність',
      bedrockUk: 'Щільність',
      en: 'Density',
      maxLevel: 5,
      icon: 'images/enchantments/books/density.png',
      category: 'mace',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Додає +0.5 шкоди за кожен блок падіння на кожному рівні при ударі булавою.',
      conflicts: ['breach', 'smite', 'bane_of_arthropods'],
      conflictGroup: 'melee_damage',
      items: ['mace']
    },
    {
      id: 'breach',
      javaUk: 'Пробивання',
      bedrockUk: 'Прорив',
      en: 'Breach',
      maxLevel: 4,
      icon: 'images/enchantments/books/breach.png',
      category: 'mace',
      accent: '#facc15',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Зменшує ефективність броні цілі на 15% за рівень (до 60% на IV рівні).',
      conflicts: ['density', 'smite', 'bane_of_arthropods'],
      conflictGroup: 'melee_damage',
      items: ['mace']
    },
    {
      id: 'wind_burst',
      javaUk: 'Порив вітру',
      bedrockUk: 'Порив вітру',
      en: 'Wind Burst',
      maxLevel: 3,
      icon: 'images/enchantments/books/wind_burst.png',
      category: 'mace',
      accent: '#cbd5e1',
      treasure: true,
      tradable: false,
      source: 'Тільки Зловісні сховища у Палатах випробувань (не продається у жителів)',
      desc: 'Підкидає гравця вгору після успішного удару булавою в падінні для серії атак.',
      conflicts: [],
      items: ['mace']
    },

    // ==================== FISHING ====================
    {
      id: 'luck_of_the_sea',
      javaUk: 'Морське везіння',
      bedrockUk: 'Рибалка-щасливчик',
      en: 'Luck of the Sea',
      maxLevel: 3,
      icon: 'images/enchantments/books/luck_of_the_sea.png',
      category: 'fishing',
      accent: '#38bdf8',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Підвищує шанс виловити скарби та зменшує шанс сміття.',
      conflicts: [],
      items: ['fishing_rod']
    },
    {
      id: 'lure',
      javaUk: 'Приманка',
      bedrockUk: 'Наживка',
      en: 'Lure',
      maxLevel: 3,
      icon: 'images/enchantments/books/lure.png',
      category: 'fishing',
      accent: '#38bdf8',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Скорочує час очікування клювання на 5 секунд за кожен рівень.',
      conflicts: [],
      items: ['fishing_rod']
    },

    // ==================== TRIDENT ====================
    {
      id: 'channeling',
      javaUk: 'Блискавиця',
      bedrockUk: 'Заземлення',
      en: 'Channeling',
      maxLevel: 1,
      icon: 'images/enchantments/books/channeling.png',
      category: 'ranged',
      accent: '#4ade80',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Викликає удар блискавки при влучанні кинутим тризубом під час грози.',
      conflicts: ['riptide'],
      conflictGroup: 'trident_mode',
      items: ['trident']
    },
    {
      id: 'loyalty',
      javaUk: 'Вірність',
      bedrockUk: 'Вірність',
      en: 'Loyalty',
      maxLevel: 3,
      icon: 'images/enchantments/books/loyalty.png',
      category: 'ranged',
      accent: '#4ade80',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Повертає кинутий тризуб до рук власника (сумісна з Блискавицею).',
      conflicts: ['riptide'],
      conflictGroup: 'trident_mode',
      items: ['trident']
    },
    {
      id: 'riptide',
      javaUk: 'Тягун',
      bedrockUk: 'Хвиля',
      en: 'Riptide',
      maxLevel: 3,
      icon: 'images/enchantments/books/riptide.png',
      category: 'ranged',
      accent: '#4ade80',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Запускає самого гравця вперед у воді або під дощем замість кидка тризуба.',
      conflicts: ['loyalty', 'channeling'],
      conflictGroup: 'trident_mode',
      items: ['trident']
    },
    {
      id: 'impaling',
      javaUk: 'Протикання',
      bedrockUk: 'Скалічення',
      en: 'Impaling',
      maxLevel: 5,
      icon: 'images/enchantments/books/impaling.png',
      category: 'ranged',
      accent: '#34d399',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Збільшує шкоду по водних мобах (у Bedrock також по будь-яких мобах у воді чи під дощем).',
      conflicts: [],
      items: ['trident']
    },

    // ==================== BOW ====================
    {
      id: 'power',
      javaUk: 'Сила',
      bedrockUk: 'Сила',
      en: 'Power',
      maxLevel: 5,
      icon: 'images/enchantments/books/power.png',
      category: 'ranged',
      accent: '#f472b6',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Збільшує шкоду від стріл, випущених із лука.',
      conflicts: [],
      items: ['bow']
    },
    {
      id: 'punch',
      javaUk: 'Поштовх',
      bedrockUk: 'Відкидання',
      en: 'Punch',
      maxLevel: 2,
      icon: 'images/enchantments/books/punch.png',
      category: 'ranged',
      accent: '#fb923c',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Збільшує відкидання від влучання стрілою.',
      conflicts: [],
      items: ['bow']
    },
    {
      id: 'flame',
      javaUk: "Полум'я",
      bedrockUk: "Полум'я",
      en: 'Flame',
      maxLevel: 1,
      icon: 'images/enchantments/books/flame.png',
      category: 'ranged',
      accent: '#fb923c',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Випускає палаючі стріли, що підпалюють ціль і ТНТ.',
      conflicts: [],
      items: ['bow']
    },
    {
      id: 'infinity',
      javaUk: 'Нескінченність',
      bedrockUk: 'Нескінченність',
      en: 'Infinity',
      maxLevel: 1,
      icon: 'images/enchantments/books/infinity.png',
      category: 'ranged',
      accent: '#f59e0b',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Звичайні стріли не витрачаються, якщо в інвентарі є хоча б одна.',
      conflicts: ['mending'],
      conflictGroup: 'bow_sustain',
      items: ['bow']
    },

    // ==================== CROSSBOW ====================
    {
      id: 'piercing',
      javaUk: 'Пронизування',
      bedrockUk: 'Бронебійність',
      en: 'Piercing',
      maxLevel: 4,
      icon: 'images/enchantments/books/piercing.png',
      category: 'ranged',
      accent: '#a3e635',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Стріли пробивають щити та кількох мобів наскрізь (і їх можна підібрати назад).',
      conflicts: ['multishot'],
      conflictGroup: 'crossbow_shot',
      items: ['crossbow']
    },
    {
      id: 'quick_charge',
      javaUk: 'Швидке заряджання',
      bedrockUk: 'Швидке перезарядження',
      en: 'Quick Charge',
      maxLevel: 3,
      icon: 'images/enchantments/books/quick_charge.png',
      category: 'ranged',
      accent: '#a3e635',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Скорочує час натягування арбалета на 0.25 сек за рівень.',
      conflicts: [],
      items: ['crossbow']
    },
    {
      id: 'multishot',
      javaUk: 'Мультипостріл',
      bedrockUk: 'Залп',
      en: 'Multishot',
      maxLevel: 1,
      icon: 'images/enchantments/books/multishot.png',
      category: 'ranged',
      accent: '#a3e635',
      tradable: true,
      source: 'Стіл зачарувань, жителі',
      desc: 'Випускає 3 стріли або ракети віялом, витрачаючи лише 1 боєприпас.',
      conflicts: ['piercing'],
      conflictGroup: 'crossbow_shot',
      items: ['crossbow']
    }
  ];

  var ITEMS = [
    // Armor
    {
      id: 'helmet',
      nameUk: 'Шолом',
      subNote: 'та Панцир черепахи',
      en: 'Helmet',
      category: 'armor',
      icon: 'images/enchantments/items/helmet.png',
      accent: '#6366f1'
    },
    {
      id: 'chestplate',
      nameUk: 'Нагрудник',
      en: 'Chestplate',
      category: 'armor',
      icon: 'images/enchantments/items/chestplate.png',
      accent: '#6366f1'
    },
    {
      id: 'leggings',
      nameUk: 'Наголінники',
      en: 'Leggings',
      category: 'armor',
      icon: 'images/enchantments/items/leggings.png',
      accent: '#6366f1'
    },
    {
      id: 'boots',
      nameUk: 'Чоботи',
      en: 'Boots',
      category: 'armor',
      icon: 'images/enchantments/items/boots.png',
      accent: '#6366f1'
    },
    // Melee
    {
      id: 'sword',
      nameUk: 'Меч',
      en: 'Sword',
      category: 'melee',
      icon: 'images/enchantments/items/sword.png',
      accent: '#ec4899'
    },
    {
      id: 'spear',
      nameUk: 'Спис',
      subNote: 'Нове',
      en: 'Spear',
      category: 'melee',
      icon: 'images/enchantments/items/spear.png',
      accent: '#14b8a6',
      isNew: true
    },
    {
      id: 'axe',
      nameUk: 'Сокира',
      en: 'Axe',
      category: 'melee',
      icon: 'images/enchantments/items/axe.png',
      accent: '#eab308'
    },
    {
      id: 'mace',
      nameUk: 'Булава',
      en: 'Mace',
      category: 'melee',
      icon: 'images/enchantments/items/mace.png',
      accent: '#8b5cf6'
    },
    // Ranged
    {
      id: 'bow',
      nameUk: 'Лук',
      en: 'Bow',
      category: 'ranged',
      icon: 'images/enchantments/items/bow.png',
      accent: '#f97316'
    },
    {
      id: 'crossbow',
      nameUk: 'Арбалет',
      en: 'Crossbow',
      category: 'ranged',
      icon: 'images/enchantments/items/crossbow.png',
      accent: '#a8a29e'
    },
    {
      id: 'trident',
      nameUk: 'Тризуб',
      en: 'Trident',
      category: 'ranged',
      icon: 'images/enchantments/items/trident.png',
      accent: '#22c55e'
    },
    // Tools
    {
      id: 'pickaxe',
      nameUk: 'Кайло',
      en: 'Pickaxe',
      category: 'tools',
      icon: 'images/enchantments/items/pickaxe.png',
      accent: '#ca8a04'
    },
    {
      id: 'shovel',
      nameUk: 'Лопата',
      en: 'Shovel',
      category: 'tools',
      icon: 'images/enchantments/items/shovel.png',
      accent: '#ca8a04'
    },
    {
      id: 'hoe',
      nameUk: 'Мотика',
      en: 'Hoe',
      category: 'tools',
      icon: 'images/enchantments/items/hoe.png',
      accent: '#ca8a04'
    },
    {
      id: 'fishing_rod',
      nameUk: 'Вудка',
      en: 'Fishing Rod',
      category: 'tools',
      icon: 'images/enchantments/items/fishing_rod.png',
      accent: '#38bdf8'
    },
    {
      id: 'shears',
      nameUk: 'Ножиці',
      subNote: 'Ефективність — ковадлом',
      en: 'Shears',
      category: 'tools',
      icon: 'images/enchantments/items/shears.png',
      accent: '#94a3b8'
    },
    // Utility / Other
    {
      id: 'elytra',
      nameUk: 'Елітри',
      en: 'Elytra',
      category: 'utility',
      icon: 'images/enchantments/items/elytra.png',
      accent: '#94a3b8'
    },
    {
      id: 'shield',
      nameUk: 'Щит',
      en: 'Shield',
      category: 'utility',
      icon: 'images/enchantments/items/shield.png',
      accent: '#94a3b8'
    },
    {
      id: 'flint_and_steel',
      nameUk: 'Кресало',
      subNote: 'Запальничка',
      en: 'Flint and Steel',
      category: 'utility',
      icon: 'images/enchantments/items/flint_and_steel.png',
      accent: '#94a3b8'
    },
    {
      id: 'brush',
      nameUk: 'Пензель',
      en: 'Brush',
      category: 'utility',
      icon: 'images/enchantments/items/brush.png',
      accent: '#94a3b8'
    },
    {
      id: 'carrot_on_a_stick',
      nameUk: 'Вудка з морквою',
      en: 'Carrot on a Stick',
      category: 'utility',
      icon: 'images/enchantments/items/carrot_on_a_stick.png',
      accent: '#94a3b8'
    },
    {
      id: 'warped_fungus_on_a_stick',
      nameUk: 'Вудка з химерним грибом',
      en: 'Warped Fungus on a Stick',
      category: 'utility',
      icon: 'images/enchantments/items/warped_fungus_on_a_stick.png',
      accent: '#94a3b8'
    },
    {
      id: 'compass',
      nameUk: 'Компас',
      subNote: 'і Компас відновлення',
      en: 'Compass',
      category: 'utility',
      icon: 'images/enchantments/items/compass.png',
      icon2: 'images/enchantments/items/recovery_compass.gif',
      accent: '#64748b'
    },
    {
      id: 'carved_pumpkin',
      nameUk: 'Вирізьблений гарбуз',
      subNote: 'і Голови мобів',
      en: 'Carved Pumpkin',
      category: 'utility',
      icon: 'images/enchantments/items/carved_pumpkin.png',
      accent: '#ea580c'
    }
  ];

  var CONFLICT_GROUPS = {
    protection: {
      id: 'protection',
      label: 'Тип захисту (обери 1 із 4)',
      color: '#facc15'
    },
    boots_water: {
      id: 'boots_water',
      label: 'Вода / Лід (обери 1 із 2)',
      color: '#38bdf8'
    },
    mining_drop: {
      id: 'mining_drop',
      label: 'Добування ресурсів (обери 1 із 2)',
      color: '#c084fc'
    },
    melee_damage: {
      id: 'melee_damage',
      label: 'Основна шкода (обери 1)',
      color: '#facc15'
    },
    trident_mode: {
      id: 'trident_mode',
      label: 'Тягун несумісний із Вірністю та Блискавицею',
      color: '#4ade80'
    },
    bow_sustain: {
      id: 'bow_sustain',
      label: 'Лагодження або Нескінченність (обери 1 із 2)',
      color: '#f59e0b'
    },
    crossbow_shot: {
      id: 'crossbow_shot',
      label: 'Тип пострілу (обери 1 із 2)',
      color: '#a3e635'
    }
  };

  var ITEM_CATEGORIES = [
    { id: 'all', label: 'Усі предмети' },
    { id: 'armor', label: 'Броня' },
    { id: 'melee', label: 'Холодна зброя' },
    { id: 'ranged', label: 'Далекобійна' },
    { id: 'tools', label: 'Інструменти' },
    { id: 'utility', label: 'Інше' }
  ];

  var ENCH_BY_ID = {};
  ENCHANTMENTS.forEach(function (e) {
    ENCH_BY_ID[e.id] = e;
  });

  var ITEM_BY_ID = {};
  ITEMS.forEach(function (it) {
    ITEM_BY_ID[it.id] = it;
  });

  function getEnchName(enchOrId, langMode) {
    var e = typeof enchOrId === 'string' ? ENCH_BY_ID[enchOrId] : enchOrId;
    if (!e) return String(enchOrId || '');
    return langMode === 'bedrock' ? e.bedrockUk : e.javaUk;
  }

  function getAltEnchName(enchOrId, langMode) {
    var e = typeof enchOrId === 'string' ? ENCH_BY_ID[enchOrId] : enchOrId;
    if (!e) return '';
    if (e.javaUk === e.bedrockUk) return '';
    return langMode === 'bedrock' ? ('Java: ' + e.javaUk) : ('Bedrock: ' + e.bedrockUk);
  }

  function formatLevel(lvl, maxLevel) {
    var n = parseInt(lvl, 10) || 1;
    if (maxLevel === 1 && n === 1) return '';
    return ROMAN[n] || String(n);
  }

  function formatEnchFull(enchOrId, langMode, levelOverride) {
    var e = typeof enchOrId === 'string' ? ENCH_BY_ID[enchOrId] : enchOrId;
    if (!e) return String(enchOrId || '');
    var name = getEnchName(e, langMode);
    var lvl = levelOverride != null ? levelOverride : e.maxLevel;
    var rom = formatLevel(lvl, e.maxLevel);
    return rom ? (name + ' ' + rom) : name;
  }

  function getEnchantmentsForItem(itemId) {
    return ENCHANTMENTS.filter(function (e) {
      return e.items.indexOf(itemId) !== -1;
    });
  }

  function areConflicting(idA, idB) {
    if (!idA || !idB || idA === idB) return false;
    var a = ENCH_BY_ID[idA];
    var b = ENCH_BY_ID[idB];
    if (!a || !b) return false;
    return (a.conflicts && a.conflicts.indexOf(idB) !== -1) ||
           (b.conflicts && b.conflicts.indexOf(idA) !== -1);
  }

  global.PMZ_ENCHANTMENTS_DATA = {
    ROMAN: ROMAN,
    ENCHANTMENTS: ENCHANTMENTS,
    ITEMS: ITEMS,
    CONFLICT_GROUPS: CONFLICT_GROUPS,
    ITEM_CATEGORIES: ITEM_CATEGORIES,
    ENCH_BY_ID: ENCH_BY_ID,
    ITEM_BY_ID: ITEM_BY_ID,
    VANILLA_BOOK_ICON: 'images/enchantments/books/vanilla_book.png',
    getEnchName: getEnchName,
    getAltEnchName: getAltEnchName,
    formatLevel: formatLevel,
    formatEnchFull: formatEnchFull,
    getEnchantmentsForItem: getEnchantmentsForItem,
    areConflicting: areConflicting
  };
})(window);

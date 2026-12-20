/* ==========================================================================
   PMZ Craft Wiki — Interactive Iceberg Editor & Consensus Merger
   8 Tiers x 8 Sub-Levels (64 vertical depths) x 16 horizontal columns
   ========================================================================== */
(function () {
  'use strict';

  var TIERS = 8;
  var SUB_ROWS = 8;
  var TOTAL_DEPTHS = TIERS * SUB_ROWS; // 64
  var COLS = 16;
  var STORAGE_KEY = 'pmz_wiki_iceberg_v1';

  // Exact divider percentages measured from images/iceberg-bg.png (580x1024)
  var TIER_BOUNDS = [
    { tier: 0, name: 'Шар 1', top: 0.00, bottom: 11.96 },
    { tier: 1, name: 'Шар 2', top: 11.96, bottom: 24.07 },
    { tier: 2, name: 'Шар 3', top: 24.07, bottom: 38.23 },
    { tier: 3, name: 'Шар 4', top: 38.23, bottom: 50.98 },
    { tier: 4, name: 'Шар 5', top: 50.98, bottom: 63.87 },
    { tier: 5, name: 'Шар 6', top: 63.87, bottom: 75.39 },
    { tier: 6, name: 'Шар 7', top: 75.39, bottom: 87.74 },
    { tier: 7, name: 'Шар 8', top: 87.74, bottom: 100.00 }
  ];

  var COLOR_SWATCHES = [
    { value: '#ffffff', label: 'Білий' },
    { value: '#93c5fd', label: 'Блакитний' },
    { value: '#fde047', label: 'Золотий' },
    { value: '#86efac', label: 'Зелений' },
    { value: '#fca5a5', label: 'Червоний' },
    { value: '#d8b4fe', label: 'Фіолетовий' }
  ];

  // Default preset transcribed from the original PMZ Iceberg reference
  var DEFAULT_PRESET_ITEMS = [
    // Шар 1
    { id: 'ib_misha', text: 'Миша', tier: 0, subRow: 0, col: 1 },
    { id: 'ib_ataman', text: 'Атаман', tier: 0, subRow: 0, col: 11 },
    { id: 'ib_pmz_decode', text: 'Розшифровка PMZ', tier: 0, subRow: 1, col: 2 },
    { id: 'ib_aleynyk', text: 'Алейник', tier: 0, subRow: 2, col: 8 },
    { id: 'ib_pmz_city', text: 'PMZ city', tier: 0, subRow: 3, col: 11 },
    { id: 'ib_kazubey', text: 'Казубей', tier: 0, subRow: 4, col: 7 },
    { id: 'ib_pokot', text: 'Покот Про', tier: 0, subRow: 5, col: 5 },
    { id: 'ib_mykalyak', text: 'Відсилка на Микаляка на спавні', tier: 0, subRow: 6, col: 0 },
    { id: 'ib_karagin', text: 'Карагін', tier: 0, subRow: 6, col: 13 },

    // Шар 2
    { id: 'ib_lukasik', text: 'Лукасік', tier: 1, subRow: 0, col: 13 },
    { id: 'ib_jews', text: 'Jews', tier: 1, subRow: 1, col: 0 },
    { id: 'ib_newspaper', text: 'Newspaper Mapart', tier: 1, subRow: 1, col: 4 },
    { id: 'ib_fuhrerbunker', text: 'Führerbunker', tier: 1, subRow: 2, col: 1 },
    { id: 'ib_japan_village', text: 'Вся історія Japan Village', tier: 1, subRow: 2, col: 9 },
    { id: 'ib_ball_atamana', text: 'Ball Атамна', tier: 1, subRow: 4, col: 2 },
    { id: 'ib_prdnr', text: 'Велика пінусоїдська республіка ДНР', tier: 1, subRow: 4, col: 9 },
    { id: 'ib_pokot_face', text: 'Лице Покота Про', tier: 1, subRow: 6, col: 0 },
    { id: 'ib_potuzhne', text: 'Село міського типу Потужне™', tier: 1, subRow: 7, col: 10 },

    // Шар 3
    { id: 'ib_khrushchovka', text: 'Хрущовка', tier: 2, subRow: 0, col: 7 },
    { id: 'ib_mgs', text: 'MGS', tier: 2, subRow: 0, col: 10 },
    { id: 'ib_kurochky', text: 'Курочки (Святослав 108)', tier: 2, subRow: 1, col: 0 },
    { id: 'ib_ds3', text: 'Гра Платона в Dark Souls III', tier: 2, subRow: 2, col: 7 },
    { id: 'ib_fuuck', text: 'Fuu(ck) mapart', tier: 2, subRow: 2, col: 13 },
    { id: 'ib_armia_nefariv', text: 'Армія нефарів', tier: 2, subRow: 3, col: 6 },
    { id: 'ib_noteblocks', text: 'Музика на нотних блоках', tier: 2, subRow: 4, col: 1 },
    { id: 'ib_misha_friends', text: 'Мишені друзі', tier: 2, subRow: 4, col: 10 },
    { id: 'ib_stukan', text: 'Практіка Стукана', tier: 2, subRow: 5, col: 3 },
    { id: 'ib_etymology', text: 'Етемологічна еволюці λλΣйник & λlΣ mλη', tier: 2, subRow: 5, col: 8 },
    { id: 'ib_mykyta', text: 'Микита', tier: 2, subRow: 6, col: 6 },
    { id: 'ib_wash_fight', text: "λλΣйник і λlΣ mλη б'ються за те хто довше не мився", tier: 2, subRow: 7, col: 0 },

    // Шар 4
    { id: 'ib_martian', text: 'Martian Paw', tier: 3, subRow: 0, col: 5 },
    { id: 'ib_cherry_swastika', text: 'swastika з вишневиз дерев', tier: 3, subRow: 0, col: 9 },
    { id: 'ib_amarillo', text: "Amarillo's Butt Slapper", tier: 3, subRow: 1, col: 1 },
    { id: 'ib_platon_chmo', text: 'Платон ЧМО', tier: 3, subRow: 1, col: 8 },
    { id: 'ib_sigma_g', text: 'Сігма через ґ', tier: 3, subRow: 2, col: 3 },
    { id: 'ib_funeral_2', text: 'Похорони алейник 2', tier: 3, subRow: 3, col: 6 },
    { id: 'ib_lukasik_bunker', text: 'Лукасік в Führerbunker-у', tier: 3, subRow: 3, col: 10 },
    { id: 'ib_pisklyavy', text: 'Пісклявий школьнік', tier: 3, subRow: 4, col: 1 },
    { id: 'ib_vrill', text: 'Vrill', tier: 3, subRow: 4, col: 7 },
    { id: 'ib_hl_online', text: 'Half-life online', tier: 3, subRow: 5, col: 6 },
    { id: 'ib_tp_20m', text: 'телепорт на 20 млн. блоків верх', tier: 3, subRow: 5, col: 10 },
    { id: 'ib_zoryan_kids', text: 'Школьніки Зоряна', tier: 3, subRow: 6, col: 8 },
    { id: 'ib_move_or_die', text: 'Move or die', tier: 3, subRow: 7, col: 3 },

    // Шар 5
    { id: 'ib_lasers', text: 'Lasers', tier: 4, subRow: 0, col: 4 },
    { id: 'ib_hyperborea', text: 'Größe Westtirolerisch Republik Hyperborea', tier: 4, subRow: 0, col: 6 },
    { id: 'ib_smoke', text: 'Смоке', tier: 4, subRow: 1, col: 1 },
    { id: 'ib_diamond', text: 'Дайоманд', tier: 4, subRow: 1, col: 3 },
    { id: 'ib_pinus_island', text: 'Острів пінусоїдів', tier: 4, subRow: 2, col: 0 },
    { id: 'ib_hillaynill_portal', text: 'Кража Hillaynill-ом портала Платона', tier: 4, subRow: 2, col: 5 },
    { id: 'ib_platon_died', text: 'Платон здох', tier: 4, subRow: 2, col: 12 },
    { id: 'ib_misha_funeral', text: 'Похорони миші', tier: 4, subRow: 3, col: 3 },
    { id: 'ib_greek_aleynyk', text: 'Αλευυυκ Γοωυοuεδ', tier: 4, subRow: 3, col: 9 },
    { id: 'ib_yan', text: 'Ян', tier: 4, subRow: 4, col: 5 },
    { id: 'ib_zaburmekha', text: 'Забурмеха', tier: 4, subRow: 5, col: 1 },
    { id: 'ib_ivan_john', text: 'Іван (John)', tier: 4, subRow: 5, col: 12 },
    { id: 'ib_terakt_kids', text: 'Теракт школьніки', tier: 4, subRow: 6, col: 3 },
    { id: 'ib_pinus_cave', text: 'Печера пінусів', tier: 4, subRow: 6, col: 6 },
    { id: 'ib_pokot_kids', text: 'Школьніки Покота Про', tier: 4, subRow: 6, col: 9 },
    { id: 'ib_terakt_brokul', text: 'Теракт Brokul', tier: 4, subRow: 7, col: 8 },

    // Шар 6
    { id: 'ib_funeral_1', text: 'Похорони алейник 1', tier: 5, subRow: 0, col: 1 },
    { id: 'ib_platon_resurrect', text: 'Платон воскрес', tier: 5, subRow: 0, col: 10 },
    { id: 'ib_uencraj', text: 'uENCRAJ AHSYA', tier: 5, subRow: 1, col: 6 },
    { id: 'ib_platoncraft', text: 'PlatonCraft', tier: 5, subRow: 2, col: 2 },
    { id: 'ib_7_foids', text: '7 foids грало на PMZ', tier: 5, subRow: 2, col: 11 },

    // Шар 8
    { id: 'ib_myhaylo', text: 'Мигайло', tier: 7, subRow: 3, col: 5, size: 'lg' },
    { id: 'ib_hpk', text: 'Вступ в ХПК', tier: 7, subRow: 5, col: 9, size: 'sm' }
  ];

  // Offscreen canvas for consistent cross-viewport text width estimation
  var measureCanvas = null;
  var measureCtx = null;

  function getMeasureCtx() {
    if (!measureCtx) {
      measureCanvas = document.createElement('canvas');
      measureCtx = measureCanvas.getContext('2d');
    }
    return measureCtx;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function normalizeTextKey(text) {
    return String(text || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  function generateId() {
    return 'ib_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function getRowSpan(size) {
    return size === 'lg' ? 2 : 1;
  }

  // Computes how many horizontal grid cells (1..COLS) a text entry occupies
  // in normalized 1000-unit board width (matching CSS cqi sizes)
  function getColSpan(text, size) {
    var s = String(text || '').trim();
    if (!s) return 1;
    var fontPx = size === 'lg' ? 51 : (size === 'sm' ? 15 : 18.5);
    var ctx = getMeasureCtx();
    var textWidth = 0;
    if (ctx) {
      ctx.font = fontPx + 'px "MinecraftSeven", "Segoe UI", Arial, sans-serif';
      textWidth = ctx.measureText(s).width;
      // Add modest safety factor for Minecraft font fallback differences
      textWidth *= 1.07;
    } else {
      textWidth = s.length * fontPx * 0.62;
    }
    var paddingUnits = size === 'lg' ? 18 : 14;
    var colWidth = 1000 / COLS; // 62.5
    return clamp(Math.ceil((textWidth + paddingUnits) / colWidth), 1, COLS);
  }

  function depthToTierSub(depth) {
    var d = clamp(Math.round(depth), 0, TOTAL_DEPTHS - 1);
    return {
      tier: Math.floor(d / SUB_ROWS),
      subRow: d % SUB_ROWS
    };
  }

  function tierSubToDepth(tier, subRow) {
    return clamp(tier, 0, TIERS - 1) * SUB_ROWS + clamp(subRow, 0, SUB_ROWS - 1);
  }

  function formatDepth(tier, subRow) {
    return (tier + 1) + '.' + (subRow + 1);
  }

  function getCellRectPercent(tier, subRow, col, colSpan, rowSpan) {
    var band = TIER_BOUNDS[clamp(tier, 0, TIERS - 1)];
    var tierHeight = band.bottom - band.top;
    var subHeight = tierHeight / SUB_ROWS;
    var top = band.top + subRow * subHeight;
    var height = subHeight * (rowSpan || 1);
    var left = (col / COLS) * 100;
    var width = (colSpan / COLS) * 100;
    return { top: top, height: height, left: left, width: width };
  }

  function makeEmptyGrid() {
    var grid = [];
    for (var d = 0; d < TOTAL_DEPTHS; d++) {
      var row = new Array(COLS);
      for (var c = 0; c < COLS; c++) row[c] = null;
      grid.push(row);
    }
    return grid;
  }

  function canPlaceOnGrid(grid, tier, subRow, col, colSpan, rowSpan, ignoreId) {
    if (tier < 0 || tier >= TIERS) return false;
    if (subRow < 0 || subRow + rowSpan > SUB_ROWS) return false;
    if (col < 0 || col + colSpan > COLS) return false;
    for (var r = 0; r < rowSpan; r++) {
      var depth = tier * SUB_ROWS + subRow + r;
      for (var c = col; c < col + colSpan; c++) {
        var occ = grid[depth][c];
        if (occ !== null && occ !== ignoreId) return false;
      }
    }
    return true;
  }

  function markOnGrid(grid, tier, subRow, col, colSpan, rowSpan, id) {
    for (var r = 0; r < rowSpan; r++) {
      var depth = tier * SUB_ROWS + subRow + r;
      for (var c = col; c < col + colSpan; c++) {
        grid[depth][c] = id;
      }
    }
  }

  function buildOccupancyGrid(items, ignoreId) {
    var grid = makeEmptyGrid();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it.placed) continue;
      if (ignoreId && it.id === ignoreId) continue;
      var cSpan = getColSpan(it.text, it.size);
      var rSpan = getRowSpan(it.size);
      var t = clamp(it.tier, 0, TIERS - 1);
      var sr = clamp(it.subRow, 0, SUB_ROWS - rSpan);
      var c = clamp(it.col, 0, COLS - cSpan);
      markOnGrid(grid, t, sr, c, cSpan, rSpan, it.id);
    }
    return grid;
  }

  // Finds the nearest free slot prioritizing exact depth first, then closest sub-rows
  function findNearestFreeSlot(grid, targetDepth, targetCol, colSpan, rowSpan, ignoreId, restrictTier) {
    var maxCol = COLS - colSpan;
    var startCol = clamp(Math.round(targetCol), 0, maxCol);
    var startDepth = clamp(Math.round(targetDepth), 0, TOTAL_DEPTHS - 1);

    function searchRow(depth) {
      var ts = depthToTierSub(depth);
      if (typeof restrictTier === 'number' && ts.tier !== restrictTier) return null;
      if (ts.subRow + rowSpan > SUB_ROWS) return null;
      for (var dx = 0; dx <= COLS; dx++) {
        var candidates = dx === 0 ? [startCol] : [startCol - dx, startCol + dx];
        for (var k = 0; k < candidates.length; k++) {
          var c = candidates[k];
          if (c < 0 || c > maxCol) continue;
          if (canPlaceOnGrid(grid, ts.tier, ts.subRow, c, colSpan, rowSpan, ignoreId)) {
            return { tier: ts.tier, subRow: ts.subRow, col: c };
          }
        }
      }
      return null;
    }

    // Check exact depth first, then alternate +1, -1, +2, -2...
    for (var dd = 0; dd < TOTAL_DEPTHS; dd++) {
      var depths = dd === 0 ? [startDepth] : [startDepth + dd, startDepth - dd];
      for (var i = 0; i < depths.length; i++) {
        var d = depths[i];
        if (d < 0 || d >= TOTAL_DEPTHS) continue;
        var found = searchRow(d);
        if (found) return found;
      }
    }
    return null;
  }

  // Ensures a list of items has zero overlapping cells
  function sanitizeAndResolveItems(rawItems) {
    var grid = makeEmptyGrid();
    var out = [];
    var seenIds = {};

    for (var i = 0; i < rawItems.length; i++) {
      var src = rawItems[i];
      if (!src || !String(src.text || '').trim()) continue;
      var id = String(src.id || '').trim() || generateId();
      if (seenIds[id]) id = generateId();
      seenIds[id] = true;

      var size = (src.size === 'sm' || src.size === 'lg') ? src.size : 'md';
      var color = /^#[0-9a-f]{3,8}$/i.test(String(src.color || '')) ? src.color : '#ffffff';
      var text = String(src.text).trim();
      var placed = src.placed !== false && typeof src.tier === 'number' && typeof src.subRow === 'number';

      var item = {
        id: id,
        text: text,
        size: size,
        color: color,
        placed: placed,
        tier: placed ? clamp(Math.round(src.tier), 0, TIERS - 1) : 0,
        subRow: placed ? clamp(Math.round(src.subRow), 0, SUB_ROWS - getRowSpan(size)) : 0,
        col: placed ? clamp(Math.round(typeof src.col === 'number' ? src.col : 0), 0, COLS - 1) : 0
      };

      if (item.placed) {
        var cSpan = getColSpan(item.text, item.size);
        var rSpan = getRowSpan(item.size);
        item.col = clamp(item.col, 0, COLS - cSpan);
        item.subRow = clamp(item.subRow, 0, SUB_ROWS - rSpan);

        if (canPlaceOnGrid(grid, item.tier, item.subRow, item.col, cSpan, rSpan, item.id)) {
          markOnGrid(grid, item.tier, item.subRow, item.col, cSpan, rSpan, item.id);
        } else {
          var targetDepth = tierSubToDepth(item.tier, item.subRow);
          // First try within same tier, then anywhere
          var slot = findNearestFreeSlot(grid, targetDepth, item.col, cSpan, rSpan, item.id, item.tier) ||
                     findNearestFreeSlot(grid, targetDepth, item.col, cSpan, rSpan, item.id);
          if (slot) {
            item.tier = slot.tier;
            item.subRow = slot.subRow;
            item.col = slot.col;
            markOnGrid(grid, item.tier, item.subRow, item.col, cSpan, rSpan, item.id);
          } else {
            item.placed = false;
          }
        }
      }
      out.push(item);
    }
    return out;
  }

  function createDefaultState() {
    var base = window.PMZ_BASE_ICEBERG_DATA;
    if (base && Array.isArray(base.items)) {
      return {
        version: 1,
        savedAt: typeof base.savedAt === 'number' ? base.savedAt : 0,
        title: String(base.title || 'PMZ Айсберг'),
        author: String(base.author || 'Платон'),
        items: sanitizeAndResolveItems(base.items)
      };
    }
    return {
      version: 1,
      savedAt: 0,
      title: 'PMZ Айсберг',
      author: 'Платон',
      items: sanitizeAndResolveItems(DEFAULT_PRESET_ITEMS)
    };
  }

  // Rounding helper: on exact .5 ties, bias toward baseVal (if tieMode === 'base')
  function roundAverage(mean, baseVal, tieMode) {
    var floor = Math.floor(mean);
    var frac = mean - floor;
    if (Math.abs(frac - 0.5) < 1e-9) {
      if (tieMode === 'base' && typeof baseVal === 'number') {
        return baseVal < mean ? floor : floor + 1;
      }
      return Math.round(mean);
    }
    return Math.round(mean);
  }

  // Consensus averaging algorithm across base iceberg + N player icebergs
  function computeConsensus(baseState, playerSources, options) {
    var includeNew = options.includeNew !== false;
    var tieMode = options.tieMode === 'round' ? 'round' : 'base';

    var activePlayers = playerSources.filter(function (p) { return p.enabled; });
    var entriesByKey = {};
    var orderKeys = [];

    function registerEntry(item, sourceLabel, isBase) {
      if (!item || !item.placed) return;
      var normText = normalizeTextKey(item.text);
      if (!normText) return;

      // Match existing entry by id first, otherwise by normalized text
      var matchKey = null;
      if (item.id && entriesByKey['id:' + item.id]) {
        matchKey = entriesByKey['id:' + item.id];
      } else if (entriesByKey['txt:' + normText]) {
        matchKey = entriesByKey['txt:' + normText];
      }

      if (!matchKey) {
        if (!isBase && !includeNew) return;
        matchKey = 'entry_' + orderKeys.length;
        orderKeys.push(matchKey);
        entriesByKey[matchKey] = {
          id: item.id || generateId(),
          text: item.text,
          size: item.size || 'md',
          color: item.color || '#ffffff',
          inBase: isBase,
          baseDepth: isBase ? tierSubToDepth(item.tier, item.subRow) : null,
          baseCol: isBase ? item.col : null,
          samples: []
        };
      }

      var rec = entriesByKey[matchKey];
      if (item.id) entriesByKey['id:' + item.id] = matchKey;
      entriesByKey['txt:' + normText] = matchKey;

      // Avoid double-counting duplicate text inside the exact same file
      for (var s = 0; s < rec.samples.length; s++) {
        if (rec.samples[s].source === sourceLabel) return;
      }

      rec.samples.push({
        source: sourceLabel,
        isBase: isBase,
        depth: tierSubToDepth(item.tier, item.subRow),
        col: item.col,
        tier: item.tier,
        subRow: item.subRow
      });
    }

    var baseLabel = baseState.author ? ('Основний (' + baseState.author + ')') : 'Основний';
    for (var i = 0; i < baseState.items.length; i++) {
      registerEntry(baseState.items[i], baseLabel, true);
    }

    for (var p = 0; p < activePlayers.length; p++) {
      var ps = activePlayers[p];
      var pLabel = ps.author || ps.fileName || ('Гравець ' + (p + 1));
      for (var j = 0; j < ps.items.length; j++) {
        registerEntry(ps.items[j], pLabel, false);
      }
    }

    // Calculate mathematical average depth & column for each entry
    var computed = [];
    for (var k = 0; k < orderKeys.length; k++) {
      var rec = entriesByKey[orderKeys[k]];
      var sumDepth = 0;
      var sumCol = 0;
      for (var m = 0; m < rec.samples.length; m++) {
        sumDepth += rec.samples[m].depth;
        sumCol += rec.samples[m].col;
      }
      var count = rec.samples.length;
      var meanDepth = sumDepth / count;
      var meanCol = sumCol / count;
      var targetDepth = clamp(roundAverage(meanDepth, rec.baseDepth, tieMode), 0, TOTAL_DEPTHS - 1);
      var targetCol = clamp(roundAverage(meanCol, rec.baseCol, tieMode), 0, COLS - 1);

      computed.push({
        rec: rec,
        count: count,
        meanDepth: meanDepth,
        targetDepth: targetDepth,
        targetCol: targetCol,
        colSpan: getColSpan(rec.text, rec.size),
        rowSpan: getRowSpan(rec.size)
      });
    }

    // Sort deterministically for collision-free placement:
    // items agreed on by more players & larger items place first
    var placementOrder = computed.slice().sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      if (b.rowSpan !== a.rowSpan) return b.rowSpan - a.rowSpan;
      if (b.colSpan !== a.colSpan) return b.colSpan - a.colSpan;
      if (a.targetDepth !== b.targetDepth) return a.targetDepth - b.targetDepth;
      return a.targetCol - b.targetCol;
    });

    var grid = makeEmptyGrid();
    var mergedItems = [];
    var diffs = [];

    for (var idx = 0; idx < placementOrder.length; idx++) {
      var cItem = placementOrder[idx];
      var r = cItem.rec;
      var ts = depthToTierSub(cItem.targetDepth);
      var clampedCol = clamp(cItem.targetCol, 0, COLS - cItem.colSpan);
      var clampedSub = clamp(ts.subRow, 0, SUB_ROWS - cItem.rowSpan);
      var idealDepth = tierSubToDepth(ts.tier, clampedSub);

      var finalSlot = null;
      var nudgedByCollision = false;
      if (canPlaceOnGrid(grid, ts.tier, clampedSub, clampedCol, cItem.colSpan, cItem.rowSpan, r.id)) {
        finalSlot = { tier: ts.tier, subRow: clampedSub, col: clampedCol };
      } else {
        finalSlot = findNearestFreeSlot(grid, idealDepth, clampedCol, cItem.colSpan, cItem.rowSpan, r.id);
        nudgedByCollision = true;
      }

      var placed = !!finalSlot;
      var finalTier = placed ? finalSlot.tier : ts.tier;
      var finalSubRow = placed ? finalSlot.subRow : clampedSub;
      var finalCol = placed ? finalSlot.col : clampedCol;
      if (placed) {
        markOnGrid(grid, finalTier, finalSubRow, finalCol, cItem.colSpan, cItem.rowSpan, r.id);
      }

      var finalDepth = tierSubToDepth(finalTier, finalSubRow);
      var delta = r.inBase ? (finalDepth - r.baseDepth) : null;

      mergedItems.push({
        id: r.id,
        text: r.text,
        size: r.size,
        color: r.color,
        placed: placed,
        tier: finalTier,
        subRow: finalSubRow,
        col: finalCol,
        _mergeMeta: {
          inBase: r.inBase,
          baseDepth: r.baseDepth,
          finalDepth: finalDepth,
          delta: delta,
          sampleCount: cItem.count,
          nudged: nudgedByCollision
        }
      });

      diffs.push({
        id: r.id,
        text: r.text,
        inBase: r.inBase,
        baseDepth: r.baseDepth,
        finalDepth: finalDepth,
        finalTier: finalTier,
        finalSubRow: finalSubRow,
        delta: delta,
        samples: r.samples,
        nudged: nudgedByCollision
      });
    }

    // Keep unplaced items from base state as well
    for (var u = 0; u < baseState.items.length; u++) {
      if (!baseState.items[u].placed) {
        mergedItems.push(Object.assign({}, baseState.items[u]));
      }
    }

    // Sort diffs: moved items first (largest delta), then new items, then unchanged
    diffs.sort(function (a, b) {
      var aRank = !a.inBase ? 1 : (a.delta !== 0 ? 0 : 2);
      var bRank = !b.inBase ? 1 : (b.delta !== 0 ? 0 : 2);
      if (aRank !== bRank) return aRank - bRank;
      if (aRank === 0) return Math.abs(b.delta) - Math.abs(a.delta);
      return a.finalDepth - b.finalDepth;
    });

    return {
      items: mergedItems,
      diffs: diffs,
      activePlayerCount: activePlayers.length
    };
  }

  function parseImportedJson(rawText, fileName) {
    var data;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      throw new Error('Файл не є коректним JSON.');
    }
    if (!data || !Array.isArray(data.items)) {
      throw new Error('Неправильна структура файлу: відсутній список items.');
    }

    var fileCols = typeof data.cols === 'number' && data.cols > 0 ? data.cols : COLS;
    var mapped = data.items.map(function (it) {
      var col = typeof it.col === 'number' ? it.col : 0;
      if (fileCols !== COLS) {
        col = Math.round((col / fileCols) * COLS);
      }
      return {
        id: it.id,
        text: it.text,
        size: it.size,
        color: it.color,
        placed: it.placed !== false,
        tier: typeof it.tier === 'number' ? it.tier : 0,
        subRow: typeof it.subRow === 'number' ? it.subRow : 0,
        col: col
      };
    });

    return {
      version: 1,
      savedAt: typeof data.savedAt === 'number' ? data.savedAt : 0,
      title: String(data.title || 'PMZ Айсберг'),
      author: String(data.author || (fileName ? fileName.replace(/\.json$/i, '') : 'Гравець')),
      fileName: fileName || 'iceberg.json',
      items: sanitizeAndResolveItems(mapped)
    };
  }

  function buildPayloadObject(state, itemsOverride, savedAtOverride) {
    var list = itemsOverride || state.items;
    return {
      version: 1,
      savedAt: typeof savedAtOverride === 'number' ? savedAtOverride : (typeof state.savedAt === 'number' ? state.savedAt : Date.now()),
      title: state.title || 'PMZ Айсберг',
      author: state.author || 'Гравець',
      updatedAt: new Date().toISOString(),
      tiers: TIERS,
      subRows: SUB_ROWS,
      cols: COLS,
      items: list.map(function (it) {
        return {
          id: it.id,
          text: it.text,
          tier: it.tier,
          subRow: it.subRow,
          col: it.col,
          size: it.size || 'md',
          color: it.color || '#ffffff',
          placed: !!it.placed
        };
      })
    };
  }

  function serializeIceberg(state, itemsOverride, savedAtOverride) {
    return JSON.stringify(buildPayloadObject(state, itemsOverride, savedAtOverride), null, 2);
  }

  function downloadFile(content, fileName, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ========================================================================
     Main UI Mount
     ======================================================================== */
  function createIcebergApp(rootEl) {
    if (!rootEl) return;

    var state = loadSavedState();
    var ui = {
      mode: 'view', // 'view' | 'edit'
      activeTab: 'editor', // 'editor' | 'file' | 'merge'
      showGrid: false,
      showRuler: true,
      selectedId: null,
      placingId: null, // click-to-place mode from unplaced tray
      newSize: 'md',
      newColor: '#ffffff',
      playerFiles: [],
      mergeIncludeNew: true,
      mergeTieMode: 'base',
      mergePreviewActive: false,
      mergeResult: null,
      baseFileHandle: null,
      zoom: 1
    };

    var dragState = null;
    var autoScrollRaf = null;

    function loadSavedState() {
      var baseState = createDefaultState();
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          var parsed = parseImportedJson(raw, 'local');
          // If base_iceberg_data.js was updated more recently than local draft, load the fresh base
          if (baseState.savedAt > 0 && parsed.savedAt < baseState.savedAt) {
            return baseState;
          }
          return {
            version: 1,
            savedAt: parsed.savedAt || Date.now(),
            title: parsed.title,
            author: parsed.author,
            items: parsed.items
          };
        }
      } catch (e) {}
      return baseState;
    }

    function persistState() {
      state.savedAt = Date.now();
      try {
        localStorage.setItem(STORAGE_KEY, serializeIceberg(state, null, state.savedAt));
      } catch (e) {}
    }

    // Build initial static shell
    rootEl.innerHTML =
      '<div class="pmz-iceberg-app is-view-mode" id="pmz-ib-app-root">' +
      '  <div class="pmz-ib-topbar">' +
      '    <div class="pmz-ib-topbar-group">' +
      '      <div class="pmz-ib-mode-switch" role="group" aria-label="Режим роботи">' +
      '        <button type="button" class="pmz-ib-mode-btn is-active" data-ib-mode="view" aria-pressed="true">Перегляд</button>' +
      '        <button type="button" class="pmz-ib-mode-btn" data-ib-mode="edit" aria-pressed="false">Редагування</button>' +
      '      </div>' +
      '      <span class="pmz-ib-badge" id="pmz-ib-stats-badge">Записів: <strong>0</strong></span>' +
      '      <span class="pmz-ib-badge is-preview" id="pmz-ib-preview-badge" style="display:none;">Попередній перегляд усереднення</span>' +
      '    </div>' +
      '    <div class="pmz-ib-topbar-group">' +
      '      <button type="button" class="pmz-ib-btn sm pmz-ib-edit-only" id="pmz-ib-toggle-grid">Сітка 8×8×16</button>' +
      '      <button type="button" class="pmz-ib-btn sm is-active" id="pmz-ib-toggle-ruler">Номери шарів</button>' +
      '      <button type="button" class="pmz-ib-btn sm primary pmz-ib-edit-only" id="pmz-ib-quick-save-base" title="Перезаписати або завантажити файл основи base_iceberg_data.js (Shift+клік — вибрати файл вручну)">Зберегти основу</button>' +
      '      <button type="button" class="pmz-ib-btn sm" id="pmz-ib-quick-export">Експорт JSON</button>' +
      '      <button type="button" class="pmz-ib-btn sm" id="pmz-ib-quick-png">Зберегти PNG</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="pmz-ib-toast" id="pmz-ib-toast" role="status" aria-live="polite"></div>' +
      '  <div class="pmz-ib-workspace">' +
      '    <div class="pmz-ib-stage-card">' +
      '      <div class="pmz-ib-stage-hint">' +
      '        <span id="pmz-ib-stage-tip">Перетягуйте написи на клітинки айсберга або торкніться напису для редагування.</span>' +
      '        <div class="pmz-ib-stage-controls">' +
      '          <div class="pmz-ib-zoom-group" role="group" aria-label="Масштаб айсберга">' +
      '            <button type="button" class="pmz-ib-zoom-btn is-active" data-ib-zoom="1">1×</button>' +
      '            <button type="button" class="pmz-ib-zoom-btn" data-ib-zoom="1.5">1.5×</button>' +
      '            <button type="button" class="pmz-ib-zoom-btn" data-ib-zoom="2">2×</button>' +
      '          </div>' +
      '          <span class="pmz-ib-coords-readout" id="pmz-ib-coords">Шар — • Підрівень — • Кол. —</span>' +
      '        </div>' +
      '      </div>' +
      '      <div class="pmz-ib-placing-banner" id="pmz-ib-placing-banner">' +
      '        <span id="pmz-ib-placing-text"></span>' +
      '        <button type="button" class="pmz-ib-btn sm danger" id="pmz-ib-placing-cancel">Скасувати</button>' +
      '      </div>' +
      '      <div class="pmz-ib-board-viewport" id="pmz-ib-board-viewport">' +
      '        <div class="pmz-ib-board-shell" id="pmz-ib-board-shell">' +
      '          <div class="pmz-ib-tier-ruler" id="pmz-ib-tier-ruler"></div>' +
      '          <div class="pmz-ib-board" id="pmz-ib-board">' +
      '            <div class="pmz-ib-grid-overlay" id="pmz-ib-grid-overlay"></div>' +
      '            <div class="pmz-ib-drop-preview" id="pmz-ib-drop-preview"><span class="pmz-ib-drop-preview-label"></span></div>' +
      '            <div class="pmz-ib-items-layer" id="pmz-ib-items-layer"></div>' +
      '          </div>' +
      '        </div>' +
      '      </div>' +
      '      <div class="pmz-ib-touch-bar" id="pmz-ib-touch-bar"></div>' +
      '    </div>' +
      '    <aside class="pmz-ib-sidebar">' +
      '      <div class="pmz-ib-tabs" role="tablist">' +
      '        <button type="button" class="pmz-ib-tab-btn is-active" data-ib-tab="editor" role="tab">Редактор</button>' +
      '        <button type="button" class="pmz-ib-tab-btn" data-ib-tab="file" role="tab">Файл</button>' +
      '        <button type="button" class="pmz-ib-tab-btn" data-ib-tab="merge" role="tab">Усереднення</button>' +
      '      </div>' +
      '      <div class="pmz-ib-panel is-active" id="pmz-ib-panel-editor"></div>' +
      '      <div class="pmz-ib-panel" id="pmz-ib-panel-file"></div>' +
      '      <div class="pmz-ib-panel" id="pmz-ib-panel-merge"></div>' +
      '    </aside>' +
      '  </div>' +
      '</div>';

    var elAppRoot = rootEl.querySelector('#pmz-ib-app-root');
    var elStatsBadge = rootEl.querySelector('#pmz-ib-stats-badge');
    var elPreviewBadge = rootEl.querySelector('#pmz-ib-preview-badge');
    var elToggleGrid = rootEl.querySelector('#pmz-ib-toggle-grid');
    var elToggleRuler = rootEl.querySelector('#pmz-ib-toggle-ruler');
    var elQuickSaveBase = rootEl.querySelector('#pmz-ib-quick-save-base');
    var elQuickExport = rootEl.querySelector('#pmz-ib-quick-export');
    var elQuickPng = rootEl.querySelector('#pmz-ib-quick-png');
    var elToast = rootEl.querySelector('#pmz-ib-toast');
    var elStageTip = rootEl.querySelector('#pmz-ib-stage-tip');
    var elCoords = rootEl.querySelector('#pmz-ib-coords');
    var elPlacingBanner = rootEl.querySelector('#pmz-ib-placing-banner');
    var elPlacingText = rootEl.querySelector('#pmz-ib-placing-text');
    var elPlacingCancel = rootEl.querySelector('#pmz-ib-placing-cancel');
    var elBoardViewport = rootEl.querySelector('#pmz-ib-board-viewport');
    var elBoardShell = rootEl.querySelector('#pmz-ib-board-shell');
    var elRuler = rootEl.querySelector('#pmz-ib-tier-ruler');
    var elBoard = rootEl.querySelector('#pmz-ib-board');
    var elGridOverlay = rootEl.querySelector('#pmz-ib-grid-overlay');
    var elDropPreview = rootEl.querySelector('#pmz-ib-drop-preview');
    var elDropPreviewLabel = elDropPreview.querySelector('.pmz-ib-drop-preview-label');
    var elItemsLayer = rootEl.querySelector('#pmz-ib-items-layer');
    var elTouchBar = rootEl.querySelector('#pmz-ib-touch-bar');
    var elPanelEditor = rootEl.querySelector('#pmz-ib-panel-editor');
    var elPanelFile = rootEl.querySelector('#pmz-ib-panel-file');
    var elPanelMerge = rootEl.querySelector('#pmz-ib-panel-merge');

    var toastTimer = null;
    function showToast(msg, type) {
      if (!elToast) return;
      elToast.textContent = msg;
      elToast.className = 'pmz-ib-toast is-visible' + (type ? ' is-' + type : '');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        elToast.classList.remove('is-visible');
      }, 4200);
    }

    // Build static ruler & 8 tier grid overlays once
    function initBoardGrid() {
      var rulerHtml = '';
      var gridHtml = '';
      for (var t = 0; t < TIERS; t++) {
        var b = TIER_BOUNDS[t];
        var h = b.bottom - b.top;
        rulerHtml +=
          '<div class="pmz-ib-ruler-band" style="top:' + b.top + '%;height:' + h + '%;">' +
          '  <span class="pmz-ib-ruler-num">' + (t + 1) + '</span>' +
          '</div>';
        gridHtml +=
          '<div class="pmz-ib-tier-band" style="top:' + b.top + '%;height:' + h + '%;">' +
          '  <div class="pmz-ib-tier-grid-lines"></div>' +
          '  <span class="pmz-ib-tier-band-label">Шар ' + (t + 1) + '</span>' +
          '</div>';
      }
      elRuler.innerHTML = rulerHtml;
      elGridOverlay.innerHTML = gridHtml;
    }

    function getDisplayedItems() {
      if (ui.mergePreviewActive && ui.mergeResult) {
        return ui.mergeResult.items;
      }
      return state.items;
    }

    function pointToCell(clientX, clientY, colSpan, rowSpan) {
      var rect = elBoard.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      var xPct = ((clientX - rect.left) / rect.width) * 100;
      var yPct = ((clientY - rect.top) / rect.height) * 100;
      if (xPct < 0 || xPct > 100 || yPct < 0 || yPct > 100) return null;

      var tier = TIERS - 1;
      for (var t = 0; t < TIERS; t++) {
        if (yPct >= TIER_BOUNDS[t].top && yPct < TIER_BOUNDS[t].bottom) {
          tier = t;
          break;
        }
      }
      var band = TIER_BOUNDS[tier];
      var relY = (yPct - band.top) / (band.bottom - band.top);
      var subRow = clamp(Math.floor(relY * SUB_ROWS), 0, SUB_ROWS - (rowSpan || 1));

      var centerCol = (xPct / 100) * COLS;
      var col = clamp(Math.round(centerCol - (colSpan || 1) / 2), 0, COLS - (colSpan || 1));
      return { tier: tier, subRow: subRow, col: col };
    }

    function showDropPreview(cell, item) {
      if (!cell || !item) {
        elDropPreview.classList.remove('is-visible');
        return false;
      }
      var cSpan = getColSpan(item.text, item.size);
      var rSpan = getRowSpan(item.size);
      var grid = buildOccupancyGrid(state.items, item.id);
      var fits = canPlaceOnGrid(grid, cell.tier, cell.subRow, cell.col, cSpan, rSpan, item.id);
      var box = getCellRectPercent(cell.tier, cell.subRow, cell.col, cSpan, rSpan);

      elDropPreview.style.top = box.top + '%';
      elDropPreview.style.height = box.height + '%';
      elDropPreview.style.left = box.left + '%';
      elDropPreview.style.width = box.width + '%';
      elDropPreview.classList.add('is-visible');
      elDropPreview.classList.toggle('is-blocked', !fits);
      elDropPreviewLabel.textContent = fits
        ? (item.text + ' [' + formatDepth(cell.tier, cell.subRow) + ']')
        : 'Зайнято!';

      elCoords.textContent = 'Шар ' + (cell.tier + 1) + ' • Підрівень ' + (cell.subRow + 1) + ' • Кол. ' + (cell.col + 1) + '–' + (cell.col + cSpan);
      return fits;
    }

    function hideDropPreview() {
      elDropPreview.classList.remove('is-visible', 'is-blocked');
    }

    function refreshMergeResult() {
      if (ui.playerFiles.length === 0) {
        ui.mergeResult = null;
        ui.mergePreviewActive = false;
        return;
      }
      ui.mergeResult = computeConsensus(state, ui.playerFiles, {
        includeNew: ui.mergeIncludeNew,
        tieMode: ui.mergeTieMode
      });
    }

    function isEditMode() {
      return ui.mode === 'edit';
    }

    function setMode(nextMode) {
      var normalized = nextMode === 'edit' ? 'edit' : 'view';
      if (ui.mode === normalized) return;
      ui.mode = normalized;
      if (normalized === 'view') {
        stopAutoScroll();
        ui.placingId = null;
        ui.selectedId = null;
        hideDropPreview();
      }
      renderAll();
    }

    function renderBoard() {
      var editActive = isEditMode();
      var readonly = !editActive || ui.mergePreviewActive;
      var items = getDisplayedItems();
      var placedCount = 0;
      var unplacedCount = 0;
      for (var i = 0; i < items.length; i++) {
        if (items[i].placed) placedCount++;
        else unplacedCount++;
      }

      elAppRoot.classList.toggle('is-view-mode', !editActive);
      rootEl.querySelectorAll('[data-ib-mode]').forEach(function (mb) {
        var active = mb.getAttribute('data-ib-mode') === ui.mode;
        mb.classList.toggle('is-active', active);
        mb.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      elStatsBadge.innerHTML =
        'На айсбергу: <strong>' + placedCount + '</strong>' +
        (editActive && unplacedCount > 0 ? ' • Нерозміщених: <strong>' + unplacedCount + '</strong>' : '');

      elPreviewBadge.style.display = (editActive && ui.mergePreviewActive) ? 'inline-flex' : 'none';
      elBoard.classList.toggle('show-grid', editActive && ui.showGrid);
      elBoard.classList.toggle('is-placing', !readonly && !!ui.placingId);
      elBoardShell.classList.toggle('hide-ruler', !ui.showRuler);
      elToggleGrid.classList.toggle('is-active', ui.showGrid);
      elToggleRuler.classList.toggle('is-active', ui.showRuler);

      // Apply board zoom (1x / 1.5x / 2x)
      var isZoomed = ui.zoom > 1;
      elBoardViewport.classList.toggle('is-zoomed', isZoomed);
      elBoardShell.style.width = isZoomed ? (Math.round(ui.zoom * 100) + '%') : '100%';
      rootEl.querySelectorAll('[data-ib-zoom]').forEach(function (zb) {
        zb.classList.toggle('is-active', parseFloat(zb.getAttribute('data-ib-zoom')) === ui.zoom);
      });

      if (!readonly && ui.placingId) {
        var plItemBanner = findItemById(ui.placingId);
        elPlacingText.textContent = 'Торкніться вільної клітинки, щоб поставити «' + (plItemBanner ? plItemBanner.text : '') + '»';
        elPlacingBanner.classList.add('is-visible');
      } else {
        elPlacingBanner.classList.remove('is-visible');
      }

      if (!editActive) {
        elStageTip.textContent = 'Режим перегляду. Перемкніться на «Редагування», щоб змінювати айсберг або об’єднувати файли.';
      } else if (ui.mergePreviewActive) {
        elStageTip.textContent = 'Режим перегляду усереднення (щоб редагувати, вимкніть перегляд або застосуйте результат).';
      } else if (ui.placingId) {
        var pl = findItemById(ui.placingId);
        elStageTip.textContent = 'Оберіть вільну клітинку для «' + (pl ? pl.text : '') + '».';
      } else {
        elStageTip.textContent = 'Перетягуйте написи по сітці або торкніться напису, щоб переставити чи змінити його.';
      }

      var html = '';
      for (var j = 0; j < items.length; j++) {
        var it = items[j];
        if (!it.placed) continue;
        var cSpan = getColSpan(it.text, it.size);
        var rSpan = getRowSpan(it.size);
        var rect = getCellRectPercent(it.tier, it.subRow, it.col, cSpan, rSpan);
        var isSel = !readonly && ui.selectedId === it.id;

        var shiftBadge = '';
        if (ui.mergePreviewActive && it._mergeMeta) {
          if (!it._mergeMeta.inBase) {
            shiftBadge = '<span class="pmz-ib-shift-tag is-new">NEW</span>';
          } else if (it._mergeMeta.delta < 0) {
            shiftBadge = '<span class="pmz-ib-shift-tag up">↑' + Math.abs(it._mergeMeta.delta) + '</span>';
          } else if (it._mergeMeta.delta > 0) {
            shiftBadge = '<span class="pmz-ib-shift-tag down">↓' + it._mergeMeta.delta + '</span>';
          }
        }

        html +=
          '<div class="pmz-ib-item' +
          (isSel ? ' is-selected' : '') +
          (readonly ? ' is-readonly' : '') +
          '" data-item-id="' + escapeHtml(it.id) + '" data-size="' + escapeHtml(it.size || 'md') + '"' +
          ' style="top:' + rect.top + '%;height:' + rect.height + '%;left:' + rect.left + '%;width:' + rect.width + '%;color:' + escapeHtml(it.color || '#ffffff') + ';"' +
          ' title="' + escapeHtml(it.text + ' (Шар ' + formatDepth(it.tier, it.subRow) + ', кол. ' + (it.col + 1) + ')') + '">' +
          '  <span class="pmz-ib-item-text">' + escapeHtml(it.text) + '</span>' +
          shiftBadge +
          '</div>';
      }
      elItemsLayer.innerHTML = html;
      renderTouchBar();
    }

    function renderTouchBar() {
      if (!elTouchBar) return;
      var sel = (isEditMode() && !ui.mergePreviewActive && ui.selectedId) ? findItemById(ui.selectedId) : null;
      if (!sel) {
        elTouchBar.classList.remove('is-visible');
        elTouchBar.innerHTML = '';
        return;
      }

      var posLabel = sel.placed ? ('Шар ' + formatDepth(sel.tier, sel.subRow) + ', кол. ' + (sel.col + 1)) : 'Нерозміщений';
      var isMoving = ui.placingId === sel.id;

      elTouchBar.innerHTML =
        '<div class="pmz-ib-touch-bar-head">' +
        '  <span class="pmz-ib-touch-bar-title">' + escapeHtml(sel.text) + '</span>' +
        '  <span class="pmz-ib-touch-bar-pos">' + escapeHtml(posLabel) + '</span>' +
        '</div>' +
        '<div class="pmz-ib-touch-bar-actions">' +
        (sel.placed
          ? ('  <div class="pmz-ib-touch-dpad">' +
             '    <button type="button" class="pmz-ib-btn sm" data-tbar-nudge="up" aria-label="Вище">↑</button>' +
             '    <button type="button" class="pmz-ib-btn sm" data-tbar-nudge="down" aria-label="Нижче">↓</button>' +
             '    <button type="button" class="pmz-ib-btn sm" data-tbar-nudge="left" aria-label="Ліворуч">←</button>' +
             '    <button type="button" class="pmz-ib-btn sm" data-tbar-nudge="right" aria-label="Праворуч">→</button>' +
             '  </div>')
          : '') +
        '  <button type="button" class="pmz-ib-btn sm' + (isMoving ? ' is-active' : ' primary') + '" id="pmz-ib-tbar-move">' + (isMoving ? 'Тапніть клітинку...' : 'Переставити') + '</button>' +
        '  <button type="button" class="pmz-ib-btn sm" id="pmz-ib-tbar-edit">Ред.</button>' +
        '  <button type="button" class="pmz-ib-btn sm" id="pmz-ib-tbar-close" aria-label="Зняти виділення">✕</button>' +
        '</div>';

      elTouchBar.classList.add('is-visible');

      elTouchBar.querySelectorAll('[data-tbar-nudge]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          nudgeItem(sel, btn.getAttribute('data-tbar-nudge'));
        });
      });

      var btnMove = elTouchBar.querySelector('#pmz-ib-tbar-move');
      if (btnMove) {
        btnMove.addEventListener('click', function () {
          ui.placingId = (ui.placingId === sel.id) ? null : sel.id;
          renderAll();
        });
      }

      var btnEdit = elTouchBar.querySelector('#pmz-ib-tbar-edit');
      if (btnEdit) {
        btnEdit.addEventListener('click', function () {
          setActiveTab('editor');
          var editBox = elPanelEditor.querySelector('#pmz-ib-edit-text');
          if (editBox) {
            editBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
      }

      var btnClose = elTouchBar.querySelector('#pmz-ib-tbar-close');
      if (btnClose) {
        btnClose.addEventListener('click', function () {
          ui.selectedId = null;
          if (ui.placingId === sel.id) ui.placingId = null;
          hideDropPreview();
          renderAll();
        });
      }
    }

    function findItemById(id) {
      for (var i = 0; i < state.items.length; i++) {
        if (state.items[i].id === id) return state.items[i];
      }
      return null;
    }

    /* ----------------------------------------------------------------------
       Sidebar Panels Rendering
       ---------------------------------------------------------------------- */
    function renderEditorPanel() {
      var unplaced = state.items.filter(function (it) { return !it.placed; });
      var selected = ui.selectedId ? findItemById(ui.selectedId) : null;

      var tierOptions = '<option value="tray">У нерозміщені</option>';
      for (var t = 0; t < TIERS; t++) {
        tierOptions += '<option value="' + t + '">Шар ' + (t + 1) + ' (авто)</option>';
      }

      var swatchHtml = '';
      for (var c = 0; c < COLOR_SWATCHES.length; c++) {
        var sw = COLOR_SWATCHES[c];
        swatchHtml +=
          '<button type="button" class="pmz-ib-swatch' + (ui.newColor === sw.value ? ' is-active' : '') + '"' +
          ' data-new-color="' + sw.value + '" title="' + sw.label + '" style="background:' + sw.value + ';"></button>';
      }

      var trayHtml = '';
      if (unplaced.length === 0) {
        trayHtml = '<div class="pmz-ib-empty">Немає нерозміщених записів.</div>';
      } else {
        for (var u = 0; u < unplaced.length; u++) {
          var uit = unplaced[u];
          trayHtml +=
            '<div class="pmz-ib-tray-chip' + (ui.placingId === uit.id ? ' is-placing' : '') + '" data-tray-id="' + escapeHtml(uit.id) + '" title="Перетягніть на айсберг або клікніть, щоб вибрати клітинку">' +
            '  <span>' + escapeHtml(uit.text) + '</span>' +
            '  <button type="button" class="pmz-ib-tray-del" data-tray-del="' + escapeHtml(uit.id) + '" aria-label="Видалити">&times;</button>' +
            '</div>';
        }
      }

      var inspectorHtml = '';
      if (selected) {
        var selColSpan = getColSpan(selected.text, selected.size);
        var selSwatches = '';
        for (var sc = 0; sc < COLOR_SWATCHES.length; sc++) {
          var ssw = COLOR_SWATCHES[sc];
          selSwatches +=
            '<button type="button" class="pmz-ib-swatch' + ((selected.color || '#ffffff').toLowerCase() === ssw.value ? ' is-active' : '') + '"' +
            ' data-edit-color="' + ssw.value + '" title="' + ssw.label + '" style="background:' + ssw.value + ';"></button>';
        }
        inspectorHtml =
          '<div class="pmz-ib-box">' +
          '  <h4 class="pmz-ib-box-title">Обраний запис <span style="font-size:11px;color:#9ba3ad;font-weight:400;">' + (selected.placed ? ('Шар ' + formatDepth(selected.tier, selected.subRow)) : 'нерозміщений') + '</span></h4>' +
          '  <div class="pmz-ib-field">' +
          '    <label class="pmz-ib-label" for="pmz-ib-edit-text">Текст</label>' +
          '    <input type="text" id="pmz-ib-edit-text" class="pmz-ib-input" value="' + escapeHtml(selected.text) + '">' +
          '  </div>' +
          '  <div class="pmz-ib-row">' +
          '    <div class="pmz-ib-field">' +
          '      <label class="pmz-ib-label" for="pmz-ib-edit-size">Розмір</label>' +
          '      <select id="pmz-ib-edit-size" class="pmz-ib-select">' +
          '        <option value="sm"' + (selected.size === 'sm' ? ' selected' : '') + '>Малий</option>' +
          '        <option value="md"' + (selected.size === 'md' ? ' selected' : '') + '>Звичайний</option>' +
          '        <option value="lg"' + (selected.size === 'lg' ? ' selected' : '') + '>Великий (2 рядки)</option>' +
          '      </select>' +
          '    </div>' +
          '    <div class="pmz-ib-field">' +
          '      <span class="pmz-ib-label">Колір</span>' +
          '      <div class="pmz-ib-colors">' + selSwatches + '</div>' +
          '    </div>' +
          '  </div>' +
          (selected.placed
            ? ('  <div class="pmz-ib-coord-grid">' +
               '    <div class="pmz-ib-field">' +
               '      <label class="pmz-ib-label" for="pmz-ib-edit-tier">Шар (1–8)</label>' +
               '      <input type="number" id="pmz-ib-edit-tier" class="pmz-ib-input" min="1" max="8" value="' + (selected.tier + 1) + '">' +
               '    </div>' +
               '    <div class="pmz-ib-field">' +
               '      <label class="pmz-ib-label" for="pmz-ib-edit-sub">Підр. (1–8)</label>' +
               '      <input type="number" id="pmz-ib-edit-sub" class="pmz-ib-input" min="1" max="' + (SUB_ROWS - getRowSpan(selected.size) + 1) + '" value="' + (selected.subRow + 1) + '">' +
               '    </div>' +
               '    <div class="pmz-ib-field">' +
               '      <label class="pmz-ib-label" for="pmz-ib-edit-col">Кол. (1–' + (COLS - selColSpan + 1) + ')</label>' +
               '      <input type="number" id="pmz-ib-edit-col" class="pmz-ib-input" min="1" max="' + (COLS - selColSpan + 1) + '" value="' + (selected.col + 1) + '">' +
               '    </div>' +
               '  </div>' +
               '  <div class="pmz-ib-nudge-row">' +
               '    <button type="button" class="pmz-ib-btn sm" data-nudge="up" title="На 1 підрівень вище">↑ Вище</button>' +
               '    <button type="button" class="pmz-ib-btn sm" data-nudge="down" title="На 1 підрівень нижче">↓ Нижче</button>' +
               '    <button type="button" class="pmz-ib-btn sm" data-nudge="left" title="На 1 клітинку ліворуч">← Ліво</button>' +
               '    <button type="button" class="pmz-ib-btn sm" data-nudge="right" title="На 1 клітинку праворуч">→ Право</button>' +
               '  </div>')
            : '') +
          '  <div class="pmz-ib-row">' +
          '    <button type="button" class="pmz-ib-btn sm primary" id="pmz-ib-edit-apply">Зберегти</button>' +
          (selected.placed
            ? '    <button type="button" class="pmz-ib-btn sm" id="pmz-ib-edit-move-tap">Переставити</button>' +
              '    <button type="button" class="pmz-ib-btn sm" id="pmz-ib-edit-unplace">Зняти</button>'
            : '    <button type="button" class="pmz-ib-btn sm" id="pmz-ib-edit-place">Розмістити</button>') +
          '    <button type="button" class="pmz-ib-btn sm danger" id="pmz-ib-edit-delete">Видалити</button>' +
          '  </div>' +
          '</div>';
      }

      elPanelEditor.innerHTML =
        '<form class="pmz-ib-box" id="pmz-ib-add-form">' +
        '  <h4 class="pmz-ib-box-title">Додати запис</h4>' +
        '  <div class="pmz-ib-field">' +
        '    <label class="pmz-ib-label" for="pmz-ib-new-text">Слово або речення</label>' +
        '    <input type="text" id="pmz-ib-new-text" class="pmz-ib-input" placeholder="Наприклад: MGS, Хрущовка..." autocomplete="off">' +
        '  </div>' +
        '  <div class="pmz-ib-row">' +
        '    <div class="pmz-ib-field">' +
        '      <label class="pmz-ib-label" for="pmz-ib-new-target">Куди додати</label>' +
        '      <select id="pmz-ib-new-target" class="pmz-ib-select">' + tierOptions + '</select>' +
        '    </div>' +
        '    <div class="pmz-ib-field">' +
        '      <label class="pmz-ib-label" for="pmz-ib-new-size">Розмір</label>' +
        '      <select id="pmz-ib-new-size" class="pmz-ib-select">' +
        '        <option value="sm"' + (ui.newSize === 'sm' ? ' selected' : '') + '>Малий</option>' +
        '        <option value="md"' + (ui.newSize === 'md' ? ' selected' : '') + '>Звичайний</option>' +
        '        <option value="lg"' + (ui.newSize === 'lg' ? ' selected' : '') + '>Великий</option>' +
        '      </select>' +
        '    </div>' +
        '  </div>' +
        '  <div class="pmz-ib-field">' +
        '    <span class="pmz-ib-label">Колір тексту</span>' +
        '    <div class="pmz-ib-colors">' + swatchHtml + '</div>' +
        '  </div>' +
        '  <button type="submit" class="pmz-ib-btn primary">+ Додати на айсберг</button>' +
        '</form>' +
        inspectorHtml +
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Нерозміщені <span>' + unplaced.length + '</span></h4>' +
        '  <div class="pmz-ib-tray-list" id="pmz-ib-tray-list">' + trayHtml + '</div>' +
        '</div>' +
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Дії з айсбергом</h4>' +
        '  <div class="pmz-ib-row">' +
        '    <button type="button" class="pmz-ib-btn sm" id="pmz-ib-reset-preset">Базовий PMZ</button>' +
        '    <button type="button" class="pmz-ib-btn sm danger" id="pmz-ib-clear-all">Очистити все</button>' +
        '  </div>' +
        '</div>';

      wireEditorEvents();
    }

    function wireEditorEvents() {
      var addForm = elPanelEditor.querySelector('#pmz-ib-add-form');
      var newText = elPanelEditor.querySelector('#pmz-ib-new-text');
      var newTarget = elPanelEditor.querySelector('#pmz-ib-new-target');
      var newSize = elPanelEditor.querySelector('#pmz-ib-new-size');

      if (newSize) {
        newSize.addEventListener('change', function () { ui.newSize = newSize.value; });
      }
      elPanelEditor.querySelectorAll('[data-new-color]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          ui.newColor = btn.getAttribute('data-new-color');
          elPanelEditor.querySelectorAll('[data-new-color]').forEach(function (b) {
            b.classList.toggle('is-active', b === btn);
          });
        });
      });

      if (addForm) {
        addForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var txt = (newText.value || '').trim();
          if (!txt) {
            showToast('Введіть текст запису.', 'error');
            newText.focus();
            return;
          }
          if (ui.mergePreviewActive) {
            ui.mergePreviewActive = false;
          }

          var size = newSize ? newSize.value : 'md';
          var target = newTarget ? newTarget.value : 'tray';
          var newItem = {
            id: generateId(),
            text: txt,
            size: size,
            color: ui.newColor || '#ffffff',
            placed: false,
            tier: 0,
            subRow: 0,
            col: 0
          };

          if (target !== 'tray') {
            var tierNum = parseInt(target, 10);
            var grid = buildOccupancyGrid(state.items);
            var cSpan = getColSpan(txt, size);
            var rSpan = getRowSpan(size);
            var slot = findNearestFreeSlot(grid, tierNum * SUB_ROWS, Math.floor((COLS - cSpan) / 2), cSpan, rSpan, null, tierNum);
            if (slot) {
              newItem.placed = true;
              newItem.tier = slot.tier;
              newItem.subRow = slot.subRow;
              newItem.col = slot.col;
            } else {
              showToast('У Шарі ' + (tierNum + 1) + ' немає вільних клітинок — додано в «Нерозміщені».', 'info');
            }
          }

          state.items.push(newItem);
          ui.selectedId = newItem.id;
          if (!newItem.placed) ui.placingId = newItem.id;
          persistState();
          refreshMergeResult();
          renderAll();
          if (newItem.placed) {
            showToast('Додано «' + txt + '» на Шар ' + formatDepth(newItem.tier, newItem.subRow) + '.', '');
          }
        });
      }

      // Unplaced tray chips
      elPanelEditor.querySelectorAll('[data-tray-del]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var id = btn.getAttribute('data-tray-del');
          deleteItemById(id);
        });
      });

      elPanelEditor.querySelectorAll('[data-tray-id]').forEach(function (chip) {
        chip.addEventListener('pointerdown', function (e) {
          if (e.target.closest('[data-tray-del]')) return;
          if (e.button !== 0) return;
          var id = chip.getAttribute('data-tray-id');
          startDrag(e, id, true);
        });
        chip.addEventListener('click', function (e) {
          if (e.target.closest('[data-tray-del]')) return;
          if (dragState && dragState.moved) return;
          var id = chip.getAttribute('data-tray-id');
          ui.placingId = (ui.placingId === id) ? null : id;
          ui.selectedId = id;
          renderAll();
          if (ui.placingId && window.innerWidth <= 1080) {
            elBoard.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });

      // Selected item inspector events
      var selected = ui.selectedId ? findItemById(ui.selectedId) : null;
      if (selected) {
        var editText = elPanelEditor.querySelector('#pmz-ib-edit-text');
        var editSize = elPanelEditor.querySelector('#pmz-ib-edit-size');
        var editTier = elPanelEditor.querySelector('#pmz-ib-edit-tier');
        var editSub = elPanelEditor.querySelector('#pmz-ib-edit-sub');
        var editCol = elPanelEditor.querySelector('#pmz-ib-edit-col');
        var chosenColor = selected.color || '#ffffff';

        elPanelEditor.querySelectorAll('[data-edit-color]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            chosenColor = btn.getAttribute('data-edit-color');
            selected.color = chosenColor;
            persistState();
            renderBoard();
            elPanelEditor.querySelectorAll('[data-edit-color]').forEach(function (b) {
              b.classList.toggle('is-active', b === btn);
            });
          });
        });

        var btnApply = elPanelEditor.querySelector('#pmz-ib-edit-apply');
        if (btnApply) {
          btnApply.addEventListener('click', function () {
            var nextText = (editText.value || '').trim();
            if (!nextText) {
              showToast('Текст не може бути порожнім.', 'error');
              return;
            }
            var nextSize = editSize.value;
            var nextTier = editTier ? clamp(parseInt(editTier.value, 10) - 1 || 0, 0, TIERS - 1) : selected.tier;
            var nextSub = editSub ? clamp(parseInt(editSub.value, 10) - 1 || 0, 0, SUB_ROWS - getRowSpan(nextSize)) : selected.subRow;
            var cSpan = getColSpan(nextText, nextSize);
            var rSpan = getRowSpan(nextSize);
            var nextCol = editCol ? clamp(parseInt(editCol.value, 10) - 1 || 0, 0, COLS - cSpan) : clamp(selected.col, 0, COLS - cSpan);

            if (selected.placed) {
              var grid = buildOccupancyGrid(state.items, selected.id);
              if (!canPlaceOnGrid(grid, nextTier, nextSub, nextCol, cSpan, rSpan, selected.id)) {
                // Try shifting horizontally on the same row before rejecting
                var alt = findNearestFreeSlot(grid, tierSubToDepth(nextTier, nextSub), nextCol, cSpan, rSpan, selected.id, nextTier);
                if (alt && tierSubToDepth(alt.tier, alt.subRow) === tierSubToDepth(nextTier, nextSub)) {
                  nextCol = alt.col;
                } else {
                  showToast('У цій позиції текст накладається на інший запис. Оберіть вільні клітинки.', 'error');
                  return;
                }
              }
              selected.tier = nextTier;
              selected.subRow = nextSub;
              selected.col = nextCol;
            }
            selected.text = nextText;
            selected.size = nextSize;
            selected.color = chosenColor;
            persistState();
            refreshMergeResult();
            renderAll();
            showToast('Запис оновлено.', '');
          });
        }

        elPanelEditor.querySelectorAll('[data-nudge]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var dir = btn.getAttribute('data-nudge');
            nudgeItem(selected, dir);
          });
        });

        var btnMoveTap = elPanelEditor.querySelector('#pmz-ib-edit-move-tap');
        if (btnMoveTap) {
          btnMoveTap.addEventListener('click', function () {
            ui.placingId = selected.id;
            renderAll();
            if (window.innerWidth <= 1080) {
              elBoard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          });
        }

        var btnUnplace = elPanelEditor.querySelector('#pmz-ib-edit-unplace');
        if (btnUnplace) {
          btnUnplace.addEventListener('click', function () {
            selected.placed = false;
            persistState();
            refreshMergeResult();
            renderAll();
          });
        }

        var btnPlace = elPanelEditor.querySelector('#pmz-ib-edit-place');
        if (btnPlace) {
          btnPlace.addEventListener('click', function () {
            ui.placingId = selected.id;
            renderAll();
            if (window.innerWidth <= 1080) {
              elBoard.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          });
        }

        var btnDelete = elPanelEditor.querySelector('#pmz-ib-edit-delete');
        if (btnDelete) {
          btnDelete.addEventListener('click', function () {
            deleteItemById(selected.id);
          });
        }
      }

      var btnReset = elPanelEditor.querySelector('#pmz-ib-reset-preset');
      if (btnReset) {
        btnReset.addEventListener('click', function () {
          if (!window.confirm('Повернути базовий PMZ айсберг? Поточні незбережені зміни буде замінено.')) return;
          state = createDefaultState();
          ui.selectedId = null;
          ui.placingId = null;
          ui.mergePreviewActive = false;
          persistState();
          refreshMergeResult();
          renderAll();
          showToast('Відновлено базовий PMZ айсберг.', '');
        });
      }

      var btnClear = elPanelEditor.querySelector('#pmz-ib-clear-all');
      if (btnClear) {
        btnClear.addEventListener('click', function () {
          if (!window.confirm('Очистити всі написи з айсберга?')) return;
          state.items = [];
          ui.selectedId = null;
          ui.placingId = null;
          ui.mergePreviewActive = false;
          persistState();
          refreshMergeResult();
          renderAll();
          showToast('Айсберг очищено.', 'info');
        });
      }
    }

    function nudgeItem(item, dir) {
      if (!item || !item.placed) return;
      var cSpan = getColSpan(item.text, item.size);
      var rSpan = getRowSpan(item.size);
      var depth = tierSubToDepth(item.tier, item.subRow);
      var nextDepth = depth;
      var nextCol = item.col;

      if (dir === 'up') nextDepth = depth - 1;
      else if (dir === 'down') nextDepth = depth + 1;
      else if (dir === 'left') nextCol = item.col - 1;
      else if (dir === 'right') nextCol = item.col + 1;

      if (nextDepth < 0 || nextDepth >= TOTAL_DEPTHS || nextCol < 0 || nextCol + cSpan > COLS) {
        showToast('Далі межа айсберга.', 'error');
        return;
      }
      var ts = depthToTierSub(nextDepth);
      if (ts.subRow + rSpan > SUB_ROWS) {
        // Skip crossing a tier boundary with a 2-row item
        nextDepth = dir === 'down' ? (ts.tier + 1) * SUB_ROWS : ts.tier * SUB_ROWS + (SUB_ROWS - rSpan);
        if (nextDepth < 0 || nextDepth >= TOTAL_DEPTHS) return;
        ts = depthToTierSub(nextDepth);
      }

      var grid = buildOccupancyGrid(state.items, item.id);
      if (!canPlaceOnGrid(grid, ts.tier, ts.subRow, nextCol, cSpan, rSpan, item.id)) {
        showToast('Сусідня клітинка зайнята іншим текстом.', 'error');
        return;
      }
      item.tier = ts.tier;
      item.subRow = ts.subRow;
      item.col = nextCol;
      persistState();
      refreshMergeResult();
      renderAll();
    }

    function deleteItemById(id) {
      state.items = state.items.filter(function (it) { return it.id !== id; });
      if (ui.selectedId === id) ui.selectedId = null;
      if (ui.placingId === id) ui.placingId = null;
      persistState();
      refreshMergeResult();
      renderAll();
    }

    /* ----------------------------------------------------------------------
       File Import / Export Panel
       ---------------------------------------------------------------------- */
    function renderFilePanel() {
      elPanelFile.innerHTML =
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Інформація про айсберг</h4>' +
        '  <div class="pmz-ib-field">' +
        '    <label class="pmz-ib-label" for="pmz-ib-meta-title">Назва</label>' +
        '    <input type="text" id="pmz-ib-meta-title" class="pmz-ib-input" value="' + escapeHtml(state.title || 'PMZ Айсберг') + '">' +
        '  </div>' +
        '  <div class="pmz-ib-field">' +
        '    <label class="pmz-ib-label" for="pmz-ib-meta-author">Автор (твій нік)</label>' +
        '    <input type="text" id="pmz-ib-meta-author" class="pmz-ib-input" value="' + escapeHtml(state.author || '') + '" placeholder="Наприклад: Платон">' +
        '  </div>' +
        '</div>' +
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Файл основи вікі</h4>' +
        '  <p style="margin:0;font-size:12px;color:#9ba3ad;line-height:1.45;">Зберігає поточний айсберг як новий базовий для всіх гравців. Замініть файл <code>base_iceberg_data.js</code> у кореневій папці <code>PMZ_Wiki/</code>.</p>' +
        '  <button type="button" class="pmz-ib-btn primary" id="pmz-ib-save-base-js">Записати файл основи (base_iceberg_data.js)</button>' +
        '</div>' +
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Експорт</h4>' +
        '  <p style="margin:0;font-size:12px;color:#9ba3ad;line-height:1.45;">Зберігає точні координати (шар, підрівень, колонку) кожного слова та речення у файл <code>.json</code>.</p>' +
        '  <button type="button" class="pmz-ib-btn" id="pmz-ib-export-json">Завантажити файл (.json)</button>' +
        '  <button type="button" class="pmz-ib-btn" id="pmz-ib-export-png">Зберегти зображення (.png)</button>' +
        '</div>' +
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Імпорт (замінити поточний)</h4>' +
        '  <div class="pmz-ib-dropzone" id="pmz-ib-import-dropzone">' +
        '    Натисніть або перетягніть сюди <b>.json</b> файл айсберга' +
        '    <input type="file" id="pmz-ib-import-input" accept=".json,application/json" style="display:none;">' +
        '  </div>' +
        '</div>';

      var metaTitle = elPanelFile.querySelector('#pmz-ib-meta-title');
      var metaAuthor = elPanelFile.querySelector('#pmz-ib-meta-author');
      metaTitle.addEventListener('input', function () {
        state.title = metaTitle.value;
        persistState();
      });
      metaAuthor.addEventListener('input', function () {
        state.author = metaAuthor.value;
        persistState();
      });

      elPanelFile.querySelector('#pmz-ib-save-base-js').addEventListener('click', function (e) {
        saveBaseIcebergFile(e.shiftKey);
      });
      elPanelFile.querySelector('#pmz-ib-export-json').addEventListener('click', exportCurrentJson);
      elPanelFile.querySelector('#pmz-ib-export-png').addEventListener('click', exportCurrentPng);

      var dz = elPanelFile.querySelector('#pmz-ib-import-dropzone');
      var fileInput = elPanelFile.querySelector('#pmz-ib-import-input');
      dz.addEventListener('click', function () { fileInput.click(); });
      dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('is-over'); });
      dz.addEventListener('dragleave', function () { dz.classList.remove('is-over'); });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('is-over');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleImportReplaceFile(e.dataTransfer.files[0]);
        }
      });
      fileInput.addEventListener('change', function () {
        if (fileInput.files && fileInput.files[0]) {
          handleImportReplaceFile(fileInput.files[0]);
          fileInput.value = '';
        }
      });
    }

    async function saveBaseIcebergFile(forcePicker) {
      var itemsToSave = getDisplayedItems();
      var now = Date.now();
      var payload = buildPayloadObject(state, itemsToSave, now);
      var fileContent =
        '/** PMZ Craft Wiki - Saved Base Iceberg Data (Auto-loaded on startup) */\n' +
        'window.PMZ_BASE_ICEBERG_DATA = ' + JSON.stringify(payload, null, 2) + ';\n';

      if (typeof window.showSaveFilePicker === 'function') {
        try {
          var handle = forcePicker ? null : ui.baseFileHandle;
          if (!handle) {
            handle = await window.showSaveFilePicker({
              id: 'pmz-base-iceberg-data',
              suggestedName: 'base_iceberg_data.js',
              types: [
                {
                  description: 'PMZ Base Iceberg File (base_iceberg_data.js)',
                  accept: { 'application/javascript': ['.js'] }
                }
              ]
            });
          }
          var writable = await handle.createWritable();
          await writable.write(fileContent);
          await writable.close();

          ui.baseFileHandle = handle;
          window.PMZ_BASE_ICEBERG_DATA = payload;
          state.savedAt = now;
          persistState();
          showToast('Збережено у файл основи ' + handle.name + ' (' + payload.items.length + ' записів).', '');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') {
            showToast('Збереження скасовано.', 'info');
            return;
          }
        }
      }

      window.PMZ_BASE_ICEBERG_DATA = payload;
      state.savedAt = now;
      persistState();
      downloadFile(fileContent, 'base_iceberg_data.js', 'application/javascript;charset=utf-8');
      showToast('Завантажено base_iceberg_data.js — замініть ним файл у корені папки PMZ_Wiki/.', '');
    }

    function exportCurrentJson() {
      var slug = (state.author || 'pmz').trim().replace(/[^a-zA-Z0-9а-яА-ЯіІїЇєЄґҐ_-]+/g, '_');
      var fname = 'pmz-iceberg-' + (slug || 'export') + '.json';
      downloadFile(serializeIceberg(state), fname, 'application/json;charset=utf-8');
      showToast('Експортовано файл ' + fname, '');
    }

    function exportCurrentPng() {
      var items = getDisplayedItems();
      var img = new Image();
      img.onload = function () {
        try {
          var W = 1160;
          var H = 2048;
          var canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = H;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, W, H);

          // Optional grid lines if currently shown
          if (isEditMode() && ui.showGrid) {
            ctx.strokeStyle = 'rgba(255,255,255,0.16)';
            ctx.lineWidth = 1;
            for (var t = 0; t < TIERS; t++) {
              var b = TIER_BOUNDS[t];
              var y0 = (b.top / 100) * H;
              var y1 = (b.bottom / 100) * H;
              var subH = (y1 - y0) / SUB_ROWS;
              for (var s = 1; s < SUB_ROWS; s++) {
                ctx.beginPath();
                ctx.moveTo(0, y0 + s * subH);
                ctx.lineTo(W, y0 + s * subH);
                ctx.stroke();
              }
            }
            for (var c = 1; c < COLS; c++) {
              var x = (c / COLS) * W;
              ctx.beginPath();
              ctx.moveTo(x, 0);
              ctx.lineTo(x, H);
              ctx.stroke();
            }
          }

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (!it.placed) continue;
            var cSpan = getColSpan(it.text, it.size);
            var rSpan = getRowSpan(it.size);
            var box = getCellRectPercent(it.tier, it.subRow, it.col, cSpan, rSpan);
            var cx = ((box.left + box.width / 2) / 100) * W;
            var cy = ((box.top + box.height / 2) / 100) * H;
            var fontPx = it.size === 'lg' ? Math.round(W * 0.051) : (it.size === 'sm' ? Math.round(W * 0.015) : Math.round(W * 0.0185));
            ctx.font = fontPx + 'px "MinecraftSeven", "Segoe UI", Arial, sans-serif';
            ctx.lineWidth = Math.max(3, Math.round(fontPx * 0.16));
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
            ctx.strokeText(it.text, cx, cy);
            ctx.fillStyle = it.color || '#ffffff';
            ctx.fillText(it.text, cx, cy);
          }

          var url = canvas.toDataURL('image/png');
          var a = document.createElement('a');
          a.href = url;
          a.download = 'pmz-iceberg.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast('Зображення pmz-iceberg.png збережено.', '');
        } catch (err) {
          showToast('Експорт PNG у браузері працює через веб-сервер (GitHub Pages / localhost), а локально через file:// браузер блокує canvas.', 'error');
        }
      };
      img.onerror = function () {
        showToast('Не вдалося завантажити фонове зображення для PNG.', 'error');
      };
      img.src = 'images/iceberg-bg.png';
    }

    function handleImportReplaceFile(file) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var imported = parseImportedJson(reader.result, file.name);
          state.title = imported.title;
          state.author = imported.author;
          state.items = imported.items;
          ui.selectedId = null;
          ui.placingId = null;
          ui.mergePreviewActive = false;
          persistState();
          refreshMergeResult();
          renderAll();
          showToast('Імпортовано «' + imported.title + '» (' + imported.items.length + ' записів).', '');
        } catch (err) {
          showToast(err.message || 'Помилка читання файлу.', 'error');
        }
      };
      reader.readAsText(file, 'utf-8');
    }

    /* ----------------------------------------------------------------------
       Consensus / Averaging Panel
       ---------------------------------------------------------------------- */
    function renderMergePanel() {
      var basePlacedCount = state.items.filter(function (i) { return i.placed; }).length;
      var playersHtml =
        '<div class="pmz-ib-player-row is-base">' +
        '  <div class="pmz-ib-player-info">' +
        '    <span class="pmz-ib-player-name">Основний: ' + escapeHtml(state.author || 'Поточний') + '</span>' +
        '  </div>' +
        '  <span class="pmz-ib-player-meta">' + basePlacedCount + ' шт.</span>' +
        '</div>';

      for (var i = 0; i < ui.playerFiles.length; i++) {
        var pf = ui.playerFiles[i];
        var pCount = pf.items.filter(function (it) { return it.placed; }).length;
        playersHtml +=
          '<div class="pmz-ib-player-row">' +
          '  <label class="pmz-ib-player-info" style="cursor:pointer;">' +
          '    <input type="checkbox" data-merge-toggle="' + escapeHtml(pf.uid) + '"' + (pf.enabled ? ' checked' : '') + '>' +
          '    <span class="pmz-ib-player-name" title="' + escapeHtml(pf.fileName) + '">' + escapeHtml(pf.author) + '</span>' +
          '  </label>' +
          '  <span class="pmz-ib-player-meta">' + pCount + ' шт.</span>' +
          '  <button type="button" class="pmz-ib-tray-del" data-merge-remove="' + escapeHtml(pf.uid) + '" aria-label="Прибрати">&times;</button>' +
          '</div>';
      }

      var diffHtml = '';
      var hasActivePlayers = ui.mergeResult && ui.mergeResult.activePlayerCount > 0;
      if (!hasActivePlayers) {
        diffHtml = '<div class="pmz-ib-empty">Додайте хоча б один .json файл іншого гравця, щоб побачити середній результат.</div>';
      } else {
        var movedCount = 0;
        var newCount = 0;
        var sameCount = 0;
        var rowsHtml = '';

        for (var d = 0; d < ui.mergeResult.diffs.length; d++) {
          var df = ui.mergeResult.diffs[d];
          var cls = '';
          var deltaLabel = 'без змін';
          var deltaCls = 'same';
          var subLine = '';

          if (!df.inBase) {
            newCount++;
            cls = ' is-new';
            deltaLabel = 'НОВЕ';
            deltaCls = 'is-new';
            subLine = 'Додано на Шар ' + formatDepth(df.finalTier, df.finalSubRow);
          } else if (df.delta < 0) {
            movedCount++;
            cls = ' moved-up';
            deltaLabel = '↑ ' + Math.abs(df.delta) + ' підр.';
            deltaCls = 'up';
            var bts1 = depthToTierSub(df.baseDepth);
            subLine = 'Шар ' + formatDepth(bts1.tier, bts1.subRow) + ' → ' + formatDepth(df.finalTier, df.finalSubRow);
          } else if (df.delta > 0) {
            movedCount++;
            cls = ' moved-down';
            deltaLabel = '↓ ' + df.delta + ' підр.';
            deltaCls = 'down';
            var bts2 = depthToTierSub(df.baseDepth);
            subLine = 'Шар ' + formatDepth(bts2.tier, bts2.subRow) + ' → ' + formatDepth(df.finalTier, df.finalSubRow);
          } else {
            sameCount++;
            var bts3 = depthToTierSub(df.baseDepth);
            subLine = 'Шар ' + formatDepth(bts3.tier, bts3.subRow);
          }

          if (df.nudged) {
            subLine += ' (розведено колізію)';
          }

          rowsHtml +=
            '<div class="pmz-ib-diff-item' + cls + '">' +
            '  <div class="pmz-ib-diff-head">' +
            '    <span class="pmz-ib-diff-text" title="' + escapeHtml(df.text) + '">' + escapeHtml(df.text) + '</span>' +
            '    <span class="pmz-ib-diff-delta ' + deltaCls + '">' + deltaLabel + '</span>' +
            '  </div>' +
            '  <div class="pmz-ib-diff-sub">' + subLine + ' • голосів: ' + df.samples.length + '</div>' +
            '</div>';
        }

        diffHtml =
          '<div style="font-size:11.5px;color:#b8c0cb;">Зсунуто: <b>' + movedCount + '</b> • Без змін: <b>' + sameCount + '</b>' + (newCount ? ' • Нових: <b>' + newCount + '</b>' : '') + '</div>' +
          '<div class="pmz-ib-diff-list">' + rowsHtml + '</div>';
      }

      elPanelMerge.innerHTML =
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Файли для усереднення</h4>' +
        '  <p style="margin:0;font-size:11.5px;color:#9ba3ad;line-height:1.45;">Завантажте .json айсберги гравців. Для кожного запису знайдеться середня глибина між вами (із захистом від накладань).</p>' +
        '  <div class="pmz-ib-dropzone" id="pmz-ib-merge-dropzone">' +
        '    + Додати файл(и) гравців (<b>.json</b>)' +
        '    <input type="file" id="pmz-ib-merge-input" accept=".json,application/json" multiple style="display:none;">' +
        '  </div>' +
        '  <div class="pmz-ib-player-list">' + playersHtml + '</div>' +
        '  <label class="pmz-ib-check">' +
        '    <input type="checkbox" id="pmz-ib-merge-include-new"' + (ui.mergeIncludeNew ? ' checked' : '') + '>' +
        '    <span>Включати нові записи від гравців</span>' +
        '  </label>' +
        '  <div class="pmz-ib-field">' +
        '    <label class="pmz-ib-label" for="pmz-ib-merge-tie">Округлення при .5</label>' +
        '    <select id="pmz-ib-merge-tie" class="pmz-ib-select">' +
        '      <option value="base"' + (ui.mergeTieMode === 'base' ? ' selected' : '') + '>У бік основного айсберга</option>' +
        '      <option value="round"' + (ui.mergeTieMode === 'round' ? ' selected' : '') + '>Стандартне (Math.round)</option>' +
        '    </select>' +
        '  </div>' +
        '</div>' +
        '<div class="pmz-ib-box">' +
        '  <h4 class="pmz-ib-box-title">Результат розрахунку</h4>' +
        diffHtml +
        '  <button type="button" class="pmz-ib-btn discord' + (ui.mergePreviewActive ? ' is-active' : '') + '" id="pmz-ib-merge-preview"' + (hasActivePlayers ? '' : ' disabled') + '>' +
        (ui.mergePreviewActive ? 'Вимкнути перегляд' : 'Показати на айсбергу') +
        '  </button>' +
        '  <div class="pmz-ib-row">' +
        '    <button type="button" class="pmz-ib-btn sm primary" id="pmz-ib-merge-apply"' + (hasActivePlayers ? '' : ' disabled') + '>Застосувати</button>' +
        '    <button type="button" class="pmz-ib-btn sm" id="pmz-ib-merge-export"' + (hasActivePlayers ? '' : ' disabled') + '>Експорт JSON</button>' +
        '  </div>' +
        '</div>';

      wireMergeEvents();
    }

    function wireMergeEvents() {
      var dz = elPanelMerge.querySelector('#pmz-ib-merge-dropzone');
      var input = elPanelMerge.querySelector('#pmz-ib-merge-input');
      dz.addEventListener('click', function () { input.click(); });
      dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('is-over'); });
      dz.addEventListener('dragleave', function () { dz.classList.remove('is-over'); });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('is-over');
        if (e.dataTransfer.files && e.dataTransfer.files.length) {
          addPlayerFiles(e.dataTransfer.files);
        }
      });
      input.addEventListener('change', function () {
        if (input.files && input.files.length) {
          addPlayerFiles(input.files);
          input.value = '';
        }
      });

      elPanelMerge.querySelectorAll('[data-merge-toggle]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var uid = cb.getAttribute('data-merge-toggle');
          for (var i = 0; i < ui.playerFiles.length; i++) {
            if (ui.playerFiles[i].uid === uid) {
              ui.playerFiles[i].enabled = cb.checked;
              break;
            }
          }
          refreshMergeResult();
          renderAll();
        });
      });

      elPanelMerge.querySelectorAll('[data-merge-remove]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var uid = btn.getAttribute('data-merge-remove');
          ui.playerFiles = ui.playerFiles.filter(function (pf) { return pf.uid !== uid; });
          refreshMergeResult();
          renderAll();
        });
      });

      var cbNew = elPanelMerge.querySelector('#pmz-ib-merge-include-new');
      if (cbNew) {
        cbNew.addEventListener('change', function () {
          ui.mergeIncludeNew = cbNew.checked;
          refreshMergeResult();
          renderAll();
        });
      }

      var selTie = elPanelMerge.querySelector('#pmz-ib-merge-tie');
      if (selTie) {
        selTie.addEventListener('change', function () {
          ui.mergeTieMode = selTie.value;
          refreshMergeResult();
          renderAll();
        });
      }

      var btnPreview = elPanelMerge.querySelector('#pmz-ib-merge-preview');
      if (btnPreview) {
        btnPreview.addEventListener('click', function () {
          if (!ui.mergeResult || ui.mergeResult.activePlayerCount === 0) return;
          ui.mergePreviewActive = !ui.mergePreviewActive;
          renderAll();
        });
      }

      var btnApply = elPanelMerge.querySelector('#pmz-ib-merge-apply');
      if (btnApply) {
        btnApply.addEventListener('click', function () {
          if (!ui.mergeResult || ui.mergeResult.activePlayerCount === 0) return;
          state.items = ui.mergeResult.items.map(function (it) {
            return {
              id: it.id,
              text: it.text,
              size: it.size,
              color: it.color,
              placed: it.placed,
              tier: it.tier,
              subRow: it.subRow,
              col: it.col
            };
          });
          ui.mergePreviewActive = false;
          ui.playerFiles = [];
          ui.mergeResult = null;
          ui.selectedId = null;
          persistState();
          renderAll();
          showToast('Усереднений айсберг застосовано як основний.', '');
        });
      }

      var btnExport = elPanelMerge.querySelector('#pmz-ib-merge-export');
      if (btnExport) {
        btnExport.addEventListener('click', function () {
          if (!ui.mergeResult || ui.mergeResult.activePlayerCount === 0) return;
          var json = serializeIceberg(
            { title: (state.title || 'PMZ Айсберг') + ' (Усереднений)', author: 'Спільний' },
            ui.mergeResult.items
          );
          downloadFile(json, 'pmz-iceberg-consensus.json', 'application/json;charset=utf-8');
          showToast('Експортовано pmz-iceberg-consensus.json', '');
        });
      }
    }

    function addPlayerFiles(fileList) {
      var files = Array.prototype.slice.call(fileList);
      var pending = files.length;
      var added = 0;

      files.forEach(function (file) {
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var parsed = parseImportedJson(reader.result, file.name);
            ui.playerFiles.push({
              uid: generateId(),
              fileName: file.name,
              author: parsed.author,
              title: parsed.title,
              items: parsed.items,
              enabled: true
            });
            added++;
          } catch (err) {
            showToast('Файл «' + file.name + '»: ' + (err.message || 'помилка формату'), 'error');
          }
          pending--;
          if (pending === 0) {
            refreshMergeResult();
            if (added > 0) {
              ui.mergePreviewActive = true;
              showToast('Додано файлів гравців: ' + added + '. Увімкнено попередній перегляд.', 'info');
            }
            renderAll();
          }
        };
        reader.readAsText(file, 'utf-8');
      });
    }

    /* ----------------------------------------------------------------------
       Drag & Drop + Touch Auto-Scroll + Tap-to-Place Pointer Logic
       ---------------------------------------------------------------------- */
    function stopAutoScroll() {
      if (autoScrollRaf) {
        cancelAnimationFrame(autoScrollRaf);
        autoScrollRaf = null;
      }
    }

    function updateDragTarget(clientX, clientY) {
      if (!dragState) return;
      var offsetY = dragState.isTouch ? -38 : 0;
      var targetY = clientY + offsetY;

      if (dragState.ghostEl) {
        dragState.ghostEl.style.left = clientX + 'px';
        dragState.ghostEl.style.top = targetY + 'px';
      }

      var cSpan = getColSpan(dragState.item.text, dragState.item.size);
      var rSpan = getRowSpan(dragState.item.size);
      var cell = pointToCell(clientX, targetY, cSpan, rSpan);
      dragState.lastCell = cell;
      if (cell) {
        dragState.lastFits = showDropPreview(cell, dragState.item);
        if (dragState.ghostEl) {
          dragState.ghostEl.classList.toggle('is-blocked', !dragState.lastFits);
        }
      } else {
        dragState.lastFits = false;
        hideDropPreview();
        if (dragState.ghostEl) {
          dragState.ghostEl.classList.remove('is-blocked');
        }
      }
    }

    function tickAutoScroll() {
      if (!dragState || !dragState.moved) {
        stopAutoScroll();
        return;
      }
      var edge = 72;
      var cy = dragState.lastClientY;
      var speed = 0;
      if (cy < edge) {
        speed = -Math.ceil(((edge - cy) / edge) * 14);
      } else if (cy > window.innerHeight - edge) {
        speed = Math.ceil(((cy - (window.innerHeight - edge)) / edge) * 14);
      }
      if (speed !== 0) {
        window.scrollBy(0, speed);
        updateDragTarget(dragState.lastClientX, dragState.lastClientY);
        autoScrollRaf = requestAnimationFrame(tickAutoScroll);
      } else {
        stopAutoScroll();
      }
    }

    function startDrag(e, itemId, fromTray) {
      if (!isEditMode() || ui.mergePreviewActive) return;
      if (dragState) return;
      var item = findItemById(itemId);
      if (!item) return;

      dragState = {
        pointerId: e.pointerId,
        isTouch: e.pointerType === 'touch',
        itemId: itemId,
        item: item,
        fromTray: !!fromTray,
        startX: e.clientX,
        startY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        moved: false,
        ghostEl: null,
        sourceEl: fromTray ? null : elItemsLayer.querySelector('[data-item-id="' + CSS.escape(itemId) + '"]'),
        lastCell: null,
        lastFits: false
      };

      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    }

    function onPointerMove(e) {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      dragState.lastClientX = e.clientX;
      dragState.lastClientY = e.clientY;

      var dx = e.clientX - dragState.startX;
      var dy = e.clientY - dragState.startY;
      var threshold = dragState.isTouch ? 9 : 5;
      if (!dragState.moved) {
        if (Math.hypot(dx, dy) < threshold) return;
        dragState.moved = true;
        ui.placingId = null;
        elBoard.classList.add('is-dragging');
        if (dragState.sourceEl) dragState.sourceEl.classList.add('is-dragging-source');

        var ghost = document.createElement('div');
        ghost.className = 'pmz-ib-drag-ghost';
        ghost.textContent = dragState.item.text;
        document.body.appendChild(ghost);
        dragState.ghostEl = ghost;
      }

      if (dragState.isTouch && e.cancelable) {
        e.preventDefault();
      }

      updateDragTarget(e.clientX, e.clientY);

      if (e.clientY < 72 || e.clientY > window.innerHeight - 72) {
        if (!autoScrollRaf) autoScrollRaf = requestAnimationFrame(tickAutoScroll);
      } else {
        stopAutoScroll();
      }
    }

    function onPointerUp(e) {
      if (!dragState || (e && e.pointerId !== dragState.pointerId)) return;
      stopAutoScroll();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      var ds = dragState;
      dragState = null;

      elBoard.classList.remove('is-dragging');
      hideDropPreview();
      if (ds.sourceEl) ds.sourceEl.classList.remove('is-dragging-source');
      if (ds.ghostEl && ds.ghostEl.parentNode) ds.ghostEl.parentNode.removeChild(ds.ghostEl);

      if (!ds.moved) {
        if (!ds.fromTray) {
          ui.selectedId = ds.itemId;
          setActiveTab('editor');
          renderAll();
        }
        return;
      }

      if (ds.lastCell && ds.lastFits) {
        ds.item.placed = true;
        ds.item.tier = ds.lastCell.tier;
        ds.item.subRow = ds.lastCell.subRow;
        ds.item.col = ds.lastCell.col;
        ui.selectedId = ds.item.id;
        persistState();
        refreshMergeResult();
        renderAll();
      } else if (ds.lastCell && !ds.lastFits) {
        showToast('Не можна поставити поверх іншого тексту.', 'error');
      }
    }

    // Board pointer events (tap-to-place/move + drag existing items + hover coords)
    elBoard.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (!isEditMode()) {
        var viewItemEl = e.target.closest('.pmz-ib-item');
        if (viewItemEl) {
          var vId = viewItemEl.getAttribute('data-item-id');
          var vItem = findItemById(vId);
          if (vItem) {
            elCoords.textContent = vItem.text + ' • Шар ' + formatDepth(vItem.tier, vItem.subRow);
          }
        }
        return;
      }

      // Tap/Click-to-place or Tap-to-move mode has priority over selecting another item
      if (ui.placingId && !ui.mergePreviewActive) {
        var plItem = findItemById(ui.placingId);
        if (!plItem) { ui.placingId = null; return; }
        var cSpan = getColSpan(plItem.text, plItem.size);
        var rSpan = getRowSpan(plItem.size);
        var cell = pointToCell(e.clientX, e.clientY, cSpan, rSpan);
        if (cell) {
          var grid = buildOccupancyGrid(state.items, plItem.id);
          if (canPlaceOnGrid(grid, cell.tier, cell.subRow, cell.col, cSpan, rSpan, plItem.id)) {
            plItem.placed = true;
            plItem.tier = cell.tier;
            plItem.subRow = cell.subRow;
            plItem.col = cell.col;
            ui.selectedId = plItem.id;
            ui.placingId = null;
            hideDropPreview();
            persistState();
            refreshMergeResult();
            renderAll();
            showToast('Поставлено «' + plItem.text + '» на Шар ' + formatDepth(plItem.tier, plItem.subRow) + '.', '');
          } else {
            showToast('Ці клітинки зайняті іншим записом.', 'error');
          }
        }
        return;
      }

      var itemEl = e.target.closest('.pmz-ib-item');
      if (itemEl) {
        if (e.pointerType !== 'touch') e.preventDefault();
        var id = itemEl.getAttribute('data-item-id');
        if (ui.mergePreviewActive) {
          showToast('Вимкніть попередній перегляд усереднення, щоб перетягувати написи.', 'info');
          return;
        }
        startDrag(e, id, false);
      }
    });

    elBoard.addEventListener('pointermove', function (e) {
      if (dragState && dragState.moved) return;
      if (ui.placingId && !ui.mergePreviewActive) {
        var plItem = findItemById(ui.placingId);
        if (plItem) {
          var cell = pointToCell(e.clientX, e.clientY, getColSpan(plItem.text, plItem.size), getRowSpan(plItem.size));
          showDropPreview(cell, plItem);
          return;
        }
      }
      var hoverCell = pointToCell(e.clientX, e.clientY, 1, 1);
      if (hoverCell) {
        elCoords.textContent = 'Шар ' + (hoverCell.tier + 1) + ' • Підрівень ' + (hoverCell.subRow + 1) + ' • Кол. ' + (hoverCell.col + 1);
      }
    });

    elBoard.addEventListener('pointerleave', function () {
      if (!dragState) {
        hideDropPreview();
      }
    });

    // Escape cancels click-to-place
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && ui.placingId) {
        ui.placingId = null;
        hideDropPreview();
        renderAll();
      }
    });

    // Topbar buttons & sidebar tabs
    function setActiveTab(tabName) {
      ui.activeTab = tabName;
      rootEl.querySelectorAll('[data-ib-tab]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-ib-tab') === tabName);
      });
      elPanelEditor.classList.toggle('is-active', tabName === 'editor');
      elPanelFile.classList.toggle('is-active', tabName === 'file');
      elPanelMerge.classList.toggle('is-active', tabName === 'merge');
    }

    rootEl.querySelectorAll('[data-ib-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setMode(btn.getAttribute('data-ib-mode'));
      });
    });

    rootEl.querySelectorAll('[data-ib-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActiveTab(btn.getAttribute('data-ib-tab'));
      });
    });

    elPlacingCancel.addEventListener('click', function () {
      ui.placingId = null;
      hideDropPreview();
      renderAll();
    });

    rootEl.querySelectorAll('[data-ib-zoom]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextZoom = parseFloat(btn.getAttribute('data-ib-zoom')) || 1;
        ui.zoom = nextZoom;
        renderBoard();
      });
    });

    elToggleGrid.addEventListener('click', function () {
      ui.showGrid = !ui.showGrid;
      renderBoard();
    });

    elToggleRuler.addEventListener('click', function () {
      ui.showRuler = !ui.showRuler;
      renderBoard();
    });

    elQuickSaveBase.addEventListener('click', function (e) {
      saveBaseIcebergFile(e.shiftKey);
    });
    elQuickExport.addEventListener('click', exportCurrentJson);
    elQuickPng.addEventListener('click', exportCurrentPng);

    function renderAll() {
      renderBoard();
      renderEditorPanel();
      renderFilePanel();
      renderMergePanel();
    }

    initBoardGrid();
    renderAll();

    // Re-run once fonts are loaded so MinecraftSeven measurements are 100% accurate
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        state.items = sanitizeAndResolveItems(state.items);
        refreshMergeResult();
        renderBoard();
      });
    }
  }

  window.PMZIceberg = {
    createIcebergApp: createIcebergApp,
    computeConsensus: computeConsensus,
    parseImportedJson: parseImportedJson,
    TIER_BOUNDS: TIER_BOUNDS,
    TIERS: TIERS,
    SUB_ROWS: SUB_ROWS,
    COLS: COLS
  };
})();

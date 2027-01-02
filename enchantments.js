/* ==========================================================================
   PMZ Craft Wiki — Enchantments Hub Module
   1. Interactive Compatibility Map (pan/zoom, Spear + fixed Mace, conflicts)
   2. Item Directory with Interactive Build Simulator
   3. Editable Server Trading Hall Map (multi-trade villagers + base_trading_hall_data.js save)
   Zero external dependencies. Works 100% offline (file://) and on GitHub Pages.
   ========================================================================== */
(function (global) {
  'use strict';

  var LANG_STORAGE_KEY = 'pmz_ench_lang_mode';
  var TH_STORAGE_KEY = 'pmz_wiki_trading_hall_v1';
  var STAGE_W = 1620;
  var STAGE_H = 960;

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

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function generateSlotId() {
    return 'th_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function createEnchantmentsApp(container, options) {
    options = options || {};
    var DATA = global.PMZ_ENCHANTMENTS_DATA;
    if (!DATA) {
      container.innerHTML = '<div style="padding:16px;color:#fca5a5;">Помилка: не завантажено enchantments_data.js</div>';
      return;
    }

    // ==================== STATE ====================
    var initialTab = (options.initialTab || 'map').toLowerCase();
    if (['map', 'items', 'tradehall'].indexOf(initialTab) === -1) initialTab = 'map';

    var savedLang = 'java';
    try {
      if (localStorage.getItem(LANG_STORAGE_KEY) === 'bedrock') savedLang = 'bedrock';
    } catch (e) {}

    var state = {
      tab: initialTab,
      langMode: savedLang, // 'java' | 'bedrock'

      // Compatibility Map state
      cmap: {
        tx: 10,
        ty: 10,
        scale: 0.72,
        selectedType: null, // 'item' | 'ench' | null
        selectedId: null,
        search: '',
        fullscreen: false,
        dragging: false,
        dragStartX: 0,
        dragStartY: 0,
        dragOriginTx: 0,
        dragOriginTy: 0,
        moved: false,
        initialized: false
      },

      // Item Directory state
      dir: {
        category: 'all',
        search: '',
        showCurses: true,
        pickedByItem: {} // { [itemId]: [enchId, ...] }
      },

      // Trading Hall state
      th: {
        mode: 'view', // 'view' | 'edit'
        layoutMode: 'corridor', // 'corridor' | 'grid'
        search: '',
        filter: 'all', // 'all' | 'multi' | 'empty'
        highlightEnchId: null,
        showMissing: false,
        data: null,
        baseFileHandle: null
      }
    };

    // ==================== TRADING HALL DATA LOAD/SAVE ====================
    function getBaseTradingHallData() {
      if (global.PMZ_BASE_TRADING_HALL_DATA && Array.isArray(global.PMZ_BASE_TRADING_HALL_DATA.rows)) {
        return deepClone(global.PMZ_BASE_TRADING_HALL_DATA);
      }
      return {
        version: 1,
        savedAt: 0,
        title: 'Трейд-хол PMZ',
        subtitle: 'Дворядний коридор жителів-бібліотекарів',
        updatedAt: new Date().toISOString(),
        rows: [
          { id: 'top', name: 'Лівий / Верхній ряд', slots: [] },
          { id: 'bottom', name: 'Правий / Нижній ряд', slots: [] }
        ]
      };
    }

    function normalizeTradingHallData(raw) {
      if (!raw || !Array.isArray(raw.rows)) return getBaseTradingHallData();
      var out = {
        version: 1,
        savedAt: Number(raw.savedAt) || 0,
        title: String(raw.title || 'Трейд-хол PMZ'),
        subtitle: String(raw.subtitle || ''),
        updatedAt: String(raw.updatedAt || new Date().toISOString()),
        rows: raw.rows.map(function (row, rIdx) {
          var slots = Array.isArray(row.slots) ? row.slots : [];
          return {
            id: String(row.id || (rIdx === 0 ? 'top' : 'bottom')),
            name: String(row.name || (rIdx === 0 ? 'Верхній ряд' : 'Нижній ряд')),
            slots: slots.map(function (slot) {
              var trades = Array.isArray(slot.trades) ? slot.trades : [];
              return {
                id: String(slot.id || generateSlotId()),
                section: String(slot.section || ''),
                note: String(slot.note || ''),
                trades: trades
                  .filter(function (t) { return t && t.enchId && DATA.ENCH_BY_ID[t.enchId]; })
                  .map(function (t) {
                    var ench = DATA.ENCH_BY_ID[t.enchId];
                    var lvl = clamp(parseInt(t.level, 10) || ench.maxLevel, 1, ench.maxLevel);
                    var price = (t.price !== null && t.price !== '' && !isNaN(Number(t.price)))
                      ? clamp(parseInt(t.price, 10), 1, 64)
                      : null;
                    return { enchId: t.enchId, level: lvl, price: price };
                  })
              };
            })
          };
        })
      };
      return out;
    }

    function loadTradingHallData() {
      var base = normalizeTradingHallData(getBaseTradingHallData());
      try {
        var raw = localStorage.getItem(TH_STORAGE_KEY);
        if (raw) {
          var parsed = normalizeTradingHallData(JSON.parse(raw));
          if (base.savedAt > 0 && parsed.savedAt < base.savedAt) {
            return base;
          }
          return parsed;
        }
      } catch (e) {}
      return base;
    }

    function persistTradingHall() {
      state.th.data.updatedAt = new Date().toISOString();
      state.th.data.savedAt = Date.now();
      try {
        localStorage.setItem(TH_STORAGE_KEY, JSON.stringify(state.th.data));
      } catch (e) {}
    }

    state.th.data = loadTradingHallData();

    // ==================== HELPERS ====================
    function enchLabel(enchOrId, levelOverride) {
      return DATA.formatEnchFull(enchOrId, state.langMode, levelOverride);
    }

    function enchNameOnly(enchOrId) {
      return DATA.getEnchName(enchOrId, state.langMode);
    }

    function enchMatchesQuery(ench, q) {
      if (!q) return true;
      var s = q.toLowerCase();
      return (
        ench.javaUk.toLowerCase().indexOf(s) !== -1 ||
        ench.bedrockUk.toLowerCase().indexOf(s) !== -1 ||
        ench.en.toLowerCase().indexOf(s) !== -1 ||
        ench.id.toLowerCase().indexOf(s) !== -1
      );
    }

    function itemMatchesQuery(item, q) {
      if (!q) return true;
      var s = q.toLowerCase();
      if (item.nameUk.toLowerCase().indexOf(s) !== -1 || item.en.toLowerCase().indexOf(s) !== -1) return true;
      if (item.subNote && item.subNote.toLowerCase().indexOf(s) !== -1) return true;
      var enchs = DATA.getEnchantmentsForItem(item.id);
      for (var i = 0; i < enchs.length; i++) {
        if (enchMatchesQuery(enchs[i], s)) return true;
      }
      return false;
    }

    function findVillagersSelling(enchId) {
      var found = [];
      if (!state.th.data || !state.th.data.rows) return found;
      state.th.data.rows.forEach(function (row, rIdx) {
        row.slots.forEach(function (slot, sIdx) {
          slot.trades.forEach(function (tr) {
            if (tr.enchId === enchId) {
              found.push({
                rowIndex: rIdx,
                rowName: row.name,
                slotIndex: sIdx,
                slotCode: (rIdx === 0 ? 'В' : 'Н') + (sIdx + 1),
                slot: slot,
                trade: tr
              });
            }
          });
        });
      });
      return found;
    }

    var toastTimer = null;
    function showToast(msg, isError) {
      var el = document.getElementById('pmz-ench-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'pmz-ench-toast';
        el.className = 'pmz-ench-toast';
        el.setAttribute('role', 'status');
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.classList.toggle('is-error', !!isError);
      el.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        el.classList.remove('is-visible');
      }, 3600);
    }

    function downloadFile(content, filename, mime) {
      var blob = new Blob([content], { type: mime || 'application/octet-stream' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 200);
    }

    async function saveTradingHallBaseJs(forcePicker) {
      var now = Date.now();
      var payload = deepClone(state.th.data);
      payload.savedAt = now;
      payload.updatedAt = new Date(now).toISOString();
      var fileContent =
        '/** PMZ Craft Wiki - Saved Base Trading Hall Data (Auto-loaded on startup) */\n' +
        'window.PMZ_BASE_TRADING_HALL_DATA = ' + JSON.stringify(payload, null, 2) + ';\n';

      if (typeof global.showSaveFilePicker === 'function') {
        try {
          var handle = forcePicker ? null : state.th.baseFileHandle;
          if (!handle) {
            handle = await global.showSaveFilePicker({
              id: 'pmz-base-trading-hall-data',
              suggestedName: 'base_trading_hall_data.js',
              types: [{
                description: 'PMZ Base Trading Hall File (base_trading_hall_data.js)',
                accept: { 'application/javascript': ['.js'] }
              }]
            });
          }
          var writable = await handle.createWritable();
          await writable.write(fileContent);
          await writable.close();
          state.th.baseFileHandle = handle;
          global.PMZ_BASE_TRADING_HALL_DATA = payload;
          state.th.data.savedAt = now;
          persistTradingHall();
          showToast('Збережено у base_trading_hall_data.js!');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      global.PMZ_BASE_TRADING_HALL_DATA = payload;
      state.th.data.savedAt = now;
      persistTradingHall();
      downloadFile(fileContent, 'base_trading_hall_data.js', 'application/javascript;charset=utf-8');
      showToast('Завантажено base_trading_hall_data.js — замініть ним файл у корені PMZ_Wiki/.');
    }

    // ==================== SHELL BUILD ====================
    container.innerHTML =
      '<div class="pmz-ench-app" id="pmz-ench-app">' +
      '  <div class="pmz-ench-header">' +
      '    <div class="pmz-ench-tabs" role="tablist" aria-label="Розділи зачарувань">' +
      '      <button type="button" class="pmz-ench-btn" role="tab" data-ench-tab="map" aria-selected="false">' +
      '        <img src="images/icons/icon-enchantments.png" alt="">' +
      '        <span>Мапа сумісності</span>' +
      '      </button>' +
      '      <button type="button" class="pmz-ench-btn" role="tab" data-ench-tab="items" aria-selected="false">' +
      '        <img class="pmz-ench-pixel" src="images/enchantments/items/anvil.png" alt="">' +
      '        <span>Довідник предметів</span>' +
      '      </button>' +
      '      <button type="button" class="pmz-ench-btn" role="tab" data-ench-tab="tradehall" aria-selected="false">' +
      '        <img class="pmz-ench-pixel" src="images/enchantments/items/lectern.png" alt="">' +
      '        <span>Трейд-хол</span>' +
      '      </button>' +
      '    </div>' +
      '    <div class="pmz-ench-lang-bar">' +
      '      <span class="pmz-ench-lang-label">Переклад:</span>' +
      '      <div class="pmz-ench-segmented" role="group" aria-label="Переклад назв зачарувань">' +
      '        <button type="button" class="pmz-ench-seg-btn" data-lang-mode="java">Java (укр.)</button>' +
      '        <button type="button" class="pmz-ench-seg-btn" data-lang-mode="bedrock">Bedrock (укр.)</button>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +

      // Panel 1: Compatibility Map
      '  <section class="pmz-ench-panel" data-ench-panel="map" role="tabpanel">' +
      '    <div class="pmz-ench-toolbar">' +
      '      <div class="pmz-ench-toolbar-group">' +
      '        <input type="search" class="pmz-ench-input" id="pmz-cmap-search" placeholder="Пошук чар або предмета (Java / Bedrock)...">' +
      '        <button type="button" class="pmz-ench-btn sm" id="pmz-cmap-clear-sel">Скинути виділення</button>' +
      '      </div>' +
      '      <div class="pmz-ench-toolbar-group">' +
      '        <button type="button" class="pmz-ench-btn sm" id="pmz-cmap-fit">Вмістити</button>' +
      '        <button type="button" class="pmz-ench-btn sm" id="pmz-cmap-fullscreen">На весь екран</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="pmz-cmap-layout">' +
      '      <div class="pmz-cmap-viewport" id="pmz-cmap-viewport">' +
      '        <div class="pmz-cmap-stage" id="pmz-cmap-stage"></div>' +
      '        <div class="pmz-cmap-hint">Клік по предмету або книзі — підсвітка сумісності й конфліктів · Перетягуй мишею · Коліщатко — зум</div>' +
      '        <div class="pmz-cmap-hud">' +
      '          <button type="button" class="pmz-ench-btn sm" id="pmz-cmap-zoom-out" title="Зменшити">−</button>' +
      '          <span class="pmz-cmap-zoom-val" id="pmz-cmap-zoom-val">72%</span>' +
      '          <button type="button" class="pmz-ench-btn sm" id="pmz-cmap-zoom-in" title="Збільшити">+</button>' +
      '        </div>' +
      '      </div>' +
      '      <aside class="pmz-cmap-sidebar" id="pmz-cmap-sidebar"></aside>' +
      '    </div>' +
      '  </section>' +

      // Panel 2: Item Directory
      '  <section class="pmz-ench-panel" data-ench-panel="items" role="tabpanel">' +
      '    <div class="pmz-ench-toolbar">' +
      '      <div class="pmz-ench-toolbar-group">' +
      '        <input type="search" class="pmz-ench-input" id="pmz-dir-search" placeholder="Пошук предмета або зачарування...">' +
      '        <div class="pmz-dir-filters" id="pmz-dir-cat-filters"></div>' +
      '      </div>' +
      '      <div class="pmz-ench-toolbar-group">' +
      '        <button type="button" class="pmz-ench-btn sm is-active" id="pmz-dir-toggle-curses">Прокляття: увімк.</button>' +
      '      </div>' +
      '    </div>' +
      '    <div style="font-size:12px;color:#9da4b0;padding:0 2px;">Натискай на зачарування всередині картки предмета, щоб перевірити сумісність: несумісні чари автоматично перекресляться червоним. Натисни <b>i</b> для опису та пошуку в трейд-холі.</div>' +
      '    <div class="pmz-dir-grid" id="pmz-dir-grid"></div>' +
      '  </section>' +

      // Panel 3: Trading Hall
      '  <section class="pmz-ench-panel" data-ench-panel="tradehall" role="tabpanel">' +
      '    <div class="pmz-ench-toolbar">' +
      '      <div class="pmz-ench-toolbar-group">' +
      '        <div class="pmz-ench-segmented" role="group" aria-label="Режим трейд-холу">' +
      '          <button type="button" class="pmz-ench-seg-btn is-active" data-th-mode="view">Перегляд</button>' +
      '          <button type="button" class="pmz-ench-seg-btn" data-th-mode="edit">Редагування</button>' +
      '        </div>' +
      '        <input type="search" class="pmz-ench-input" id="pmz-th-search" placeholder="Знайти книгу в трейд-холі...">' +
      '        <button type="button" class="pmz-ench-btn sm" id="pmz-th-toggle-layout">Вигляд: Коридор</button>' +
      '        <button type="button" class="pmz-ench-btn sm" id="pmz-th-toggle-missing">Чого ще немає</button>' +
      '      </div>' +
      '      <div class="pmz-ench-toolbar-group" id="pmz-th-edit-actions" style="display:none;">' +
      '        <button type="button" class="pmz-ench-btn sm primary" id="pmz-th-save-base" title="Зберегти base_trading_hall_data.js (Shift+клік — вибрати файл вручну)">Зберегти основу</button>' +
      '        <button type="button" class="pmz-ench-btn sm" id="pmz-th-export-json">Експорт JSON</button>' +
      '        <button type="button" class="pmz-ench-btn sm" id="pmz-th-import-json">Імпорт JSON</button>' +
      '        <button type="button" class="pmz-ench-btn sm danger" id="pmz-th-reset-base">Скинути</button>' +
      '        <input type="file" id="pmz-th-import-file" accept=".json,application/json" style="display:none;">' +
      '      </div>' +
      '    </div>' +
      '    <div id="pmz-th-status-bar" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:#9da4b0;padding:0 2px;"></div>' +
      '    <div id="pmz-th-missing-wrap" style="display:none;"></div>' +
      '    <div class="pmz-th-corridor-wrap" id="pmz-th-corridor-wrap"></div>' +
      '  </section>' +
      '</div>';

    // Shared <dialog> for Villager Editor & Enchantment Info
    var modal = document.getElementById('pmz-ench-modal');
    if (!modal) {
      modal = document.createElement('dialog');
      modal.id = 'pmz-ench-modal';
      modal.className = 'pmz-ench-dialog';
      modal.setAttribute('closedby', 'any');
      document.body.appendChild(modal);
      modal.addEventListener('click', function (e) {
        if (e.target === modal && typeof modal.close === 'function') modal.close();
      });
    }

    function openDialog(html) {
      modal.innerHTML = html;
      var closeBtns = modal.querySelectorAll('[data-close-dlg]');
      closeBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          closeDialog();
        });
      });
      if (typeof modal.showModal === 'function') {
        if (!modal.open) modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
    }

    function closeDialog() {
      if (typeof modal.close === 'function') {
        if (modal.open) modal.close();
      } else {
        modal.removeAttribute('open');
      }
    }

    // ==================== TAB & LANGUAGE SWITCHING ====================
    function syncHeaderUI() {
      container.querySelectorAll('[data-ench-tab]').forEach(function (btn) {
        var active = btn.getAttribute('data-ench-tab') === state.tab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      container.querySelectorAll('[data-ench-panel]').forEach(function (panel) {
        panel.classList.toggle('is-active', panel.getAttribute('data-ench-panel') === state.tab);
      });
      container.querySelectorAll('[data-lang-mode]').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-lang-mode') === state.langMode);
      });
    }

    function setTab(nextTab, updateUrl) {
      if (['map', 'items', 'tradehall'].indexOf(nextTab) === -1) return;
      if (nextTab !== 'map' && state.cmap.fullscreen) {
        state.cmap.fullscreen = false;
        var mp = container.querySelector('[data-ench-panel="map"]');
        if (mp) mp.classList.remove('is-fullscreen');
        document.body.classList.remove('pmz-ench-fullscreen-active');
        var fb = document.getElementById('pmz-cmap-fullscreen');
        if (fb) {
          fb.classList.remove('is-active');
          fb.textContent = 'На весь екран';
        }
      }
      state.tab = nextTab;
      syncHeaderUI();
      if (updateUrl !== false && global.history && global.history.replaceState) {
        try {
          var url = new URL(global.location.href);
          url.searchParams.set('tab', nextTab);
          global.history.replaceState(null, '', url.toString());
        } catch (e) {}
      }
      if (nextTab === 'map') {
        if (!state.cmap.initialized) {
          renderCompatibilityMap();
          fitCmapToViewport();
          state.cmap.initialized = true;
        } else {
          updateCmapHighlights();
        }
      } else if (nextTab === 'items') {
        renderItemDirectory();
      } else if (nextTab === 'tradehall') {
        renderTradingHall();
      }
    }

    function setLangMode(mode) {
      state.langMode = mode === 'bedrock' ? 'bedrock' : 'java';
      try {
        localStorage.setItem(LANG_STORAGE_KEY, state.langMode);
      } catch (e) {}
      syncHeaderUI();
      renderCompatibilityMap();
      renderCmapSidebar();
      renderItemDirectory();
      renderTradingHall();
    }

    function jumpToTradeHallForEnchantment(enchId) {
      var ench = DATA.ENCH_BY_ID[enchId];
      if (!ench) return;
      state.th.highlightEnchId = enchId;
      state.th.search = enchNameOnly(ench);
      var thSearch = document.getElementById('pmz-th-search');
      if (thSearch) thSearch.value = state.th.search;
      closeDialog();
      setTab('tradehall', true);
      var sellers = findVillagersSelling(enchId);
      if (sellers.length > 0) {
        showToast('Знайдено в трейд-холі: ' + sellers.map(function (s) { return s.slotCode; }).join(', '));
        setTimeout(function () {
          var firstEl = container.querySelector('.pmz-th-stall.is-highlight');
          if (firstEl && typeof firstEl.scrollIntoView === 'function') {
            firstEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }
        }, 60);
      } else if (!ench.tradable) {
        showToast(enchNameOnly(ench) + ' не продається у жителів — лише скарби.', true);
      } else {
        showToast(enchNameOnly(ench) + ' поки немає в жодного жителя у трейд-холі.', true);
      }
    }

    function jumpToMapForEnchantment(enchId) {
      closeDialog();
      state.cmap.selectedType = 'ench';
      state.cmap.selectedId = enchId;
      setTab('map', true);
      updateCmapHighlights();
      renderCmapSidebar();
    }

    // Wire header buttons
    container.querySelectorAll('[data-ench-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setTab(btn.getAttribute('data-ench-tab'), true);
      });
    });

    container.querySelectorAll('[data-lang-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setLangMode(btn.getAttribute('data-lang-mode'));
      });
    });

    // =========================================================================
    // TAB 1: COMPATIBILITY MAP RENDERING & PAN/ZOOM
    // =========================================================================
    var cmapViewport = document.getElementById('pmz-cmap-viewport');
    var cmapStage = document.getElementById('pmz-cmap-stage');
    var cmapSidebar = document.getElementById('pmz-cmap-sidebar');
    var cmapZoomVal = document.getElementById('pmz-cmap-zoom-val');

    function renderEnchChipHtml(enchId, opts) {
      opts = opts || {};
      var e = DATA.ENCH_BY_ID[enchId];
      if (!e) return '';
      var posStyle = opts.inline ? '' : ('left:' + opts.x + 'px;top:' + opts.y + 'px;' + (opts.w ? 'width:' + opts.w + 'px;' : ''));
      var rom = DATA.formatLevel(e.maxLevel, e.maxLevel);
      var miniTag = '';
      if (e.isNew) miniTag = '<span class="pmz-cmap-mini-tag t-new">НОВЕ</span>';
      else if (e.javaOnly) miniTag = '<span class="pmz-cmap-mini-tag t-java">Java</span>';
      else if (e.tradable === false) miniTag = '<span class="pmz-cmap-mini-tag t-treasure">Скарб</span>';
      else if (opts.tagText) miniTag = '<span class="pmz-cmap-mini-tag t-excl">' + escapeHtml(opts.tagText) + '</span>';

      return (
        '<button type="button" class="pmz-cmap-ench' + (opts.inline ? ' is-inline' : '') + '"' +
        ' data-cmap-ench="' + e.id + '"' +
        ' style="--ench-accent:' + e.accent + ';' + posStyle + '"' +
        ' title="' + escapeHtml(enchLabel(e) + (DATA.getAltEnchName(e, state.langMode) ? ' (' + DATA.getAltEnchName(e, state.langMode) + ')' : '')) + '">' +
        '  <img class="pmz-ench-pixel" src="' + e.icon + '" alt="">' +
        '  <span>' + escapeHtml(enchNameOnly(e)) + (rom ? ' <span class="pmz-cmap-ench-lvl">' + rom + '</span>' : '') + '</span>' +
        miniTag +
        '</button>'
      );
    }

    function renderItemNodeHtml(itemId, opts) {
      opts = opts || {};
      var it = DATA.ITEM_BY_ID[itemId];
      if (!it) return '';
      var posStyle = opts.inline ? '' : ('left:' + opts.x + 'px;top:' + opts.y + 'px;');
      var cls = 'pmz-cmap-item' + (opts.inline ? ' is-inline' : '') + (opts.large ? ' is-large' : '');
      var extraImg = (opts.showIcon2 && it.icon2)
        ? '<img class="pmz-ench-pixel" src="' + it.icon2 + '" alt="" style="margin-left:-2px;">'
        : '';
      return (
        '<button type="button" class="' + cls + '" data-cmap-item="' + it.id + '" style="' + posStyle + '" title="' + escapeHtml(it.nameUk) + '">' +
        '  <img class="pmz-ench-pixel" src="' + it.icon + '" alt="">' +
        extraImg +
        (opts.hideLabel ? '' : ('<span>' + escapeHtml(opts.label || it.nameUk) + '</span>')) +
        '</button>'
      );
    }

    function renderCompatibilityMap() {
      var html = '';

      // Subtle SVG connector lines linking regions cleanly
      html +=
        '<svg class="pmz-cmap-svg-bg" viewBox="0 0 ' + STAGE_W + ' ' + STAGE_H + '" aria-hidden="true">' +
        '  <!-- Armor connectors -->' +
        '  <path d="M117 300 L117 324" stroke="rgba(99,102,241,0.55)" stroke-width="2.5" stroke-dasharray="5 4" fill="none"/>' +
        '  <path d="M352 300 L352 324" stroke="rgba(45,212,191,0.55)" stroke-width="2.5" stroke-dasharray="5 4" fill="none"/>' +
        '  <path d="M132 694 L132 718" stroke="rgba(56,189,248,0.55)" stroke-width="2.5" stroke-dasharray="5 4" fill="none"/>' +
        '  <!-- Axe -> Sharpness/Smite/Bane -->' +
        '  <path d="M812 316 L812 340" stroke="rgba(234,179,8,0.7)" stroke-width="2.5" fill="none"/>' +
        '  <!-- Shared Damage -> Sword, Spear, Mace -->' +
        '  <path d="M610 492 L610 512" stroke="rgba(236,72,153,0.75)" stroke-width="2.5" fill="none"/>' +
        '  <path d="M848 492 L848 512" stroke="rgba(20,184,166,0.78)" stroke-width="2.5" fill="none"/>' +
        '  <path d="M1086 492 L1086 512" stroke="rgba(139,92,246,0.75)" stroke-width="2.5" fill="none"/>' +
        '  <!-- Conflict link: Smite/Bane <-> Mace Density/Breach -->' +
        '  <path d="M1182 454 C1204 454, 1204 824, 1188 824" stroke="rgba(250,204,21,0.5)" stroke-width="2" stroke-dasharray="4 4" fill="none"/>' +
        '</svg>';

      // ==================== TOP UNIVERSAL STRIP ====================
      // Box 1: Binding Curse
      html +=
        '<div class="pmz-cmap-universal-box" style="left:20px;top:16px;width:380px;height:142px;border-color:rgba(239,68,68,0.45);">' +
        '  <div class="pmz-cmap-univ-top">' + renderEnchChipHtml('binding_curse', { inline: true }) + '</div>' +
        '  <div class="pmz-cmap-univ-items">' +
        renderItemNodeHtml('helmet', { inline: true, hideLabel: true }) +
        renderItemNodeHtml('chestplate', { inline: true, hideLabel: true }) +
        renderItemNodeHtml('leggings', { inline: true, hideLabel: true }) +
        renderItemNodeHtml('boots', { inline: true, hideLabel: true }) +
        renderItemNodeHtml('carved_pumpkin', { inline: true, hideLabel: true }) +
        renderItemNodeHtml('elytra', { inline: true, hideLabel: true }) +
        '  </div>' +
        '  <div class="pmz-cmap-univ-note" style="margin-left:0;">Тільки предмети, що надягаються на гравця</div>' +
        '</div>';

      // Box 2: Vanishing Curse
      html +=
        '<div class="pmz-cmap-universal-box" style="left:414px;top:16px;width:320px;height:142px;border-color:rgba(239,68,68,0.45);">' +
        '  <div class="pmz-cmap-univ-top">' + renderEnchChipHtml('vanishing_curse', { inline: true }) + '</div>' +
        '  <div class="pmz-cmap-univ-items">' +
        renderItemNodeHtml('compass', { inline: true, showIcon2: true, label: 'Компаси' }) +
        '  </div>' +
        '  <div class="pmz-cmap-univ-note" style="margin-left:0;">+ усі предмети з броні, зброї, інструментів і утиліт</div>' +
        '</div>';

      // Box 3: Mending & Unbreaking
      html +=
        '<div class="pmz-cmap-universal-box" style="left:748px;top:16px;width:852px;height:142px;border-color:rgba(245,158,11,0.5);">' +
        '  <div class="pmz-cmap-univ-top">' +
        renderEnchChipHtml('mending', { inline: true, tagText: '✕ Нескінч.' }) +
        renderEnchChipHtml('unbreaking', { inline: true }) +
        '    <span class="pmz-cmap-univ-note">+ усі предмети нижче (крім компасів і гарбуза)</span>' +
        '  </div>' +
        '  <div class="pmz-cmap-univ-items">' +
        renderItemNodeHtml('elytra', { inline: true }) +
        renderItemNodeHtml('shield', { inline: true }) +
        renderItemNodeHtml('shears', { inline: true }) +
        renderItemNodeHtml('flint_and_steel', { inline: true }) +
        renderItemNodeHtml('brush', { inline: true }) +
        renderItemNodeHtml('carrot_on_a_stick', { inline: true, label: 'З морквою' }) +
        renderItemNodeHtml('warped_fungus_on_a_stick', { inline: true, label: 'З грибом' }) +
        '  </div>' +
        '</div>';

      // ==================== LEFT COLUMN: ARMOR (x: 20..482) ====================
      // Helmet cap
      html +=
        '<div class="pmz-cmap-zone" style="left:20px;top:174px;width:194px;height:126px;--zone-bg:rgba(59,130,246,0.13);--zone-border:rgba(96,165,250,0.45);--zone-title:#93c5fd;">' +
        '  <span class="pmz-cmap-zone-title">Шолом</span>' +
        '</div>';
      html += renderEnchChipHtml('respiration', { x: 28, y: 206 });
      html += renderEnchChipHtml('aqua_affinity', { x: 28, y: 250 });

      // Leggings cap (extra width for Bedrock "Швидке прокрадання III Скарб")
      html +=
        '<div class="pmz-cmap-zone" style="left:222px;top:174px;width:260px;height:126px;--zone-bg:rgba(45,212,191,0.1);--zone-border:rgba(45,212,191,0.42);--zone-title:#5eead4;">' +
        '  <span class="pmz-cmap-zone-title">Наголінники</span>' +
        '</div>';
      html += renderEnchChipHtml('swift_sneak', { x: 230, y: 220 });

      // Main Armor Zone
      html +=
        '<div class="pmz-cmap-zone" style="left:20px;top:314px;width:462px;height:380px;--zone-bg:rgba(99,102,241,0.14);--zone-border:rgba(129,140,248,0.5);--zone-title:#a5b4fc;">' +
        '  <span class="pmz-cmap-zone-title">Уся броня</span>' +
        '</div>';
      html += renderItemNodeHtml('helmet', { x: 34, y: 350, large: true });
      html += renderItemNodeHtml('chestplate', { x: 34, y: 432, large: true });
      html += renderItemNodeHtml('leggings', { x: 34, y: 514, large: true });
      html += renderItemNodeHtml('boots', { x: 34, y: 596, large: true });

      // Protection conflict frame
      html +=
        '<div class="pmz-cmap-conflict-frame" style="left:156px;top:352px;width:310px;height:218px;--cf-color:#facc15;--cf-bg:rgba(250,204,21,0.06);">' +
        '  <span class="pmz-cmap-conflict-label">Взаємовиключні (1 із 4)</span>' +
        '</div>';
      html += renderEnchChipHtml('protection', { x: 168, y: 374 });
      html += renderEnchChipHtml('projectile_protection', { x: 168, y: 418 });
      html += renderEnchChipHtml('blast_protection', { x: 168, y: 462 });
      html += renderEnchChipHtml('fire_protection', { x: 168, y: 506 });
      html += renderEnchChipHtml('thorns', { x: 168, y: 594 });

      // Boots base (stacked cleanly so Bedrock long names never overlap)
      html +=
        '<div class="pmz-cmap-zone" style="left:20px;top:708px;width:462px;height:232px;--zone-bg:rgba(56,189,248,0.12);--zone-border:rgba(56,189,248,0.45);--zone-title:#7dd3fc;">' +
        '  <span class="pmz-cmap-zone-title">Чоботи</span>' +
        '</div>';
      html += renderEnchChipHtml('soul_speed', { x: 32, y: 744 });
      html += renderEnchChipHtml('feather_falling', { x: 32, y: 794 });
      html +=
        '<div class="pmz-cmap-conflict-frame" style="left:238px;top:742px;width:232px;height:112px;--cf-color:#38bdf8;--cf-bg:rgba(56,189,248,0.07);">' +
        '  <span class="pmz-cmap-conflict-label">1 із 2</span>' +
        '</div>';
      html += renderEnchChipHtml('frost_walker', { x: 248, y: 762 });
      html += renderEnchChipHtml('depth_strider', { x: 248, y: 806 });

      // ==================== CENTER: TOOLS + MELEE WEAPONS (x: 498..1198) ====================
      // Tools Zone
      html +=
        '<div class="pmz-cmap-zone" style="left:498px;top:174px;width:700px;height:152px;--zone-bg:rgba(202,138,4,0.13);--zone-border:rgba(234,179,8,0.48);--zone-title:#fde047;">' +
        '  <span class="pmz-cmap-zone-title">Інструменти (Кайло · Лопата · Мотика · Сокира)</span>' +
        '</div>';
      html += renderItemNodeHtml('pickaxe', { x: 514, y: 218, large: true });
      html += renderItemNodeHtml('shovel', { x: 604, y: 218, large: true });
      html += renderItemNodeHtml('hoe', { x: 694, y: 218, large: true });
      html += renderItemNodeHtml('axe', { x: 784, y: 218, large: true });
      html += renderEnchChipHtml('efficiency', { x: 896, y: 196, tagText: '+ Ножиці' });
      html +=
        '<div class="pmz-cmap-conflict-frame" style="left:896px;top:240px;width:288px;height:76px;--cf-color:#c084fc;--cf-bg:rgba(192,132,252,0.07);">' +
        '  <span class="pmz-cmap-conflict-label">1 із 2</span>' +
        '</div>';
      html += renderEnchChipHtml('fortune', { x: 906, y: 256 });
      html += renderEnchChipHtml('silk_touch', { x: 1036, y: 256 });

      // Shared Melee Damage Bridge (FIXED: Sharpness excludes Mace!)
      html +=
        '<div class="pmz-cmap-zone" style="left:498px;top:340px;width:700px;height:152px;--zone-bg:rgba(244,63,94,0.11);--zone-border:rgba(251,113,133,0.45);--zone-title:#fda4af;">' +
        '  <span class="pmz-cmap-zone-title">Шкода ближнього бою — взаємовиключні між собою</span>' +
        '</div>';

      // Sub-bridge A: Sharpness (Axe + Sword + Spear ONLY — NOT Mace!)
      html +=
        '<div class="pmz-cmap-bridge" style="left:510px;top:372px;width:450px;height:48px;--br-border:rgba(250,204,21,0.65);--br-bg:rgba(250,204,21,0.1);--br-text:#fde047;">' +
        renderEnchChipHtml('sharpness', { inline: true }) +
        '  <span class="pmz-cmap-bridge-tag">Сокира · Меч · Спис (не Булава!)</span>' +
        '</div>';

      // Sub-bridge B: Smite + Bane of Arthropods (ALL 4: Axe + Sword + Spear + Mace)
      html +=
        '<div class="pmz-cmap-bridge" style="left:510px;top:430px;width:676px;height:48px;--br-border:rgba(251,113,133,0.6);--br-bg:rgba(244,63,94,0.12);--br-text:#fecdd3;">' +
        renderEnchChipHtml('smite', { inline: true }) +
        renderEnchChipHtml('bane_of_arthropods', { inline: true }) +
        '  <span class="pmz-cmap-bridge-tag">Сокира · Меч · Спис · Булава</span>' +
        '</div>';

      // 3 Melee Columns: Sword | Spear | Mace
      html +=
        '<div class="pmz-cmap-zone" style="left:498px;top:510px;width:222px;height:430px;--zone-bg:rgba(236,72,153,0.12);--zone-border:rgba(244,114,182,0.48);--zone-title:#f9a8d4;">' +
        '  <span class="pmz-cmap-zone-title">Меч</span>' +
        '</div>';
      html += renderItemNodeHtml('sword', { x: 568, y: 544, large: true });
      html += renderEnchChipHtml('sweeping_edge', { x: 512, y: 814 });

      html +=
        '<div class="pmz-cmap-zone" style="left:736px;top:510px;width:222px;height:430px;--zone-bg:rgba(20,184,166,0.13);--zone-border:rgba(45,212,191,0.58);--zone-title:#5eead4;">' +
        '  <span class="pmz-cmap-zone-title">Спис · НОВЕ</span>' +
        '</div>';
      html += renderItemNodeHtml('spear', { x: 806, y: 544, large: true });
      html += renderEnchChipHtml('lunge', { x: 760, y: 814 });

      html +=
        '<div class="pmz-cmap-zone" style="left:974px;top:510px;width:224px;height:430px;--zone-bg:rgba(139,92,246,0.14);--zone-border:rgba(167,139,250,0.52);--zone-title:#c4b5fd;">' +
        '  <span class="pmz-cmap-zone-title">Булава</span>' +
        '</div>';
      html += renderItemNodeHtml('mace', { x: 1044, y: 544, large: true });
      html +=
        '<div class="pmz-cmap-conflict-frame" style="left:984px;top:772px;width:204px;height:106px;--cf-color:#facc15;--cf-bg:rgba(250,204,21,0.06);">' +
        '  <span class="pmz-cmap-conflict-label">✕ Кара / Членист.</span>' +
        '</div>';
      html += renderEnchChipHtml('density', { x: 994, y: 790 });
      html += renderEnchChipHtml('breach', { x: 994, y: 834 });
      html += renderEnchChipHtml('wind_burst', { x: 994, y: 888 });

      // Bridge 1: Sword + Spear ONLY (Looting, Knockback)
      html +=
        '<div class="pmz-cmap-bridge" style="left:510px;top:636px;width:436px;height:52px;--br-border:rgba(244,114,182,0.58);--br-bg:rgba(236,72,153,0.16);--br-text:#fbcfe8;">' +
        renderEnchChipHtml('looting', { inline: true }) +
        renderEnchChipHtml('knockback', { inline: true }) +
        '  <span class="pmz-cmap-bridge-tag">Меч · Спис</span>' +
        '</div>';

      // Bridge 2: Sword + Spear + Mace (Fire Aspect — FIXED for Mace!)
      html +=
        '<div class="pmz-cmap-bridge" style="left:510px;top:700px;width:676px;height:52px;--br-border:rgba(251,146,60,0.65);--br-bg:rgba(249,115,22,0.16);--br-text:#fed7aa;">' +
        renderEnchChipHtml('fire_aspect', { inline: true }) +
        '  <span class="pmz-cmap-bridge-tag">Меч · Спис · Булава (додано на булаву!)</span>' +
        '</div>';

      // ==================== RIGHT COLUMN: FISHING & RANGED (x: 1214..1600) ====================
      // Fishing Rod
      html +=
        '<div class="pmz-cmap-zone" style="left:1214px;top:174px;width:386px;height:152px;--zone-bg:rgba(56,189,248,0.12);--zone-border:rgba(56,189,248,0.45);--zone-title:#7dd3fc;">' +
        '  <span class="pmz-cmap-zone-title">Вудка</span>' +
        '</div>';
      html += renderItemNodeHtml('fishing_rod', { x: 1228, y: 218, large: true });
      html += renderEnchChipHtml('luck_of_the_sea', { x: 1322, y: 214 });
      html += renderEnchChipHtml('lure', { x: 1322, y: 260 });

      // Trident
      html +=
        '<div class="pmz-cmap-zone" style="left:1214px;top:340px;width:386px;height:210px;--zone-bg:rgba(34,197,94,0.11);--zone-border:rgba(74,222,128,0.45);--zone-title:#86efac;">' +
        '  <span class="pmz-cmap-zone-title">Тризуб</span>' +
        '</div>';
      html += renderItemNodeHtml('trident', { x: 1228, y: 404, large: true });
      html +=
        '<div class="pmz-cmap-conflict-frame" style="left:1318px;top:368px;width:270px;height:128px;--cf-color:#4ade80;--cf-bg:rgba(74,222,128,0.06);">' +
        '  <span class="pmz-cmap-conflict-label">Тягун ✕ Вірність / Блиск.</span>' +
        '</div>';
      html += renderEnchChipHtml('channeling', { x: 1328, y: 384 });
      html += renderEnchChipHtml('loyalty', { x: 1328, y: 420 });
      html += renderEnchChipHtml('riptide', { x: 1328, y: 456 });
      html += renderEnchChipHtml('impaling', { x: 1328, y: 508 });

      // Bow
      html +=
        '<div class="pmz-cmap-zone" style="left:1214px;top:564px;width:386px;height:192px;--zone-bg:rgba(249,115,22,0.12);--zone-border:rgba(251,146,60,0.48);--zone-title:#fdba74;">' +
        '  <span class="pmz-cmap-zone-title">Лук</span>' +
        '</div>';
      html += renderItemNodeHtml('bow', { x: 1228, y: 620, large: true });
      html += renderEnchChipHtml('power', { x: 1322, y: 592 });
      html += renderEnchChipHtml('punch', { x: 1322, y: 630 });
      html += renderEnchChipHtml('flame', { x: 1322, y: 668 });
      html += renderEnchChipHtml('infinity', { x: 1322, y: 706, tagText: '✕ Лагодж.' });

      // Crossbow
      html +=
        '<div class="pmz-cmap-zone" style="left:1214px;top:770px;width:386px;height:170px;--zone-bg:rgba(148,163,184,0.11);--zone-border:rgba(163,230,53,0.42);--zone-title:#bef264;">' +
        '  <span class="pmz-cmap-zone-title">Арбалет</span>' +
        '</div>';
      html += renderItemNodeHtml('crossbow', { x: 1228, y: 816, large: true });
      html +=
        '<div class="pmz-cmap-conflict-frame" style="left:1318px;top:796px;width:270px;height:86px;--cf-color:#a3e635;--cf-bg:rgba(163,230,53,0.06);">' +
        '  <span class="pmz-cmap-conflict-label">1 із 2</span>' +
        '</div>';
      html += renderEnchChipHtml('piercing', { x: 1328, y: 810 });
      html += renderEnchChipHtml('multishot', { x: 1328, y: 846 });
      html += renderEnchChipHtml('quick_charge', { x: 1328, y: 894 });

      cmapStage.innerHTML = html;

      // Wire clicks on items & enchantments inside map
      cmapStage.querySelectorAll('[data-cmap-item]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          if (state.cmap.moved) return;
          e.stopPropagation();
          var id = el.getAttribute('data-cmap-item');
          if (state.cmap.selectedType === 'item' && state.cmap.selectedId === id) {
            state.cmap.selectedType = null;
            state.cmap.selectedId = null;
          } else {
            state.cmap.selectedType = 'item';
            state.cmap.selectedId = id;
          }
          updateCmapHighlights();
          renderCmapSidebar();
        });
      });

      cmapStage.querySelectorAll('[data-cmap-ench]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          if (state.cmap.moved) return;
          e.stopPropagation();
          var id = el.getAttribute('data-cmap-ench');
          if (state.cmap.selectedType === 'ench' && state.cmap.selectedId === id) {
            state.cmap.selectedType = null;
            state.cmap.selectedId = null;
          } else {
            state.cmap.selectedType = 'ench';
            state.cmap.selectedId = id;
          }
          updateCmapHighlights();
          renderCmapSidebar();
        });
      });

      updateCmapHighlights();
      renderCmapSidebar();
    }

    function updateCmapHighlights() {
      var q = state.cmap.search.trim().toLowerCase();
      var selType = state.cmap.selectedType;
      var selId = state.cmap.selectedId;

      var allowedEnchs = null;
      var allowedItems = null;
      var conflictEnchs = null;

      if (selType === 'item' && selId && DATA.ITEM_BY_ID[selId]) {
        allowedItems = {};
        allowedItems[selId] = true;
        allowedEnchs = {};
        DATA.getEnchantmentsForItem(selId).forEach(function (e) {
          allowedEnchs[e.id] = true;
        });
      } else if (selType === 'ench' && selId && DATA.ENCH_BY_ID[selId]) {
        var ench = DATA.ENCH_BY_ID[selId];
        allowedEnchs = {};
        allowedEnchs[selId] = true;
        allowedItems = {};
        ench.items.forEach(function (itId) { allowedItems[itId] = true; });
        conflictEnchs = {};
        (ench.conflicts || []).forEach(function (cId) { conflictEnchs[cId] = true; });
      }

      cmapStage.querySelectorAll('[data-cmap-item]').forEach(function (el) {
        var id = el.getAttribute('data-cmap-item');
        var item = DATA.ITEM_BY_ID[id];
        el.classList.remove('is-selected', 'is-matched', 'is-dimmed');
        if (selType && selId) {
          if (selType === 'item' && selId === id) el.classList.add('is-selected');
          else if (allowedItems && allowedItems[id]) el.classList.add('is-matched');
          else el.classList.add('is-dimmed');
        } else if (q) {
          if (item && itemMatchesQuery(item, q)) el.classList.add('is-matched');
          else el.classList.add('is-dimmed');
        }
      });

      cmapStage.querySelectorAll('[data-cmap-ench]').forEach(function (el) {
        var id = el.getAttribute('data-cmap-ench');
        var ench = DATA.ENCH_BY_ID[id];
        el.classList.remove('is-selected', 'is-matched', 'is-conflict', 'is-dimmed');
        if (selType && selId) {
          if (selType === 'ench' && selId === id) el.classList.add('is-selected');
          else if (conflictEnchs && conflictEnchs[id]) el.classList.add('is-conflict');
          else if (allowedEnchs && allowedEnchs[id]) el.classList.add('is-matched');
          else el.classList.add('is-dimmed');
        } else if (q) {
          if (ench && enchMatchesQuery(ench, q)) el.classList.add('is-matched');
          else el.classList.add('is-dimmed');
        }
      });
    }

    function renderCmapSidebar() {
      var selType = state.cmap.selectedType;
      var selId = state.cmap.selectedId;

      if (selType === 'ench' && selId && DATA.ENCH_BY_ID[selId]) {
        var e = DATA.ENCH_BY_ID[selId];
        var alt = DATA.getAltEnchName(e, state.langMode);
        var sellers = findVillagersSelling(e.id);
        var badges = '';
        if (e.isNew) badges += '<span class="pmz-ench-pill-badge is-new">Нове</span>';
        if (e.curse) badges += '<span class="pmz-ench-pill-badge is-curse">Прокляття</span>';
        if (e.tradable === false) badges += '<span class="pmz-ench-pill-badge is-treasure">Немає в жителів</span>';
        if (e.javaOnly) badges += '<span class="pmz-ench-pill-badge is-java">Тільки Java</span>';

        var conflictHtml = '';
        if (e.conflicts && e.conflicts.length > 0) {
          conflictHtml =
            '<div class="pmz-inspector-section">' +
            '  <div class="pmz-inspector-label">Несумісно з (' + e.conflicts.length + ')</div>' +
            '  <div class="pmz-inspector-chips">' +
            e.conflicts.map(function (cid) {
              var ce = DATA.ENCH_BY_ID[cid];
              if (!ce) return '';
              return '<button type="button" class="pmz-chip-btn is-conflict" data-inspect-ench="' + ce.id + '">' +
                '<img class="pmz-ench-pixel" src="' + ce.icon + '" alt="">' +
                '<span>' + escapeHtml(enchLabel(ce)) + '</span>' +
                '</button>';
            }).join('') +
            '  </div>' +
            '</div>';
        } else {
          conflictHtml =
            '<div class="pmz-inspector-section">' +
            '  <div class="pmz-inspector-label">Конфлікти</div>' +
            '  <div style="font-size:12px;color:#86efac;">Сумісне з усіма іншими чарами на предметі.</div>' +
            '</div>';
        }

        var itemsHtml = e.items.map(function (itId) {
          var it = DATA.ITEM_BY_ID[itId];
          if (!it) return '';
          return '<button type="button" class="pmz-chip-btn" data-inspect-item="' + it.id + '">' +
            '<img class="pmz-ench-pixel" src="' + it.icon + '" alt="">' +
            '<span>' + escapeHtml(it.nameUk) + '</span>' +
            '</button>';
        }).join('');

        var thAction = '';
        if (e.tradable === false) {
          thAction = '<div class="pmz-ench-pill-badge is-treasure" style="padding:7px 9px;">У жителів не продається — лише зі скринь / структур</div>';
        } else if (sellers.length > 0) {
          thAction = '<button type="button" class="pmz-ench-btn primary" id="pmz-insp-goto-th" style="width:100%;">Знайти в трейд-холі (' + sellers.map(function (s) { return s.slotCode; }).join(', ') + ') →</button>';
        } else {
          thAction = '<button type="button" class="pmz-ench-btn" id="pmz-insp-goto-th" style="width:100%;">Поки немає в трейд-холі — відкрити →</button>';
        }

        cmapSidebar.innerHTML =
          '<div class="pmz-inspector-head">' +
          '  <img class="pmz-ench-pixel" src="' + e.icon + '" alt="">' +
          '  <div>' +
          '    <h3 class="pmz-inspector-title">' + escapeHtml(enchLabel(e)) + '</h3>' +
          '    <div class="pmz-inspector-sub">' + escapeHtml(e.en) + (alt ? ' · <b>' + escapeHtml(alt) + '</b>' : '') + '</div>' +
          '  </div>' +
          '</div>' +
          (badges ? ('<div style="display:flex;flex-wrap:wrap;gap:5px;">' + badges + '</div>') : '') +
          '<div class="pmz-inspector-section">' +
          '  <div class="pmz-inspector-label">Що робить</div>' +
          '  <p class="pmz-inspector-desc">' + escapeHtml(e.desc) + '</p>' +
          '</div>' +
          '<div class="pmz-inspector-section">' +
          '  <div class="pmz-inspector-label">Де отримати</div>' +
          '  <p class="pmz-inspector-desc" style="font-size:12px;color:#b8c0cd;">' + escapeHtml(e.source) + '</p>' +
          '</div>' +
          conflictHtml +
          '<div class="pmz-inspector-section">' +
          '  <div class="pmz-inspector-label">Підходить для предметів (' + e.items.length + ')</div>' +
          '  <div class="pmz-inspector-chips">' + itemsHtml + '</div>' +
          '</div>' +
          '<div style="margin-top:auto;padding-top:6px;">' + thAction + '</div>';

        var gotoBtn = document.getElementById('pmz-insp-goto-th');
        if (gotoBtn) {
          gotoBtn.addEventListener('click', function () { jumpToTradeHallForEnchantment(e.id); });
        }
      } else if (selType === 'item' && selId && DATA.ITEM_BY_ID[selId]) {
        var it = DATA.ITEM_BY_ID[selId];
        var enchs = DATA.getEnchantmentsForItem(it.id);
        cmapSidebar.innerHTML =
          '<div class="pmz-inspector-head">' +
          '  <img class="pmz-ench-pixel" src="' + it.icon + '" alt="">' +
          '  <div>' +
          '    <h3 class="pmz-inspector-title">' + escapeHtml(it.nameUk) + '</h3>' +
          '    <div class="pmz-inspector-sub">' + escapeHtml(it.en) + (it.subNote ? ' · ' + escapeHtml(it.subNote) : '') + '</div>' +
          '  </div>' +
          '</div>' +
          '<div class="pmz-inspector-section">' +
          '  <div class="pmz-inspector-label">Доступні зачарування (' + enchs.length + ')</div>' +
          '  <div class="pmz-inspector-chips">' +
          enchs.map(function (ce) {
            return '<button type="button" class="pmz-chip-btn" data-inspect-ench="' + ce.id + '">' +
              '<img class="pmz-ench-pixel" src="' + ce.icon + '" alt="">' +
              '<span>' + escapeHtml(enchLabel(ce)) + '</span>' +
              '</button>';
          }).join('') +
          '  </div>' +
          '</div>' +
          '<div style="margin-top:auto;padding-top:6px;">' +
          '  <button type="button" class="pmz-ench-btn primary" id="pmz-insp-open-dir" style="width:100%;">Симулятор збірки в довіднику →</button>' +
          '</div>';

        var openDirBtn = document.getElementById('pmz-insp-open-dir');
        if (openDirBtn) {
          openDirBtn.addEventListener('click', function () {
            state.dir.category = 'all';
            state.dir.search = it.nameUk;
            var dirInput = document.getElementById('pmz-dir-search');
            if (dirInput) dirInput.value = it.nameUk;
            setTab('items', true);
          });
        }
      } else {
        cmapSidebar.innerHTML =
          '<div class="pmz-inspector-head">' +
          '  <img src="images/icons/icon-enchantments.png" alt="">' +
          '  <div>' +
          '    <h3 class="pmz-inspector-title">Мапа сумісності</h3>' +
          '    <div class="pmz-inspector-sub">43 зачарування · оновлено під Спис і Булаву</div>' +
          '  </div>' +
          '</div>' +
          '<p class="pmz-inspector-desc">Натисни на будь-який <b>предмет</b>, щоб побачити всі його зачарування, або на <b>книгу</b>, щоб побачити конфлікти, переклад Java/Bedrock і де її купити в трейд-холі.</p>' +
          '<div class="pmz-inspector-section">' +
          '  <div class="pmz-inspector-label">Легенда</div>' +
          '  <div class="pmz-legend-list">' +
          '    <div class="pmz-legend-row"><span class="pmz-legend-swatch" style="background:rgba(19,115,66,0.5);border:1.5px solid #4ade80;"></span><span>Виділене / сумісне</span></div>' +
          '    <div class="pmz-legend-row"><span class="pmz-legend-swatch" style="background:rgba(127,29,29,0.5);border:1.5px dashed #f87171;"></span><span>Взаємовиключне (конфлікт)</span></div>' +
          '    <div class="pmz-legend-row"><span class="pmz-legend-swatch" style="background:rgba(250,204,21,0.12);border:1.5px dashed #facc15;"></span><span>Пунктирна рамка — обери лише 1</span></div>' +
          '    <div class="pmz-legend-row"><span class="pmz-ench-pill-badge is-new">НОВЕ</span><span>Спис і Випад III (ванільна книга)</span></div>' +
          '    <div class="pmz-legend-row"><span class="pmz-ench-pill-badge is-treasure">Скарб</span><span>Не продається у жителів</span></div>' +
          '  </div>' +
          '</div>' +
          '<div class="pmz-inspector-section">' +
          '  <div class="pmz-inspector-label">Що виправлено порівняно зі старою мапою</div>' +
          '  <ul style="margin:0;padding-left:18px;font-size:12px;color:#b8c0cd;line-height:1.5;">' +
          '    <li>Додано <b>Спис</b> і його зачарування <b>Випад III</b>.</li>' +
          '    <li>На <b>Булаву</b> додано <b>Силу вогню II</b> та прибрано помилкову <b>Гостроту V</b>.</li>' +
          '    <li>Позначено <b>Ефективність V</b> для ножиць та Java-ексклюзивність <b>Нищівного леза</b>.</li>' +
          '  </ul>' +
          '</div>';
      }

      // Wire clickable chips inside sidebar
      cmapSidebar.querySelectorAll('[data-inspect-ench]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.cmap.selectedType = 'ench';
          state.cmap.selectedId = b.getAttribute('data-inspect-ench');
          updateCmapHighlights();
          renderCmapSidebar();
        });
      });
      cmapSidebar.querySelectorAll('[data-inspect-item]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.cmap.selectedType = 'item';
          state.cmap.selectedId = b.getAttribute('data-inspect-item');
          updateCmapHighlights();
          renderCmapSidebar();
        });
      });
    }

    function applyCmapTransform() {
      cmapStage.style.transform =
        'translate(' + Math.round(state.cmap.tx) + 'px, ' + Math.round(state.cmap.ty) + 'px) scale(' + state.cmap.scale.toFixed(4) + ')';
      if (cmapZoomVal) cmapZoomVal.textContent = Math.round(state.cmap.scale * 100) + '%';
    }

    function fitCmapToViewport() {
      if (!cmapViewport) return;
      var rect = cmapViewport.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) return;
      var pad = 16;
      var sx = (rect.width - pad * 2) / STAGE_W;
      var sy = (rect.height - pad * 2) / STAGE_H;
      var scale = clamp(Math.min(sx, sy), 0.28, 1.35);
      state.cmap.scale = scale;
      state.cmap.tx = Math.round((rect.width - STAGE_W * scale) / 2);
      state.cmap.ty = Math.round((rect.height - STAGE_H * scale) / 2);
      applyCmapTransform();
    }

    function zoomCmapAt(factor, clientX, clientY) {
      var rect = cmapViewport.getBoundingClientRect();
      var cx = (clientX != null ? clientX : rect.left + rect.width / 2) - rect.left;
      var cy = (clientY != null ? clientY : rect.top + rect.height / 2) - rect.top;
      var prev = state.cmap.scale;
      var next = clamp(prev * factor, 0.3, 2.2);
      if (Math.abs(next - prev) < 0.001) return;
      var worldX = (cx - state.cmap.tx) / prev;
      var worldY = (cy - state.cmap.ty) / prev;
      state.cmap.scale = next;
      state.cmap.tx = cx - worldX * next;
      state.cmap.ty = cy - worldY * next;
      applyCmapTransform();
    }

    // Pan & Zoom events
    cmapViewport.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.pmz-cmap-hud')) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      state.cmap.dragging = true;
      state.cmap.moved = false;
      state.cmap.dragStartX = e.clientX;
      state.cmap.dragStartY = e.clientY;
      state.cmap.dragOriginTx = state.cmap.tx;
      state.cmap.dragOriginTy = state.cmap.ty;
      cmapViewport.classList.add('is-dragging');
    });

    global.addEventListener('pointermove', function (e) {
      if (!state.cmap.dragging) return;
      var dx = e.clientX - state.cmap.dragStartX;
      var dy = e.clientY - state.cmap.dragStartY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) state.cmap.moved = true;
      state.cmap.tx = state.cmap.dragOriginTx + dx;
      state.cmap.ty = state.cmap.dragOriginTy + dy;
      applyCmapTransform();
    });

    global.addEventListener('pointerup', function () {
      if (!state.cmap.dragging) return;
      state.cmap.dragging = false;
      cmapViewport.classList.remove('is-dragging');
      setTimeout(function () { state.cmap.moved = false; }, 20);
    });

    cmapViewport.addEventListener('click', function (e) {
      if (state.cmap.moved) return;
      if (!e.target.closest('[data-cmap-item]') && !e.target.closest('[data-cmap-ench]') && !e.target.closest('.pmz-cmap-hud')) {
        state.cmap.selectedType = null;
        state.cmap.selectedId = null;
        updateCmapHighlights();
        renderCmapSidebar();
      }
    });

    cmapViewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      var factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomCmapAt(factor, e.clientX, e.clientY);
    }, { passive: false });

    document.getElementById('pmz-cmap-zoom-in').addEventListener('click', function () { zoomCmapAt(1.2); });
    document.getElementById('pmz-cmap-zoom-out').addEventListener('click', function () { zoomCmapAt(0.82); });
    document.getElementById('pmz-cmap-fit').addEventListener('click', fitCmapToViewport);
    document.getElementById('pmz-cmap-clear-sel').addEventListener('click', function () {
      state.cmap.selectedType = null;
      state.cmap.selectedId = null;
      state.cmap.search = '';
      var inp = document.getElementById('pmz-cmap-search');
      if (inp) inp.value = '';
      updateCmapHighlights();
      renderCmapSidebar();
    });

    var fsBtn = document.getElementById('pmz-cmap-fullscreen');
    var mapPanelEl = container.querySelector('[data-ench-panel="map"]');
    function setCmapFullscreen(enable) {
      var isFs = !!enable;
      state.cmap.fullscreen = isFs;
      if (mapPanelEl) mapPanelEl.classList.toggle('is-fullscreen', isFs);
      document.body.classList.toggle('pmz-ench-fullscreen-active', isFs);
      fsBtn.classList.toggle('is-active', isFs);
      fsBtn.textContent = isFs ? '✕ Вийти з повного екрана' : 'На весь екран';
      setTimeout(fitCmapToViewport, 45);
    }
    fsBtn.addEventListener('click', function () {
      setCmapFullscreen(!state.cmap.fullscreen);
    });

    global.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.cmap.fullscreen) setCmapFullscreen(false);
    });

    document.getElementById('pmz-cmap-search').addEventListener('input', function (e) {
      state.cmap.search = e.target.value;
      if (state.cmap.search.trim()) {
        state.cmap.selectedType = null;
        state.cmap.selectedId = null;
      }
      updateCmapHighlights();
    });

    // =========================================================================
    // TAB 2: ITEM DIRECTORY & BUILD SIMULATOR
    // =========================================================================
    var dirCatWrap = document.getElementById('pmz-dir-cat-filters');
    var dirGrid = document.getElementById('pmz-dir-grid');
    var dirCurseBtn = document.getElementById('pmz-dir-toggle-curses');

    function renderDirCategories() {
      dirCatWrap.innerHTML = DATA.ITEM_CATEGORIES.map(function (c) {
        return '<button type="button" class="pmz-ench-btn sm' + (state.dir.category === c.id ? ' is-active' : '') + '" data-dir-cat="' + c.id + '">' + escapeHtml(c.label) + '</button>';
      }).join('');
      dirCatWrap.querySelectorAll('[data-dir-cat]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.dir.category = b.getAttribute('data-dir-cat');
          renderDirCategories();
          renderItemDirectory();
        });
      });
    }

    function openEnchantmentInfoModal(enchId) {
      var e = DATA.ENCH_BY_ID[enchId];
      if (!e) return;
      var alt = DATA.getAltEnchName(e, state.langMode);
      var sellers = findVillagersSelling(e.id);
      var conflictStr = (e.conflicts && e.conflicts.length)
        ? e.conflicts.map(function (cid) { return enchLabel(cid); }).join(', ')
        : 'Немає (сумісне з усіма іншими)';

      openDialog(
        '<div class="pmz-dlg-head">' +
        '  <h3 class="pmz-dlg-title"><img class="pmz-ench-pixel" src="' + e.icon + '" style="width:24px;height:24px;" alt=""> ' + escapeHtml(enchLabel(e)) + '</h3>' +
        '  <button type="button" class="pmz-dlg-close" data-close-dlg aria-label="Закрити">&times;</button>' +
        '</div>' +
        '<div class="pmz-dlg-body">' +
        '  <div style="font-size:12px;color:#9da4b0;">' + escapeHtml(e.en) + (alt ? ' · <b>' + escapeHtml(alt) + '</b>' : '') + '</div>' +
        '  <p style="margin:0;font-size:13.5px;line-height:1.5;">' + escapeHtml(e.desc) + '</p>' +
        '  <div style="font-size:12.5px;"><b style="color:#cbd5e1;">Де отримати:</b> <span style="color:#a8b0bd;">' + escapeHtml(e.source) + '</span></div>' +
        '  <div style="font-size:12.5px;"><b style="color:#fca5a5;">Взаємовиключність:</b> <span style="color:#d6dce6;">' + escapeHtml(conflictStr) + '</span></div>' +
        '</div>' +
        '<div class="pmz-dlg-foot">' +
        '  <button type="button" class="pmz-ench-btn sm" id="pmz-dlg-goto-map">На мапі сумісності</button>' +
        '  <div style="display:flex;gap:6px;">' +
        (e.tradable !== false
          ? ('<button type="button" class="pmz-ench-btn sm primary" id="pmz-dlg-goto-th">' + (sellers.length ? ('Трейд-хол (' + sellers.map(function (s) { return s.slotCode; }).join(', ') + ')') : 'Перевірити в трейд-холі') + '</button>')
          : '<span class="pmz-ench-pill-badge is-treasure">Не продається у жителів</span>') +
        '    <button type="button" class="pmz-ench-btn sm" data-close-dlg>Закрити</button>' +
        '  </div>' +
        '</div>'
      );

      var mBtn = document.getElementById('pmz-dlg-goto-map');
      if (mBtn) mBtn.addEventListener('click', function () { jumpToMapForEnchantment(e.id); });
      var tBtn = document.getElementById('pmz-dlg-goto-th');
      if (tBtn) tBtn.addEventListener('click', function () { jumpToTradeHallForEnchantment(e.id); });
    }

    function renderItemDirectory() {
      var q = state.dir.search.trim().toLowerCase();
      var items = DATA.ITEMS.filter(function (it) {
        if (state.dir.category !== 'all' && it.category !== state.dir.category) return false;
        return itemMatchesQuery(it, q);
      });

      if (items.length === 0) {
        dirGrid.innerHTML = '<div style="grid-column:1/-1;padding:24px;text-align:center;color:#9da4b0;background:#1c1e23;border:1px solid #2e323c;">Нічого не знайдено за запитом «' + escapeHtml(state.dir.search) + '».</div>';
        return;
      }

      dirGrid.innerHTML = items.map(function (it) {
        var allEnchs = DATA.getEnchantmentsForItem(it.id).filter(function (e) {
          return state.dir.showCurses || !e.curse;
        });
        var picked = state.dir.pickedByItem[it.id] || [];

        // Group enchantments cleanly: exclusive groups -> regular -> universal -> curses
        var exclusiveGroupsMap = {};
        var regular = [];
        var universal = [];
        var curses = [];

        allEnchs.forEach(function (e) {
          // Special handling: on Bow, Mending and Infinity form the bow_sustain exclusive group!
          if (it.id === 'bow' && (e.id === 'mending' || e.id === 'infinity')) {
            if (!exclusiveGroupsMap.bow_sustain) exclusiveGroupsMap.bow_sustain = [];
            exclusiveGroupsMap.bow_sustain.push(e);
            return;
          }
          if (e.curse) {
            curses.push(e);
          } else if (e.conflictGroup && DATA.CONFLICT_GROUPS[e.conflictGroup]) {
            if (!exclusiveGroupsMap[e.conflictGroup]) exclusiveGroupsMap[e.conflictGroup] = [];
            exclusiveGroupsMap[e.conflictGroup].push(e);
          } else if (e.category === 'universal') {
            universal.push(e);
          } else {
            regular.push(e);
          }
        });

        function renderEnchPill(e) {
          var isPicked = picked.indexOf(e.id) !== -1;
          var blockedBy = [];
          if (!isPicked) {
            picked.forEach(function (pid) {
              if (DATA.areConflicting(e.id, pid)) blockedBy.push(enchNameOnly(pid));
            });
          }
          var isBlocked = blockedBy.length > 0;
          var cls = 'pmz-dir-ench-pill' + (isPicked ? ' is-picked' : '') + (isBlocked ? ' is-blocked' : '');
          var titleText = isBlocked
            ? ('Конфліктує з: ' + blockedBy.join(', '))
            : (enchLabel(e) + (DATA.getAltEnchName(e, state.langMode) ? ' (' + DATA.getAltEnchName(e, state.langMode) + ')' : ''));
          var statusMark = isPicked ? '<span class="pmz-pill-status" style="color:#4ade80;">✓</span>' : (isBlocked ? '<span class="pmz-pill-status" style="color:#f87171;">✕</span>' : '');
          var mini = '';
          if (e.isNew) mini = '<span class="pmz-cmap-mini-tag t-new">НОВЕ</span>';
          else if (e.javaOnly) mini = '<span class="pmz-cmap-mini-tag t-java">Java</span>';
          else if (e.tradable === false) mini = '<span class="pmz-cmap-mini-tag t-treasure">Скарб</span>';

          return (
            '<div style="display:inline-flex;align-items:center;">' +
            '  <button type="button" class="' + cls + '" data-sim-item="' + it.id + '" data-sim-ench="' + e.id + '" style="--ench-accent:' + e.accent + ';" title="' + escapeHtml(titleText) + '">' +
            '    <img class="pmz-ench-pixel" src="' + e.icon + '" alt="">' +
            '    <span>' + escapeHtml(enchLabel(e)) + '</span>' +
            mini +
            statusMark +
            '  </button>' +
            '  <button type="button" class="pmz-dir-info-btn" data-info-ench="' + e.id + '" title="Опис і трейд-хол">i</button>' +
            '</div>'
          );
        }

        var groupsHtml = '';
        Object.keys(exclusiveGroupsMap).forEach(function (gid) {
          var list = exclusiveGroupsMap[gid];
          if (list.length < 2) {
            list.forEach(function (e) { regular.push(e); });
            return;
          }
          var meta = DATA.CONFLICT_GROUPS[gid];
          groupsHtml +=
            '<div class="pmz-dir-group is-exclusive" style="--grp-color:' + meta.color + ';">' +
            '  <div class="pmz-dir-group-label"><span>' + escapeHtml(meta.label) + '</span><span>Взаємовиключні</span></div>' +
            '  <div class="pmz-dir-ench-list">' + list.map(renderEnchPill).join('') + '</div>' +
            '</div>';
        });

        if (regular.length) {
          groupsHtml +=
            '<div class="pmz-dir-group">' +
            '  <div class="pmz-dir-group-label"><span>Сумісні зачарування</span></div>' +
            '  <div class="pmz-dir-ench-list">' + regular.map(renderEnchPill).join('') + '</div>' +
            '</div>';
        }

        if (universal.length) {
          groupsHtml +=
            '<div class="pmz-dir-group">' +
            '  <div class="pmz-dir-group-label"><span>Базові (міцність)</span></div>' +
            '  <div class="pmz-dir-ench-list">' + universal.map(renderEnchPill).join('') + '</div>' +
            '</div>';
        }

        if (curses.length) {
          groupsHtml +=
            '<div class="pmz-dir-group">' +
            '  <div class="pmz-dir-group-label" style="color:#fca5a5;"><span>Прокляття</span></div>' +
            '  <div class="pmz-dir-ench-list">' + curses.map(renderEnchPill).join('') + '</div>' +
            '</div>';
        }

        return (
          '<article class="pmz-item-card" style="--item-accent:' + it.accent + ';">' +
          '  <div class="pmz-item-card-head">' +
          '    <div class="pmz-item-card-titlewrap">' +
          '      <div class="pmz-item-icon-box">' +
          '        <img class="pmz-ench-pixel" src="' + it.icon + '" alt="">' +
          '      </div>' +
          '      <div>' +
          '        <h3 class="pmz-item-name">' + escapeHtml(it.nameUk) + (it.isNew ? ' <span class="pmz-ench-pill-badge is-new">НОВЕ</span>' : '') + '</h3>' +
          '        <div class="pmz-item-sub">' + escapeHtml(it.en) + (it.subNote ? ' · ' + escapeHtml(it.subNote) : '') + '</div>' +
          '      </div>' +
          '    </div>' +
          '    <span class="pmz-ench-pill-badge">' + allEnchs.length + ' чар</span>' +
          '  </div>' +
          '  <div class="pmz-item-card-body">' + groupsHtml + '</div>' +
          '  <div class="pmz-item-card-foot">' +
          '    <span>' + (picked.length ? ('Обрано в збірці: <b style="color:#4ade80;">' + picked.length + '</b>') : 'Клікни чари для перевірки збірки') + '</span>' +
          (picked.length ? ('<button type="button" class="pmz-ench-btn sm" data-sim-reset="' + it.id + '">Очистити</button>') : '') +
          '  </div>' +
          '</article>'
        );
      }).join('');

      // Wire simulator toggles & info buttons
      dirGrid.querySelectorAll('[data-sim-item]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var itemId = btn.getAttribute('data-sim-item');
          var enchId = btn.getAttribute('data-sim-ench');
          var arr = state.dir.pickedByItem[itemId] || [];
          var idx = arr.indexOf(enchId);
          if (idx !== -1) {
            arr.splice(idx, 1);
          } else {
            // Remove conflicting ones if user clicks a blocked pill? Better: replace conflicting or toggle!
            // If blocked, show why and offer swap cleanly:
            var conflicts = arr.filter(function (pid) { return DATA.areConflicting(enchId, pid); });
            if (conflicts.length > 0) {
              // Swap conflicting enchantment so simulator feels snappy!
              arr = arr.filter(function (pid) { return !DATA.areConflicting(enchId, pid); });
              arr.push(enchId);
              showToast('Замінено несумісне: ' + conflicts.map(enchNameOnly).join(', ') + ' → ' + enchNameOnly(enchId));
            } else {
              arr.push(enchId);
            }
          }
          state.dir.pickedByItem[itemId] = arr;
          renderItemDirectory();
        });
      });

      dirGrid.querySelectorAll('[data-sim-reset]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          delete state.dir.pickedByItem[btn.getAttribute('data-sim-reset')];
          renderItemDirectory();
        });
      });

      dirGrid.querySelectorAll('[data-info-ench]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          openEnchantmentInfoModal(btn.getAttribute('data-info-ench'));
        });
      });
    }

    document.getElementById('pmz-dir-search').addEventListener('input', function (e) {
      state.dir.search = e.target.value;
      renderItemDirectory();
    });

    dirCurseBtn.addEventListener('click', function () {
      state.dir.showCurses = !state.dir.showCurses;
      dirCurseBtn.classList.toggle('is-active', state.dir.showCurses);
      dirCurseBtn.textContent = state.dir.showCurses ? 'Прокляття: увімк.' : 'Прокляття: прихов.';
      renderItemDirectory();
    });

    // =========================================================================
    // TAB 3: TRADING HALL MAP & VISUAL EDITOR
    // =========================================================================
    var thCorridorWrap = document.getElementById('pmz-th-corridor-wrap');
    var thStatusBar = document.getElementById('pmz-th-status-bar');
    var thMissingWrap = document.getElementById('pmz-th-missing-wrap');
    var thEditActions = document.getElementById('pmz-th-edit-actions');

    function getMissingTradableEnchantments() {
      var present = {};
      state.th.data.rows.forEach(function (row) {
        row.slots.forEach(function (slot) {
          slot.trades.forEach(function (t) {
            present[t.enchId] = true;
          });
        });
      });
      return DATA.ENCHANTMENTS.filter(function (e) {
        return e.tradable !== false && !e.curse && !present[e.id];
      });
    }

    function renderTradingHall() {
      var isEdit = state.th.mode === 'edit';
      thEditActions.style.display = isEdit ? 'flex' : 'none';
      thCorridorWrap.classList.toggle('is-grid-mode', state.th.layoutMode === 'grid');

      container.querySelectorAll('[data-th-mode]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-th-mode') === state.th.mode);
      });

      var q = state.th.search.trim().toLowerCase();
      var totalVillagers = 0;
      var totalTrades = 0;
      var matchedCount = 0;

      state.th.data.rows.forEach(function (row) {
        row.slots.forEach(function (slot) {
          if (slot.trades.length > 0) totalVillagers++;
          totalTrades += slot.trades.length;
        });
      });

      var missingList = getMissingTradableEnchantments();

      // Missing checklist box
      if (state.th.showMissing) {
        thMissingWrap.style.display = 'block';
        if (missingList.length === 0) {
          thMissingWrap.innerHTML =
            '<div class="pmz-th-missing-box">' +
            '  <div class="pmz-th-missing-title" style="color:#4ade80;"><span>Усі торгуємі зачарування (без проклять) є в трейд-холі!</span></div>' +
            '</div>';
        } else {
          thMissingWrap.innerHTML =
            '<div class="pmz-th-missing-box">' +
            '  <div class="pmz-th-missing-title"><span>Немає в трейд-холі (' + missingList.length + '):</span><span style="font-weight:400;color:#9da4b0;">Без урахування проклять та скарбових чар</span></div>' +
            '  <div class="pmz-inspector-chips">' +
            missingList.map(function (e) {
              return '<span class="pmz-chip-btn" style="cursor:default;">' +
                '<img class="pmz-ench-pixel" src="' + e.icon + '" alt="">' +
                '<span>' + escapeHtml(enchLabel(e)) + '</span>' +
                '</span>';
            }).join('') +
            '  </div>' +
            '</div>';
        }
      } else {
        thMissingWrap.style.display = 'none';
      }

      function slotMatches(slot) {
        if (!q) return false;
        if (slot.section && slot.section.toLowerCase().indexOf(q) !== -1) return true;
        if (slot.note && slot.note.toLowerCase().indexOf(q) !== -1) return true;
        for (var i = 0; i < slot.trades.length; i++) {
          var e = DATA.ENCH_BY_ID[slot.trades[i].enchId];
          if (e && enchMatchesQuery(e, q)) return true;
        }
        return false;
      }

      function renderRowHtml(row, rIdx) {
        var prefix = rIdx === 0 ? 'В' : 'Н';
        var cards = row.slots.map(function (slot, sIdx) {
          var hasMatch = q ? slotMatches(slot) : false;
          if (hasMatch) matchedCount++;
          var isDimmed = q && !hasMatch;
          var isEmpty = slot.trades.length === 0;
          var primary = slot.trades[0];
          var primaryEnch = primary ? DATA.ENCH_BY_ID[primary.enchId] : null;
          var accent = primaryEnch ? primaryEnch.accent : '#475569';

          var cls = 'pmz-th-stall' +
            (isEmpty ? ' is-empty' : '') +
            (hasMatch ? ' is-highlight' : '') +
            (isDimmed ? ' is-dimmed' : '');

          var mainHtml = '';
          if (primaryEnch) {
            var priceHtml = primary.price
              ? '<div class="pmz-th-price"><img class="pmz-ench-pixel" src="images/enchantments/items/emerald.png" alt="">' + primary.price + '</div>'
              : '';
            mainHtml =
              '<div class="pmz-th-main-trade">' +
              '  <img class="pmz-ench-pixel" src="' + primaryEnch.icon + '" alt="">' +
              '  <div>' +
              '    <div class="pmz-th-main-name">' + escapeHtml(enchLabel(primaryEnch, primary.level)) + '</div>' +
              priceHtml +
              '  </div>' +
              '</div>';
          } else {
            mainHtml =
              '<div class="pmz-th-main-trade" style="opacity:0.75;">' +
              '  <img class="pmz-ench-pixel" src="images/enchantments/items/lectern.png" alt="">' +
              '  <div class="pmz-th-main-name" style="color:#9da4b0;">Вільний слот</div>' +
              '</div>';
          }

          var extraHtml = '';
          if (slot.trades.length > 1) {
            extraHtml =
              '<div class="pmz-th-extra-list">' +
              slot.trades.slice(1).map(function (tr) {
                var te = DATA.ENCH_BY_ID[tr.enchId];
                if (!te) return '';
                var trMatch = q && enchMatchesQuery(te, q);
                return (
                  '<div class="pmz-th-extra-item' + (trMatch ? ' is-match' : '') + '">' +
                  '  <img class="pmz-ench-pixel" src="' + te.icon + '" alt="">' +
                  '  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(enchLabel(te, tr.level)) + '</span>' +
                  (tr.price ? ('<span class="pmz-th-extra-price">' + tr.price + '</span>') : '') +
                  '</div>'
                );
              }).join('') +
              '</div>';
          }

          var noteHtml = slot.note ? ('<div class="pmz-th-note">' + escapeHtml(slot.note) + '</div>') : '';
          var editBadge = isEdit ? '<div class="pmz-th-edit-hint">Редагувати</div>' : '';

          return (
            '<div class="' + cls + '" data-th-row="' + rIdx + '" data-th-slot="' + sIdx + '" style="--stall-accent:' + accent + ';" tabindex="0" role="button">' +
            '  <div class="pmz-th-stall-top">' +
            '    <span class="pmz-th-stall-num">' + prefix + (sIdx + 1) + '</span>' +
            '    <span class="pmz-th-stall-sec" title="' + escapeHtml(slot.section) + '">' + escapeHtml(slot.section || '—') + '</span>' +
            '  </div>' +
            mainHtml +
            extraHtml +
            noteHtml +
            editBadge +
            '</div>'
          );
        }).join('');

        if (isEdit) {
          cards += '<button type="button" class="pmz-th-add-slot" data-th-add-row="' + rIdx + '"><span style="font-size:20px;line-height:1;">+</span><span>Додати жителя</span></button>';
        }
        return cards;
      }

      var maxCols = Math.max(
        state.th.data.rows[0] ? state.th.data.rows[0].slots.length : 0,
        state.th.data.rows[1] ? state.th.data.rows[1].slots.length : 0
      );
      var aisleCells = '';
      for (var c = 0; c < maxCols; c++) {
        aisleCells += '<div class="pmz-th-aisle-cell">#' + (c + 1) + '</div>';
      }

      var r0 = state.th.data.rows[0];
      var r1 = state.th.data.rows[1];

      thCorridorWrap.innerHTML =
        '<div class="pmz-th-corridor">' +
        '  <div class="pmz-th-row-label"><span>' + escapeHtml(r0 ? r0.name : 'Верхній ряд') + ' (' + (r0 ? r0.slots.length : 0) + ')</span><span>Вхід у коридор зліва →</span></div>' +
        '  <div class="pmz-th-row">' + (r0 ? renderRowHtml(r0, 0) : '') + '</div>' +
        '  <div class="pmz-th-aisle">' +
        '    <div class="pmz-th-aisle-nums">' + aisleCells + '</div>' +
        '  </div>' +
        '  <div class="pmz-th-row">' + (r1 ? renderRowHtml(r1, 1) : '') + '</div>' +
        '  <div class="pmz-th-row-label"><span>' + escapeHtml(r1 ? r1.name : 'Нижній ряд') + ' (' + (r1 ? r1.slots.length : 0) + ')</span></div>' +
        '</div>';

      thStatusBar.innerHTML =
        '<span>Заселено жителів: <b style="color:#eef1f5;">' + totalVillagers + '</b> · Загалом книг у торгах: <b style="color:#eef1f5;">' + totalTrades + '</b> · Бракує торгуємих: <b style="color:' + (missingList.length ? '#fbbf24' : '#4ade80') + ';">' + missingList.length + '</b></span>' +
        (q
          ? ('<span>Знайдено жителів: <b style="color:#4ade80;">' + matchedCount + '</b></span>')
          : ('<span>' + (isEdit ? 'Режим редагування: натисни на будь-якого жителя, щоб додати книги, ціни або пересунути його.' : 'Натисни на жителя, щоб побачити всі його книги та переклади.') + '</span>'));

      // Wire stall click events
      thCorridorWrap.querySelectorAll('.pmz-th-stall').forEach(function (el) {
        function handleActivate() {
          var rIdx = parseInt(el.getAttribute('data-th-row'), 10);
          var sIdx = parseInt(el.getAttribute('data-th-slot'), 10);
          if (state.th.mode === 'edit') {
            openVillagerEditorModal(rIdx, sIdx);
          } else {
            openVillagerViewModal(rIdx, sIdx);
          }
        }
        el.addEventListener('click', handleActivate);
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleActivate();
          }
        });
      });

      thCorridorWrap.querySelectorAll('[data-th-add-row]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var rIdx = parseInt(btn.getAttribute('data-th-add-row'), 10);
          var row = state.th.data.rows[rIdx];
          if (!row) return;
          row.slots.push({ id: generateSlotId(), section: '', note: '', trades: [] });
          persistTradingHall();
          renderTradingHall();
          openVillagerEditorModal(rIdx, row.slots.length - 1);
        });
      });
    }

    function openVillagerViewModal(rIdx, sIdx) {
      var row = state.th.data.rows[rIdx];
      var slot = row && row.slots[sIdx];
      if (!slot) return;
      var code = (rIdx === 0 ? 'В' : 'Н') + (sIdx + 1);

      var tradesHtml = slot.trades.length
        ? slot.trades.map(function (tr, idx) {
          var e = DATA.ENCH_BY_ID[tr.enchId];
          if (!e) return '';
          var alt = DATA.getAltEnchName(e, state.langMode);
          return (
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;background:#15171c;border:1px solid #2f3340;">' +
            '  <div style="display:flex;align-items:center;gap:10px;">' +
            '    <img class="pmz-ench-pixel" src="' + e.icon + '" style="width:26px;height:26px;" alt="">' +
            '    <div>' +
            '      <div style="font-size:14px;font-weight:700;color:#fff;">' + escapeHtml(enchLabel(e, tr.level)) + (idx === 0 ? ' <span class="pmz-ench-pill-badge">Основна</span>' : '') + '</div>' +
            '      <div style="font-size:11.5px;color:#9da4b0;">' + escapeHtml(e.en) + (alt ? ' · ' + escapeHtml(alt) : '') + '</div>' +
            '    </div>' +
            '  </div>' +
            '  <div style="display:flex;align-items:center;gap:8px;">' +
            (tr.price ? ('<span class="pmz-th-price" style="font-size:13px;"><img class="pmz-ench-pixel" src="images/enchantments/items/emerald.png" alt="">' + tr.price + '</span>') : '') +
            '    <button type="button" class="pmz-ench-btn sm" data-view-map-ench="' + e.id + '">На мапі</button>' +
            '  </div>' +
            '</div>'
          );
        }).join('')
        : '<div style="padding:14px;text-align:center;color:#9da4b0;background:#15171c;border:1px dashed #3a3f4d;">У цього слота ще немає призначених книг.</div>';

      openDialog(
        '<div class="pmz-dlg-head">' +
        '  <h3 class="pmz-dlg-title"><img class="pmz-ench-pixel" src="images/enchantments/items/lectern.png" style="width:22px;height:22px;" alt=""> Житель ' + code + (slot.section ? ' · ' + escapeHtml(slot.section) : '') + '</h3>' +
        '  <button type="button" class="pmz-dlg-close" data-close-dlg aria-label="Закрити">&times;</button>' +
        '</div>' +
        '<div class="pmz-dlg-body">' +
        '  <div style="font-size:12px;color:#9da4b0;">' + escapeHtml(row.name) + ', позиція #' + (sIdx + 1) + '</div>' +
        '  <div style="display:flex;flex-direction:column;gap:8px;">' + tradesHtml + '</div>' +
        (slot.note ? ('<div style="font-size:12.5px;color:#cbd5e1;padding:8px 10px;background:#171a20;border-left:3px solid #60a5fa;">' + escapeHtml(slot.note) + '</div>') : '') +
        '</div>' +
        '<div class="pmz-dlg-foot">' +
        '  <button type="button" class="pmz-ench-btn sm primary" id="pmz-view-switch-edit">Редагувати цього жителя</button>' +
        '  <button type="button" class="pmz-ench-btn sm" data-close-dlg>Закрити</button>' +
        '</div>'
      );

      modal.querySelectorAll('[data-view-map-ench]').forEach(function (b) {
        b.addEventListener('click', function () {
          jumpToMapForEnchantment(b.getAttribute('data-view-map-ench'));
        });
      });
      var editBtn = document.getElementById('pmz-view-switch-edit');
      if (editBtn) {
        editBtn.addEventListener('click', function () {
          state.th.mode = 'edit';
          renderTradingHall();
          openVillagerEditorModal(rIdx, sIdx);
        });
      }
    }

    function openVillagerEditorModal(rIdx, sIdx) {
      var row = state.th.data.rows[rIdx];
      var slot = row && row.slots[sIdx];
      if (!slot) return;

      var draft = deepClone(slot);
      var code = (rIdx === 0 ? 'В' : 'Н') + (sIdx + 1);

      var sortedEnchs = DATA.ENCHANTMENTS.slice().sort(function (a, b) {
        return enchNameOnly(a).localeCompare(enchNameOnly(b), 'uk');
      });

      function buildEnchOptions(selectedId) {
        return sortedEnchs.map(function (e) {
          var rom = DATA.formatLevel(e.maxLevel, e.maxLevel);
          var label = enchNameOnly(e) + (rom ? ' (до ' + rom + ')' : '') + (e.tradable === false ? ' [Скарб]' : '');
          return '<option value="' + e.id + '"' + (e.id === selectedId ? ' selected' : '') + '>' + escapeHtml(label) + '</option>';
        }).join('');
      }

      function renderEditorContent() {
        var rowsHtml = draft.trades.length
          ? draft.trades.map(function (tr, idx) {
            var ench = DATA.ENCH_BY_ID[tr.enchId] || sortedEnchs[0];
            var lvlOpts = '';
            for (var l = 1; l <= ench.maxLevel; l++) {
              lvlOpts += '<option value="' + l + '"' + (l === tr.level ? ' selected' : '') + '>' + (DATA.ROMAN[l] || l) + '</option>';
            }
            return (
              '<div class="pmz-trade-edit-row" data-trade-idx="' + idx + '">' +
              '  <img class="pmz-ench-pixel" src="' + ench.icon + '" alt="">' +
              '  <select data-trade-ench="' + idx + '">' + buildEnchOptions(tr.enchId) + '</select>' +
              '  <select data-trade-lvl="' + idx + '" title="Рівень">' + lvlOpts + '</select>' +
              '  <input type="number" min="1" max="64" placeholder="Смарагди" data-trade-price="' + idx + '" value="' + (tr.price != null ? tr.price : '') + '">' +
              '  <div style="display:flex;gap:3px;">' +
              (idx > 0 ? ('<button type="button" class="pmz-ench-btn sm" data-trade-up="' + idx + '" title="Зробити вище">↑</button>') : '') +
              '    <button type="button" class="pmz-ench-btn sm danger" data-trade-del="' + idx + '" title="Видалити торг">✕</button>' +
              '  </div>' +
              '</div>'
            );
          }).join('')
          : '<div style="padding:12px;text-align:center;color:#9da4b0;background:#15171c;border:1px dashed #353944;font-size:12px;">Немає жодної книги. Натисни «+ Додати книгу» нижче.</div>';

        openDialog(
          '<div class="pmz-dlg-head">' +
          '  <h3 class="pmz-dlg-title">Редагувати жителя ' + code + '</h3>' +
          '  <button type="button" class="pmz-dlg-close" data-close-dlg aria-label="Закрити">&times;</button>' +
          '</div>' +
          '<div class="pmz-dlg-body">' +
          '  <div class="pmz-form-row">' +
          '    <div class="pmz-form-field">' +
          '      <label for="pmz-ed-sec">Секція (група)</label>' +
          '      <input type="text" id="pmz-ed-sec" placeholder="Броня, Зброя, Спис..." value="' + escapeHtml(draft.section) + '">' +
          '    </div>' +
          '    <div class="pmz-form-field">' +
          '      <label for="pmz-ed-note">Примітка (необов’язково)</label>' +
          '      <input type="text" id="pmz-ed-note" placeholder="Наприклад: 1 лікування, біля входу..." value="' + escapeHtml(draft.note) + '">' +
          '    </div>' +
          '  </div>' +
          '  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '    <span style="font-size:12px;font-weight:700;color:#cbd5e1;">Книги, які продає житель (' + draft.trades.length + ')</span>' +
          '    <button type="button" class="pmz-ench-btn sm primary" id="pmz-ed-add-trade">+ Додати книгу</button>' +
          '  </div>' +
          '  <div class="pmz-trade-edit-list">' + rowsHtml + '</div>' +
          '  <div style="display:flex;flex-wrap:wrap;gap:6px;padding-top:6px;border-top:1px solid #2d313c;">' +
          '    <button type="button" class="pmz-ench-btn sm" id="pmz-ed-move-left"' + (sIdx <= 0 ? ' disabled' : '') + '>← Пересунути вліво</button>' +
          '    <button type="button" class="pmz-ench-btn sm" id="pmz-ed-move-right"' + (sIdx >= row.slots.length - 1 ? ' disabled' : '') + '>Пересунути вправо →</button>' +
          '    <button type="button" class="pmz-ench-btn sm" id="pmz-ed-swap-row">Перенести в інший ряд</button>' +
          '    <button type="button" class="pmz-ench-btn sm danger" id="pmz-ed-del-slot" style="margin-left:auto;">Видалити слот</button>' +
          '  </div>' +
          '</div>' +
          '<div class="pmz-dlg-foot">' +
          '  <span style="font-size:11px;color:#9da4b0;">Після всіх правок натисни «Зберегти основу» на панелі.</span>' +
          '  <div style="display:flex;gap:6px;">' +
          '    <button type="button" class="pmz-ench-btn sm" data-close-dlg>Скасувати</button>' +
          '    <button type="button" class="pmz-ench-btn sm primary" id="pmz-ed-save">Застосувати</button>' +
          '  </div>' +
          '</div>'
        );

        document.getElementById('pmz-ed-sec').addEventListener('input', function (e) { draft.section = e.target.value; });
        document.getElementById('pmz-ed-note').addEventListener('input', function (e) { draft.note = e.target.value; });

        document.getElementById('pmz-ed-add-trade').addEventListener('click', function () {
          // Default to Lunge if missing, else Mending
          var defaultId = 'lunge';
          if (draft.trades.some(function (t) { return t.enchId === 'lunge'; })) defaultId = 'unbreaking';
          var e = DATA.ENCH_BY_ID[defaultId] || sortedEnchs[0];
          draft.trades.push({ enchId: e.id, level: e.maxLevel, price: null });
          renderEditorContent();
        });

        modal.querySelectorAll('[data-trade-ench]').forEach(function (sel) {
          sel.addEventListener('change', function () {
            var i = parseInt(sel.getAttribute('data-trade-ench'), 10);
            var newEnch = DATA.ENCH_BY_ID[sel.value];
            if (newEnch) {
              draft.trades[i].enchId = newEnch.id;
              draft.trades[i].level = newEnch.maxLevel;
              renderEditorContent();
            }
          });
        });

        modal.querySelectorAll('[data-trade-lvl]').forEach(function (sel) {
          sel.addEventListener('change', function () {
            var i = parseInt(sel.getAttribute('data-trade-lvl'), 10);
            draft.trades[i].level = parseInt(sel.value, 10) || 1;
          });
        });

        modal.querySelectorAll('[data-trade-price]').forEach(function (inp) {
          inp.addEventListener('input', function () {
            var i = parseInt(inp.getAttribute('data-trade-price'), 10);
            var v = inp.value.trim();
            draft.trades[i].price = v === '' ? null : clamp(parseInt(v, 10) || 1, 1, 64);
          });
        });

        modal.querySelectorAll('[data-trade-up]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var i = parseInt(btn.getAttribute('data-trade-up'), 10);
            if (i > 0) {
              var tmp = draft.trades[i - 1];
              draft.trades[i - 1] = draft.trades[i];
              draft.trades[i] = tmp;
              renderEditorContent();
            }
          });
        });

        modal.querySelectorAll('[data-trade-del]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var i = parseInt(btn.getAttribute('data-trade-del'), 10);
            draft.trades.splice(i, 1);
            renderEditorContent();
          });
        });

        document.getElementById('pmz-ed-move-left').addEventListener('click', function () {
          if (sIdx <= 0) return;
          row.slots[sIdx] = draft;
          var tmp = row.slots[sIdx - 1];
          row.slots[sIdx - 1] = row.slots[sIdx];
          row.slots[sIdx] = tmp;
          sIdx -= 1;
          persistTradingHall();
          renderTradingHall();
          openVillagerEditorModal(rIdx, sIdx);
        });

        document.getElementById('pmz-ed-move-right').addEventListener('click', function () {
          if (sIdx >= row.slots.length - 1) return;
          row.slots[sIdx] = draft;
          var tmp = row.slots[sIdx + 1];
          row.slots[sIdx + 1] = row.slots[sIdx];
          row.slots[sIdx] = tmp;
          sIdx += 1;
          persistTradingHall();
          renderTradingHall();
          openVillagerEditorModal(rIdx, sIdx);
        });

        document.getElementById('pmz-ed-swap-row').addEventListener('click', function () {
          var otherIdx = rIdx === 0 ? 1 : 0;
          var otherRow = state.th.data.rows[otherIdx];
          if (!otherRow) return;
          row.slots.splice(sIdx, 1);
          otherRow.slots.push(draft);
          persistTradingHall();
          renderTradingHall();
          closeDialog();
          showToast('Жителя перенесено в «' + otherRow.name + '».');
        });

        document.getElementById('pmz-ed-del-slot').addEventListener('click', function () {
          row.slots.splice(sIdx, 1);
          persistTradingHall();
          renderTradingHall();
          closeDialog();
          showToast('Слот ' + code + ' видалено.');
        });

        document.getElementById('pmz-ed-save').addEventListener('click', function () {
          row.slots[sIdx] = draft;
          persistTradingHall();
          renderTradingHall();
          closeDialog();
          showToast('Оновлено слот ' + code + '.');
        });
      }

      renderEditorContent();
    }

    // Wire Trading Hall toolbar controls
    container.querySelectorAll('[data-th-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.th.mode = btn.getAttribute('data-th-mode');
        renderTradingHall();
      });
    });

    document.getElementById('pmz-th-search').addEventListener('input', function (e) {
      state.th.search = e.target.value;
      renderTradingHall();
    });

    var thLayoutBtn = document.getElementById('pmz-th-toggle-layout');
    thLayoutBtn.addEventListener('click', function () {
      state.th.layoutMode = state.th.layoutMode === 'corridor' ? 'grid' : 'corridor';
      thLayoutBtn.textContent = state.th.layoutMode === 'corridor' ? 'Вигляд: Коридор' : 'Вигляд: Сітка';
      renderTradingHall();
    });

    var thMissingBtn = document.getElementById('pmz-th-toggle-missing');
    thMissingBtn.addEventListener('click', function () {
      state.th.showMissing = !state.th.showMissing;
      thMissingBtn.classList.toggle('is-active', state.th.showMissing);
      renderTradingHall();
    });

    document.getElementById('pmz-th-save-base').addEventListener('click', function (e) {
      saveTradingHallBaseJs(!!e.shiftKey);
    });

    document.getElementById('pmz-th-export-json').addEventListener('click', function () {
      var json = JSON.stringify(state.th.data, null, 2);
      downloadFile(json, 'pmz_trading_hall.json', 'application/json;charset=utf-8');
      showToast('Експортовано pmz_trading_hall.json');
    });

    var thImportInput = document.getElementById('pmz-th-import-file');
    document.getElementById('pmz-th-import-json').addEventListener('click', function () {
      thImportInput.value = '';
      thImportInput.click();
    });
    thImportInput.addEventListener('change', function () {
      var file = thImportInput.files && thImportInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(reader.result);
          state.th.data = normalizeTradingHallData(parsed);
          persistTradingHall();
          renderTradingHall();
          showToast('Імпортовано трейд-хол із файлу ' + file.name);
        } catch (err) {
          showToast('Не вдалося прочитати JSON-файл.', true);
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    document.getElementById('pmz-th-reset-base').addEventListener('click', function () {
      if (!global.confirm('Скинути локальні правки трейд-холу до базового файлу base_trading_hall_data.js?')) return;
      try { localStorage.removeItem(TH_STORAGE_KEY); } catch (e) {}
      state.th.data = normalizeTradingHallData(getBaseTradingHallData());
      renderTradingHall();
      showToast('Трейд-хол скинуто до базової версії.');
    });

    // ==================== INITIAL BOOT ====================
    renderDirCategories();
    syncHeaderUI();
    setTab(state.tab, false);

    // Refit map on resize if visible
    var resizeTimer = null;
    global.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.tab === 'map') fitCmapToViewport();
      }, 150);
    });
  }

  global.PMZEnchantments = {
    createEnchantmentsApp: createEnchantmentsApp
  };
})(window);

/* ==========================================================================
   PMZ Craft Wiki — Shared Client Logic
   (Font Switcher, Discord Modal, Live Search, Wiki Stats, Sidebar & Mobile Drawer)
   ========================================================================== */
(function () {
  'use strict';

  var FONT_STORAGE_KEY = 'pmz_font_mode';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isTemplateArticle(art) {
    if (!art) return true;
    var rel = (art.relPath || '').replace(/\\/g, '/').toLowerCase();
    var cat = (art.category || '').toLowerCase();
    var tags = (art.tags || []).map(function (t) { return (t || '').toLowerCase(); });
    if (/(^|\/)(templates?|шаблони?)(\/|$)/i.test(rel)) return true;
    if (/^(templates?|шаблони?)$/i.test(cat)) return true;
    if (tags.indexOf('template') !== -1 || tags.indexOf('шаблон') !== -1) return true;
    return false;
  }

  function ukPlural(n, one, few, many) {
    var mod10 = n % 10;
    var mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  /* ------------------------------------------------------------------------
     1. Font Switcher (Minecraft / Звичайний)
     ------------------------------------------------------------------------ */
  function getFontMode() {
    try {
      return localStorage.getItem(FONT_STORAGE_KEY) === 'default' ? 'default' : 'minecraft';
    } catch (e) {
      return 'minecraft';
    }
  }

  function applyFontMode(mode) {
    var normalized = mode === 'default' ? 'default' : 'minecraft';
    var isMc = normalized === 'minecraft';
    var link = document.getElementById('pmz-minecraft-fonts');
    if (link) {
      link.disabled = !isMc;
    }
    document.documentElement.setAttribute('data-pmz-font', normalized);
    document.querySelectorAll('[data-pmz-font-switch]').forEach(function (input) {
      input.checked = isMc;
      input.setAttribute('aria-checked', isMc ? 'true' : 'false');
    });
  }

  function initFontSwitcher() {
    applyFontMode(getFontMode());
    document.querySelectorAll('[data-pmz-font-switch]').forEach(function (input) {
      if (input.dataset.pmzFontWired) return;
      input.dataset.pmzFontWired = '1';
      input.addEventListener('change', function () {
        var next = input.checked ? 'minecraft' : 'default';
        try {
          localStorage.setItem(FONT_STORAGE_KEY, next);
        } catch (e) {}
        applyFontMode(next);
      });
    });
  }

  /* ------------------------------------------------------------------------
     2. Discord Modal (Shared across index.html and empty.html)
     ------------------------------------------------------------------------ */
  function ensureDiscordModal() {
    var modal = document.getElementById('discord-modal');
    if (!modal) {
      modal = document.createElement('dialog');
      modal.id = 'discord-modal';
      modal.className = 'pmz-modal';
      modal.setAttribute('closedby', 'any');
      modal.setAttribute('aria-labelledby', 'discord-modal-title');
      modal.innerHTML =
        '<div class="pmz-modal-header">' +
        '  <h3 id="discord-modal-title" class="pmz-modal-title">' +
        '    <svg width="20" height="20" viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>' +
        '    Наш Discord' +
        '  </h3>' +
        '  <button type="button" class="pmz-modal-close" aria-label="Закрити" data-close-discord-modal>&times;</button>' +
        '</div>' +
        '<div class="pmz-modal-body">' +
        '  <p>Щоб приєднатися в Discord, потрібно написати <b>Платону</b> в особисті повідомлення в Discord.</p>' +
        '  <button type="button" class="pmz-modal-ok" data-close-discord-modal>Зрозуміло</button>' +
        '</div>';
      document.body.appendChild(modal);
    }

    if (modal.dataset.pmzWired) return;
    modal.dataset.pmzWired = '1';

    function openDiscordModal(e) {
      if (e) e.preventDefault();
      document.body.classList.remove('pmz-mobile-menu-open');
      if (typeof modal.showModal === 'function') {
        if (!modal.open) modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
    }

    function closeDiscordModal() {
      if (typeof modal.close === 'function') {
        if (modal.open) modal.close();
      } else {
        modal.removeAttribute('open');
      }
    }

    document.querySelectorAll('#open-discord-modal, #n-Wiki-Discord a').forEach(function (el) {
      el.addEventListener('click', openDiscordModal);
    });
    modal.querySelectorAll('[data-close-discord-modal]').forEach(function (btn) {
      btn.addEventListener('click', closeDiscordModal);
    });
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeDiscordModal();
    });
  }

  /* ------------------------------------------------------------------------
     3. Search Engine & Autocomplete Dropdown
     ------------------------------------------------------------------------ */
  function stripMarkdown(md) {
    return String(md || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`]*`/g, ' ')
      .replace(/!\[\[[^\]]+\]\]/g, ' ')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, function (_, t, a) { return a || t; })
      .replace(/[#>*_~\-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getCategoryBadge(art) {
    var cat = (art.category || '').toLowerCase();
    var tags = (art.tags || []).map(function (t) { return (t || '').toLowerCase(); });
    if (cat === 'players' || tags.indexOf('player') !== -1) return 'Гравець';
    if (cat === 'location' || cat === 'locations' || tags.indexOf('location') !== -1) return 'Локація';
    if (cat === 'lore' || tags.indexOf('lore') !== -1) return 'Лор';
    if (cat === 'characters') return 'Персонаж';
    if (cat === 'memes') return 'Мем';
    if (cat === 'icebreg' || cat === 'iceberg') return 'Айсберг';
    return 'Стаття';
  }

  function highlightText(text, query) {
    var safe = escapeHtml(text);
    var q = String(query || '').trim();
    if (!q) return safe;
    var escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return safe.replace(new RegExp('(' + escapedQ + ')', 'ig'), '<mark>$1</mark>');
    } catch (e) {
      return safe;
    }
  }

  function buildSnippet(plainText, query) {
    if (!plainText) return '';
    var q = String(query || '').trim().toLowerCase();
    if (!q) return plainText.slice(0, 140);
    var idx = plainText.toLowerCase().indexOf(q);
    if (idx === -1) return plainText.slice(0, 140) + (plainText.length > 140 ? '…' : '');
    var start = Math.max(0, idx - 48);
    var end = Math.min(plainText.length, idx + q.length + 88);
    var prefix = start > 0 ? '…' : '';
    var suffix = end < plainText.length ? '…' : '';
    return prefix + plainText.slice(start, end).trim() + suffix;
  }

  function searchWiki(query) {
    var q = String(query || '').trim();
    if (!q) return [];
    var ql = q.toLowerCase();
    var databases = window.WIKI_DATABASES || {};
    var articles = window.WIKI_ARTICLES || {};
    var results = [];
    var seen = {};

    // Special pages
    var specials = [
      { title: 'Мапа', badge: 'Розділ', url: 'map/index.html', extra: 'інтерактивна карта сервера map' },
      { title: 'Еволюція гравців', badge: 'Розділ', url: 'empty.html?page=' + encodeURIComponent('Еволюція гравців'), extra: 'граф дерево гравці хто кого запросив' },
      { title: 'Айсберг', badge: 'Розділ', url: 'empty.html?page=' + encodeURIComponent('Айсберг'), extra: 'iceberg айзберг рівні меми лор' }
    ];
    specials.forEach(function (sp) {
      var tl = sp.title.toLowerCase();
      var score = 0;
      if (tl === ql) score = 105;
      else if (tl.indexOf(ql) === 0) score = 82;
      else if (tl.indexOf(ql) !== -1) score = 62;
      else if (sp.extra.indexOf(ql) !== -1) score = 35;
      if (score > 0) {
        seen[tl] = true;
        results.push({ title: sp.title, badge: sp.badge, url: sp.url, snippet: '', score: score });
      }
    });

    // Databases (Гравці, Локації, Лор, ...)
    for (var dbName in databases) {
      if (!Object.prototype.hasOwnProperty.call(databases, dbName)) continue;
      var dbl = dbName.toLowerCase();
      var dbScore = 0;
      if (dbl === ql) dbScore = 102;
      else if (dbl.indexOf(ql) === 0) dbScore = 82;
      else if (dbl.indexOf(ql) !== -1) dbScore = 62;
      if (dbScore > 0 && !seen[dbl]) {
        seen[dbl] = true;
        results.push({
          title: dbName,
          badge: 'Розділ',
          url: 'empty.html?page=' + encodeURIComponent(dbName),
          snippet: 'База сторінок розділу «' + dbName + '»',
          score: dbScore
        });
      }
    }

    // Articles
    for (var title in articles) {
      if (!Object.prototype.hasOwnProperty.call(articles, title)) continue;
      var art = articles[title];
      if (isTemplateArticle(art)) continue;
      var tl = title.toLowerCase();
      var meta = art.metadata || {};
      var nick = String(meta.nick || meta.nickname || meta.username || '').trim();
      var role = String(meta.role || '').trim();
      var owner = String(meta.owner || '').trim();
      var base = String(meta.base || '').trim();
      var tagsStr = (art.tags || []).join(' ');
      var plain = stripMarkdown(art.content || '');
      var metaBlob = [nick, role, owner, base, tagsStr].join(' ').toLowerCase();

      var score = 0;
      var sub = '';

      if (tl === ql) {
        score = 100;
      } else if (nick && nick.toLowerCase() === ql) {
        score = 95;
        sub = 'Нік: ' + nick;
      } else if (tl.indexOf(ql) === 0) {
        score = 80;
      } else if (tl.indexOf(ql) !== -1) {
        score = 65;
      } else if (nick && nick.toLowerCase().indexOf(ql) !== -1) {
        score = 55;
        sub = 'Нік: ' + nick;
      } else if (metaBlob.indexOf(ql) !== -1) {
        score = 45;
        if (role && role.toLowerCase().indexOf(ql) !== -1) sub = 'Роль: ' + role;
        else if (base && base.toLowerCase().indexOf(ql) !== -1) sub = 'База: ' + stripMarkdown(base);
        else if (owner && owner.toLowerCase().indexOf(ql) !== -1) sub = 'Власник: ' + stripMarkdown(owner);
        else sub = 'Теги: #' + (art.tags || []).join(' #');
      } else if (plain.toLowerCase().indexOf(ql) !== -1) {
        score = 25;
        sub = buildSnippet(plain, q);
      }

      if (score > 0) {
        if (!sub) {
          if (nick) sub = 'Нік: ' + nick + (plain ? ' • ' + buildSnippet(plain, q) : '');
          else if (plain) sub = buildSnippet(plain, q);
        }
        results.push({
          title: title,
          badge: getCategoryBadge(art),
          url: 'empty.html?page=' + encodeURIComponent(title),
          snippet: sub,
          score: score
        });
      }
    }

    results.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.title.localeCompare(b.title, 'uk');
    });

    return results;
  }

  window.PMZWikiSearch = {
    search: searchWiki,
    highlight: highlightText,
    escapeHtml: escapeHtml
  };

  function initLiveSearch() {
    var searchForm = document.getElementById('searchform');
    var searchInput = document.getElementById('searchInput');
    var pSearch = document.getElementById('p-search');
    if (!searchForm || !searchInput || !pSearch) return;
    if (searchInput.dataset.pmzSearchWired) return;
    searchInput.dataset.pmzSearchWired = '1';

    // Submit using ?search= instead of raw ?page= unless exact match
    searchInput.setAttribute('name', 'search');

    var dropdown = document.createElement('div');
    dropdown.className = 'pmz-search-dropdown';
    dropdown.setAttribute('role', 'listbox');
    dropdown.id = 'pmz-search-dropdown';
    pSearch.appendChild(dropdown);

    var activeIndex = -1;
    var currentItems = [];

    function closeDropdown() {
      dropdown.classList.remove('is-open');
      dropdown.innerHTML = '';
      activeIndex = -1;
      currentItems = [];
    }

    function updateActiveHighlight() {
      var links = dropdown.querySelectorAll('a');
      links.forEach(function (el, i) {
        el.classList.toggle('is-active', i === activeIndex);
      });
    }

    function renderDropdown(q) {
      var trimmed = String(q || '').trim();
      if (!trimmed) {
        closeDropdown();
        return;
      }
      var matches = searchWiki(trimmed);
      var top = matches.slice(0, 7);
      currentItems = top;
      activeIndex = -1;

      var html = '';
      if (top.length === 0) {
        html += '<div class="pmz-search-empty">Нічого не знайдено за запитом «' + escapeHtml(trimmed) + '»</div>';
      } else {
        top.forEach(function (item) {
          html += '<a class="pmz-search-item" role="option" href="' + escapeHtml(item.url) + '">';
          html += '  <div class="pmz-search-item-head">';
          html += '    <span class="pmz-search-item-title">' + highlightText(item.title, trimmed) + '</span>';
          html += '    <span class="pmz-search-item-badge">' + escapeHtml(item.badge) + '</span>';
          html += '  </div>';
          if (item.snippet) {
            html += '  <div class="pmz-search-item-sub">' + highlightText(item.snippet, trimmed) + '</div>';
          }
          html += '</a>';
        });
      }
      html += '<a class="pmz-search-footer" href="empty.html?search=' + encodeURIComponent(trimmed) + '">Усі результати пошуку (' + matches.length + ') →</a>';

      dropdown.innerHTML = html;
      dropdown.classList.add('is-open');
    }

    searchInput.addEventListener('input', function () {
      renderDropdown(searchInput.value);
    });

    searchInput.addEventListener('focus', function () {
      if (searchInput.value.trim()) {
        renderDropdown(searchInput.value);
      }
    });

    searchInput.addEventListener('keydown', function (e) {
      if (!dropdown.classList.contains('is-open')) return;
      var links = dropdown.querySelectorAll('a');
      if (!links.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIndex = (activeIndex + 1) % links.length;
        updateActiveHighlight();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIndex = (activeIndex - 1 + links.length) % links.length;
        updateActiveHighlight();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeDropdown();
      } else if (e.key === 'Enter' && activeIndex >= 0 && links[activeIndex]) {
        e.preventDefault();
        window.location.href = links[activeIndex].getAttribute('href');
      }
    });

    searchForm.addEventListener('submit', function (e) {
      var q = searchInput.value.trim();
      if (!q) {
        e.preventDefault();
        return;
      }
      var ql = q.toLowerCase();
      if (ql === 'мапа') {
        e.preventDefault();
        window.location.href = 'map/index.html';
        return;
      }
      var matches = searchWiki(q);
      if (matches.length > 0 && matches[0].score >= 100) {
        e.preventDefault();
        window.location.href = matches[0].url;
        return;
      }
      e.preventDefault();
      window.location.href = 'empty.html?search=' + encodeURIComponent(q);
    });

    document.addEventListener('click', function (e) {
      if (!pSearch.contains(e.target)) {
        closeDropdown();
      }
    });
  }

  /* ------------------------------------------------------------------------
     4. Homepage Live Wiki Stats (#pmz-wiki-stats)
     ------------------------------------------------------------------------ */
  function initWikiStats() {
    var statsEl = document.getElementById('pmz-wiki-stats');
    if (!statsEl) return;
    var articles = window.WIKI_ARTICLES || {};
    var totalArticles = 0;
    var playersCount = 0;
    var locationsCount = 0;

    for (var title in articles) {
      if (!Object.prototype.hasOwnProperty.call(articles, title)) continue;
      var art = articles[title];
      if (isTemplateArticle(art)) continue;
      totalArticles++;
      var cat = (art.category || '').toLowerCase();
      var tags = (art.tags || []).map(function (t) { return (t || '').toLowerCase(); });
      if (cat === 'players' || tags.indexOf('player') !== -1) {
        if (title.toLowerCase() !== 'список гравців') playersCount++;
      } else if (cat === 'location' || cat === 'locations' || tags.indexOf('location') !== -1) {
        locationsCount++;
      }
    }

    statsEl.innerHTML =
      '<span class="pmz-stat-pill"><span class="pmz-stat-num">' + totalArticles + '</span> ' + ukPlural(totalArticles, 'стаття', 'статті', 'статей') + '</span>' +
      '<a class="pmz-stat-pill" href="empty.html?page=' + encodeURIComponent('Гравці') + '"><span class="pmz-stat-num">' + playersCount + '</span> ' + ukPlural(playersCount, 'гравець', 'гравці', 'гравців') + '</a>' +
      '<a class="pmz-stat-pill" href="empty.html?page=' + encodeURIComponent('Локації') + '"><span class="pmz-stat-num">' + locationsCount + '</span> ' + ukPlural(locationsCount, 'локація', 'локації', 'локацій') + '</a>';
  }

  /* ------------------------------------------------------------------------
     5. Mobile Menu Drawer + Collapsible Sidebar ("Розділи")
     ------------------------------------------------------------------------ */
  function initNavigationControls() {
    var mobileBtn = document.getElementById('pmz-mobile-menu-btn');
    var mobileBackdrop = document.getElementById('pmz-mobile-backdrop');

    function setMobileMenu(open) {
      document.body.classList.toggle('pmz-mobile-menu-open', !!open);
      if (mobileBtn) {
        mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        mobileBtn.textContent = open ? '✕ Закрити' : '☰ Меню';
      }
    }

    if (mobileBtn && !mobileBtn.dataset.pmzWired) {
      mobileBtn.dataset.pmzWired = '1';
      mobileBtn.addEventListener('click', function () {
        setMobileMenu(!document.body.classList.contains('pmz-mobile-menu-open'));
      });
    }
    if (mobileBackdrop && !mobileBackdrop.dataset.pmzWired) {
      mobileBackdrop.dataset.pmzWired = '1';
      mobileBackdrop.addEventListener('click', function () {
        setMobileMenu(false);
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('pmz-mobile-menu-open')) {
        setMobileMenu(false);
      }
    });

    /* Reusable Collapsible Template (.pmz-collapse & #p-useful-pages) */
    function wireCollapsible(root, trigger, body, storageKey) {
      if (!root || !trigger || trigger.dataset.pmzCollapseWired) return;
      trigger.dataset.pmzCollapseWired = '1';

      function applyState(collapsed, instant) {
        if (instant) root.classList.add('pmz-no-anim');
        root.classList.toggle('collapsed', !!collapsed);
        trigger.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        if (body) {
          if (collapsed) body.setAttribute('inert', '');
          else body.removeAttribute('inert');
        }
        if (instant) {
          void root.offsetHeight;
          root.classList.remove('pmz-no-anim');
        }
      }

      var initialCollapsed = root.classList.contains('collapsed') || root.classList.contains('is-collapsed');
      if (storageKey) {
        try {
          var saved = localStorage.getItem(storageKey);
          if (saved === '1') initialCollapsed = true;
          else if (saved === '0') initialCollapsed = false;
        } catch (e) {}
      }
      applyState(initialCollapsed, true);

      function toggle() {
        var next = !root.classList.contains('collapsed');
        applyState(next, false);
        if (storageKey) {
          try {
            localStorage.setItem(storageKey, next ? '1' : '0');
          } catch (e) {}
        }
      }

      trigger.addEventListener('click', toggle);
      if (trigger.tagName !== 'BUTTON') {
        trigger.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        });
      }
    }

    function initCollapsibles(scope) {
      var container = scope || document;
      var portal = container.querySelector ? container.querySelector('#p-useful-pages') : document.getElementById('p-useful-pages');
      if (portal) {
        wireCollapsible(
          portal,
          portal.querySelector('#p-useful-pages-label, h3'),
          portal.querySelector('.vector-menu-content'),
          'pmz_sidebar_sections_collapsed'
        );
      }
      var items = container.querySelectorAll ? container.querySelectorAll('.pmz-collapse, [data-pmz-collapse]') : [];
      items.forEach(function (el) {
        var trigger = el.querySelector(':scope > .pmz-collapse-head, :scope > h3');
        var body = el.querySelector(':scope > .pmz-collapse-body, :scope > .vector-menu-content');
        var key = el.getAttribute('data-pmz-collapse') || '';
        wireCollapsible(el, trigger, body, key ? ('pmz_collapse_' + key) : '');
      });
    }

    window.PMZCollapse = { init: initCollapsibles };
    initCollapsibles(document);
  }

  function boot() {
    initFontSwitcher();
    ensureDiscordModal();
    initLiveSearch();
    initWikiStats();
    initNavigationControls();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

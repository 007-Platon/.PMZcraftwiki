/**
 * PMZ Craft Wiki - Interactive Player Invite Evolution Map ("Еволюція гравців")
 * Zero external dependencies. Works 100% offline (file://) with Base64 skins and PMZSkinRenderer.
 * Supports:
 *  - Mode 1: "branches" (2-sided hub-and-branches mindmap around PMZ Craft, colored by founder)
 *  - Mode 2: "timeline" (chronological year columns 2021..2026)
 *  - Multi-inviter DAG edges (e.g. invited_by list with 2+ inviters)
 *  - Smooth pan & zoom, fit-to-screen, fullscreen, search-and-focus, year filter & timelapse playback
 *  - Hover/click lineage highlight (ancestors + descendants) & player details side panel
 */
(function(global) {
  'use strict';

  var NODE_W = 184;
  var NODE_H = 54;
  var ROOT_W = 184;
  var ROOT_H = 92;

  var FOUNDER_COLORS = {
    'платон': { stroke: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.14)', glow: 'rgba(45, 212, 191, 0.45)', label: 'Гілка Платона' },
    'зорян':  { stroke: '#f87171', bg: 'rgba(248, 113, 113, 0.14)', glow: 'rgba(248, 113, 113, 0.45)', label: 'Гілка Зоряна' },
    'ян':     { stroke: '#4ade80', bg: 'rgba(74, 222, 128, 0.14)', glow: 'rgba(74, 222, 128, 0.45)', label: 'Гілка Яна' },
    'матвій': { stroke: '#e2e8f0', bg: 'rgba(226, 232, 240, 0.13)', glow: 'rgba(226, 232, 240, 0.42)', label: 'Гілка Матвія' }
  };
  var EXTRA_PALETTE = [
    { stroke: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)', glow: 'rgba(251, 191, 36, 0.45)' },
    { stroke: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)', glow: 'rgba(192, 132, 252, 0.45)' },
    { stroke: '#60a5fa', bg: 'rgba(96, 165, 250, 0.14)', glow: 'rgba(96, 165, 250, 0.45)' },
    { stroke: '#fb923c', bg: 'rgba(251, 146, 60, 0.14)', glow: 'rgba(251, 146, 60, 0.45)' }
  ];

  var ICON_PLAY_SVG = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style="vertical-align:-1px;margin-right:5px;fill:currentColor;"><polygon points="2,1 9,5 2,9"/></svg>';
  var ICON_STOP_SVG = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style="vertical-align:-1px;margin-right:5px;fill:currentColor;"><rect x="1.5" y="1.5" width="7" height="7"/></svg>';

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatPlayersCountUk(n) {
    var mod10 = n % 10;
    var mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return n + ' гравець';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return n + ' гравці';
    return n + ' гравців';
  }

  function extractYear(meta) {
    if (!meta) return null;
    var keys = ['year', 'joined', 'joined_year', 'join_year', 'added', 'date', 'рік', 'рік_додавання', 'рік додавання', 'дата'];
    for (var i = 0; i < keys.length; i++) {
      var val = meta[keys[i]];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        var m = String(val).match(/(19|20)\d{2}/);
        if (m) return parseInt(m[0], 10);
        var num = parseInt(String(val).trim(), 10);
        if (!isNaN(num) && num > 0) return num;
      }
    }
    return null;
  }

  function parseInvitedByRaw(meta) {
    if (!meta) return [];
    var raw = meta.invited_by || meta.invitedBy || meta.inviter || meta['запросив'] || meta['запросила'] || '';
    if (!raw) return [];
    var str = String(raw).trim();
    if (!str) return [];
    var parts = str.split(/[,;\r\n]+/);
    var out = [];
    parts.forEach(function(p) {
      var s = p.trim();
      if (!s) return;
      var m = s.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]\]?$/);
      if (m) {
        s = m[1].trim();
      } else {
        s = s.replace(/^!*\[\[/, '').replace(/\]\]\]?$/, '').trim();
      }
      if (s && s.toLowerCase() !== 'pmz' && s.toLowerCase() !== 'pmz craft' && s.toLowerCase() !== 'засновник') {
        if (out.indexOf(s) === -1) out.push(s);
      }
    });
    return out;
  }

  /**
   * Build graph data structure from player articles + optional listOrderMap.
   */
  function buildGraphData(players, listOrderMap, getSkinInfo) {
    var byKey = {};
    var nodes = [];

    players.forEach(function(item) {
      var key = item.title.trim().toLowerCase();
      var meta = item.metadata || {};
      var year = extractYear(meta);
      var order = (listOrderMap && listOrderMap[key] !== undefined) ? listOrderMap[key] : 999999;
      var node = {
        id: key,
        title: item.title,
        article: item,
        meta: meta,
        year: year,
        listOrder: order,
        role: (meta.role || meta['роль'] || meta.rank || '').trim(),
        nick: (meta.nick || meta.nickname || meta.username || '').trim(),
        skinInfo: getSkinInfo ? getSkinInfo(item) : null,
        parents: [],       // array of parent node ids
        children: [],      // array of direct child node ids (all edges)
        treeParent: null,  // primary tree parent id (or '__PMZ_ROOT__')
        treeChildren: [],  // children owned in primary spanning tree
        founderId: null,
        color: null,
        totalDescendants: 0,
        depth: 0,
        x: 0,
        y: 0
      };
      byKey[key] = node;
      nodes.push(node);
    });

    // Resolve invited_by links -> parent/child edges
    var edges = [];
    nodes.forEach(function(node) {
      var rawParents = parseInvitedByRaw(node.meta);
      rawParents.forEach(function(refName) {
        var refKey = refName.trim().toLowerCase();
        var parentNode = byKey[refKey];
        if (!parentNode) {
          // Fallback match by nick
          for (var i = 0; i < nodes.length; i++) {
            if (nodes[i].nick && nodes[i].nick.toLowerCase() === refKey) {
              parentNode = nodes[i];
              break;
            }
          }
        }
        if (parentNode && parentNode.id !== node.id) {
          if (node.parents.indexOf(parentNode.id) === -1) {
            node.parents.push(parentNode.id);
          }
          if (parentNode.children.indexOf(node.id) === -1) {
            parentNode.children.push(node.id);
          }
        }
      });
    });

    // Sort children deterministically by listOrder then Ukrainian name
    function sortIds(ids) {
      ids.sort(function(a, b) {
        var na = byKey[a], nb = byKey[b];
        if (na.listOrder !== nb.listOrder) return na.listOrder - nb.listOrder;
        return na.title.localeCompare(nb.title, 'uk');
      });
    }
    nodes.forEach(function(n) { sortIds(n.children); });

    // Founders = nodes with 0 parents
    var founders = nodes.filter(function(n) { return n.parents.length === 0; });
    founders.sort(function(a, b) {
      if (a.listOrder !== b.listOrder) return a.listOrder - b.listOrder;
      return a.title.localeCompare(b.title, 'uk');
    });

    // Assign colors to founders
    var extraIdx = 0;
    founders.forEach(function(f) {
      f.founderId = f.id;
      f.treeParent = '__PMZ_ROOT__';
      f.depth = 1;
      if (FOUNDER_COLORS[f.id]) {
        f.color = FOUNDER_COLORS[f.id];
      } else {
        var pal = EXTRA_PALETTE[extraIdx++ % EXTRA_PALETTE.length];
        f.color = { stroke: pal.stroke, bg: pal.bg, glow: pal.glow, label: 'Гілка ' + f.title };
      }
      edges.push({ from: '__PMZ_ROOT__', to: f.id, isPrimary: true, color: f.color.stroke, isRootEdge: true });
    });

    // Build primary spanning tree via BFS from founders (guard against cycles)
    var visited = {};
    var queue = [];
    founders.forEach(function(f) {
      visited[f.id] = true;
      queue.push(f);
    });

    while (queue.length > 0) {
      var cur = queue.shift();
      cur.children.forEach(function(cid) {
        var child = byKey[cid];
        if (!child) return;
        if (!visited[cid]) {
          visited[cid] = true;
          child.treeParent = cur.id;
          child.founderId = cur.founderId;
          child.color = cur.color;
          child.depth = cur.depth + 1;
          cur.treeChildren.push(cid);
          edges.push({ from: cur.id, to: cid, isPrimary: true, color: cur.color.stroke, isRootEdge: false });
          queue.push(child);
        } else {
          // Secondary / co-inviter edge (e.g. Матвій -> Атаман)
          edges.push({ from: cur.id, to: cid, isPrimary: false, color: cur.color.stroke, isRootEdge: false });
        }
      });
    }

    // Attach any unvisited nodes (e.g., if a cycle existed) directly to root
    nodes.forEach(function(n) {
      if (!visited[n.id]) {
        visited[n.id] = true;
        n.founderId = n.id;
        n.treeParent = '__PMZ_ROOT__';
        n.depth = 1;
        n.color = { stroke: '#94a3b8', bg: 'rgba(148, 163, 184, 0.14)', glow: 'rgba(148, 163, 184, 0.4)', label: 'Інші' };
        founders.push(n);
        edges.push({ from: '__PMZ_ROOT__', to: n.id, isPrimary: true, color: n.color.stroke, isRootEdge: true });
      }
    });

    // Compute total unique descendants (all reachable via directed invite edges)
    function countReachable(startId) {
      var seen = {};
      var stack = [startId];
      seen[startId] = true;
      var count = 0;
      while (stack.length > 0) {
        var u = stack.pop();
        var un = byKey[u];
        if (!un) continue;
        un.children.forEach(function(v) {
          if (!seen[v]) {
            seen[v] = true;
            count++;
            stack.push(v);
          }
        });
      }
      return count;
    }
    nodes.forEach(function(n) {
      n.totalDescendants = countReachable(n.id);
    });

    // Collect distinct sorted years
    var yearSet = {};
    nodes.forEach(function(n) {
      if (n.year !== null) yearSet[n.year] = true;
    });
    var years = Object.keys(yearSet).map(function(y) { return parseInt(y, 10); }).sort(function(a, b) { return a - b; });

    return {
      nodes: nodes,
      byKey: byKey,
      founders: founders,
      edges: edges,
      years: years
    };
  }

  /**
   * Layout Mode 1: Two-sided Mindmap ("Гілки як на канвасі")
   * Central PMZ Craft root at (0,0); Platon branch expands LEFT, Yan/Zoryan/Matvii expand RIGHT.
   * Zero overlap guaranteed via tidy subtree leaf-span packing.
   */
  function layoutBranches(graph) {
    var byKey = graph.byKey;
    var COL_GAP = 248;
    var ROW_GAP = 68;
    var BRANCH_GAP = 42;
    var ROOT_OFFSET_X = 250;

    // Partition founders into left and right sides
    // Keep Платон on Left; Ян, Зорян, Матвій on Right (matching canvas orientation),
    // and balance any additional founders onto the lighter side.
    var leftFounders = [];
    var rightFounders = [];

    function leafSpan(nodeId) {
      var n = byKey[nodeId];
      if (!n || n.treeChildren.length === 0) return 1;
      var sum = 0;
      n.treeChildren.forEach(function(cid) { sum += leafSpan(cid); });
      return Math.max(1, sum);
    }

    var rightPreferred = ['ян', 'зорян', 'матвій'];
    var leftPreferred = ['платон'];

    graph.founders.forEach(function(f) {
      if (leftPreferred.indexOf(f.id) !== -1) {
        leftFounders.push(f);
      } else if (rightPreferred.indexOf(f.id) !== -1) {
        rightFounders.push(f);
      } else {
        var lw = leftFounders.reduce(function(acc, x) { return acc + leafSpan(x.id); }, 0);
        var rw = rightFounders.reduce(function(acc, x) { return acc + leafSpan(x.id); }, 0);
        if (lw <= rw) leftFounders.push(f);
        else rightFounders.push(f);
      }
    });

    // Order right founders top-to-bottom: Ян (top), Зорян (middle), Матвій (bottom), then others
    rightFounders.sort(function(a, b) {
      var ia = rightPreferred.indexOf(a.id);
      var ib = rightPreferred.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.listOrder - b.listOrder;
    });

    var positions = {
      '__PMZ_ROOT__': { x: 0, y: 0, side: 'center' }
    };

    function placeSide(foundersList, sideDir) {
      if (foundersList.length === 0) return;
      var sign = (sideDir === 'left') ? -1 : 1;
      var spans = foundersList.map(function(f) { return leafSpan(f.id); });
      var totalH = 0;
      spans.forEach(function(sp, i) {
        totalH += sp * ROW_GAP;
        if (i > 0) totalH += BRANCH_GAP;
      });

      var cursorY = -totalH / 2;

      function placeSubtree(nodeId, depth, yStart) {
        var n = byKey[nodeId];
        var span = leafSpan(nodeId);
        var subtreeH = span * ROW_GAP;
        var centerY = yStart + subtreeH / 2;
        var posX = sign * (ROOT_OFFSET_X + (depth - 1) * COL_GAP);

        positions[nodeId] = { x: posX, y: centerY, side: sideDir };

        if (n.treeChildren.length > 0) {
          var childCursor = yStart;
          n.treeChildren.forEach(function(cid) {
            var cSpan = leafSpan(cid);
            placeSubtree(cid, depth + 1, childCursor);
            childCursor += cSpan * ROW_GAP;
          });
        }
      }

      foundersList.forEach(function(f, idx) {
        placeSubtree(f.id, 1, cursorY);
        cursorY += spans[idx] * ROW_GAP + BRANCH_GAP;
      });
    }

    placeSide(leftFounders, 'left');
    placeSide(rightFounders, 'right');

    return {
      positions: positions,
      columns: [],
      showRoot: true
    };
  }

  /**
   * Layout Mode 2: Chronological Timeline by Year ("По роках 2021 → 2026")
   */
  function layoutTimeline(graph) {
    var COL_STEP = 258;
    var ROW_STEP = 68;
    var GROUP_GAP = 22;

    var yearKeys = graph.years.map(function(y) { return String(y); });
    var hasNoYear = graph.nodes.some(function(n) { return n.year === null; });
    if (hasNoYear) yearKeys.push('__none__');

    // Founder vertical lane order so edges stay mostly parallel
    var founderOrder = {};
    var lanePref = ['платон', 'ян', 'зорян', 'матвій'];
    graph.founders.forEach(function(f, idx) {
      var p = lanePref.indexOf(f.id);
      founderOrder[f.id] = (p !== -1) ? p : (10 + idx);
    });

    var buckets = {};
    yearKeys.forEach(function(yk) { buckets[yk] = []; });
    graph.nodes.forEach(function(n) {
      var yk = (n.year !== null) ? String(n.year) : '__none__';
      buckets[yk].push(n);
    });

    var positions = {};
    var columns = [];
    var maxColH = 0;

    // First pass to compute height of each column
    var colHeights = {};
    yearKeys.forEach(function(yk) {
      var arr = buckets[yk];
      arr.sort(function(a, b) {
        var fa = founderOrder[a.founderId] !== undefined ? founderOrder[a.founderId] : 99;
        var fb = founderOrder[b.founderId] !== undefined ? founderOrder[b.founderId] : 99;
        if (fa !== fb) return fa - fb;
        if (a.depth !== b.depth) return a.depth - b.depth;
        if (a.listOrder !== b.listOrder) return a.listOrder - b.listOrder;
        return a.title.localeCompare(b.title, 'uk');
      });
      var h = 0;
      var prevF = null;
      arr.forEach(function(n, idx) {
        if (idx > 0 && n.founderId !== prevF) h += GROUP_GAP;
        h += ROW_STEP;
        prevF = n.founderId;
      });
      colHeights[yk] = h;
      if (h > maxColH) maxColH = h;
    });

    var totalW = Math.max(0, (yearKeys.length - 1) * COL_STEP);
    var startX = -totalW / 2;

    yearKeys.forEach(function(yk, colIdx) {
      var colX = startX + colIdx * COL_STEP;
      var arr = buckets[yk];
      var colH = colHeights[yk];
      var cursorY = -maxColH / 2 + 50;

      // Center shorter columns gently while keeping top alignment clean
      if (colH < maxColH * 0.55) {
        cursorY += Math.round((maxColH - colH) * 0.25);
      }

      var prevF = null;
      arr.forEach(function(n, idx) {
        if (idx > 0 && n.founderId !== prevF) cursorY += GROUP_GAP;
        positions[n.id] = { x: colX, y: cursorY + ROW_STEP / 2, side: 'timeline', colIdx: colIdx };
        cursorY += ROW_STEP;
        prevF = n.founderId;
      });

      columns.push({
        key: yk,
        label: (yk === '__none__') ? 'Без року' : yk,
        x: colX,
        topY: -maxColH / 2 - 26,
        height: maxColH + 110,
        count: arr.length
      });
    });

    return {
      positions: positions,
      columns: columns,
      showRoot: false
    };
  }

  /**
   * Compute SVG cubic Bézier path between two node centers.
   */
  function buildEdgePath(edge, pFrom, pTo, mode) {
    if (!pFrom || !pTo) return '';
    var fromW = edge.isRootEdge ? ROOT_W : NODE_W;
    var toW = NODE_W;

    if (mode === 'branches') {
      if (edge.isRootEdge) {
        var goingLeft = pTo.x < pFrom.x;
        var sx = pFrom.x + (goingLeft ? -fromW / 2 : fromW / 2);
        var sy = pFrom.y;
        var tx = pTo.x + (goingLeft ? toW / 2 : -toW / 2);
        var ty = pTo.y;
        var dx = Math.abs(tx - sx) * 0.55;
        var c1x = sx + (goingLeft ? -dx : dx);
        var c2x = tx + (goingLeft ? dx : -dx);
        return 'M ' + sx + ' ' + sy + ' C ' + c1x + ' ' + sy + ', ' + c2x + ' ' + ty + ', ' + tx + ' ' + ty;
      }

      // Secondary cross-branch edge (e.g., Матвій -> Атаман)
      if (!edge.isPrimary && pFrom.side !== pTo.side) {
        var goLeftCross = pTo.x < pFrom.x;
        var csx = pFrom.x + (goLeftCross ? -fromW / 2 : fromW / 2);
        var csy = pFrom.y + 8;
        var ctx = pTo.x + (goLeftCross ? toW / 2 : -toW / 2);
        var cty = pTo.y + 8;
        var midY = Math.max(csy, cty) + 125;
        return 'M ' + csx + ' ' + csy + ' C ' + (csx + (goLeftCross ? -120 : 120)) + ' ' + midY + ', ' + (ctx + (goLeftCross ? 120 : -120)) + ' ' + midY + ', ' + ctx + ' ' + cty;
      }

      var isLeft = (pTo.side === 'left');
      var x1 = pFrom.x + (isLeft ? -fromW / 2 : fromW / 2);
      var y1 = pFrom.y;
      var x2 = pTo.x + (isLeft ? toW / 2 : -toW / 2);
      var y2 = pTo.y;
      var bend = Math.max(46, Math.abs(x2 - x1) * 0.52);
      var cx1 = x1 + (isLeft ? -bend : bend);
      var cx2 = x2 + (isLeft ? bend : -bend);
      return 'M ' + x1 + ' ' + y1 + ' C ' + cx1 + ' ' + y1 + ', ' + cx2 + ' ' + y2 + ', ' + x2 + ' ' + y2;
    }

    // Timeline mode
    if (Math.abs(pFrom.x - pTo.x) < 10) {
      // Same-year column arc (loop cleanly along the right edge of the column)
      var ax1 = pFrom.x + fromW / 2;
      var ay1 = pFrom.y;
      var ax2 = pTo.x + toW / 2;
      var ay2 = pTo.y;
      var span = Math.min(95, 34 + Math.abs(ay2 - ay1) * 0.22);
      return 'M ' + ax1 + ' ' + ay1 + ' C ' + (ax1 + span) + ' ' + ay1 + ', ' + (ax2 + span) + ' ' + ay2 + ', ' + ax2 + ' ' + ay2;
    }

    var forward = pTo.x > pFrom.x;
    var tx1 = pFrom.x + (forward ? fromW / 2 : -fromW / 2);
    var ty1 = pFrom.y;
    var tx2 = pTo.x + (forward ? -toW / 2 : toW / 2);
    var ty2 = pTo.y;
    var tdx = Math.max(55, Math.abs(tx2 - tx1) * 0.48);
    return 'M ' + tx1 + ' ' + ty1 + ' C ' + (tx1 + (forward ? tdx : -tdx)) + ' ' + ty1 + ', ' + (tx2 + (forward ? -tdx : tdx)) + ' ' + ty2 + ', ' + tx2 + ' ' + ty2;
  }

  /**
   * Mount interactive Evolution Map inside containerElem.
   */
  function createEvolutionMap(containerElem, options) {
    options = options || {};
    var players = options.players || [];
    var listOrderMap = options.listOrderMap || {};
    var getSkinInfo = options.getSkinInfo;
    var initialFocus = (options.focusPlayer || '').trim().toLowerCase();

    var graph = buildGraphData(players, listOrderMap, getSkinInfo);

    var state = {
      mode: 'branches', // 'branches' | 'timeline'
      maxYear: null,    // null = all years
      selectedId: null,
      hoveredId: null,
      tx: 0,
      ty: 0,
      scale: 0.72,
      playing: false,
      playTimer: null,
      timelapseRevealed: null,
      timelapseYear: null,
      tlCameraMode: 'none', // 'none' | 'follow' | 'autofit'
      showStats: false
    };

    // Build shell HTML
    var yearBtnsHtml = '<button type="button" class="pmz-pill-btn active" data-evo-year="all">Усі роки</button>';
    graph.years.forEach(function(y) {
      yearBtnsHtml += '<button type="button" class="pmz-pill-btn" data-evo-year="' + y + '">До ' + y + '</button>';
    });

    var legendHtml = '';
    graph.founders.forEach(function(f) {
      legendHtml += '<button type="button" class="pmz-evo-legend-chip" data-evo-focus="' + escapeHtml(f.id) + '" style="--chip-color:' + f.color.stroke + '">';
      legendHtml += '  <span class="pmz-evo-legend-dot"></span>';
      legendHtml += '  <span>' + escapeHtml(f.title) + '</span>';
      legendHtml += '  <span class="pmz-evo-legend-num">+' + f.totalDescendants + '</span>';
      legendHtml += '</button>';
    });

    containerElem.innerHTML = [
      '<div class="pmz-evo-shell" id="pmz-evo-shell">',
      '  <div class="pmz-evo-toolbar">',
      '    <div class="pmz-evo-toolbar-left">',
      '      <div class="pmz-mode-pills" role="group" aria-label="Режим мапи">',
      '        <button type="button" class="pmz-pill-btn active" data-evo-mode="branches">Гілки</button>',
      '        <button type="button" class="pmz-pill-btn" data-evo-mode="timeline">По роках</button>',
      '      </div>',
      '      <div class="pmz-evo-search-wrap">',
      '        <input type="search" id="evo-search-input" class="player-filter-input pmz-evo-search" placeholder="Знайти гравця на мапі..." autocomplete="off">',
      '        <div class="pmz-evo-search-results" id="evo-search-results" style="display:none;"></div>',
      '      </div>',
      '    </div>',
      '    <div class="pmz-evo-toolbar-right">',
      '      <button type="button" class="pmz-ctrl-btn" id="evo-stats-btn" title="Топ рекрутерів">Топ</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="evo-zoom-in" title="Збільшити">+</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="evo-zoom-out" title="Зменшити">−</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="evo-fit-btn" title="Вмістити всю мапу">Вмістити</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="evo-fullscreen-btn" title="На весь екран">⛶</button>',
      '    </div>',
      '  </div>',
      '  <div class="pmz-evo-subbar">',
      '    <div class="pmz-evo-years-bar">',
      '      <button type="button" class="pmz-ctrl-btn pmz-evo-play-btn" id="evo-play-btn" title="Програти історію росту сервера по роках">' + ICON_PLAY_SVG + 'Таймлапс</button>',
      '      <div class="pmz-mode-pills" role="group" aria-label="Фільтр за роком">' + yearBtnsHtml + '</div>',
      '    </div>',
      '    <div class="pmz-evo-legend">' + legendHtml + '</div>',
      '  </div>',
      '  <div class="pmz-evo-tl-switches">',
      '    <span class="pmz-evo-tl-switches-title">Камера в таймлапсі:</span>',
      '    <label class="pmz-mc-switch-label is-compact" for="evo-tl-follow-switch" title="Плавно переміщати камеру за кожним новим гравцем під час таймлапсу">',
      '      <span class="pmz-mc-switch-text">Слідкувати за гравцем</span>',
      '      <input type="checkbox" id="evo-tl-follow-switch" class="pmz-mc-switch-input" role="switch" aria-checked="false">',
      '      <span class="pmz-mc-switch-track" aria-hidden="true">',
      '        <span class="pmz-mc-switch-icon-on"></span>',
      '        <span class="pmz-mc-switch-icon-off"><svg width="8" height="8" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1b1c1d" d="M1 0h5v1H1zM1 6h5v1H1zM0 1h1v5H0zM6 1h1v5H6z"/></svg></span>',
      '        <span class="pmz-mc-switch-thumb"></span>',
      '      </span>',
      '    </label>',
      '    <label class="pmz-mc-switch-label is-compact" for="evo-tl-autofit-switch" title="Автоматично виконувати «Вмістити» при появі кожного нового гравця">',
      '      <span class="pmz-mc-switch-text">Автовмістити</span>',
      '      <input type="checkbox" id="evo-tl-autofit-switch" class="pmz-mc-switch-input" role="switch" aria-checked="false">',
      '      <span class="pmz-mc-switch-track" aria-hidden="true">',
      '        <span class="pmz-mc-switch-icon-on"></span>',
      '        <span class="pmz-mc-switch-icon-off"><svg width="8" height="8" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1b1c1d" d="M1 0h5v1H1zM1 6h5v1H1zM0 1h1v5H0zM6 1h1v5H6z"/></svg></span>',
      '        <span class="pmz-mc-switch-thumb"></span>',
      '      </span>',
      '    </label>',
      '  </div>',
      '  <div class="pmz-evo-viewport" id="pmz-evo-viewport">',
      '    <div class="pmz-evo-world" id="pmz-evo-world">',
      '      <div class="pmz-evo-columns" id="pmz-evo-columns"></div>',
      '      <svg class="pmz-evo-svg" id="pmz-evo-svg" xmlns="http://www.w3.org/2000/svg"></svg>',
      '      <div class="pmz-evo-nodes" id="pmz-evo-nodes"></div>',
      '    </div>',
      '    <div class="pmz-evo-tl-hud" id="pmz-evo-tl-hud" style="display:none;"></div>',
      '    <div class="pmz-evo-hint" id="pmz-evo-hint">' + ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 'Проводьте пальцем • 2 пальці — зум • Тап — деталі' : 'Перетягуйте мапу • Колесико — зум • Клік — гілка • 2× клік — профіль') + '</div>',
      '    <div class="pmz-evo-drawer" id="pmz-evo-drawer" style="display:none;"></div>',
      '    <div class="pmz-evo-stats-pop" id="pmz-evo-stats-pop" style="display:none;"></div>',
      '  </div>',
      '</div>'
    ].join('\n');

    var shellEl = document.getElementById('pmz-evo-shell');
    var viewportEl = document.getElementById('pmz-evo-viewport');
    var worldEl = document.getElementById('pmz-evo-world');
    var colsEl = document.getElementById('pmz-evo-columns');
    var svgEl = document.getElementById('pmz-evo-svg');
    var nodesEl = document.getElementById('pmz-evo-nodes');
    var drawerEl = document.getElementById('pmz-evo-drawer');
    var statsPopEl = document.getElementById('pmz-evo-stats-pop');
    var tlHudEl = document.getElementById('pmz-evo-tl-hud');
    var searchInput = document.getElementById('evo-search-input');
    var searchResults = document.getElementById('evo-search-results');
    var playBtn = document.getElementById('evo-play-btn');
    var followSwitch = document.getElementById('evo-tl-follow-switch');
    var autofitSwitch = document.getElementById('evo-tl-autofit-switch');

    // Create persistent DOM nodes + 2D head canvases once
    var nodeElements = {};
    var rootEl = document.createElement('div');
    rootEl.className = 'pmz-evo-node pmz-evo-root';
    rootEl.setAttribute('data-node-id', '__PMZ_ROOT__');
    rootEl.innerHTML =
      '<img src="images/logo.png" alt="PMZ Craft" class="pmz-evo-root-logo" />' +
      '<div class="pmz-evo-root-text">' +
      '  <div class="pmz-evo-root-title">PMZ CRAFT</div>' +
      '  <div class="pmz-evo-root-sub">' + escapeHtml(formatPlayersCountUk(graph.nodes.length)) + ' • ' + (graph.years.length ? (graph.years[0] + '–' + graph.years[graph.years.length - 1]) : '') + '</div>' +
      '</div>';
    nodesEl.appendChild(rootEl);
    nodeElements['__PMZ_ROOT__'] = rootEl;

    graph.nodes.forEach(function(n) {
      var el = document.createElement('div');
      el.className = 'pmz-evo-node' + (n.parents.length === 0 ? ' is-founder' : '') + (n.parents.length > 1 ? ' is-multi-parent' : '');
      el.setAttribute('data-node-id', n.id);
      el.setAttribute('tabindex', '0');
      el.setAttribute('title', n.title + (n.year ? (' (' + n.year + ')') : '') + ' — клік для гілки, 2× клік для профілю');
      el.style.setProperty('--node-accent', n.color.stroke);
      el.style.setProperty('--node-bg', n.color.bg);
      el.style.setProperty('--node-glow', n.color.glow);

      var badges = '';
      if (n.year !== null) {
        badges += '<span class="pmz-evo-node-year">' + n.year + '</span>';
      }
      if (n.children.length > 0) {
        badges += '<span class="pmz-evo-node-invites" title="Прямо запросив(ла): ' + n.children.length + '">+' + n.children.length + '</span>';
      }

      el.innerHTML =
        '<div class="pmz-evo-head-box"><canvas width="48" height="48" class="pmz-evo-head-canvas"></canvas></div>' +
        '<div class="pmz-evo-node-info">' +
        '  <div class="pmz-evo-node-name">' + escapeHtml(n.title) + '</div>' +
        '  <div class="pmz-evo-node-meta">' + badges + '</div>' +
        '</div>';

      nodesEl.appendChild(el);
      nodeElements[n.id] = el;

      // Render 2D skin head once via PMZSkinRenderer
      var canvas = el.querySelector('canvas');
      if (canvas && n.skinInfo && global.PMZSkinRenderer) {
        global.PMZSkinRenderer.loadSkin(n.skinInfo.sources, function(skinData) {
          global.PMZSkinRenderer.renderHead2D(canvas, skinData.canvas, { overlay: true });
        });
      }

      el.addEventListener('mouseenter', function() {
        if (!state.selectedId) {
          state.hoveredId = n.id;
          updateHighlight();
        }
      });
      el.addEventListener('mouseleave', function() {
        if (state.hoveredId === n.id) {
          state.hoveredId = null;
          updateHighlight();
        }
      });
      el.addEventListener('click', function(e) {
        e.stopPropagation();
        if (Date.now() < suppressClickUntil) return;
        selectNode(state.selectedId === n.id ? null : n.id);
      });
      el.addEventListener('dblclick', function(e) {
        e.stopPropagation();
        window.location.href = 'empty.html?page=' + encodeURIComponent(n.title);
      });
      el.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          selectNode(n.id);
        }
      });
    });

    rootEl.addEventListener('click', function(e) {
      e.stopPropagation();
      selectNode(null);
    });

    // Current layout cache & edge elements
    var currentLayout = null;
    var edgeElements = [];

    function applyTransform() {
      worldEl.style.transform = 'translate(' + Math.round(state.tx) + 'px, ' + Math.round(state.ty) + 'px) scale(' + state.scale.toFixed(4) + ')';
    }

    function isNodeVisibleByYear(nodeId) {
      if (nodeId === '__PMZ_ROOT__') return true;
      if (state.timelapseRevealed) {
        return !!state.timelapseRevealed[nodeId];
      }
      if (state.maxYear === null) return true;
      var n = graph.byKey[nodeId];
      if (!n) return false;
      return n.year !== null && n.year <= state.maxYear;
    }

    function computeLineage(focusId) {
      if (!focusId || !graph.byKey[focusId]) return null;
      var relatedNodes = {};
      var relatedEdges = {};
      relatedNodes[focusId] = true;

      // Ancestors up to root
      var upQueue = [focusId];
      while (upQueue.length > 0) {
        var cur = upQueue.shift();
        var cn = graph.byKey[cur];
        if (!cn) continue;
        if (cn.parents.length === 0) {
          relatedNodes['__PMZ_ROOT__'] = true;
          relatedEdges['__PMZ_ROOT__->' + cur] = true;
        } else {
          cn.parents.forEach(function(pid) {
            relatedEdges[pid + '->' + cur] = true;
            if (!relatedNodes[pid]) {
              relatedNodes[pid] = true;
              upQueue.push(pid);
            }
          });
        }
      }

      // Descendants down the invite tree
      var downQueue = [focusId];
      while (downQueue.length > 0) {
        var curD = downQueue.shift();
        var dn = graph.byKey[curD];
        if (!dn) continue;
        dn.children.forEach(function(cid) {
          relatedEdges[curD + '->' + cid] = true;
          if (!relatedNodes[cid]) {
            relatedNodes[cid] = true;
            downQueue.push(cid);
          }
        });
      }

      return { nodes: relatedNodes, edges: relatedEdges };
    }

    function updateHighlight() {
      var activeId = state.selectedId || state.hoveredId;
      var lineage = activeId ? computeLineage(activeId) : null;
      var inTimelapse = !!state.timelapseRevealed;

      Object.keys(nodeElements).forEach(function(id) {
        var el = nodeElements[id];
        var allowedByLayout = (id !== '__PMZ_ROOT__' || (currentLayout && currentLayout.showRoot));
        if (!allowedByLayout) {
          el.style.display = 'none';
          return;
        }
        var vis = isNodeVisibleByYear(id);
        if (inTimelapse) {
          el.style.display = '';
          el.classList.toggle('is-tl-hidden', !vis);
        } else {
          el.classList.remove('is-tl-hidden', 'is-tl-entering');
          el.style.display = vis ? '' : 'none';
        }
        el.classList.toggle('is-selected', id === state.selectedId);
        if (!lineage) {
          el.classList.remove('is-highlighted', 'is-dimmed');
        } else {
          el.classList.toggle('is-highlighted', !!lineage.nodes[id]);
          el.classList.toggle('is-dimmed', !lineage.nodes[id]);
        }
      });

      edgeElements.forEach(function(item) {
        var allowedByLayout = !(item.edge.isRootEdge && currentLayout && !currentLayout.showRoot);
        if (!allowedByLayout) {
          item.path.style.display = 'none';
          return;
        }
        var showEdge = isNodeVisibleByYear(item.edge.from) && isNodeVisibleByYear(item.edge.to);
        if (inTimelapse) {
          item.path.style.display = '';
          item.path.classList.toggle('is-tl-hidden', !showEdge);
        } else {
          item.path.classList.remove('is-tl-hidden', 'is-tl-drawing');
          item.path.style.strokeDashoffset = '';
          if (item.edge.isPrimary) {
            item.path.style.strokeDasharray = '';
          }
          item.path.style.display = showEdge ? '' : 'none';
        }
        var key = item.edge.from + '->' + item.edge.to;
        if (!lineage) {
          item.path.classList.remove('is-highlighted', 'is-dimmed');
        } else {
          item.path.classList.toggle('is-highlighted', !!lineage.edges[key]);
          item.path.classList.toggle('is-dimmed', !lineage.edges[key]);
        }
      });

      // Highlight active year column band in timeline mode during timelapse
      var colBands = colsEl.querySelectorAll('.pmz-evo-col-band');
      colBands.forEach(function(band) {
        var colKey = band.getAttribute('data-col-year');
        if (inTimelapse && state.timelapseYear !== null) {
          var colNum = parseInt(colKey, 10);
          var reached = !isNaN(colNum) ? (colNum <= state.timelapseYear) : false;
          band.classList.toggle('is-tl-col-hidden', !reached);
          band.classList.toggle('is-tl-col-active', String(state.timelapseYear) === colKey);
        } else {
          band.classList.remove('is-tl-col-hidden', 'is-tl-col-active');
        }
      });
    }

    function renderDrawer(nodeId) {
      if (!nodeId || !graph.byKey[nodeId]) {
        drawerEl.style.display = 'none';
        return;
      }
      var n = graph.byKey[nodeId];
      var parentHtml = '';
      if (n.parents.length === 0) {
        parentHtml = '<span class="pmz-evo-drawer-tag">Засновник PMZ</span>';
      } else {
        parentHtml = n.parents.map(function(pid) {
          var pn = graph.byKey[pid];
          return '<button type="button" class="pmz-evo-jump-chip" data-jump-id="' + escapeHtml(pid) + '">' + escapeHtml(pn ? pn.title : pid) + '</button>';
        }).join(' ');
      }

      var childrenHtml = '';
      if (n.children.length === 0) {
        childrenHtml = '<span style="color:#8b949e; font-size:12px;">Поки нікого не запросив(ла)</span>';
      } else {
        childrenHtml = '<div class="pmz-evo-jump-list">' + n.children.map(function(cid) {
          var cn = graph.byKey[cid];
          return '<button type="button" class="pmz-evo-jump-chip" data-jump-id="' + escapeHtml(cid) + '">' +
            escapeHtml(cn ? cn.title : cid) + (cn && cn.year ? (' <small>(' + cn.year + ')</small>') : '') +
            '</button>';
        }).join('') + '</div>';
      }

      drawerEl.innerHTML = [
        '<div class="pmz-evo-drawer-head" style="border-left: 4px solid ' + n.color.stroke + ';">',
        '  <div class="pmz-evo-drawer-head-left">',
        '    <canvas id="evo-drawer-head" width="48" height="48" class="pmz-evo-drawer-canvas"></canvas>',
        '    <div>',
        '      <div class="pmz-evo-drawer-name">' + escapeHtml(n.title) + '</div>',
        '      <div class="pmz-evo-drawer-sub">' + (n.year ? ('На сервері з ' + n.year) : 'Гравець PMZ') + (n.role ? (' • ' + escapeHtml(n.role)) : '') + '</div>',
        '    </div>',
        '  </div>',
        '  <button type="button" class="pmz-evo-drawer-close" id="evo-drawer-close" aria-label="Закрити">&times;</button>',
        '</div>',
        '<div class="pmz-evo-drawer-body">',
        '  <div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Запросив(ла):</span><div>' + parentHtml + '</div></div>',
        '  <div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Запрошені напряму (' + n.children.length + '):</span>' + childrenHtml + '</div>',
        '  <div class="pmz-evo-drawer-stats">',
        '    <div class="pmz-evo-mini-stat"><span>Вся гілка</span><strong>' + n.totalDescendants + '</strong></div>',
        '    <div class="pmz-evo-mini-stat"><span>Покоління</span><strong>#' + n.depth + '</strong></div>',
        '  </div>',
        '  <a class="pmz-action-btn" style="width:100%; justify-content:center; box-sizing:border-box;" href="empty.html?page=' + encodeURIComponent(n.title) + '">Відкрити профіль →</a>',
        '</div>'
      ].join('');
      drawerEl.style.display = '';

      var dCanvas = document.getElementById('evo-drawer-head');
      if (dCanvas && n.skinInfo && global.PMZSkinRenderer) {
        global.PMZSkinRenderer.loadSkin(n.skinInfo.sources, function(skinData) {
          global.PMZSkinRenderer.renderHead2D(dCanvas, skinData.canvas, { overlay: true });
        });
      }

      var closeBtn = document.getElementById('evo-drawer-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function() { selectNode(null); });
      }
      drawerEl.querySelectorAll('[data-jump-id]').forEach(function(btn) {
        btn.addEventListener('click', function() {
          var targetId = btn.getAttribute('data-jump-id');
          selectNode(targetId);
          focusOnNode(targetId, true);
        });
      });
    }

    function selectNode(nodeId) {
      state.selectedId = nodeId;
      state.hoveredId = null;
      renderDrawer(nodeId);
      updateHighlight();
    }

    function focusOnNode(nodeId, smooth) {
      if (!currentLayout || !currentLayout.positions[nodeId]) return;
      var pos = currentLayout.positions[nodeId];
      var vw = viewportEl.clientWidth || 900;
      var vh = viewportEl.clientHeight || 600;
      var isNarrow = vw <= 640;
      state.scale = Math.max(state.scale, isNarrow ? 0.85 : 0.92);
      state.tx = vw / 2 - pos.x * state.scale;
      // On narrow mobile screens, position focused node above the bottom-sheet drawer
      state.ty = (isNarrow ? vh * 0.33 : vh / 2) - pos.y * state.scale;
      if (smooth) {
        worldEl.classList.add('is-animating');
        applyTransform();
        setTimeout(function() { worldEl.classList.remove('is-animating'); }, 320);
      } else {
        applyTransform();
      }
    }

    function fitToScreen(smooth) {
      if (!currentLayout) return;
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      Object.keys(currentLayout.positions).forEach(function(id) {
        if (!isNodeVisibleByYear(id)) return;
        if (id === '__PMZ_ROOT__' && !currentLayout.showRoot) return;
        var p = currentLayout.positions[id];
        var hw = (id === '__PMZ_ROOT__' ? ROOT_W : NODE_W) / 2;
        var hh = (id === '__PMZ_ROOT__' ? ROOT_H : NODE_H) / 2;
        if (p.x - hw < minX) minX = p.x - hw;
        if (p.x + hw > maxX) maxX = p.x + hw;
        if (p.y - hh < minY) minY = p.y - hh;
        if (p.y + hh > maxY) maxY = p.y + hh;
      });
      if (!isFinite(minX)) return;

      var pad = 64;
      var contentW = (maxX - minX) + pad * 2;
      var contentH = (maxY - minY) + pad * 2;
      var vw = viewportEl.clientWidth || 960;
      var vh = viewportEl.clientHeight || 620;
      var s = Math.min(vw / contentW, vh / contentH, 1.05);
      state.scale = Math.max(0.14, s);
      var cx = (minX + maxX) / 2;
      var cy = (minY + maxY) / 2;
      state.tx = vw / 2 - cx * state.scale;
      state.ty = vh / 2 - cy * state.scale;
      if (smooth) {
        worldEl.classList.add('is-animating');
        applyTransform();
        setTimeout(function() { worldEl.classList.remove('is-animating'); }, 300);
      } else {
        applyTransform();
      }
    }

    function renderLayout(shouldFit) {
      currentLayout = (state.mode === 'timeline') ? layoutTimeline(graph) : layoutBranches(graph);
      var posMap = currentLayout.positions;

      // Render year column guides (timeline mode)
      colsEl.innerHTML = '';
      if (currentLayout.columns && currentLayout.columns.length > 0) {
        currentLayout.columns.forEach(function(col) {
          var div = document.createElement('div');
          div.className = 'pmz-evo-col-band';
          div.setAttribute('data-col-year', col.key);
          div.style.left = (col.x - 114) + 'px';
          div.style.top = col.topY + 'px';
          div.style.width = '228px';
          div.style.height = col.height + 'px';
          div.innerHTML = '<div class="pmz-evo-col-header"><span>' + escapeHtml(col.label) + '</span><small>' + col.count + '</small></div>';
          colsEl.appendChild(div);
        });
      }

      // Position nodes
      Object.keys(nodeElements).forEach(function(id) {
        var el = nodeElements[id];
        var p = posMap[id];
        if (!p) {
          el.style.display = 'none';
          return;
        }
        var w = (id === '__PMZ_ROOT__') ? ROOT_W : NODE_W;
        var h = (id === '__PMZ_ROOT__') ? ROOT_H : NODE_H;
        el.style.left = (p.x - w / 2) + 'px';
        el.style.top = (p.y - h / 2) + 'px';
        el.style.width = w + 'px';
        el.style.height = h + 'px';
      });

      // Compute SVG viewBox bounds covering all nodes with generous margin
      var minX = -1400, maxX = 1400, minY = -1000, maxY = 1000;
      Object.keys(posMap).forEach(function(id) {
        var p = posMap[id];
        if (p.x - 300 < minX) minX = p.x - 300;
        if (p.x + 300 > maxX) maxX = p.x + 300;
        if (p.y - 300 < minY) minY = p.y - 300;
        if (p.y + 300 > maxY) maxY = p.y + 300;
      });
      var svgW = maxX - minX;
      var svgH = maxY - minY;
      svgEl.setAttribute('viewBox', minX + ' ' + minY + ' ' + svgW + ' ' + svgH);
      svgEl.style.left = minX + 'px';
      svgEl.style.top = minY + 'px';
      svgEl.style.width = svgW + 'px';
      svgEl.style.height = svgH + 'px';

      // Build arrowhead markers per unique stroke color
      var svgNS = 'http://www.w3.org/2000/svg';
      while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
      var defs = document.createElementNS(svgNS, 'defs');
      var markerMap = {};
      var markerIdx = 0;

      function getMarkerId(color) {
        if (markerMap[color]) return markerMap[color];
        var mid = 'pmz-arrow-' + (markerIdx++);
        var marker = document.createElementNS(svgNS, 'marker');
        marker.setAttribute('id', mid);
        marker.setAttribute('viewBox', '0 0 10 10');
        marker.setAttribute('refX', '8');
        marker.setAttribute('refY', '5');
        marker.setAttribute('markerWidth', '6');
        marker.setAttribute('markerHeight', '6');
        marker.setAttribute('orient', 'auto-start-reverse');
        var poly = document.createElementNS(svgNS, 'path');
        poly.setAttribute('d', 'M 0 1 L 9 5 L 0 9 z');
        poly.setAttribute('fill', color);
        marker.appendChild(poly);
        defs.appendChild(marker);
        markerMap[color] = mid;
        return mid;
      }
      svgEl.appendChild(defs);

      edgeElements = [];
      graph.edges.forEach(function(edge) {
        var pFrom = posMap[edge.from];
        var pTo = posMap[edge.to];
        if (!pFrom || !pTo) return;
        var d = buildEdgePath(edge, pFrom, pTo, state.mode);
        if (!d) return;
        var path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', d);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', edge.color);
        path.setAttribute('stroke-width', edge.isRootEdge ? '2.6' : (edge.isPrimary ? '2.1' : '1.9'));
        if (!edge.isPrimary) {
          path.setAttribute('stroke-dasharray', '6 4');
        }
        path.setAttribute('marker-end', 'url(#' + getMarkerId(edge.color) + ')');
        path.setAttribute('class', 'pmz-evo-edge' + (edge.isPrimary ? '' : ' is-secondary'));
        svgEl.appendChild(path);
        edgeElements.push({ edge: edge, path: path });
      });

      updateHighlight();
      if (shouldFit) {
        fitToScreen(false);
      }
    }

    // Pan & Multi-Touch Pinch-to-Zoom interactions (mouse + mobile touchscreens)
    var activePointers = {};
    var isPanning = false;
    var hasDragged = false;
    var suppressClickUntil = 0;
    var panStartX = 0, panStartY = 0;
    var origTx = 0, origTy = 0;
    var pinchState = null;

    function getPointerList() {
      var list = [];
      for (var k in activePointers) {
        if (Object.prototype.hasOwnProperty.call(activePointers, k)) {
          list.push(activePointers[k]);
        }
      }
      return list;
    }

    function beginPinch(p1, p2) {
      var rect = viewportEl.getBoundingClientRect();
      var midX = ((p1.x + p2.x) / 2) - rect.left;
      var midY = ((p1.y + p2.y) / 2) - rect.top;
      var dist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
      pinchState = {
        startDist: dist,
        startScale: state.scale,
        startMidX: midX,
        startMidY: midY,
        origTx: state.tx,
        origTy: state.ty
      };
      isPanning = false;
      hasDragged = true;
    }

    viewportEl.addEventListener('pointerdown', function(e) {
      if (e.target.closest('.pmz-evo-drawer, .pmz-evo-stats-pop')) return;
      // Only handle primary mouse button or touch/pen
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var pts = getPointerList();

      if (pts.length === 1) {
        isPanning = true;
        hasDragged = false;
        pinchState = null;
        panStartX = e.clientX;
        panStartY = e.clientY;
        origTx = state.tx;
        origTy = state.ty;
      } else if (pts.length === 2) {
        beginPinch(pts[0], pts[1]);
        viewportEl.classList.add('is-panning');
      }
    });

    window.addEventListener('pointermove', function(e) {
      if (!activePointers[e.pointerId]) return;
      activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var pts = getPointerList();

      if (pts.length === 2 && pinchState) {
        var rect = viewportEl.getBoundingClientRect();
        var curMidX = ((pts[0].x + pts[1].x) / 2) - rect.left;
        var curMidY = ((pts[0].y + pts[1].y) / 2) - rect.top;
        var curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        var nextScale = Math.max(0.14, Math.min(2.6, pinchState.startScale * (curDist / pinchState.startDist)));
        var ratio = nextScale / pinchState.startScale;
        state.scale = nextScale;
        state.tx = curMidX - (pinchState.startMidX - pinchState.origTx) * ratio;
        state.ty = curMidY - (pinchState.startMidY - pinchState.origTy) * ratio;
        applyTransform();
        return;
      }

      if (pts.length === 1 && isPanning) {
        var dx = e.clientX - panStartX;
        var dy = e.clientY - panStartY;
        if (!hasDragged && Math.hypot(dx, dy) > 6) {
          hasDragged = true;
          viewportEl.classList.add('is-panning');
        }
        if (hasDragged) {
          state.tx = origTx + dx;
          state.ty = origTy + dy;
          applyTransform();
        }
      }
    });

    function onPointerEnd(e) {
      if (!activePointers[e.pointerId]) return;
      delete activePointers[e.pointerId];
      if (hasDragged) {
        suppressClickUntil = Date.now() + 180;
      }
      var pts = getPointerList();
      if (pts.length === 1) {
        // Seamless handoff from 2-finger pinch back to 1-finger pan
        pinchState = null;
        isPanning = true;
        panStartX = pts[0].x;
        panStartY = pts[0].y;
        origTx = state.tx;
        origTy = state.ty;
      } else if (pts.length === 0) {
        isPanning = false;
        pinchState = null;
        viewportEl.classList.remove('is-panning');
      }
    }
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);

    viewportEl.addEventListener('click', function(e) {
      if (Date.now() < suppressClickUntil) return;
      if (!e.target.closest('.pmz-evo-node, .pmz-evo-drawer, .pmz-evo-stats-pop')) {
        if (state.selectedId) selectNode(null);
      }
    });

    viewportEl.addEventListener('wheel', function(e) {
      e.preventDefault();
      var rect = viewportEl.getBoundingClientRect();
      var mx = e.clientX - rect.left;
      var my = e.clientY - rect.top;
      var factor = (e.deltaY < 0) ? 1.12 : 0.89;
      var nextScale = Math.max(0.14, Math.min(2.4, state.scale * factor));
      var ratio = nextScale / state.scale;
      state.tx = mx - (mx - state.tx) * ratio;
      state.ty = my - (my - state.ty) * ratio;
      state.scale = nextScale;
      applyTransform();
    }, { passive: false });

    function zoomBy(factor) {
      var vw = viewportEl.clientWidth || 900;
      var vh = viewportEl.clientHeight || 600;
      var nextScale = Math.max(0.14, Math.min(2.4, state.scale * factor));
      var ratio = nextScale / state.scale;
      state.tx = vw / 2 - (vw / 2 - state.tx) * ratio;
      state.ty = vh / 2 - (vh / 2 - state.ty) * ratio;
      state.scale = nextScale;
      worldEl.classList.add('is-animating');
      applyTransform();
      setTimeout(function() { worldEl.classList.remove('is-animating'); }, 180);
    }

    // Mode switching
    shellEl.querySelectorAll('[data-evo-mode]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var nextMode = btn.getAttribute('data-evo-mode');
        if (state.mode === nextMode) return;
        state.mode = nextMode;
        shellEl.querySelectorAll('[data-evo-mode]').forEach(function(b) { b.classList.toggle('active', b === btn); });
        renderLayout(true);
      });
    });

    // Year filter buttons + Smooth Player-by-Player Year-Grouped Timelapse
    function highlightYearPill(yr) {
      shellEl.querySelectorAll('[data-evo-year]').forEach(function(b) {
        var val = b.getAttribute('data-evo-year');
        var isAct = (yr === null && val === 'all') || (yr !== null && String(yr) === val);
        b.classList.toggle('active', isAct);
      });
    }

    function setMaxYear(yr) {
      state.maxYear = yr;
      highlightYearPill(yr);
      updateHighlight();
    }

    function stopTimelapse(keepAll) {
      state.playing = false;
      if (state.playTimer) {
        clearTimeout(state.playTimer);
        state.playTimer = null;
      }
      state.timelapseRevealed = null;
      state.timelapseYear = null;
      if (playBtn) {
        playBtn.innerHTML = ICON_PLAY_SVG + 'Таймлапс';
        playBtn.classList.remove('active');
      }
      if (tlHudEl) {
        tlHudEl.style.display = 'none';
      }
      if (keepAll !== false) {
        setMaxYear(null);
      } else {
        updateHighlight();
      }
    }

    function buildTimelapseSteps() {
      var groups = [];
      graph.years.forEach(function(y) {
        var list = graph.nodes.filter(function(n) { return n.year === y; });
        list.sort(function(a, b) {
          if (a.listOrder !== b.listOrder) return a.listOrder - b.listOrder;
          return a.title.localeCompare(b.title, 'uk');
        });
        if (list.length > 0) groups.push({ year: y, nodes: list });
      });
      var noYear = graph.nodes.filter(function(n) { return n.year === null; });
      if (noYear.length > 0) {
        noYear.sort(function(a, b) {
          if (a.listOrder !== b.listOrder) return a.listOrder - b.listOrder;
          return a.title.localeCompare(b.title, 'uk');
        });
        groups.push({ year: null, nodes: noYear });
      }
      var steps = [];
      var gIdx = 0;
      groups.forEach(function(grp) {
        grp.nodes.forEach(function(n, idxInYear) {
          gIdx++;
          steps.push({
            node: n,
            year: grp.year,
            indexInYear: idxInYear + 1,
            yearTotal: grp.nodes.length,
            isFirstInYear: idxInYear === 0,
            isLastInYear: idxInYear === grp.nodes.length - 1,
            globalIdx: gIdx,
            globalTotal: graph.nodes.length
          });
        });
      });
      return steps;
    }

    function updateTimelapseHud(yearVal, playerTitle, idxInYear, yearTotal, globalIdx, globalTotal, isYearChange) {
      if (!tlHudEl) return;
      var pct = Math.round((globalIdx / Math.max(1, globalTotal)) * 100);
      var yearLabel = (yearVal !== null && yearVal !== undefined) ? String(yearVal) : 'Інші';
      var subText = playerTitle
        ? ('<span class="pmz-evo-tl-player">' + escapeHtml(playerTitle) + '</span> <span class="pmz-evo-tl-count">(' + idxInYear + '/' + yearTotal + ' у ' + escapeHtml(yearLabel) + ' • ' + globalIdx + '/' + globalTotal + ')</span>')
        : ('<span class="pmz-evo-tl-player">Початок ' + escapeHtml(yearLabel) + ' року…</span> <span class="pmz-evo-tl-count">(' + globalIdx + '/' + globalTotal + ')</span>');

      tlHudEl.innerHTML =
        '<div class="pmz-evo-tl-top">' +
        '  <span class="pmz-evo-tl-year' + (isYearChange ? ' is-pop' : '') + '">' + escapeHtml(yearLabel) + '</span>' +
        '  <div class="pmz-evo-tl-info">' + subText + '</div>' +
        '</div>' +
        '<div class="pmz-evo-tl-bar"><div class="pmz-evo-tl-bar-fill" style="width:' + pct + '%;"></div></div>';
      tlHudEl.style.display = '';
    }

    function animateIncomingEdges(nodeId) {
      var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      edgeElements.forEach(function(item) {
        if (item.edge.to !== nodeId) return;
        if (!state.timelapseRevealed || !state.timelapseRevealed[item.edge.from]) return;
        var path = item.path;
        path.classList.remove('is-tl-hidden');
        if (!reducedMotion && item.edge.isPrimary && typeof path.getTotalLength === 'function') {
          try {
            var len = path.getTotalLength();
            if (len > 0) {
              path.classList.remove('is-tl-drawing');
              path.style.strokeDasharray = len + ' ' + len;
              path.style.strokeDashoffset = String(len);
              path.getBoundingClientRect();
              path.classList.add('is-tl-drawing');
              path.style.strokeDashoffset = '0';
              setTimeout(function() {
                if (!path) return;
                path.classList.remove('is-tl-drawing');
                if (item.edge.isPrimary) {
                  path.style.strokeDasharray = '';
                  path.style.strokeDashoffset = '';
                }
              }, 420);
            }
          } catch (e) {}
        }
      });
    }

    function startTimelapse() {
      var steps = buildTimelapseSteps();
      if (steps.length === 0) return;

      // Clear any selection & prepare camera according to selected timelapse switch
      if (state.selectedId) selectNode(null);
      state.playing = true;
      state.maxYear = null;
      if (state.tlCameraMode === 'none') {
        fitToScreen(false);
      }
      state.timelapseRevealed = { '__PMZ_ROOT__': true };
      state.timelapseYear = steps[0].year;

      if (playBtn) {
        playBtn.innerHTML = ICON_STOP_SVG + 'Стоп';
        playBtn.classList.add('active');
      }

      if (state.tlCameraMode === 'autofit') {
        fitToScreen(false);
      }
      highlightYearPill(steps[0].year);
      updateHighlight();

      var stepIdx = 0;

      function runYearIntro(yearVal, countSoFar) {
        if (!state.playing) return;
        state.timelapseYear = yearVal;
        highlightYearPill(yearVal);
        updateHighlight();
        updateTimelapseHud(yearVal, '', 0, 0, countSoFar, steps.length, true);
        state.playTimer = setTimeout(revealNext, 520);
      }

      function revealNext() {
        if (!state.playing) return;
        if (stepIdx >= steps.length) {
          if (state.tlCameraMode === 'follow' || state.tlCameraMode === 'autofit') {
            fitToScreen(true);
          }
          updateTimelapseHud(
            graph.years.length ? (graph.years[0] + '–' + graph.years[graph.years.length - 1]) : 'PMZ',
            'Усі ' + steps.length + ' гравців на мапі!',
            steps.length, steps.length, steps.length, steps.length, false
          );
          state.playTimer = setTimeout(function() {
            stopTimelapse(true);
          }, 1500);
          return;
        }

        var st = steps[stepIdx];
        state.timelapseYear = st.year;
        state.timelapseRevealed[st.node.id] = true;
        highlightYearPill(st.year);
        updateHighlight();

        var el = nodeElements[st.node.id];
        if (el) {
          el.classList.remove('is-tl-hidden');
          el.classList.add('is-tl-entering');
          setTimeout(function() {
            if (el) el.classList.remove('is-tl-entering');
          }, 680);
        }
        animateIncomingEdges(st.node.id);
        updateTimelapseHud(st.year, st.node.title, st.indexInYear, st.yearTotal, st.globalIdx, st.globalTotal, false);

        // Apply active timelapse camera mode
        if (state.tlCameraMode === 'follow') {
          focusOnNode(st.node.id, true);
        } else if (state.tlCameraMode === 'autofit') {
          fitToScreen(true);
        }

        stepIdx++;
        var playerDelay = (state.tlCameraMode === 'follow') ? 540 : 380;
        if (stepIdx < steps.length && steps[stepIdx].year !== st.year) {
          // Pause cleanly after completing a whole year before moving to the next year
          state.playTimer = setTimeout(function() {
            runYearIntro(steps[stepIdx].year, st.globalIdx);
          }, 950);
        } else {
          // Smooth player-by-player cadence within the same year
          state.playTimer = setTimeout(revealNext, playerDelay);
        }
      }

      runYearIntro(steps[0].year, 0);
    }

    // Mutually exclusive timelapse camera switches (only one ON at a time, or both OFF)
    function syncTlSwitches() {
      if (followSwitch) {
        var isFollow = (state.tlCameraMode === 'follow');
        followSwitch.checked = isFollow;
        followSwitch.setAttribute('aria-checked', isFollow ? 'true' : 'false');
      }
      if (autofitSwitch) {
        var isAutofit = (state.tlCameraMode === 'autofit');
        autofitSwitch.checked = isAutofit;
        autofitSwitch.setAttribute('aria-checked', isAutofit ? 'true' : 'false');
      }
    }
    if (followSwitch) {
      followSwitch.addEventListener('change', function() {
        state.tlCameraMode = this.checked ? 'follow' : 'none';
        syncTlSwitches();
      });
    }
    if (autofitSwitch) {
      autofitSwitch.addEventListener('change', function() {
        state.tlCameraMode = this.checked ? 'autofit' : 'none';
        syncTlSwitches();
      });
    }

    shellEl.querySelectorAll('[data-evo-year]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        stopTimelapse(false);
        var val = btn.getAttribute('data-evo-year');
        setMaxYear(val === 'all' ? null : parseInt(val, 10));
      });
    });

    if (playBtn) {
      playBtn.addEventListener('click', function() {
        if (state.playing) {
          stopTimelapse(true);
          return;
        }
        startTimelapse();
      });
    }

    // Legend founder quick-focus chips
    shellEl.querySelectorAll('[data-evo-focus]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var fid = btn.getAttribute('data-evo-focus');
        if (state.selectedId === fid) {
          selectNode(null);
        } else {
          selectNode(fid);
          focusOnNode(fid, true);
        }
      });
    });

    // Zoom / Fit / Fullscreen / Stats buttons
    document.getElementById('evo-zoom-in').addEventListener('click', function() { zoomBy(1.22); });
    document.getElementById('evo-zoom-out').addEventListener('click', function() { zoomBy(0.82); });
    document.getElementById('evo-fit-btn').addEventListener('click', function() { fitToScreen(true); });

    var fsBtn = document.getElementById('evo-fullscreen-btn');
    function setFullscreen(enable) {
      var isFs = !!enable;
      shellEl.classList.toggle('is-fullscreen', isFs);
      document.body.classList.toggle('pmz-evo-fullscreen-active', isFs);
      if (fsBtn) {
        fsBtn.textContent = isFs ? '✕ Вийти' : '⛶';
        fsBtn.title = isFs ? 'Вийти з повноекранного режиму (Esc)' : 'На весь екран';
      }
      setTimeout(function() { fitToScreen(true); }, 60);
    }
    if (fsBtn) {
      fsBtn.addEventListener('click', function() {
        setFullscreen(!shellEl.classList.contains('is-fullscreen'));
      });
    }
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && shellEl.classList.contains('is-fullscreen')) {
        setFullscreen(false);
      }
    });

    // Leaderboard / Top Recruiters popup
    var statsBtn = document.getElementById('evo-stats-btn');
    function renderStatsPop() {
      var topDirect = graph.nodes.slice().sort(function(a, b) {
        if (b.children.length !== a.children.length) return b.children.length - a.children.length;
        return b.totalDescendants - a.totalDescendants;
      }).filter(function(n) { return n.children.length > 0; }).slice(0, 7);

      var topBranches = graph.founders.slice().sort(function(a, b) {
        return b.totalDescendants - a.totalDescendants;
      });

      var h = '<div class="pmz-evo-stats-head"><span>Статистика запрошень</span><button type="button" id="evo-stats-close" class="pmz-evo-drawer-close">&times;</button></div>';
      h += '<div class="pmz-evo-stats-sec"><strong>Гілки засновників</strong>';
      topBranches.forEach(function(f) {
        h += '<button type="button" class="pmz-evo-stat-item" data-stat-jump="' + escapeHtml(f.id) + '">' +
          '<span><span class="pmz-evo-legend-dot" style="background:' + f.color.stroke + '; margin-right:6px;"></span>' + escapeHtml(f.title) + '</span>' +
          '<b>' + (f.totalDescendants + 1) + ' (' + f.children.length + ' прям.)</b></button>';
      });
      h += '</div><div class="pmz-evo-stats-sec"><strong>Топ запрошень напряму</strong>';
      topDirect.forEach(function(n, idx) {
        h += '<button type="button" class="pmz-evo-stat-item" data-stat-jump="' + escapeHtml(n.id) + '">' +
          '<span>' + (idx + 1) + '. ' + escapeHtml(n.title) + '</span>' +
          '<b>+' + n.children.length + ' (гілка: ' + n.totalDescendants + ')</b></button>';
      });
      h += '</div>';
      statsPopEl.innerHTML = h;

      document.getElementById('evo-stats-close').addEventListener('click', function() {
        state.showStats = false;
        statsPopEl.style.display = 'none';
        statsBtn.classList.remove('active');
      });
      statsPopEl.querySelectorAll('[data-stat-jump]').forEach(function(b) {
        b.addEventListener('click', function() {
          var id = b.getAttribute('data-stat-jump');
          selectNode(id);
          focusOnNode(id, true);
        });
      });
    }

    if (statsBtn) {
      statsBtn.addEventListener('click', function() {
        state.showStats = !state.showStats;
        statsBtn.classList.toggle('active', state.showStats);
        if (state.showStats) {
          renderStatsPop();
          statsPopEl.style.display = '';
        } else {
          statsPopEl.style.display = 'none';
        }
      });
    }

    // Search dropdown
    if (searchInput && searchResults) {
      searchInput.addEventListener('input', function() {
        var q = this.value.trim().toLowerCase();
        if (!q) {
          searchResults.style.display = 'none';
          return;
        }
        var matches = graph.nodes.filter(function(n) {
          return n.title.toLowerCase().indexOf(q) !== -1 || (n.nick && n.nick.toLowerCase().indexOf(q) !== -1);
        }).slice(0, 8);

        if (matches.length === 0) {
          searchResults.innerHTML = '<div class="pmz-evo-search-empty">Нікого не знайдено</div>';
        } else {
          searchResults.innerHTML = matches.map(function(m) {
            return '<button type="button" class="pmz-evo-search-item" data-search-id="' + escapeHtml(m.id) + '">' +
              '<span class="pmz-evo-legend-dot" style="background:' + m.color.stroke + '"></span>' +
              '<span>' + escapeHtml(m.title) + '</span>' +
              (m.year ? ('<small>' + m.year + '</small>') : '') +
              '</button>';
          }).join('');
        }
        searchResults.style.display = '';

        searchResults.querySelectorAll('[data-search-id]').forEach(function(itemBtn) {
          itemBtn.addEventListener('click', function() {
            var id = itemBtn.getAttribute('data-search-id');
            searchResults.style.display = 'none';
            searchInput.value = graph.byKey[id] ? graph.byKey[id].title : '';
            if (state.maxYear !== null) setMaxYear(null);
            selectNode(id);
            focusOnNode(id, true);
          });
        });
      });

      searchInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          var first = searchResults.querySelector('[data-search-id]');
          if (first) first.click();
        } else if (e.key === 'Escape') {
          searchResults.style.display = 'none';
        }
      });

      document.addEventListener('click', function(e) {
        if (!e.target.closest('.pmz-evo-search-wrap')) {
          searchResults.style.display = 'none';
        }
      });
    }

    // Initial render
    renderLayout(true);
    if (initialFocus && graph.byKey[initialFocus]) {
      selectNode(initialFocus);
      setTimeout(function() { focusOnNode(initialFocus, false); }, 50);
    }

    window.addEventListener('resize', function() {
      if (!state.selectedId) fitToScreen(false);
    });

    return {
      graph: graph,
      fitToScreen: fitToScreen,
      selectNode: selectNode
    };
  }

  global.PMZEvolutionGraph = {
    createEvolutionMap: createEvolutionMap,
    parseInvitedByRaw: parseInvitedByRaw
  };
})(window);

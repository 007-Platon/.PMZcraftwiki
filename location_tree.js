/**
 * PMZ Craft Wiki - Interactive Location Evolution & Geopolitics Tree ("Еволюція локацій")
 * Shares the exact visual DNA and smooth pan/zoom/timelapse UX of evolution_graph.js,
 * powered by unified live data from Obsidian (.md) + Map (map/base_map_data.js).
 *
 * Modes:
 *  - "hierarchy": States -> Regions -> Settlements -> Structures around PMZ CRAFT root
 *  - "timeline":  Chronological columns by built year (2021..2026) + animated Timelapse
 *  - "owners":    Players (2D Minecraft heads) -> their States & Locations
 */
(function (global) {
  'use strict';

  var NODE_W = 224;
  var NODE_H = 66;
  var OWNER_NODE_W = 190;
  var OWNER_NODE_H = 54;
  var ROOT_W = 196;
  var ROOT_H = 92;

  var ICON_PLAY_SVG = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style="vertical-align:-1px;margin-right:5px;fill:currentColor;"><polygon points="2,1 9,5 2,9"/></svg>';
  var ICON_STOP_SVG = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style="vertical-align:-1px;margin-right:5px;fill:currentColor;"><rect x="1.5" y="1.5" width="7" height="7"/></svg>';

  var CATEGORY_LABELS = {
    all: 'Усі',
    state: 'Держави',
    region: 'Регіони',
    settlement: 'Поселення',
    structure: 'Споруди'
  };

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== 'string') return 'rgba(19, 115, 66, ' + alpha + ')';
    var h = hex.replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var num = parseInt(h, 16);
    if (isNaN(num)) return 'rgba(19, 115, 66, ' + alpha + ')';
    return 'rgba(' + ((num >> 16) & 255) + ',' + ((num >> 8) & 255) + ',' + (num & 255) + ',' + alpha + ')';
  }

  function brightenColor(hex) {
    if (!hex || typeof hex !== 'string') return '#4ade80';
    var h = hex.replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var num = parseInt(h, 16);
    if (isNaN(num)) return '#4ade80';
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    var lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 75) {
      r = Math.min(255, Math.round(r + 85));
      g = Math.min(255, Math.round(g + 85));
      b = Math.min(255, Math.round(b + 85));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    }
    return hex;
  }

  function formatLocationsCountUk(n) {
    var mod10 = n % 10;
    var mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return n + ' локація';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return n + ' локації';
    return n + ' локацій';
  }

  function createLocationEvolutionMap(containerElem, options) {
    options = options || {};
    var articles = options.articles || global.WIKI_ARTICLES || {};
    var getPlayerSkinInfo = options.getPlayerSkinInfo;
    var findPlayerArticle = options.findPlayerArticle;
    var initialFocus = String(options.focusLocation || '').trim().toLowerCase();

    var state = {
      mode: 'hierarchy', // 'hierarchy' | 'timeline' | 'owners'
      categoryFilter: 'all', // 'all' | 'state' | 'region' | 'settlement' | 'structure'
      includeMapOnly: false,
      maxYear: null,
      selectedId: null,
      hoveredId: null,
      tx: 0,
      ty: 0,
      scale: 0.72,
      playing: false,
      playTimer: null,
      timelapseRevealed: null,
      timelapseYear: null,
      tlCameraMode: 'none',
      showStats: false
    };

    var model = null;
    var currentLayout = null;
    var nodeElements = {};
    var edgeElements = [];
    var ownerVirtualNodes = {}; // id ('owner:...') -> { id, title, playerArticle, color, primaryChildIds, sharedChildIds, childIds }
    var locOwnerIdsMap = {}; // locId -> [ownerId, ...]

    function rebuildModel() {
      model = global.PMZLocationMap.buildUnifiedLocationsModel(articles, {
        includeMapOnly: state.includeMapOnly
      });

      // Enhance nodes with bright border stroke & display colors
      model.nodes.forEach(function (n) {
        var stroke = brightenColor(n.fillColor || '#137342');
        n.color = {
          stroke: stroke,
          bg: hexToRgba(n.fillColor || '#137342', 0.14),
          glow: hexToRgba(n.fillColor || '#137342', 0.42)
        };
      });
    }

    function getNodeDimensions(id) {
      if (id === '__PMZ_LOC_ROOT__') return { w: ROOT_W, h: ROOT_H };
      if (id && id.indexOf('owner:') === 0) return { w: OWNER_NODE_W, h: OWNER_NODE_H };
      return { w: NODE_W, h: NODE_H };
    }

    function isNodeAllowedByFilters(id) {
      if (id === '__PMZ_LOC_ROOT__') return true;
      if (id.indexOf('owner:') === 0) {
        if (state.mode !== 'owners') return false;
        var ov = ownerVirtualNodes[id];
        if (!ov) return false;
        return ov.childIds.some(function (cid) { return isNodeAllowedByFilters(cid); });
      }
      var n = model.byKey[id];
      if (!n) return false;

      if (state.timelapseRevealed) {
        if (!state.timelapseRevealed[id]) return false;
      } else if (state.maxYear !== null) {
        if (n.builtYear === null || n.builtYear > state.maxYear) return false;
      }

      if (state.categoryFilter !== 'all') {
        if (n.typeInfo.category === state.categoryFilter) return true;
        // Also keep parent/children visible if any descendant or ancestor matches filter
        var curP = n.parentId;
        while (curP && model.byKey[curP]) {
          if (model.byKey[curP].typeInfo.category === state.categoryFilter) return true;
          curP = model.byKey[curP].parentId;
        }
        var stack = n.childrenIds.slice();
        while (stack.length) {
          var cid = stack.pop();
          var cn = model.byKey[cid];
          if (!cn) continue;
          if (cn.typeInfo.category === state.categoryFilter) return true;
          cn.childrenIds.forEach(function (x) { stack.push(x); });
        }
        return false;
      }
      return true;
    }

    // --- Layout Mode 1: Hierarchy (2-sided balanced tree around PMZ CRAFT) ---
    function layoutHierarchy() {
      var byKey = model.byKey;
      var COL_GAP = 282;
      var ROW_GAP = 80;
      var BRANCH_GAP = 24;
      var ROOT_OFFSET_X = 278;

      var roots = model.nodes.filter(function (n) { return !n.parentId || !byKey[n.parentId]; });

      function leafSpan(nodeId) {
        var n = byKey[nodeId];
        if (!n || !n.childrenIds.length) return 1;
        var sum = 0;
        n.childrenIds.forEach(function (cid) { sum += leafSpan(cid); });
        return Math.max(1, sum);
      }

      // Sort roots: composite states/regions with children first, then states, settlements, structures
      var catOrd = { state: 0, region: 1, settlement: 2, structure: 3 };
      roots.sort(function (a, b) {
        var aHasCh = a.childrenIds.length > 0 ? 0 : 1;
        var bHasCh = b.childrenIds.length > 0 ? 0 : 1;
        if (aHasCh !== bHasCh) return aHasCh - bHasCh;
        var ca = catOrd[a.typeInfo.category] !== undefined ? catOrd[a.typeInfo.category] : 9;
        var cb = catOrd[b.typeInfo.category] !== undefined ? catOrd[b.typeInfo.category] : 9;
        if (ca !== cb) return ca - cb;
        return a.title.localeCompare(b.title, 'uk');
      });

      // Partition symmetrically onto left and right sides, keeping states with territories prominent on Left
      var leftRoots = [];
      var rightRoots = [];
      var leftWeight = 0;
      var rightWeight = 0;

      roots.forEach(function (r) {
        var sp = leafSpan(r.id);
        if (r.childrenIds.length > 0 || r.typeInfo.category === 'state') {
          if (leftWeight <= rightWeight + 2) {
            leftRoots.push(r);
            leftWeight += sp;
          } else {
            rightRoots.push(r);
            rightWeight += sp;
          }
        } else {
          if (rightWeight <= leftWeight) {
            rightRoots.push(r);
            rightWeight += sp;
          } else {
            leftRoots.push(r);
            leftWeight += sp;
          }
        }
      });

      var positions = {
        '__PMZ_LOC_ROOT__': { x: 0, y: 0, side: 'center' }
      };
      var edges = [];

      function placeSide(list, sideDir) {
        if (!list.length) return;
        var sign = (sideDir === 'left') ? -1 : 1;
        var spans = list.map(function (r) { return leafSpan(r.id); });
        var totalH = 0;
        spans.forEach(function (sp, i) {
          totalH += sp * ROW_GAP;
          if (i > 0) totalH += (sp > 1 || spans[i - 1] > 1) ? BRANCH_GAP : 4;
        });

        var cursorY = -totalH / 2;

        function placeSubtree(nodeId, depth, yStart) {
          var n = byKey[nodeId];
          var span = leafSpan(nodeId);
          var subH = span * ROW_GAP;
          var cy = yStart + subH / 2;
          var px = sign * (ROOT_OFFSET_X + (depth - 1) * COL_GAP);
          positions[nodeId] = { x: px, y: cy, side: sideDir };

          if (n.childrenIds.length > 0) {
            var childCursor = yStart;
            n.childrenIds.forEach(function (cid) {
              var cSpan = leafSpan(cid);
              edges.push({
                from: nodeId,
                to: cid,
                isPrimary: true,
                isRootEdge: false,
                color: n.color.stroke
              });
              placeSubtree(cid, depth + 1, childCursor);
              childCursor += cSpan * ROW_GAP;
            });
          }
        }

        list.forEach(function (r, idx) {
          edges.push({
            from: '__PMZ_LOC_ROOT__',
            to: r.id,
            isPrimary: true,
            isRootEdge: true,
            color: r.color.stroke
          });
          placeSubtree(r.id, 1, cursorY);
          cursorY += spans[idx] * ROW_GAP + ((spans[idx] > 1 || (idx + 1 < spans.length && spans[idx + 1] > 1)) ? BRANCH_GAP : 4);
        });
      }

      placeSide(leftRoots, 'left');
      placeSide(rightRoots, 'right');

      return {
        positions: positions,
        edges: edges,
        columns: [],
        showRoot: true
      };
    }

    // --- Layout Mode 2: Chronological Timeline by built year ---
    function layoutTimeline() {
      var COL_STEP = 284;
      var ROW_STEP = 80;
      var GROUP_GAP = 18;
      var byKey = model.byKey;

      var yearKeys = model.years.map(function (y) { return String(y); });
      var hasNoYear = model.nodes.some(function (n) { return n.builtYear === null; });
      if (hasNoYear) yearKeys.push('__none__');

      var buckets = {};
      yearKeys.forEach(function (yk) { buckets[yk] = []; });
      model.nodes.forEach(function (n) {
        var yk = (n.builtYear !== null) ? String(n.builtYear) : '__none__';
        buckets[yk].push(n);
      });

      var catOrd = { state: 0, region: 1, settlement: 2, structure: 3 };
      var colHeights = {};
      var maxColH = 0;

      yearKeys.forEach(function (yk) {
        var arr = buckets[yk];
        arr.sort(function (a, b) {
          var pa = a.parentId || a.id;
          var pb = b.parentId || b.id;
          if (pa !== pb) return pa.localeCompare(pb, 'uk');
          var ca = catOrd[a.typeInfo.category] !== undefined ? catOrd[a.typeInfo.category] : 9;
          var cb = catOrd[b.typeInfo.category] !== undefined ? catOrd[b.typeInfo.category] : 9;
          if (ca !== cb) return ca - cb;
          return a.title.localeCompare(b.title, 'uk');
        });
        var h = 0;
        var prevGroup = null;
        arr.forEach(function (n, idx) {
          var grp = n.parentId || n.typeInfo.category;
          if (idx > 0 && grp !== prevGroup) h += GROUP_GAP;
          h += ROW_STEP;
          prevGroup = grp;
        });
        colHeights[yk] = h;
        if (h > maxColH) maxColH = h;
      });

      var positions = {};
      var columns = [];
      var totalW = Math.max(0, (yearKeys.length - 1) * COL_STEP);
      var startX = -totalW / 2;

      yearKeys.forEach(function (yk, colIdx) {
        var colX = startX + colIdx * COL_STEP;
        var arr = buckets[yk];
        var colH = colHeights[yk];
        var cursorY = -maxColH / 2 + 54;
        if (colH < maxColH * 0.55) {
          cursorY += Math.round((maxColH - colH) * 0.2);
        }
        var prevGroup = null;
        arr.forEach(function (n, idx) {
          var grp = n.parentId || n.typeInfo.category;
          if (idx > 0 && grp !== prevGroup) cursorY += GROUP_GAP;
          positions[n.id] = { x: colX, y: cursorY + ROW_STEP / 2, side: 'timeline', colIdx: colIdx };
          cursorY += ROW_STEP;
          prevGroup = grp;
        });

        columns.push({
          key: yk,
          label: (yk === '__none__') ? 'Без року' : yk,
          x: colX,
          topY: -maxColH / 2 - 26,
          height: maxColH + 120,
          count: arr.length
        });
      });

      var edges = [];
      model.nodes.forEach(function (n) {
        if (n.parentId && byKey[n.parentId]) {
          edges.push({
            from: n.parentId,
            to: n.id,
            isPrimary: true,
            isRootEdge: false,
            color: byKey[n.parentId].color.stroke
          });
        }
      });

      return {
        positions: positions,
        edges: edges,
        columns: columns,
        showRoot: false
      };
    }

    // --- Layout Mode 3: By Owners & Title Holders ---
    function layoutOwners() {
      ownerVirtualNodes = {};
      locOwnerIdsMap = {};
      var byKey = model.byKey;
      var ownerPalette = ['#2dd4bf', '#fbbf24', '#c084fc', '#60a5fa', '#f87171', '#4ade80', '#fb923c', '#e2e8f0'];
      var palIdx = 0;

      function ensureOwnerNode(name) {
        var clean = String(name || '').trim();
        var pArt = (clean && findPlayerArticle) ? findPlayerArticle(clean) : null;
        var canonical = pArt ? pArt.title : clean;
        var key = 'owner:' + (canonical ? canonical.toLowerCase() : '__none__');
        if (!ownerVirtualNodes[key]) {
          var displayTitle = canonical || 'Без власника';
          var stroke = canonical ? ownerPalette[palIdx++ % ownerPalette.length] : '#64748b';
          ownerVirtualNodes[key] = {
            id: key,
            title: displayTitle,
            playerArticle: pArt,
            color: { stroke: stroke, bg: hexToRgba(stroke, 0.14), glow: hexToRgba(stroke, 0.42) },
            primaryChildIds: [],
            sharedChildIds: [],
            childIds: []
          };
        }
        return ownerVirtualNodes[key];
      }

      function collectOwnersForLocation(n) {
        var result = [];
        var seen = {};
        function addCandidate(raw) {
          var clean = String(raw || '').trim();
          if (!clean) return;
          var ov = ensureOwnerNode(clean);
          if (!seen[ov.id]) {
            seen[ov.id] = true;
            result.push(ov);
          }
        }
        // Prefer explicit location owners; fall back to title holders only when no owner is set
        if (n.owners && n.owners.length > 0) {
          n.owners.forEach(function (o) {
            if (o && o.target) addCandidate(o.target);
          });
        } else {
          (n.titles || []).forEach(function (t) {
            if (t && t.holderTarget) addCandidate(t.holderTarget);
          });
        }
        if (!result.length) {
          result.push(ensureOwnerNode(''));
        }
        return result;
      }

      // Attach top-level locations (no parent in model) to all their title holders / owners
      var topLocs = model.nodes.filter(function (n) { return !n.parentId || !byKey[n.parentId]; });
      var coOwnerPartners = {}; // ownerId -> { partnerId: sharedCount }
      var pendingSecondaryEdges = [];

      function addPartnerLink(idA, idB) {
        if (!idA || !idB || idA === idB) return;
        if (!coOwnerPartners[idA]) coOwnerPartners[idA] = {};
        if (!coOwnerPartners[idB]) coOwnerPartners[idB] = {};
        coOwnerPartners[idA][idB] = (coOwnerPartners[idA][idB] || 0) + 1;
        coOwnerPartners[idB][idA] = (coOwnerPartners[idB][idA] || 0) + 1;
      }

      topLocs.forEach(function (n) {
        var owners = collectOwnersForLocation(n);
        locOwnerIdsMap[n.id] = owners.map(function (ov) { return ov.id; });

        var primary = owners[0];
        primary.primaryChildIds.push(n.id);
        primary.childIds.push(n.id);

        for (var i = 1; i < owners.length; i++) {
          var co = owners[i];
          co.sharedChildIds.push(n.id);
          co.childIds.push(n.id);
          pendingSecondaryEdges.push({ from: co.id, to: n.id, color: co.color.stroke });
          addPartnerLink(primary.id, co.id);
          for (var j = 1; j < i; j++) {
            addPartnerLink(owners[j].id, co.id);
          }
        }
      });

      var ownerList = Object.keys(ownerVirtualNodes).map(function (k) { return ownerVirtualNodes[k]; });
      ownerList.forEach(function (ov) {
        function sortLocs(arr) {
          arr.sort(function (a, b) {
            var na = byKey[a], nb = byKey[b];
            if (nb.childrenIds.length !== na.childrenIds.length) return nb.childrenIds.length - na.childrenIds.length;
            return na.title.localeCompare(nb.title, 'uk');
          });
        }
        sortLocs(ov.primaryChildIds);
        sortLocs(ov.sharedChildIds);
        ov.childIds = ov.primaryChildIds.concat(ov.sharedChildIds);
      });

      function locSpan(locId) {
        var n = byKey[locId];
        if (!n || !n.childrenIds.length) return 1;
        var s = 0;
        n.childrenIds.forEach(function (cid) { s += locSpan(cid); });
        return Math.max(1, s);
      }

      function ownerSpan(ov) {
        var s = 0;
        ov.primaryChildIds.forEach(function (cid) { s += locSpan(cid); });
        return Math.max(1, s);
      }

      // Cluster co-owners into connected components so partners stay on the same wing & adjacent
      var visited = {};
      var clusters = [];
      var noneOwner = null;

      ownerList.forEach(function (ov) {
        if (ov.id === 'owner:__none__') {
          noneOwner = ov;
          return;
        }
        if (visited[ov.id]) return;
        var comp = [];
        var queue = [ov];
        visited[ov.id] = true;
        while (queue.length) {
          var cur = queue.shift();
          comp.push(cur);
          var partners = coOwnerPartners[cur.id] || {};
          Object.keys(partners).forEach(function (pid) {
            if (!visited[pid] && ownerVirtualNodes[pid] && pid !== 'owner:__none__') {
              visited[pid] = true;
              queue.push(ownerVirtualNodes[pid]);
            }
          });
        }

        // Order component linearly so linked co-owners sit directly next to each other
        var ordered = [];
        if (comp.length <= 1) {
          ordered = comp;
        } else {
          var remaining = {};
          comp.forEach(function (m) { remaining[m.id] = m; });
          function partnerDeg(m) {
            var p = coOwnerPartners[m.id] || {};
            return Object.keys(p).filter(function (pid) { return !!remaining[pid]; }).length;
          }
          // Start from an endpoint (min degree > 0), preferring owners with more primary locations
          comp.sort(function (a, b) {
            var da = partnerDeg(a), db = partnerDeg(b);
            if (da !== db) return da - db;
            if (b.primaryChildIds.length !== a.primaryChildIds.length) return b.primaryChildIds.length - a.primaryChildIds.length;
            var sa = ownerSpan(a), sb = ownerSpan(b);
            if (sb !== sa) return sb - sa;
            return a.title.localeCompare(b.title, 'uk');
          });
          var curNode = comp[0];
          while (curNode) {
            ordered.push(curNode);
            delete remaining[curNode.id];
            var remKeys = Object.keys(remaining);
            if (!remKeys.length) break;
            var curPartners = coOwnerPartners[curNode.id] || {};
            var nextCandidates = remKeys
              .filter(function (pid) { return !!curPartners[pid]; })
              .map(function (pid) { return remaining[pid]; });
            if (nextCandidates.length) {
              nextCandidates.sort(function (a, b) {
                var wa = curPartners[a.id] || 0, wb = curPartners[b.id] || 0;
                if (wb !== wa) return wb - wa;
                // Prefer pure-secondary partner immediately next to its primary owner
                if (a.primaryChildIds.length !== b.primaryChildIds.length) return a.primaryChildIds.length - b.primaryChildIds.length;
                return a.title.localeCompare(b.title, 'uk');
              });
              curNode = nextCandidates[0];
            } else {
              var rest = remKeys.map(function (pid) { return remaining[pid]; });
              rest.sort(function (a, b) {
                return ownerSpan(b) - ownerSpan(a) || a.title.localeCompare(b.title, 'uk');
              });
              curNode = rest[0];
            }
          }
        }

        var cSpan = 0;
        ordered.forEach(function (m) { cSpan += ownerSpan(m); });
        clusters.push({ members: ordered, span: cSpan, isNone: false });
      });

      clusters.sort(function (a, b) {
        if (b.span !== a.span) return b.span - a.span;
        return a.members[0].title.localeCompare(b.members[0].title, 'uk');
      });
      if (noneOwner) {
        clusters.push({ members: [noneOwner], span: ownerSpan(noneOwner), isNone: true });
      }

      var leftOwners = [], rightOwners = [];
      var lw = 0, rw = 0;
      clusters.forEach(function (cl) {
        if (lw <= rw) {
          cl.members.forEach(function (m) { leftOwners.push(m); });
          lw += cl.span;
        } else {
          cl.members.forEach(function (m) { rightOwners.push(m); });
          rw += cl.span;
        }
      });

      var ROW_GAP = 80;
      var GROUP_GAP = 32;
      var ROOT_OFFSET_X = 258;
      var COL_GAP = 276;

      var positions = { '__PMZ_LOC_ROOT__': { x: 0, y: 0, side: 'center' } };
      var edges = [];

      function placeOwnerSide(list, sideDir) {
        if (!list.length) return;
        var sign = (sideDir === 'left') ? -1 : 1;
        var spans = list.map(ownerSpan);
        var totalH = 0;
        spans.forEach(function (sp, i) {
          totalH += sp * ROW_GAP;
          if (i > 0) totalH += GROUP_GAP;
        });

        var cursorY = -totalH / 2;

        function placeLocSubtree(locId, depth, yStart, parentColor) {
          var n = byKey[locId];
          var sp = locSpan(locId);
          var subH = sp * ROW_GAP;
          var cy = yStart + subH / 2;
          var px = sign * (ROOT_OFFSET_X + (depth - 1) * COL_GAP);
          positions[locId] = { x: px, y: cy, side: sideDir };
          if (n.childrenIds.length > 0) {
            var cc = yStart;
            n.childrenIds.forEach(function (cid) {
              edges.push({ from: locId, to: cid, isPrimary: true, isRootEdge: false, color: n.color.stroke || parentColor });
              placeLocSubtree(cid, depth + 1, cc, parentColor);
              cc += locSpan(cid) * ROW_GAP;
            });
          }
        }

        list.forEach(function (ov, idx) {
          var sp = spans[idx];
          var subH = sp * ROW_GAP;
          var cy = cursorY + subH / 2;
          positions[ov.id] = { x: sign * ROOT_OFFSET_X, y: cy, side: sideDir };
          edges.push({ from: '__PMZ_LOC_ROOT__', to: ov.id, isPrimary: true, isRootEdge: true, color: ov.color.stroke });

          // Place shared locations on the boundary closest to their co-owner neighbor
          var prevId = idx > 0 ? list[idx - 1].id : null;
          var nextId = idx < list.length - 1 ? list[idx + 1].id : null;
          var orderedPrimary = ov.primaryChildIds.slice().sort(function (a, b) {
            function boundaryScore(locId) {
              var owners = locOwnerIdsMap[locId] || [];
              var withPrev = prevId && owners.indexOf(prevId) !== -1;
              var withNext = nextId && owners.indexOf(nextId) !== -1;
              if (withPrev && !withNext) return -1;
              if (withNext && !withPrev) return 1;
              return 0;
            }
            var sa = boundaryScore(a), sb = boundaryScore(b);
            if (sa !== sb) return sa - sb;
            var na = byKey[a], nb = byKey[b];
            if (nb.childrenIds.length !== na.childrenIds.length) return nb.childrenIds.length - na.childrenIds.length;
            return na.title.localeCompare(nb.title, 'uk');
          });

          var childY = cursorY;
          orderedPrimary.forEach(function (locId) {
            edges.push({ from: ov.id, to: locId, isPrimary: true, isRootEdge: false, color: ov.color.stroke });
            placeLocSubtree(locId, 2, childY, ov.color.stroke);
            childY += locSpan(locId) * ROW_GAP;
          });
          cursorY += subH + GROUP_GAP;
        });
      }

      placeOwnerSide(leftOwners, 'left');
      placeOwnerSide(rightOwners, 'right');

      // Append secondary co-owner edges (semi-transparent dashed, like multi-inviter edges)
      pendingSecondaryEdges.forEach(function (se) {
        if (positions[se.from] && positions[se.to]) {
          edges.push({ from: se.from, to: se.to, isPrimary: false, isRootEdge: false, color: se.color });
        }
      });

      return {
        positions: positions,
        edges: edges,
        columns: [],
        showRoot: true
      };
    }

    function buildEdgePath(edge, pFrom, pTo, mode) {
      if (!pFrom || !pTo) return '';
      var fromDim = getNodeDimensions(edge.from);
      var toDim = getNodeDimensions(edge.to);

      if (mode !== 'timeline') {
        if (!edge.isPrimary && pFrom.side !== pTo.side) {
          var csx = pFrom.x + (pFrom.side === 'left' ? -fromDim.w / 2 : fromDim.w / 2);
          var csy = pFrom.y + fromDim.h * 0.25;
          var ctx = pTo.x + (pTo.side === 'left' ? toDim.w / 2 : -toDim.w / 2);
          var cty = pTo.y + toDim.h * 0.25;
          var midY = Math.max(csy, cty) + 125;
          return 'M ' + csx + ' ' + csy + ' C ' + csx + ' ' + midY + ', ' + ctx + ' ' + midY + ', ' + ctx + ' ' + cty;
        }
        var goingLeft = pTo.x < pFrom.x;
        var x1 = pFrom.x + (goingLeft ? -fromDim.w / 2 : fromDim.w / 2);
        var y1 = pFrom.y;
        var x2 = pTo.x + (goingLeft ? toDim.w / 2 : -toDim.w / 2);
        var y2 = pTo.y;
        if (!edge.isPrimary) {
          var dy = pFrom.y - pTo.y;
          y2 += (dy > 0 ? 7 : (dy < 0 ? -7 : 7));
        }
        var bend = Math.max(46, Math.abs(x2 - x1) * 0.52);
        var cx1 = x1 + (goingLeft ? -bend : bend);
        var cx2 = x2 + (goingLeft ? bend : -bend);
        return 'M ' + x1 + ' ' + y1 + ' C ' + cx1 + ' ' + y1 + ', ' + cx2 + ' ' + y2 + ', ' + x2 + ' ' + y2;
      }

      if (Math.abs(pFrom.x - pTo.x) < 10) {
        var ax1 = pFrom.x + fromDim.w / 2;
        var ay1 = pFrom.y;
        var ax2 = pTo.x + toDim.w / 2;
        var ay2 = pTo.y;
        var span = Math.min(95, 34 + Math.abs(ay2 - ay1) * 0.22);
        return 'M ' + ax1 + ' ' + ay1 + ' C ' + (ax1 + span) + ' ' + ay1 + ', ' + (ax2 + span) + ' ' + ay2 + ', ' + ax2 + ' ' + ay2;
      }

      var forward = pTo.x > pFrom.x;
      var tx1 = pFrom.x + (forward ? fromDim.w / 2 : -fromDim.w / 2);
      var ty1 = pFrom.y;
      var tx2 = pTo.x + (forward ? -toDim.w / 2 : toDim.w / 2);
      var ty2 = pTo.y;
      var tdx = Math.max(55, Math.abs(tx2 - tx1) * 0.48);
      return 'M ' + tx1 + ' ' + ty1 + ' C ' + (tx1 + (forward ? tdx : -tdx)) + ' ' + ty1 + ', ' + (tx2 + (forward ? -tdx : tdx)) + ' ' + ty2 + ', ' + tx2 + ' ' + ty2;
    }

    // Initial model build
    rebuildModel();

    function buildYearButtonsHtml() {
      var h = '<button type="button" class="pmz-pill-btn' + (state.maxYear === null ? ' active' : '') + '" data-locevo-year="all">Усі роки</button>';
      model.years.forEach(function (y) {
        h += '<button type="button" class="pmz-pill-btn' + (state.maxYear === y ? ' active' : '') + '" data-locevo-year="' + y + '">До ' + y + '</button>';
      });
      return h;
    }

    function buildCategoryPillsHtml() {
      var counts = { all: model.nodes.length, state: 0, region: 0, settlement: 0, structure: 0 };
      model.nodes.forEach(function (n) {
        if (counts[n.typeInfo.category] !== undefined) counts[n.typeInfo.category]++;
      });
      var order = ['all', 'state', 'region', 'settlement', 'structure'];
      var h = '';
      order.forEach(function (cat) {
        if (cat !== 'all' && counts[cat] === 0) return;
        h += '<button type="button" class="pmz-evo-legend-chip' + (state.categoryFilter === cat ? ' is-active-cat' : '') + '" data-locevo-cat="' + cat + '" style="--chip-color:' + (cat === 'state' ? '#d6bf2e' : cat === 'region' ? '#60a5fa' : cat === 'structure' ? '#fb923c' : '#4ade80') + '">';
        if (cat !== 'all') h += '<span class="pmz-evo-legend-dot"></span>';
        h += '<span>' + CATEGORY_LABELS[cat] + '</span>';
        h += '<span class="pmz-evo-legend-num">' + counts[cat] + '</span>';
        h += '</button>';
      });
      return h;
    }

    containerElem.innerHTML = [
      '<div class="pmz-evo-shell" id="pmz-locevo-shell">',
      '  <div class="pmz-evo-toolbar">',
      '    <div class="pmz-evo-toolbar-left">',
      '      <div class="pmz-mode-pills" role="group" aria-label="Режим дерева локацій">',
      '        <button type="button" class="pmz-pill-btn active" data-locevo-mode="hierarchy">Ієрархія</button>',
      '        <button type="button" class="pmz-pill-btn" data-locevo-mode="timeline">По роках</button>',
      '        <button type="button" class="pmz-pill-btn" data-locevo-mode="owners">За власниками</button>',
      '      </div>',
      '      <div class="pmz-evo-search-wrap">',
      '        <input type="search" id="locevo-search-input" class="player-filter-input pmz-evo-search" placeholder="Знайти локацію, тип або титул..." autocomplete="off">',
      '        <div class="pmz-evo-search-results" id="locevo-search-results" style="display:none;"></div>',
      '      </div>',
      '    </div>',
      '    <div class="pmz-evo-toolbar-right">',
      '      <button type="button" class="pmz-ctrl-btn" id="locevo-stats-btn" title="Статистика локацій і держав">Топ</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="locevo-zoom-in" title="Збільшити">+</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="locevo-zoom-out" title="Зменшити">−</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="locevo-fit-btn" title="Вмістити всю мапу">Вмістити</button>',
      '      <button type="button" class="pmz-ctrl-btn" id="locevo-fullscreen-btn" title="На весь екран">⛶</button>',
      '    </div>',
      '  </div>',
      '  <div class="pmz-evo-subbar">',
      '    <div class="pmz-evo-years-bar">',
      '      <button type="button" class="pmz-ctrl-btn pmz-evo-play-btn" id="locevo-play-btn" title="Програти історію забудови по роках">' + ICON_PLAY_SVG + 'Таймлапс</button>',
      '      <div class="pmz-mode-pills" id="locevo-years-pills" role="group" aria-label="Фільтр за роком">' + buildYearButtonsHtml() + '</div>',
      '    </div>',
      '    <div class="pmz-evo-legend" id="locevo-cat-legend">' + buildCategoryPillsHtml() + '</div>',
      '  </div>',
      '  <div class="pmz-evo-tl-switches">',
      '    <label class="pmz-mc-switch-label is-compact" for="locevo-mapzones-switch" title="Показати також зони з мапи, для яких ще немає окремої статті в Obsidian">',
      '      <span class="pmz-mc-switch-text">Зони з мапи без статей</span>',
      '      <input type="checkbox" id="locevo-mapzones-switch" class="pmz-mc-switch-input" role="switch" aria-checked="false">',
      '      <span class="pmz-mc-switch-track" aria-hidden="true">',
      '        <span class="pmz-mc-switch-icon-on"></span>',
      '        <span class="pmz-mc-switch-icon-off"><svg width="8" height="8" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1b1c1d" d="M1 0h5v1H1zM1 6h5v1H1zM0 1h1v5H0zM6 1h1v5H6z"/></svg></span>',
      '        <span class="pmz-mc-switch-thumb"></span>',
      '      </span>',
      '    </label>',
      '    <span class="pmz-evo-tl-switches-title" style="margin-left:auto;">Камера в таймлапсі:</span>',
      '    <label class="pmz-mc-switch-label is-compact" for="locevo-tl-follow-switch" title="Плавно переміщати камеру за кожною новою локацією">',
      '      <span class="pmz-mc-switch-text">Слідкувати</span>',
      '      <input type="checkbox" id="locevo-tl-follow-switch" class="pmz-mc-switch-input" role="switch" aria-checked="false">',
      '      <span class="pmz-mc-switch-track" aria-hidden="true">',
      '        <span class="pmz-mc-switch-icon-on"></span>',
      '        <span class="pmz-mc-switch-icon-off"><svg width="8" height="8" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1b1c1d" d="M1 0h5v1H1zM1 6h5v1H1zM0 1h1v5H0zM6 1h1v5H6z"/></svg></span>',
      '        <span class="pmz-mc-switch-thumb"></span>',
      '      </span>',
      '    </label>',
      '    <label class="pmz-mc-switch-label is-compact" for="locevo-tl-autofit-switch" title="Автоматично виконувати «Вмістити» під час таймлапсу">',
      '      <span class="pmz-mc-switch-text">Автовмістити</span>',
      '      <input type="checkbox" id="locevo-tl-autofit-switch" class="pmz-mc-switch-input" role="switch" aria-checked="false">',
      '      <span class="pmz-mc-switch-track" aria-hidden="true">',
      '        <span class="pmz-mc-switch-icon-on"></span>',
      '        <span class="pmz-mc-switch-icon-off"><svg width="8" height="8" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1b1c1d" d="M1 0h5v1H1zM1 6h5v1H1zM0 1h1v5H0zM6 1h1v5H6z"/></svg></span>',
      '        <span class="pmz-mc-switch-thumb"></span>',
      '      </span>',
      '    </label>',
      '  </div>',
      '  <div class="pmz-evo-viewport" id="pmz-locevo-viewport">',
      '    <div class="pmz-evo-world" id="pmz-locevo-world">',
      '      <div class="pmz-evo-columns" id="pmz-locevo-columns"></div>',
      '      <svg class="pmz-evo-svg" id="pmz-locevo-svg" xmlns="http://www.w3.org/2000/svg"></svg>',
      '      <div class="pmz-evo-nodes" id="pmz-locevo-nodes"></div>',
      '    </div>',
      '    <div class="pmz-evo-tl-hud" id="pmz-locevo-tl-hud" style="display:none;"></div>',
      '    <div class="pmz-evo-hint">' + ((global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ? 'Проводьте пальцем • 2 пальці — зум • Тап — деталі' : 'Перетягуйте мапу • Колесико — зум • Клік — гілка • 2× клік — стаття') + '</div>',
      '    <div class="pmz-evo-drawer" id="pmz-locevo-drawer" style="display:none;"></div>',
      '    <div class="pmz-evo-stats-pop" id="pmz-locevo-stats-pop" style="display:none;"></div>',
      '  </div>',
      '</div>'
    ].join('\n');

    var shellEl = document.getElementById('pmz-locevo-shell');
    var viewportEl = document.getElementById('pmz-locevo-viewport');
    var worldEl = document.getElementById('pmz-locevo-world');
    var colsEl = document.getElementById('pmz-locevo-columns');
    var svgEl = document.getElementById('pmz-locevo-svg');
    var nodesEl = document.getElementById('pmz-locevo-nodes');
    var drawerEl = document.getElementById('pmz-locevo-drawer');
    var statsPopEl = document.getElementById('pmz-locevo-stats-pop');
    var tlHudEl = document.getElementById('pmz-locevo-tl-hud');
    var searchInput = document.getElementById('locevo-search-input');
    var searchResults = document.getElementById('locevo-search-results');
    var playBtn = document.getElementById('locevo-play-btn');
    var mapZonesSwitch = document.getElementById('locevo-mapzones-switch');
    var followSwitch = document.getElementById('locevo-tl-follow-switch');
    var autofitSwitch = document.getElementById('locevo-tl-autofit-switch');
    var yearsPillsWrap = document.getElementById('locevo-years-pills');
    var catLegendWrap = document.getElementById('locevo-cat-legend');

    function renderPlayerHeadCanvas(canvas, playerNameOrArticle) {
      if (!canvas || !global.PMZSkinRenderer || !getPlayerSkinInfo) return;
      var pArt = (typeof playerNameOrArticle === 'string')
        ? (findPlayerArticle ? findPlayerArticle(playerNameOrArticle) : null)
        : playerNameOrArticle;
      if (!pArt) return;
      var info = getPlayerSkinInfo(pArt);
      global.PMZSkinRenderer.loadSkin(info.sources, function (skinData) {
        global.PMZSkinRenderer.renderHead2D(canvas, skinData.canvas, { overlay: true });
      });
    }

    function applyTransform() {
      worldEl.style.transform = 'translate(' + Math.round(state.tx) + 'px, ' + Math.round(state.ty) + 'px) scale(' + state.scale.toFixed(4) + ')';
    }

    var suppressClickUntil = 0;

    function buildDomNodes() {
      nodesEl.innerHTML = '';
      nodeElements = {};

      // Root node
      var rootEl = document.createElement('div');
      rootEl.className = 'pmz-evo-node pmz-evo-root';
      rootEl.setAttribute('data-node-id', '__PMZ_LOC_ROOT__');
      rootEl.innerHTML =
        '<img src="images/logo.png" alt="PMZ Craft" class="pmz-evo-root-logo" />' +
        '<div class="pmz-evo-root-text">' +
        '  <div class="pmz-evo-root-title">PMZ CRAFT</div>' +
        '  <div class="pmz-evo-root-sub">' + escapeHtml(formatLocationsCountUk(model.nodes.length)) + (model.years.length ? (' • ' + model.years[0] + '–' + model.years[model.years.length - 1]) : '') + '</div>' +
        '</div>';
      rootEl.addEventListener('click', function (e) {
        e.stopPropagation();
        selectNode(null);
      });
      nodesEl.appendChild(rootEl);
      nodeElements['__PMZ_LOC_ROOT__'] = rootEl;

      // Location nodes
      model.nodes.forEach(function (n) {
        var el = document.createElement('div');
        var isState = (n.typeInfo.category === 'state' || n.childrenIds.length > 0);
        var isMultiOwner = (state.mode === 'owners' && locOwnerIdsMap[n.id] && locOwnerIdsMap[n.id].length > 1);
        el.className = 'pmz-evo-node pmz-loc-evo-node' + (isState ? ' is-state-node' : '') + (!n.hasArticle ? ' is-map-only' : '') + (isMultiOwner ? ' is-multi-parent' : '');
        el.setAttribute('data-node-id', n.id);
        el.setAttribute('tabindex', '0');
        el.setAttribute('title', n.title + ' (' + n.typeInfo.label + ')' + (n.hasArticle ? ' — клік для гілки, 2× клік — стаття' : ' — зона з мапи'));
        el.style.setProperty('--node-accent', n.color.stroke);
        el.style.setProperty('--node-bg', n.color.bg);
        el.style.setProperty('--node-glow', n.color.glow);

        var iconHtml = '';
        if (n.banner) {
          iconHtml = '<img src="' + escapeHtml(n.banner) + '" class="pmz-loc-evo-banner-img" alt="" onerror="this.style.display=\'none\';" />';
        } else if (n.logo) {
          iconHtml = '<img src="' + escapeHtml(n.logo) + '" class="pmz-loc-evo-logo-img" alt="" onerror="this.style.display=\'none\';" />';
        } else {
          iconHtml = '<img src="' + escapeHtml(n.typeInfo.iconUrl) + '" class="pmz-loc-evo-type-icon" alt="" onerror="this.style.display=\'none\';" />';
        }

        var badges = '<span class="pmz-loc-evo-type-pill">' + escapeHtml(n.typeInfo.shortLabel) + '</span>';
        if (n.builtYear !== null) {
          badges += '<span class="pmz-evo-node-year">' + n.builtYear + '</span>';
        }
        if (n.childrenIds.length > 0) {
          badges += '<span class="pmz-evo-node-invites" title="Підпорядкованих територій: ' + n.childrenIds.length + '">+' + n.childrenIds.length + '</span>';
        }

        var titleLineHtml = '';
        if (n.titles.length > 0) {
          var t0 = n.titles[0];
          var tLabel = (t0.title ? (t0.title + (t0.holderLabel ? ': ' : '')) : '') + (t0.holderLabel || '');
          titleLineHtml = '<div class="pmz-loc-evo-title-row">';
          if (t0.holderTarget) {
            titleLineHtml += '<canvas width="24" height="24" class="pmz-loc-evo-mini-head" data-holder="' + escapeHtml(t0.holderTarget) + '"></canvas>';
          }
          titleLineHtml += '<span>' + escapeHtml(tLabel) + '</span></div>';
        }

        el.innerHTML =
          '<div class="pmz-loc-evo-icon-box">' + iconHtml + '</div>' +
          '<div class="pmz-evo-node-info">' +
          '  <div class="pmz-evo-node-name">' + escapeHtml(n.title) + '</div>' +
          '  <div class="pmz-evo-node-meta">' + badges + '</div>' +
          titleLineHtml +
          '</div>';

        nodesEl.appendChild(el);
        nodeElements[n.id] = el;

        var miniHead = el.querySelector('.pmz-loc-evo-mini-head');
        if (miniHead) {
          renderPlayerHeadCanvas(miniHead, miniHead.getAttribute('data-holder'));
        }

        el.addEventListener('mouseenter', function () {
          if (!state.selectedId) {
            state.hoveredId = n.id;
            updateHighlight();
          }
        });
        el.addEventListener('mouseleave', function () {
          if (state.hoveredId === n.id) {
            state.hoveredId = null;
            updateHighlight();
          }
        });
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          if (Date.now() < suppressClickUntil) return;
          selectNode(state.selectedId === n.id ? null : n.id);
        });
        el.addEventListener('dblclick', function (e) {
          e.stopPropagation();
          if (n.hasArticle) {
            global.location.href = 'empty.html?page=' + encodeURIComponent(n.title);
          } else if (n.mapId) {
            global.location.href = 'map/index.html?focus=' + encodeURIComponent(n.mapId);
          }
        });
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') selectNode(n.id);
        });
      });

      // Virtual owner nodes (only rendered in "owners" mode)
      Object.keys(ownerVirtualNodes).forEach(function (oid) {
        var ov = ownerVirtualNodes[oid];
        var oel = document.createElement('div');
        oel.className = 'pmz-evo-node is-founder pmz-loc-evo-owner-node';
        oel.setAttribute('data-node-id', ov.id);
        oel.setAttribute('tabindex', '0');
        var ownerTip = ov.title + ' — ' + formatLocationsCountUk(ov.childIds.length);
        if (ov.sharedChildIds && ov.sharedChildIds.length > 0) {
          ownerTip += ' (з них спільних: ' + ov.sharedChildIds.length + ')';
        }
        oel.setAttribute('title', ownerTip);
        oel.style.setProperty('--node-accent', ov.color.stroke);
        oel.style.setProperty('--node-bg', ov.color.bg);
        oel.style.setProperty('--node-glow', ov.color.glow);
        oel.innerHTML =
          '<div class="pmz-evo-head-box"><canvas width="48" height="48" class="pmz-evo-head-canvas"></canvas></div>' +
          '<div class="pmz-evo-node-info">' +
          '  <div class="pmz-evo-node-name">' + escapeHtml(ov.title) + '</div>' +
          '  <div class="pmz-evo-node-meta"><span class="pmz-evo-node-invites">+' + ov.childIds.length + '</span></div>' +
          '</div>';
        nodesEl.appendChild(oel);
        nodeElements[ov.id] = oel;

        if (ov.playerArticle) {
          renderPlayerHeadCanvas(oel.querySelector('canvas'), ov.playerArticle);
        }

        oel.addEventListener('mouseenter', function () {
          if (!state.selectedId) {
            state.hoveredId = ov.id;
            updateHighlight();
          }
        });
        oel.addEventListener('mouseleave', function () {
          if (state.hoveredId === ov.id) {
            state.hoveredId = null;
            updateHighlight();
          }
        });
        oel.addEventListener('click', function (e) {
          e.stopPropagation();
          if (Date.now() < suppressClickUntil) return;
          selectNode(state.selectedId === ov.id ? null : ov.id);
        });
        oel.addEventListener('dblclick', function (e) {
          e.stopPropagation();
          if (ov.playerArticle) {
            global.location.href = 'empty.html?page=' + encodeURIComponent(ov.playerArticle.title);
          }
        });
        oel.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') selectNode(ov.id);
        });
      });
    }

    function computeLineage(focusId) {
      if (!focusId || !currentLayout) return null;
      var relNodes = {};
      var relEdges = {};
      relNodes[focusId] = true;

      // Walk edges upward (ancestors) and downward (descendants) in current layout graph
      var incoming = {};
      var outgoing = {};
      currentLayout.edges.forEach(function (e) {
        if (!incoming[e.to]) incoming[e.to] = [];
        incoming[e.to].push(e.from);
        if (!outgoing[e.from]) outgoing[e.from] = [];
        outgoing[e.from].push(e.to);
      });

      var up = [focusId];
      while (up.length) {
        var cur = up.shift();
        (incoming[cur] || []).forEach(function (pid) {
          relEdges[pid + '->' + cur] = true;
          if (!relNodes[pid]) {
            relNodes[pid] = true;
            up.push(pid);
          }
        });
      }
      var dn = [focusId];
      while (dn.length) {
        var curD = dn.shift();
        (outgoing[curD] || []).forEach(function (cid) {
          relEdges[curD + '->' + cid] = true;
          if (!relNodes[cid]) {
            relNodes[cid] = true;
            dn.push(cid);
          }
        });
      }
      return { nodes: relNodes, edges: relEdges };
    }

    function updateHighlight() {
      var activeId = state.selectedId || state.hoveredId;
      var lineage = activeId ? computeLineage(activeId) : null;
      var inTimelapse = !!state.timelapseRevealed;

      Object.keys(nodeElements).forEach(function (id) {
        var el = nodeElements[id];
        var inLayout = !!(currentLayout && currentLayout.positions[id]);
        var allowedRoot = (id !== '__PMZ_LOC_ROOT__' || (currentLayout && currentLayout.showRoot));
        if (!inLayout || !allowedRoot) {
          el.style.display = 'none';
          return;
        }
        var vis = isNodeAllowedByFilters(id);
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

      edgeElements.forEach(function (item) {
        var allowedRoot = !(item.edge.isRootEdge && currentLayout && !currentLayout.showRoot);
        if (!allowedRoot) {
          item.path.style.display = 'none';
          return;
        }
        var showEdge = isNodeAllowedByFilters(item.edge.from) && isNodeAllowedByFilters(item.edge.to);
        if (inTimelapse) {
          item.path.style.display = '';
          item.path.classList.toggle('is-tl-hidden', !showEdge);
        } else {
          item.path.classList.remove('is-tl-hidden', 'is-tl-drawing');
          item.path.style.strokeDashoffset = '';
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

      colsEl.querySelectorAll('.pmz-evo-col-band').forEach(function (band) {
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
      if (!nodeId) {
        drawerEl.style.display = 'none';
        return;
      }

      // Owner virtual node drawer
      if (nodeId.indexOf('owner:') === 0 && ownerVirtualNodes[nodeId]) {
        var ov = ownerVirtualNodes[nodeId];
        var chHtml = ov.childIds.map(function (cid) {
          var cn = model.byKey[cid];
          var isShared = (locOwnerIdsMap[cid] && locOwnerIdsMap[cid].length > 1) ||
            (ov.sharedChildIds && ov.sharedChildIds.indexOf(cid) !== -1);
          var metaParts = [];
          if (cn) metaParts.push(cn.typeInfo.shortLabel);
          if (isShared) metaParts.push('спільна');
          return '<button type="button" class="pmz-evo-jump-chip" data-jump-id="' + escapeHtml(cid) + '">' +
            escapeHtml(cn ? cn.title : cid) + (metaParts.length ? (' <small>(' + escapeHtml(metaParts.join(' • ')) + ')</small>') : '') +
            '</button>';
        }).join('');

        drawerEl.innerHTML = [
          '<div class="pmz-evo-drawer-head" style="border-left: 4px solid ' + ov.color.stroke + ';">',
          '  <div class="pmz-evo-drawer-head-left">',
          '    <canvas id="locevo-drawer-owner-head" width="48" height="48" class="pmz-evo-drawer-canvas"></canvas>',
          '    <div>',
          '      <div class="pmz-evo-drawer-name">' + escapeHtml(ov.title) + '</div>',
          '      <div class="pmz-evo-drawer-sub">Власник • ' + escapeHtml(formatLocationsCountUk(ov.childIds.length)) + '</div>',
          '    </div>',
          '  </div>',
          '  <button type="button" class="pmz-evo-drawer-close" id="locevo-drawer-close" aria-label="Закрити">&times;</button>',
          '</div>',
          '<div class="pmz-evo-drawer-body">',
          '  <div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Володіння (' + ov.childIds.length + '):</span><div class="pmz-evo-jump-list">' + chHtml + '</div></div>',
          (ov.playerArticle ? ('  <a class="pmz-action-btn" style="width:100%; justify-content:center; box-sizing:border-box;" href="empty.html?page=' + encodeURIComponent(ov.playerArticle.title) + '">Профіль гравця →</a>') : ''),
          '</div>'
        ].join('');
        drawerEl.style.display = '';
        if (ov.playerArticle) {
          renderPlayerHeadCanvas(document.getElementById('locevo-drawer-owner-head'), ov.playerArticle);
        }
        wireDrawerEvents();
        return;
      }

      var n = model.byKey[nodeId];
      if (!n) {
        drawerEl.style.display = 'none';
        return;
      }

      var thumbHtml = '';
      if (n.banner) {
        thumbHtml = '<img src="' + escapeHtml(n.banner) + '" class="pmz-loc-evo-drawer-banner" alt="" />';
      } else if (n.logo) {
        thumbHtml = '<img src="' + escapeHtml(n.logo) + '" class="pmz-loc-evo-drawer-logo" alt="" />';
      } else {
        thumbHtml = '<img src="' + escapeHtml(n.typeInfo.iconUrl) + '" class="pmz-loc-evo-drawer-icon" alt="" />';
      }

      var subLine = n.typeInfo.label + (n.builtRaw ? (' • ' + n.builtRaw) : '');
      var rowsHtml = '';

      if (n.altName) {
        rowsHtml += '<div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Інша назва:</span><div style="font-size:12.5px; color:#d8dee6;">' + escapeHtml(n.altName) + '</div></div>';
      }
      if (n.oldName) {
        rowsHtml += '<div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Раніше:</span><div style="font-size:12.5px; color:#b7bec7;">' + escapeHtml(n.oldName) + '</div></div>';
      }

      if (n.titles.length > 0) {
        var tHtml = n.titles.map(function (t, ti) {
          var pArt = (t.holderTarget && findPlayerArticle) ? findPlayerArticle(t.holderTarget) : null;
          var holderPart = '';
          if (pArt) {
            holderPart = '<a class="pmz-resident-chip" href="empty.html?page=' + encodeURIComponent(pArt.title) + '">' +
              '<canvas class="pmz-resident-head-canvas" width="28" height="28" data-drawer-head="' + escapeHtml(pArt.title) + '"></canvas>' +
              '<span>' + escapeHtml(pArt.title) + '</span></a>';
          } else if (t.holderLabel) {
            holderPart = '<span>' + escapeHtml(t.holderLabel) + '</span>';
          }
          var plateHtml = t.title
            ? ((window.PMZLocationMap && window.PMZLocationMap.buildTitlePlateHtml)
                ? window.PMZLocationMap.buildTitlePlateHtml(t.title, t.color || n.fillColor, 'pmz-title-plate--sm')
                : ('<span class="pmz-title-plate pmz-title-plate--sm">' + escapeHtml(t.title) + '</span>'))
            : '';
          return '<div class="pmz-loc-evo-drawer-title-item">' +
            plateHtml +
            holderPart +
            '</div>';
        }).join('');
        rowsHtml += '<div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Титул та правитель:</span><div class="pmz-loc-evo-drawer-titles">' + tHtml + '</div></div>';
      }

      if (n.owners.length > 0) {
        var ownHtml = n.owners.map(function (o) {
          var pArt = findPlayerArticle ? findPlayerArticle(o.target) : null;
          if (pArt) {
            return '<a class="pmz-resident-chip" href="empty.html?page=' + encodeURIComponent(pArt.title) + '">' +
              '<canvas class="pmz-resident-head-canvas" width="28" height="28" data-drawer-head="' + escapeHtml(pArt.title) + '"></canvas>' +
              '<span>' + escapeHtml(pArt.title) + '</span></a>';
          }
          return '<span class="pmz-resident-chip"><span>' + escapeHtml(o.label) + '</span></span>';
        }).join('');
        rowsHtml += '<div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Кому належить:</span><div class="pmz-residents-list">' + ownHtml + '</div></div>';
      }

      if (n.parentId && model.byKey[n.parentId]) {
        var pn = model.byKey[n.parentId];
        rowsHtml += '<div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Входить до складу:</span><div><button type="button" class="pmz-evo-jump-chip" data-jump-id="' + escapeHtml(pn.id) + '">' + escapeHtml(pn.title) + '</button></div></div>';
      }

      if (n.childrenIds.length > 0) {
        var chList = n.childrenIds.map(function (cid) {
          var cn = model.byKey[cid];
          return '<button type="button" class="pmz-evo-jump-chip" data-jump-id="' + escapeHtml(cid) + '">' +
            escapeHtml(cn ? cn.title : cid) + (cn ? (' <small>(' + escapeHtml(cn.typeInfo.shortLabel) + ')</small>') : '') +
            '</button>';
        }).join('');
        rowsHtml += '<div class="pmz-evo-drawer-row"><span class="pmz-evo-drawer-label">Території у складі (' + n.childrenIds.length + '):</span><div class="pmz-evo-jump-list">' + chList + '</div></div>';
      }

      var statsHtml = '<div class="pmz-evo-drawer-stats">';
      if (n.mcCoords) {
        statsHtml += '<div class="pmz-evo-mini-stat"><span>Координати</span><strong style="font-size:12px;">' + n.mcCoords.x + ', ' + n.mcCoords.z + '</strong></div>';
      }
      if (n.areaChunks > 0) {
        statsHtml += '<div class="pmz-evo-mini-stat"><span>Площа</span><strong style="font-size:12px;">~' + n.areaChunks + ' чанк.</strong></div>';
      } else {
        statsHtml += '<div class="pmz-evo-mini-stat"><span>Мешканців</span><strong>' + n.residents.length + '</strong></div>';
      }
      statsHtml += '</div>';

      var actionsHtml = '<div class="pmz-loc-evo-drawer-actions">';
      if (n.hasArticle) {
        actionsHtml += '<a class="pmz-action-btn" style="flex:1; justify-content:center; box-sizing:border-box;" href="empty.html?page=' + encodeURIComponent(n.title) + '">Стаття →</a>';
      }
      if (n.mapId || n.mcCoords) {
        var mapUrl = n.mapId
          ? ('map/index.html?focus=' + encodeURIComponent(n.mapId))
          : ('map/index.html?x=' + encodeURIComponent(n.mcCoords.x) + '&z=' + encodeURIComponent(n.mcCoords.z));
        actionsHtml += '<a class="pmz-action-btn secondary" style="flex:1; justify-content:center; box-sizing:border-box;" href="' + escapeHtml(mapUrl) + '">На мапі ↗</a>';
      }
      actionsHtml += '</div>';

      drawerEl.innerHTML = [
        '<div class="pmz-evo-drawer-head" style="border-left: 4px solid ' + n.color.stroke + ';">',
        '  <div class="pmz-evo-drawer-head-left">',
        '    <div class="pmz-loc-evo-drawer-thumb">' + thumbHtml + '</div>',
        '    <div>',
        '      <div class="pmz-evo-drawer-name">' + escapeHtml(n.title) + '</div>',
        '      <div class="pmz-evo-drawer-sub">' + escapeHtml(subLine) + '</div>',
        '    </div>',
        '  </div>',
        '  <button type="button" class="pmz-evo-drawer-close" id="locevo-drawer-close" aria-label="Закрити">&times;</button>',
        '</div>',
        '<div class="pmz-evo-drawer-body">',
        rowsHtml,
        statsHtml,
        actionsHtml,
        '</div>'
      ].join('');
      drawerEl.style.display = '';

      drawerEl.querySelectorAll('canvas[data-drawer-head]').forEach(function (c) {
        renderPlayerHeadCanvas(c, c.getAttribute('data-drawer-head'));
      });
      wireDrawerEvents();
    }

    function wireDrawerEvents() {
      var closeBtn = document.getElementById('locevo-drawer-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () { selectNode(null); });
      }
      drawerEl.querySelectorAll('[data-jump-id]').forEach(function (btn) {
        btn.addEventListener('click', function () {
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
      state.scale = Math.max(state.scale, isNarrow ? 0.82 : 0.9);
      state.tx = vw / 2 - pos.x * state.scale;
      state.ty = (isNarrow ? vh * 0.33 : vh / 2) - pos.y * state.scale;
      if (smooth) {
        worldEl.classList.add('is-animating');
        applyTransform();
        setTimeout(function () { worldEl.classList.remove('is-animating'); }, 320);
      } else {
        applyTransform();
      }
    }

    function fitToScreen(smooth) {
      if (!currentLayout) return;
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      Object.keys(currentLayout.positions).forEach(function (id) {
        if (!isNodeAllowedByFilters(id)) return;
        if (id === '__PMZ_LOC_ROOT__' && !currentLayout.showRoot) return;
        var p = currentLayout.positions[id];
        var dim = getNodeDimensions(id);
        if (p.x - dim.w / 2 < minX) minX = p.x - dim.w / 2;
        if (p.x + dim.w / 2 > maxX) maxX = p.x + dim.w / 2;
        if (p.y - dim.h / 2 < minY) minY = p.y - dim.h / 2;
        if (p.y + dim.h / 2 > maxY) maxY = p.y + dim.h / 2;
      });
      if (!isFinite(minX)) return;

      var pad = 64;
      var contentW = (maxX - minX) + pad * 2;
      var contentH = (maxY - minY) + pad * 2;
      var vw = viewportEl.clientWidth || 960;
      var vh = viewportEl.clientHeight || 620;
      var s = Math.min(vw / contentW, vh / contentH, 1.05);
      state.scale = Math.max(0.14, s);
      state.tx = vw / 2 - ((minX + maxX) / 2) * state.scale;
      state.ty = vh / 2 - ((minY + maxY) / 2) * state.scale;
      if (smooth) {
        worldEl.classList.add('is-animating');
        applyTransform();
        setTimeout(function () { worldEl.classList.remove('is-animating'); }, 300);
      } else {
        applyTransform();
      }
    }

    function renderLayout(shouldFit) {
      if (state.mode === 'timeline') {
        currentLayout = layoutTimeline();
      } else if (state.mode === 'owners') {
        currentLayout = layoutOwners();
      } else {
        currentLayout = layoutHierarchy();
      }

      buildDomNodes();
      var posMap = currentLayout.positions;

      colsEl.innerHTML = '';
      if (currentLayout.columns && currentLayout.columns.length > 0) {
        currentLayout.columns.forEach(function (col) {
          var div = document.createElement('div');
          div.className = 'pmz-evo-col-band';
          div.setAttribute('data-col-year', col.key);
          div.style.left = (col.x - 128) + 'px';
          div.style.top = col.topY + 'px';
          div.style.width = '256px';
          div.style.height = col.height + 'px';
          div.innerHTML = '<div class="pmz-evo-col-header"><span>' + escapeHtml(col.label) + '</span><small>' + col.count + '</small></div>';
          colsEl.appendChild(div);
        });
      }

      Object.keys(nodeElements).forEach(function (id) {
        var el = nodeElements[id];
        var p = posMap[id];
        if (!p) {
          el.style.display = 'none';
          return;
        }
        var dim = getNodeDimensions(id);
        el.style.left = (p.x - dim.w / 2) + 'px';
        el.style.top = (p.y - dim.h / 2) + 'px';
        el.style.width = dim.w + 'px';
        el.style.height = dim.h + 'px';
      });

      var minX = -1400, maxX = 1400, minY = -1000, maxY = 1000;
      Object.keys(posMap).forEach(function (id) {
        var p = posMap[id];
        if (p.x - 320 < minX) minX = p.x - 320;
        if (p.x + 320 > maxX) maxX = p.x + 320;
        if (p.y - 320 < minY) minY = p.y - 320;
        if (p.y + 320 > maxY) maxY = p.y + 320;
      });
      var svgW = maxX - minX;
      var svgH = maxY - minY;
      svgEl.setAttribute('viewBox', minX + ' ' + minY + ' ' + svgW + ' ' + svgH);
      svgEl.style.left = minX + 'px';
      svgEl.style.top = minY + 'px';
      svgEl.style.width = svgW + 'px';
      svgEl.style.height = svgH + 'px';

      var svgNS = 'http://www.w3.org/2000/svg';
      while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
      var defs = document.createElementNS(svgNS, 'defs');
      var markerMap = {};
      var markerIdx = 0;

      function getMarkerId(color) {
        if (markerMap[color]) return markerMap[color];
        var mid = 'pmz-loc-arrow-' + (markerIdx++);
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
      currentLayout.edges.forEach(function (edge) {
        var pFrom = posMap[edge.from];
        var pTo = posMap[edge.to];
        if (!pFrom || !pTo) return;
        var d = buildEdgePath(edge, pFrom, pTo, state.mode);
        if (!d) return;
        var path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', d);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', edge.color);
        path.setAttribute('stroke-width', edge.isRootEdge ? '2.4' : (edge.isPrimary ? '2.1' : '1.9'));
        if (!edge.isPrimary) {
          path.setAttribute('stroke-dasharray', '6 4');
        }
        path.setAttribute('marker-end', 'url(#' + getMarkerId(edge.color) + ')');
        path.setAttribute('class', edge.isPrimary ? 'pmz-evo-edge' : 'pmz-evo-edge is-secondary');
        svgEl.appendChild(path);
        edgeElements.push({ edge: edge, path: path });
      });

      updateHighlight();
      if (shouldFit) fitToScreen(false);
    }

    // --- Pan & Multi-Touch Pinch-to-Zoom ---
    var activePointers = {};
    var isPanning = false;
    var hasDragged = false;
    var panStartX = 0, panStartY = 0;
    var origTx = 0, origTy = 0;
    var pinchState = null;

    function getPointerList() {
      return Object.keys(activePointers).map(function (k) { return activePointers[k]; });
    }

    function beginPinch(p1, p2) {
      var rect = viewportEl.getBoundingClientRect();
      pinchState = {
        startDist: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1,
        startScale: state.scale,
        startMidX: ((p1.x + p2.x) / 2) - rect.left,
        startMidY: ((p1.y + p2.y) / 2) - rect.top,
        origTx: state.tx,
        origTy: state.ty
      };
      isPanning = false;
      hasDragged = true;
    }

    viewportEl.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.pmz-evo-drawer, .pmz-evo-stats-pop')) return;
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
      }
      if (!e.target.closest('.pmz-evo-node')) {
        try { viewportEl.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });

    viewportEl.addEventListener('pointermove', function (e) {
      if (!activePointers[e.pointerId]) return;
      activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var pts = getPointerList();
      if (pts.length >= 2 && pinchState) {
        var rect = viewportEl.getBoundingClientRect();
        var curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        var curMidX = ((pts[0].x + pts[1].x) / 2) - rect.left;
        var curMidY = ((pts[0].y + pts[1].y) / 2) - rect.top;
        var nextScale = Math.max(0.14, Math.min(2.2, pinchState.startScale * (curDist / pinchState.startDist)));
        var ratio = nextScale / pinchState.startScale;
        state.scale = nextScale;
        state.tx = curMidX - (pinchState.startMidX - pinchState.origTx) * ratio;
        state.ty = curMidY - (pinchState.startMidY - pinchState.origTy) * ratio;
        applyTransform();
        return;
      }
      if (!isPanning) return;
      var dx = e.clientX - panStartX;
      var dy = e.clientY - panStartY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        hasDragged = true;
        viewportEl.classList.add('is-panning');
      }
      if (hasDragged) {
        state.tx = origTx + dx;
        state.ty = origTy + dy;
        applyTransform();
      }
    });

    function onPointerEnd(e) {
      delete activePointers[e.pointerId];
      try { viewportEl.releasePointerCapture(e.pointerId); } catch (err) {}
      var pts = getPointerList();
      if (pts.length === 1 && pinchState) {
        pinchState = null;
        isPanning = true;
        panStartX = pts[0].x;
        panStartY = pts[0].y;
        origTx = state.tx;
        origTy = state.ty;
        suppressClickUntil = Date.now() + 180;
        return;
      }
      if (pts.length === 0) {
        if (hasDragged) suppressClickUntil = Date.now() + 150;
        isPanning = false;
        pinchState = null;
        viewportEl.classList.remove('is-panning');
      }
    }
    viewportEl.addEventListener('pointerup', onPointerEnd);
    viewportEl.addEventListener('pointercancel', onPointerEnd);

    viewportEl.addEventListener('click', function (e) {
      if (Date.now() < suppressClickUntil) return;
      if (e.target.closest('.pmz-evo-node, .pmz-evo-drawer, .pmz-evo-stats-pop')) return;
      if (state.selectedId) selectNode(null);
    });

    function zoomBy(factor, cx, cy) {
      var rect = viewportEl.getBoundingClientRect();
      var ox = (cx !== undefined) ? (cx - rect.left) : (rect.width / 2);
      var oy = (cy !== undefined) ? (cy - rect.top) : (rect.height / 2);
      var prev = state.scale;
      var next = Math.max(0.14, Math.min(2.2, prev * factor));
      var ratio = next / prev;
      state.tx = ox - (ox - state.tx) * ratio;
      state.ty = oy - (oy - state.ty) * ratio;
      state.scale = next;
      applyTransform();
    }

    viewportEl.addEventListener('wheel', function (e) {
      if (e.target.closest('.pmz-evo-drawer, .pmz-evo-stats-pop')) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.13 : 0.88, e.clientX, e.clientY);
    }, { passive: false });

    // --- Year Filter & Timelapse ---
    function highlightYearPill(yearVal) {
      shellEl.querySelectorAll('[data-locevo-year]').forEach(function (b) {
        var v = b.getAttribute('data-locevo-year');
        b.classList.toggle('active', (yearVal === null && v === 'all') || (yearVal !== null && v === String(yearVal)));
      });
    }

    function setMaxYear(yearVal) {
      state.maxYear = yearVal;
      highlightYearPill(yearVal);
      updateHighlight();
    }

    function stopTimelapse(resetAll) {
      if (state.playTimer) {
        clearTimeout(state.playTimer);
        state.playTimer = null;
      }
      state.playing = false;
      state.timelapseRevealed = null;
      state.timelapseYear = null;
      if (tlHudEl) tlHudEl.style.display = 'none';
      if (playBtn) {
        playBtn.innerHTML = ICON_PLAY_SVG + 'Таймлапс';
        playBtn.classList.remove('active');
      }
      if (resetAll) {
        setMaxYear(null);
      } else {
        updateHighlight();
      }
    }

    function startTimelapse() {
      var datedNodes = model.nodes.filter(function (n) { return n.builtYear !== null; });
      if (!datedNodes.length) return;
      stopTimelapse(false);
      state.playing = true;
      state.categoryFilter = 'all';
      refreshCategoryPillsUI();

      var byYear = {};
      model.years.forEach(function (y) { byYear[y] = []; });
      datedNodes.forEach(function (n) {
        if (byYear[n.builtYear]) byYear[n.builtYear].push(n);
      });
      var steps = [];
      model.years.forEach(function (y) {
        var arr = byYear[y] || [];
        arr.sort(function (a, b) {
          var aP = a.parentId ? 1 : 0;
          var bP = b.parentId ? 1 : 0;
          if (aP !== bP) return aP - bP;
          return a.title.localeCompare(b.title, 'uk');
        });
        arr.forEach(function (n, idx) {
          steps.push({ year: y, node: n, indexInYear: idx + 1, yearTotal: arr.length });
        });
      });

      state.timelapseRevealed = { '__PMZ_LOC_ROOT__': true };
      state.timelapseYear = steps[0].year;
      if (playBtn) {
        playBtn.innerHTML = ICON_STOP_SVG + 'Стоп';
        playBtn.classList.add('active');
      }
      highlightYearPill(steps[0].year);
      updateHighlight();

      var stepIdx = 0;
      function updateHud(yearVal, name, doneCount, totalCount) {
        if (!tlHudEl) return;
        var pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
        tlHudEl.innerHTML =
          '<div class="pmz-evo-tl-year">' + escapeHtml(yearVal) + '</div>' +
          '<div class="pmz-evo-tl-body">' +
          '  <div class="pmz-evo-tl-name">' + escapeHtml(name) + '</div>' +
          '  <div class="pmz-evo-tl-meta">' + doneCount + ' з ' + totalCount + ' локацій</div>' +
          '  <div class="pmz-evo-tl-bar"><div class="pmz-evo-tl-fill" style="width:' + pct + '%"></div></div>' +
          '</div>';
        tlHudEl.style.display = '';
      }

      function revealNext() {
        if (!state.playing) return;
        if (stepIdx >= steps.length) {
          if (state.tlCameraMode === 'follow' || state.tlCameraMode === 'autofit') fitToScreen(true);
          updateHud(model.years[0] + '–' + model.years[model.years.length - 1], 'Усі локації з датою на мапі!', steps.length, steps.length);
          state.playTimer = setTimeout(function () { stopTimelapse(true); }, 1400);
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
          setTimeout(function () { if (el) el.classList.remove('is-tl-entering'); }, 650);
        }
        updateHud(st.year, st.node.title + ' (' + st.node.typeInfo.shortLabel + ')', stepIdx + 1, steps.length);

        if (state.tlCameraMode === 'follow') focusOnNode(st.node.id, true);
        else if (state.tlCameraMode === 'autofit') fitToScreen(true);

        stepIdx++;
        var delay = (state.tlCameraMode === 'follow') ? 540 : 400;
        state.playTimer = setTimeout(revealNext, delay);
      }

      revealNext();
    }

    function wireYearButtons() {
      shellEl.querySelectorAll('[data-locevo-year]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          stopTimelapse(false);
          var val = btn.getAttribute('data-locevo-year');
          setMaxYear(val === 'all' ? null : parseInt(val, 10));
        });
      });
    }

    function refreshCategoryPillsUI() {
      catLegendWrap.innerHTML = buildCategoryPillsHtml();
      catLegendWrap.querySelectorAll('[data-locevo-cat]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var c = btn.getAttribute('data-locevo-cat');
          state.categoryFilter = (state.categoryFilter === c && c !== 'all') ? 'all' : c;
          refreshCategoryPillsUI();
          updateHighlight();
          fitToScreen(true);
        });
      });
    }

    // Mode buttons
    shellEl.querySelectorAll('[data-locevo-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = btn.getAttribute('data-locevo-mode');
        if (next === state.mode) return;
        stopTimelapse(false);
        state.mode = next;
        state.selectedId = null;
        drawerEl.style.display = 'none';
        shellEl.querySelectorAll('[data-locevo-mode]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        renderLayout(true);
      });
    });

    // Map-only zones switch
    if (mapZonesSwitch) {
      mapZonesSwitch.addEventListener('change', function () {
        stopTimelapse(false);
        state.includeMapOnly = !!this.checked;
        this.setAttribute('aria-checked', state.includeMapOnly ? 'true' : 'false');
        state.selectedId = null;
        drawerEl.style.display = 'none';
        rebuildModel();
        yearsPillsWrap.innerHTML = buildYearButtonsHtml();
        wireYearButtons();
        refreshCategoryPillsUI();
        renderLayout(true);
      });
    }

    // Timelapse camera switches
    function syncTlSwitches() {
      if (followSwitch) {
        followSwitch.checked = (state.tlCameraMode === 'follow');
        followSwitch.setAttribute('aria-checked', followSwitch.checked ? 'true' : 'false');
      }
      if (autofitSwitch) {
        autofitSwitch.checked = (state.tlCameraMode === 'autofit');
        autofitSwitch.setAttribute('aria-checked', autofitSwitch.checked ? 'true' : 'false');
      }
    }
    if (followSwitch) {
      followSwitch.addEventListener('change', function () {
        state.tlCameraMode = this.checked ? 'follow' : 'none';
        syncTlSwitches();
      });
    }
    if (autofitSwitch) {
      autofitSwitch.addEventListener('change', function () {
        state.tlCameraMode = this.checked ? 'autofit' : 'none';
        syncTlSwitches();
      });
    }

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        if (state.playing) stopTimelapse(true);
        else startTimelapse();
      });
    }

    // Zoom / Fit / Fullscreen / Stats
    document.getElementById('locevo-zoom-in').addEventListener('click', function () { zoomBy(1.22); });
    document.getElementById('locevo-zoom-out').addEventListener('click', function () { zoomBy(0.82); });
    document.getElementById('locevo-fit-btn').addEventListener('click', function () { fitToScreen(true); });

    var fsBtn = document.getElementById('locevo-fullscreen-btn');
    function setFullscreen(enable) {
      var isFs = !!enable;
      shellEl.classList.toggle('is-fullscreen', isFs);
      document.body.classList.toggle('pmz-evo-fullscreen-active', isFs);
      if (fsBtn) {
        fsBtn.textContent = isFs ? '✕ Вийти' : '⛶';
        fsBtn.title = isFs ? 'Вийти з повноекранного режиму (Esc)' : 'На весь екран';
      }
      setTimeout(function () { fitToScreen(true); }, 60);
    }
    if (fsBtn) {
      fsBtn.addEventListener('click', function () { setFullscreen(!shellEl.classList.contains('is-fullscreen')); });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && shellEl.classList.contains('is-fullscreen')) setFullscreen(false);
    });

    // Stats popup ("Топ")
    var statsBtn = document.getElementById('locevo-stats-btn');
    function renderStatsPop() {
      var topStates = model.nodes.filter(function (n) { return n.childrenIds.length > 0; }).sort(function (a, b) {
        return b.totalDescendants - a.totalDescendants;
      }).slice(0, 6);

      var topArea = model.nodes.filter(function (n) { return n.areaBlocks > 0; }).sort(function (a, b) {
        return b.areaBlocks - a.areaBlocks;
      }).slice(0, 6);

      var h = '<div class="pmz-evo-stats-head"><span>Статистика локацій</span><button type="button" id="locevo-stats-close" class="pmz-evo-drawer-close">&times;</button></div>';
      if (topStates.length > 0) {
        h += '<div class="pmz-evo-stats-sec"><strong>Держави та об\'єднання</strong>';
        topStates.forEach(function (s) {
          h += '<button type="button" class="pmz-evo-stat-item" data-stat-jump="' + escapeHtml(s.id) + '">' +
            '<span><span class="pmz-evo-legend-dot" style="background:' + s.color.stroke + '; margin-right:6px;"></span>' + escapeHtml(s.title) + '</span>' +
            '<b>+' + s.totalDescendants + ' терит.</b></button>';
        });
        h += '</div>';
      }
      if (topArea.length > 0) {
        h += '<div class="pmz-evo-stats-sec"><strong>Найбільші за площею</strong>';
        topArea.forEach(function (n, idx) {
          h += '<button type="button" class="pmz-evo-stat-item" data-stat-jump="' + escapeHtml(n.id) + '">' +
            '<span>' + (idx + 1) + '. ' + escapeHtml(n.title) + '</span>' +
            '<b>~' + n.areaChunks + ' чанк.</b></button>';
        });
        h += '</div>';
      }
      statsPopEl.innerHTML = h;

      var sc = document.getElementById('locevo-stats-close');
      if (sc) {
        sc.addEventListener('click', function () {
          state.showStats = false;
          statsPopEl.style.display = 'none';
          statsBtn.classList.remove('active');
        });
      }
      statsPopEl.querySelectorAll('[data-stat-jump]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-stat-jump');
          selectNode(id);
          focusOnNode(id, true);
        });
      });
    }

    if (statsBtn) {
      statsBtn.addEventListener('click', function () {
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
      searchInput.addEventListener('input', function () {
        var q = this.value.trim().toLowerCase();
        if (!q) {
          searchResults.style.display = 'none';
          return;
        }
        var matches = model.nodes.filter(function (n) {
          var hay = (
            n.title + ' ' + n.altName + ' ' + n.oldName + ' ' + n.typeInfo.label + ' ' +
            n.titles.map(function (t) { return t.title + ' ' + t.holderLabel; }).join(' ') + ' ' +
            n.owners.map(function (o) { return o.label; }).join(' ')
          ).toLowerCase();
          return hay.indexOf(q) !== -1;
        }).slice(0, 8);

        if (!matches.length) {
          searchResults.innerHTML = '<div class="pmz-evo-search-empty">Нічого не знайдено</div>';
        } else {
          searchResults.innerHTML = matches.map(function (m) {
            return '<button type="button" class="pmz-evo-search-item" data-search-id="' + escapeHtml(m.id) + '">' +
              '<span class="pmz-evo-legend-dot" style="background:' + m.color.stroke + '"></span>' +
              '<span>' + escapeHtml(m.title) + '</span>' +
              '<small>' + escapeHtml(m.typeInfo.shortLabel) + '</small>' +
              '</button>';
          }).join('');
        }
        searchResults.style.display = '';

        searchResults.querySelectorAll('[data-search-id]').forEach(function (itemBtn) {
          itemBtn.addEventListener('click', function () {
            var id = itemBtn.getAttribute('data-search-id');
            searchResults.style.display = 'none';
            searchInput.value = model.byKey[id] ? model.byKey[id].title : '';
            if (state.maxYear !== null) setMaxYear(null);
            if (state.categoryFilter !== 'all') {
              state.categoryFilter = 'all';
              refreshCategoryPillsUI();
            }
            selectNode(id);
            focusOnNode(id, true);
          });
        });
      });

      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          var first = searchResults.querySelector('[data-search-id]');
          if (first) first.click();
        } else if (e.key === 'Escape') {
          searchResults.style.display = 'none';
        }
      });

      document.addEventListener('click', function (e) {
        if (!e.target.closest('.pmz-evo-search-wrap')) {
          searchResults.style.display = 'none';
        }
      });
    }

    // Wire initial controls & render
    wireYearButtons();
    refreshCategoryPillsUI();
    renderLayout(true);

    if (initialFocus) {
      var focusNode = model.byKey[initialFocus];
      if (!focusNode) {
        // Try matching by mapId if passed
        focusNode = model.byZoneId[initialFocus] || null;
      }
      if (focusNode) {
        selectNode(focusNode.id);
        setTimeout(function () { focusOnNode(focusNode.id, false); }, 60);
      }
    }

    global.addEventListener('resize', function () {
      if (!state.selectedId) fitToScreen(false);
    });

    return {
      model: model,
      fitToScreen: fitToScreen,
      selectNode: selectNode
    };
  }

  global.PMZLocationTree = {
    createLocationEvolutionMap: createLocationEvolutionMap
  };
})(window);

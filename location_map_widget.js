/**
 * PMZ Craft Wiki - Lightweight Synced Location Mini-Map Widget (View-Only)
 * Reads live data directly from map/base_map_data.js (window.PMZ_BASE_MAP_DATA)
 * and map/tiles_manifest.js (window.PMZ_TILES_MANIFEST), lazy-loading only
 * the 1-4 visible 1024x1024 tiles for instant startup inside location infoboxes.
 */
(function (global) {
  'use strict';

  var DEFAULT_ORIGIN_X = -9728;
  var DEFAULT_ORIGIN_Z = -5632;
  var MAX_MASK_CELLS = 1500000;

  var TIER_LABELS = {
    state: 'Держава / Альянс',
    province: 'Область / Регіон',
    city: 'Місто / Поселення',
    district: 'Район / База',
    house: 'Дім / Споруда'
  };

  var TIER_SHORT = {
    state: 'Держава',
    province: 'Область',
    city: 'Місто',
    district: 'Район',
    house: 'Споруда'
  };

  // Shared caches across widget instances
  var sharedOverviewImg = null;
  var sharedOverviewLoading = false;
  var sharedOverviewCallbacks = [];
  var sharedTileCache = new Map();
  var sharedTileLoading = new Set();
  var sharedIconCache = {};
  var zoneRenderCache = new WeakMap();

  function getMapData() {
    var d = global.PMZ_BASE_MAP_DATA;
    if (d && typeof d === 'object' && Array.isArray(d.zones) && Array.isArray(d.markers)) {
      return d;
    }
    return null;
  }

  function getManifest() {
    var m = global.PMZ_TILES_MANIFEST;
    var width = (m && m.width > 0) ? Math.round(m.width) : 14848;
    var height = (m && m.height > 0) ? Math.round(m.height) : 11776;
    var tileSize = (m && m.tileSize > 0) ? Math.round(m.tileSize) : 1024;
    var tileSet = (m && Array.isArray(m.tiles) && m.tiles.length > 0) ? new Set(m.tiles) : null;
    return {
      width: width,
      height: height,
      tileSize: tileSize,
      cols: Math.ceil(width / tileSize),
      rows: Math.ceil(height / tileSize),
      tileSet: tileSet
    };
  }

  function normalizeIconPath(icon) {
    if (!icon) return '';
    var s = String(icon).trim().replace(/\\/g, '/');
    if (s === 'point' || s === 'star') return s;
    if (/^(https?:|data:)/i.test(s)) return s;
    s = s.replace(/^\.\.\//, '').replace(/^\/+/, '');
    if (s === 'icons/HoneyVillage1.png' || s === 'map/icons/HoneyVillage1.png') return 'images/banners/Honeyby.png';
    if (s === 'icons/MagicVillage1.png' || s === 'map/icons/MagicVillage1.png') return 'images/banners/MagicVillage.png';
    if (s === 'icons/MudVillage1.png' || s === 'map/icons/MudVillage1.png') return 'images/banners/Mudchester.png';
    s = s.replace(/^(?:map\/)?icons\/(?!mc\/)/i, 'images/banners/');
    return s;
  }

  function toWikiIconPath(icon) {
    var norm = normalizeIconPath(icon);
    if (!norm || norm === 'point' || norm === 'star') return '';
    if (/^(https?:|data:|map\/|images\/)/i.test(norm)) return norm;
    return 'map/' + norm.replace(/^\/+/, '');
  }

  function cleanName(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
  }

  function normKey(str) {
    return cleanName(str).toLowerCase();
  }

  function getTierLabel(tier) {
    return TIER_LABELS[tier] || 'Локація';
  }

  function getTierShort(tier) {
    return TIER_SHORT[tier] || 'Локація';
  }

  function worldToMinecraft(wx, wy, mapData) {
    var ox = (mapData && typeof mapData.originX === 'number') ? mapData.originX : DEFAULT_ORIGIN_X;
    var oz = (mapData && typeof mapData.originZ === 'number') ? mapData.originZ : DEFAULT_ORIGIN_Z;
    return {
      x: Math.round(ox + wx),
      z: Math.round(oz + wy)
    };
  }

  function minecraftToWorld(mcX, mcZ, mapData) {
    var ox = (mapData && typeof mapData.originX === 'number') ? mapData.originX : DEFAULT_ORIGIN_X;
    var oz = (mapData && typeof mapData.originZ === 'number') ? mapData.originZ : DEFAULT_ORIGIN_Z;
    return {
      x: mcX - ox,
      y: mcZ - oz
    };
  }

  function computeZoneMetrics(zone) {
    if (!zone) return { bbox: null, center: { x: 9300, y: 5600 }, areaBlocks: 0 };

    if (zone._pmzMetrics) return zone._pmzMetrics;

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    var areaBlocks = 0;

    if (Array.isArray(zone.pixelSpans) && zone.pixelSpans.length >= 3) {
      var spans = zone.pixelSpans;
      for (var i = 0; i + 2 < spans.length; i += 3) {
        var y = spans[i];
        var xs = spans[i + 1];
        var cnt = spans[i + 2];
        if (cnt <= 0) continue;
        if (xs < minX) minX = xs;
        if (xs + cnt > maxX) maxX = xs + cnt;
        if (y < minY) minY = y;
        if (y + 1 > maxY) maxY = y + 1;
        areaBlocks += cnt;
      }
    } else if (Array.isArray(zone.pixels) && zone.pixels.length > 0) {
      for (var j = 0; j < zone.pixels.length; j++) {
        var p = zone.pixels[j];
        var pw = p.w !== undefined ? p.w : 1;
        var ph = p.h !== undefined ? p.h : 1;
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x + pw > maxX) maxX = p.x + pw;
        if (p.y + ph > maxY) maxY = p.y + ph;
        areaBlocks += pw * ph;
      }
    } else if (Array.isArray(zone.points) && zone.points.length >= 3) {
      var polyArea = 0;
      for (var k = 0; k < zone.points.length; k++) {
        var pt = zone.points[k];
        var nxt = zone.points[(k + 1) % zone.points.length];
        if (pt.x < minX) minX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y > maxY) maxY = pt.y;
        polyArea += (pt.x * nxt.y - nxt.x * pt.y);
      }
      areaBlocks = Math.round(Math.abs(polyArea) * 0.5);
    }

    var bbox = (minX < Infinity && maxX > -Infinity)
      ? { minX: minX, minY: minY, maxX: maxX, maxY: maxY }
      : null;

    var center;
    if (zone.labelPos && typeof zone.labelPos.x === 'number' && typeof zone.labelPos.y === 'number') {
      center = { x: zone.labelPos.x, y: zone.labelPos.y };
    } else if (bbox) {
      center = { x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 };
    } else {
      center = { x: 9300, y: 5600 };
    }

    var res = {
      bbox: bbox,
      center: center,
      areaBlocks: Math.round(areaBlocks),
      areaChunks: areaBlocks > 0 ? Math.max(1, Math.round(areaBlocks / 256)) : 0
    };
    zone._pmzMetrics = res;
    return res;
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== 'string') return 'rgba(52, 152, 219, ' + alpha + ')';
    var h = hex.replace('#', '').trim();
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    var num = parseInt(h, 16);
    if (isNaN(num)) return 'rgba(52, 152, 219, ' + alpha + ')';
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function getZoneRenderCache(zone) {
    if (!zone) return null;
    var existing = zoneRenderCache.get(zone);
    if (existing) return existing;

    var metrics = computeZoneMetrics(zone);
    if (!metrics.bbox) return null;

    var hasSpans = Array.isArray(zone.pixelSpans) && zone.pixelSpans.length >= 3;
    if (!hasSpans) return null;

    var ox = Math.floor(metrics.bbox.minX);
    var oy = Math.floor(metrics.bbox.minY);
    var bw = Math.ceil(metrics.bbox.maxX) - ox;
    var bh = Math.ceil(metrics.bbox.maxY) - oy;
    if (bw <= 0 || bh <= 0 || bw * bh > MAX_MASK_CELLS) {
      var sparseEntry = { sparse: true, bbox: metrics.bbox, originX: ox, originY: oy, bw: bw, bh: bh };
      zoneRenderCache.set(zone, sparseEntry);
      return sparseEntry;
    }

    var mask = new Uint8Array(bw * bh);
    var spans = zone.pixelSpans;

    var fillCanvas = document.createElement('canvas');
    fillCanvas.width = bw;
    fillCanvas.height = bh;
    var fctx = fillCanvas.getContext('2d');
    fctx.fillStyle = zone.fillColor || '#3498db';

    for (var i = 0; i + 2 < spans.length; i += 3) {
      var y = spans[i];
      var xs = spans[i + 1];
      var cnt = spans[i + 2];
      var ly = y - oy;
      var lx = xs - ox;
      if (ly < 0 || ly >= bh) continue;
      fctx.fillRect(lx, ly, cnt, 1);
      var rowOff = ly * bw;
      for (var k = 0; k < cnt; k++) {
        var cx = lx + k;
        if (cx >= 0 && cx < bw) mask[rowOff + cx] = 1;
      }
    }

    // Build crisp outer border Path2D by merging collinear horizontal & vertical edges
    var borderPath = new Path2D();
    // Horizontal edges (top & bottom of filled runs)
    for (var row = 0; row <= bh; row++) {
      var runStart = -1;
      for (var col = 0; col <= bw; col++) {
        var above = (row > 0 && col < bw) ? mask[(row - 1) * bw + col] : 0;
        var below = (row < bh && col < bw) ? mask[row * bw + col] : 0;
        var isEdge = (above !== below);
        if (isEdge) {
          if (runStart === -1) runStart = col;
        } else if (runStart !== -1) {
          borderPath.moveTo(ox + runStart, oy + row);
          borderPath.lineTo(ox + col, oy + row);
          runStart = -1;
        }
      }
    }
    // Vertical edges (left & right of filled runs)
    for (var vcol = 0; vcol <= bw; vcol++) {
      var vStart = -1;
      for (var vrow = 0; vrow <= bh; vrow++) {
        var left = (vcol > 0 && vrow < bh) ? mask[vrow * bw + (vcol - 1)] : 0;
        var right = (vcol < bw && vrow < bh) ? mask[vrow * bw + vcol] : 0;
        var vEdge = (left !== right);
        if (vEdge) {
          if (vStart === -1) vStart = vrow;
        } else if (vStart !== -1) {
          borderPath.moveTo(ox + vcol, oy + vStart);
          borderPath.lineTo(ox + vcol, oy + vrow);
          vStart = -1;
        }
      }
    }

    var entry = {
      sparse: false,
      bbox: metrics.bbox,
      originX: ox,
      originY: oy,
      bw: bw,
      bh: bh,
      fillCanvas: fillCanvas,
      borderPath: borderPath
    };
    zoneRenderCache.set(zone, entry);
    return entry;
  }

  function parseCoordsString(str) {
    if (!str) return null;
    var m = String(str).trim().match(/^(?:x\s*[:=]?\s*)?(-?\d+(?:\.\d+)?)\s*[,;\s]+\s*(?:z\s*[:=]?\s*)?(-?\d+(?:\.\d+)?)$/i);
    if (!m) return null;
    return { x: parseFloat(m[1]), z: parseFloat(m[2]) };
  }

  function buildMatchInfo(kind, item, mapData) {
    var zones = mapData.zones || [];
    var markers = mapData.markers || [];
    var byId = {};
    zones.forEach(function (z) { byId[z.id] = z; });

    var center, bbox, areaBlocks = 0, areaChunks = 0;
    if (kind === 'zone') {
      var metrics = computeZoneMetrics(item);
      center = metrics.center;
      bbox = metrics.bbox;
      areaBlocks = metrics.areaBlocks;
      areaChunks = metrics.areaChunks;
    } else {
      center = { x: item.x, y: item.y };
      bbox = { minX: item.x - 45, minY: item.y - 45, maxX: item.x + 45, maxY: item.y + 45 };
    }

    var parent = null;
    if (item.parentId && byId[item.parentId]) {
      var pz = byId[item.parentId];
      parent = {
        id: pz.id,
        name: cleanName(pz.name),
        link: (pz.link || '').trim(),
        tier: pz.tier || 'state'
      };
    }

    var children = [];
    if (kind === 'zone') {
      zones.forEach(function (z) {
        if (z.parentId === item.id) {
          children.push({ id: z.id, name: cleanName(z.name), link: (z.link || '').trim(), kind: 'zone', tier: z.tier || 'city' });
        }
      });
      markers.forEach(function (mk) {
        if (mk.parentId === item.id) {
          children.push({ id: mk.id, name: cleanName(mk.name), link: (mk.link || '').trim(), kind: 'marker', tier: mk.tier || 'house' });
        }
      });
    }

    return {
      kind: kind,
      item: item,
      id: item.id,
      name: cleanName(item.name),
      tier: item.tier || (kind === 'zone' ? 'city' : 'house'),
      tierLabel: getTierLabel(item.tier || (kind === 'zone' ? 'city' : 'house')),
      tierShort: getTierShort(item.tier || (kind === 'zone' ? 'city' : 'house')),
      fillColor: item.fillColor || item.color || '#137342',
      borderColor: item.borderColor || '#ffffff',
      bannerPath: toWikiIconPath(item.icon),
      center: center,
      mcCoords: worldToMinecraft(center.x, center.y, mapData),
      bbox: bbox,
      areaBlocks: areaBlocks,
      areaChunks: areaChunks,
      parent: parent,
      children: children
    };
  }

  /**
   * Automatically synchronize an Obsidian location article with map/base_map_data.js
   * Priority:
   *  1. Explicit `map` frontmatter value (zone/marker id, exact name, or "X, Z" coords)
   *  2. Map object whose `link` matches article.title (case-insensitive)
   *  3. Map object whose normalized `name` matches article.title
   */
  function findLocationOnMap(article) {
    var mapData = getMapData();
    if (!mapData || !article) return null;

    var meta = article.metadata || {};
    var explicitMap = String(meta.map || meta.Map || meta.map_id || '').trim();
    var titleKey = normKey(article.title);
    var zones = mapData.zones || [];
    var markers = mapData.markers || [];

    // 1. Explicit frontmatter `map:` override (skip if it looks like an image file path)
    if (explicitMap && !/\.(png|jpg|jpeg|webp|svg|gif)$/i.test(explicitMap)) {
      var expKey = normKey(explicitMap);
      for (var i = 0; i < zones.length; i++) {
        if (zones[i].id === explicitMap || normKey(zones[i].name) === expKey || normKey(zones[i].link) === expKey) {
          return buildMatchInfo('zone', zones[i], mapData);
        }
      }
      for (var j = 0; j < markers.length; j++) {
        if (markers[j].id === explicitMap || normKey(markers[j].name) === expKey || normKey(markers[j].link) === expKey) {
          return buildMatchInfo('marker', markers[j], mapData);
        }
      }
      var parsedCoords = parseCoordsString(explicitMap);
      if (parsedCoords) {
        var wp = minecraftToWorld(parsedCoords.x, parsedCoords.z, mapData);
        return {
          kind: 'coords',
          item: null,
          id: '',
          name: cleanName(article.title),
          tier: 'city',
          tierLabel: 'Локація',
          tierShort: 'Локація',
          fillColor: '#137342',
          borderColor: '#ffffff',
          bannerPath: '',
          center: wp,
          mcCoords: { x: Math.round(parsedCoords.x), z: Math.round(parsedCoords.z) },
          bbox: { minX: wp.x - 60, minY: wp.y - 60, maxX: wp.x + 60, maxY: wp.y + 60 },
          areaBlocks: 0,
          areaChunks: 0,
          parent: null,
          children: []
        };
      }
    }

    // 2. Primary sync: match by `link` field set in the real Map editor
    for (var zi = 0; zi < zones.length; zi++) {
      if (zones[zi].link && normKey(zones[zi].link) === titleKey) {
        return buildMatchInfo('zone', zones[zi], mapData);
      }
    }
    for (var mi = 0; mi < markers.length; mi++) {
      if (markers[mi].link && normKey(markers[mi].link) === titleKey) {
        return buildMatchInfo('marker', markers[mi], mapData);
      }
    }

    // 3. Fallback sync: match by normalized zone/marker `name`
    for (var zj = 0; zj < zones.length; zj++) {
      if (normKey(zones[zj].name) === titleKey) {
        return buildMatchInfo('zone', zones[zj], mapData);
      }
    }
    for (var mj = 0; mj < markers.length; mj++) {
      if (normKey(markers[mj].name) === titleKey) {
        return buildMatchInfo('marker', markers[mj], mapData);
      }
    }

    return null;
  }

  function getMapCacheQuery() {
    if (global.location && global.location.protocol === 'file:') return '';
    var m = global.PMZ_TILES_MANIFEST;
    var v = (m && m.updatedAt) ? m.updatedAt : (global.WIKI_BUILD_VERSION || '');
    return v ? ('?v=' + v) : '';
  }

  function loadOverview(onReady) {
    if (sharedOverviewImg && sharedOverviewImg.complete && sharedOverviewImg.naturalWidth > 0) {
      onReady(sharedOverviewImg);
      return;
    }
    sharedOverviewCallbacks.push(onReady);
    if (sharedOverviewLoading) return;
    sharedOverviewLoading = true;
    var img = new Image();
    img.onload = function () {
      sharedOverviewImg = img;
      sharedOverviewLoading = false;
      var cbs = sharedOverviewCallbacks.splice(0);
      cbs.forEach(function (fn) { fn(img); });
    };
    img.onerror = function () {
      sharedOverviewLoading = false;
      sharedOverviewCallbacks.splice(0);
    };
    img.src = 'map/overview.png' + getMapCacheQuery();
  }

  function getTile(col, row, manifest, onLoad) {
    var key = col + '_' + row;
    if (manifest.tileSet && !manifest.tileSet.has(key)) return null;
    if (sharedTileCache.has(key)) {
      return sharedTileCache.get(key);
    }
    if (!sharedTileLoading.has(key)) {
      sharedTileLoading.add(key);
      var img = new Image();
      img.onload = function () {
        sharedTileLoading.delete(key);
        sharedTileCache.set(key, img);
        if (onLoad) onLoad();
      };
      img.onerror = function () {
        sharedTileLoading.delete(key);
      };
      img.src = 'map/tiles/tile_' + col + '_' + row + '.png' + getMapCacheQuery();
    }
    return null;
  }

  function getIconImage(iconPath, onLoad) {
    var resolved = toWikiIconPath(iconPath);
    if (!resolved) return null;
    if (sharedIconCache[resolved]) {
      return sharedIconCache[resolved].loaded ? sharedIconCache[resolved].img : null;
    }
    var entry = { img: new Image(), loaded: false };
    sharedIconCache[resolved] = entry;
    entry.img.onload = function () {
      entry.loaded = true;
      if (onLoad) onLoad();
    };
    entry.img.src = resolved;
    return null;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /**
   * Mounts a lightweight, view-only interactive canvas map zoomed directly onto matchInfo.
   */
  function createMiniMap(containerEl, matchInfo) {
    var mapData = getMapData();
    if (!containerEl || !mapData || !matchInfo) return null;

    var manifest = getManifest();
    var canvas = containerEl.querySelector('canvas');
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    var coordsBadge = containerEl.querySelector('[data-map-coords]');
    var btnFocus = containerEl.querySelector('[data-map-mode="focus"]');
    var btnRegion = containerEl.querySelector('[data-map-mode="region"]');
    var btnZoomIn = containerEl.querySelector('[data-map-action="zoom-in"]');
    var btnZoomOut = containerEl.querySelector('[data-map-action="zoom-out"]');
    var btnRecenter = containerEl.querySelector('[data-map-action="recenter"]');

    var view = {
      x: matchInfo.center.x,
      y: matchInfo.center.y,
      zoom: 1.5,
      minZoom: 0.12,
      maxZoom: 8.0,
      cssWidth: 300,
      cssHeight: 230,
      dpr: Math.min(global.devicePixelRatio || 1, 2),
      mode: 'focus', // 'focus' | 'region'
      wheelActive: false
    };

    var rafId = null;
    var destroyed = false;

    function computeFitView(mode) {
      var w = Math.max(160, view.cssWidth);
      var h = Math.max(140, view.cssHeight);
      if (matchInfo.bbox) {
        var bw = Math.max(40, matchInfo.bbox.maxX - matchInfo.bbox.minX);
        var bh = Math.max(40, matchInfo.bbox.maxY - matchInfo.bbox.minY);
        var cx = (matchInfo.bbox.minX + matchInfo.bbox.maxX) / 2;
        var cy = (matchInfo.bbox.minY + matchInfo.bbox.maxY) / 2;
        var padFactor = (mode === 'region') ? 0.22 : 0.68;
        var z = Math.min((w * padFactor) / bw, (h * padFactor) / bh);
        if (mode === 'region') {
          z = clamp(Math.min(z, 0.38), 0.16, 0.45);
        } else {
          z = clamp(z, 0.45, 3.2);
        }
        return { x: cx, y: cy, zoom: z };
      }
      return {
        x: matchInfo.center.x,
        y: matchInfo.center.y,
        zoom: mode === 'region' ? 0.35 : 1.8
      };
    }

    function applyFit(mode) {
      view.mode = mode || 'focus';
      var f = computeFitView(view.mode);
      view.x = f.x;
      view.y = f.y;
      view.zoom = f.zoom;
      if (btnFocus) btnFocus.classList.toggle('active', view.mode === 'focus');
      if (btnRegion) btnRegion.classList.toggle('active', view.mode === 'region');
      scheduleRender();
    }

    function resizeCanvas() {
      var rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      view.dpr = Math.min(global.devicePixelRatio || 1, 2);
      view.cssWidth = rect.width;
      view.cssHeight = rect.height;
      canvas.width = Math.round(rect.width * view.dpr);
      canvas.height = Math.round(rect.height * view.dpr);
      scheduleRender();
    }

    function worldToScreen(wx, wy) {
      return {
        x: (wx - view.x) * view.zoom + view.cssWidth / 2,
        y: (wy - view.y) * view.zoom + view.cssHeight / 2
      };
    }

    function screenToWorld(sx, sy) {
      return {
        x: (sx - view.cssWidth / 2) / view.zoom + view.x,
        y: (sy - view.cssHeight / 2) / view.zoom + view.y
      };
    }

    function drawZoneItem(zone, isTarget, minX, minY, maxX, maxY) {
      var metrics = computeZoneMetrics(zone);
      if (!metrics.bbox) return;
      if (metrics.bbox.maxX < minX || metrics.bbox.minX > maxX || metrics.bbox.maxY < minY || metrics.bbox.minY > maxY) {
        return;
      }

      // Skip huge parent/state layers when tightly zoomed on a city unless it IS the target
      if (!isTarget && zone.tier === 'state' && view.zoom >= 0.75) {
        return;
      }

      var baseOpacity = typeof zone.opacity === 'number' ? zone.opacity : 0.4;
      var fillAlpha = isTarget ? clamp(baseOpacity + 0.12, 0.35, 0.72) : Math.min(0.18, baseOpacity * 0.45);
      var w = view.cssWidth;
      var h = view.cssHeight;
      var zoom = view.zoom;

      ctx.save();
      if (Array.isArray(zone.pixelSpans) && zone.pixelSpans.length >= 3) {
        var cache = getZoneRenderCache(zone);
        if (cache && !cache.sparse && cache.fillCanvas) {
          var sx = (cache.originX - view.x) * zoom + w / 2;
          var sy = (cache.originY - view.y) * zoom + h / 2;
          ctx.globalAlpha = fillAlpha;
          ctx.imageSmoothingEnabled = zoom < 1;
          ctx.drawImage(cache.fillCanvas, sx, sy, cache.bw * zoom, cache.bh * zoom);
          ctx.globalAlpha = 1;

          if (cache.borderPath) {
            ctx.save();
            ctx.translate(w / 2 - view.x * zoom, h / 2 - view.y * zoom);
            ctx.scale(zoom, zoom);
            if (isTarget) {
              // Subtle dark outer halo + crisp bright settlement border
              ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
              ctx.lineWidth = 3.2 / zoom;
              ctx.stroke(cache.borderPath);
              ctx.strokeStyle = zone.borderColor || '#ffffff';
              ctx.lineWidth = 1.6 / zoom;
              ctx.stroke(cache.borderPath);
            } else {
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
              ctx.lineWidth = 0.8 / zoom;
              ctx.stroke(cache.borderPath);
            }
            ctx.restore();
          }
        }
      } else if (Array.isArray(zone.points) && zone.points.length >= 3) {
        ctx.beginPath();
        var p0 = worldToScreen(zone.points[0].x, zone.points[0].y);
        ctx.moveTo(p0.x, p0.y);
        for (var i = 1; i < zone.points.length; i++) {
          var pi = worldToScreen(zone.points[i].x, zone.points[i].y);
          ctx.lineTo(pi.x, pi.y);
        }
        ctx.closePath();
        ctx.fillStyle = hexToRgba(zone.fillColor, fillAlpha);
        ctx.fill();
        ctx.strokeStyle = isTarget ? (zone.borderColor || '#ffffff') : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = isTarget ? 1.8 : 0.8;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTargetOverlay() {
      var sp = worldToScreen(matchInfo.center.x, matchInfo.center.y);
      ctx.save();

      // In region mode, add a subtle locating ring around the target so it stands out immediately
      if (view.mode === 'region' || view.zoom < 0.55) {
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 16, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      var bannerImg = matchInfo.bannerPath ? getIconImage(matchInfo.bannerPath, scheduleRender) : null;
      if (bannerImg) {
        var bW = view.zoom < 0.5 ? 16 : 20;
        var bH = bW * 2;
        ctx.imageSmoothingEnabled = false;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
        ctx.shadowBlur = 4;
        ctx.drawImage(bannerImg, Math.round(sp.x - bW / 2), Math.round(sp.y - bH + 4), bW, bH);
        ctx.shadowBlur = 0;
      } else if (matchInfo.kind !== 'zone' || view.mode === 'region') {
        ctx.fillStyle = '#4ade80';
        ctx.strokeStyle = '#0f1215';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Crisp settlement label
      var labelText = matchInfo.name;
      if (labelText) {
        var fontSize = view.zoom < 0.5 ? 12 : 13;
        ctx.font = 'bold ' + fontSize + 'px MinecraftSeven, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        var labelY = bannerImg ? (sp.y + 8) : (sp.y + 8);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(10, 12, 15, 0.9)';
        ctx.strokeText(labelText, Math.round(sp.x), Math.round(labelY));
        ctx.fillStyle = '#ffffff';
        ctx.fillText(labelText, Math.round(sp.x), Math.round(labelY));
      }

      ctx.restore();
    }

    function drawNeighborLabels(minX, minY, maxX, maxY) {
      if (view.zoom < 0.25) return;
      ctx.save();
      ctx.font = '10px MinecraftSeven, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      var zones = mapData.zones || [];
      for (var i = 0; i < zones.length; i++) {
        var z = zones[i];
        if (matchInfo.item && z.id === matchInfo.item.id) continue;
        if (z.tier === 'state' && view.zoom >= 0.7) continue;
        var m = computeZoneMetrics(z);
        var cx = m.center.x, cy = m.center.y;
        if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;
        var sp = worldToScreen(cx, cy);
        var txt = cleanName(z.name);
        if (!txt) continue;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(10, 12, 15, 0.8)';
        ctx.strokeText(txt, Math.round(sp.x), Math.round(sp.y));
        ctx.fillStyle = 'rgba(218, 224, 232, 0.72)';
        ctx.fillText(txt, Math.round(sp.x), Math.round(sp.y));
      }

      // Also show subtle marker dots belonging to this location when zoomed in
      if (view.zoom >= 1.2 && matchInfo.kind === 'zone') {
        var markers = mapData.markers || [];
        for (var j = 0; j < markers.length; j++) {
          var mk = markers[j];
          if (mk.parentId !== matchInfo.id) continue;
          if (mk.x < minX || mk.x > maxX || mk.y < minY || mk.y > maxY) continue;
          var mp = worldToScreen(mk.x, mk.y);
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#111';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function render() {
      rafId = null;
      if (destroyed) return;

      var w = view.cssWidth;
      var h = view.cssHeight;
      var dpr = view.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0b0d10';
      ctx.fillRect(0, 0, w, h);

      var zoom = view.zoom;
      var minX = view.x - (w / 2) / zoom;
      var minY = view.y - (h / 2) / zoom;
      var maxX = view.x + (w / 2) / zoom;
      var maxY = view.y + (h / 2) / zoom;

      ctx.imageSmoothingEnabled = false;

      // 1. Instant overview slice background
      if (sharedOverviewImg && sharedOverviewImg.complete && sharedOverviewImg.naturalWidth > 0) {
        var visMinX = Math.max(0, minX);
        var visMinY = Math.max(0, minY);
        var visMaxX = Math.min(manifest.width, maxX);
        var visMaxY = Math.min(manifest.height, maxY);
        if (visMaxX > visMinX && visMaxY > visMinY) {
          var sxScale = sharedOverviewImg.naturalWidth / manifest.width;
          var syScale = sharedOverviewImg.naturalHeight / manifest.height;
          var dp = worldToScreen(visMinX, visMinY);
          ctx.drawImage(
            sharedOverviewImg,
            visMinX * sxScale,
            visMinY * syScale,
            (visMaxX - visMinX) * sxScale,
            (visMaxY - visMinY) * syScale,
            dp.x,
            dp.y,
            (visMaxX - visMinX) * zoom,
            (visMaxY - visMinY) * zoom
          );
        }
      }

      // 2. Crisp high-res 1024x1024 tiles (ONLY visible 1-4 tiles!)
      if (zoom >= 0.3) {
        var minCol = Math.max(0, Math.floor(minX / manifest.tileSize));
        var maxCol = Math.min(manifest.cols - 1, Math.floor(maxX / manifest.tileSize));
        var minRow = Math.max(0, Math.floor(minY / manifest.tileSize));
        var maxRow = Math.min(manifest.rows - 1, Math.floor(maxY / manifest.tileSize));
        for (var r = minRow; r <= maxRow; r++) {
          for (var c = minCol; c <= maxCol; c++) {
            var tile = getTile(c, r, manifest, scheduleRender);
            if (tile && tile.complete && tile.naturalWidth > 0) {
              var twx = c * manifest.tileSize;
              var twy = r * manifest.tileSize;
              var sp = worldToScreen(twx, twy);
              var sw = Math.min(manifest.tileSize, manifest.width - twx) * zoom;
              var sh = Math.min(manifest.tileSize, manifest.height - twy) * zoom;
              ctx.drawImage(tile, sp.x, sp.y, sw, sh);
            }
          }
        }
      }

      // 3. Neighboring zones (subtle context)
      var zones = mapData.zones || [];
      for (var i = 0; i < zones.length; i++) {
        if (matchInfo.item && zones[i].id === matchInfo.item.id) continue;
        drawZoneItem(zones[i], false, minX, minY, maxX, maxY);
      }

      // 4. Target location zone (prominent)
      if (matchInfo.kind === 'zone' && matchInfo.item) {
        drawZoneItem(matchInfo.item, true, minX, minY, maxX, maxY);
      }

      // 5. Neighbor labels & target banner/label
      drawNeighborLabels(minX, minY, maxX, maxY);
      drawTargetOverlay();
    }

    function scheduleRender() {
      if (destroyed || rafId !== null) return;
      rafId = requestAnimationFrame(render);
    }

    function updateCoordsText(mcX, mcZ) {
      if (coordsBadge) {
        coordsBadge.textContent = 'X: ' + mcX + ', Z: ' + mcZ;
      }
    }

    // --- Pointer pan & zoom interaction (view-only) ---
    var dragging = false;
    var dragStartX = 0, dragStartY = 0;
    var dragOriginX = 0, dragOriginY = 0;

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragging = true;
      view.wheelActive = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragOriginX = view.x;
      dragOriginY = view.y;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('grabbing');
    });

    canvas.addEventListener('pointermove', function (e) {
      var rect = canvas.getBoundingClientRect();
      var sx = e.clientX - rect.left;
      var sy = e.clientY - rect.top;
      if (dragging) {
        var dx = (e.clientX - dragStartX) / view.zoom;
        var dy = (e.clientY - dragStartY) / view.zoom;
        view.x = clamp(dragOriginX - dx, 0, manifest.width);
        view.y = clamp(dragOriginY - dy, 0, manifest.height);
        scheduleRender();
      }
      var wp = screenToWorld(sx, sy);
      var mc = worldToMinecraft(wp.x, wp.y, mapData);
      updateCoordsText(mc.x, mc.z);
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      canvas.classList.remove('grabbing');
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', function () {
      if (!dragging) {
        updateCoordsText(matchInfo.mcCoords.x, matchInfo.mcCoords.z);
      }
    });

    // Double-click to zoom in cleanly
    canvas.addEventListener('dblclick', function (e) {
      var rect = canvas.getBoundingClientRect();
      var sx = e.clientX - rect.left;
      var sy = e.clientY - rect.top;
      var before = screenToWorld(sx, sy);
      view.zoom = clamp(view.zoom * 1.5, view.minZoom, view.maxZoom);
      view.x = before.x - (sx - view.cssWidth / 2) / view.zoom;
      view.y = before.y - (sy - view.cssHeight / 2) / view.zoom;
      scheduleRender();
    });

    // Wheel zoom (only when user clicked map or holds Ctrl, so normal page scroll is never trapped)
    canvas.addEventListener('wheel', function (e) {
      if (!view.wheelActive && !e.ctrlKey) return;
      e.preventDefault();
      var rect = canvas.getBoundingClientRect();
      var sx = e.clientX - rect.left;
      var sy = e.clientY - rect.top;
      var before = screenToWorld(sx, sy);
      var factor = e.deltaY < 0 ? 1.22 : (1 / 1.22);
      view.zoom = clamp(view.zoom * factor, view.minZoom, view.maxZoom);
      view.x = before.x - (sx - view.cssWidth / 2) / view.zoom;
      view.y = before.y - (sy - view.cssHeight / 2) / view.zoom;
      scheduleRender();
    }, { passive: false });

    document.addEventListener('pointerdown', function (e) {
      if (!containerEl.contains(e.target)) {
        view.wheelActive = false;
      }
    });

    // HUD buttons
    if (btnFocus) {
      btnFocus.addEventListener('click', function () { applyFit('focus'); });
    }
    if (btnRegion) {
      btnRegion.addEventListener('click', function () { applyFit('region'); });
    }
    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', function () {
        view.zoom = clamp(view.zoom * 1.35, view.minZoom, view.maxZoom);
        scheduleRender();
      });
    }
    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', function () {
        view.zoom = clamp(view.zoom / 1.35, view.minZoom, view.maxZoom);
        scheduleRender();
      });
    }
    if (btnRecenter) {
      btnRecenter.addEventListener('click', function () {
        applyFit(view.mode);
      });
    }

    // Responsive sizing
    var ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(function () { resizeCanvas(); });
      ro.observe(canvas);
    } else {
      global.addEventListener('resize', resizeCanvas);
    }

    // Kick off initial layout + overview load
    resizeCanvas();
    applyFit('focus');
    updateCoordsText(matchInfo.mcCoords.x, matchInfo.mcCoords.z);
    loadOverview(function () { scheduleRender(); });

    return {
      destroy: function () {
        destroyed = true;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (ro) ro.disconnect();
      }
    };
  }

  // =========================================================================
  // UNIFIED LOCATION MODEL, TITLES, TYPES & BI-DIRECTIONAL HIERARCHY HELPERS
  // =========================================================================

  function parseWikiLinkRef(raw) {
    var s = String(raw || '').trim();
    if (!s) return { target: '', label: '' };
    var m = s.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]\]?$/);
    if (m) {
      return { target: m[1].trim(), label: (m[2] || m[1]).trim() };
    }
    var cleaned = s.replace(/^!*\[\[/, '').replace(/\]\]\]?$/, '').trim();
    return { target: cleaned, label: cleaned };
  }

  function splitMetaList(raw) {
    var s = String(raw || '').trim();
    if (!s) return [];
    return s.split(/[,;\r\n]+/).map(function (p) { return p.trim(); }).filter(Boolean);
  }

  function extractBuiltYear(meta) {
    if (!meta) return null;
    var keys = ['built', 'build_date', 'founded', 'date', 'year', 'дата побудови', 'дата заснування', 'рік'];
    for (var i = 0; i < keys.length; i++) {
      var val = meta[keys[i]];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        var m = String(val).match(/(19|20)\d{2}/);
        if (m) return parseInt(m[0], 10);
      }
    }
    return null;
  }

  function getLocationTypeInfo(meta, mapMatch) {
    meta = meta || {};
    var customRaw = String(
      meta.type || meta['тип'] || meta['характеристика'] || meta.government || meta['форма правління'] || ''
    ).trim();
    var tier = (mapMatch && mapMatch.tier) ? mapMatch.tier : '';
    var label = customRaw || (mapMatch ? mapMatch.tierShort : 'Локація');
    var low = label.toLowerCase();

    var category = 'settlement';
    if (/(імпер|республік|монарх|королівств|держав|федерац|альянс|союз|теократ|князівств|герцогств|царств|empire|republic|monarchy|kingdom|state)/i.test(low) || (!customRaw && tier === 'state')) {
      category = 'state';
    } else if (/(област|регіон|провінц|земл|острів|остров|архіпелаг|континент|province|region|island)/i.test(low) || (!customRaw && tier === 'province')) {
      category = 'region';
    } else if (/(будівл|храм|маяк|дім|дом|фортец|замок|база|ферм|конюшн|портал|базар|ринок|вежа|міст|мост|арена|музей|бібліотек|пам'ят|івент|корпорац|спавн|house|lighthouse|temple|castle|base|farm|building)/i.test(low) || (!customRaw && tier === 'house')) {
      category = 'structure';
    }

    var iconUrl = 'map/icons/mc/bell.png';
    if (/(імпер|монарх|королівств|князівств|герцогств|царств|держав|альянс|empire|monarchy|kingdom|state)/i.test(low)) {
      iconUrl = 'map/icons/mc/golden_helmet.png';
    } else if (/(республік|федерац|област|регіон|провінц|republic|province|region)/i.test(low)) {
      iconUrl = 'map/icons/mc/filled_map.png';
    } else if (/(храм|спавн|івент|теократ|temple|spawn)/i.test(low)) {
      iconUrl = 'map/icons/mc/nether_star.png';
    } else if (/(маяк|lighthouse)/i.test(low)) {
      iconUrl = 'map/icons/mc/ender_eye.png';
    } else if (/(острів|остров|архіпелаг|island)/i.test(low)) {
      iconUrl = 'map/icons/mc/compass.png';
    } else if (/(будівл|дім|дом|фортец|замок|конюшн|вежа|корпорац|house|castle|building)/i.test(low)) {
      iconUrl = 'map/icons/mc/bricks.png';
    } else if (/(село|база|район|ферм|village|base|district|farm)/i.test(low)) {
      iconUrl = 'map/icons/mc/campfire.png';
    } else if (!customRaw && tier === 'state') {
      iconUrl = 'map/icons/mc/golden_helmet.png';
    } else if (!customRaw && tier === 'province') {
      iconUrl = 'map/icons/mc/filled_map.png';
    } else if (!customRaw && tier === 'district') {
      iconUrl = 'map/icons/mc/campfire.png';
    } else if (!customRaw && tier === 'house') {
      iconUrl = 'map/icons/mc/bricks.png';
    }

    return {
      label: label,
      shortLabel: label,
      category: category,
      iconUrl: iconUrl,
      isCustom: !!customRaw
    };
  }

  function normalizeHexColor(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    return '';
  }

  function extractColorSuffix(str) {
    var raw = String(str || '').trim();
    var m = raw.match(/^(.*?)\s*\|\s*(#[0-9a-f]{3}|#[0-9a-f]{6})\s*$/i);
    if (m) {
      return { text: m[1].trim(), color: normalizeHexColor(m[2]) };
    }
    return { text: raw, color: '' };
  }

  function getPlateToneClass(hexColor) {
    var hex = normalizeHexColor(hexColor);
    if (!hex) return '';
    var r = parseInt(hex.slice(1, 3), 16) / 255;
    var g = parseInt(hex.slice(3, 5), 16) / 255;
    var b = parseInt(hex.slice(5, 7), 16) / 255;
    var lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum > 0.76) return 'is-light-bg';
    if (lum < 0.22) return 'is-dark-bg';
    return '';
  }

  function buildTitlePlateHtml(label, hexColor, extraClasses) {
    var text = String(label || '').trim();
    if (!text) return '';
    var bg = normalizeHexColor(hexColor) || '#c9971c';
    var tone = getPlateToneClass(bg);
    var cls = 'pmz-title-plate' + (tone ? (' ' + tone) : '') + (extraClasses ? (' ' + extraClasses) : '');
    var safeText = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    return '<span class="' + cls + '" style="--plate-bg:' + bg + ';" title="' + safeText + '"><span class="pmz-title-plate-text">' + safeText + '</span></span>';
  }

  function computeTitleRank(titleStr, isPrimary, category) {
    var low = String(titleStr || '').toLowerCase();
    if (isPrimary) {
      if (/(імператор|император|imperator|emperor|цар|tsar)/i.test(low)) return 0;
      if (/(король|king|rex|könig|konig|вождь|президент|канцлер|княз|герцог|султан)/i.test(low) || category === 'state') return 1;
      return 2;
    }
    return 4;
  }

  /**
   * Parse territorial titles & title holders from Location frontmatter.
   * Supports:
   *  - Simple pair: `title` (or `титул`) + `title_holder` (or `титулований`, `хто титулований`, `ruler`, `правитель`)
   *  - Multi-title list: `titles` (or `титули`) with items like `"Імператор: [[Платон]]"` or `"Майстер вогню | #e74c3c: [[Зорян]]"`
   *  - Optional color override: `title_color` / `колір_титулу` on the location, or `| #hex` suffix on any title entry
   */
  function parseLocationTitles(meta, defaultColor) {
    meta = meta || {};
    var results = [];
    var seen = {};
    var baseColor = normalizeHexColor(
      meta.title_color || meta.titleColor || meta['колір_титулу'] || meta['колір титулу'] || defaultColor || ''
    ) || '#c9971c';

    function addEntry(titleStr, holderRaw, isPrimary, explicitColor) {
      var parsedTitle = extractColorSuffix(titleStr);
      var parsedHolder = extractColorSuffix(holderRaw);
      var t = parsedTitle.text;
      var ref = parseWikiLinkRef(parsedHolder.text);
      if (!t && !ref.target) return;
      var color = normalizeHexColor(explicitColor || parsedTitle.color || parsedHolder.color || baseColor) || '#c9971c';
      var key = (t.toLowerCase() + '|' + ref.target.toLowerCase());
      if (seen[key]) return;
      seen[key] = true;
      results.push({
        title: t,
        holderTarget: ref.target,
        holderLabel: ref.label,
        color: color,
        isPrimary: !!isPrimary
      });
    }

    var singleTitle = String(meta.title || meta['титул'] || '').trim();
    var singleHoldersRaw = String(
      meta.title_holder || meta.titleHolder || meta['титулований'] || meta['хто титулований'] || meta.ruler || meta['правитель'] || ''
    ).trim();

    if (singleTitle || singleHoldersRaw) {
      var holders = splitMetaList(singleHoldersRaw);
      if (holders.length > 0) {
        holders.forEach(function (h) { addEntry(singleTitle, h, true); });
      } else if (singleTitle) {
        addEntry(singleTitle, '', true);
      }
    }

    var multiRaw = String(meta.titles || meta['титули'] || '').trim();
    if (multiRaw) {
      splitMetaList(multiRaw).forEach(function (entry) {
        var wholeColor = extractColorSuffix(entry);
        var sepMatch = wholeColor.text.match(/^([^:—\-]+?)\s*(?::|—|–|\s-\s)\s*(.+)$/);
        if (sepMatch) {
          addEntry(sepMatch[1], sepMatch[2], false, wholeColor.color);
        } else {
          addEntry(wholeColor.text, '', false, wholeColor.color);
        }
      });
    }

    return results;
  }

  function isLocationArticleObj(art) {
    if (!art) return false;
    var cat = String(art.category || '').toLowerCase();
    if (cat === 'templates') return false;
    var tags = (art.tags || []).map(function (t) { return String(t || '').toLowerCase(); });
    return tags.indexOf('location') !== -1 || tags.indexOf('локація') !== -1 || tags.indexOf('локації') !== -1 || cat === 'location' || cat === 'locations';
  }

  function getPlayerTitlesFromLocations(playerTitle, articles) {
    var target = normKey(playerTitle);
    if (!target || !articles) return [];
    var out = [];
    var seen = {};
    for (var k in articles) {
      if (!Object.prototype.hasOwnProperty.call(articles, k)) continue;
      var art = articles[k];
      if (!isLocationArticleObj(art)) continue;
      var meta = art.metadata || {};
      var mapMatch = findLocationOnMap(art);
      var typeInfo = getLocationTypeInfo(meta, mapMatch);
      var locColor = (mapMatch && mapMatch.fillColor) ? mapMatch.fillColor : '';
      var titles = parseLocationTitles(meta, locColor);
      titles.forEach(function (entry) {
        if (!entry.holderTarget) return;
        if (normKey(entry.holderTarget) === target || normKey(entry.holderLabel) === target) {
          var key = (entry.title.toLowerCase() + '|' + art.title.toLowerCase());
          if (!seen[key]) {
            seen[key] = true;
            out.push({
              title: entry.title || 'Правитель',
              locationTitle: art.title,
              color: entry.color || locColor || '#c9971c',
              isPrimary: !!entry.isPrimary,
              category: typeInfo.category,
              rank: computeTitleRank(entry.title, !!entry.isPrimary, typeInfo.category)
            });
          }
        }
      });
    }
    out.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.locationTitle.localeCompare(b.locationTitle, 'uk');
    });
    return out;
  }

  function resolveRawLocationMedia(meta, mapMatch) {
    meta = meta || {};
    function normPath(raw, defDir) {
      if (!raw) return '';
      var p = parseWikiLinkRef(raw).target.replace(/\\/g, '/');
      if (!p) return '';
      var m = p.match(/(?:PMZ_Wiki)\/(.*)$/i);
      if (m) p = m[1];
      p = p.replace(/^\/?(?:map\/)?icons\/(?!mc\/)/i, 'images/banners/');
      p = p.replace(/^\/?images\/Logos\//, 'images/logos/');
      if (p.indexOf('/') === -1 && !/^[a-z]+:/i.test(p)) return defDir + p;
      return p;
    }
    var logo = normPath(meta.logo || meta.Logo || meta['логотип'] || '', 'images/logos/');
    var banner = normPath(meta.banner || meta.Banner || meta['банер'] || '', 'images/banners/');
    if (!banner && mapMatch && mapMatch.bannerPath) banner = mapMatch.bannerPath;
    return { logo: logo, banner: banner };
  }

  /**
   * Build unified graph model combining Obsidian Location articles + Map zones.
   * Priority for parent: Obsidian frontmatter `parent` overrides Map `parentId` if both exist.
   */
  function buildUnifiedLocationsModel(articles, options) {
    options = options || {};
    var includeMapOnly = !!options.includeMapOnly;
    var mapData = getMapData();
    var mapZones = (mapData && Array.isArray(mapData.zones)) ? mapData.zones : [];
    var zonesById = {};
    mapZones.forEach(function (z) { if (z && z.id) zonesById[z.id] = z; });

    var nodes = [];
    var byKey = {};
    var byZoneId = {};

    // 1. Add all Obsidian Location articles
    if (articles && typeof articles === 'object') {
      for (var ak in articles) {
        if (!Object.prototype.hasOwnProperty.call(articles, ak)) continue;
        var art = articles[ak];
        if (!isLocationArticleObj(art)) continue;

        var key = normKey(art.title);
        if (!key || byKey[key]) continue;
        var meta = art.metadata || {};
        var mapMatch = findLocationOnMap(art);
        var typeInfo = getLocationTypeInfo(meta, mapMatch);
        var nodeFillColor = (mapMatch && mapMatch.fillColor) ? mapMatch.fillColor : (typeInfo.category === 'state' ? '#d6bf2e' : '#137342');
        var titles = parseLocationTitles(meta, nodeFillColor);
        var media = resolveRawLocationMedia(meta, mapMatch);
        var owners = splitMetaList(meta.owner || meta.owners || meta['власник'] || meta['власники'] || meta['кому належить'] || '').map(parseWikiLinkRef).filter(function (r) { return !!r.target; });
        var residents = splitMetaList(meta.residents || meta['мешканці'] || '').map(parseWikiLinkRef).filter(function (r) { return !!r.target; });
        var explicitParentRaw = String(meta.parent || meta['належить до'] || meta['держава'] || meta.state || '').trim();
        var explicitParent = explicitParentRaw ? parseWikiLinkRef(explicitParentRaw).target : '';

        var node = {
          id: key,
          title: art.title,
          hasArticle: true,
          article: art,
          meta: meta,
          mapMatch: mapMatch,
          mapId: (mapMatch && mapMatch.id) ? mapMatch.id : '',
          typeInfo: typeInfo,
          titles: titles,
          owners: owners,
          residents: residents,
          builtYear: extractBuiltYear(meta),
          builtRaw: String(meta.built || meta.build_date || meta.founded || meta.date || meta['дата побудови'] || '').trim(),
          altName: String(meta.alt_name || meta.subtitle || meta.native_name || meta['підназва'] || meta['альтернативна назва'] || '').trim(),
          oldName: String(meta.old_name || meta.former_name || meta.previous_name || meta['стара назва'] || meta['колишня назва'] || '').trim(),
          logo: media.logo,
          banner: media.banner,
          fillColor: nodeFillColor,
          mcCoords: (mapMatch && mapMatch.mcCoords) ? mapMatch.mcCoords : null,
          areaBlocks: (mapMatch && mapMatch.areaBlocks) ? mapMatch.areaBlocks : 0,
          areaChunks: (mapMatch && mapMatch.areaChunks) ? mapMatch.areaChunks : 0,
          explicitParent: explicitParent,
          parentId: null,
          childrenIds: [],
          totalDescendants: 0
        };

        byKey[key] = node;
        nodes.push(node);
        if (node.mapId) byZoneId[node.mapId] = node;
      }
    }

    // 2. Optionally include Map-only zones without Obsidian articles
    if (includeMapOnly) {
      mapZones.forEach(function (z) {
        if (!z || !z.id || byZoneId[z.id]) return;
        var zName = cleanName(z.name);
        if (!zName) return;
        var zKey = normKey(zName);
        if (byKey[zKey]) {
          if (!byKey[zKey].mapId) {
            byKey[zKey].mapId = z.id;
            byZoneId[z.id] = byKey[zKey];
          }
          return;
        }
        var mm = buildMatchInfo('zone', z, mapData);
        var typeInfo = getLocationTypeInfo({}, mm);
        var node = {
          id: 'map:' + z.id,
          title: zName,
          hasArticle: false,
          article: null,
          meta: {},
          mapMatch: mm,
          mapId: z.id,
          typeInfo: typeInfo,
          titles: [],
          owners: [],
          residents: [],
          builtYear: null,
          builtRaw: '',
          altName: '',
          oldName: '',
          logo: '',
          banner: mm.bannerPath || '',
          fillColor: mm.fillColor || '#4b5563',
          mcCoords: mm.mcCoords,
          areaBlocks: mm.areaBlocks,
          areaChunks: mm.areaChunks,
          explicitParent: '',
          parentId: null,
          childrenIds: [],
          totalDescendants: 0
        };
        byKey[node.id] = node;
        byZoneId[z.id] = node;
        nodes.push(node);
      });
    }

    // 3. Resolve parent-child relationships (Obsidian explicitParent wins; fallback to Map parentId)
    nodes.forEach(function (n) {
      var targetParent = null;
      if (n.explicitParent) {
        var pk = normKey(n.explicitParent);
        if (byKey[pk]) {
          targetParent = byKey[pk];
        } else {
          // Match by map zone name if parent is map-only
          for (var zi = 0; zi < mapZones.length; zi++) {
            if (normKey(mapZones[zi].name) === pk && byZoneId[mapZones[zi].id]) {
              targetParent = byZoneId[mapZones[zi].id];
              break;
            }
          }
        }
      } else if (n.mapMatch && n.mapMatch.item && n.mapMatch.item.parentId) {
        var mpId = n.mapMatch.item.parentId;
        if (byZoneId[mpId]) {
          targetParent = byZoneId[mpId];
        } else if (zonesById[mpId]) {
          var pz = zonesById[mpId];
          var pzLinkKey = pz.link ? normKey(pz.link) : '';
          var pzNameKey = normKey(pz.name);
          targetParent = byKey[pzLinkKey] || byKey[pzNameKey] || null;
        }
      }

      if (targetParent && targetParent.id !== n.id) {
        n.parentId = targetParent.id;
      }
    });

    // Guard against cycles
    nodes.forEach(function (n) {
      if (!n.parentId) return;
      var visited = {};
      visited[n.id] = true;
      var curr = n.parentId;
      while (curr) {
        if (visited[curr]) {
          n.parentId = null;
          break;
        }
        visited[curr] = true;
        curr = byKey[curr] ? byKey[curr].parentId : null;
      }
    });

    // Populate childrenIds
    nodes.forEach(function (n) {
      if (n.parentId && byKey[n.parentId]) {
        byKey[n.parentId].childrenIds.push(n.id);
      }
    });

    // Sort children deterministically (states/regions first, then Ukrainian alphabet)
    var catWeight = { state: 0, region: 1, settlement: 2, structure: 3 };
    nodes.forEach(function (n) {
      n.childrenIds.sort(function (a, b) {
        var na = byKey[a], nb = byKey[b];
        var wa = catWeight[na.typeInfo.category] !== undefined ? catWeight[na.typeInfo.category] : 9;
        var wb = catWeight[nb.typeInfo.category] !== undefined ? catWeight[nb.typeInfo.category] : 9;
        if (wa !== wb) return wa - wb;
        return na.title.localeCompare(nb.title, 'uk');
      });
    });

    // Compute totalDescendants
    function countDesc(id, guard) {
      if (guard > 20) return 0;
      var node = byKey[id];
      if (!node || !node.childrenIds.length) return 0;
      var total = 0;
      node.childrenIds.forEach(function (cid) {
        total += 1 + countDesc(cid, guard + 1);
      });
      return total;
    }
    nodes.forEach(function (n) {
      n.totalDescendants = countDesc(n.id, 0);
    });

    // Collect distinct sorted years & types
    var yearSet = {};
    var typeSet = {};
    nodes.forEach(function (n) {
      if (n.builtYear !== null) yearSet[n.builtYear] = true;
      if (n.typeInfo && n.typeInfo.label) typeSet[n.typeInfo.label] = true;
    });
    var years = Object.keys(yearSet).map(function (y) { return parseInt(y, 10); }).sort(function (a, b) { return a - b; });
    var types = Object.keys(typeSet).sort(function (a, b) { return a.localeCompare(b, 'uk'); });

    return {
      nodes: nodes,
      byKey: byKey,
      byZoneId: byZoneId,
      years: years,
      types: types
    };
  }

  function getLocationChildren(locTitle, articles) {
    var model = buildUnifiedLocationsModel(articles, { includeMapOnly: true });
    var key = normKey(locTitle);
    var node = model.byKey[key];
    if (!node || !node.childrenIds.length) return [];
    return node.childrenIds.map(function (cid) { return model.byKey[cid]; }).filter(Boolean);
  }

  global.PMZLocationMap = {
    getMapData: getMapData,
    findLocationOnMap: findLocationOnMap,
    getTierLabel: getTierLabel,
    getTierShort: getTierShort,
    toWikiIconPath: toWikiIconPath,
    createMiniMap: createMiniMap,
    parseWikiLinkRef: parseWikiLinkRef,
    extractBuiltYear: extractBuiltYear,
    getLocationTypeInfo: getLocationTypeInfo,
    parseLocationTitles: parseLocationTitles,
    getPlayerTitlesFromLocations: getPlayerTitlesFromLocations,
    buildUnifiedLocationsModel: buildUnifiedLocationsModel,
    getLocationChildren: getLocationChildren,
    buildTitlePlateHtml: buildTitlePlateHtml,
    extractColorSuffix: extractColorSuffix,
    normalizeHexColor: normalizeHexColor
  };
})(window);

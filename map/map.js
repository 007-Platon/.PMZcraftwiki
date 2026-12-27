/**
 * PMZ Server Map - Interactive Viewer & Editor Engine (V2 - Chunks / Tiles & Unified Geometry)
 * High performance chunk/tile-based renderer (Google Maps style)
 * Crisp 20x40 Minecraft banners, unified pixel zones with outer borders, robust eraser & exact server locations.
 */

(function () {
  'use strict';

  // --- Constants & Config ---
  const DEFAULT_ORIGIN_X = -9728;
  const DEFAULT_ORIGIN_Z = -5632;
  const STORAGE_KEY = 'pmz_map_user_data_v3';

  let MAP_WIDTH = 14848;
  let MAP_HEIGHT = 11776;
  let TILE_SIZE = 512;
  let TILE_COLS = Math.ceil(MAP_WIDTH / TILE_SIZE); // 29
  let TILE_ROWS = Math.ceil(MAP_HEIGHT / TILE_SIZE); // 23
  let BASE_TILE_SET = null; // Optional Set<"c_r"> from tiles_manifest.js to skip missing void tiles

  function applyBaseTilesManifest(manifest) {
    if (!manifest || typeof manifest !== 'object') return;
    if (manifest.width > 0 && manifest.height > 0) {
      MAP_WIDTH = Math.round(manifest.width);
      MAP_HEIGHT = Math.round(manifest.height);
    }
    if (manifest.tileSize > 0) {
      TILE_SIZE = Math.round(manifest.tileSize);
    }
    TILE_COLS = Math.ceil(MAP_WIDTH / TILE_SIZE);
    TILE_ROWS = Math.ceil(MAP_HEIGHT / TILE_SIZE);
    if (Array.isArray(manifest.tiles) && manifest.tiles.length > 0) {
      BASE_TILE_SET = new Set(manifest.tiles);
    } else {
      BASE_TILE_SET = null;
    }
  }
  applyBaseTilesManifest(window.PMZ_TILES_MANIFEST);

  const BUILTIN_ICONS = [
    { id: 'point', name: 'Точка мапи', url: '' },
    { id: 'star', name: 'Зірка маяка', url: '' },
    { id: 'images/banners/GottLand.png', name: 'GottLand', url: '../images/banners/GottLand.png' },
    { id: 'images/banners/Honeyby.png', name: 'Honeyby', url: '../images/banners/Honeyby.png' },
    { id: 'images/banners/MagicVillage.png', name: 'Magic Village', url: '../images/banners/MagicVillage.png' },
    { id: 'images/banners/Mudchester.png', name: 'Mudchester', url: '../images/banners/Mudchester.png' },
    { id: 'images/banners/PRDNR.png', name: 'ПРДНР', url: '../images/banners/PRDNR.png' },
    { id: 'images/banners/SeloMiskTypu.png', name: 'Село міськ. типу', url: '../images/banners/SeloMiskTypu.png' },
    { id: 'images/banners/ZoryanFlag.png', name: 'Зорян', url: '../images/banners/ZoryanFlag.png' }
  ];

  function normalizeIconPath(icon) {
    if (!icon) return '';
    let s = String(icon).trim().replace(/\\/g, '/');
    if (s === 'point' || s === 'star') return s;
    if (/^(https?:|data:)/i.test(s)) return s;
    s = s.replace(/^\.\.\//, '').replace(/^\/+/, '');
    if (s === 'icons/HoneyVillage1.png' || s === 'map/icons/HoneyVillage1.png') return 'images/banners/Honeyby.png';
    if (s === 'icons/MagicVillage1.png' || s === 'map/icons/MagicVillage1.png') return 'images/banners/MagicVillage.png';
    if (s === 'icons/MudVillage1.png' || s === 'map/icons/MudVillage1.png') return 'images/banners/Mudchester.png';
    s = s.replace(/^(?:map\/)?icons\/(?!mc\/)/i, 'images/banners/');
    return s;
  }

  // --- Level of Detail (LoD) Configuration ---
  const TIER_CONFIG = {
    state: {
      id: 'state',
      name: 'Держава / Альянс',
      label: 'Держава',
      iconUrl: 'icons/mc/golden_helmet.png',
      badge: '<img src="icons/mc/golden_helmet.png" class="mc-icon" alt=""> Держава',
      icon: '<img src="icons/mc/golden_helmet.png" class="mc-icon" alt="">',
      minZoom: 0.04,
      maxZoom: 1.8,
      priority: 1
    },
    province: {
      id: 'province',
      name: 'Область / Регіон',
      label: 'Область',
      iconUrl: 'icons/mc/filled_map.png',
      badge: '<img src="icons/mc/filled_map.png" class="mc-icon" alt=""> Область',
      icon: '<img src="icons/mc/filled_map.png" class="mc-icon" alt="">',
      minZoom: 0.5,
      maxZoom: 3.8,
      priority: 2
    },
    city: {
      id: 'city',
      name: 'Місто / Поселення',
      label: 'Місто',
      iconUrl: 'icons/mc/bell.png',
      badge: '<img src="icons/mc/bell.png" class="mc-icon" alt=""> Місто',
      icon: '<img src="icons/mc/bell.png" class="mc-icon" alt="">',
      minZoom: 0.85,
      maxZoom: 9.0,
      independentMinZoom: 0.04, // Independent cities appear alongside states at global zoom!
      priority: 3
    },
    district: {
      id: 'district',
      name: 'Район / База / Аванпост',
      label: 'Район',
      iconUrl: 'icons/mc/campfire.png',
      badge: '<img src="icons/mc/campfire.png" class="mc-icon" alt=""> Район',
      icon: '<img src="icons/mc/campfire.png" class="mc-icon" alt="">',
      minZoom: 2.2,
      maxZoom: 16.0,
      priority: 4
    },
    house: {
      id: 'house',
      name: 'Дім / Споруда',
      label: 'Дім',
      iconUrl: 'icons/mc/bricks.png',
      badge: '<img src="icons/mc/bricks.png" class="mc-icon" alt=""> Дім',
      icon: '<img src="icons/mc/bricks.png" class="mc-icon" alt="">',
      minZoom: 4.5,
      maxZoom: 32.0,
      independentMinZoom: 3.0,
      priority: 5
    }
  };

  // --- State ---
  const state = {
    mode: 'view', // 'view' | 'edit'
    tool: 'select', // 'select' | 'marker' | 'pixel-poly' | 'brush' | 'eraser'
    snapGrid: true,
    brushSize: 1, // blocks (default 1 pixel/block)
    lastBrushPos: null,

    // Dynamic Zoom / Level of Detail (LoD) Filters
    layers: {
      autoZoom: true,
      forceShowAll: false,
      showStates: true,
      showProvinces: true,
      showCities: true,
      showDistricts: true,
      showHouses: true,
      showCitiesOverProvinces: false,
      showPinnedOnly: false,
      objectListFilterTier: 'all'
    },

    viewport: {
      x: 9300, // center on populated area
      y: 5600,
      zoom: 0.55,
      minZoom: 0.04,
      maxZoom: 32.0
    },

    data: {
      version: 2,
      mapName: 'PMZ Server Map',
      originX: DEFAULT_ORIGIN_X,
      originZ: DEFAULT_ORIGIN_Z,
      settings: {
        chunkGrid: false,
        showLabels: true,
        showZones: true,
        showMarkers: true,
        fontFamily: 'MinecraftSeven',
        fontSize: 14,
        labelShadow: true
      },
      markers: [],
      zones: []
    },

    // Tile management
    overviewImg: null,
    overviewLoaded: false,
    isCustomMap: false,
    customMapImg: null,
    customMapUrl: null,
    customMapFile: null, // lightweight disk File handle kept for full-res PNG export
    customMapWidth: 0,
    customMapHeight: 0,
    customTileSize: 1024,
    customMapSlicing: false,
    customOverviewLow: null, // <= 1024px GPU mipmap for far zoom-out (Canvas or Image)
    customOverviewMid: null, // <= 2048px GPU mipmap for medium zoom (Canvas or Image)
    customOverviewCanvas: null, // alias to customOverviewMid
    customOverviewLowBlob: null,
    customOverviewMidBlob: null,
    customOverviewLowUrl: null,
    customOverviewMidUrl: null,
    customTileBlobs: new Map(), // key: "col_row" -> PNG Blob (for instant .pmzmap export / folder write)
    customTileBlobUrls: new Map(), // key: "col_row" -> "blob:..." independent lossless PNG
    customTileCache: new Map(), // key: "col_row" -> decoded HTMLImageElement (bounded LRU)
    customTileLoading: new Set(),
    customMapGeneration: 0,
    lastZoomTime: -1000,
    zoomIdleTimer: null,
    tileCache: new Map(), // key: "col_row" -> Image
    tileLoading: new Set(),
    collapsedTreeNodes: new Set(),

    selectedId: null,
    selectedIds: new Set(),
    hoveredId: null,
    hoveredPart: null,
    hoveredVertexIdx: -1,

    isDragging: false,
    dragStart: { x: 0, y: 0 },
    dragTarget: null,
    dragTargetId: null,
    dragInitialPos: null,

    // Temp drawing states
    drawingPolygon: null,
    drawingBrush: false,
    mouseScreenPos: { x: -100, y: -100 },

    loadedIcons: {},
    undoStack: [],
    redoStack: []
  };

  // --- DOM Elements ---
  const els = {
    canvas: document.getElementById('mapCanvas'),
    ctx: null,
    viewportContainer: document.getElementById('viewport-container'),

    btnModeView: document.getElementById('btn-mode-view'),
    btnModeEdit: document.getElementById('btn-mode-edit'),
    btnToggleSearch: document.getElementById('btn-toggle-search'),
    searchContainer: document.getElementById('search-container'),
    searchInput: document.getElementById('search-input'),
    searchResults: document.getElementById('search-results'),

    btnExportMenu: document.getElementById('btn-export-menu'),
    dropdownExport: document.getElementById('dropdown-export'),
    optExportFullPng: document.getElementById('opt-export-full-png'),
    optExportCleanPng: document.getElementById('opt-export-clean-png'),
    optExportZone: document.getElementById('opt-export-zone'),
    optExportJson: document.getElementById('opt-export-json'),

    btnImportMenu: document.getElementById('btn-import-menu'),
    dropdownImport: document.getElementById('dropdown-import'),
    optImportZone: document.getElementById('opt-import-zone'),
    optImportJson: document.getElementById('opt-import-json'),
    optImportMapImage: document.getElementById('opt-import-map-image'),
    optResetDefault: document.getElementById('opt-reset-default'),

    dropdownLayers: document.getElementById('dropdown-layers'),
    btnLayersMenu: document.getElementById('btn-layers-menu'),
    layersDropdownMenu: document.getElementById('layers-dropdown-menu'),
    layerAutoZoom: document.getElementById('layer-auto-zoom'),
    layerShowStates: document.getElementById('layer-show-states'),
    layerShowProvinces: document.getElementById('layer-show-provinces'),
    layerShowCities: document.getElementById('layer-show-cities'),
    layerShowDistricts: document.getElementById('layer-show-districts'),
    layerShowHouses: document.getElementById('layer-show-houses'),
    layerCitiesOverProvinces: document.getElementById('layer-cities-over-provinces'),
    layerPinnedOnly: document.getElementById('layer-pinned-only'),
    btnLayersHideProvinces: document.getElementById('btn-layers-hide-provinces'),
    btnLayersHideAll: document.getElementById('btn-layers-hide-all'),
    btnLayersShowAll: document.getElementById('btn-layers-show-all'),
    btnLayersReset: document.getElementById('btn-layers-reset'),

    btnHelp: document.getElementById('btn-help'),
    btnSaveBase: document.getElementById('btn-save-base'),
    optExportBaseJs: document.getElementById('opt-export-base-js'),
    optExportPmzmap: document.getElementById('opt-export-pmzmap'),
    optExportBaseTiles: document.getElementById('opt-export-base-tiles'),

    floatingToolbar: document.getElementById('floating-toolbar'),
    toolSelect: document.getElementById('tool-select'),
    toolMarker: document.getElementById('tool-marker'),
    toolPixelPoly: document.getElementById('tool-pixel-poly'),
    toolBrush: document.getElementById('tool-brush'),
    toolEraser: document.getElementById('tool-eraser'),
    toolBucket: document.getElementById('tool-bucket'),
    toolDuplicate: document.getElementById('tool-duplicate'),
    toolbarBrushSize: document.getElementById('toolbar-brush-size'),
    toolGrid: document.getElementById('tool-grid'),
    toolUndo: document.getElementById('tool-undo'),
    toolRedo: document.getElementById('tool-redo'),

    inspectorPanel: document.getElementById('inspector-panel'),
    btnCloseInspector: document.getElementById('btn-close-inspector'),
    panelTitleText: document.getElementById('panel-title-text'),
    objCount: document.getElementById('obj-count'),
    noSelectionMsg: document.getElementById('no-selection-msg'),
    selectionForm: document.getElementById('selection-form'),
    markerControls: document.getElementById('marker-controls'),
    zoneControls: document.getElementById('zone-controls'),

    propName: document.getElementById('prop-name'),
    propNamePreview: document.getElementById('prop-name-preview'),
    propWikiSelect: document.getElementById('prop-wiki-select'),
    propWikiCustom: document.getElementById('prop-wiki-custom'),

    propMarkerFontSize: document.getElementById('prop-marker-font-size'),
    valMarkerFontSize: document.getElementById('val-marker-font-size'),
    propMarkerFixedLabel: document.getElementById('prop-marker-fixed-label'),
    propMarkerBannerSize: document.getElementById('prop-marker-banner-size'),
    valMarkerBannerSize: document.getElementById('val-marker-banner-size'),
    propMarkerFixedBanner: document.getElementById('prop-marker-fixed-banner'),
    propMarkerColor: document.getElementById('prop-marker-color'),
    propMarkerColorHex: document.getElementById('prop-marker-color-hex'),
    propMarkerMcX: document.getElementById('prop-marker-mc-x'),
    propMarkerMcZ: document.getElementById('prop-marker-mc-z'),
    btnRecenterMarkerLabel: document.getElementById('btn-recenter-marker-label'),
    markerIconGrid: document.getElementById('marker-icon-grid'),
    btnUploadCustomIcon: document.getElementById('btn-upload-custom-icon'),

    propZoneFill: document.getElementById('prop-zone-fill'),
    propZoneFillHex: document.getElementById('prop-zone-fill-hex'),
    propZoneOpacity: document.getElementById('prop-zone-opacity'),
    valZoneOpacity: document.getElementById('val-zone-opacity'),
    propZoneBorder: document.getElementById('prop-zone-border'),
    propZoneBorderHex: document.getElementById('prop-zone-border-hex'),
    propZoneBorderWidth: document.getElementById('prop-zone-border-width'),
    valZoneBorderWidth: document.getElementById('val-zone-border-width'),
    propZoneFontSize: document.getElementById('prop-zone-font-size'),
    valZoneFontSize: document.getElementById('val-zone-font-size'),
    zoneIconGrid: document.getElementById('zone-icon-grid'),
    propZoneFixedLabel: document.getElementById('prop-zone-fixed-label'),
    propZoneBannerSize: document.getElementById('prop-zone-banner-size'),
    valZoneBannerSize: document.getElementById('val-zone-banner-size'),
    propZoneFixedBanner: document.getElementById('prop-zone-fixed-banner'),
    propZoneMcX: document.getElementById('prop-zone-mc-x'),
    propZoneMcZ: document.getElementById('prop-zone-mc-z'),
    propBrushSize: document.getElementById('prop-brush-size'),
    btnRecenterLabel: document.getElementById('btn-recenter-label'),
    btnPixelateZone: document.getElementById('btn-pixelate-zone'),
    btnPixelateMulti: document.getElementById('btn-pixelate-multi'),

    // LoD Properties
    propTier: document.getElementById('prop-tier'),
    propTierBadge: document.getElementById('prop-tier-badge'),
    propParent: document.getElementById('prop-parent'),
    propAlwaysVisible: document.getElementById('prop-always-visible'),
    propIsIndependent: document.getElementById('prop-is-independent'),
    propCustomZoomToggle: document.getElementById('prop-custom-zoom-toggle'),
    propCustomZoomFields: document.getElementById('prop-custom-zoom-fields'),
    propCustomMinZoom: document.getElementById('prop-custom-min-zoom'),
    propCustomMaxZoom: document.getElementById('prop-custom-max-zoom'),

    // Layer Controls
    propLayerNumber: document.getElementById('prop-layer-number'),
    btnPropLayerTop: document.getElementById('btn-prop-layer-top'),
    btnPropLayerUp: document.getElementById('btn-prop-layer-up'),
    btnPropLayerDown: document.getElementById('btn-prop-layer-down'),
    btnPropLayerBottom: document.getElementById('btn-prop-layer-bottom'),
    btnLayerTop: document.getElementById('btn-layer-top'),
    btnLayerUp: document.getElementById('btn-layer-up'),
    btnLayerDown: document.getElementById('btn-layer-down'),
    btnLayerBottom: document.getElementById('btn-layer-bottom'),

    btnExportZone: document.getElementById('btn-export-zone'),
    btnDuplicateSelected: document.getElementById('btn-duplicate-selected'),
    btnMoveSelected: document.getElementById('btn-move-selected'),
    btnDeleteSelected: document.getElementById('btn-delete-selected'),
    btnMergeZones: document.getElementById('btn-merge-zones'),
    btnDeleteSelectedMulti: document.getElementById('btn-delete-selected-multi'),
    btnExportMulti: document.getElementById('btn-export-multi'),
    btnDuplicateMulti: document.getElementById('btn-duplicate-multi'),
    toolMerge: document.getElementById('tool-merge'),
    multiSelectionBox: document.getElementById('multi-selection-box'),
    multiSelectionTitle: document.getElementById('multi-selection-title'),

    filterObjectsInput: document.getElementById('filter-objects-input'),
    btnTreeExpandAll: document.getElementById('btn-tree-expand-all'),
    btnTreeCollapseAll: document.getElementById('btn-tree-collapse-all'),
    btnImportZoneTab: document.getElementById('btn-import-zone-tab'),
    objectsTierFilters: document.getElementById('objects-tier-filters'),
    inspectorObjectList: document.getElementById('inspector-object-list'),

    settingMapName: document.getElementById('setting-map-name'),
    settingOriginX: document.getElementById('setting-origin-x'),
    settingOriginZ: document.getElementById('setting-origin-z'),
    settingShowLabels: document.getElementById('setting-show-labels'),
    settingShowZones: document.getElementById('setting-show-zones'),
    settingShowMarkers: document.getElementById('setting-show-markers'),
    settingChunkGrid: document.getElementById('setting-chunk-grid'),
    settingLabelShadow: document.getElementById('setting-label-shadow'),
    btnLoadCustomMap: document.getElementById('btn-load-custom-map'),
    btnResetMapSettings: document.getElementById('btn-reset-map-settings'),

    hudCoordinates: document.getElementById('hud-coordinates'),
    hudZoomText: document.getElementById('hud-zoom-text'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomFit: document.getElementById('btn-zoom-fit'),
    btnZoomCenter: document.getElementById('btn-zoom-center'),

    minimapBox: document.getElementById('minimap-box'),
    minimapCanvas: document.getElementById('minimapCanvas'),
    minimapToggle: document.getElementById('minimap-toggle'),

    infoCard: document.getElementById('info-card'),
    infoCardTitle: document.getElementById('info-card-title'),
    infoCardCoords: document.getElementById('info-card-coords'),
    infoCardLinkContainer: document.getElementById('info-card-link-container'),
    infoCardLinkBtn: document.getElementById('info-card-link-btn'),
    infoCardLinkText: document.getElementById('info-card-link-text'),
    infoCardClose: document.getElementById('info-card-close'),

    fileImportJson: document.getElementById('file-import-json'),
    fileImportZone: document.getElementById('file-import-zone'),
    fileImportImage: document.getElementById('file-import-image'),
    fileCustomIcon: document.getElementById('file-custom-icon'),

    modalExport: document.getElementById('modal-export'),
    modalExportClose: document.getElementById('modal-export-close'),
    btnCancelExport: document.getElementById('btn-cancel-export'),
    btnConfirmExport: document.getElementById('btn-confirm-export'),
    exportProgress: document.getElementById('export-progress'),

    modalHelp: document.getElementById('modal-help'),
    modalHelpClose: document.getElementById('modal-help-close'),
    btnCloseHelp: document.getElementById('btn-close-help'),

    modalMove: document.getElementById('modal-move'),
    modalMoveClose: document.getElementById('modal-move-close'),
    btnCancelMove: document.getElementById('btn-cancel-move'),
    btnConfirmMove: document.getElementById('btn-confirm-move'),
    btnMovePickMap: document.getElementById('btn-move-pick-map'),
    moveDeltaX: document.getElementById('move-delta-x'),
    moveDeltaZ: document.getElementById('move-delta-z'),
    moveTargetX: document.getElementById('move-target-x'),
    moveTargetZ: document.getElementById('move-target-z'),

    fileImportJson: document.getElementById('file-import-json'),
    fileImportImage: document.getElementById('file-import-image'),
    fileCustomIcon: document.getElementById('file-custom-icon'),
    toastContainer: document.getElementById('toast-container')
  };

  els.ctx = els.canvas.getContext('2d');
  const minimapCtx = els.minimapCanvas.getContext('2d');

  // --- Utility Functions ---
  function showToast(msg, type = 'normal') {
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
    toast.textContent = msg;
    els.toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 250);
    }, 2800);
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function generateId(prefix = 'obj') {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substr(2, 5)}`;
  }

  function normalizeHexColor(val) {
    if (!val) return null;
    let s = String(val).trim();
    if (!s.startsWith('#')) s = '#' + s;
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    if (/^#[0-9a-fA-F]{6}$/.test(s)) {
      return s.toLowerCase();
    }
    return null;
  }

  function parseHexRgb(hex) {
    let h = (hex || '#ffffff').replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [
      parseInt(h.substring(0, 2), 16) || 0,
      parseInt(h.substring(2, 4), 16) || 0,
      parseInt(h.substring(4, 6), 16) || 0
    ];
  }

  function hexToRgba(hex, alpha) {
    const [r, g, b] = parseHexRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // --- Coordinate Transformations ---
  function screenToWorld(sx, sy) {
    const w = state.viewport.cssWidth || els.canvas.width;
    const h = state.viewport.cssHeight || els.canvas.height;
    return {
      x: state.viewport.x + (sx - w / 2) / state.viewport.zoom,
      y: state.viewport.y + (sy - h / 2) / state.viewport.zoom
    };
  }

  function worldToScreen(wx, wy) {
    const w = state.viewport.cssWidth || els.canvas.width;
    const h = state.viewport.cssHeight || els.canvas.height;
    return {
      x: (wx - state.viewport.x) * state.viewport.zoom + w / 2,
      y: (wy - state.viewport.y) * state.viewport.zoom + h / 2
    };
  }

  function worldToMinecraft(wx, wy) {
    return {
      x: Math.round(state.data.originX + wx),
      z: Math.round(state.data.originZ + wy)
    };
  }

  function minecraftToWorld(mcX, mcZ) {
    return {
      x: mcX - state.data.originX,
      y: mcZ - state.data.originZ
    };
  }

  function snap(val, step = 1) {
    return Math.round(val / step) * step;
  }

  function getBresenhamPoints(x0, y0, x1, y1) {
    const pts = [];
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1;
    let sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    let currX = x0;
    let currY = y0;

    while (true) {
      pts.push({ x: currX, y: currY });
      if (currX === x1 && currY === y1) break;
      let e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        currX += sx;
      }
      if (e2 < dx) {
        err += dx;
        currY += sy;
      }
    }
    return pts;
  }

  function getBrushSize() {
    return state.brushSize || 1;
  }

  function setBrushSize(newSize) {
    state.brushSize = Math.max(1, parseInt(newSize, 10) || 1);
    if (els.toolbarBrushSize && els.toolbarBrushSize.value != state.brushSize) {
      els.toolbarBrushSize.value = String(state.brushSize);
    }
    if (els.propBrushSize && els.propBrushSize.value != state.brushSize) {
      els.propBrushSize.value = String(state.brushSize);
    }
    render();
  }

  // --- History / Undo-Redo (Compressed RLE Snapshots — ~20x smaller & faster!) ---
  function createHistorySnapshot() {
    return JSON.stringify({
      markers: state.data.markers,
      zones: (state.data.zones || []).map(compressZoneForSave),
      settings: state.data.settings,
      originX: state.data.originX,
      originZ: state.data.originZ
    });
  }

  function pushHistoryState() {
    state.undoStack.push(createHistorySnapshot());
    if (state.undoStack.length > 30) state.undoStack.shift();
    state.redoStack = [];
    saveUserData();
  }

  function undo() {
    if (state.undoStack.length === 0) return;
    state.redoStack.push(createHistorySnapshot());
    const prev = JSON.parse(state.undoStack.pop());
    decompressAllZones(prev.zones);
    state.data.markers = prev.markers;
    state.data.zones = prev.zones;
    state.data.settings = prev.settings;
    state.data.originX = prev.originX;
    state.data.originZ = prev.originZ;
    updateInspectorUI();
    render();
    showToast('Дію скасовано');
  }

  function redo() {
    if (state.redoStack.length === 0) return;
    state.undoStack.push(createHistorySnapshot());
    const next = JSON.parse(state.redoStack.pop());
    decompressAllZones(next.zones);
    state.data.markers = next.markers;
    state.data.zones = next.zones;
    state.data.settings = next.settings;
    state.data.originX = next.originX;
    state.data.originZ = next.originZ;
    updateInspectorUI();
    render();
    showToast('Дію повторено');
  }

  // --- Base Map File Persistence (Direct Read/Overwrite of map/base_map_data.js — No localStorage!) ---
  function compressZoneForSave(z) {
    const copy = {};
    Object.keys(z).forEach(k => {
      if (k !== '_cachedEdges' && k !== '_bbox' && k !== 'pixels' && k !== 'pixelSpans') {
        copy[k] = z[k];
      }
    });
    if (z.pixels && z.pixels.length > 0) {
      const cache = ensureZoneCache(z);
      if (cache && !cache.sparse && cache.mask) {
        const spans = [];
        const bw = cache.bw;
        const bh = cache.bh;
        const mask = cache.mask;
        const ox = cache.originX;
        const oy = cache.originY;
        for (let ry = 0; ry < bh; ry++) {
          const rowOff = ry * bw;
          let rx = 0;
          while (rx < bw) {
            if (mask[rowOff + rx] === 1) {
              const startX = rx;
              rx++;
              while (rx < bw && mask[rowOff + rx] === 1) rx++;
              spans.push(oy + ry, ox + startX, rx - startX);
            } else {
              rx++;
            }
          }
        }
        copy.pixelSpans = spans;
      } else {
        copy.pixels = z.pixels;
      }
    } else if (Array.isArray(z.pixelSpans) && z.pixelSpans.length > 0) {
      copy.pixelSpans = z.pixelSpans;
    }
    return copy;
  }

  function decompressZonePixels(z) {
    if (!z) return z;
    if (Array.isArray(z.pixelSpans) && (!z.pixels || z.pixels.length === 0)) {
      const spans = z.pixelSpans;
      const pixels = [];
      for (let i = 0; i + 2 < spans.length; i += 3) {
        const y = spans[i];
        const xStart = spans[i + 1];
        const count = spans[i + 2];
        for (let k = 0; k < count; k++) {
          pixels.push({ x: xStart + k, y: y, w: 1, h: 1 });
        }
      }
      z.pixels = pixels;
      delete z.pixelSpans;
    }
    return z;
  }

  function decompressAllZones(zones) {
    if (Array.isArray(zones)) {
      for (let i = 0; i < zones.length; i++) {
        decompressZonePixels(zones[i]);
      }
    }
  }

  function buildCleanBaseMapData() {
    const cleanZones = (state.data.zones || []).map(compressZoneForSave);
    const cleanMarkers = (state.data.markers || []).map(m => Object.assign({}, m));
    return {
      version: 2,
      savedAt: Date.now(),
      mapName: state.data.mapName || 'PMZ Server Map',
      originX: state.data.originX,
      originZ: state.data.originZ,
      defaultView: {
        x: Math.round(state.viewport.x),
        y: Math.round(state.viewport.y),
        zoom: Number(state.viewport.zoom.toFixed(3))
      },
      settings: Object.assign({}, state.data.settings),
      markers: cleanMarkers,
      zones: cleanZones
    };
  }

  function markUnsavedChanges(dirty) {
    state.hasUnsavedChanges = !!dirty;
    if (els.btnSaveBase) {
      const span = els.btnSaveBase.querySelector('span');
      if (span) span.textContent = dirty ? 'Зберегти*' : 'Зберегти';
    }
  }

  async function saveMapToBase(forcePicker = false) {
    const cleanData = buildCleanBaseMapData();
    const fileContent = `/** PMZ Server Map - Saved Base Map Data (Auto-loaded on startup) */\nwindow.PMZ_BASE_MAP_DATA = ${JSON.stringify(cleanData)};\n`;

    if (typeof window.showSaveFilePicker === 'function') {
      try {
        let handle = forcePicker ? null : state.baseFileHandle;

        if (!handle) {
          // Called directly inside user click gesture (zero prior awaits!)
          handle = await window.showSaveFilePicker({
            id: 'pmz-base-map-data',
            suggestedName: 'base_map_data.js',
            types: [
              {
                description: 'PMZ Base Map File (base_map_data.js)',
                accept: { 'application/javascript': ['.js'] }
              }
            ]
          });
        }

        const writable = await handle.createWritable();
        await writable.write(fileContent);
        await writable.close();

        state.baseFileHandle = handle;
        window.PMZ_BASE_MAP_DATA = cleanData;
        markUnsavedChanges(false);

        if (els.btnSaveBase) {
          els.btnSaveBase.title = `Перезаписати ${handle.name} (Ctrl+S). Shift+клік — вибрати інший файл.`;
        }
        showToast(`Збережено у базовий файл ${handle.name} (${cleanData.zones.length} зон, ${cleanData.markers.length} точок)!`, 'success');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') {
          showToast('Збереження скасовано');
          return;
        }
        // If existing handle lost permission or was moved, clear it so next click can re-pick
        state.baseFileHandle = null;
        console.warn('Direct file overwrite failed, falling back to file download:', err);
      }
    }

    // Fallback for browsers without File System Access API
    const blob = new Blob([fileContent], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'base_map_data.js');
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    window.PMZ_BASE_MAP_DATA = cleanData;
    markUnsavedChanges(false);
    showToast('Завантажено base_map_data.js — замініть ним файл у папці map/!', 'success');
  }

  function saveUserData() {
    // Pure file-based persistence: mark unsaved changes until user clicks "Зберегти" (Ctrl+S)
    markUnsavedChanges(true);
  }

  function isValidMapData(obj) {
    return !!(obj && typeof obj === 'object' && Array.isArray(obj.markers) && Array.isArray(obj.zones));
  }

  function loadInitialData() {
    // Always open directly from the base file (map/base_map_data.js -> window.PMZ_BASE_MAP_DATA)
    if (isValidMapData(window.PMZ_BASE_MAP_DATA)) {
      applyConfig(JSON.parse(JSON.stringify(window.PMZ_BASE_MAP_DATA)));
      markUnsavedChanges(false);
      return;
    }

    // Fallback before first save: default_config.json or clean map
    fetch('default_config.json')
      .then(res => res.json())
      .then(cfg => {
        applyConfig(cfg);
        markUnsavedChanges(false);
      })
      .catch(() => {
        applyConfig({});
        markUnsavedChanges(false);
      });
  }

  function applyConfig(cfg) {
    state.data = Object.assign(state.data, cfg);
    if (cfg.defaultView) {
      state.viewport.x = cfg.defaultView.x || state.viewport.x;
      state.viewport.y = cfg.defaultView.y || state.viewport.y;
      state.viewport.zoom = cfg.defaultView.zoom || state.viewport.zoom;
    }
    finishDataLoad();
  }

  function finishDataLoad() {
    decompressAllZones(state.data.zones);
    ensureObjectTiers(state.data);
    syncMapFromWikiArticles();
    state.data.zones.forEach(z => invalidateZoneCache(z));
    els.settingMapName.value = state.data.mapName || 'PMZ Server Map';
    els.settingOriginX.value = state.data.originX;
    els.settingOriginZ.value = state.data.originZ;
    els.settingShowLabels.checked = state.data.settings.showLabels !== false;
    els.settingShowZones.checked = state.data.settings.showZones !== false;
    els.settingShowMarkers.checked = state.data.settings.showMarkers !== false;
    els.settingChunkGrid.checked = !!state.data.settings.chunkGrid;
    if (els.settingLabelShadow) els.settingLabelShadow.checked = state.data.settings.labelShadow !== false;
    els.toolGrid.classList.toggle('active', !!state.data.settings.chunkGrid);

    syncLayerCheckboxes();
    loadOverviewImage();
    preloadIcons();
    populateWikiDropdown();
    initIconGrid();
    initZoneIconGrid();
    updateInspectorUI();
    applyUrlFocusFromQuery();
    render();
  }

  function syncMapFromWikiArticles() {
    if (!window.WIKI_ARTICLES || typeof window.WIKI_ARTICLES !== 'object') return;
    const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const stripLink = s => {
      const t = String(s || '').trim();
      const m = t.match(/^\[\[([^\]|]+)(?:\|[^\]]+)?\]\]$/);
      return m ? m[1].trim() : t.replace(/^!*\[\[/, '').replace(/\]\]$/, '').trim();
    };

    const locArtByNorm = new Map();
    Object.keys(window.WIKI_ARTICLES).forEach(k => {
      const a = window.WIKI_ARTICLES[k];
      if (!a) return;
      const cat = String(a.category || '').toLowerCase();
      if (cat === 'templates') return;
      const tags = (a.tags || []).map(t => String(t || '').toLowerCase());
      if (cat === 'location' || cat === 'locations' || tags.includes('location') || tags.includes('локація') || tags.includes('локації')) {
        locArtByNorm.set(norm(a.title), a);
      }
    });

    const zones = state.data.zones || [];
    const zoneByLink = new Map();
    const zoneByName = new Map();
    zones.forEach(z => {
      if (!z) return;
      if (!z.link) {
        const matched = locArtByNorm.get(norm(z.name));
        if (matched) z.link = matched.title;
      }
      if (z.link) zoneByLink.set(norm(z.link), z);
      if (z.name && !zoneByName.has(norm(z.name))) zoneByName.set(norm(z.name), z);
    });

    // Apply explicit Obsidian `parent` overrides (Obsidian wins on conflict)
    zones.forEach(z => {
      if (!z) return;
      const art = (z.link ? locArtByNorm.get(norm(z.link)) : null) || locArtByNorm.get(norm(z.name));
      if (!art || !art.metadata) return;
      const m = art.metadata;
      const pRaw = (m.parent || m['належить до'] || m['держава'] || m.state || '').trim();
      if (!pRaw) return;
      const pKey = norm(stripLink(pRaw));
      const pZone = zoneByLink.get(pKey) || zoneByName.get(pKey);
      if (pZone && pZone.id && pZone.id !== z.id && !wouldCreateCycle(z.id, pZone.id)) {
        z.parentId = pZone.id;
      }
    });
  }

  let urlFocusApplied = false;
  function applyUrlFocusFromQuery() {
    if (urlFocusApplied) return;
    urlFocusApplied = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const focusParam = (params.get('focus') || params.get('location') || '').trim();
      const xParam = params.get('x');
      const zParam = params.get('z');
      const zoomParam = parseFloat(params.get('zoom'));

      if (focusParam) {
        const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
        const fKey = norm(focusParam);
        const zone = (state.data.zones || []).find(z =>
          z.id === focusParam || norm(z.link) === fKey || norm(z.name) === fKey
        );
        if (zone) {
          const cache = ensureZoneCache(zone);
          let cx, cy, fitZoom = 2.0;
          const w = state.viewport.cssWidth || window.innerWidth || 1000;
          const h = state.viewport.cssHeight || window.innerHeight || 700;
          if (cache && cache.bbox) {
            const bw = Math.max(40, cache.bbox.maxX - cache.bbox.minX);
            const bh = Math.max(40, cache.bbox.maxY - cache.bbox.minY);
            cx = (cache.bbox.minX + cache.bbox.maxX) / 2;
            cy = (cache.bbox.minY + cache.bbox.maxY) / 2;
            fitZoom = clamp(Math.min((w * 0.55) / bw, (h * 0.55) / bh), 0.75, 5.0);
          } else if (zone.points && zone.points.length >= 3) {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            zone.points.forEach(p => {
              if (p.x < minX) minX = p.x;
              if (p.y < minY) minY = p.y;
              if (p.x > maxX) maxX = p.x;
              if (p.y > maxY) maxY = p.y;
            });
            cx = (minX + maxX) / 2;
            cy = (minY + maxY) / 2;
            fitZoom = clamp(Math.min((w * 0.55) / Math.max(40, maxX - minX), (h * 0.55) / Math.max(40, maxY - minY)), 0.75, 5.0);
          } else {
            const c = zone.labelPos || calculateZoneCenter(zone);
            cx = c.x;
            cy = c.y;
          }
          state.viewport.x = cx;
          state.viewport.y = cy;
          state.viewport.zoom = !isNaN(zoomParam) ? clamp(zoomParam, state.viewport.minZoom, state.viewport.maxZoom) : fitZoom;
          updateZoomText();
          return;
        }

        const marker = (state.data.markers || []).find(m =>
          m.id === focusParam || norm(m.link) === fKey || norm(m.name) === fKey
        );
        if (marker) {
          state.viewport.x = marker.x;
          state.viewport.y = marker.y;
          state.viewport.zoom = !isNaN(zoomParam) ? clamp(zoomParam, state.viewport.minZoom, state.viewport.maxZoom) : 3.0;
          updateZoomText();
          return;
        }
      }

      if (xParam !== null && zParam !== null) {
        const mcX = parseFloat(xParam);
        const mcZ = parseFloat(zParam);
        if (!isNaN(mcX) && !isNaN(mcZ)) {
          const wp = minecraftToWorld(mcX, mcZ);
          state.viewport.x = wp.x;
          state.viewport.y = wp.y;
          state.viewport.zoom = !isNaN(zoomParam) ? clamp(zoomParam, state.viewport.minZoom, state.viewport.maxZoom) : 2.5;
          updateZoomText();
        }
      }
    } catch (e) {}
  }

  function getAssetUrl(path) {
    if (!path) return '';
    const norm = normalizeIconPath(path);
    if (window.MAP_EMBEDDED_ASSETS) {
      if (window.MAP_EMBEDDED_ASSETS[norm]) return window.MAP_EMBEDDED_ASSETS[norm];
      if (window.MAP_EMBEDDED_ASSETS[path]) return window.MAP_EMBEDDED_ASSETS[path];
    }
    if (/^images\//i.test(norm)) {
      return '../' + norm;
    }
    return path;
  }

  // --- Chunk / Tile-Based Image Loading ---
  function getBaseCacheVersionQuery() {
    if (window.location && window.location.protocol === 'file:') return '';
    const v = window.PMZ_TILES_MANIFEST && window.PMZ_TILES_MANIFEST.updatedAt;
    return v ? `?v=${v}` : '';
  }

  function loadOverviewImage() {
    if (state.isCustomMap && (state.customOverviewMid || state.customOverviewLow || state.customMapImg)) {
      state.overviewLoaded = true;
      initMinimap();
      render();
      return;
    }
    state.overviewLoaded = false;

    const startLoad = (srcUrl) => {
      const img = new Image();
      img.onload = () => {
        state.overviewImg = img;
        state.overviewLoaded = true;
        initMinimap();
        render();
      };
      img.onerror = () => {
        console.warn('overview.png not found, falling back to base_map.png');
        const fallback = new Image();
        fallback.onload = () => {
          state.overviewImg = fallback;
          state.overviewLoaded = true;
          initMinimap();
          render();
        };
        fallback.src = `base_map.png${getBaseCacheVersionQuery()}`;
      };
      img.src = srcUrl;
    };

    const isFileProto = (window.location && window.location.protocol === 'file:');
    if (isFileProto) {
      if (window.PMZ_OVERVIEW_DATA_URL) {
        startLoad(window.PMZ_OVERVIEW_DATA_URL);
        return;
      }
      // Load overview_data.js only on file:// so local PNG export stays untainted without bloating web/mobile
      const s = document.createElement('script');
      s.src = 'overview_data.js';
      s.onload = () => startLoad(window.PMZ_OVERVIEW_DATA_URL || 'overview.png');
      s.onerror = () => startLoad('overview.png');
      document.head.appendChild(s);
      return;
    }

    startLoad(`overview.png${getBaseCacheVersionQuery()}`);
  }

  // --- Bounded High-Performance Tile LRU Cache ---
  const MAX_TILE_CACHE = 60;
  const MAX_CONCURRENT_TILE_LOADS = 12;
  const CUSTOM_TILE_SIZE = 1024;
  const CUSTOM_OVERVIEW_LOW_DIM = 1024;
  const CUSTOM_OVERVIEW_MID_DIM = 2048; // Matches overview.png (~13 MB GPU texture, blazing fast!)
  const CUSTOM_TILE_MIN_ZOOM = 0.35; // At 0.35x on 1920x1080 only ~18-24 tiles of 1024x1024 are visible
  const MAX_CUSTOM_TILE_CACHE = 48; // 2x+ worst-case visible tiles -> zero LRU thrashing!
  const MAX_CONCURRENT_CUSTOM_TILE_LOADS = 8;
  const ZOOM_TILE_DEBOUNCE_MS = 100;

  function getCurrentMapSize() {
    if (state.isCustomMap && state.customMapWidth > 0 && state.customMapHeight > 0) {
      return {
        width: state.customMapWidth,
        height: state.customMapHeight
      };
    }
    return { width: MAP_WIDTH, height: MAP_HEIGHT };
  }

  function clearCustomTileImgCache() {
    for (const img of state.customTileCache.values()) {
      if (img) {
        img.onload = null;
        img.onerror = null;
        img.src = '';
      }
    }
    state.customTileCache.clear();
    state.customTileLoading.clear();
  }

  function clearCustomMapResources() {
    state.customMapGeneration++;
    state.customMapSlicing = false;
    clearCustomTileImgCache();
    for (const blobUrl of state.customTileBlobUrls.values()) {
      URL.revokeObjectURL(blobUrl);
    }
    state.customTileBlobUrls.clear();
    state.customTileBlobs.clear();
    if (state.customOverviewLowUrl) {
      URL.revokeObjectURL(state.customOverviewLowUrl);
      state.customOverviewLowUrl = null;
    }
    if (state.customOverviewMidUrl) {
      URL.revokeObjectURL(state.customOverviewMidUrl);
      state.customOverviewMidUrl = null;
    }
    state.customOverviewLowBlob = null;
    state.customOverviewMidBlob = null;
    if (state.customOverviewLow) {
      if (state.customOverviewLow instanceof HTMLCanvasElement) {
        state.customOverviewLow.width = 0;
        state.customOverviewLow.height = 0;
      } else {
        state.customOverviewLow.src = '';
      }
      state.customOverviewLow = null;
    }
    if (state.customOverviewMid) {
      if (state.customOverviewMid instanceof HTMLCanvasElement) {
        state.customOverviewMid.width = 0;
        state.customOverviewMid.height = 0;
      } else {
        state.customOverviewMid.src = '';
      }
      state.customOverviewMid = null;
    }
    state.customOverviewCanvas = null;
    if (state.customMapImg) {
      state.customMapImg.onload = null;
      state.customMapImg.onerror = null;
      state.customMapImg.src = '';
      state.customMapImg = null;
    }
    if (state.customMapUrl) {
      URL.revokeObjectURL(state.customMapUrl);
      state.customMapUrl = null;
    }
    state.customMapFile = null;
    state.customMapWidth = 0;
    state.customMapHeight = 0;
    state.customTileSize = CUSTOM_TILE_SIZE;
  }

  function buildScaledCanvas(src, maxDim, smoothQuality = 'medium') {
    const srcW = src.naturalWidth || src.width;
    const srcH = src.naturalHeight || src.height;
    const maxSide = Math.max(srcW, srcH);
    const scale = maxSide > maxDim ? (maxDim / maxSide) : 1;
    const ow = Math.max(1, Math.round(srcW * scale));
    const oh = Math.max(1, Math.round(srcH * scale));

    const ovCanvas = document.createElement('canvas');
    ovCanvas.width = ow;
    ovCanvas.height = oh;
    const ovCtx = ovCanvas.getContext('2d');
    ovCtx.imageSmoothingEnabled = scale < 1;
    if (scale < 1) ovCtx.imageSmoothingQuality = smoothQuality;
    ovCtx.drawImage(src, 0, 0, ow, oh);
    return ovCanvas;
  }

  function pruneCustomTileCache() {
    while (state.customTileCache.size > MAX_CUSTOM_TILE_CACHE) {
      const oldestKey = state.customTileCache.keys().next().value;
      const oldImg = state.customTileCache.get(oldestKey);
      if (oldImg) {
        oldImg.onload = null;
        oldImg.onerror = null;
        oldImg.src = '';
      }
      state.customTileCache.delete(oldestKey);
    }
  }

  function getCustomTile(col, row) {
    const key = `${col}_${row}`;
    if (state.customTileCache.has(key)) {
      const cached = state.customTileCache.get(key);
      state.customTileCache.delete(key);
      state.customTileCache.set(key, cached);
      return cached;
    }
    const blobUrl = state.customTileBlobUrls.get(key);
    if (!blobUrl || state.customTileLoading.has(key)) return null;
    if (state.customTileLoading.size >= MAX_CONCURRENT_CUSTOM_TILE_LOADS) return null;

    const gen = state.customMapGeneration;
    state.customTileLoading.add(key);
    const img = new Image();
    img.onload = () => {
      state.customTileLoading.delete(key);
      if (gen !== state.customMapGeneration) {
        img.src = '';
        return;
      }
      state.customTileCache.set(key, img);
      pruneCustomTileCache();
      requestRender();
    };
    img.onerror = () => {
      state.customTileLoading.delete(key);
      img.onload = null;
      img.onerror = null;
      img.src = '';
    };
    img.src = blobUrl;
    return null;
  }

  function isCanvasCompletelyVoid(ctx2d, w, h) {
    try {
      const data = ctx2d.getImageData(0, 0, w, h).data;
      const u32 = new Uint32Array(data.buffer);
      const len = u32.length;
      for (let i = 0; i < len; i++) {
        const px = u32[i];
        // Non-transparent AND non-pure-black (#000000) means this tile has real map terrain
        if ((px >>> 24) !== 0 && (px & 0x00ffffff) !== 0) {
          return false;
        }
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function canvasToPngBlob(canvasEl) {
    return new Promise((resolve) => {
      try {
        canvasEl.toBlob((b) => resolve(b || null), 'image/png');
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function sliceCustomMapToTileBlobs(img, gen, onProgress = null) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const tileSize = CUSTOM_TILE_SIZE;
    const cols = Math.ceil(w / tileSize);
    const rows = Math.ceil(h / tileSize);
    const total = cols * rows;
    state.customMapSlicing = true;
    state.customTileSize = tileSize;

    // Encode overviewLow & overviewMid to PNG Blobs once for instant .pmzmap export / folder write
    if (state.customOverviewLow instanceof HTMLCanvasElement) {
      state.customOverviewLowBlob = await canvasToPngBlob(state.customOverviewLow);
    }
    if (state.customOverviewMid instanceof HTMLCanvasElement) {
      state.customOverviewMidBlob = await canvasToPngBlob(state.customOverviewMid);
    }
    if (gen !== state.customMapGeneration) return false;

    let done = 0;
    let skippedVoid = 0;
    const BATCH_SIZE = 8;
    let batch = [];

    try {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (gen !== state.customMapGeneration) return false;
          const sx = c * tileSize;
          const sy = r * tileSize;
          const sw = Math.min(tileSize, w - sx);
          const sh = Math.min(tileSize, h - sy);
          const key = `${c}_${r}`;

          const tc = document.createElement('canvas');
          tc.width = sw;
          tc.height = sh;
          const tCtx = tc.getContext('2d', { willReadFrequently: true });
          tCtx.imageSmoothingEnabled = false;
          tCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

          // Skip 100% pure-black/transparent void tiles (2x faster slicing & smaller .pmzmap!)
          if (isCanvasCompletelyVoid(tCtx, sw, sh)) {
            tc.width = 0;
            tc.height = 0;
            done++;
            skippedVoid++;
            continue;
          }

          batch.push(new Promise((resolve, reject) => {
            try {
              tc.toBlob((blob) => {
                tc.width = 0;
                tc.height = 0;
                if (gen !== state.customMapGeneration) {
                  resolve();
                  return;
                }
                if (blob) {
                  state.customTileBlobs.set(key, blob);
                  state.customTileBlobUrls.set(key, URL.createObjectURL(blob));
                }
                done++;
                resolve();
              }, 'image/png');
            } catch (err) {
              tc.width = 0;
              tc.height = 0;
              reject(err);
            }
          }));

          if (batch.length >= BATCH_SIZE) {
            await Promise.all(batch);
            batch = [];
            if (gen !== state.customMapGeneration) return false;
            if (onProgress) onProgress(done, total);
            if (state.viewport.zoom >= CUSTOM_TILE_MIN_ZOOM) requestRender();
            // Yield a tick so browser stays 100% responsive during one-time slicing
            await new Promise(res => setTimeout(res, 0));
          }
        }
      }
      if (batch.length > 0) {
        await Promise.all(batch);
      }
      if (gen !== state.customMapGeneration) return false;
      if (onProgress) onProgress(total, total);

      // Slicing complete! Free the huge 700MB source HTMLImageElement from RAM immediately!
      state.customMapSlicing = false;
      if (state.customMapImg === img) {
        state.customMapImg.onload = null;
        state.customMapImg.onerror = null;
        state.customMapImg.src = '';
        state.customMapImg = null;
      }
      if (state.customMapUrl) {
        URL.revokeObjectURL(state.customMapUrl);
        state.customMapUrl = null;
      }
      requestRender();
      return true;
    } catch (err) {
      console.warn('Custom map tile slicing failed (tainted or memory):', err);
      state.customMapSlicing = false;
      return false;
    }
  }

  function applyCustomMapImage(img, objUrl = null, file = null) {
    clearTileCache();
    clearCustomMapResources();
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const gen = state.customMapGeneration;

    state.isCustomMap = true;
    state.customMapImg = img;
    state.customMapUrl = objUrl;
    state.customMapFile = file;
    state.customMapWidth = w;
    state.customMapHeight = h;
    state.customTileSize = CUSTOM_TILE_SIZE;

    state.customOverviewMid = buildScaledCanvas(img, CUSTOM_OVERVIEW_MID_DIM, 'medium');
    state.customOverviewLow = buildScaledCanvas(state.customOverviewMid, CUSTOM_OVERVIEW_LOW_DIM, 'medium');
    state.customOverviewCanvas = state.customOverviewMid;
    state.overviewImg = state.customOverviewLow;
    state.overviewLoaded = true;
    initMinimap();
    render();

    if (w > CUSTOM_OVERVIEW_MID_DIM || h > CUSTOM_OVERVIEW_MID_DIM) {
      let progToast = null;
      if (els.toastContainer) {
        progToast = document.createElement('div');
        progToast.className = 'toast show';
        progToast.textContent = 'Нарізка мапи на тайли: 0%...';
        els.toastContainer.appendChild(progToast);
      }
      return sliceCustomMapToTileBlobs(img, gen, (done, total) => {
        if (progToast) {
          const pct = Math.min(99, Math.round((done / total) * 100));
          progToast.textContent = `Нарізка мапи на тайли: ${pct}% (${done}/${total})`;
        }
      }).then((ok) => {
        if (progToast) {
          progToast.classList.remove('show');
          setTimeout(() => progToast.remove(), 250);
        }
        if (ok && gen === state.customMapGeneration) {
          showToast(`Мапу нарізано! (${w}×${h}, ${state.customTileBlobs.size} активних тайлів). Можете зберегти пакет .pmzmap в меню «Експорт»!`, 'success');
        }
        return ok;
      });
    } else {
      // Small map fits 1:1 in customOverviewMid -> encode Blobs for .pmzmap/folder export and free source image
      return Promise.all([
        canvasToPngBlob(state.customOverviewLow),
        canvasToPngBlob(state.customOverviewMid)
      ]).then(([lowB, midB]) => {
        if (gen !== state.customMapGeneration) return false;
        state.customOverviewLowBlob = lowB;
        state.customOverviewMidBlob = midB;
        state.customMapImg = null;
        if (state.customMapUrl) {
          URL.revokeObjectURL(state.customMapUrl);
          state.customMapUrl = null;
        }
        showToast(`Нову мапу встановлено! (${w}×${h})`, 'success');
        return true;
      });
    }
  }

  // --- Binary Pre-Tiled Map Package (.pmzmap) Export & Instant (<0.1s) Import ---
  const PMZMAP_MAGIC = 'PMZMAP01';

  async function buildPmzMapPackageBlob() {
    if (!state.isCustomMap || state.customMapWidth <= 0 || state.customMapHeight <= 0) {
      throw new Error('Спочатку імпортуйте нову мапу (PNG/JPG або .pmzmap)');
    }
    if (state.customMapSlicing) {
      throw new Error('Зачекайте завершення нарізки тайлів мапи...');
    }

    let lowBlob = state.customOverviewLowBlob;
    if (!lowBlob && state.customOverviewLow instanceof HTMLCanvasElement) {
      lowBlob = await canvasToPngBlob(state.customOverviewLow);
      state.customOverviewLowBlob = lowBlob;
    }
    let midBlob = state.customOverviewMidBlob;
    if (!midBlob && state.customOverviewMid instanceof HTMLCanvasElement) {
      midBlob = await canvasToPngBlob(state.customOverviewMid);
      state.customOverviewMidBlob = midBlob;
    }
    if (!lowBlob || !midBlob) {
      throw new Error('Не вдалося отримати оглядові текстури для пакета');
    }

    const tileSize = state.customTileSize || CUSTOM_TILE_SIZE;
    const cols = Math.ceil(state.customMapWidth / tileSize);
    const rows = Math.ceil(state.customMapHeight / tileSize);

    const tileEntries = [];
    const tileBlobs = [];
    for (const [key, blob] of state.customTileBlobs.entries()) {
      const parts = key.split('_');
      const c = parseInt(parts[0], 10);
      const r = parseInt(parts[1], 10);
      if (!isNaN(c) && !isNaN(r) && blob && blob.size > 0) {
        tileEntries.push([c, r, blob.size]);
        tileBlobs.push(blob);
      }
    }

    const meta = {
      version: 1,
      width: state.customMapWidth,
      height: state.customMapHeight,
      tileSize: tileSize,
      cols: cols,
      rows: rows,
      overviewLowLen: lowBlob.size,
      overviewMidLen: midBlob.size,
      tiles: tileEntries
    };

    const encoder = new TextEncoder();
    const magicBytes = encoder.encode(PMZMAP_MAGIC);
    const metaBytes = encoder.encode(JSON.stringify(meta));
    const lenBuf = new ArrayBuffer(4);
    new DataView(lenBuf).setUint32(0, metaBytes.byteLength, true);

    return new Blob([magicBytes, lenBuf, metaBytes, lowBlob, midBlob, ...tileBlobs], {
      type: 'application/octet-stream'
    });
  }

  async function exportPmzMapPackage() {
    closeAllDropdowns();
    try {
      const pkgBlob = await buildPmzMapPackageBlob();
      const sizeMB = (pkgBlob.size / 1048576).toFixed(2);
      const suggested = `pmz_map_${state.customMapWidth}x${state.customMapHeight}.pmzmap`;

      if (typeof window.showSaveFilePicker === 'function') {
        try {
          const handle = await window.showSaveFilePicker({
            id: 'pmz-tiled-map-package',
            suggestedName: suggested,
            types: [{
              description: 'PMZ Pre-Tiled Map Package (.pmzmap)',
              accept: { 'application/octet-stream': ['.pmzmap'] }
            }]
          });
          const writable = await handle.createWritable();
          await writable.write(pkgBlob);
          await writable.close();
          showToast(`Пакет ${handle.name} збережено! (${sizeMB} МБ, ${state.customTileBlobs.size} тайлів)`, 'success');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') {
            showToast('Експорт скасовано');
            return;
          }
        }
      }

      const url = URL.createObjectURL(pkgBlob);
      triggerDownload(url, suggested);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      showToast(`Пакет ${suggested} завантажено! (${sizeMB} МБ, ${state.customTileBlobs.size} тайлів)`, 'success');
    } catch (err) {
      showToast(err.message || 'Помилка створення пакета .pmzmap', 'error');
    }
  }

  async function importPmzMapPackage(file) {
    const t0 = performance.now();
    try {
      const buf = await file.arrayBuffer();
      if (buf.byteLength < 16) throw new Error('Файл пошкоджено або занадто малий');

      const decoder = new TextDecoder();
      const magic = decoder.decode(new Uint8Array(buf, 0, 8));
      if (magic !== PMZMAP_MAGIC) {
        throw new Error('Невірний формат файлу .pmzmap');
      }

      const metaLen = new DataView(buf, 8, 4).getUint32(0, true);
      if (12 + metaLen > buf.byteLength) throw new Error('Пошкоджений заголовок .pmzmap');

      const meta = JSON.parse(decoder.decode(new Uint8Array(buf, 12, metaLen)));
      let offset = 12 + metaLen;

      if (offset + meta.overviewLowLen + meta.overviewMidLen > buf.byteLength) {
        throw new Error('Неповні оглядові дані у .pmzmap');
      }

      const lowBlob = new Blob([new Uint8Array(buf, offset, meta.overviewLowLen)], { type: 'image/png' });
      offset += meta.overviewLowLen;
      const midBlob = new Blob([new Uint8Array(buf, offset, meta.overviewMidLen)], { type: 'image/png' });
      offset += meta.overviewMidLen;

      const lowUrl = URL.createObjectURL(lowBlob);
      const midUrl = URL.createObjectURL(midBlob);

      const loadImg = (u) => new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = u;
      });
      const [lowImg, midImg] = await Promise.all([loadImg(lowUrl), loadImg(midUrl)]);

      clearTileCache();
      clearCustomMapResources();

      state.isCustomMap = true;
      state.customMapWidth = meta.width;
      state.customMapHeight = meta.height;
      state.customTileSize = meta.tileSize || CUSTOM_TILE_SIZE;
      state.customOverviewLow = lowImg;
      state.customOverviewMid = midImg;
      state.customOverviewCanvas = midImg;
      state.customOverviewLowBlob = lowBlob;
      state.customOverviewMidBlob = midBlob;
      state.customOverviewLowUrl = lowUrl;
      state.customOverviewMidUrl = midUrl;
      state.overviewImg = lowImg;
      state.overviewLoaded = true;

      const tileList = Array.isArray(meta.tiles) ? meta.tiles : [];
      for (let i = 0; i < tileList.length; i++) {
        const [c, r, len] = tileList[i];
        if (offset + len > buf.byteLength) break;
        const tBlob = new Blob([new Uint8Array(buf, offset, len)], { type: 'image/png' });
        offset += len;
        const key = `${c}_${r}`;
        state.customTileBlobs.set(key, tBlob);
        state.customTileBlobUrls.set(key, URL.createObjectURL(tBlob));
      }

      initMinimap();
      render();
      const elapsedMs = Math.round(performance.now() - t0);
      showToast(`Пакет мапи завантажено миттєво за ${elapsedMs} мс! (${meta.width}×${meta.height}, ${state.customTileBlobs.size} тайлів)`, 'success');
      return { ok: true, elapsedMs, tiles: state.customTileBlobs.size, width: meta.width, height: meta.height };
    } catch (err) {
      console.error('Import .pmzmap error:', err);
      showToast(`Помилка імпорту .pmzmap: ${err.message || err}`, 'error');
      return { ok: false, error: String(err) };
    }
  }

  // --- Direct Project Folder Overwrite (overview.png + tiles/ + tiles_manifest.js) ---
  async function saveCustomMapToProjectFolder() {
    closeAllDropdowns();
    if (!state.isCustomMap || state.customMapWidth <= 0 || state.customMapHeight <= 0) {
      showToast('Спочатку імпортуйте нову мапу (PNG/JPG або .pmzmap), щоб записати її як постійну основу', 'error');
      return;
    }
    if (state.customMapSlicing) {
      showToast('Дочекайтесь завершення нарізки тайлів мапи...', 'info');
      return;
    }
    if (typeof window.showDirectoryPicker !== 'function') {
      showToast('Ваш браузер не підтримує прямий запис у папку (використовуйте Chrome або Edge, або збережіть пакет .pmzmap)', 'error');
      return;
    }

    let dirHandle = null;
    try {
      dirHandle = await window.showDirectoryPicker({
        id: 'pmz-map-folder',
        mode: 'readwrite'
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        showToast('Оновлення папки скасовано');
      } else {
        showToast(`Не вдалося відкрити папку: ${err.message || err}`, 'error');
      }
      return;
    }

    // Safety check: confirm if index.html is not inside the selected directory
    let hasIndex = false;
    try {
      await dirHandle.getFileHandle('index.html');
      hasIndex = true;
    } catch (e) {}
    if (!hasIndex) {
      if (!confirm(`У папці «${dirHandle.name}» не знайдено index.html. Ви впевнені, що це саме папка map/ вашого сайту?`)) {
        return;
      }
    }

    let progToast = null;
    if (els.toastContainer) {
      progToast = document.createElement('div');
      progToast.className = 'toast show';
      progToast.textContent = 'Запис постійної основи в папку map/...';
      els.toastContainer.appendChild(progToast);
    }

    try {
      // 1. Write overview.png AND overview_data.js (for untainted local file:// reload & export)
      let ovBlob = state.customOverviewMidBlob;
      if (!ovBlob && state.customOverviewMid instanceof HTMLCanvasElement) {
        ovBlob = await canvasToPngBlob(state.customOverviewMid);
      }
      if (ovBlob) {
        const ovHandle = await dirHandle.getFileHandle('overview.png', { create: true });
        const ovW = await ovHandle.createWritable();
        await ovW.write(ovBlob);
        await ovW.close();

        // Also update overview_data.js automatically so local file:// never shows an old overview!
        const ovDataUrl = await new Promise((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.onerror = rej;
          fr.readAsDataURL(ovBlob);
        });
        const ovJsContent = `/** PMZ Server Map - Embedded Overview (Auto-updated on base map save; loaded on file://) */\nwindow.PMZ_OVERVIEW_DATA_URL = ${JSON.stringify(ovDataUrl)};\n`;
        const ovJsHandle = await dirHandle.getFileHandle('overview_data.js', { create: true });
        const ovJsW = await ovJsHandle.createWritable();
        await ovJsW.write(ovJsContent);
        await ovJsW.close();
        window.PMZ_OVERVIEW_DATA_URL = ovDataUrl;
      }

      // 2. Open/create tiles/ subfolder and remove old stale tile_*.png files
      const tilesDir = await dirHandle.getDirectoryHandle('tiles', { create: true });
      const newFileNames = new Set();
      for (const key of state.customTileBlobs.keys()) {
        newFileNames.add(`tile_${key}.png`);
      }

      if (progToast) progToast.textContent = 'Очищення старих тайлів у tiles/...';
      const staleNames = [];
      for await (const [entryName, entryHandle] of tilesDir.entries()) {
        if (entryHandle.kind === 'file' && /^tile_\d+_\d+\.png$/i.test(entryName) && !newFileNames.has(entryName)) {
          staleNames.push(entryName);
        }
      }
      for (const oldName of staleNames) {
        try { await tilesDir.removeEntry(oldName); } catch (e) {}
      }

      // 3. Write all non-empty tile_*.png files
      const entries = Array.from(state.customTileBlobs.entries());
      const total = entries.length;
      const manifestKeys = [];
      for (let i = 0; i < total; i++) {
        const [key, blob] = entries[i];
        manifestKeys.push(key);
        const fh = await tilesDir.getFileHandle(`tile_${key}.png`, { create: true });
        const wr = await fh.createWritable();
        await wr.write(blob);
        await wr.close();
        if (progToast && (i % 6 === 0 || i === total - 1)) {
          const pct = Math.round(((i + 1) / Math.max(1, total)) * 100);
          progToast.textContent = `Запис тайлів у map/tiles/: ${pct}% (${i + 1}/${total})`;
        }
      }

      // 4. Write tiles_manifest.js with dynamic dimensions, active tiles list & cache-busting updatedAt
      const tileSize = state.customTileSize || CUSTOM_TILE_SIZE;
      const manifestObj = {
        version: 1,
        updatedAt: Date.now(),
        width: state.customMapWidth,
        height: state.customMapHeight,
        tileSize: tileSize,
        cols: Math.ceil(state.customMapWidth / tileSize),
        rows: Math.ceil(state.customMapHeight / tileSize),
        tiles: manifestKeys
      };
      const manifestJs = `/** PMZ Server Map - Base Tiles Manifest (Auto-loaded on startup) */\nwindow.PMZ_TILES_MANIFEST = ${JSON.stringify(manifestObj)};\n`;
      const mHandle = await dirHandle.getFileHandle('tiles_manifest.js', { create: true });
      const mW = await mHandle.createWritable();
      await mW.write(manifestJs);
      await mW.close();

      window.PMZ_TILES_MANIFEST = manifestObj;
      applyBaseTilesManifest(manifestObj);

      if (progToast) {
        progToast.classList.remove('show');
        setTimeout(() => progToast.remove(), 250);
      }
      showToast(`Постійну основу оновлено в папці ${dirHandle.name}/! (${manifestObj.width}×${manifestObj.height}, ${total} тайлів). Тепер після F5 відкриватиметься нова мапа!`, 'success');
    } catch (err) {
      if (progToast) {
        progToast.classList.remove('show');
        setTimeout(() => progToast.remove(), 250);
      }
      console.error('Save base tiles to folder error:', err);
      showToast(`Помилка запису в папку: ${err.message || err}`, 'error');
    }
  }

  function pruneTileCache() {
    while (state.tileCache.size > MAX_TILE_CACHE) {
      const oldestKey = state.tileCache.keys().next().value;
      const oldImg = state.tileCache.get(oldestKey);
      if (oldImg) {
        oldImg.onload = null;
        oldImg.onerror = null;
        oldImg.src = ''; // Immediately releases decoded texture from GPU/RAM
      }
      state.tileCache.delete(oldestKey);
    }
  }

  function clearTileCache() {
    for (const [key, img] of state.tileCache.entries()) {
      img.onload = null;
      img.onerror = null;
      img.src = '';
    }
    state.tileCache.clear();
  }

  function getTile(col, row) {
    const key = `${col}_${row}`;
    if (BASE_TILE_SET && !BASE_TILE_SET.has(key)) return null;
    if (state.tileCache.has(key)) {
      // Re-insert to mark as MRU (Most Recently Used)
      const img = state.tileCache.get(key);
      state.tileCache.delete(key);
      state.tileCache.set(key, img);
      return img;
    }

    if (!state.tileLoading.has(key)) {
      if (state.tileLoading.size >= MAX_CONCURRENT_TILE_LOADS) {
        return null;
      }
      state.tileLoading.add(key);
      const img = new Image();
      img.onload = () => {
        state.tileLoading.delete(key);
        state.tileCache.set(key, img);
        pruneTileCache();
        requestRender();
      };
      img.onerror = () => {
        state.tileLoading.delete(key);
        img.onload = null;
        img.onerror = null;
        img.src = '';
      };
      img.src = `tiles/tile_${col}_${row}.png${getBaseCacheVersionQuery()}`;
    }

    return null;
  }

  function preloadIcons() {
    BUILTIN_ICONS.forEach(icon => {
      const norm = normalizeIconPath(icon.url);
      if (norm && !state.loadedIcons[norm]) {
        const img = new Image();
        img.src = getAssetUrl(norm);
        img.onload = () => {
          state.loadedIcons[norm] = img;
          requestRender();
        };
      }
    });

    // Also preload built-in Minecraft UI/marker icons
    const extraIcons = [
      'icons/mc/water_bucket.png',
      'icons/mc/map_point.png',
      'icons/mc/nether_star.png'
    ];
    extraIcons.forEach(iconUrl => {
      if (!state.loadedIcons[iconUrl]) {
        const img = new Image();
        img.src = getAssetUrl(iconUrl);
        img.onload = () => {
          state.loadedIcons[iconUrl] = img;
          requestRender();
        };
      }
    });

    state.data.markers.forEach(m => {
      const norm = normalizeIconPath(m.icon);
      if (norm && !state.loadedIcons[norm]) {
        const img = new Image();
        img.src = getAssetUrl(norm);
        img.onload = () => {
          state.loadedIcons[norm] = img;
          requestRender();
        };
      }
    });

    state.data.zones.forEach(z => {
      const norm = normalizeIconPath(z.icon);
      if (norm && !state.loadedIcons[norm]) {
        const img = new Image();
        img.src = getAssetUrl(norm);
        img.onload = () => {
          state.loadedIcons[norm] = img;
          requestRender();
        };
      }
    });
  }

  function populateWikiDropdown() {
    els.propWikiSelect.innerHTML = '<option value="">— Без посилання —</option>';
    if (window.WIKI_ARTICLES && typeof window.WIKI_ARTICLES === 'object') {
      const titles = Object.keys(window.WIKI_ARTICLES).sort();
      titles.forEach(title => {
        const opt = document.createElement('option');
        opt.value = title;
        opt.textContent = title;
        els.propWikiSelect.appendChild(opt);
      });
    }
  }

  function initIconGrid() {
    els.markerIconGrid.innerHTML = '';
    BUILTIN_ICONS.forEach(item => {
      const div = document.createElement('div');
      div.className = 'icon-item';
      div.dataset.iconId = item.id;
      div.title = item.name;

      if (item.url) {
        const img = document.createElement('img');
        img.src = getAssetUrl(item.id);
        img.alt = item.name;
        div.appendChild(img);
      } else {
        const img = document.createElement('img');
        img.className = 'mc-icon';
        img.src = item.id === 'point' ? 'icons/mc/map_point.png' : 'icons/mc/nether_star.png';
        img.alt = item.name;
        img.style.width = '20px';
        img.style.height = '20px';
        div.appendChild(img);
      }

      div.addEventListener('click', () => {
        if (!state.selectedId) return;
        const marker = state.data.markers.find(m => m.id === state.selectedId);
        if (marker) {
          pushHistoryState();
          marker.icon = item.id;
          updateIconGridSelection(item.id);
          render();
        }
      });

      els.markerIconGrid.appendChild(div);
    });
  }

  function updateIconGridSelection(currentIconId) {
    const norm = normalizeIconPath(currentIconId);
    const items = els.markerIconGrid.querySelectorAll('.icon-item');
    items.forEach(el => {
      const elNorm = normalizeIconPath(el.dataset.iconId);
      if (elNorm === norm) {
        el.classList.add('selected');
      } else {
        el.classList.remove('selected');
      }
    });
  }

  function initZoneIconGrid() {
    if (!els.zoneIconGrid) return;
    els.zoneIconGrid.innerHTML = '';

    // "Без банера" item
    const noneDiv = document.createElement('div');
    noneDiv.className = 'icon-item';
    noneDiv.dataset.iconId = '';
    noneDiv.title = 'Без банера';
    const noneImg = document.createElement('img');
    noneImg.className = 'mc-icon';
    noneImg.src = 'icons/mc/barrier.png';
    noneImg.alt = 'Без банера';
    noneImg.style.width = '18px';
    noneImg.style.height = '18px';
    noneDiv.appendChild(noneImg);

    noneDiv.addEventListener('click', () => {
      if (!state.selectedId) return;
      const zone = state.data.zones.find(z => z.id === state.selectedId);
      if (zone) {
        pushHistoryState();
        delete zone.icon;
        updateZoneIconGridSelection('');
        render();
      }
    });
    els.zoneIconGrid.appendChild(noneDiv);

    // Banners from BUILTIN_ICONS
    BUILTIN_ICONS.forEach(item => {
      if (!item.url) return;
      const div = document.createElement('div');
      div.className = 'icon-item';
      div.dataset.iconId = item.id;
      div.title = item.name;

      const img = document.createElement('img');
      img.src = getAssetUrl(item.id);
      img.alt = item.name;
      div.appendChild(img);

      div.addEventListener('click', () => {
        if (!state.selectedId) return;
        const zone = state.data.zones.find(z => z.id === state.selectedId);
        if (zone) {
          pushHistoryState();
          zone.icon = item.id;
          updateZoneIconGridSelection(item.id);
          render();
        }
      });

      els.zoneIconGrid.appendChild(div);
    });
  }

  function updateZoneIconGridSelection(currentIconId) {
    if (!els.zoneIconGrid) return;
    const norm = normalizeIconPath(currentIconId);
    const items = els.zoneIconGrid.querySelectorAll('.icon-item');
    items.forEach(el => {
      const elNorm = normalizeIconPath(el.dataset.iconId);
      if ((!norm && !elNorm) || (norm && elNorm === norm)) {
        el.classList.add('selected');
      } else {
        el.classList.remove('selected');
      }
    });
  }

  // --- Level of Detail (LoD) Visibility Engine ---
  function inferDefaultTier(obj) {
    if (obj.tier && TIER_CONFIG[obj.tier]) return obj.tier;
    const name = (obj.name || '').toLowerCase();
    if (obj.points || obj.pixels) {
      if (name.includes('держав') || name.includes('імпер') || name.includes('республ') || name.includes('союз') || name.includes('пмз')) return 'state';
      if (name.includes('област') || name.includes('провінц') || name.includes('регіон') || name.includes('земля') || name.includes('план')) return 'province';
      if (name.includes('район') || name.includes('квартал') || name.includes('парк')) return 'district';
      if (name.includes('дім') || name.includes('будинок') || name.includes('склад') || name.includes('магазин') || name.includes('хата')) return 'house';
      return 'city';
    } else {
      if (obj.id === 'm-spawn' || name.includes('спавн') || name.includes('столиця') || name.includes('pmz city') || name.includes('місто пмз')) return 'state';
      if (name.includes('дім') || name.includes('будинок') || name.includes('хата')) return 'house';
      if (name.includes('база') || name.includes('аванпост') || name.includes('ферма') || name.includes('маяк') || name.includes('island') || name.includes('острів')) return 'district';
      return 'city';
    }
  }

  function isObjectVisible(obj) {
    if (!obj) return false;

    // In Edit mode, currently selected object(s) must ALWAYS be visible on canvas
    const isSel = state.selectedIds ? state.selectedIds.has(obj.id) : (obj.id === state.selectedId);
    if (state.mode === 'edit' && isSel) return true;

    const tier = obj.tier || inferDefaultTier(obj);

    // 1. Category master checkbox toggles:
    // If a category is turned OFF, ALL objects in it (EVEN PINNED) are hidden!
    if (tier === 'state' && !state.layers.showStates) return false;
    if (tier === 'province' && !state.layers.showProvinces) return false;
    if (tier === 'city' && !state.layers.showCities) return false;
    if (tier === 'district' && !state.layers.showDistricts) return false;
    if (tier === 'house' && !state.layers.showHouses) return false;

    // 2. Special toggle: showCitiesOverProvinces hides provinces completely
    if (state.layers.showCitiesOverProvinces && tier === 'province') {
      return false;
    }

    // 3. If 'showPinnedOnly' filter is on, hide non-pinned
    if (state.layers.showPinnedOnly && !obj.alwaysVisible) {
      return false;
    }

    // 4. Pinned / Always Visible Check (bypasses zoom restrictions, but respects category disable)
    if (obj.alwaysVisible) {
      return true;
    }

    // 5. Force Show All / Disabled Auto-Zoom
    if (state.layers.forceShowAll || !state.layers.autoZoom) {
      return true;
    }

    // 6. Custom zoom range override if defined on the object
    if (obj.customZoom && typeof obj.customZoom.min === 'number' && typeof obj.customZoom.max === 'number') {
      return state.viewport.zoom >= obj.customZoom.min && state.viewport.zoom <= obj.customZoom.max;
    }

    // 7. Dynamic zoom check based on Tier config
    const cfg = TIER_CONFIG[tier] || TIER_CONFIG.city;
    let minZ = cfg.minZoom;
    let maxZ = cfg.maxZoom;

    // Independent objects: independent cities appear at global state level; independent houses appear earlier
    if (obj.isIndependent && cfg.independentMinZoom !== undefined) {
      minZ = cfg.independentMinZoom;
    }

    // If showCitiesOverProvinces is enabled, cities are visible even when zoomed far out
    if (state.layers.showCitiesOverProvinces && tier === 'city') {
      minZ = 0.04;
    }

    return state.viewport.zoom >= minZ && state.viewport.zoom <= maxZ;
  }

  function ensureObjectTiers(data) {
    if (!data) return;
    if (data.markers) {
      data.markers.forEach(m => {
        if (!m.tier) m.tier = inferDefaultTier(m);
        if (m.alwaysVisible === undefined) {
          if (m.id === 'm-spawn' || (m.name && m.name.toLowerCase().includes('спавн'))) {
            m.alwaysVisible = true;
          } else {
            m.alwaysVisible = false;
          }
        }
      });
    }
    if (data.zones) {
      data.zones.forEach(z => {
        if (!z.tier) z.tier = inferDefaultTier(z);
        if (z.alwaysVisible === undefined) z.alwaysVisible = false;
      });
    }
  }

  // --- Render Scheduling (Coalesced 60fps Animation Frame) ---
  let renderRequestId = null;
  function requestRender() {
    if (renderRequestId !== null) return;
    renderRequestId = requestAnimationFrame(() => {
      renderRequestId = null;
      render();
    });
  }

  // --- High-Performance Rendering Engine ---
  function render() {
    const canvas = els.canvas;
    const ctx = els.ctx;
    const dpr = state.viewport.dpr || 1;
    const w = state.viewport.cssWidth || canvas.width;
    const h = state.viewport.cssHeight || canvas.height;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#08080a';
    ctx.fillRect(0, 0, w, h);

    if (!state.overviewLoaded || !state.overviewImg) {
      ctx.fillStyle = '#949ba4';
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Завантаження карти...', w / 2, h / 2);
      return;
    }

    const zoom = state.viewport.zoom;
    const minX = state.viewport.x - (w / 2) / zoom;
    const minY = state.viewport.y - (h / 2) / zoom;
    const maxX = state.viewport.x + (w / 2) / zoom;
    const maxY = state.viewport.y + (h / 2) / zoom;

    ctx.imageSmoothingEnabled = false;

    // 1. Draw Overview / Map image as viewport-cropped lightweight GPU background layer
    const mapSize = getCurrentMapSize();
    const curMapW = mapSize.width;
    const curMapH = mapSize.height;
    let activeOverviewImg = state.overviewImg;
    if (state.isCustomMap) {
      activeOverviewImg = (zoom < 0.16 && state.customOverviewLow)
        ? state.customOverviewLow
        : (state.customOverviewMid || state.customOverviewLow || state.overviewImg);
    }

    // Viewport-cropped 9-arg drawImage prevents huge destination matrices at extreme zoom (up to 32x)
    const visMinX = Math.max(0, minX);
    const visMinY = Math.max(0, minY);
    const visMaxX = Math.min(curMapW, maxX);
    const visMaxY = Math.min(curMapH, maxY);
    if (activeOverviewImg && visMaxX > visMinX && visMaxY > visMinY) {
      const ovSrcW = activeOverviewImg.naturalWidth || activeOverviewImg.width;
      const ovSrcH = activeOverviewImg.naturalHeight || activeOverviewImg.height;
      const scaleToOvX = ovSrcW / curMapW;
      const scaleToOvY = ovSrcH / curMapH;
      const sx = visMinX * scaleToOvX;
      const sy = visMinY * scaleToOvY;
      const sw = (visMaxX - visMinX) * scaleToOvX;
      const sh = (visMaxY - visMinY) * scaleToOvY;
      const dp = worldToScreen(visMinX, visMinY);
      const dw = (visMaxX - visMinX) * zoom;
      const dh = (visMaxY - visMinY) * zoom;
      ctx.drawImage(activeOverviewImg, sx, sy, sw, sh, dp.x, dp.y, dw, dh);
    }

    // 2. If Zoomed in, render visible tiles (server 512x512 tiles OR custom independent 1024x1024 PNG Blob tiles!)
    if (!state.isCustomMap && zoom >= 0.35) {
      const minCol = Math.max(0, Math.floor(minX / TILE_SIZE));
      const maxCol = Math.min(TILE_COLS - 1, Math.floor(maxX / TILE_SIZE));
      const minRow = Math.max(0, Math.floor(minY / TILE_SIZE));
      const maxRow = Math.min(TILE_ROWS - 1, Math.floor(maxY / TILE_SIZE));

      // Prioritize center tiles closest to player's viewport
      const centerCol = (minCol + maxCol) / 2;
      const centerRow = (minRow + maxRow) / 2;
      const tileCoords = [];

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          tileCoords.push({
            c, r,
            dist: (c - centerCol) ** 2 + (r - centerRow) ** 2
          });
        }
      }
      tileCoords.sort((a, b) => a.dist - b.dist);

      for (const { c, r } of tileCoords) {
        const tile = getTile(c, r);
        if (tile && tile.complete && tile.naturalWidth !== 0) {
          const tileWorldX = c * TILE_SIZE;
          const tileWorldY = r * TILE_SIZE;
          const sp = worldToScreen(tileWorldX, tileWorldY);
          const sw = Math.min(TILE_SIZE, MAP_WIDTH - tileWorldX) * zoom;
          const sh = Math.min(TILE_SIZE, MAP_HEIGHT - tileWorldY) * zoom;
          ctx.drawImage(tile, sp.x, sp.y, sw, sh);
        }
      }
    } else if (state.isCustomMap && zoom >= CUSTOM_TILE_MIN_ZOOM && state.customTileBlobUrls.size > 0) {
      const cTileSize = state.customTileSize || CUSTOM_TILE_SIZE;
      const customCols = Math.ceil(curMapW / cTileSize);
      const customRows = Math.ceil(curMapH / cTileSize);
      const minCol = Math.max(0, Math.floor(minX / cTileSize));
      const maxCol = Math.min(customCols - 1, Math.floor(maxX / cTileSize));
      const minRow = Math.max(0, Math.floor(minY / cTileSize));
      const maxRow = Math.min(customRows - 1, Math.floor(maxY / cTileSize));

      const centerCol = (minCol + maxCol) / 2;
      const centerRow = (minRow + maxRow) / 2;
      const tileCoords = [];

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          tileCoords.push({
            c, r,
            dist: (c - centerCol) ** 2 + (r - centerRow) ** 2
          });
        }
      }
      tileCoords.sort((a, b) => a.dist - b.dist);

      const isActivelyZooming = (performance.now() - state.lastZoomTime) < ZOOM_TILE_DEBOUNCE_MS;

      for (const { c, r } of tileCoords) {
        const key = `${c}_${r}`;
        let tile = null;
        if (state.customTileCache.has(key)) {
          tile = state.customTileCache.get(key);
          state.customTileCache.delete(key);
          state.customTileCache.set(key, tile);
        } else if (!isActivelyZooming) {
          tile = getCustomTile(c, r);
        }
        if (tile && tile.complete && tile.naturalWidth !== 0) {
          const tileWorldX = c * cTileSize;
          const tileWorldY = r * cTileSize;
          const sp = worldToScreen(tileWorldX, tileWorldY);
          const sw = Math.min(cTileSize, curMapW - tileWorldX) * zoom;
          const sh = Math.min(cTileSize, curMapH - tileWorldY) * zoom;
          ctx.drawImage(tile, sp.x, sp.y, sw, sh);
        }
      }
    } else if (!state.isCustomMap && zoom < 0.35 && state.tileCache.size > 0) {
      // Zoomed out to full view: free all tile textures from memory immediately!
      clearTileCache();
    } else if (state.isCustomMap && zoom < CUSTOM_TILE_MIN_ZOOM && state.customTileCache.size > 0) {
      // Zoomed out on custom map: free decoded tile Images (tiny Blob URLs stay ready in RAM!)
      clearCustomTileImgCache();
    }

    // 3. Draw 16x16 Chunk Grid (if enabled and zoom >= 0.35)
    if (state.data.settings.chunkGrid && zoom >= 0.35) {
      drawChunkGrid(ctx, minX, minY, maxX, maxY);
    }

    // 4. Draw Zones (with unified pixel clustering & outer border)
    if (state.data.settings.showZones) {
      state.data.zones.forEach(zone => {
        if (!isObjectVisible(zone)) return;
        const isSel = state.selectedIds ? state.selectedIds.has(zone.id) : (zone.id === state.selectedId);
        drawZone(ctx, zone, isSel, zone.id === state.hoveredId);
      });
    }

    // 5. Draw Active Tool Drawing Preview
    drawToolOverlay(ctx);

    // 6. Draw Markers with Viewport Culling
    if (state.data.settings.showMarkers) {
      state.data.markers.forEach(marker => {
        if (!isObjectVisible(marker)) return;
        // Cull off-screen markers (consider point, banner offset, and independent label offset)
        const bOff = marker.bannerOffset || { x: 0, y: 0 };
        const lOff = marker.labelOffset || { x: 0, y: 0 };
        const bx = marker.x + bOff.x;
        const by = marker.y + bOff.y;
        const lx = marker.x + lOff.x;
        const ly = marker.y + lOff.y;
        const pointVisible = !(marker.x < minX - 150 || marker.x > maxX + 150 || marker.y < minY - 150 || marker.y > maxY + 150);
        const bannerVisible = !(bx < minX - 150 || bx > maxX + 150 || by < minY - 150 || by > maxY + 150);
        const labelVisible = !(lx < minX - 150 || lx > maxX + 150 || ly < minY - 150 || ly > maxY + 150);
        if (!pointVisible && !bannerVisible && !labelVisible) return;
        const isSel = state.selectedIds ? state.selectedIds.has(marker.id) : (marker.id === state.selectedId);
        drawMarker(ctx, marker, isSel, marker.id === state.hoveredId);
      });
    }

    // 7. Update Minimap Viewport indicator
    drawMinimapViewport();
  }

  function drawChunkGrid(ctx, minX, minY, maxX, maxY) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;

    const startX = Math.floor(minX / 16) * 16;
    const endX = Math.ceil(maxX / 16) * 16;
    const startY = Math.floor(minY / 16) * 16;
    const endY = Math.ceil(maxY / 16) * 16;

    ctx.beginPath();
    for (let x = startX; x <= endX; x += 16) {
      const p1 = worldToScreen(x, startY);
      const p2 = worldToScreen(x, endY);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    for (let y = startY; y <= endY; y += 16) {
      const p1 = worldToScreen(startX, y);
      const p2 = worldToScreen(endX, y);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // --- Zone Render & Hit-Test Cache (WeakMap: offscreen bitmap + merged Path2D + O(1) mask) ---
  const zoneRenderCache = new WeakMap();
  const MAX_ZONE_MASK_CELLS = 16000000; // 4000x4000 dense mask safety guard

  function updateZoneFillCanvas(cache, fillColor) {
    if (!cache || !cache.mask || !cache.fillCanvas) return;
    const color = fillColor || '#3498db';
    const [r, g, b] = parseHexRgb(color);
    const bw = cache.bw;
    const bh = cache.bh;
    const mask = cache.mask;
    const fCtx = cache.fillCanvas.getContext('2d');
    const imgData = fCtx.createImageData(bw, bh);
    const data = imgData.data;
    const total = bw * bh;

    for (let i = 0; i < total; i++) {
      if (mask[i] === 1) {
        const o = i << 2;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        data[o + 3] = 255;
      }
    }

    fCtx.putImageData(imgData, 0, 0);
    cache.fillCanvasColor = color;
  }

  function ensureZoneCache(zone) {
    if (!zone || !zone.pixels || zone.pixels.length === 0) {
      if (zone) zoneRenderCache.delete(zone);
      return null;
    }

    const existing = zoneRenderCache.get(zone);
    if (existing) return existing;

    const pixels = zone.pixels;
    const len = pixels.length;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let allIntegers = true;

    for (let i = 0; i < len; i++) {
      const p = pixels[i];
      const pw = p.w !== undefined ? p.w : 1;
      const ph = p.h !== undefined ? p.h : 1;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x + pw > maxX) maxX = p.x + pw;
      if (p.y + ph > maxY) maxY = p.y + ph;
      if (allIntegers && (!Number.isInteger(p.x) || !Number.isInteger(p.y) || !Number.isInteger(pw) || !Number.isInteger(ph))) {
        allIntegers = false;
      }
    }

    const bbox = { minX, minY, maxX, maxY };
    const originX = Math.floor(minX);
    const originY = Math.floor(minY);
    const bw = Math.ceil(maxX) - originX;
    const bh = Math.ceil(maxY) - originY;

    // Fast dense path: Uint8Array bitmask + offscreen fillCanvas + merged collinear Path2D
    if (allIntegers && bw > 0 && bh > 0 && (bw * bh) <= MAX_ZONE_MASK_CELLS) {
      const mask = new Uint8Array(bw * bh);
      for (let i = 0; i < len; i++) {
        const p = pixels[i];
        const pw = p.w !== undefined ? p.w : 1;
        const ph = p.h !== undefined ? p.h : 1;
        const x0 = p.x - originX;
        const y0 = p.y - originY;
        const x1 = Math.min(bw, x0 + pw);
        const y1 = Math.min(bh, y0 + ph);
        for (let ry = Math.max(0, y0); ry < y1; ry++) {
          const rowOff = ry * bw;
          for (let rx = Math.max(0, x0); rx < x1; rx++) {
            mask[rowOff + rx] = 1;
          }
        }
      }

      // Build merged collinear exterior border edges directly into a world-space Path2D
      const borderPath = typeof Path2D === 'function' ? new Path2D() : null;
      let edgeCount = 0;

      if (borderPath) {
        // Horizontal exterior edges (top & bottom of each row)
        for (let y = 0; y < bh; y++) {
          const rowOff = y * bw;
          const prevOff = (y - 1) * bw;
          const nextOff = (y + 1) * bw;
          const wyTop = originY + y;
          const wyBot = wyTop + 1;

          // Top boundary runs
          let x = 0;
          while (x < bw) {
            if (mask[rowOff + x] === 1 && (y === 0 || mask[prevOff + x] === 0)) {
              const startX = x;
              x++;
              while (x < bw && mask[rowOff + x] === 1 && (y === 0 || mask[prevOff + x] === 0)) x++;
              borderPath.moveTo(originX + startX, wyTop);
              borderPath.lineTo(originX + x, wyTop);
              edgeCount++;
            } else {
              x++;
            }
          }

          // Bottom boundary runs
          x = 0;
          while (x < bw) {
            if (mask[rowOff + x] === 1 && (y === bh - 1 || mask[nextOff + x] === 0)) {
              const startX = x;
              x++;
              while (x < bw && mask[rowOff + x] === 1 && (y === bh - 1 || mask[nextOff + x] === 0)) x++;
              borderPath.moveTo(originX + startX, wyBot);
              borderPath.lineTo(originX + x, wyBot);
              edgeCount++;
            } else {
              x++;
            }
          }
        }

        // Vertical exterior edges (left & right of each column)
        for (let x = 0; x < bw; x++) {
          const wxLeft = originX + x;
          const wxRight = wxLeft + 1;

          // Left boundary runs
          let y = 0;
          while (y < bh) {
            const idx = y * bw + x;
            if (mask[idx] === 1 && (x === 0 || mask[idx - 1] === 0)) {
              const startY = y;
              y++;
              while (y < bh) {
                const nIdx = y * bw + x;
                if (mask[nIdx] === 1 && (x === 0 || mask[nIdx - 1] === 0)) y++;
                else break;
              }
              borderPath.moveTo(wxLeft, originY + startY);
              borderPath.lineTo(wxLeft, originY + y);
              edgeCount++;
            } else {
              y++;
            }
          }

          // Right boundary runs
          y = 0;
          while (y < bh) {
            const idx = y * bw + x;
            if (mask[idx] === 1 && (x === bw - 1 || mask[idx + 1] === 0)) {
              const startY = y;
              y++;
              while (y < bh) {
                const nIdx = y * bw + x;
                if (mask[nIdx] === 1 && (x === bw - 1 || mask[nIdx + 1] === 0)) y++;
                else break;
              }
              borderPath.moveTo(wxRight, originY + startY);
              borderPath.lineTo(wxRight, originY + y);
              edgeCount++;
            } else {
              y++;
            }
          }
        }
      }

      const fillCanvas = document.createElement('canvas');
      fillCanvas.width = bw;
      fillCanvas.height = bh;

      const cache = {
        sparse: false,
        bbox,
        originX,
        originY,
        bw,
        bh,
        mask,
        fillCanvas,
        fillCanvasColor: null,
        borderPath: edgeCount > 0 ? borderPath : null,
        edgeCount
      };
      updateZoneFillCanvas(cache, zone.fillColor || '#3498db');
      zoneRenderCache.set(zone, cache);
      return cache;
    }

    // Sparse fallback (for extreme bbox > 16M cells or non-integer pixel coordinates)
    const blockSet = new Set();
    for (let i = 0; i < len; i++) {
      const p = pixels[i];
      blockSet.add(`${p.x}_${p.y}`);
    }
    const borderPath = typeof Path2D === 'function' ? new Path2D() : null;
    const edges = [];
    for (let i = 0; i < len; i++) {
      const p = pixels[i];
      const pw = p.w !== undefined ? p.w : 1;
      const ph = p.h !== undefined ? p.h : 1;
      if (!blockSet.has(`${p.x}_${p.y - ph}`)) {
        edges.push([p.x, p.y, p.x + pw, p.y]);
        if (borderPath) { borderPath.moveTo(p.x, p.y); borderPath.lineTo(p.x + pw, p.y); }
      }
      if (!blockSet.has(`${p.x}_${p.y + ph}`)) {
        edges.push([p.x, p.y + ph, p.x + pw, p.y + ph]);
        if (borderPath) { borderPath.moveTo(p.x, p.y + ph); borderPath.lineTo(p.x + pw, p.y + ph); }
      }
      if (!blockSet.has(`${p.x - pw}_${p.y}`)) {
        edges.push([p.x, p.y, p.x, p.y + ph]);
        if (borderPath) { borderPath.moveTo(p.x, p.y); borderPath.lineTo(p.x, p.y + ph); }
      }
      if (!blockSet.has(`${p.x + pw}_${p.y}`)) {
        edges.push([p.x + pw, p.y, p.x + pw, p.y + ph]);
        if (borderPath) { borderPath.moveTo(p.x + pw, p.y); borderPath.lineTo(p.x + pw, p.y + ph); }
      }
    }

    const sparseCache = {
      sparse: true,
      bbox,
      originX,
      originY,
      bw,
      bh,
      mask: null,
      fillCanvas: null,
      fillCanvasColor: null,
      borderPath: edges.length > 0 ? borderPath : null,
      edges,
      edgeCount: edges.length
    };
    zoneRenderCache.set(zone, sparseCache);
    return sparseCache;
  }

  function invalidateZoneCache(zone) {
    if (zone) {
      zoneRenderCache.delete(zone);
      delete zone._cachedEdges;
      delete zone._bbox;
    }
  }

  // Unified Zone Drawing: cached offscreen bitmap fill + merged Path2D outer border!
  function drawZone(ctx, zone, isSelected, isHovered) {
    ctx.save();

    const zoom = state.viewport.zoom;
    const effectiveAlpha = isHovered ? Math.min(1, zone.opacity + 0.15) : zone.opacity;
    const fillColor = hexToRgba(zone.fillColor, effectiveAlpha);
    const borderColor = zone.borderColor || '#ffffff';
    const rawBorderWidth = zone.borderWidth !== undefined ? zone.borderWidth : 0.5;
    const borderWidth = rawBorderWidth > 0 ? Math.max(0.5, rawBorderWidth * Math.min(2.5, Math.max(0.6, zoom))) : 0;

    const w = state.viewport.cssWidth || els.canvas.width;
    const h = state.viewport.cssHeight || els.canvas.height;
    const minX = state.viewport.x - (w / 2) / zoom;
    const minY = state.viewport.y - (h / 2) / zoom;
    const maxX = state.viewport.x + (w / 2) / zoom;
    const maxY = state.viewport.y + (h / 2) / zoom;

    // 1. Unified Pixel Blocks (Cached Offscreen Bitmap + Merged Path2D Outer Border)
    if (zone.pixels && zone.pixels.length > 0) {
      const cache = ensureZoneCache(zone);

      // Frustum culling: if zone is completely off-screen, skip drawing pixels & borders
      const isPixelZoneOffscreen = cache && cache.bbox && (cache.bbox.maxX < minX || cache.bbox.minX > maxX || cache.bbox.maxY < minY || cache.bbox.minY > maxY);

      if (cache && !isPixelZoneOffscreen) {
        // 1a. Fill via single offscreen bitmap drawImage (O(1) per zone!)
        if (!cache.sparse && cache.fillCanvas) {
          const desiredFill = zone.fillColor || '#3498db';
          if (cache.fillCanvasColor !== desiredFill) {
            updateZoneFillCanvas(cache, desiredFill);
          }
          const sx = (cache.originX - state.viewport.x) * zoom + w / 2;
          const sy = (cache.originY - state.viewport.y) * zoom + h / 2;
          ctx.globalAlpha = effectiveAlpha;
          ctx.imageSmoothingEnabled = zoom < 1;
          ctx.drawImage(cache.fillCanvas, sx, sy, cache.bw * zoom, cache.bh * zoom);
          ctx.globalAlpha = 1;
        } else {
          // Sparse fallback for extreme outlier zones
          ctx.fillStyle = fillColor;
          ctx.beginPath();
          for (let i = 0; i < zone.pixels.length; i++) {
            const p = zone.pixels[i];
            const pw = p.w !== undefined ? p.w : 1;
            const ph = p.h !== undefined ? p.h : 1;
            if (p.x + pw < minX || p.x > maxX || p.y + ph < minY || p.y > maxY) continue;
            const sp = worldToScreen(p.x, p.y);
            ctx.rect(sp.x - 0.2, sp.y - 0.2, pw * zoom + 0.4, ph * zoom + 0.4);
          }
          ctx.fill();
        }

        // 1b. Outer Border via cached world-space Path2D (single stroke call!)
        const needBorder = borderWidth > 0;
        const needSelection = isSelected && state.mode === 'edit';
        if (cache.borderPath && (needBorder || needSelection)) {
          ctx.save();
          ctx.translate(w / 2 - state.viewport.x * zoom, h / 2 - state.viewport.y * zoom);
          ctx.scale(zoom, zoom);

          if (needBorder) {
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = borderWidth / zoom;
            ctx.stroke(cache.borderPath);
          }

          if (needSelection) {
            ctx.strokeStyle = '#f1c40f';
            ctx.setLineDash([4 / zoom, 4 / zoom]);
            ctx.lineWidth = Math.max(2, borderWidth + 1) / zoom;
            ctx.stroke(cache.borderPath);
          }

          ctx.restore();
        }
      }
    }

    // 2. Polygon Paths
    if (zone.points && zone.points.length >= 3) {
      let pMinX = Infinity, pMinY = Infinity, pMaxX = -Infinity, pMaxY = -Infinity;
      for (let i = 0; i < zone.points.length; i++) {
        const pt = zone.points[i];
        if (pt.x < pMinX) pMinX = pt.x;
        if (pt.y < pMinY) pMinY = pt.y;
        if (pt.x > pMaxX) pMaxX = pt.x;
        if (pt.y > pMaxY) pMaxY = pt.y;
      }

      if (pMaxX >= minX && pMinX <= maxX && pMaxY >= minY && pMinY <= maxY) {
        ctx.beginPath();
        const first = worldToScreen(zone.points[0].x, zone.points[0].y);
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < zone.points.length; i++) {
          const p = worldToScreen(zone.points[i].x, zone.points[i].y);
          ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();

        ctx.fillStyle = fillColor;
        ctx.fill();

        if (borderWidth > 0) {
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = borderWidth;
          ctx.stroke();
        }

        // Vertices handles in Edit mode
        if (isSelected && state.mode === 'edit') {
          ctx.strokeStyle = '#f1c40f';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.setLineDash([]);

          zone.points.forEach((pt, idx) => {
            const sp = worldToScreen(pt.x, pt.y);
            ctx.fillStyle = idx === state.hoveredVertexIdx ? '#e74c3c' : '#ffffff';
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        }
      }
    }

    // 3. Zone Label & Banner (with Viewport Culling & independent bannerOffset)
    if (state.data.settings.showLabels && (zone.name || zone.icon)) {
      const center = zone.labelPos || calculateZoneCenter(zone);
      const bOff = zone.bannerOffset || { x: 0, y: 0 };
      const bannerWorldX = center.x + bOff.x;
      const bannerWorldY = center.y + bOff.y;

      const labelVisible = (center.x >= minX - 150 && center.x <= maxX + 150 && center.y >= minY - 150 && center.y <= maxY + 150);
      const bannerVisible = (bannerWorldX >= minX - 150 && bannerWorldX <= maxX + 150 && bannerWorldY >= minY - 150 && bannerWorldY <= maxY + 150);

      if (labelVisible || bannerVisible) {
        const sc = worldToScreen(center.x, center.y);
        const iconKey = normalizeIconPath(zone.icon);
        const iconObj = iconKey ? state.loadedIcons[iconKey] : null;

        const { bW, bH } = getObjectBannerDimensions(zone, zoom);
        const fontSize = getObjectFontSize(zone, zoom, 16);

        if (iconObj && bannerVisible) {
          const sb = worldToScreen(bannerWorldX, bannerWorldY);
          const bx = Math.round(sb.x - bW / 2);
          const by = Math.round(sb.y - bH);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(iconObj, bx, by, bW, bH);

          if (isHovered && state.hoveredPart === 'banner' && state.mode === 'edit') {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.strokeRect(bx - 2, by - 2, bW + 4, bH + 4);
          } else if (isSelected && state.mode === 'edit') {
            ctx.strokeStyle = '#f1c40f';
            ctx.lineWidth = 2;
            ctx.strokeRect(bx - 2, by - 2, bW + 4, bH + 4);
          } else if (isHovered) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(bx - 1, by - 1, bW + 2, bH + 2);
          }
        }

        if (zone.name && labelVisible) {
          const textGap = Math.max(8, Math.round(fontSize * 0.7));
          const textY = iconObj ? sc.y + textGap : sc.y;
          drawMinecraftText(ctx, zone.name, sc.x, textY, fontSize, zone.textColor || '#ffffff', isSelected);
        }
      }
    }

    ctx.restore();
  }

  function calculateZoneCenter(zone) {
    if (zone.points && zone.points.length > 0) {
      let sumX = 0, sumY = 0;
      zone.points.forEach(p => { sumX += p.x; sumY += p.y; });
      return { x: sumX / zone.points.length, y: sumY / zone.points.length };
    }
    if (zone.pixels && zone.pixels.length > 0) {
      const cache = ensureZoneCache(zone);
      if (cache && cache.bbox) {
        return { x: (cache.bbox.minX + cache.bbox.maxX) / 2, y: (cache.bbox.minY + cache.bbox.maxY) / 2 };
      }
      let sumX = 0, sumY = 0;
      zone.pixels.forEach(p => {
        const pw = p.w !== undefined ? p.w : 1;
        const ph = p.h !== undefined ? p.h : 1;
        sumX += p.x + pw / 2;
        sumY += p.y + ph / 2;
      });
      return { x: sumX / zone.pixels.length, y: sumY / zone.pixels.length };
    }
    return { x: 9300, y: 5600 };
  }

  function getObjectBannerDimensions(obj, zoom) {
    const isFixedBanner = obj.fixedBanner !== undefined
      ? !!obj.fixedBanner
      : (obj.fixedLabel !== undefined ? !!obj.fixedLabel : true);
    const bannerFactor = (obj.bannerSize !== undefined ? obj.bannerSize : 100) / 100;
    if (isFixedBanner) {
      return {
        bW: Math.max(4, Math.round(20 * bannerFactor)),
        bH: Math.max(8, Math.round(40 * bannerFactor))
      };
    }
    const zScale = clamp(zoom, 0.15, 16);
    return {
      bW: Math.max(4, Math.round(20 * bannerFactor * zScale)),
      bH: Math.max(8, Math.round(40 * bannerFactor * zScale))
    };
  }

  function getObjectFontSize(obj, zoom, defaultSize) {
    const baseSize = obj.fontSize || defaultSize;
    const isFixedLabel = obj.fixedLabel !== false; // default true: constant on screen regardless of zoom
    if (isFixedLabel) {
      return baseSize;
    }
    // Zoom-proportional: scales smoothly with the map terrain!
    return clamp(baseSize * zoom, 5, 320);
  }

  // Cache for color-tinted 8x8 Minecraft map_point.png sprites (preserves crisp black pixel outline)
  const tintedMapPointCache = new Map();

  function getTintedMapPointSprite(color) {
    const baseImg = state.loadedIcons['icons/mc/map_point.png'];
    if (!baseImg || !baseImg.complete || !baseImg.naturalWidth) return null;
    const key = (color || '#ffffff').toLowerCase().trim();
    if (key === '#ffffff' || key === '#fff' || key === 'white') return baseImg;
    if (tintedMapPointCache.has(key)) return tintedMapPointCache.get(key);

    const w = baseImg.naturalWidth;
    const h = baseImg.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(baseImg, 0, 0);
    const imgData = g.getImageData(0, 0, w, h);
    const d = imgData.data;
    const [tr, tg, tb] = parseColorToRgb(key);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0 && d[i] > 180 && d[i + 1] > 180 && d[i + 2] > 180) {
        d[i] = tr;
        d[i + 1] = tg;
        d[i + 2] = tb;
      }
    }
    g.putImageData(imgData, 0, 0);
    tintedMapPointCache.set(key, c);
    return c;
  }

  function getMarkerIconMetrics(marker, zoom) {
    const iconKey = normalizeIconPath(marker.icon);
    const bannerObj = state.loadedIcons[marker.icon] || (iconKey ? state.loadedIcons[iconKey] : null);
    const { bW, bH } = getObjectBannerDimensions(marker, zoom);
    const fontSize = getObjectFontSize(marker, zoom, 14);

    if (bannerObj) {
      return {
        kind: 'banner',
        iconObj: bannerObj,
        w: bW,
        h: bH,
        fontSize,
        labelGap: Math.max(8, Math.round(fontSize * 0.7))
      };
    }

    const scaleRatio = bW / 20; // 1.0 at 100% fixed, scales with zoom when fixedBanner=false
    if (marker.icon === 'star') {
      const sSize = Math.max(12, Math.round(32 * scaleRatio));
      return {
        kind: 'star',
        iconObj: state.loadedIcons['icons/mc/nether_star.png'] || null,
        w: sSize,
        h: sSize,
        fontSize,
        labelGap: Math.round(sSize / 2 + fontSize * 0.65)
      };
    }

    const pSize = Math.max(8, Math.round(16 * scaleRatio));
    return {
      kind: 'point',
      iconObj: getTintedMapPointSprite(marker.color || '#ffffff'),
      w: pSize,
      h: pSize,
      fontSize,
      labelGap: Math.round(pSize / 2 + fontSize * 0.65)
    };
  }

  // Authentic Minecraft Banner, Nether Star & Map Point Renderer (with independent labelOffset)
  function drawMarker(ctx, marker, isSelected, isHovered) {
    ctx.save();
    const sp = worldToScreen(marker.x, marker.y);
    const zoom = state.viewport.zoom;
    const mInfo = getMarkerIconMetrics(marker, zoom);
    const fontSize = mInfo.fontSize;

    const lOff = marker.labelOffset || { x: 0, y: 0 };
    const sl = worldToScreen(marker.x + lOff.x, marker.y + lOff.y);

    if (mInfo.kind === 'banner') {
      const bW = mInfo.w;
      const bH = mInfo.h;
      const bOff = marker.bannerOffset || { x: 0, y: 0 };
      const sb = worldToScreen(marker.x + bOff.x, marker.y + bOff.y);
      const bx = Math.round(sb.x - bW / 2);
      const by = Math.round(sb.y - bH);

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mInfo.iconObj, bx, by, bW, bH);

      if (isHovered && state.hoveredPart === 'body' && state.mode === 'edit') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 2, by - 2, bW + 4, bH + 4);
      } else if (isSelected && state.mode === 'edit') {
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 2, by - 2, bW + 4, bH + 4);
      } else if (isHovered) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - 1, by - 1, bW + 2, bH + 2);
      }
    } else if (mInfo.kind === 'star') {
      // Official Minecraft Nether Star (Зірка маяка)
      const sW = mInfo.w;
      const sH = mInfo.h;
      const sx = Math.round(sp.x - sW / 2);
      const sy = Math.round(sp.y - sH / 2);

      if (mInfo.iconObj) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(mInfo.iconObj, sx, sy, sW, sH);
      } else {
        ctx.fillStyle = marker.color || '#f1c40f';
        drawStar(ctx, sp.x, sp.y, 5, sW / 2.5, sW / 5);
      }

      if (isHovered && state.hoveredPart === 'body' && state.mode === 'edit') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx - 2, sy - 2, sW + 4, sH + 4);
      } else if (isSelected && state.mode === 'edit') {
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx - 2, sy - 2, sW + 4, sH + 4);
      } else if (isHovered) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx - 1, sy - 1, sW + 2, sH + 2);
      }
    } else {
      // Official Minecraft Map Point texture (8x8 pixel dot with black outline)
      const pW = mInfo.w;
      const pH = mInfo.h;
      const px = Math.round(sp.x - pW / 2);
      const py = Math.round(sp.y - pH / 2);

      if (mInfo.iconObj) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(mInfo.iconObj, px, py, pW, pH);
      } else {
        ctx.fillStyle = marker.color || '#ffffff';
        ctx.fillRect(px + 2, py + 2, pW - 4, pH - 4);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, pW - 2, pH - 2);
      }

      if (isHovered && state.hoveredPart === 'body' && state.mode === 'edit') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(px - 2, py - 2, pW + 4, pH + 4);
      } else if (isSelected && state.mode === 'edit') {
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 2;
        ctx.strokeRect(px - 2, py - 2, pW + 4, pH + 4);
      } else if (isHovered) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 1, py - 1, pW + 2, pH + 2);
      }
    }

    // Draw Marker Label at independent labelOffset anchor (moves with point, or independently when dragging text!)
    if (state.data.settings.showLabels && marker.name) {
      const textY = sl.y + mInfo.labelGap;
      const isLabelHovered = (isHovered && state.hoveredPart === 'label' && state.mode === 'edit');
      drawMinecraftText(ctx, marker.name, sl.x, textY, fontSize, marker.color || '#ffffff', isSelected || isLabelHovered);
    }

    ctx.restore();
  }

  function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius) {
    let rot = Math.PI / 2 * 3;
    let x = cx;
    let y = cy;
    const step = Math.PI / spikes;

    ctx.beginPath();
    ctx.moveTo(cx, cy - outerRadius);
    for (let i = 0; i < spikes; i++) {
      x = cx + Math.cos(rot) * outerRadius;
      y = cy + Math.sin(rot) * outerRadius;
      ctx.lineTo(x, y);
      rot += step;

      x = cx + Math.cos(rot) * innerRadius;
      y = cy + Math.sin(rot) * innerRadius;
      ctx.lineTo(x, y);
      rot += step;
    }
    ctx.lineTo(cx, cy - outerRadius);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // --- Authentic Minecraft 1:1 Bitmap Glyph Engine (Exact Integer Pixel Grid, Zero Blur) ---
  // MinecraftSeven.ttf has unitsPerEm=1000, 1 MC pixel = 100 units, lsb=50 units.
  // Rendering each glyph at 20px maps 1 MC pixel to an exact 2x2 block with zero subpixel distortion,
  // which is extracted into a true 1-bit Minecraft bitmap and scaled by exact integer pixelScale (1x, 2x, 3x...).
  const glyphBitmapCache = new Map();
  const textSpriteCache = new Map();
  const MAX_TEXT_SPRITE_CACHE = 400;

  let _glyphCanvas = null;
  let _glyphCtx = null;

  function parseColorToRgb(colorStr) {
    const str = (colorStr || '#ffffff').trim();
    if (str.startsWith('#')) {
      let hex = str.slice(1);
      if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
      if (hex.length >= 6) {
        return [
          parseInt(hex.substring(0, 2), 16) || 0,
          parseInt(hex.substring(2, 4), 16) || 0,
          parseInt(hex.substring(4, 6), 16) || 0
        ];
      }
    }
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const g = c.getContext('2d');
    g.fillStyle = str;
    g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  }

  function isCanvasFontLoaded(fontFamily) {
    if (fontFamily === 'MinecraftSeven' && window.PMZ_MC_FONT_BITMAPS) return true;
    if (!document.fonts || typeof document.fonts.check !== 'function') return true;
    try {
      return document.fonts.check(`80px ${fontFamily}`, 'МонастирABC');
    } catch (e) {
      return true;
    }
  }

  function getMinecraftGlyph(ch, fontFamily) {
    const key = `${fontFamily}|${ch}`;
    if (glyphBitmapCache.has(key)) return glyphBitmapCache.get(key);

    // 0. Pre-baked 1-bit MinecraftSeven pixel bitmaps — 100% immune to iOS WebKit canvas font fallback!
    if (fontFamily === 'MinecraftSeven' && window.PMZ_MC_FONT_BITMAPS && Object.prototype.hasOwnProperty.call(window.PMZ_MC_FONT_BITMAPS, ch)) {
      const packed = window.PMZ_MC_FONT_BITMAPS[ch];
      const glyph = { adv: packed[0], cells: packed.slice(1) };
      glyphBitmapCache.set(key, glyph);
      return glyph;
    }

    const fontReady = isCanvasFontLoaded(fontFamily);

    // High-resolution 8x8 sampling per MC pixel (baseSize=80 -> 100 font units = 8.000px, lsb=50 = 4.000px)
    // Sampling the central 4x4 core of each 8x8 cell makes extraction 100% immune to iOS CoreText / DirectWrite AA differences!
    const S = 8;
    const canvasSize = 160;
    const baseSize = 80;
    const pad = 32;       // multiple of 8
    const baselineY = 112; // multiple of 8

    if (!_glyphCanvas || _glyphCanvas.width !== canvasSize) {
      _glyphCanvas = document.createElement('canvas');
      _glyphCanvas.width = canvasSize;
      _glyphCanvas.height = canvasSize;
      _glyphCtx = _glyphCanvas.getContext('2d', { willReadFrequently: true });
    }

    const fontStr = `${baseSize}px ${fontFamily}, monospace`;
    _glyphCtx.clearRect(0, 0, canvasSize, canvasSize);
    _glyphCtx.font = fontStr;
    _glyphCtx.textAlign = 'left';
    _glyphCtx.textBaseline = 'alphabetic';
    _glyphCtx.fillStyle = '#ffffff';

    const adv80 = _glyphCtx.measureText(ch).width;
    const advMc = Math.max(1, Math.round(adv80 / S));

    if (ch === ' ' || ch === '\t') {
      const spaceGlyph = { cells: [], adv: Math.max(3, advMc) };
      if (fontReady) glyphBitmapCache.set(key, spaceGlyph);
      return spaceGlyph;
    }

    _glyphCtx.fillText(ch, pad, baselineY);
    const raw = _glyphCtx.getImageData(0, 0, canvasSize, canvasSize).data;

    // Auto-detect exact 8x8 grid phase (xOff, yOff in 0..7) by maximizing alpha transitions on cell boundaries
    const scoreX = new Int32Array(S);
    const scoreY = new Int32Array(S);
    for (let y = 1; y < canvasSize - 1; y++) {
      const rowOff = y * canvasSize;
      const prevRowOff = (y - 1) * canvasSize;
      const yMod = y & 7;
      for (let x = 1; x < canvasSize - 1; x++) {
        const a = raw[(rowOff + x) * 4 + 3];
        const aLeft = raw[(rowOff + x - 1) * 4 + 3];
        const aUp = raw[(prevRowOff + x) * 4 + 3];
        if (a !== aLeft) scoreX[x & 7] += Math.abs(a - aLeft);
        if (a !== aUp) scoreY[yMod] += Math.abs(a - aUp);
      }
    }

    let bestXOff = 4; // MinecraftSeven lsb=50 -> 4px at baseSize=80
    let maxSX = -1;
    for (let o = 0; o < S; o++) {
      if (scoreX[o] > maxSX) { maxSX = scoreX[o]; bestXOff = o; }
    }
    let bestYOff = 0;
    let maxSY = -1;
    for (let o = 0; o < S; o++) {
      if (scoreY[o] > maxSY) { maxSY = scoreY[o]; bestYOff = o; }
    }

    const baseGX = pad / S;       // 4
    const baseGY = baselineY / S; // 14
    const maxCells = Math.floor((canvasSize - S) / S); // 19
    const cells = [];

    for (let gy = 0; gy < maxCells; gy++) {
      const py0 = gy * S + bestYOff;
      for (let gx = 0; gx < maxCells; gx++) {
        const px0 = gx * S + bestXOff;
        // Sample central 4x4 core (2px inset from all 4 edges -> completely immune to edge antialiasing!)
        let sum = 0;
        for (let dy = 2; dy <= 5; dy++) {
          const rOff = (py0 + dy) * canvasSize;
          for (let dx = 2; dx <= 5; dx++) {
            sum += raw[(rOff + px0 + dx) * 4 + 3];
          }
        }
        if (sum >= 2048) { // average alpha >= 128 across 16 central pixels
          cells.push(gx - baseGX, gy - baseGY);
        }
      }
    }

    const glyph = { cells, adv: advMc };
    if (fontReady) glyphBitmapCache.set(key, glyph);
    return glyph;
  }

  function getCrispTextSprite(text, pixelScale, fgColor, useShadow, fontFamily) {
    const fontReady = isCanvasFontLoaded(fontFamily);
    const cacheKey = `${text}|${pixelScale}|${fgColor}|${useShadow ? 1 : 0}|${fontFamily}`;
    if (fontReady && textSpriteCache.has(cacheKey)) {
      return textSpriteCache.get(cacheKey);
    }

    const lines = text.split('\n');
    const lineStep = 10; // 7px cap + 1px descender + 2px line gap in MC pixels
    const lineGlyphs = [];
    const lineWidths = [];
    let maxLineW = 0;

    for (let li = 0; li < lines.length; li++) {
      const chars = Array.from(lines[li]);
      const glyphs = [];
      let lw = 0;
      for (let ci = 0; ci < chars.length; ci++) {
        const g = getMinecraftGlyph(chars[ci], fontFamily);
        glyphs.push(g);
        lw += g.adv;
      }
      lineGlyphs.push(glyphs);
      lineWidths.push(lw);
      if (lw > maxLineW) maxLineW = lw;
    }

    // Collect exact integer MC pixel coordinates across all centered lines
    const allPixels = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (let li = 0; li < lineGlyphs.length; li++) {
      const glyphs = lineGlyphs[li];
      let cursorX = Math.floor((maxLineW - lineWidths[li]) / 2);
      const baseY = li * lineStep;
      for (let gi = 0; gi < glyphs.length; gi++) {
        const g = glyphs[gi];
        const cells = g.cells;
        for (let k = 0; k < cells.length; k += 2) {
          const mx = cursorX + cells[k];
          const my = baseY + cells[k + 1];
          allPixels.push(mx, my);
          if (mx < minX) minX = mx;
          if (mx > maxX) maxX = mx;
          if (my < minY) minY = my;
          if (my > maxY) maxY = my;
        }
        cursorX += g.adv;
      }
    }

    if (allPixels.length === 0) {
      const empty = document.createElement('canvas');
      empty.width = 1;
      empty.height = 1;
      return { canvas: empty, width: 1, height: 1 };
    }

    const trimW = (maxX - minX + 1) + (useShadow ? 1 : 0);
    const trimH = (maxY - minY + 1) + (useShadow ? 1 : 0);
    const outW = trimW * pixelScale;
    const outH = trimH * pixelScale;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    const outImg = outCtx.createImageData(outW, outH);
    const outData = outImg.data;
    const [r, g, b] = parseColorToRgb(fgColor);

    function stampMcPixel(bx, by, pr, pg, pb) {
      const sx0 = bx * pixelScale;
      const sy0 = by * pixelScale;
      for (let dy = 0; dy < pixelScale; dy++) {
        const rowOff = ((sy0 + dy) * outW + sx0) * 4;
        for (let dx = 0; dx < pixelScale; dx++) {
          const p = rowOff + dx * 4;
          outData[p] = pr;
          outData[p + 1] = pg;
          outData[p + 2] = pb;
          outData[p + 3] = 255;
        }
      }
    }

    // 1. Authentic 1-MC-pixel Minecraft dark drop shadow (+1, +1 in MC pixels)
    if (useShadow) {
      const sr = Math.floor(r * 0.22);
      const sg = Math.floor(g * 0.22);
      const sb = Math.floor(b * 0.22);
      for (let i = 0; i < allPixels.length; i += 2) {
        stampMcPixel((allPixels[i] - minX) + 1, (allPixels[i + 1] - minY) + 1, sr, sg, sb);
      }
    }

    // 2. Crisp 100% opaque Minecraft foreground pixels
    for (let i = 0; i < allPixels.length; i += 2) {
      stampMcPixel(allPixels[i] - minX, allPixels[i + 1] - minY, r, g, b);
    }

    outCtx.putImageData(outImg, 0, 0);

    const sprite = { canvas: outCanvas, width: outW, height: outH };
    if (fontReady) {
      if (textSpriteCache.size >= MAX_TEXT_SPRITE_CACHE) {
        const oldestKey = textSpriteCache.keys().next().value;
        textSpriteCache.delete(oldestKey);
      }
      textSpriteCache.set(cacheKey, sprite);
    }
    return sprite;
  }

  // Authentic Minecraft text renderer with exact 1-bit bitmap glyph sprite (crisp pixels at any size & smooth zoom scaling!)
  function drawMinecraftText(ctx, text, x, y, size = 14, color = '#ffffff', isSelected = false) {
    if (!text) return;
    const isMainCanvas = (ctx === els.ctx);
    const effDpr = isMainCanvas ? (state.viewport.dpr || 1) : 1;
    const effPx = size * effDpr;
    const fgColor = isSelected ? '#f1c40f' : (color || '#ffffff');
    const useShadow = state.data.settings.labelShadow !== false;
    const fontFamily = state.data.settings.fontFamily || 'MinecraftSeven';

    // Always build from the single ultra-compact exact 1x Minecraft 1-bit bitmap sprite
    const sprite = getCrispTextSprite(text, 1, fgColor, useShadow, fontFamily);

    // Always snap to exact integer physical pixels for scale < 6 (guarantees uniform stroke width on Retina/mobile & PC!)
    let scale = Math.max(1, effPx / 10);
    if (scale < 6) {
      scale = Math.max(1, Math.round(scale));
    } else {
      const nearestInt = Math.round(scale);
      if (Math.abs(scale - nearestInt) <= 0.25) {
        scale = nearestInt;
      }
    }

    const destW = Math.max(1, Math.round(sprite.width * scale));
    const destH = Math.max(1, Math.round(sprite.height * scale));

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (isMainCanvas) {
      // Exact 1:1 physical pixel placement — completely immune to fractional Windows scaling (125% / 150%)!
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const pxX = Math.round(x * effDpr - destW / 2);
      const pxY = Math.round(y * effDpr - destH / 2);
      ctx.drawImage(sprite.canvas, pxX, pxY, destW, destH);
    } else {
      const pxX = Math.round(x - destW / 2);
      const pxY = Math.round(y - destH / 2);
      ctx.drawImage(sprite.canvas, pxX, pxY, destW, destH);
    }
    ctx.restore();
  }

  // Temporary Drawing Overlays (brush preview, polygon lines, rect)
  function drawToolOverlay(ctx) {
    if (state.mode !== 'edit') return;

    // 1. Pixel-Polygon tool in progress or hovering
    if (state.tool === 'pixel-poly') {
      ctx.save();
      const worldPos = screenToWorld(state.mouseScreenPos.x, state.mouseScreenPos.y);
      const bx = Math.floor(worldPos.x);
      const by = Math.floor(worldPos.y);
      const z = state.viewport.zoom;

      if (state.drawingPolygon && state.drawingPolygon.length > 0) {
        // Stepped block preview connecting points along the grid!
        ctx.fillStyle = 'rgba(52, 152, 219, 0.4)';
        ctx.strokeStyle = '#3498db';
        ctx.lineWidth = Math.max(1, z * 0.15);

        for (let i = 0; i < state.drawingPolygon.length - 1; i++) {
          const p1 = state.drawingPolygon[i];
          const p2 = state.drawingPolygon[i + 1];
          const steps = getBresenhamPoints(p1.x, p1.y, p2.x, p2.y);
          steps.forEach(b => {
            const sp = worldToScreen(b.x, b.y);
            ctx.fillRect(sp.x, sp.y, z, z);
            ctx.strokeRect(sp.x, sp.y, z, z);
          });
        }

        // Live guide step line from last vertex to current cursor block
        if (state.mouseScreenPos.x >= 0) {
          const last = state.drawingPolygon[state.drawingPolygon.length - 1];
          const steps = getBresenhamPoints(last.x, last.y, bx, by);
          ctx.fillStyle = 'rgba(46, 204, 113, 0.35)';
          ctx.strokeStyle = '#2ecc71';
          steps.forEach(b => {
            const sp = worldToScreen(b.x, b.y);
            ctx.fillRect(sp.x, sp.y, z, z);
            ctx.strokeRect(sp.x, sp.y, z, z);
          });
        }

        // Draw vertex block indicators
        state.drawingPolygon.forEach((pt, idx) => {
          const sp = worldToScreen(pt.x, pt.y);
          const isFirst = idx === 0;
          const isNearFirst = isFirst && state.drawingPolygon.length >= 3 && Math.hypot(bx - pt.x, by - pt.y) <= 1.5;
          ctx.fillStyle = isNearFirst ? 'rgba(241, 196, 15, 0.7)' : 'rgba(52, 152, 219, 0.7)';
          ctx.strokeStyle = isNearFirst ? '#f39c12' : '#2980b9';
          ctx.lineWidth = Math.max(1.5, Math.min(3, z * 0.2));
          ctx.fillRect(sp.x, sp.y, z, z);
          ctx.strokeRect(sp.x, sp.y, z, z);
        });
      }

      // Snapped pixel cursor target box - SHOW EXACT 1x1 BLOCK!
      if (state.mouseScreenPos.x >= 0) {
        const sp = worldToScreen(bx, by);
        ctx.fillStyle = 'rgba(52, 152, 219, 0.35)';
        ctx.fillRect(sp.x, sp.y, z, z);
        ctx.strokeStyle = '#3498db';
        ctx.lineWidth = Math.max(1.5, Math.min(3, z * 0.2));
        ctx.strokeRect(sp.x, sp.y, z, z);

        if (z >= 10) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1;
          const cx = sp.x + z / 2;
          const cy = sp.y + z / 2;
          const arm = Math.min(5, z * 0.2);
          ctx.beginPath();
          ctx.moveTo(cx - arm, cy);
          ctx.lineTo(cx + arm, cy);
          ctx.moveTo(cx, cy - arm);
          ctx.lineTo(cx, cy + arm);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3. Brush / Eraser preview cursor
    if ((state.tool === 'brush' || state.tool === 'eraser') && state.mouseScreenPos.x >= 0) {
      ctx.save();
      const size = getBrushSize();
      const worldPos = screenToWorld(state.mouseScreenPos.x, state.mouseScreenPos.y);
      const bx = Math.floor(worldPos.x / size) * size;
      const by = Math.floor(worldPos.y / size) * size;
      const sp = worldToScreen(bx, by);
      const sw = size * state.viewport.zoom;
      const sh = size * state.viewport.zoom;

      if (state.tool === 'brush') {
        ctx.fillStyle = 'rgba(46, 204, 113, 0.45)';
        ctx.fillRect(sp.x, sp.y, sw, sh);
        ctx.strokeStyle = '#2ecc71';
        ctx.lineWidth = Math.max(1, Math.min(2.5, state.viewport.zoom * 0.4));
        ctx.strokeRect(sp.x, sp.y, sw, sh);
      } else {
        // Eraser preview
        ctx.fillStyle = 'rgba(231, 76, 60, 0.45)';
        ctx.fillRect(sp.x, sp.y, sw, sh);
        ctx.strokeStyle = '#e74c3c';
        ctx.lineWidth = Math.max(1, Math.min(2.5, state.viewport.zoom * 0.4));
        ctx.strokeRect(sp.x, sp.y, sw, sh);
      }
      ctx.restore();
    }

    // 4. Bucket fill preview cursor
    if (state.tool === 'bucket' && state.mouseScreenPos.x >= 0) {
      ctx.save();
      const worldPos = screenToWorld(state.mouseScreenPos.x, state.mouseScreenPos.y);
      const bx = Math.floor(worldPos.x);
      const by = Math.floor(worldPos.y);
      const sp = worldToScreen(bx, by);
      const z = state.viewport.zoom;

      ctx.fillStyle = 'rgba(52, 152, 219, 0.45)';
      ctx.fillRect(sp.x, sp.y, z, z);
      ctx.strokeStyle = '#3498db';
      ctx.lineWidth = Math.max(1.5, Math.min(3, z * 0.2));
      ctx.strokeRect(sp.x, sp.y, z, z);

      const bucketIcon = state.loadedIcons['icons/mc/water_bucket.png'];
      if (bucketIcon) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bucketIcon, state.mouseScreenPos.x + 12, state.mouseScreenPos.y - 14, 20, 20);
      }
      ctx.restore();
    }

    // 5. Marker tool snap preview (snaps to BOTH pixel corners .0 AND pixel centers .5!)
    if (state.tool === 'marker' && state.mouseScreenPos.x >= 0) {
      ctx.save();
      const worldPos = screenToWorld(state.mouseScreenPos.x, state.mouseScreenPos.y);
      const sxWorld = state.snapGrid ? snap(worldPos.x, 0.5) : worldPos.x;
      const syWorld = state.snapGrid ? snap(worldPos.y, 0.5) : worldPos.y;
      const sp = worldToScreen(sxWorld, syWorld);
      const z = state.viewport.zoom;

      // If snapped to pixel center (.5, .5), highlight the target pixel block subtly
      const isCenterX = Math.abs((sxWorld % 1)) === 0.5;
      const isCenterY = Math.abs((syWorld % 1)) === 0.5;
      if (isCenterX && isCenterY && z >= 4) {
        const bp = worldToScreen(Math.floor(sxWorld), Math.floor(syWorld));
        ctx.fillStyle = 'rgba(241, 196, 15, 0.25)';
        ctx.fillRect(bp.x, bp.y, z, z);
        ctx.strokeStyle = 'rgba(241, 196, 15, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bp.x, bp.y, z, z);
      }

      // Draw crisp preview of map_point.png at exact snapped position
      const ptImg = state.loadedIcons['icons/mc/map_point.png'];
      if (ptImg) {
        ctx.globalAlpha = 0.85;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(ptImg, Math.round(sp.x - 8), Math.round(sp.y - 8), 16, 16);
      } else {
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(sp.x - 6), Math.round(sp.y - 6), 12, 12);
      }
      ctx.restore();
    }

    // 6. Duplicate location tool live ghost preview
    if (state.tool === 'duplicate' && state.mouseScreenPos.x >= 0) {
      ctx.save();
      const src = getSelectedObject();
      const worldPos = screenToWorld(state.mouseScreenPos.x, state.mouseScreenPos.y);
      const zoom = state.viewport.zoom;
      const w = state.viewport.cssWidth || els.canvas.width;
      const h = state.viewport.cssHeight || els.canvas.height;

      if (src) {
        if (src.type === 'marker') {
          const tx = state.snapGrid ? snap(worldPos.x, 0.5) : worldPos.x;
          const ty = state.snapGrid ? snap(worldPos.y, 0.5) : worldPos.y;
          const sp = worldToScreen(tx, ty);
          const mInfo = getMarkerIconMetrics(src, zoom);
          ctx.globalAlpha = 0.72;
          ctx.imageSmoothingEnabled = false;
          if (mInfo.kind === 'banner' && mInfo.img) {
            const bOff = src.bannerOffset || { x: 0, y: 0 };
            const sb = worldToScreen(tx + bOff.x, ty + bOff.y);
            ctx.drawImage(mInfo.img, Math.round(sb.x - mInfo.w / 2), Math.round(sb.y - mInfo.h), mInfo.w, mInfo.h);
          } else if (mInfo.img) {
            ctx.drawImage(mInfo.img, Math.round(sp.x - mInfo.w / 2), Math.round(sp.y - mInfo.h / 2), mInfo.w, mInfo.h);
          }
          ctx.globalAlpha = 1;
          ctx.strokeStyle = '#2ecc71';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          ctx.strokeRect(Math.round(sp.x - 10), Math.round(sp.y - 10), 20, 20);
        } else {
          const srcCenter = src.labelPos || calculateZoneCenter(src);
          const dx = Math.round(worldPos.x - srcCenter.x);
          const dy = Math.round(worldPos.y - srcCenter.y);

          if (src.pixels && src.pixels.length > 0) {
            const cache = ensureZoneCache(src);
            if (cache && !cache.sparse && cache.fillCanvas) {
              const sx = (cache.originX + dx - state.viewport.x) * zoom + w / 2;
              const sy = (cache.originY + dy - state.viewport.y) * zoom + h / 2;
              ctx.globalAlpha = 0.45;
              ctx.imageSmoothingEnabled = zoom < 1;
              ctx.drawImage(cache.fillCanvas, sx, sy, cache.bw * zoom, cache.bh * zoom);
              ctx.globalAlpha = 1;
            }
            if (cache && cache.borderPath) {
              ctx.save();
              ctx.translate(w / 2 - (state.viewport.x - dx) * zoom, h / 2 - (state.viewport.y - dy) * zoom);
              ctx.scale(zoom, zoom);
              ctx.strokeStyle = '#2ecc71';
              ctx.setLineDash([5 / zoom, 4 / zoom]);
              ctx.lineWidth = 2 / zoom;
              ctx.stroke(cache.borderPath);
              ctx.restore();
            }
          } else if (src.points && src.points.length >= 3) {
            ctx.beginPath();
            const first = worldToScreen(src.points[0].x + dx, src.points[0].y + dy);
            ctx.moveTo(first.x, first.y);
            for (let i = 1; i < src.points.length; i++) {
              const sp = worldToScreen(src.points[i].x + dx, src.points[i].y + dy);
              ctx.lineTo(sp.x, sp.y);
            }
            ctx.closePath();
            ctx.fillStyle = hexToRgba(src.fillColor || '#2ecc71', 0.35);
            ctx.fill();
            ctx.strokeStyle = '#2ecc71';
            ctx.setLineDash([5, 4]);
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }

        // Cursor badge showing what will be stamped
        const badgeText = `Копія: ${(src.name || 'Локація').replace(/\n/g, ' ')}`;
        ctx.font = '12px MinecraftSeven, monospace';
        const tw = ctx.measureText(badgeText).width;
        const bx = Math.min(w - tw - 22, state.mouseScreenPos.x + 14);
        const by = Math.max(24, state.mouseScreenPos.y - 14);
        ctx.fillStyle = 'rgba(20, 22, 26, 0.88)';
        ctx.fillRect(bx - 5, by - 13, tw + 10, 19);
        ctx.strokeStyle = '#2ecc71';
        ctx.setLineDash([]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - 5, by - 13, tw + 10, 19);
        ctx.fillStyle = '#a3f7bf';
        ctx.fillText(badgeText, bx, by);
      } else {
        const hintText = 'Клікніть по локації, щоб скопіювати';
        ctx.font = '12px MinecraftSeven, monospace';
        const tw = ctx.measureText(hintText).width;
        const bx = Math.min(w - tw - 22, state.mouseScreenPos.x + 14);
        const by = Math.max(24, state.mouseScreenPos.y - 14);
        ctx.fillStyle = 'rgba(20, 22, 26, 0.88)';
        ctx.fillRect(bx - 5, by - 13, tw + 10, 19);
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - 5, by - 13, tw + 10, 19);
        ctx.fillStyle = '#f1c40f';
        ctx.fillText(hintText, bx, by);
      }
      ctx.restore();
    }
  }

  // --- Minimap (Cached 170x135 Background Texture) ---
  let minimapBgCanvas = null;

  function initMinimap() {
    if (!state.overviewImg) return;
    if (!minimapBgCanvas) {
      minimapBgCanvas = document.createElement('canvas');
      minimapBgCanvas.width = 170;
      minimapBgCanvas.height = 135;
    }
    const bgCtx = minimapBgCanvas.getContext('2d');
    bgCtx.clearRect(0, 0, 170, 135);
    bgCtx.imageSmoothingEnabled = true;
    bgCtx.drawImage(state.overviewImg, 0, 0, 170, 135);

    const mCanvas = els.minimapCanvas;
    if (mCanvas.width !== 170 || mCanvas.height !== 135) {
      mCanvas.width = 170;
      mCanvas.height = 135;
    }
    minimapCtx.imageSmoothingEnabled = false;
    minimapCtx.drawImage(minimapBgCanvas, 0, 0);
  }

  function drawMinimapViewport() {
    if (!state.overviewImg) return;
    if (els.minimapBox && els.minimapBox.style.display === 'none') return;
    if (!minimapBgCanvas) initMinimap();

    const mCanvas = els.minimapCanvas;
    if (mCanvas.width !== 170 || mCanvas.height !== 135) {
      mCanvas.width = 170;
      mCanvas.height = 135;
    }

    minimapCtx.imageSmoothingEnabled = false;
    minimapCtx.drawImage(minimapBgCanvas, 0, 0);

    const mapSize = getCurrentMapSize();
    const scaleX = 170 / mapSize.width;
    const scaleY = 135 / mapSize.height;

    const viewW = state.viewport.cssWidth || els.canvas.width;
    const viewH = state.viewport.cssHeight || els.canvas.height;
    const minWX = state.viewport.x - (viewW / 2) / state.viewport.zoom;
    const minWY = state.viewport.y - (viewH / 2) / state.viewport.zoom;
    const maxWX = state.viewport.x + (viewW / 2) / state.viewport.zoom;
    const maxWY = state.viewport.y + (viewH / 2) / state.viewport.zoom;

    const rx = minWX * scaleX;
    const ry = minWY * scaleY;
    const rw = (maxWX - minWX) * scaleX;
    const rh = (maxWY - minWY) * scaleY;

    minimapCtx.strokeStyle = '#e74c3c';
    minimapCtx.lineWidth = 1.5;
    minimapCtx.strokeRect(rx, ry, rw, rh);
  }

  // --- Hit Testing ---
  function hitTest(screenX, screenY) {
    const worldPos = screenToWorld(screenX, screenY);

    // 1. Check Markers (Point/Star/Banner moves EVERYTHING; Text moves ONLY text!)
    if (state.data.settings.showMarkers) {
      for (let i = state.data.markers.length - 1; i >= 0; i--) {
        const m = state.data.markers[i];
        if (!isObjectVisible(m)) continue;
        const sp = worldToScreen(m.x, m.y);
        const mInfo = getMarkerIconMetrics(m, state.viewport.zoom);

        // 1a. Check Point / Star / Banner icon first -> moves whole marker (point + text together)
        if (mInfo.kind === 'banner') {
          const bOff = m.bannerOffset || { x: 0, y: 0 };
          const sb = worldToScreen(m.x + bOff.x, m.y + bOff.y);
          if (screenX >= sb.x - mInfo.w / 2 - 4 && screenX <= sb.x + mInfo.w / 2 + 4 &&
              screenY >= sb.y - mInfo.h - 4 && screenY <= sb.y + 3) {
            return { type: 'marker', id: m.id, target: m, part: 'body' };
          }
        } else {
          const hitHalfW = Math.max(10, mInfo.w / 2 + 4);
          const hitHalfH = Math.max(10, mInfo.h / 2 + 4);
          if (screenX >= sp.x - hitHalfW && screenX <= sp.x + hitHalfW &&
              screenY >= sp.y - hitHalfH && screenY <= sp.y + hitHalfH) {
            return { type: 'marker', id: m.id, target: m, part: 'body' };
          }
        }

        // 1b. Check Marker Label text second -> moves ONLY the text independently!
        if (state.data.settings.showLabels && m.name) {
          const lOff = m.labelOffset || { x: 0, y: 0 };
          const sl = worldToScreen(m.x + lOff.x, m.y + lOff.y);
          const fontSize = mInfo.fontSize;
          const lines = m.name.split('\n');
          const maxChars = Math.max(...lines.map(l => l.length));
          const halfW = Math.max(24, (maxChars * fontSize * 0.62) / 2 + 8);
          const halfH = Math.max(10, (lines.length * fontSize * 1.1) / 2 + 4);
          const textY = sl.y + mInfo.labelGap;
          if (screenX >= sl.x - halfW && screenX <= sl.x + halfW &&
              screenY >= textY - halfH && screenY <= textY + halfH) {
            return { type: 'marker', id: m.id, target: m, part: 'label' };
          }
        }
      }
    }

    // 2. Check Zones
    if (state.data.settings.showZones) {
      for (let i = state.data.zones.length - 1; i >= 0; i--) {
        const z = state.data.zones[i];
        if (!isObjectVisible(z)) continue;

        // Vertices
        if (state.mode === 'edit' && (state.selectedIds ? state.selectedIds.has(z.id) : z.id === state.selectedId) && z.points) {
          for (let vi = 0; vi < z.points.length; vi++) {
            const v = z.points[vi];
            const sp = worldToScreen(v.x, v.y);
            if (Math.hypot(sp.x - screenX, sp.y - screenY) <= 10) {
              return { type: 'zone', id: z.id, target: z, part: 'vertex', vertexIdx: vi };
            }
          }
        }

        // Zone Banner & Label Hit Test (banner can be dragged independently from text!)
        if (state.data.settings.showLabels && (z.name || z.icon)) {
          const center = z.labelPos || calculateZoneCenter(z);
          const sl = worldToScreen(center.x, center.y);
          const iconKey = normalizeIconPath(z.icon);
          const iconObj = iconKey ? state.loadedIcons[iconKey] : null;
          const { bW, bH } = getObjectBannerDimensions(z, state.viewport.zoom);
          const fontSize = getObjectFontSize(z, state.viewport.zoom, 16);

          // Check Banner first -> moves ONLY the banner
          if (iconObj) {
            const bOff = z.bannerOffset || { x: 0, y: 0 };
            const sb = worldToScreen(center.x + bOff.x, center.y + bOff.y);
            if (screenX >= sb.x - bW / 2 - 4 && screenX <= sb.x + bW / 2 + 4 &&
                screenY >= sb.y - bH - 4 && screenY <= sb.y + 2) {
              return { type: 'zone', id: z.id, target: z, part: 'banner' };
            }
          }

          // Check Text Label second -> moves BOTH text and banner together
          if (z.name) {
            const lines = z.name.split('\n');
            const maxChars = Math.max(...lines.map(l => l.length));
            const halfW = Math.max(24, (maxChars * fontSize * 0.62) / 2 + 8);
            const halfH = Math.max(10, (lines.length * fontSize * 1.1) / 2 + 4);
            const textGap = Math.max(8, Math.round(fontSize * 0.7));
            const textY = iconObj ? sl.y + textGap : sl.y;
            if (screenX >= sl.x - halfW && screenX <= sl.x + halfW &&
                screenY >= textY - halfH && screenY <= textY + halfH) {
              return { type: 'zone', id: z.id, target: z, part: 'label' };
            }
          }
        }

        // Polygon interior
        if (z.points && isPointInPolygon(worldPos, z.points)) {
          return { type: 'zone', id: z.id, target: z, part: 'body' };
        }

        // Pixel blocks (O(1) bitmask hit-test)
        if (z.pixels && z.pixels.length > 0) {
          const cache = ensureZoneCache(z);
          if (cache && cache.bbox) {
            if (worldPos.x >= cache.bbox.minX && worldPos.x < cache.bbox.maxX && worldPos.y >= cache.bbox.minY && worldPos.y < cache.bbox.maxY) {
              if (!cache.sparse && cache.mask) {
                const bx = Math.floor(worldPos.x) - cache.originX;
                const by = Math.floor(worldPos.y) - cache.originY;
                if (bx >= 0 && bx < cache.bw && by >= 0 && by < cache.bh && cache.mask[by * cache.bw + bx] === 1) {
                  return { type: 'zone', id: z.id, target: z, part: 'body' };
                }
              } else if (z.pixels.some(p => worldPos.x >= p.x && worldPos.x <= p.x + (p.w || 1) && worldPos.y >= p.y && worldPos.y <= p.y + (p.h || 1))) {
                return { type: 'zone', id: z.id, target: z, part: 'body' };
              }
            }
          }
        }
      }
    }

    return null;
  }

  function isPointInPolygon(p, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x, yi = polygon[i].y;
      const xj = polygon[j].x, yj = polygon[j].y;
      const intersect = ((yi > p.y) !== (yj > p.y)) && (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // --- Event Listeners ---
  function setupEventListeners() {
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 150));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', resizeCanvas);
    }
    resizeCanvas();

    const canvas = els.canvas;

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDoubleClick);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
    canvas.addEventListener('mouseleave', () => {
      state.mouseScreenPos = { x: -100, y: -100 };
      render();
    });

    window.addEventListener('keydown', onKeyDown);

    // Drag & Drop JSON configuration or Map Image files directly onto viewport!
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!e.dataTransfer || !e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
      const file = e.dataTransfer.files[0];
      if (file.name.toLowerCase().endsWith('.json')) {
        handleImportJson(file);
      } else if (file.name.toLowerCase().endsWith('.pmzmap') || file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name)) {
        handleImportMapImage(file);
      }
    });

    els.btnModeView.addEventListener('click', () => setMode('view'));
    els.btnModeEdit.addEventListener('click', () => setMode('edit'));

    const toolBtns = [
      { el: els.toolSelect, tool: 'select' },
      { el: els.toolMarker, tool: 'marker' },
      { el: els.toolPixelPoly, tool: 'pixel-poly' },
      { el: els.toolBrush, tool: 'brush' },
      { el: els.toolEraser, tool: 'eraser' },
      { el: els.toolBucket, tool: 'bucket' },
      { el: els.toolDuplicate, tool: 'duplicate' }
    ];
    toolBtns.forEach(b => {
      if (b.el) b.el.addEventListener('click', () => setTool(b.tool));
    });

    if (els.toolbarBrushSize) {
      els.toolbarBrushSize.addEventListener('change', () => {
        setBrushSize(els.toolbarBrushSize.value);
      });
    }

    els.toolGrid.addEventListener('click', () => {
      state.data.settings.chunkGrid = !state.data.settings.chunkGrid;
      els.settingChunkGrid.checked = state.data.settings.chunkGrid;
      els.toolGrid.classList.toggle('active', state.data.settings.chunkGrid);
      render();
    });

    els.toolUndo.addEventListener('click', undo);
    els.toolRedo.addEventListener('click', redo);

    els.btnZoomIn.addEventListener('click', () => zoomBy(1.3));
    els.btnZoomOut.addEventListener('click', () => zoomBy(1 / 1.3));
    els.btnZoomCenter.addEventListener('click', () => centerCameraOn(9300, 5600, 0.7));
    els.btnZoomFit.addEventListener('click', fitMapToScreen);

    els.minimapBox.addEventListener('click', onMinimapClick);
    els.minimapToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      els.minimapBox.style.display = 'none';
      showToast('Міні-карту згорнуто.');
    });

    els.btnToggleSearch.addEventListener('click', toggleSearch);
    els.searchInput.addEventListener('input', onSearchInput);
    document.addEventListener('click', (e) => {
      if (!els.searchContainer.contains(e.target) && e.target !== els.btnToggleSearch) {
        els.searchContainer.style.display = 'none';
      }
    });

    setupDropdown(els.btnExportMenu, els.dropdownExport);
    setupDropdown(els.btnImportMenu, els.dropdownImport);
    setupDropdown(els.btnLayersMenu, els.dropdownLayers);

    if (els.layersDropdownMenu) {
      els.layersDropdownMenu.addEventListener('click', (e) => e.stopPropagation());
    }

    // Layer LoD checkboxes
    if (els.layerAutoZoom) {
      els.layerAutoZoom.addEventListener('change', () => {
        state.layers.autoZoom = els.layerAutoZoom.checked;
        render();
      });
    }
    if (els.layerShowStates) {
      els.layerShowStates.addEventListener('change', () => {
        state.layers.showStates = els.layerShowStates.checked;
        render();
      });
    }
    if (els.layerShowProvinces) {
      els.layerShowProvinces.addEventListener('change', () => {
        state.layers.showProvinces = els.layerShowProvinces.checked;
        updateLayersHideBtn();
        render();
      });
    }
    if (els.layerShowCities) {
      els.layerShowCities.addEventListener('change', () => {
        state.layers.showCities = els.layerShowCities.checked;
        render();
      });
    }
    if (els.layerShowDistricts) {
      els.layerShowDistricts.addEventListener('change', () => {
        state.layers.showDistricts = els.layerShowDistricts.checked;
        render();
      });
    }
    if (els.layerShowHouses) {
      els.layerShowHouses.addEventListener('change', () => {
        state.layers.showHouses = els.layerShowHouses.checked;
        render();
      });
    }
    if (els.layerCitiesOverProvinces) {
      els.layerCitiesOverProvinces.addEventListener('change', () => {
        state.layers.showCitiesOverProvinces = els.layerCitiesOverProvinces.checked;
        render();
      });
    }
    if (els.layerPinnedOnly) {
      els.layerPinnedOnly.addEventListener('change', () => {
        state.layers.showPinnedOnly = els.layerPinnedOnly.checked;
        render();
      });
    }
    if (els.btnLayersHideProvinces) {
      els.btnLayersHideProvinces.addEventListener('click', () => {
        state.layers.showProvinces = !state.layers.showProvinces;
        if (els.layerShowProvinces) els.layerShowProvinces.checked = state.layers.showProvinces;
        render();
        updateLayersHideBtn();
        showToast(state.layers.showProvinces ? 'Області увімкнено' : 'Усі області вимкнено (включно із закріпленими)');
      });
    }
    if (els.btnLayersHideAll) {
      els.btnLayersHideAll.addEventListener('click', () => {
        state.layers.showStates = false;
        state.layers.showProvinces = false;
        state.layers.showCities = false;
        state.layers.showDistricts = false;
        state.layers.showHouses = false;
        syncLayerCheckboxes();
        render();
        showToast('Усі категорії шарів вимкнено');
      });
    }
    if (els.btnLayersShowAll) {
      els.btnLayersShowAll.addEventListener('click', () => {
        state.layers.autoZoom = false;
        state.layers.forceShowAll = true;
        state.layers.showStates = true;
        state.layers.showProvinces = true;
        state.layers.showCities = true;
        state.layers.showDistricts = true;
        state.layers.showHouses = true;
        state.layers.showPinnedOnly = false;
        syncLayerCheckboxes();
        render();
        showToast('Увімкнено відображення всіх об\'єктів');
      });
    }
    if (els.btnLayersReset) {
      els.btnLayersReset.addEventListener('click', () => {
        state.layers.autoZoom = true;
        state.layers.forceShowAll = false;
        state.layers.showStates = true;
        state.layers.showProvinces = true;
        state.layers.showCities = true;
        state.layers.showDistricts = true;
        state.layers.showHouses = true;
        state.layers.showCitiesOverProvinces = false;
        state.layers.showPinnedOnly = false;
        syncLayerCheckboxes();
        render();
        showToast('Скинуто фільтри шарів');
      });
    }

    els.optExportFullPng.addEventListener('click', () => {
      closeAllDropdowns();
      els.modalExport.classList.add('open');
    });
    els.optExportCleanPng.addEventListener('click', () => {
      closeAllDropdowns();
      downloadCleanBasePng();
    });
    if (els.optExportZone) {
      els.optExportZone.addEventListener('click', exportSelectedZonesHandler);
    }
    els.optExportJson.addEventListener('click', () => {
      closeAllDropdowns();
      downloadConfigJson();
    });

    if (els.optImportZone) {
      els.optImportZone.addEventListener('click', () => {
        closeAllDropdowns();
        if (els.fileImportZone) els.fileImportZone.click();
      });
    }
    els.optImportJson.addEventListener('click', () => {
      closeAllDropdowns();
      els.fileImportJson.click();
    });
    els.optImportMapImage.addEventListener('click', () => {
      closeAllDropdowns();
      els.fileImportImage.click();
    });
    els.optResetDefault.addEventListener('click', () => {
      closeAllDropdowns();
      resetToDefault();
    });

    els.fileImportJson.addEventListener('change', handleImportJson);
    if (els.fileImportZone) {
      els.fileImportZone.addEventListener('change', handleImportZone);
    }
    els.fileImportImage.addEventListener('change', handleImportMapImage);
    els.fileCustomIcon.addEventListener('change', handleUploadCustomIcon);

    if (els.btnExportZone) {
      els.btnExportZone.addEventListener('click', exportSelectedZonesHandler);
    }
    if (els.btnExportMulti) {
      els.btnExportMulti.addEventListener('click', exportSelectedZonesHandler);
    }
    if (els.btnImportZoneTab) {
      els.btnImportZoneTab.addEventListener('click', () => {
        if (els.fileImportZone) els.fileImportZone.click();
      });
    }

    els.modalExportClose.addEventListener('click', () => els.modalExport.classList.remove('open'));
    els.btnCancelExport.addEventListener('click', () => els.modalExport.classList.remove('open'));
    els.btnConfirmExport.addEventListener('click', executePngExport);

    if (els.btnSaveBase) {
      els.btnSaveBase.addEventListener('click', (e) => {
        saveMapToBase(!!e.shiftKey);
      });
    }
    if (els.optExportBaseJs) {
      els.optExportBaseJs.addEventListener('click', () => {
        closeAllDropdowns();
        saveMapToBase(true);
      });
    }
    if (els.optExportPmzmap) {
      els.optExportPmzmap.addEventListener('click', exportPmzMapPackage);
    }
    if (els.optExportBaseTiles) {
      els.optExportBaseTiles.addEventListener('click', saveCustomMapToProjectFolder);
    }

    els.btnHelp.addEventListener('click', () => els.modalHelp.classList.add('open'));
    els.modalHelpClose.addEventListener('click', () => els.modalHelp.classList.remove('open'));
    els.btnCloseHelp.addEventListener('click', () => els.modalHelp.classList.remove('open'));

    els.btnCloseInspector.addEventListener('click', () => els.inspectorPanel.classList.add('collapsed'));
    setupInspectorTabs();
    setupInspectorFormBindings();

    els.infoCardClose.addEventListener('click', () => els.infoCard.classList.remove('open'));
  }

  function resizeCanvas() {
    const rect = els.viewportContainer.getBoundingClientRect();
    // Use native devicePixelRatio up to 3x (so 3x Retina iPhones render 1:1 physical pixels without 1.5x compositor blur/warp!)
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const physW = Math.max(1, Math.round(rect.width * dpr));
    const physH = Math.max(1, Math.round(rect.height * dpr));
    const cssW = physW / dpr;
    const cssH = physH / dpr;
    state.viewport.cssWidth = cssW;
    state.viewport.cssHeight = cssH;
    state.viewport.dpr = dpr;
    els.canvas.width = physW;
    els.canvas.height = physH;
    els.canvas.style.width = `${cssW}px`;
    els.canvas.style.height = `${cssH}px`;
    updateZoomText();
    render();
  }

  function setupDropdown(btn, container) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = container.classList.contains('open');
      closeAllDropdowns();
      if (!isOpen) container.classList.add('open');
    });
    document.addEventListener('click', () => container.classList.remove('open'));
  }

  function closeAllDropdowns() {
    if (els.dropdownExport) els.dropdownExport.classList.remove('open');
    if (els.dropdownImport) els.dropdownImport.classList.remove('open');
    if (els.dropdownLayers) els.dropdownLayers.classList.remove('open');
  }

  function syncLayerCheckboxes() {
    if (els.layerAutoZoom) els.layerAutoZoom.checked = state.layers.autoZoom;
    if (els.layerShowStates) els.layerShowStates.checked = state.layers.showStates;
    if (els.layerShowProvinces) els.layerShowProvinces.checked = state.layers.showProvinces;
    if (els.layerShowCities) els.layerShowCities.checked = state.layers.showCities;
    if (els.layerShowDistricts) els.layerShowDistricts.checked = state.layers.showDistricts;
    if (els.layerShowHouses) els.layerShowHouses.checked = state.layers.showHouses;
    if (els.layerCitiesOverProvinces) els.layerCitiesOverProvinces.checked = state.layers.showCitiesOverProvinces;
    if (els.layerPinnedOnly) els.layerPinnedOnly.checked = state.layers.showPinnedOnly;
    updateLayersHideBtn();
  }

  function updateLayersHideBtn() {
    if (!els.btnLayersHideProvinces) return;
    if (state.layers.showProvinces) {
      els.btnLayersHideProvinces.innerHTML = '<img src="icons/mc/barrier.png" class="mc-icon" alt=""> <span>Вимкнути всі області</span>';
      els.btnLayersHideProvinces.style.color = '#ff6b6b';
      els.btnLayersHideProvinces.style.borderColor = '#c0392b';
      els.btnLayersHideProvinces.title = 'Вимкнути відображення всіх областей на мапі (включно із закріпленими)';
    } else {
      els.btnLayersHideProvinces.innerHTML = '<img src="icons/mc/filled_map.png" class="mc-icon" alt=""> <span>Увімкнути області</span>';
      els.btnLayersHideProvinces.style.color = '#2ecc71';
      els.btnLayersHideProvinces.style.borderColor = '#27ae60';
      els.btnLayersHideProvinces.title = 'Увімкнути відображення областей на мапі';
    }
  }

  // --- Mouse & Pan/Zoom Handlers ---
  function onMouseMove(e) {
    const rect = els.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    state.mouseScreenPos = { x: sx, y: sy };

    const worldPos = screenToWorld(sx, sy);
    const mcPos = worldToMinecraft(worldPos.x, worldPos.y);

    els.hudCoordinates.innerHTML = `<span>X: ${mcPos.x}</span><span>|</span><span>Z: ${mcPos.z}</span>`;

    // Dragging active element or viewport
    if (state.isDragging) {
      const dx = sx - state.dragStart.x;
      const dy = sy - state.dragStart.y;

      if (state.dragTarget === 'viewport') {
        state.viewport.x -= dx / state.viewport.zoom;
        state.viewport.y -= dy / state.viewport.zoom;
        state.dragStart = { x: sx, y: sy };
        requestRender();
      } else if (state.dragTarget === 'marker') {
        const marker = state.data.markers.find(m => m.id === state.dragTargetId);
        if (marker) {
          // Snap to 0.5 blocks so markers attach cleanly to BOTH pixel corners (.0) AND pixel centers (.5)!
          marker.x = state.snapGrid ? snap(state.dragInitialPos.x + dx / state.viewport.zoom, 0.5) : (state.dragInitialPos.x + dx / state.viewport.zoom);
          marker.y = state.snapGrid ? snap(state.dragInitialPos.y + dy / state.viewport.zoom, 0.5) : (state.dragInitialPos.y + dy / state.viewport.zoom);
          updateInspectorUI();
          requestRender();
        }
      } else if (state.dragTarget === 'marker-label') {
        const marker = state.data.markers.find(m => m.id === state.dragTargetId);
        if (marker) {
          marker.labelOffset = {
            x: state.dragInitialPos.x + dx / state.viewport.zoom,
            y: state.dragInitialPos.y + dy / state.viewport.zoom
          };
          requestRender();
        }
      } else if (state.dragTarget === 'marker-banner') {
        const marker = state.data.markers.find(m => m.id === state.dragTargetId);
        if (marker) {
          marker.bannerOffset = {
            x: state.dragInitialPos.x + dx / state.viewport.zoom,
            y: state.dragInitialPos.y + dy / state.viewport.zoom
          };
          requestRender();
        }
      } else if (state.dragTarget === 'zone-vertex') {
        const zone = state.data.zones.find(z => z.id === state.dragTargetId);
        if (zone && zone.points && zone.points[state.hoveredVertexIdx]) {
          const pt = zone.points[state.hoveredVertexIdx];
          pt.x = state.snapGrid ? snap(state.dragInitialPos.x + dx / state.viewport.zoom) : (state.dragInitialPos.x + dx / state.viewport.zoom);
          pt.y = state.snapGrid ? snap(state.dragInitialPos.y + dy / state.viewport.zoom) : (state.dragInitialPos.y + dy / state.viewport.zoom);
          requestRender();
        }
      } else if (state.dragTarget === 'zone-label') {
        const zone = state.data.zones.find(z => z.id === state.dragTargetId);
        if (zone) {
          if (!zone.labelPos) zone.labelPos = calculateZoneCenter(zone);
          zone.labelPos.x = state.dragInitialPos.x + dx / state.viewport.zoom;
          zone.labelPos.y = state.dragInitialPos.y + dy / state.viewport.zoom;
          requestRender();
        }
      } else if (state.dragTarget === 'zone-banner') {
        const zone = state.data.zones.find(z => z.id === state.dragTargetId);
        if (zone) {
          zone.bannerOffset = {
            x: state.dragInitialPos.x + dx / state.viewport.zoom,
            y: state.dragInitialPos.y + dy / state.viewport.zoom
          };
          requestRender();
        }
      } else if (state.dragTarget === 'zone-body') {
        const dxWorld = dx / state.viewport.zoom;
        const dyWorld = dy / state.viewport.zoom;
        const dxBlocks = state.snapGrid ? snap(dxWorld, 1) : Math.round(dxWorld);
        const dyBlocks = state.snapGrid ? snap(dyWorld, 1) : Math.round(dyWorld);

        if (state.dragInitialZones && state.dragInitialZones.length > 0) {
          if ((dxBlocks !== 0 || dyBlocks !== 0) && !state.historyPushed) {
            pushHistoryState();
            state.historyPushed = true;
          }
          state.dragInitialZones.forEach(item => {
            const z = item.zone;
            if (item.initialPoints) {
              z.points = item.initialPoints.map(p => ({
                x: p.x + dxBlocks,
                y: p.y + dyBlocks
              }));
            }
            if (item.initialPixels) {
              z.pixels = item.initialPixels.map(p => ({
                x: p.x + dxBlocks,
                y: p.y + dyBlocks,
                w: p.w,
                h: p.h
              }));
            }
            if (item.initialLabelPos) {
              z.labelPos = {
                x: item.initialLabelPos.x + dxBlocks,
                y: item.initialLabelPos.y + dyBlocks
              };
            }
            invalidateZoneCache(z);
          });
          state.dragMoved = (dxBlocks !== 0 || dyBlocks !== 0);
          const selObj = getSelectedObject();
          if (selObj && (selObj.type === 'zone' || selObj.kind === 'zone') && els.propZoneMcX && els.propZoneMcZ) {
            const c = selObj.labelPos || calculateZoneCenter(selObj);
            const mc = worldToMinecraft(c.x, c.y);
            els.propZoneMcX.value = mc.x;
            els.propZoneMcZ.value = mc.z;
          }
          requestRender();
        }
      }
      return;
    }

    // Active tool drawing
    if (state.mode === 'edit') {
      if (state.tool === 'brush' && state.drawingBrush) {
        if (state.lastBrushPos) {
          paintBrushLine(state.lastBrushPos.x, state.lastBrushPos.y, worldPos.x, worldPos.y);
        } else {
          paintBrushPixel(worldPos.x, worldPos.y);
        }
        state.lastBrushPos = { x: worldPos.x, y: worldPos.y };
        requestRender();
        return;
      } else if (state.tool === 'eraser' && state.drawingBrush) {
        if (state.lastBrushPos) {
          eraseBrushLine(state.lastBrushPos.x, state.lastBrushPos.y, worldPos.x, worldPos.y);
        } else {
          erasePixelsAt(worldPos.x, worldPos.y);
        }
        state.lastBrushPos = { x: worldPos.x, y: worldPos.y };
        requestRender();
        return;
      }
    }

    // Hover hit test
    const hit = hitTest(sx, sy);
    const prevHoveredId = state.hoveredId;
    const prevHoveredPart = state.hoveredPart;
    const prevHoveredVertexIdx = state.hoveredVertexIdx;

    state.hoveredId = hit ? hit.id : null;
    state.hoveredPart = hit ? hit.part : null;
    state.hoveredVertexIdx = (hit && hit.vertexIdx !== undefined) ? hit.vertexIdx : -1;

    if (state.mode === 'view') {
      els.canvas.style.cursor = (hit && hit.target && hit.target.link) ? 'pointer' : 'grab';
    } else {
      if (state.tool === 'select') {
        if (hit) {
          if (hit.part === 'vertex') {
            els.canvas.style.cursor = 'crosshair';
          } else if (hit.part === 'banner' || hit.part === 'label' || hit.part === 'body') {
            els.canvas.style.cursor = 'move';
          } else {
            els.canvas.style.cursor = 'pointer';
          }
        } else {
          els.canvas.style.cursor = 'default';
        }
      } else if (state.tool === 'duplicate') {
        const hasSrc = !!getSelectedObject();
        els.canvas.style.cursor = hasSrc ? 'copy' : (hit ? 'pointer' : 'crosshair');
      } else if (state.tool === 'marker' || state.tool === 'pixel-poly' || state.tool === 'brush' || state.tool === 'eraser' || state.tool === 'bucket') {
        els.canvas.style.cursor = 'crosshair';
      }
    }

    const isDrawingTool = (state.mode === 'edit' && (state.tool === 'marker' || state.tool === 'pixel-poly' || state.tool === 'brush' || state.tool === 'eraser' || state.tool === 'bucket' || state.tool === 'duplicate'));
    const hoverChanged = (state.hoveredId !== prevHoveredId || state.hoveredPart !== prevHoveredPart || state.hoveredVertexIdx !== prevHoveredVertexIdx);

    if (hoverChanged || isDrawingTool) {
      requestRender();
    }
  }

  function onMouseDown(e) {
    if (e.button !== 0 && e.button !== 1) return;
    const rect = els.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const worldPos = screenToWorld(sx, sy);

    if (state.pickingMoveTarget) {
      const targetObj = state.pickingMoveTarget;
      state.pickingMoveTarget = null;
      els.canvas.style.cursor = 'default';

      const isMarkerTarget = (targetObj.type === 'marker' || targetObj.kind === 'marker');
      const curCenter = isMarkerTarget
        ? { x: targetObj.x, y: targetObj.y }
        : (targetObj.labelPos || calculateZoneCenter(targetObj));

      const snapStep = isMarkerTarget ? 0.5 : 1;
      const targetWorld = state.snapGrid
        ? { x: snap(worldPos.x, snapStep), y: snap(worldPos.y, snapStep) }
        : { x: Math.round(worldPos.x), y: Math.round(worldPos.y) };

      const dxBlocks = targetWorld.x - (isMarkerTarget ? curCenter.x : Math.round(curCenter.x));
      const dyBlocks = targetWorld.y - (isMarkerTarget ? curCenter.y : Math.round(curCenter.y));

      moveObject(targetObj, dxBlocks, dyBlocks);
      showToast(`Об'єкт "${targetObj.name}" переміщено до нових координат!`, 'success');
      return;
    }

    if (e.button === 1 || e.spaceKey) {
      state.isDragging = true;
      state.dragTarget = 'viewport';
      state.dragStart = { x: sx, y: sy };
      return;
    }

    if (state.mode === 'view') {
      const hit = hitTest(sx, sy);
      if (hit && hit.target) {
        showInfoCard(hit.target, sx, sy);
      } else {
        els.infoCard.classList.remove('open');
        state.isDragging = true;
        state.dragTarget = 'viewport';
        state.dragStart = { x: sx, y: sy };
        els.canvas.style.cursor = 'grabbing';
      }
      return;
    }

    // In Edit Mode
    if (state.mode === 'edit') {
      const isMulti = e.shiftKey || e.ctrlKey;
      if (state.tool === 'select') {
        const hit = hitTest(sx, sy);
        if (hit) {
          if (isMulti) {
            selectObject(hit.id, true);
            return;
          }

          if (!state.selectedIds.has(hit.id)) {
            selectObject(hit.id, false);
          }
          state.isDragging = true;
          state.dragStart = { x: sx, y: sy };

          if (hit.type === 'marker' && hit.part === 'label') {
            pushHistoryState();
            state.dragTarget = 'marker-label';
            state.dragTargetId = hit.id;
            const lOff = hit.target.labelOffset || { x: 0, y: 0 };
            state.dragInitialPos = { x: lOff.x, y: lOff.y };
          } else if (hit.type === 'marker' && hit.part === 'banner') {
            pushHistoryState();
            state.dragTarget = 'marker-banner';
            state.dragTargetId = hit.id;
            const off = hit.target.bannerOffset || { x: 0, y: 0 };
            state.dragInitialPos = { x: off.x, y: off.y };
          } else if (hit.type === 'marker') {
            pushHistoryState();
            state.dragTarget = 'marker';
            state.dragTargetId = hit.id;
            state.dragInitialPos = { x: hit.target.x, y: hit.target.y };
          } else if (hit.type === 'zone' && hit.part === 'vertex') {
            pushHistoryState();
            state.dragTarget = 'zone-vertex';
            state.dragTargetId = hit.id;
            const pt = hit.target.points[hit.vertexIdx];
            state.dragInitialPos = { x: pt.x, y: pt.y };
          } else if (hit.type === 'zone' && hit.part === 'banner') {
            pushHistoryState();
            state.dragTarget = 'zone-banner';
            state.dragTargetId = hit.id;
            const off = hit.target.bannerOffset || { x: 0, y: 0 };
            state.dragInitialPos = { x: off.x, y: off.y };
          } else if (hit.type === 'zone' && hit.part === 'label') {
            pushHistoryState();
            state.dragTarget = 'zone-label';
            state.dragTargetId = hit.id;
            const pos = hit.target.labelPos || calculateZoneCenter(hit.target);
            state.dragInitialPos = { x: pos.x, y: pos.y };
          } else if (hit.type === 'zone' && (hit.part === 'body' || !hit.part)) {
            state.dragTarget = 'zone-body';
            state.dragTargetId = hit.id;
            state.dragMoved = false;
            state.historyPushed = false;
            state.dragInitialZones = [];
            const targetIds = (state.selectedIds && state.selectedIds.size > 0 && state.selectedIds.has(hit.id))
              ? Array.from(state.selectedIds)
              : [hit.id];
            targetIds.forEach(tid => {
              const z = state.data.zones.find(zone => zone.id === tid);
              if (z) {
                state.dragInitialZones.push({
                  zone: z,
                  initialPoints: z.points ? z.points.map(p => ({ x: p.x, y: p.y })) : null,
                  initialPixels: z.pixels ? z.pixels.map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h })) : null,
                  initialLabelPos: z.labelPos ? { x: z.labelPos.x, y: z.labelPos.y } : null
                });
              }
            });
          } else {
            state.dragTarget = 'viewport';
          }
        } else {
          if (!isMulti) {
            deselectObject();
          }
          state.isDragging = true;
          state.dragTarget = 'viewport';
          state.dragStart = { x: sx, y: sy };
        }
      } else if (state.tool === 'marker') {
        pushHistoryState();
        // Snap to 0.5 blocks -> snaps to BOTH pixel corners (.0) AND pixel centers (.5)!
        const ptX = state.snapGrid ? snap(worldPos.x, 0.5) : Math.round(worldPos.x * 2) / 2;
        const ptY = state.snapGrid ? snap(worldPos.y, 0.5) : Math.round(worldPos.y * 2) / 2;
        const newMarker = {
          id: generateId('m'),
          name: 'Нова точка',
          x: ptX,
          y: ptY,
          icon: 'point',
          color: '#ffffff',
          fontSize: 14,
          link: ''
        };
        state.data.markers.push(newMarker);
        selectObject(newMarker.id);
        setTool('select');
        showToast('Точку додано!');
      } else if (state.tool === 'pixel-poly') {
        const bx = Math.floor(worldPos.x);
        const by = Math.floor(worldPos.y);

        if (!state.drawingPolygon) {
          state.drawingPolygon = [{ x: bx, y: by }];
        } else {
          const first = state.drawingPolygon[0];
          const dist = Math.hypot(first.x - bx, first.y - by);
          if (state.drawingPolygon.length >= 3 && dist <= 1.5) {
            finishPixelPolygonDrawing();
          } else {
            const last = state.drawingPolygon[state.drawingPolygon.length - 1];
            if (last.x !== bx || last.y !== by) {
              state.drawingPolygon.push({ x: bx, y: by });
            }
          }
        }
        render();
      } else if (state.tool === 'brush') {
        state.drawingBrush = true;
        state.lastBrushPos = { x: worldPos.x, y: worldPos.y };
        pushHistoryState();
        paintBrushPixel(worldPos.x, worldPos.y);
      } else if (state.tool === 'eraser') {
        // Eraser clicked!
        state.drawingBrush = true;
        state.lastBrushPos = { x: worldPos.x, y: worldPos.y };
        pushHistoryState();
        erasePixelsAt(worldPos.x, worldPos.y);
      } else if (state.tool === 'bucket') {
        const bx = Math.floor(worldPos.x);
        const by = Math.floor(worldPos.y);
        executeFloodFill(bx, by);
      } else if (state.tool === 'duplicate') {
        const src = getSelectedObject();
        if (!src || e.altKey) {
          const hit = hitTest(sx, sy);
          if (hit && hit.target) {
            selectObject(hit.id, false);
            showToast(`Обрано для дублювання: «${(hit.target.name || 'Локація').replace(/\n/g, ' ')}». Клікніть куди вставити!`, 'success');
          } else {
            showToast('Клікніть по локації (зоні або точці), яку хочете продублювати', 'info');
          }
        } else {
          duplicateObjectAt(src, worldPos.x, worldPos.y);
        }
      }
    }
  }

  function onMouseUp() {
    if (state.isDragging) {
      if (state.dragTarget === 'zone-body') {
        if (state.dragMoved) {
          saveUserData();
          updateInspectorUI();
          showToast('Зону переміщено!', 'success');
        }
        state.dragInitialZones = null;
        state.dragMoved = false;
        state.historyPushed = false;
      }
      state.isDragging = false;
      state.dragTarget = null;
      state.dragTargetId = null;
      if (state.mode === 'view') {
        els.canvas.style.cursor = 'grab';
      }
      saveUserData();
    }

    if (state.drawingBrush) {
      state.drawingBrush = false;
      state.lastBrushPos = null;
      saveUserData();
    }
  }

  // --- Touch & Mobile Gesture Engine (1-finger pan/tap/edit + 2-finger pinch-zoom) ---
  const touchState = {
    mode: 'none', // 'none' | 'pan' | 'pinch' | 'edit'
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    pinchAnchorWorldX: 0,
    pinchAnchorWorldY: 0
  };

  function updateHudCoordsFromScreen(sx, sy) {
    const worldPos = screenToWorld(sx, sy);
    const mcPos = worldToMinecraft(worldPos.x, worldPos.y);
    if (els.hudCoordinates) {
      els.hudCoordinates.innerHTML = `<span>X: ${mcPos.x}</span><span>|</span><span>Z: ${mcPos.z}</span>`;
    }
  }

  function startTouchPinch(t0, t1, rect) {
    if (touchState.mode === 'edit') {
      onMouseUp();
    }
    const x0 = t0.clientX - rect.left;
    const y0 = t0.clientY - rect.top;
    const x1 = t1.clientX - rect.left;
    const y1 = t1.clientY - rect.top;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const anchor = screenToWorld(mx, my);

    touchState.mode = 'pinch';
    touchState.moved = true;
    touchState.pinchStartDist = Math.max(10, Math.hypot(x1 - x0, y1 - y0));
    touchState.pinchStartZoom = state.viewport.zoom;
    touchState.pinchAnchorWorldX = anchor.x;
    touchState.pinchAnchorWorldY = anchor.y;
    els.infoCard.classList.remove('open');
  }

  function onTouchStart(e) {
    if (!e.touches || e.touches.length === 0) return;
    e.preventDefault();
    closeAllDropdowns();

    const rect = els.canvas.getBoundingClientRect();

    if (e.touches.length >= 2) {
      startTouchPinch(e.touches[0], e.touches[1], rect);
      return;
    }

    const t = e.touches[0];
    const sx = t.clientX - rect.left;
    const sy = t.clientY - rect.top;
    state.mouseScreenPos = { x: sx, y: sy };
    updateHudCoordsFromScreen(sx, sy);

    if (state.mode === 'view' && !state.pickingMoveTarget) {
      touchState.mode = 'pan';
      touchState.startX = sx;
      touchState.startY = sy;
      touchState.lastX = sx;
      touchState.lastY = sy;
      touchState.moved = false;
      return;
    }

    // Edit mode or picking move target -> delegate 1-finger touch to mouse handlers
    touchState.mode = 'edit';
    touchState.startX = sx;
    touchState.startY = sy;
    touchState.lastX = sx;
    touchState.lastY = sy;
    touchState.moved = false;
    onMouseDown({
      button: 0,
      clientX: t.clientX,
      clientY: t.clientY,
      shiftKey: false,
      ctrlKey: false
    });
  }

  function onTouchMove(e) {
    if (!e.touches || e.touches.length === 0) return;
    e.preventDefault();
    const rect = els.canvas.getBoundingClientRect();

    if (e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      if (touchState.mode !== 'pinch') {
        startTouchPinch(t0, t1, rect);
        return;
      }

      const x0 = t0.clientX - rect.left;
      const y0 = t0.clientY - rect.top;
      const x1 = t1.clientX - rect.left;
      const y1 = t1.clientY - rect.top;
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const dist = Math.max(10, Math.hypot(x1 - x0, y1 - y0));

      const newZoom = clamp(
        touchState.pinchStartZoom * (dist / touchState.pinchStartDist),
        state.viewport.minZoom,
        state.viewport.maxZoom
      );
      const viewW = state.viewport.cssWidth || els.canvas.width;
      const viewH = state.viewport.cssHeight || els.canvas.height;

      state.viewport.zoom = newZoom;
      state.viewport.x = touchState.pinchAnchorWorldX - (mx - viewW / 2) / newZoom;
      state.viewport.y = touchState.pinchAnchorWorldY - (my - viewH / 2) / newZoom;

      state.lastZoomTime = performance.now();
      if (state.isCustomMap) {
        if (state.zoomIdleTimer) clearTimeout(state.zoomIdleTimer);
        state.zoomIdleTimer = setTimeout(() => {
          state.zoomIdleTimer = null;
          requestRender();
        }, ZOOM_TILE_DEBOUNCE_MS + 10);
      }

      updateHudCoordsFromScreen(mx, my);
      updateZoomText();
      requestRender();
      return;
    }

    const t = e.touches[0];
    const sx = t.clientX - rect.left;
    const sy = t.clientY - rect.top;

    if (touchState.mode === 'pan') {
      const dx = sx - touchState.lastX;
      const dy = sy - touchState.lastY;
      if (!touchState.moved && Math.hypot(sx - touchState.startX, sy - touchState.startY) > 8) {
        touchState.moved = true;
        els.infoCard.classList.remove('open');
      }
      if (touchState.moved) {
        state.viewport.x -= dx / state.viewport.zoom;
        state.viewport.y -= dy / state.viewport.zoom;
        requestRender();
      }
      touchState.lastX = sx;
      touchState.lastY = sy;
      updateHudCoordsFromScreen(sx, sy);
    } else if (touchState.mode === 'edit') {
      if (Math.hypot(sx - touchState.startX, sy - touchState.startY) > 6) {
        touchState.moved = true;
      }
      touchState.lastX = sx;
      touchState.lastY = sy;
      onMouseMove({
        clientX: t.clientX,
        clientY: t.clientY
      });
    }
  }

  function onTouchEnd(e) {
    const remaining = e.touches ? e.touches.length : 0;

    // Smoothly transition from 2-finger pinch back to 1-finger pan without jumping or tapping
    if (remaining === 1 && touchState.mode === 'pinch') {
      const rect = els.canvas.getBoundingClientRect();
      const t = e.touches[0];
      const sx = t.clientX - rect.left;
      const sy = t.clientY - rect.top;
      touchState.mode = 'pan';
      touchState.lastX = sx;
      touchState.lastY = sy;
      touchState.moved = true;
      return;
    }

    if (remaining === 0) {
      if (touchState.mode === 'pan' && !touchState.moved) {
        const hit = hitTest(touchState.startX, touchState.startY);
        if (hit && hit.target) {
          showInfoCard(hit.target, touchState.startX, touchState.startY);
        } else {
          els.infoCard.classList.remove('open');
        }
      } else if (touchState.mode === 'edit') {
        onMouseUp();
      }
      touchState.mode = 'none';
      state.mouseScreenPos = { x: -100, y: -100 };
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const rect = els.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoomAt(mx, my, zoomFactor);
  }

  function onDoubleClick() {
    if (state.mode === 'edit' && state.tool === 'pixel-poly' && state.drawingPolygon) {
      finishPixelPolygonDrawing();
    }
  }

  function zoomAt(sx, sy, factor) {
    const oldZoom = state.viewport.zoom;
    const newZoom = clamp(oldZoom * factor, state.viewport.minZoom, state.viewport.maxZoom);
    if (newZoom === oldZoom) return;

    const viewW = state.viewport.cssWidth || els.canvas.width;
    const viewH = state.viewport.cssHeight || els.canvas.height;
    const mouseWorldX = state.viewport.x + (sx - viewW / 2) / oldZoom;
    const mouseWorldY = state.viewport.y + (sy - viewH / 2) / oldZoom;

    state.viewport.zoom = newZoom;
    state.viewport.x = mouseWorldX - (sx - viewW / 2) / newZoom;
    state.viewport.y = mouseWorldY - (sy - viewH / 2) / newZoom;

    // Mark active zoom so rapid wheel scrolling never stalls on intermediate tile extraction
    state.lastZoomTime = performance.now();
    if (state.isCustomMap) {
      if (state.zoomIdleTimer) clearTimeout(state.zoomIdleTimer);
      state.zoomIdleTimer = setTimeout(() => {
        state.zoomIdleTimer = null;
        requestRender();
      }, ZOOM_TILE_DEBOUNCE_MS + 10);
    }

    updateZoomText();
    requestRender();
  }

  function zoomBy(factor) {
    const viewW = state.viewport.cssWidth || els.canvas.width;
    const viewH = state.viewport.cssHeight || els.canvas.height;
    zoomAt(viewW / 2, viewH / 2, factor);
  }

  function centerCameraOn(wx, wy, zoom = null) {
    state.viewport.x = wx;
    state.viewport.y = wy;
    if (zoom) state.viewport.zoom = clamp(zoom, state.viewport.minZoom, state.viewport.maxZoom);
    updateZoomText();
    render();
  }

  function fitMapToScreen() {
    const w = state.viewport.cssWidth || els.canvas.width;
    const h = state.viewport.cssHeight || els.canvas.height;
    const mapSize = getCurrentMapSize();
    const scale = Math.min(w / mapSize.width, h / mapSize.height) * 0.95;
    state.viewport.x = mapSize.width / 2;
    state.viewport.y = mapSize.height / 2;
    state.viewport.zoom = clamp(scale, state.viewport.minZoom, state.viewport.maxZoom);
    updateZoomText();
    render();
  }

  function updateZoomText() {
    els.hudZoomText.textContent = `${Math.round(state.viewport.zoom * 100)}%`;
  }

  function onMinimapClick(e) {
    const rect = els.minimapCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const mapSize = getCurrentMapSize();

    state.viewport.x = (mx / rect.width) * mapSize.width;
    state.viewport.y = (my / rect.height) * mapSize.height;
    render();
  }

  // --- Drawing Tool Finalizations ---
  function finishPixelPolygonDrawing() {
    if (!state.drawingPolygon || state.drawingPolygon.length < 3) {
      state.drawingPolygon = null;
      render();
      return;
    }

    pushHistoryState();
    const pts = state.drawingPolygon;
    const pixels = polygonToPixels(pts);

    if (!pixels || pixels.length === 0) {
      showToast('Не вдалося сформувати блоки для цієї зони', 'error');
      state.drawingPolygon = null;
      render();
      return;
    }

    const newZone = {
      id: generateId('z'),
      name: 'Піксельна зона',
      fillColor: '#3498db',
      opacity: 0.35,
      borderColor: '#ffffff',
      borderWidth: 0.5,
      fontSize: 16,
      textColor: '#ffffff',
      link: '',
      pixels: pixels,
      labelPos: calculateZoneCenter({ pixels: pixels })
    };

    state.data.zones.push(newZone);
    invalidateZoneCache(newZone);
    state.drawingPolygon = null;
    saveUserData();
    selectObject(newZone.id);
    setTool('select');
    showToast('Піксельну зону створено!', 'success');
  }

  // Unified Pixel Painting: unites all painted blocks in one deduplicated pixel grid!
  function paintBrushPixel(wx, wy) {
    const size = getBrushSize();
    const bx = Math.floor(wx / size) * size;
    const by = Math.floor(wy / size) * size;

    let targetZone = state.data.zones.find(z => z.id === state.selectedId && z.pixels);
    if (!targetZone) {
      targetZone = {
        id: generateId('z'),
        name: 'Піксельна зона',
        fillColor: '#8e44ad',
        opacity: 0.4,
        borderColor: '#ffffff',
        borderWidth: 0.5,
        fontSize: 16,
        textColor: '#ffffff',
        link: '',
        pixels: [],
        labelPos: { x: bx + size / 2, y: by + size / 2 }
      };
      state.data.zones.push(targetZone);
      selectObject(targetZone.id);
    }

    if (!targetZone.pixels) targetZone.pixels = [];

    // Deduplicate: check if this block position already exists
    const exists = targetZone.pixels.some(p => p.x === bx && p.y === by);
    if (!exists) {
      targetZone.pixels.push({ x: bx, y: by, w: size, h: size });
      invalidateZoneCache(targetZone);
      requestRender();
    }
  }

  function paintBrushLine(x0, y0, x1, y1) {
    const size = getBrushSize();
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const stepSize = Math.max(0.5, size * 0.5);
    const steps = Math.max(1, Math.ceil(dist / stepSize));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      paintBrushPixel(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
  }

  function eraseBrushLine(x0, y0, x1, y1) {
    const size = getBrushSize();
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const stepSize = Math.max(0.5, size * 0.5);
    const steps = Math.max(1, Math.ceil(dist / stepSize));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      erasePixelsAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
  }

  // Robust Eraser: Erases EXACTLY the red preview square [ex0, ex0+size) x [ey0, ey0+size)!
  function erasePixelsAt(wx, wy) {
    const size = getBrushSize();
    const ex0 = Math.floor(wx / size) * size;
    const ey0 = Math.floor(wy / size) * size;
    const ex1 = ex0 + size;
    const ey1 = ey0 + size;
    let anyErased = false;
    let zoneDeleted = false;

    for (let i = state.data.zones.length - 1; i >= 0; i--) {
      const z = state.data.zones[i];
      if (!z.pixels || z.pixels.length === 0) continue;

      // Fast bbox reject: skip zones that don't intersect the eraser square at all
      const cache = ensureZoneCache(z);
      if (cache && cache.bbox) {
        if (cache.bbox.maxX <= ex0 || cache.bbox.minX >= ex1 || cache.bbox.maxY <= ey0 || cache.bbox.minY >= ey1) {
          continue;
        }
      }

      const nextPixels = [];
      let zoneChanged = false;
      const len = z.pixels.length;

      for (let pi = 0; pi < len; pi++) {
        const p = z.pixels[pi];
        const pw = p.w !== undefined ? p.w : 1;
        const ph = p.h !== undefined ? p.h : 1;
        const px0 = p.x;
        const py0 = p.y;
        const px1 = px0 + pw;
        const py1 = py0 + ph;

        // No overlap with eraser square -> keep pixel block untouched
        if (px1 <= ex0 || px0 >= ex1 || py1 <= ey0 || py0 >= ey1) {
          nextPixels.push(p);
          continue;
        }

        // Overlaps eraser square -> carve out exact intersection [ix0, ix1) x [iy0, iy1)
        zoneChanged = true;
        const ix0 = Math.max(px0, ex0);
        const iy0 = Math.max(py0, ey0);
        const ix1 = Math.min(px1, ex1);
        const iy1 = Math.min(py1, ey1);

        // If block was larger than 1x1 and only partially covered, keep exact remaining strips
        if (py0 < iy0) {
          nextPixels.push({ x: px0, y: py0, w: px1 - px0, h: iy0 - py0 });
        }
        if (iy1 < py1) {
          nextPixels.push({ x: px0, y: iy1, w: px1 - px0, h: py1 - iy1 });
        }
        if (px0 < ix0) {
          nextPixels.push({ x: px0, y: iy0, w: ix0 - px0, h: iy1 - iy0 });
        }
        if (ix1 < px1) {
          nextPixels.push({ x: ix1, y: iy0, w: px1 - ix1, h: iy1 - iy0 });
        }
      }

      if (zoneChanged) {
        z.pixels = nextPixels;
        anyErased = true;
        invalidateZoneCache(z);
        if (z.pixels.length === 0) {
          state.data.zones.splice(i, 1);
          state.selectedIds.delete(z.id);
          if (state.selectedId === z.id) {
            state.selectedId = state.selectedIds.values().next().value || null;
          }
          zoneDeleted = true;
          showToast('Порожню піксельну зону видалено');
        }
      }
    }

    if (anyErased) {
      if (zoneDeleted) updateInspectorUI();
      requestRender();
    }
  }

  // Authentic Flood Fill / Bucket Tool (BFS bounded to prevent freezes on leaks)
  function executeFloodFill(startX, startY) {
    // 1. Collect all occupied blocks as boundary obstacles
    const occupiedSet = new Set();
    state.data.zones.forEach(z => {
      if (z.pixels && z.pixels.length > 0) {
        z.pixels.forEach(p => {
          const pw = p.w !== undefined ? p.w : 1;
          const ph = p.h !== undefined ? p.h : 1;
          for (let dx = 0; dx < pw; dx++) {
            for (let dy = 0; dy < ph; dy++) {
              occupiedSet.add(`${p.x + dx}_${p.y + dy}`);
            }
          }
        });
      }
    });

    const startKey = `${startX}_${startY}`;
    if (occupiedSet.has(startKey)) {
      showToast('Цей блок уже заповнений. Клацніть усередині замкненої області.', 'error');
      return;
    }

    // 2. BFS Flood Fill bounded to max 30000 blocks or 180 blocks radius
    const queue = [{ x: startX, y: startY }];
    const visited = new Set([startKey]);
    const filledBlocks = [];
    const MAX_FILL_BLOCKS = 30000;
    const MAX_RADIUS = 180;
    let leaked = false;
    let head = 0;

    const dirs = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 }
    ];

    while (head < queue.length) {
      const curr = queue[head++];
      filledBlocks.push(curr);

      if (filledBlocks.length > MAX_FILL_BLOCKS || 
          Math.abs(curr.x - startX) > MAX_RADIUS || 
          Math.abs(curr.y - startY) > MAX_RADIUS) {
        leaked = true;
        break;
      }

      for (let i = 0; i < 4; i++) {
        const nx = curr.x + dirs[i].dx;
        const ny = curr.y + dirs[i].dy;
        const nKey = `${nx}_${ny}`;
        if (!occupiedSet.has(nKey) && !visited.has(nKey)) {
          visited.add(nKey);
          queue.push({ x: nx, y: ny });
        }
      }
    }

    if (leaked) {
      showToast('Область не замкнена! Замкніть контур перед заливкою.', 'error');
      return;
    }

    if (filledBlocks.length === 0) return;

    pushHistoryState();

    let targetZone = null;
    if (state.selectedId) {
      targetZone = state.data.zones.find(z => z.id === state.selectedId);
    }

    if (targetZone) {
      if (!targetZone.pixels) targetZone.pixels = [];
      targetZone.pixels.push(...filledBlocks);
      invalidateZoneCache(targetZone);
      targetZone.labelPos = calculateZoneCenter(targetZone);
      saveUserData();
      render();
      showToast(`Залито ${filledBlocks.length} блоків у зону "${targetZone.name}"!`, 'success');
    } else {
      const newZone = {
        id: generateId('z'),
        name: 'Нова зона',
        fillColor: '#3498db',
        opacity: 0.35,
        borderColor: '#ffffff',
        borderWidth: 0.5,
        fontSize: 16,
        textColor: '#ffffff',
        link: '',
        pixels: filledBlocks,
        labelPos: calculateZoneCenter({ pixels: filledBlocks })
      };
      state.data.zones.push(newZone);
      invalidateZoneCache(newZone);
      saveUserData();
      selectObject(newZone.id);
      render();
      showToast(`Створено нову зону заливкою (${filledBlocks.length} блоків)!`, 'success');
    }
  }

  // --- Mode & Tool Selectors ---
  function setMode(mode) {
    state.mode = mode;
    els.btnModeView.classList.toggle('active', mode === 'view');
    els.btnModeEdit.classList.toggle('active', mode === 'edit');

    if (mode === 'edit') {
      els.floatingToolbar.style.display = 'flex';
      els.inspectorPanel.classList.remove('collapsed');
      setTool('select');
      showToast('Увімкнено режим редагування');
    } else {
      els.floatingToolbar.style.display = 'none';
      els.inspectorPanel.classList.add('collapsed');
      state.drawingPolygon = null;
      deselectObject();
      showToast('Увімкнено режим перегляду');
    }
    render();
  }

  function setTool(tool) {
    state.tool = tool;
    const toolBtns = [
      { el: els.toolSelect, tool: 'select' },
      { el: els.toolMarker, tool: 'marker' },
      { el: els.toolPixelPoly, tool: 'pixel-poly' },
      { el: els.toolBrush, tool: 'brush' },
      { el: els.toolEraser, tool: 'eraser' },
      { el: els.toolBucket, tool: 'bucket' },
      { el: els.toolDuplicate, tool: 'duplicate' }
    ];
    toolBtns.forEach(b => {
      if (b.el) b.el.classList.toggle('active', b.tool === tool);
    });

    state.drawingPolygon = null;
    if (tool === 'duplicate') {
      const src = getSelectedObject();
      if (src) {
        showToast(`Режим дублювання: клікніть куди вставити копію «${(src.name || 'Локація').replace(/\n/g, ' ')}» (Alt+клік — обрати іншу)`, 'info');
      } else {
        showToast('Режим дублювання: клікніть по локації, щоб скопіювати її', 'info');
      }
    }
    render();
  }

  function onKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      saveMapToBase(!!e.shiftKey);
      return;
    }

    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      setMode(state.mode === 'view' ? 'edit' : 'view');
    } else if (e.key === 'Escape') {
      if (state.drawingPolygon) {
        state.drawingPolygon = null;
        render();
        showToast('Малювання скасовано');
      } else if (state.tool === 'duplicate') {
        setTool('select');
        showToast('Вихід з інструменту дублювання');
      } else if (els.searchContainer.style.display !== 'none') {
        els.searchContainer.style.display = 'none';
      } else {
        deselectObject();
      }
    } else if (e.key === 'Enter') {
      if (state.drawingPolygon) finishPixelPolygonDrawing();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.mode === 'edit' && (state.selectedId || (state.selectedIds && state.selectedIds.size > 0))) {
        deleteSelected();
      }
    } else if (e.shiftKey && (e.key === 'm' || e.key === 'M')) {
      e.preventDefault();
      mergeSelectedZones();
    } else if (e.ctrlKey && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      undo();
    } else if (e.ctrlKey && (e.key === 'y' || e.key === 'Y')) {
      e.preventDefault();
      redo();
    } else if (e.ctrlKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      saveMapToBase(!!e.shiftKey);
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
      if (state.mode === 'edit') {
        e.preventDefault();
        duplicateSelected();
      }
    } else if (e.ctrlKey && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      toggleSearch();
    } else if (e.key === 'g' || e.key === 'G') {
      els.toolGrid.click();
    } else if (e.key === 'Escape') {
      if (state.pickingMoveTarget) {
        state.pickingMoveTarget = null;
        els.canvas.style.cursor = 'default';
        showToast('Вибір точки на карті скасовано', 'info');
        return;
      }
      if (els.modalMove && els.modalMove.classList.contains('open')) {
        closeMoveModal();
        return;
      }
    } else if (e.key === 'l' || e.key === 'L') {
      if (els.btnLayersMenu) els.btnLayersMenu.click();
    } else if (state.mode === 'edit') {
      if (e.key === 'v' || e.key === 'V') setTool('select');
      else if (e.key === 'm' || e.key === 'M') setTool('marker');
      else if (e.key === 'p' || e.key === 'P') setTool('pixel-poly');
      else if (e.key === 'b' || e.key === 'B') setTool('brush');
      else if (e.key === 'e' || e.key === 'E') setTool('eraser');
      else if (e.key === 'f' || e.key === 'F') setTool('bucket');
      else if (e.key === 'd' || e.key === 'D') setTool('duplicate');
    }
  }

  // --- Inspector Panel ---
  function setupInspectorTabs() {
    const tabBtns = els.inspectorPanel.querySelectorAll('.panel-tab-btn');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const target = btn.dataset.tab;
        els.inspectorPanel.querySelectorAll('.panel-tab-content').forEach(c => {
          c.classList.remove('active');
        });
        document.getElementById(target).classList.add('active');

        if (target === 'tab-objects') {
          populateObjectList();
        }
      });
    });
  }

  function setupInspectorFormBindings() {
    els.propName.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item) {
        item.name = els.propName.value;
        els.propNamePreview.textContent = item.name || 'Попередній перегляд';
        render();
      }
    });

    els.propWikiSelect.addEventListener('change', () => {
      const item = getSelectedObject();
      if (item) {
        item.link = els.propWikiSelect.value;
        els.propWikiCustom.value = item.link;
      }
    });

    els.propWikiCustom.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item) {
        item.link = els.propWikiCustom.value;
        els.propWikiSelect.value = item.link;
      }
    });

    els.propMarkerFontSize.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item && item.type !== 'zone') {
        item.fontSize = parseInt(els.propMarkerFontSize.value, 10);
        els.valMarkerFontSize.textContent = `${item.fontSize}px`;
        saveUserData();
        render();
      }
    });

    if (els.propMarkerFixedLabel) {
      els.propMarkerFixedLabel.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item && item.type !== 'zone') {
          item.fixedLabel = els.propMarkerFixedLabel.checked;
          saveUserData();
          render();
        }
      });
    }

    if (els.propMarkerBannerSize) {
      els.propMarkerBannerSize.addEventListener('input', () => {
        const item = getSelectedObject();
        if (item && item.type !== 'zone') {
          item.bannerSize = parseInt(els.propMarkerBannerSize.value, 10);
          if (els.valMarkerBannerSize) els.valMarkerBannerSize.textContent = `${item.bannerSize}%`;
          saveUserData();
          render();
        }
      });
    }

    if (els.propMarkerFixedBanner) {
      els.propMarkerFixedBanner.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item && item.type !== 'zone') {
          item.fixedBanner = els.propMarkerFixedBanner.checked;
          saveUserData();
          render();
        }
      });
    }

    els.propMarkerColor.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item) {
        item.color = els.propMarkerColor.value;
        els.propMarkerColorHex.value = item.color;
        render();
      }
    });
    els.propMarkerColor.addEventListener('change', () => {
      if (getSelectedObject()) saveUserData();
    });
    els.propMarkerColorHex.addEventListener('input', () => {
      const item = getSelectedObject();
      const norm = normalizeHexColor(els.propMarkerColorHex.value);
      if (item && norm) {
        item.color = norm;
        els.propMarkerColor.value = norm;
        render();
      }
    });
    els.propMarkerColorHex.addEventListener('change', () => {
      const item = getSelectedObject();
      if (!item) return;
      const norm = normalizeHexColor(els.propMarkerColorHex.value);
      if (norm) {
        item.color = norm;
        els.propMarkerColor.value = norm;
        els.propMarkerColorHex.value = norm;
        saveUserData();
        render();
      } else {
        els.propMarkerColorHex.value = item.color || '#ffffff';
      }
    });

    els.propMarkerMcX.addEventListener('change', () => {
      const item = getSelectedObject();
      if (item && item.type !== 'zone') {
        const mcX = parseFloat(els.propMarkerMcX.value);
        if (!isNaN(mcX)) {
          item.x = mcX - state.data.originX;
          saveUserData();
          render();
        }
      }
    });
    els.propMarkerMcZ.addEventListener('change', () => {
      const item = getSelectedObject();
      if (item && item.type !== 'zone') {
        const mcZ = parseFloat(els.propMarkerMcZ.value);
        if (!isNaN(mcZ)) {
          item.y = mcZ - state.data.originZ;
          saveUserData();
          render();
        }
      }
    });

    if (els.btnRecenterMarkerLabel) {
      els.btnRecenterMarkerLabel.addEventListener('click', () => {
        const item = getSelectedObject();
        if (item && item.type !== 'zone') {
          pushHistoryState();
          delete item.labelOffset;
          delete item.bannerOffset;
          saveUserData();
          render();
          showToast('Текст центрувано під точкою!');
        }
      });
    }

    if (els.propZoneMcX) {
      els.propZoneMcX.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item && item.type === 'zone') {
          const center = item.labelPos || calculateZoneCenter(item);
          const curMc = worldToMinecraft(center.x, center.y);
          const newMcX = parseInt(els.propZoneMcX.value, 10);
          if (isNaN(newMcX)) { els.propZoneMcX.value = curMc.x; return; }
          const dx = newMcX - curMc.x;
          if (dx !== 0) {
            moveObject(item, dx, 0);
          }
        }
      });
    }

    if (els.propZoneMcZ) {
      els.propZoneMcZ.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item && item.type === 'zone') {
          const center = item.labelPos || calculateZoneCenter(item);
          const curMc = worldToMinecraft(center.x, center.y);
          const newMcZ = parseInt(els.propZoneMcZ.value, 10);
          if (isNaN(newMcZ)) { els.propZoneMcZ.value = curMc.z; return; }
          const dz = newMcZ - curMc.z;
          if (dz !== 0) {
            moveObject(item, 0, dz);
          }
        }
      });
    }

    els.propZoneFill.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') {
        item.fillColor = els.propZoneFill.value;
        if (els.propZoneFillHex) els.propZoneFillHex.value = item.fillColor;
        render();
      }
    });
    els.propZoneFill.addEventListener('change', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') saveUserData();
    });
    if (els.propZoneFillHex) {
      els.propZoneFillHex.addEventListener('input', () => {
        const item = getSelectedObject();
        const norm = normalizeHexColor(els.propZoneFillHex.value);
        if (item && item.type === 'zone' && norm) {
          item.fillColor = norm;
          els.propZoneFill.value = norm;
          render();
        }
      });
      els.propZoneFillHex.addEventListener('change', () => {
        const item = getSelectedObject();
        if (!item || item.type !== 'zone') return;
        const norm = normalizeHexColor(els.propZoneFillHex.value);
        if (norm) {
          item.fillColor = norm;
          els.propZoneFill.value = norm;
          els.propZoneFillHex.value = norm;
          saveUserData();
          render();
        } else {
          els.propZoneFillHex.value = item.fillColor || '#3498db';
        }
      });
    }
    els.propZoneOpacity.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') {
        item.opacity = parseInt(els.propZoneOpacity.value, 10) / 100;
        els.valZoneOpacity.textContent = `${els.propZoneOpacity.value}%`;
        render();
      }
    });

    els.propZoneBorder.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') {
        item.borderColor = els.propZoneBorder.value;
        if (els.propZoneBorderHex) els.propZoneBorderHex.value = item.borderColor;
        render();
      }
    });
    els.propZoneBorder.addEventListener('change', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') saveUserData();
    });
    if (els.propZoneBorderHex) {
      els.propZoneBorderHex.addEventListener('input', () => {
        const item = getSelectedObject();
        const norm = normalizeHexColor(els.propZoneBorderHex.value);
        if (item && item.type === 'zone' && norm) {
          item.borderColor = norm;
          els.propZoneBorder.value = norm;
          render();
        }
      });
      els.propZoneBorderHex.addEventListener('change', () => {
        const item = getSelectedObject();
        if (!item || item.type !== 'zone') return;
        const norm = normalizeHexColor(els.propZoneBorderHex.value);
        if (norm) {
          item.borderColor = norm;
          els.propZoneBorder.value = norm;
          els.propZoneBorderHex.value = norm;
          saveUserData();
          render();
        } else {
          els.propZoneBorderHex.value = item.borderColor || '#ffffff';
        }
      });
    }
    els.propZoneBorderWidth.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') {
        item.borderWidth = parseFloat(els.propZoneBorderWidth.value);
        els.valZoneBorderWidth.textContent = `${item.borderWidth}px`;
        render();
      }
    });

    els.propZoneFontSize.addEventListener('input', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') {
        item.fontSize = parseInt(els.propZoneFontSize.value, 10);
        els.valZoneFontSize.textContent = `${item.fontSize}px`;
        saveUserData();
        render();
      }
    });

    if (els.propZoneFixedLabel) {
      els.propZoneFixedLabel.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item && item.type === 'zone') {
          item.fixedLabel = els.propZoneFixedLabel.checked;
          saveUserData();
          render();
        }
      });
    }

    if (els.propZoneBannerSize) {
      els.propZoneBannerSize.addEventListener('input', () => {
        const item = getSelectedObject();
        if (item && item.type === 'zone') {
          item.bannerSize = parseInt(els.propZoneBannerSize.value, 10);
          if (els.valZoneBannerSize) els.valZoneBannerSize.textContent = `${item.bannerSize}%`;
          saveUserData();
          render();
        }
      });
    }

    if (els.propZoneFixedBanner) {
      els.propZoneFixedBanner.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item && item.type === 'zone') {
          item.fixedBanner = els.propZoneFixedBanner.checked;
          saveUserData();
          render();
        }
      });
    }

    els.btnRecenterLabel.addEventListener('click', () => {
      const item = getSelectedObject();
      if (item && item.type === 'zone') {
        pushHistoryState();
        item.labelPos = calculateZoneCenter(item);
        delete item.bannerOffset;
        saveUserData();
        render();
        showToast('Назву та банер центрувано!');
      }
    });

    if (els.propBrushSize) {
      els.propBrushSize.addEventListener('change', () => {
        setBrushSize(els.propBrushSize.value);
      });
    }

    // LoD Form Controls
    if (els.propTier) {
      els.propTier.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item) {
          pushHistoryState();
          item.tier = els.propTier.value;
          const cfg = TIER_CONFIG[item.tier] || TIER_CONFIG.city;
          if (els.propTierBadge) els.propTierBadge.innerHTML = cfg.badge;
          saveUserData();
          populateObjectList();
          render();
        }
      });
    }

    if (els.propParent) {
      els.propParent.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item) {
          pushHistoryState();
          item.parentId = els.propParent.value || null;
          saveUserData();
          populateObjectList();
          requestRender();
        }
      });
    }

    if (els.propAlwaysVisible) {
      els.propAlwaysVisible.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item) {
          pushHistoryState();
          item.alwaysVisible = els.propAlwaysVisible.checked;
          saveUserData();
          populateObjectList();
          render();
        }
      });
    }

    if (els.propIsIndependent) {
      els.propIsIndependent.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item) {
          pushHistoryState();
          item.isIndependent = els.propIsIndependent.checked;
          saveUserData();
          render();
        }
      });
    }

    if (els.propCustomZoomToggle) {
      els.propCustomZoomToggle.addEventListener('change', () => {
        const item = getSelectedObject();
        if (item) {
          pushHistoryState();
          if (els.propCustomZoomToggle.checked) {
            const minZ = parseFloat(els.propCustomMinZoom.value) || 0.1;
            const maxZ = parseFloat(els.propCustomMaxZoom.value) || 10.0;
            item.customZoom = { min: minZ, max: maxZ };
            els.propCustomZoomFields.style.display = 'flex';
          } else {
            delete item.customZoom;
            els.propCustomZoomFields.style.display = 'none';
          }
          saveUserData();
          render();
        }
      });
    }

    if (els.propCustomMinZoom) {
      els.propCustomMinZoom.addEventListener('input', () => {
        const item = getSelectedObject();
        if (item && item.customZoom) {
          item.customZoom.min = parseFloat(els.propCustomMinZoom.value) || 0.04;
          render();
        }
      });
    }

    if (els.propCustomMaxZoom) {
      els.propCustomMaxZoom.addEventListener('input', () => {
        const item = getSelectedObject();
        if (item && item.customZoom) {
          item.customZoom.max = parseFloat(els.propCustomMaxZoom.value) || 32.0;
          render();
        }
      });
    }

    if (els.objectsTierFilters) {
      const pills = els.objectsTierFilters.querySelectorAll('.tier-filter-pill');
      pills.forEach(pill => {
        pill.addEventListener('click', () => {
          pills.forEach(p => p.classList.remove('active'));
          pill.classList.add('active');
          state.layers.objectListFilterTier = pill.dataset.tier;
          populateObjectList();
        });
      });
    }

    els.btnDuplicateSelected.addEventListener('click', duplicateSelected);
    if (els.btnDuplicateMulti) {
      els.btnDuplicateMulti.addEventListener('click', duplicateSelected);
    }
    if (els.btnMoveSelected) els.btnMoveSelected.addEventListener('click', openMoveModal);
    if (els.modalMoveClose) els.modalMoveClose.addEventListener('click', closeMoveModal);
    if (els.btnCancelMove) els.btnCancelMove.addEventListener('click', closeMoveModal);
    if (els.btnConfirmMove) els.btnConfirmMove.addEventListener('click', applyMoveModal);
    if (els.btnMovePickMap) els.btnMovePickMap.addEventListener('click', startPickMoveTargetOnMap);

    if (els.moveDeltaX) els.moveDeltaX.addEventListener('input', updateMoveTargetFromDelta);
    if (els.moveDeltaZ) els.moveDeltaZ.addEventListener('input', updateMoveTargetFromDelta);
    if (els.moveTargetX) els.moveTargetX.addEventListener('input', updateMoveDeltaFromTarget);
    if (els.moveTargetZ) els.moveTargetZ.addEventListener('input', updateMoveDeltaFromTarget);

    document.querySelectorAll('.move-quick-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const dx = parseInt(btn.dataset.dx || 0, 10);
        const dz = parseInt(btn.dataset.dz || 0, 10);
        if (els.moveDeltaX) els.moveDeltaX.value = (parseInt(els.moveDeltaX.value, 10) || 0) + dx;
        if (els.moveDeltaZ) els.moveDeltaZ.value = (parseInt(els.moveDeltaZ.value, 10) || 0) + dz;
        updateMoveTargetFromDelta();
      });
    });

    // Layer Controls in Properties tab
    if (els.btnPropLayerTop) els.btnPropLayerTop.addEventListener('click', () => moveSelectedObjectLayer('top'));
    if (els.btnPropLayerUp) els.btnPropLayerUp.addEventListener('click', () => moveSelectedObjectLayer('up'));
    if (els.btnPropLayerDown) els.btnPropLayerDown.addEventListener('click', () => moveSelectedObjectLayer('down'));
    if (els.btnPropLayerBottom) els.btnPropLayerBottom.addEventListener('click', () => moveSelectedObjectLayer('bottom'));

    // Layer Quick Controls in Objects tab
    if (els.btnLayerTop) els.btnLayerTop.addEventListener('click', () => moveSelectedObjectLayer('top'));
    if (els.btnLayerUp) els.btnLayerUp.addEventListener('click', () => moveSelectedObjectLayer('up'));
    if (els.btnLayerDown) els.btnLayerDown.addEventListener('click', () => moveSelectedObjectLayer('down'));
    if (els.btnLayerBottom) els.btnLayerBottom.addEventListener('click', () => moveSelectedObjectLayer('bottom'));

    els.btnDeleteSelected.addEventListener('click', deleteSelected);
    if (els.btnMergeZones) els.btnMergeZones.addEventListener('click', mergeSelectedZones);
    if (els.btnDeleteSelectedMulti) els.btnDeleteSelectedMulti.addEventListener('click', deleteSelected);
    if (els.btnPixelateZone) els.btnPixelateZone.addEventListener('click', pixelateSelected);
    if (els.btnPixelateMulti) els.btnPixelateMulti.addEventListener('click', pixelateSelected);
    if (els.toolMerge) els.toolMerge.addEventListener('click', mergeSelectedZones);

    els.settingMapName.addEventListener('change', () => {
      state.data.mapName = els.settingMapName.value;
      saveUserData();
    });
    els.settingOriginX.addEventListener('change', () => {
      state.data.originX = parseInt(els.settingOriginX.value, 10) || DEFAULT_ORIGIN_X;
      saveUserData();
      render();
    });
    els.settingOriginZ.addEventListener('change', () => {
      state.data.originZ = parseInt(els.settingOriginZ.value, 10) || DEFAULT_ORIGIN_Z;
      saveUserData();
      render();
    });

    els.settingShowLabels.addEventListener('change', () => {
      state.data.settings.showLabels = els.settingShowLabels.checked;
      saveUserData();
      render();
    });
    els.settingShowZones.addEventListener('change', () => {
      state.data.settings.showZones = els.settingShowZones.checked;
      saveUserData();
      render();
    });
    els.settingShowMarkers.addEventListener('change', () => {
      state.data.settings.showMarkers = els.settingShowMarkers.checked;
      saveUserData();
      render();
    });
    els.settingChunkGrid.addEventListener('change', () => {
      state.data.settings.chunkGrid = els.settingChunkGrid.checked;
      els.toolGrid.classList.toggle('active', state.data.settings.chunkGrid);
      saveUserData();
      render();
    });
    if (els.settingLabelShadow) {
      els.settingLabelShadow.addEventListener('change', () => {
        state.data.settings.labelShadow = els.settingLabelShadow.checked;
        saveUserData();
        render();
      });
    }

    els.btnLoadCustomMap.addEventListener('click', () => els.fileImportImage.click());
    els.btnResetMapSettings.addEventListener('click', resetToDefault);

    els.filterObjectsInput.addEventListener('input', populateObjectList);
    if (els.btnTreeExpandAll) {
      els.btnTreeExpandAll.addEventListener('click', () => {
        state.collapsedTreeNodes.clear();
        populateObjectList();
      });
    }
    if (els.btnTreeCollapseAll) {
      els.btnTreeCollapseAll.addEventListener('click', () => {
        state.collapsedTreeNodes.clear();
        const all = [...state.data.markers, ...state.data.zones];
        all.forEach(item => state.collapsedTreeNodes.add(item.id));
        populateObjectList();
      });
    }
  }

  function getSelectedObject() {
    if (!state.selectedId && state.selectedIds && state.selectedIds.size > 0) {
      state.selectedId = state.selectedIds.values().next().value;
    }
    if (!state.selectedId) return null;
    const m = state.data.markers.find(item => item.id === state.selectedId);
    if (m) return Object.assign(m, { type: 'marker' });
    const z = state.data.zones.find(item => item.id === state.selectedId);
    if (z) return Object.assign(z, { type: 'zone' });
    return null;
  }

  function selectObject(id, isMulti = false) {
    if (!id) return;
    if (isMulti) {
      if (state.selectedIds.has(id)) {
        state.selectedIds.delete(id);
        state.selectedId = state.selectedIds.values().next().value || null;
      } else {
        state.selectedIds.add(id);
        state.selectedId = id;
      }
    } else {
      state.selectedIds.clear();
      state.selectedIds.add(id);
      state.selectedId = id;
    }
    els.inspectorPanel.classList.remove('collapsed');
    updateInspectorUI();
    render();
  }

  function deselectObject() {
    state.selectedIds.clear();
    state.selectedId = null;
    updateInspectorUI();
    render();
  }

  function wouldCreateCycle(objId, candidateParentId) {
    if (!objId || !candidateParentId) return false;
    if (objId === candidateParentId) return true;
    let curr = candidateParentId;
    const allMap = new Map();
    state.data.zones.forEach(z => allMap.set(z.id, z));
    state.data.markers.forEach(m => allMap.set(m.id, m));
    let depth = 0;
    while (curr && depth < 50) {
      if (curr === objId) return true;
      const parent = allMap.get(curr);
      curr = parent ? parent.parentId : null;
      depth++;
    }
    return false;
  }

  function populateParentSelect(currentObj) {
    if (!els.propParent) return;
    const currentVal = currentObj.parentId || '';
    els.propParent.innerHTML = '<option value="">— Незалежний об\'єкт —</option>';

    const candidates = [
      ...state.data.zones.map(z => ({ id: z.id, name: z.name, tier: z.tier || inferDefaultTier(z) })),
      ...state.data.markers.map(m => ({ id: m.id, name: m.name, tier: m.tier || inferDefaultTier(m) }))
    ].filter(item => item.id !== currentObj.id && (item.tier === 'state' || item.tier === 'province' || item.tier === 'city' || item.tier === 'district'));

    candidates.forEach(c => {
      if (wouldCreateCycle(currentObj.id, c.id)) return;
      const opt = document.createElement('option');
      opt.value = c.id;
      const tierLabel = TIER_CONFIG[c.tier] ? TIER_CONFIG[c.tier].label : 'Об\'єкт';
      opt.textContent = `[${tierLabel}] ${c.name.replace(/\n/g, ' ')}`;
      if (c.id === currentVal) opt.selected = true;
      els.propParent.appendChild(opt);
    });
  }

  function updateInspectorUI() {
    const totalObjs = state.data.markers.length + state.data.zones.length;
    els.objCount.textContent = totalObjs;

    populateObjectList();

    const selectedCount = state.selectedIds ? state.selectedIds.size : (state.selectedId ? 1 : 0);
    const isMulti = selectedCount > 1;

    if (els.multiSelectionBox) {
      if (isMulti) {
        els.multiSelectionBox.style.display = 'flex';
        if (els.multiSelectionTitle) {
          els.multiSelectionTitle.textContent = `Виділено об'єктів: ${selectedCount}`;
        }
        if (els.btnExportMulti) {
          els.btnExportMulti.innerHTML = `<img src="icons/mc/paper.png" class="mc-icon" alt=""> <span>Експортувати виділені (${selectedCount})</span>`;
        }
      } else {
        els.multiSelectionBox.style.display = 'none';
      }
    }

    const selectedZones = state.data.zones.filter(z => state.selectedIds && state.selectedIds.has(z.id));
    if (els.btnMergeZones) {
      if (selectedZones.length >= 2) {
        els.btnMergeZones.style.display = 'block';
        els.btnMergeZones.innerHTML = `<img src="icons/mc/anvil.png" class="mc-icon" alt=""> <span>Об'єднати ${selectedZones.length} зон(и)</span>`;
      } else {
        els.btnMergeZones.style.display = 'none';
      }
    }
    if (els.btnPixelateMulti) {
      const hasVectorZones = state.data.zones.some(z => state.selectedIds && state.selectedIds.has(z.id) && z.points && z.points.length >= 3);
      els.btnPixelateMulti.style.display = (isMulti && hasVectorZones) ? 'block' : 'none';
    }
    if (els.toolMerge) {
      els.toolMerge.style.display = selectedZones.length >= 2 ? 'flex' : 'none';
    }

    const item = getSelectedObject();
    if (!item) {
      els.noSelectionMsg.style.display = 'block';
      els.selectionForm.style.display = 'none';
      els.panelTitleText.textContent = 'Інспектор';
      return;
    }

    els.noSelectionMsg.style.display = 'none';
    els.selectionForm.style.display = 'flex';

    if (isMulti) {
      els.panelTitleText.textContent = `Виділено (${selectedCount})`;
    } else if (item.type === 'marker') {
      els.panelTitleText.textContent = 'Точка / Позначка';
    } else {
      els.panelTitleText.textContent = 'Зона / Територія';
    }

    if (els.btnExportZone) {
      if (item.type === 'marker') {
        els.btnExportZone.innerHTML = '<img src="icons/mc/paper.png" class="mc-icon" alt=""> <span>Експорт точки</span>';
        els.btnExportZone.title = 'Експортувати цю точку у файл .json';
      } else {
        els.btnExportZone.innerHTML = '<img src="icons/mc/paper.png" class="mc-icon" alt=""> <span>Експорт зони</span>';
        els.btnExportZone.title = 'Експортувати цю зону у файл .json';
      }
    }

    els.propName.value = item.name || '';
    els.propNamePreview.textContent = item.name || 'Попередній перегляд';
    els.propWikiSelect.value = item.link || '';
    els.propWikiCustom.value = item.link || '';

    // Populate LoD fields
    const tier = item.tier || inferDefaultTier(item);
    if (els.propTier) els.propTier.value = tier;
    if (els.propTierBadge) {
      const cfg = TIER_CONFIG[tier] || TIER_CONFIG.city;
      els.propTierBadge.innerHTML = cfg.badge;
    }
    populateParentSelect(item);
    if (els.propAlwaysVisible) els.propAlwaysVisible.checked = !!item.alwaysVisible;
    if (els.propIsIndependent) els.propIsIndependent.checked = !!item.isIndependent;

    if (els.propCustomZoomToggle) {
      const hasCustom = !!(item.customZoom && typeof item.customZoom.min === 'number');
      els.propCustomZoomToggle.checked = hasCustom;
      if (els.propCustomZoomFields) {
        els.propCustomZoomFields.style.display = hasCustom ? 'flex' : 'none';
      }
      if (hasCustom) {
        els.propCustomMinZoom.value = item.customZoom.min;
        els.propCustomMaxZoom.value = item.customZoom.max;
      } else {
        const cfg = TIER_CONFIG[tier] || TIER_CONFIG.city;
        els.propCustomMinZoom.value = cfg.minZoom;
        els.propCustomMaxZoom.value = cfg.maxZoom;
      }
    }

    if (item.type === 'marker') {
      els.markerControls.style.display = 'flex';
      els.zoneControls.style.display = 'none';

      els.propMarkerFontSize.value = item.fontSize || 14;
      els.valMarkerFontSize.textContent = `${item.fontSize || 14}px`;
      if (els.propMarkerFixedLabel) {
        els.propMarkerFixedLabel.checked = item.fixedLabel !== false;
      }
      const mBannerSize = item.bannerSize !== undefined ? item.bannerSize : 100;
      if (els.propMarkerBannerSize) els.propMarkerBannerSize.value = mBannerSize;
      if (els.valMarkerBannerSize) els.valMarkerBannerSize.textContent = `${mBannerSize}%`;
      if (els.propMarkerFixedBanner) {
        els.propMarkerFixedBanner.checked = item.fixedBanner !== undefined ? !!item.fixedBanner : true;
      }
      els.propMarkerColor.value = item.color || '#ffffff';
      els.propMarkerColorHex.value = item.color || '#ffffff';

      els.propMarkerMcX.value = Math.round((state.data.originX + item.x) * 2) / 2;
      els.propMarkerMcZ.value = Math.round((state.data.originZ + item.y) * 2) / 2;

      updateIconGridSelection(item.icon);
    } else {
      els.markerControls.style.display = 'none';
      els.zoneControls.style.display = 'flex';

      els.propZoneFill.value = item.fillColor || '#3498db';
      if (els.propZoneFillHex) els.propZoneFillHex.value = item.fillColor || '#3498db';
      els.propZoneOpacity.value = Math.round((item.opacity || 0.35) * 100);
      els.valZoneOpacity.textContent = `${els.propZoneOpacity.value}%`;

      els.propZoneBorder.value = item.borderColor || '#ffffff';
      if (els.propZoneBorderHex) els.propZoneBorderHex.value = item.borderColor || '#ffffff';
      els.propZoneBorderWidth.value = item.borderWidth !== undefined ? item.borderWidth : 0.5;
      els.valZoneBorderWidth.textContent = `${els.propZoneBorderWidth.value}px`;

      els.propZoneFontSize.value = item.fontSize || 16;
      els.valZoneFontSize.textContent = `${item.fontSize || 16}px`;

      if (els.propZoneFixedLabel) {
        els.propZoneFixedLabel.checked = item.fixedLabel !== false;
      }
      const zBannerSize = item.bannerSize !== undefined ? item.bannerSize : 100;
      if (els.propZoneBannerSize) els.propZoneBannerSize.value = zBannerSize;
      if (els.valZoneBannerSize) els.valZoneBannerSize.textContent = `${zBannerSize}%`;
      if (els.propZoneFixedBanner) {
        els.propZoneFixedBanner.checked = item.fixedBanner !== undefined ? !!item.fixedBanner : (item.fixedLabel !== false);
      }
      updateZoneIconGridSelection(item.icon);

      if (els.btnPixelateZone) {
        els.btnPixelateZone.style.display = (item.points && item.points.length >= 3) ? 'block' : 'none';
      }

      const center = item.labelPos || calculateZoneCenter(item);
      const mcPos = worldToMinecraft(center.x, center.y);
      if (els.propZoneMcX) els.propZoneMcX.value = mcPos.x;
      if (els.propZoneMcZ) els.propZoneMcZ.value = mcPos.z;
    }

    if (els.propLayerNumber) {
      if (item.type === 'marker') {
        const idx = state.data.markers.findIndex(m => m.id === item.id);
        const total = state.data.markers.length;
        els.propLayerNumber.textContent = idx !== -1 ? `Шар ${idx + 1} з ${total}` : 'Шар -';
      } else {
        const idx = state.data.zones.findIndex(z => z.id === item.id);
        const total = state.data.zones.length;
        els.propLayerNumber.textContent = idx !== -1 ? `Шар ${idx + 1} з ${total}` : 'Шар -';
      }
    }
  }

  // --- Polygon & Zone Union Engine ---
  function getPolygonArea(pts) {
    let area = 0.0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    }
    return area / 2.0;
  }

  function ensureCCW(pts) {
    if (getPolygonArea(pts) < 0) {
      return pts.map(p => ({ x: p.x, y: p.y })).reverse();
    }
    return pts.map(p => ({ x: p.x, y: p.y }));
  }

  function pointsEqual(p1, p2, eps = 1.0) {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y) <= eps;
  }

  function isPointOnSegment(p, a, b, eps = 0.8) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-7) return pointsEqual(p, a, eps);
    const cross = Math.abs((p.y - a.y) * dx - (p.x - a.x) * dy);
    if (cross / Math.sqrt(lenSq) > eps) return false;
    const dot = (p.x - a.x) * dx + (p.y - a.y) * dy;
    return dot >= -eps && dot <= lenSq + eps;
  }

  function getSegmentIntersection(p1, p2, p3, p4) {
    const d = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
    if (Math.abs(d) < 1e-7) return null;
    const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / d;
    const u = -((p1.x - p2.x) * (p1.y - p3.y) - (p1.y - p2.y) * (p1.x - p3.x)) / d;
    if (t > 1e-4 && t < (1.0 - 1e-4) && u > 1e-4 && u < (1.0 - 1e-4)) {
      return {
        x: p1.x + t * (p2.x - p1.x),
        y: p1.y + t * (p2.y - p1.y)
      };
    }
    return null;
  }

  function isPointInsidePoly(pt, poly) {
    let inside = false;
    const n = poly.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const pi = poly[i], pj = poly[j];
      if (((pi.y > pt.y) !== (pj.y > pt.y)) &&
          (pt.x < (pj.x - pi.x) * (pt.y - pi.y) / ((pj.y - pi.y) + 1e-9) + pi.x)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function mergePolygons(polyA, polyB) {
    if (!polyA || polyA.length < 3 || !polyB || polyB.length < 3) return null;

    const ccwA = ensureCCW(polyA);
    const ccwB = ensureCCW(polyB);

    // Collect all split points for edges of A
    const edgesA = [];
    for (let i = 0; i < ccwA.length; i++) {
      const p1 = ccwA[i];
      const p2 = ccwA[(i + 1) % ccwA.length];
      const splits = [p1];

      for (const v of ccwB) {
        if (isPointOnSegment(v, p1, p2) && !pointsEqual(v, p1) && !pointsEqual(v, p2)) {
          splits.push({ x: v.x, y: v.y });
        }
      }
      for (let j = 0; j < ccwB.length; j++) {
        const q1 = ccwB[j];
        const q2 = ccwB[(j + 1) % ccwB.length];
        const inter = getSegmentIntersection(p1, p2, q1, q2);
        if (inter && !pointsEqual(inter, p1) && !pointsEqual(inter, p2)) {
          splits.push(inter);
        }
      }
      splits.push(p2);
      splits.sort((s1, s2) => ((s1.x - p1.x) ** 2 + (s1.y - p1.y) ** 2) - ((s2.x - p1.x) ** 2 + (s2.y - p1.y) ** 2));

      for (let s = 0; s < splits.length - 1; s++) {
        if (!pointsEqual(splits[s], splits[s + 1])) {
          edgesA.push({ a: splits[s], b: splits[s + 1] });
        }
      }
    }

    // Collect all split points for edges of B
    const edgesB = [];
    for (let i = 0; i < ccwB.length; i++) {
      const p1 = ccwB[i];
      const p2 = ccwB[(i + 1) % ccwB.length];
      const splits = [p1];

      for (const v of ccwA) {
        if (isPointOnSegment(v, p1, p2) && !pointsEqual(v, p1) && !pointsEqual(v, p2)) {
          splits.push({ x: v.x, y: v.y });
        }
      }
      for (let j = 0; j < ccwB.length; j++) {
        const q1 = ccwB[j];
        const q2 = ccwB[(j + 1) % ccwB.length];
        const inter = getSegmentIntersection(p1, p2, q1, q2);
        if (inter && !pointsEqual(inter, p1) && !pointsEqual(inter, p2)) {
          splits.push(inter);
        }
      }
      splits.push(p2);
      splits.sort((s1, s2) => ((s1.x - p1.x) ** 2 + (s1.y - p1.y) ** 2) - ((s2.x - p1.x) ** 2 + (s2.y - p1.y) ** 2));

      for (let s = 0; s < splits.length - 1; s++) {
        if (!pointsEqual(splits[s], splits[s + 1])) {
          edgesB.push({ a: splits[s], b: splits[s + 1] });
        }
      }
    }

    // Cancel shared opposite edges and discard edges strictly inside the other polygon
    const allEdges = [];
    const usedB = new Array(edgesB.length).fill(false);

    for (let i = 0; i < edgesA.length; i++) {
      const ea = edgesA[i];
      let shared = false;
      for (let j = 0; j < edgesB.length; j++) {
        if (usedB[j]) continue;
        const eb = edgesB[j];
        if (pointsEqual(ea.a, eb.b) && pointsEqual(ea.b, eb.a)) {
          usedB[j] = true;
          shared = true;
          break;
        }
      }
      if (!shared) {
        const mid = { x: (ea.a.x + ea.b.x) / 2, y: (ea.a.y + ea.b.y) / 2 };
        if (!isPointInsidePoly(mid, ccwB)) {
          allEdges.push(ea);
        }
      }
    }

    for (let j = 0; j < edgesB.length; j++) {
      if (!usedB[j]) {
        const eb = edgesB[j];
        const mid = { x: (eb.a.x + eb.b.x) / 2, y: (eb.a.y + eb.b.y) / 2 };
        if (!isPointInsidePoly(mid, ccwA)) {
          allEdges.push(eb);
        }
      }
    }

    if (allEdges.length < 3) return null;

    // Chain edges into loop
    const loop = [];
    let curr = allEdges.splice(0, 1)[0];
    loop.push(curr.a);

    while (allEdges.length > 0) {
      let nextIdx = -1;
      let minDist = Infinity;
      for (let k = 0; k < allEdges.length; k++) {
        const d = Math.hypot(curr.b.x - allEdges[k].a.x, curr.b.y - allEdges[k].a.y);
        if (d <= 1.5) {
          nextIdx = k;
          break;
        }
        if (d < minDist) {
          minDist = d;
          nextIdx = k;
        }
      }
      if (nextIdx >= 0) {
        curr = allEdges.splice(nextIdx, 1)[0];
        loop.push(curr.a);
      } else {
        break;
      }
    }

    if (loop.length < 3) return null;

    // Simplify collinear vertices
    const finalPts = [];
    const n = loop.length;
    for (let i = 0; i < n; i++) {
      const prev = loop[(i - 1 + n) % n];
      const c = loop[i];
      const next = loop[(i + 1) % n];
      const dx1 = c.x - prev.x, dy1 = c.y - prev.y;
      const dx2 = next.x - c.x, dy2 = next.y - c.y;
      const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      if (cross > 1e-3) {
        finalPts.push({ x: Math.round(c.x), y: Math.round(c.y) });
      }
    }

    return finalPts.length >= 3 ? finalPts : null;
  }

  function polygonToPixels(points) {
    if (!points || points.length < 3) return [];
    let minY = Infinity, maxY = -Infinity;
    points.forEach(p => {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    });

    const pixels = [];
    const pixelSet = new Set();
    const startRow = Math.floor(minY);
    const endRow = Math.ceil(maxY);

    // 1. Scanline fill for the interior blocks (centered at y + 0.5)
    for (let y = startRow; y < endRow; y++) {
      const scanY = y + 0.5;
      const nodeX = [];
      const n = points.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const p1 = points[i];
        const p2 = points[j];
        if ((p1.y <= scanY && p2.y > scanY) || (p2.y <= scanY && p1.y > scanY)) {
          const t = (scanY - p1.y) / (p2.y - p1.y);
          nodeX.push(p1.x + t * (p2.x - p1.x));
        }
      }
      nodeX.sort((a, b) => a - b);
      for (let k = 0; k < nodeX.length - 1; k += 2) {
        const x1 = nodeX[k];
        const x2 = nodeX[k + 1];
        const startCol = Math.floor(x1);
        const endCol = Math.ceil(x2);
        for (let x = startCol; x < endCol; x++) {
          const centerX = x + 0.5;
          if (centerX >= x1 && centerX <= x2) {
            const key = `${x}_${y}`;
            if (!pixelSet.has(key)) {
              pixelSet.add(key);
              pixels.push({ x, y });
            }
          }
        }
      }
    }

    // 2. Ensure perimeter blocks along every edge are completely solid
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const edgeBlocks = getBresenhamPoints(Math.round(p1.x), Math.round(p1.y), Math.round(p2.x), Math.round(p2.y));
      edgeBlocks.forEach(b => {
        const key = `${b.x}_${b.y}`;
        if (!pixelSet.has(key)) {
          pixelSet.add(key);
          pixels.push({ x: b.x, y: b.y });
        }
      });
    }

    return pixels;
  }

  function pixelateZone(zone) {
    if (!zone || !zone.points || zone.points.length < 3) return false;
    const pixels = polygonToPixels(zone.points);
    if (!pixels || pixels.length === 0) return false;

    delete zone.points;
    zone.pixels = pixels;
    invalidateZoneCache(zone);
    zone.labelPos = calculateZoneCenter(zone);
    return true;
  }

  function pixelateSelected() {
    const ids = [];
    if (state.selectedIds && state.selectedIds.size > 0) {
      state.selectedIds.forEach(id => ids.push(id));
    } else if (state.selectedId) {
      ids.push(state.selectedId);
    }

    if (ids.length === 0) return;
    pushHistoryState();

    let count = 0;
    ids.forEach(id => {
      const z = state.data.zones.find(item => item.id === id);
      if (z && z.points) {
        if (pixelateZone(z)) count++;
      }
    });

    if (count > 0) {
      saveUserData();
      updateInspectorUI();
      render();
      showToast(count > 1 ? `Пікселізовано ${count} зон у блоки!` : 'Зону успішно пікселізовано в блоки!', 'success');
    } else {
      showToast('Обрана зона вже є піксельною', 'normal');
    }
  }

  function mergeSelectedZones() {
    const zoneIds = [];
    if (state.selectedIds) {
      for (const id of state.selectedIds) {
        if (state.data.zones.some(z => z.id === id)) {
          zoneIds.push(id);
        }
      }
    }
    if (state.selectedId && !zoneIds.includes(state.selectedId) && state.data.zones.some(z => z.id === state.selectedId)) {
      zoneIds.push(state.selectedId);
    }

    if (zoneIds.length < 2) {
      showToast('Оберіть хоча б 2 зони для об\'єднання (затисніть Shift та клікайте по зонах)', 'error');
      return;
    }

    pushHistoryState();

    const selectedZones = zoneIds.map(id => state.data.zones.find(z => z.id === id)).filter(Boolean);
    const baseZone = selectedZones[0];

    const allPolygons = selectedZones.every(z => z.points && z.points.length >= 3);
    let mergedZone = null;

    if (allPolygons) {
      let currentPts = selectedZones[0].points;
      let success = true;
      for (let i = 1; i < selectedZones.length; i++) {
        const merged = mergePolygons(currentPts, selectedZones[i].points);
        if (merged) {
          currentPts = merged;
        } else {
          success = false;
          break;
        }
      }

      if (success && currentPts && currentPts.length >= 3) {
        mergedZone = {
          id: generateId('z'),
          name: selectedZones.map(z => z.name).filter(Boolean).join(' + ') || 'Об\'єднана зона',
          fillColor: baseZone.fillColor,
          opacity: baseZone.opacity,
          borderColor: baseZone.borderColor,
          borderWidth: baseZone.borderWidth,
          fontSize: baseZone.fontSize,
          textColor: baseZone.textColor,
          link: baseZone.link || '',
          points: currentPts,
          labelPos: calculateZoneCenter({ points: currentPts })
        };
      }
    }

    if (!mergedZone) {
      // Merge as unified pixel blocks
      const pixelMap = new Map();
      selectedZones.forEach(z => {
        if (z.pixels) {
          z.pixels.forEach(p => {
            const pw = p.w !== undefined ? p.w : 1;
            const ph = p.h !== undefined ? p.h : 1;
            for (let dx = 0; dx < pw; dx++) {
              for (let dy = 0; dy < ph; dy++) {
                const k = `${p.x + dx}_${p.y + dy}`;
                pixelMap.set(k, { x: p.x + dx, y: p.y + dy, w: 1, h: 1 });
              }
            }
          });
        } else if (z.points) {
          const raster = polygonToPixels(z.points);
          raster.forEach(p => {
            const k = `${p.x}_${p.y}`;
            pixelMap.set(k, { x: p.x, y: p.y, w: 1, h: 1 });
          });
        }
      });

      const combinedPixels = Array.from(pixelMap.values());
      if (combinedPixels.length > 0) {
        mergedZone = {
          id: generateId('z'),
          name: selectedZones.map(z => z.name).filter(Boolean).join(' + ') || 'Об\'єднана зона',
          fillColor: baseZone.fillColor,
          opacity: baseZone.opacity,
          borderColor: baseZone.borderColor,
          borderWidth: baseZone.borderWidth,
          fontSize: baseZone.fontSize,
          textColor: baseZone.textColor,
          link: baseZone.link || '',
          pixels: combinedPixels,
          labelPos: calculateZoneCenter({ pixels: combinedPixels })
        };
      }
    }

    if (!mergedZone) {
      showToast('Не вдалося об\'єднати обрані зони.', 'error');
      return;
    }

    const oldIdSet = new Set(zoneIds);
    state.data.zones = state.data.zones.filter(z => !oldIdSet.has(z.id));
    state.data.zones.push(mergedZone);

    state.selectedIds.clear();
    state.selectedIds.add(mergedZone.id);
    state.selectedId = mergedZone.id;

    saveUserData();
    updateInspectorUI();
    render();
    showToast(`Успішно об'єднано ${selectedZones.length} зон в одну!`, 'success');
  }

  function deleteSelected() {
    const idsToDelete = new Set(state.selectedIds);
    if (state.selectedId) idsToDelete.add(state.selectedId);
    if (idsToDelete.size === 0) return;
    pushHistoryState();

    const count = idsToDelete.size;
    state.data.markers = state.data.markers.filter(m => !idsToDelete.has(m.id));
    state.data.zones = state.data.zones.filter(z => !idsToDelete.has(z.id));

    // Detach children whose parent was deleted
    state.data.markers.forEach(m => {
      if (idsToDelete.has(m.parentId)) m.parentId = null;
    });
    state.data.zones.forEach(z => {
      if (idsToDelete.has(z.parentId)) z.parentId = null;
    });

    state.selectedIds.clear();
    state.selectedId = null;
    saveUserData();
    updateInspectorUI();
    requestRender();
    showToast(count > 1 ? `Видалено ${count} об'єктів` : 'Об\'єкт видалено');
  }

  function formatCopyName(name) {
    const base = (name || 'Локація').trim();
    if (base.endsWith('(Копія)')) return base;
    return `${base} (Копія)`;
  }

  function duplicateObjectAt(src, worldX, worldY) {
    if (!src) return null;
    pushHistoryState();

    let clone = null;
    if (src.type === 'marker') {
      const orig = state.data.markers.find(m => m.id === src.id) || src;
      clone = JSON.parse(JSON.stringify(orig));
      delete clone.type;
      clone.id = generateId('m');
      clone.name = formatCopyName(orig.name);
      clone.x = state.snapGrid ? snap(worldX, 0.5) : worldX;
      clone.y = state.snapGrid ? snap(worldY, 0.5) : worldY;
      state.data.markers.push(clone);
    } else {
      const orig = state.data.zones.find(z => z.id === src.id) || src;
      const srcCenter = orig.labelPos || calculateZoneCenter(orig);
      const dx = Math.round(worldX - srcCenter.x);
      const dy = Math.round(worldY - srcCenter.y);

      clone = JSON.parse(JSON.stringify(orig));
      delete clone.type;
      clone.id = generateId('z');
      clone.name = formatCopyName(orig.name);
      if (clone.points) clone.points.forEach(p => { p.x += dx; p.y += dy; });
      if (clone.pixels) clone.pixels.forEach(p => { p.x += dx; p.y += dy; });
      if (clone.labelPos) {
        clone.labelPos.x += dx;
        clone.labelPos.y += dy;
      } else {
        clone.labelPos = { x: srcCenter.x + dx, y: srcCenter.y + dy };
      }
      state.data.zones.push(clone);
      invalidateZoneCache(clone);
    }

    state.selectedIds.clear();
    state.selectedIds.add(clone.id);
    state.selectedId = clone.id;
    saveUserData();
    updateInspectorUI();
    render();
    showToast(`Продубльовано «${(clone.name || 'Локація').replace(/\n/g, ' ')}»!`, 'success');
    return clone;
  }

  function duplicateSelected() {
    const ids = Array.from(state.selectedIds);
    if (ids.length === 0 && state.selectedId) ids.push(state.selectedId);
    if (ids.length === 0) return;
    pushHistoryState();

    const newIds = [];
    ids.forEach(id => {
      let item = state.data.markers.find(m => m.id === id);
      if (item) {
        const clone = JSON.parse(JSON.stringify(item));
        clone.id = generateId('m');
        clone.name = formatCopyName(item.name);
        clone.x += 16;
        clone.y += 16;
        state.data.markers.push(clone);
        newIds.push(clone.id);
        return;
      }
      item = state.data.zones.find(z => z.id === id);
      if (item) {
        const clone = JSON.parse(JSON.stringify(item));
        clone.id = generateId('z');
        clone.name = formatCopyName(item.name);
        if (clone.points) clone.points.forEach(p => { p.x += 16; p.y += 16; });
        if (clone.pixels) clone.pixels.forEach(p => { p.x += 16; p.y += 16; });
        if (clone.labelPos) { clone.labelPos.x += 16; clone.labelPos.y += 16; }
        state.data.zones.push(clone);
        invalidateZoneCache(clone);
        newIds.push(clone.id);
      }
    });

    state.selectedIds.clear();
    newIds.forEach(id => state.selectedIds.add(id));
    state.selectedId = newIds[0] || null;
    saveUserData();
    updateInspectorUI();
    render();
    showToast(newIds.length > 1 ? `Створено ${newIds.length} копій!` : 'Створено копію!');
  }

  function moveObject(item, dxBlocks, dyBlocks) {
    if (!item || (dxBlocks === 0 && dyBlocks === 0)) return;
    pushHistoryState();

    if (item.type === 'marker' || item.kind === 'marker') {
      item.x += dxBlocks;
      item.y += dyBlocks;
    } else {
      if (item.points) {
        item.points.forEach(p => { p.x += dxBlocks; p.y += dyBlocks; });
      }
      if (item.pixels) {
        item.pixels.forEach(p => { p.x += dxBlocks; p.y += dyBlocks; });
      }
      if (item.labelPos) {
        item.labelPos.x += dxBlocks;
        item.labelPos.y += dyBlocks;
      }
      invalidateZoneCache(item);
    }

    saveUserData();
    updateInspectorUI();
    render();
  }

  function moveObjectLayer(id, direction) {
    const isZone = state.data.zones.some(z => z.id === id);
    const arr = isZone ? state.data.zones : state.data.markers;
    const idx = arr.findIndex(item => item.id === id);
    if (idx === -1) return;

    const item = arr[idx];

    if (direction === 'up') {
      if (idx < arr.length - 1) {
        pushHistoryState();
        const temp = arr[idx];
        arr[idx] = arr[idx + 1];
        arr[idx + 1] = temp;
      } else {
        showToast('Об\'єкт вже на найвищому шарі!', 'info');
        return;
      }
    } else if (direction === 'down') {
      if (idx > 0) {
        pushHistoryState();
        const temp = arr[idx];
        arr[idx] = arr[idx - 1];
        arr[idx - 1] = temp;
      } else {
        showToast('Об\'єкт вже на найнижчому шарі!', 'info');
        return;
      }
    } else if (direction === 'top') {
      if (idx < arr.length - 1) {
        pushHistoryState();
        arr.splice(idx, 1);
        arr.push(item);
      } else {
        showToast('Об\'єкт вже на самому верху!', 'info');
        return;
      }
    } else if (direction === 'bottom') {
      if (idx > 0) {
        pushHistoryState();
        arr.splice(idx, 1);
        arr.unshift(item);
      } else {
        showToast('Об\'єкт вже на самому низу!', 'info');
        return;
      }
    }

    saveUserData();
    updateInspectorUI();
    render();
    const newLayer = arr.indexOf(item) + 1;
    showToast(`Шар змінено: "${item.name}" тепер на шарі ${newLayer} з ${arr.length}`, 'success');
  }

  function reorderObjectLayer(draggedId, targetId, placeAbove) {
    if (draggedId === targetId) return;

    const isZone = state.data.zones.some(z => z.id === draggedId);
    const targetIsZone = state.data.zones.some(z => z.id === targetId);

    if (isZone !== targetIsZone) {
      showToast('Можна змінювати порядок лише між об\'єктами одного типу (зони або точки)', 'warning');
      return;
    }

    const arr = isZone ? state.data.zones : state.data.markers;
    const dragIdx = arr.findIndex(item => item.id === draggedId);
    if (dragIdx === -1) return;

    const [movedItem] = arr.splice(dragIdx, 1);
    let targetIdx = arr.findIndex(item => item.id === targetId);
    if (targetIdx === -1) {
      arr.splice(dragIdx, 0, movedItem);
      return;
    }

    // placeAbove == true means visually higher in the list (higher array index)
    let insertIdx = placeAbove ? targetIdx + 1 : targetIdx;
    if (insertIdx < 0) insertIdx = 0;
    if (insertIdx > arr.length) insertIdx = arr.length;

    arr.splice(insertIdx, 0, movedItem);

    pushHistoryState();
    saveUserData();
    updateInspectorUI();
    render();
    showToast(`Порядок шарів оновлено: "${movedItem.name}"`, 'success');
  }

  function moveSelectedObjectLayer(direction) {
    const item = getSelectedObject();
    if (!item) {
      showToast('Спочатку виберіть об\'єкт на карті або у списку!', 'info');
      return;
    }
    moveObjectLayer(item.id, direction);
  }

  let activeMoveItem = null;
  let moveOriginalCenterMc = null;

  function openMoveModal() {
    const item = getSelectedObject();
    if (!item) {
      showToast('Спочатку виберіть об\'єкт для переміщення!', 'info');
      return;
    }
    activeMoveItem = item;
    const center = (item.type === 'marker' || item.kind === 'marker')
      ? { x: item.x, y: item.y }
      : (item.labelPos || calculateZoneCenter(item));
    moveOriginalCenterMc = worldToMinecraft(center.x, center.y);

    if (els.moveDeltaX) els.moveDeltaX.value = 0;
    if (els.moveDeltaZ) els.moveDeltaZ.value = 0;
    if (els.moveTargetX) els.moveTargetX.value = moveOriginalCenterMc.x;
    if (els.moveTargetZ) els.moveTargetZ.value = moveOriginalCenterMc.z;

    if (els.modalMove) els.modalMove.classList.add('open');
  }

  function closeMoveModal() {
    if (els.modalMove) els.modalMove.classList.remove('open');
    activeMoveItem = null;
    moveOriginalCenterMc = null;
  }

  function updateMoveTargetFromDelta() {
    if (!moveOriginalCenterMc) return;
    const dx = parseInt(els.moveDeltaX.value, 10) || 0;
    const dz = parseInt(els.moveDeltaZ.value, 10) || 0;
    if (els.moveTargetX) els.moveTargetX.value = moveOriginalCenterMc.x + dx;
    if (els.moveTargetZ) els.moveTargetZ.value = moveOriginalCenterMc.z + dz;
  }

  function updateMoveDeltaFromTarget() {
    if (!moveOriginalCenterMc) return;
    const tx = parseInt(els.moveTargetX.value, 10) || moveOriginalCenterMc.x;
    const tz = parseInt(els.moveTargetZ.value, 10) || moveOriginalCenterMc.z;
    if (els.moveDeltaX) els.moveDeltaX.value = tx - moveOriginalCenterMc.x;
    if (els.moveDeltaZ) els.moveDeltaZ.value = tz - moveOriginalCenterMc.z;
  }

  function applyMoveModal() {
    if (!activeMoveItem || !moveOriginalCenterMc) {
      closeMoveModal();
      return;
    }
    const dx = parseInt(els.moveDeltaX.value, 10) || 0;
    const dz = parseInt(els.moveDeltaZ.value, 10) || 0;
    const itemToMove = activeMoveItem;
    closeMoveModal();

    if (dx !== 0 || dz !== 0) {
      moveObject(itemToMove, dx, dz);
      showToast(`Об'єкт переміщено на (ΔX: ${dx}, ΔZ: ${dz})!`, 'success');
    }
  }

  function startPickMoveTargetOnMap() {
    const item = activeMoveItem || getSelectedObject();
    if (!item) {
      closeMoveModal();
      showToast('Спочатку виберіть об\'єкт для переміщення!', 'info');
      return;
    }
    state.pickingMoveTarget = item;
    closeMoveModal();
    els.canvas.style.cursor = 'crosshair';
    showToast('Клікніть на карті нове місце для центру об\'єкта', 'info');
  }

  function populateObjectList() {
    const list = els.inspectorObjectList;
    list.innerHTML = '';
    const query = (els.filterObjectsInput.value || '').toLowerCase().trim();
    const filterTier = state.layers.objectListFilterTier || 'all';

    // In layer lists (Photoshop / Figma), topmost layer is shown at the top of the list!
    // Since highest array index renders on top, we reverse the arrays for display.
    const all = [
      ...([...state.data.markers].map(m => ({ ...m, kind: 'marker' }))).reverse(),
      ...([...state.data.zones].map(z => ({ ...z, kind: 'zone' }))).reverse()
    ];

    if (!state.collapsedTreeNodes) {
      state.collapsedTreeNodes = new Set();
    }

    const allMap = new Map();
    all.forEach(item => allMap.set(item.id, item));

    // Map of parentId -> array of child items
    const childrenMap = new Map();
    all.forEach(item => childrenMap.set(item.id, []));

    const rootItems = [];
    all.forEach(item => {
      if (item.parentId && allMap.has(item.parentId)) {
        childrenMap.get(item.parentId).push(item);
      } else {
        rootItems.push(item);
      }
    });

    // Match filter logic
    function itemMatchesFilter(item) {
      const itemTier = item.tier || inferDefaultTier(item);
      if (filterTier === 'pinned') {
        if (!item.alwaysVisible) return false;
      } else if (filterTier !== 'all') {
        if (itemTier !== filterTier) return false;
      }
      if (query && !item.name.toLowerCase().includes(query)) return false;
      return true;
    }

    function hasMatchingDescendant(itemId) {
      const children = childrenMap.get(itemId) || [];
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (itemMatchesFilter(child) || hasMatchingDescendant(child.id)) {
          return true;
        }
      }
      return false;
    }

    // Recursive node builder
    function renderTreeNode(item, depth, parentContainer) {
      const children = childrenMap.get(item.id) || [];
      const hasChildren = children.length > 0;
      const selfMatches = itemMatchesFilter(item);
      const childMatches = hasChildren && hasMatchingDescendant(item.id);

      // Filtering: if search or tier filter active, must match self or have matching descendant
      if (query || filterTier !== 'all') {
        if (!selfMatches && !childMatches) return;
      }

      // Auto-expand node when query matches a child
      if (query && childMatches && state.collapsedTreeNodes.has(item.id)) {
        state.collapsedTreeNodes.delete(item.id);
      }

      const isCollapsed = state.collapsedTreeNodes.has(item.id);
      const isSel = state.selectedIds ? state.selectedIds.has(item.id) : (item.id === state.selectedId);
      const itemTier = item.tier || inferDefaultTier(item);

      const nodeWrapper = document.createElement('div');
      nodeWrapper.className = `tree-node-wrapper depth-${depth}`;

      const row = document.createElement('div');
      row.className = `object-item ${isSel ? 'selected' : ''}`;
      row.dataset.id = item.id;

      // Left info section: toggle arrow + color dot + name + badges
      const info = document.createElement('div');
      info.className = 'object-info';

      // 1. Expand / Collapse toggle button or spacer
      if (hasChildren) {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = `obj-tree-toggle ${isCollapsed ? 'collapsed' : 'expanded'}`;
        toggleBtn.innerHTML = isCollapsed ? '▶' : '▼';
        toggleBtn.title = isCollapsed ? `Розгорнути (${children.length})` : 'Згорнути';
        toggleBtn.onclick = (e) => {
          e.stopPropagation();
          if (state.collapsedTreeNodes.has(item.id)) {
            state.collapsedTreeNodes.delete(item.id);
          } else {
            state.collapsedTreeNodes.add(item.id);
          }
          populateObjectList();
        };
        info.appendChild(toggleBtn);
      } else {
        const spacer = document.createElement('span');
        spacer.className = 'obj-tree-spacer';
        info.appendChild(spacer);
      }

      // 2. Color indicator dot
      const dot = document.createElement('div');
      dot.className = 'object-color-dot';
      dot.style.background = item.kind === 'marker' ? (item.color || '#e74c3c') : (item.fillColor || '#3498db');
      info.appendChild(dot);

      // 3. Name text
      const name = document.createElement('span');
      name.className = 'object-name-text';
      name.textContent = item.name.replace(/\n/g, ' ') || 'Без назви';
      name.style.fontSize = '12px';
      info.appendChild(name);

      // 4. Children count badge
      if (hasChildren) {
        const countBadge = document.createElement('span');
        countBadge.className = 'obj-children-count';
        countBadge.textContent = `${children.length}`;
        countBadge.title = `Кількість підпорядкованих об'єктів: ${children.length}`;
        info.appendChild(countBadge);
      }

      // 5. Tier badge
      const tierBadge = document.createElement('span');
      tierBadge.className = 'obj-tier-badge';
      const cfg = TIER_CONFIG[itemTier] || TIER_CONFIG.city;
      tierBadge.innerHTML = cfg.icon;
      tierBadge.title = cfg.name;
      info.appendChild(tierBadge);

      // 6. Pin badge
      if (item.alwaysVisible) {
        const pinBadge = document.createElement('span');
        pinBadge.className = 'obj-pin-badge';
        pinBadge.innerHTML = '<img src="icons/mc/lead.png" class="mc-icon" style="width:13px;height:13px;" alt="Закріплено">';
        pinBadge.title = 'Завжди відображається на мапі';
        info.appendChild(pinBadge);
      }

      // 7. Layer badge
      const isZone = item.kind === 'zone';
      const arr = isZone ? state.data.zones : state.data.markers;
      const layerIdx = arr.findIndex(x => x.id === item.id);
      const layerNum = layerIdx !== -1 ? (layerIdx + 1) : '-';
      const layerBadge = document.createElement('span');
      layerBadge.className = 'obj-layer-badge';
      layerBadge.textContent = `Шар ${layerNum}`;
      layerBadge.title = `Поточний шар: ${layerNum} з ${arr.length} (${isZone ? 'території' : 'точки'}). Вищий шар малюється поверх нижчих.`;
      info.appendChild(layerBadge);

      // Actions section
      const actions = document.createElement('div');
      actions.className = 'object-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'obj-layer-btn';
      upBtn.title = 'Підняти шар вище (малювати поверх інших)';
      upBtn.textContent = '▲';
      upBtn.onclick = (e) => {
        e.stopPropagation();
        moveObjectLayer(item.id, 'up');
      };

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'obj-layer-btn';
      downBtn.title = 'Опустити шар нижче (малювати під іншими)';
      downBtn.textContent = '▼';
      downBtn.onclick = (e) => {
        e.stopPropagation();
        moveObjectLayer(item.id, 'down');
      };

      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'obj-action-btn';
      focusBtn.title = 'Перейти до об\'єкта';
      focusBtn.innerHTML = '<img src="icons/mc/target.png" class="mc-icon" style="width:14px;height:14px;" alt="">';
      focusBtn.onclick = (e) => {
        e.stopPropagation();
        selectObject(item.id);
        const center = item.kind === 'marker' ? { x: item.x, y: item.y } : (item.labelPos || calculateZoneCenter(item));
        centerCameraOn(center.x, center.y, 0.8);
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'obj-action-btn';
      delBtn.title = 'Видалити';
      delBtn.innerHTML = '<img src="icons/mc/lava_bucket.png" class="mc-icon" style="width:14px;height:14px;" alt="">';
      delBtn.onclick = (e) => {
        e.stopPropagation();
        state.selectedIds.clear();
        state.selectedIds.add(item.id);
        state.selectedId = item.id;
        deleteSelected();
      };

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(focusBtn);
      actions.appendChild(delBtn);

      row.appendChild(info);
      row.appendChild(actions);

      row.draggable = true;
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', item.id);
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging');
        document.querySelectorAll('.object-item').forEach(el => {
          el.classList.remove('drag-over-top', 'drag-over-bottom');
        });
      });
      row.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const rect = row.getBoundingClientRect();
        const isBottom = e.clientY > rect.top + rect.height / 2;
        row.classList.toggle('drag-over-bottom', isBottom);
        row.classList.toggle('drag-over-top', !isBottom);
      });
      row.addEventListener('dragleave', () => {
        row.classList.remove('drag-over-top', 'drag-over-bottom');
      });
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drag-over-top', 'drag-over-bottom');
        const draggedId = e.dataTransfer.getData('text/plain');
        if (!draggedId || draggedId === item.id) return;
        const rect = row.getBoundingClientRect();
        const isBottom = e.clientY > rect.top + rect.height / 2;
        reorderObjectLayer(draggedId, item.id, !isBottom);
      });

      row.addEventListener('click', (e) => {
        selectObject(item.id, e.shiftKey || e.ctrlKey);
      });

      nodeWrapper.appendChild(row);

      // 7. If has children and NOT collapsed, render child container
      if (hasChildren && !isCollapsed) {
        const childrenContainer = document.createElement('div');
        childrenContainer.className = 'tree-children-container';
        children.forEach(child => {
          renderTreeNode(child, depth + 1, childrenContainer);
        });
        nodeWrapper.appendChild(childrenContainer);
      }

      parentContainer.appendChild(nodeWrapper);
    }

    rootItems.forEach(root => {
      renderTreeNode(root, 0, list);
    });

    if (list.children.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'empty-msg';
      emptyMsg.style.padding = '14px';
      emptyMsg.style.textAlign = 'center';
      emptyMsg.style.color = '#8e9297';
      emptyMsg.style.fontSize = '12px';
      emptyMsg.textContent = 'Об\'єктів не знайдено';
      list.appendChild(emptyMsg);
    }
  }

  // --- View Mode Info Card ---
  function showInfoCard(target, sx, sy) {
    els.infoCardTitle.textContent = (target.name || 'Локація').replace(/\n/g, ' ');

    let wx = target.x, wy = target.y;
    if (target.points || target.pixels) {
      const c = target.labelPos || calculateZoneCenter(target);
      wx = c.x; wy = c.y;
    }
    const mc = worldToMinecraft(wx, wy);
    els.infoCardCoords.textContent = `Координати Minecraft: X: ${mc.x}, Z: ${mc.z}`;

    // Enrich info card with synced Obsidian Wiki metadata (type, title/owner, parent) + Evolution Tree link
    let wikiMetaEl = document.getElementById('info-card-wiki-meta');
    if (!wikiMetaEl && els.infoCard) {
      wikiMetaEl = document.createElement('div');
      wikiMetaEl.id = 'info-card-wiki-meta';
      wikiMetaEl.style.cssText = 'font-size:11.5px; color:#c8d0da; margin:6px 0 8px; display:flex; flex-direction:column; gap:3px; line-height:1.35;';
      els.infoCardCoords.insertAdjacentElement('afterend', wikiMetaEl);
    }

    const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const stripWiki = s => String(s || '').replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, a) => (a || t).trim()).trim();
    let matchedArt = null;
    if (window.WIKI_ARTICLES) {
      const targetKey = norm(target.link || target.name);
      for (const ak of Object.keys(window.WIKI_ARTICLES)) {
        if (norm(ak) === targetKey) {
          matchedArt = window.WIKI_ARTICLES[ak];
          break;
        }
      }
    }

    if (wikiMetaEl) {
      const lines = [];
      const meta = (matchedArt && matchedArt.metadata) ? matchedArt.metadata : {};
      const locType = (meta.type || meta['тип'] || meta['характеристика'] || '').trim();
      if (locType) lines.push(`<div><span style="color:#8b949e;">Тип:</span> <b style="color:#6ee7b7;">${locType}</b></div>`);

      const titleVal = (meta.title || meta['титул'] || '').trim();
      const holderVal = stripWiki(meta.title_holder || meta.titleHolder || meta['титулований'] || meta['хто титулований'] || meta.ruler || '');
      const ownerVal = stripWiki(meta.owner || meta.owners || meta['власник'] || meta['кому належить'] || '');
      if (titleVal || holderVal) {
        lines.push(`<div><span style="color:#8b949e;">${titleVal || 'Правитель'}:</span> ${holderVal || '—'}</div>`);
      } else if (ownerVal) {
        lines.push(`<div><span style="color:#8b949e;">Власник:</span> ${ownerVal}</div>`);
      }

      if (target.parentId) {
        const pZone = (state.data.zones || []).find(z => z.id === target.parentId);
        if (pZone) {
          lines.push(`<div><span style="color:#8b949e;">У складі:</span> ${(pZone.name || '').replace(/\n/g, ' ')}</div>`);
        }
      }
      wikiMetaEl.innerHTML = lines.join('');
      wikiMetaEl.style.display = lines.length ? 'flex' : 'none';
    }

    const wikiPageName = target.link || (matchedArt ? matchedArt.title : '');
    let evoLinkBtn = document.getElementById('info-card-evo-btn');
    if (!evoLinkBtn && els.infoCardLinkContainer) {
      evoLinkBtn = document.createElement('a');
      evoLinkBtn.id = 'info-card-evo-btn';
      evoLinkBtn.className = 'info-card-link-btn tool-btn';
      evoLinkBtn.style.cssText = 'margin-top:6px; justify-content:center; width:100%; box-sizing:border-box;';
      evoLinkBtn.innerHTML = '<img src="icons/mc/filled_map.png" class="mc-icon" alt=""><span>Еволюція локацій</span>';
      els.infoCardLinkContainer.appendChild(evoLinkBtn);
    }

    if (wikiPageName) {
      els.infoCardLinkContainer.style.display = 'block';
      els.infoCardLinkBtn.style.display = '';
      els.infoCardLinkBtn.href = `../empty.html?page=${encodeURIComponent(wikiPageName)}`;
      els.infoCardLinkText.textContent = `Читати: ${wikiPageName}`;
      if (evoLinkBtn) {
        evoLinkBtn.style.display = 'inline-flex';
        evoLinkBtn.href = `../empty.html?page=${encodeURIComponent('Еволюція локацій')}&focus=${encodeURIComponent(wikiPageName)}`;
      }
    } else if (target.id) {
      els.infoCardLinkContainer.style.display = 'block';
      els.infoCardLinkBtn.style.display = 'none';
      if (evoLinkBtn) {
        evoLinkBtn.style.display = 'inline-flex';
        evoLinkBtn.href = `../empty.html?page=${encodeURIComponent('Еволюція локацій')}&focus=${encodeURIComponent(target.id)}`;
      }
    } else {
      els.infoCardLinkContainer.style.display = 'none';
    }

    const viewW = els.viewportContainer ? els.viewportContainer.clientWidth : window.innerWidth;
    const viewH = els.viewportContainer ? els.viewportContainer.clientHeight : window.innerHeight;
    const cardW = Math.min(260, Math.max(180, viewW - 20));
    const cardH = 145;
    const posX = Math.min(Math.max(10, viewW - cardW - 10), Math.max(10, sx - cardW / 2));
    const posY = Math.min(Math.max(10, viewH - cardH - 58), Math.max(10, sy - cardH - 15));

    els.infoCard.style.left = `${posX}px`;
    els.infoCard.style.top = `${posY}px`;
    els.infoCard.dataset.mcX = mc.x;
    els.infoCard.dataset.mcZ = mc.z;
    els.infoCard.classList.add('open');
  }

  function onCopyTpCommand() {
    const x = els.infoCard.dataset.mcX || '0';
    const z = els.infoCard.dataset.mcZ || '0';
    const cmd = `/tp @s ${x} ~ ${z}`;
    navigator.clipboard.writeText(cmd).then(() => {
      showToast(`Скопійовано: ${cmd}`, 'success');
    }).catch(() => {
      showToast(`Команда: ${cmd}`);
    });
  }

  // --- Search Functionality ---
  function toggleSearch() {
    const isOpen = els.searchContainer.style.display !== 'none';
    if (isOpen) {
      els.searchContainer.style.display = 'none';
    } else {
      els.searchContainer.style.display = 'block';
      els.searchInput.focus();
      onSearchInput();
    }
  }

  function onSearchInput() {
    const q = (els.searchInput.value || '').toLowerCase().trim();
    const resContainer = els.searchResults;
    resContainer.innerHTML = '';

    const all = [
      ...state.data.markers.map(m => ({ ...m, kind: 'marker' })),
      ...state.data.zones.map(z => ({ ...z, kind: 'zone' }))
    ];

    const matches = all.filter(item => item.name && item.name.toLowerCase().includes(q));

    if (matches.length === 0) {
      resContainer.innerHTML = '<div style="padding:10px; font-size:12px; color:var(--text-muted); text-align:center;">Нічого не знайдено</div>';
      resContainer.classList.add('open');
      return;
    }

    matches.slice(0, 8).forEach(item => {
      const div = document.createElement('div');
      div.className = 'search-result-item';

      const title = document.createElement('span');
      title.textContent = (item.name || '').replace(/\n/g, ' ');

      const badge = document.createElement('span');
      badge.innerHTML = item.kind === 'marker'
        ? '<img src="icons/mc/red_banner.png" class="mc-icon" style="width:12px;height:12px;vertical-align:middle;" alt=""> Точка'
        : '<img src="icons/mc/shears.png" class="mc-icon" style="width:12px;height:12px;vertical-align:middle;" alt=""> Зона';
      badge.style.fontSize = '11px';
      badge.style.color = 'var(--text-muted)';

      div.appendChild(title);
      div.appendChild(badge);

      div.addEventListener('click', () => {
        const center = item.kind === 'marker' ? { x: item.x, y: item.y } : (item.labelPos || calculateZoneCenter(item));
        centerCameraOn(center.x, center.y, 0.7);
        if (state.mode === 'edit') selectObject(item.id);
        els.searchContainer.style.display = 'none';
      });

      resContainer.appendChild(div);
    });
    resContainer.classList.add('open');
  }

  // --- Export & Import ---
  function downloadCleanBasePng() {
    const a = document.createElement('a');
    a.href = 'base_map.png';
    a.download = 'PMZ_Map_Clean_Base.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('Чисту основу мапи завантажено!');
  }

  function downloadConfigJson() {
    const cleanData = buildCleanBaseMapData();
    const jsonStr = JSON.stringify(cleanData);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pmz_map_config_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Налаштування мапи збережено!');
  }

  function exportSelectedZonesHandler() {
    closeAllDropdowns();
    const items = [];
    const ids = new Set(state.selectedIds ? Array.from(state.selectedIds) : []);
    if (state.selectedId) ids.add(state.selectedId);

    ids.forEach(id => {
      const z = state.data.zones.find(item => item.id === id);
      if (z) { items.push(Object.assign(compressZoneForSave(z), { type: 'zone' })); return; }
      const m = state.data.markers.find(item => item.id === id);
      if (m) { items.push(Object.assign({}, m, { type: 'marker' })); return; }
    });

    if (items.length === 0) {
      showToast('Спочатку виберіть зону або точку для експорту (клікніть по ній на мапі або в списку)', 'info');
      return;
    }

    const zones = items.filter(it => it.type === 'zone');
    const markers = items.filter(it => it.type === 'marker');

    let defaultName = 'zone';
    if (items.length === 1) {
      const item = items[0];
      const rawName = (item.name || (item.type === 'zone' ? 'zone' : 'marker')).trim();
      const namePart = rawName.replace(/[^\w\u0400-\u04FF\-]+/gi, '_').replace(/_+/g, '_');
      defaultName = `${namePart || 'object'}.${item.type === 'zone' ? 'zone' : 'marker'}`;
    } else {
      defaultName = `pmz_export_${zones.length ? zones.length + '_zones' : ''}${markers.length ? '_' + markers.length + '_markers' : ''}`;
    }

    const payload = {
      format: 'pmz-zone-package',
      version: 2,
      exportedAt: new Date().toISOString(),
      mapOrigin: { x: state.data.originX, z: state.data.originZ },
      zones: zones,
      markers: markers
    };

    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${defaultName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const parts = [];
    if (zones.length > 0) parts.push(`${zones.length} зон(и)`);
    if (markers.length > 0) parts.push(`${markers.length} точок`);
    showToast(`Експортовано у файл ${defaultName}.json: ${parts.join(', ')}!`, 'success');
  }

  function processImportedZoneData(data) {
    if (!data) {
      showToast('Порожні дані для імпорту', 'error');
      return;
    }

    let rawZones = [];
    let rawMarkers = [];

    if (Array.isArray(data)) {
      data.forEach(item => {
        if (!item) return;
        if (item.points || item.pixels || item.pixelSpans) rawZones.push(item);
        else if (item.x !== undefined && item.y !== undefined) rawMarkers.push(item);
      });
    } else if (data.format === 'pmz-zone-package' || data.zones || data.markers) {
      if (Array.isArray(data.zones)) rawZones.push(...data.zones);
      if (Array.isArray(data.markers)) rawMarkers.push(...data.markers);
    } else if (data.points || data.pixels || data.pixelSpans) {
      rawZones.push(data);
    } else if (data.x !== undefined && data.y !== undefined) {
      rawMarkers.push(data);
    }

    if (rawZones.length === 0 && rawMarkers.length === 0) {
      showToast('У файлі не знайдено валідних зон чи точок для імпорту', 'error');
      return;
    }

    pushHistoryState();

    const existingZoneIds = new Set(state.data.zones.map(z => z.id));
    const existingMarkerIds = new Set(state.data.markers.map(m => m.id));

    const importedZones = [];
    rawZones.forEach(z => {
      const copy = JSON.parse(JSON.stringify(z));
      delete copy.type;
      decompressZonePixels(copy);
      if (!copy.id || existingZoneIds.has(copy.id)) {
        copy.id = generateId('z');
      }
      existingZoneIds.add(copy.id);
      if (!copy.tier) copy.tier = inferDefaultTier(copy);
      if (copy.alwaysVisible === undefined) copy.alwaysVisible = false;
      if (copy.isIndependent === undefined) copy.isIndependent = false;
      if (!copy.fillColor) copy.fillColor = '#3498db';
      if (!copy.borderColor) copy.borderColor = '#ffffff';
      if (copy.borderWidth === undefined) copy.borderWidth = 0.5;
      if (copy.opacity === undefined) copy.opacity = 0.35;
      if (copy.fontSize === undefined) copy.fontSize = 16;
      importedZones.push(copy);
    });

    const importedMarkers = [];
    rawMarkers.forEach(m => {
      const copy = JSON.parse(JSON.stringify(m));
      delete copy.type;
      if (!copy.id || existingMarkerIds.has(copy.id)) {
        copy.id = generateId('m');
      }
      existingMarkerIds.add(copy.id);
      if (!copy.tier) copy.tier = inferDefaultTier(copy);
      if (copy.alwaysVisible === undefined) copy.alwaysVisible = false;
      if (copy.isIndependent === undefined) copy.isIndependent = false;
      if (!copy.color) copy.color = '#ffffff';
      if (copy.fontSize === undefined) copy.fontSize = 14;
      importedMarkers.push(copy);
    });

    state.data.zones.push(...importedZones);
    state.data.markers.push(...importedMarkers);
    importedZones.forEach(z => invalidateZoneCache(z));

    saveUserData();

    // Focus camera on the first imported zone or marker
    let focusTarget = null;
    if (importedZones.length > 0) {
      const z = importedZones[0];
      focusTarget = z.labelPos || calculateZoneCenter(z);
      selectObject(z.id);
    } else if (importedMarkers.length > 0) {
      const m = importedMarkers[0];
      focusTarget = { x: m.x, y: m.y };
      selectObject(m.id);
    }

    if (focusTarget && typeof focusTarget.x === 'number' && !isNaN(focusTarget.x)) {
      centerCameraOn(focusTarget.x, focusTarget.y);
    }

    updateInspectorUI();
    render();

    const summary = [];
    if (importedZones.length > 0) summary.push(`${importedZones.length} зон(и)`);
    if (importedMarkers.length > 0) summary.push(`${importedMarkers.length} точок`);
    showToast(`Успішно імпортовано та додано на мапу: ${summary.join(' та ')}!`, 'success');
  }

  function handleImportZone(e) {
    const files = (e && e.target && e.target.files) ? Array.from(e.target.files) : (e ? [e] : []);
    if (!files || files.length === 0) return;

    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target.result);
          processImportedZoneData(parsed);
        } catch (err) {
          console.error('Import zone error:', err);
          showToast(`Помилка читання файлу ${file.name || ''}`, 'error');
        }
      };
      reader.readAsText(file);
    });

    if (e && e.target) e.target.value = '';
  }

  function handleImportJson(e) {
    const file = (e && e.target && e.target.files) ? e.target.files[0] : e;
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (parsed && (parsed.format === 'pmz-zone-package' || (parsed.zones && !parsed.settings && !parsed.originX && !parsed.mapName) || (!Array.isArray(parsed) && (parsed.points || parsed.pixels || parsed.pixelSpans)))) {
          processImportedZoneData(parsed);
          return;
        }
        if (parsed && (Array.isArray(parsed.markers) || Array.isArray(parsed.zones))) {
          pushHistoryState();
          state.data.markers = Array.isArray(parsed.markers) ? parsed.markers : [];
          state.data.zones = Array.isArray(parsed.zones) ? parsed.zones : [];
          if (parsed.settings) Object.assign(state.data.settings, parsed.settings);
          if (parsed.mapName) state.data.mapName = parsed.mapName;
          if (parsed.originX !== undefined) state.data.originX = parsed.originX;
          if (parsed.originZ !== undefined) state.data.originZ = parsed.originZ;

          if (parsed.defaultView) {
            state.viewport.x = parsed.defaultView.x || state.viewport.x;
            state.viewport.y = parsed.defaultView.y || state.viewport.y;
            state.viewport.zoom = parsed.defaultView.zoom || state.viewport.zoom;
          }

          deselectObject();
          saveUserData();
          finishDataLoad();
          showToast(`Налаштування завантажено! (${state.data.markers.length} точок, ${state.data.zones.length} зон)`, 'success');
        } else {
          showToast('Невірний формат файлу конфігурації', 'error');
        }
      } catch (err) {
        console.error('Import JSON error:', err);
        showToast('Помилка читання JSON файлу', 'error');
      }
    };
    reader.readAsText(file);
    if (e && e.target) e.target.value = '';
  }

  function handleImportMapImage(e) {
    const file = (e && e.target && e.target.files) ? e.target.files[0] : e;
    if (!file) return;

    if (file.name && file.name.toLowerCase().endsWith('.pmzmap')) {
      importPmzMapPackage(file);
      if (e && e.target) e.target.value = '';
      return;
    }

    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      pushHistoryState();
      applyCustomMapImage(img, objUrl, file);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      showToast('Не вдалося завантажити зображення мапи', 'error');
    };
    img.src = objUrl;
    if (e && e.target) e.target.value = '';
  }

  function handleUploadCustomIcon(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target.result;
      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        state.loadedIcons[dataUrl] = img;
        const item = getSelectedObject();
        if (item && item.type === 'marker') {
          pushHistoryState();
          item.icon = dataUrl;
          render();
          showToast('Власну іконку встановлено!');
        }
      };
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function resetToDefault() {
    if (confirm('Відкотити всі незбережені зміни до останнього збереженого файлу base_map_data.js?')) {
      clearCustomMapResources();
      state.isCustomMap = false;
      loadInitialData();
      showToast('Мапу завантажено з базового файлу');
    }
  }

  async function executePngExport() {
    const radios = els.modalExport.querySelectorAll('input[name="export-scale"]');
    let scaleVal = '1.0';
    radios.forEach(r => { if (r.checked) scaleVal = r.value; });

    els.exportProgress.style.display = 'block';

    // Allow UI to update
    await new Promise(r => setTimeout(r, 60));

    try {
      if (scaleVal === 'viewport') {
        const dataUrl = els.canvas.toDataURL('image/png');
        triggerDownload(dataUrl, 'PMZ_Map_Viewport.png');
      } else {
        const scale = parseFloat(scaleVal) || 0.5;
        await exportCompositeMap(scale);
      }
      els.modalExport.classList.remove('open');
      showToast('Зображення успішно експортовано!', 'success');
    } catch (err) {
      console.error('Export error:', err);
      showToast(`Помилка експорту: ${err.message || 'Спробуйте 50% або 25%'}`, 'error');
    } finally {
      els.exportProgress.style.display = 'none';
    }
  }

  function exportCompositeMap(scale) {
    return new Promise(async (resolve, reject) => {
      const mapSize = getCurrentMapSize();
      const outW = Math.round(mapSize.width * scale);
      const outH = Math.round(mapSize.height * scale);

      const offCanvas = document.createElement('canvas');
      offCanvas.width = outW;
      offCanvas.height = outH;
      const offCtx = offCanvas.getContext('2d');
      if (!offCtx) {
        reject(new Error('Брак відеопам\'яті для створення полотна такого розміру. Спробуйте 50% або 25%.'));
        return;
      }

      offCtx.imageSmoothingEnabled = false;

      // Draw full-res custom map (from File handle, or composited from full-res .pmzmap tiles!)
      let tempExportUrl = null;
      let exportBaseImg = state.overviewImg;
      let compositedFromTiles = false;
      if (state.isCustomMap) {
        if (state.customMapImg) {
          exportBaseImg = state.customMapImg;
        } else if (state.customMapFile) {
          try {
            tempExportUrl = URL.createObjectURL(state.customMapFile);
            exportBaseImg = await new Promise((resImg, rejImg) => {
              const tmp = new Image();
              tmp.onload = () => resImg(tmp);
              tmp.onerror = rejImg;
              tmp.src = tempExportUrl;
            });
          } catch (e) {
            exportBaseImg = state.customOverviewMid || state.overviewImg;
          }
        } else if (state.customTileBlobUrls.size > 0) {
          // Composite directly from full-res 1024x1024 .pmzmap tiles!
          if (state.customOverviewMid) {
            offCtx.drawImage(state.customOverviewMid, 0, 0, outW, outH);
          }
          const cTileSize = state.customTileSize || CUSTOM_TILE_SIZE;
          for (const [key, blobUrl] of state.customTileBlobUrls.entries()) {
            const [cStr, rStr] = key.split('_');
            const c = parseInt(cStr, 10);
            const r = parseInt(rStr, 10);
            try {
              const tImg = await new Promise((resT, rejT) => {
                const im = new Image();
                im.onload = () => resT(im);
                im.onerror = rejT;
                im.src = blobUrl;
              });
              const twx = c * cTileSize;
              const twy = r * cTileSize;
              const tsw = Math.min(cTileSize, mapSize.width - twx) * scale;
              const tsh = Math.min(cTileSize, mapSize.height - twy) * scale;
              offCtx.drawImage(tImg, twx * scale, twy * scale, tsw, tsh);
              tImg.src = '';
            } catch (e) {}
          }
          compositedFromTiles = true;
        } else {
          exportBaseImg = state.customOverviewMid || state.overviewImg;
        }
      }
      if (!compositedFromTiles && exportBaseImg) {
        offCtx.drawImage(exportBaseImg, 0, 0, outW, outH);
      }
      if (tempExportUrl) {
        URL.revokeObjectURL(tempExportUrl);
      }

      const expWorldToScreen = (wx, wy) => ({ x: wx * scale, y: wy * scale });

      // Draw Zones
      if (state.data.settings.showZones) {
        state.data.zones.forEach(zone => {
          offCtx.save();
          if (zone.pixels && zone.pixels.length > 0) {
            const cache = ensureZoneCache(zone);
            if (cache && !cache.sparse && cache.fillCanvas) {
              const desiredFill = zone.fillColor || '#3498db';
              if (cache.fillCanvasColor !== desiredFill) {
                updateZoneFillCanvas(cache, desiredFill);
              }
              offCtx.globalAlpha = zone.opacity;
              offCtx.imageSmoothingEnabled = scale < 1;
              offCtx.drawImage(
                cache.fillCanvas,
                cache.originX * scale,
                cache.originY * scale,
                cache.bw * scale,
                cache.bh * scale
              );
              offCtx.globalAlpha = 1;
              const rawBW = zone.borderWidth !== undefined ? zone.borderWidth : 0.5;
              if (rawBW > 0 && cache.borderPath) {
                offCtx.save();
                offCtx.scale(scale, scale);
                offCtx.strokeStyle = zone.borderColor || '#ffffff';
                offCtx.lineWidth = Math.max(0.5, rawBW * Math.min(2.5, Math.max(0.6, scale))) / scale;
                offCtx.stroke(cache.borderPath);
                offCtx.restore();
              }
            } else {
              offCtx.fillStyle = hexToRgba(zone.fillColor, zone.opacity);
              zone.pixels.forEach(p => {
                const pw = p.w !== undefined ? p.w : 1;
                const ph = p.h !== undefined ? p.h : 1;
                const sp = expWorldToScreen(p.x, p.y);
                offCtx.fillRect(sp.x, sp.y, pw * scale, ph * scale);
              });
            }
          }
          if (zone.points && zone.points.length >= 3) {
            offCtx.beginPath();
            const first = expWorldToScreen(zone.points[0].x, zone.points[0].y);
            offCtx.moveTo(first.x, first.y);
            for (let i = 1; i < zone.points.length; i++) {
              const p = expWorldToScreen(zone.points[i].x, zone.points[i].y);
              offCtx.lineTo(p.x, p.y);
            }
            offCtx.closePath();
            offCtx.fillStyle = hexToRgba(zone.fillColor, zone.opacity);
            offCtx.fill();
            const rawBW = zone.borderWidth !== undefined ? zone.borderWidth : 0.5;
            if (rawBW > 0) {
              offCtx.strokeStyle = zone.borderColor || '#ffffff';
              offCtx.lineWidth = rawBW * scale;
              offCtx.stroke();
            }
          }
          if (state.data.settings.showLabels && (zone.name || zone.icon)) {
            const center = zone.labelPos || calculateZoneCenter(zone);
            const sc = expWorldToScreen(center.x, center.y);
            const norm = normalizeIconPath(zone.icon);
            const iconObj = norm ? state.loadedIcons[norm] : null;
            if (iconObj) {
              const bOff = zone.bannerOffset || { x: 0, y: 0 };
              const sb = expWorldToScreen(center.x + bOff.x, center.y + bOff.y);
              const zBannerFactor = (zone.bannerSize !== undefined ? zone.bannerSize : 100) / 100;
              const bW = 20 * zBannerFactor * scale * 1.5;
              const bH = 40 * zBannerFactor * scale * 1.5;
              offCtx.imageSmoothingEnabled = false;
              offCtx.drawImage(iconObj, sb.x - bW / 2, sb.y - bH, bW, bH);
              if (zone.name) {
                drawMinecraftText(offCtx, zone.name, sc.x, sc.y + 12 * scale * 1.5, (zone.fontSize || 16) * scale * 1.5, zone.textColor || '#ffffff', false);
              }
            } else if (zone.name) {
              drawMinecraftText(offCtx, zone.name, sc.x, sc.y, (zone.fontSize || 16) * scale * 1.5, zone.textColor || '#ffffff', false);
            }
          }
          offCtx.restore();
        });
      }

      // Draw Markers
      if (state.data.settings.showMarkers) {
        state.data.markers.forEach(m => {
          offCtx.save();
          offCtx.imageSmoothingEnabled = false;
          const sp = expWorldToScreen(m.x, m.y);
          const norm = normalizeIconPath(m.icon);
          const iconObj = state.loadedIcons[m.icon] || (norm ? state.loadedIcons[norm] : null);
          const mBannerFactor = (m.bannerSize !== undefined ? m.bannerSize : 100) / 100;
          let labelGap = 14 * scale * 1.5;

          if (iconObj) {
            const bOff = m.bannerOffset || { x: 0, y: 0 };
            const sb = expWorldToScreen(m.x + bOff.x, m.y + bOff.y);
            const bW = 20 * mBannerFactor * scale * 1.5;
            const bH = 40 * mBannerFactor * scale * 1.5;
            offCtx.drawImage(iconObj, sb.x - bW / 2, sb.y - bH, bW, bH);
          } else if (m.icon === 'star') {
            const starImg = state.loadedIcons['icons/mc/nether_star.png'];
            const sSize = 32 * mBannerFactor * scale * 1.5;
            if (starImg) {
              offCtx.drawImage(starImg, sp.x - sSize / 2, sp.y - sSize / 2, sSize, sSize);
            }
            labelGap = sSize / 2 + (m.fontSize || 14) * scale * 1.5 * 0.65;
          } else {
            const ptImg = getTintedMapPointSprite(m.color || '#ffffff');
            const pSize = 16 * mBannerFactor * scale * 1.5;
            if (ptImg) {
              offCtx.drawImage(ptImg, sp.x - pSize / 2, sp.y - pSize / 2, pSize, pSize);
            } else {
              offCtx.fillStyle = m.color || '#ffffff';
              offCtx.fillRect(sp.x - pSize / 2, sp.y - pSize / 2, pSize, pSize);
            }
            labelGap = pSize / 2 + (m.fontSize || 14) * scale * 1.5 * 0.65;
          }
          if (state.data.settings.showLabels && m.name) {
            const lOff = m.labelOffset || { x: 0, y: 0 };
            const sl = expWorldToScreen(m.x + lOff.x, m.y + lOff.y);
            drawMinecraftText(offCtx, m.name, sl.x, sl.y + labelGap, (m.fontSize || 14) * scale * 1.5, m.color || '#ffffff', false);
          }
          offCtx.restore();
        });
      }

      const finishExport = (dataUrlOrBlob) => {
        if (typeof dataUrlOrBlob === 'string') {
          triggerDownload(dataUrlOrBlob, `PMZ_Map_Full_${Math.round(scale * 100)}pct.png`);
          resolve();
        } else if (dataUrlOrBlob instanceof Blob) {
          const url = URL.createObjectURL(dataUrlOrBlob);
          triggerDownload(url, `PMZ_Map_Full_${Math.round(scale * 100)}pct.png`);
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          resolve();
        } else {
          reject(new Error('Не вдалося згенерувати файл PNG.'));
        }
      };

      try {
        offCanvas.toBlob((blob) => {
          if (!blob) {
            try {
              const dataUrl = offCanvas.toDataURL('image/png');
              finishExport(dataUrl);
            } catch (e2) {
              reject(new Error('Брак оперативної пам\'яті для збереження зображення. Спробуйте 50% або 25%.'));
            }
            return;
          }
          finishExport(blob);
        }, 'image/png');
      } catch (err) {
        try {
          const dataUrl = offCanvas.toDataURL('image/png');
          finishExport(dataUrl);
        } catch (e2) {
          reject(err);
        }
      }
    });
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // --- Initialization ---
  const FONT_LOAD_SAMPLE = 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯабвгґдеєжзиіїйклмнопрстуфхцчшщьюяABCabc0123';
  function refreshFontCachesAndRender() {
    glyphBitmapCache.clear();
    textSpriteCache.clear();
    render();
  }
  if (document.fonts) {
    if (typeof document.fonts.load === 'function') {
      document.fonts.load('80px MinecraftSeven', FONT_LOAD_SAMPLE)
        .then(refreshFontCachesAndRender)
        .catch(refreshFontCachesAndRender);
    }
    if (document.fonts.ready) {
      document.fonts.ready.then(refreshFontCachesAndRender);
    }
    if (typeof document.fonts.addEventListener === 'function') {
      document.fonts.addEventListener('loadingdone', refreshFontCachesAndRender);
    }
  }

  setupEventListeners();
  loadInitialData();

  window.pmzMap = {
    state,
    render,
    hitTest,
    ensureZoneCache,
    invalidateZoneCache,
    buildCleanBaseMapData,
    decompressAllZones,
    applyCustomMapImage,
    buildPmzMapPackageBlob,
    importPmzMapPackage,
    getCurrentMapSize,
    moveObject,
    moveObjectLayer,
    reorderObjectLayer,
    populateObjectList,
    moveSelectedObjectLayer
  };

})();

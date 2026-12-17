/**
 * PMZ Craft Wiki - Minecraft Skin Renderer (2D Head, 3D Head, 2D Body, 2D Bust, Interactive WebGL 3D Viewer)
 * Zero external dependencies. Works offline (file://) with Base64 skins and online with HTTP(S).
 */
(function(global) {
  'use strict';

  var skinCache = {};
  var defaultSteveCanvas = null;

  function createDefaultSteveSkin() {
    if (defaultSteveCanvas) return defaultSteveCanvas;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);

    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }

    // Head base (skin tone)
    rect(0, 8, 32, 8, '#b8896c');
    rect(8, 0, 8, 8, '#3b2616'); // top hair
    rect(16, 0, 8, 8, '#a47558'); // chin
    // Hair sides & back
    rect(0, 8, 8, 3, '#3b2616');
    rect(0, 11, 2, 2, '#3b2616');
    rect(8, 8, 8, 2, '#3b2616');
    rect(8, 10, 1, 1, '#3b2616');
    rect(15, 10, 1, 1, '#3b2616');
    rect(16, 8, 8, 3, '#3b2616');
    rect(22, 11, 2, 2, '#3b2616');
    rect(24, 8, 8, 6, '#3b2616');
    // Face details
    rect(9, 12, 1, 1, '#ffffff');
    rect(10, 12, 1, 1, '#4b469c');
    rect(13, 12, 1, 1, '#4b469c');
    rect(14, 12, 1, 1, '#ffffff');
    rect(11, 13, 2, 1, '#9b6a4e'); // nose
    rect(10, 14, 4, 1, '#7a4b35'); // smile/beard
    rect(10, 15, 1, 1, '#7a4b35');
    rect(13, 15, 1, 1, '#7a4b35');
    rect(11, 15, 2, 1, '#a9745a');

    // Torso (cyan shirt)
    rect(16, 20, 24, 12, '#00a8a8');
    rect(20, 16, 8, 4, '#009494');
    rect(28, 16, 8, 4, '#008282');
    rect(22, 20, 4, 1, '#b8896c'); // collar V
    rect(23, 21, 2, 1, '#b8896c');
    rect(20, 30, 8, 2, '#008f8f');

    // Right Arm (40,16) & Left Arm (32,48)
    function drawArm(ox, oy) {
      rect(ox, oy + 4, 16, 12, '#b8896c');
      rect(ox + 4, oy, 4, 4, '#009c9c');
      rect(ox + 8, oy, 4, 4, '#a17357');
      rect(ox, oy + 4, 16, 4, '#00a8a8');
    }
    drawArm(40, 16);
    drawArm(32, 48);

    // Right Leg (0,16) & Left Leg (16,48)
    function drawLeg(ox, oy) {
      rect(ox, oy + 4, 16, 12, '#3d399c');
      rect(ox + 4, oy, 4, 4, '#332f82');
      rect(ox + 8, oy, 4, 4, '#454545');
      rect(ox, oy + 14, 16, 2, '#5c5c5c'); // shoes
    }
    drawLeg(0, 16);
    drawLeg(16, 48);

    defaultSteveCanvas = c;
    return c;
  }

  function flipCopy(src, dstCtx, sx, sy, sw, sh, dx, dy, dw, dh) {
    dstCtx.save();
    dstCtx.translate(dx + dw, dy);
    dstCtx.scale(-1, 1);
    dstCtx.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh);
    dstCtx.restore();
  }

  /**
   * Normalizes any Minecraft skin (64x32 legacy, 64x64 modern, or HD 128x128)
   * into a square 1:1 canvas (width === height) with full left arm & left leg populated.
   */
  function normalizeSkinCanvas(img) {
    if (!img || !img.width || !img.height) {
      return createDefaultSteveSkin();
    }
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var isLegacy = (w === h * 2);
    var size = Math.max(64, w);

    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    try {
      if (!isLegacy) {
        ctx.drawImage(img, 0, 0, size, size);
      } else {
        var half = size / 2;
        ctx.drawImage(img, 0, 0, size, half);
        var s = size / 64;
        // Mirror Right Leg (0,16) -> Left Leg (16,48)
        flipCopy(img, ctx, 4*s, 16*s, 4*s, 4*s, 20*s, 48*s, 4*s, 4*s); // top
        flipCopy(img, ctx, 8*s, 16*s, 4*s, 4*s, 24*s, 48*s, 4*s, 4*s); // bottom
        flipCopy(img, ctx, 8*s, 20*s, 4*s, 12*s, 16*s, 52*s, 4*s, 12*s); // right (-X)
        flipCopy(img, ctx, 4*s, 20*s, 4*s, 12*s, 20*s, 52*s, 4*s, 12*s); // front (+Z)
        flipCopy(img, ctx, 0*s, 20*s, 4*s, 12*s, 24*s, 52*s, 4*s, 12*s); // left (+X)
        flipCopy(img, ctx, 12*s, 20*s, 4*s, 12*s, 28*s, 52*s, 4*s, 12*s); // back (-Z)

        // Mirror Right Arm (40,16) -> Left Arm (32,48)
        flipCopy(img, ctx, 44*s, 16*s, 4*s, 4*s, 36*s, 48*s, 4*s, 4*s); // top
        flipCopy(img, ctx, 48*s, 16*s, 4*s, 4*s, 40*s, 48*s, 4*s, 4*s); // bottom
        flipCopy(img, ctx, 48*s, 20*s, 4*s, 12*s, 32*s, 52*s, 4*s, 12*s); // right (-X)
        flipCopy(img, ctx, 44*s, 20*s, 4*s, 12*s, 36*s, 52*s, 4*s, 12*s); // front (+Z)
        flipCopy(img, ctx, 40*s, 20*s, 4*s, 12*s, 40*s, 52*s, 4*s, 12*s); // left (+X)
        flipCopy(img, ctx, 52*s, 20*s, 4*s, 12*s, 44*s, 52*s, 4*s, 12*s); // back (-Z)
      }
      c._isLegacy = isLegacy;
      return c;
    } catch (e) {
      return createDefaultSteveSkin();
    }
  }

  function detectSlim(skinCanvas) {
    if (!skinCanvas || skinCanvas._isLegacy) return false;
    try {
      var ctx = skinCanvas.getContext('2d');
      var s = skinCanvas.width / 64;
      // On Alex (slim) 64x64 skins, pixels at x=54,55 y=20..31 are transparent
      var d1 = ctx.getImageData(Math.floor(54 * s), Math.floor(20 * s), 1, 1).data;
      var d2 = ctx.getImageData(Math.floor(55 * s), Math.floor(20 * s), 1, 1).data;
      var d3 = ctx.getImageData(Math.floor(54 * s), Math.floor(25 * s), 1, 1).data;
      var d4 = ctx.getImageData(Math.floor(46 * s), Math.floor(52 * s), 1, 1).data;
      return (d1[3] === 0 && d2[3] === 0 && d3[3] === 0 && d4[3] === 0);
    } catch (e) {
      return false;
    }
  }

  /**
   * Loads a skin from an ordered list of URLs / Data URIs, returning a normalized canvas.
   */
  function loadSkin(sources, onReady) {
    var list = Array.isArray(sources) ? sources.filter(Boolean) : (sources ? [sources] : []);
    var cacheKey = list.join('|') || '__steve__';

    if (skinCache[cacheKey]) {
      onReady(skinCache[cacheKey]);
      return;
    }

    var idx = 0;
    function tryNext() {
      if (idx >= list.length) {
        var def = createDefaultSteveSkin();
        var fallbackRes = { canvas: def, slim: false, isFallback: true, src: '' };
        onReady(fallbackRes);
        return;
      }
      var src = list[idx++];
      var img = new Image();
      if (/^https?:\/\//i.test(src)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = function() {
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        // Validate aspect ratio is a Minecraft skin (1:1 or 2:1)
        if (w >= 64 && (w === h || w === h * 2)) {
          var norm = normalizeSkinCanvas(img);
          var res = {
            canvas: norm,
            slim: detectSlim(norm),
            isFallback: false,
            src: src
          };
          skinCache[cacheKey] = res;
          onReady(res);
        } else {
          tryNext();
        }
      };
      img.onerror = function() {
        tryNext();
      };
      img.src = src;
    }

    tryNext();
  }

  /* =========================================================================
   * 1. 2D HEAD RENDERER (Face + Overlay/Hat Layer)
   * ========================================================================= */
  function renderHead2D(canvas, skinCanvas, opts) {
    opts = opts || {};
    var showOverlay = opts.overlay !== false;
    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    var s = skinCanvas.width / 64;
    var pad = showOverlay ? Math.round(w * 0.04) : 0;
    // Base face
    ctx.drawImage(skinCanvas, 8 * s, 8 * s, 8 * s, 8 * s, pad, pad, w - pad * 2, h - pad * 2);
    // Hat overlay slightly larger for depth
    if (showOverlay) {
      ctx.drawImage(skinCanvas, 40 * s, 8 * s, 8 * s, 8 * s, 0, 0, w, h);
    }
  }

  /* =========================================================================
   * 2. 2D FULL-BODY RENDERER (Front or Back, Classic or Slim, Overlays + Shadow)
   * ========================================================================= */
  function renderBody2D(canvas, skinCanvas, opts) {
    opts = opts || {};
    var slim = !!opts.slim;
    var showOverlay = opts.overlay !== false;
    var back = opts.side === 'back';
    var showShadow = opts.shadow !== false;

    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    var s = skinCanvas.width / 64;
    // Logical character size: 16 wide x 32 tall, with margins for hat & ground shadow
    var unit = Math.floor(Math.min((w - 16) / 17.5, (h - 18) / 34));
    if (unit < 2) unit = 2;

    var charW = 16 * unit;
    var charH = 32 * unit;
    var ox = Math.floor((w - charW) / 2);
    var oy = Math.floor((h - charH) / 2) - Math.floor(unit * 0.4);
    var armW = slim ? 3 : 4;

    // Ground shadow oval (matches Screenshot 1 aesthetic)
    if (showShadow) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(ox + charW / 2, oy + charH + unit * 0.35, charW * 0.48, unit * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawPart(u, v, uw, uh, x, y, pw, ph, inflate) {
      var inf = inflate ? Math.max(1, Math.round(unit * inflate)) : 0;
      ctx.drawImage(
        skinCanvas,
        u * s, v * s, uw * s, uh * s,
        Math.round(ox + x * unit - inf),
        Math.round(oy + y * unit - inf),
        Math.round(pw * unit + inf * 2),
        Math.round(ph * unit + inf * 2)
      );
    }

    if (!back) {
      // --- FRONT VIEW ---
      // Base layer
      drawPart(4, 20, 4, 12, 4, 20, 4, 12); // Right leg
      drawPart(20, 52, 4, 12, 8, 20, 4, 12); // Left leg
      drawPart(20, 20, 8, 12, 4, 8, 8, 12); // Torso
      drawPart(44, 20, armW, 12, slim ? 1 : 0, 8, armW, 12); // Right arm
      drawPart(36, 52, armW, 12, 12, 8, armW, 12); // Left arm
      drawPart(8, 8, 8, 8, 4, 0, 8, 8); // Head

      // Outer 2nd layer
      if (showOverlay) {
        drawPart(4, 36, 4, 12, 4, 20, 4, 12, 0.22); // Right pant
        drawPart(4, 52, 4, 12, 8, 20, 4, 12, 0.22); // Left pant
        drawPart(20, 36, 8, 12, 4, 8, 8, 12, 0.22); // Jacket
        drawPart(44, 36, armW, 12, slim ? 1 : 0, 8, armW, 12, 0.22); // Right sleeve
        drawPart(52, 52, armW, 12, 12, 8, armW, 12, 0.22); // Left sleeve
        drawPart(40, 8, 8, 8, 4, 0, 8, 8, 0.45); // Hat
      }
    } else {
      // --- BACK VIEW ---
      // Left leg is on viewer's left, Right leg on viewer's right
      drawPart(28, 52, 4, 12, 4, 20, 4, 12); // Left leg back
      drawPart(12, 20, 4, 12, 8, 20, 4, 12); // Right leg back
      drawPart(32, 20, 8, 12, 4, 8, 8, 12); // Torso back
      drawPart(40 + armW, 52, armW, 12, slim ? 1 : 0, 8, armW, 12); // Left arm back
      drawPart(48 + armW, 20, armW, 12, 12, 8, armW, 12); // Right arm back
      drawPart(24, 8, 8, 8, 4, 0, 8, 8); // Head back

      if (showOverlay) {
        drawPart(12, 52, 4, 12, 4, 20, 4, 12, 0.22); // Left pant back
        drawPart(12, 36, 4, 12, 8, 20, 4, 12, 0.22); // Right pant back
        drawPart(32, 36, 8, 12, 4, 8, 8, 12, 0.22); // Jacket back
        drawPart(56 + armW, 52, armW, 12, slim ? 1 : 0, 8, armW, 12, 0.22); // Left sleeve back
        drawPart(48 + armW, 36, armW, 12, 12, 8, armW, 12, 0.22); // Right sleeve back
        drawPart(56, 8, 8, 8, 4, 0, 8, 8, 0.45); // Hat back
      }
    }
  }

  /* =========================================================================
   * 3. 2D BUST RENDERER (Head + Upper Torso + Upper Arms)
   * ========================================================================= */
  function renderBust2D(canvas, skinCanvas, opts) {
    opts = opts || {};
    var slim = !!opts.slim;
    var showOverlay = opts.overlay !== false;

    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    var s = skinCanvas.width / 64;
    var unit = Math.floor(Math.min((w - 16) / 17.5, (h - 14) / 18));
    if (unit < 2) unit = 2;

    var charW = 16 * unit;
    var bustH = 16.5 * unit;
    var ox = Math.floor((w - charW) / 2);
    var oy = Math.floor((h - bustH) / 2) + Math.floor(unit * 0.4);
    var armW = slim ? 3 : 4;

    function drawPart(u, v, uw, uh, x, y, pw, ph, inflate) {
      var inf = inflate ? Math.max(1, Math.round(unit * inflate)) : 0;
      ctx.drawImage(
        skinCanvas,
        u * s, v * s, uw * s, uh * s,
        Math.round(ox + x * unit - inf),
        Math.round(oy + y * unit - inf),
        Math.round(pw * unit + inf * 2),
        Math.round(ph * unit + inf * 2)
      );
    }

    drawPart(20, 20, 8, 8, 4, 8, 8, 8);
    drawPart(44, 20, armW, 8, slim ? 1 : 0, 8, armW, 8);
    drawPart(36, 52, armW, 8, 12, 8, armW, 8);
    drawPart(8, 8, 8, 8, 4, 0, 8, 8);

    if (showOverlay) {
      drawPart(20, 36, 8, 8, 4, 8, 8, 8, 0.22);
      drawPart(44, 36, armW, 8, slim ? 1 : 0, 8, armW, 8, 0.22);
      drawPart(52, 52, armW, 8, 12, 8, armW, 8, 0.22);
      drawPart(40, 8, 8, 8, 4, 0, 8, 8, 0.45);
    }
  }

  /* =========================================================================
   * 4. ISOMETRIC 3D HEAD RENDERER (2D Canvas Isometric Cube, mc-heads style)
   * ========================================================================= */
  function renderHead3D(canvas, skinCanvas, opts) {
    opts = opts || {};
    var showOverlay = opts.overlay !== false;

    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    var s = skinCanvas.width / 64;
    var faceCanvas = document.createElement('canvas');
    faceCanvas.width = 8;
    faceCanvas.height = 8;
    var fctx = faceCanvas.getContext('2d');
    fctx.imageSmoothingEnabled = false;

    function drawIsoFace(u, v, a, b, c, d, e, f, shadeAlpha) {
      fctx.clearRect(0, 0, 8, 8);
      fctx.drawImage(skinCanvas, u * s, v * s, 8 * s, 8 * s, 0, 0, 8, 8);
      ctx.save();
      ctx.setTransform(a, b, c, d, e, f);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(faceCanvas, 0, 0, 8, 8, 0, 0, 8, 8);
      if (shadeAlpha > 0) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = 'rgba(0,0,0,' + shadeAlpha + ')';
        ctx.fillRect(0, 0, 8, 8);
      }
      ctx.restore();
    }

    function drawCube(scale, uTop, vTop, uFront, vFront, uSide, vSide) {
      var cx = w / 2;
      var cy = h / 2;
      var dx = scale * 0.866;
      var dy = scale * 0.45;
      var dh = scale * 1.02;

      // Top face (brightest)
      drawIsoFace(uTop, vTop,
        dx / 8, dy / 8,
        -dx / 8, dy / 8,
        cx, cy - dh,
        0
      );
      // Left-facing front face (character front, slightly left-angled like mc-heads)
      drawIsoFace(uFront, vFront,
        dx / 8, dy / 8,
        0, dh / 8,
        cx - dx, cy - dh + dy,
        0.08
      );
      // Right-facing side face (character's left side, darker shading)
      drawIsoFace(uSide, vSide,
        dx / 8, -dy / 8,
        0, dh / 8,
        cx, cy - dh + dy * 2,
        0.24
      );
    }

    var baseScale = Math.min(w, h) * 0.42;
    drawCube(baseScale, 8, 0, 8, 8, 16, 8);
    if (showOverlay) {
      drawCube(baseScale * 1.08, 40, 0, 40, 8, 48, 8);
    }
  }

  /* =========================================================================
   * 5. RAW SKIN TEXTURE SHEET RENDERER
   * ========================================================================= */
  function renderTextureSheet(canvas, skinCanvas) {
    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    var size = Math.min(w, h) - 24;
    var ox = Math.floor((w - size) / 2);
    var oy = Math.floor((h - size) / 2);

    // Subtle pixel checkerboard background
    var cell = Math.max(8, Math.floor(size / 16));
    for (var y = 0; y < size; y += cell) {
      for (var x = 0; x < size; x += cell) {
        ctx.fillStyle = (((x / cell) + (y / cell)) % 2 === 0) ? '#25272b' : '#1d1f23';
        ctx.fillRect(ox + x, oy + y, Math.min(cell, size - x), Math.min(cell, size - y));
      }
    }
    ctx.drawImage(skinCanvas, 0, 0, skinCanvas.width, skinCanvas.height, ox, oy, size, size);
    ctx.strokeStyle = '#3a3d42';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox - 1, oy - 1, size + 2, size + 2);
  }

  /* =========================================================================
   * 6. INTERACTIVE 3D WEBGL MINECRAFT SKIN VIEWER
   * ========================================================================= */
  function mat4Identity() {
    return new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ]);
  }

  function mat4Multiply(a, b) {
    var out = new Float32Array(16);
    for (var col = 0; col < 4; col++) {
      var b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
      out[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function mat4Perspective(fovyRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovyRad / 2);
    var nf = 1 / (near - far);
    var out = new Float32Array(16);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = (2 * far * near) * nf;
    return out;
  }

  function mat4Translate(x, y, z) {
    var m = mat4Identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  }

  function mat4RotateX(rad) {
    var c = Math.cos(rad), s = Math.sin(rad);
    var m = mat4Identity();
    m[5] = c; m[6] = s;
    m[9] = -s; m[10] = c;
    return m;
  }

  function mat4RotateY(rad) {
    var c = Math.cos(rad), s = Math.sin(rad);
    var m = mat4Identity();
    m[0] = c; m[2] = -s;
    m[8] = s; m[10] = c;
    return m;
  }

  function mat4RotateZ(rad) {
    var c = Math.cos(rad), s = Math.sin(rad);
    var m = mat4Identity();
    m[0] = c; m[1] = s;
    m[4] = -s; m[5] = c;
    return m;
  }

  /**
   * Builds vertex data (pos x,y,z + uv u,v + normal nx,ny,nz) for a Minecraft UV box.
   * Pivot is at (0,0,0); box is centered at (cx, cy, cz) with size (bw, bh, bd).
   */
  function buildBoxVertices(bw, bh, bd, cx, cy, cz, u, v, tw, th, td) {
    var hw = bw / 2, hh = bh / 2, hd = bd / 2;
    var x0 = cx - hw, x1 = cx + hw;
    var y0 = cy - hh, y1 = cy + hh;
    var z0 = cz - hd, z1 = cz + hd;
    var eps = 0.0005;
    var verts = [];

    function pushQuad(p0, p1, p2, p3, uPx, vPx, wPx, hPx, nx, ny, nz, flipV) {
      var u0 = (uPx + eps) / 64, u1 = (uPx + wPx - eps) / 64;
      var v0 = (vPx + eps) / 64, v1 = (vPx + hPx - eps) / 64;
      if (flipV) {
        var tmpV = v0;
        v0 = v1;
        v1 = tmpV;
      }
      // 2 triangles: (p0, p1, p2) & (p0, p2, p3)
      var pts = [
        [p0, u0, v0], [p1, u0, v1], [p2, u1, v1],
        [p0, u0, v0], [p2, u1, v1], [p3, u1, v0]
      ];
      for (var i = 0; i < pts.length; i++) {
        verts.push(pts[i][0][0], pts[i][0][1], pts[i][0][2], pts[i][1], pts[i][2], nx, ny, nz);
      }
    }

    // Front (+Z)
    pushQuad([x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], u + td, v + td, tw, th, 0, 0, 1);
    // Back (-Z)
    pushQuad([x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], u + td + tw + td, v + td, tw, th, 0, 0, -1);
    // Right of character (-X)
    pushQuad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], u, v + td, td, th, -1, 0, 0);
    // Left of character (+X)
    pushQuad([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], u + td + tw, v + td, td, th, 1, 0, 0);
    // Top (+Y)
    pushQuad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], u + td, v, tw, td, 0, 1, 0);
    // Bottom (-Y): in Minecraft skin UVs, v=0 is the back edge (-Z) and v=td is the front edge (+Z)
    pushQuad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], u + td + tw, v, tw, td, 0, -1, 0, true);

    return new Float32Array(verts);
  }

  function createViewer3D(canvas, skinCanvas, opts) {
    opts = opts || {};
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var state = {
      yaw: typeof opts.yaw === 'number' ? opts.yaw : 0.42,
      pitch: typeof opts.pitch === 'number' ? opts.pitch : 0.14,
      zoom: typeof opts.zoom === 'number' ? opts.zoom : 1.0,
      slim: !!opts.slim,
      showOverlay: opts.overlay !== false,
      headOnly: !!opts.headOnly,
      animation: opts.animation || (reducedMotion ? 'none' : 'idle'),
      autoRotate: typeof opts.autoRotate === 'boolean' ? opts.autoRotate : false,
      destroyed: false
    };

    var gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }) ||
           canvas.getContext('experimental-webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    } catch (e) {
      gl = null;
    }

    // Fallback to crisp 2D Canvas if WebGL is not available
    if (!gl) {
      function renderFallback() {
        if (state.headOnly) {
          renderHead3D(canvas, skinCanvas, { overlay: state.showOverlay });
        } else {
          renderBody2D(canvas, skinCanvas, { slim: state.slim, overlay: state.showOverlay });
        }
      }
      renderFallback();
      return {
        setAnimation: function(a) { state.animation = a; },
        setAutoRotate: function(v) { state.autoRotate = !!v; },
        setOverlay: function(v) { state.showOverlay = !!v; renderFallback(); },
        setSlim: function(v) { state.slim = !!v; renderFallback(); },
        setHeadOnly: function(v) { state.headOnly = !!v; renderFallback(); },
        resetView: function() { renderFallback(); },
        destroy: function() { state.destroyed = true; }
      };
    }

    var vsSrc = [
      'attribute vec3 aPos;',
      'attribute vec2 aUV;',
      'attribute vec3 aNormal;',
      'uniform mat4 uMVP;',
      'uniform mat4 uModel;',
      'varying vec2 vUV;',
      'varying vec3 vNormal;',
      'void main() {',
      '  vUV = aUV;',
      '  vNormal = mat3(uModel) * aNormal;',
      '  gl_Position = uMVP * vec4(aPos, 1.0);',
      '}'
    ].join('\n');

    var fsSrc = [
      'precision mediump float;',
      'uniform sampler2D uTex;',
      'uniform float uIsOuter;',
      'varying vec2 vUV;',
      'varying vec3 vNormal;',
      'void main() {',
      '  vec4 tex = texture2D(uTex, vUV);',
      '  if (uIsOuter > 0.5 && tex.a < 0.08) discard;',
      '  vec3 n = normalize(vNormal);',
      '  vec3 lightDir = normalize(vec3(0.45, 0.78, 0.68));',
      '  float diff = max(dot(n, lightDir), 0.0);',
      '  float shade = 0.68 + diff * 0.36;',
      '  if (n.y < -0.5) shade *= 0.85;',
      '  vec3 col = tex.rgb * shade;',
      '  gl_FragColor = vec4(col, uIsOuter > 0.5 ? tex.a : 1.0);',
      '}'
    ].join('\n');

    function compileShader(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    }

    var prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    var aPos = gl.getAttribLocation(prog, 'aPos');
    var aUV = gl.getAttribLocation(prog, 'aUV');
    var aNormal = gl.getAttribLocation(prog, 'aNormal');
    var uMVP = gl.getUniformLocation(prog, 'uMVP');
    var uModel = gl.getUniformLocation(prog, 'uModel');
    var uTex = gl.getUniformLocation(prog, 'uTex');
    var uIsOuter = gl.getUniformLocation(prog, 'uIsOuter');

    // Shadow shader for subtle soft ground disc
    var shVs = [
      'attribute vec2 aP;',
      'uniform mat4 uMVP;',
      'varying vec2 vP;',
      'void main() { vP = aP; gl_Position = uMVP * vec4(aP.x, 0.0, aP.y, 1.0); }'
    ].join('\n');
    var shFs = [
      'precision mediump float;',
      'varying vec2 vP;',
      'void main() {',
      '  float d = length(vP);',
      '  float a = smoothstep(1.0, 0.1, d) * 0.36;',
      '  gl_FragColor = vec4(0.0, 0.0, 0.0, a);',
      '}'
    ].join('\n');
    var shProg = gl.createProgram();
    gl.attachShader(shProg, compileShader(gl.VERTEX_SHADER, shVs));
    gl.attachShader(shProg, compileShader(gl.FRAGMENT_SHADER, shFs));
    gl.linkProgram(shProg);
    var shPos = gl.getAttribLocation(shProg, 'aP');
    var shMVP = gl.getUniformLocation(shProg, 'uMVP');
    var shadowBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, shadowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,  1, -1,  1, 1,
      -1, -1,  1,  1, -1, 1
    ]), gl.STATIC_DRAW);

    // Upload skin texture (crisp NEAREST filtering)
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, skinCanvas);

    var parts = {};
    function makeBuffer(data) {
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buf: buf, count: data.length / 8 };
    }

    function rebuildGeometry() {
      for (var k in parts) {
        if (parts[k] && parts[k].buf) gl.deleteBuffer(parts[k].buf);
      }
      var armW = state.slim ? 3 : 4;
      // Head (pivot at neck y=0, center at y=+4)
      parts.head = makeBuffer(buildBoxVertices(8, 8, 8, 0, 4, 0, 0, 0, 8, 8, 8));
      parts.hat  = makeBuffer(buildBoxVertices(8.9, 8.9, 8.9, 0, 4, 0, 32, 0, 8, 8, 8));
      // Torso (center at y=0, height 12)
      parts.torso  = makeBuffer(buildBoxVertices(8, 12, 4, 0, 0, 0, 16, 16, 8, 12, 4));
      parts.jacket = makeBuffer(buildBoxVertices(8.55, 12.55, 4.55, 0, 0, 0, 16, 32, 8, 12, 4));
      // Arms (pivot near shoulder y=0, arm hangs down to y=-10)
      parts.rArm    = makeBuffer(buildBoxVertices(armW, 12, 4, 0, -4, 0, 40, 16, armW, 12, 4));
      parts.rSleeve = makeBuffer(buildBoxVertices(armW + 0.55, 12.55, 4.55, 0, -4, 0, 40, 32, armW, 12, 4));
      parts.lArm    = makeBuffer(buildBoxVertices(armW, 12, 4, 0, -4, 0, 32, 48, armW, 12, 4));
      parts.lSleeve = makeBuffer(buildBoxVertices(armW + 0.55, 12.55, 4.55, 0, -4, 0, 48, 48, armW, 12, 4));
      // Legs (pivot at hip y=0, leg hangs down to y=-12)
      parts.rLeg  = makeBuffer(buildBoxVertices(4, 12, 4, 0, -6, 0, 0, 16, 4, 12, 4));
      parts.rPant = makeBuffer(buildBoxVertices(4.55, 12.55, 4.55, 0, -6, 0, 0, 32, 4, 12, 4));
      parts.lLeg  = makeBuffer(buildBoxVertices(4, 12, 4, 0, -6, 0, 16, 48, 4, 12, 4));
      parts.lPant = makeBuffer(buildBoxVertices(4.55, 12.55, 4.55, 0, -6, 0, 0, 48, 4, 12, 4));
    }

    rebuildGeometry();

    // Pointer drag controls (mouse & touch)
    var dragging = false;
    var lastX = 0, lastY = 0;

    function onPointerDown(e) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = 'grabbing';
      if (canvas.setPointerCapture && e.pointerId !== undefined) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
    }
    function onPointerMove(e) {
      if (!dragging) return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      state.yaw += dx * 0.012;
      state.pitch = Math.max(-1.15, Math.min(1.15, state.pitch + dy * 0.01));
    }
    function onPointerUp() {
      dragging = false;
      canvas.style.cursor = 'grab';
    }
    function onDblClick() {
      state.yaw = 0.42;
      state.pitch = 0.14;
      state.zoom = 1.0;
    }

    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('dblclick', onDblClick);

    function drawPart(part, modelMat, vpMat, isOuter) {
      var mvp = mat4Multiply(vpMat, modelMat);
      gl.uniformMatrix4fv(uMVP, false, mvp);
      gl.uniformMatrix4fv(uModel, false, modelMat);
      gl.uniform1f(uIsOuter, isOuter ? 1.0 : 0.0);

      gl.bindBuffer(gl.ARRAY_BUFFER, part.buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(aUV);
      gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(aNormal);
      gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, 32, 20);
      gl.drawArrays(gl.TRIANGLES, 0, part.count);
    }

    var startTime = performance.now();
    var lastFrame = startTime;
    var rafId = 0;

    function frame(now) {
      if (state.destroyed) return;
      var dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;
      var t = (now - startTime) / 1000;

      if (state.autoRotate && !dragging) {
        state.yaw += dt * 0.65;
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      var aspect = canvas.width / Math.max(1, canvas.height);
      var proj = mat4Perspective(34 * Math.PI / 180, aspect, 1.0, 200.0);
      var camDist = (state.headOnly ? 24 : 68) / state.zoom;
      var view = mat4Multiply(
        mat4Translate(0, state.headOnly ? -3.8 : 0.8, -camDist),
        mat4Multiply(mat4RotateX(state.pitch), mat4RotateY(state.yaw))
      );
      var vp = mat4Multiply(proj, view);

      // Draw subtle ground shadow in full-body mode
      if (!state.headOnly) {
        gl.disable(gl.CULL_FACE);
        gl.useProgram(shProg);
        gl.depthMask(false);
        var shMat = mat4Identity();
        shMat[0] = 8.5; shMat[10] = 8.5; shMat[13] = -18.1;
        gl.uniformMatrix4fv(shMVP, false, mat4Multiply(vp, shMat));
        gl.bindBuffer(gl.ARRAY_BUFFER, shadowBuf);
        gl.enableVertexAttribArray(shPos);
        gl.vertexAttribPointer(shPos, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.depthMask(true);
      }

      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(uTex, 0);

      // Compute animation angles
      var headYaw = 0, headPitch = 0;
      var rArmX = 0, lArmX = 0, rArmZ = 0, lArmZ = 0;
      var rLegX = 0, lLegX = 0;
      var bodyBob = 0;

      if (state.animation === 'idle') {
        var b = Math.sin(t * 2.1);
        rArmZ = -0.055 - b * 0.03;
        lArmZ = 0.055 + b * 0.03;
        rArmX = Math.sin(t * 1.4) * 0.04;
        lArmX = -Math.sin(t * 1.4) * 0.04;
        headYaw = Math.sin(t * 0.8) * 0.08;
        headPitch = Math.sin(t * 1.1) * 0.035;
      } else if (state.animation === 'walk') {
        var swing = Math.sin(t * 5.2);
        rArmX = swing * 0.62;
        lArmX = -swing * 0.62;
        rLegX = -swing * 0.58;
        lLegX = swing * 0.58;
        rArmZ = -0.05;
        lArmZ = 0.05;
        bodyBob = Math.abs(Math.cos(t * 5.2)) * 0.45;
        headYaw = Math.sin(t * 2.6) * 0.06;
      } else {
        rArmZ = -0.03;
        lArmZ = 0.03;
      }

      var armOffset = state.slim ? 5.5 : 6.0;
      var root = mat4Translate(0, bodyBob, 0);

      var headMat = mat4Multiply(
        mat4Multiply(root, mat4Translate(0, state.headOnly ? 0 : 6, 0)),
        mat4Multiply(mat4RotateY(headYaw), mat4RotateX(headPitch))
      );

      var torsoMat = root;
      var rArmMat = mat4Multiply(
        mat4Multiply(root, mat4Translate(-armOffset, 4, 0)),
        mat4Multiply(mat4RotateZ(rArmZ), mat4RotateX(rArmX))
      );
      var lArmMat = mat4Multiply(
        mat4Multiply(root, mat4Translate(armOffset, 4, 0)),
        mat4Multiply(mat4RotateZ(lArmZ), mat4RotateX(lArmX))
      );
      var rLegMat = mat4Multiply(mat4Multiply(root, mat4Translate(-2, -6, 0)), mat4RotateX(rLegX));
      var lLegMat = mat4Multiply(mat4Multiply(root, mat4Translate(2, -6, 0)), mat4RotateX(lLegX));

      // Pass 1: Inner opaque body parts
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      drawPart(parts.head, headMat, vp, false);
      if (!state.headOnly) {
        drawPart(parts.torso, torsoMat, vp, false);
        drawPart(parts.rArm, rArmMat, vp, false);
        drawPart(parts.lArm, lArmMat, vp, false);
        drawPart(parts.rLeg, rLegMat, vp, false);
        drawPart(parts.lLeg, lLegMat, vp, false);
      }

      // Pass 2: Outer overlay layers (hat, jacket, sleeves, pants) — double-sided
      if (state.showOverlay) {
        gl.disable(gl.CULL_FACE);
        drawPart(parts.hat, headMat, vp, true);
        if (!state.headOnly) {
          drawPart(parts.jacket, torsoMat, vp, true);
          drawPart(parts.rSleeve, rArmMat, vp, true);
          drawPart(parts.lSleeve, lArmMat, vp, true);
          drawPart(parts.rPant, rLegMat, vp, true);
          drawPart(parts.lPant, lLegMat, vp, true);
        }
      }

      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);

    return {
      setAnimation: function(anim) { state.animation = anim; },
      setAutoRotate: function(val) { state.autoRotate = !!val; },
      setOverlay: function(val) { state.showOverlay = !!val; },
      setSlim: function(val) {
        if (state.slim !== !!val) {
          state.slim = !!val;
          rebuildGeometry();
        }
      },
      setHeadOnly: function(val) { state.headOnly = !!val; },
      resetView: function() {
        state.yaw = 0.42;
        state.pitch = 0.14;
        state.zoom = 1.0;
      },
      getState: function() { return Object.assign({}, state); },
      destroy: function() {
        state.destroyed = true;
        cancelAnimationFrame(rafId);
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('dblclick', onDblClick);
      }
    };
  }

  global.PMZSkinRenderer = {
    loadSkin: loadSkin,
    createDefaultSteveSkin: createDefaultSteveSkin,
    renderHead2D: renderHead2D,
    renderHead3D: renderHead3D,
    renderBody2D: renderBody2D,
    renderBust2D: renderBust2D,
    renderTextureSheet: renderTextureSheet,
    createViewer3D: createViewer3D
  };
})(window);

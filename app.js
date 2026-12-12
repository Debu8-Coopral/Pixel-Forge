'use strict';

/*
 * PixelForge Studio — оригинальный растровый редактор.
 * Код написан с нуля, без использования ресурсов и кода Adobe Photoshop.
 */
(() => {
  // ============================================================
  // Утилиты
  // ============================================================
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function hexToRgb(hex) {
    let h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const num = Number.parseInt(h, 16);
    if (!Number.isFinite(num)) return [0, 0, 0];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        default: h = (r - g) / d + 4;
      }
      h /= 6;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    let r;
    let g;
    let b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function formatDate(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function safeFileName(name) {
    const cleaned = String(name || 'pixelforge')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned || 'pixelforge';
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Не удалось загрузить изображение'));
      img.src = src;
    });
  }

  const PALETTE = [
    '#000000', '#ffffff', '#7f7f7f', '#c3c3c3',
    '#880015', '#ed1c24', '#ff7f27', '#fff200',
    '#22b14c', '#00a2e8', '#3f48cc', '#a349a4',
    '#b97a57', '#ffaec9', '#ffc90e', '#efe4b0',
    '#b5e61d', '#99d9ea', '#7092be', '#c8bfe7',
    '#f28c28', '#2e323c', '#1a1c22', '#e9ebf0'
  ];

  const FONT_OPTIONS = [
    ['system-ui, sans-serif', 'Системный'],
    ["'Segoe UI', sans-serif", 'Segoe UI'],
    ['Arial, sans-serif', 'Arial'],
    ['Verdana, sans-serif', 'Verdana'],
    ['Georgia, serif', 'Georgia'],
    ["'Times New Roman', serif", 'Times New Roman'],
    ["'Courier New', monospace", 'Courier New'],
    ['Impact, sans-serif', 'Impact']
  ];

  const EYE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/></svg>';
  const EYE_OFF_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.2A10.7 10.7 0 0112 6c6.5 0 10 6 10 6a17.6 17.6 0 01-3 3.6M6.3 7.4A17.6 17.6 0 002 12s3.5 6 10 6c1.2 0 2.3-.2 3.3-.6"/></svg>';

  const CURSORS = {
    move: 'move',
    select: 'crosshair',
    crop: 'crosshair',
    brush: 'none',
    eraser: 'none',
    fill: 'crosshair',
    gradient: 'crosshair',
    line: 'crosshair',
    rect: 'crosshair',
    ellipse: 'crosshair',
    text: 'text',
    picker: 'copy',
    hand: 'grab',
    zoom: 'zoom-in'
  };

  const TOOL_HINTS = {
    move: 'Перемещение содержимого слоя',
    select: 'Прямоугольное выделение',
    crop: 'Обрезка холста по выделению',
    brush: 'Кисть',
    eraser: 'Ластик',
    fill: 'Заливка',
    gradient: 'Градиент',
    line: 'Линия',
    rect: 'Прямоугольник',
    ellipse: 'Эллипс',
    text: 'Текст',
    picker: 'Пипетка',
    hand: 'Рука — панорамирование',
    zoom: 'Масштаб'
  };

  const state = {
    width: 0,
    height: 0,
    docName: 'Без названия',
    projectId: null,
    layers: [],
    activeId: null,
    tool: 'brush',
    primary: '#111318',
    secondary: '#ffffff',
    zoom: 1,
    panX: 0,
    panY: 0,
    selection: null,
    floating: null,
    pointer: null,
    cursor: { x: 0, y: 0, sx: 0, sy: 0, inside: false },
    spaceDown: false,
    dirty: false,
    history: [],
    historyIndex: -1,
    options: {
      brushSize: 20,
      brushHardness: 85,
      brushOpacity: 100,
      eraserSize: 30,
      eraserHardness: 90,
      eraserOpacity: 100,
      fillTolerance: 24,
      gradientType: 'linear',
      gradientReverse: false,
      gradientOpacity: 100,
      lineWidth: 4,
      shapeFilled: false,
      textSize: 48,
      textFamily: 'system-ui, sans-serif',
      textBold: false,
      textItalic: false
    }
  };

  const BLEND_LABELS = {};

  const canvasArea = document.getElementById('canvasArea');
  const viewCanvas = document.getElementById('viewCanvas');
  const viewCtx = viewCanvas.getContext('2d');
  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.className = 'overlay-canvas';
  canvasArea.appendChild(overlayCanvas);
  const overlayCtx = overlayCanvas.getContext('2d');

  let renderRaf = 0;
  let antOffset = 0;
  let antTimer = 0;
  let checkerPattern = null;

  // ============================================================
  // Canvas и слои
  // ============================================================
  function createLayerCanvas(name, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    return {
      id: uid(),
      name,
      canvas,
      ctx,
      visible: true,
      opacity: 1,
      blend: 'source-over'
    };
  }

  function makeLayer(name) {
    return createLayerCanvas(name, state.width, state.height);
  }

  function cloneCanvas(src) {
    const canvas = document.createElement('canvas');
    canvas.width = src.width;
    canvas.height = src.height;
    canvas.getContext('2d').drawImage(src, 0, 0);
    return canvas;
  }

  function syncCanvas(canvas, ctx) {
    const rect = canvasArea.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  function getCheckerPattern(ctx) {
    if (checkerPattern) return checkerPattern;
    const tile = document.createElement('canvas');
    tile.width = 16;
    tile.height = 16;
    const tctx = tile.getContext('2d');
    tctx.fillStyle = '#2b2e36';
    tctx.fillRect(0, 0, 16, 16);
    tctx.fillStyle = '#23262d';
    tctx.fillRect(0, 0, 8, 8);
    tctx.fillRect(8, 8, 8, 8);
    checkerPattern = ctx.createPattern(tile, 'repeat');
    return checkerPattern;
  }

  function hasDoc() {
    return state.width > 0 && state.height > 0 && state.layers.length > 0;
  }

  function activeLayer() {
    if (!state.layers.length) return null;
    return state.layers.find((layer) => layer.id === state.activeId) || state.layers[state.layers.length - 1];
  }

  function getLayer(id) {
    return state.layers.find((layer) => layer.id === id) || null;
  }

  // ============================================================
  // История
  // ============================================================
  function takeSnapshot() {
    return {
      width: state.width,
      height: state.height,
      docName: state.docName,
      activeId: state.activeId,
      selection: state.selection ? { ...state.selection } : null,
      layers: state.layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        blend: layer.blend,
        canvas: cloneCanvas(layer.canvas)
      }))
    };
  }

  function restoreSnapshot(snapshot) {
    state.width = snapshot.width;
    state.height = snapshot.height;
    state.docName = snapshot.docName;
    state.layers = snapshot.layers.map((layer) => {
      const canvas = cloneCanvas(layer.canvas);
      return {
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        blend: layer.blend,
        canvas,
        ctx: canvas.getContext('2d', { willReadFrequently: true })
      };
    });
    state.activeId = snapshot.activeId;
    state.selection = snapshot.selection ? { ...snapshot.selection } : null;
    state.floating = null;
    state.pointer = null;
    state.dirty = true;
    renderAll();
    if (state.selection) ensureAntTimer();
    else stopAntTimer();
    drawOverlay();
  }

  function pushHistory() {
    if (!hasDoc()) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(takeSnapshot());
    const limit = state.width * state.height > 4_000_000 ? 8 : 20;
    while (state.history.length > limit) state.history.shift();
    state.historyIndex = state.history.length - 1;
    updateHistoryMenu();
  }

  function resetHistory() {
    state.history = [];
    state.historyIndex = -1;
    pushHistory();
  }

  function finishEdit() {
    state.dirty = true;
    pushHistory();
    renderLayers();
    updateLayerControls();
    updateDocUI();
    updateHistoryMenu();
    scheduleRender();
  }

  function undo() {
    if (state.historyIndex <= 0) {
      toast('Нечего отменять');
      return;
    }
    state.historyIndex -= 1;
    restoreSnapshot(state.history[state.historyIndex]);
    toast('Действие отменено');
  }

  function redo() {
    if (state.historyIndex >= state.history.length - 1) {
      toast('Нечего повторять');
      return;
    }
    state.historyIndex += 1;
    restoreSnapshot(state.history[state.historyIndex]);
    toast('Действие повторено');
  }

  // ============================================================
  // Документ
  // ============================================================
  function createDocument({ width, height, name, background = '#ffffff' }) {
    state.width = clamp(Math.round(Number(width)) || 1200, 1, 8192);
    state.height = clamp(Math.round(Number(height)) || 800, 1, 8192);
    state.docName = name || 'Без названия';
    state.projectId = null;
    state.selection = null;
    state.floating = null;
    state.pointer = null;

    const layer = createLayerCanvas('Фон', state.width, state.height);
    if (background && background !== 'transparent') {
      layer.ctx.fillStyle = background;
      layer.ctx.fillRect(0, 0, state.width, state.height);
    }
    state.layers = [layer];
    state.activeId = layer.id;
    state.dirty = false;

    resetHistory();
    fitToWindow();
    renderAll();
    toast(`Новый документ ${state.width} × ${state.height}`);
  }

  // ============================================================
  // Отрисовка
  // ============================================================
  function scheduleRender() {
    if (renderRaf) return;
    renderRaf = requestAnimationFrame(() => {
      renderRaf = 0;
      render();
    });
  }

  function docRect() {
    const rect = canvasArea.getBoundingClientRect();
    const w = state.width * state.zoom;
    const h = state.height * state.zoom;
    return {
      x: (rect.width - w) / 2 + state.panX,
      y: (rect.height - h) / 2 + state.panY,
      w,
      h
    };
  }

  function screenToDoc(clientX, clientY) {
    const rect = canvasArea.getBoundingClientRect();
    return areaToDoc(clientX - rect.left, clientY - rect.top);
  }

  function areaToDoc(sx, sy) {
    const d = docRect();
    return {
      x: (sx - d.x) / state.zoom,
      y: (sy - d.y) / state.zoom
    };
  }

  function render() {
    const { width: vw, height: vh } = syncCanvas(viewCanvas, viewCtx);
    const ctx = viewCtx;
    ctx.clearRect(0, 0, vw, vh);
    if (!hasDoc()) return;

    const d = docRect();
    const zoom = state.zoom;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#050608';
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(d.x, d.y, d.w, d.h);
    ctx.clip();
    ctx.fillStyle = getCheckerPattern(ctx);
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.restore();

    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(zoom, zoom);
    ctx.imageSmoothingEnabled = zoom < 3;

    for (const layer of state.layers) {
      const showLayer = layer.visible && layer.opacity > 0;
      if (showLayer) {
        ctx.globalAlpha = layer.opacity;
        ctx.globalCompositeOperation = layer.blend || 'source-over';
        ctx.drawImage(layer.canvas, 0, 0);
      }
      if (showLayer && state.floating && state.floating.layerId === layer.id) {
        ctx.globalAlpha = layer.opacity;
        ctx.globalCompositeOperation = layer.blend || 'source-over';
        ctx.drawImage(state.floating.canvas, state.floating.x, state.floating.y);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (state.pointer && state.pointer.mode === 'brush' && state.pointer.stroke) {
      ctx.save();
      if (state.selection) clipSelection(ctx);
      ctx.globalAlpha = state.pointer.stroke.opacity;
      ctx.drawImage(state.pointer.stroke.canvas, 0, 0);
      ctx.restore();
    }

    if (state.pointer && state.pointer.mode === 'shape') {
      drawShape(ctx, state.pointer.tool, state.pointer.start, state.pointer.end, state.pointer.color);
    }

    if (state.pointer && state.pointer.mode === 'gradient') {
      drawGradientPreview(ctx, state.pointer);
    }

    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(d.x - 0.5, d.y - 0.5, d.w + 1, d.h + 1);
  }

  function drawOverlay() {
    const { width: vw, height: vh } = syncCanvas(overlayCanvas, overlayCtx);
    overlayCtx.clearRect(0, 0, vw, vh);
    if (!hasDoc()) return;

    const d = docRect();

    if (state.selection) {
      const sel = clampSelection(state.selection);
      if (sel.w > 0 && sel.h > 0) {
        const x = d.x + sel.x * state.zoom;
        const y = d.y + sel.y * state.zoom;
        const w = sel.w * state.zoom;
        const h = sel.h * state.zoom;
        overlayCtx.save();
        overlayCtx.lineWidth = 1;
        overlayCtx.setLineDash([5, 4]);
        overlayCtx.strokeStyle = 'rgba(0,0,0,.9)';
        overlayCtx.lineDashOffset = -antOffset;
        overlayCtx.strokeRect(x + 0.5, y + 0.5, w, h);
        overlayCtx.strokeStyle = 'rgba(255,255,255,.95)';
        overlayCtx.lineDashOffset = -antOffset + 5;
        overlayCtx.strokeRect(x + 0.5, y + 0.5, w, h);
        overlayCtx.restore();
      }
    }

    if ((state.tool === 'brush' || state.tool === 'eraser') && state.cursor.inside) {
      const size = state.tool === 'brush' ? state.options.brushSize : state.options.eraserSize;
      const r = Math.max(2, (size / 2) * state.zoom);
      const x = d.x + state.cursor.x * state.zoom;
      const y = d.y + state.cursor.y * state.zoom;
      overlayCtx.save();
      overlayCtx.beginPath();
      overlayCtx.arc(x, y, r, 0, Math.PI * 2);
      overlayCtx.strokeStyle = 'rgba(0,0,0,.75)';
      overlayCtx.lineWidth = 2;
      overlayCtx.stroke();
      overlayCtx.beginPath();
      overlayCtx.arc(x, y, r, 0, Math.PI * 2);
      overlayCtx.strokeStyle = 'rgba(255,255,255,.9)';
      overlayCtx.lineWidth = 1;
      overlayCtx.stroke();
      overlayCtx.restore();
    }
  }

  function ensureAntTimer() {
    if (antTimer) return;
    antTimer = window.setInterval(() => {
      antOffset = (antOffset + 1) % 9;
      drawOverlay();
    }, 140);
  }

  function stopAntTimer() {
    if (antTimer) {
      window.clearInterval(antTimer);
      antTimer = 0;
    }
  }

  function setSelection(selection) {
    state.selection = selection;
    if (selection) ensureAntTimer();
    else stopAntTimer();
    drawOverlay();
  }

  function normalizeRect(a, b) {
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(b.x - a.x),
      h: Math.abs(b.y - a.y)
    };
  }

  function clampSelection(selection) {
    if (!selection) return null;
    const x1 = clamp(selection.x, 0, state.width);
    const y1 = clamp(selection.y, 0, state.height);
    const x2 = clamp(selection.x + selection.w, 0, state.width);
    const y2 = clamp(selection.y + selection.h, 0, state.height);
    return {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      w: Math.abs(x2 - x1),
      h: Math.abs(y2 - y1)
    };
  }

  function pointInSelection(pt) {
    if (!state.selection) return true;
    const sel = clampSelection(state.selection);
    return pt.x >= sel.x && pt.y >= sel.y && pt.x < sel.x + sel.w && pt.y < sel.y + sel.h;
  }

  function clipSelection(ctx) {
    const sel = state.selection ? clampSelection(state.selection) : null;
    if (!sel || sel.w <= 0 || sel.h <= 0) return false;
    ctx.beginPath();
    ctx.rect(sel.x, sel.y, sel.w, sel.h);
    ctx.clip();
    return true;
  }

  // ============================================================
  // Масштаб и панорамирование
  // ============================================================
  function updateZoomUI() {
    const pct = Math.round(state.zoom * 100) + '%';
    const statusZoom = document.getElementById('statusZoom');
    const factZoom = document.getElementById('factZoom');
    if (statusZoom) statusZoom.textContent = pct;
    if (factZoom) factZoom.textContent = pct;
  }

  function setZoomAt(newZoom, sx, sy) {
    if (!hasDoc()) return;
    const rect = canvasArea.getBoundingClientRect();
    const point = areaToDoc(sx, sy);
    state.zoom = clamp(newZoom, 0.05, 32);
    const baseX = (rect.width - state.width * state.zoom) / 2;
    const baseY = (rect.height - state.height * state.zoom) / 2;
    state.panX = sx - baseX - point.x * state.zoom;
    state.panY = sy - baseY - point.y * state.zoom;
    updateZoomUI();
    scheduleRender();
    drawOverlay();
  }

  function zoomBy(factor) {
    const rect = canvasArea.getBoundingClientRect();
    setZoomAt(state.zoom * factor, rect.width / 2, rect.height / 2);
  }

  function fitToWindow() {
    if (!hasDoc()) return;
    const rect = canvasArea.getBoundingClientRect();
    const pad = 64;
    const z = Math.min(
      (rect.width - pad) / state.width,
      (rect.height - pad) / state.height
    );
    state.zoom = clamp(z, 0.05, 8);
    state.panX = 0;
    state.panY = 0;
    updateZoomUI();
    scheduleRender();
    drawOverlay();
  }

  // ============================================================
  // Обновление интерфейса
  // ============================================================
  function updateDocUI() {
    const exists = hasDoc();
    const badge = document.getElementById('docBadge');
    const name = document.getElementById('docName');
    const factSize = document.getElementById('factSize');
    const factLayers = document.getElementById('factLayers');
    const statusSize = document.getElementById('statusSize');
    const empty = document.getElementById('canvasEmpty');

    if (badge) badge.textContent = exists ? `${state.width} × ${state.height}` : '—';
    if (name) name.textContent = (state.docName || 'Без названия') + (state.dirty ? ' •' : '');
    if (factSize) factSize.textContent = exists ? `${state.width} × ${state.height} px` : '—';
    if (factLayers) factLayers.textContent = exists ? String(state.layers.length) : '—';
    if (statusSize) statusSize.textContent = exists ? `${state.width} × ${state.height} px` : 'Нет документа';
    if (empty) empty.hidden = exists;
  }

  function updateHistoryMenu() {
    const undoBtn = document.querySelector('[data-action="undo"]');
    const redoBtn = document.querySelector('[data-action="redo"]');
    if (undoBtn) undoBtn.disabled = state.historyIndex <= 0;
    if (redoBtn) redoBtn.disabled = state.historyIndex >= state.history.length - 1;
  }

  function updateLayerControls() {
    const layer = activeLayer();
    const opacity = document.getElementById('layerOpacity');
    const opacityValue = document.getElementById('layerOpacityValue');
    const blend = document.getElementById('layerBlend');
    if (!opacity || !blend) return;

    const disabled = !layer;
    opacity.disabled = disabled;
    blend.disabled = disabled;
    if (!layer) {
      if (opacityValue) opacityValue.textContent = '—';
      return;
    }
    opacity.value = String(Math.round(layer.opacity * 100));
    if (opacityValue) opacityValue.textContent = Math.round(layer.opacity * 100) + '%';
    blend.value = layer.blend || 'source-over';
  }

  function drawThumb(canvas, layer) {
    const W = 46;
    const H = 34;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const scale = Math.min(W / state.width, H / state.height);
    const w = state.width * scale;
    const h = state.height * scale;
    ctx.drawImage(layer.canvas, (W - w) / 2, (H - h) / 2, w, h);
  }

  function blendLabel(value) {
    return BLEND_LABELS[value] || value || 'Обычный';
  }

  function renderLayers() {
    const list = document.getElementById('layersList');
    if (!list) return;
    const scrollTop = list.scrollTop;
    list.innerHTML = '';
    if (!hasDoc()) return;

    [...state.layers].reverse().forEach((layer) => {
      const row = document.createElement('div');
      row.className = 'layer-row' + (layer.id === state.activeId ? ' active' : '');
      row.dataset.layerId = layer.id;

      const eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'layer-eye' + (layer.visible ? '' : ' off');
      eye.title = layer.visible ? 'Скрыть слой' : 'Показать слой';
      eye.innerHTML = layer.visible ? EYE_ICON : EYE_OFF_ICON;
      eye.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleLayerVisibility(layer.id);
      });

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'layer-thumb';
      const thumb = document.createElement('canvas');
      drawThumb(thumb, layer);
      thumbWrap.appendChild(thumb);

      const meta = document.createElement('div');
      meta.className = 'layer-meta';
      const name = document.createElement('div');
      name.className = 'layer-name';
      name.textContent = layer.name;
      name.title = 'Двойной клик — переименовать';
      name.addEventListener('dblclick', (event) => {
        event.stopPropagation();
        renameLayer(layer.id);
      });
      const sub = document.createElement('div');
      sub.className = 'layer-sub';
      sub.textContent = `${blendLabel(layer.blend)} · ${Math.round(layer.opacity * 100)}%`;
      meta.append(name, sub);

      row.append(eye, thumbWrap, meta);
      row.addEventListener('click', () => selectLayer(layer.id));
      list.appendChild(row);
    });

    list.scrollTop = scrollTop;
  }

  function selectLayer(id) {
    if (!state.layers.some((layer) => layer.id === id)) return;
    state.activeId = id;
    renderLayers();
    updateLayerControls();
  }

  function toggleLayerVisibility(id) {
    const layer = getLayer(id);
    if (!layer) return;
    layer.visible = !layer.visible;
    finishEdit();
    scheduleRender();
  }

  function renameLayer(id) {
    const layer = getLayer(id);
    if (!layer) return;
    const value = prompt('Имя слоя:', layer.name);
    if (value === null) return;
    const name = value.trim();
    if (!name || name === layer.name) return;
    layer.name = name.slice(0, 80);
    finishEdit();
    scheduleRender();
  }

  function addLayerAction() {
    if (!hasDoc()) return;
    const layer = makeLayer('Слой ' + (state.layers.length + 1));
    const index = state.layers.findIndex((item) => item.id === state.activeId);
    state.layers.splice(index + 1, 0, layer);
    state.activeId = layer.id;
    finishEdit();
    scheduleRender();
  }

  function duplicateLayerAction() {
    const layer = activeLayer();
    if (!layer) return;
    const copy = makeLayer(layer.name + ' копия');
    copy.ctx.drawImage(layer.canvas, 0, 0);
    copy.visible = layer.visible;
    copy.opacity = layer.opacity;
    copy.blend = layer.blend;
    const index = state.layers.findIndex((item) => item.id === layer.id);
    state.layers.splice(index + 1, 0, copy);
    state.activeId = copy.id;
    finishEdit();
    scheduleRender();
  }

  function deleteLayerAction() {
    if (!hasDoc()) return;
    if (state.layers.length <= 1) {
      toast('Нельзя удалить единственный слой', true);
      return;
    }
    const index = state.layers.findIndex((layer) => layer.id === state.activeId);
    if (index < 0) return;
    state.layers.splice(index, 1);
    state.activeId = state.layers[Math.max(0, index - 1)].id;
    finishEdit();
    scheduleRender();
  }

  function mergeDownAction() {
    const index = state.layers.findIndex((layer) => layer.id === state.activeId);
    if (index <= 0) {
      toast('Ниже нет слоя для объединения', true);
      return;
    }
    const upper = state.layers[index];
    const lower = state.layers[index - 1];
    const ctx = lower.ctx;
    ctx.save();
    ctx.globalAlpha = upper.opacity;
    ctx.globalCompositeOperation = upper.blend || 'source-over';
    if (upper.visible) ctx.drawImage(upper.canvas, 0, 0);
    ctx.restore();
    state.layers.splice(index, 1);
    state.activeId = lower.id;
    finishEdit();
    scheduleRender();
  }

  function moveLayerAction(direction) {
    const index = state.layers.findIndex((layer) => layer.id === state.activeId);
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= state.layers.length) return;
    const tmp = state.layers[index];
    state.layers[index] = state.layers[target];
    state.layers[target] = tmp;
    finishEdit();
    scheduleRender();
  }

  function flattenAction() {
    if (!hasDoc()) return;
    if (state.layers.length < 2) {
      toast('В документе уже один слой');
      return;
    }
    const merged = compositeVisible();
    const layer = makeLayer('Сведённый слой');
    layer.ctx.drawImage(merged, 0, 0);
    state.layers = [layer];
    state.activeId = layer.id;
    finishEdit();
    scheduleRender();
    toast('Слои сведены');
  }

  function compositeVisible() {
    const canvas = document.createElement('canvas');
    canvas.width = state.width;
    canvas.height = state.height;
    const ctx = canvas.getContext('2d');
    for (const layer of state.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blend || 'source-over';
      ctx.drawImage(layer.canvas, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
  }

  // ============================================================
  // Параметры инструментов
  // ============================================================
  function rangeOption(label, key, min, max, step, unit = '') {
    const value = state.options[key];
    const wrap = document.createElement('div');
    wrap.className = 'opt';

    const labelRow = document.createElement('div');
    labelRow.className = 'opt-label';
    const text = document.createElement('span');
    text.textContent = label;
    const out = document.createElement('output');
    out.dataset.out = key;
    out.textContent = value + unit;
    labelRow.append(text, out);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.dataset.opt = key;
    input.dataset.unit = unit;

    wrap.append(labelRow, input);
    return wrap;
  }

  function selectOption(label, key, options) {
    const wrap = document.createElement('div');
    wrap.className = 'opt';
    const labelRow = document.createElement('div');
    labelRow.className = 'opt-label';
    const text = document.createElement('span');
    text.textContent = label;
    labelRow.appendChild(text);

    const select = document.createElement('select');
    select.dataset.opt = key;
    for (const [value, title] of options) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = title;
      if (state.options[key] === value) option.selected = true;
      select.appendChild(option);
    }
    wrap.append(labelRow, select);
    return wrap;
  }

  function checkOption(label, key) {
    const wrap = document.createElement('label');
    wrap.className = 'opt-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(state.options[key]);
    input.dataset.opt = key;
    const text = document.createElement('span');
    text.textContent = label;
    wrap.append(input, text);
    return wrap;
  }

  function hint(text) {
    const p = document.createElement('p');
    p.className = 'options-hint';
    p.textContent = text;
    return p;
  }

  function actionButton(label, onClick, kind) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn' + (kind ? ' ' + kind : '');
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function renderOptions() {
    const body = document.getElementById('optionsBody');
    if (!body) return;
    body.innerHTML = '';
    if (!hasDoc()) {
      body.appendChild(hint('Откройте или создайте документ, чтобы начать работу.'));
      return;
    }

    const tool = state.tool;
    if (tool === 'brush' || tool === 'eraser') {
      body.append(
        rangeOption('Размер', `${tool}Size`, 1, 300, 1, ' px'),
        rangeOption('Жёсткость', `${tool}Hardness`, 0, 100, 1, '%'),
        rangeOption('Непрозрачность', `${tool}Opacity`, 1, 100, 1, '%'),
        hint(tool === 'brush'
          ? 'Мягкая кисть рисует с плавным краем. Правая кнопка мыши — дополнительный цвет.'
          : 'Ластик удаляет пиксели активного слоя.')
      );
    } else if (tool === 'fill') {
      body.append(
        rangeOption('Допуск', 'fillTolerance', 0, 255, 1, ''),
        hint('Заливает смежные пиксели выбранного цвета. Работает в пределах выделения.')
      );
    } else if (tool === 'gradient') {
      body.append(
        selectOption('Тип', 'gradientType', [['linear', 'Линейный'], ['radial', 'Радиальный']]),
        checkOption('Обратное направление', 'gradientReverse'),
        rangeOption('Непрозрачность', 'gradientOpacity', 1, 100, 1, '%'),
        hint('Протяните от начальной точки к конечной. Цвета — основной и дополнительный.')
      );
    } else if (tool === 'line') {
      body.append(
        rangeOption('Толщина', 'lineWidth', 1, 100, 1, ' px'),
        hint('Удерживайте Shift, чтобы получить угол, кратный 45°.')
      );
    } else if (tool === 'rect' || tool === 'ellipse') {
      body.append(
        rangeOption('Толщина', 'lineWidth', 1, 100, 1, ' px'),
        checkOption('Заливка', 'shapeFilled'),
        hint('Удерживайте Shift, чтобы получить квадрат или круг.')
      );
    } else if (tool === 'text') {
      body.append(
        rangeOption('Размер', 'textSize', 4, 300, 1, ' px'),
        selectOption('Шрифт', 'textFamily', FONT_OPTIONS),
        checkOption('Жирный', 'textBold'),
        checkOption('Курсив', 'textItalic'),
        hint('Кликните по холсту, чтобы добавить текст. Цвет — основной.')
      );
    } else if (tool === 'select' || tool === 'crop') {
      const row = document.createElement('div');
      row.className = 'btn-row';
      row.append(
        actionButton('Выделить всё', selectAll),
        actionButton('Снять выделение', () => {
          setSelection(null);
          renderOptions();
        })
      );
      body.appendChild(row);
      if (tool === 'crop') {
        const row2 = document.createElement('div');
        row2.className = 'btn-row';
        const cropButton = actionButton('Обрезать по выделению', cropToSelection, 'primary');
        cropButton.disabled = !state.selection;
        row2.appendChild(cropButton);
        body.append(row2, hint('Выделите область и нажмите «Обрезать». Действие можно отменить.'));
      } else {
        body.appendChild(hint('Растяните рамку выделения. Рисование и фильтры действуют в пределах выделения.'));
      }
    } else if (tool === 'move') {
      body.appendChild(hint('Перетаскивайте содержимое активного слоя. При наличии выделения перемещается выделенная область.'));
    } else if (tool === 'picker') {
      body.appendChild(hint('Кликните по холсту, чтобы взять цвет в основной.'));
    } else if (tool === 'hand') {
      body.appendChild(hint('Перетаскивайте холст. Пробел включает руку временно.'));
    } else if (tool === 'zoom') {
      body.appendChild(hint('Клик — увеличить, Alt+клик — уменьшить. Колесо мыши также меняет масштаб.'));
    }
  }

  function setupOptionsEvents() {
    const body = document.getElementById('optionsBody');
    if (!body) return;
    const handler = (event) => {
      const target = event.target;
      const key = target && target.dataset ? target.dataset.opt : null;
      if (!key) return;
      let value;
      if (target.type === 'checkbox') value = target.checked;
      else if (target.type === 'range' || target.type === 'number') value = Number(target.value);
      else value = target.value;
      state.options[key] = value;
      const out = body.querySelector(`[data-out="${key}"]`);
      if (out) out.textContent = String(value) + (target.dataset.unit || '');
      if (key === 'brushSize' || key === 'eraserSize') drawOverlay();
    };
    body.addEventListener('input', handler);
    body.addEventListener('change', handler);
  }

  // ============================================================
  // Цвета
  // ============================================================
  function syncColors() {
    const pairs = [
      ['primaryColor', state.primary],
      ['primaryColorSide', state.primary],
      ['secondaryColor', state.secondary],
      ['secondaryColorSide', state.secondary]
    ];
    for (const [id, color] of pairs) {
      const input = document.getElementById(id);
      if (!input) continue;
      input.value = color;
      if (input.parentElement) input.parentElement.style.background = color;
    }
  }

  function setPrimary(color) {
    state.primary = color;
    syncColors();
  }

  function setSecondary(color) {
    state.secondary = color;
    syncColors();
  }

  function swapColors() {
    const tmp = state.primary;
    state.primary = state.secondary;
    state.secondary = tmp;
    syncColors();
  }

  function resetColors() {
    state.primary = '#111318';
    state.secondary = '#ffffff';
    syncColors();
  }

  function buildPalette() {
    const wrap = document.getElementById('palette');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const color of PALETTE) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.background = color;
      btn.title = color.toUpperCase();
      btn.addEventListener('click', () => setPrimary(color));
      wrap.appendChild(btn);
    }
  }

  function setupColorEvents() {
    ['primaryColor', 'primaryColorSide'].forEach((id) => {
      const input = document.getElementById(id);
      if (input) input.addEventListener('input', (event) => setPrimary(event.target.value));
    });
    ['secondaryColor', 'secondaryColorSide'].forEach((id) => {
      const input = document.getElementById(id);
      if (input) input.addEventListener('input', (event) => setSecondary(event.target.value));
    });
    const swap = document.getElementById('swapColors');
    if (swap) swap.addEventListener('click', swapColors);
    const swapSide = document.getElementById('swapColorsSide');
    if (swapSide) swapSide.addEventListener('click', swapColors);
    const reset = document.getElementById('resetColors');
    if (reset) reset.addEventListener('click', resetColors);
  }

  // ============================================================
  // События слоёв
  // ============================================================
  function setupLayerEvents() {
    const add = document.getElementById('layerAdd');
    if (add) add.addEventListener('click', addLayerAction);
    const duplicate = document.getElementById('layerDuplicate');
    if (duplicate) duplicate.addEventListener('click', duplicateLayerAction);
    const merge = document.getElementById('layerMerge');
    if (merge) merge.addEventListener('click', mergeDownAction);
    const up = document.getElementById('layerUp');
    if (up) up.addEventListener('click', () => moveLayerAction(1));
    const down = document.getElementById('layerDown');
    if (down) down.addEventListener('click', () => moveLayerAction(-1));
    const remove = document.getElementById('layerDelete');
    if (remove) remove.addEventListener('click', deleteLayerAction);

    const opacity = document.getElementById('layerOpacity');
    if (opacity) {
      opacity.addEventListener('input', () => {
        const layer = activeLayer();
        if (!layer) return;
        layer.opacity = clamp(Number(opacity.value) / 100, 0, 1);
        const value = document.getElementById('layerOpacityValue');
        if (value) value.textContent = Math.round(layer.opacity * 100) + '%';
        const rowSub = document.querySelector(`.layer-row[data-layer-id="${layer.id}"] .layer-sub`);
        if (rowSub) rowSub.textContent = `${blendLabel(layer.blend)} · ${Math.round(layer.opacity * 100)}%`;
        scheduleRender();
      });
      opacity.addEventListener('change', () => {
        finishEdit();
        scheduleRender();
      });
    }

    const blend = document.getElementById('layerBlend');
    if (blend) {
      blend.addEventListener('change', (event) => {
        const layer = activeLayer();
        if (!layer) return;
        layer.blend = event.target.value;
        finishEdit();
        scheduleRender();
      });
    }
  }

  // ============================================================
  // Кисти и заливка
  // ============================================================
  function brushConfig() {
    return {
      size: state.options.brushSize,
      hardness: state.options.brushHardness
    };
  }

  function eraserConfig() {
    return {
      size: state.options.eraserSize,
      hardness: state.options.eraserHardness
    };
  }

  function stamp(ctx, pt, config, color, erase = false, opacity = 1) {
    const radius = Math.max(0.5, config.size / 2);
    const hardness = clamp(config.hardness / 100, 0, 1);
    ctx.save();
    ctx.globalAlpha = clamp(opacity, 0, 1);
    if (erase) ctx.globalCompositeOperation = 'destination-out';

    if (hardness >= 0.995) {
      ctx.fillStyle = erase ? '#000000' : color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const inner = radius * hardness;
      const gradient = ctx.createRadialGradient(pt.x, pt.y, inner, pt.x, pt.y, radius);
      if (erase) {
        gradient.addColorStop(0, 'rgba(0,0,0,1)');
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        const [r, g, b] = hexToRgb(color);
        gradient.addColorStop(0, `rgba(${r},${g},${b},1)`);
        gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
      }
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function stampLine(ctx, from, to, config, color, erase = false, opacity = 1) {
    const spacing = Math.max(0.75, config.size * 0.12);
    const distance = dist(from, to);
    const steps = Math.max(1, Math.ceil(distance / spacing));
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      stamp(ctx, {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t
      }, config, color, erase, opacity);
    }
  }

  function floodFill(layer, pt, color) {
    const width = state.width;
    const height = state.height;
    const startX = Math.floor(pt.x);
    const startY = Math.floor(pt.y);
    if (startX < 0 || startY < 0 || startX >= width || startY >= height) return;

    const selection = state.selection ? clampSelection(state.selection) : null;
    if (selection && !pointInSelection(pt)) return;

    const minX = selection ? Math.max(0, Math.floor(selection.x)) : 0;
    const minY = selection ? Math.max(0, Math.floor(selection.y)) : 0;
    const maxX = selection ? Math.min(width, Math.ceil(selection.x + selection.w)) : width;
    const maxY = selection ? Math.min(height, Math.ceil(selection.y + selection.h)) : height;

    const image = layer.ctx.getImageData(0, 0, width, height);
    const data = image.data;
    const startIndex = (startY * width + startX) * 4;
    const target = [data[startIndex], data[startIndex + 1], data[startIndex + 2], data[startIndex + 3]];
    const [fr, fg, fb] = hexToRgb(color);
    const tolerance = state.options.fillTolerance;
    const visited = new Uint8Array(width * height);
    const stack = [startX, startY];

    while (stack.length) {
      const y = stack.pop();
      const x = stack.pop();
      if (x < minX || y < minY || x >= maxX || y >= maxY) continue;
      const pixel = y * width + x;
      if (visited[pixel]) continue;
      visited[pixel] = 1;
      const index = pixel * 4;
      if (Math.abs(data[index] - target[0]) > tolerance
        || Math.abs(data[index + 1] - target[1]) > tolerance
        || Math.abs(data[index + 2] - target[2]) > tolerance
        || Math.abs(data[index + 3] - target[3]) > tolerance) {
        continue;
      }
      data[index] = fr;
      data[index + 1] = fg;
      data[index + 2] = fb;
      data[index + 3] = 255;
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }

    layer.ctx.putImageData(image, 0, 0);
  }

  function constrainEnd(tool, start, end, shift) {
    if (!shift) return end;
    let dx = end.x - start.x;
    let dy = end.y - start.y;
    if (tool === 'line') {
      const angle = Math.atan2(dy, dx);
      const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const length = Math.hypot(dx, dy);
      return {
        x: start.x + Math.cos(snapped) * length,
        y: start.y + Math.sin(snapped) * length
      };
    }
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return {
      x: start.x + Math.sign(dx || 1) * size,
      y: start.y + Math.sign(dy || 1) * size
    };
  }

  function drawShape(ctx, tool, start, end, color) {
    ctx.save();
    ctx.strokeStyle = color || state.primary;
    ctx.fillStyle = color || state.primary;
    ctx.lineWidth = state.options.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'line') {
      if (dist(start, end) < 0.01) {
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
    } else {
      const rect = normalizeRect(start, end);
      if (rect.w < 0.01 || rect.h < 0.01) {
        ctx.restore();
        return;
      }
      if (tool === 'rect') {
        if (state.options.shapeFilled) ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        else ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      } else if (tool === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w / 2, rect.h / 2, 0, 0, Math.PI * 2);
        if (state.options.shapeFilled) ctx.fill();
        else ctx.stroke();
      }
    }
    ctx.restore();
  }

  function makeGradient(ctx, start, end) {
    const first = state.options.gradientReverse ? state.secondary : state.primary;
    const second = state.options.gradientReverse ? state.primary : state.secondary;
    let gradient;
    if (state.options.gradientType === 'radial') {
      const radius = Math.max(1, dist(start, end));
      gradient = ctx.createRadialGradient(start.x, start.y, 0, start.x, start.y, radius);
    } else {
      gradient = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
    }
    gradient.addColorStop(0, first);
    gradient.addColorStop(1, second);
    return gradient;
  }

  function drawGradientPreview(ctx, pointer) {
    if (dist(pointer.start, pointer.end) < 0.5) return;
    ctx.save();
    if (state.selection) clipSelection(ctx);
    ctx.globalAlpha = state.options.gradientOpacity / 100;
    ctx.fillStyle = makeGradient(ctx, pointer.start, pointer.end);
    ctx.fillRect(0, 0, state.width, state.height);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.lineWidth = 1 / state.zoom;
    ctx.setLineDash([6 / state.zoom, 4 / state.zoom]);
    ctx.beginPath();
    ctx.moveTo(pointer.start.x, pointer.start.y);
    ctx.lineTo(pointer.end.x, pointer.end.y);
    ctx.stroke();
    ctx.restore();
  }

  function commitGradient(pointer) {
    if (dist(pointer.start, pointer.end) < 1) {
      scheduleRender();
      return;
    }
    const layer = getLayer(pointer.layerId);
    if (!layer) {
      scheduleRender();
      return;
    }
    const ctx = layer.ctx;
    ctx.save();
    if (state.selection) clipSelection(ctx);
    ctx.globalAlpha = state.options.gradientOpacity / 100;
    ctx.fillStyle = makeGradient(ctx, pointer.start, pointer.end);
    ctx.fillRect(0, 0, state.width, state.height);
    ctx.restore();
    finishEdit();
    scheduleRender();
  }

  function pickColor(pt) {
    if (!hasDoc() || pt.x < 0 || pt.y < 0 || pt.x >= state.width || pt.y >= state.height) return;
    const canvas = compositeVisible();
    const data = canvas.getContext('2d').getImageData(Math.floor(pt.x), Math.floor(pt.y), 1, 1).data;
    if (data[3] === 0) {
      toast('Прозрачный пиксель — цвет не изменён');
      return;
    }
    const hex = rgbToHex(data[0], data[1], data[2]);
    setPrimary(hex);
    toast('Цвет: ' + hex.toUpperCase());
  }

  // ============================================================
  // Текст
  // ============================================================
  function drawText(text, pt, settings) {
    const layer = activeLayer();
    if (!layer) return;
    const ctx = layer.ctx;
    ctx.save();
    if (state.selection) clipSelection(ctx);
    ctx.fillStyle = state.primary;
    ctx.textBaseline = 'top';
    ctx.font = `${settings.italic ? 'italic ' : ''}${settings.bold ? '700 ' : ''}${settings.size}px ${settings.family}`;
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      ctx.fillText(line, pt.x, pt.y + index * settings.size * 1.25);
    });
    ctx.restore();
    finishEdit();
    scheduleRender();
    toast('Текст добавлен');
  }

  function openTextModal(pt) {
    if (!hasDoc()) return;
    const fontOptions = FONT_OPTIONS.map(([value, title]) => (
      `<option value="${esc(value)}"${state.options.textFamily === value ? ' selected' : ''}>${esc(title)}</option>`
    )).join('');

    openModal({
      title: 'Добавить текст',
      body: `
        <label class="form-field">Текст
          <textarea id="textContent" placeholder="Введите текст…"></textarea>
        </label>
        <div class="form-row">
          <label class="form-field">Размер, px
            <input id="textSizeInput" type="number" min="4" max="500" value="${state.options.textSize}">
          </label>
          <label class="form-field">Шрифт
            <select id="textFamilyInput">${fontOptions}</select>
          </label>
        </div>
        <label class="opt-check"><input type="checkbox" id="textBoldInput"${state.options.textBold ? ' checked' : ''}> Жирный</label>
        <label class="opt-check"><input type="checkbox" id="textItalicInput"${state.options.textItalic ? ' checked' : ''}> Курсив</label>
        <p>Цвет текста — основной цвет (${esc(state.primary)}).</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Добавить',
          kind: 'primary',
          onClick: (close, body) => {
            const text = body.querySelector('#textContent').value;
            if (!text.trim()) {
              toast('Введите текст', true);
              return false;
            }
            const size = clamp(Number(body.querySelector('#textSizeInput').value) || 48, 4, 500);
            const family = body.querySelector('#textFamilyInput').value;
            const bold = body.querySelector('#textBoldInput').checked;
            const italic = body.querySelector('#textItalicInput').checked;
            state.options.textSize = size;
            state.options.textFamily = family;
            state.options.textBold = bold;
            state.options.textItalic = italic;
            drawText(text, pt, { size, family, bold, italic });
            return true;
          }
        }
      ],
      onOpen: (body) => {
        const area = body.querySelector('#textContent');
        if (area) area.focus();
      }
    });
  }

  // ============================================================
  // Перемещение содержимого
  // ============================================================
  function startMove(layer, pt) {
    let floating;
    if (state.selection) {
      const sel = clampSelection(state.selection);
      if (sel.w < 1 || sel.h < 1) return;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(sel.w));
      canvas.height = Math.max(1, Math.ceil(sel.h));
      canvas.getContext('2d').drawImage(layer.canvas, -sel.x, -sel.y);
      layer.ctx.save();
      layer.ctx.globalCompositeOperation = 'destination-out';
      layer.ctx.fillStyle = '#000000';
      layer.ctx.fillRect(sel.x, sel.y, sel.w, sel.h);
      layer.ctx.restore();
      floating = {
        canvas,
        layerId: layer.id,
        startX: sel.x,
        startY: sel.y,
        x: sel.x,
        y: sel.y,
        origin: pt,
        sel
      };
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = state.width;
      canvas.height = state.height;
      canvas.getContext('2d').drawImage(layer.canvas, 0, 0);
      layer.ctx.clearRect(0, 0, state.width, state.height);
      floating = {
        canvas,
        layerId: layer.id,
        startX: 0,
        startY: 0,
        x: 0,
        y: 0,
        origin: pt,
        sel: null
      };
    }
    state.floating = floating;
    state.pointer = { mode: 'move' };
    updateCursor();
    scheduleRender();
  }

  function commitMove() {
    const floating = state.floating;
    if (!floating) {
      scheduleRender();
      return;
    }
    const layer = getLayer(floating.layerId);
    if (layer) layer.ctx.drawImage(floating.canvas, floating.x, floating.y);
    if (floating.sel) {
      setSelection({
        x: floating.x,
        y: floating.y,
        w: floating.sel.w,
        h: floating.sel.h
      });
    }
    state.floating = null;
    finishEdit();
    scheduleRender();
  }

  function commitShape(pointer) {
    const layer = getLayer(pointer.layerId);
    if (!layer || dist(pointer.start, pointer.end) < 0.5) {
      scheduleRender();
      return;
    }
    layer.ctx.save();
    if (state.selection) clipSelection(layer.ctx);
    drawShape(layer.ctx, pointer.tool, pointer.start, pointer.end, pointer.color);
    layer.ctx.restore();
    finishEdit();
    scheduleRender();
  }

  // ============================================================
  // Указатель
  // ============================================================
  function onPointerDown(event) {
    if (!hasDoc() || state.pointer) return;
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    event.preventDefault();

    const rect = canvasArea.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const pt = screenToDoc(event.clientX, event.clientY);
    state.cursor = { x: pt.x, y: pt.y, sx, sy, inside: true };

    try {
      viewCanvas.setPointerCapture(event.pointerId);
    } catch {
      // Некоторые браузеры могут не поддерживать захват указателя.
    }

    const isPan = event.button === 1 || state.spaceDown || state.tool === 'hand';
    if (isPan) {
      state.pointer = {
        mode: 'pan',
        startClientX: event.clientX,
        startClientY: event.clientY,
        startPanX: state.panX,
        startPanY: state.panY
      };
      updateCursor();
      return;
    }

    if (state.tool === 'zoom') {
      setZoomAt(state.zoom * (event.altKey ? 1 / 1.35 : 1.35), sx, sy);
      return;
    }

    if (state.tool === 'picker') {
      pickColor(pt);
      return;
    }

    if (state.tool === 'text') {
      openTextModal(pt);
      return;
    }

    if (state.tool === 'select' || state.tool === 'crop') {
      const start = { x: clamp(pt.x, 0, state.width), y: clamp(pt.y, 0, state.height) };
      state.pointer = { mode: 'select', tool: state.tool, start };
      setSelection({ x: start.x, y: start.y, w: 0, h: 0 });
      updateCursor();
      return;
    }

    const layer = activeLayer();
    if (!layer) {
      toast('Нет активного слоя', true);
      return;
    }
    if (!layer.visible) {
      toast('Активный слой скрыт — включите его в списке слоёв', true);
    }

    const color = event.button === 2 ? state.secondary : state.primary;

    if (state.tool === 'brush') {
      const strokeCanvas = document.createElement('canvas');
      strokeCanvas.width = state.width;
      strokeCanvas.height = state.height;
      const strokeCtx = strokeCanvas.getContext('2d');
      state.pointer = {
        mode: 'brush',
        layerId: layer.id,
        last: pt,
        color,
        stroke: {
          canvas: strokeCanvas,
          ctx: strokeCtx,
          opacity: state.options.brushOpacity / 100
        }
      };
      stamp(strokeCtx, pt, brushConfig(), color, false, 1);
      scheduleRender();
      return;
    }

    if (state.tool === 'eraser') {
      state.pointer = { mode: 'eraser', layerId: layer.id, last: pt };
      layer.ctx.save();
      if (state.selection) clipSelection(layer.ctx);
      stamp(layer.ctx, pt, eraserConfig(), '#000000', true, state.options.eraserOpacity / 100);
      scheduleRender();
      return;
    }

    if (state.tool === 'fill') {
      if (!pointInSelection(pt)) {
        toast('Кликните внутри выделения', true);
        return;
      }
      floodFill(layer, pt, color);
      finishEdit();
      scheduleRender();
      return;
    }

    if (state.tool === 'gradient') {
      state.pointer = { mode: 'gradient', layerId: layer.id, start: pt, end: pt };
      scheduleRender();
      return;
    }

    if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'ellipse') {
      state.pointer = {
        mode: 'shape',
        layerId: layer.id,
        tool: state.tool,
        start: pt,
        end: pt,
        color
      };
      scheduleRender();
      return;
    }

    if (state.tool === 'move') {
      startMove(layer, pt);
    }
  }

  function onPointerMove(event) {
    if (!hasDoc()) return;
    const rect = canvasArea.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const pt = screenToDoc(event.clientX, event.clientY);
    state.cursor = { x: pt.x, y: pt.y, sx, sy, inside: true };
    const statusCursor = document.getElementById('statusCursor');
    if (statusCursor) statusCursor.textContent = `x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)}`;

    const pointer = state.pointer;
    if (!pointer) {
      if (state.tool === 'brush' || state.tool === 'eraser') drawOverlay();
      return;
    }

    if (pointer.mode === 'pan') {
      state.panX = pointer.startPanX + (event.clientX - pointer.startClientX);
      state.panY = pointer.startPanY + (event.clientY - pointer.startClientY);
      scheduleRender();
      drawOverlay();
      return;
    }

    if (pointer.mode === 'select') {
      let end = { x: clamp(pt.x, 0, state.width), y: clamp(pt.y, 0, state.height) };
      if (event.shiftKey) {
        end = constrainEnd('rect', pointer.start, end, true);
        end.x = clamp(end.x, 0, state.width);
        end.y = clamp(end.y, 0, state.height);
      }
      setSelection(normalizeRect(pointer.start, end));
      return;
    }

    if (pointer.mode === 'brush') {
      stampLine(pointer.stroke.ctx, pointer.last, pt, brushConfig(), pointer.color, false, 1);
      pointer.last = pt;
      scheduleRender();
      return;
    }

    if (pointer.mode === 'eraser') {
      const layer = getLayer(pointer.layerId);
      if (layer) {
        stampLine(layer.ctx, pointer.last, pt, eraserConfig(), '#000000', true, state.options.eraserOpacity / 100);
      }
      pointer.last = pt;
      scheduleRender();
      return;
    }

    if (pointer.mode === 'shape') {
      pointer.end = constrainEnd(pointer.tool, pointer.start, pt, event.shiftKey);
      scheduleRender();
      return;
    }

    if (pointer.mode === 'gradient') {
      pointer.end = pt;
      scheduleRender();
      return;
    }

    if (pointer.mode === 'move' && state.floating) {
      const floating = state.floating;
      floating.x = floating.startX + Math.round(pt.x - floating.origin.x);
      floating.y = floating.startY + Math.round(pt.y - floating.origin.y);
      scheduleRender();
    }
  }

  function onPointerUp(event) {
    const pointer = state.pointer;
    if (!pointer) return;
    state.pointer = null;
    try {
      viewCanvas.releasePointerCapture(event.pointerId);
    } catch {
      // Игнорируем, если захват уже снят.
    }

    if (pointer.mode === 'brush') {
      const layer = getLayer(pointer.layerId);
      if (layer) {
        const ctx = layer.ctx;
        ctx.save();
        if (state.selection) clipSelection(ctx);
        ctx.globalAlpha = pointer.stroke.opacity;
        ctx.drawImage(pointer.stroke.canvas, 0, 0);
        ctx.restore();
      }
      finishEdit();
      scheduleRender();
    } else if (pointer.mode === 'eraser') {
      const layer = getLayer(pointer.layerId);
      if (layer) layer.ctx.restore();
      finishEdit();
      scheduleRender();
    } else if (pointer.mode === 'select') {
      const selection = state.selection;
      if (!selection || selection.w < 2 || selection.h < 2) {
        setSelection(null);
        renderOptions();
      } else if (pointer.tool === 'crop') {
        cropToSelection();
      } else {
        renderOptions();
      }
      drawOverlay();
    } else if (pointer.mode === 'shape') {
      commitShape(pointer);
    } else if (pointer.mode === 'gradient') {
      commitGradient(pointer);
    } else if (pointer.mode === 'move') {
      commitMove();
    }

    updateCursor();
  }

  function onPointerCancel() {
    const pointer = state.pointer;
    if (!pointer) return;
    state.pointer = null;
    state.floating = null;
    if ((pointer.mode === 'eraser' || pointer.mode === 'move') && state.history.length) {
      restoreSnapshot(state.history[state.historyIndex]);
    } else {
      scheduleRender();
      drawOverlay();
    }
    updateCursor();
  }

  function onPointerLeave() {
    if (state.pointer) return;
    state.cursor.inside = false;
    const statusCursor = document.getElementById('statusCursor');
    if (statusCursor) statusCursor.textContent = 'x: —, y: —';
    drawOverlay();
  }

  function onWheel(event) {
    if (!hasDoc()) return;
    event.preventDefault();
    const rect = canvasArea.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    if (event.shiftKey) {
      state.panX -= event.deltaY;
      scheduleRender();
      drawOverlay();
      return;
    }
    const factor = Math.exp(-event.deltaY * 0.0015);
    setZoomAt(state.zoom * factor, sx, sy);
  }

  function updateCursor() {
    if (state.spaceDown || (state.pointer && state.pointer.mode === 'pan')) {
      viewCanvas.style.cursor = state.pointer && state.pointer.mode === 'pan' ? 'grabbing' : 'grab';
      return;
    }
    viewCanvas.style.cursor = CURSORS[state.tool] || 'default';
  }

  function setupCanvasEvents() {
    viewCanvas.addEventListener('pointerdown', onPointerDown);
    viewCanvas.addEventListener('pointermove', onPointerMove);
    viewCanvas.addEventListener('pointerup', onPointerUp);
    viewCanvas.addEventListener('pointercancel', onPointerCancel);
    viewCanvas.addEventListener('pointerleave', onPointerLeave);
    viewCanvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvasArea.addEventListener('wheel', onWheel, { passive: false });

    canvasArea.addEventListener('dragover', (event) => event.preventDefault());
    canvasArea.addEventListener('drop', (event) => {
      event.preventDefault();
      const file = Array.from(event.dataTransfer.files).find((item) => item.type.startsWith('image/'));
      if (file) openImageFile(file);
    });
  }

  // ============================================================
  // Операции с изображением
  // ============================================================
  function cropToSelection() {
    if (!hasDoc()) return;
    if (!state.selection) {
      toast('Сначала создайте выделение', true);
      return;
    }
    const sel = clampSelection(state.selection);
    if (sel.w < 1 || sel.h < 1) {
      toast('Выделение слишком маленькое', true);
      return;
    }
    const x = Math.floor(sel.x);
    const y = Math.floor(sel.y);
    const w = Math.max(1, Math.floor(sel.w));
    const h = Math.max(1, Math.floor(sel.h));

    state.layers = state.layers.map((layer) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(layer.canvas, x, y, w, h, 0, 0, w, h);
      return { ...layer, canvas, ctx };
    });

    state.width = w;
    state.height = h;
    setSelection(null);
    finishEdit();
    fitToWindow();
    toast('Холст обрезан');
  }

  function rotateDocument(clockwise) {
    if (!hasDoc()) return;
    const oldW = state.width;
    const oldH = state.height;

    state.layers = state.layers.map((layer) => {
      const canvas = document.createElement('canvas');
      canvas.width = oldH;
      canvas.height = oldW;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (clockwise) {
        ctx.translate(canvas.width, 0);
        ctx.rotate(Math.PI / 2);
      } else {
        ctx.translate(0, canvas.height);
        ctx.rotate(-Math.PI / 2);
      }
      ctx.drawImage(layer.canvas, 0, 0);
      return { ...layer, canvas, ctx };
    });

    state.width = oldH;
    state.height = oldW;
    setSelection(null);
    finishEdit();
    fitToWindow();
  }

  function flipDocument(horizontal) {
    if (!hasDoc()) return;
    state.layers = state.layers.map((layer) => {
      const canvas = document.createElement('canvas');
      canvas.width = state.width;
      canvas.height = state.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (horizontal) {
        ctx.translate(state.width, 0);
        ctx.scale(-1, 1);
      } else {
        ctx.translate(0, state.height);
        ctx.scale(1, -1);
      }
      ctx.drawImage(layer.canvas, 0, 0);
      return { ...layer, canvas, ctx };
    });
    setSelection(null);
    finishEdit();
    scheduleRender();
  }

  function resizeDocument(newW, newH) {
    if (!hasDoc()) return;
    const width = clamp(Math.round(newW), 1, 8192);
    const height = clamp(Math.round(newH), 1, 8192);
    if (width === state.width && height === state.height) return;

    const dx = Math.round((width - state.width) / 2);
    const dy = Math.round((height - state.height) / 2);

    state.layers = state.layers.map((layer) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(layer.canvas, dx, dy);
      return { ...layer, canvas, ctx };
    });

    state.width = width;
    state.height = height;
    setSelection(null);
    finishEdit();
    fitToWindow();
  }

  function selectAll() {
    if (!hasDoc()) return;
    setSelection({ x: 0, y: 0, w: state.width, h: state.height });
    renderOptions();
    toast('Выделен весь холст');
  }

  function deleteSelectionPixels() {
    if (!hasDoc()) return;
    const layer = activeLayer();
    if (!layer) return;
    const sel = state.selection ? clampSelection(state.selection) : null;
    layer.ctx.save();
    layer.ctx.globalCompositeOperation = 'destination-out';
    layer.ctx.fillStyle = '#000000';
    if (sel) layer.ctx.fillRect(sel.x, sel.y, sel.w, sel.h);
    else layer.ctx.fillRect(0, 0, state.width, state.height);
    layer.ctx.restore();
    finishEdit();
    scheduleRender();
    toast(sel ? 'Содержимое выделения удалено' : 'Слой очищен');
  }

  function fillSelectionWithColor() {
    if (!hasDoc()) return;
    if (!state.selection) {
      toast('Сначала создайте выделение', true);
      return;
    }
    const layer = activeLayer();
    if (!layer) return;
    const sel = clampSelection(state.selection);
    layer.ctx.save();
    layer.ctx.fillStyle = state.primary;
    layer.ctx.fillRect(sel.x, sel.y, sel.w, sel.h);
    layer.ctx.restore();
    finishEdit();
    scheduleRender();
    toast('Выделение залито основным цветом');
  }

  // ============================================================
  // Фильтры
  // ============================================================
  function getFilterRegion() {
    if (!state.selection) {
      return { x: 0, y: 0, w: state.width, h: state.height };
    }
    const sel = clampSelection(state.selection);
    const x = clamp(Math.floor(sel.x), 0, state.width - 1);
    const y = clamp(Math.floor(sel.y), 0, state.height - 1);
    const w = clamp(Math.ceil(sel.w), 1, state.width - x);
    const h = clamp(Math.ceil(sel.h), 1, state.height - y);
    return { x, y, w, h };
  }

  function applyFilterToActiveLayer(label, apply) {
    const layer = activeLayer();
    if (!layer) {
      toast('Нет активного слоя', true);
      return;
    }
    const region = getFilterRegion();
    if (region.w < 1 || region.h < 1) {
      toast('Пустая область фильтра', true);
      return;
    }
    const image = layer.ctx.getImageData(region.x, region.y, region.w, region.h);
    apply(image, region);
    layer.ctx.putImageData(image, region.x, region.y);
    finishEdit();
    scheduleRender();
    toast(label + ': применено');
  }

  function filterBrightnessContrast(image, brightness, contrast) {
    const data = image.data;
    const offset = (brightness / 100) * 255;
    const c = clamp(contrast, -100, 100) * 2.55;
    const factor = (259 * (c + 255)) / (255 * (259 - c));
    for (let i = 0; i < data.length; i += 4) {
      data[i] = clamp(factor * (data[i] - 128) + 128 + offset, 0, 255);
      data[i + 1] = clamp(factor * (data[i + 1] - 128) + 128 + offset, 0, 255);
      data[i + 2] = clamp(factor * (data[i + 2] - 128) + 128 + offset, 0, 255);
    }
  }

  function filterHsl(image, hueShift, saturation, lightness) {
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      const hue = (h + hueShift / 360 + 1) % 1;
      const sat = clamp(s * (1 + saturation / 100), 0, 1);
      const light = clamp(l + lightness / 100, 0, 1);
      const [r, g, b] = hslToRgb(hue, sat, light);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }

  function filterGrayscale(image) {
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const value = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
    }
  }

  function filterSepia(image) {
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      data[i] = clamp(0.393 * r + 0.769 * g + 0.189 * b, 0, 255);
      data[i + 1] = clamp(0.349 * r + 0.686 * g + 0.168 * b, 0, 255);
      data[i + 2] = clamp(0.272 * r + 0.534 * g + 0.131 * b, 0, 255);
    }
  }

  function filterInvert(image) {
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i];
      data[i + 1] = 255 - data[i + 1];
      data[i + 2] = 255 - data[i + 2];
    }
  }

  function filterNoise(image, strength) {
    const data = image.data;
    const amount = strength * 2.55;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      data[i] = clamp(data[i] + (Math.random() * 2 - 1) * amount, 0, 255);
      data[i + 1] = clamp(data[i + 1] + (Math.random() * 2 - 1) * amount, 0, 255);
      data[i + 2] = clamp(data[i + 2] + (Math.random() * 2 - 1) * amount, 0, 255);
    }
  }

  function filterSharpen(image) {
    const width = image.width;
    const height = image.height;
    const source = new Uint8ClampedArray(image.data);
    const kernel = [0, -1, 0, -1, 5, -1, 0, -1, 0];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        for (let channel = 0; channel < 3; channel += 1) {
          let sum = 0;
          for (let ky = -1; ky <= 1; ky += 1) {
            for (let kx = -1; kx <= 1; kx += 1) {
              const px = clamp(x + kx, 0, width - 1);
              const py = clamp(y + ky, 0, height - 1);
              sum += source[(py * width + px) * 4 + channel] * kernel[(ky + 1) * 3 + (kx + 1)];
            }
          }
          image.data[(y * width + x) * 4 + channel] = clamp(sum, 0, 255);
        }
      }
    }
  }

  function blurActiveLayer(radius) {
    const layer = activeLayer();
    if (!layer) return;
    const region = getFilterRegion();
    if (radius < 0.1 || region.w < 1 || region.h < 1) return;

    const tmp = document.createElement('canvas');
    tmp.width = region.w;
    tmp.height = region.h;
    tmp.getContext('2d').drawImage(layer.canvas, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h);

    const ctx = layer.ctx;
    ctx.save();
    if (state.selection) {
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.w, region.h);
      ctx.clip();
    }
    ctx.clearRect(region.x, region.y, region.w, region.h);
    ctx.filter = `blur(${radius}px)`;
    ctx.drawImage(tmp, region.x, region.y);
    ctx.restore();
    finishEdit();
    scheduleRender();
    toast('Размытие: применено');
  }

  function pixelateActiveLayer(block) {
    const layer = activeLayer();
    if (!layer) return;
    const region = getFilterRegion();
    const size = clamp(Math.round(block), 2, 128);
    const smallW = Math.max(1, Math.round(region.w / size));
    const smallH = Math.max(1, Math.round(region.h / size));

    const tmp = document.createElement('canvas');
    tmp.width = smallW;
    tmp.height = smallH;
    tmp.getContext('2d').drawImage(layer.canvas, region.x, region.y, region.w, region.h, 0, 0, smallW, smallH);

    const ctx = layer.ctx;
    ctx.save();
    if (state.selection) {
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.w, region.h);
      ctx.clip();
    }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(region.x, region.y, region.w, region.h);
    ctx.drawImage(tmp, 0, 0, smallW, smallH, region.x, region.y, region.w, region.h);
    ctx.restore();
    finishEdit();
    scheduleRender();
    toast('Пикселизация: применено');
  }

  // ============================================================
  // Общие функции интерфейса
  // ============================================================
  let toastTimer = 0;

  function toast(message, isError = false) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('error', Boolean(isError));
    el.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove('show'), 2800);
  }

  function updateStatusHint() {
    const el = document.getElementById('statusHint');
    if (el) el.textContent = TOOL_HINTS[state.tool] || 'Готово';
  }

  function setTool(tool) {
    if (!CURSORS[tool]) return;
    state.tool = tool;
    $$('.tool-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tool === tool));
    renderOptions();
    updateCursor();
    updateStatusHint();
    drawOverlay();
  }

  function renderAll() {
    renderLayers();
    updateLayerControls();
    updateDocUI();
    updateZoomUI();
    updateHistoryMenu();
    updateCursor();
    renderOptions();
    scheduleRender();
    drawOverlay();
  }

  function actualSize() {
    const rect = canvasArea.getBoundingClientRect();
    setZoomAt(1, rect.width / 2, rect.height / 2);
  }

  function adjustBrushSize(direction) {
    const key = state.tool === 'eraser' ? 'eraserSize' : 'brushSize';
    const current = state.options[key];
    const step = current >= 20 ? 5 : 1;
    state.options[key] = clamp(current + direction * step, 1, 300);
    renderOptions();
    drawOverlay();
  }

  function isTypingTarget(target) {
    if (!target) return false;
    return target.tagName === 'INPUT'
      || target.tagName === 'TEXTAREA'
      || target.tagName === 'SELECT'
      || target.isContentEditable;
  }

  // ============================================================
  // Модальные окна
  // ============================================================
  function openModal({ title, body, actions = [], wide = false, onOpen, onClose } = {}) {
    const root = document.getElementById('modalRoot');
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const modal = document.createElement('div');
    modal.className = 'modal' + (wide ? ' wide' : '');

    const head = document.createElement('div');
    head.className = 'modal-head';
    head.textContent = title || '';

    const bodyEl = document.createElement('div');
    bodyEl.className = 'modal-body';
    if (typeof body === 'string') bodyEl.innerHTML = body;
    else if (body instanceof Node) bodyEl.appendChild(body);

    modal.append(head, bodyEl);

    let closed = false;
    const escHandler = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };

    function close() {
      if (closed) return;
      closed = true;
      overlay.remove();
      document.removeEventListener('keydown', escHandler, true);
      if (onClose) onClose();
    }

    if (actions.length) {
      const actionsEl = document.createElement('div');
      actionsEl.className = 'modal-actions';
      for (const action of actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn' + (action.kind ? ' ' + action.kind : '');
        btn.textContent = action.label;
        btn.addEventListener('click', () => {
          try {
            const result = action.onClick ? action.onClick(close, bodyEl, btn) : undefined;
            if (result !== false) close();
          } catch (error) {
            console.error(error);
            toast(error.message || 'Не удалось выполнить действие', true);
          }
        });
        actionsEl.appendChild(btn);
      }
      modal.appendChild(actionsEl);
    }

    overlay.appendChild(modal);
    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay) close();
    });
    document.addEventListener('keydown', escHandler, true);
    root.appendChild(overlay);

    if (onOpen) onOpen(bodyEl, close);
    const first = bodyEl.querySelector('input:not([type="hidden"]), textarea, select, button');
    if (first) window.setTimeout(() => first.focus(), 30);
    return close;
  }

  function bindRange(body, rangeId, outputId) {
    const range = body.querySelector('#' + rangeId);
    const output = body.querySelector('#' + outputId);
    if (!range || !output) return;
    range.addEventListener('input', () => {
      output.textContent = range.value;
    });
  }

  function openNewDocumentModal() {
    openModal({
      title: 'Новый документ',
      body: `
        <label class="form-field">Название
          <input id="ndName" type="text" value="Без названия" maxlength="120">
        </label>
        <div class="form-row">
          <label class="form-field">Ширина, px
            <input id="ndWidth" type="number" min="1" max="8192" value="1200">
          </label>
          <label class="form-field">Высота, px
            <input id="ndHeight" type="number" min="1" max="8192" value="800">
          </label>
        </div>
        <label class="form-field">Фон
          <select id="ndBg">
            <option value="#ffffff">Белый</option>
            <option value="transparent">Прозрачный</option>
            <option value="#111318">Тёмный</option>
            <option value="custom">Свой цвет…</option>
          </select>
        </label>
        <label class="form-field" id="ndCustomWrap" hidden>Свой цвет
          <input id="ndCustom" type="color" value="#f28c28">
        </label>
        <p>Максимальный размер — 8192 пикселя по каждой стороне.</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Создать',
          kind: 'primary',
          onClick: (close, body) => {
            const name = body.querySelector('#ndName').value.trim() || 'Без названия';
            const width = Number(body.querySelector('#ndWidth').value);
            const height = Number(body.querySelector('#ndHeight').value);
            if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
              toast('Укажите корректный размер холста', true);
              return false;
            }
            let background = body.querySelector('#ndBg').value;
            if (background === 'custom') background = body.querySelector('#ndCustom').value;
            createDocument({ width, height, name, background });
            return true;
          }
        }
      ],
      onOpen: (body) => {
        const select = body.querySelector('#ndBg');
        const wrap = body.querySelector('#ndCustomWrap');
        select.addEventListener('change', () => {
          wrap.hidden = select.value !== 'custom';
        });
      }
    });
  }

  function openResizeModal() {
    if (!hasDoc()) return;
    openModal({
      title: 'Размер холста',
      body: `
        <div class="form-row">
          <label class="form-field">Ширина, px
            <input id="rsWidth" type="number" min="1" max="8192" value="${state.width}">
          </label>
          <label class="form-field">Высота, px
            <input id="rsHeight" type="number" min="1" max="8192" value="${state.height}">
          </label>
        </div>
        <p>Содержимое слоёв сохраняется и центрируется на новом холсте.</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Применить',
          kind: 'primary',
          onClick: (close, body) => {
            const width = Number(body.querySelector('#rsWidth').value);
            const height = Number(body.querySelector('#rsHeight').value);
            if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
              toast('Укажите корректный размер', true);
              return false;
            }
            resizeDocument(width, height);
            return true;
          }
        }
      ]
    });
  }

  function openBrightnessModal() {
    if (!hasDoc()) return;
    openModal({
      title: 'Яркость и контраст',
      body: `
        <label class="form-field">Яркость: <output id="bcBrightVal">0</output>
          <input id="bcBright" type="range" min="-100" max="100" value="0">
        </label>
        <label class="form-field">Контраст: <output id="bcContrastVal">0</output>
          <input id="bcContrast" type="range" min="-100" max="100" value="0">
        </label>
        <p>Фильтр применяется к активному слою или к выделенной области.</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Применить',
          kind: 'primary',
          onClick: (close, body) => {
            const brightness = Number(body.querySelector('#bcBright').value);
            const contrast = Number(body.querySelector('#bcContrast').value);
            applyFilterToActiveLayer('Яркость и контраст', (image) => {
              filterBrightnessContrast(image, brightness, contrast);
            });
            return true;
          }
        }
      ],
      onOpen: (body) => {
        bindRange(body, 'bcBright', 'bcBrightVal');
        bindRange(body, 'bcContrast', 'bcContrastVal');
      }
    });
  }

  function openHslModal() {
    if (!hasDoc()) return;
    openModal({
      title: 'Оттенок и насыщенность',
      body: `
        <label class="form-field">Оттенок: <output id="hslHueVal">0</output>°
          <input id="hslHue" type="range" min="-180" max="180" value="0">
        </label>
        <label class="form-field">Насыщенность: <output id="hslSatVal">0</output>%
          <input id="hslSat" type="range" min="-100" max="100" value="0">
        </label>
        <label class="form-field">Светлота: <output id="hslLightVal">0</output>%
          <input id="hslLight" type="range" min="-100" max="100" value="0">
        </label>
        <p>Фильтр применяется к активному слою или к выделенной области.</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Применить',
          kind: 'primary',
          onClick: (close, body) => {
            const hue = Number(body.querySelector('#hslHue').value);
            const saturation = Number(body.querySelector('#hslSat').value);
            const lightness = Number(body.querySelector('#hslLight').value);
            applyFilterToActiveLayer('Оттенок и насыщенность', (image) => {
              filterHsl(image, hue, saturation, lightness);
            });
            return true;
          }
        }
      ],
      onOpen: (body) => {
        bindRange(body, 'hslHue', 'hslHueVal');
        bindRange(body, 'hslSat', 'hslSatVal');
        bindRange(body, 'hslLight', 'hslLightVal');
      }
    });
  }

  function openBlurModal() {
    if (!hasDoc()) return;
    openModal({
      title: 'Размытие',
      body: `
        <label class="form-field">Радиус: <output id="blurVal">4</output> px
          <input id="blurRange" type="range" min="1" max="50" value="4">
        </label>
        <p>Фильтр применяется к активному слою или к выделенной области.</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Применить',
          kind: 'primary',
          onClick: (close, body) => {
            const radius = Number(body.querySelector('#blurRange').value);
            blurActiveLayer(radius);
            return true;
          }
        }
      ],
      onOpen: (body) => bindRange(body, 'blurRange', 'blurVal')
    });
  }

  function openNoiseModal() {
    if (!hasDoc()) return;
    openModal({
      title: 'Шум',
      body: `
        <label class="form-field">Интенсивность: <output id="noiseVal">20</output>%
          <input id="noiseRange" type="range" min="0" max="100" value="20">
        </label>
        <p>Случайные изменения яркости пикселей активного слоя или выделения.</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Применить',
          kind: 'primary',
          onClick: (close, body) => {
            const strength = Number(body.querySelector('#noiseRange').value);
            applyFilterToActiveLayer('Шум', (image) => filterNoise(image, strength));
            return true;
          }
        }
      ],
      onOpen: (body) => bindRange(body, 'noiseRange', 'noiseVal')
    });
  }

  function openPixelateModal() {
    if (!hasDoc()) return;
    openModal({
      title: 'Пикселизация',
      body: `
        <label class="form-field">Размер блока: <output id="pixelateVal">10</output> px
          <input id="pixelateRange" type="range" min="2" max="64" value="10">
        </label>
        <p>Фильтр применяется к активному слою или к выделенной области.</p>
      `,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Применить',
          kind: 'primary',
          onClick: (close, body) => {
            const size = Number(body.querySelector('#pixelateRange').value);
            pixelateActiveLayer(size);
            return true;
          }
        }
      ],
      onOpen: (body) => bindRange(body, 'pixelateRange', 'pixelateVal')
    });
  }

  function openHelpModal() {
    openModal({
      title: 'Горячие клавиши',
      wide: true,
      body: `
        <div class="shortcut-list">
          <kbd>V</kbd><span>Перемещение содержимого слоя</span>
          <kbd>M</kbd><span>Прямоугольное выделение</span>
          <kbd>C</kbd><span>Обрезка холста</span>
          <kbd>B</kbd><span>Кисть</span>
          <kbd>E</kbd><span>Ластик</span>
          <kbd>G</kbd><span>Заливка</span>
          <kbd>Shift+G</kbd><span>Градиент</span>
          <kbd>L</kbd><span>Линия</span>
          <kbd>R</kbd><span>Прямоугольник</span>
          <kbd>O</kbd><span>Эллипс</span>
          <kbd>T</kbd><span>Текст</span>
          <kbd>I</kbd><span>Пипетка</span>
          <kbd>H</kbd><span>Рука</span>
          <kbd>Z</kbd><span>Масштаб</span>
          <kbd>Ctrl+Z</kbd><span>Отменить действие</span>
          <kbd>Ctrl+Shift+Z</kbd><span>Повторить действие</span>
          <kbd>Ctrl+S</kbd><span>Сохранить проект на сервере</span>
          <kbd>Ctrl+O</kbd><span>Открыть изображение</span>
          <kbd>Ctrl+E</kbd><span>Экспорт PNG</span>
          <kbd>Ctrl+N</kbd><span>Новый документ</span>
          <kbd>Ctrl+Shift+N</kbd><span>Новый слой</span>
          <kbd>Ctrl+A</kbd><span>Выделить всё</span>
          <kbd>Ctrl+D</kbd><span>Снять выделение</span>
          <kbd>Delete</kbd><span>Очистить выделение или слой</span>
          <kbd>Ctrl+0</kbd><span>Вписать холст в окно</span>
          <kbd>Ctrl+1</kbd><span>Масштаб 100%</span>
          <kbd>Пробел + мышь</kbd><span>Панорамирование</span>
          <kbd>Колесо мыши</kbd><span>Масштаб вокруг курсора</span>
          <kbd>[ / ]</kbd><span>Уменьшить / увеличить кисть</span>
          <kbd>X</kbd><span>Поменять основной и дополнительный цвета</span>
          <kbd>D</kbd><span>Сбросить цвета</span>
        </div>
      `,
      actions: [{ label: 'Закрыть', kind: 'primary' }]
    });
  }

  function openAboutModal() {
    openModal({
      title: 'О программе',
      body: `
        <div class="about-logo">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <rect x="3" y="3" width="26" height="26" rx="7" fill="none" stroke="currentColor" stroke-width="2"></rect>
            <circle cx="11.5" cy="11.5" r="3" fill="currentColor"></circle>
            <path d="M6 25l7.5-8.5 5 5 3-3L27 25" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
          </svg>
          <div>
            <strong>PixelForge Studio</strong>
            <span>Версия 1.0.0 · Node.js + Canvas</span>
          </div>
        </div>
        <p>Независимый растровый редактор для работы со слоями, кистями, выделениями и фильтрами. Работает локально в браузере, сервер на Node.js хранит проекты на вашем компьютере.</p>
        <p>Проект написан с нуля и не является копией Adobe Photoshop: здесь нет кода, ресурсов, иконок или фирменного оформления Adobe. Photoshop — товарный знак Adobe; название упоминается только для описания класса задач.</p>
        <p>Исходный код можно свободно изучать и изменять. Сторонние библиотеки не используются.</p>
      `,
      actions: [{ label: 'Закрыть', kind: 'primary' }]
    });
  }

  // ============================================================
  // Проекты на сервере
  // ============================================================
  function makeThumbnail() {
    const maxSide = 240;
    const scale = Math.min(1, maxSide / Math.max(state.width, state.height));
    const width = Math.max(1, Math.round(state.width * scale));
    const height = Math.max(1, Math.round(state.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    for (const layer of state.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blend || 'source-over';
      ctx.drawImage(layer.canvas, 0, 0, width, height);
    }
    return canvas.toDataURL('image/png');
  }

  async function saveProjectToServer(name, updateExisting) {
    if (!hasDoc()) throw new Error('Нет открытого документа');
    const payload = {
      name,
      width: state.width,
      height: state.height,
      activeLayerIndex: Math.max(0, state.layers.findIndex((layer) => layer.id === state.activeId)),
      thumbnail: makeThumbnail(),
      layers: state.layers.map((layer) => ({
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        blend: layer.blend,
        dataUrl: layer.canvas.toDataURL('image/png')
      }))
    };
    if (updateExisting && state.projectId) payload.id = state.projectId;

    const response = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (!response.ok) throw new Error(data.error || `Сервер вернул ${response.status}`);
    state.projectId = data.id || state.projectId;
    state.docName = name;
    state.dirty = false;
    updateDocUI();
    return data;
  }

  function openSaveProjectModal() {
    if (!hasDoc()) return;
    const body = document.createElement('div');

    const nameLabel = document.createElement('label');
    nameLabel.className = 'form-field';
    nameLabel.textContent = 'Название проекта';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 120;
    nameInput.value = state.docName || 'Без названия';
    nameLabel.appendChild(nameInput);
    body.appendChild(nameLabel);

    let updateCheckbox = null;
    if (state.projectId) {
      const wrap = document.createElement('label');
      wrap.className = 'opt-check';
      updateCheckbox = document.createElement('input');
      updateCheckbox.type = 'checkbox';
      updateCheckbox.checked = true;
      const text = document.createElement('span');
      text.textContent = 'Обновить текущий проект';
      wrap.append(updateCheckbox, text);
      body.appendChild(wrap);
    }

    const note = document.createElement('p');
    note.textContent = 'Проект сохраняется в папку data/projects на локальном сервере: PNG-слои и метаданные.';
    body.appendChild(note);

    openModal({
      title: 'Сохранить проект',
      body,
      actions: [
        { label: 'Отмена', kind: 'ghost' },
        {
          label: 'Сохранить',
          kind: 'primary',
          onClick: (close, _body, button) => {
            const name = nameInput.value.trim() || 'Без названия';
            const update = updateCheckbox ? updateCheckbox.checked : false;
            button.disabled = true;
            button.textContent = 'Сохранение…';
            saveProjectToServer(name, update)
              .then(() => {
                toast('Проект сохранён');
                close();
              })
              .catch((error) => {
                console.error(error);
                toast(error.message || 'Не удалось сохранить проект', true);
                button.disabled = false;
                button.textContent = 'Сохранить';
              });
            return false;
          }
        }
      ]
    });
  }

  function renderProjectList(container, projects, close) {
    container.innerHTML = '';
    if (!projects.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Сохранённых проектов пока нет. Используйте «Файл → Сохранить проект».';
      container.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'project-list';

    projects.forEach((project) => {
      const row = document.createElement('div');
      row.className = 'project-row';

      if (project.thumbnail) {
        const img = document.createElement('img');
        img.src = project.thumbnail;
        img.alt = '';
        row.appendChild(img);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'project-thumb-empty';
        placeholder.textContent = 'нет';
        row.appendChild(placeholder);
      }

      const meta = document.createElement('div');
      meta.className = 'project-meta';
      const name = document.createElement('div');
      name.className = 'project-name';
      name.textContent = project.name || 'Без названия';
      const sub = document.createElement('div');
      sub.className = 'project-sub';
      sub.textContent = `${project.width || '?'}×${project.height || '?'} · ${project.layerCount || 0} сл. · ${formatDate(project.updatedAt)}`;
      meta.append(name, sub);
      row.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'project-actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'small-btn';
      openBtn.textContent = 'Открыть';
      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'small-btn';
      deleteBtn.textContent = 'Удалить';
      actions.append(openBtn, deleteBtn);
      row.appendChild(actions);
      list.appendChild(row);

      openBtn.addEventListener('click', () => {
        if (state.dirty && !confirm('Несохранённые изменения будут потеряны. Продолжить?')) return;
        openBtn.disabled = true;
        openBtn.textContent = 'Открытие…';
        loadProject(project.id)
          .then(() => {
            toast('Проект открыт');
            close();
          })
          .catch((error) => {
            console.error(error);
            toast(error.message || 'Не удалось открыть проект', true);
            openBtn.disabled = false;
            openBtn.textContent = 'Открыть';
          });
      });

      deleteBtn.addEventListener('click', () => {
        if (!confirm(`Удалить проект «${project.name || 'Без названия'}»?`)) return;
        fetch('/api/projects/' + encodeURIComponent(project.id), { method: 'DELETE' })
          .then((response) => response.json().catch(() => ({})).then((data) => {
            if (!response.ok) throw new Error(data.error || 'Не удалось удалить проект');
            row.remove();
            toast('Проект удалён');
            if (!list.children.length) {
              const empty = document.createElement('p');
              empty.textContent = 'Сохранённых проектов пока нет.';
              container.appendChild(empty);
            }
          }))
          .catch((error) => toast(error.message || 'Ошибка удаления', true));
      });
    });

    container.appendChild(list);
  }

  async function openProjectsModal() {
    const body = document.createElement('div');
    body.innerHTML = '<p>Загрузка списка проектов…</p>';
    const close = openModal({
      title: 'Открыть проект',
      body,
      wide: true,
      actions: [{ label: 'Закрыть', kind: 'ghost' }]
    });

    try {
      const response = await fetch('/api/projects');
      if (!response.ok) throw new Error('Не удалось получить список проектов');
      const data = await response.json();
      renderProjectList(body, data.projects || [], close);
    } catch (error) {
      body.innerHTML = '';
      const p = document.createElement('p');
      p.textContent = error.message || 'Ошибка загрузки проектов';
      body.appendChild(p);
    }
  }

  async function loadProject(id) {
    const response = await fetch('/api/projects/' + encodeURIComponent(id));
    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (!response.ok) throw new Error(data.error || 'Проект не найден');
    await applyProjectData(data);
  }

  async function applyProjectData(data) {
    const width = clamp(Math.round(Number(data.width)) || 1, 1, 8192);
    const height = clamp(Math.round(Number(data.height)) || 1, 1, 8192);
    const rawLayers = Array.isArray(data.layers) ? data.layers : [];
    if (!rawLayers.length) throw new Error('В проекте нет слоёв');

    const layers = [];
    for (const raw of rawLayers) {
      const layer = createLayerCanvas(String(raw.name || 'Слой'), width, height);
      if (raw.dataUrl) {
        try {
          const image = await loadImage(raw.dataUrl);
          layer.ctx.drawImage(image, 0, 0);
        } catch {
          // Повреждённый слой оставляем пустым.
        }
      }
      layer.visible = raw.visible !== false;
      const opacity = Number(raw.opacity);
      layer.opacity = Number.isFinite(opacity) ? clamp(opacity, 0, 1) : 1;
      layer.blend = typeof raw.blend === 'string' ? raw.blend : 'source-over';
      layers.push(layer);
    }

    state.width = width;
    state.height = height;
    state.layers = layers;
    const index = clamp(Number(data.activeLayerIndex) || 0, 0, layers.length - 1);
    state.activeId = layers[index].id;
    state.docName = String(data.name || 'Проект');
    state.projectId = data.id || null;
    state.selection = null;
    state.floating = null;
    state.pointer = null;
    state.dirty = false;

    resetHistory();
    fitToWindow();
    renderAll();
  }

  // ============================================================
  // Открытие изображения и экспорт
  // ============================================================
  function openImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      toast('Выберите файл изображения', true);
      return;
    }
    if (state.dirty && !confirm('Текущий документ не сохранён. Открыть новое изображение?')) return;

    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      let width = image.naturalWidth;
      let height = image.naturalHeight;
      const maxSide = 8192;
      if (Math.max(width, height) > maxSide) {
        const scale = maxSide / Math.max(width, height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }

      const layer = createLayerCanvas(file.name.replace(/\.[^.]+$/, '') || 'Изображение', width, height);
      layer.ctx.drawImage(image, 0, 0, width, height);

      state.width = width;
      state.height = height;
      state.layers = [layer];
      state.activeId = layer.id;
      state.docName = layer.name;
      state.projectId = null;
      state.selection = null;
      state.floating = null;
      state.pointer = null;
      state.dirty = false;

      resetHistory();
      fitToWindow();
      renderAll();
      toast(`Изображение открыто: ${width} × ${height}`);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      toast('Не удалось прочитать изображение', true);
    };
    image.src = url;
  }

  function exportImage(format) {
    if (!hasDoc()) return;
    const composite = compositeVisible();
    let target = composite;
    if (format === 'jpeg') {
      target = document.createElement('canvas');
      target.width = state.width;
      target.height = state.height;
      const ctx = target.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, target.width, target.height);
      ctx.drawImage(composite, 0, 0);
    }
    const extension = format === 'jpeg' ? 'jpg' : 'png';
    const filename = safeFileName(state.docName || 'pixelforge') + '.' + extension;
    target.toBlob((blob) => {
      if (!blob) {
        toast('Не удалось создать файл', true);
        return;
      }
      downloadBlob(blob, filename);
      toast('Экспортировано: ' + filename);
    }, format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.92);
  }

  function setupImageInput() {
    const input = document.getElementById('imageInput');
    if (!input) return;
    input.addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (file) openImageFile(file);
    });
  }

  // ============================================================
  // Меню и действия
  // ============================================================
  function closeMenus() {
    $$('.menu-item.open').forEach((item) => item.classList.remove('open'));
  }

  function setupMenus() {
    $$('.menu-item').forEach((item) => {
      const trigger = item.querySelector('.menu-trigger');
      if (!trigger) return;
      trigger.addEventListener('click', (event) => {
        event.stopPropagation();
        const wasOpen = item.classList.contains('open');
        closeMenus();
        if (!wasOpen) item.classList.add('open');
      });
    });
    document.addEventListener('click', closeMenus);

    const menu = document.getElementById('mainMenu');
    if (menu) {
      menu.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        closeMenus();
        handleAction(button.dataset.action);
      });
    }
  }

  function handleAction(action) {
    Promise.resolve(runAction(action)).catch((error) => {
      console.error(error);
      toast(error.message || 'Не удалось выполнить действие', true);
    });
  }

  async function runAction(action) {
    switch (action) {
      case 'new-document':
        openNewDocumentModal();
        break;
      case 'open-image':
        document.getElementById('imageInput').click();
        break;
      case 'save-project':
        openSaveProjectModal();
        break;
      case 'open-project':
        await openProjectsModal();
        break;
      case 'export-png':
        exportImage('png');
        break;
      case 'export-jpg':
        exportImage('jpeg');
        break;
      case 'undo':
        undo();
        break;
      case 'redo':
        redo();
        break;
      case 'select-all':
        selectAll();
        break;
      case 'deselect':
        setSelection(null);
        renderOptions();
        break;
      case 'delete-selection':
        deleteSelectionPixels();
        break;
      case 'fill-selection':
        fillSelectionWithColor();
        break;
      case 'resize-canvas':
        openResizeModal();
        break;
      case 'crop-selection':
        cropToSelection();
        break;
      case 'rotate-left':
        rotateDocument(false);
        break;
      case 'rotate-right':
        rotateDocument(true);
        break;
      case 'flip-horizontal':
        flipDocument(true);
        break;
      case 'flip-vertical':
        flipDocument(false);
        break;
      case 'flatten':
        flattenAction();
        break;
      case 'layer-new':
        addLayerAction();
        break;
      case 'layer-duplicate':
        duplicateLayerAction();
        break;
      case 'layer-merge':
        mergeDownAction();
        break;
      case 'layer-up':
        moveLayerAction(1);
        break;
      case 'layer-down':
        moveLayerAction(-1);
        break;
      case 'layer-delete':
        deleteLayerAction();
        break;
      case 'filter-brightness':
        openBrightnessModal();
        break;
      case 'filter-hsl':
        openHslModal();
        break;
      case 'filter-blur':
        openBlurModal();
        break;
      case 'filter-sharpen':
        applyFilterToActiveLayer('Резкость', filterSharpen);
        break;
      case 'filter-grayscale':
        applyFilterToActiveLayer('Чёрно-белый', filterGrayscale);
        break;
      case 'filter-sepia':
        applyFilterToActiveLayer('Сепия', filterSepia);
        break;
      case 'filter-invert':
        applyFilterToActiveLayer('Инверсия', filterInvert);
        break;
      case 'filter-noise':
        openNoiseModal();
        break;
      case 'filter-pixelate':
        openPixelateModal();
        break;
      case 'help':
        openHelpModal();
        break;
      case 'about':
        openAboutModal();
        break;
      default:
        toast('Неизвестное действие: ' + action, true);
    }
  }

  // ============================================================
  // Горячие клавиши
  // ============================================================
  function setupKeyboard() {
    window.addEventListener('keydown', (event) => {
      if (document.querySelector('.modal-overlay')) return;
      if (isTypingTarget(event.target)) return;

      const ctrl = event.ctrlKey || event.metaKey;

      if (event.code === 'Space') {
        if (!state.spaceDown) {
          state.spaceDown = true;
          updateCursor();
        }
        event.preventDefault();
        return;
      }

      if (ctrl) {
        if (event.code === 'KeyZ') {
          event.preventDefault();
          if (event.shiftKey) redo();
          else undo();
          return;
        }
        if (event.code === 'KeyY') {
          event.preventDefault();
          redo();
          return;
        }
        if (event.code === 'KeyS') {
          event.preventDefault();
          openSaveProjectModal();
          return;
        }
        if (event.code === 'KeyO') {
          event.preventDefault();
          document.getElementById('imageInput').click();
          return;
        }
        if (event.code === 'KeyN') {
          event.preventDefault();
          if (event.shiftKey) addLayerAction();
          else openNewDocumentModal();
          return;
        }
        if (event.code === 'KeyE') {
          event.preventDefault();
          exportImage('png');
          return;
        }
        if (event.code === 'KeyA') {
          event.preventDefault();
          selectAll();
          return;
        }
        if (event.code === 'KeyD') {
          event.preventDefault();
          setSelection(null);
          renderOptions();
          return;
        }
        if (event.code === 'Digit0') {
          event.preventDefault();
          fitToWindow();
          return;
        }
        if (event.code === 'Digit1') {
          event.preventDefault();
          actualSize();
          return;
        }
        if (event.code === 'Equal' || event.code === 'NumpadAdd') {
          event.preventDefault();
          zoomBy(1.2);
          return;
        }
        if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
          event.preventDefault();
          zoomBy(1 / 1.2);
          return;
        }
        return;
      }

      if (event.key === 'Escape') {
        closeMenus();
        if (state.selection) {
          setSelection(null);
          renderOptions();
        }
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        deleteSelectionPixels();
        return;
      }

      if (event.code === 'BracketLeft') {
        event.preventDefault();
        adjustBrushSize(-1);
        return;
      }
      if (event.code === 'BracketRight') {
        event.preventDefault();
        adjustBrushSize(1);
        return;
      }
      if (event.code === 'KeyX') {
        swapColors();
        return;
      }
      if (event.code === 'KeyD') {
        resetColors();
        return;
      }

      const toolCodes = {
        KeyV: 'move',
        KeyM: 'select',
        KeyC: 'crop',
        KeyB: 'brush',
        KeyE: 'eraser',
        KeyG: event.shiftKey ? 'gradient' : 'fill',
        KeyL: 'line',
        KeyR: 'rect',
        KeyO: 'ellipse',
        KeyT: 'text',
        KeyI: 'picker',
        KeyH: 'hand',
        KeyZ: 'zoom'
      };
      if (toolCodes[event.code]) {
        event.preventDefault();
        setTool(toolCodes[event.code]);
      }
    });

    window.addEventListener('keyup', (event) => {
      if (event.code === 'Space') {
        state.spaceDown = false;
        updateCursor();
      }
    });
  }

  // ============================================================
  // Запуск
  // ============================================================
  function setupToolbar() {
    $$('.tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTool(btn.dataset.tool));
    });
    const fit = document.getElementById('fitButton');
    if (fit) fit.addEventListener('click', fitToWindow);
  }

  function init() {
    $$('#layerBlend option').forEach((option) => {
      BLEND_LABELS[option.value] = option.textContent;
    });

    buildPalette();
    syncColors();
    setupMenus();
    setupToolbar();
    setupOptionsEvents();
    setupColorEvents();
    setupLayerEvents();
    setupCanvasEvents();
    setupImageInput();
    setupKeyboard();

    setTool('brush');
    createDocument({ width: 1200, height: 800, name: 'Без названия', background: '#ffffff' });

    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => {
        syncCanvas(viewCanvas, viewCtx);
        scheduleRender();
        drawOverlay();
      });
      observer.observe(canvasArea);
    }

    window.addEventListener('beforeunload', (event) => {
      if (state.dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
  }

  init();
})();

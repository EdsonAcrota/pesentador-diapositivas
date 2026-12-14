/* Programa de presentaciones · base: espacio de nombres, unidades, colores y utilidades.
   Todos los módulos son scripts clásicos (sin import/export) para que la app abra con doble clic,
   y el núcleo (modelo, temas, renderizado y PPTX) también se puede cargar en Node para las pruebas. */
(function (root) {
  'use strict';
  const PR = root.PR = root.PR || {};
  PR.VERSION = '1.0.0';
  PR.APP = 'Presentaciones';

  // ---------------------------------------------------------------- unidades
  // El modelo guarda puntos tipográficos: una diapositiva 16:9 mide 960 × 540 pt (13,33 × 7,5 pulgadas)
  // y se dibuja a 1 pt = 1 px antes de aplicar el zoom.
  PR.emu2pt = (e) => e / 12700;
  PR.pt2emu = (p) => Math.round(p * 12700);
  PR.cm2pt = (cm) => (cm * 72) / 2.54;
  PR.pt2cm = (pt) => (pt * 2.54) / 72;
  PR.in2pt = (i) => i * 72;
  PR.pt2in = (pt) => pt / 72;
  PR.round = (v, d) => { const k = Math.pow(10, d == null ? 2 : d); return Math.round(v * k) / k; };

  // ---------------------------------------------------------------- configuración regional
  PR.locale = { dec: ',', lang: 'es-ES', units: 'cm' };
  PR.num = function (s) {
    if (typeof s === 'number') return isFinite(s) ? s : null;
    let t = String(s == null ? '' : s).trim().replace(/\s/g, '').replace(/(pt|cm|in|px|%|°|º|s|seg)$/i, '');
    // con separador de miles (p. ej. datos pegados de una hoja de cálculo): «1.234,5», «1,234.5», «1.234.567»
    if (t.includes('.') && t.includes(',')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (/^[-+]?\d{1,3}([.,])\d{3}(\1\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '');
    else t = t.replace(',', '.');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
    return parseFloat(t);
  };
  PR.fmtNum = function (n, d) {
    if (n == null || isNaN(n)) return '';
    const s = String(PR.round(n, d == null ? 2 : d));
    return PR.locale.dec === ',' ? s.replace('.', ',') : s;
  };
  PR.unitLabel = () => (PR.locale.units === 'in' ? 'in' : 'cm');
  PR.toUnit = (pt) => PR.fmtNum(PR.locale.units === 'in' ? PR.pt2in(pt) : PR.pt2cm(pt), 2);
  PR.fromUnit = function (s) {
    const v = PR.num(String(s).replace(/(cm|in|pulg|")\s*$/i, ''));
    if (v == null) return null;
    return PR.locale.units === 'in' ? PR.in2pt(v) : PR.cm2pt(v);
  };

  // ---------------------------------------------------------------- fechas
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  PR.isoDate = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  PR.dateText = function (d, style) {
    d = d || new Date();
    const dd = d.getDate(), mm = d.getMonth(), yy = d.getFullYear();
    switch (style) {
      case 'short': return String(dd).padStart(2, '0') + '/' + String(mm + 1).padStart(2, '0') + '/' + yy;
      case 'chip': return dd + ' ' + MONTHS[mm].slice(0, 3) + ' ' + yy;
      case 'full': return DAYS[d.getDay()] + ', ' + dd + ' de ' + MONTHS[mm] + ' de ' + yy;
      case 'month': return MONTHS[mm] + ' de ' + yy;
      default: return dd + ' de ' + MONTHS[mm] + ' de ' + yy;
    }
  };
  PR.timeText = (d) => { d = d || new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  PR.agoText = function (iso) {
    const t = new Date(iso), s = (Date.now() - t.getTime()) / 1000;
    if (!isFinite(s)) return '';
    if (s < 60) return 'hace un momento';
    if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'hoy, ' + PR.timeText(t);
    if (s < 172800) return 'ayer, ' + PR.timeText(t);
    return PR.dateText(t, 'chip') + ', ' + PR.timeText(t);
  };
  // duración en segundos -> «m:ss» o «h:mm:ss»
  PR.durText = function (sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  };

  // ---------------------------------------------------------------- fuentes
  PR.FONTS = ['Aptos', 'Aptos Display', 'Arial', 'Arial Black', 'Bahnschrift', 'Book Antiqua', 'Calibri', 'Calibri Light', 'Cambria', 'Candara', 'Century Gothic', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium', 'Garamond', 'Georgia', 'Gill Sans MT', 'Impact', 'Lucida Sans', 'Palatino Linotype', 'Rockwell', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Segoe UI Light', 'Segoe UI Semibold', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Tw Cen MT', 'Verdana'];
  const FALLBACK = {
    'Aptos': 'Aptos, "Segoe UI", Calibri, Carlito, Arial, sans-serif',
    'Aptos Display': '"Aptos Display", Aptos, "Segoe UI", Calibri, Arial, sans-serif',
    'Calibri': 'Calibri, Carlito, "Segoe UI", Arial, sans-serif',
    'Calibri Light': '"Calibri Light", Calibri, Carlito, "Segoe UI Light", "Segoe UI", Arial, sans-serif',
    'Cambria': 'Cambria, Caladea, Georgia, serif',
    'Arial': 'Arial, "Liberation Sans", Helvetica, sans-serif',
    'Times New Roman': '"Times New Roman", "Liberation Serif", Times, serif',
    'Courier New': '"Courier New", "Liberation Mono", monospace',
    'Consolas': 'Consolas, "Cascadia Mono", "DejaVu Sans Mono", "Courier New", monospace',
    'Georgia': 'Georgia, serif',
    'Segoe UI Light': '"Segoe UI Light", "Segoe UI", system-ui, sans-serif',
    'Segoe UI Semibold': '"Segoe UI Semibold", "Segoe UI", system-ui, sans-serif',
    'Garamond': 'Garamond, "EB Garamond", "Book Antiqua", Georgia, serif',
    'Century Gothic': '"Century Gothic", "URW Gothic", "Avant Garde", sans-serif',
  };
  PR.fontCss = function (f) {
    if (!f) return null;
    if (FALLBACK[f]) return FALLBACK[f];
    const q = /^[\w-]+$/.test(f) ? f : '"' + String(f).replace(/["\\]/g, '') + '"';
    const serif = /times|garamond|georgia|cambria|book|palatino|constantia|serif|roman|rockwell/i.test(f);
    const mono = /mono|courier|consol|code/i.test(f);
    const hand = /script|print|comic/i.test(f);
    return q + (mono ? ', monospace' : serif ? ', serif' : hand ? ', cursive' : ', sans-serif');
  };

  // ---------------------------------------------------------------- colores
  PR.hex = function (c) {
    if (!c) return null;
    const s = String(c).trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    if (/^#[0-9a-f]{8}$/.test(s)) return s.slice(0, 7);
    if (/^[0-9a-f]{6}$/.test(s)) return '#' + s;
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
    if (m) return '#' + [m[1], m[2], m[3]].map((v) => Math.min(255, +v).toString(16).padStart(2, '0')).join('');
    const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', cyan: '#00ffff', magenta: '#ff00ff', gray: '#808080', grey: '#808080', orange: '#ffa500', purple: '#800080', navy: '#000080', teal: '#008080', maroon: '#800000', olive: '#808000', silver: '#c0c0c0', lime: '#00ff00', aqua: '#00ffff', fuchsia: '#ff00ff', pink: '#ffc0cb', brown: '#a52a2a' };
    return NAMED[s] || null;
  };
  const rgbOf = (c) => { const h = PR.hex(c) || '#000000'; const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  PR.rgbOf = rgbOf;
  PR.rgbHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  PR.mixColor = function (a, b, t) {
    const x = rgbOf(a), y = rgbOf(b);
    return PR.rgbHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  };
  PR.luma = (c) => { const [r, g, b] = rgbOf(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  PR.rgba = (c, a) => { const [r, g, b] = rgbOf(c); return a == null || a >= 1 ? PR.hex(c) || '#000000' : 'rgba(' + r + ',' + g + ',' + b + ',' + PR.round(a, 3) + ')'; };
  // relación de contraste WCAG entre dos colores (1 a 21)
  PR.contrast = function (a, b) {
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (c) => { const [r, g, bb] = rgbOf(c); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bb); };
    const x = L(a), y = L(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  PR.hsl = function (c) {
    let [r, g, b] = rgbOf(c); r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let h = 0, s = 0;
    if (mx !== mn) {
      const d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    return [h * 360, s, l];
  };
  PR.fromHsl = function (h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (!s) return PR.rgbHex(l * 255, l * 255, l * 255);
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return PR.rgbHex(f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255);
  };

  // ---------------------------------------------------------------- utilidades varias
  PR.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  PR.clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  PR.uid = (() => {
    let n = 0;
    const seed = Math.floor(Math.random() * 1679615).toString(36);
    return (p) => (p || 'x') + seed + (++n).toString(36);
  })();
  PR.fold = function (s) {
    return String(s).replace(/ñ/g, '\u0001').replace(/Ñ/g, '\u0002')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\u0001/g, 'ñ').replace(/\u0002/g, 'Ñ');
  };
  PR.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  PR.safeName = (s) => (String(s || 'Presentación').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim() || 'Presentación').slice(0, 80);
  const WORD_RE = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
  PR.countWords = (s) => { const m = String(s || '').match(WORD_RE); return m ? m.length : 0; };
  PR.debounce = function (fn, ms) {
    let t = null;
    const d = function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); };
    d.cancel = () => clearTimeout(t);
    d.flush = function (...a) { clearTimeout(t); fn.apply(this, a); };
    return d;
  };
  PR.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // hash corto y estable de una cadena (para evitar duplicar imágenes iguales)
  PR.hash = function (s) {
    s = String(s);
    let h1 = 0x811c9dc5, h2 = s.length;
    const step = Math.max(1, Math.floor(s.length / 4096));
    for (let i = 0; i < s.length; i += step) { h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0; h2 = (h2 * 31 + s.charCodeAt(i)) >>> 0; }
    return h1.toString(36) + h2.toString(36);
  };
  // datos binarios <-> base64 (navegador y Node)
  PR.b64 = function (u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  };
  PR.unb64 = function (b64) {
    const s = atob(b64), u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  };
  // admite parámetros extra («data:image/svg+xml;charset=utf-8,…», «data:…;name=a.png;base64,…»)
  PR.dataURLParts = function (url) {
    const m = /^data:([^,]*),(.*)$/s.exec(url || '');
    if (!m) return null;
    const params = m[1].split(';').map((p) => p.trim());
    const mime = params[0] || 'application/octet-stream';
    const b64 = params.slice(1).some((p) => p.toLowerCase() === 'base64');
    let bytes;
    if (b64) bytes = PR.unb64(m[2].replace(/\s+/g, ''));
    else {
      let text = m[2];
      try { text = decodeURIComponent(text); } catch (e) { /* «%» sueltos: se deja el texto tal cual */ }
      bytes = new TextEncoder().encode(text);
    }
    return { mime, bytes };
  };
  PR.EXT = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/webp': 'webp', 'image/bmp': 'bmp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'weba', 'audio/mp4': 'm4a', 'video/quicktime': 'mov' };
  PR.MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', bmp: 'image/bmp', emf: 'image/x-emf', wmf: 'image/x-wmf', tif: 'image/tiff', tiff: 'image/tiff', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', weba: 'audio/webm' };

  // geometría: rota un punto alrededor de un centro (grados)
  PR.rot = function (x, y, cx, cy, deg) {
    if (!deg) return [x, y];
    const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), dx = x - cx, dy = y - cy;
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  };
})(typeof window !== 'undefined' ? window : globalThis);

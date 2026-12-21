/* PowerPoint (.pptx, .ppsx, .potx, .pptm): lectura del formato Office Open XML (PresentationML y
   DrawingML) al modelo de la presentación. Interpreta la herencia de PowerPoint (patrón → diseño →
   diapositiva, estilos del tema y marcadores de posición), formas, formas libres, imágenes, tablas,
   gráficos, SmartArt (su dibujo), vídeo y audio, notas, comentarios, transiciones, animaciones y
   secciones. Si el archivo lo guardó esta aplicación y nadie lo cambió después, recupera la
   presentación exacta desde la copia que va dentro del paquete (customXml).
   La escritura está en pptx-write.js. Este archivo también se carga en Node para las pruebas. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const X = PR.xml, TH = PR.themes, T = PR.text;
  const EMU = 12700;
  const pt = (v) => PR.round((+v || 0) / EMU, 2);
  const num = (v, d) => (v == null || v === '' || !isFinite(+v) ? d : +v);
  const kid = X.kid, kids = X.kids, attr = X.attr;
  const els = (n) => (n && n.c ? n.c.filter((x) => x.n) : []);
  const truthy = (v) => v === '1' || v === 'true' || v === 'on';
  const XF0 = { ox: 0, oy: 0, sx: 1, sy: 1 };

  // ---------------------------------------------------------------- correspondencias comunes (también las usa la escritura)
  const LAYOUT_IN = { title: 'title', obj: 'content', tx: 'content', objOnly: 'content', vertTx: 'content', vertTitleAndTx: 'content', clipArtAndTx: 'two', secHead: 'section', twoObj: 'two', twoColTx: 'two', txAndObj: 'two', objAndTx: 'two', txAndChart: 'two', chartAndTx: 'two', txAndClipArt: 'two', twoTxTwoObj: 'compare', titleOnly: 'titleOnly', blank: 'blank', objTx: 'caption', picTx: 'picCaption', dgm: 'content', chart: 'content', tbl: 'content', txAndMedia: 'two', mediaAndTx: 'two' };
  const LAYOUT_OUT = { title: 'title', content: 'obj', section: 'secHead', two: 'twoObj', compare: 'twoTxTwoObj', titleOnly: 'titleOnly', blank: 'blank', caption: 'objTx', picCaption: 'picTx' };
  const ALIGN_IN = { l: 'l', ctr: 'c', r: 'r', just: 'j', dist: 'd', justLow: 'j', thaiDist: 'd' };
  const UNDER_IN = { sng: true, dbl: 'dbl', wavy: 'wavy', wavyHeavy: 'wavy', wavyDbl: 'wavy', dotted: 'dot', dottedHeavy: 'dot', dotDash: 'dash', dash: 'dash', dashHeavy: 'dash', dashLong: 'dash', heavy: 'heavy', words: true };
  const DASH_IN = { solid: null, dot: 'dot', dash: 'dash', lgDash: 'lgDash', dashDot: 'dashDot', lgDashDot: 'lgDashDot', lgDashDotDot: 'lgDashDotDot', sysDash: 'sysDash', sysDot: 'sysDot', sysDashDot: 'dashDot', sysDashDotDot: 'lgDashDotDot' };
  const CAP_IN = { rnd: 'round', sq: 'square', flat: 'butt' };
  const PATT_IN = (p) => {
    p = String(p || '');
    if (/^pct(5|10|20)$/.test(p)) return 'pct10';
    if (/^pct(25|30)$/.test(p)) return 'pct25';
    if (/^pct/.test(p)) return 'pct50';
    if (/Horz$|^horz$/i.test(p) && !/Brick/.test(p)) return 'horz';
    if (/Vert$|^vert$/i.test(p)) return 'vert';
    if (/DnDiag|^dnDiag/i.test(p)) return 'dnDiag';
    if (/UpDiag|^upDiag/i.test(p)) return 'upDiag';
    if (/^(cross|smGrid|lgGrid|dotGrid)$/.test(p)) return p === 'dotGrid' ? 'dots' : 'cross';
    if (/^(diagCross|openDmnd|solidDmnd|dotDmnd)$/.test(p)) return 'diagCross';
    if (/Check$/.test(p)) return 'checker';
    if (/Brick$/.test(p)) return 'brick';
    if (/Confetti|sphere|divot|trellis|plaid|shingle|weave/.test(p)) return 'dots';
    if (p === 'zigZag') return 'zigzag';
    if (p === 'wave') return 'wave';
    return 'pct50';
  };
  // formas de PowerPoint que este programa no dibuja: la más parecida
  const SHAPE_FALLBACK = { snip2DiagRect: 'snip2SameRect', snipRoundRect: 'round1Rect', pieWedge: 'pie', nonIsoscelesTrapezoid: 'trapezoid', leftUpArrow: 'bentArrow', bentUpArrow: 'bentArrow', leftRightUpArrow: 'quadArrow', curvedRightArrow: 'rightArrow', curvedLeftArrow: 'leftArrow', curvedUpArrow: 'upArrow', curvedDownArrow: 'downArrow', swooshArrow: 'rightArrow', leftCircularArrow: 'circularArrow', leftRightCircularArrow: 'circularArrow', ribbon: 'ribbon2', ellipseRibbon: 'ribbon2', ellipseRibbon2: 'ribbon2', leftRightRibbon: 'ribbon2', verticalScroll: 'foldedCorner', horizontalScroll: 'foldedCorner', gear6: 'sun', gear9: 'sun', funnel: 'trapezoid', flowChartMagneticTape: 'flowChartConnector', flowChartMagneticDrum: 'can', flowChartOfflineStorage: 'triangle', leftArrowCallout: 'wedgeRectCallout', rightArrowCallout: 'wedgeRectCallout', upArrowCallout: 'wedgeRectCallout', downArrowCallout: 'wedgeRectCallout', leftRightArrowCallout: 'wedgeRectCallout', upDownArrowCallout: 'wedgeRectCallout', quadArrowCallout: 'wedgeRectCallout', chartX: 'mathMultiply', chartPlus: 'mathPlus', chartStar: 'star8', cornerTabs: 'rect', squareTabs: 'rect', plaqueTabs: 'rect' };
  const LINE_PRST = /^(line|lineInv|straightConnector1|bentConnector[2-5]|curvedConnector[2-5])$/;
  // nombres de los ajustes de PowerPoint cuando no siguen la regla general («adj» si hay uno; «adj1», «adj2»… si hay varios);
  // una lista interna indica que el mismo valor del modelo se escribe en varios ajustes
  const ADJ_NAMES = { snip2SameRect: ['adj1'], round2SameRect: ['adj1'], round2DiagRect: ['adj1'], frame: ['adj1'], halfFrame: [['adj1', 'adj2']], corner: [['adj1', 'adj2']], blockArc: ['adj3'], bentConnector3: ['adj1'], curvedConnector3: ['adj1'] };
  // estilos de tabla de PowerPoint conocidos por su identificador
  const TBL_GUID = {
    '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}': ['medium2', 'acc1'], '{21E4AEA4-8DFA-4A89-87EB-49C32662AFE8}': ['medium2', 'acc2'], '{F5AB1C69-6EDB-4FF4-983F-18BD219EF322}': ['medium2', 'acc3'],
    '{00A15C55-8517-42AA-B614-E9B94910E393}': ['medium2', 'acc4'], '{7DF18680-E054-41AD-8BC1-D1AEF772440D}': ['medium2', 'acc5'], '{93296810-A885-4BE3-A3E7-6D5BEEA58F35}': ['medium2', 'acc6'],
    '{073A0DAA-6AF3-43AB-8588-CEC1D06C72B9}': ['medium2', 'tx1'], '{2D5ABB26-0587-4C30-8999-92F81FD0307C}': ['none', 'acc1'], '{5940675A-B579-460E-94D1-54222C63F5DA}': ['grid', 'tx1'],
  };
  const TBL_ID_OUT = { none: '{2D5ABB26-0587-4C30-8999-92F81FD0307C}', grid: '{5940675A-B579-460E-94D1-54222C63F5DA}' };
  // animaciones: identificadores de los efectos de PowerPoint (presetID) y direcciones (presetSubtype)
  const ENTR_OUT = { appear: 1, fade: 10, flyIn: 2, floatIn: 42, split: 16, wipe: 22, shape: 6, wheel: 21, randomBars: 14, growTurn: 31, zoom: 53, swivel: 19, bounce: 26, rise: 37, expand: 55 };
  const EXIT_OUT = { disappear: 1, fade: 10, flyOut: 2, floatOut: 42, split: 16, wipe: 22, shape: 6, wheel: 21, randomBars: 14, shrinkTurn: 31, zoom: 53, swivel: 19, bounce: 26, sink: 37, collapse: 55 };
  const EMPH_OUT = { pulse: 26, colorPulse: 27, teeter: 32, spin: 8, growShrink: 6, desaturate: 25, darken: 24, lighten: 30, transparency: 9, blink: 35, shake: 32, wave: 34 };
  const inv = (o) => { const r = {}; for (const k in o) if (r[o[k]] == null) r[o[k]] = k; return r; };
  const ENTR_IN = Object.assign(inv(ENTR_OUT), { 47: 'floatIn', 23: 'zoom', 9: 'fade', 3: 'wipe', 8: 'shape', 13: 'shape', 18: 'randomBars', 45: 'swivel', 29: 'rise', 56: 'swivel', 4: 'shape', 52: 'rise', 25: 'bounce', 35: 'wheel', 49: 'growTurn', 50: 'expand', 51: 'expand', 17: 'expand' });
  const EXIT_IN = Object.assign(inv(EXIT_OUT), { 47: 'floatOut', 23: 'zoom', 9: 'fade', 3: 'wipe', 8: 'shape', 13: 'shape', 18: 'randomBars', 45: 'swivel', 29: 'sink', 25: 'bounce', 35: 'wheel', 49: 'shrinkTurn', 50: 'collapse', 51: 'collapse', 17: 'collapse' });
  const EMPH_IN = Object.assign(inv(EMPH_OUT), { 1: 'colorPulse', 3: 'colorPulse', 7: 'colorPulse', 19: 'colorPulse', 21: 'colorPulse', 10: 'blink', 15: 'pulse', 16: 'colorPulse', 28: 'growShrink', 32: 'teeter' });
  const SUB_OUT = { t: 1, r: 2, b: 4, l: 8, tr: 3, br: 6, tl: 9, bl: 12 };
  const SUB_IN = inv(SUB_OUT);
  // transiciones: dirección de PowerPoint <-> dirección del modelo («desde abajo» = la diapositiva sube)
  const TDIR_IN = { u: 'b', d: 't', l: 'r', r: 'l', lu: 'br', ru: 'bl', ld: 'tr', rd: 'tl' };
  const TDIR_OUT = inv(TDIR_IN);
  const JUMP = { nextslide: 'next', previousslide: 'prev', firstslide: 'first', lastslide: 'last', lastslideviewed: 'lastViewed', endshow: 'end' };
  const JUMP_OUT = inv(JUMP);
  // direcciones posibles de cada efecto (la primera es la predeterminada), igual que en la galería de animaciones;
  // se repiten aquí para que la lectura funcione también sin la interfaz (pruebas en Node)
  const D4 = ['b', 't', 'l', 'r'], D8 = ['b', 'bl', 'l', 'tl', 't', 'tr', 'r', 'br'];
  const DIRS_OF = {
    trans: { push: D4, wipe: D4, split: ['v', 'h'], reveal: ['l', 'r'], cover: D4, uncover: D4, flip: ['l', 'r'], cube: ['l', 'r'], gallery: ['l', 'r'] },
    in: { flyIn: D8, floatIn: ['b', 't'], split: ['v', 'h'], wipe: D4 },
    out: { flyOut: D8, floatOut: ['t', 'b'], split: ['v', 'h'], wipe: D4 },
  };
  const defOf = (kind, fx) => (PR.anim && PR.anim.def && PR.anim.def(kind, fx)) || { dirs: (DIRS_OF[kind] || {})[fx] || null };
  const NS = {
    a: 'http://schemas.openxmlformats.org/drawingml/2006/main', r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
    c: 'http://schemas.openxmlformats.org/drawingml/2006/chart', p14: 'http://schemas.microsoft.com/office/powerpoint/2010/main', p15: 'http://schemas.microsoft.com/office/powerpoint/2012/main',
    p159: 'http://schemas.microsoft.com/office/powerpoint/2015/09/main', a14: 'http://schemas.microsoft.com/office/drawing/2010/main', asvg: 'http://schemas.microsoft.com/office/drawing/2016/SVG/main',
    mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006', rel: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', pkg: 'http://schemas.openxmlformats.org/package/2006/relationships',
  };

  // ---------------------------------------------------------------- utilidades del paquete
  function resolve(dir, target) {
    if (/^\//.test(target)) return target.slice(1);
    const out = [];
    for (const p of (dir ? dir.split('/') : []).concat(target.split('/'))) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
    return out.join('/');
  }
  const dirOf = (p) => (p.lastIndexOf('/') >= 0 ? p.slice(0, p.lastIndexOf('/')) : '');
  async function rels(z, part) {
    const dir = dirOf(part), base = part.slice(part.lastIndexOf('/') + 1);
    const out = new Map();
    const t = await z.text((dir ? dir + '/' : '') + '_rels/' + base + '.rels');
    if (!t) return out;
    for (const r of X.findAll(X.parse(t), 'pr:Relationship')) {
      const ext = attr(r, 'TargetMode') === 'External';
      let tg = attr(r, 'Target') || '';
      if (!ext) { try { tg = decodeURIComponent(tg); } catch (e) { /* tal cual */ } tg = resolve(dir, tg); }
      out.set(attr(r, 'Id'), { type: (attr(r, 'Type') || '').split('/').pop(), target: tg, ext });
    }
    return out;
  }
  async function xmlOf(pc, path) {
    if (pc.cache.has(path)) return pc.cache.get(path);
    const t = await pc.z.text(path);
    const doc = t ? X.parse(t) : null;
    if (pc.texts && t) pc.texts.set(path, t);
    pc.cache.set(path, doc);
    return doc;
  }
  const relOfType = (rs, type) => { for (const r of rs.values()) if (r.type === type) return r; return null; };
  const unesc = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]));

  // tipo de imagen por sus primeros bytes
  function sniff(b) {
    if (!b || b.length < 12) return null;
    if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
    if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
    if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif';
    if (b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
    if (b[0] === 0x3c) return 'image/svg+xml';
    return null;
  }
  // tamaño en píxeles de una imagen (PNG, JPEG, GIF, BMP, WebP, SVG) leyendo su cabecera
  function imgSize(b) {
    try {
      if (!b || b.length < 24) return null;
      const t = sniff(b);
      const be16 = (i) => (b[i] << 8) | b[i + 1], le16 = (i) => b[i] | (b[i + 1] << 8), be32 = (i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3], le32 = (i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)) + ((b[i + 3] << 24) >>> 0);
      if (t === 'image/png') return { w: be32(16), h: be32(20) };
      if (t === 'image/gif') return { w: le16(6), h: le16(8) };
      if (t === 'image/bmp') return { w: le32(18), h: Math.abs(le32(22) | 0) };
      if (t === 'image/jpeg') {
        let i = 2;
        while (i + 9 < b.length) {
          if (b[i] !== 0xff) { i++; continue; }
          const m = b[i + 1];
          if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: be16(i + 7), h: be16(i + 5) };
          i += 2 + be16(i + 2);
        }
        return null;
      }
      if (t === 'image/webp') {
        const k = String.fromCharCode(b[12], b[13], b[14], b[15]);
        if (k === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
        if (k === 'VP8L') { const v = le32(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
        return { w: le16(26) & 0x3fff, h: le16(28) & 0x3fff };
      }
      if (t === 'image/svg+xml') {
        const s = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 4096)));
        const tag = /<svg\b[^>]*>/i.exec(s);
        if (!tag) return null;
        const g = (k) => { const m = new RegExp('\\b' + k + '\\s*=\\s*["\']([^"\']+)').exec(tag[0]); return m ? m[1] : null; };
        const vb = g('viewBox'), w = parseFloat(g('width')), h = parseFloat(g('height'));
        if (w > 0 && h > 0 && !/%/.test(g('width') || '')) return { w, h };
        if (vb) { const p = vb.split(/[\s,]+/).map(Number); if (p[2] > 0 && p[3] > 0) return { w: p[2], h: p[3] }; }
        return { w: 300, h: 150 };
      }
    } catch (e) { /* cabecera dañada */ }
    return null;
  }
  async function mediaOf(pc, path) {
    if (pc.mediaByPath.has(path)) return pc.mediaByPath.get(path);
    const bytes = await pc.z.bytes(path);
    if (!bytes) { pc.mediaByPath.set(path, null); return null; }
    const ext = (path.split('.').pop() || '').toLowerCase();
    const mime = sniff(bytes) || PR.MIME[ext] || 'application/octet-stream';
    const url = 'data:' + mime + ';base64,' + PR.b64(bytes);
    const key = 'm' + PR.hash(url);
    pc.media[key] = url;
    pc.mediaByPath.set(path, key);
    pc.mediaBytes.set(key, bytes);
    return key;
  }

  // huella de lo que se ve de las diapositivas (textos, posiciones, animaciones y notas): si coincide
  // con la que se guardó junto a la copia de la presentación, nadie la ha cambiado fuera de aquí
  function fingerprint(slides) {
    let h1 = 0x811c9dc5, h2 = 5381, n = 0;
    const add = (s) => { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = (Math.imul(h2, 33) + c) >>> 0; } n += s.length; };
    const RE = /<a:t>([^<]*)<\/a:t>|<a:t\/>|<a:off x="(-?\d+)" y="(-?\d+)"|<a:ext cx="(-?\d+)" cy="(-?\d+)"|presetID="(\d+)"|<a:(?:srgbClr|schemeClr) val="([^"]*)"|<a:prstGeom prst="([^"]*)"/g;
    for (const sl of slides) {
      const x = String(sl.xml || '').replace(/<a:fld\b[\s\S]*?<\/a:fld>/g, '');
      for (const m of x.matchAll(RE)) add(m[1] != null ? 't' + unesc(m[1]) + '|' : m[2] != null ? 'o' + m[2] + ',' + m[3] + '|' : m[4] != null ? 'e' + m[4] + ',' + m[5] + '|' : m[6] != null ? 'p' + m[6] + '|' : m[7] != null ? 'c' + m[7].toUpperCase() + '|' : m[8] != null ? 'g' + m[8] + '|' : 't|');
      add('#');
      const nt = String(sl.notes || '').replace(/<a:fld\b[\s\S]*?<\/a:fld>/g, '');
      for (const m of nt.matchAll(/<a:t>([^<]*)<\/a:t>/g)) add('n' + unesc(m[1]) + '|');
      add('$');
    }
    return h1.toString(36) + h2.toString(36) + n.toString(36) + '-' + slides.length;
  }

  // ---------------------------------------------------------------- colores
  const CLR_TAGS = ['a:srgbClr', 'a:schemeClr', 'a:sysClr', 'a:prstClr', 'a:scrgbClr', 'a:hslClr'];
  const SCHEME_IN = { accent1: 'acc1', accent2: 'acc2', accent3: 'acc3', accent4: 'acc4', accent5: 'acc5', accent6: 'acc6', hlink: 'hlink', folHlink: 'folHlink', dk1: 'dk1', lt1: 'lt1', dk2: 'dk2', lt2: 'lt2', tx1: 'tx1', bg1: 'bg1', tx2: 'tx2', bg2: 'bg2' };
  const MAP_LIGHT = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }, MAP_DARK = { tx1: 'lt1', bg1: 'dk1', tx2: 'lt2', bg2: 'dk2' };
  const PRST_CLR = { darkGray: '#a9a9a9', dkGray: '#a9a9a9', ltGray: '#d3d3d3', lightGray: '#d3d3d3', darkBlue: '#00008b', dkBlue: '#00008b', darkRed: '#8b0000', dkRed: '#8b0000', darkGreen: '#006400', dkGreen: '#006400', gold: '#ffd700', violet: '#ee82ee', indigo: '#4b0082', coral: '#ff7f50', tomato: '#ff6347', crimson: '#dc143c', skyBlue: '#87ceeb', lightBlue: '#add8e6', ltBlue: '#add8e6' };
  const clrNode = (n) => (n && n.c ? n.c.find((x) => CLR_TAGS.includes(x.n)) || null : null);
  const toByte = (v) => Math.round(PR.clamp(v, 0, 1) * 255);
  const srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  function applyMods(hex, mods) {
    for (const m of mods) {
      const v = m.v;
      let [h, s, l] = PR.hsl(hex);
      const [r, g, b] = PR.rgbOf(hex);
      switch (m.k) {
        case 'lumMod': hex = PR.fromHsl(h, s, PR.clamp(l * v, 0, 1)); break;
        case 'lumOff': hex = PR.fromHsl(h, s, PR.clamp(l + v, 0, 1)); break;
        case 'satMod': hex = PR.fromHsl(h, PR.clamp(s * v, 0, 1), l); break;
        case 'satOff': hex = PR.fromHsl(h, PR.clamp(s + v, 0, 1), l); break;
        case 'hueMod': hex = PR.fromHsl(h * v, s, l); break;
        case 'hueOff': hex = PR.fromHsl(h + v, s, l); break;
        case 'tint': hex = PR.rgbHex(r + (255 - r) * (1 - v), g + (255 - g) * (1 - v), b + (255 - b) * (1 - v)); break;
        case 'shade': hex = PR.rgbHex(r * v, g * v, b * v); break;
        case 'comp': hex = PR.fromHsl(h + 180, s, l); break;
        case 'inv': hex = PR.rgbHex(255 - r, 255 - g, 255 - b); break;
        case 'gray': { const y = 0.299 * r + 0.587 * g + 0.114 * b; hex = PR.rgbHex(y, y, y); break; }
        default: break;
      }
    }
    return hex;
  }
  // ajuste que el modelo sabe expresar como «ref±n» (n % más claro u oscuro)
  function simplePct(mods) {
    const k = mods.map((m) => m.k).join(',');
    const v = (name) => mods.find((m) => m.k === name).v;
    if (k === 'lumMod,lumOff' && v('lumOff') > 0 && Math.abs(v('lumMod') + v('lumOff') - 1) < 0.02) return Math.round(v('lumOff') * 100);
    if (k === 'lumMod' && v('lumMod') <= 1) return -Math.round((1 - v('lumMod')) * 100);
    if (k === 'tint') return Math.round((1 - v('tint')) * 100);
    if (k === 'shade') return -Math.round((1 - v('shade')) * 100);
    return null;
  }
  // referencia del tema según la correspondencia de colores (clrMap) de la parte que se lee
  function mapScheme(v, pc) {
    const m = SCHEME_IN[v];
    if (!m) return 'tx1';
    if (!/^(tx|bg)[12]$/.test(m)) return m;
    const target = (pc.clrMap && pc.clrMap[m]) || MAP_LIGHT[m];
    return target === (pc.dark ? MAP_DARK : MAP_LIGHT)[m] ? m : target;
  }
  // color de un nodo de color (o de un nodo que contiene uno) -> {c: referencia o #rrggbb, a: opacidad}
  function readColor(n, pc) {
    const cn = n && CLR_TAGS.includes(n.n) ? n : clrNode(n);
    if (!cn) return null;
    const v = attr(cn, 'val');
    let ref = null, hex = null;
    switch (cn.n) {
      case 'a:srgbClr': hex = PR.hex(v) || '#000000'; break;
      case 'a:sysClr': hex = PR.hex(attr(cn, 'lastClr')) || (/^(window|btnFace|menu|3dLight|highlightText)$/.test(v) ? '#ffffff' : '#000000'); break;
      case 'a:prstClr': hex = PR.hex(v) || PRST_CLR[v] || '#000000'; break;
      case 'a:scrgbClr': hex = PR.rgbHex(toByte(srgb(num(attr(cn, 'r'), 0) / 100000)), toByte(srgb(num(attr(cn, 'g'), 0) / 100000)), toByte(srgb(num(attr(cn, 'b'), 0) / 100000))); break;
      case 'a:hslClr': hex = PR.fromHsl(num(attr(cn, 'hue'), 0) / 60000, num(attr(cn, 'sat'), 0) / 100000, num(attr(cn, 'lum'), 0) / 100000); break;
      default:
        if (v === 'phClr') { const p = pc.phClr; if (p && TH.isRef(p)) ref = p; else hex = (p && PR.hex(p)) || '#000000'; }
        else ref = mapScheme(v, pc);
    }
    let a = null;
    const mods = [];
    for (const m of els(cn)) {
      const k = m.n.slice(m.n.indexOf(':') + 1), raw = num(attr(m, 'val'), 0);
      if (k === 'alpha') a = raw / 100000;
      else if (k === 'alphaMod') a = (a == null ? 1 : a) * raw / 100000;
      else if (k === 'alphaOff') a = (a == null ? 1 : a) + raw / 100000;
      else if (k === 'gamma' || k === 'invGamma') continue;
      else mods.push({ k, v: k === 'hueOff' ? raw / 60000 : raw / 100000 });
    }
    if (mods.length) {
      const p = ref && !/[+-]/.test(ref) ? simplePct(mods) : null;
      if (p != null) ref = p ? ref + (p > 0 ? '+' : '') + p : ref;
      else { hex = applyMods(ref ? TH.color(ref, pc.lit || pc.theme) : hex, mods); ref = null; }
    }
    // presentaciones con varios patrones: los colores de los demás temas se fijan como literales
    if (ref && pc.lit) { hex = TH.color(ref, pc.lit); ref = null; }
    const out = { c: ref || hex };
    if (a != null && a < 0.999) out.a = PR.round(PR.clamp(a, 0, 1), 3);
    return out;
  }
  async function withPh(pc, col, fn) {
    const old = pc.phClr;
    pc.phClr = col ? col.c : null;
    try { return await fn(); } finally { pc.phClr = old; }
  }

  // ---------------------------------------------------------------- tema
  const CLR_KEYS = { dk1: 'dk1', lt1: 'lt1', dk2: 'dk2', lt2: 'lt2', accent1: 'acc1', accent2: 'acc2', accent3: 'acc3', accent4: 'acc4', accent5: 'acc5', accent6: 'acc6', hlink: 'hlink', folHlink: 'folHlink' };
  function parseTheme(doc) {
    const th = doc && (X.find(doc, 'a:theme') || X.root(doc));
    if (!th) return null;
    const cs = X.find(th, 'a:clrScheme'), fs = X.find(th, 'a:fontScheme'), fm = X.find(th, 'a:fmtScheme');
    const colors = {};
    for (const n of els(cs)) {
      const k = CLR_KEYS[n.n.slice(2)];
      const c = k && clrNode(n);
      if (!c) continue;
      colors[k] = c.n === 'a:sysClr' ? PR.hex(attr(c, 'lastClr')) || (attr(c, 'val') === 'window' ? '#ffffff' : '#000000') : PR.hex(attr(c, 'val')) || '#000000';
    }
    const face = (n) => { const l = kid(n, 'a:latin'); const t = l && attr(l, 'typeface'); return t || null; };
    return {
      name: attr(th, 'name') || attr(cs, 'name') || 'Tema',
      colors, fonts: { mj: face(kid(fs, 'a:majorFont')), mn: face(kid(fs, 'a:minorFont')) },
      fmt: { fill: els(kid(fm, 'a:fillStyleLst')), ln: kids(kid(fm, 'a:lnStyleLst'), 'a:ln'), fx: kids(kid(fm, 'a:effectStyleLst'), 'a:effectStyle'), bg: els(kid(fm, 'a:bgFillStyleLst')) },
    };
  }
  async function readTheme(src) {
    const buf = src && typeof src.arrayBuffer === 'function' ? await src.arrayBuffer() : src;
    const z = PR.zip.unzip(buf);
    let path = null;
    const mr = await rels(z, 'ppt/slideMasters/slideMaster1.xml');
    const r = relOfType(mr, 'theme');
    if (r && z.has(r.target)) path = r.target;
    if (!path) path = z.names().filter((n) => /(^|\/)theme\/theme\d*\.xml$/i.test(n)).sort()[0];
    if (!path) return null;
    const t = parseTheme(X.parse(await z.text(path)));
    if (!t) return null;
    const fonts = {};
    if (t.fonts.mj) fonts.mj = t.fonts.mj;
    if (t.fonts.mn) fonts.mn = t.fonts.mn;
    return { name: t.name, colors: Object.keys(t.colors).length ? t.colors : null, fonts: Object.keys(fonts).length ? fonts : null };
  }

  // ---------------------------------------------------------------- rellenos, contornos y efectos
  const FILL_TAGS = ['a:noFill', 'a:solidFill', 'a:gradFill', 'a:blipFill', 'a:pattFill', 'a:grpFill'];
  const fillNodeOf = (n) => (n && n.c ? n.c.find((x) => FILL_TAGS.includes(x.n)) || null : null);
  async function readFill(n, pc) { const f = fillNodeOf(n); return f ? readFillNode(f, pc) : undefined; }
  async function blipMedia(blip, pc) {
    // si hay versión SVG (Office 2016+), se usa en lugar del PNG de reserva
    const sv = X.find(blip, 'asvg:svgBlip');
    const id = (sv && attr(sv, 'r:embed')) || attr(blip, 'r:embed') || attr(blip, 'r:link');
    const r = id && pc.rels.get(id);
    if (!r || r.ext) return null;
    return mediaOf(pc, r.target);
  }
  async function readFillNode(f, pc) {
    switch (f.n) {
      case 'a:noFill': return { t: 'none' };
      case 'a:solidFill': { const c = readColor(f, pc); if (!c) return { t: 'none' }; const o = { t: 'solid', c: c.c }; if (c.a != null) o.a = c.a; return o; }
      case 'a:gradFill': {
        const stops = kids(kid(f, 'a:gsLst'), 'a:gs').map((g) => {
          const c = readColor(g, pc) || { c: '#ffffff' };
          const s = { p: PR.round(num(attr(g, 'pos'), 0) / 100000, 3), c: c.c };
          if (c.a != null) s.a = c.a;
          return s;
        }).sort((a, b) => a.p - b.p);
        if (!stops.length) return { t: 'none' };
        const out = { t: 'grad', stops };
        const path = kid(f, 'a:path');
        if (path) {
          out.kind = 'radial';
          const r = kid(path, 'a:fillToRect');
          if (r) { out.cx = PR.round((num(attr(r, 'l'), 0) + 100000 - num(attr(r, 'r'), 0)) / 2000, 1); out.cy = PR.round((num(attr(r, 't'), 0) + 100000 - num(attr(r, 'b'), 0)) / 2000, 1); }
        } else { const lin = kid(f, 'a:lin'); out.ang = lin ? PR.round(num(attr(lin, 'ang'), 0) / 60000, 2) : 90; }
        return out;
      }
      case 'a:blipFill': {
        const blip = kid(f, 'a:blip');
        const key = blip ? await blipMedia(blip, pc) : null;
        if (!key) return { t: 'solid', c: '#d9d9d9' };
        const out = { t: 'img', src: key };
        const am = kid(blip, 'a:alphaModFix');
        if (am) out.a = PR.round(num(attr(am, 'amt'), 100000) / 100000, 3);
        const tile = kid(f, 'a:tile');
        if (tile) {
          const sz = imgSize(pc.mediaBytes.get(key));
          out.tile = true;
          out.tw = PR.round((sz ? sz.w * 0.75 : 96) * num(attr(tile, 'sx'), 100000) / 100000, 2) || 96;
          out.th = PR.round((sz ? sz.h * 0.75 : 96) * num(attr(tile, 'sy'), 100000) / 100000, 2) || 96;
        } else out.fit = 'stretch';
        return out;
      }
      case 'a:pattFill': {
        const fg = readColor(kid(f, 'a:fgClr'), pc), bg = readColor(kid(f, 'a:bgClr'), pc);
        return { t: 'pat', pat: PATT_IN(attr(f, 'prst')), fg: fg ? fg.c : 'tx1', bg: bg ? bg.c : 'bg1' };
      }
      case 'a:grpFill': return pc.grpFill ? PR.clone(pc.grpFill) : { t: 'none' };
      default: return undefined;
    }
  }
  // contorno: undefined = no se indica (se hereda), null = sin contorno, objeto = propiedades indicadas
  function readLine(ln, pc) {
    if (!ln) return undefined;
    const f = fillNodeOf(ln);
    const out = {};
    if (f) {
      if (f.n === 'a:noFill') return null;
      let c = null;
      if (f.n === 'a:solidFill') c = readColor(f, pc);
      else if (f.n === 'a:gradFill') { const g = kid(kid(f, 'a:gsLst'), 'a:gs'); c = g && readColor(g, pc); }
      else if (f.n === 'a:pattFill') c = readColor(kid(f, 'a:fgClr'), pc);
      if (c) { out.c = c.c; if (c.a != null) out.a = c.a; }
    }
    if (attr(ln, 'w') != null) out.w = pt(attr(ln, 'w'));
    if (attr(ln, 'cap') && CAP_IN[attr(ln, 'cap')]) out.cap = CAP_IN[attr(ln, 'cap')];
    const pd = kid(ln, 'a:prstDash');
    if (pd) { const d = DASH_IN[attr(pd, 'val')]; if (d) out.dash = d; else out.dash = null; }
    else if (kid(ln, 'a:custDash')) out.dash = 'dash';
    if (kid(ln, 'a:round')) out.join = 'round'; else if (kid(ln, 'a:bevel')) out.join = 'bevel'; else if (kid(ln, 'a:miter')) out.join = 'miter';
    const end = (tag) => { const e = kid(ln, tag); const t = e && attr(e, 'type'); return t && t !== 'none' ? { t, w: attr(e, 'w') || 'med', l: attr(e, 'len') || 'med' } : undefined; };
    const he = end('a:headEnd'), te = end('a:tailEnd');
    if (he) out.head = he;
    if (te) out.tail = te;
    return out;
  }
  function readFxList(lst, pc) {
    if (!lst) return null;
    const fx = {};
    const sh = kid(lst, 'a:outerShdw');
    if (sh) { const c = readColor(sh, pc) || { c: '#000000' }; fx.shadow = { c: c.c, a: c.a != null ? c.a : 1, blur: pt(attr(sh, 'blurRad')), dist: pt(attr(sh, 'dist')), ang: PR.round(num(attr(sh, 'dir'), 0) / 60000, 1) }; }
    const gl = kid(lst, 'a:glow');
    if (gl) { const c = readColor(gl, pc) || { c: 'acc1' }; fx.glow = { c: c.c, a: c.a != null ? c.a : 1, r: pt(attr(gl, 'rad')) || 8 }; }
    const se = kid(lst, 'a:softEdge');
    if (se) fx.soft = pt(attr(se, 'rad'));
    const rf = kid(lst, 'a:reflection');
    if (rf) fx.refl = { size: PR.round(num(attr(rf, 'endPos'), 50000) / 1000, 1), a: PR.round(num(attr(rf, 'stA'), 50000) / 100000, 2), dist: pt(attr(rf, 'dist')) };
    return Object.keys(fx).length ? fx : null;
  }
  // efectos de una forma: los suyos o los del estilo del tema (effectRef), más el 3D
  function readFxAll(spPr, style, pc) {
    let fx = null;
    const own = spPr && kid(spPr, 'a:effectLst');
    if (own) fx = readFxList(own, pc);
    else if (style) {
      const ref = kid(style, 'a:effectRef'), idx = ref ? num(attr(ref, 'idx'), 0) : 0;
      const es = idx > 0 && pc.fmt.fx[idx - 1];
      if (es && kid(es, 'a:effectLst')) { const old = pc.phClr; const c = readColor(ref, pc); pc.phClr = c ? c.c : null; fx = readFxList(kid(es, 'a:effectLst'), pc); pc.phClr = old; }
    }
    const sp3d = spPr && kid(spPr, 'a:sp3d');
    if (sp3d && kid(sp3d, 'a:bevelT')) { fx = fx || {}; fx.bevel = true; }
    const rot = spPr && X.find(kid(spPr, 'a:scene3d'), 'a:rot');
    if (rot) {
      const ang = (k) => { let v = num(attr(rot, k), 0) / 60000; if (v > 180) v -= 360; return PR.round(v, 1); };
      const r3 = { x: -ang('lat'), y: ang('lon') };
      if (ang('rev')) r3.z = ang('rev');
      if (r3.x || r3.y || r3.z) { fx = fx || {}; fx.rot3d = r3; }
    }
    return fx;
  }

  // ---------------------------------------------------------------- geometría
  const gdVal = (gd) => { const m = /val\s+(-?\d+)/.exec(attr(gd, 'fmla') || ''); return m ? +m[1] : 0; };
  function readAdj(prstGeom, shape) {
    const gds = kids(kid(prstGeom, 'a:avLst'), 'a:gd');
    if (!gds.length) return null;
    const def = PR.shapes ? PR.shapes.adj(shape) : [];
    const out = def.slice();
    const names = ADJ_NAMES[shape];
    for (const g of gds) {
      const nm = attr(g, 'name') || '';
      let i;
      if (names) { i = names.findIndex((x) => (Array.isArray(x) ? x[0] : x) === nm); if (i < 0) continue; }
      else { const m = /^adj(\d*)$/.exec(nm); if (!m) continue; i = m[1] ? +m[1] - 1 : 0; }
      if (i >= 0 && i < Math.max(out.length, 8)) out[i] = PR.round(gdVal(g) / 1000, 3);
    }
    return out.length ? out : null;
  }
  // trazados de una geometría libre -> subtrazados [{pts: [[fx, fy]…], closed, fill}]
  function custPaths(cg, extW, extH) {
    const out = [];
    for (const p of kids(kid(cg, 'a:pathLst'), 'a:path')) {
      const W = num(attr(p, 'w'), 0) || extW || 1, H = num(attr(p, 'h'), 0) || extH || 1;
      const fill = attr(p, 'fill') !== 'none';
      let cur = null, x = 0, y = 0;
      const P = (n) => [num(attr(n, 'x'), 0), num(attr(n, 'y'), 0)];
      const push = (px, py) => { cur.pts.push([PR.round(px / W, 4), PR.round(py / H, 4)]); x = px; y = py; };
      const start = (px, py) => { cur = { pts: [], closed: false, fill }; out.push(cur); push(px, py); };
      for (const c of els(p)) {
        const pts = kids(c, 'a:pt').map(P);
        if (c.n === 'a:moveTo' && pts[0]) start(pts[0][0], pts[0][1]);
        else if (c.n === 'a:lnTo' && pts[0]) { if (!cur) start(x, y); push(pts[0][0], pts[0][1]); }
        else if (c.n === 'a:cubicBezTo' && pts.length === 3) {
          if (!cur) start(x, y);
          const [p1, p2, p3] = pts, x0 = x, y0 = y;
          for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; push(u * u * u * x0 + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * y0 + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]); }
        } else if (c.n === 'a:quadBezTo' && pts.length === 2) {
          if (!cur) start(x, y);
          const [p1, p2] = pts, x0 = x, y0 = y;
          for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t; push(u * u * x0 + 2 * u * t * p1[0] + t * t * p2[0], u * u * y0 + 2 * u * t * p1[1] + t * t * p2[1]); }
        } else if (c.n === 'a:arcTo') {
          if (!cur) start(x, y);
          const wR = num(attr(c, 'wR'), 0), hR = num(attr(c, 'hR'), 0);
          const st = (num(attr(c, 'stAng'), 0) / 60000) * Math.PI / 180, sw = (num(attr(c, 'swAng'), 0) / 60000) * Math.PI / 180;
          // ángulos «visuales» de DrawingML -> paramétricos de la elipse
          const par = (a) => Math.atan2(wR * Math.sin(a), hR * Math.cos(a));
          const t0 = par(st), cx = x - wR * Math.cos(t0), cy = y - hR * Math.sin(t0);
          const steps = Math.max(2, Math.ceil(Math.abs(sw) / (Math.PI / 18)));
          for (let k = 1; k <= steps; k++) { const t = par(st + (sw * k) / steps); push(cx + wR * Math.cos(t), cy + hR * Math.sin(t)); }
        } else if (c.n === 'a:close' && cur) cur.closed = true;
      }
    }
    return out.filter((s) => s.pts.length > 1);
  }

  // ---------------------------------------------------------------- texto
  const RUN_DEF = { sz: 18, c: 'tx1', f: '+mn', b: false, i: false };
  const FONT_IN = (t) => (/^\+mj/.test(t) ? '+mj' : /^\+mn/.test(t) ? '+mn' : t);
  // viñetas de las fuentes de símbolos (Wingdings, Symbol) en Unicode
  const WING = { '§': '■', 'ü': '✓', 'Ø': '➢', 'v': '❖', 'q': '❑', 'n': '■', 'l': '●', 'Ÿ': '•', 'o': '○', 'p': '□', 'u': '◆', 'w': '◆', 'à': '➔', 'è': '➔', 'ð': '➢', 'Ö': '➢', 'ä': '➤', 'Ü': '☼', 'J': '☺', 'ª': '★', '«': '★', '·': '•', '-': '–', 'Þ': '➔', 'F': '☞', 'û': '✗', 'ý': '☒', 'þ': '☑' };
  const SYMBOL_FONT = /wingdings|webdings|symbol|monotype sorts|zapf/i;
  function rStyle(n, pc) {
    const s = {};
    if (!n) return s;
    const a = (k) => attr(n, k);
    if (a('sz') != null) s.sz = num(a('sz'), 1800) / 100;
    if (a('b') != null) s.b = truthy(a('b'));
    if (a('i') != null) s.i = truthy(a('i'));
    if (a('u') != null) s.u = a('u') === 'none' ? false : UNDER_IN[a('u')] || true;
    if (a('strike') != null) s.s = a('strike') === 'dblStrike' ? 'dbl' : a('strike') === 'sngStrike';
    if (a('baseline') != null) s.bl = PR.round(num(a('baseline'), 0) / 1000, 1);
    if (a('cap') != null) s.cap = a('cap') === 'none' ? false : a('cap');
    if (a('spc') != null) s.sp = num(a('spc'), 0) / 100;
    for (const c of els(n)) {
      switch (c.n) {
        case 'a:solidFill': { const x = readColor(c, pc); if (x) { s.c = x.c; s.gf = null; } break; }
        case 'a:noFill': s.c = 'none'; break;
        case 'a:gradFill': {
          const st = kids(kid(c, 'a:gsLst'), 'a:gs').map((g) => readColor(g, pc)).filter(Boolean);
          if (st.length) { const lin = kid(c, 'a:lin'); s.gf = { a: st[0].c, b: st[st.length - 1].c, ang: lin ? PR.round(num(attr(lin, 'ang'), 0) / 60000, 1) : 90 }; s.c = st[0].c; }
          break;
        }
        case 'a:ln': { const fl = kid(c, 'a:solidFill'), x = fl && readColor(fl, pc); s.ol = x && !kid(c, 'a:noFill') ? { c: x.c, w: PR.round(Math.max(0.25, pt(attr(c, 'w') || 9525)), 2) } : null; break; }
        case 'a:highlight': { const x = readColor(c, pc); if (x) s.hl = x.c; break; }
        case 'a:latin': { const t = attr(c, 'typeface'); if (t) s.f = FONT_IN(t); break; }
        case 'a:effectLst': {
          const sh = kid(c, 'a:outerShdw');
          s.fx = kid(c, 'a:glow') ? 'glow' : sh ? (num(attr(sh, 'blurRad'), 1) === 0 ? 'shadowHard' : 'shadow') : kid(c, 'a:reflection') ? 'reflect' : null;
          break;
        }
        case 'a:hlinkClick': s.linkN = c; break;
        default: break;
      }
    }
    return s;
  }
  const spcOf = (n) => { const p = kid(n, 'a:spcPct'), q = kid(n, 'a:spcPts'); return p ? { pct: num(attr(p, 'val'), 100000) / 100000 } : q ? { pts: num(attr(q, 'val'), 0) / 100 } : null; };
  function pStyle(n, pc) {
    const s = {};
    const a = (k) => attr(n, k);
    if (a('algn') && ALIGN_IN[a('algn')]) s.al = ALIGN_IN[a('algn')];
    if (a('marL') != null) s.mar = pt(a('marL'));
    if (a('indent') != null) s.hang = -pt(a('indent'));
    for (const c of els(n)) {
      switch (c.n) {
        case 'a:lnSpc': s.ls = spcOf(c); break;
        case 'a:spcBef': s.sb = spcOf(c); break;
        case 'a:spcAft': s.sa = spcOf(c); break;
        case 'a:buNone': s.bu = { t: 'none' }; break;
        case 'a:buChar': s.bu = { t: 'char', ch: attr(c, 'char') || '•' }; break;
        case 'a:buAutoNum': s.bu = { t: 'num', s: attr(c, 'type') || 'arabicPeriod' }; if (attr(c, 'startAt') != null && num(attr(c, 'startAt'), 1) !== 1) s.bu.start = num(attr(c, 'startAt'), 1); break;
        case 'a:buBlip': s.bu = { t: 'char', ch: '•' }; break;
        case 'a:buClr': { const x = readColor(c, pc); s.buC = x ? x.c : null; break; }
        case 'a:buClrTx': s.buC = null; break;
        case 'a:buSzPct': s.buSz = PR.round(num(attr(c, 'val'), 100000) / 1000, 1); break;
        case 'a:buSzTx': case 'a:buSzPts': s.buSz = null; break;
        case 'a:buFont': s.buF = attr(c, 'typeface'); break;
        case 'a:buFontTx': s.buF = null; break;
        case 'a:defRPr': s.def = rStyle(c, pc); break;
        default: break;
      }
    }
    return s;
  }
  function mergeP(a, b) { const o = Object.assign({}, a, b); if (a.def || b.def) o.def = Object.assign({}, a.def, b.def); return o; }
  // estilo efectivo de un párrafo: capas de estilos de lista (de menor a mayor prioridad) + su pPr
  function paraStyle(layers, lvl, pPr, pc) {
    let ps = {};
    for (const ly of layers) {
      if (ly.font) {
        const idx = attr(ly.font, 'idx'), c = readColor(ly.font, pc), d = {};
        if (idx === 'major') d.f = '+mj'; else if (idx === 'minor') d.f = '+mn';
        if (c) d.c = c.c;
        ps = mergeP(ps, { def: d });
      } else {
        const lv = kid(ly.lst, 'a:lvl' + (lvl + 1) + 'pPr');
        if (lv) ps = mergeP(ps, pStyle(lv, pc));
      }
    }
    if (pPr) ps = mergeP(ps, pStyle(pPr, pc));
    return ps;
  }
  function runModel(rs, base) {
    const r = {};
    if (rs.sz != null && Math.abs(rs.sz - base.sz) > 0.01) r.sz = rs.sz;
    if (rs.f && rs.f !== base.f) r.f = rs.f;
    if (rs.c && rs.c !== base.c) r.c = rs.c;
    if (rs.b != null && rs.b !== !!base.b) r.b = rs.b;
    if (rs.i != null && rs.i !== !!base.i) r.i = rs.i;
    for (const k of ['u', 's', 'bl', 'cap', 'sp', 'gf', 'ol', 'hl', 'fx']) if (rs[k]) r[k] = rs[k];
    return r;
  }
  const normBu = (b) => {
    if (!b || b.t === 'none') return 'none';
    const o = { t: b.t };
    if (b.t === 'char') o.ch = b.ch || '•'; else { o.s = b.s || 'arabicPeriod'; if (b.start && b.start !== 1) o.start = b.start; }
    if (b.c) o.c = b.c;
    if (b.sz && Math.abs(b.sz - 100) > 0.5) o.sz = b.sz;
    return JSON.stringify(o);
  };
  function paraModel(ps, base, lvl, sz) {
    const p = {};
    if (lvl) p.lvl = lvl;
    const al = ps.al || 'l';
    if (al !== base.al) p.al = al;
    const mar = ps.mar != null ? ps.mar : 0, hang = ps.hang != null ? ps.hang : 0;
    if (Math.abs(mar - (base.mar || 0)) > 0.5) p.mar = PR.round(mar, 1);
    if (Math.abs(hang - (base.hang || 0)) > 0.5) p.hang = PR.round(hang, 1);
    const lh = !ps.ls ? 1 : ps.ls.pct != null ? ps.ls.pct : ps.ls.pts / (sz * 1.2);
    if (Math.abs(lh - (base.lh || 1)) > 0.01) p.lh = PR.round(lh, 2);
    const sp = (v) => (!v ? 0 : v.pts != null ? v.pts : v.pct * sz);
    const sb = sp(ps.sb), sa = sp(ps.sa);
    if (Math.abs(sb - (base.sb || 0)) > 0.5) p.sb = PR.round(sb, 1);
    if (Math.abs(sa - (base.sa || 0)) > 0.5) p.sa = PR.round(sa, 1);
    let bu = ps.bu ? Object.assign({}, ps.bu) : { t: 'none' };
    if (bu.t === 'char') {
      if (ps.buF && SYMBOL_FONT.test(ps.buF)) { let ch = bu.ch; if (ch.charCodeAt(0) >= 0xf000) ch = String.fromCharCode(ch.charCodeAt(0) - 0xf000); bu.ch = WING[ch] || '•'; }
      else if (ps.buF && !/^\+/.test(ps.buF) && !/arial|calibri|aptos|segoe|helvetica|verdana|tahoma|times|georgia|cambria/i.test(ps.buF)) bu.f = ps.buF;
    }
    if (bu.t !== 'none') { if (ps.buC) bu.c = ps.buC; if (ps.buSz && Math.abs(ps.buSz - 100) > 0.5) bu.sz = ps.buSz; }
    if (normBu(bu) !== normBu(base.bu)) p.bu = bu.t === 'none' ? { t: 'none' } : bu;
    return p;
  }
  function readParas(tb, el, pc, layers, cell) {
    const paras = [];
    for (const p of kids(tb, 'a:p')) {
      const pPr = kid(p, 'a:pPr');
      const lvl = Math.min(8, num(attr(pPr, 'lvl'), 0));
      const ps = paraStyle(layers, lvl, pPr, pc);
      const base = TH.styleFor(pc.theme, el, lvl);
      if (cell) { if (cell.c) base.c = cell.c; if (cell.b) base.b = true; }
      const runs = [];
      let firstSz = null;
      const add = (n, text) => {
        const own = rStyle(kid(n, 'a:rPr') || (n.n === 'a:endParaRPr' ? n : null), pc);
        const rs = Object.assign({}, cell ? {} : RUN_DEF, ps.def || {}, own);
        if (firstSz == null) firstSz = rs.sz || base.sz;
        const run = runModel(rs, base);
        run.t = text;
        if (n.n === 'a:fld') { const ty = attr(n, 'type') || ''; if (/^slidenum/i.test(ty)) run.fld = 'num'; else if (/^datetime/i.test(ty)) run.fld = 'date'; }
        if (own.linkN) { const lk = readLink(own.linkN, pc); if (lk) { run.link = lk; if (!('c' in own)) delete run.c; } }
        runs.push(run);
      };
      for (const r of els(p)) {
        if (r.n === 'a:r' || r.n === 'a:fld') add(r, X.text(kid(r, 'a:t')));
        else if (r.n === 'a:br') add(r, '\n');
      }
      if (!runs.length) add(kid(p, 'a:endParaRPr') || { n: 'a:endParaRPr', a: {}, c: [] }, '');
      const para = Object.assign(paraModel(ps, base, lvl, firstSz || base.sz), { runs });
      paras.push(T.norm(para));
    }
    return paras.length ? paras : T.empty();
  }
  function applyBodyPr(tx, bp) {
    const a = (k) => attr(bp, k);
    if (a('anchor')) tx.va = { t: 't', ctr: 'm', b: 'b', just: 'm', dist: 'm' }[a('anchor')] || 't';
    ['lIns', 'tIns', 'rIns', 'bIns'].forEach((k, i) => { if (a(k) != null) tx.ins[i] = pt(a(k)); });
    if (a('wrap')) tx.wrap = a('wrap') !== 'none';
    const v = a('vert');
    if (v) { if (v === 'horz') delete tx.vert; else tx.vert = v === 'vert270' ? 'vert270' : /^wordArtVert/.test(v) ? 'stack' : 'vert'; }
    if (a('numCol') != null) { const nc = num(a('numCol'), 1); if (nc > 1) { tx.cols = nc; tx.colGap = pt(a('spcCol')); } else { delete tx.cols; delete tx.colGap; } }
    const na = kid(bp, 'a:normAutofit');
    if (na) { tx.fit = 'shrink'; const fsc = num(attr(na, 'fontScale'), 100000); if (fsc < 100000) tx.fs = PR.round(fsc / 100000, 3); else delete tx.fs; }
    else if (kid(bp, 'a:spAutoFit')) { tx.fit = 'resize'; delete tx.fs; }
    else if (kid(bp, 'a:noAutofit')) { tx.fit = 'none'; delete tx.fs; }
  }
  const bodyPrOf = (sp) => kid(kid(sp, 'p:txBody'), 'a:bodyPr');
  const lstOf = (sp) => kid(kid(sp, 'p:txBody'), 'a:lstStyle');
  function readTx(tb, el, pc, info) {
    const tx = { paras: null, va: 't', ins: [7.2, 3.6, 7.2, 3.6], fit: 'none', wrap: true };
    for (const bp of [info.mph && bodyPrOf(info.mph.sp), info.lph && bodyPrOf(info.lph.sp), tb && kid(tb, 'a:bodyPr')]) if (bp) applyBodyPr(tx, bp);
    const layers = [];
    if (info.ph) {
      const t = info.ph.type, ms = pc.txStyles || {};
      const st = /^(title|ctrTitle)$/.test(t) ? ms.title : /^(dt|ftr|sldNum|hdr)$/.test(t) ? ms.other : ms.body;
      if (st) layers.push({ lst: st });
      if (info.mph && lstOf(info.mph.sp)) layers.push({ lst: lstOf(info.mph.sp) });
      if (info.lph && lstOf(info.lph.sp)) layers.push({ lst: lstOf(info.lph.sp) });
    } else if (pc.defStyle) layers.push({ lst: pc.defStyle });
    const fr = info.style && kid(info.style, 'a:fontRef');
    if (fr) layers.push({ font: fr });
    if (tb && kid(tb, 'a:lstStyle')) layers.push({ lst: kid(tb, 'a:lstStyle') });
    tx.paras = tb ? readParas(tb, el, pc, layers) : T.empty();
    return tx;
  }
  function readLink(hl, pc) {
    const act = attr(hl, 'action') || '';
    const id = attr(hl, 'r:id');
    const r = id ? pc.rels.get(id) : null;
    if (/hlinkshowjump/.test(act)) { const m = /jump=(\w+)/.exec(act); const a = m && JUMP[m[1].toLowerCase()]; return a ? { act: a } : null; }
    if (/hlinksldjump/.test(act)) { const sid = r && pc.slideByPath && pc.slideByPath.get(r.target); return sid ? { slide: sid } : null; }
    if (r && r.ext && r.target) return { url: r.target };
    return null;
  }

  // ---------------------------------------------------------------- elementos
  // contenido de un objeto sin lo que cambia solo (identificadores y ajuste automático del texto)
  const bare = (el) => JSON.stringify(el, (k, v) => (k === 'id' || k === 'o' || k === 'fs' ? undefined : v));
  const NODE_OK = new Set(['p:sp', 'p:pic', 'p:grpSp', 'p:graphicFrame', 'p:cxnSp']);
  const REQ_OK = new Set(['p14', 'a14', 'p15', 'a15', 'p16', 'a16', 'p159', 'p188', 'v', 'o', 'asvg', 'c14', 'wps', 'a1611', 'p1611']);
  const reqOk = (req) => String(req || '').split(/\s+/).filter(Boolean).every((r) => REQ_OK.has(r));
  function pickAlt(n) {
    const ch = kid(n, 'mc:Choice'), fb = kid(n, 'mc:Fallback');
    if (ch && reqOk(attr(ch, 'Requires')) && els(ch).some((e) => NODE_OK.has(e.n))) return els(ch);
    if (fb) return els(fb);
    return [];
  }
  async function readTree(tree, pc, xf, out) {
    out = out || [];
    for (const n of els(tree)) {
      if (n.n === 'mc:AlternateContent') { for (const m of pickAlt(n)) await readNode(m, pc, xf, out, n); continue; }
      await readNode(n, pc, xf, out);
    }
    return out;
  }
  async function readNode(n, pc, xf, out, wrap) {
    if (!NODE_OK.has(n.n)) return;
    let el = null;
    const key = pc.track ? pc.track.pre + pc.track.n++ : null;
    try {
      if (n.n === 'p:sp') el = await readSp(n, pc, xf);
      else if (n.n === 'p:cxnSp') el = await readSp(n, pc, xf);
      else if (n.n === 'p:pic') el = await readPic(n, pc, xf);
      else if (n.n === 'p:grpSp') el = await readGrp(n, pc, xf);
      else el = await readFrame(n, pc, xf);
    } catch (e) { pc.warn('No se pudo leer un objeto (' + n.n + '): ' + (e && e.message)); return; }
    if (Array.isArray(el)) out.push(...el);
    else if (el) {
      // cada objeto recuerda de qué parte del archivo salió: al guardar solo se reescribe lo que cambió
      if (key) { el.o = key; pc.track.units.set(key, { key, node: n, wrap: wrap || null, xf, src: pc.track, json: bare(el), type: el.type }); }
      out.push(el);
    }
  }
  function readBox(xfrm, xf) {
    const off = kid(xfrm, 'a:off'), ext = kid(xfrm, 'a:ext');
    const b = {
      x: PR.round((num(attr(off, 'x'), 0) - xf.ox) * xf.sx / EMU, 2), y: PR.round((num(attr(off, 'y'), 0) - xf.oy) * xf.sy / EMU, 2),
      w: PR.round(num(attr(ext, 'cx'), 0) * xf.sx / EMU, 2), h: PR.round(num(attr(ext, 'cy'), 0) * xf.sy / EMU, 2), rot: 0,
    };
    const rot = num(attr(xfrm, 'rot'), 0) / 60000;
    if (rot) b.rot = PR.round(((rot % 360) + 360) % 360, 2);
    if (truthy(attr(xfrm, 'flipH'))) b.flipH = true;
    if (truthy(attr(xfrm, 'flipV'))) b.flipV = true;
    return b;
  }
  function childXf(xfrm, xf) {
    const ext = kid(xfrm, 'a:ext'), cho = kid(xfrm, 'a:chOff'), che = kid(xfrm, 'a:chExt');
    const cx = num(attr(ext, 'cx'), 0), cy = num(attr(ext, 'cy'), 0), ccx = num(attr(che, 'cx'), 0), ccy = num(attr(che, 'cy'), 0);
    return { ox: num(attr(cho, 'x'), 0), oy: num(attr(cho, 'y'), 0), sx: xf.sx * (ccx ? cx / ccx : 1), sy: xf.sy * (ccy ? cy / ccy : 1) };
  }
  const nvOf = (n) => els(n).find((c) => /^p:nv/.test(c.n)) || null;
  function baseEl(n, type, pc, box) {
    const cnv = kid(nvOf(n), 'p:cNvPr');
    const el = { id: PR.uid('e'), type, name: attr(cnv, 'name') || '', x: box.x, y: box.y, w: box.w, h: box.h, rot: box.rot || 0 };
    if (box.flipH) el.flipH = true;
    if (box.flipV) el.flipV = true;
    if (attr(cnv, 'descr')) el.alt = attr(cnv, 'descr');
    if (truthy(attr(cnv, 'hidden'))) el.hidden = true;
    const hl = kid(cnv, 'a:hlinkClick'), lk = hl && readLink(hl, pc);
    if (lk) el.link = lk;
    const sid = attr(cnv, 'id');
    if (sid != null && pc.spMap) pc.spMap.set(sid, el.id);
    return el;
  }
  const PH_T = (t) => (t === 'title' || t === 'ctrTitle' || t === 'subTitle' || t === 'pic' ? t : 'body');
  const phKey = (ph) => ph.type + '|' + ph.idx;
  function phOf(n) {
    const nvPr = kid(nvOf(n), 'p:nvPr'), p = kid(nvPr, 'p:ph');
    return p ? { type: attr(p, 'type') || 'obj', idx: attr(p, 'idx') || '' } : null;
  }
  // marcador equivalente en el diseño o el patrón
  function findPh(list, ph, master) {
    if (!list || !list.length) return null;
    const t = ph.type;
    if (master) {
      const want = t === 'title' || t === 'ctrTitle' ? 'title' : /^(dt|ftr|sldNum|hdr)$/.test(t) ? t : 'body';
      return list.find((p) => p.type === want) || null;
    }
    if (t === 'title' || t === 'ctrTitle') return list.find((p) => p.type === t) || list.find((p) => p.type === 'title' || p.type === 'ctrTitle') || null;
    if (/^(subTitle|dt|ftr|sldNum|hdr)$/.test(t)) return list.find((p) => p.type === t) || (t === 'subTitle' ? list.find((p) => p.idx === ph.idx && ph.idx) : null) || null;
    return (ph.idx && list.find((p) => p.idx === ph.idx)) || list.find((p) => p.type === t) || null;
  }
  const firstOf = (list, fn) => { for (const x of list) { const r = x && fn(x); if (r) return r; } return null; };
  async function shapeFill(chain, style, pc) {
    for (const s of chain) { const f = await readFill(kid(s, 'p:spPr'), pc); if (f !== undefined) return f; }
    const ref = style && kid(style, 'a:fillRef');
    if (ref) {
      const idx = num(attr(ref, 'idx'), 0);
      const node = idx >= 1001 ? pc.fmt.bg[idx - 1001] : idx > 0 ? pc.fmt.fill[idx - 1] : null;
      if (node) return withPh(pc, readColor(ref, pc), () => readFillNode(node, pc));
    }
    return undefined;
  }
  async function shapeLine(chain, style, pc) {
    let base = null;
    const ref = style && kid(style, 'a:lnRef');
    if (ref) { const idx = num(attr(ref, 'idx'), 0); const node = idx > 0 && pc.fmt.ln[idx - 1]; if (node) base = await withPh(pc, readColor(ref, pc), async () => readLine(node, pc)) || null; }
    let own;
    for (const s of chain) { own = readLine(kid(kid(s, 'p:spPr'), 'a:ln'), pc); if (own !== undefined) break; }
    if (own === null) return null;
    if (own === undefined) return base && base.c ? base : null;
    const out = Object.assign({}, base || {}, own);
    if (!out.c) return null;
    if (out.dash === null) delete out.dash;
    return out;
  }
  async function readSp(n, pc, xf) {
    const ph = phOf(n);
    if (ph && pc.footerPh && /^(dt|ftr|sldNum|hdr)$/.test(ph.type)) { pc.footerPh(ph.type, n); return null; }
    if (ph && pc.skipPh) return null;
    const lph = ph ? findPh(pc.layoutPhs, ph) : null, mph = ph ? findPh(pc.masterPhs, ph, true) : null;
    const chain = [n, lph && lph.sp, mph && mph.sp].filter(Boolean);
    const xfrm = firstOf(chain, (s) => kid(kid(s, 'p:spPr'), 'a:xfrm'));
    if (!xfrm) return null;
    const box = readBox(xfrm, xf);
    const style = firstOf(chain, (s) => kid(s, 'p:style'));
    const geom = firstOf(chain, (s) => { const p = kid(s, 'p:spPr'); return kid(p, 'a:prstGeom') || kid(p, 'a:custGeom'); });
    const spPr = kid(n, 'p:spPr');
    // líneas y conectores
    if (n.n === 'p:cxnSp' || (geom && geom.n === 'a:prstGeom' && LINE_PRST.test(attr(geom, 'prst')))) {
      const el = baseEl(n, 'line', pc, box);
      const prst = geom ? attr(geom, 'prst') : 'line';
      el.shape = /^bent/.test(prst) ? 'elbow' : /^curved/.test(prst) ? 'curve' : 'line';
      if (prst === 'lineInv') { if (el.flipV) delete el.flipV; else el.flipV = true; }
      if (el.shape === 'elbow') { const gd = kid(kid(geom, 'a:avLst'), 'a:gd'); if (gd) el.adj = [PR.round(gdVal(gd) / 1000, 2)]; }
      el.line = (await shapeLine(chain, style, pc)) || { c: 'none', w: 1 };
      const fx = readFxAll(spPr, style, pc);
      if (fx) el.fx = fx;
      return el;
    }
    const el = baseEl(n, 'shape', pc, box);
    if (truthy(attr(kid(nvOf(n), 'p:cNvSpPr'), 'txBox'))) el.txb = true;
    // geometría
    if (geom && geom.n === 'a:custGeom') {
      const ext = kid(xfrm, 'a:ext');
      const subs = custPaths(geom, num(attr(ext, 'cx'), 0), num(attr(ext, 'cy'), 0));
      if (subs.length && subs.every((s) => !s.closed) && subs.length > 1) {
        // varios trazos abiertos: tinta
        const line = (await shapeLine(chain, style, pc)) || { c: 'tx1', w: 1 };
        const ink = baseEl(n, 'ink', pc, box);
        ink.iw = el.w || 1; ink.ih = el.h || 1;
        ink.strokes = subs.map((s) => ({ pts: s.pts.map(([x, y]) => [PR.round(x * ink.iw, 2), PR.round(y * ink.ih, 2)]), c: line.c, w: line.w || 1 }));
        return ink;
      }
      el.shape = 'custom';
      if (subs.length > 1) el.paths = subs.map((s) => s.pts);
      else if (subs.length === 1) { el.pts = subs[0].pts; el.closed = subs[0].closed; }
      else { el.shape = 'rect'; }
    } else {
      const prst = geom ? attr(geom, 'prst') : 'rect';
      if (PR.shapes && !PR.shapes.has(prst)) el.shape = SHAPE_FALLBACK[prst] || 'rect';
      else { el.shape = prst || 'rect'; const adj = geom && readAdj(geom, el.shape); if (adj) el.adj = adj; }
    }
    // relleno, contorno y efectos (los marcadores heredan los del diseño y el patrón)
    const fill = await shapeFill(chain, style, pc);
    el.fill = fill || { t: 'none' };
    el.line = await shapeLine(chain, style, pc);
    const fx = readFxAll(firstOf(chain, (s) => kid(kid(s, 'p:spPr'), 'a:effectLst') && kid(s, 'p:spPr')) || spPr, style, pc);
    if (fx) el.fx = fx;
    // marcador de posición
    if (ph) {
      const plan = pc.phPlan && pc.phPlan.get(phKey(ph));
      el.ph = plan ? PR.clone(plan) : { t: PH_T(ph.type), i: 10 + (pc.extraPh = (pc.extraPh || 0) + 1) };
    }
    const tb = kid(n, 'p:txBody');
    if (el.ph && el.ph.t === 'pic') {
      if (tb && X.findAll(tb, 'a:t').some((t) => X.text(t).trim())) { el.ph.t = 'body'; el.tx = readTx(tb, el, pc, { ph, lph, mph, style }); }
      return el;
    }
    el.tx = readTx(tb, el, pc, { ph, lph, mph, style });
    if (!tb && !ph) el.tx.va = 'm';
    return el;
  }
  const embedUrl = (u) => { const m = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(u || ''); if (m) return 'https://www.youtube.com/embed/' + m[1]; const v = /vimeo\.com\/(\d+)/.exec(u || ''); return v ? 'https://player.vimeo.com/video/' + v[1] : u; };
  async function readPic(n, pc, xf, frameBox) {
    const nvPr = kid(nvOf(n), 'p:nvPr');
    const spPr = kid(n, 'p:spPr');
    const ph = phOf(n);
    let xfrm = kid(spPr, 'a:xfrm');
    if (!xfrm && ph) { const lph = findPh(pc.layoutPhs, ph), mph = findPh(pc.masterPhs, ph, true); xfrm = firstOf([lph && lph.sp, mph && mph.sp], (s) => kid(kid(s, 'p:spPr'), 'a:xfrm')); }
    const box = frameBox || (xfrm ? readBox(xfrm, xf) : null);
    if (!box) return null;
    const bf = kid(n, 'p:blipFill'), blip = kid(bf, 'a:blip');
    const key = blip ? await blipMedia(blip, pc) : null;
    // vídeo y audio
    const vf = kid(nvPr, 'a:videoFile') || kid(nvPr, 'a:quickTimeFile'), af = kid(nvPr, 'a:audioFile') || kid(nvPr, 'a:wavAudioFile');
    const p14 = X.find(nvPr, 'p14:media');
    if (vf || af || p14) {
      const mf = vf || af;
      const lr = mf && pc.rels.get(attr(mf, 'r:link') || attr(mf, 'r:embed'));
      const er = p14 && pc.rels.get(attr(p14, 'r:embed'));
      const isAudio = !!af && !vf;
      const el = baseEl(n, isAudio ? 'audio' : 'video', pc, box);
      if (er && !er.ext) el.src = await mediaOf(pc, er.target);
      else if (lr && !lr.ext) el.src = await mediaOf(pc, lr.target);
      else if (lr && lr.ext) { if (isAudio) el.src = lr.target; else el.embed = embedUrl(lr.target); }
      if (key && !isAudio) el.poster = key;
      if (el.src || el.embed) return el;
    }
    const el = baseEl(n, 'image', pc, box);
    el.src = key || '';
    el.lockAR = true;
    el.crop = null;
    const sr = kid(bf, 'a:srcRect');
    if (sr) {
      const c = { l: num(attr(sr, 'l'), 0) / 100000, t: num(attr(sr, 't'), 0) / 100000, r: num(attr(sr, 'r'), 0) / 100000, b: num(attr(sr, 'b'), 0) / 100000 };
      if (c.l || c.t || c.r || c.b) el.crop = { l: PR.round(c.l, 4), t: PR.round(c.t, 4), r: PR.round(c.r, 4), b: PR.round(c.b, 4) };
    }
    if (blip) {
      const ia = {};
      const lum = kid(blip, 'a:lum');
      if (lum) { const b = num(attr(lum, 'bright'), 0) / 1000, c = num(attr(lum, 'contrast'), 0) / 1000; if (b === 70 && c === -70) ia.wash = true; else { if (b) ia.br = b; if (c) ia.ct = c; } }
      if (kid(blip, 'a:grayscl')) ia.gray = true;
      if (kid(blip, 'a:biLevel')) ia.bw = true;
      const am = kid(blip, 'a:alphaModFix');
      if (am) el.alpha = PR.round(num(attr(am, 'amt'), 100000) / 100000, 2);
      const duo = kid(blip, 'a:duotone');
      if (duo) { const cs = els(duo).filter((c) => CLR_TAGS.includes(c.n)); const c = cs.length && readColor(cs[cs.length - 1], pc); if (c) ia.tint = c.c; }
      const sat = X.find(blip, 'a14:saturation');
      if (sat) ia.sat = PR.round(num(attr(sat, 'sat'), 100000) / 1000, 0);
      const tmp = X.find(blip, 'a14:colorTemperature');
      if (tmp) { const t = PR.clamp(Math.round((num(attr(tmp, 'colorTemp'), 6500) - 6500) / 50), -100, 100); if (t) ia.temp = t; }
      if (X.find(blip, 'a14:artisticBlur')) ia.blur = 3;
      if (Object.keys(ia).length) el.ia = ia;
    }
    const geom = kid(spPr, 'a:prstGeom');
    if (geom && attr(geom, 'prst') && attr(geom, 'prst') !== 'rect') {
      const prst = attr(geom, 'prst');
      el.shape = PR.shapes && PR.shapes.has(prst) ? prst : SHAPE_FALLBACK[prst] || 'rect';
      const adj = el.shape === prst && readAdj(geom, prst);
      if (adj) el.adj = adj;
    }
    const style = kid(n, 'p:style');
    const ln = await shapeLine([n], style, pc);
    if (ln) el.line = ln;
    const fx = readFxAll(spPr, style, pc);
    if (fx) el.fx = fx;
    return el;
  }
  async function readGrp(n, pc, xf) {
    const gp = kid(n, 'p:grpSpPr'), xfrm = kid(gp, 'a:xfrm');
    if (!xfrm) return readTree(n, pc, xf);
    const box = readBox(xfrm, xf);
    const el = baseEl(n, 'group', pc, box);
    delete el.flipH; delete el.flipV;
    const gfill = await readFill(gp, pc);
    const sub = Object.create(pc);
    if (gfill) sub.grpFill = gfill;
    el.els = await readTree(n, sub, childXf(xfrm, xf));
    return el.els.length ? el : null;
  }
  async function readFrame(n, pc, xf) {
    const xfrm = kid(n, 'p:xfrm');
    if (!xfrm) return null;
    const box = readBox(xfrm, xf);
    const gd = X.find(n, 'a:graphicData'), uri = attr(gd, 'uri') || '';
    if (/table$/.test(uri)) { const tbl = X.find(gd, 'a:tbl'); return tbl ? readTable(n, tbl, pc, box) : null; }
    if (/chart$/.test(uri)) { const ch = X.find(gd, 'c:chart'), r = ch && pc.rels.get(attr(ch, 'r:id')); if (r) return readChartEl(n, pc, box, r.target); }
    if (/diagram$/.test(uri)) return readDiagram(n, gd, pc, box, xf);
    const pic = X.find(gd, 'p:pic');
    if (pic) { const el = await readPic(pic, pc, xf, box); if (el) { const cnv = kid(nvOf(n), 'p:cNvPr'); if (attr(cnv, 'name')) el.name = attr(cnv, 'name'); if (attr(cnv, 'id') != null && pc.spMap) pc.spMap.set(attr(cnv, 'id'), el.id); } return el; }
    return null;
  }
  // tablas
  function tableStyleOf(sid, pc) {
    const name = (pc.tblStyles && pc.tblStyles.get(sid)) || '';
    let id = null, c = null;
    if (name) {
      const acc = /Accent\s*(\d)|Énfasis\s*(\d)/i.exec(name);
      c = acc ? 'acc' + (acc[1] || acc[2]) : 'tx1';
      if (/No Style, No Grid|Sin estilo, sin cuadr/i.test(name)) id = 'none';
      else if (/Table Grid|Cuadrícula de tabla|No Style, Table Grid/i.test(name)) id = 'grid';
      else if (/Light Style 1|Estilo claro 1/i.test(name)) id = 'light1';
      else if (/Light Style [23]|Estilo claro [23]/i.test(name)) id = 'light2';
      else if (/Medium Style [14]|Estilo medio [14]|Themed Style|Estilo temático/i.test(name)) id = 'medium4';
      else if (/Dark Style|Estilo oscuro/i.test(name)) id = 'dark1';
      else id = 'medium2';
    } else if (TBL_GUID[sid]) [id, c] = TBL_GUID[sid];
    return { id: id || (sid ? 'medium2' : 'none'), c: c || 'acc1' };
  }
  async function readTable(n, tbl, pc, box) {
    const el = baseEl(n, 'table', pc, box);
    const tp = kid(tbl, 'a:tblPr');
    const st = tableStyleOf(X.text(kid(tp, 'a:tableStyleId')).trim(), pc);
    st.hdr = truthy(attr(tp, 'firstRow'));
    st.band = truthy(attr(tp, 'bandRow'));
    if (truthy(attr(tp, 'lastRow'))) st.tot = true;
    if (truthy(attr(tp, 'firstCol'))) st.first = true;
    if (truthy(attr(tp, 'lastCol'))) st.last = true;
    if (truthy(attr(tp, 'bandCol'))) st.bandCol = true;
    // tabla con un estilo de PowerPoint: el texto conserva los colores del estilo
    if (st.id !== 'none') st.classic = true;
    const cols = kids(kid(tbl, 'a:tblGrid'), 'a:gridCol').map((g) => pt(attr(g, 'w')));
    const trs = kids(tbl, 'a:tr'), nr = trs.length, nc = cols.length;
    if (!nr || !nc) return null;
    el.tbl = { cols, rows: [], st };
    for (let r = 0; r < nr; r++) {
      const tcs = kids(trs[r], 'a:tc');
      const row = { h: Math.max(1, pt(attr(trs[r], 'h'))), cells: [] };
      for (let c = 0; c < nc; c++) {
        const tc = tcs[c];
        const cell = { tx: { paras: T.empty() } };
        if (tc) {
          if (truthy(attr(tc, 'hMerge')) || truthy(attr(tc, 'vMerge'))) cell.merged = true;
          const gs = num(attr(tc, 'gridSpan'), 1), rs = num(attr(tc, 'rowSpan'), 1);
          if (gs > 1 || rs > 1) cell.span = [rs, gs];
          const s = TH.tableCell(st, r, c, nr, nc, pc.theme);
          const tb = kid(tc, 'a:txBody');
          cell.tx = { paras: tb ? readParas(tb, el, pc, [], { c: s.c, b: s.b }) : T.empty() };
          const pr = kid(tc, 'a:tcPr');
          if (pr) {
            const an = attr(pr, 'anchor');
            if (an) cell.tx.va = an === 'ctr' ? 'm' : an === 'b' ? 'b' : 't';
            if (['marL', 'marT', 'marR', 'marB'].some((k) => attr(pr, k) != null)) cell.tx.ins = [pt(num(attr(pr, 'marL'), 91440)), pt(num(attr(pr, 'marT'), 45720)), pt(num(attr(pr, 'marR'), 91440)), pt(num(attr(pr, 'marB'), 45720))];
            const f = await readFill(pr, pc);
            if (f !== undefined) cell.fill = f.t === 'none' ? null : f;
            const bd = {};
            for (const [k, tag] of [['l', 'a:lnL'], ['r', 'a:lnR'], ['t', 'a:lnT'], ['b', 'a:lnB']]) {
              const ln = kid(pr, tag);
              if (!ln) continue;
              const L = readLine(ln, pc);
              if (L === null) bd[k] = null;
              else if (L && (L.c || L.w != null)) { const b = { c: L.c || 'tx1', w: L.w != null ? L.w : 1 }; if (L.dash) b.dash = true; bd[k] = b.w ? b : null; }
            }
            if (Object.keys(bd).length) cell.bd = bd;
          }
        }
        row.cells.push(cell);
      }
      el.tbl.rows.push(row);
    }
    el.w = PR.round(cols.reduce((a, b) => a + b, 0), 2);
    el.h = PR.round(el.tbl.rows.reduce((a, r) => a + r.h, 0), 2);
    return el;
  }
  // gráficos
  const CH_KIND = { barChart: 'col', bar3DChart: 'col', lineChart: 'line', line3DChart: 'line', stockChart: 'line', areaChart: 'area', area3DChart: 'area', pieChart: 'pie', pie3DChart: 'pie', ofPieChart: 'pie', doughnutChart: 'doughnut', scatterChart: 'scatter', bubbleChart: 'scatter', radarChart: 'radar' };
  const cval = (n, name) => attr(kid(n, name), 'val');
  function ptsOf(n) {
    const cache = n && (X.find(n, 'c:numCache') || X.find(n, 'c:strCache') || X.find(n, 'c:numLit') || X.find(n, 'c:strLit') || X.find(n, 'c:lvl'));
    if (!cache) return [];
    const count = num(cval(cache, 'c:ptCount'), 0);
    const out = [];
    for (const p of kids(cache, 'c:pt')) out[num(attr(p, 'idx'), out.length)] = X.text(kid(p, 'c:v'));
    for (let i = 0; i < Math.max(count, out.length); i++) if (out[i] == null) out[i] = '';
    return out;
  }
  const txtOf = (n) => (n ? X.findAll(n, 'a:t').map(X.text).join('') || X.findAll(n, 'c:v').map(X.text).join(' ') : '');
  function serColor(sp, line, pc) {
    if (!sp) return null;
    const f = line ? kid(kid(sp, 'a:ln'), 'a:solidFill') : kid(sp, 'a:solidFill') || kid(kid(sp, 'a:ln'), 'a:solidFill');
    const c = f && readColor(f, pc);
    return c ? c.c : null;
  }
  function parseChart(doc, pc) {
    const cs = X.root(doc), ch = kid(cs, 'c:chart'), pa = kid(ch, 'c:plotArea');
    if (!pa) return null;
    const groups = els(pa).filter((x) => CH_KIND[x.n.slice(2)]);
    if (!groups.length) return null;
    const g = groups[0];
    let kind = CH_KIND[g.n.slice(2)];
    if (kind === 'col' && cval(g, 'c:barDir') === 'bar') kind = 'bar';
    const d = { kind, cats: [], series: [] };
    if (/^(col|bar|line|area)$/.test(kind)) { const gr = cval(g, 'c:grouping'); d.stack = gr === 'stacked' ? 'stack' : gr === 'percentStacked' ? 'pct' : 'none'; }
    let noMarkers = false;
    for (const gg of groups) {
      for (const s of kids(gg, 'c:ser')) {
        const ser = { n: txtOf(kid(s, 'c:tx')) || 'Serie ' + (d.series.length + 1), v: ptsOf(kid(s, 'c:val') || kid(s, 'c:yVal')).map((v) => (v === '' ? 0 : +v || 0)) };
        const cat = kid(s, 'c:cat') || kid(s, 'c:xVal');
        if (cat) {
          const cats = ptsOf(cat);
          if (!d.cats.length) d.cats = cats;
          if (kind === 'scatter') ser.xs = cats.map((x) => +x || 0);
        }
        const c = serColor(kid(s, 'c:spPr'), kind === 'line' || kind === 'radar' || kind === 'scatter', pc);
        if (c && kind !== 'pie' && kind !== 'doughnut') ser.c = c;
        if (kind === 'pie' || kind === 'doughnut') {
          for (const dp of kids(s, 'c:dPt')) { const pc2 = serColor(kid(dp, 'c:spPr'), false, pc); if (pc2) { d.pointColors = d.pointColors || []; d.pointColors[num(cval(dp, 'c:idx'), 0)] = pc2; } }
          if (d.pointColors) for (let i = 0; i < d.pointColors.length; i++) if (!d.pointColors[i]) d.pointColors[i] = null;
        }
        if (cval(s, 'c:smooth') === '1') d.smooth = true;
        const mk = kid(s, 'c:marker');
        if (mk && cval(mk, 'c:symbol') === 'none') noMarkers = true;
        d.series.push(ser);
      }
    }
    if (!d.series.length) return null;
    if (kind === 'scatter' && !d.cats.length) d.cats = d.series[0].v.map((_, i) => String(i + 1));
    if (kind === 'line') d.markers = !noMarkers && cval(g, 'c:marker') !== '0';
    if (kind === 'scatter') d.markers = true;
    if (kind === 'doughnut') { const hs = cval(g, 'c:holeSize'); if (hs != null) d.hole = PR.clamp(num(hs, 50) / 100, 0.1, 0.9); }
    if (kind === 'radar' && cval(g, 'c:radarStyle') === 'filled') d.filled = true;
    if (kind === 'col' || kind === 'bar') { const gw = num(cval(g, 'c:gapWidth'), 150); d.gap = PR.round(gw / (100 + gw), 2); }
    const tt = kid(ch, 'c:title');
    d.title = tt ? txtOf(tt) || (d.series.length === 1 ? d.series[0].n : 'Título del gráfico') : '';
    const lg = kid(ch, 'c:legend');
    d.legend = lg ? { r: 'r', l: 'l', t: 't', b: 'b', tr: 'r' }[cval(lg, 'c:legendPos')] || 'r' : 'none';
    const dl = kid(g, 'c:dLbls') || X.find(kid(g, 'c:ser'), 'c:dLbls');
    if (dl && cval(dl, 'c:delete') !== '1') { if (cval(dl, 'c:showVal') === '1') d.labels = true; if (cval(dl, 'c:showPercent') === '1') { d.labels = true; d.labelPct = true; } }
    if (!d.labels && (kind === 'pie' || kind === 'doughnut')) d.labels = false;
    const vax = kids(pa, 'c:valAx'), cax = kid(pa, 'c:catAx') || kid(pa, 'c:dateAx');
    d.grid = vax.some((a) => kid(a, 'c:majorGridlines'));
    const axT = (a) => txtOf(a && kid(a, 'c:title'));
    const ax = kind === 'scatter' ? { x: axT(vax.find((a) => cval(a, 'c:axPos') === 'b') || vax[0]), y: axT(vax.find((a) => cval(a, 'c:axPos') === 'l') || vax[1]) } : { x: axT(cax), y: axT(vax[0]) };
    if (ax.x || ax.y) d.axis = ax;
    return d;
  }
  async function readChartEl(n, pc, box, part) {
    const doc = await xmlOf(pc, part);
    if (!doc) return null;
    const cpc = Object.create(pc);
    cpc.rels = await rels(pc.z, part);
    const chart = parseChart(doc, cpc);
    if (!chart) return null;
    const el = baseEl(n, 'chart', pc, box);
    el.chart = chart;
    const csp = kid(X.root(doc), 'c:spPr');
    if (csp) { const f = await readFill(csp, cpc); if (f && f.t !== 'none') el.fill = f; const l = readLine(kid(csp, 'a:ln'), cpc); if (l && l.c) el.line = l; }
    return el;
  }
  // SmartArt: se lee el dibujo que PowerPoint guarda de él (formas normales)
  function renameNs(n) { if (n.n && n.n.startsWith('dsp:')) n.n = 'p:' + n.n.slice(4); for (const c of n.c || []) renameNs(c); }
  async function readDiagram(n, gd, pc, box, xf) {
    const ids = X.find(gd, 'dgm:relIds');
    let draw = null;
    const dm = ids && pc.rels.get(attr(ids, 'r:dm'));
    if (dm) { const data = await xmlOf(pc, dm.target); const ext = data && X.find(data, 'dsp:dataModelExt'); const r = ext && pc.rels.get(attr(ext, 'relId')); if (r) draw = r.target; }
    if (!draw) { const r = relOfType(pc.rels, 'diagramDrawing'); if (r) draw = r.target; }
    if (!draw) return null;
    const doc = await xmlOf(pc, draw);
    const tree = doc && X.find(doc, 'dsp:spTree');
    if (!tree) return null;
    renameNs(tree);
    const sub = Object.create(pc);
    sub.rels = await rels(pc.z, draw);
    sub.spMap = null; sub.track = null;
    const el = baseEl(n, 'group', pc, box);
    delete el.flipH; delete el.flipV;
    el.els = await readTree(tree, sub, { ox: 0, oy: 0, sx: xf.sx, sy: xf.sy });
    if (!el.els.length) return null;
    if (!el.name) el.name = 'SmartArt';
    return el;
  }

  // ---------------------------------------------------------------- notas, comentarios, transiciones y animaciones
  function paraTexts(tb) {
    return kids(tb, 'a:p').map((p) => els(p).map((r) => (r.n === 'a:br' ? '\n' : r.n === 'a:r' || r.n === 'a:fld' ? X.text(kid(r, 'a:t')) : '')).join(''));
  }
  async function readNotes(pc) {
    const r = relOfType(pc.rels, 'notesSlide');
    const doc = r && await xmlOf(pc, r.target);
    if (!doc) return '';
    for (const sp of X.findAll(doc, 'p:sp')) {
      const ph = phOf(sp);
      if (ph && (ph.type === 'body' || (ph.type === 'obj' && ph.idx === '1'))) return paraTexts(kid(sp, 'p:txBody')).join('\n').replace(/\s+$/, '');
    }
    return '';
  }
  async function readComments(pc) {
    const out = [];
    for (const r of pc.rels.values()) {
      if (r.type !== 'comments' || r.ext) continue;
      const doc = await xmlOf(pc, r.target);
      const rt = doc && X.root(doc);
      if (!rt) continue;
      if (rt.n === 'p:cmLst') {
        const byKey = new Map();
        for (const cm of kids(rt, 'p:cm')) {
          const pos = kid(cm, 'p:pos');
          const c = { id: PR.uid('c'), author: pc.authors.get(attr(cm, 'authorId')) || 'Autor', t: attr(cm, 'dt') || new Date().toISOString(), text: X.text(kid(cm, 'p:text')), replies: [], done: false, x: PR.round(num(attr(pos, 'x'), 0) / 8, 1), y: PR.round(num(attr(pos, 'y'), 0) / 8, 1) };
          const par = X.find(cm, 'p15:parentCm');
          const parent = par && byKey.get(attr(par, 'authorId') + ':' + attr(par, 'idx'));
          if (parent) parent.replies.push({ id: PR.uid('r'), author: c.author, t: c.t, text: c.text });
          else { out.push(c); byKey.set(attr(cm, 'authorId') + ':' + attr(cm, 'idx'), c); }
        }
      } else if (/cmLst$/.test(rt.n)) {
        for (const cm of els(rt).filter((x) => /:cm$/.test(x.n))) {
          const pos = els(cm).find((x) => /:pos$/.test(x.n));
          const px = num(attr(pos, 'x'), 0), py = num(attr(pos, 'y'), 0);
          const k = Math.max(px, py) > 60000 ? 1 / EMU : 1 / 8;
          const body = els(cm).find((x) => /:txBody$/.test(x.n));
          const c = { id: PR.uid('c'), author: pc.authors.get(attr(cm, 'authorId')) || 'Autor', t: attr(cm, 'created') || new Date().toISOString(), text: paraTexts(body).join('\n'), replies: [], done: attr(cm, 'status') === 'resolved', x: PR.round(px * k, 1), y: PR.round(py * k, 1) };
          const rl = els(cm).find((x) => /:replyLst$/.test(x.n));
          for (const rp of els(rl)) {
            const rb = els(rp).find((x) => /:txBody$/.test(x.n));
            c.replies.push({ id: PR.uid('r'), author: pc.authors.get(attr(rp, 'authorId')) || 'Autor', t: attr(rp, 'created') || c.t, text: paraTexts(rb).join('\n') });
          }
          out.push(c);
        }
      }
    }
    return out;
  }
  const TRANS_IN = { fade: 'fade', push: 'push', wipe: 'wipe', split: 'split', cover: 'cover', pull: 'uncover', reveal: 'reveal', circle: 'shape', diamond: 'shape', plus: 'shape', zoom: 'zoom', dissolve: 'dissolve', wheel: 'clock', wheelReverse: 'clock', wedge: 'clock', ripple: 'ripple', flip: 'flip', prism: 'cube', gallery: 'gallery', curtains: 'curtains', vortex: 'vortex', morph: 'morph', randomBar: 'wipe', blinds: 'wipe', strips: 'cover', checker: 'dissolve', comb: 'push', newsflash: 'zoom', cut: 'fade', conveyor: 'push', doors: 'split', window: 'split', ferris: 'cube', pan: 'push', switch: 'flip', flythrough: 'zoom', glitter: 'dissolve', honeycomb: 'dissolve', shred: 'dissolve', flash: 'fade', warp: 'zoom' };
  function readTransition(sld) {
    let tr = null;
    for (const n of els(sld)) {
      if (n.n === 'p:transition') tr = n;
      else if (n.n === 'mc:AlternateContent') {
        const ch = kid(n, 'mc:Choice'), fb = kid(n, 'mc:Fallback');
        if (ch && kid(ch, 'p:transition') && reqOk(attr(ch, 'Requires'))) tr = kid(ch, 'p:transition');
        else if (fb && kid(fb, 'p:transition')) tr = kid(fb, 'p:transition');
      }
    }
    if (!tr) return null;
    const out = { trans: null, advance: null };
    const eff = els(tr).find((x) => !/extLst|sndAc/.test(x.n));
    if (eff) {
      const nm = eff.n.slice(eff.n.indexOf(':') + 1);
      let fx = TRANS_IN[nm] || 'fade';
      if (nm === 'prstTrans') { const p = attr(eff, 'prst') || ''; fx = /curtain/i.test(p) ? 'curtains' : /fall|drape/i.test(p) ? 'fall' : /wind|prestige|fracture|crush|peel|airplane|origami/i.test(p) ? 'fall' : 'fade'; }
      const durA = attr(tr, 'p14:dur') || attr(tr, 'dur');
      const dur = durA != null ? num(durA, 700) / 1000 : { slow: 1, med: 0.75, fast: 0.5 }[attr(tr, 'spd') || 'fast'] || 0.7;
      out.trans = { fx, dur: PR.round(Math.max(0.01, dur), 2) };
      const dir = attr(eff, 'dir'), orient = attr(eff, 'orient');
      const def = defOf('trans', fx);
      if (fx === 'split') out.trans.dir = orient === 'horz' ? 'h' : 'v';
      else if (dir) {
        let d = TDIR_IN[dir] || (dir === 'l' || dir === 'r' ? dir : 'b');
        if (def && def.dirs && !def.dirs.includes(d)) d = def.dirs.includes(d[0]) ? d[0] : def.dirs[0];
        if (!def || def.dirs) out.trans.dir = d;
      }
    }
    const adv = {};
    if (attr(tr, 'advClick') === '0') adv.click = false;
    if (attr(tr, 'advTm') != null) adv.after = PR.round(num(attr(tr, 'advTm'), 0) / 1000, 2);
    if (Object.keys(adv).length) out.advance = adv;
    return out;
  }
  // trayectoria de PowerPoint («M 0 0 L 0.25 0 E», fracciones de la diapositiva) -> puntos en pt
  function motionPts(path, W, H) {
    const tok = String(path || '').match(/[MLCZEmlcze]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
    const out = [];
    let i = 0, cmd = 'M', x = 0, y = 0;
    const nx = () => +tok[i++] * W, ny = () => +tok[i++] * H;
    while (i < tok.length) {
      if (/[A-Za-z]/.test(tok[i])) { cmd = tok[i++].toUpperCase(); if (cmd === 'Z' || cmd === 'E') { if (cmd === 'Z' && out.length) out.push(out[0].slice()); continue; } }
      if (cmd === 'M' || cmd === 'L') { x = nx(); y = ny(); out.push([PR.round(x, 1), PR.round(y, 1)]); if (cmd === 'M') cmd = 'L'; }
      else if (cmd === 'C') {
        const x1 = nx(), y1 = ny(), x2 = nx(), y2 = ny(), x3 = nx(), y3 = ny(), x0 = x, y0 = y;
        for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([PR.round(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, 1), PR.round(u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3, 1)]); }
        x = x3; y = y3;
      } else i++;
    }
    return out;
  }
  function readTiming(sld, pc) {
    const anims = [];
    const tnLst = X.find(kid(sld, 'p:timing'), 'p:tnLst');
    if (!tnLst) return anims;
    for (const seq of X.findAll(tnLst, 'p:seq')) {
      const ct = kid(seq, 'p:cTn'), nt = attr(ct, 'nodeType');
      let trig = null;
      if (nt === 'interactiveSeq') { const sp = X.find(kid(ct, 'p:stCondLst'), 'p:spTgt'); trig = sp && pc.spMap.get(attr(sp, 'spid')); if (!trig) continue; }
      else if (nt !== 'mainSeq') continue;
      const effects = X.findAll(kid(ct, 'p:childTnLst'), 'p:cTn').filter((e) => attr(e, 'presetClass'));
      for (const e of effects) {
        const cls = attr(e, 'presetClass');
        const kind = cls === 'entr' ? 'in' : cls === 'exit' ? 'out' : cls === 'emph' ? 'em' : cls === 'path' ? 'path' : null;
        if (!kind) continue;
        const body = kid(e, 'p:childTnLst');
        const tgt = X.find(body, 'p:spTgt');
        const elId = tgt && pc.spMap.get(attr(tgt, 'spid'));
        if (!elId) continue;
        const id = num(attr(e, 'presetID'), 0), sub = num(attr(e, 'presetSubtype'), 0);
        const ntp = attr(e, 'nodeType');
        const a = { id: PR.uid('a'), el: elId, kind, fx: 'fade', start: ntp === 'withEffect' ? 'with' : ntp === 'afterEffect' ? 'after' : 'click', delay: 0, dur: 0.5 };
        const cond = X.find(kid(e, 'p:stCondLst'), 'p:cond');
        const dl = cond && attr(cond, 'delay');
        if (dl && dl !== 'indefinite') a.delay = PR.round(num(dl, 0) / 1000, 2);
        let dur = 0;
        for (const c of X.findAll(body, 'p:cTn')) { const v = num(attr(c, 'dur'), NaN); if (isFinite(v)) dur = Math.max(dur, v + num(attr(X.find(kid(c, 'p:stCondLst'), 'p:cond'), 'delay'), 0)); }
        a.dur = PR.round(Math.max(kind === 'in' && id === 1 ? 0 : 0.01, dur / 1000), 2);
        if (kind === 'in') { a.fx = ENTR_IN[id] || 'fade'; if (id === 47) a.dir = 't'; }
        else if (kind === 'out') { a.fx = EXIT_IN[id] || 'fade'; if (id === 47) a.dir = 'b'; }
        else if (kind === 'em') a.fx = EMPH_IN[id] || 'pulse';
        else {
          const mo = X.find(body, 'p:animMotion');
          a.fx = 'custom';
          a.pts = motionPts(attr(mo, 'path'), pc.W, pc.H);
          if (a.pts.length < 2) continue;
        }
        const def = defOf(kind, a.fx);
        if (def && def.dirs && !a.dir) {
          if (a.fx === 'split') a.dir = sub === 26 || sub === 42 ? 'h' : 'v';
          else { const d = SUB_IN[sub]; a.dir = d && def.dirs.includes(d) ? d : def.dirs[0]; }
        }
        if (kind === 'em') {
          const rot = X.find(body, 'p:animRot'), sc = X.find(body, 'p:animScale');
          if (a.fx === 'spin' && rot) a.amt = PR.round(num(attr(rot, 'by'), 21600000) / 60000, 0);
          if (a.fx === 'growShrink' && sc) { const by = kid(sc, 'p:by'); if (by) a.amt = PR.round(num(attr(by, 'x'), 150000) / 1000, 0); }
          if (a.fx === 'transparency') { const sv = X.findAll(body, 'p:strVal').map((v) => parseFloat(attr(v, 'val'))).find((v) => isFinite(v) && v < 1); if (sv != null) a.amt = Math.round(sv * 100); }
        }
        const rc = attr(e, 'repeatCount');
        if (rc === 'indefinite') a.rep = 'loop'; else if (rc && num(rc, 1000) > 1000) a.rep = PR.round(num(rc, 1000) / 1000, 1);
        if (truthy(attr(e, 'autoRev'))) a.auto = true;
        if (trig) a.trig = trig;
        // animación por párrafos: se agrupan las de párrafos seguidos del mismo objeto
        const tx = tgt && kid(tgt, 'p:txEl');
        if (tx) {
          const prev = anims[anims.length - 1];
          if (prev && prev.el === elId && prev.byPara && prev.kind === kind && prev.fx === a.fx && prev.trig === a.trig) { prev.paras++; continue; }
          a.byPara = true;
          a.paras = 1;
        }
        anims.push(a);
      }
    }
    return anims;
  }

  // ---------------------------------------------------------------- patrones y diseños
  const clrMapOf = (n) => { if (!n) return null; const o = {}; for (const k of ['bg1', 'tx1', 'bg2', 'tx2']) if (attr(n, k)) o[k] = attr(n, k); return Object.keys(o).length ? o : null; };
  const phList = (tree) => els(tree).filter((n) => n.n === 'p:sp' || n.n === 'p:pic').map((sp) => { const ph = phOf(sp); return ph ? { type: ph.type, idx: ph.idx, sp } : null; }).filter(Boolean);
  async function masterInfo(ctx, path) {
    const key = 'M:' + path;
    if (ctx.cache.has(key)) return ctx.cache.get(key);
    const doc = await xmlOf(ctx, path);
    const sm = doc && X.find(doc, 'p:sldMaster');
    const mr = await rels(ctx.z, path);
    const tr = relOfType(mr, 'theme');
    const theme = parseTheme(tr ? await xmlOf(ctx, tr.target) : null) || { name: 'Tema', colors: {}, fonts: {}, fmt: { fill: [], ln: [], fx: [], bg: [] } };
    const tree = X.find(kid(sm, 'p:cSld'), 'p:spTree');
    const ts = kid(sm, 'p:txStyles');
    const info = {
      path, doc: sm, rels: mr, theme, tree, phs: phList(tree), bg: kid(kid(sm, 'p:cSld'), 'p:bg'),
      clrMap: Object.assign({ bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }, clrMapOf(kid(sm, 'p:clrMap'))),
      txStyles: { title: kid(ts, 'p:titleStyle'), body: kid(ts, 'p:bodyStyle'), other: kid(ts, 'p:otherStyle') },
    };
    ctx.cache.set(key, info);
    return info;
  }
  async function layoutInfo(ctx, path) {
    const key = 'L:' + path;
    if (ctx.cache.has(key)) return ctx.cache.get(key);
    const doc = await xmlOf(ctx, path);
    const sl = doc && X.find(doc, 'p:sldLayout');
    const lr = await rels(ctx.z, path);
    const mr = relOfType(lr, 'slideMaster');
    const tree = X.find(kid(sl, 'p:cSld'), 'p:spTree');
    const ov = X.find(kid(sl, 'p:clrMapOvr'), 'a:overrideClrMapping');
    const info = { path, doc: sl, rels: lr, master: mr ? mr.target : null, tree, phs: phList(tree), type: attr(sl, 'type') || 'cust', name: attr(kid(sl, 'p:cSld'), 'name') || '', bg: kid(kid(sl, 'p:cSld'), 'p:bg'), showMasterSp: attr(sl, 'showMasterSp') !== '0', clrMap: clrMapOf(ov) };
    ctx.cache.set(key, info);
    return info;
  }
  function guessLayout(phs) {
    const t = phs.map((p) => p.type);
    const has = (x) => t.includes(x);
    const bodies = t.filter((x) => !/^(title|ctrTitle|subTitle|dt|ftr|sldNum|hdr)$/.test(x)).length;
    if (has('ctrTitle') || (has('subTitle') && bodies === 0)) return 'title';
    if (!has('title')) return bodies ? 'content' : 'blank';
    if (has('pic')) return 'picCaption';
    if (bodies >= 4) return 'compare';
    if (bodies >= 2) return 'two';
    if (bodies === 1) return 'content';
    return 'titleOnly';
  }
  // primero por el nombre (los diseños propios de esta aplicación se llaman igual que en PowerPoint en español)
  function modelLayout(lay) {
    if (!lay) return 'blank';
    const byName = lay.name && TH.LAYOUTS.find((l) => l.n === lay.name);
    if (byName) return byName.id;
    return LAYOUT_IN[lay.type] || guessLayout(lay.phs);
  }
  // reparto de los marcadores de la diapositiva entre los del diseño del modelo (índice y estilo)
  function planPh(tree, layoutId) {
    const L = TH.layout(layoutId);
    const list = X.findAll(tree, 'p:ph').map((p) => ({ type: attr(p, 'type') || 'obj', idx: attr(p, 'idx') || '' })).filter((p) => !/^(dt|ftr|sldNum|hdr|sldImg)$/.test(p.type));
    list.sort((a, b) => (/itle$/.test(b.type) ? 1 : 0) - (/itle$/.test(a.type) ? 1 : 0) || num(a.idx, 0) - num(b.idx, 0));
    const used = new Set(), map = new Map();
    let extra = 0;
    for (const ph of list) {
      const key = phKey(ph);
      if (map.has(key)) continue;
      const mt = PH_T(ph.type);
      const want = mt === 'title' || mt === 'ctrTitle' ? ['ctrTitle', 'title'] : mt === 'subTitle' ? ['subTitle', 'body'] : mt === 'pic' ? ['pic', 'body'] : ['body', 'subTitle'];
      let k = -1;
      for (const w of want) { k = L.ph.findIndex((p, i) => !used.has(i) && p.t === w); if (k >= 0) break; }
      if (k >= 0) {
        used.add(k);
        const d = L.ph[k];
        const t = mt === 'pic' || d.t === 'pic' ? mt : (mt === 'title' || mt === 'ctrTitle') ? d.t : d.t;
        const o = { t, i: d.i };
        if (d.st) o.st = d.st;
        map.set(key, o);
      } else map.set(key, { t: mt, i: 10 + (++extra) });
    }
    return map;
  }
  function modelDark(theme, slide) {
    const L = TH.layout(slide.layout);
    const bg = slide.bg || TH.bgFor(theme, L.kind);
    if (!slide.bg && bg === theme.bg) return !!theme.dark;
    if (bg.t === 'img') return !!theme.dark;
    return PR.luma(TH.fillMainColor(bg, Object.assign({}, theme, { dark: false }))) < 0.45;
  }
  async function readBgNode(bgN, pc) {
    if (!bgN) return null;
    const pr = kid(bgN, 'p:bgPr');
    if (pr) { const f = await readFill(pr, pc); return f && f.t !== 'none' ? f : null; }
    const ref = kid(bgN, 'p:bgRef');
    if (ref) {
      const idx = num(attr(ref, 'idx'), 0), c = readColor(ref, pc);
      const node = idx >= 1001 ? pc.fmt.bg[idx - 1001] : idx > 0 ? pc.fmt.fill[idx - 1] : null;
      if (!node) return c ? { t: 'solid', c: c.c } : null;
      const f = await withPh(pc, c, () => readFillNode(node, pc));
      return f && f.t !== 'none' ? f : null;
    }
    return null;
  }

  // ---------------------------------------------------------------- copia exacta guardada por esta aplicación
  async function readOwn(ctx, prels, slideList) {
    // si otro programa volvió a guardar el archivo, manda lo que hay en él (puede llevar cambios que la huella no ve)
    const app = await ctx.z.text('docProps/app.xml');
    if (app && !/<Application>Presentaciones<\/Application>/.test(app)) return null;
    for (const r of prels.values()) {
      if (r.type !== 'customXml' || r.ext) continue;
      const t = await ctx.z.text(r.target);
      if (!t || t.indexOf('urn:presentaciones:deck') < 0) continue;
      const m = /<pr:deck\b[^>]*\bfp="([^"]*)"[^>]*>([\s\S]*)<\/pr:deck>/.exec(t);
      if (!m) continue;
      const slides = [];
      for (const s of slideList) {
        const sr = await rels(ctx.z, s.r.target);
        const nr = relOfType(sr, 'notesSlide');
        slides.push({ xml: (await ctx.z.text(s.r.target)) || '', notes: nr ? (await ctx.z.text(nr.target)) || '' : '' });
      }
      // el tema también cuenta: si se cambió en PowerPoint, se importa de nuevo
      const th = relOfType(prels, 'theme');
      slides.push({ xml: th ? (await ctx.z.text(th.target)) || '' : '', notes: '' });
      if (fingerprint(slides) !== m[1]) return null;
      let data;
      try { data = JSON.parse(unesc(m[2])); } catch (e) { return null; }
      if (!data || !Array.isArray(data.slides)) return null;
      data.media = Object.assign({}, data.media);
      for (const [key, v] of Object.entries(data.mediaParts || {})) {
        const bytes = await ctx.z.bytes(v[0]);
        if (bytes) data.media[key] = 'data:' + (v[1] || sniff(bytes) || 'application/octet-stream') + ';base64,' + PR.b64(bytes);
      }
      delete data.mediaParts;
      return data;
    }
    return null;
  }

  // ---------------------------------------------------------------- lectura completa
  async function read(buf) {
    const z = PR.zip.unzip(buf);
    const warnings = [];
    const ctx = { z, texts: new Map(), cache: new Map(), media: {}, mediaByPath: new Map(), mediaBytes: new Map(), warnings, warn: (m) => { if (warnings.length < 50) warnings.push(m); }, rels: new Map(), fmt: { fill: [], ln: [], fx: [], bg: [] } };
    const rootRels = await rels(z, '');
    const off = relOfType(rootRels, 'officeDocument');
    const presPath = off ? off.target : 'ppt/presentation.xml';
    const presDoc = await xmlOf(ctx, presPath);
    const P = presDoc && X.find(presDoc, 'p:presentation');
    if (!P) throw new Error('El archivo no es una presentación de PowerPoint.');
    const prels = await rels(z, presPath);
    const slideList = kids(kid(P, 'p:sldIdLst'), 'p:sldId').map((s) => ({ sid: attr(s, 'id'), r: prels.get(attr(s, 'r:id')) })).filter((s) => s.r && !s.r.ext && z.has(s.r.target));
    const own = await readOwn(ctx, prels, slideList);
    if (own) return own;
    // procedencia: lo necesario para guardar en el archivo original cambiando solo lo que se edite (pptx-patch.js)
    const org = { id: PR.uid('o'), z, texts: ctx.texts, presPath, pres: P, prels, slides: new Map(), layouts: new Map(), hidden: 0, mediaByPath: ctx.mediaByPath, mediaBytes: ctx.mediaBytes };

    // tamaño
    const sz = kid(P, 'p:sldSz');
    const W = pt(num(attr(sz, 'cx'), 12192000)), H = pt(num(attr(sz, 'cy'), 6858000));
    const known = TH.SIZES.find((s) => Math.abs(s.w - W) < 1.5 && Math.abs(s.h - H) < 1.5);
    const size = { w: known ? known.w : PR.round(W, 2), h: known ? known.h : PR.round(H, 2), id: known ? known.id : 'custom' };
    ctx.W = size.w; ctx.H = size.h;

    // tema (el del primer patrón)
    const masterPaths = kids(kid(P, 'p:sldMasterIdLst'), 'p:sldMasterId').map((m) => prels.get(attr(m, 'r:id'))).filter((r) => r && !r.ext).map((r) => r.target);
    const m0 = masterPaths.length ? await masterInfo(ctx, masterPaths[0]) : null;
    const theme = TH.build('office');
    if (m0) {
      theme.id = 'importado';
      theme.name = m0.theme.name || 'Tema importado';
      theme.colorsId = 'custom';
      theme.fontsId = 'custom';
      theme.colors = Object.assign({}, theme.colors, m0.theme.colors);
      theme.fonts = { mj: m0.theme.fonts.mj || 'Calibri Light', mn: m0.theme.fonts.mn || 'Calibri' };
      theme.dark = m0.clrMap.bg1 === 'dk1';
      theme.deco = null;
      theme.ts = {};
      theme.titleBg = null;
      ctx.fmt = m0.theme.fmt;
    }
    ctx.theme = theme;
    ctx.dark = theme.dark;
    ctx.defStyle = kid(P, 'p:defaultTextStyle');
    // estilos de tabla, autores de comentarios
    ctx.tblStyles = new Map();
    const tsr = relOfType(prels, 'tableStyles');
    const tsd = tsr && await xmlOf(ctx, tsr.target);
    if (tsd) for (const s of X.findAll(tsd, 'a:tblStyle')) ctx.tblStyles.set(attr(s, 'styleId'), attr(s, 'styleName') || '');
    ctx.authors = new Map();
    for (const r of prels.values()) {
      if (r.type !== 'commentAuthors' && r.type !== 'authors') continue;
      const ad = await xmlOf(ctx, r.target);
      if (ad) for (const a of X.findAll(ad, r.type === 'authors' ? 'p188:author' : 'p:cmAuthor')) ctx.authors.set(attr(a, 'id'), attr(a, 'name') || 'Autor');
    }
    // identificadores de las diapositivas (para los vínculos entre ellas)
    ctx.slideByPath = new Map();
    const ids = slideList.map((s) => { const id = PR.uid('s'); ctx.slideByPath.set(s.r.target, id); return id; });

    const d = { v: 1, app: 'presentaciones', title: '', size, theme, master: { els: [] }, footer: {}, sections: [], media: ctx.media, slides: [], customShows: [], props: {}, show: {} };
    // fondo y formas del patrón principal
    if (m0) {
      const mpc = Object.create(ctx);
      mpc.rels = m0.rels; mpc.clrMap = m0.clrMap; mpc.skipPh = true; mpc.spMap = null; mpc.layoutPhs = []; mpc.masterPhs = m0.phs; mpc.txStyles = m0.txStyles;
      theme.bg = (await readBgNode(m0.bg, mpc)) || { t: 'solid', c: 'bg1' };
      d.master.els = await readTree(m0.tree, mpc, XF0);
    }
    // diapositivas
    const footSeen = [];
    for (let i = 0; i < slideList.length; i++) {
      const { r } = slideList[i];
      const doc = await xmlOf(ctx, r.target);
      const sld = doc && X.find(doc, 'p:sld');
      if (!sld) continue;
      const srels = await rels(z, r.target);
      const lr = relOfType(srels, 'slideLayout');
      const lay = lr ? await layoutInfo(ctx, lr.target) : null;
      const mi = lay && lay.master ? await masterInfo(ctx, lay.master) : m0;
      const s = { id: ids[i], o: org.id + ':' + r.target, layout: modelLayout(lay), els: [], anims: [], comments: [], notes: '', hidden: attr(sld, 'show') === '0', trans: null, bg: null };
      const pc = Object.create(ctx);
      const track = { pre: org.id + ':' + i + '.', n: 0, units: new Map(), path: r.target };
      const backTrack = { pre: org.id + ':L' + i + '.', n: 0, units: new Map(), path: null };
      pc.rels = srels; pc.spMap = new Map(); pc.slideNum = i + 1;
      pc.layoutPhs = lay ? lay.phs : []; pc.masterPhs = mi ? mi.phs : []; pc.txStyles = mi ? mi.txStyles : {};
      const ovr = X.find(kid(sld, 'p:clrMapOvr'), 'a:overrideClrMapping');
      pc.clrMap = Object.assign({}, mi ? mi.clrMap : {}, (lay && lay.clrMap) || {}, clrMapOf(ovr) || {});
      if (mi && mi !== m0) { pc.lit = Object.assign({}, theme, { colors: Object.assign({}, theme.colors, mi.theme.colors), dark: mi.clrMap.bg1 === 'dk1' }); pc.fmt = mi.theme.fmt; }
      const cSld = kid(sld, 'p:cSld');
      // fondo: el de la diapositiva o el de su diseño
      pc.dark = theme.dark;
      let bg = await readBgNode(kid(cSld, 'p:bg'), pc);
      if (!bg && lay && lay.bg) { const lpc = Object.create(pc); lpc.rels = lay.rels; bg = await readBgNode(lay.bg, lpc); }
      if (!bg && mi && mi !== m0 && mi.bg) { const mpc = Object.create(pc); mpc.rels = mi.rels; bg = await readBgNode(mi.bg, mpc); }
      if (bg) s.bg = bg;
      pc.dark = modelDark(theme, s);
      // formas del diseño (y del patrón, si no es el principal) detrás de las de la diapositiva
      const showMaster = attr(sld, 'showMasterSp') !== '0';
      let back = [];
      if (!showMaster) s.hideMaster = true;
      else {
        if (lay && !lay.showMasterSp) s.hideMaster = true;
        if (mi && mi !== m0 && (!lay || lay.showMasterSp)) {
          const mpc = Object.create(pc); mpc.rels = mi.rels; mpc.skipPh = true; mpc.spMap = null; mpc.track = backTrack;
          back = back.concat(await readTree(mi.tree, mpc, XF0));
          s.hideMaster = true;
        }
        if (lay) { const lpc = Object.create(pc); lpc.rels = lay.rels; lpc.skipPh = true; lpc.spMap = null; lpc.track = backTrack; back = back.concat(await readTree(lay.tree, lpc, XF0)); }
      }
      // marcadores del pie de página
      const foot = {};
      pc.footerPh = (type, sp) => {
        const tb = kid(sp, 'p:txBody');
        const text = tb ? paraTexts(tb).join(' ').trim() : '';
        foot[type] = { text, field: !!(tb && X.find(tb, 'a:fld')) };
      };
      const tree = X.find(cSld, 'p:spTree');
      pc.phPlan = planPh(tree, s.layout);
      pc.track = track;
      s.els = back.concat(await readTree(tree, pc, XF0));
      footSeen.push({ s, foot });
      s.notes = await readNotes(pc);
      s.comments = await readComments(pc);
      const tr = readTransition(sld);
      if (tr) { if (tr.trans) s.trans = tr.trans; if (tr.advance) s.advance = tr.advance; }
      s.anims = readTiming(sld, pc);
      d.slides.push(s);
      const known = new Set(Array.from(track.units.values(), (u) => u.wrap || u.node));
      const shown = (n) => known.has(n) || els(n).some(shown);
      for (const n of els(tree)) if (!/^p:(nvGrpSpPr|grpSpPr|extLst)$/.test(n.n) && !foot[(phOf(n) || {}).type] && !shown(n)) org.hidden++;
      org.slides.set(r.target, { path: r.target, sid: slideList[i].sid, node: sld, tree, units: track.units, layout: lr ? lr.target : null, clrMap: pc.clrMap, lit: pc.lit || null, model: s, back: back.map((e) => [e.o, bare(e)]) });
    }
    // pie de página: lo que muestran las diapositivas
    const anyF = (k) => footSeen.some((x) => x.foot[k]);
    if (anyF('sldNum') || anyF('ftr') || anyF('dt')) {
      const f = d.footer;
      f.num = anyF('sldNum');
      const ft = footSeen.map((x) => x.foot.ftr && x.foot.ftr.text).find(Boolean);
      if (ft) f.text = ft;
      if (anyF('dt')) { f.date = true; const dt = footSeen.map((x) => x.foot.dt).find(Boolean); if (dt && !dt.field && dt.text) f.dateFixed = dt.text; }
      const has = (x) => Object.keys(x.foot).length > 0;
      const titles = footSeen.filter((x) => TH.layout(x.s.layout).kind === 'title');
      f.skipTitle = titles.length > 0 && titles.every((x) => !has(x));
      for (const x of footSeen) if (!has(x) && !(f.skipTitle && TH.layout(x.s.layout).kind === 'title')) x.s.noFooter = true;
    }
    // secciones y presentaciones personalizadas
    const secs = X.find(P, 'p14:sectionLst');
    if (secs) {
      for (const sec of kids(secs, 'p14:section')) {
        const first = kid(kid(sec, 'p14:sldIdLst'), 'p14:sldId');
        const k = first ? slideList.findIndex((x) => x.sid === attr(first, 'id')) : -1;
        const sl = k >= 0 && d.slides.find((x) => x.id === ids[k]);
        if (sl) d.sections.push({ id: PR.uid('sec'), name: attr(sec, 'name') || 'Sección', from: sl.id });
      }
    }
    for (const cs of kids(kid(P, 'p:custShowLst'), 'p:custShow')) {
      const list = kids(kid(cs, 'p:sldLst'), 'p:sld').map((x) => { const rr = prels.get(attr(x, 'r:id')); return rr && ctx.slideByPath.get(rr.target); }).filter((id) => id && d.slides.some((s) => s.id === id));
      if (list.length) d.customShows.push({ id: PR.uid('cs'), name: attr(cs, 'name') || 'Personalizada', slides: list });
    }
    const fsn = num(attr(P, 'firstSlideNum'), 1);
    if (fsn !== 1) d.firstNum = fsn;
    // opciones de la presentación
    const ppr = relOfType(prels, 'presProps');
    const ppd = ppr && await xmlOf(ctx, ppr.target);
    const sp = ppd && X.find(ppd, 'p:showPr');
    if (sp) {
      if (truthy(attr(sp, 'loop'))) d.show.loop = true;
      if (kid(sp, 'p:kiosk')) d.show.kiosk = true;
      if (attr(sp, 'useTimings') === '0') d.show.useTimings = false;
      if (attr(sp, 'showAnimation') === '0') d.show.noAnim = true;
    }
    // propiedades del documento
    const cr = relOfType(rootRels, 'core-properties');
    const core = cr && await xmlOf(ctx, cr.target);
    if (core) {
      const g = (n) => { const x = X.find(core, n); return x ? X.text(x).trim() : ''; };
      d.title = g('dc:title');
      d.props = { author: g('dc:creator'), subject: g('dc:subject'), keywords: g('cp:keywords') };
      if (g('dcterms:created')) d.props.created = g('dcterms:created');
      if (g('dcterms:modified')) d.props.modified = g('dcterms:modified');
    }
    if (!d.title) { const s0 = d.slides[0]; const t = s0 && s0.els.find((e) => e.ph && /itle$/.test(e.ph.t) && e.tx); d.title = (t && T.plain(t.tx.paras, ' ').trim().slice(0, 80)) || 'Presentación'; }
    d.warnings = warnings.length ? warnings : undefined;
    const out = PR.Deck ? PR.Deck.normalize(d) : d;
    // estado de partida, para saber después qué cambió
    org.base = JSON.parse(JSON.stringify(Object.assign({}, out, { slides: [], media: null })));
    org.order = out.slides.filter((s) => s.o).map((s) => s.id);
    for (const o of org.slides.values()) o.model = PR.clone(o.model);
    org.ctx = ctx; org.theme = m0 && relOfType(m0.rels, 'theme') ? relOfType(m0.rels, 'theme').target : null;
    ctx.org = org;
    Object.defineProperty(out, 'origin', { value: org, configurable: true });
    return out;
  }

  PR.pptx = Object.assign(PR.pptx || {}, {
    read, readTheme, fingerprint, imgSize, sniff, parseTheme,
    // piezas que usa pptx-patch.js
    IN: { rels, resolve, bare, layoutInfo, modelLayout, phOf, relOfType, paraTexts, childXf, readBox, truthy },
    // tablas compartidas con la escritura
    MAPS: { ADJ_NAMES, LAYOUT_IN, LAYOUT_OUT, ENTR_OUT, EXIT_OUT, EMPH_OUT, SUB_OUT, TDIR_OUT, JUMP_OUT, TBL_ID_OUT, NS, SHAPE_FALLBACK },
  });
})(typeof window !== 'undefined' ? window : globalThis);

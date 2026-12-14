/* Dibujo de las diapositivas como HTML (con SVG para las formas). La misma cadena sirve para el lienzo
   del editor, las miniaturas, la vista del moderador (en otra ventana), la presentación, la impresión y
   la exportación a imagen (SVG con foreignObject). Las unidades del modelo son puntos y se dibujan como
   píxeles: el contenedor se escala con CSS. Los medios (imágenes, vídeo) se sirven como URL blob
   cacheadas, o como dataURL cuando el HTML va a salir del documento (exportar, otra ventana). */
(function (root) {
  'use strict';
  const PR = root.PR;
  const TH = PR.themes, T = PR.text, SH = PR.shapes;
  const f = (n) => Math.round((+n || 0) * 100) / 100;
  const esc = PR.esc;
  const attr = (s) => esc(s).replace(/\n/g, '&#10;');
  let RID = 0;

  // ---------------------------------------------------------------- medios
  const blobs = new Map();
  function mediaSrc(d, id) {
    if (!id) return '';
    const m = d && d.media && d.media[id];
    if (m) return m;
    return /^(data:|https?:|blob:)/.test(id) ? id : '';
  }
  function mediaURL(d, id, inline) {
    const src = mediaSrc(d, id);
    if (!src || inline || !/^data:/.test(src) || typeof URL === 'undefined' || !URL.createObjectURL || typeof Blob === 'undefined') return src;
    const key = id.length < 80 ? id : 'h' + PR.hash(src);
    const hit = blobs.get(key);
    if (hit && hit.len === src.length) return hit.url;
    try {
      const { mime, bytes } = PR.dataURLParts(src);
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      if (hit) URL.revokeObjectURL(hit.url);
      blobs.set(key, { url, len: src.length });
      return url;
    } catch (e) { return src; }
  }

  // ---------------------------------------------------------------- contexto de dibujo
  // opts.mode: edit (lienzo del editor), thumb (miniaturas), show (presentación), export (imagen o impresión)
  function makeCtx(d, opts) {
    opts = opts || {};
    const ctx = { d, mode: opts.mode || 'thumb', uid: 'r' + (++RID), n: 0, depth: opts.depth || 0, editing: opts.editing || null, hide: opts.hide || null, num: 0, slide: null, theme: d.theme, inline: !!opts.inline };
    ctx.media = opts.media || ((id) => mediaURL(d, id, ctx.inline));
    return ctx;
  }
  // tema de una diapositiva: si su fondo es oscuro, los colores de texto automáticos pasan a claros
  function themeFor(d, slide) {
    const t = d.theme, L = TH.layout(slide.layout);
    const bg = slide.bg || TH.bgFor(t, L.kind);
    if (!slide.bg && bg === t.bg) return t;
    if (bg.t === 'img') return t;
    const dark = PR.luma(TH.fillMainColor(bg, Object.assign({}, t, { dark: false }))) < 0.45;
    return dark === !!t.dark ? t : Object.assign({}, t, { dark });
  }
  const col = (ref, ctx, def) => TH.color(ref, ctx.theme) || def || '#000000';

  // ---------------------------------------------------------------- rellenos (SVG)
  const PATTERNS = {
    pct10: (fg) => '<rect x="0" y="0" width="1" height="1" fill="' + fg + '"/><rect x="4" y="4" width="1" height="1" fill="' + fg + '"/>',
    pct25: (fg) => '<rect x="0" y="0" width="1" height="1" fill="' + fg + '"/><rect x="2" y="2" width="1" height="1" fill="' + fg + '"/><rect x="4" y="0" width="1" height="1" fill="' + fg + '"/><rect x="6" y="2" width="1" height="1" fill="' + fg + '"/><rect x="0" y="4" width="1" height="1" fill="' + fg + '"/><rect x="2" y="6" width="1" height="1" fill="' + fg + '"/><rect x="4" y="4" width="1" height="1" fill="' + fg + '"/><rect x="6" y="6" width="1" height="1" fill="' + fg + '"/>',
    pct50: (fg) => '<rect x="0" y="0" width="4" height="4" fill="' + fg + '"/><rect x="4" y="4" width="4" height="4" fill="' + fg + '"/>',
    horz: (fg) => '<rect x="0" y="0" width="8" height="1.5" fill="' + fg + '"/><rect x="0" y="4" width="8" height="1.5" fill="' + fg + '"/>',
    vert: (fg) => '<rect x="0" y="0" width="1.5" height="8" fill="' + fg + '"/><rect x="4" y="0" width="1.5" height="8" fill="' + fg + '"/>',
    dnDiag: (fg) => '<path d="M0 0L8 8M-2 6L2 10M6 -2L10 2" stroke="' + fg + '" stroke-width="1.2"/>',
    upDiag: (fg) => '<path d="M0 8L8 0M-2 2L2 -2M6 10L10 6" stroke="' + fg + '" stroke-width="1.2"/>',
    cross: (fg) => '<path d="M0 0.5H8M0.5 0V8" stroke="' + fg + '" stroke-width="1"/>',
    diagCross: (fg) => '<path d="M0 0L8 8M8 0L0 8" stroke="' + fg + '" stroke-width="1"/>',
    dots: (fg) => '<circle cx="2" cy="2" r="1.3" fill="' + fg + '"/><circle cx="6" cy="6" r="1.3" fill="' + fg + '"/>',
    checker: (fg) => '<rect x="0" y="0" width="4" height="4" fill="' + fg + '"/><rect x="4" y="4" width="4" height="4" fill="' + fg + '"/>',
    brick: (fg) => '<path d="M0 0.5H8M0 4.5H8M0.5 0V4.5M4.5 4.5V8" stroke="' + fg + '" stroke-width="1"/>',
    zigzag: (fg) => '<path d="M0 6L2 2L4 6L6 2L8 6" fill="none" stroke="' + fg + '" stroke-width="1"/>',
    wave: (fg) => '<path d="M0 4Q2 1 4 4T8 4" fill="none" stroke="' + fg + '" stroke-width="1"/>',
  };
  const PATTERN_NAMES = { pct10: '10 %', pct25: '25 %', pct50: '50 %', horz: 'Horizontal', vert: 'Vertical', dnDiag: 'Diagonal hacia abajo', upDiag: 'Diagonal hacia arriba', cross: 'Cuadrícula', diagCross: 'Rombos', dots: 'Puntos', checker: 'Cuadros', brick: 'Ladrillos', zigzag: 'Zigzag', wave: 'Ondas' };

  function gradStops(fill, ctx) {
    return (fill.stops || []).map((s) => '<stop offset="' + f(PR.clamp(s.p || 0, 0, 1) * 100) + '%" stop-color="' + col(s.c, ctx, '#ffffff') + '"' + (s.a != null && s.a < 1 ? ' stop-opacity="' + f(s.a) + '"' : '') + '/>').join('');
  }
  // relleno SVG: {defs, fill, op}
  function paint(fill, ctx, w, h) {
    if (!fill || fill.t === 'none') return { defs: '', fill: 'none', op: null };
    if (fill.t === 'solid') return { defs: '', fill: col(fill.c, ctx, '#ffffff'), op: fill.a != null && fill.a < 1 ? fill.a : null };
    const id = ctx.uid + 'p' + (++ctx.n);
    if (fill.t === 'grad') {
      const stops = gradStops(fill, ctx);
      if (fill.kind === 'radial') return { defs: '<radialGradient id="' + id + '" cx="' + f(fill.cx == null ? 50 : fill.cx) + '%" cy="' + f(fill.cy == null ? 50 : fill.cy) + '%" r="' + f(fill.r || 71) + '%">' + stops + '</radialGradient>', fill: 'url(#' + id + ')', op: null };
      const a = ((fill.ang || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), L = 0.5 * (Math.abs(c) + Math.abs(s));
      return { defs: '<linearGradient id="' + id + '" x1="' + f(0.5 - c * L) + '" y1="' + f(0.5 - s * L) + '" x2="' + f(0.5 + c * L) + '" y2="' + f(0.5 + s * L) + '">' + stops + '</linearGradient>', fill: 'url(#' + id + ')', op: null };
    }
    if (fill.t === 'img') {
      const url = ctx.media(fill.src);
      if (!url) return { defs: '', fill: '#d9d9d9', op: null };
      if (fill.tile) {
        const tw = f(fill.tw || 96), th = f(fill.th || 96);
        return { defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="' + tw + '" height="' + th + '"><image href="' + attr(url) + '" width="' + tw + '" height="' + th + '" preserveAspectRatio="none"/></pattern>', fill: 'url(#' + id + ')', op: fill.a != null && fill.a < 1 ? fill.a : null };
      }
      return { defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="' + f(w) + '" height="' + f(h) + '"><image href="' + attr(url) + '" width="' + f(w) + '" height="' + f(h) + '" preserveAspectRatio="' + (fill.fit === 'stretch' ? 'none' : 'xMidYMid slice') + '"/></pattern>', fill: 'url(#' + id + ')', op: fill.a != null && fill.a < 1 ? fill.a : null };
    }
    if (fill.t === 'pat') {
      const fg = col(fill.fg || 'acc1', ctx), bg = col(fill.bg || 'bg1', ctx, '#ffffff');
      const body = (PATTERNS[fill.pat] || PATTERNS.pct50)(fg);
      return { defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="8" height="8"><rect width="8" height="8" fill="' + bg + '"/>' + body + '</pattern>', fill: 'url(#' + id + ')', op: null };
    }
    return { defs: '', fill: 'none', op: null };
  }
  // relleno como fondo CSS (celdas de tabla, muestras de la interfaz)
  function fillCss(fill, theme) {
    if (!fill || fill.t === 'none') return 'transparent';
    const C = (r) => TH.color(r, theme) || '#ffffff';
    if (fill.t === 'solid') return PR.rgba(C(fill.c), fill.a);
    if (fill.t === 'grad') {
      const st = (fill.stops || []).map((s) => PR.rgba(C(s.c), s.a) + ' ' + f((s.p || 0) * 100) + '%').join(',');
      return fill.kind === 'radial' ? 'radial-gradient(circle,' + st + ')' : 'linear-gradient(' + f((fill.ang || 0) + 90) + 'deg,' + st + ')';
    }
    if (fill.t === 'pat') return 'repeating-linear-gradient(45deg,' + C(fill.fg || 'acc1') + ' 0 2px,' + C(fill.bg || 'bg1') + ' 2px 6px)';
    if (fill.t === 'img') return '#d9d9d9';
    return 'transparent';
  }

  // ---------------------------------------------------------------- contornos
  const DASH = { dash: [4, 3], dot: [1, 1], sysDot: [1, 1], sysDash: [3, 1], lgDash: [8, 3], dashDot: [4, 3, 1, 3], lgDashDot: [8, 3, 1, 3], lgDashDotDot: [8, 3, 1, 3, 1, 3] };
  const DASH_NAMES = { solid: 'Sólido', sysDot: 'Punto redondo', sysDash: 'Punto cuadrado', dash: 'Guion', dashDot: 'Guion y punto', lgDash: 'Guion largo', lgDashDot: 'Guion largo y punto', lgDashDotDot: 'Guion largo, punto, punto' };
  function stroke(line, ctx) {
    if (!line || line.c === 'none' || line.w === 0) return ' stroke="none"';
    const w = line.w == null ? 0.75 : line.w;
    let a = ' stroke="' + col(line.c || 'tx1', ctx) + '" stroke-width="' + f(Math.max(0.1, w)) + '"';
    if (line.a != null && line.a < 1) a += ' stroke-opacity="' + f(line.a) + '"';
    const da = DASH[line.dash];
    if (da) a += ' stroke-dasharray="' + da.map((v) => f(v * Math.max(0.75, w))).join(' ') + '"';
    a += ' stroke-linejoin="' + (line.join || 'round') + '" stroke-linecap="' + (line.cap || (line.dash === 'sysDot' ? 'round' : 'butt')) + '"';
    return a;
  }

  // ---------------------------------------------------------------- efectos
  function shadowCss(sh, ctx) {
    const ang = ((sh.ang == null ? 45 : sh.ang) * Math.PI) / 180, dist = sh.dist == null ? 3 : sh.dist;
    return 'drop-shadow(' + f(Math.cos(ang) * dist) + 'px ' + f(Math.sin(ang) * dist) + 'px ' + f(sh.blur == null ? 4 : sh.blur) + 'px ' + PR.rgba(col(sh.c || '#000000', ctx), sh.a == null ? 0.4 : sh.a) + ')';
  }
  // filtro CSS y definiciones SVG de los efectos de un elemento
  function fxFilter(fx, ctx) {
    if (!fx) return { css: '', defs: '' };
    const parts = [];
    let defs = '';
    if (fx.soft) {
      const id = ctx.uid + 's' + (++ctx.n), r = f(fx.soft / 2);
      defs += '<filter id="' + id + '" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="erode" radius="' + r + '" result="e"/><feGaussianBlur in="e" stdDeviation="' + r + '" result="b"/><feComposite in="SourceGraphic" in2="b" operator="in"/></filter>';
      parts.push('url(#' + id + ')');
    }
    if (fx.shadow) parts.push(shadowCss(fx.shadow, ctx));
    if (fx.glow) { const g = fx.glow, c = PR.rgba(col(g.c || 'acc1', ctx), g.a == null ? 0.6 : g.a); parts.push('drop-shadow(0 0 ' + f((g.r || 8) / 2) + 'px ' + c + ')', 'drop-shadow(0 0 ' + f(g.r || 8) + 'px ' + c + ')'); }
    return { css: parts.join(' '), defs };
  }
  function reflectCss(r) {
    if (!r) return '';
    const size = r.size == null ? 50 : r.size, a = r.a == null ? 0.35 : r.a;
    return '-webkit-box-reflect:below ' + f(r.dist || 0) + 'px linear-gradient(transparent ' + f(100 - size) + '%, rgba(255,255,255,' + f(a) + '))';
  }

  // ---------------------------------------------------------------- geometría de las formas
  function geoSVG(el, ctx, opts) {
    opts = opts || {};
    const w = Math.max(0.01, el.w), h = Math.max(0.01, el.h);
    const parts = el.shape === 'custom' ? (el.paths && el.paths.length ? [{ d: el.paths.map((pp) => SH.freeform(pp, w, h, true)).join('') || 'M0 0', rule: 'evenodd' }] : [{ d: SH.freeform(el.pts, w, h, el.closed !== false) || 'M0 0' }]) : SH.parts(el.shape || 'rect', w, h, el.adj);
    const p = opts.noFill ? { defs: '', fill: 'none', op: null } : paint(el.fill, ctx, w, h);
    const st = stroke(el.line, ctx);
    const fx = opts.noFx ? { css: '', defs: '' } : fxFilter(el.fx, ctx);
    let g = '';
    for (const part of parts) {
      const none = part.fill === 'none' || (el.shape === 'custom' && el.closed === false);
      g += '<path d="' + part.d + '"' + (part.rule ? ' fill-rule="' + part.rule + '"' : '') + ' fill="' + (none ? 'none' : p.fill) + '"' + (p.op != null && !none ? ' fill-opacity="' + f(p.op) + '"' : '') + st + '/>';
      if ((part.fill === 'light' || part.fill === 'dark') && p.fill !== 'none') g += '<path d="' + part.d + '" fill="' + (part.fill === 'light' ? '#ffffff' : '#000000') + '" fill-opacity="' + (part.fill === 'light' ? 0.28 : 0.22) + '" stroke="none"/>';
    }
    let defs = p.defs + fx.defs;
    if (el.fx && el.fx.bevel && p.fill !== 'none') {
      const id = ctx.uid + 'b' + (++ctx.n);
      defs += '<linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".45"/><stop offset=".45" stop-color="#ffffff" stop-opacity="0"/><stop offset=".6" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".35"/></linearGradient>';
      g += '<path d="' + parts[0].d + '" fill="url(#' + id + ')" stroke="none"/>';
    }
    const flip = el.flipH || el.flipV ? ' transform="translate(' + (el.flipH ? f(w) : 0) + ' ' + (el.flipV ? f(h) : 0) + ') scale(' + (el.flipH ? -1 : 1) + ' ' + (el.flipV ? -1 : 1) + ')"' : '';
    return '<svg class="geo" width="' + f(Math.max(1, w)) + '" height="' + f(Math.max(1, h)) + '" viewBox="0 0 ' + f(Math.max(1, w)) + ' ' + f(Math.max(1, h)) + '"' + (fx.css ? ' style="filter:' + attr(fx.css) + '"' : '') + '>' + (defs ? '<defs>' + defs + '</defs>' : '') + '<g' + flip + '>' + g + '</g></svg>';
  }

  // ---------------------------------------------------------------- líneas y conectores
  const HEADS = {
    triangle: (c) => '<path d="M0 0L10 5L0 10Z" fill="' + c + '"/>',
    stealth: (c) => '<path d="M0 0L10 5L0 10L3 5Z" fill="' + c + '"/>',
    arrow: (c) => '<path d="M1 1L9 5L1 9" fill="none" stroke="' + c + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    diamond: (c) => '<path d="M0 5L5 0L10 5L5 10Z" fill="' + c + '"/>',
    oval: (c) => '<circle cx="5" cy="5" r="4.5" fill="' + c + '"/>',
  };
  const HEAD_NAMES = { none: 'Sin punta', triangle: 'Flecha', stealth: 'Flecha abierta en punta', arrow: 'Flecha abierta', diamond: 'Rombo', oval: 'Óvalo' };
  function lineEnds(el) {
    const w = el.w, h = el.h;
    return { x1: el.flipH ? w : 0, y1: el.flipV ? h : 0, x2: el.flipH ? 0 : w, y2: el.flipV ? 0 : h };
  }
  function linePath(el) {
    const { x1, y1, x2, y2 } = lineEnds(el);
    const kind = el.shape || 'line';
    if (kind === 'elbow') { const m = x1 + (x2 - x1) * ((el.adj && el.adj[0] != null ? el.adj[0] : 50) / 100); return 'M' + f(x1) + ' ' + f(y1) + 'H' + f(m) + 'V' + f(y2) + 'H' + f(x2); }
    if (kind === 'curve') { const m = (x1 + x2) / 2; return 'M' + f(x1) + ' ' + f(y1) + 'C' + f(m) + ' ' + f(y1) + ' ' + f(m) + ' ' + f(y2) + ' ' + f(x2) + ' ' + f(y2); }
    return 'M' + f(x1) + ' ' + f(y1) + 'L' + f(x2) + ' ' + f(y2);
  }
  function lineSVG(el, ctx) {
    const w = Math.max(0.01, el.w), h = Math.max(0.01, el.h);
    const line = el.line || { c: 'acc1', w: 1 };
    const c = col(line.c || 'tx1', ctx), lw = Math.max(0.25, line.w == null ? 1 : line.w);
    let defs = '', mk = '';
    const SZ = { sm: 2, med: 3, lg: 4.5 };
    const marker = (end, spec) => {
      if (!spec || !spec.t || spec.t === 'none' || !HEADS[spec.t]) return;
      const id = ctx.uid + 'm' + (++ctx.n), sw = SZ[spec.w] || 3, sl = SZ[spec.l] || 3;
      defs += '<marker id="' + id + '" viewBox="0 0 10 10" refX="' + (spec.t === 'oval' || spec.t === 'diamond' ? 5 : 8.5) + '" refY="5" markerUnits="strokeWidth" markerWidth="' + sl + '" markerHeight="' + sw + '" orient="' + (end === 's' ? 'auto-start-reverse' : 'auto') + '">' + HEADS[spec.t](c) + '</marker>';
      mk += ' marker-' + (end === 's' ? 'start' : 'end') + '="url(#' + id + ')"';
    };
    marker('s', line.head);
    marker('e', line.tail);
    const fx = fxFilter(el.fx, ctx);
    defs += fx.defs;
    return '<svg class="geo" width="' + f(Math.max(1, w)) + '" height="' + f(Math.max(1, h)) + '" viewBox="0 0 ' + f(Math.max(1, w)) + ' ' + f(Math.max(1, h)) + '"' + (fx.css ? ' style="filter:' + attr(fx.css) + '"' : '') + '>' + (defs ? '<defs>' + defs + '</defs>' : '') + '<path d="' + linePath(el) + '" fill="none"' + stroke(Object.assign({}, line, { w: lw, cap: line.cap || 'round' }), ctx) + mk + '/></svg>';
  }

  // ---------------------------------------------------------------- texto
  const ALIGN = { l: 'left', c: 'center', r: 'right', j: 'justify', d: 'justify' };
  const UND = { dbl: 'underline double', wavy: 'underline wavy', dot: 'underline dotted', dash: 'underline dashed', heavy: 'underline' };
  function fieldText(r, ctx) {
    if (r.fld === 'num') return String(ctx.num || '‹#›');
    if (r.fld === 'date') return PR.dateText(new Date(), 'short');
    return r.t;
  }
  function textFx(fx, ctx) {
    const a1 = col('acc1', ctx), a2 = col('acc2', ctx);
    switch (fx) {
      case 'shadow': return 'text-shadow:2px 2px 3px rgba(0,0,0,.35)';
      case 'shadowHard': return 'text-shadow:3px 3px 0 rgba(0,0,0,.45)';
      case 'glow': return 'text-shadow:0 0 5px ' + PR.rgba(a2, 0.8) + ',0 0 11px ' + PR.rgba(a2, 0.6);
      case 'neon': return 'text-shadow:0 0 3px #fff,0 0 8px ' + a1 + ',0 0 16px ' + a1 + ',0 0 32px ' + a1;
      case 'emboss': return 'text-shadow:-1px -1px 0 rgba(255,255,255,.65),1px 1px 1px rgba(0,0,0,.45)';
      case '3d': { const dk = PR.mixColor(col('acc2', ctx), '#000000', 0.45); return 'text-shadow:' + [1, 2, 3, 4, 5].map((k) => k + 'px ' + k + 'px 0 ' + dk).join(',') + ',6px 6px 6px rgba(0,0,0,.35)'; }
      default: return '';
    }
  }
  // estilo CSS de un tramo respecto al formato del párrafo (P)
  function runStyle(r, P, base, ctx) {
    const s = [];
    const sz = r.sz || base.sz;
    if (sz !== P.sz || r.bl) s.push('font-size:calc(var(--fs,1)*' + f(r.bl ? sz * 0.65 : sz) + 'px)');
    const fam = PR.themes.font(r.f || base.f, ctx.theme);
    if (fam !== P.fam) s.push('font-family:' + PR.fontCss(fam));
    const c = r.link && !r.c ? 'hlink' : r.c || base.c;
    if (r.gf) {
      const a = col(r.gf.a, ctx), b = col(r.gf.b, ctx);
      s.push('background-image:linear-gradient(' + f((r.gf.ang == null ? 90 : r.gf.ang) + 90) + 'deg,' + a + ',' + b + ')', '-webkit-background-clip:text', 'background-clip:text', '-webkit-text-fill-color:transparent');
    } else if (c === 'none') s.push('-webkit-text-fill-color:transparent');
    else if (c !== P.c) s.push('color:' + col(c, ctx));
    const b = r.b != null ? r.b : base.b, i = r.i != null ? r.i : base.i;
    if (!!b !== !!P.b) s.push('font-weight:' + (b ? 700 : 400));
    if (!!i !== !!P.i) s.push('font-style:' + (i ? 'italic' : 'normal'));
    const dec = [];
    if (r.u || (r.link && r.u !== false)) dec.push(UND[r.u] || 'underline');
    if (r.s) dec.push(r.s === 'dbl' ? 'line-through double' : 'line-through');
    if (dec.length) s.push('text-decoration:' + dec.join(' ').replace(/underline (double|wavy|dotted|dashed) line-through/, 'underline line-through $1'));
    if (r.hl) s.push('background-color:' + col(r.hl, ctx, '#ffff00'));
    if (r.bl) s.push('vertical-align:' + (r.bl > 0 ? 'super' : 'sub'));
    if (r.cap === 'all') s.push('text-transform:uppercase'); else if (r.cap === 'small') s.push('font-variant:small-caps');
    if (r.sp) s.push('letter-spacing:' + f(r.sp) + 'px');
    if (r.ol) s.push('-webkit-text-stroke:' + f(r.ol.w || 1) + 'px ' + col(r.ol.c || 'tx1', ctx), 'paint-order:stroke fill');
    if (r.fx && r.fx !== 'reflect') { const t = textFx(r.fx, ctx); if (t) s.push(t); }
    return s.join(';');
  }
  // párrafos -> HTML (p.pa con data-p y data-rp para poder leerlos al editar)
  function parasHTML(paras, el, ctx, cell) {
    const editing = ctx.editing === el.id;
    const counters = [];
    let out = '';
    (paras || []).forEach((p) => {
      const lvl = Math.min(8, p.lvl || 0);
      const base = TH.styleFor(ctx.theme, el, lvl);
      if (cell) { if (cell.c) base.c = cell.c; if (cell.b) base.b = true; }
      const runs = p.runs && p.runs.length ? p.runs : [{ t: '' }];
      const first = runs[0];
      const txt = T.paraText(p);
      const empty = !txt.length;
      // formato del párrafo = el del primer tramo (así la viñeta y las líneas vacías tienen su tamaño)
      const P = { sz: first.sz || base.sz, fam: TH.font(first.f || base.f, ctx.theme), c: (first.link && !first.c ? 'hlink' : first.c) || base.c, b: first.b != null ? first.b : base.b, i: first.i != null ? first.i : base.i };
      const al = p.al || base.al, mar = p.mar != null ? p.mar : base.mar, hang = p.hang != null ? p.hang : base.hang;
      const lh = p.lh || base.lh, sb = p.sb != null ? p.sb : base.sb, sa = p.sa != null ? p.sa : base.sa;
      let st = 'text-align:' + (ALIGN[al] || 'left') + ';line-height:' + f(lh * 1.2) + ';font-size:calc(var(--fs,1)*' + f(P.sz) + 'px);font-family:' + PR.fontCss(P.fam);
      if (P.c === 'none') st += ';-webkit-text-fill-color:transparent'; else if (!first.gf) st += ';color:' + col(P.c, ctx);
      if (P.b) st += ';font-weight:700';
      if (P.i) st += ';font-style:italic';
      if (mar || hang) st += ';padding-left:' + f(mar) + 'px;text-indent:' + f(-hang) + 'px;--hang:' + f(hang) + 'px';
      if (sb) st += ';margin-top:calc(var(--fs,1)*' + f(sb) + 'px)';
      if (sa) st += ';margin-bottom:calc(var(--fs,1)*' + f(sa) + 'px)';
      if (al === 'd') st += ';text-align-last:justify';
      // viñeta o número
      let bu = p.bu !== undefined ? p.bu : base.bu, buText = '';
      if (bu && bu.t === 'none') bu = null;
      if (bu && bu.t === 'num') {
        if (!empty) {
          counters[lvl] = counters[lvl] != null ? counters[lvl] + 1 : bu.start || 1;
          for (let k = lvl + 1; k < 9; k++) counters[k] = null;
          buText = TH.autonum(bu.s, counters[lvl]);
        } else if (editing) buText = TH.autonum(bu.s, (counters[lvl] || (bu.start || 1) - 1) + 1);
      } else {
        if (!empty) { counters[lvl] = null; for (let k = lvl + 1; k < 9; k++) counters[k] = null; }
        if (bu && bu.t === 'char' && (!empty || editing)) buText = bu.ch || '•';
      }
      if (buText) {
        if (bu.c) st += ';--bc:' + col(bu.c, ctx);
        if (bu.sz) st += ';--bsz:' + f(bu.sz / 100) + 'em';
        if (bu.f) st += ';--bf:' + PR.fontCss(bu.f);
      }
      let inner = '';
      for (const r of runs) {
        const rs = runStyle(r, P, base, ctx);
        const rp = T.rp(r);
        const t = r.fld && !editing ? fieldText(r, ctx) : r.t;
        const html = esc(t).replace(/\n/g, '<br>');
        const link = r.link ? ' class="lnk" data-link="' + attr(JSON.stringify(r.link)) + '"' : '';
        inner += '<span data-r="' + attr(JSON.stringify(rp)) + '"' + link + (rs ? ' style="' + attr(rs) + '"' : '') + '>' + (empty ? '<br>' : html) + '</span>';
      }
      if (!empty && txt.endsWith('\n')) inner += '<br>';
      const pp = T.pp(p);
      const endRp = T.rp(runs[runs.length - 1]);
      out += '<p class="pa"' + (buText ? ' data-bu="' + attr(buText) + '"' : '') + ' data-p="' + attr(JSON.stringify(pp)) + '" data-rp="' + attr(JSON.stringify(endRp)) + '" style="' + attr(st) + '">' + inner + '</p>';
    });
    return out;
  }
  // texto de ejemplo de un marcador vacío (solo en el editor)
  function promptHTML(el, ctx) {
    const base = TH.styleFor(ctx.theme, el, 0);
    const P = { sz: base.sz, fam: TH.font(base.f, ctx.theme) };
    let st = 'text-align:' + (ALIGN[base.al] || 'left') + ';line-height:' + f(base.lh * 1.2) + ';font-size:calc(var(--fs,1)*' + f(P.sz) + 'px);font-family:' + PR.fontCss(P.fam) + ';color:' + col(base.c, ctx);
    if (base.b) st += ';font-weight:700';
    if (base.i) st += ';font-style:italic';
    let bu = '';
    if (base.bu && base.bu.t === 'char') { bu = base.bu.ch; st += ';padding-left:' + f(base.mar) + 'px;text-indent:' + f(-base.hang) + 'px;--hang:' + f(base.hang) + 'px'; }
    else if (base.bu && base.bu.t === 'num') { bu = TH.autonum(base.bu.s, 1); st += ';padding-left:' + f(base.mar) + 'px;text-indent:' + f(-base.hang) + 'px;--hang:' + f(base.hang) + 'px'; }
    return '<p class="pa prompt"' + (bu ? ' data-bu="' + attr(bu) + '"' : '') + ' style="' + attr(st) + '">' + esc(TH.prompt(el)) + '</p>';
  }
  function textBox(el, ctx) {
    const tx = el.tx;
    if (!tx) return '';
    const ins = tx.ins || [7.2, 3.6, 7.2, 3.6];
    const fr = el.type === 'shape' && !el.txb && !el.ph ? SH.textInset(el.shape) : [0, 0, 0, 0];
    const w = el.w, h = el.h;
    const x = fr[0] * w + ins[0], y = fr[1] * h + ins[1], x2 = w - fr[2] * w - ins[2], y2 = h - fr[3] * h - ins[3];
    let st = 'left:' + f(x) + 'px;top:' + f(y) + 'px;width:' + f(Math.max(1, x2 - x)) + 'px;height:' + f(Math.max(1, y2 - y)) + 'px';
    if (tx.fit === 'shrink' && tx.fs && tx.fs < 1) st += ';--fs:' + f(tx.fs);
    if (el.flipV) st += ';transform:rotate(180deg)';
    const empty = T.isEmpty(tx.paras) && tx.paras.length <= 1;
    const prompt = empty && el.ph && ctx.mode === 'edit' && ctx.editing !== el.id;
    if (empty && !prompt && ctx.editing !== el.id && ctx.mode !== 'edit') return '';
    const reflect = (tx.paras || []).some((p) => p.runs.some((r) => r.fx === 'reflect'));
    const cls = 'tx va-' + (tx.va || 't') + (tx.wrap === false ? ' nowrap' : '') + (tx.vert ? ' v-' + tx.vert : '');
    let ist = '';
    if (tx.cols > 1) ist += 'column-count:' + tx.cols + ';column-gap:' + f(tx.colGap == null ? 18 : tx.colGap) + 'px;';
    if (reflect) ist += '-webkit-box-reflect:below -0.12em linear-gradient(transparent 50%,rgba(255,255,255,.4));';
    if (tx.cols > 1) ist += 'height:100%;';
    return '<div class="' + cls + '" style="' + attr(st) + '"><div class="txi"' + (ist ? ' style="' + attr(ist) + '"' : '') + '>' + (prompt ? promptHTML(el, ctx) : parasHTML(tx.paras, el, ctx)) + '</div></div>';
  }

  // ---------------------------------------------------------------- imágenes
  function imgFilter(adj, ctx) {
    if (!adj) return { css: '', defs: '' };
    const p = [];
    let defs = '';
    if (adj.br) p.push('brightness(' + f(1 + adj.br / 100) + ')');
    if (adj.ct) p.push('contrast(' + f(Math.max(0, 1 + adj.ct / 100)) + ')');
    if (adj.sat != null && adj.sat !== 100) p.push('saturate(' + f(adj.sat / 100) + ')');
    if (adj.gray) p.push('grayscale(1)');
    if (adj.sepia) p.push('sepia(1)');
    if (adj.wash) p.push('contrast(.38) brightness(1.55)');
    if (adj.bw) p.push('grayscale(1) contrast(8)');
    if (adj.invert) p.push('invert(1)');
    if (adj.blur) p.push('blur(' + f(adj.blur) + 'px)');
    if (adj.temp) p.push(adj.temp > 0 ? 'sepia(' + f(Math.min(0.6, adj.temp / 100)) + ')' : 'hue-rotate(' + f(adj.temp / 4) + 'deg)');
    if (adj.tint) {
      const id = ctx.uid + 't' + (++ctx.n), [r, g, b] = PR.rgbOf(col(adj.tint, ctx)).map((v) => v / 255);
      const row = (k, dk) => f(0.3 * (k - dk)) + ' ' + f(0.59 * (k - dk)) + ' ' + f(0.11 * (k - dk)) + ' 0 ' + f(dk);
      const dk = 0.08;
      defs += '<filter id="' + id + '" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="' + row(Math.min(1, r * 1.15 + 0.1), dk * r) + ' ' + row(Math.min(1, g * 1.15 + 0.1), dk * g) + ' ' + row(Math.min(1, b * 1.15 + 0.1), dk * b) + ' 0 0 0 1 0"/></filter>';
      p.push('url(#' + id + ')');
    }
    return { css: p.join(' '), defs };
  }
  function imageHTML(el, ctx) {
    const url = ctx.media(el.src);
    const c = el.crop || {};
    const fw = 1 - (c.l || 0) - (c.r || 0), fh = 1 - (c.t || 0) - (c.b || 0);
    const iw = el.w / (fw > 0.001 ? fw : 1), ih = el.h / (fh > 0.001 ? fh : 1);
    const ix = -(c.l || 0) * iw, iy = -(c.t || 0) * ih;
    const adj = imgFilter(el.ia, ctx);
    let ist = 'left:' + f(ix) + 'px;top:' + f(iy) + 'px;width:' + f(iw) + 'px;height:' + f(ih) + 'px';
    if (adj.css) ist += ';filter:' + adj.css;
    if (el.alpha != null && el.alpha < 1) ist += ';opacity:' + f(el.alpha);
    let pst = '';
    if (el.shape && el.shape !== 'rect') pst += 'clip-path:path(\'' + SH.path(el.shape, el.w, el.h, el.adj) + '\');';
    if (el.flipH || el.flipV) pst += 'transform:scale(' + (el.flipH ? -1 : 1) + ',' + (el.flipV ? -1 : 1) + ');';
    const fx = fxFilter(el.fx, ctx);
    let out = (adj.defs || fx.defs ? '<svg class="defs" width="0" height="0" aria-hidden="true"><defs>' + adj.defs + fx.defs + '</defs></svg>' : '');
    const img = url ? '<img src="' + attr(url) + '" alt="' + attr(el.alt || '') + '" draggable="false" style="' + attr(ist) + '">' : '<div class="noimg">Imagen no disponible</div>';
    out += '<div class="fxw"' + (fx.css ? ' style="filter:' + attr(fx.css) + '"' : '') + '><div class="pic"' + (pst ? ' style="' + attr(pst) + '"' : '') + '>' + img + '</div>';
    if (el.line) out += geoSVG({ w: el.w, h: el.h, shape: el.shape || 'rect', adj: el.adj, fill: null, line: el.line }, ctx, { noFill: true, noFx: true });
    out += '</div>';
    if (el.tx && !T.isEmpty(el.tx.paras)) out += textBox(el, ctx);
    return out;
  }
  function picPlaceholder(el, ctx) {
    if (ctx.mode !== 'edit') return el.fill || el.line ? geoSVG(el, ctx) : '';
    return (el.fill || el.line ? geoSVG(el, ctx) : '') + '<div class="php"><button type="button" class="php-b" data-act="ph-pic" title="Imágenes"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="5" width="18" height="14" rx="1.5"/><circle cx="8.5" cy="10" r="1.8"/><path d="M4 18l5.5-5.5 4 4 3-3L21 18"/></svg></button><span>' + esc(TH.prompt(el)) + '</span></div>';
  }
  // iconos para insertar contenido en un marcador de contenido vacío
  const INS = [['ph-table', 'Insertar tabla', 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14'], ['ph-chart', 'Insertar gráfico', 'M4 20h16M6 20v-6h3v6M11 20V9h3v11M16 20V4h3v16'], ['ph-smart', 'Insertar gráfico SmartArt', 'M3 9h6v6H3zM15 3h6v6h-6zM15 15h6v6h-6zM9 12h3M12 6v12M12 6h3M12 18h3'], ['ph-pic', 'Imágenes', 'M3 5h18v14H3zM8.5 11.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM4 18l5.5-5.5 4 4 3-3L21 18'], ['ph-video', 'Insertar vídeo', 'M3 6h13v12H3zM16 10l5-3v10l-5-3'], ['ph-icon', 'Insertar un icono', 'M12 21s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 8 3.5C20 15.2 12 21 12 21z']];
  function insertIcons() {
    return '<div class="ph-ins">' + INS.map(([act, t, d]) => '<button type="button" data-act="' + act + '" title="' + t + '"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="' + d + '"/></svg></button>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- tablas
  function bdCss(b, ctx) { return b && b.w ? f(b.w) + 'px ' + (b.dash ? 'dashed' : 'solid') + ' ' + col(b.c || 'tx1', ctx) : 'none'; }
  function tableHTML(el, ctx) {
    const tb = el.tbl;
    if (!tb || !tb.rows || !tb.rows.length) return '';
    const nr = tb.rows.length, nc = tb.cols.length, tw = tb.cols.reduce((a, b) => a + b, 0);
    let out = '<table class="tbl" style="width:' + f(tw) + 'px"><colgroup>' + tb.cols.map((w) => '<col style="width:' + f(w) + 'px">').join('') + '</colgroup><tbody>';
    tb.rows.forEach((row, r) => {
      out += '<tr style="height:' + f(row.h) + 'px">';
      row.cells.forEach((cell, c) => {
        if (cell.merged) return;
        const s = TH.tableCell(tb.st, r, c, nr, nc, ctx.theme);
        const fill = cell.fill !== undefined ? cell.fill : s.fill ? Object.assign({ t: 'solid', c: s.fill }, s.fa != null ? { a: s.fa } : {}) : null;
        const bd = Object.assign({}, s.bd || {}, cell.bd || {});
        let st = 'background:' + fillCss(fill, ctx.theme);
        for (const k of ['l', 't', 'r', 'b']) if (bd[k]) st += ';border-' + { l: 'left', t: 'top', r: 'right', b: 'bottom' }[k] + ':' + bdCss(bd[k], ctx);
        const va = (cell.tx && cell.tx.va) || 't';
        st += ';vertical-align:' + (va === 'm' ? 'middle' : va === 'b' ? 'bottom' : 'top');
        const ins = (cell.tx && cell.tx.ins) || [7.2, 3.6, 7.2, 3.6];
        const span = cell.span ? (cell.span[0] > 1 ? ' rowspan="' + cell.span[0] + '"' : '') + (cell.span[1] > 1 ? ' colspan="' + cell.span[1] + '"' : '') : '';
        out += '<td data-row="' + r + '" data-col="' + c + '"' + span + ' style="' + attr(st) + '"><div class="cell" style="padding:' + f(ins[1]) + 'px ' + f(ins[2]) + 'px ' + f(ins[3]) + 'px ' + f(ins[0]) + 'px"><div class="txi">' + parasHTML(cell.tx ? cell.tx.paras : T.empty(), el, ctx, { c: s.c, b: s.b }) + '</div></div></td>';
      });
      out += '</tr>';
    });
    return out + '</tbody></table>';
  }

  // ---------------------------------------------------------------- otros elementos
  const ytId = (u) => { const m = /(?:youtube\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(u || ''); return m ? m[1] : null; };
  const PLAY = '<div class="playb" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.55)"/><path d="M10 8l6 4-6 4z" fill="#fff"/></svg></div>';
  function videoHTML(el, ctx) {
    if (el.embed) {
      if (ctx.mode === 'show') return '<iframe class="emb" src="' + attr(el.embed) + '" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
      const id = ytId(el.embed), poster = el.poster ? ctx.media(el.poster) : id ? 'https://img.youtube.com/vi/' + id + '/hqdefault.jpg' : '';
      return '<div class="vph">' + (poster ? '<img src="' + attr(poster) + '" alt="" draggable="false">' : '<span>Vídeo en línea</span>') + PLAY + '</div>';
    }
    const url = ctx.media(el.src), poster = el.poster ? ctx.media(el.poster) : '';
    if (ctx.mode === 'thumb' || ctx.mode === 'export' || !url) return '<div class="vph">' + (poster ? '<img src="' + attr(poster) + '" alt="" draggable="false">' : '<span>Vídeo</span>') + PLAY + '</div>';
    return '<video class="vid" src="' + attr(url) + (ctx.mode === 'edit' && !poster ? '#t=' + f(el.start || 0.1) : '') + '" preload="metadata" playsinline' + (poster ? ' poster="' + attr(poster) + '"' : '') + (el.loop ? ' loop' : '') + (el.mute ? ' muted' : '') + '></video>' + (ctx.mode === 'edit' ? PLAY : '');
  }
  const SPEAKER = '<svg class="geo" viewBox="0 0 24 24" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#4472c4" stroke="#2f528f" stroke-width=".8" stroke-linejoin="round"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="#2f528f" stroke-width="1.5" stroke-linecap="round"/></svg>';
  function audioHTML(el, ctx) {
    if (ctx.mode === 'show') return (el.hideShow ? '' : SPEAKER) + '<audio class="aud" src="' + attr(ctx.media(el.src)) + '" preload="auto"' + (el.loop ? ' loop' : '') + '></audio>';
    return SPEAKER;
  }
  function iconHTML(el, ctx) {
    const ic = SH.icon(el.ic);
    const c = col((el.fill && el.fill.c) || el.c || 'tx1', ctx);
    const fx = fxFilter(el.fx, ctx);
    const flip = el.flipH || el.flipV ? ' transform="translate(' + (el.flipH ? 24 : 0) + ' ' + (el.flipV ? 24 : 0) + ') scale(' + (el.flipH ? -1 : 1) + ' ' + (el.flipV ? -1 : 1) + ')"' : '';
    return '<svg class="geo" width="' + f(el.w) + '" height="' + f(el.h) + '" viewBox="0 0 24 24" preserveAspectRatio="none"' + (fx.css ? ' style="filter:' + attr(fx.css) + '"' : '') + '>' + (fx.defs ? '<defs>' + fx.defs + '</defs>' : '') + '<g' + flip + '><path d="' + (ic ? ic.d : 'M4 4h16v16H4z') + '" fill="none" stroke="' + c + '" stroke-width="' + f(el.sw || 1.6) + '" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
  }
  function smooth(pts) {
    if (!pts || !pts.length) return '';
    if (pts.length < 3) return 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + (pts.length === 1 ? 'l0.01 0' : '');
    let d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += 'Q' + f(pts[i][0]) + ' ' + f(pts[i][1]) + ' ' + f(mx) + ' ' + f(my); }
    const l = pts[pts.length - 1];
    return d + 'L' + f(l[0]) + ' ' + f(l[1]);
  }
  function inkHTML(el, ctx) {
    const sx = el.w / (el.iw || el.w || 1), sy = el.h / (el.ih || el.h || 1);
    let g = '';
    for (const s of el.strokes || []) g += '<path d="' + smooth(s.pts) + '" fill="none" stroke="' + col(s.c || 'tx1', ctx) + '" stroke-width="' + f(s.w || 2) + '"' + (s.hl ? ' stroke-opacity=".45" stroke-linecap="butt"' : ' stroke-linecap="round"') + ' stroke-linejoin="round"/>';
    return '<svg class="geo" width="' + f(el.w) + '" height="' + f(el.h) + '" viewBox="0 0 ' + f(el.w / sx) + ' ' + f(el.h / sy) + '" preserveAspectRatio="none">' + g + '</svg>';
  }
  function zoomHTML(el, ctx) {
    const d = ctx.d, target = d.slides.find((s) => s.id === el.target);
    let inner;
    if (!target || ctx.depth > 0) inner = '<div class="zph">' + (target ? 'Diapositiva ' + (d.slides.indexOf(target) + 1) : 'Zoom de diapositiva') + '</div>';
    else {
      const sx = el.w / d.size.w, sy = el.h / d.size.h;
      inner = '<div class="zin" style="width:' + d.size.w + 'px;height:' + d.size.h + 'px;transform:scale(' + f(sx * 1000) / 1000 + ',' + f(sy * 1000) / 1000 + ')">' + slideHTML(d, target, { mode: 'thumb', media: ctx.media, depth: ctx.depth + 1, inline: ctx.inline }) + '</div>';
    }
    return inner + geoSVG({ w: el.w, h: el.h, shape: 'rect', fill: null, line: el.line || { c: 'tx1+50', w: 1 }, fx: el.fx }, ctx, { noFill: true });
  }

  // ---------------------------------------------------------------- elemento
  const isEmptyText = (el) => !el.tx || (T.isEmpty(el.tx.paras) && el.tx.paras.length <= 1);
  function elHTML(el, ctx, master) {
    if (!el) return '';
    if (el.hidden && ctx.mode !== 'sel') return '';
    if (ctx.hide && ctx.hide.has(el.id)) return '';
    const emptyPh = el.ph && (el.ph.t === 'pic' ? true : isEmptyText(el));
    let inner = '';
    switch (el.type) {
      case 'shape':
        if (el.ph && el.ph.t === 'pic') inner = picPlaceholder(el, ctx);
        else {
          if ((el.fill && el.fill.t !== 'none') || el.line || el.fx) inner += geoSVG(el, ctx);
          inner += textBox(el, ctx);
          if (emptyPh && ctx.mode === 'edit' && ctx.editing !== el.id && el.ph.t === 'body' && !el.ph.st && ctx.slide && TH.layout(ctx.slide.layout).kind === 'content') inner += insertIcons();
        }
        break;
      case 'line': inner = lineSVG(el, ctx); break;
      case 'image': inner = imageHTML(el, ctx); break;
      case 'table': inner = tableHTML(el, ctx); break;
      case 'chart': inner = ((el.fill && el.fill.t !== 'none') || el.line ? geoSVG(Object.assign({}, el, { shape: 'rect' }), ctx) : '') + '<div class="chart">' + PR.chart.svg(el.chart, el.w, el.h, ctx.theme) + '</div>'; break;
      case 'group': inner = (el.els || []).map((c) => elHTML(c, ctx, master)).join(''); break;
      case 'icon': inner = iconHTML(el, ctx); break;
      case 'video': inner = videoHTML(el, ctx); break;
      case 'audio': inner = audioHTML(el, ctx); break;
      case 'ink': inner = inkHTML(el, ctx); break;
      case 'zoom': inner = zoomHTML(el, ctx); break;
      default: inner = '';
    }
    if (!inner && ctx.mode !== 'edit') return '';
    const tr = [];
    const r3 = el.fx && el.fx.rot3d;
    if (r3) tr.push('perspective(' + f(r3.p || 900) + 'px)');
    if (el.rot) tr.push('rotate(' + f(el.rot) + 'deg)');
    if (r3) tr.push('rotateX(' + f(r3.x || 0) + 'deg) rotateY(' + f(r3.y || 0) + 'deg)' + (r3.z ? ' rotateZ(' + f(r3.z) + 'deg)' : ''));
    let st = 'left:' + f(el.x) + 'px;top:' + f(el.y) + 'px;width:' + f(el.w) + 'px;height:' + f(el.h) + 'px';
    if (tr.length) st += ';transform:' + tr.join(' ');
    if (el.fx && el.fx.refl) st += ';' + reflectCss(el.fx.refl);
    const cls = 'el t-' + el.type + (el.ph ? ' ph ph-' + el.ph.t : '') + (master ? ' ms' : '') + (emptyPh && ctx.mode === 'edit' ? ' ph-empty' : '') + (el.link ? ' haslink' : '');
    const extra = (el.link ? ' data-link="' + attr(JSON.stringify(el.link)) + '"' : '') + (el.type === 'image' && el.alt && ctx.mode === 'show' ? ' role="img" aria-label="' + attr(el.alt) + '"' : '');
    return '<div class="' + cls + '" data-id="' + attr(el.id) + '"' + extra + ' style="' + attr(st) + '">' + inner + '</div>';
  }

  // ---------------------------------------------------------------- fondo, decoración y pie de página
  function bgHTML(fill, W, H, ctx) {
    const p = paint(fill || { t: 'solid', c: 'bg1' }, ctx, W, H);
    let body = '<rect width="' + W + '" height="' + H + '" fill="' + (fill && fill.t === 'img' ? '#ffffff' : p.fill === 'none' ? '#ffffff' : p.fill) + '"' + (p.op != null && fill.t !== 'img' ? ' fill-opacity="' + f(p.op) + '"' : '') + '/>';
    if (fill && fill.t === 'img') body += '<rect width="' + W + '" height="' + H + '" fill="' + p.fill + '"' + (fill.a != null && fill.a < 1 ? ' fill-opacity="' + f(fill.a) + '"' : '') + '/>';
    return '<svg class="bgl" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + (p.defs ? '<defs>' + p.defs + '</defs>' : '') + body + '</svg>';
  }
  function decoHTML(theme, L, W, H, ctx) {
    let out = '';
    for (const dc of TH.decoFor(theme, L.kind, L.deco)) {
      const el = { w: dc.w * W, h: dc.h * H, shape: dc.shape, adj: dc.adj, fill: dc.fill, line: dc.line || null };
      out += '<div class="deco" style="left:' + f(dc.x * W) + 'px;top:' + f(dc.y * H) + 'px;width:' + f(el.w) + 'px;height:' + f(el.h) + 'px">' + geoSVG(el, ctx) + '</div>';
    }
    return out;
  }
  function footerHTML(d, slide, kind, ctx) {
    const ft = d.footer;
    if (!ft || slide.noFooter || (ft.skipTitle && kind === 'title')) return '';
    const W = d.size.w, H = d.size.h, y = H * 0.9269, hh = H * 0.0532;
    const st = 'font-size:12px;font-family:' + PR.fontCss(TH.font('+mn', ctx.theme)) + ';color:' + col('tx1+45', ctx);
    const box = (x, w, al, text, kindName) => '<div class="ftr ftr-' + kindName + '" style="left:' + f(x) + 'px;top:' + f(y) + 'px;width:' + f(w) + 'px;height:' + f(hh) + 'px;text-align:' + al + ';' + st + '">' + esc(text) + '</div>';
    let out = '';
    if (ft.date) out += box(W * 0.06875, W * 0.225, 'left', ft.dateFixed || PR.dateText(new Date(), ft.dateFmt || 'long'), 'date');
    if (ft.text) out += box(W * 0.33125, W * 0.3375, 'center', ft.text, 'text');
    if (ft.num) out += box(W * 0.70625, W * 0.225, 'right', String(ctx.num + (d.firstNum ? d.firstNum - 1 : 0)), 'num');
    return out;
  }

  // ---------------------------------------------------------------- diapositiva
  function slideHTML(d, slide, opts) {
    opts = opts || {};
    const ctx = makeCtx(d, opts);
    ctx.slide = slide;
    ctx.num = opts.num || d.slides.indexOf(slide) + 1;
    ctx.theme = themeFor(d, slide);
    const L = TH.layout(slide.layout);
    const W = d.size.w, H = d.size.h;
    let html = '<div class="sl' + (ctx.theme.dark ? ' dark' : '') + (opts.cls ? ' ' + opts.cls : '') + '" data-slide="' + attr(slide.id) + '" style="width:' + W + 'px;height:' + H + 'px;font-family:' + attr(PR.fontCss(TH.font('+mn', ctx.theme))) + '">';
    html += bgHTML(slide.bg || TH.bgFor(ctx.theme, L.kind), W, H, ctx);
    if (!slide.hideMaster) {
      html += decoHTML(ctx.theme, L, W, H, ctx);
      for (const el of d.master.els || []) html += elHTML(el, ctx, true);
    }
    html += footerHTML(d, slide, L.kind, ctx);
    for (const el of slide.els) html += elHTML(el, ctx, false);
    html += '</div>';
    return html;
  }
  // un elemento suelto (para volver a dibujar solo lo que cambia en el lienzo)
  function oneElHTML(d, slide, el, opts) {
    const ctx = makeCtx(d, opts);
    ctx.slide = slide; ctx.num = d.slides.indexOf(slide) + 1; ctx.theme = themeFor(d, slide);
    return elHTML(el, ctx, false);
  }
  function textHTML(d, slide, el, paras, opts) {
    const ctx = makeCtx(d, opts);
    ctx.slide = slide; ctx.num = d.slides.indexOf(slide) + 1; ctx.theme = themeFor(d, slide);
    return parasHTML(paras, el, ctx, opts && opts.cell);
  }

  // ---------------------------------------------------------------- CSS del contenido de las diapositivas
  const CSS = [
    '.sl{position:relative;overflow:hidden;background:#fff;color:#000;line-height:1.2;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-kerning:normal;-webkit-font-smoothing:antialiased;letter-spacing:normal;word-spacing:normal;text-transform:none;font-weight:400;font-style:normal;white-space:normal}',
    '.sl *,.sl *::before,.sl *::after{box-sizing:border-box}',
    '.sl .bgl{position:absolute;left:0;top:0;display:block}',
    '.sl .deco,.sl .ftr{position:absolute;pointer-events:none}',
    '.sl .ftr{display:flex;align-items:center;white-space:nowrap;overflow:hidden;padding:0 7px}',
    '.sl .ftr-date{justify-content:flex-start}.sl .ftr-text{justify-content:center}.sl .ftr-num{justify-content:flex-end}',
    '.sl .el{position:absolute;transform-origin:50% 50%}',
    '.sl .geo{position:absolute;left:0;top:0;overflow:visible;display:block}',
    '.sl .defs{position:absolute;width:0;height:0;overflow:hidden}',
    '.sl .tx{position:absolute;display:flex;flex-direction:column;overflow:visible}',
    '.sl .va-t{justify-content:flex-start}.sl .va-m{justify-content:center}.sl .va-b{justify-content:flex-end}',
    '.sl .txi{outline:none;overflow-wrap:break-word;flex:none;min-width:1px}',
    '.sl .tx.nowrap .pa{white-space:pre}',
    '.sl .tx.v-vert .txi{writing-mode:vertical-rl;height:100%}',
    '.sl .tx.v-vert270 .txi{writing-mode:vertical-rl;transform:rotate(180deg);height:100%}',
    '.sl .tx.v-stack .txi{writing-mode:vertical-rl;text-orientation:upright;height:100%}',
    '.sl .pa{margin:0;padding:0;white-space:pre-wrap;tab-size:4;min-height:0}',
    '.sl .pa[data-bu]::before{content:attr(data-bu);display:inline-block;min-width:var(--hang,0px);padding-right:.35em;text-indent:0;color:var(--bc,inherit);font-family:var(--bf,inherit);font-size:var(--bsz,1em);font-weight:normal;font-style:normal;text-decoration:none;-webkit-text-fill-color:currentColor;vertical-align:baseline;white-space:pre}',
    '.sl .pa span{white-space:inherit}',
    '.sl .lnk{cursor:pointer}',
    '.sl .pic,.sl .fxw{position:absolute;left:0;top:0;width:100%;height:100%}',
    '.sl .pic{overflow:hidden}',
    '.sl .pic img{position:absolute;max-width:none;max-height:none;display:block;user-select:none;-webkit-user-drag:none}',
    '.sl .noimg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#eee;color:#888;font:12px sans-serif}',
    '.sl .tbl{position:absolute;left:0;top:0;border-collapse:collapse;table-layout:fixed;border-spacing:0}',
    '.sl .tbl td{padding:0;overflow:hidden;position:relative}',
    '.sl .tbl .cell{width:100%}',
    '.sl .chart{position:absolute;left:0;top:0;width:100%;height:100%}',
    '.sl .chart svg{display:block}',
    '.sl .vid,.sl .emb{position:absolute;left:0;top:0;width:100%;height:100%;border:0;background:#000;object-fit:contain}',
    '.sl .vph{position:absolute;inset:0;background:#000;display:flex;align-items:center;justify-content:center;color:#ccc;font:13px sans-serif;overflow:hidden}',
    '.sl .vph img{width:100%;height:100%;object-fit:cover}',
    '.sl .playb{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none}',
    '.sl .aud{display:none}',
    '.sl .zin{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}',
    '.sl .zph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#f2f2f2;color:#666;font:12px sans-serif}',
    '.sl .php{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#7f7f7f;font:13px "Segoe UI",sans-serif;text-align:center;padding:8px}',
    '.sl .php-b,.sl .ph-ins button{border:0;background:none;color:#8a8a8a;cursor:pointer;padding:4px;border-radius:4px;pointer-events:auto}',
    '.sl .php-b:hover,.sl .ph-ins button:hover{color:#c24e1b;background:rgba(194,78,27,.08)}',
    '.sl .ph-ins{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;grid-template-columns:repeat(3,auto);gap:4px;z-index:1}',
    '.sl.dark .php,.sl.dark .php-b,.sl.dark .ph-ins button{color:#cfcfcf}',
  ].join('\n');

  // ---------------------------------------------------------------- medidas (solo navegador)
  // tamaño de letra que hace caber el texto en su cuadro (Autoajuste: reducir texto al desbordar)
  function measureFit(elDom) {
    const tx = elDom && elDom.querySelector(':scope > .tx');
    const inner = tx && tx.firstElementChild;
    if (!inner) return 1;
    const avail = tx.clientHeight;
    tx.style.setProperty('--fs', '1');
    if (inner.scrollHeight <= avail + 0.5) return 1;
    let lo = 0.25, hi = 1;
    for (let k = 0; k < 7; k++) {
      const mid = (lo + hi) / 2;
      tx.style.setProperty('--fs', String(mid));
      if (inner.scrollHeight <= avail + 0.5) lo = mid; else hi = mid;
    }
    const v = Math.floor(lo * 40) / 40;
    tx.style.setProperty('--fs', String(v));
    return Math.max(0.25, v);
  }
  // alto que necesita el texto (Autoajuste: ajustar la forma al texto)
  function measureHeight(elDom, el) {
    const tx = elDom && elDom.querySelector(':scope > .tx');
    const inner = tx && tx.firstElementChild;
    if (!inner) return el.h;
    const ins = (el.tx && el.tx.ins) || [7.2, 3.6, 7.2, 3.6];
    return Math.ceil(inner.offsetHeight + ins[1] + ins[3]);
  }

  PR.render = {
    css: () => CSS, slideHTML, oneElHTML, textHTML, elHTML, paint, fillCss, geoSVG, lineSVG, linePath, lineEnds, themeFor, makeCtx,
    mediaURL, mediaSrc, measureFit, measureHeight, PATTERNS, PATTERN_NAMES, DASH_NAMES, HEAD_NAMES, ytId,
    // miniatura: la diapositiva escalada a un ancho dado
    thumb(d, slide, width, opts) {
      const k = width / d.size.w;
      return '<div class="thumbin" style="width:' + d.size.w + 'px;height:' + d.size.h + 'px;transform:scale(' + PR.round(k, 5) + ');transform-origin:0 0">' + slideHTML(d, slide, Object.assign({ mode: 'thumb' }, opts || {})) + '</div>';
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);

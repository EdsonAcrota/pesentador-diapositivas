/* PowerPoint (.pptx, .potx, .ppsx): escritura de la presentación en formato Office Open XML.
   Todo se escribe con propiedades explícitas (colores del tema como referencias, fuentes del tema,
   tamaños, sangrías, viñetas…) para que PowerPoint, Keynote, Google Presentaciones o LibreOffice
   muestren lo mismo que esta aplicación: tema, patrón y un diseño por cada diseño del programa,
   diapositivas, notas, comentarios, tablas, gráficos nativos, imágenes, vídeo y audio, iconos y
   tinta como formas libres, transiciones y animaciones (con sus identificadores de PowerPoint).
   Dentro del paquete (customXml) va además una copia exacta de la presentación con una huella de lo
   que se ve: al volver a abrirla aquí sin cambios externos se recupera todo tal cual.
   Este archivo también se carga en Node para las pruebas. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const TH = PR.themes, T = PR.text, X = PR.xml;
  const P = PR.pptx;
  const MAPS = P.MAPS;
  const esc = (s) => X.esc(s);
  const E = (v) => Math.round((+v || 0) * 12700);
  const deg = (v) => Math.round(((((+v || 0) % 360) + 360) % 360) * 60000);
  const ms = (s) => Math.max(0, Math.round((+s || 0) * 1000));
  const HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
  const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  const NSA = 'xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '"';
  const OD = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const RT = {
    slide: OD + 'slide', layout: OD + 'slideLayout', master: OD + 'slideMaster', notesMaster: OD + 'notesMaster', notesSlide: OD + 'notesSlide', theme: OD + 'theme',
    presProps: OD + 'presProps', viewProps: OD + 'viewProps', tableStyles: OD + 'tableStyles', cmAuthors: OD + 'commentAuthors', comments: OD + 'comments',
    image: OD + 'image', video: OD + 'video', audio: OD + 'audio', chart: OD + 'chart', hyperlink: OD + 'hyperlink', customXml: OD + 'customXml', customXmlProps: OD + 'customXmlProps',
    office: OD + 'officeDocument', app: OD + 'extended-properties', core: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
    media: 'http://schemas.microsoft.com/office/2007/relationships/media',
  };
  const PML = 'application/vnd.openxmlformats-officedocument.presentationml.';
  const CT = {
    slide: PML + 'slide+xml', layout: PML + 'slideLayout+xml', master: PML + 'slideMaster+xml', notesMaster: PML + 'notesMaster+xml', notesSlide: PML + 'notesSlide+xml',
    presProps: PML + 'presProps+xml', viewProps: PML + 'viewProps+xml', tableStyles: PML + 'tableStyles+xml', cmAuthors: PML + 'commentAuthors+xml', comments: PML + 'comments+xml',
    theme: 'application/vnd.openxmlformats-officedocument.theme+xml', chart: 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml',
    core: 'application/vnd.openxmlformats-package.core-properties+xml', app: 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
    itemProps: 'application/vnd.openxmlformats-officedocument.customXmlProperties+xml',
  };
  const MAIN = { pptx: PML + 'presentation.main+xml', potx: PML + 'template.main+xml', ppsx: PML + 'slideshow.main+xml' };
  const ZIP_MIME = { pptx: PML + 'presentation', potx: PML + 'template', ppsx: PML + 'slideshow' };
  // PNG transparente de 1×1 (marco de vídeo o audio cuando no hay otro)
  const PNG1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const SPEAKER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#4472c4" stroke="#2f528f" stroke-width=".8" stroke-linejoin="round"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="#2f528f" stroke-width="1.5" stroke-linecap="round"/></svg>';

  // ---------------------------------------------------------------- utilidades XML
  const A = (o) => { let s = ''; for (const k in o) { const v = o[k]; if (v == null || v === false) continue; s += ' ' + k + '="' + esc(v === true ? '1' : String(v)) + '"'; } return s; };
  const tag = (n, a, inner) => '<' + n + A(a || {}) + (inner == null || inner === '' ? '/>' : '>' + inner + '</' + n + '>');
  // identificador GUID estable a partir de una semilla
  function guid(seed) {
    const h = (s) => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619) >>> 0; return x.toString(16).padStart(8, '0'); };
    const s = String(seed), a = h(s), b = h(s + '#b'), c = h(s + '#c'), d = h(s + '#d');
    return ('{' + a + '-' + b.slice(0, 4) + '-4' + b.slice(5, 8) + '-8' + c.slice(1, 4) + '-' + c.slice(4, 8) + d + '}').toUpperCase();
  }
  function relTarget(from, to) {
    const a = from.split('/').slice(0, -1), b = to.split('/');
    let i = 0;
    while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
    return '../'.repeat(a.length - i) + b.slice(i).join('/');
  }
  class Rels {
    constructor(part) { this.part = part; this.list = []; this.map = new Map(); }
    add(type, target, external) {
      const t = external ? target : relTarget(this.part, target);
      const key = type + '|' + t + '|' + (external ? 1 : 0);
      if (this.map.has(key)) return this.map.get(key);
      const id = 'rId' + (this.list.length + 1);
      this.list.push({ id, type, t, external });
      this.map.set(key, id);
      return id;
    }
    get path() { if (!this.part) return '_rels/.rels'; const i = this.part.lastIndexOf('/'); return this.part.slice(0, i + 1) + '_rels/' + this.part.slice(i + 1) + '.rels'; }
    xml() { return HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + this.list.map((r) => '<Relationship Id="' + r.id + '" Type="' + r.type + '" Target="' + esc(r.t) + '"' + (r.external ? ' TargetMode="External"' : '') + '/>').join('') + '</Relationships>'; }
  }

  // ---------------------------------------------------------------- trazados SVG -> órdenes absolutas (M, L, C, Z)
  const q2c = (x0, y0, qx, qy, x, y) => ({ k: 'C', p: [x0 + (2 / 3) * (qx - x0), y0 + (2 / 3) * (qy - y0), x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y] });
  function arcToCubics(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
    if (x1 === x2 && y1 === y2) return [];
    if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
    rx = Math.abs(rx); ry = Math.abs(ry);
    const rad = (phi * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = cos * dx + sin * dy, y1p = -sin * dx + cos * dy;
    const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { const k = Math.sqrt(lam); rx *= k; ry *= k; }
    const rx2 = rx * rx, ry2 = ry * ry;
    const den = rx2 * y1p * y1p + ry2 * x1p * x1p;
    let co = den ? Math.sqrt(Math.max(0, (rx2 * ry2 - den) / den)) : 0;
    if (fa === fs) co = -co;
    const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
    const segs = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9));
    const step = dt / segs, k = (4 / 3) * Math.tan(step / 4);
    const pt = (px, py) => [cos * rx * px - sin * ry * py + cx, sin * rx * px + cos * ry * py + cy];
    const out = [];
    let a = t1;
    for (let s = 0; s < segs; s++) {
      const b = a + step, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const c1 = pt(ca - k * sa, sa + k * ca), c2 = pt(cb + k * sb, sb - k * cb), e = pt(cb, sb);
      out.push([c1[0], c1[1], c2[0], c2[1], e[0], e[1]]);
      a = b;
    }
    if (out.length) { out[out.length - 1][4] = x2; out[out.length - 1][5] = y2; }
    return out;
  }
  function svgCmds(d) {
    const s = String(d || ''), n = s.length, out = [];
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, pc = null, pq = null;
    const skip = () => { while (i < n && /[\s,]/.test(s[i])) i++; };
    const num = () => { skip(); const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(s.slice(i, i + 48)); if (!m) { i = n; return 0; } i += m[0].length; return +m[0]; };
    const flag = () => { skip(); const c = s[i]; if (c === '0' || c === '1') { i++; return c === '1'; } return !!num(); };
    while (i < n) {
      skip();
      if (i >= n) break;
      if (/[a-zA-Z]/.test(s[i])) cmd = s[i++];
      else if (!cmd) { i++; continue; }
      const rel = cmd >= 'a', C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
      let c2 = null, q = null;
      switch (C) {
        case 'Z': out.push({ k: 'Z' }); x = sx; y = sy; cmd = ''; break;
        case 'M': x = ox + num(); y = oy + num(); sx = x; sy = y; out.push({ k: 'M', p: [x, y] }); cmd = rel ? 'l' : 'L'; break;
        case 'L': x = ox + num(); y = oy + num(); out.push({ k: 'L', p: [x, y] }); break;
        case 'H': x = ox + num(); out.push({ k: 'L', p: [x, y] }); break;
        case 'V': y = oy + num(); out.push({ k: 'L', p: [x, y] }); break;
        case 'C': { const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num(); x = ox + num(); y = oy + num(); out.push({ k: 'C', p: [x1, y1, x2, y2, x, y] }); c2 = [x2, y2]; break; }
        case 'S': { const x1 = pc ? 2 * x - pc[0] : x, y1 = pc ? 2 * y - pc[1] : y; const x2 = ox + num(), y2 = oy + num(); x = ox + num(); y = oy + num(); out.push({ k: 'C', p: [x1, y1, x2, y2, x, y] }); c2 = [x2, y2]; break; }
        case 'Q': { const qx = ox + num(), qy = oy + num(), ex = ox + num(), ey = oy + num(); out.push(q2c(x, y, qx, qy, ex, ey)); x = ex; y = ey; q = [qx, qy]; break; }
        case 'T': { const qx = pq ? 2 * x - pq[0] : x, qy = pq ? 2 * y - pq[1] : y, ex = ox + num(), ey = oy + num(); out.push(q2c(x, y, qx, qy, ex, ey)); x = ex; y = ey; q = [qx, qy]; break; }
        case 'A': { const rx = num(), ry = num(), rot = num(), fa = flag(), fs = flag(), ex = ox + num(), ey = oy + num(); for (const c of arcToCubics(x, y, rx, ry, rot, fa, fs, ex, ey)) out.push({ k: 'C', p: c }); x = ex; y = ey; break; }
        default: cmd = ''; break;
      }
      pc = c2; pq = q;
    }
    return out;
  }
  // órdenes -> polilínea (para las trayectorias de movimiento)
  function flatten(cmds) {
    const pts = [];
    let x = 0, y = 0, sx = 0, sy = 0;
    for (const c of cmds) {
      if (c.k === 'M') { x = sx = c.p[0]; y = sy = c.p[1]; pts.push([x, y]); }
      else if (c.k === 'L') { x = c.p[0]; y = c.p[1]; pts.push([x, y]); }
      else if (c.k === 'C') {
        const [x1, y1, x2, y2, x3, y3] = c.p, x0 = x, y0 = y;
        for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; pts.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]); }
        x = x3; y = y3;
      } else if (c.k === 'Z') { x = sx; y = sy; pts.push([x, y]); }
    }
    return pts;
  }
  const scaleCmds = (cmds, kx, ky) => cmds.map((c) => (c.k === 'Z' ? c : { k: c.k, p: c.p.map((v, i) => v * (i % 2 ? ky : kx)) }));
  const polyCmds = (pts, kx, ky, closed) => { const out = pts.map((p, i) => ({ k: i ? 'L' : 'M', p: [p[0] * kx, p[1] * ky] })); if (closed && out.length > 2) out.push({ k: 'Z' }); return out; };
  // trazo de tinta suavizado como lo dibuja la aplicación (cuadráticas por los puntos medios)
  function inkCmds(pts, kx, ky) {
    const Q = (pts || []).map(([x, y]) => [x * kx, y * ky]);
    if (!Q.length) return [];
    const out = [{ k: 'M', p: Q[0] }];
    if (Q.length < 3) { for (let i = 1; i < Q.length; i++) out.push({ k: 'L', p: Q[i] }); if (Q.length === 1) out.push({ k: 'L', p: [Q[0][0] + 1, Q[0][1]] }); return out; }
    let cx = Q[0][0], cy = Q[0][1];
    for (let i = 1; i < Q.length - 1; i++) { const mx = (Q[i][0] + Q[i + 1][0]) / 2, my = (Q[i][1] + Q[i + 1][1]) / 2; out.push(q2c(cx, cy, Q[i][0], Q[i][1], mx, my)); cx = mx; cy = my; }
    out.push({ k: 'L', p: Q[Q.length - 1] });
    return out;
  }
  // geometría libre: paths [{cmds (en EMU), fill, stroke}]
  function custGeom(paths, W, H) {
    let pl = '';
    for (const p of paths) {
      let body = '';
      for (const c of p.cmds) {
        if (c.k === 'Z') { body += '<a:close/>'; continue; }
        let pts = '';
        for (let i = 0; i < c.p.length; i += 2) pts += '<a:pt x="' + Math.round(c.p[i]) + '" y="' + Math.round(c.p[i + 1]) + '"/>';
        body += c.k === 'M' ? '<a:moveTo>' + pts + '</a:moveTo>' : c.k === 'L' ? '<a:lnTo>' + pts + '</a:lnTo>' : '<a:cubicBezTo>' + pts + '</a:cubicBezTo>';
      }
      if (body) pl += tag('a:path', { w: Math.max(1, W), h: Math.max(1, H), fill: p.fill === false ? 'none' : null, stroke: p.stroke === false ? '0' : null }, body);
    }
    return '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst>' + pl + '</a:pathLst></a:custGeom>';
  }

  // ---------------------------------------------------------------- colores, rellenos, contornos y efectos
  const REF = /^(tx1|tx2|bg1|bg2|acc[1-6]|hlink|folHlink|dk1|lt1|dk2|lt2)([+-]\d+(?:\.\d+)?)?$/;
  const SCHEME_OUT = { acc1: 'accent1', acc2: 'accent2', acc3: 'accent3', acc4: 'accent4', acc5: 'accent5', acc6: 'accent6', tx1: 'tx1', bg1: 'bg1', tx2: 'tx2', bg2: 'bg2', dk1: 'dk1', lt1: 'lt1', dk2: 'dk2', lt2: 'lt2', hlink: 'hlink', folHlink: 'folHlink' };
  function clrXml(ref, a) {
    const al = a != null && a < 0.999 ? '<a:alpha val="' + Math.round(PR.clamp(a, 0, 1) * 100000) + '"/>' : '';
    const m = REF.exec(String(ref || ''));
    if (m) {
      let mods = '';
      if (m[2]) { const v = PR.clamp(parseFloat(m[2]), -100, 100); mods = v > 0 ? '<a:lumMod val="' + Math.round((100 - v) * 1000) + '"/><a:lumOff val="' + Math.round(v * 1000) + '"/>' : '<a:lumMod val="' + Math.round((100 + v) * 1000) + '"/>'; }
      return tag('a:schemeClr', { val: SCHEME_OUT[m[1]] }, mods + al);
    }
    return tag('a:srgbClr', { val: (PR.hex(ref) || '#000000').slice(1).toUpperCase() }, al);
  }
  const PAT_OUT = { pct10: 'pct10', pct25: 'pct25', pct50: 'pct50', horz: 'horz', vert: 'vert', dnDiag: 'dnDiag', upDiag: 'upDiag', cross: 'cross', diagCross: 'diagCross', dots: 'dotGrid', checker: 'smCheck', brick: 'horzBrick', zigzag: 'zigZag', wave: 'wave' };
  const DASHES = new Set(['dot', 'dash', 'lgDash', 'dashDot', 'lgDashDot', 'lgDashDotDot', 'sysDash', 'sysDot', 'sysDashDot', 'sysDashDotDot']);
  const HEADS = new Set(['triangle', 'stealth', 'diamond', 'oval', 'arrow']);
  const SZ3 = new Set(['sm', 'med', 'lg']);
  function lnXml(line, defCap) {
    if (!line || line.c === 'none' || line.w === 0) return '<a:ln><a:noFill/></a:ln>';
    const cap = line.cap || defCap;
    let inner = '<a:solidFill>' + clrXml(line.c || 'tx1', line.a) + '</a:solidFill>';
    if (line.dash && DASHES.has(line.dash)) inner += '<a:prstDash val="' + line.dash + '"/>';
    else if (line.dash) inner += '<a:prstDash val="dash"/>';
    if (line.join === 'round') inner += '<a:round/>'; else if (line.join === 'bevel') inner += '<a:bevel/>'; else if (line.join === 'miter') inner += '<a:miter lim="800000"/>';
    const end = (n, e) => (e && e.t && e.t !== 'none' ? tag(n, { type: HEADS.has(e.t) ? e.t : 'triangle', w: SZ3.has(e.w) ? e.w : 'med', len: SZ3.has(e.l) ? e.l : 'med' }) : '');
    inner += end('a:headEnd', line.head) + end('a:tailEnd', line.tail);
    return tag('a:ln', { w: E(line.w == null ? 1 : line.w), cap: cap === 'round' ? 'rnd' : cap === 'square' ? 'sq' : null }, inner);
  }
  function fxXml(fx) {
    if (!fx) return '';
    let lst = '';
    if (fx.glow) lst += '<a:glow rad="' + E(fx.glow.r || 8) + '">' + clrXml(fx.glow.c || 'acc1', fx.glow.a != null ? fx.glow.a : 0.6) + '</a:glow>';
    if (fx.shadow) { const s = fx.shadow; lst += tag('a:outerShdw', { blurRad: E(s.blur != null ? s.blur : 4), dist: E(s.dist != null ? s.dist : 3), dir: deg(s.ang != null ? s.ang : 45), algn: 'ctr', rotWithShape: '0' }, clrXml(s.c || '#000000', s.a != null ? s.a : 0.4)); }
    if (fx.refl) { const r = fx.refl; lst += tag('a:reflection', { blurRad: 6350, stA: Math.round((r.a != null ? r.a : 0.5) * 100000), endA: 300, endPos: Math.round((r.size || 50) * 1000), dist: E(r.dist || 0), dir: 5400000, sy: -100000, algn: 'bl', rotWithShape: '0' }); }
    if (fx.soft) lst += '<a:softEdge rad="' + E(fx.soft) + '"/>';
    let out = lst ? '<a:effectLst>' + lst + '</a:effectLst>' : '';
    const r3 = fx.rot3d && (fx.rot3d.x || fx.rot3d.y || fx.rot3d.z) ? fx.rot3d : null;
    if (r3 || fx.bevel) {
      out += '<a:scene3d><a:camera prst="' + (r3 ? 'perspectiveFront' : 'orthographicFront') + '">' + (r3 ? '<a:rot lat="' + deg(-(r3.x || 0)) + '" lon="' + deg(r3.y) + '" rev="' + deg(r3.z) + '"/>' : '') + '</a:camera><a:lightRig rig="threePt" dir="t"/></a:scene3d>';
      if (fx.bevel) out += '<a:sp3d><a:bevelT w="38100" h="38100"/></a:sp3d>';
    }
    return out;
  }
  function blipXml(r, inner) {
    const ext = r && r.svg ? '<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="' + r.svg + '"/></a:ext></a:extLst>' : '';
    const a = r && r.link ? { 'r:link': r.link } : { 'r:embed': r ? r.rid : '' };
    return tag('a:blip', a, (inner || '') + ext);
  }
  // relleno; box = tamaño de la forma (para recortar las imágenes que la cubren)
  async function fillXml(f, ctx, box, tagName) {
    if (!f || f.t === 'none') return '<a:noFill/>';
    if (f.t === 'solid') return !f.c || f.c === 'none' ? '<a:noFill/>' : '<a:solidFill>' + clrXml(f.c, f.a) + '</a:solidFill>';
    if (f.t === 'grad') {
      const stops = (f.stops || []).map((s) => '<a:gs pos="' + Math.round(PR.clamp(+s.p || 0, 0, 1) * 100000) + '">' + clrXml(s.c, s.a) + '</a:gs>').join('');
      if (!stops) return '<a:noFill/>';
      let shade;
      if (f.kind === 'radial') { const cx = f.cx != null ? f.cx : 50, cy = f.cy != null ? f.cy : 50; shade = '<a:path path="circle"><a:fillToRect l="' + Math.round(cx * 1000) + '" t="' + Math.round(cy * 1000) + '" r="' + Math.round((100 - cx) * 1000) + '" b="' + Math.round((100 - cy) * 1000) + '"/></a:path>'; }
      else shade = '<a:lin ang="' + deg(f.ang != null ? f.ang : 90) + '" scaled="0"/>';
      return '<a:gradFill rotWithShape="1"><a:gsLst>' + stops + '</a:gsLst>' + shade + '</a:gradFill>';
    }
    if (f.t === 'img') {
      const r = await ctx.pkg.imageRel(f.src, ctx.rels);
      if (!r) return '<a:noFill/>';
      const inner = f.a != null && f.a < 1 ? '<a:alphaModFix amt="' + Math.round(PR.clamp(f.a, 0, 1) * 100000) + '"/>' : '';
      const sz = ctx.pkg.size(f.src);
      let mode;
      if (f.tile) mode = '<a:tile tx="0" ty="0" sx="' + Math.round((sz ? (f.tw || 96) / (sz.w * 0.75) : 1) * 100000) + '" sy="' + Math.round((sz ? (f.th || 96) / (sz.h * 0.75) : 1) * 100000) + '" flip="none" algn="tl"/>';
      else {
        let crop = '';
        if (f.fit !== 'stretch' && sz && box && box.w > 0 && box.h > 0) {
          const ai = sz.w / sz.h, ab = box.w / box.h;
          if (ai > ab * 1.001) { const c = Math.round(((1 - ab / ai) / 2) * 100000); crop = '<a:srcRect l="' + c + '" r="' + c + '"/>'; }
          else if (ab > ai * 1.001) { const c = Math.round(((1 - ai / ab) / 2) * 100000); crop = '<a:srcRect t="' + c + '" b="' + c + '"/>'; }
        }
        mode = crop + '<a:stretch><a:fillRect/></a:stretch>';
      }
      const tn = tagName || 'a:blipFill';
      return '<' + tn + ' dpi="0" rotWithShape="1">' + blipXml(r, inner) + mode + '</' + tn + '>';
    }
    if (f.t === 'pat') return '<a:pattFill prst="' + (PAT_OUT[f.pat] || 'pct50') + '"><a:fgClr>' + clrXml(f.fg || 'tx1') + '</a:fgClr><a:bgClr>' + clrXml(f.bg || 'bg1') + '</a:bgClr></a:pattFill>';
    return '<a:noFill/>';
  }
  function prstXml(shape, adj) {
    const def = PR.shapes && PR.shapes.adj ? PR.shapes.adj(shape) : [];
    const names = MAPS.ADJ_NAMES[shape];
    let av = '';
    if (adj && adj.length) {
      const n = Math.max(def.length, adj.length);
      for (let i = 0; i < n; i++) {
        const v = adj[i] != null ? adj[i] : def[i];
        if (v == null || !isFinite(+v)) continue;
        const nm = names ? names[i] : n === 1 ? 'adj' : 'adj' + (i + 1);
        if (!nm) continue;
        for (const x of [].concat(nm)) av += '<a:gd name="' + x + '" fmla="val ' + Math.round(+v * 1000) + '"/>';
      }
    }
    return '<a:prstGeom prst="' + esc(shape || 'rect') + '">' + tag('a:avLst', null, av) + '</a:prstGeom>';
  }
  const xfrm = (el, name, noRot) => tag(name || 'a:xfrm', noRot ? {} : { rot: el.rot ? deg(el.rot) : null, flipH: el.flipH ? '1' : null, flipV: el.flipV ? '1' : null },
    '<a:off x="' + E(el.x) + '" y="' + E(el.y) + '"/><a:ext cx="' + E(Math.max(0, el.w)) + '" cy="' + E(Math.max(0, el.h)) + '"/>');

  // ---------------------------------------------------------------- texto
  const AL_OUT = { l: 'l', c: 'ctr', r: 'r', j: 'just', d: 'dist' };
  const U_OUT = { dbl: 'dbl', wavy: 'wavy', dot: 'dotted', dash: 'dash', heavy: 'heavy' };
  const DATE_FLD = { short: 'datetime1', full: 'datetime2', long: 'datetime3', chip: 'datetime5', month: 'datetime6' };
  function fontXml(f) {
    if (!f) return '';
    if (f === '+mj' || f === '+mn') return '<a:latin typeface="' + f + '-lt"/><a:ea typeface="' + f + '-ea"/><a:cs typeface="' + f + '-cs"/>';
    return '<a:latin typeface="' + esc(f) + '"/><a:cs typeface="' + esc(f) + '"/>';
  }
  const TXT_FX = {
    shadow: () => '<a:effectLst><a:outerShdw blurRad="38100" dist="25400" dir="2700000" algn="tl" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="35000"/></a:srgbClr></a:outerShdw></a:effectLst>',
    shadowHard: () => '<a:effectLst><a:outerShdw dist="38100" dir="2700000" algn="tl" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="45000"/></a:srgbClr></a:outerShdw></a:effectLst>',
    glow: () => '<a:effectLst><a:glow rad="63500">' + clrXml('acc2', 0.6) + '</a:glow></a:effectLst>',
    neon: () => '<a:effectLst><a:glow rad="101600">' + clrXml('acc1', 0.6) + '</a:glow></a:effectLst>',
    emboss: () => '<a:effectLst><a:outerShdw blurRad="12700" dist="12700" dir="2700000" algn="tl" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="45000"/></a:srgbClr></a:outerShdw></a:effectLst>',
    '3d': () => '<a:effectLst><a:outerShdw dist="63500" dir="2700000" algn="tl" rotWithShape="0">' + clrXml('acc2-45') + '</a:outerShdw></a:effectLst>',
    reflect: () => '<a:effectLst><a:reflection blurRad="6350" stA="40000" endA="300" endPos="50000" dist="0" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/></a:effectLst>',
  };
  function linkXml(lk, ctx, name) {
    if (!lk) return '';
    if (lk.url) { const u = /^[a-z][\w+.-]*:/i.test(lk.url) ? lk.url : 'https://' + lk.url; return tag(name, { 'r:id': ctx.rels.add(RT.hyperlink, u, true) }); }
    if (lk.slide) { const p = ctx.slidePath.get(lk.slide); return p ? tag(name, { 'r:id': ctx.rels.add(RT.slide, p), action: 'ppaction://hlinksldjump' }) : ''; }
    if (lk.act) { const j = MAPS.JUMP_OUT[lk.act]; return j ? tag(name, { 'r:id': '', action: 'ppaction://hlinkshowjump?jump=' + j }) : ''; }
    return '';
  }
  // propiedades efectivas de un fragmento -> <a:rPr> (o <a:endParaRPr>)
  function rPrXml(rs, ctx, name, link, explicitC) {
    const a = { lang: ctx.lang, sz: Math.round(PR.clamp(rs.sz || 18, 1, 4000) * 100), b: rs.b ? '1' : '0', i: rs.i ? '1' : '0' };
    if (rs.u) a.u = U_OUT[rs.u] || 'sng';
    if (rs.s) a.strike = rs.s === 'dbl' ? 'dblStrike' : 'sngStrike';
    if (rs.cap === 'all' || rs.cap === 'small') a.cap = rs.cap;
    if (rs.sp) a.spc = Math.round(rs.sp * 100);
    if (rs.bl) a.baseline = Math.round(rs.bl * 1000);
    a.dirty = '0';
    let inner = '';
    if (rs.ol && rs.ol.c) inner += '<a:ln w="' + E(rs.ol.w || 0.75) + '"><a:solidFill>' + clrXml(rs.ol.c) + '</a:solidFill></a:ln>';
    if (rs.c === 'none') inner += '<a:noFill/>';
    else if (rs.gf && rs.gf.a && rs.gf.b) inner += '<a:gradFill><a:gsLst><a:gs pos="0">' + clrXml(rs.gf.a) + '</a:gs><a:gs pos="100000">' + clrXml(rs.gf.b) + '</a:gs></a:gsLst><a:lin ang="' + deg(rs.gf.ang != null ? rs.gf.ang : 90) + '" scaled="0"/></a:gradFill>';
    else if (rs.c && (!link || explicitC)) inner += '<a:solidFill>' + clrXml(rs.c) + '</a:solidFill>';
    if (rs.fx && TXT_FX[rs.fx]) inner += TXT_FX[rs.fx]();
    if (rs.hl) inner += '<a:highlight>' + clrXml(rs.hl) + '</a:highlight>';
    inner += fontXml(rs.f);
    if (link) inner += link;
    return tag(name, a, inner);
  }
  function pPrXml(ps, bu) {
    const a = {};
    // sangrías siempre explícitas: si no, se heredarían las del patrón
    a.marL = E(ps.mar || 0);
    if (ps.lvl) a.lvl = PR.clamp(ps.lvl | 0, 0, 8);
    a.indent = -E(ps.hang || 0);
    a.algn = AL_OUT[ps.al] || 'l';
    let inner = '<a:lnSpc><a:spcPct val="' + Math.round(PR.clamp(ps.lh || 1, 0, 132) * 100000) + '"/></a:lnSpc>';
    inner += '<a:spcBef><a:spcPts val="' + Math.round(PR.clamp(ps.sb || 0, 0, 1584) * 100) + '"/></a:spcBef>';
    inner += '<a:spcAft><a:spcPts val="' + Math.round(PR.clamp(ps.sa || 0, 0, 1584) * 100) + '"/></a:spcAft>';
    if (!bu || bu.t === 'none') inner += '<a:buNone/>';
    else {
      if (bu.c) inner += '<a:buClr>' + clrXml(bu.c) + '</a:buClr>';
      if (bu.sz && Math.abs(bu.sz - 100) > 0.5) inner += '<a:buSzPct val="' + Math.round(PR.clamp(bu.sz, 25, 400) * 1000) + '"/>';
      if (bu.t === 'num') inner += '<a:buFont typeface="+mj-lt"/>' + tag('a:buAutoNum', { type: bu.s || 'arabicPeriod', startAt: bu.start > 1 ? bu.start : null });
      else inner += '<a:buFont typeface="' + esc(bu.f || 'Arial') + '"/>' + tag('a:buChar', { char: bu.ch || '•' });
    }
    return tag('a:pPr', a, inner);
  }
  // párrafos del modelo -> <a:p>…; cell = {c, b} del estilo de tabla
  function parasXml(paras, el, ctx, cell) {
    let out = '';
    for (const p of paras && paras.length ? paras : T.empty()) {
      const lvl = PR.clamp(p.lvl | 0, 0, 8);
      const base = TH.styleFor(ctx.theme, el, lvl);
      if (cell) { if (cell.c) base.c = cell.c; if (cell.b) base.b = true; }
      const ps = { lvl, al: p.al || base.al, mar: p.mar != null ? p.mar : base.mar, hang: p.hang != null ? p.hang : base.hang, lh: p.lh || base.lh, sb: p.sb != null ? p.sb : base.sb, sa: p.sa != null ? p.sa : base.sa };
      const bu = p.bu !== undefined ? p.bu : base.bu;
      let body = pPrXml(ps, bu);
      let last = { sz: base.sz, f: base.f, c: base.c, b: base.b, i: base.i };
      for (const r of p.runs || []) {
        const rs = Object.assign({ sz: base.sz, f: base.f, c: base.c, b: base.b, i: base.i }, r);
        last = rs;
        const link = r.link ? linkXml(r.link, ctx, 'a:hlinkClick') : '';
        if (r.fld) {
          const ty = r.fld === 'num' ? 'slidenum' : DATE_FLD[(ctx.d.footer && ctx.d.footer.dateFmt) || 'long'] || 'datetime3';
          const txt = r.fld === 'num' ? String(ctx.num || 1) : r.t || PR.dateText(new Date(), (ctx.d.footer && ctx.d.footer.dateFmt) || 'long');
          body += '<a:fld id="' + guid('fld' + ctx.part + (ctx.fldN = (ctx.fldN || 0) + 1)) + '" type="' + ty + '">' + rPrXml(rs, ctx, 'a:rPr', link, 'c' in r) + '<a:t>' + esc(txt) + '</a:t></a:fld>';
          continue;
        }
        const parts = String(r.t == null ? '' : r.t).split('\n');
        parts.forEach((t, k) => {
          if (k) body += '<a:br>' + rPrXml(rs, ctx, 'a:rPr', link, 'c' in r) + '</a:br>';
          if (t !== '' || parts.length === 1) body += '<a:r>' + rPrXml(rs, ctx, 'a:rPr', link, 'c' in r) + '<a:t>' + esc(t) + '</a:t></a:r>';
        });
      }
      body += rPrXml(last, ctx, 'a:endParaRPr', '', true);
      out += '<a:p>' + body + '</a:p>';
    }
    return out;
  }
  function bodyPrXml(tx) {
    const ins = tx.ins || [7.2, 3.6, 7.2, 3.6];
    const a = { wrap: tx.wrap === false ? 'none' : 'square', lIns: E(ins[0]), tIns: E(ins[1]), rIns: E(ins[2]), bIns: E(ins[3]), rtlCol: '0', anchor: { t: 't', m: 'ctr', b: 'b' }[tx.va || 't'] || 't' };
    if (tx.cols > 1) { a.numCol = Math.min(16, tx.cols | 0); a.spcCol = E(tx.colGap == null ? 18 : tx.colGap); }
    if (tx.vert) a.vert = tx.vert === 'vert270' ? 'vert270' : tx.vert === 'stack' ? 'wordArtVert' : 'vert';
    const fit = tx.fit === 'shrink' ? (tx.fs && tx.fs < 1 ? '<a:normAutofit fontScale="' + Math.round(PR.clamp(tx.fs, 0.25, 1) * 100000) + '"/>' : '<a:normAutofit/>') : tx.fit === 'resize' ? '<a:spAutoFit/>' : '<a:noAutofit/>';
    return tag('a:bodyPr', a, fit);
  }
  const txBody = (el, tx, ctx) => '<p:txBody>' + bodyPrXml(tx) + '<a:lstStyle/>' + parasXml(tx.paras, el, ctx) + '</p:txBody>';

  // ---------------------------------------------------------------- elementos
  function cNvPr(el, ctx, kind, def) {
    const id = ++ctx.nid;
    if (el.id && !ctx.spOf.has(el.id)) ctx.spOf.set(el.id, { spid: id, kind });
    return tag('p:cNvPr', { id, name: el.name || def + ' ' + (id - 1), descr: el.alt || null, hidden: el.hidden ? '1' : null }, el.link ? linkXml(el.link, ctx, 'a:hlinkClick') : '');
  }
  // atributos de <p:ph> según el diseño del modelo
  function phAttrs(t, i, st) {
    if (t === 'ctrTitle') return { type: 'ctrTitle' };
    if (t === 'title') return { type: 'title' };
    if (t === 'subTitle') return { type: 'subTitle', idx: i };
    if (t === 'pic') return { type: 'pic', idx: i };
    if (st) return { type: 'body', idx: i };
    return { idx: i };
  }
  function phTag(el, ctx) {
    if (!el.ph) return '';
    const L = ctx.layout;
    const d = L && L.ph.find((p) => p.i === el.ph.i && (p.t === el.ph.t || (/itle$/.test(p.t) && /itle$/.test(el.ph.t)) || (p.t !== 'pic' && el.ph.t !== 'pic' && !/itle$/.test(p.t) && !/itle$/.test(el.ph.t))));
    if (d) return tag('p:ph', phAttrs(d.t, d.i, d.st));
    const t = el.ph.t;
    return tag('p:ph', /itle$/.test(t) ? { type: 'title' } : { type: t === 'pic' ? 'pic' : t === 'subTitle' ? 'subTitle' : 'body', idx: 100 + (el.ph.i | 0) });
  }
  async function spXml(el, ctx) {
    const isPicPh = el.ph && el.ph.t === 'pic';
    const nv = '<p:nvSpPr>' + cNvPr(el, ctx, 'sp', el.ph ? 'Marcador' : el.txb ? 'CuadroTexto' : 'Forma') + tag('p:cNvSpPr', { txBox: el.txb ? '1' : null }, el.ph ? '<a:spLocks noGrp="1"/>' : '') + '<p:nvPr>' + phTag(el, ctx) + '</p:nvPr></p:nvSpPr>';
    let geom;
    if (el.shape === 'custom') {
      const W = E(el.w), H = E(el.h);
      const subs = el.paths && el.paths.length ? el.paths.map((pp) => ({ cmds: polyCmds(pp, W, H, true) })) : [{ cmds: polyCmds(el.pts || [], W, H, el.closed !== false), fill: el.closed !== false }];
      geom = custGeom(subs.filter((s) => s.cmds.length > 1), W, H);
    } else geom = prstXml(el.shape || 'rect', el.adj);
    const sp = '<p:spPr>' + xfrm(el) + geom + (await fillXml(el.fill, ctx, el)) + lnXml(el.line) + fxXml(el.fx) + '</p:spPr>';
    if (isPicPh) return '<p:sp>' + nv + sp + '</p:sp>';
    const tx = el.tx || { paras: T.empty(), va: el.ph ? 't' : 'm' };
    return '<p:sp>' + nv + sp + txBody(el, tx, ctx) + '</p:sp>';
  }
  function cxnXml(el, ctx) {
    const kind = el.shape || 'line';
    const geom = kind === 'elbow' ? prstXml('bentConnector3', [el.adj && el.adj[0] != null ? el.adj[0] : 50]) : kind === 'curve' ? prstXml('curvedConnector3') : prstXml('line');
    return '<p:cxnSp><p:nvCxnSpPr>' + cNvPr(el, ctx, 'cxn', 'Conector') + '<p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>' + xfrm(el) + geom + lnXml(el.line || { c: 'acc1', w: 1 }, 'round') + fxXml(el.fx) + '</p:spPr></p:cxnSp>';
  }
  async function picXml(el, ctx) {
    const r = await ctx.pkg.imageRel(el.src, ctx.rels);
    if (!r) return '';
    let inner = '';
    if (el.alpha != null && el.alpha < 1) inner += '<a:alphaModFix amt="' + Math.round(PR.clamp(el.alpha, 0, 1) * 100000) + '"/>';
    const ia = el.ia || {};
    if (ia.wash) inner += '<a:lum bright="70000" contrast="-70000"/>';
    else if (ia.br || ia.ct) inner += tag('a:lum', { bright: ia.br ? Math.round(ia.br * 1000) : null, contrast: ia.ct ? Math.round(ia.ct * 1000) : null });
    if (ia.gray) inner += '<a:grayscl/>';
    if (ia.bw) inner += '<a:biLevel thresh="50000"/>';
    if (ia.tint) inner += '<a:duotone><a:srgbClr val="000000"/>' + clrXml(ia.tint) + '</a:duotone>';
    const c = el.crop;
    const pc = (v) => (v ? Math.round(v * 100000) : null);
    const src = c && (c.l || c.t || c.r || c.b) ? tag('a:srcRect', { l: pc(c.l), t: pc(c.t), r: pc(c.r), b: pc(c.b) }) : '<a:srcRect/>';
    const geom = prstXml(el.shape && el.shape !== 'custom' ? el.shape : 'rect', el.adj);
    return '<p:pic><p:nvPicPr>' + cNvPr(el, ctx, 'pic', 'Imagen') + '<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr>' + (el.ph ? phTag(el, ctx) : '') + '</p:nvPr></p:nvPicPr><p:blipFill>' + blipXml(r, inner) + src + '<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xfrm(el) + geom + (el.line ? lnXml(el.line) : '') + fxXml(el.fx) + '</p:spPr></p:pic>';
  }
  async function mediaXml(el, ctx) {
    const audio = el.type === 'audio';
    let link = null, emb = null;
    if (el.embed && !audio) link = ctx.rels.add(RT.video, el.embed, true);
    else if (el.src) {
      const part = await ctx.pkg.part(el.src);
      if (part) { link = ctx.rels.add(audio ? RT.audio : RT.video, part.path); emb = ctx.rels.add(RT.media, part.path); }
      else if (/^https?:/i.test(el.src)) link = ctx.rels.add(audio ? RT.audio : RT.video, el.src, true);
    }
    if (!link) return '';
    const poster = (el.poster && (await ctx.pkg.imageRel(el.poster, ctx.rels))) || (await ctx.pkg.imageRel(audio ? '#speaker' : '#poster', ctx.rels));
    const nvPr = (audio ? '<a:audioFile r:link="' + link + '"/>' : '<a:videoFile r:link="' + link + '"/>') +
      (emb ? '<p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="' + emb + '"/></p:ext></p:extLst>' : '');
    return '<p:pic><p:nvPicPr>' + cNvPr(el, ctx, 'pic', audio ? 'Audio' : 'Vídeo') + '<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr>' + nvPr + '</p:nvPr></p:nvPicPr><p:blipFill>' + blipXml(poster) + '<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xfrm(el) + prstXml('rect') + '</p:spPr></p:pic>';
  }
  function iconXml(el, ctx) {
    const ic = PR.shapes && PR.shapes.icon ? PR.shapes.icon(el.ic) : null;
    const W = E(el.w), H = E(el.h);
    const cmds = scaleCmds(svgCmds(ic ? ic.d : 'M4 4h16v16H4z'), W / 24, H / 24);
    const c = (el.fill && el.fill.c) || el.c || 'tx1';
    const lw = ((el.sw || 1.6) * Math.min(el.w, el.h)) / 24;
    return '<p:sp><p:nvSpPr>' + cNvPr(el, ctx, 'sp', 'Icono') + '<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' + xfrm(el) + custGeom([{ cmds, fill: false }], W, H) + '<a:noFill/>' + lnXml({ c, w: lw, join: 'round' }, 'round') + fxXml(el.fx) + '</p:spPr></p:sp>';
  }
  function inkXml(el, ctx) {
    const strokes = (el.strokes || []).filter((s) => s.pts && s.pts.length);
    if (!strokes.length) return '';
    const W = E(el.w), H = E(el.h), kx = W / (el.iw || el.w || 1), ky = H / (el.ih || el.h || 1);
    const sx = el.w / (el.iw || el.w || 1), sy = el.h / (el.ih || el.h || 1);
    const ln = (s) => lnXml({ c: s.c || 'tx1', w: (s.w || 2) * Math.min(sx, sy), a: s.hl ? 0.45 : null, join: 'round' }, s.hl ? 'flat' : 'round');
    const same = strokes.every((s) => s.c === strokes[0].c && s.w === strokes[0].w && !!s.hl === !!strokes[0].hl);
    if (same) {
      return '<p:sp><p:nvSpPr>' + cNvPr(el, ctx, 'sp', 'Tinta') + '<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' + xfrm(el) + custGeom(strokes.map((s) => ({ cmds: inkCmds(s.pts, kx, ky), fill: false })), W, H) + '<a:noFill/>' + ln(strokes[0]) + '</p:spPr></p:sp>';
    }
    // trazos de distinto color o grosor: un grupo con una forma por trazo
    let kids = '';
    strokes.forEach((s, k) => {
      kids += '<p:sp><p:nvSpPr>' + tag('p:cNvPr', { id: ++ctx.nid, name: 'Trazo ' + (k + 1) }) + '<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + W + '" cy="' + H + '"/></a:xfrm>' + custGeom([{ cmds: inkCmds(s.pts, kx, ky), fill: false }], W, H) + '<a:noFill/>' + ln(s) + '</p:spPr></p:sp>';
    });
    return '<p:grpSp><p:nvGrpSpPr>' + cNvPr(el, ctx, 'grp', 'Tinta') + '<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>' + tag('a:xfrm', { rot: el.rot ? deg(el.rot) : null }, '<a:off x="' + E(el.x) + '" y="' + E(el.y) + '"/><a:ext cx="' + W + '" cy="' + H + '"/><a:chOff x="0" y="0"/><a:chExt cx="' + W + '" cy="' + H + '"/>') + '</p:grpSpPr>' + kids + '</p:grpSp>';
  }
  async function zoomXml(el, ctx) {
    const target = ctx.d.slides.find((s) => s.id === el.target);
    const link = target ? { slide: target.id } : null;
    let url = null;
    if (target && ctx.opts.raster) { try { url = await ctx.opts.raster(el, target); } catch (e) { url = null; } }
    if (url) return picXml(Object.assign({}, el, { type: 'image', src: ctx.pkg.addData(url), link, crop: null, ia: null, alpha: null, shape: 'rect', line: el.line || { c: 'tx1+50', w: 1 } }), ctx);
    const n = target ? ctx.d.slides.indexOf(target) + 1 : 0;
    const tx = { paras: [{ al: 'c', runs: [{ t: n ? 'Diapositiva ' + n : 'Zoom de diapositiva' }] }], va: 'm' };
    return spXml({ id: el.id, type: 'shape', shape: 'rect', name: el.name || 'Zoom', x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot, fill: { t: 'solid', c: 'bg2' }, line: el.line || { c: 'tx1+50', w: 1 }, link, txb: true, tx }, ctx);
  }
  async function grpXml(el, ctx) {
    const head = cNvPr(el, ctx, 'grp', 'Grupo');
    let kids = '';
    for (const c of el.els || []) kids += await elXml(c, ctx);
    if (!kids) return '';
    const W = E(el.w), H = E(el.h);
    return '<p:grpSp><p:nvGrpSpPr>' + head + '<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>' + tag('a:xfrm', { rot: el.rot ? deg(el.rot) : null }, '<a:off x="' + E(el.x) + '" y="' + E(el.y) + '"/><a:ext cx="' + W + '" cy="' + H + '"/><a:chOff x="0" y="0"/><a:chExt cx="' + W + '" cy="' + H + '"/>') + '</p:grpSpPr>' + kids + '</p:grpSp>';
  }
  const frame = (el, ctx, name, uri, data, locks) => '<p:graphicFrame><p:nvGraphicFramePr>' + cNvPr(el, ctx, 'gf', name) + '<p:cNvGraphicFramePr>' + (locks ? '<a:graphicFrameLocks noGrp="1"/>' : '') + '</p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' + xfrm(el, 'p:xfrm', true) + '<a:graphic><a:graphicData uri="' + uri + '">' + data + '</a:graphicData></a:graphic></p:graphicFrame>';
  async function tableXml(el, ctx) {
    const tb = el.tbl;
    if (!tb || !tb.rows || !tb.rows.length || !tb.cols || !tb.cols.length) return '';
    const st = tb.st || {}, nr = tb.rows.length, nc = tb.cols.length;
    // celdas cubiertas por una combinación
    const cover = new Map();
    tb.rows.forEach((row, r) => (row.cells || []).forEach((cell, c) => {
      if (!cell || cell.merged || !cell.span) return;
      const rs = cell.span[0] || 1, cs = cell.span[1] || 1;
      for (let i = r; i < Math.min(nr, r + rs); i++) for (let j = c; j < Math.min(nc, c + cs); j++) if (i !== r || j !== c) cover.set(i + ',' + j, { h: j > c, v: i > r });
    }));
    let rows = '';
    for (let r = 0; r < nr; r++) {
      const row = tb.rows[r];
      let cells = '';
      for (let c = 0; c < nc; c++) {
        const cell = (row.cells || [])[c] || { tx: { paras: T.empty() } };
        const s = TH.tableCell(st, r, c, nr, nc, ctx.theme);
        const cv = cover.get(r + ',' + c);
        const a = {};
        if (cv) { if (cv.h) a.hMerge = '1'; if (cv.v) a.vMerge = '1'; }
        else if (cell.span) { if (cell.span[1] > 1) a.gridSpan = Math.min(cell.span[1], nc - c); if (cell.span[0] > 1) a.rowSpan = Math.min(cell.span[0], nr - r); }
        const tx = cell.tx || { paras: T.empty() };
        const ins = tx.ins || [7.2, 3.6, 7.2, 3.6];
        const bd = Object.assign({}, s.bd || {}, cell.bd || {});
        let pr = '';
        for (const [k, t] of [['l', 'a:lnL'], ['r', 'a:lnR'], ['t', 'a:lnT'], ['b', 'a:lnB']]) {
          const b = bd[k];
          pr += b && b.w ? '<' + t + ' w="' + E(b.w) + '" cap="flat" cmpd="sng" algn="ctr"><a:solidFill>' + clrXml(b.c || 'tx1') + '</a:solidFill><a:prstDash val="' + (b.dash ? 'dash' : 'solid') + '"/><a:round/><a:headEnd type="none" w="med" len="med"/><a:tailEnd type="none" w="med" len="med"/></' + t + '>' : '<' + t + ' w="12700" cmpd="sng"><a:noFill/></' + t + '>';
        }
        const fill = cell.fill !== undefined ? cell.fill : s.fill ? Object.assign({ t: 'solid', c: s.fill }, s.fa != null ? { a: s.fa } : {}) : null;
        pr += await fillXml(fill, ctx, { w: tb.cols[c], h: row.h });
        cells += tag('a:tc', a, '<a:txBody><a:bodyPr/><a:lstStyle/>' + parasXml(tx.paras, el, ctx, { c: s.c, b: s.b }) + '</a:txBody>' + tag('a:tcPr', { marL: E(ins[0]), marR: E(ins[2]), marT: E(ins[1]), marB: E(ins[3]), anchor: tx.va === 'm' ? 'ctr' : tx.va === 'b' ? 'b' : 't' }, pr));
      }
      rows += '<a:tr h="' + E(Math.max(1, row.h || 20)) + '">' + cells + '</a:tr>';
    }
    const tbl = '<a:tbl>' + tag('a:tblPr', { firstRow: st.hdr !== false ? '1' : null, bandRow: st.band !== false ? '1' : null, lastRow: st.tot ? '1' : null, firstCol: st.first ? '1' : null, lastCol: st.last ? '1' : null, bandCol: st.bandCol ? '1' : null }, '<a:tableStyleId>' + MAPS.TBL_ID_OUT.none + '</a:tableStyleId>') +
      '<a:tblGrid>' + tb.cols.map((w) => '<a:gridCol w="' + E(w) + '"/>').join('') + '</a:tblGrid>' + rows + '</a:tbl>';
    const box = Object.assign({}, el, { w: tb.cols.reduce((x, y) => x + y, 0), h: tb.rows.reduce((x, y) => x + (y.h || 20), 0) });
    return frame(box, ctx, 'Tabla', 'http://schemas.openxmlformats.org/drawingml/2006/table', tbl, true);
  }
  async function chartElXml(el, ctx) {
    const n = ++ctx.pkg.charts;
    const path = 'ppt/charts/chart' + n + '.xml';
    ctx.pkg.files.push({ name: path, data: chartXml(el, ctx) });
    ctx.pkg.over.set('/' + path, CT.chart);
    const rid = ctx.rels.add(RT.chart, path);
    return frame(el, ctx, 'Gráfico', 'http://schemas.openxmlformats.org/drawingml/2006/chart', '<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="' + rid + '"/>');
  }
  async function elXml(el, ctx) {
    if (!el) return '';
    try {
      switch (el.type) {
        case 'shape': return await spXml(el, ctx);
        case 'line': return cxnXml(el, ctx);
        case 'image': return await picXml(el, ctx);
        case 'table': return await tableXml(el, ctx);
        case 'chart': return el.chart ? await chartElXml(el, ctx) : '';
        case 'group': return await grpXml(el, ctx);
        case 'icon': return iconXml(el, ctx);
        case 'video': case 'audio': return await mediaXml(el, ctx);
        case 'ink': return inkXml(el, ctx);
        case 'zoom': return await zoomXml(el, ctx);
        default: return '';
      }
    } catch (e) {
      ctx.warn('No se pudo exportar un objeto (' + el.type + '): ' + (e && e.message));
      return '';
    }
  }

  // ---------------------------------------------------------------- gráficos
  function chartXml(el, ctx) {
    const ch = el.chart, kind = ch.kind || 'col';
    const series = (ch.series || []).filter(Boolean);
    const cats = (ch.cats || []).map((c) => (c == null ? '' : String(c)));
    const pie = kind === 'pie' || kind === 'doughnut';
    const colLetter = (i) => { let s = '', n = i + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
    const sColor = (i) => (series[i] && series[i].c) || 'acc' + ((i % 6) + 1) + (Math.floor(i / 6) === 1 ? '-25' : Math.floor(i / 6) === 2 ? '+40' : Math.floor(i / 6) >= 3 ? '-50' : '');
    const nCat = Math.max(cats.length, ...series.map((s) => (s.v || []).length), 0);
    const strRef = (f, vals) => '<c:strRef><c:f>' + f + '</c:f><c:strCache><c:ptCount val="' + vals.length + '"/>' + vals.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + esc(v) + '</c:v></c:pt>').join('') + '</c:strCache></c:strRef>';
    const numRef = (f, vals) => '<c:numRef><c:f>' + f + '</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + vals.length + '"/>' + vals.map((v, i) => (v == null || v === '' || !isFinite(+v) ? '' : '<c:pt idx="' + i + '"><c:v>' + +v + '</c:v></c:pt>')).join('') + '</c:numCache></c:numRef>';
    const catVals = Array.from({ length: nCat }, (_, i) => (cats[i] != null ? cats[i] : String(i + 1)));
    const catRef = 'Hoja1!$A$2:$A$' + (nCat + 1);
    const rich = (text, sz, b, rot) => '<c:tx><c:rich>' + tag('a:bodyPr', { rot: rot || null, vert: rot ? 'horz' : null }) + '<a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + sz + '" b="' + (b ? 1 : 0) + '"/></a:pPr><a:r><a:rPr lang="' + ctx.lang + '" sz="' + sz + '" b="' + (b ? 1 : 0) + '"/><a:t>' + esc(text) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/>';
    const labels = ch.labels ? '<c:dLbls><c:showLegendKey val="0"/><c:showVal val="' + (pie && ch.labelPct ? 0 : 1) + '"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="' + (pie && ch.labelPct ? 1 : 0) + '"/><c:showBubbleSize val="0"/>' + (pie ? '<c:showLeaderLines val="1"/>' : '') + '</c:dLbls>'
      : '<c:dLbls><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>';
    const lineLike = kind === 'line' || kind === 'radar' || kind === 'scatter';
    const serXml = (s, i) => {
      const col = colLetter(i + 1);
      let x = '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/><c:tx>' + strRef('Hoja1!$' + col + '$1', [s.n || 'Serie ' + (i + 1)]) + '</c:tx>';
      const c = clrXml(sColor(i));
      if (pie) x += '<c:spPr><a:ln w="19050"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:ln></c:spPr>';
      else if (kind === 'scatter') x += '<c:spPr><a:ln w="25400"><a:noFill/></a:ln></c:spPr>';
      else if (lineLike) x += '<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill>' + c + '</a:solidFill><a:round/></a:ln></c:spPr>';
      else x += '<c:spPr><a:solidFill>' + c + '</a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>';
      if (kind === 'col' || kind === 'bar') x += '<c:invertIfNegative val="0"/>';
      if (kind === 'line' || kind === 'radar' || kind === 'scatter') x += (kind === 'scatter' || ch.markers) ? '<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr><a:solidFill>' + c + '</a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:marker>' : '<c:marker><c:symbol val="none"/></c:marker>';
      if (pie) for (let k = 0; k < nCat; k++) { const pc = (ch.pointColors && ch.pointColors[k]) || 'acc' + ((k % 6) + 1) + (Math.floor(k / 6) === 1 ? '-25' : Math.floor(k / 6) === 2 ? '+40' : Math.floor(k / 6) >= 3 ? '-50' : ''); x += '<c:dPt><c:idx val="' + k + '"/><c:bubble3D val="0"/><c:spPr><a:solidFill>' + clrXml(pc) + '</a:solidFill><a:ln w="19050"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:ln></c:spPr></c:dPt>'; }
      const vals = Array.from({ length: nCat }, (_, k) => (s.v || [])[k]);
      const vRef = 'Hoja1!$' + col + '$2:$' + col + '$' + (nCat + 1);
      if (kind === 'scatter') {
        const xs = Array.from({ length: nCat }, (_, k) => (s.xs && s.xs[k] != null ? s.xs[k] : +catVals[k] || k + 1));
        x += '<c:xVal>' + numRef(catRef, xs) + '</c:xVal><c:yVal>' + numRef(vRef, vals) + '</c:yVal><c:smooth val="' + (ch.smooth ? 1 : 0) + '"/>';
      } else {
        x += '<c:cat>' + strRef(catRef, catVals) + '</c:cat><c:val>' + numRef(vRef, vals) + '</c:val>';
        if (kind === 'line') x += '<c:smooth val="' + (ch.smooth ? 1 : 0) + '"/>';
      }
      return x + '</c:ser>';
    };
    const sers = series.map(serXml).join('');
    const ax1 = 50010, ax2 = 50020;
    const axIds = '<c:axId val="' + ax1 + '"/><c:axId val="' + ax2 + '"/>';
    const stack = ch.stack === 'stack' ? 'stacked' : ch.stack === 'pct' ? 'percentStacked' : null;
    let group;
    switch (kind) {
      case 'bar': case 'col': {
        const gw = ch.gap != null ? Math.round(PR.clamp(ch.gap / Math.max(0.01, 1 - ch.gap), 0, 5) * 100) : 150;
        group = '<c:barChart><c:barDir val="' + (kind === 'bar' ? 'bar' : 'col') + '"/><c:grouping val="' + (stack || 'clustered') + '"/><c:varyColors val="0"/>' + sers + labels + '<c:gapWidth val="' + gw + '"/>' + (stack ? '<c:overlap val="100"/>' : '<c:overlap val="-20"/>') + axIds + '</c:barChart>';
        break;
      }
      case 'line': group = '<c:lineChart><c:grouping val="' + (stack || 'standard') + '"/><c:varyColors val="0"/>' + sers + labels + '<c:marker val="1"/>' + axIds + '</c:lineChart>'; break;
      case 'area': group = '<c:areaChart><c:grouping val="' + (stack || 'standard') + '"/><c:varyColors val="0"/>' + sers + labels + axIds + '</c:areaChart>'; break;
      case 'pie': group = '<c:pieChart><c:varyColors val="1"/>' + sers + labels + '<c:firstSliceAng val="0"/></c:pieChart>'; break;
      case 'doughnut': group = '<c:doughnutChart><c:varyColors val="1"/>' + sers + labels + '<c:firstSliceAng val="0"/><c:holeSize val="' + Math.round(PR.clamp(ch.hole || 0.5, 0.1, 0.9) * 100) + '"/></c:doughnutChart>'; break;
      case 'scatter': group = '<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/>' + sers + labels + axIds + '</c:scatterChart>'; break;
      case 'radar': group = '<c:radarChart><c:radarStyle val="' + (ch.filled ? 'filled' : 'marker') + '"/><c:varyColors val="0"/>' + sers + labels + axIds + '</c:radarChart>'; break;
      default: group = '<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>' + sers + labels + '<c:gapWidth val="150"/>' + axIds + '</c:barChart>';
    }
    const axTxt = '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1100">' + '<a:solidFill>' + clrXml('tx1+35') + '</a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="' + ctx.lang + '"/></a:p></c:txPr>';
    const axLine = '<c:spPr><a:noFill/><a:ln w="9525"><a:solidFill>' + clrXml('tx1+75') + '</a:solidFill></a:ln></c:spPr>';
    const grid = ch.grid !== false ? '<c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill>' + clrXml('tx1+85') + '</a:solidFill></a:ln></c:spPr></c:majorGridlines>' : '';
    const ax = ch.axis || {};
    const axTitle = (t, rot) => (t ? '<c:title>' + rich(t, 1100, false, rot) + '</c:title>' : '');
    let axes = '';
    if (kind === 'scatter') {
      axes = '<c:valAx><c:axId val="' + ax1 + '"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>' + axTitle(ax.x) + '<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' + axLine + axTxt + '<c:crossAx val="' + ax2 + '"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>' +
        '<c:valAx><c:axId val="' + ax2 + '"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/>' + grid + axTitle(ax.y, -5400000) + '<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>' + axTxt + '<c:crossAx val="' + ax1 + '"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>';
    } else if (!pie) {
      const horiz = kind === 'bar';
      axes = '<c:catAx><c:axId val="' + ax1 + '"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="' + (horiz ? 'l' : 'b') + '"/>' + axTitle(ax.x, horiz ? -5400000 : null) + '<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' + axLine + axTxt + '<c:crossAx val="' + ax2 + '"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
        '<c:valAx><c:axId val="' + ax2 + '"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="' + (kind === 'radar' ? 1 : 0) + '"/><c:axPos val="' + (horiz ? 'b' : 'l') + '"/>' + grid + axTitle(ax.y, horiz ? null : -5400000) + '<c:numFmt formatCode="' + (ch.stack === 'pct' ? '0%' : 'General') + '" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>' + axTxt + '<c:crossAx val="' + ax1 + '"/><c:crosses val="autoZero"/><c:crossBetween val="' + (kind === 'area' ? 'midCat' : 'between') + '"/></c:valAx>';
    }
    const title = ch.title ? '<c:title>' + rich(ch.title, 1600, false) + '</c:title><c:autoTitleDeleted val="0"/>' : '<c:autoTitleDeleted val="1"/>';
    const lg = ch.legend == null ? 'b' : ch.legend;
    const legend = lg && lg !== 'none' ? '<c:legend><c:legendPos val="' + ({ b: 'b', t: 't', l: 'l', r: 'r' }[lg] || 'b') + '"/><c:overlay val="0"/>' + axTxt.replace('sz="1100"', 'sz="1200"') + '</c:legend>' : '';
    let space = '';
    if (el.fill && el.fill.t === 'solid') space += '<a:solidFill>' + clrXml(el.fill.c, el.fill.a) + '</a:solidFill>';
    else space += '<a:noFill/>';
    space += el.line ? lnXml(el.line) : '<a:ln><a:noFill/></a:ln>';
    return HDR + '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '"><c:date1904 val="0"/><c:lang val="' + ctx.lang + '"/><c:roundedCorners val="0"/>' +
      '<c:chart>' + title + '<c:plotArea><c:layout/>' + group + axes + '</c:plotArea>' + legend + '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
      '<c:spPr>' + space + '</c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200"><a:solidFill>' + clrXml('tx1+25') + '</a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:pPr><a:endParaRPr lang="' + ctx.lang + '"/></a:p></c:txPr></c:chartSpace>';
  }

  // ---------------------------------------------------------------- transiciones
  const TRANS_OUT = {
    fade: [null, '<p:fade/>'], push: [null, (d) => '<p:push dir="' + d + '"/>'], wipe: [null, (d) => '<p:wipe dir="' + d + '"/>'],
    split: [null, (d, o) => '<p:split orient="' + o + '" dir="out"/>'], cover: [null, (d) => '<p:cover dir="' + d + '"/>'], uncover: [null, (d) => '<p:pull dir="' + d + '"/>'],
    shape: [null, '<p:circle/>'], zoom: [null, '<p:zoom/>'], dissolve: [null, '<p:dissolve/>'], clock: [null, '<p:wheel spokes="1"/>'],
    reveal: ['p14', (d) => '<p14:reveal dir="' + (d === 'r' ? 'r' : 'l') + '"/>'], ripple: ['p14', '<p14:ripple/>'], flip: ['p14', (d) => '<p14:flip dir="' + (d === 'r' ? 'r' : 'l') + '"/>'],
    cube: ['p14', (d) => '<p14:prism dir="' + (d === 'r' ? 'r' : 'l') + '"/>'], gallery: ['p14', (d) => '<p14:gallery dir="' + (d === 'r' ? 'r' : 'l') + '"/>'], vortex: ['p14', '<p14:vortex dir="r"/>'],
    curtains: ['p15', '<p15:prstTrans prst="curtains"/>'], fall: ['p15', '<p15:prstTrans prst="fallOver"/>'], morph: ['p159', '<p159:morph option="byObject"/>'],
  };
  const TNS = { p14: 'http://schemas.microsoft.com/office/powerpoint/2010/main', p15: 'http://schemas.microsoft.com/office/powerpoint/2012/main', p159: 'http://schemas.microsoft.com/office/powerpoint/2015/09/main' };
  function transXml(s) {
    const tr = s.trans && s.trans.fx && s.trans.fx !== 'none' ? s.trans : null;
    const adv = s.advance || {};
    const at = { advClick: adv.click === false ? '0' : null, advTm: adv.after != null && adv.after >= 0 ? ms(adv.after) : null };
    if (!tr) return at.advClick || at.advTm != null ? tag('p:transition', at) : '';
    const def = TRANS_OUT[tr.fx] || TRANS_OUT.fade;
    const dur = tr.dur != null ? tr.dur : 0.7;
    const spd = dur < 0.6 ? 'fast' : dur < 0.9 ? 'med' : 'slow';
    const dir = MAPS.TDIR_OUT[tr.dir] || (tr.dir === 'l' ? 'r' : tr.dir === 'r' ? 'l' : 'u');
    const body = typeof def[1] === 'function' ? def[1](dir, tr.dir === 'h' ? 'horz' : 'vert') : def[1];
    const ns = def[0];
    const fall = ns ? '<p:fade/>' : body;
    const choice = '<mc:Choice xmlns:p14="' + TNS.p14 + '"' + (ns && ns !== 'p14' ? ' xmlns:' + ns + '="' + TNS[ns] + '"' : '') + ' Requires="' + (ns || 'p14') + '">' + tag('p:transition', Object.assign({ spd, 'p14:dur': ms(dur) }, at), body) + '</mc:Choice>';
    return '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">' + choice + '<mc:Fallback>' + tag('p:transition', Object.assign({ spd }, at), fall) + '</mc:Fallback></mc:AlternateContent>';
  }

  // ---------------------------------------------------------------- animaciones
  const OFF = { b: ['#ppt_x', '1+#ppt_h/2'], t: ['#ppt_x', '0-#ppt_h/2'], l: ['0-#ppt_w/2', '#ppt_y'], r: ['1+#ppt_w/2', '#ppt_y'], bl: ['0-#ppt_w/2', '1+#ppt_h/2'], br: ['1+#ppt_w/2', '1+#ppt_h/2'], tl: ['0-#ppt_w/2', '0-#ppt_h/2'], tr: ['1+#ppt_w/2', '0-#ppt_h/2'] };
  const WIPE_IN = { b: 'up', t: 'down', l: 'right', r: 'left' }, WIPE_OUT = { b: 'down', t: 'up', l: 'left', r: 'right' };
  const PATHS_FB = { down: 'M0 0L0 140', up: 'M0 0L0 -140', left: 'M0 0L-180 0', right: 'M0 0L180 0' };
  function findEl(els, id) { for (const e of els || []) { if (e.id === id) return e; if (e.type === 'group') { const r = findEl(e.els, id); if (r) return r; } } return null; }
  function motionPath(a, W, H) {
    let pts;
    if (a.fx === 'custom' && a.pts && a.pts.length > 1) pts = a.pts.map((p) => [p[0], p[1]]);
    else {
      const list = PR.anim && PR.anim.PATHS;
      const p = list && list.find((x) => x.id === a.fx);
      pts = flatten(svgCmds((p && p.d) || PATHS_FB[a.fx] || 'M0 0L0 100'));
    }
    const sc = a.amt ? a.amt / 100 : 1;
    pts = pts.map((p) => [p[0] * sc, p[1] * sc]);
    if (a.rev && pts.length) { const last = pts[pts.length - 1]; pts = pts.reverse().map((p) => [p[0] - last[0], p[1] - last[1]]); }
    if (pts.length < 2) pts = [[0, 0], [0, 100]];
    return 'M ' + pts.map((p, i) => (i ? 'L ' : '') + PR.round(p[0] / W, 5) + ' ' + PR.round(p[1] / H, 5)).join(' ') + ' E';
  }
  function timingXml(s, ctx) {
    const W = ctx.d.size.w, H = ctx.d.size.h, spOf = ctx.spOf;
    const anims = (s.anims || []).filter((a) => a && spOf.has(a.el));
    if (!anims.length) return '';
    const grp = new Map(), bld = new Map();
    const expand = (list) => {
      const out = [];
      for (const a of list) {
        const t = spOf.get(a.el), el = findEl(s.els, a.el);
        const g = grp.get(a.el) || 0;
        grp.set(a.el, g + 1);
        const np = a.byPara && el && el.tx && el.tx.paras ? Math.max(1, Math.min(a.paras || el.tx.paras.length, el.tx.paras.length)) : 0;
        if (t.kind === 'sp') bld.set(t.spid + ':' + g, tag('p:bldP', { spid: t.spid, grpId: g, build: np ? 'p' : null, animBg: !np && el && el.type === 'shape' && !el.ph ? '1' : null }));
        else if (t.kind === 'gf') bld.set(t.spid + ':' + g, '<p:bldGraphic spid="' + t.spid + '" grpId="' + g + '"><p:bldAsOne/></p:bldGraphic>');
        if (np) for (let k = 0; k < np; k++) out.push({ a, spid: t.spid, grpId: g, para: k, start: k ? 'after' : a.start || 'click', delay: k ? 0 : a.delay || 0 });
        else out.push({ a, spid: t.spid, grpId: g, para: null, start: a.start || 'click', delay: a.delay || 0 });
      }
      return out;
    };
    const tgt = (spid, para) => '<p:tgtEl><p:spTgt spid="' + spid + '">' + (para != null ? '<p:txEl><p:pRg st="' + para + '" end="' + para + '"/></p:txEl>' : '') + '</p:spTgt></p:tgtEl>';
    const bh = (tg, d, names, extra, ctn) => '<p:cBhvr' + (extra || '') + '>' + tag('p:cTn', Object.assign({ id: '§', dur: d, fill: 'hold' }, ctn || {})) + tg + (names ? '<p:attrNameLst>' + names.map((n) => '<p:attrName>' + n + '</p:attrName>').join('') + '</p:attrNameLst>' : '') + '</p:cBhvr>';
    const setV = (tg, v, at) => '<p:set><p:cBhvr><p:cTn id="§" dur="1" fill="hold"><p:stCondLst><p:cond delay="' + (at || 0) + '"/></p:stCondLst></p:cTn>' + tg + '<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="' + v + '"/></p:to></p:set>';
    const effect = (tg, tr, filter, d) => '<p:animEffect transition="' + tr + '" filter="' + filter + '">' + bh(tg, d) + '</p:animEffect>';
    const anim = (tg, at, from, to, d) => '<p:anim calcmode="lin" valueType="num">' + bh(tg, d, [at], ' additive="base"') + '<p:tavLst><p:tav tm="0"><p:val><p:strVal val="' + from + '"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="' + to + '"/></p:val></p:tav></p:tavLst></p:anim>';
    const scaleIn = (tg, d, k) => anim(tg, 'ppt_w', k + '*#ppt_w', '#ppt_w', d) + anim(tg, 'ppt_h', k + '*#ppt_h', '#ppt_h', d);
    const scaleOut = (tg, d, k) => anim(tg, 'ppt_w', '#ppt_w', k + '*#ppt_w', d) + anim(tg, 'ppt_h', '#ppt_h', k + '*#ppt_h', d);
    const effectXml = (e, nodeType) => {
      const a = e.a, tg = tgt(e.spid, e.para), dir = a.dir;
      const d = Math.max(1, ms(a.dur != null ? a.dur : 0.5));
      let id = 0, sub = 0, body = '';
      const cls = { in: 'entr', out: 'exit', em: 'emph', path: 'path' }[a.kind] || 'entr';
      if (a.kind === 'in') {
        id = MAPS.ENTR_OUT[a.fx] || 10;
        body = setV(tg, 'visible');
        switch (a.fx) {
          case 'appear': break;
          case 'flyIn': { const o = OFF[dir] || OFF.b; sub = MAPS.SUB_OUT[dir || 'b'] || 4; body += anim(tg, 'ppt_x', o[0], '#ppt_x', d) + anim(tg, 'ppt_y', o[1], '#ppt_y', d); break; }
          case 'floatIn': if (dir === 't') id = 47; body += effect(tg, 'in', 'fade', d) + anim(tg, 'ppt_y', dir === 't' ? '#ppt_y-.1' : '#ppt_y+.1', '#ppt_y', d); break;
          case 'split': sub = dir === 'h' ? 26 : 21; body += effect(tg, 'in', dir === 'h' ? 'barn(inHorizontal)' : 'barn(inVertical)', d); break;
          case 'wipe': sub = MAPS.SUB_OUT[dir || 'b'] || 4; body += effect(tg, 'in', 'wipe(' + (WIPE_IN[dir] || 'up') + ')', d); break;
          case 'shape': sub = 16; body += effect(tg, 'in', 'circle(in)', d); break;
          case 'wheel': sub = 1; body += effect(tg, 'in', 'wheel(1)', d); break;
          case 'randomBars': sub = 10; body += effect(tg, 'in', 'randombar(horizontal)', d); break;
          case 'growTurn': case 'zoom': case 'swivel': body += effect(tg, 'in', 'fade', d) + scaleIn(tg, d, 0); break;
          case 'expand': body += effect(tg, 'in', 'fade', d) + scaleIn(tg, d, 0.7); break;
          case 'bounce': body += effect(tg, 'in', 'fade', d) + anim(tg, 'ppt_y', '#ppt_y-.25', '#ppt_y', d); break;
          case 'rise': body += effect(tg, 'in', 'fade', d) + anim(tg, 'ppt_y', '#ppt_y+.1', '#ppt_y', d); break;
          default: body += effect(tg, 'in', 'fade', d);
        }
      } else if (a.kind === 'out') {
        id = MAPS.EXIT_OUT[a.fx] || 10;
        switch (a.fx) {
          case 'disappear': break;
          case 'flyOut': { const o = OFF[dir] || OFF.b; sub = MAPS.SUB_OUT[dir || 'b'] || 4; body += anim(tg, 'ppt_x', '#ppt_x', o[0], d) + anim(tg, 'ppt_y', '#ppt_y', o[1], d); break; }
          case 'floatOut': if (dir === 'b') id = 47; body += effect(tg, 'out', 'fade', d) + anim(tg, 'ppt_y', '#ppt_y', dir === 'b' ? '#ppt_y+.1' : '#ppt_y-.1', d); break;
          case 'split': sub = dir === 'h' ? 42 : 37; body += effect(tg, 'out', dir === 'h' ? 'barn(outHorizontal)' : 'barn(outVertical)', d); break;
          case 'wipe': sub = MAPS.SUB_OUT[dir || 'b'] || 4; body += effect(tg, 'out', 'wipe(' + (WIPE_OUT[dir] || 'down') + ')', d); break;
          case 'shape': sub = 32; body += effect(tg, 'out', 'circle(out)', d); break;
          case 'wheel': sub = 1; body += effect(tg, 'out', 'wheel(1)', d); break;
          case 'randomBars': sub = 10; body += effect(tg, 'out', 'randombar(horizontal)', d); break;
          case 'shrinkTurn': case 'zoom': case 'swivel': body += effect(tg, 'out', 'fade', d) + scaleOut(tg, d, 0); break;
          case 'collapse': body += effect(tg, 'out', 'fade', d) + scaleOut(tg, d, 0.7); break;
          case 'bounce': body += effect(tg, 'out', 'fade', d) + anim(tg, 'ppt_y', '#ppt_y', '#ppt_y+.25', d); break;
          case 'sink': body += effect(tg, 'out', 'fade', d) + anim(tg, 'ppt_y', '#ppt_y', '#ppt_y+.1', d); break;
          default: body += effect(tg, 'out', 'fade', d);
        }
        body += setV(tg, 'hidden', a.fx === 'disappear' ? 0 : Math.max(0, d - 1));
      } else if (a.kind === 'em') {
        id = MAPS.EMPH_OUT[a.fx] || 26;
        const half = Math.max(1, Math.round(d / 2));
        switch (a.fx) {
          case 'spin': body = '<p:animRot by="' + Math.round((a.amt || 360) * 60000) + '">' + bh(tg, d, ['r']) + '</p:animRot>'; break;
          case 'growShrink': { const k = Math.round((a.amt || 150) * 1000); body = '<p:animScale>' + bh(tg, d) + '<p:by x="' + k + '" y="' + k + '"/></p:animScale>'; break; }
          case 'transparency': body = '<p:set>' + bh(tg, d, ['style.opacity']) + '<p:to><p:strVal val="' + PR.round(PR.clamp(a.amt != null ? a.amt : 50, 0, 100) / 100, 2) + '"/></p:to></p:set>'; break;
          case 'pulse': body = '<p:animScale>' + bh(tg, half, null, '', { autoRev: '1' }) + '<p:by x="105000" y="105000"/></p:animScale>'; break;
          case 'colorPulse': body = '<p:animClr clrSpc="rgb" dir="cw">' + bh(tg, half, ['fillcolor'], '', { autoRev: '1' }) + '<p:to>' + clrXml('acc2') + '</p:to></p:animClr>'; break;
          case 'darken': body = '<p:animClr clrSpc="hsl" dir="cw">' + bh(tg, d, ['fillcolor']) + '<p:by><p:hsl h="0" s="0" l="-25000"/></p:by></p:animClr>'; break;
          case 'lighten': body = '<p:animClr clrSpc="hsl" dir="cw">' + bh(tg, d, ['fillcolor']) + '<p:by><p:hsl h="0" s="0" l="25000"/></p:by></p:animClr>'; break;
          case 'desaturate': body = '<p:animClr clrSpc="hsl" dir="cw">' + bh(tg, d, ['fillcolor']) + '<p:by><p:hsl h="0" s="-100000" l="0"/></p:by></p:animClr>'; break;
          case 'blink': body = '<p:anim calcmode="discrete" valueType="str">' + bh(tg, d, ['style.visibility']) + '<p:tavLst><p:tav tm="0"><p:val><p:strVal val="hidden"/></p:val></p:tav><p:tav tm="50000"><p:val><p:strVal val="visible"/></p:val></p:tav></p:tavLst></p:anim>'; break;
          default: body = '<p:animRot by="' + (a.fx === 'wave' ? 120000 : 300000) + '">' + bh(tg, Math.max(1, Math.round(d / 4)), ['r'], '', { autoRev: '1', repeatCount: '2000' }) + '</p:animRot>';
        }
      } else {
        id = 0;
        body = '<p:animMotion origin="layout" path="' + motionPath(a, W, H) + '" pathEditMode="relative">' + bh(tg, d, ['ppt_x', 'ppt_y']) + '</p:animMotion>';
      }
      const at = { id: '§', presetID: id, presetClass: cls, presetSubtype: sub, fill: 'hold', grpId: e.grpId, nodeType };
      if (a.rep === 'loop') at.repeatCount = 'indefinite'; else if (a.rep > 1) at.repeatCount = Math.round(a.rep * 1000);
      if (a.auto) at.autoRev = '1';
      return '<p:par>' + tag('p:cTn', at, '<p:stCondLst><p:cond delay="' + ms(e.delay) + '"/></p:stCondLst><p:childTnLst>' + body + '</p:childTnLst>') + '</p:par>';
    };
    const effDur = (a) => (a.dur != null ? a.dur : 0.5) * (a.rep === 'loop' ? 1 : Math.max(1, +a.rep || 1)) * (a.auto ? 2 : 1);
    const seqBody = (effs, interactive) => {
      const groups = [];
      let g = null, sub = null;
      for (const e of effs) {
        let nodeType;
        if (!g || e.start === 'click') {
          g = { auto: !interactive && !groups.length && e.start !== 'click', subs: [] };
          groups.push(g);
          sub = { t: 0, end: 0, xs: [] };
          g.subs.push(sub);
          nodeType = g.auto ? (e.start === 'with' ? 'withEffect' : 'afterEffect') : 'clickEffect';
        } else if (e.start === 'with') nodeType = 'withEffect';
        else { sub = { t: sub.end, end: sub.end, xs: [] }; g.subs.push(sub); nodeType = 'afterEffect'; }
        sub.end = Math.max(sub.end, sub.t + (e.delay || 0) + effDur(e.a));
        sub.xs.push(effectXml(e, nodeType));
      }
      return groups.map((gr, gi) => {
        const cond = interactive ? '<p:cond delay="' + (gi ? 'indefinite' : '0') + '"/>' : gr.auto ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : '<p:cond delay="indefinite"/>';
        return '<p:par><p:cTn id="§" fill="hold"><p:stCondLst>' + cond + '</p:stCondLst><p:childTnLst>' + gr.subs.map((sb) => '<p:par><p:cTn id="§" fill="hold"><p:stCondLst><p:cond delay="' + ms(sb.t) + '"/></p:stCondLst><p:childTnLst>' + sb.xs.join('') + '</p:childTnLst></p:cTn></p:par>').join('') + '</p:childTnLst></p:cTn></p:par>';
      }).join('');
    };
    const main = anims.filter((a) => !a.trig || !spOf.has(a.trig));
    const trig = new Map();
    for (const a of anims) if (a.trig && spOf.has(a.trig)) { if (!trig.has(a.trig)) trig.set(a.trig, []); trig.get(a.trig).push(a); }
    let seqs = '';
    if (main.length) seqs += '<p:seq concurrent="1" nextAc="seek"><p:cTn id="§" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' + seqBody(expand(main), false) + '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>';
    for (const [tid, list] of trig) {
      const sp = spOf.get(tid).spid;
      seqs += '<p:seq concurrent="1" nextAc="seek"><p:cTn id="§" restart="whenNotActive" fill="hold" evtFilter="cancelBubble" nodeType="interactiveSeq"><p:stCondLst><p:cond evt="onClick" delay="0"><p:tgtEl><p:spTgt spid="' + sp + '"/></p:tgtEl></p:cond></p:stCondLst><p:endSync evt="end" delay="0"><p:rtn val="all"/></p:endSync><p:childTnLst>' + seqBody(expand(list), true) + '</p:childTnLst></p:cTn><p:nextCondLst><p:cond evt="onClick" delay="0"><p:tgtEl><p:spTgt spid="' + sp + '"/></p:tgtEl></p:cond></p:nextCondLst></p:seq>';
    }
    if (!seqs) return '';
    let n = 0;
    const xml = '<p:timing><p:tnLst><p:par><p:cTn id="§" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>' + seqs + '</p:childTnLst></p:cTn></p:par></p:tnLst>' + (bld.size ? '<p:bldLst>' + [...bld.values()].join('') + '</p:bldLst>' : '') + '</p:timing>';
    return xml.replace(/id="§"/g, () => 'id="' + ++n + '"');
  }

  // ---------------------------------------------------------------- tema, patrón y diseños
  const CLR_ORDER = [['dk1', 'dk1'], ['lt1', 'lt1'], ['dk2', 'dk2'], ['lt2', 'lt2'], ['accent1', 'acc1'], ['accent2', 'acc2'], ['accent3', 'acc3'], ['accent4', 'acc4'], ['accent5', 'acc5'], ['accent6', 'acc6'], ['hlink', 'hlink'], ['folHlink', 'folHlink']];
  const FMT = '<a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:lumMod val="110000"/><a:satMod val="105000"/><a:tint val="67000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="103000"/><a:tint val="73000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="109000"/><a:tint val="81000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:satMod val="103000"/><a:lumMod val="102000"/><a:tint val="94000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:satMod val="110000"/><a:lumMod val="100000"/><a:shade val="100000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="99000"/><a:satMod val="120000"/><a:shade val="78000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill></a:fillStyleLst>' +
    '<a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln></a:lnStyleLst>' +
    '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="63000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst>' +
    '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/><a:satMod val="170000"/></a:schemeClr></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="93000"/><a:satMod val="150000"/><a:shade val="98000"/><a:lumMod val="102000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:tint val="98000"/><a:satMod val="130000"/><a:shade val="90000"/><a:lumMod val="103000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="63000"/><a:satMod val="120000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme>';
  function themeXml(t, name) {
    const cs = CLR_ORDER.map(([k, m]) => '<a:' + k + '><a:srgbClr val="' + (PR.hex(t.colors[m]) || '#000000').slice(1).toUpperCase() + '"/></a:' + k + '>').join('');
    const font = (f) => '<a:latin typeface="' + esc(f || 'Calibri') + '"/><a:ea typeface=""/><a:cs typeface=""/>';
    return HDR + '<a:theme xmlns:a="' + NS_A + '" name="' + esc(name || t.name || 'Tema') + '"><a:themeElements><a:clrScheme name="' + esc(t.name || 'Tema') + '">' + cs + '</a:clrScheme><a:fontScheme name="' + esc(t.name || 'Tema') + '"><a:majorFont>' + font(t.fonts && t.fonts.mj) + '</a:majorFont><a:minorFont>' + font(t.fonts && t.fonts.mn) + '</a:minorFont></a:fontScheme>' + FMT + '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
  }
  const CLRMAP = (dark) => dark ? 'bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"' : 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"';
  const CLRMAP_REST = ' accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';
  const clrMapOvr = (dark, themeDark) => (dark === themeDark ? '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>' : '<p:clrMapOvr><a:overrideClrMapping ' + CLRMAP(dark) + CLRMAP_REST + '/></p:clrMapOvr>');
  // ¿la diapositiva se ve sobre fondo oscuro? (igual que al dibujarla)
  function darkOf(d, s) {
    const t = d.theme, L = TH.layout(s.layout);
    const bg = s.bg || TH.bgFor(t, L.kind);
    if (!s.bg && bg === t.bg) return !!t.dark;
    if (!bg || bg.t === 'img') return !!t.dark;
    return PR.luma(TH.fillMainColor(bg, Object.assign({}, t, { dark: false }))) < 0.45;
  }
  const TREE_HDR = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  // estilo de nivel (lvlNpPr) a partir del estilo del programa
  function lvlXml(n, s, extra) {
    const bu = s.bu;
    let inner = '<a:lnSpc><a:spcPct val="' + Math.round((s.lh || 1) * 100000) + '"/></a:lnSpc><a:spcBef><a:spcPts val="' + Math.round((s.sb || 0) * 100) + '"/></a:spcBef><a:spcAft><a:spcPts val="' + Math.round((s.sa || 0) * 100) + '"/></a:spcAft>';
    if (!bu || bu.t === 'none') inner += '<a:buNone/>';
    else if (bu.t === 'num') inner += '<a:buFont typeface="+mj-lt"/><a:buAutoNum type="' + (bu.s || 'arabicPeriod') + '"/>';
    else inner += '<a:buFont typeface="Arial" panose="020B0604020202020204"/><a:buChar char="' + esc(bu.ch || '•') + '"/>';
    inner += '<a:defRPr sz="' + Math.round(s.sz * 100) + '" b="' + (s.b ? 1 : 0) + '" i="' + (s.i ? 1 : 0) + '" kern="1200"><a:solidFill>' + clrXml(s.c || 'tx1') + '</a:solidFill>' + fontXml(s.f || '+mn') + '</a:defRPr>';
    return tag('a:lvl' + n + 'pPr', Object.assign({ marL: s.mar ? E(s.mar) : 0, indent: s.hang ? -E(s.hang) : 0, algn: AL_OUT[s.al] || 'l', defTabSz: 914400, rtl: '0', eaLnBrk: '1', latinLnBrk: '0', hangingPunct: '1' }, extra || {}), inner);
  }
  const FOOT_STYLE = (al) => '<a:lstStyle><a:lvl1pPr algn="' + al + '"><a:defRPr sz="1200"><a:solidFill>' + clrXml('tx1+45') + '</a:solidFill></a:defRPr></a:lvl1pPr></a:lstStyle>';
  function footBoxes(d) {
    const W = d.size.w, H = d.size.h, y = H * 0.9269, h = H * 0.0532;
    return { dt: { x: W * 0.06875, y, w: W * 0.225, h }, ftr: { x: W * 0.33125, y, w: W * 0.3375, h }, sldNum: { x: W * 0.70625, y, w: W * 0.225, h } };
  }
  const box = (b) => '<a:xfrm><a:off x="' + E(b.x) + '" y="' + E(b.y) + '"/><a:ext cx="' + E(b.w) + '" cy="' + E(b.h) + '"/></a:xfrm>';
  async function masterXml(d, ctx) {
    const t = d.theme, W = d.size.w, H = d.size.h;
    const C = TH.layout('content').ph;
    const pb = (p) => ({ x: p.x * W, y: p.y * H, w: p.w * W, h: p.h * H });
    const fb = footBoxes(d);
    let id = 1;
    const sp = (name, ph, b, bodyPr, lst, paras) => '<p:sp><p:nvSpPr><p:cNvPr id="' + ++id + '" name="' + name + '"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>' + tag('p:ph', ph) + '</p:nvPr></p:nvSpPr><p:spPr>' + box(b) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody>' + bodyPr + (lst || '<a:lstStyle/>') + paras + '</p:txBody></p:sp>';
    const run = (txt) => '<a:r><a:rPr lang="' + ctx.lang + '"/><a:t>' + esc(txt) + '</a:t></a:r>';
    let tree = sp('Marcador de título 1', { type: 'title' }, pb(C[0]), '<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"><a:normAutofit/></a:bodyPr>', '', '<a:p>' + run('Haz clic para modificar el estilo de título del patrón') + '</a:p>');
    tree += sp('Marcador de texto 2', { type: 'body', idx: 1 }, pb(C[1]), '<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"><a:normAutofit/></a:bodyPr>', '',
      ['Haz clic para modificar los estilos de texto del patrón', 'Segundo nivel', 'Tercer nivel', 'Cuarto nivel', 'Quinto nivel'].map((s, k) => '<a:p>' + (k ? '<a:pPr lvl="' + k + '"/>' : '') + run(s) + '</a:p>').join(''));
    tree += sp('Marcador de fecha 3', { type: 'dt', sz: 'half', idx: 2 }, fb.dt, '<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"/>', FOOT_STYLE('l'), '<a:p><a:fld id="' + guid('mdt') + '" type="' + (DATE_FLD[d.footer.dateFmt] || 'datetime3') + '"><a:rPr lang="' + ctx.lang + '"/><a:t>' + esc(PR.dateText(new Date(), d.footer.dateFmt || 'long')) + '</a:t></a:fld><a:endParaRPr lang="' + ctx.lang + '"/></a:p>');
    tree += sp('Marcador de pie de página 4', { type: 'ftr', sz: 'quarter', idx: 3 }, fb.ftr, '<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"/>', FOOT_STYLE('ctr'), '<a:p><a:endParaRPr lang="' + ctx.lang + '"/></a:p>');
    tree += sp('Marcador de número de diapositiva 5', { type: 'sldNum', sz: 'quarter', idx: 4 }, fb.sldNum, '<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"/>', FOOT_STYLE('r'), '<a:p><a:fld id="' + guid('mnum') + '" type="slidenum"><a:rPr lang="' + ctx.lang + '"/><a:t>‹#›</a:t></a:fld><a:endParaRPr lang="' + ctx.lang + '"/></a:p>');
    ctx.nid = id;
    for (const el of d.master.els || []) tree += await elXml(el, ctx);
    const bg = '<p:bg><p:bgPr>' + (await fillXml(t.bg || { t: 'solid', c: 'bg1' }, ctx, { w: W, h: H })) + '<a:effectLst/></p:bgPr></p:bg>';
    const ts = t.ts || {};
    const titleS = Object.assign(TH.styleFor(t, { type: 'shape', ph: { t: 'title', i: 0 } }, 0), {});
    const titleStyle = '<p:titleStyle>' + lvlXml(1, Object.assign({}, titleS, { c: (ts.title && ts.title.c) || 'tx1', bu: null, sb: 0, sa: 0 })) + '</p:titleStyle>';
    let body = '<p:bodyStyle>';
    for (let l = 0; l < 9; l++) body += lvlXml(l + 1, TH.styleFor(t, { type: 'shape', ph: { t: 'body', i: 1 } }, l));
    body += '</p:bodyStyle>';
    let other = '<p:otherStyle><a:defPPr><a:defRPr lang="' + ctx.lang + '"/></a:defPPr>';
    for (let l = 0; l < 9; l++) other += lvlXml(l + 1, { sz: 18, c: 'tx1', f: '+mn', al: 'l', lh: 1, mar: l * 36 });
    other += '</p:otherStyle>';
    const lays = TH.LAYOUTS.map((L, k) => '<p:sldLayoutId id="' + (2147483649 + k) + '" r:id="' + ctx.layoutRids[k] + '"/>').join('');
    return HDR + '<p:sldMaster ' + NSA + '><p:cSld>' + bg + '<p:spTree>' + TREE_HDR + tree + '</p:spTree></p:cSld><p:clrMap ' + CLRMAP(!!t.dark) + CLRMAP_REST + '/><p:sldLayoutIdLst>' + lays + '</p:sldLayoutIdLst><p:txStyles>' + titleStyle + body + other + '</p:txStyles></p:sldMaster>';
  }
  async function layoutXml(L, d, ctx) {
    const t = d.theme, W = d.size.w, H = d.size.h;
    let id = 1;
    let tree = '';
    // decoración del tema para este tipo de diapositiva
    for (const dc of TH.decoFor(t, L.kind, L.deco)) {
      const b = { x: dc.x * W, y: dc.y * H, w: dc.w * W, h: dc.h * H };
      tree += '<p:sp><p:nvSpPr><p:cNvPr id="' + ++id + '" name="Decoración ' + (id - 1) + '"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>' + box(b) + prstXml(dc.shape || 'rect', dc.adj) + (await fillXml(dc.fill, ctx, b)) + lnXml(dc.line || null) + '</p:spPr><p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="' + ctx.lang + '"/></a:p></p:txBody></p:sp>';
    }
    for (const p of L.ph) {
      const b = { x: p.x * W, y: p.y * H, w: p.w * W, h: p.h * H };
      const st = TH.styleFor(t, { type: 'shape', ph: { t: p.t, i: p.i, st: p.st } }, 0);
      const lst = p.t === 'body' && !p.st ? '<a:lstStyle/>' : '<a:lstStyle>' + lvlXml(1, st) + '</a:lstStyle>';
      const prompt = (p.st && TH.PROMPT_ST[p.st]) || TH.PROMPTS[p.t] || TH.PROMPTS.body;
      const bp = tag('a:bodyPr', { anchor: p.va === 'b' ? 'b' : p.va === 'm' ? 'ctr' : null }, p.t === 'pic' ? '' : '<a:normAutofit/>');
      tree += '<p:sp><p:nvSpPr><p:cNvPr id="' + ++id + '" name="Marcador ' + (id - 1) + '"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>' + tag('p:ph', Object.assign(phAttrs(p.t, p.i, p.st), { hasCustomPrompt: '1' })) + '</p:nvPr></p:nvSpPr><p:spPr>' + box(b) + '</p:spPr><p:txBody>' + bp + lst + '<a:p><a:r><a:rPr lang="' + ctx.lang + '"/><a:t>' + esc(prompt) + '</a:t></a:r></a:p></p:txBody></p:sp>';
    }
    tree += '<p:sp><p:nvSpPr><p:cNvPr id="' + ++id + '" name="Marcador de fecha"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="dt" sz="half" idx="10"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:fld id="' + guid('ldt' + L.id) + '" type="' + (DATE_FLD[d.footer.dateFmt] || 'datetime3') + '"><a:rPr lang="' + ctx.lang + '"/><a:t>' + esc(PR.dateText(new Date(), d.footer.dateFmt || 'long')) + '</a:t></a:fld><a:endParaRPr lang="' + ctx.lang + '"/></a:p></p:txBody></p:sp>';
    tree += '<p:sp><p:nvSpPr><p:cNvPr id="' + ++id + '" name="Marcador de pie de página"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="ftr" sz="quarter" idx="11"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="' + ctx.lang + '"/></a:p></p:txBody></p:sp>';
    tree += '<p:sp><p:nvSpPr><p:cNvPr id="' + ++id + '" name="Marcador de número de diapositiva"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldNum" sz="quarter" idx="12"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:fld id="' + guid('lnum' + L.id) + '" type="slidenum"><a:rPr lang="' + ctx.lang + '"/><a:t>‹#›</a:t></a:fld><a:endParaRPr lang="' + ctx.lang + '"/></a:p></p:txBody></p:sp>';
    const tb = (L.kind === 'title' || L.kind === 'section') && t.titleBg ? '<p:bg><p:bgPr>' + (await fillXml(t.titleBg, ctx, { w: W, h: H })) + '<a:effectLst/></p:bgPr></p:bg>' : '';
    const dark = darkOf(d, { layout: L.id });
    return HDR + '<p:sldLayout ' + NSA + ' type="' + (MAPS.LAYOUT_OUT[L.id] || 'cust') + '" preserve="1"><p:cSld name="' + esc(L.n) + '">' + tb + '<p:spTree>' + TREE_HDR + tree + '</p:spTree></p:cSld>' + clrMapOvr(dark, !!t.dark) + '</p:sldLayout>';
  }
  function notesMasterXml(lang) {
    return HDR + '<p:notesMaster ' + NSA + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + TREE_HDR +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Marcador de imagen de diapositiva 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr></p:sp>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Marcador de notas 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:pPr lvl="0"/><a:r><a:rPr lang="' + lang + '"/><a:t>Haz clic para modificar los estilos de texto del patrón</a:t></a:r></a:p></p:txBody></p:sp>' +
      '</p:spTree></p:cSld><p:clrMap ' + CLRMAP(false) + CLRMAP_REST + '/><p:notesStyle>' +
      [0, 1, 2, 3, 4].map((l) => '<a:lvl' + (l + 1) + 'pPr marL="' + l * 457200 + '" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1200" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl' + (l + 1) + 'pPr>').join('') +
      '</p:notesStyle></p:notesMaster>';
  }
  function notesXml(text, lang) {
    const paras = String(text || '').split('\n').map((l) => '<a:p>' + (l ? '<a:r><a:rPr lang="' + lang + '" dirty="0"/><a:t>' + esc(l) + '</a:t></a:r>' : '') + '<a:endParaRPr lang="' + lang + '" dirty="0"/></a:p>').join('');
    return HDR + '<p:notes ' + NSA + '><p:cSld><p:spTree>' + TREE_HDR +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Marcador de imagen de diapositiva 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Marcador de notas 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>' + paras + '</p:txBody></p:sp>' +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
  }

  // ---------------------------------------------------------------- multimedia del paquete
  function makePkg(d, opts, files, warn) {
    const parts = new Map(), extra = new Map(), sizes = new Map(), defaults = new Map();
    let nImg = opts.firstMedia || 0, nMed = opts.firstMedia || 0;
    const urlOf = (src) => (src === '#poster' ? PNG1 : src === '#speaker' ? 'data:image/svg+xml;base64,' + PR.b64(new TextEncoder().encode(SPEAKER_SVG)) : extra.get(src) || (d.media && d.media[src]) || (/^data:/.test(src || '') ? src : null));
    async function part(src, kind) {
      const k = (kind || 'raw') + '|' + src;
      if (parts.has(k)) return parts.get(k);
      let out = null;
      try {
        let url = urlOf(src);
        if (url && kind === 'png') { url = opts.toPng ? await opts.toPng(url) : null; }
        const p = url ? PR.dataURLParts(url) : null;
        if (p && p.bytes && p.bytes.length) {
          const mime = (P.sniff(p.bytes) || p.mime || 'application/octet-stream').toLowerCase();
          const ext = (PR.EXT[mime] || (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin').toLowerCase();
          const path = 'ppt/media/' + (/^image\//.test(mime) ? 'image' + ++nImg : 'media' + ++nMed) + '.' + ext;
          files.push({ name: path, data: p.bytes, store: /^(image\/(png|jpeg|gif|webp)|video|audio)/.test(mime) });
          defaults.set(ext, mime);
          out = { path, mime, bytes: p.bytes, src };
          if (/^image\//.test(mime) && !sizes.has(src)) sizes.set(src, P.imgSize(p.bytes));
        }
      } catch (e) { warn('No se pudo incluir un archivo multimedia: ' + (e && e.message)); }
      parts.set(k, out);
      return out;
    }
    return {
      files, charts: 0, over: new Map(), defaults, parts,
      part,
      size: (src) => sizes.get(src) || null,
      addData(url) { const k = 'x' + PR.hash(url); extra.set(k, url); return k; },
      async imageRel(src, rels) {
        if (!src) return null;
        const p = await part(src);
        if (!p) return /^https?:/i.test(src) ? { link: rels.add(RT.image, src, true) } : null;
        if (/svg|webp|bmp|tiff/.test(p.mime) && opts.toPng) {
          const png = await part(src, 'png');
          if (png) return { rid: rels.add(RT.image, png.path), svg: /svg/.test(p.mime) ? rels.add(RT.image, p.path) : null };
        }
        return { rid: rels.add(RT.image, p.path) };
      },
    };
  }

  // comentarios de una diapositiva (formato clásico, con respuestas encadenadas); authorOf(nombre) -> {id, last}
  function commentsXml(comments, authorOf) {
    let cx = '';
    const dt = (t) => { const x = new Date(t || Date.now()); return (isNaN(x) ? new Date() : x).toISOString().replace(/Z$/, ''); };
    const cm = (au, x, y, t, text, parent) => { const a = authorOf(au); a.last++; const idx = a.last; cx += '<p:cm authorId="' + a.id + '" dt="' + dt(t) + '" idx="' + idx + '"><p:pos x="' + Math.round((x || 0) * 8) + '" y="' + Math.round((y || 0) * 8) + '"/><p:text>' + esc(text || '') + '</p:text>' + (parent ? '<p:extLst><p:ext uri="{C676402C-5697-4E1C-873F-D02D1690AC5C}"><p15:threadingInfo xmlns:p15="http://schemas.microsoft.com/office/powerpoint/2012/main" timeZoneBias="0"><p15:parentCm authorId="' + parent[0] + '" idx="' + parent[1] + '"/></p15:threadingInfo></p:ext></p:extLst>' : '') + '</p:cm>'; return [a.id, idx]; };
    for (const c of comments) {
      const ref = cm(c.author, c.x, c.y, c.t, c.text);
      for (const r of c.replies || []) cm(r.author, c.x, c.y, r.t, r.text, ref);
    }
    return HDR + '<p:cmLst ' + NSA + '>' + cx + '</p:cmLst>';
  }
  const authorsXml = (authors) => HDR + '<p:cmAuthorLst ' + NSA + '>' + [...authors].map(([n, a]) => '<p:cmAuthor id="' + a.id + '" name="' + esc(n) + '" initials="' + esc(n.split(/\s+/).map((w) => w[0] || '').join('').slice(0, 3).toUpperCase()) + '" lastIdx="' + a.last + '" clrIdx="' + (a.id % 8) + '"/>').join('') + '</p:cmAuthorLst>';

  // ---------------------------------------------------------------- escritura completa
  async function write(d0, opts) {
    opts = opts || {};
    const kind = MAIN[opts.kind] ? opts.kind : 'pptx';
    const d = PR.Deck ? PR.Deck.normalize(PR.clone(d0)) : PR.clone(d0);
    d.media = d0.media || {};
    const lang = (d.show && d.show.lang) || 'es-ES';
    const warnings = [];
    const warn = (m) => { if (warnings.length < 50) warnings.push(m); };
    const files = [];
    const pkg = makePkg(d, opts, files, warn);
    const over = pkg.over;
    const put = (name, data, ct) => { files.push({ name, data }); if (ct) over.set('/' + name, ct); };
    const slidePath = new Map(d.slides.map((s, i) => [s.id, 'ppt/slides/slide' + (i + 1) + '.xml']));
    const base = { d, lang, pkg, slidePath, opts, warn, theme: d.theme, spOf: new Map(), nid: 1 };

    // tema, diseños y patrón
    const theme1 = themeXml(d.theme);
    put('ppt/theme/theme1.xml', theme1, CT.theme);
    const mRels = new Rels('ppt/slideMasters/slideMaster1.xml');
    const layoutRids = [];
    for (let k = 0; k < TH.LAYOUTS.length; k++) {
      const L = TH.LAYOUTS[k], path = 'ppt/slideLayouts/slideLayout' + (k + 1) + '.xml';
      const lr = new Rels(path);
      lr.add(RT.master, 'ppt/slideMasters/slideMaster1.xml');
      put(path, await layoutXml(L, d, Object.assign({}, base, { rels: lr, part: path, layout: L })), CT.layout);
      put(lr.path, lr.xml());
      layoutRids.push(mRels.add(RT.layout, path));
    }
    mRels.add(RT.theme, 'ppt/theme/theme1.xml');
    put('ppt/slideMasters/slideMaster1.xml', await masterXml(d, Object.assign({}, base, { rels: mRels, part: 'ppt/slideMasters/slideMaster1.xml', layoutRids, layout: null })), CT.master);
    put(mRels.path, mRels.xml());

    // diapositivas, notas y comentarios
    const pRels = new Rels('ppt/presentation.xml');
    const masterRid = pRels.add(RT.master, 'ppt/slideMasters/slideMaster1.xml');
    const hasNotes = d.slides.some((s) => (s.notes || '').trim());
    let notesRid = null;
    if (hasNotes) {
      notesRid = pRels.add(RT.notesMaster, 'ppt/notesMasters/notesMaster1.xml');
      const nm = new Rels('ppt/notesMasters/notesMaster1.xml');
      nm.add(RT.theme, 'ppt/theme/theme2.xml');
      put('ppt/notesMasters/notesMaster1.xml', notesMasterXml(lang), CT.notesMaster);
      put(nm.path, nm.xml());
      put('ppt/theme/theme2.xml', themeXml(TH.build('office'), 'Tema de Office'), CT.theme);
    }
    const authors = new Map();
    const authorOf = (name) => { name = name || 'Autor'; if (!authors.has(name)) authors.set(name, { id: authors.size, last: 0 }); return authors.get(name); };
    const fpSlides = [], sldIds = [];
    let nComments = 0;
    for (let i = 0; i < d.slides.length; i++) {
      const s = d.slides[i], path = slidePath.get(s.id);
      const rels = new Rels(path);
      const L = TH.layout(s.layout);
      const li = Math.max(0, TH.LAYOUTS.indexOf(L));
      rels.add(RT.layout, 'ppt/slideLayouts/slideLayout' + (li + 1) + '.xml');
      const dark = darkOf(d, s);
      const ctx = Object.assign({}, base, { rels, part: path, layout: L, theme: dark === !!d.theme.dark ? d.theme : Object.assign({}, d.theme, { dark }), spOf: new Map(), nid: 1, num: i + (d.firstNum || 1), fldN: 0 });
      // pie de página
      let tree = '';
      const ft = d.footer;
      if (ft && !s.noFooter && !(ft.skipTitle && L.kind === 'title') && (ft.date || ft.text || ft.num)) {
        const fsp = (type, idx, sz, name, body) => '<p:sp><p:nvSpPr>' + tag('p:cNvPr', { id: ++ctx.nid, name }) + '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="' + type + '" sz="' + sz + '" idx="' + idx + '"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p>' + body + '</a:p></p:txBody></p:sp>';
        const r = (t) => '<a:r><a:rPr lang="' + lang + '"/><a:t>' + esc(t) + '</a:t></a:r>';
        if (ft.date) tree += fsp('dt', 10, 'half', 'Marcador de fecha', ft.dateFixed ? r(ft.dateFixed) : '<a:fld id="' + guid('dt' + i) + '" type="' + (DATE_FLD[ft.dateFmt] || 'datetime3') + '"><a:rPr lang="' + lang + '"/><a:t>' + esc(PR.dateText(new Date(), ft.dateFmt || 'long')) + '</a:t></a:fld>');
        if (ft.text) tree += fsp('ftr', 11, 'quarter', 'Marcador de pie de página', r(ft.text));
        if (ft.num) tree += fsp('sldNum', 12, 'quarter', 'Marcador de número de diapositiva', '<a:fld id="' + guid('num' + i) + '" type="slidenum"><a:rPr lang="' + lang + '"/><a:t>' + ctx.num + '</a:t></a:fld>');
      }
      for (const el of s.els) tree += await elXml(el, ctx);
      const bg = s.bg ? '<p:bg><p:bgPr>' + (await fillXml(s.bg, ctx, d.size)) + '<a:effectLst/></p:bgPr></p:bg>' : '';
      const xml = HDR + '<p:sld ' + NSA + (s.hidden ? ' show="0"' : '') + (s.hideMaster ? ' showMasterSp="0"' : '') + '><p:cSld>' + bg + '<p:spTree>' + TREE_HDR + tree + '</p:spTree></p:cSld>' + clrMapOvr(dark, !!d.theme.dark) + transXml(s) + timingXml(s, ctx) + '</p:sld>';
      // notas
      let nx = '';
      if ((s.notes || '').trim()) {
        const np = 'ppt/notesSlides/notesSlide' + (i + 1) + '.xml';
        const nr = new Rels(np);
        nr.add(RT.notesMaster, 'ppt/notesMasters/notesMaster1.xml');
        nr.add(RT.slide, path);
        nx = notesXml(s.notes, lang);
        put(np, nx, CT.notesSlide);
        put(nr.path, nr.xml());
        rels.add(RT.notesSlide, np);
      }
      // comentarios (formato clásico, con respuestas encadenadas)
      if (s.comments && s.comments.length) {
        const cp = 'ppt/comments/comment' + ++nComments + '.xml';
        put(cp, commentsXml(s.comments, authorOf), CT.comments);
        rels.add(RT.comments, cp);
      }
      put(path, xml, CT.slide);
      put(rels.path, rels.xml());
      fpSlides.push({ xml, notes: nx });
      sldIds.push({ id: 256 + i, rid: pRels.add(RT.slide, path) });
    }
    if (authors.size) {
      pRels.add(RT.cmAuthors, 'ppt/commentAuthors.xml');
      put('ppt/commentAuthors.xml', authorsXml(authors), CT.cmAuthors);
    }
    pRels.add(RT.presProps, 'ppt/presProps.xml');
    pRels.add(RT.viewProps, 'ppt/viewProps.xml');
    pRels.add(RT.theme, 'ppt/theme/theme1.xml');
    pRels.add(RT.tableStyles, 'ppt/tableStyles.xml');

    // presentación: secciones, presentaciones personalizadas y estilo de texto predeterminado
    const ridOf = new Map(d.slides.map((s, i) => [s.id, sldIds[i].rid]));
    const idOf = new Map(d.slides.map((s, i) => [s.id, sldIds[i].id]));
    let custShows = '';
    (d.customShows || []).forEach((cs, k) => {
      const list = (cs.slides || []).filter((id) => ridOf.has(id));
      if (list.length) custShows += '<p:custShow name="' + esc(cs.name || 'Personalizada ' + (k + 1)) + '" id="' + k + '"><p:sldLst>' + list.map((id) => '<p:sld r:id="' + ridOf.get(id) + '"/>').join('') + '</p:sldLst></p:custShow>';
    });
    let sections = '';
    const secs = (d.sections || []).map((x) => ({ x, i: d.slides.findIndex((s) => s.id === x.from) })).filter((o) => o.i >= 0).sort((a, b) => a.i - b.i);
    if (secs.length) {
      if (secs[0].i > 0) secs.unshift({ x: { id: 'def', name: 'Sección predeterminada' }, i: 0 });
      sections = '<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main">' + secs.map((o, k) => {
        const end = k + 1 < secs.length ? secs[k + 1].i : d.slides.length;
        return '<p14:section name="' + esc(o.x.name || 'Sección') + '" id="' + guid('sec' + o.x.id) + '"><p14:sldIdLst>' + d.slides.slice(o.i, end).map((s) => '<p14:sldId id="' + idOf.get(s.id) + '"/>').join('') + '</p14:sldIdLst></p14:section>';
      }).join('') + '</p14:sectionLst></p:ext></p:extLst>';
    }
    let defStyle = '<p:defaultTextStyle><a:defPPr><a:defRPr lang="' + lang + '"/></a:defPPr>';
    for (let l = 1; l <= 9; l++) defStyle += '<a:lvl' + l + 'pPr marL="' + (l - 1) * 457200 + '" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl' + l + 'pPr>';
    defStyle += '</p:defaultTextStyle>';

    // copia exacta para esta aplicación (sin los datos multimedia, que ya van en ppt/media)
    const copy = PR.clone(d0);
    delete copy.warnings;
    const mediaParts = {}, inline = {};
    for (const [key, url] of Object.entries(d.media || {})) {
      const p = pkg.parts.get('raw|' + key);
      if (p) mediaParts[key] = [p.path, p.mime];
      else inline[key] = url;
    }
    copy.media = inline;
    copy.mediaParts = mediaParts;
    const fp = P.fingerprint(fpSlides.concat([{ xml: theme1, notes: '' }]));
    pRels.add(RT.customXml, 'customXml/item1.xml');
    const cr = new Rels('customXml/item1.xml');
    cr.add(RT.customXmlProps, 'customXml/itemProps1.xml');
    put('customXml/item1.xml', HDR + '<pr:deck xmlns:pr="urn:presentaciones:deck" v="1" fp="' + fp + '">' + esc(JSON.stringify(copy)) + '</pr:deck>');
    put('customXml/itemProps1.xml', HDR + '<ds:datastoreItem ds:itemID="' + guid('item' + fp) + '" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="urn:presentaciones:deck"/></ds:schemaRefs></ds:datastoreItem>', CT.itemProps);
    put(cr.path, cr.xml());

    const pres = HDR + '<p:presentation ' + NSA + ' saveSubsetFonts="1"' + (d.firstNum && d.firstNum !== 1 ? ' firstSlideNum="' + (d.firstNum | 0) + '"' : '') + '>' +
      '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="' + masterRid + '"/></p:sldMasterIdLst>' +
      (notesRid ? '<p:notesMasterIdLst><p:notesMasterId r:id="' + notesRid + '"/></p:notesMasterIdLst>' : '') +
      '<p:sldIdLst>' + sldIds.map((x) => '<p:sldId id="' + x.id + '" r:id="' + x.rid + '"/>').join('') + '</p:sldIdLst>' +
      '<p:sldSz cx="' + E(d.size.w) + '" cy="' + E(d.size.h) + '"/><p:notesSz cx="6858000" cy="9144000"/>' +
      (custShows ? '<p:custShowLst>' + custShows + '</p:custShowLst>' : '') + defStyle + sections + '</p:presentation>';
    put('ppt/presentation.xml', pres, MAIN[kind]);
    put(pRels.path, pRels.xml());
    const sh = d.show || {};
    put('ppt/presProps.xml', HDR + '<p:presentationPr ' + NSA + '>' + tag('p:showPr', { loop: sh.loop ? '1' : null, showNarration: '1', showAnimation: sh.noAnim ? '0' : null, useTimings: sh.useTimings === false ? '0' : null }, (sh.kiosk ? '<p:kiosk/>' : '<p:present/>') + '<p:sldAll/><p:penClr>' + clrXml(sh.pen || '#e81123') + '</p:penClr>') + '</p:presentationPr>', CT.presProps);
    put('ppt/viewProps.xml', HDR + '<p:viewPr ' + NSA + '><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr snapToGrid="0"><p:cViewPr varScale="1"><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr><p:guideLst/></p:cSldViewPr></p:slideViewPr><p:notesTextViewPr><p:cViewPr><p:scale><a:sx n="1" d="1"/><a:sy n="1" d="1"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:notesTextViewPr><p:gridSpacing cx="72008" cy="72008"/></p:viewPr>', CT.viewProps);
    put('ppt/tableStyles.xml', HDR + '<a:tblStyleLst xmlns:a="' + NS_A + '" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>', CT.tableStyles);

    // propiedades del documento
    const pr = d.props || {};
    const iso = (s) => { const t = new Date(s || Date.now()); return (isNaN(t) ? new Date() : t).toISOString().replace(/\.\d{3}Z$/, 'Z'); };
    put('docProps/core.xml', HDR + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + esc(d.title) + '</dc:title><dc:subject>' + esc(pr.subject || '') + '</dc:subject><dc:creator>' + esc(pr.author || '') + '</dc:creator><cp:keywords>' + esc(pr.keywords || '') + '</cp:keywords><cp:lastModifiedBy>' + esc(pr.author || '') + '</cp:lastModifiedBy><cp:revision>1</cp:revision><dcterms:created xsi:type="dcterms:W3CDTF">' + iso(pr.created) + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + iso() + '</dcterms:modified></cp:coreProperties>', CT.core);
    const sz = TH.SIZES.find((x) => x.id === d.size.id);
    put('docProps/app.xml', HDR + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><TotalTime>0</TotalTime><Words>0</Words><Application>Presentaciones</Application><PresentationFormat>' + esc(sz ? sz.n : 'Personalizado') + '</PresentationFormat><Paragraphs>0</Paragraphs><Slides>' + d.slides.length + '</Slides><Notes>' + d.slides.filter((s) => (s.notes || '').trim()).length + '</Notes><HiddenSlides>' + d.slides.filter((s) => s.hidden).length + '</HiddenSlides><MMClips>0</MMClips><ScaleCrop>false</ScaleCrop><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0000</AppVersion></Properties>', CT.app);
    const root = new Rels('');
    root.add(RT.office, 'ppt/presentation.xml');
    root.add(RT.core, 'docProps/core.xml');
    root.add(RT.app, 'docProps/app.xml');

    // tipos de contenido
    const defs = new Map([['rels', 'application/vnd.openxmlformats-package.relationships+xml'], ['xml', 'application/xml']]);
    for (const [e, m] of pkg.defaults) if (!defs.has(e)) defs.set(e, m);
    const types = HDR + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' + [...defs].map(([e, t]) => '<Default Extension="' + e + '" ContentType="' + t + '"/>').join('') + [...over].map(([p, t]) => '<Override PartName="' + p + '" ContentType="' + t + '"/>').join('') + '</Types>';
    const all = [{ name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: root.xml() }].concat(files);
    const blob = await PR.zip.zip(all, ZIP_MIME[kind]);
    if (opts.onWarnings && warnings.length) opts.onWarnings(warnings);
    return blob;
  }

  PR.pptx = Object.assign(PR.pptx || {}, { write, svgCmds, flatten, arcToCubics,
    // piezas que usa pptx-patch.js
    OUT: { Rels, RT, CT, MAIN, ZIP_MIME, NSA, HDR, DATE_FLD, elXml, parasXml, fillXml, transXml, timingXml, notesXml, notesMasterXml, themeXml, makePkg, darkOf, tag, guid, clrXml, commentsXml, authorsXml },
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* Geometría de las formas (con los mismos nombres que las formas predefinidas de PowerPoint, para que
   se exporten tal cual a .pptx) y biblioteca de iconos. path(id, w, h, adj) devuelve el trazado SVG en
   el tamaño real de la forma, o una lista de partes {d, fill: 'norm'|'light'|'dark'|'none'}. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const f = (n) => Math.round(n * 100) / 100;
  const P = (pts) => 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
  // elipse completa (ccw: en sentido contrario, para hacer agujeros)
  const E = (cx, cy, rx, ry, ccw) => { const s = ccw ? 0 : 1; return 'M' + f(cx - rx) + ' ' + f(cy) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 ' + s + ' ' + f(cx + rx) + ' ' + f(cy) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 ' + s + ' ' + f(cx - rx) + ' ' + f(cy) + 'Z'; };
  const R = (x, y, w, h, ccw) => (ccw ? P([[x, y], [x, y + h], [x + w, y + h], [x + w, y]]) : P([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]));
  // rectángulo con esquinas redondeadas (r por esquina: sup. izq., sup. der., inf. der., inf. izq.)
  function RR(x, y, w, h, rs) {
    const m = Math.min(w, h) / 2;
    const [a, b, c, d] = rs.map((r) => Math.max(0, Math.min(r, m)));
    return 'M' + f(x + a) + ' ' + f(y) + 'L' + f(x + w - b) + ' ' + f(y) + (b ? 'A' + f(b) + ' ' + f(b) + ' 0 0 1 ' + f(x + w) + ' ' + f(y + b) : '') +
      'L' + f(x + w) + ' ' + f(y + h - c) + (c ? 'A' + f(c) + ' ' + f(c) + ' 0 0 1 ' + f(x + w - c) + ' ' + f(y + h) : '') +
      'L' + f(x + d) + ' ' + f(y + h) + (d ? 'A' + f(d) + ' ' + f(d) + ' 0 0 1 ' + f(x) + ' ' + f(y + h - d) : '') +
      'L' + f(x) + ' ' + f(y + a) + (a ? 'A' + f(a) + ' ' + f(a) + ' 0 0 1 ' + f(x + a) + ' ' + f(y) : '') + 'Z';
  }
  const reg = (n, w, h, start) => Array.from({ length: n }, (_, i) => { const a = ((start == null ? -90 : start) + (360 / n) * i) * Math.PI / 180; return [w / 2 + (w / 2) * Math.cos(a), h / 2 + (h / 2) * Math.sin(a)]; });
  const star = (n, w, h, ratio) => { const pts = []; for (let i = 0; i < n * 2; i++) { const a = (-90 + (180 / n) * i) * Math.PI / 180, r = i % 2 ? ratio : 1; pts.push([w / 2 + (w / 2) * r * Math.cos(a), h / 2 + (h / 2) * r * Math.sin(a)]); } return P(pts); };
  const U = (pts, w, h) => P(pts.map(([x, y]) => [x * w, y * h]));
  // flecha hacia la derecha en un sistema (L largo, T grueso) que luego se gira
  const arrowPts = (L, T, a1, a2, both) => {
    const t = T * a1 / 100, hl = Math.min(L / (both ? 2 : 1), Math.min(L, T) * a2 / 100), c = T / 2;
    const pts = [[both ? hl : 0, c - t / 2], [L - hl, c - t / 2], [L - hl, 0], [L, c], [L - hl, T], [L - hl, c + t / 2], [both ? hl : 0, c + t / 2]];
    if (both) pts.push([hl, T], [0, c], [hl, 0]);
    return pts;
  };
  const map = (pts, fn) => P(pts.map(fn));
  // llamada rectangular (con esquinas opcionalmente redondeadas) con su pico
  function callout(w, h, adj, r) {
    const tx = w / 2 + (adj[0] / 100) * w, ty = h / 2 + (adj[1] / 100) * h;
    const dx = tx < 0 ? -tx / w : tx > w ? (tx - w) / w : 0, dy = ty < 0 ? -ty / h : ty > h ? (ty - h) / h : 0;
    const side = !dx && !dy ? null : dy >= dx ? (ty > h ? 'b' : 't') : tx > w ? 'r' : 'l';
    const bwX = w * 0.08, bwY = h * 0.08;
    const cx = Math.max(w * 0.18, Math.min(w * 0.82, tx)), cy = Math.max(h * 0.18, Math.min(h * 0.82, ty));
    r = Math.min(r || 0, Math.min(w, h) / 2);
    let d = 'M' + f(r) + ' 0';
    if (side === 't') d += 'L' + f(cx - bwX) + ' 0L' + f(tx) + ' ' + f(ty) + 'L' + f(cx + bwX) + ' 0';
    d += 'L' + f(w - r) + ' 0' + (r ? 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(w) + ' ' + f(r) : '');
    if (side === 'r') d += 'L' + f(w) + ' ' + f(cy - bwY) + 'L' + f(tx) + ' ' + f(ty) + 'L' + f(w) + ' ' + f(cy + bwY);
    d += 'L' + f(w) + ' ' + f(h - r) + (r ? 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(w - r) + ' ' + f(h) : '');
    if (side === 'b') d += 'L' + f(cx + bwX) + ' ' + f(h) + 'L' + f(tx) + ' ' + f(ty) + 'L' + f(cx - bwX) + ' ' + f(h);
    d += 'L' + f(r) + ' ' + f(h) + (r ? 'A' + f(r) + ' ' + f(r) + ' 0 0 1 0 ' + f(h - r) : '');
    if (side === 'l') d += 'L0 ' + f(cy + bwY) + 'L' + f(tx) + ' ' + f(ty) + 'L0 ' + f(cy - bwY);
    d += 'L0 ' + f(r) + (r ? 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(r) + ' 0' : '') + 'Z';
    return d;
  }
  const CLOUD = (w, h, ox, oy, sx, sy) => {
    ox = ox || 0; oy = oy || 0; sx = sx || 1; sy = sy || 1;
    const X = (v) => f(ox + v * w * sx), Y = (v) => f(oy + v * h * sy), RX = (v) => f(v * w * sx), RY = (v) => f(v * h * sy);
    const arc = (r, x, y) => 'A' + RX(r) + ' ' + RY(r) + ' 0 0 1 ' + X(x) + ' ' + Y(y);
    return 'M' + X(0.2) + ' ' + Y(0.86) + arc(0.17, 0.1, 0.55) + arc(0.19, 0.3, 0.27) + arc(0.22, 0.66, 0.2) + arc(0.18, 0.9, 0.45) + arc(0.17, 0.84, 0.82) + arc(0.25, 0.48, 0.92) + arc(0.18, 0.2, 0.86) + 'Z';
  };

  // id: [nombre, categoría, función(w, h, adj), adj por defecto]
  const S = {
    // ---------------------------------------------------------- rectángulos
    rect: ['Rectángulo', 'Rectángulos', (w, h) => R(0, 0, w, h)],
    roundRect: ['Rectángulo redondeado', 'Rectángulos', (w, h, a) => { const r = Math.min(w, h) * a[0] / 100; return RR(0, 0, w, h, [r, r, r, r]); }, [16.667]],
    snip1Rect: ['Rectángulo con una esquina cortada', 'Rectángulos', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return P([[0, 0], [w - d, 0], [w, d], [w, h], [0, h]]); }, [16.667]],
    snip2SameRect: ['Rectángulo con esquinas superiores cortadas', 'Rectángulos', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return P([[d, 0], [w - d, 0], [w, d], [w, h], [0, h], [0, d]]); }, [16.667]],
    round1Rect: ['Rectángulo con una esquina redondeada', 'Rectángulos', (w, h, a) => RR(0, 0, w, h, [0, Math.min(w, h) * a[0] / 100, 0, 0]), [16.667]],
    round2SameRect: ['Rectángulo con esquinas superiores redondeadas', 'Rectángulos', (w, h, a) => { const r = Math.min(w, h) * a[0] / 100; return RR(0, 0, w, h, [r, r, 0, 0]); }, [16.667]],
    round2DiagRect: ['Rectángulo con esquinas diagonales redondeadas', 'Rectángulos', (w, h, a) => { const r = Math.min(w, h) * a[0] / 100; return RR(0, 0, w, h, [r, 0, r, 0]); }, [16.667]],
    plaque: ['Placa', 'Rectángulos', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return 'M' + f(d) + ' 0L' + f(w - d) + ' 0A' + f(d) + ' ' + f(d) + ' 0 0 0 ' + f(w) + ' ' + f(d) + 'L' + f(w) + ' ' + f(h - d) + 'A' + f(d) + ' ' + f(d) + ' 0 0 0 ' + f(w - d) + ' ' + f(h) + 'L' + f(d) + ' ' + f(h) + 'A' + f(d) + ' ' + f(d) + ' 0 0 0 0 ' + f(h - d) + 'L0 ' + f(d) + 'A' + f(d) + ' ' + f(d) + ' 0 0 0 ' + f(d) + ' 0Z'; }, [16.667]],
    // ---------------------------------------------------------- formas básicas
    ellipse: ['Elipse', 'Formas básicas', (w, h) => E(w / 2, h / 2, w / 2, h / 2)],
    triangle: ['Triángulo isósceles', 'Formas básicas', (w, h, a) => P([[w * a[0] / 100, 0], [w, h], [0, h]]), [50]],
    rtTriangle: ['Triángulo rectángulo', 'Formas básicas', (w, h) => P([[0, 0], [w, h], [0, h]])],
    parallelogram: ['Paralelogramo', 'Formas básicas', (w, h, a) => { const d = Math.min(Math.min(w, h) * a[0] / 100, w); return P([[d, 0], [w, 0], [w - d, h], [0, h]]); }, [25]],
    trapezoid: ['Trapecio', 'Formas básicas', (w, h, a) => { const d = Math.min(Math.min(w, h) * a[0] / 100, w / 2); return P([[d, 0], [w - d, 0], [w, h], [0, h]]); }, [25]],
    diamond: ['Rombo', 'Formas básicas', (w, h) => P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])],
    pentagon: ['Pentágono regular', 'Formas básicas', (w, h) => P(reg(5, w, h))],
    hexagon: ['Hexágono', 'Formas básicas', (w, h, a) => { const d = Math.min(Math.min(w, h) * a[0] / 100, w / 2); return P([[d, 0], [w - d, 0], [w, h / 2], [w - d, h], [d, h], [0, h / 2]]); }, [25]],
    heptagon: ['Heptágono', 'Formas básicas', (w, h) => P(reg(7, w, h))],
    octagon: ['Octágono', 'Formas básicas', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return P([[d, 0], [w - d, 0], [w, d], [w, h - d], [w - d, h], [d, h], [0, h - d], [0, d]]); }, [29.289]],
    decagon: ['Decágono', 'Formas básicas', (w, h) => P(reg(10, w, h))],
    dodecagon: ['Dodecágono', 'Formas básicas', (w, h) => P(reg(12, w, h))],
    pie: ['Gráfico circular', 'Formas básicas', (w, h) => 'M' + f(w / 2) + ' ' + f(h / 2) + 'L' + f(w) + ' ' + f(h / 2) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 1 1 ' + f(w / 2) + ' 0Z'],
    chord: ['Cuerda', 'Formas básicas', (w, h) => 'M' + f(w * 0.85) + ' ' + f(h * 0.85) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 1 1 ' + f(w * 0.85) + ' ' + f(h * 0.15) + 'Z'],
    teardrop: ['Lágrima', 'Formas básicas', (w, h) => 'M0 ' + f(h / 2) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 0 1 ' + f(w / 2) + ' 0L' + f(w) + ' 0L' + f(w) + ' ' + f(h / 2) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 0 1 ' + f(w / 2) + ' ' + f(h) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 0 1 0 ' + f(h / 2) + 'Z'],
    frame: ['Marco', 'Formas básicas', (w, h, a) => { const t = Math.min(Math.min(w, h) * a[0] / 100, Math.min(w, h) / 2); return R(0, 0, w, h) + R(t, t, w - 2 * t, h - 2 * t, true); }, [12.5]],
    halfFrame: ['Medio marco', 'Formas básicas', (w, h, a) => { const t = Math.min(w, h) * a[0] / 100; return P([[0, 0], [w, 0], [w - t * w / h, t], [t, t], [t, h - t * h / w], [0, h]]); }, [33.333]],
    corner: ['Forma de L', 'Formas básicas', (w, h, a) => { const t = Math.min(w, h) * a[0] / 100; return P([[0, 0], [t, 0], [t, h - t], [w, h - t], [w, h], [0, h]]); }, [50]],
    diagStripe: ['Franja diagonal', 'Formas básicas', (w, h, a) => { const d = a[0] / 100; return P([[0, h * d], [w * d, 0], [w, 0], [0, h]]); }, [50]],
    plus: ['Cruz', 'Formas básicas', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return P([[d, 0], [w - d, 0], [w - d, d], [w, d], [w, h - d], [w - d, h - d], [w - d, h], [d, h], [d, h - d], [0, h - d], [0, d], [d, d]]); }, [25]],
    can: ['Cilindro', 'Formas básicas', (w, h, a) => { const ry = Math.min(w, h) * a[0] / 200; return [{ d: 'M0 ' + f(ry) + 'A' + f(w / 2) + ' ' + f(ry) + ' 0 0 0 ' + f(w) + ' ' + f(ry) + 'L' + f(w) + ' ' + f(h - ry) + 'A' + f(w / 2) + ' ' + f(ry) + ' 0 0 1 0 ' + f(h - ry) + 'Z' }, { d: E(w / 2, ry, w / 2, ry), fill: 'light' }]; }, [25]],
    cube: ['Cubo', 'Formas básicas', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return [{ d: P([[0, d], [w - d, d], [w - d, h], [0, h]]) }, { d: P([[0, d], [d, 0], [w, 0], [w - d, d]]), fill: 'light' }, { d: P([[w - d, d], [w, 0], [w, h - d], [w - d, h]]), fill: 'dark' }]; }, [25]],
    bevel: ['Bisel', 'Formas básicas', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return [{ d: R(0, 0, w, h) }, { d: P([[0, 0], [w, 0], [w - d, d], [d, d]]), fill: 'light' }, { d: P([[w, 0], [w, h], [w - d, h - d], [w - d, d]]), fill: 'dark' }, { d: P([[0, h], [d, h - d], [w - d, h - d], [w, h]]), fill: 'dark' }, { d: P([[0, 0], [d, d], [d, h - d], [0, h]]), fill: 'light' }]; }, [12.5]],
    donut: ['Anillo', 'Formas básicas', (w, h, a) => { const t = Math.min(w, h) * a[0] / 100; return E(w / 2, h / 2, w / 2, h / 2) + E(w / 2, h / 2, Math.max(1, w / 2 - t), Math.max(1, h / 2 - t), true); }, [25]],
    noSmoking: ['Símbolo de prohibido', 'Formas básicas', (w, h, a) => {
      const t = Math.min(w, h) * a[0] / 100, rx = w / 2 - t, ry = h / 2 - t;
      const ang = Math.atan2(h, w), bx = Math.cos(ang), by = Math.sin(ang), nx = -by * t / 2, ny = bx * t / 2;
      const p1 = [w / 2 - bx * rx + nx, h / 2 - by * ry + ny], p2 = [w / 2 + bx * rx + nx, h / 2 + by * ry + ny], p3 = [w / 2 + bx * rx - nx, h / 2 + by * ry - ny], p4 = [w / 2 - bx * rx - nx, h / 2 - by * ry - ny];
      return E(w / 2, h / 2, w / 2, h / 2) + E(w / 2, h / 2, rx, ry, true) + P([p1, p2, p3, p4]);
    }, [18.75]],
    blockArc: ['Arco de bloque', 'Formas básicas', (w, h, a) => { const t = Math.min(w, h) * a[0] / 100; return 'M0 ' + f(h / 2) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 0 1 ' + f(w) + ' ' + f(h / 2) + 'L' + f(w - t) + ' ' + f(h / 2) + 'A' + f(w / 2 - t) + ' ' + f(h / 2 - t) + ' 0 0 0 ' + f(t) + ' ' + f(h / 2) + 'Z'; }, [25]],
    foldedCorner: ['Esquina doblada', 'Formas básicas', (w, h, a) => { const d = Math.min(w, h) * a[0] / 100; return [{ d: P([[0, 0], [w, 0], [w, h - d], [w - d, h], [0, h]]) }, { d: P([[w - d, h], [w - d * 0.8, h - d * 0.8], [w, h - d]]), fill: 'dark' }]; }, [16.667]],
    smileyFace: ['Cara sonriente', 'Formas básicas', (w, h) => [{ d: E(w / 2, h / 2, w / 2, h / 2) }, { d: E(w * 0.35, h * 0.38, w * 0.05, h * 0.06) + E(w * 0.65, h * 0.38, w * 0.05, h * 0.06), fill: 'dark' }, { d: 'M' + f(w * 0.28) + ' ' + f(h * 0.64) + 'Q' + f(w * 0.5) + ' ' + f(h * 0.84) + ' ' + f(w * 0.72) + ' ' + f(h * 0.64), fill: 'none' }]],
    heart: ['Corazón', 'Formas básicas', (w, h) => { const X = (v) => f(v * w), Y = (v) => f(v * h); return 'M' + X(0.5) + ' ' + Y(0.25) + 'C' + X(0.5) + ' ' + Y(0.1) + ' ' + X(0.35) + ' 0 ' + X(0.22) + ' 0C' + X(0.08) + ' 0 0 ' + Y(0.12) + ' 0 ' + Y(0.28) + 'C0 ' + Y(0.52) + ' ' + X(0.25) + ' ' + Y(0.72) + ' ' + X(0.5) + ' ' + Y(1) + 'C' + X(0.75) + ' ' + Y(0.72) + ' ' + X(1) + ' ' + Y(0.52) + ' ' + X(1) + ' ' + Y(0.28) + 'C' + X(1) + ' ' + Y(0.12) + ' ' + X(0.92) + ' 0 ' + X(0.78) + ' 0C' + X(0.65) + ' 0 ' + X(0.5) + ' ' + Y(0.1) + ' ' + X(0.5) + ' ' + Y(0.25) + 'Z'; }],
    lightningBolt: ['Rayo', 'Formas básicas', (w, h) => U([[0.38, 0], [0.68, 0], [0.52, 0.37], [0.8, 0.37], [0.24, 1], [0.38, 0.53], [0.14, 0.53]], w, h)],
    sun: ['Sol', 'Formas básicas', (w, h) => {
      let d = E(w / 2, h / 2, w * 0.25, h * 0.25);
      for (let i = 0; i < 8; i++) { const a = (i * 45) * Math.PI / 180, s = 0.14; d += P([[w / 2 + w * 0.5 * Math.cos(a), h / 2 + h * 0.5 * Math.sin(a)], [w / 2 + w * 0.32 * Math.cos(a + s), h / 2 + h * 0.32 * Math.sin(a + s)], [w / 2 + w * 0.32 * Math.cos(a - s), h / 2 + h * 0.32 * Math.sin(a - s)]]); }
      return d;
    }],
    moon: ['Luna', 'Formas básicas', (w, h) => 'M' + f(w * 0.75) + ' ' + f(h * 0.067) + 'A' + f(w * 0.5) + ' ' + f(h * 0.5) + ' 0 1 0 ' + f(w * 0.75) + ' ' + f(h * 0.933) + 'A' + f(w * 0.42) + ' ' + f(h * 0.5) + ' 0 0 1 ' + f(w * 0.75) + ' ' + f(h * 0.067) + 'Z'],
    cloud: ['Nube', 'Formas básicas', (w, h) => CLOUD(w, h)],
    arc: ['Arco', 'Formas básicas', (w, h) => [{ d: 'M' + f(w / 2) + ' 0A' + f(w / 2) + ' ' + f(h / 2) + ' 0 0 1 ' + f(w) + ' ' + f(h / 2), fill: 'none' }]],
    bracketPair: ['Dobles corchetes', 'Formas básicas', (w, h) => { const t = Math.min(w, h) * 0.17; return [{ d: 'M' + f(t) + ' 0Q0 0 0 ' + f(t) + 'L0 ' + f(h - t) + 'Q0 ' + f(h) + ' ' + f(t) + ' ' + f(h) + 'M' + f(w - t) + ' 0Q' + f(w) + ' 0 ' + f(w) + ' ' + f(t) + 'L' + f(w) + ' ' + f(h - t) + 'Q' + f(w) + ' ' + f(h) + ' ' + f(w - t) + ' ' + f(h), fill: 'none' }]; }],
    bracePair: ['Dobles llaves', 'Formas básicas', (w, h) => { const t = Math.min(w, h) * 0.1; return [{ d: 'M' + f(2 * t) + ' 0Q' + f(t) + ' 0 ' + f(t) + ' ' + f(t) + 'L' + f(t) + ' ' + f(h / 2 - t) + 'Q' + f(t) + ' ' + f(h / 2) + ' 0 ' + f(h / 2) + 'Q' + f(t) + ' ' + f(h / 2) + ' ' + f(t) + ' ' + f(h / 2 + t) + 'L' + f(t) + ' ' + f(h - t) + 'Q' + f(t) + ' ' + f(h) + ' ' + f(2 * t) + ' ' + f(h) + 'M' + f(w - 2 * t) + ' 0Q' + f(w - t) + ' 0 ' + f(w - t) + ' ' + f(t) + 'L' + f(w - t) + ' ' + f(h / 2 - t) + 'Q' + f(w - t) + ' ' + f(h / 2) + ' ' + f(w) + ' ' + f(h / 2) + 'Q' + f(w - t) + ' ' + f(h / 2) + ' ' + f(w - t) + ' ' + f(h / 2 + t) + 'L' + f(w - t) + ' ' + f(h - t) + 'Q' + f(w - t) + ' ' + f(h) + ' ' + f(w - 2 * t) + ' ' + f(h), fill: 'none' }]; }],
    leftBracket: ['Abrir corchete', 'Formas básicas', (w, h) => [{ d: 'M' + f(w) + ' 0Q0 0 0 ' + f(Math.min(w, h / 2)) + 'L0 ' + f(h - Math.min(w, h / 2)) + 'Q0 ' + f(h) + ' ' + f(w) + ' ' + f(h), fill: 'none' }]],
    rightBracket: ['Cerrar corchete', 'Formas básicas', (w, h) => [{ d: 'M0 0Q' + f(w) + ' 0 ' + f(w) + ' ' + f(Math.min(w, h / 2)) + 'L' + f(w) + ' ' + f(h - Math.min(w, h / 2)) + 'Q' + f(w) + ' ' + f(h) + ' 0 ' + f(h), fill: 'none' }]],
    leftBrace: ['Abrir llave', 'Formas básicas', (w, h) => [{ d: 'M' + f(w) + ' 0Q' + f(w / 2) + ' 0 ' + f(w / 2) + ' ' + f(h * 0.1) + 'L' + f(w / 2) + ' ' + f(h * 0.4) + 'Q' + f(w / 2) + ' ' + f(h / 2) + ' 0 ' + f(h / 2) + 'Q' + f(w / 2) + ' ' + f(h / 2) + ' ' + f(w / 2) + ' ' + f(h * 0.6) + 'L' + f(w / 2) + ' ' + f(h * 0.9) + 'Q' + f(w / 2) + ' ' + f(h) + ' ' + f(w) + ' ' + f(h), fill: 'none' }]],
    rightBrace: ['Cerrar llave', 'Formas básicas', (w, h) => [{ d: 'M0 0Q' + f(w / 2) + ' 0 ' + f(w / 2) + ' ' + f(h * 0.1) + 'L' + f(w / 2) + ' ' + f(h * 0.4) + 'Q' + f(w / 2) + ' ' + f(h / 2) + ' ' + f(w) + ' ' + f(h / 2) + 'Q' + f(w / 2) + ' ' + f(h / 2) + ' ' + f(w / 2) + ' ' + f(h * 0.6) + 'L' + f(w / 2) + ' ' + f(h * 0.9) + 'Q' + f(w / 2) + ' ' + f(h) + ' 0 ' + f(h), fill: 'none' }]],
    // ---------------------------------------------------------- flechas de bloque
    rightArrow: ['Flecha derecha', 'Flechas de bloque', (w, h, a) => P(arrowPts(w, h, a[0], a[1])), [50, 50]],
    leftArrow: ['Flecha izquierda', 'Flechas de bloque', (w, h, a) => map(arrowPts(w, h, a[0], a[1]), ([x, y]) => [w - x, y]), [50, 50]],
    upArrow: ['Flecha arriba', 'Flechas de bloque', (w, h, a) => map(arrowPts(h, w, a[0], a[1]), ([x, y]) => [y, h - x]), [50, 50]],
    downArrow: ['Flecha abajo', 'Flechas de bloque', (w, h, a) => map(arrowPts(h, w, a[0], a[1]), ([x, y]) => [y, x]), [50, 50]],
    leftRightArrow: ['Flecha izquierda y derecha', 'Flechas de bloque', (w, h, a) => P(arrowPts(w, h, a[0], a[1], true)), [50, 50]],
    upDownArrow: ['Flecha arriba y abajo', 'Flechas de bloque', (w, h, a) => map(arrowPts(h, w, a[0], a[1], true), ([x, y]) => [y, x]), [50, 50]],
    quadArrow: ['Flecha de cuatro puntas', 'Flechas de bloque', (w, h) => {
      const s = Math.min(w, h), ht = s * 0.1, hw = s * 0.21, hl = s * 0.22, cx = w / 2, cy = h / 2;
      return P([[cx, 0], [cx + hw, hl], [cx + ht, hl], [cx + ht, cy - ht], [w - hl, cy - ht], [w - hl, cy - hw], [w, cy], [w - hl, cy + hw], [w - hl, cy + ht], [cx + ht, cy + ht], [cx + ht, h - hl], [cx + hw, h - hl], [cx, h], [cx - hw, h - hl], [cx - ht, h - hl], [cx - ht, cy + ht], [hl, cy + ht], [hl, cy + hw], [0, cy], [hl, cy - hw], [hl, cy - ht], [cx - ht, cy - ht], [cx - ht, hl], [cx - hw, hl]]);
    }],
    notchedRightArrow: ['Flecha derecha con muesca', 'Flechas de bloque', (w, h, a) => { const p = arrowPts(w, h, a[0], a[1]); const t = h * a[0] / 100; p.push([t / 2, h / 2]); return P(p); }, [50, 50]],
    stripedRightArrow: ['Flecha derecha con bandas', 'Flechas de bloque', (w, h, a) => { const t = h * a[0] / 100, c = h / 2, s = Math.min(w, h); const p = arrowPts(w, h, a[0], a[1]); p[0][0] = s * 0.12; p[6][0] = s * 0.12; return R(0, c - t / 2, s * 0.03, t) + R(s * 0.05, c - t / 2, s * 0.05, t) + P(p); }, [50, 50]],
    chevron: ['Cheurón', 'Flechas de bloque', (w, h, a) => { const d = Math.min(Math.min(w, h) * a[0] / 100, w); return P([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h], [d, h / 2]]); }, [50]],
    homePlate: ['Pentágono (flecha)', 'Flechas de bloque', (w, h, a) => { const d = Math.min(Math.min(w, h) * a[0] / 100, w); return P([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h]]); }, [50]],
    bentArrow: ['Flecha doblada', 'Flechas de bloque', (w, h) => { const s = Math.min(w, h), t = s * 0.25, hl = s * 0.25, hw = s * 0.25; return P([[0, h], [0, hw + t / 2 + t * 0.2], [t * 0.2, hw - t / 2 + t * 0.2], [w - hl, hw - t / 2], [w - hl, 0], [w, hw], [w - hl, 2 * hw], [w - hl, hw + t / 2], [t, hw + t / 2], [t, h]]); }],
    uturnArrow: ['Flecha en U', 'Flechas de bloque', (w, h) => { const s = Math.min(w, h), t = s * 0.25, hw = s * 0.25, r = (w - hw * 2 + t) / 2; return 'M0 ' + f(h) + 'L0 ' + f(r + t / 2) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(2 * r) + ' ' + f(r + t / 2) + 'L' + f(2 * r) + ' ' + f(h * 0.6) + 'L' + f(2 * r + hw - t / 2) + ' ' + f(h * 0.6) + 'L' + f(2 * r - t / 2) + ' ' + f(h * 0.6 + hw * 1.2) + 'L' + f(2 * r - t - hw + t / 2) + ' ' + f(h * 0.6) + 'L' + f(2 * r - t) + ' ' + f(h * 0.6) + 'L' + f(2 * r - t) + ' ' + f(r + t / 2) + 'A' + f(r - t) + ' ' + f(r - t) + ' 0 0 0 ' + f(t) + ' ' + f(r + t / 2) + 'L' + f(t) + ' ' + f(h) + 'Z'; }],
    circularArrow: ['Flecha circular', 'Flechas de bloque', (w, h) => { const t = Math.min(w, h) * 0.14, rx = w / 2, ry = h / 2; return 'M' + f(t * 0.2) + ' ' + f(ry) + 'A' + f(rx - t * 0.4) + ' ' + f(ry - t * 0.4) + ' 0 0 1 ' + f(w - t * 0.2) + ' ' + f(ry) + 'L' + f(w + t * 0.6) + ' ' + f(ry) + 'L' + f(w - t * 0.7) + ' ' + f(ry + t * 1.5) + 'L' + f(w - t * 2) + ' ' + f(ry) + 'L' + f(w - t * 1.2) + ' ' + f(ry) + 'A' + f(rx - t * 1.2) + ' ' + f(ry - t * 1.2) + ' 0 0 0 ' + f(t * 1.2) + ' ' + f(ry) + 'Z'; }],
    // ---------------------------------------------------------- ecuaciones
    mathPlus: ['Más', 'Formas de ecuación', (w, h) => { const s = Math.min(w, h), t = s * 0.235, m = s * 0.06, cx = w / 2, cy = h / 2; return P([[cx - t / 2, m], [cx + t / 2, m], [cx + t / 2, cy - t / 2], [w - m, cy - t / 2], [w - m, cy + t / 2], [cx + t / 2, cy + t / 2], [cx + t / 2, h - m], [cx - t / 2, h - m], [cx - t / 2, cy + t / 2], [m, cy + t / 2], [m, cy - t / 2], [cx - t / 2, cy - t / 2]]); }],
    mathMinus: ['Menos', 'Formas de ecuación', (w, h) => { const t = Math.min(w, h) * 0.235, m = w * 0.06; return R(m, h / 2 - t / 2, w - 2 * m, t); }],
    mathMultiply: ['Multiplicar', 'Formas de ecuación', (w, h) => { const s = Math.min(w, h), t = s * 0.235, L = s * 0.4, cx = w / 2, cy = h / 2; const base = [[-t / 2, -L], [t / 2, -L], [t / 2, -t / 2], [L, -t / 2], [L, t / 2], [t / 2, t / 2], [t / 2, L], [-t / 2, L], [-t / 2, t / 2], [-L, t / 2], [-L, -t / 2], [-t / 2, -t / 2]]; const c = Math.SQRT1_2; return P(base.map(([x, y]) => [cx + (x - y) * c, cy + (x + y) * c])); }],
    mathDivide: ['Dividir', 'Formas de ecuación', (w, h) => { const s = Math.min(w, h), t = s * 0.235, m = w * 0.06, r = t * 0.6; return R(m, h / 2 - t / 2, w - 2 * m, t) + E(w / 2, h / 2 - t * 1.6, r, r) + E(w / 2, h / 2 + t * 1.6, r, r); }],
    mathEqual: ['Igual', 'Formas de ecuación', (w, h) => { const t = Math.min(w, h) * 0.235, m = w * 0.06, g = t * 0.5; return R(m, h / 2 - g - t, w - 2 * m, t) + R(m, h / 2 + g, w - 2 * m, t); }],
    mathNotEqual: ['No es igual', 'Formas de ecuación', (w, h) => { const t = Math.min(w, h) * 0.235, m = w * 0.06, g = t * 0.5; return R(m, h / 2 - g - t, w - 2 * m, t) + R(m, h / 2 + g, w - 2 * m, t) + P([[w * 0.58, h * 0.08], [w * 0.68, h * 0.12], [w * 0.42, h * 0.92], [w * 0.32, h * 0.88]]); }],
    // ---------------------------------------------------------- diagrama de flujo
    flowChartProcess: ['Proceso', 'Diagrama de flujo', (w, h) => R(0, 0, w, h)],
    flowChartAlternateProcess: ['Proceso alternativo', 'Diagrama de flujo', (w, h) => { const r = Math.min(w, h) * 0.1667; return RR(0, 0, w, h, [r, r, r, r]); }],
    flowChartDecision: ['Decisión', 'Diagrama de flujo', (w, h) => P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])],
    flowChartInputOutput: ['Datos', 'Diagrama de flujo', (w, h) => P([[w * 0.2, 0], [w, 0], [w * 0.8, h], [0, h]])],
    flowChartPredefinedProcess: ['Proceso predefinido', 'Diagrama de flujo', (w, h) => [{ d: R(0, 0, w, h) }, { d: 'M' + f(w * 0.12) + ' 0V' + f(h) + 'M' + f(w * 0.88) + ' 0V' + f(h), fill: 'none' }]],
    flowChartInternalStorage: ['Almacenamiento interno', 'Diagrama de flujo', (w, h) => [{ d: R(0, 0, w, h) }, { d: 'M' + f(w * 0.12) + ' 0V' + f(h) + 'M0 ' + f(h * 0.15) + 'H' + f(w), fill: 'none' }]],
    flowChartDocument: ['Documento', 'Diagrama de flujo', (w, h) => 'M0 0H' + f(w) + 'V' + f(h * 0.8) + 'C' + f(w * 0.7) + ' ' + f(h * 0.6) + ' ' + f(w * 0.45) + ' ' + f(h * 1.02) + ' 0 ' + f(h * 0.84) + 'Z'],
    flowChartMultidocument: ['Multidocumento', 'Diagrama de flujo', (w, h) => { const doc = (x, y, ww, hh) => 'M' + f(x) + ' ' + f(y) + 'H' + f(x + ww) + 'V' + f(y + hh * 0.8) + 'C' + f(x + ww * 0.7) + ' ' + f(y + hh * 0.6) + ' ' + f(x + ww * 0.45) + ' ' + f(y + hh * 1.02) + ' ' + f(x) + ' ' + f(y + hh * 0.84) + 'Z'; const ww = w * 0.86, hh = h * 0.86; return [{ d: doc(w * 0.14, 0, ww, hh) }, { d: doc(w * 0.07, h * 0.07, ww, hh) }, { d: doc(0, h * 0.14, ww, hh) }]; }],
    flowChartTerminator: ['Terminador', 'Diagrama de flujo', (w, h) => { const r = Math.min(w, h) / 2; return RR(0, 0, w, h, [r, r, r, r]); }],
    flowChartPreparation: ['Preparación', 'Diagrama de flujo', (w, h) => P([[w * 0.2, 0], [w * 0.8, 0], [w, h / 2], [w * 0.8, h], [w * 0.2, h], [0, h / 2]])],
    flowChartManualInput: ['Entrada manual', 'Diagrama de flujo', (w, h) => P([[0, h * 0.2], [w, 0], [w, h], [0, h]])],
    flowChartManualOperation: ['Operación manual', 'Diagrama de flujo', (w, h) => P([[0, 0], [w, 0], [w * 0.8, h], [w * 0.2, h]])],
    flowChartConnector: ['Conector', 'Diagrama de flujo', (w, h) => E(w / 2, h / 2, w / 2, h / 2)],
    flowChartOffpageConnector: ['Conector fuera de página', 'Diagrama de flujo', (w, h) => P([[0, 0], [w, 0], [w, h * 0.8], [w / 2, h], [0, h * 0.8]])],
    flowChartPunchedCard: ['Tarjeta', 'Diagrama de flujo', (w, h) => P([[w * 0.2, 0], [w, 0], [w, h], [0, h], [0, h * 0.2]])],
    flowChartPunchedTape: ['Cinta perforada', 'Diagrama de flujo', (w, h) => 'M0 ' + f(h * 0.1) + 'C' + f(w * 0.25) + ' ' + f(h * 0.3) + ' ' + f(w * 0.25) + ' ' + f(-h * 0.1) + ' ' + f(w * 0.5) + ' ' + f(h * 0.1) + 'C' + f(w * 0.75) + ' ' + f(h * 0.3) + ' ' + f(w * 0.75) + ' ' + f(-h * 0.1) + ' ' + f(w) + ' ' + f(h * 0.1) + 'V' + f(h * 0.9) + 'C' + f(w * 0.75) + ' ' + f(h * 0.7) + ' ' + f(w * 0.75) + ' ' + f(h * 1.1) + ' ' + f(w * 0.5) + ' ' + f(h * 0.9) + 'C' + f(w * 0.25) + ' ' + f(h * 0.7) + ' ' + f(w * 0.25) + ' ' + f(h * 1.1) + ' 0 ' + f(h * 0.9) + 'Z'],
    flowChartSummingJunction: ['Unión', 'Diagrama de flujo', (w, h) => { const c = Math.SQRT1_2; return [{ d: E(w / 2, h / 2, w / 2, h / 2) }, { d: 'M' + f(w / 2 - w / 2 * c) + ' ' + f(h / 2 - h / 2 * c) + 'L' + f(w / 2 + w / 2 * c) + ' ' + f(h / 2 + h / 2 * c) + 'M' + f(w / 2 + w / 2 * c) + ' ' + f(h / 2 - h / 2 * c) + 'L' + f(w / 2 - w / 2 * c) + ' ' + f(h / 2 + h / 2 * c), fill: 'none' }]; }],
    flowChartOr: ['O', 'Diagrama de flujo', (w, h) => [{ d: E(w / 2, h / 2, w / 2, h / 2) }, { d: 'M' + f(w / 2) + ' 0V' + f(h) + 'M0 ' + f(h / 2) + 'H' + f(w), fill: 'none' }]],
    flowChartCollate: ['Intercalar', 'Diagrama de flujo', (w, h) => P([[0, 0], [w, 0], [w / 2, h / 2]]) + P([[w / 2, h / 2], [w, h], [0, h]])],
    flowChartSort: ['Ordenar', 'Diagrama de flujo', (w, h) => [{ d: P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]) }, { d: 'M0 ' + f(h / 2) + 'H' + f(w), fill: 'none' }]],
    flowChartExtract: ['Extracto', 'Diagrama de flujo', (w, h) => P([[w / 2, 0], [w, h], [0, h]])],
    flowChartMerge: ['Combinar', 'Diagrama de flujo', (w, h) => P([[0, 0], [w, 0], [w / 2, h]])],
    flowChartOnlineStorage: ['Datos almacenados', 'Diagrama de flujo', (w, h) => 'M' + f(w * 0.17) + ' 0H' + f(w) + 'A' + f(w * 0.17) + ' ' + f(h / 2) + ' 0 0 0 ' + f(w) + ' ' + f(h) + 'H' + f(w * 0.17) + 'A' + f(w * 0.17) + ' ' + f(h / 2) + ' 0 0 1 ' + f(w * 0.17) + ' 0Z'],
    flowChartDelay: ['Retraso', 'Diagrama de flujo', (w, h) => 'M0 0H' + f(w / 2) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 0 1 ' + f(w / 2) + ' ' + f(h) + 'H0Z'],
    flowChartMagneticDisk: ['Disco magnético', 'Diagrama de flujo', (w, h) => { const ry = h * 0.17; return [{ d: 'M0 ' + f(ry) + 'A' + f(w / 2) + ' ' + f(ry) + ' 0 0 0 ' + f(w) + ' ' + f(ry) + 'L' + f(w) + ' ' + f(h - ry) + 'A' + f(w / 2) + ' ' + f(ry) + ' 0 0 1 0 ' + f(h - ry) + 'Z' }, { d: E(w / 2, ry, w / 2, ry), fill: 'light' }]; }],
    flowChartDisplay: ['Pantalla', 'Diagrama de flujo', (w, h) => 'M0 ' + f(h / 2) + 'L' + f(w * 0.17) + ' 0H' + f(w * 0.83) + 'A' + f(w * 0.17) + ' ' + f(h / 2) + ' 0 0 1 ' + f(w * 0.83) + ' ' + f(h) + 'H' + f(w * 0.17) + 'Z'],
    // ---------------------------------------------------------- estrellas y cintas
    star4: ['Estrella de 4 puntas', 'Cintas y estrellas', (w, h) => star(4, w, h, 0.25)],
    star5: ['Estrella de 5 puntas', 'Cintas y estrellas', (w, h) => star(5, w, h, 0.382)],
    star6: ['Estrella de 6 puntas', 'Cintas y estrellas', (w, h) => star(6, w, h, 0.577)],
    star7: ['Estrella de 7 puntas', 'Cintas y estrellas', (w, h) => star(7, w, h, 0.692)],
    star8: ['Estrella de 8 puntas', 'Cintas y estrellas', (w, h) => star(8, w, h, 0.75)],
    star10: ['Estrella de 10 puntas', 'Cintas y estrellas', (w, h) => star(10, w, h, 0.85)],
    star12: ['Estrella de 12 puntas', 'Cintas y estrellas', (w, h) => star(12, w, h, 0.75)],
    star16: ['Estrella de 16 puntas', 'Cintas y estrellas', (w, h) => star(16, w, h, 0.75)],
    star24: ['Estrella de 24 puntas', 'Cintas y estrellas', (w, h) => star(24, w, h, 0.75)],
    star32: ['Estrella de 32 puntas', 'Cintas y estrellas', (w, h) => star(32, w, h, 0.8)],
    irregularSeal1: ['Explosión 1', 'Cintas y estrellas', (w, h) => U([[0.47, 0.29], [0.6, 0.06], [0.64, 0.26], [0.86, 0.12], [0.78, 0.33], [1, 0.35], [0.81, 0.5], [0.96, 0.7], [0.73, 0.65], [0.76, 0.93], [0.58, 0.74], [0.48, 1], [0.41, 0.74], [0.23, 0.9], [0.26, 0.67], [0.02, 0.74], [0.18, 0.56], [0, 0.42], [0.21, 0.38], [0.06, 0.16], [0.3, 0.28], [0.31, 0.04]], w, h)],
    irregularSeal2: ['Explosión 2', 'Cintas y estrellas', (w, h) => U([[0.55, 0.24], [0.7, 0.03], [0.72, 0.25], [0.95, 0.18], [0.82, 0.38], [1, 0.48], [0.81, 0.56], [0.9, 0.78], [0.68, 0.71], [0.62, 0.98], [0.5, 0.75], [0.35, 0.95], [0.32, 0.72], [0.08, 0.84], [0.18, 0.6], [0, 0.47], [0.2, 0.4], [0.1, 0.13], [0.35, 0.28], [0.42, 0]], w, h)],
    wave: ['Onda', 'Cintas y estrellas', (w, h) => 'M0 ' + f(h * 0.15) + 'C' + f(w * 0.33) + ' ' + f(-h * 0.15) + ' ' + f(w * 0.67) + ' ' + f(h * 0.45) + ' ' + f(w) + ' ' + f(h * 0.15) + 'V' + f(h * 0.85) + 'C' + f(w * 0.67) + ' ' + f(h * 1.15) + ' ' + f(w * 0.33) + ' ' + f(h * 0.55) + ' 0 ' + f(h * 0.85) + 'Z'],
    doubleWave: ['Doble onda', 'Cintas y estrellas', (w, h) => 'M0 ' + f(h * 0.1) + 'C' + f(w * 0.17) + ' ' + f(-h * 0.1) + ' ' + f(w * 0.33) + ' ' + f(h * 0.3) + ' ' + f(w * 0.5) + ' ' + f(h * 0.1) + 'S' + f(w * 0.83) + ' ' + f(-h * 0.1) + ' ' + f(w) + ' ' + f(h * 0.1) + 'V' + f(h * 0.9) + 'C' + f(w * 0.83) + ' ' + f(h * 1.1) + ' ' + f(w * 0.67) + ' ' + f(h * 0.7) + ' ' + f(w * 0.5) + ' ' + f(h * 0.9) + 'S' + f(w * 0.17) + ' ' + f(h * 1.1) + ' 0 ' + f(h * 0.9) + 'Z'],
    ribbon2: ['Cinta hacia arriba', 'Cintas y estrellas', (w, h) => { const e = w * 0.12, t = h * 0.15; return [{ d: P([[0, t], [e * 2, t], [e * 2, h - t], [0, h - t], [e * 0.8, (h) / 2]]), fill: 'dark' }, { d: P([[w, t], [w - e * 2, t], [w - e * 2, h - t], [w, h - t], [w - e * 0.8, h / 2]]), fill: 'dark' }, { d: R(e, 0, w - 2 * e, h - t * 1.5) }]; }],
    // ---------------------------------------------------------- llamadas
    wedgeRectCallout: ['Llamada rectangular', 'Llamadas', (w, h, a) => callout(w, h, a, 0), [-20.833, 62.5]],
    wedgeRoundRectCallout: ['Llamada rectangular redondeada', 'Llamadas', (w, h, a) => callout(w, h, a, Math.min(w, h) * 0.16), [-20.833, 62.5]],
    wedgeEllipseCallout: ['Llamada ovalada', 'Llamadas', (w, h, a) => {
      const tx = w / 2 + (a[0] / 100) * w, ty = h / 2 + (a[1] / 100) * h, th = Math.atan2((ty - h / 2) / h, (tx - w / 2) / w), s = 0.2;
      const p = (ang) => [w / 2 + (w / 2) * Math.cos(ang), h / 2 + (h / 2) * Math.sin(ang)];
      const b1 = p(th + s), b2 = p(th - s);
      return 'M' + f(b1[0]) + ' ' + f(b1[1]) + 'A' + f(w / 2) + ' ' + f(h / 2) + ' 0 1 1 ' + f(b2[0]) + ' ' + f(b2[1]) + 'L' + f(tx) + ' ' + f(ty) + 'Z';
    }, [-20.833, 62.5]],
    cloudCallout: ['Llamada de nube', 'Llamadas', (w, h, a) => { const tx = w / 2 + (a[0] / 100) * w, ty = h / 2 + (a[1] / 100) * h; const mx = (w / 2 + tx) / 2, my = (h * 0.85 + ty) / 2; return CLOUD(w, h) + E(mx, my, w * 0.05, h * 0.05) + E(tx, ty, w * 0.025, h * 0.025); }, [-20.833, 62.5]],
  };

  // cuadro de texto dentro de cada forma: márgenes en fracciones [izq., sup., der., inf.]
  const TXR = {
    ellipse: [0.146, 0.146, 0.146, 0.146], flowChartConnector: [0.146, 0.146, 0.146, 0.146], wedgeEllipseCallout: [0.146, 0.146, 0.146, 0.146],
    triangle: [0.25, 0.45, 0.25, 0], rtTriangle: [0, 0.45, 0.45, 0], diamond: [0.25, 0.25, 0.25, 0.25], flowChartDecision: [0.25, 0.25, 0.25, 0.25],
    star5: [0.25, 0.32, 0.25, 0.2], star4: [0.3, 0.3, 0.3, 0.3], star6: [0.2, 0.2, 0.2, 0.2], star8: [0.15, 0.15, 0.15, 0.15], cloud: [0.15, 0.25, 0.15, 0.15], cloudCallout: [0.15, 0.25, 0.15, 0.15],
    heart: [0.15, 0.15, 0.15, 0.3], can: [0, 0.25, 0, 0], cube: [0, 0.25, 0.25, 0], parallelogram: [0.15, 0, 0.15, 0], trapezoid: [0.15, 0, 0.15, 0], hexagon: [0.15, 0, 0.15, 0],
    chevron: [0.25, 0, 0.25, 0], homePlate: [0, 0, 0.2, 0], rightArrow: [0, 0.25, 0.25, 0.25], leftArrow: [0.25, 0.25, 0, 0.25], leftRightArrow: [0.2, 0.25, 0.2, 0.25],
    donut: [0.2, 0.2, 0.2, 0.2], frame: [0.12, 0.12, 0.12, 0.12], plus: [0.25, 0.25, 0.25, 0.25], pentagon: [0.15, 0.2, 0.15, 0.1], octagon: [0.1, 0.1, 0.1, 0.1],
    irregularSeal1: [0.25, 0.3, 0.25, 0.3], irregularSeal2: [0.25, 0.3, 0.25, 0.3], sun: [0.3, 0.3, 0.3, 0.3], smileyFace: [0.2, 0.2, 0.2, 0.2], wave: [0, 0.15, 0, 0.15], doubleWave: [0, 0.12, 0, 0.12],
  };

  const CATS = ['Rectángulos', 'Formas básicas', 'Flechas de bloque', 'Formas de ecuación', 'Diagrama de flujo', 'Cintas y estrellas', 'Llamadas'];

  // controladores de ajuste (rombos amarillos): posición en la forma y nuevo ajuste al arrastrarlos
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const set = (a, i, v) => { const o = a.slice(); o[i] = Math.round(v * 1000) / 1000; return o; };
  const byMin = (i, fx, fy, inv, max) => (w, h, a) => { const m = Math.min(w, h), d = m * a[i] / 100; const p = fx(d, w, h); return [{ x: p[0], y: p[1], set: (px, py) => set(a, i, cl(inv(px, py, w, h) / m * 100, 0, max == null ? 50 : max)) }]; };
  const fromLeft = (i, max) => byMin(i, (d) => [d, 0], (px) => px, max);
  const fromRight = (i, max) => byMin(i, (d, w) => [w - d, 0], (px, py, w) => w - px, max);
  const tip = (w, h, a) => [{ x: w / 2 + (a[0] / 100) * w, y: h / 2 + (a[1] / 100) * h, set: (px, py) => [Math.round(((px - w / 2) / w) * 100000) / 1000, Math.round(((py - h / 2) / h) * 100000) / 1000] }];
  const arrowH = (horizHeadRight) => (w, h, a) => {
    const m = Math.min(w, h), t = h * a[0] / 100, hl = m * a[1] / 100;
    return [
      { x: horizHeadRight ? 0 : w, y: h / 2 - t / 2, set: (px, py) => set(a, 0, cl(((h / 2 - py) * 2 / h) * 100, 0, 100)) },
      { x: horizHeadRight ? w - hl : hl, y: 0, set: (px) => set(a, 1, cl(((horizHeadRight ? w - px : px) / m) * 100, 0, (w / m) * 100)) },
    ];
  };
  const arrowV = (headDown) => (w, h, a) => {
    const m = Math.min(w, h), t = w * a[0] / 100, hl = m * a[1] / 100;
    return [
      { x: w / 2 - t / 2, y: headDown ? 0 : h, set: (px) => set(a, 0, cl(((w / 2 - px) * 2 / w) * 100, 0, 100)) },
      { x: 0, y: headDown ? h - hl : hl, set: (px, py) => set(a, 1, cl(((headDown ? h - py : py) / m) * 100, 0, (h / m) * 100)) },
    ];
  };
  const HANDLES = {
    roundRect: fromLeft(0), round2SameRect: fromLeft(0), round2DiagRect: fromLeft(0), snip2SameRect: fromLeft(0), plaque: fromLeft(0), octagon: fromLeft(0),
    round1Rect: fromRight(0), snip1Rect: fromRight(0), hexagon: fromLeft(0), parallelogram: fromLeft(0, 100), trapezoid: fromLeft(0, 50),
    chevron: fromRight(0, 100), homePlate: fromRight(0, 100), plus: fromLeft(0), frame: fromLeft(0), halfFrame: fromLeft(0, 100), corner: byMin(0, (d, w, h) => [d, h / 2], (px) => px, 100),
    donut: byMin(0, (d, w, h) => [d, h / 2], (px) => px), noSmoking: byMin(0, (d, w, h) => [d, h / 2], (px) => px), blockArc: byMin(0, (d, w, h) => [d, h / 2], (px) => px),
    cube: byMin(0, (d) => [0, d], (px, py) => py, 100), bevel: byMin(0, (d) => [d, d], (px, py) => (px + py) / 2), can: byMin(0, (d, w) => [w / 2, d], (px, py) => py, 100),
    foldedCorner: byMin(0, (d, w, h) => [w - d, h], (px, py, w) => w - px), diagStripe: (w, h, a) => [{ x: 0, y: h * a[0] / 100, set: (px, py) => [cl((py / h) * 100, 0, 100)] }],
    triangle: (w, h, a) => [{ x: w * a[0] / 100, y: 0, set: (px) => [cl((px / w) * 100, 0, 100)] }],
    rightArrow: arrowH(true), notchedRightArrow: arrowH(true), stripedRightArrow: arrowH(true), leftRightArrow: arrowH(true), leftArrow: arrowH(false),
    downArrow: arrowV(true), upDownArrow: arrowV(true), upArrow: arrowV(false),
    wedgeRectCallout: tip, wedgeRoundRectCallout: tip, wedgeEllipseCallout: tip, cloudCallout: tip,
  };

  PR.shapes = {
    CATS,
    ids: () => Object.keys(S),
    has: (id) => !!S[id],
    name: (id) => (S[id] ? S[id][0] : id === 'line' ? 'Línea' : id === 'custom' ? 'Forma libre' : 'Forma'),
    cat: (id) => (S[id] ? S[id][1] : ''),
    byCat(cat) { return Object.keys(S).filter((k) => S[k][1] === cat); },
    adj: (id) => (S[id] && S[id][3] ? S[id][3].slice() : []),
    // partes del trazado de una forma en su tamaño real
    parts(id, w, h, adj) {
      w = Math.max(0.01, w); h = Math.max(0.01, h);
      const def = S[id] || S.rect;
      const a = (def[3] || []).map((v, i) => (adj && adj[i] != null ? adj[i] : v));
      let out;
      try { out = def[2](w, h, a); } catch (e) { out = R(0, 0, w, h); }
      return typeof out === 'string' ? [{ d: out }] : out;
    },
    path(id, w, h, adj) { return PR.shapes.parts(id, w, h, adj).map((p) => p.d).join(''); },
    // trazado de una forma libre ([[x, y]…] en fracciones del cuadro; cerrada o no)
    freeform(pts, w, h, closed) { if (!pts || !pts.length) return ''; return 'M' + pts.map(([x, y]) => f(x * w) + ' ' + f(y * h)).join('L') + (closed ? 'Z' : ''); },
    textInset(id) { return TXR[id] || [0, 0, 0, 0]; },
    // controladores de ajuste de una forma (en su tamaño real, sin girar)
    handles(id, w, h, adj) {
      const fn = HANDLES[id], def = S[id];
      if (!fn || !def) return [];
      const a = (def[3] || []).map((v, i) => (adj && adj[i] != null ? adj[i] : v));
      try { return fn(w, h, a); } catch (e) { return []; }
    },
  };

  // ---------------------------------------------------------------- iconos (trazos en una cuadrícula de 24 × 24)
  const C24 = (r) => 'M12 ' + (12 - r) + 'a' + r + ' ' + r + ' 0 1 0 0 ' + 2 * r + 'a' + r + ' ' + r + ' 0 1 0 0-' + 2 * r + 'z';
  const ICONS = {
    'Personas': {
      user: ['Persona', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0'],
      users: ['Personas', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5'],
      userPlus: ['Añadir persona', 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21a7 7 0 0 1 12.5-4.3M19 14v6M16 17h6'],
      handshake: ['Acuerdo', 'M2 11l4-4 4 2 3-2 4 1 5 4M6 7l-4 4 6 6 2-2M22 11l-6 6-2-2M10 15l2 2M12 13l2 2M14 11l2 2'],
      heartHand: ['Cuidado', 'M12 9.5s-3-4-5.5-2S6 12 12 15c6-3 7.5-5.5 5.5-7.5S12 9.5 12 9.5zM3 21l3-3h5l4-2'],
      accessibility: ['Accesibilidad', 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 8l7 1.5L19 8M12 9.5v5M12 14.5L9 21M12 14.5l3 6.5'],
      baby: ['Bebé', 'M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM10 8.5h.01M14 8.5h.01M10.5 11a2 2 0 0 0 3 0M7 21l2-5h6l2 5'],
    },
    'Comunicación': {
      chat: ['Conversación', 'M4 5h16v10H9l-5 4z'],
      chats: ['Mensajes', 'M3 4h12v8H8l-5 4zM9 16h7l5 4V8h-3'],
      mail: ['Correo', 'M3 6h18v12H3zM3 7l9 6 9-6'],
      phone: ['Teléfono', 'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z'],
      megaphone: ['Anuncio', 'M3 10v4h3l7 5V5l-7 5zM16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13'],
      bell: ['Aviso', 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0'],
      globe: ['Mundo', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
      wifi: ['Wifi', 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01'],
      share: ['Compartir', 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4'],
      quote: ['Cita', 'M10 7H6a2 2 0 0 0-2 2v3h4v3a3 3 0 0 1-3 3M20 7h-4a2 2 0 0 0-2 2v3h4v3a3 3 0 0 1-3 3'],
      translate: ['Idiomas', 'M3 5h10M8 3v2M5 5c.5 3 3 6.5 6 7.5M11 5c-.5 3-3 6.5-6.5 8M13 21l4-9 4 9M14.5 18h5'],
    },
    'Negocios': {
      briefcase: ['Maletín', 'M3 7h18v13H3zM8 7V4h8v3M3 13h18'],
      chartBar: ['Gráfico de barras', 'M4 20h16M6 20v-6h3v6M11 20V9h3v11M16 20V4h3v16'],
      chartLine: ['Gráfico de líneas', 'M3 3v18h18M7 15l4-4 3 3 6-7'],
      chartPie: ['Gráfico circular', 'M11 3a9 9 0 1 0 10 10H11zM14 2.5A9 9 0 0 1 21.5 10H14z'],
      trendUp: ['Crecimiento', 'M3 17l6-6 4 4 8-8M15 7h6v6'],
      trendDown: ['Descenso', 'M3 7l6 6 4-4 8 8M15 17h6v-6'],
      target: ['Objetivo', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01'],
      money: ['Dinero', 'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM5.5 9v.01M18.5 15v.01'],
      euro: ['Euro', 'M18 6a7 7 0 1 0 0 12M4 10h10M4 14h10'],
      dollar: ['Dólar', 'M12 2v20M17 6.5C16 5 14.5 4.5 12 4.5c-3 0-5 1.4-5 3.5 0 5 10 2.5 10 8 0 2.1-2 3.5-5 3.5-2.6 0-4.4-.8-5.3-2.5'],
      piggy: ['Ahorro', 'M5 11a7 5 0 0 1 12-2l3-1v4l1 1v3l-2 .5-1 3.5h-3v-2h-4v2H7l-1-3c-1.3-.9-1-3-1-6zM15 10h.01M2 9c0 1.5 1 2 3 2'],
      cart: ['Compras', 'M3 4h2l2.5 11h11L21 7H6.2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
      building: ['Empresa', 'M4 21V3h11v18M15 9h5v12M2 21h20M7 7h2M11 7h1M7 11h2M11 11h1M7 15h2M11 15h1'],
      factory: ['Industria', 'M2 21V10l6 4v-4l6 4V6h4l2 15zM2 21h20'],
      presentation: ['Presentación', 'M3 4h18M4 4v11h16V4M12 15v3M8 21l4-3 4 3M8 11l3-3 2 2 3-3'],
      clipboard: ['Lista', 'M8 3h8v3H8zM6 4.5H5V21h14V4.5h-1M8 11h8M8 15h5'],
      checklist: ['Tareas', 'M3 6l2 2 3-3M3 13l2 2 3-3M11 7h10M11 14h10M3 20h.01M11 20h10'],
      award: ['Premio', 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14L7 22l5-3 5 3-1.5-8'],
      scale: ['Equilibrio', 'M12 3v18M7 21h10M4 7h16M4 7l-3 7a3 3 0 0 0 6 0zM20 7l-3 7a3 3 0 0 0 6 0z'],
      network: ['Red', 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM19 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 7v5M12 12l-6 5M12 12l6 5'],
    },
    'Ideas y procesos': {
      lightbulb: ['Idea', 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z'],
      rocket: ['Lanzamiento', 'M12 15l-3-3c1.5-4.5 4.5-8 10-9-1 5.5-4.5 8.5-9 10zM9 12l-4 1-2 3 4 1M12 15l-1 4 3 2 1-4M15 9h.01M5 19l2-2'],
      puzzle: ['Solución', 'M4 7h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4h-4a2 2 0 1 0-4 0H4v-4a2 2 0 1 0 0-4z'],
      gear: ['Configuración', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z'],
      wrench: ['Herramientas', 'M15 4a5 5 0 0 0-6.4 6.4L3 16v5h5l5.6-5.6A5 5 0 0 0 20 9l-3 1-3-3z'],
      sparkles: ['Inteligencia artificial', 'M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8zM19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8z'],
      refresh: ['Ciclo', 'M20 11a8 8 0 0 0-14.6-4.5M4 4v3h3M4 13a8 8 0 0 0 14.6 4.5M20 20v-3h-3'],
      layers: ['Capas', 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5'],
      filter: ['Filtro', 'M3 4h18l-7 8v6l-4 2v-8z'],
      flowSteps: ['Pasos', 'M3 4h6v5H3zM15 15h6v5h-6zM9 6.5h4a2 2 0 0 1 2 2V15M15 15l-2-2M15 15l2-2'],
      stairs: ['Progreso', 'M3 20h5v-5h5v-5h5V5h3'],
      compass: ['Dirección', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z'],
      magnet: ['Atracción', 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4'],
    },
    'Interfaz y símbolos': {
      search: ['Buscar', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5'],
      check: ['Correcto', 'M4 12.5l5 5L20 6'],
      checkCircle: ['Aprobado', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l3 3 5-6'],
      xCircle: ['Rechazado', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6'],
      alert: ['Advertencia', 'M12 3l10 18H2zM12 10v5M12 18h.01'],
      info: ['Información', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01'],
      question: ['Pregunta', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01'],
      star: ['Estrella', 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z'],
      heart: ['Corazón', 'M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 8 3.5C20 15.2 12 20 12 20z'],
      thumbUp: ['Me gusta', 'M7 10v11H3V10zM7 10l4-7a2 2 0 0 1 2.5 2.4L12.5 9H19a2 2 0 0 1 2 2.3l-1.3 7.5A2 2 0 0 1 17.7 21H7'],
      flag: ['Meta', 'M5 21V4M5 4h12l-2 4 2 4H5'],
      lock: ['Seguridad', 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4'],
      shield: ['Protección', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5'],
      key: ['Clave', 'M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h9M18 11v3M21 11v2'],
      eye: ['Visión', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
      link: ['Vínculo', 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1'],
      download: ['Descargar', 'M12 3v12M7 10l5 5 5-5M4 20h16'],
      upload: ['Subir', 'M12 15V3M7 8l5-5 5 5M4 20h16'],
      home: ['Inicio', 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5'],
      arrowRight: ['Flecha', 'M4 12h16M14 6l6 6-6 6'],
      arrowsSwap: ['Intercambio', 'M4 8h14l-4-4M20 16H6l4 4'],
      plusCircle: ['Añadir', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v8M8 12h8'],
      circle: ['Círculo', C24(9)],
    },
    'Tecnología': {
      laptop: ['Portátil', 'M4 5h16v10H4zM2 19h20l-2-4H4z'],
      monitor: ['Pantalla', 'M3 4h18v12H3zM8 21h8M12 16v5'],
      smartphone: ['Móvil', 'M7 2h10v20H7zM11 18h2'],
      cloud: ['Nube', 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z'],
      database: ['Base de datos', 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'],
      server: ['Servidor', 'M3 4h18v7H3zM3 13h18v7H3zM7 7.5h.01M7 16.5h.01'],
      code: ['Código', 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16'],
      cpu: ['Procesador', 'M7 7h10v10H7zM10 10h4v4h-4zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4'],
      robot: ['Robot', 'M5 9h14v10H5zM12 5v4M9 13h.01M15 13h.01M9 16h6M2 13v3M22 13v3M12 5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
      camera: ['Cámara', 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
      video: ['Vídeo', 'M3 6h13v12H3zM16 10l5-3v10l-5-3'],
      music: ['Música', 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'],
      mic: ['Micrófono', 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM5 11a7 7 0 0 0 14 0M12 18v3'],
      printer: ['Impresora', 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6z'],
      battery: ['Batería', 'M3 7h16v10H3zM19 10h2v4h-2M6 10h6v4H6z'],
    },
    'Educación y ciencia': {
      book: ['Libro', 'M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z'],
      graduation: ['Graduación', 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5M22 9v6'],
      pencil: ['Lápiz', 'M15 4l5 5L9 20H4v-5zM13 6l5 5'],
      flask: ['Laboratorio', 'M9 3h6M10 3v6L4 19a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10'],
      atom: ['Ciencia', 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 21c2.2 0 4-4 4-9s-1.8-9-4-9-4 4-4 9 1.8 9 4 9zM4.2 7.5c1.1-1.9 5.4-1.3 9.8 1.2s7 6.1 5.8 8-5.4 1.3-9.8-1.2-7-6.1-5.8-8zM19.8 7.5c-1.1-1.9-5.4-1.3-9.8 1.2s-7 6.1-5.8 8 5.4 1.3 9.8-1.2 7-6.1 5.8-8z'],
      palette: ['Arte', 'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8zM7.5 11h.01M10 7h.01M15 7.5h.01'],
      ruler: ['Medida', 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2'],
      calculator: ['Cálculo', 'M5 2h14v20H5zM8 5h8v4H8zM8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01'],
      microscope: ['Investigación', 'M6 21h14M9 18h6M12 18a6 6 0 0 0 6-6M9 3l4 1-2 7-4-1zM10 10l-1 4'],
    },
    'Tiempo y lugar': {
      calendar: ['Calendario', 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4'],
      clock: ['Reloj', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'],
      stopwatch: ['Cronómetro', 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M10 2h4M12 2v3'],
      hourglass: ['Plazo', 'M6 3h12M6 21h12M7 3c0 6 10 5 10 9s-10 3-10 9M17 3c0 6-10 5-10 9s10 3 10 9'],
      mapPin: ['Ubicación', 'M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12zM12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
      map: ['Mapa', 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15'],
      car: ['Coche', 'M3 16v-4l2-5h14l2 5v4zM3 16v3h3v-3M18 16v3h3v-3M7 13h.01M17 13h.01'],
      plane: ['Viaje', 'M21 15l-8-5V4a1 1 0 0 0-2 0v6l-8 5v2l8-2.5V19l-2 1.5V22l3-1 3 1v-1.5L13 19v-4.5l8 2.5z'],
      truck: ['Envío', 'M2 6h12v10H2zM14 10h4l4 4v2h-8M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
      bike: ['Bicicleta', 'M6 18a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM18 18a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM6 14l4-7h5l3 7M9 7H7M12 14l3-7'],
    },
    'Naturaleza y salud': {
      leaf: ['Ecología', 'M5 19c0-9 6-14 15-15-1 9-6 15-15 15zM5 19l8-8'],
      tree: ['Árbol', 'M12 3l7 9h-4l4 5H5l4-5H5zM12 17v4'],
      sun: ['Sol', 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'],
      drop: ['Agua', 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'],
      fire: ['Energía', 'M12 21a6 6 0 0 1-6-6c0-4 3-5 3-9 3 1.5 5 4 5 6 1-.5 1.5-1.5 1.5-2.5 1.5 1.5 2.5 3.5 2.5 5.5a6 6 0 0 1-6 6z'],
      bolt: ['Electricidad', 'M13 2L4 14h7l-1 8 9-12h-7z'],
      pulse: ['Salud', 'M3 12h4l2-5 4 10 2-5h6'],
      pill: ['Medicina', 'M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7zM7 10l7 7'],
      hospital: ['Hospital', 'M3 21V5h18v16M9 21v-5h6v5M12 8v5M9.5 10.5h5'],
      coffee: ['Café', 'M4 8h12v6a6 6 0 0 1-12 0zM16 10h2a2 2 0 0 1 0 4h-2M8 2v3M12 2v3'],
      ball: ['Deporte', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7l4 3-1.5 5h-5L8 10z'],
      trophy: ['Trofeo', 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6'],
      gift: ['Regalo', 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C10 4 7 4 7 6s3 2 5 2M12 8c2-4 5-4 5-2s-3 2-5 2'],
      paw: ['Mascotas', 'M12 20c-3 0-5-1.5-5-3.5S9.5 12 12 12s5 2.5 5 4.5-2 3.5-5 3.5zM6 11a1.5 2 0 1 0 0-.01M18 11a1.5 2 0 1 0 0-.01M9 7a1.5 2 0 1 0 0-.01M15 7a1.5 2 0 1 0 0-.01'],
    },
  };
  const ICON_FLAT = {};
  for (const cat in ICONS) for (const k in ICONS[cat]) ICON_FLAT[k] = { n: ICONS[cat][k][0], d: ICONS[cat][k][1], cat };
  PR.shapes.ICONS = ICONS;
  PR.shapes.icon = (id) => ICON_FLAT[id] || null;
  PR.shapes.iconIds = () => Object.keys(ICON_FLAT);
})(typeof window !== 'undefined' ? window : globalThis);

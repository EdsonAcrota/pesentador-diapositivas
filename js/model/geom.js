/* Geometría: combinar formas (unir, combinar, fragmentar, intersecar y restar) y reconocer los trazos
   de lápiz como formas (línea, rectángulo, elipse, triángulo, rombo o polígono).
   Para combinar, cada forma se dibuja en una máscara de píxeles (con su giro y volteo), se operan las
   máscaras y se recorre el borde del resultado; el contorno se simplifica y se guarda como forma libre
   con varios trazados (los huecos se resuelven con la regla par-impar). */
(function (root) {
  'use strict';
  const PR = root.PR;

  // ---------------------------------------------------------------- utilidades
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function segDist(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    if (!L) return dist(p, a);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  }
  // simplificación de Douglas-Peucker (polilínea abierta)
  function simplify(pts, tol) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [i, j] = stack.pop();
      let md = -1, mi = -1;
      for (let k = i + 1; k < j; k++) { const d = segDist(pts[k], pts[i], pts[j]); if (d > md) { md = d; mi = k; } }
      if (md > tol) { keep[mi] = 1; stack.push([i, mi], [mi, j]); }
    }
    return pts.filter((p, k) => keep[k]);
  }
  // polígono cerrado: se parte por el punto más lejano del primero
  function simplifyClosed(pts, tol) {
    if (pts.length < 4) return pts.slice();
    let far = 0, fd = -1;
    for (let k = 1; k < pts.length; k++) { const d = dist(pts[0], pts[k]); if (d > fd) { fd = d; far = k; } }
    const a = simplify(pts.slice(0, far + 1), tol), b = simplify(pts.slice(far).concat([pts[0]]), tol);
    return a.concat(b.slice(1, -1));
  }
  const area = (poly) => { let s = 0; for (let i = 0, n = poly.length; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
  const bboxOf = (pts) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  };

  // ---------------------------------------------------------------- reconocer un trazo
  // pts: [[x, y], …] en puntos de la diapositiva. Devuelve {kind: 'line', box} o {kind: 'shape', shape, box, pts?}
  function recognize(pts) {
    pts = (pts || []).filter((p) => p && isFinite(p[0]) && isFinite(p[1]));
    if (pts.length < 2) return null;
    const bb = bboxOf(pts);
    const diag = Math.hypot(bb.w, bb.h);
    if (diag < 4) return null;
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
    const a = pts[0], b = pts[pts.length - 1];
    const gap = dist(a, b);
    const closed = pts.length > 5 && gap < Math.max(0.22 * diag, 0.12 * len) && len > 1.6 * diag;
    if (!closed) {
      // ¿es recta? (ningún punto se aparta mucho de la cuerda)
      const chord = gap;
      let md = 0;
      for (const p of pts) md = Math.max(md, segDist(p, a, b));
      if (chord > 6 && md < Math.max(3, 0.08 * chord)) {
        let x1 = a[0], y1 = a[1], x2 = b[0], y2 = b[1];
        const ang = Math.abs(Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI);
        if (ang < 7 || ang > 173) { const y = (y1 + y2) / 2; y1 = y2 = y; }
        else if (Math.abs(ang - 90) < 7) { const x = (x1 + x2) / 2; x1 = x2 = x; }
        return { kind: 'line', box: { x: PR.round(Math.min(x1, x2), 2), y: PR.round(Math.min(y1, y2), 2), w: PR.round(Math.abs(x2 - x1), 2), h: PR.round(Math.abs(y2 - y1), 2), flipH: x2 < x1 || undefined, flipV: y2 < y1 || undefined } };
      }
      return null;
    }
    const box = { x: PR.round(bb.x0, 2), y: PR.round(bb.y0, 2), w: PR.round(Math.max(4, bb.w), 2), h: PR.round(Math.max(4, bb.h), 2) };
    const ring = pts.slice();
    if (gap > 0.5) ring.push(a);
    const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2, rx = Math.max(1, bb.w / 2), ry = Math.max(1, bb.h / 2);
    // elipse: la distancia normalizada al centro es casi 1 en todos los puntos
    let dev = 0;
    for (const p of ring) dev += Math.abs(Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1);
    dev /= ring.length;
    // rectángulo: casi todos los puntos están cerca de los bordes de la caja
    const tolB = 0.1 * Math.min(bb.w, bb.h) + 2;
    let nearEdge = 0;
    for (const p of ring) if (Math.min(Math.abs(p[0] - bb.x0), Math.abs(p[0] - bb.x1), Math.abs(p[1] - bb.y0), Math.abs(p[1] - bb.y1)) < tolB) nearEdge++;
    const edgeRatio = nearEdge / ring.length;
    // esquinas del polígono simplificado
    const poly = simplifyClosed(ring.slice(0, -1).length > 3 ? ring.slice(0, -1) : ring, 0.09 * diag);
    const corners = poly.length;
    const square = (b0) => { if (Math.abs(b0.w - b0.h) < 0.12 * Math.max(b0.w, b0.h)) { const s = (b0.w + b0.h) / 2; b0.w = b0.h = PR.round(s, 2); } return b0; };
    if (edgeRatio > 0.86 && corners >= 4 && corners <= 6) return { kind: 'shape', shape: 'rect', box: square(box) };
    if (dev < 0.13 && corners >= 4) return { kind: 'shape', shape: 'ellipse', box: square(box) };
    if (corners === 3) {
      // triángulo isósceles (vértice arriba) o rectángulo
      const top = poly.reduce((m, p) => (p[1] < m[1] ? p : m), poly[0]);
      const rel = (top[0] - bb.x0) / Math.max(1, bb.w);
      if (rel > 0.3 && rel < 0.7) return { kind: 'shape', shape: 'triangle', box };
      if (rel <= 0.15) return { kind: 'shape', shape: 'rtTriangle', box };
      return { kind: 'shape', shape: 'custom', box, pts: poly.map((p) => [PR.round((p[0] - bb.x0) / Math.max(1, bb.w), 4), PR.round((p[1] - bb.y0) / Math.max(1, bb.h), 4)]) };
    }
    if (corners === 4) {
      // rombo: las esquinas están en los puntos medios de los lados de la caja
      const mids = [[cx, bb.y0], [bb.x1, cy], [cx, bb.y1], [bb.x0, cy]];
      if (poly.every((p) => mids.some((m) => dist(p, m) < 0.2 * diag))) return { kind: 'shape', shape: 'diamond', box };
    }
    if (dev < 0.2 && corners >= 6) return { kind: 'shape', shape: 'ellipse', box };
    if (edgeRatio > 0.8) return { kind: 'shape', shape: 'rect', box };
    if (corners >= 3 && corners <= 10) return { kind: 'shape', shape: 'custom', box, pts: poly.map((p) => [PR.round((p[0] - bb.x0) / Math.max(1, bb.w), 4), PR.round((p[1] - bb.y0) / Math.max(1, bb.h), 4)]) };
    return null;
  }

  // ---------------------------------------------------------------- combinar formas
  const canvasOf = (w, h) => {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  };
  // trazados (SVG) de una forma en su tamaño real
  function shapePaths(el) {
    const w = Math.max(0.01, el.w), h = Math.max(0.01, el.h);
    if (el.shape === 'custom') {
      const polys = el.paths && el.paths.length ? el.paths : el.pts ? [el.pts] : [];
      return { rule: 'evenodd', ds: polys.map((p) => PR.shapes.freeform(p, w, h, true)) };
    }
    return { rule: 'nonzero', ds: PR.shapes.parts(el.shape || 'rect', w, h, el.adj).filter((p) => p.fill !== 'none').map((p) => p.d) };
  }
  // recorre el borde de una máscara (píxeles a 1) y devuelve los contornos cerrados (en píxeles)
  function trace(mask, W, H) {
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1;
    const ex0 = [], ey0 = [], ex1 = [], ey1 = [], pix = [];
    const out = new Map();
    const VW = W + 1;
    const add = (x0, y0, x1, y1, p) => {
      const i = ex0.length;
      ex0.push(x0); ey0.push(y0); ex1.push(x1); ey1.push(y1); pix.push(p);
      const k = y0 * VW + x0;
      const l = out.get(k);
      if (l) l.push(i); else out.set(k, [i]);
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (mask[y * W + x] !== 1) continue;
        const p = y * W + x;
        if (!inside(x, y - 1)) add(x + 1, y, x, y, p);
        if (!inside(x - 1, y)) add(x, y, x, y + 1, p);
        if (!inside(x, y + 1)) add(x, y + 1, x + 1, y + 1, p);
        if (!inside(x + 1, y)) add(x + 1, y + 1, x + 1, y, p);
      }
    }
    const used = new Uint8Array(ex0.length);
    const loops = [];
    for (let s = 0; s < ex0.length; s++) {
      if (used[s]) continue;
      const loop = [];
      let e = s, guard = 0;
      while (e >= 0 && !used[e] && guard++ < 4e6) {
        used[e] = 1;
        loop.push([ex0[e], ey0[e]]);
        const cand = out.get(ey1[e] * VW + ex1[e]) || [];
        let next = -1;
        for (const c of cand) if (!used[c] && pix[c] === pix[e]) { next = c; break; }
        if (next < 0) for (const c of cand) if (!used[c]) { next = c; break; }
        e = next;
      }
      if (loop.length >= 4) loops.push(loop);
    }
    return loops;
  }
  // de esquinas de píxel a un contorno suave: puntos medios de los lados y simplificación
  function smoothLoop(loop) {
    const n = loop.length, mid = [];
    for (let i = 0; i < n; i++) { const p = loop[i], q = loop[(i + 1) % n]; mid.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); }
    return simplifyClosed(mid, 0.7);
  }
  // shapes: elementos de forma; how: 'union' | 'combine' | 'fragment' | 'intersect' | 'subtract'
  // Devuelve {paths, x, y, w, h} o, al fragmentar, {pieces: [{paths, x, y, w, h}, …]}
  async function merge(slide, shapes, how) {
    if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return null;
    const O = PR.ops;
    const items = shapes.map((el) => ({ el, b: O.absBox(slide, el.id) || el }));
    // caja de todas las formas, con su giro
    const corners = [];
    for (const { b } of items) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = ((b.rot || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
      for (const [dx, dy] of [[-b.w / 2, -b.h / 2], [b.w / 2, -b.h / 2], [b.w / 2, b.h / 2], [-b.w / 2, b.h / 2]]) corners.push([cx + dx * c - dy * s, cy + dx * s + dy * c]);
    }
    const bb = bboxOf(corners);
    if (!(bb.w > 0) || !(bb.h > 0)) return null;
    const PAD = 2;
    const k = Math.min(6, 1000 / Math.max(bb.w, bb.h));
    const W = Math.ceil(bb.w * k) + PAD * 2, H = Math.ceil(bb.h * k) + PAD * 2;
    const masks = items.map(({ el, b }) => {
      const cv = canvasOf(W, H), g = cv.getContext('2d');
      g.setTransform(k, 0, 0, k, PAD - bb.x0 * k, PAD - bb.y0 * k);
      g.translate(b.x + b.w / 2, b.y + b.h / 2);
      if (b.rot) g.rotate(((b.rot || 0) * Math.PI) / 180);
      g.scale(el.flipH ? -1 : 1, el.flipV ? -1 : 1);
      g.translate(-b.w / 2, -b.h / 2);
      const sp = shapePaths(Object.assign({}, el, { w: b.w, h: b.h }));
      g.fillStyle = '#000';
      for (const d of sp.ds) { try { g.fill(new Path2D(d), sp.rule); } catch (e) { /* trazado no válido */ } }
      const data = g.getImageData(0, 0, W, H).data;
      const m = new Uint8Array(W * H);
      for (let i = 0; i < m.length; i++) m[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
      return m;
    });
    const toResult = (mask) => {
      const loops = trace(mask, W, H).map(smoothLoop).filter((p) => p.length >= 3 && Math.abs(area(p)) >= 6);
      if (!loops.length) return null;
      const pts = loops.map((p) => p.map(([x, y]) => [bb.x0 + (x - PAD) / k, bb.y0 + (y - PAD) / k]));
      const rb = bboxOf(pts.flat());
      const w = Math.max(1, rb.w), hh = Math.max(1, rb.h);
      return {
        x: PR.round(rb.x0, 2), y: PR.round(rb.y0, 2), w: PR.round(w, 2), h: PR.round(hh, 2),
        paths: pts.map((p) => p.map(([x, y]) => [PR.round((x - rb.x0) / w, 4), PR.round((y - rb.y0) / hh, 4)])),
      };
    };
    const N = W * H;
    if (how === 'fragment') {
      // una pieza por cada combinación de formas que se solapan
      const code = new Int32Array(N);
      masks.forEach((m, i) => { for (let p = 0; p < N; p++) if (m[p]) code[p] |= 1 << (i % 31); });
      const codes = new Set();
      for (let p = 0; p < N; p++) if (code[p]) codes.add(code[p]);
      const pieces = [];
      for (const c of codes) {
        const m = new Uint8Array(N);
        let n = 0;
        for (let p = 0; p < N; p++) if (code[p] === c) { m[p] = 1; n++; }
        if (n < 12) continue;
        const r = toResult(m);
        if (r) pieces.push(r);
      }
      return pieces.length ? { pieces } : null;
    }
    const out = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      let v;
      if (how === 'intersect') { v = 1; for (const m of masks) if (!m[p]) { v = 0; break; } }
      else if (how === 'subtract') { v = masks[0][p]; if (v) for (let i = 1; i < masks.length; i++) if (masks[i][p]) { v = 0; break; } }
      else if (how === 'combine') { let c = 0; for (const m of masks) c += m[p]; v = c % 2; }
      else { v = 0; for (const m of masks) if (m[p]) { v = 1; break; } }
      out[p] = v;
    }
    return toResult(out);
  }

  PR.geom = { recognize, merge, simplify, simplifyClosed, trace, area };
})(typeof window !== 'undefined' ? window : globalThis);

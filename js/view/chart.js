/* Gráficos de las diapositivas, dibujados en SVG a partir de sus datos:
   {kind: col|bar|line|area|pie|doughnut|scatter|radar|funnel, stack: none|stack|pct, cats: [...],
    series: [{n, v: [...], c?}], title, legend: r|b|t|l|none, labels, grid, markers, smooth, axis: {x, y}}. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const f = (n) => Math.round(n * 100) / 100;
  const esc = (s) => PR.esc(s);

  const KINDS = [
    { id: 'col', n: 'Columnas agrupadas', stack: 'none' }, { id: 'col', n: 'Columnas apiladas', stack: 'stack' }, { id: 'col', n: 'Columnas 100 % apiladas', stack: 'pct' },
    { id: 'bar', n: 'Barras agrupadas', stack: 'none' }, { id: 'bar', n: 'Barras apiladas', stack: 'stack' }, { id: 'bar', n: 'Barras 100 % apiladas', stack: 'pct' },
    { id: 'line', n: 'Líneas', stack: 'none' }, { id: 'line', n: 'Líneas con marcadores', stack: 'none', markers: true }, { id: 'line', n: 'Líneas suavizadas', stack: 'none', smooth: true },
    { id: 'area', n: 'Áreas', stack: 'none' }, { id: 'area', n: 'Áreas apiladas', stack: 'stack' },
    { id: 'pie', n: 'Circular' }, { id: 'doughnut', n: 'Anillos' }, { id: 'scatter', n: 'Dispersión (XY)' }, { id: 'radar', n: 'Radial' }, { id: 'funnel', n: 'Embudo' },
  ];

  // valores «bonitos» para las divisiones de los ejes
  function niceStep(range, ticks) {
    const raw = range / Math.max(1, ticks), mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), r = raw / mag;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  }
  function scale(min, max, ticks) {
    if (min === max) { if (min === 0) max = 1; else if (min > 0) min = 0; else max = 0; }
    const step = niceStep(max - min, ticks || 5);
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const vals = [];
    for (let v = lo; v <= hi + step / 2; v += step) vals.push(Math.abs(v) < step / 1e6 ? 0 : v);
    return { lo, hi, step, vals };
  }
  const fmt = (v, pct) => (pct ? PR.fmtNum(v * 100, 0) + ' %' : PR.fmtNum(v, Math.abs(v) < 10 && v % 1 ? 1 : 0));

  function seriesColor(d, i, theme) {
    const s = d.series[i];
    if (s && s.c) return PR.themes.color(s.c, theme);
    const k = i % 6, round = Math.floor(i / 6);
    const ref = 'acc' + (k + 1) + (round === 1 ? '-25' : round === 2 ? '+40' : round >= 3 ? '-50' : '');
    return PR.themes.color(ref, theme);
  }
  function catColor(d, i, theme) {
    const pc = d.pointColors && d.pointColors[i];
    if (pc) return PR.themes.color(pc, theme);
    return seriesColor({ series: [] }, i, theme);
  }
  // curva suave (Catmull-Rom a Bézier)
  function smoothPath(pts) {
    if (pts.length < 3) return 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L');
    let d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += 'C' + f(c1[0]) + ' ' + f(c1[1]) + ' ' + f(c2[0]) + ' ' + f(c2[1]) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d;
  }
  const arc = (cx, cy, r, a0, a1) => { const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1); return { x0, y0, x1, y1, large: a1 - a0 > Math.PI ? 1 : 0 }; };

  function svg(d, w, h, theme, opts) {
    opts = opts || {};
    d = d || {};
    const kind = d.kind || 'col', series = (d.series || []).filter((s) => s && Array.isArray(s.v)), cats = d.cats || [];
    const font = PR.fontCss(PR.themes.font(d.font || '+mn', theme));
    const txt = PR.themes.color(d.tc || 'tx1+25', theme) || '#595959';
    const gridC = PR.themes.color('tx1+85', theme) || '#d9d9d9';
    const fs = Math.max(7, Math.min(16, (d.fs || 12) * Math.min(1, Math.max(0.6, Math.min(w, h) / 300))));
    let out = '';
    const T = (x, y, s, o) => { o = o || {}; return '<text x="' + f(x) + '" y="' + f(y) + '" font-size="' + f(o.fs || fs) + '" fill="' + (o.c || txt) + '"' + (o.anchor ? ' text-anchor="' + o.anchor + '"' : '') + (o.b ? ' font-weight="700"' : '') + (o.base ? ' dominant-baseline="' + o.base + '"' : '') + (o.rot ? ' transform="rotate(' + o.rot + ' ' + f(x) + ' ' + f(y) + ')"' : '') + '>' + esc(s) + '</text>'; };
    let top = 6, bottom = h - 6, left = 6, right = w - 6;
    if (d.title) { out += T(w / 2, 6 + fs * 1.4, d.title, { fs: fs * 1.45, anchor: 'middle', c: PR.themes.color('tx1+15', theme) }); top += fs * 2.2; }
    // leyenda
    const pieLike = kind === 'pie' || kind === 'doughnut' || kind === 'funnel';
    const legItems = pieLike ? cats.map((c, i) => ({ n: String(c), c: catColor(d, i, theme) })) : series.map((s, i) => ({ n: s.n || 'Serie ' + (i + 1), c: seriesColor(d, i, theme) }));
    const leg = d.legend == null ? 'b' : d.legend;
    if (leg !== 'none' && legItems.length && kind !== 'funnel') {
      const sw = fs * 0.8, gap = fs * 0.9;
      if (leg === 'r' || leg === 'l') {
        const lw = Math.min(w * 0.35, Math.max(...legItems.map((it) => it.n.length)) * fs * 0.55 + sw + 10);
        const lx = leg === 'r' ? w - lw - 4 : 6, ly0 = (top + bottom) / 2 - (legItems.length * fs * 1.5) / 2;
        legItems.forEach((it, i) => { const y = ly0 + i * fs * 1.5; out += '<rect x="' + f(lx) + '" y="' + f(y) + '" width="' + f(sw) + '" height="' + f(sw) + '" fill="' + it.c + '"/>' + T(lx + sw + 5, y + sw * 0.85, it.n); });
        if (leg === 'r') right = lx - 8; else left = lx + lw + 4;
      } else {
        const widths = legItems.map((it) => sw + 5 + it.n.length * fs * 0.55 + gap);
        const total = widths.reduce((a, b) => a + b, 0);
        let x = Math.max(6, (w - total) / 2);
        const y = leg === 't' ? top + 2 : h - fs * 1.4;
        legItems.forEach((it, i) => { out += '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(sw) + '" height="' + f(sw) + '" fill="' + it.c + '"/>' + T(x + sw + 5, y + sw * 0.85, it.n); x += widths[i]; });
        if (leg === 't') top += fs * 1.8; else bottom -= fs * 1.9;
      }
    }
    if (!series.length) return wrap(out + T(w / 2, h / 2, 'Sin datos', { anchor: 'middle' }));

    // ---------------------------------------------------------------- circular y anillos
    if (kind === 'pie' || kind === 'doughnut') {
      const vals = (series[0].v || []).map((v) => Math.max(0, +v || 0));
      const sum = vals.reduce((a, b) => a + b, 0) || 1;
      const cx = (left + right) / 2, cy = (top + bottom) / 2, r = Math.max(4, Math.min(right - left, bottom - top) / 2 - 4), ri = kind === 'doughnut' ? r * (d.hole || 0.5) : 0;
      let a = -Math.PI / 2 + ((d.firstAngle || 0) * Math.PI / 180);
      vals.forEach((v, i) => {
        if (!v) return;
        const a1 = a + (v / sum) * Math.PI * 2, c = catColor(d, i, theme);
        const exp = d.explode && d.explode[i] ? r * 0.08 : 0, mid = (a + a1) / 2, ox = Math.cos(mid) * exp, oy = Math.sin(mid) * exp;
        if (v / sum >= 0.9999) {
          out += '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="' + c + '" stroke="#fff" stroke-width="1"/>';
          if (ri) out += '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(ri) + '" fill="' + (opts.bg || 'none') + '"/>';
        } else {
          const o = arc(cx + ox, cy + oy, r, a, a1);
          let p = 'M' + f(ri ? cx + ox + ri * Math.cos(a) : cx + ox) + ' ' + f(ri ? cy + oy + ri * Math.sin(a) : cy + oy) + 'L' + f(o.x0) + ' ' + f(o.y0) + 'A' + f(r) + ' ' + f(r) + ' 0 ' + o.large + ' 1 ' + f(o.x1) + ' ' + f(o.y1);
          if (ri) { const q = arc(cx + ox, cy + oy, ri, a, a1); p += 'L' + f(q.x1) + ' ' + f(q.y1) + 'A' + f(ri) + ' ' + f(ri) + ' 0 ' + q.large + ' 0 ' + f(q.x0) + ' ' + f(q.y0); }
          out += '<path d="' + p + 'Z" fill="' + c + '" stroke="#fff" stroke-width="1.2"/>';
        }
        if (d.labels !== false) {
          const lr = ri ? (r + ri) / 2 : r * 0.65, lx = cx + ox + Math.cos(mid) * lr, ly = cy + oy + Math.sin(mid) * lr;
          const label = d.labelPct === false ? fmt(v) : PR.fmtNum((v / sum) * 100, 0) + ' %';
          if (v / sum > 0.035) out += T(lx, ly, label, { anchor: 'middle', base: 'middle', c: PR.luma(c) < 0.6 ? '#ffffff' : '#262626', b: true });
        }
        a = a1;
      });
      return wrap(out);
    }
    // ---------------------------------------------------------------- embudo
    if (kind === 'funnel') {
      const vals = (series[0].v || []).map((v) => Math.max(0, +v || 0)), max = Math.max(...vals, 1);
      const n = vals.length, bh = (bottom - top) / Math.max(1, n), cx = (left + right) / 2, maxW = right - left - 8;
      vals.forEach((v, i) => {
        const bw = Math.max(2, (v / max) * maxW), y = top + i * bh, c = catColor(d, 0, theme);
        out += '<rect x="' + f(cx - bw / 2) + '" y="' + f(y + 1) + '" width="' + f(bw) + '" height="' + f(bh - 2) + '" fill="' + c + '"/>';
        out += T(cx, y + bh / 2, (cats[i] != null ? cats[i] + ': ' : '') + fmt(v), { anchor: 'middle', base: 'middle', c: '#ffffff', b: true });
      });
      return wrap(out);
    }
    // ---------------------------------------------------------------- radial
    if (kind === 'radar') {
      const all = series.flatMap((s) => s.v.map((v) => +v || 0));
      const sc = scale(Math.min(0, ...all), Math.max(...all), 4);
      const cx = (left + right) / 2, cy = (top + bottom) / 2 + fs * 0.3, r = Math.max(4, Math.min(right - left, bottom - top) / 2 - fs * 1.6), n = Math.max(3, cats.length);
      const pt = (i, v) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2, rr = ((v - sc.lo) / (sc.hi - sc.lo || 1)) * r; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; };
      for (const v of sc.vals) { const ring = Array.from({ length: n }, (_, i) => pt(i, v)); out += '<path d="M' + ring.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z" fill="none" stroke="' + gridC + '" stroke-width="0.75"/>'; }
      for (let i = 0; i < n; i++) { const p = pt(i, sc.hi); out += '<line x1="' + f(cx) + '" y1="' + f(cy) + '" x2="' + f(p[0]) + '" y2="' + f(p[1]) + '" stroke="' + gridC + '" stroke-width="0.75"/>'; const q = pt(i, sc.hi + (sc.hi - sc.lo) * 0.12); out += T(q[0], q[1], cats[i] != null ? cats[i] : '', { anchor: 'middle', base: 'middle' }); }
      series.forEach((s, si) => {
        const c = seriesColor(d, si, theme), pts = s.v.map((v, i) => pt(i, +v || 0));
        out += '<path d="M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z" fill="' + PR.rgba(c, d.filled ? 0.35 : 0) + '" stroke="' + c + '" stroke-width="2"/>';
        if (d.markers) for (const p of pts) out += '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="3" fill="' + c + '"/>';
      });
      return wrap(out);
    }
    // ---------------------------------------------------------------- ejes (columnas, barras, líneas, áreas, dispersión)
    const horiz = kind === 'bar', stack = (kind === 'col' || kind === 'bar' || kind === 'area') ? d.stack || 'none' : 'none', pct = stack === 'pct';
    const n = kind === 'scatter' ? Math.max(...series.map((s) => s.v.length)) : cats.length || Math.max(...series.map((s) => s.v.length));
    const val = (si, i) => +series[si].v[i] || 0;
    let min = 0, max = 0;
    if (stack !== 'none') {
      for (let i = 0; i < n; i++) {
        let pos = 0, neg = 0, tot = 0;
        series.forEach((s, si) => { const v = val(si, i); if (v >= 0) pos += v; else neg += v; tot += Math.abs(v); });
        if (pct) { max = 1; min = Math.min(min, tot ? neg / tot : 0); } else { max = Math.max(max, pos); min = Math.min(min, neg); }
      }
    } else for (const s of series) for (const v of s.v) { const x = +v || 0; max = Math.max(max, x); min = Math.min(min, x); }
    if (kind === 'line' || kind === 'scatter') { const all = series.flatMap((s) => s.v.map((v) => +v || 0)); if (all.length) { min = Math.min(...all); max = Math.max(...all); if (min > 0 && min < max * 0.6) min = 0; } }
    const sc = scale(min, max, Math.max(2, Math.round((horiz ? right - left : bottom - top) / (fs * 3.2))));
    // espacio para las etiquetas de los ejes
    const valLabelW = Math.max(...sc.vals.map((v) => fmt(v, pct).length)) * fs * 0.58 + 6;
    const catLabels = kind === 'scatter' ? [] : Array.from({ length: n }, (_, i) => (cats[i] != null ? String(cats[i]) : String(i + 1)));
    if (d.axis && d.axis.y) { out += T(left + fs * 0.6, (top + bottom) / 2, d.axis.y, { anchor: 'middle', rot: -90 }); left += fs * 1.4; }
    if (d.axis && d.axis.x) { out += T((left + right) / 2, bottom - 2, d.axis.x, { anchor: 'middle' }); bottom -= fs * 1.5; }
    let px0, px1, py0, py1;
    if (horiz) {
      const catW = Math.min((right - left) * 0.35, Math.max(...catLabels.map((c) => c.length), 1) * fs * 0.58 + 8);
      px0 = left + catW; px1 = right - 4; py0 = top + 4; py1 = bottom - fs * 1.6;
    } else { px0 = left + valLabelW; px1 = right - 4; py0 = top + 4; py1 = bottom - fs * 1.7; }
    const V = (v) => (horiz ? px0 + ((v - sc.lo) / (sc.hi - sc.lo || 1)) * (px1 - px0) : py1 - ((v - sc.lo) / (sc.hi - sc.lo || 1)) * (py1 - py0));
    // cuadrícula y etiquetas de valores
    for (const v of sc.vals) {
      const p = V(v);
      if (d.grid !== false) out += horiz ? '<line x1="' + f(p) + '" y1="' + f(py0) + '" x2="' + f(p) + '" y2="' + f(py1) + '" stroke="' + gridC + '" stroke-width="0.75"/>' : '<line x1="' + f(px0) + '" y1="' + f(p) + '" x2="' + f(px1) + '" y2="' + f(p) + '" stroke="' + gridC + '" stroke-width="0.75"/>';
      out += horiz ? T(p, py1 + fs * 1.2, fmt(v, pct), { anchor: 'middle' }) : T(px0 - 5, p, fmt(v, pct), { anchor: 'end', base: 'middle' });
    }
    // eje de categorías
    const zero = V(Math.max(sc.lo, Math.min(sc.hi, 0)));
    out += horiz ? '<line x1="' + f(zero) + '" y1="' + f(py0) + '" x2="' + f(zero) + '" y2="' + f(py1) + '" stroke="' + PR.themes.color('tx1+65', theme) + '" stroke-width="1"/>' : '<line x1="' + f(px0) + '" y1="' + f(zero) + '" x2="' + f(px1) + '" y2="' + f(zero) + '" stroke="' + PR.themes.color('tx1+65', theme) + '" stroke-width="1"/>';
    if (kind === 'scatter') {
      const xs = series[0].xs || cats.map((c) => PR.num(c));
      const xsc = scale(Math.min(0, ...xs.map((x) => +x || 0)), Math.max(...xs.map((x) => +x || 0), 1), 5);
      const X = (x) => px0 + ((x - xsc.lo) / (xsc.hi - xsc.lo || 1)) * (px1 - px0);
      for (const v of xsc.vals) out += T(X(v), py1 + fs * 1.2, fmt(v), { anchor: 'middle' });
      series.forEach((s, si) => {
        const c = seriesColor(d, si, theme), sx = s.xs || xs;
        s.v.forEach((v, i) => { out += '<circle cx="' + f(X(+sx[i] || 0)) + '" cy="' + f(V(+v || 0)) + '" r="' + f(Math.max(2.5, fs * 0.33)) + '" fill="' + c + '"/>'; });
      });
      return wrap(out);
    }
    const band = (horiz ? py1 - py0 : px1 - px0) / Math.max(1, n);
    catLabels.forEach((c, i) => {
      const mid = (horiz ? py0 : px0) + band * (i + 0.5);
      const maxChars = Math.max(3, Math.floor(band / (fs * 0.55)));
      const label = !horiz && c.length > maxChars ? c.slice(0, maxChars - 1) + '…' : c;
      out += horiz ? T(px0 - 5, mid, c, { anchor: 'end', base: 'middle' }) : T(mid, py1 + fs * 1.25, label, { anchor: 'middle' });
    });
    if (kind === 'col' || kind === 'bar') {
      const gapW = band * (d.gap == null ? 0.38 : d.gap);
      const groupW = band - gapW, ns = series.length, bw = stack !== 'none' ? groupW : groupW / ns;
      for (let i = 0; i < n; i++) {
        let pos = 0, neg = 0;
        const tot = pct ? series.reduce((a, s, si) => a + Math.abs(val(si, i)), 0) || 1 : 1;
        series.forEach((s, si) => {
          let v = val(si, i);
          if (pct) v /= tot;
          let a0, a1;
          if (stack !== 'none') { if (v >= 0) { a0 = pos; pos += v; a1 = pos; } else { a0 = neg; neg += v; a1 = neg; } }
          else { a0 = 0; a1 = v; }
          const c = (s.pc && s.pc[i] && PR.themes.color(s.pc[i], theme)) || (d.vary && ns === 1 ? catColor(d, i, theme) : seriesColor(d, si, theme));
          const off = (horiz ? py0 : px0) + band * i + gapW / 2 + (stack !== 'none' ? 0 : bw * si);
          const p0 = V(a0), p1 = V(a1);
          if (horiz) out += '<rect x="' + f(Math.min(p0, p1)) + '" y="' + f(off) + '" width="' + f(Math.abs(p1 - p0)) + '" height="' + f(Math.max(0.5, bw - 1)) + '" fill="' + c + '"/>';
          else out += '<rect x="' + f(off) + '" y="' + f(Math.min(p0, p1)) + '" width="' + f(Math.max(0.5, bw - 1)) + '" height="' + f(Math.abs(p1 - p0)) + '" fill="' + c + '"/>';
          if (d.labels && Math.abs(p1 - p0) > fs) {
            const lt = pct ? PR.fmtNum(v * 100, 0) + ' %' : fmt(val(si, i));
            if (horiz) out += T(stack !== 'none' ? (p0 + p1) / 2 : p1 + 3, off + bw / 2, lt, { anchor: stack !== 'none' ? 'middle' : 'start', base: 'middle', c: stack !== 'none' ? '#ffffff' : txt });
            else out += T(off + bw / 2, stack !== 'none' ? (p0 + p1) / 2 : p1 - 3, lt, { anchor: 'middle', base: stack !== 'none' ? 'middle' : 'auto', c: stack !== 'none' ? '#ffffff' : txt });
          }
        });
      }
      return wrap(out);
    }
    // líneas y áreas
    const X = (i) => px0 + band * (i + 0.5);
    const cum = new Array(n).fill(0);
    const layers = series.map((s, si) => s.v.slice(0, n).map((v, i) => { const x = +v || 0; if (stack !== 'none') { cum[i] += x; return cum[i]; } return x; }));
    const order = kind === 'area' && stack === 'none' ? series.map((_, i) => i) : series.map((_, i) => i);
    for (const si of kind === 'area' && stack !== 'none' ? order.slice().reverse() : order) {
      const c = seriesColor(d, si, theme), pts = layers[si].map((v, i) => [X(i), V(v)]);
      if (!pts.length) continue;
      const line = d.smooth ? smoothPath(pts) : 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L');
      if (kind === 'area') {
        out += '<path d="' + line + 'L' + f(pts[pts.length - 1][0]) + ' ' + f(zero) + 'L' + f(pts[0][0]) + ' ' + f(zero) + 'Z" fill="' + PR.rgba(c, stack !== 'none' ? 0.95 : 0.7) + '"/>';
      } else {
        out += '<path d="' + line + '" fill="none" stroke="' + c + '" stroke-width="' + f(Math.max(1.5, fs * 0.2)) + '" stroke-linejoin="round" stroke-linecap="round"/>';
        if (d.markers) for (const p of pts) out += '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="' + f(Math.max(2.5, fs * 0.3)) + '" fill="' + c + '" stroke="#fff" stroke-width="1"/>';
      }
      if (d.labels) layers[si].forEach((v, i) => { out += T(X(i), V(v) - 6, fmt(+series[si].v[i] || 0), { anchor: 'middle' }); });
    }
    return wrap(out);

    function wrap(body) {
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + f(w) + '" height="' + f(h) + '" viewBox="0 0 ' + f(w) + ' ' + f(h) + '" font-family="' + esc(font) + '" style="overflow:visible">' + body + '</svg>';
    }
  }

  // datos <-> tabla de texto (para el editor de datos y la IA)
  function toTable(d) {
    const rows = [[''].concat(d.series.map((s) => s.n || ''))];
    const n = Math.max(d.cats.length, ...d.series.map((s) => s.v.length));
    for (let i = 0; i < n; i++) rows.push([d.cats[i] != null ? String(d.cats[i]) : ''].concat(d.series.map((s) => (s.v[i] == null ? '' : PR.fmtNum(+s.v[i], 4)))));
    return rows;
  }
  function fromTable(rows, base) {
    const d = Object.assign({}, base || {});
    const head = rows[0] || [];
    const cols = head.length - 1;
    const body = rows.slice(1).filter((r) => r.some((c) => String(c || '').trim()));
    d.cats = body.map((r) => String(r[0] == null ? '' : r[0]));
    d.series = [];
    for (let k = 1; k <= cols; k++) {
      if (!String(head[k] || '').trim() && body.every((r) => !String(r[k] || '').trim())) continue;
      const old = base && base.series && base.series[k - 1];
      d.series.push(Object.assign({}, old && old.c ? { c: old.c } : {}, { n: String(head[k] || 'Serie ' + k), v: body.map((r) => PR.num(r[k])) }));
    }
    return d;
  }

  PR.chart = { KINDS, svg, toTable, fromTable, scale };
})(typeof window !== 'undefined' ? window : globalThis);

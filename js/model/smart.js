/* Gráficos SmartArt: convierten una lista de elementos ({t, kids: [{t}]}) en un grupo de formas con un
   diseño (lista, proceso, ciclo, jerarquía, pirámide, Venn…). El grupo guarda {layout, items} en smart;
   cada forma con texto lleva una marca (sm) para volver a leer el texto al cambiar de diseño:
   'i' título del elemento i, 'i+' título y subelementos, 'i*' solo subelementos, 'i.k' subelemento k. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const T = PR.text, O = PR.ops;
  const r2 = (v) => PR.round(v, 2);

  const LAYOUTS = [
    { id: 'blocks', n: 'Lista de bloques básica', cat: 'Lista' },
    { id: 'vlist', n: 'Lista vertical de cuadros', cat: 'Lista' },
    { id: 'numbered', n: 'Lista numerada', cat: 'Lista' },
    { id: 'process', n: 'Proceso básico', cat: 'Proceso' },
    { id: 'chevron', n: 'Proceso de cheurones', cat: 'Proceso' },
    { id: 'steps', n: 'Proceso escalonado', cat: 'Proceso' },
    { id: 'timeline', n: 'Escala de tiempo', cat: 'Proceso' },
    { id: 'cycle', n: 'Ciclo básico', cat: 'Ciclo' },
    { id: 'radial', n: 'Radial básico', cat: 'Ciclo' },
    { id: 'hierarchy', n: 'Organigrama', cat: 'Jerarquía' },
    { id: 'pyramid', n: 'Pirámide básica', cat: 'Pirámide' },
    { id: 'funnel', n: 'Embudo', cat: 'Relación' },
    { id: 'venn', n: 'Venn básico', cat: 'Relación' },
    { id: 'target', n: 'Diana', cat: 'Relación' },
    { id: 'matrix', n: 'Matriz básica', cat: 'Matriz' },
  ];
  const ACC = ['acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6'];

  // ---------------------------------------------------------------- elementos
  function norm(items) {
    const out = (items || []).map((it) => (typeof it === 'string' ? { t: it, kids: [] } : { t: String(it.t || ''), kids: (it.kids || []).map((k) => ({ t: String(typeof k === 'string' ? k : k.t || '') })) }));
    return out.length ? out : [{ t: '', kids: [] }, { t: '', kids: [] }, { t: '', kids: [] }];
  }
  function fromParas(paras) {
    const items = [];
    for (const p of paras || []) {
      const t = T.paraText(p).replace(/\n/g, ' ').trim();
      if (!t) continue;
      if ((p.lvl || 0) > 0 && items.length) items[items.length - 1].kids.push({ t });
      else items.push({ t, kids: [] });
    }
    return items.length ? items : norm([]);
  }
  function readItems(g) {
    const items = PR.clone((g.smart && g.smart.items) || []).map((it) => ({ t: it.t || '', kids: (it.kids || []).slice() }));
    O.walk(g.els, (e) => {
      if (e.sm == null || !e.tx) return;
      const m = /^(\d+)(\+|\*|\.(\d+))?$/.exec(String(e.sm));
      if (!m) return;
      const i = +m[1];
      while (items.length <= i) items.push({ t: '', kids: [] });
      const ps = e.tx.paras.map((p) => T.paraText(p).replace(/\n/g, ' ').trim());
      if (m[2] === '+') { items[i].t = ps[0] || ''; items[i].kids = ps.slice(1).filter(Boolean).map((t) => ({ t })); }
      else if (m[2] === '*') items[i].kids = ps.filter(Boolean).map((t) => ({ t }));
      else if (m[3] != null) items[i].kids[+m[3]] = { t: ps.join(' ').trim() };
      else items[i].t = ps.join(' ').trim();
    });
    return items.map((it) => ({ t: it.t, kids: (it.kids || []).filter((k) => k && k.t) }));
  }

  // ---------------------------------------------------------------- formas
  const longest = (s) => String(s || '').split(/\s+/).reduce((m, w) => Math.max(m, w.length), 0);
  function fontFor(w, h, text, max) {
    const len = Math.max(1, String(text || '').length);
    const byW = w / Math.max(5, longest(text) * 0.62);
    const byArea = Math.sqrt((w * h) / (len * 0.9));
    return PR.clamp(Math.round(Math.min(byW, byArea, h * 0.42, max || 28)), 9, max || 28);
  }
  // forma con texto (c: color del relleno; tc: color del texto)
  function box(s, shape, x, y, w, h, text, o) {
    o = o || {};
    const fill = o.fill === null ? { t: 'none' } : { t: 'solid', c: o.fill || 'acc1' };
    if (o.alpha != null && fill.t === 'solid') fill.a = o.alpha;
    const el = O.newEl('shape', { shape, x: r2(x), y: r2(y), w: r2(Math.max(4, w)), h: r2(Math.max(4, h)), fill, line: o.line || (o.fill === null ? null : { c: 'bg1', w: 1.5 }) }, s);
    if (o.adj) el.adj = o.adj;
    if (o.pts) { el.pts = o.pts; el.closed = true; }
    const sz = o.sz || fontFor(w * (o.tw || 0.86), h * 0.8, text, o.max);
    el.tx.paras = T.mk(text || '', { sz });
    el.tx.paras[0].al = o.al || 'c';
    if (o.kids && o.kids.length) {
      // sangría francesa para que la viñeta no quede pegada al texto (también en PowerPoint)
      const ksz = Math.max(9, Math.round(sz * 0.75));
      for (const k of o.kids) el.tx.paras.push({ lvl: 1, al: 'l', mar: r2(ksz * 0.9), hang: r2(ksz * 0.9), bu: { t: 'char', ch: '•' }, runs: [{ t: k.t, sz: ksz }] });
    }
    el.tx.va = o.va || 'm';
    el.tx.fit = 'shrink';
    el.tx.c = o.tc || (o.fill === null ? 'tx1' : 'auto'); // «auto»: claro u oscuro según el relleno
    if (o.ins) el.tx.ins = o.ins;
    if (o.sm != null) el.sm = o.sm;
    el.name = o.name || 'Forma ' + (o.sm != null ? String(o.sm).replace(/\D.*$/, '') * 1 + 1 : '');
    return el;
  }
  function line(s, x1, y1, x2, y2, c) {
    const el = O.newEl('line', { shape: 'line', x: r2(Math.min(x1, x2)), y: r2(Math.min(y1, y2)), w: r2(Math.abs(x2 - x1)), h: r2(Math.abs(y2 - y1)), line: { c: c || 'acc1', w: 1.5 } }, s);
    if (x2 < x1 !== y2 < y1 && x1 !== x2 && y1 !== y2) el.flipV = true;
    el.name = 'Conector';
    return el;
  }
  const arrow = (s, shape, x, y, w, h, c, rot) => { const el = O.newEl('shape', { shape, x: r2(x), y: r2(y), w: r2(w), h: r2(h), fill: { t: 'solid', c: c || 'acc1+40' }, line: null, rot: rot || 0 }, s); el.name = 'Flecha'; return el; };

  // ---------------------------------------------------------------- diseños
  const GEN = {
    blocks(s, items, W, H) {
      const n = items.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols), g = Math.min(W, H) * 0.05;
      const bw = (W - g * (cols - 1)) / cols, bh = (H - g * (rows - 1)) / rows;
      return items.map((it, i) => box(s, 'rect', (i % cols) * (bw + g), Math.floor(i / cols) * (bh + g), bw, bh, it.t, { fill: 'acc1', kids: it.kids, sm: i + '+' }));
    },
    vlist(s, items, W, H) {
      const n = items.length, g = H * 0.04, bh = (H - g * (n - 1)) / n, hasKids = items.some((it) => it.kids.length);
      const out = [];
      items.forEach((it, i) => {
        const y = i * (bh + g);
        if (!hasKids) { out.push(box(s, 'roundRect', 0, y, W, bh, it.t, { fill: ACC[i % 6], sm: i, al: 'l', ins: [18, 3.6, 7.2, 3.6], adj: [12] })); return; }
        out.push(box(s, 'roundRect', 0, y, W * 0.3, bh, it.t, { fill: 'acc1', sm: i, adj: [12] }));
        out.push(box(s, 'rect', W * 0.31, y, W * 0.69, bh, it.kids.map((k) => k.t).join('\n'), { fill: 'acc1+80', sm: i + '*', al: 'l', line: { c: 'acc1+40', w: 1 } }));
        const last = out[out.length - 1];
        last.tx.paras = it.kids.length ? it.kids.map((k) => { const ksz = fontFor(W * 0.6, bh / Math.max(1, it.kids.length), k.t, 20); return { al: 'l', mar: r2(ksz * 0.9), hang: r2(ksz * 0.9), bu: { t: 'char', ch: '•' }, runs: [{ t: k.t, sz: ksz }] }; }) : T.empty();
      });
      return out;
    },
    numbered(s, items, W, H) {
      const n = items.length, g = H * 0.05, bh = Math.min((H - g * (n - 1)) / n, H * 0.3), d = Math.min(bh, W * 0.12);
      const out = [];
      items.forEach((it, i) => {
        const y = i * (bh + g) + (bh - d) / 2;
        out.push(box(s, 'ellipse', 0, y, d, d, String(i + 1), { fill: ACC[i % 6], max: 40, sz: Math.round(d * 0.42), name: 'Número ' + (i + 1) }));
        out.push(box(s, 'rect', d + W * 0.03, i * (bh + g), W - d - W * 0.03, bh, it.t, { fill: null, sm: i + '+', al: 'l', kids: it.kids, name: 'Texto ' + (i + 1) }));
      });
      return out;
    },
    process(s, items, W, H) {
      const n = items.length, aw = n > 1 ? Math.min(W * 0.05, 36) : 0, g = aw * 0.5;
      const bw = (W - (n - 1) * (aw + 2 * g)) / n, bh = Math.min(H, bw * 0.75), y = (H - bh) / 2;
      const out = [];
      items.forEach((it, i) => {
        const x = i * (bw + aw + 2 * g);
        out.push(box(s, 'roundRect', x, y, bw, bh, it.t, { fill: 'acc1', kids: it.kids, sm: i + '+', adj: [10] }));
        if (i < n - 1) out.push(arrow(s, 'rightArrow', x + bw + g, H / 2 - aw * 0.6, aw, aw * 1.2));
      });
      return out;
    },
    chevron(s, items, W, H) {
      const n = items.length, ov = 0.18;
      const cw = W / (n - (n - 1) * ov), ch = Math.min(H, cw * 0.55), y = (H - ch) / 2;
      return items.map((it, i) => box(s, i === 0 ? 'homePlate' : 'chevron', i * cw * (1 - ov), y, cw, ch, it.t, { fill: ACC[i % 6], sm: i, tw: 0.62 }));
    },
    steps(s, items, W, H) {
      const n = items.length, sw = W / n, sh = H / n;
      return items.map((it, i) => box(s, 'rect', i * sw, H - (i + 1) * sh, sw * 0.96, sh * 0.94, it.t, { fill: ACC[i % 6], kids: it.kids, sm: i + '+' }));
    },
    timeline(s, items, W, H) {
      const n = items.length, out = [];
      const ln = O.newEl('line', { shape: 'line', x: 0, y: r2(H / 2), w: r2(W), h: 0, line: { c: 'acc1', w: 4, tail: { t: 'triangle' } } }, s);
      ln.name = 'Línea de tiempo';
      out.push(ln);
      const step = W / n, d = Math.min(step * 0.22, 22);
      items.forEach((it, i) => {
        const cx = step * (i + 0.5);
        const dot = O.newEl('shape', { shape: 'ellipse', x: r2(cx - d / 2), y: r2(H / 2 - d / 2), w: r2(d), h: r2(d), fill: { t: 'solid', c: ACC[i % 6] }, line: { c: 'bg1', w: 2 } }, s);
        dot.tx.paras = T.empty();
        dot.name = 'Hito ' + (i + 1);
        out.push(dot);
        // el texto, centrado en su hito, puede ocupar algo más que su tramo (arriba y abajo se alternan), pero no salirse
        const up = i % 2 === 0, th = H / 2 - d, half = Math.min(step * 0.6, cx, W - cx);
        out.push(box(s, 'rect', cx - half, up ? 0 : H / 2 + d, half * 2, th, it.t, { fill: null, sm: i + '+', kids: it.kids, va: up ? 'b' : 't', max: 22 }));
      });
      return out;
    },
    cycle(s, items, W, H) {
      const n = items.length, cx = W / 2, cy = H / 2, R0 = Math.min(W, H) / 2;
      const d = Math.min(R0 * 0.9, n > 1 ? (2 * Math.PI * R0) / n * 0.62 : R0 * 1.2), R = R0 - d / 2;
      const out = [];
      items.forEach((it, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        out.push(box(s, 'ellipse', cx + R * Math.cos(a) - d / 2, cy + R * Math.sin(a) - d / 2, d, d, it.t, { fill: ACC[i % 6], sm: i, tw: 0.72 }));
        if (n > 1) {
          const b = a + Math.PI / n, aw = d * 0.32;
          out.push(arrow(s, 'rightArrow', cx + R * Math.cos(b) - aw / 2, cy + R * Math.sin(b) - aw * 0.35, aw, aw * 0.7, 'acc1+40', ((b * 180) / Math.PI + 90 + 360) % 360));
        }
      });
      return out;
    },
    radial(s, items, W, H) {
      let center = items[0], sats = items.slice(1);
      if (!sats.length && center.kids.length) sats = center.kids.map((k) => ({ t: k.t, kids: [] }));
      const n = Math.max(1, sats.length), cx = W / 2, cy = H / 2, R0 = Math.min(W, H) / 2;
      const d = Math.min(R0 * 0.62, n > 1 ? (2 * Math.PI * R0) / n * 0.5 : R0 * 0.6), cd = Math.min(R0 * 0.8, d * 1.35), R = R0 - d / 2;
      const out = [];
      const kidMode = items.length === 1;
      sats.forEach((it, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
        out.push(line(s, cx, cy, x, y, 'acc1'));
        out.push(box(s, 'ellipse', x - d / 2, y - d / 2, d, d, it.t, { fill: ACC[(i + 1) % 6], sm: kidMode ? '0.' + i : i + 1, tw: 0.72 }));
      });
      out.push(box(s, 'ellipse', cx - cd / 2, cy - cd / 2, cd, cd, center.t, { fill: 'acc1', sm: 0, tw: 0.72, name: 'Centro' }));
      return out;
    },
    hierarchy(s, items, W, H) {
      const out = [];
      if (items.length === 1) {
        const root2 = items[0], kids = root2.kids.length ? root2.kids : [{ t: '' }];
        const n = kids.length, g = W * 0.03, bw = Math.min(W * 0.3, (W - g * (n - 1)) / n), bh = Math.min(H * 0.32, bw * 0.55);
        const rx = (W - bw) / 2;
        out.push(box(s, 'roundRect', rx, 0, bw, bh, root2.t, { fill: 'acc1', sm: 0, adj: [10], name: 'Nivel superior' }));
        const tot = n * bw + (n - 1) * g, x0 = (W - tot) / 2, ky = H - bh, my = bh + (ky - bh) / 2;
        out.push(line(s, W / 2, bh, W / 2, my, 'acc1'));
        if (n > 1) out.push(line(s, x0 + bw / 2, my, x0 + tot - bw / 2, my, 'acc1'));
        kids.forEach((k, i) => {
          const x = x0 + i * (bw + g);
          out.push(line(s, x + bw / 2, my, x + bw / 2, ky, 'acc1'));
          out.push(box(s, 'roundRect', x, ky, bw, bh, k.t, { fill: 'acc2', sm: '0.' + i, adj: [10] }));
        });
        return out;
      }
      const n = items.length, g = W * 0.03, bw = (W - g * (n - 1)) / n;
      const maxK = Math.max(0, ...items.map((it) => it.kids.length)), rows = 1 + maxK, bh = Math.min(H / rows * 0.8, bw * 0.6), vg = rows > 1 ? (H - bh * rows) / (rows - 1) : 0;
      items.forEach((it, i) => {
        const x = i * (bw + g);
        out.push(box(s, 'roundRect', x, 0, bw, bh, it.t, { fill: 'acc1', sm: i, adj: [10] }));
        it.kids.forEach((k, j) => {
          const y = (j + 1) * (bh + vg);
          out.push(line(s, x + bw * 0.1, y - vg, x + bw * 0.1, y + bh / 2, 'acc1'));
          out.push(box(s, 'roundRect', x + bw * 0.18, y, bw * 0.82, bh, k.t, { fill: 'acc1+60', sm: i + '.' + j, adj: [10] }));
        });
      });
      return out;
    },
    pyramid(s, items, W, H) {
      const n = items.length, lh = H / n, out = [];
      items.forEach((it, i) => {
        const tw = W * (i / n), bw = W * ((i + 1) / n), r = tw / bw;
        out.push(box(s, 'custom', (W - bw) / 2, i * lh, bw, lh * 0.96, it.t, { fill: ACC[i % 6], sm: i, pts: [[(1 - r) / 2, 0], [(1 + r) / 2, 0], [1, 1], [0, 1]], tw: i === 0 ? 0.4 : 0.7, va: i === 0 ? 'b' : 'm' }));
      });
      return out;
    },
    funnel(s, items, W, H) {
      const n = items.length, lh = H / n, out = [];
      items.forEach((it, i) => {
        const tw = W * (1 - i / (n + 0.6)), bw = W * (1 - (i + 1) / (n + 0.6)), r = bw / tw;
        out.push(box(s, 'custom', (W - tw) / 2, i * lh, tw, lh * 0.94, it.t, { fill: ACC[i % 6], sm: i, pts: [[0, 0], [1, 0], [(1 + r) / 2, 1], [(1 - r) / 2, 1]], tw: r * 0.8 }));
      });
      return out;
    },
    venn(s, items, W, H) {
      const n = items.length, cx = W / 2, cy = H / 2;
      const d = n === 1 ? Math.min(W, H) : n === 2 ? Math.min(H, W * 0.62) : Math.min(W, H) * 0.62;
      const R = n === 1 ? 0 : n === 2 ? d * 0.32 : Math.min(W, H) / 2 - d / 2;
      return items.map((it, i) => {
        const a = n === 2 ? (i === 0 ? Math.PI : 0) : -Math.PI / 2 + (i * 2 * Math.PI) / n;
        return box(s, 'ellipse', cx + R * Math.cos(a) - d / 2, cy + R * Math.sin(a) - d / 2, d, d, it.t, { fill: ACC[i % 6], alpha: 0.6, sm: i, tw: 0.5, line: null });
      });
    },
    target(s, items, W, H) {
      const n = items.length, D = Math.min(H, W * 0.5), out = [];
      items.forEach((it, i) => {
        const d = D * (1 - i / n);
        out.push(Object.assign(O.newEl('shape', { shape: 'ellipse', x: r2((D - d) / 2), y: r2((H - d) / 2), w: r2(d), h: r2(d), fill: { t: 'solid', c: ACC[i % 6] }, line: { c: 'bg1', w: 1.5 } }, s), { name: 'Anillo ' + (i + 1) }));
        out[out.length - 1].tx.paras = T.empty();
      });
      const lx = D + W * 0.06, lw = W - lx, lh = H / n;
      items.forEach((it, i) => {
        const y = i * lh;
        out.push(line(s, D / 2 + (D / 2) * (i / n) * 0.9, H / 2 - (D / 2) * (1 - i / n) * 0.7 + 4, lx - 4, y + lh / 2, 'tx1+50'));
        out.push(box(s, 'rect', lx, y, lw, lh, it.t, { fill: null, sm: i + '+', kids: it.kids, al: 'l', max: 24 }));
      });
      return out;
    },
    matrix(s, items, W, H) {
      const n = items.length, cols = n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), g = Math.min(W, H) * 0.03;
      const side = Math.min((W - g * (cols - 1)) / cols, (H - g * (rows - 1)) / rows);
      const x0 = (W - (cols * side + (cols - 1) * g)) / 2, y0 = (H - (rows * side + (rows - 1) * g)) / 2;
      return items.map((it, i) => box(s, 'roundRect', x0 + (i % cols) * (side + g), y0 + Math.floor(i / cols) * (side + g), side, side, it.t, { fill: ACC[i % 6], kids: it.kids, sm: i + '+', adj: [8] }));
    },
  };

  function build(layoutId, items, b, s, prev) {
    const L = LAYOUTS.find((x) => x.id === layoutId) || LAYOUTS[0];
    items = norm(items);
    const els = GEN[L.id](s, items, b.w, b.h);
    const g = O.newEl('group', { x: r2(b.x), y: r2(b.y), w: r2(b.w), h: r2(b.h), els, smart: { layout: L.id, items: PR.clone(items) } }, s);
    g.name = (prev && prev.name) || O.nextName(s, 'SmartArt');
    // la caja del grupo se ajusta a lo dibujado
    const bb = O.union(els.map((e) => O.bbox(e)));
    if (bb && (bb.x !== 0 || bb.y !== 0 || Math.abs(bb.w - b.w) > 0.5 || Math.abs(bb.h - b.h) > 0.5)) {
      for (const e of els) { e.x = r2(e.x - bb.x); e.y = r2(e.y - bb.y); }
      g.x = r2(b.x + bb.x); g.y = r2(b.y + bb.y); g.w = r2(Math.max(1, bb.w)); g.h = r2(Math.max(1, bb.h));
    }
    return g;
  }
  // vista previa en miniatura (SVG) para los selectores
  function preview(layoutId, w, h) {
    const d = { size: { w: 320, h: 180 }, theme: PR.themes.build('office'), master: { els: [] }, slides: [], media: {}, footer: {}, sections: [] };
    const s = { id: 'p', layout: 'blank', els: [], anims: [], comments: [], notes: '' };
    const items = [{ t: '', kids: [] }, { t: '', kids: [] }, { t: '', kids: [] }, { t: '', kids: [] }].slice(0, layoutId === 'matrix' || layoutId === 'blocks' ? 4 : 3);
    s.els.push(build(layoutId, items, { x: 20, y: 18, w: 280, h: 144 }, s));
    d.slides.push(s);
    return PR.render.thumb(d, s, w || 120, h);
  }

  PR.smart = { LAYOUTS, build, norm, fromParas, readItems, preview };
})(typeof window !== 'undefined' ? window : globalThis);

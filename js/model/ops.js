/* Operaciones sobre la presentación: diapositivas, diseños, elementos (crear, duplicar, agrupar, alinear,
   ordenar…), secciones, temas, tamaño y búsqueda. Trabajan sobre los datos (deck.data); quien las llama
   las envuelve en una transacción (deck.tx) para poder deshacerlas. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const T = PR.text, TH = PR.themes;

  const BASE_NAMES = { title: 'Título', ctrTitle: 'Título', subTitle: 'Subtítulo', body: 'Marcador de texto', pic: 'Marcador de imagen' };
  const TYPE_NAMES = { line: 'Conector recto', image: 'Imagen', table: 'Tabla', chart: 'Gráfico', group: 'Grupo', icon: 'Icono', video: 'Vídeo', audio: 'Audio', ink: 'Entrada de lápiz', zoom: 'Zoom de diapositiva' };

  const O = (PR.ops = {
    // ------------------------------------------------------------ presentación nueva
    newDeck(opts) {
      opts = opts || {};
      const sz = TH.size(opts.size) || TH.SIZES[0];
      const d = {
        v: 1, app: 'presentaciones', title: opts.title || 'Presentación sin título',
        size: { w: sz.w, h: sz.h, id: sz.id }, theme: TH.build(opts.theme || 'office', opts.variant),
        master: { els: [] }, sections: [], media: {}, slides: [], customShows: [],
      };
      d.slides.push(O.makeSlide(d, opts.layout || 'title'));
      return d;
    },
    makeSlide(d, layoutId) {
      const L = TH.layout(layoutId);
      const s = { id: PR.uid('s'), layout: L.id, els: [], anims: [], comments: [], notes: '', hidden: false, trans: null, bg: null };
      for (const ph of L.ph) s.els.push(O.phEl(d, ph, s));
      return s;
    },
    // marcador de posición de un diseño
    phEl(d, ph, slide) {
      const W = d.size.w, H = d.size.h;
      const el = {
        id: PR.uid('e'), type: 'shape', shape: 'rect', name: O.nextName(slide, BASE_NAMES[ph.t] || 'Marcador'),
        x: PR.round(ph.x * W, 2), y: PR.round(ph.y * H, 2), w: PR.round(ph.w * W, 2), h: PR.round(ph.h * H, 2), rot: 0,
        fill: { t: 'none' }, line: null, ph: { t: ph.t, i: ph.i },
      };
      if (ph.st) el.ph.st = ph.st;
      if (ph.t !== 'pic') el.tx = { paras: T.empty(), va: ph.va || (ph.t === 'title' ? 'm' : 't'), ins: [7.2, 3.6, 7.2, 3.6], fit: 'shrink', wrap: true };
      return el;
    },
    // ------------------------------------------------------------ nombres de los elementos
    allEls(els, out) { out = out || []; for (const e of els || []) { out.push(e); if (e.type === 'group') O.allEls(e.els, out); } return out; },
    nextName(slide, base) {
      let max = 0;
      if (slide) for (const e of O.allEls(slide.els)) { const m = /\s(\d+)$/.exec(e.name || ''); if (m) max = Math.max(max, +m[1]); }
      return base + ' ' + (max + 1);
    },
    typeName(el) {
      if (el.ph) return BASE_NAMES[el.ph.t] || 'Marcador';
      if (el.type === 'shape') return el.txb ? 'CuadroTexto' : (PR.shapes && PR.shapes.name(el.shape)) || 'Forma';
      return TYPE_NAMES[el.type] || 'Objeto';
    },
    // ------------------------------------------------------------ elementos nuevos
    newEl(type, props, slide) {
      const el = Object.assign({ id: PR.uid('e'), type, x: 0, y: 0, w: 100, h: 100, rot: 0 }, props || {});
      if (type === 'shape' && !el.shape) el.shape = 'rect';
      if (type === 'shape' && !el.txb && !el.fill) el.fill = { t: 'solid', c: 'acc1' };
      if (type === 'shape' && !el.txb && el.line === undefined) el.line = { c: 'acc1-50', w: 1 };
      if (type === 'shape' && !el.tx) el.tx = { paras: T.empty(), va: el.txb ? 't' : 'm', ins: [7.2, 3.6, 7.2, 3.6], fit: el.txb ? 'resize' : 'none', wrap: true };
      if (type === 'line') { el.shape = el.shape || 'line'; if (!el.line) el.line = { c: 'acc1', w: 1.5 }; }
      if (type === 'image') { el.lockAR = el.lockAR !== false; if (!el.crop) el.crop = null; }
      if (!el.name) el.name = O.nextName(slide, O.typeName(el));
      return el;
    },
    textBox(slide, x, y, w, text, rp) {
      return O.newEl('shape', { txb: true, shape: 'rect', fill: { t: 'none' }, line: null, x, y, w, h: 40, tx: { paras: T.mk(text || '', rp), va: 't', ins: [7.2, 3.6, 7.2, 3.6], fit: 'resize', wrap: true } }, slide);
    },
    table(slide, rows, cols, box) {
      const w = box.w, colW = PR.round(w / cols, 2), rowH = 37;
      const tbl = { cols: Array.from({ length: cols }, () => colW), rows: [], st: { id: 'medium2', c: 'acc1', hdr: true, band: true } };
      for (let r = 0; r < rows; r++) tbl.rows.push({ h: rowH, cells: Array.from({ length: cols }, () => ({ tx: { paras: T.empty() } })) });
      return O.newEl('table', { x: box.x, y: box.y, w: colW * cols, h: rowH * rows, tbl }, slide);
    },
    chartData(kind) {
      if (kind === 'pie' || kind === 'doughnut') return { kind, cats: ['1.er trim.', '2.º trim.', '3.er trim.', '4.º trim.'], series: [{ n: 'Ventas', v: [8.2, 3.2, 1.4, 1.2] }], legend: 'r', labels: true, title: 'Ventas' };
      if (kind === 'scatter') return { kind, cats: ['0,7', '1,8', '2,6'], series: [{ n: 'Valores de Y', v: [2.7, 3.2, 0.8] }], legend: 'none', title: 'Valores de Y', markers: true };
      return { kind, cats: ['Categoría 1', 'Categoría 2', 'Categoría 3', 'Categoría 4'], series: [{ n: 'Serie 1', v: [4.3, 2.5, 3.5, 4.5] }, { n: 'Serie 2', v: [2.4, 4.4, 1.8, 2.8] }, { n: 'Serie 3', v: [2, 2, 3, 5] }], legend: 'b', grid: true, title: '', markers: kind === 'line' };
    },
    // ------------------------------------------------------------ búsqueda de elementos
    find(els, id, group) {
      for (let i = 0; i < (els || []).length; i++) {
        const e = els[i];
        if (e.id === id) return { el: e, list: els, idx: i, group: group || null };
        if (e.type === 'group') { const r = O.find(e.els, id, e); if (r) return r; }
      }
      return null;
    },
    el(slide, id) { const r = slide && O.find(slide.els, id); return r ? r.el : null; },
    walk(els, fn, parent) { for (const e of els || []) { fn(e, parent || null); if (e.type === 'group') O.walk(e.els, fn, e); } },
    // posición absoluta de un elemento que está dentro de un grupo
    absBox(slide, id) {
      const r = O.find(slide.els, id);
      if (!r) return null;
      const el = r.el;
      if (!r.group) return { x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot || 0 };
      const g = O.absBox(slide, r.group.id);
      const cx = g.x + el.x + el.w / 2, cy = g.y + el.y + el.h / 2;
      const [px, py] = PR.rot(cx, cy, g.x + g.w / 2, g.y + g.h / 2, g.rot);
      return { x: px - el.w / 2, y: py - el.h / 2, w: el.w, h: el.h, rot: ((el.rot || 0) + g.rot) % 360 };
    },
    // caja que ocupa un elemento girado
    bbox(el) {
      const r = el.rot || 0;
      if (!r || el.type === 'line') return { x: el.x, y: el.y, w: el.w, h: el.h };
      const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
      const pts = [[el.x, el.y], [el.x + el.w, el.y], [el.x + el.w, el.y + el.h], [el.x, el.y + el.h]].map(([x, y]) => PR.rot(x, y, cx, cy, r));
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    },
    union(boxes) {
      if (!boxes.length) return null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const b of boxes) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    },
    // ------------------------------------------------------------ copiar y borrar
    cloneEl(el, map) {
      const c = PR.clone(el);
      const fix = (e) => { const nid = PR.uid('e'); if (map) map[e.id] = nid; e.id = nid; if (e.type === 'group') e.els.forEach(fix); };
      fix(c);
      return c;
    },
    delEls(slide, ids) {
      const set = new Set(ids);
      const rm = (els) => { for (let i = els.length - 1; i >= 0; i--) { if (set.has(els[i].id)) els.splice(i, 1); else if (els[i].type === 'group') rm(els[i].els); } };
      rm(slide.els);
      // grupos que se quedan con un solo elemento o vacíos
      const fixGroups = (els) => {
        for (let i = els.length - 1; i >= 0; i--) {
          const g = els[i];
          if (g.type !== 'group') continue;
          fixGroups(g.els);
          if (!g.els.length) els.splice(i, 1);
          else if (g.els.length === 1) { const c = g.els[0]; const abs = { x: g.x + c.x, y: g.y + c.y }; Object.assign(c, abs); els.splice(i, 1, c); }
        }
      };
      fixGroups(slide.els);
      slide.anims = (slide.anims || []).filter((a) => !set.has(a.el) && O.find(slide.els, a.el));
      slide.comments = (slide.comments || []).map((c) => (c.el && set.has(c.el) ? Object.assign(c, { el: null }) : c));
    },
    dupEls(slide, ids, dx, dy) {
      const out = [];
      for (const id of ids) {
        const r = O.find(slide.els, id);
        if (!r) continue;
        const c = O.cloneEl(r.el);
        c.x += dx == null ? 12 : dx; c.y += dy == null ? 12 : dy;
        if (c.ph && slide) delete c.ph;
        r.list.splice(r.list.indexOf(r.el) + 1 + out.filter((x) => r.list.includes(x)).length, 0, c);
        out.push(c);
      }
      return out.map((c) => c.id);
    },
    // ------------------------------------------------------------ orden, alineación y distribución
    zorder(slide, ids, how) {
      const set = new Set(ids);
      const lists = new Set();
      for (const id of ids) { const r = O.find(slide.els, id); if (r) lists.add(r.list); }
      for (const list of lists) {
        const sel = list.filter((e) => set.has(e.id)), rest = list.filter((e) => !set.has(e.id));
        let out;
        if (how === 'front') out = rest.concat(sel);
        else if (how === 'back') out = sel.concat(rest);
        else if (how === 'forward') {
          out = list.slice();
          for (let i = out.length - 2; i >= 0; i--) if (set.has(out[i].id) && !set.has(out[i + 1].id)) { const t = out[i]; out[i] = out[i + 1]; out[i + 1] = t; }
        } else {
          out = list.slice();
          for (let i = 1; i < out.length; i++) if (set.has(out[i].id) && !set.has(out[i - 1].id)) { const t = out[i]; out[i] = out[i - 1]; out[i - 1] = t; }
        }
        list.splice(0, list.length, ...out);
      }
    },
    align(slide, els, how, toSlide, size) {
      const box = toSlide || els.length < 2 ? { x: 0, y: 0, w: size.w, h: size.h } : O.union(els.map(O.bbox));
      for (const el of els) {
        const b = O.bbox(el);
        if (how === 'l') el.x += box.x - b.x;
        else if (how === 'c') el.x += box.x + box.w / 2 - (b.x + b.w / 2);
        else if (how === 'r') el.x += box.x + box.w - (b.x + b.w);
        else if (how === 't') el.y += box.y - b.y;
        else if (how === 'm') el.y += box.y + box.h / 2 - (b.y + b.h / 2);
        else if (how === 'b') el.y += box.y + box.h - (b.y + b.h);
        el.x = PR.round(el.x, 2); el.y = PR.round(el.y, 2);
      }
    },
    distribute(els, axis, toSlide, size) {
      if (els.length < (toSlide ? 1 : 3)) return;
      const H = axis === 'h';
      const items = els.map((el) => ({ el, b: O.bbox(el) })).sort((a, b) => (H ? a.b.x - b.b.x : a.b.y - b.b.y));
      const total = items.reduce((s, it) => s + (H ? it.b.w : it.b.h), 0);
      let start, end;
      if (toSlide) { start = 0; end = H ? size.w : size.h; }
      else { start = H ? items[0].b.x : items[0].b.y; const l = items[items.length - 1].b; end = H ? l.x + l.w : l.y + l.h; }
      const gap = (end - start - total) / (toSlide ? items.length + 1 : items.length - 1);
      let pos = start + (toSlide ? gap : 0);
      for (const it of items) {
        if (H) it.el.x = PR.round(it.el.x + pos - it.b.x, 2); else it.el.y = PR.round(it.el.y + pos - it.b.y, 2);
        pos += (H ? it.b.w : it.b.h) + gap;
      }
    },
    // ------------------------------------------------------------ grupos
    group(slide, ids) {
      const found = ids.map((id) => O.find(slide.els, id)).filter((r) => r && !r.group);
      if (found.length < 2) return null;
      const box = O.union(found.map((r) => O.bbox(r.el)));
      const order = found.slice().sort((a, b) => a.idx - b.idx);
      const g = { id: PR.uid('e'), type: 'group', name: O.nextName(slide, 'Grupo'), x: PR.round(box.x, 2), y: PR.round(box.y, 2), w: PR.round(box.w, 2), h: PR.round(box.h, 2), rot: 0, els: [] };
      for (const r of order) { const c = r.el; c.x = PR.round(c.x - g.x, 2); c.y = PR.round(c.y - g.y, 2); delete c.ph; g.els.push(c); }
      const top = Math.max(...order.map((r) => slide.els.indexOf(r.el)));
      slide.els.splice(top + 1, 0, g);
      for (const r of order) slide.els.splice(slide.els.indexOf(r.el), 1);
      // las animaciones de los elementos agrupados pasan al grupo
      const set = new Set(ids);
      let first = true;
      slide.anims = (slide.anims || []).filter((a) => { if (!set.has(a.el)) return true; if (first) { a.el = g.id; first = false; return true; } return false; });
      return g.id;
    },
    ungroup(slide, gid) {
      const r = O.find(slide.els, gid);
      if (!r || r.el.type !== 'group') return [];
      const g = r.el, gcx = g.x + g.w / 2, gcy = g.y + g.h / 2, out = [];
      for (const c of g.els) {
        let cx = g.x + c.x + c.w / 2, cy = g.y + c.y + c.h / 2;
        if (g.rot) [cx, cy] = PR.rot(cx, cy, gcx, gcy, g.rot);
        c.x = PR.round(cx - c.w / 2, 2); c.y = PR.round(cy - c.h / 2, 2);
        if (g.rot) c.rot = ((c.rot || 0) + g.rot) % 360;
        out.push(c);
      }
      r.list.splice(r.idx, 1, ...out);
      for (const a of slide.anims || []) if (a.el === gid) a.el = out[0].id;
      return out.map((c) => c.id);
    },
    // coloca un elemento (aunque esté dentro de grupos) en una caja absoluta de la diapositiva
    setAbs(slide, id, abs) {
      const r = O.find(slide.els, id);
      if (!r) return;
      const el = r.el;
      if (!r.group) Object.assign(el, { x: PR.round(abs.x, 2), y: PR.round(abs.y, 2), w: PR.round(abs.w, 2), h: PR.round(abs.h, 2), rot: PR.round(((abs.rot || 0) % 360 + 360) % 360, 2) });
      else {
        const g = O.absBox(slide, r.group.id);
        const [lx, ly] = PR.rot(abs.x + abs.w / 2, abs.y + abs.h / 2, g.x + g.w / 2, g.y + g.h / 2, -(g.rot || 0));
        Object.assign(el, { x: PR.round(lx - g.x - abs.w / 2, 2), y: PR.round(ly - g.y - abs.h / 2, 2), w: PR.round(abs.w, 2), h: PR.round(abs.h, 2), rot: PR.round((((abs.rot || 0) - (g.rot || 0)) % 360 + 360) % 360, 2) });
      }
    },
    // grupos que contienen un elemento, del más interno al más externo
    parents(slide, id) {
      const out = [];
      let r = O.find(slide.els, id);
      while (r && r.group) { out.push(r.group); r = O.find(slide.els, r.group.id); }
      return out;
    },
    // ajusta la caja de un grupo a lo que contiene (tras mover o cambiar de tamaño un elemento de dentro)
    fitGroup(g) {
      const b = O.union((g.els || []).map(O.bbox));
      if (!b) return;
      const [cx, cy] = PR.rot(g.x + b.x + b.w / 2, g.y + b.y + b.h / 2, g.x + g.w / 2, g.y + g.h / 2, g.rot || 0);
      for (const c of g.els) { c.x = PR.round(c.x - b.x, 2); c.y = PR.round(c.y - b.y, 2); }
      g.w = PR.round(b.w, 2); g.h = PR.round(b.h, 2); g.x = PR.round(cx - b.w / 2, 2); g.y = PR.round(cy - b.h / 2, 2);
    },
    fitParents(slide, id) { for (const g of O.parents(slide, id)) O.fitGroup(g); },
    // cambia el tamaño de un grupo escalando lo que contiene
    scaleGroupTo(g, w, h) {
      const sx = g.w ? w / g.w : 1, sy = g.h ? h / g.h : 1;
      for (const c of g.els) {
        c.x = PR.round(c.x * sx, 2); c.y = PR.round(c.y * sy, 2);
        const nw = PR.round(c.w * sx, 2), nh = PR.round(c.h * sy, 2);
        if (c.type === 'group') O.scaleGroupTo(c, nw, nh);
        else {
          if (c.type === 'table' && c.tbl) { c.tbl.cols = c.tbl.cols.map((v) => PR.round(v * sx, 2)); c.tbl.rows.forEach((r) => { r.h = PR.round(r.h * sy, 2); }); }
          c.w = nw; c.h = nh;
        }
      }
      g.w = PR.round(w, 2); g.h = PR.round(h, 2);
    },
    // ------------------------------------------------------------ diapositivas
    addSlide(d, layoutId, at) {
      const s = O.makeSlide(d, layoutId);
      d.slides.splice(at == null ? d.slides.length : at, 0, s);
      return s;
    },
    cloneSlide(s) {
      const c = PR.clone(s);
      c.id = PR.uid('s');
      const map = {};
      const fix = (els) => { for (const e of els) { const nid = PR.uid('e'); map[e.id] = nid; e.id = nid; if (e.type === 'group') fix(e.els); } };
      fix(c.els);
      c.anims = (c.anims || []).map((a) => Object.assign(a, { id: PR.uid('a'), el: map[a.el] || a.el, trig: a.trig ? map[a.trig] || a.trig : a.trig }));
      for (const cm of c.comments || []) { cm.id = PR.uid('c'); if (cm.el) cm.el = map[cm.el] || null; }
      return c;
    },
    dupSlides(d, ids) {
      const out = [];
      const sorted = ids.map((id) => d.slides.findIndex((s) => s.id === id)).filter((i) => i >= 0).sort((a, b) => a - b);
      const last = sorted[sorted.length - 1];
      const copies = sorted.map((i) => O.cloneSlide(d.slides[i]));
      d.slides.splice(last + 1, 0, ...copies);
      copies.forEach((c) => out.push(c.id));
      return out;
    },
    delSlides(d, ids) {
      const set = new Set(ids);
      // las secciones que empiezan en una diapositiva borrada pasan a la siguiente de la sección
      const ranges = O.sectionRanges(d);
      for (const r of ranges) {
        if (!r.sec || !set.has(r.sec.from)) continue;
        const next = d.slides.slice(r.start, r.end).find((s) => !set.has(s.id));
        if (next) r.sec.from = next.id; else r.sec.dead = true;
      }
      d.sections = d.sections.filter((s) => !s.dead);
      d.slides = d.slides.filter((s) => !set.has(s.id));
      if (!d.slides.length) d.slides.push(O.makeSlide(d, 'title'));
      for (const s of d.slides) for (const e of O.allEls(s.els)) if (e.type === 'zoom' && set.has(e.target)) e.target = null;
    },
    // mueve diapositivas delante de beforeId (null = al final)
    moveSlides(d, ids, beforeId) {
      const set = new Set(ids);
      const moving = d.slides.filter((s) => set.has(s.id));
      const rest = d.slides.filter((s) => !set.has(s.id));
      let at = beforeId ? rest.findIndex((s) => s.id === beforeId) : rest.length;
      if (at < 0) at = rest.length;
      // si se mueve la primera diapositiva de una sección, la sección empieza en la siguiente
      for (const sec of d.sections) if (set.has(sec.from)) { const i = d.slides.findIndex((s) => s.id === sec.from); const nx = d.slides.slice(i).find((s) => !set.has(s.id)); if (nx) sec.from = nx.id; }
      rest.splice(at, 0, ...moving);
      d.slides = rest;
      O.sortSections(d);
    },
    // ------------------------------------------------------------ diseños
    setLayout(d, slide, layoutId) {
      const L = TH.layout(layoutId);
      const olds = slide.els.filter((e) => e.ph);
      const used = new Set();
      const eq = (a, b) => a === b || (/title/i.test(a) && /title/i.test(b) && a !== 'subTitle' && b !== 'subTitle') || ((a === 'subTitle' || a === 'body') && (b === 'subTitle' || b === 'body'));
      const W = d.size.w, H = d.size.h;
      for (const ph of L.ph) {
        let m = olds.find((e) => !used.has(e) && e.ph.t === ph.t && e.ph.i === ph.i) || olds.find((e) => !used.has(e) && eq(e.ph.t, ph.t));
        if (m && (m.ph.t === 'pic') !== (ph.t === 'pic')) m = null;
        if (m) {
          used.add(m);
          Object.assign(m, { x: PR.round(ph.x * W, 2), y: PR.round(ph.y * H, 2), w: PR.round(ph.w * W, 2), h: PR.round(ph.h * H, 2), rot: 0 });
          m.ph = { t: ph.t, i: ph.i };
          if (ph.st) m.ph.st = ph.st;
          if (m.tx) m.tx.va = ph.va || (ph.t === 'title' ? 'm' : 't');
        } else {
          const el = O.phEl(d, ph, slide);
          slide.els.push(el);
          used.add(el);
        }
      }
      // los marcadores vacíos que el diseño nuevo no tiene se quitan
      for (const e of olds) if (!used.has(e) && (!e.tx || T.isEmpty(e.tx.paras))) O.delEls(slide, [e.id]);
      slide.layout = L.id;
    },
    resetSlide(d, slide) {
      const L = TH.layout(slide.layout);
      const W = d.size.w, H = d.size.h;
      for (const e of slide.els) {
        if (!e.ph) continue;
        const ph = L.ph.find((p) => p.t === e.ph.t && p.i === e.ph.i) || L.ph.find((p) => p.t === e.ph.t);
        if (!ph) continue;
        Object.assign(e, { x: PR.round(ph.x * W, 2), y: PR.round(ph.y * H, 2), w: PR.round(ph.w * W, 2), h: PR.round(ph.h * H, 2), rot: 0, fill: { t: 'none' }, line: null });
        delete e.fx; delete e.flipH; delete e.flipV;
        if (e.tx) {
          e.tx.va = ph.va || (ph.t === 'title' ? 'm' : 't'); delete e.tx.c; delete e.tx.f; delete e.tx.sz;
          for (const p of e.tx.paras) { for (const k of ['al', 'bu', 'lh', 'sb', 'sa', 'mar', 'hang']) delete p[k]; p.runs = p.runs.map((r) => ({ t: r.t })); T.norm(p); }
        }
      }
    },
    // ------------------------------------------------------------ texto de las diapositivas
    titleEl(slide) { return slide.els.find((e) => e.ph && (e.ph.t === 'title' || e.ph.t === 'ctrTitle')) || null; },
    title(slide) {
      const t = O.titleEl(slide);
      if (t && t.tx && !T.isEmpty(t.tx.paras)) return T.plain(t.tx.paras, ' ').trim();
      return '';
    },
    // cuerpos de texto de una diapositiva: [{el, paras, cell: [r, c]?}]
    bodies(slide, includeNotes) {
      const out = [];
      O.walk(slide.els, (e) => {
        if (e.tx && e.tx.paras) out.push({ el: e, paras: e.tx.paras });
        if (e.type === 'table' && e.tbl) e.tbl.rows.forEach((row, r) => row.cells.forEach((c, k) => { if (c.tx && !c.merged) out.push({ el: e, paras: c.tx.paras, cell: [r, k] }); }));
      });
      if (includeNotes && slide.notes) out.push({ notes: true, paras: T.mk(slide.notes) });
      return out;
    },
    slideText(slide) { return O.bodies(slide).map((b) => T.plain(b.paras)).filter((t) => t.trim()).join('\n'); },
    // ------------------------------------------------------------ buscar y reemplazar
    findAll(d, q, opts) {
      const out = [];
      d.slides.forEach((s, si) => {
        for (const b of O.bodies(s)) for (const m of T.find(b.paras, q, opts)) out.push(Object.assign({ s: si, slide: s.id, el: b.el.id, cell: b.cell || null }, m));
        if (opts && opts.notes && s.notes) for (const m of T.find(T.mk(s.notes), q, opts)) out.push(Object.assign({ s: si, slide: s.id, notes: true }, m));
      });
      return out;
    },
    replaceAll(d, q, rep, opts) {
      let n = 0;
      for (const s of d.slides) {
        for (const b of O.bodies(s)) n += T.replaceAll(b.paras, q, rep, opts);
        if (opts && opts.notes && s.notes) { const ps = T.mk(s.notes); const k = T.replaceAll(ps, q, rep, opts); if (k) { s.notes = T.plain(ps); n += k; } }
      }
      return n;
    },
    // ------------------------------------------------------------ secciones
    sortSections(d) {
      const idx = new Map(d.slides.map((s, i) => [s.id, i]));
      d.sections = d.sections.filter((s) => idx.has(s.from)).sort((a, b) => idx.get(a.from) - idx.get(b.from));
      // dos secciones no pueden empezar en la misma diapositiva
      d.sections = d.sections.filter((s, i, a) => !i || a[i - 1].from !== s.from);
    },
    // intervalos [start, end) de cada sección; si la primera no empieza en 0, hay un tramo sin sección
    sectionRanges(d) {
      O.sortSections(d);
      const idx = new Map(d.slides.map((s, i) => [s.id, i]));
      const out = [];
      const starts = d.sections.map((s) => ({ sec: s, start: idx.get(s.from) }));
      if (!starts.length || starts[0].start > 0) out.push({ sec: null, start: 0, end: starts.length ? starts[0].start : d.slides.length });
      starts.forEach((x, i) => out.push({ sec: x.sec, start: x.start, end: i + 1 < starts.length ? starts[i + 1].start : d.slides.length }));
      return out.filter((r) => r.sec || r.end > r.start);
    },
    sectionOf(d, slideIdx) { const r = O.sectionRanges(d).find((x) => slideIdx >= x.start && slideIdx < x.end); return r ? r.sec : null; },
    addSection(d, slideIdx, name) {
      const s = d.slides[slideIdx];
      if (!s) return null;
      if (!d.sections.length && slideIdx > 0) d.sections.push({ id: PR.uid('sec'), name: 'Sección predeterminada', from: d.slides[0].id });
      const ex = d.sections.find((x) => x.from === s.id);
      if (ex) { ex.name = name || ex.name; return ex; }
      const sec = { id: PR.uid('sec'), name: name || 'Sección sin título', from: s.id };
      d.sections.push(sec);
      O.sortSections(d);
      return sec;
    },
    removeSection(d, secId, withSlides) {
      const r = O.sectionRanges(d).find((x) => x.sec && x.sec.id === secId);
      if (!r) return;
      if (withSlides) O.delSlides(d, d.slides.slice(r.start, r.end).map((s) => s.id));
      d.sections = d.sections.filter((s) => s.id !== secId);
    },
    moveSection(d, secId, dir) {
      const ranges = O.sectionRanges(d).filter((r) => r.sec);
      const i = ranges.findIndex((r) => r.sec.id === secId), j = i + dir;
      if (i < 0 || j < 0 || j >= ranges.length) return;
      const a = ranges[Math.min(i, j)], b = ranges[Math.max(i, j)];
      const A = d.slides.slice(a.start, a.end), B = d.slides.slice(b.start, b.end);
      d.slides.splice(a.start, b.end - a.start, ...B, ...d.slides.slice(a.end, b.start), ...A);
      O.sortSections(d);
    },
    // ------------------------------------------------------------ temas y tamaño
    applyTheme(d, id, keepVariant) {
      const old = d.theme;
      const t = TH.build(id, keepVariant ? { colors: old.colorsId, fonts: old.fontsId } : null);
      d.theme = t;
    },
    applyColors(d, colorsId) {
      const cs = TH.COLORS.find((c) => c.id === colorsId);
      if (!cs) return;
      d.theme.colors = Object.assign({}, cs.c);
      d.theme.colorsId = cs.id;
    },
    applyFonts(d, fontsId) {
      const fs = TH.FONTS.find((f) => f.id === fontsId);
      if (!fs) return;
      d.theme.fonts = { mj: fs.mj, mn: fs.mn };
      d.theme.fontsId = fs.id;
    },
    applyBgStyle(d, fill) {
      d.theme.bg = PR.clone(fill);
      d.theme.titleBg = null;
      const plain = Object.assign({}, d.theme, { dark: false });
      d.theme.dark = PR.luma(TH.fillMainColor(fill, plain)) < 0.45;
    },
    setSize(d, w, h, mode) {
      const W = d.size.w, H = d.size.h;
      let sx = w / W, sy = h / H, ox = 0, oy = 0;
      if (mode === 'fit' || mode === 'max') {
        const s = mode === 'fit' ? Math.min(sx, sy) : Math.max(sx, sy);
        ox = (w - W * s) / 2; oy = (h - H * s) / 2; sx = sy = s;
      }
      const fix = (e) => { e.x = PR.round(e.x * sx + ox, 2); e.y = PR.round(e.y * sy + oy, 2); e.w = PR.round(e.w * sx, 2); e.h = PR.round(e.h * sy, 2); if (e.type === 'group') { const sc = (els) => els.forEach((c) => { c.x = PR.round(c.x * sx, 2); c.y = PR.round(c.y * sy, 2); c.w = PR.round(c.w * sx, 2); c.h = PR.round(c.h * sy, 2); if (c.type === 'group') sc(c.els); }); sc(e.els); } if (e.type === 'table' && e.tbl) { e.tbl.cols = e.tbl.cols.map((c) => PR.round(c * sx, 2)); e.tbl.rows.forEach((r) => { r.h = PR.round(r.h * sy, 2); }); } };
      for (const s of d.slides) s.els.forEach(fix);
      d.master.els.forEach(fix);
      d.size = { w, h, id: (TH.SIZES.find((z) => z.w === w && z.h === h) || { id: 'custom' }).id };
    },
    // ------------------------------------------------------------ animaciones
    addAnim(slide, elId, kind, fx, o) {
      const a = Object.assign({ id: PR.uid('a'), el: elId, kind, fx, start: 'click', delay: 0, dur: kind === 'em' ? 1 : 0.5 }, o || {});
      slide.anims.push(a);
      return a;
    },
    animsOf(slide, elId) { return (slide.anims || []).filter((a) => a.el === elId); },
  });

  // ------------------------------------------------------------ esquema (títulos y viñetas) <-> diapositivas
  O.outline = function (slide) {
    const title = O.title(slide);
    const body = slide.els.filter((e) => e.ph && (e.ph.t === 'body' || e.ph.t === 'subTitle') && e.tx);
    const lines = [];
    for (const b of body) for (const p of b.tx.paras) { const t = T.paraText(p).replace(/\n/g, ' '); if (t.trim()) lines.push({ lvl: p.lvl || 0, t }); }
    return { title, lines };
  };
  O.setTitle = function (d, slide, text) {
    let t = O.titleEl(slide);
    if (!t) {
      const L = TH.layout(slide.layout);
      const ph = L.ph.find((p) => p.t === 'title' || p.t === 'ctrTitle') || { t: 'title', i: 0, x: 0.06875, y: 0.0532, w: 0.8625, h: 0.1933 };
      t = O.phEl(d, ph, slide);
      slide.els.unshift(t);
    }
    const rp = t.tx.paras[0] && t.tx.paras[0].runs[0] ? T.rp(t.tx.paras[0].runs[0]) : {};
    t.tx.paras = T.mk(String(text || '').replace(/\n+/g, ' '), rp, t.tx.paras[0] ? T.pp(t.tx.paras[0]) : null);
  };
  O.setBody = function (d, slide, lines, idx) {
    let b = slide.els.filter((e) => e.ph && (e.ph.t === 'body' || e.ph.t === 'subTitle') && e.tx)[idx || 0];
    if (!b) {
      if (!lines.length) return;
      const L = TH.layout(slide.layout);
      const ph = L.ph.find((p) => p.t === 'body' || p.t === 'subTitle') || { t: 'body', i: 1, x: 0.06875, y: 0.2662, w: 0.8625, h: 0.6345 };
      b = O.phEl(d, ph, slide);
      slide.els.push(b);
    }
    b.tx.paras = lines.length ? lines.map((l) => ({ lvl: l.lvl || undefined, runs: T.inlineMd(l.t) })).map((p) => T.norm(p)) : T.empty();
  };
  // descripción automática (sin IA) de un gráfico o un SmartArt a partir de sus propios datos
  const CHART_KIND = { col: 'de columnas', bar: 'de barras', line: 'de líneas', area: 'de áreas', pie: 'circular', doughnut: 'de anillos', scatter: 'de dispersión', radar: 'radial', funnel: 'de embudo' };
  const SEQ = { process: ['paso', 'pasos'], chevron: ['paso', 'pasos'], steps: ['paso', 'pasos'], timeline: ['hito', 'hitos'], funnel: ['etapa', 'etapas'] };
  const andList = (a) => (a.length <= 1 ? a[0] || '' : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);
  O.autoAlt = function (el, about) {
    if (!el) return '';
    const num = (v) => (typeof v === 'number' ? PR.fmtNum(v) : String(v == null ? '' : v));
    if (el.type === 'chart' && el.chart) {
      const ch = el.chart, cats = ch.cats || [], series = (ch.series || []).filter((x) => x && x.v);
      let t = 'Gráfico ' + (CHART_KIND[ch.kind] || '') + (ch.title ? ' «' + ch.title + '»' : about ? ' sobre ' + about.charAt(0).toLowerCase() + about.slice(1) : '');
      t = t.replace(/\s+/g, ' ').trim() + '.';
      if (series.length && series.length <= 4 && cats.length <= 8) {
        for (const se of series) t += ' ' + (se.n ? se.n + ': ' : '') + andList(cats.map((c, i) => c + ' ' + num(se.v[i]))) + '.';
      } else if (series.length) {
        t += ' ' + series.length + (series.length === 1 ? ' serie' : ' series') + ' en ' + cats.length + ' categorías' + (cats.length ? ', de ' + cats[0] + ' a ' + cats[cats.length - 1] : '') + '.';
      }
      return t;
    }
    if (el.type === 'group' && el.smart) {
      const items = (el.smart.items || []).filter((it) => it && String(it.t || '').trim());
      const L = PR.smart && PR.smart.LAYOUTS ? PR.smart.LAYOUTS.find((x) => x.id === el.smart.layout) : null;
      const txt = (it) => String(it.t).trim() + (it.kids && it.kids.length ? ' (' + andList(it.kids.map((k) => String(k.t || '').trim()).filter(Boolean)) + ')' : '');
      let t = 'Diagrama' + (L ? ' «' + L.n + '»' : '');
      if (el.smart.layout === 'hierarchy' && items.length) return t + ': ' + txt(items[0]) + (items.length > 1 ? '; además, ' + andList(items.slice(1).map(txt)) : '') + '.';
      const sq = SEQ[el.smart.layout];
      if (sq) t += ' con ' + items.length + ' ' + sq[items.length === 1 ? 0 : 1];
      return t + (items.length ? ': ' + andList(items.map(txt)) : '') + '.';
    }
    return '';
  };
})(typeof window !== 'undefined' ? window : globalThis);

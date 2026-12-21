/* Lienzo del editor: dibuja la diapositiva actual escalada, la capa de selección (marcos, controladores de
   tamaño, giro y ajuste, recorte, guías inteligentes, cuadrícula, reglas, comentarios y números de
   animación) y todas las interacciones con el ratón, el lápiz o el dedo: seleccionar, mover, duplicar con
   Ctrl, cambiar el tamaño, girar, ajustar formas, mover los extremos de las líneas, recortar imágenes,
   seleccionar celdas, dibujar formas, líneas, formas libres y tinta, y borrar tinta.
   La vista previa de una operación se dibuja sobre una copia de la diapositiva; al soltar se aplica la
   misma operación al modelo dentro de una transacción (se puede deshacer). */
(function () {
  'use strict';
  const PR = window.PR;
  const O = PR.ops, T = PR.text;
  const A = () => PR.app, E = () => PR.chrome.els, TE = () => PR.textedit;
  const h = (...x) => PR.ui.h(...x);
  const HANDLES = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
  const HANDLE_ANG = { e: 0, se: 45, s: 90, sw: 135, w: 180, nw: 225, n: 270, ne: 315 };
  const LINE_TOOLS = { line: { shape: 'line' }, arrowLine: { shape: 'line', tail: 'triangle' }, dblArrowLine: { shape: 'line', head: 'triangle', tail: 'triangle' }, elbow: { shape: 'elbow', tail: 'triangle' }, curve: { shape: 'curve', tail: 'triangle' } };
  const raf = (fn) => (window.requestAnimationFrame || ((f) => setTimeout(f, 16)))(fn);

  // punto de la diapositiva bajo el puntero
  function pt(e) {
    const r = E().stage.getBoundingClientRect(), z = A().z || 1;
    return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z };
  }
  const topIdOf = (s, id) => { const ps = O.parents(s, id); return ps.length ? ps[ps.length - 1].id : id; };
  const cursorFor = (hk, rot) => {
    const a = ((HANDLE_ANG[hk] + (rot || 0)) % 180 + 180) % 180;
    const k = Math.round(a / 45) % 4;
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][k];
  };
  function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    let t = L ? ((px - x1) * dx + (py - y1) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  // extremos absolutos de una línea
  function lineAbs(s, el) {
    const b = O.absBox(s, el.id);
    const le = PR.render.lineEnds(el);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const p1 = PR.rot(b.x + le.x1, b.y + le.y1, cx, cy, b.rot || 0), p2 = PR.rot(b.x + le.x2, b.y + le.y2, cx, cy, b.rot || 0);
    return { p1: { x: p1[0], y: p1[1] }, p2: { x: p2[0], y: p2[1] } };
  }
  // caja y volteo de una línea a partir de sus extremos
  function lineFrom(p1, p2) {
    return { x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), w: Math.max(0.01, Math.abs(p2.x - p1.x)), h: Math.max(0.01, Math.abs(p2.y - p1.y)), flipH: p1.x > p2.x, flipV: p1.y > p2.y };
  }
  const snapAngle = (p0, p) => {
    const dx = p.x - p0.x, dy = p.y - p0.y, len = Math.hypot(dx, dy);
    const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    return { x: p0.x + Math.cos(ang) * len, y: p0.y + Math.sin(ang) * len };
  };

  const ED = (PR.editor = {
    crop: null, op: null, guides: [], ff: null, hoverId: null,

    init() {
      const ws = E().workspace;
      ws.addEventListener('pointerdown', (e) => ED.onDown(e));
      ws.addEventListener('dblclick', (e) => ED.onDbl(e));
      ws.addEventListener('contextmenu', (e) => ED.onContext(e));
      ws.addEventListener('pointermove', (e) => { if (!ED.op && e.buttons === 0) ED.onHover(e); });
      ws.addEventListener('dragover', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; ws.classList.add('drop-on'); } });
      ws.addEventListener('dragleave', () => ws.classList.remove('drop-on'));
      ws.addEventListener('drop', (e) => {
        ws.classList.remove('drop-on');
        const files = e.dataTransfer ? Array.from(e.dataTransfer.files || []) : [];
        if (!files.length) return;
        e.preventDefault();
        // con acceso al archivo arrastrado, si se abre se puede guardar en él
        const it = files.length === 1 && e.dataTransfer.items && e.dataTransfer.items[0];
        if (it && it.getAsFileSystemHandle) PR.files.dropped = { file: files[0], handle: it.getAsFileSystemHandle().catch(() => null) };
        PR.cmds.insertFiles(files, pt(e));
      });
      ws.addEventListener('focus', () => { A().focusArea = 'stage'; });
      const relayout = PR.debounce(() => { if (A().deck) { ED.layout(); ED.drawOverlay(); } }, 30);
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(relayout).observe(ws);
      else window.addEventListener('resize', relayout);
      document.addEventListener('keydown', (e) => {
        if (!ED.ff) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ED.ff = null; ED.drawOverlay(); }
        else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ED.finishFreeform(false); }
      }, true);
    },

    // ------------------------------------------------------------ vistas
    applyView() {
      const a = A(), e = E(), v = a.view;
      const alt = v === 'sorter' || v === 'notes';
      e.stageWrap.hidden = alt;
      e.altView.hidden = !alt;
      e.workspace.classList.toggle('alt', alt);
      e.workspace.classList.toggle('master', v === 'master');
      PR.chrome.applyLayout();
      if (v === 'sorter') PR.thumbs.renderSorter(e.altView);
      else if (v === 'notes') ED.renderNotesPage();
      else e.altView.replaceChildren();
      if (!alt) ED.layout();
    },
    render() {
      const a = A();
      if (!a.deck) return;
      if (a.view === 'sorter') { PR.thumbs.renderSorter(E().altView); return; }
      if (a.view === 'notes') { ED.renderNotesPage(); return; }
      const te = TE();
      const hadFocus = !!(te.active && te.active.root && document.contains(te.active.root) && te.active.root.contains(document.activeElement));
      const d = a.deck.data, s = a.slide();
      E().stageScale.innerHTML = PR.render.slideHTML(d, s, { mode: 'edit', editing: te.active ? te.active.id : null, cls: 'stage-sl' });
      ED.layout();
      te.reattach(hadFocus);
      te.autofitAll();
      ED.drawOverlay();
    },
    layout() {
      const a = A(), e = E();
      if (!a.deck || e.stageWrap.hidden) return;
      const W = a.deck.size.w, H = a.deck.size.h, ws = e.workspace;
      const pad = a.prefs.ruler ? 44 : 26;
      let z;
      if (a.zoom === 'fit') {
        const aw = Math.max(50, ws.clientWidth - pad * 2), ah = Math.max(50, ws.clientHeight - pad * 2);
        z = Math.max(0.05, Math.min(aw / W, ah / H));
      } else z = a.zoom;
      a.z = z;
      e.stageScale.style.width = W + 'px';
      e.stageScale.style.height = H + 'px';
      e.stageScale.style.transform = 'scale(' + z + ')';
      e.stage.style.width = PR.round(W * z, 2) + 'px';
      e.stage.style.height = PR.round(H * z, 2) + 'px';
      e.stageWrap.style.padding = pad + 'px';
      e.overlay.style.left = e.stage.offsetLeft + 'px';
      e.overlay.style.top = e.stage.offsetTop + 'px';
      e.overlay.style.width = W * z + 'px';
      e.overlay.style.height = H * z + 'px';
      PR.chrome.status();
    },
    focus() { const ws = E().workspace; if (ws && !ws.hidden) ws.focus({ preventScroll: true }); },
    fitDeck() { A().setZoom('fit'); },
    clearCache() { /* las URL de los medios las cachea el dibujo */ },
    cursor() {
      const a = A(), ws = E().workspace;
      ws.dataset.tool = a.tool ? (a.tool.kind === 'shape' ? (a.tool.shape === 'textbox' ? 'text' : 'draw') : a.tool.kind) : '';
      ws.classList.toggle('painter', !!(a.painter || a.animPainter));
    },

    // ------------------------------------------------------------ capa de selección
    drawOverlay(ps) {
      const a = A(), e = E();
      if (!a.deck || a.view === 'sorter' || a.view === 'notes') { e.overlay.replaceChildren(); return; }
      const z = a.z, s = ps || a.slide(), W = a.deck.size.w, H = a.deck.size.h;
      const parts = [];
      if (a.prefs.grid) {
        const g = PR.cm2pt(a.prefs.gridCm || 0.4) * z;
        if (g >= 4) parts.push(h('div.ov-grid', { style: { backgroundSize: g + 'px ' + g + 'px', backgroundPosition: ((W * z / 2) % g) + 'px ' + ((H * z / 2) % g) + 'px' } }));
      }
      if (a.prefs.guides) parts.push(h('div.ov-guide.v', { style: { left: W * z / 2 + 'px' } }), h('div.ov-guide.h', { style: { top: H * z / 2 + 'px' } }));
      if (a.prefs.ruler) parts.push(ED.ruler('h', W, z), ED.ruler('v', H, z));
      for (const g of ED.guides) parts.push(g.x != null ? h('div.ov-smart.v', { style: { left: g.x * z + 'px', top: (g.y0 != null ? g.y0 * z : 0) + 'px', height: (g.y0 != null ? (g.y1 - g.y0) * z : H * z) + 'px' } }) : h('div.ov-smart.h', { style: { top: g.y * z + 'px', left: (g.x0 != null ? g.x0 * z : 0) + 'px', width: (g.x0 != null ? (g.x1 - g.x0) * z : W * z) + 'px' } }));
      if (a.scope) { const gb = O.absBox(s, a.scope); if (gb) parts.push(ED.frame(gb, 'div.ov-scope')); }
      // números de las animaciones (con la pestaña Animaciones o su panel abiertos)
      if ((PR.ribbon.current === 'Animaciones' || (PR.panels.isOpen && PR.panels.isOpen('anim'))) && (s.anims || []).length) {
        const tags = new Map();
        PR.anim.steps(s).forEach((st, i) => st.items.forEach((it) => { const k = it.el; if (!tags.has(k)) tags.set(k, []); const lab = st.auto && i === 0 ? '0' : String(st.auto ? i : i + 1); if (!tags.get(k).includes(lab)) tags.get(k).push(lab); }));
        for (const a2 of s.anims || []) if (a2.trig) { if (!tags.has(a2.el)) tags.set(a2.el, []); if (!tags.get(a2.el).includes('⚡')) tags.get(a2.el).push('⚡'); }
        // renumera si la primera parte empieza sola
        const st0 = PR.anim.steps(s);
        const autoFirst = st0.length && st0[0].auto;
        for (const [id, labs] of tags) {
          const b = O.absBox(s, id);
          if (!b) continue;
          const txt = labs.map((x) => (x === '⚡' ? x : String(autoFirst ? +x : +x))).join(', ');
          parts.push(h('div.ov-anim', { style: { left: Math.max(0, b.x * z - 22) + 'px', top: b.y * z + 'px' }, title: 'Orden de animación' }, txt));
        }
      }
      // comentarios
      if (a.view !== 'master') (s.comments || []).forEach((c, i) => {
        if (c.x == null) return;
        const m = h('button.ov-cm' + (c.done ? '.done' : ''), { type: 'button', title: (c.author || 'Comentario') + ': ' + (c.text || ''), style: { left: c.x * z + 'px', top: c.y * z + 'px' } }, PR.ui.icon('comment', 14), h('span', String(i + 1)));
        m.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); ev.preventDefault(); });
        m.addEventListener('click', (ev) => { ev.stopPropagation(); PR.panels.open('comments', { focus: c.id }); });
        parts.push(m);
      });
      // celdas seleccionadas
      if (a.cellSel && !TE().active) {
        const cs = a.cellSel, el = O.el(s, cs.id);
        const dom = el && TE().elDom(cs.id);
        if (dom) {
          const sr = E().stage.getBoundingClientRect();
          const r0 = Math.min(cs.r0, cs.r1), r1 = Math.max(cs.r0, cs.r1), c0 = Math.min(cs.c0, cs.c1), c1 = Math.max(cs.c0, cs.c1);
          if (r0 !== r1 || c0 !== c1) for (const td of dom.querySelectorAll('td[data-row]')) {
            const r = +td.dataset.row, c = +td.dataset.col;
            if (r < r0 || r > r1 || c < c0 || c > c1) continue;
            const rc = td.getBoundingClientRect();
            parts.push(h('div.ov-cell', { style: { left: rc.left - sr.left + 'px', top: rc.top - sr.top + 'px', width: rc.width + 'px', height: rc.height + 'px' } }));
          }
        }
      }
      // selección
      const te = TE().active;
      const single = a.sel.length === 1;
      for (const id of a.sel) {
        const el = O.el(s, id), b = O.absBox(s, id);
        if (!el || !b) continue;
        if (ED.crop && ED.crop.id === id && el.type === 'image') { parts.push(...ED.cropOverlay(el, b)); continue; }
        parts.push(ED.selFrame(s, el, b, single, !!te && te.id === id));
      }
      // forma libre en curso
      if (ED.ff && ED.ff.pts.length) {
        const pts = ED.ff.pts.concat(ED.ff.hover ? [ED.ff.hover] : []);
        const svg = '<svg class="ov-svg" width="' + W * z + '" height="' + H * z + '"><polyline points="' + pts.map((p) => p.x * z + ',' + p.y * z).join(' ') + '" fill="none" stroke="#c24e1b" stroke-width="1.5" stroke-dasharray="4 3"/></svg>';
        const d = h('div.ov-free'); d.innerHTML = svg; parts.push(d);
      }
      if (ED.op && ED.op.rect) { const r = ED.op.rect; parts.push(h('div.ov-marquee' + (ED.op.kind === 'draw' ? '.draw' : ''), { style: { left: r.x * z + 'px', top: r.y * z + 'px', width: r.w * z + 'px', height: r.h * z + 'px' } })); }
      if (ED.op && ED.op.lineP) { const [p, q] = ED.op.lineP; const d = h('div.ov-free'); d.innerHTML = '<svg class="ov-svg" width="' + W * z + '" height="' + H * z + '"><line x1="' + p.x * z + '" y1="' + p.y * z + '" x2="' + q.x * z + '" y2="' + q.y * z + '" stroke="#c24e1b" stroke-width="1.5" stroke-dasharray="4 3"/></svg>'; parts.push(d); }
      if (ED.op && ED.op.ink) { const d = h('div.ov-free'); const o = ED.op; d.innerHTML = '<svg class="ov-svg" width="' + W * z + '" height="' + H * z + '"><polyline points="' + o.ink.map((p) => p.x * z + ',' + p.y * z).join(' ') + '" fill="none" stroke="' + o.color + '" stroke-opacity="' + (o.hl ? 0.45 : 1) + '" stroke-width="' + o.w * z + '" stroke-linecap="round" stroke-linejoin="round"/></svg>'; parts.push(d); }
      e.overlay.replaceChildren(...parts);
    },
    frame(b, spec) {
      const z = A().z;
      return h(spec, { style: { left: b.x * z + 'px', top: b.y * z + 'px', width: Math.max(1, b.w * z) + 'px', height: Math.max(1, b.h * z) + 'px', transform: b.rot ? 'rotate(' + b.rot + 'deg)' : '' } });
    },
    ruler(axis, len, z) {
      const unit = PR.locale.units === 'in' ? 72 : PR.cm2pt(1);
      const sub = PR.locale.units === 'in' ? 8 : 4;
      const W = len * z;
      let marks = '';
      const half = len / 2;
      const n = Math.ceil(half / unit) + 1;
      for (let k = -n; k <= n; k++) {
        for (let j = 0; j < sub; j++) {
          const v = half + (k + j / sub) * unit;
          if (v < 0 || v > len) continue;
          const p = v * z;
          const L = j === 0 ? 9 : j === sub / 2 ? 6 : 3;
          marks += axis === 'h' ? '<path d="M' + p + ' 18V' + (18 - L) + '"/>' : '<path d="M18 ' + p + 'H' + (18 - L) + '"/>';
          if (j === 0 && k !== 0) marks += axis === 'h' ? '<text x="' + p + '" y="8" text-anchor="middle">' + Math.abs(k) + '</text>' : '<text x="8" y="' + (p + 3) + '" text-anchor="middle">' + Math.abs(k) + '</text>';
        }
      }
      const d = h('div.ov-ruler.' + axis);
      d.innerHTML = '<svg width="' + (axis === 'h' ? W : 18) + '" height="' + (axis === 'h' ? 18 : W) + '"><g stroke="currentColor" stroke-width="1" fill="currentColor" font-size="8" font-family="Segoe UI,sans-serif">' + marks + '</g></svg>';
      return d;
    },
    selFrame(s, el, b, single, editing) {
      const z = A().z;
      const f = ED.frame(b, 'div.ov-sel' + (editing ? '.editing' : '') + (el.type === 'line' ? '.line' : ''));
      f.dataset.id = el.id;
      const add = (hk, x, y, cls, cur) => {
        const d = h('div.ov-h' + (cls ? '.' + cls : ''), { style: { left: x + 'px', top: y + 'px', cursor: cur || '' } });
        d.dataset.h = hk; d.dataset.id = el.id;
        f.appendChild(d);
        return d;
      };
      if (el.type === 'line') {
        const le = PR.render.lineEnds(el);
        add('l1', le.x1 * z, le.y1 * z, 'end', 'crosshair');
        add('l2', le.x2 * z, le.y2 * z, 'end', 'crosshair');
        return f;
      }
      const w = b.w * z, hh = b.h * z;
      const small = w < 26 || hh < 26;
      for (const k of Object.keys(HANDLES)) {
        const [sx, sy] = HANDLES[k];
        if (small && (sx === 0 || sy === 0)) continue;
        add(k, (sx + 1) / 2 * w, (sy + 1) / 2 * hh, sx && sy ? 'corner' : 'side', cursorFor(k, b.rot));
      }
      if (el.type !== 'table') { add('rot', w / 2, -22, 'rot', 'grab'); f.appendChild(h('div.ov-stick', { style: { left: w / 2 + 'px' } })); }
      if (single && (el.type === 'shape' || el.type === 'image') && el.shape) {
        const hs = PR.shapes.handles(el.shape, el.w, el.h, el.adj);
        hs.forEach((hd, i) => add('adj' + i, (el.flipH ? el.w - hd.x : hd.x) * z, (el.flipV ? el.h - hd.y : hd.y) * z, 'adj', 'pointer'));
      }
      return f;
    },
    // recorte: imagen completa en gris y controladores de recorte
    cropOverlay(el, b) {
      const z = A().z, c = el.crop || {};
      const fw = 1 - (c.l || 0) - (c.r || 0), fh = 1 - (c.t || 0) - (c.b || 0);
      const iw = el.w / (fw || 1), ih = el.h / (fh || 1);
      const ib = { x: b.x - (c.l || 0) * iw, y: b.y - (c.t || 0) * ih, w: iw, h: ih, rot: b.rot };
      const ghost = ED.frame(ib, 'div.ov-cropimg');
      const url = PR.render.mediaURL(A().deck.data, el.src);
      if (url) ghost.style.backgroundImage = 'url("' + url + '")';
      const f = ED.frame(b, 'div.ov-sel.crop');
      f.dataset.id = el.id;
      const w = b.w * z, hh = b.h * z;
      for (const k of Object.keys(HANDLES)) {
        const [sx, sy] = HANDLES[k];
        const d = h('div.ov-h.croph.' + k, { style: { left: (sx + 1) / 2 * w + 'px', top: (sy + 1) / 2 * hh + 'px', cursor: cursorFor(k, b.rot) } });
        d.dataset.h = 'crop-' + k; d.dataset.id = el.id;
        f.appendChild(d);
      }
      return [ghost, f];
    },

    // ------------------------------------------------------------ qué hay bajo el puntero
    hit(e) {
      const a = A(), s = a.slide(), stageSl = E().stageScale;
      const p = pt(e);
      const list = document.elementsFromPoint(e.clientX, e.clientY);
      for (const n of list) {
        if (!stageSl.contains(n)) continue;
        const dom = n.closest('.el');
        if (!dom || !stageSl.contains(dom) || dom.classList.contains('ms')) continue;
        const id = dom.dataset.id;
        const r = O.find(s.els, id);
        if (!r) continue;
        if (r.el.type === 'line') {
          const L = lineAbs(s, r.el);
          const tol = Math.max(6 / a.z, ((r.el.line && r.el.line.w) || 1) / 2 + 2);
          if (distToSeg(p.x, p.y, L.p1.x, L.p1.y, L.p2.x, L.p2.y) > tol) continue;
        }
        return { id: ED.pickLevel(s, id), inner: id, node: n, p };
      }
      return null;
    },
    pickLevel(s, id) {
      const chain = [id].concat(O.parents(s, id).map((g) => g.id));
      const sc = A().scope;
      if (sc) { const k = chain.indexOf(sc); if (k > 0) return chain[k - 1]; }
      return chain[chain.length - 1];
    },
    // el puntero está en el borde del elemento (para mover en lugar de escribir)
    onBorder(s, id, p) {
      const b = O.absBox(s, id);
      if (!b) return false;
      const [lx, ly] = PR.rot(p.x, p.y, b.x + b.w / 2, b.y + b.h / 2, -(b.rot || 0));
      const t = 6 / A().z;
      return lx - b.x < t || b.x + b.w - lx < t || ly - b.y < t || b.y + b.h - ly < t;
    },

    // ------------------------------------------------------------ puntero
    onDown(e) {
      const a = A();
      if (!a.deck || a.view === 'sorter' || a.view === 'notes') return;
      if (e.target.closest('#alt-view')) return;
      if (PR.ui.popupOpen()) PR.ui.closePopups();
      const s = a.slide(), p = pt(e);
      const te = TE().active;
      // dentro del texto que se edita: lo resuelve el navegador
      if (te && TE().root && TE().root.contains(e.target) && !a.tool) return;
      // botones de los marcadores de posición vacíos
      const act = e.target.closest('[data-act]');
      if (act && E().stageScale.contains(act) && e.button === 0) {
        e.preventDefault();
        const dom = act.closest('.el');
        const id = dom && dom.dataset.id;
        if (id) { a.select([id]); PR.cmds.phInsert(act.dataset.act, id); }
        return;
      }
      if (e.button === 2) {
        const hh = ED.hit(e);
        if (hh && !a.sel.includes(hh.id)) a.select([hh.id]);
        else if (!hh && a.sel.length && !e.target.closest('.ov-h')) a.select([]);
        return;
      }
      if (e.button !== 0) return;
      ED.focus();
      // herramientas de dibujo
      if (a.tool) { e.preventDefault(); ED.startTool(e, p); return; }
      // controladores
      const hd = e.target.closest('.ov-h');
      if (hd) { e.preventDefault(); ED.startHandle(e, hd.dataset.h, hd.dataset.id, p); return; }
      const hit = ED.hit(e);
      // copiar formato o animación
      if (hit && (a.painter || a.animPainter)) {
        e.preventDefault();
        if (a.painter) PR.cmds.applyPainter(hit.id);
        else PR.cmds.applyAnimPainter(hit.id);
        return;
      }
      if (te) TE().end();
      if (!hit) {
        if (ED.crop) ED.endCrop(true);
        if (!e.shiftKey && !e.ctrlKey) { if (a.sel.length || a.scope) a.select([], { scope: null }); }
        ED.begin(e, { kind: 'marquee', p0: p, add: e.shiftKey || e.ctrlKey, base: a.sel.slice() });
        return;
      }
      const el = O.el(s, hit.id);
      // recorte: arrastrar la imagen la mueve dentro del recorte
      if (ED.crop && ED.crop.id === hit.id) { e.preventDefault(); ED.begin(e, { kind: 'cropPan', id: hit.id, p0: p, start: PR.clone(el) }); return; }
      if (ED.crop) ED.endCrop(true);
      const wasSelected = a.sel.includes(hit.id);
      if (e.shiftKey || (e.ctrlKey && !wasSelected)) {
        if (wasSelected && e.shiftKey) { a.select(a.sel.filter((x) => x !== hit.id)); return; }
        a.select(a.sel.concat([hit.id]));
      } else if (!wasSelected) a.select([hit.id]);
      // tablas: arrastrar dentro selecciona celdas; un clic pone el cursor en la celda
      if (el.type === 'table' && !ED.onBorder(s, hit.id, p) && !e.shiftKey) {
        const td = hit.node.closest('td[data-row]');
        if (td) {
          e.preventDefault();
          const r = +td.dataset.row, c = +td.dataset.col;
          a.cellSel = { id: el.id, r0: r, c0: c, r1: r, c1: c };
          ED.begin(e, { kind: 'cells', id: el.id, r, c, p0: p, cx: e.clientX, cy: e.clientY });
          return;
        }
      }
      e.preventDefault();
      const ids = a.sel.slice();
      ED.begin(e, {
        kind: 'move', p0: p, ids, hitId: hit.id, wasSelected, dup: e.ctrlKey, border: ED.onBorder(s, hit.id, p),
        boxes: ids.map((id) => O.absBox(s, id)).filter(Boolean), cx: e.clientX, cy: e.clientY,
      });
    },
    begin(e, op) {
      ED.op = op;
      op.moved = false;
      op.sx = e.clientX; op.sy = e.clientY;
      const move = (ev) => { op.last = ev; if (!op.raf) { op.raf = true; raf(() => { op.raf = false; if (ED.op === op) ED.onMove(op.last); }); } };
      const up = (ev) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (ED.op !== op) return;
        if (op.last) ED.onMove(op.last);
        ED.op = null;
        ED.guides = [];
        try { ED.onUp(op, ev); } catch (err) { console.error(err); PR.ui.toast('No se pudo completar: ' + err.message); }
        ED.drawOverlay();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
    onMove(ev) {
      const op = ED.op;
      if (!op) return;
      const a = A(), p = pt(ev);
      if (!op.moved && Math.hypot(ev.clientX - op.sx, ev.clientY - op.sy) < 3) return;
      op.moved = true;
      op.p = p;
      switch (op.kind) {
        case 'marquee': {
          const r = { x: Math.min(op.p0.x, p.x), y: Math.min(op.p0.y, p.y), w: Math.abs(p.x - op.p0.x), h: Math.abs(p.y - op.p0.y) };
          op.rect = r;
          ED.drawOverlay();
          break;
        }
        case 'move': {
          let dx = p.x - op.p0.x, dy = p.y - op.p0.y;
          if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
          [dx, dy] = ED.snapMove(op, dx, dy, ev.altKey);
          op.dx = dx; op.dy = dy;
          ED.preview(op.ids, (ps) => ED.applyMove(ps, op.ids, dx, dy));
          break;
        }
        case 'resize': ED.preview(op.ids, (ps) => ED.applyResize(ps, op, p, ev)); break;
        case 'rotate': ED.preview(op.ids, (ps) => ED.applyRotate(ps, op, p, ev)); break;
        case 'adjust': ED.preview([op.id], (ps) => ED.applyAdjust(ps, op, p)); break;
        case 'lineEnd': ED.preview([op.id], (ps) => ED.applyLineEnd(ps, op, p, ev)); break;
        case 'crop': ED.preview([op.id], (ps) => ED.applyCrop(ps, op, p, ev)); break;
        case 'cropPan': ED.preview([op.id], (ps) => ED.applyCropPan(ps, op, p)); break;
        case 'cells': {
          const n = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => x.closest && x.closest('td[data-row]') && TE().elDom(op.id) && TE().elDom(op.id).contains(x));
          const td = n && n.closest('td[data-row]');
          if (td) { a.cellSel = { id: op.id, r0: op.r, c0: op.c, r1: +td.dataset.row, c1: +td.dataset.col }; ED.drawOverlay(); PR.chrome.selChanged(); }
          break;
        }
        case 'draw': {
          let q = p;
          if (op.line) { if (ev.shiftKey) q = snapAngle(op.p0, p); op.lineP = [op.p0, q]; }
          else {
            let w = q.x - op.p0.x, hh = q.y - op.p0.y;
            if (ev.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(hh)); w = Math.sign(w || 1) * m; hh = Math.sign(hh || 1) * m; }
            op.rect = ev.ctrlKey ? { x: op.p0.x - Math.abs(w), y: op.p0.y - Math.abs(hh), w: Math.abs(w) * 2, h: Math.abs(hh) * 2 } : { x: Math.min(op.p0.x, op.p0.x + w), y: Math.min(op.p0.y, op.p0.y + hh), w: Math.abs(w), h: Math.abs(hh) };
          }
          ED.drawOverlay();
          break;
        }
        case 'pen': case 'scribble': {
          const last = op.ink[op.ink.length - 1];
          if (Math.hypot(p.x - last.x, p.y - last.y) * a.z >= 1.5) op.ink.push(p);
          ED.drawOverlay();
          break;
        }
        case 'erase': ED.eraseAt(op, p); break;
        default: break;
      }
    },
    onUp(op, ev) {
      const a = A(), s = a.slide();
      switch (op.kind) {
        case 'marquee': {
          if (!op.moved || !op.rect) return;
          const r = op.rect;
          const list = a.scope ? (O.el(s, a.scope) || { els: [] }).els : s.els;
          const ids = list.filter((el) => !el.hidden).filter((el) => { const b = O.bbox(Object.assign({}, el, O.absBox(s, el.id))); return b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h; }).map((el) => el.id);
          a.select(op.add ? Array.from(new Set(op.base.concat(ids))) : ids);
          return;
        }
        case 'move': {
          if (!op.moved) {
            // clic sin arrastrar
            const el = O.el(s, op.hitId);
            if (op.wasSelected && op.ids.length > 1 && !ev.shiftKey && !ev.ctrlKey) a.select([op.hitId]);
            if (el && a.hasText(el) && el.type !== 'table' && !ev.shiftKey && !ev.ctrlKey && (el.ph || el.txb || op.wasSelected) && (!op.border || el.txb)) {
              TE().begin(op.hitId, { at: { x: ev.clientX, y: ev.clientY } });
            }
            return;
          }
          const dx = op.dx || 0, dy = op.dy || 0;
          if (op.dup && ev.ctrlKey) {
            let ids = [];
            a.tx('Duplicar', () => { ids = O.dupEls(a.slide(), op.ids, dx, dy); for (const id of ids) O.fitParents(a.slide(), id); });
            a.select(ids);
          } else if (dx || dy) a.tx('Mover', () => ED.applyMove(a.slide(), op.ids, dx, dy));
          else ED.render();
          return;
        }
        case 'resize': if (op.moved) a.tx('Cambiar tamaño', () => ED.applyResize(a.slide(), op, op.p, ev)); else ED.render(); return;
        case 'rotate': if (op.moved) a.tx('Girar', () => ED.applyRotate(a.slide(), op, op.p, ev)); else ED.render(); return;
        case 'adjust': if (op.moved) a.tx('Ajustar forma', () => ED.applyAdjust(a.slide(), op, op.p)); else ED.render(); return;
        case 'lineEnd': if (op.moved) a.tx('Mover extremo', () => ED.applyLineEnd(a.slide(), op, op.p, ev)); else ED.render(); return;
        case 'crop': if (op.moved) a.tx('Recortar', () => ED.applyCrop(a.slide(), op, op.p, ev)); else ED.render(); return;
        case 'cropPan': if (op.moved) a.tx('Recortar', () => ED.applyCropPan(a.slide(), op, op.p)); else ED.render(); return;
        case 'cells': {
          const cs = a.cellSel;
          if (!op.moved || (cs && cs.r0 === cs.r1 && cs.c0 === cs.c1)) TE().begin(op.id, { cell: [op.r, op.c], at: { x: op.cx, y: op.cy } });
          else { PR.chrome.selChanged(); ED.drawOverlay(); }
          return;
        }
        case 'draw': ED.finishDraw(op, ev); return;
        case 'pen': ED.finishInk(op); return;
        case 'scribble': ED.finishScribble(op); return;
        case 'erase': ED.finishErase(op); return;
        default:
      }
    },
    onHover(e) {
      const a = A();
      if (!a.deck || a.tool || a.view === 'sorter' || a.view === 'notes' || e.target.closest('.ov-h')) return;
      if (ED._hoverRaf) return;
      ED._hoverRaf = true;
      raf(() => {
        ED._hoverRaf = false;
        const ws = E().workspace;
        const te = TE().active;
        if (te && TE().root && TE().root.contains(e.target)) { ws.style.cursor = ''; return; }
        const hit = ED.hit(e);
        let cur = '';
        if (hit) {
          const el = O.el(a.slide(), hit.id);
          if (ED.crop && ED.crop.id === hit.id) cur = 'move';
          else if (el && a.hasText(el) && (el.ph || el.txb) && !ED.onBorder(a.slide(), hit.id, hit.p) && el.type !== 'table') cur = 'text';
          else if (el && el.type === 'table' && !ED.onBorder(a.slide(), hit.id, hit.p)) cur = 'cell';
          else cur = 'move';
        }
        ws.style.cursor = cur;
      });
    },

    // ------------------------------------------------------------ vista previa sobre una copia
    preview(ids, fn) {
      const a = A(), d = a.deck.data, s = a.slide();
      const ps = PR.clone(s);
      fn(ps);
      const tops = new Set(ids.map((id) => topIdOf(s, id)));
      const root = E().stageScale.querySelector('.sl');
      for (const tid of tops) {
        const el = ps.els.find((x) => x.id === tid);
        const dom = root && root.querySelector(':scope > .el[data-id="' + CSS.escape(tid) + '"]');
        if (!el || !dom) continue;
        const tmp = document.createElement('div');
        tmp.innerHTML = PR.render.oneElHTML(d, ps, el, { mode: 'edit' });
        const nd = tmp.firstElementChild;
        if (nd) dom.replaceWith(nd);
      }
      ED.drawOverlay(ps);
    },

    // ------------------------------------------------------------ operaciones (en la copia o en el modelo)
    applyMove(s, ids, dx, dy) {
      for (const id of ids) {
        const b = O.absBox(s, id);
        if (!b) continue;
        O.setAbs(s, id, Object.assign({}, b, { x: b.x + dx, y: b.y + dy }));
        O.fitParents(s, id);
      }
    },
    snapMove(op, dx, dy, noSnap) {
      const a = A(), s = a.slide();
      ED.guides = [];
      const u = O.union(op.boxes.map((b) => O.bbox(b)));
      if (!u || noSnap) return [dx, dy];
      const W = a.deck.size.w, H = a.deck.size.h, th = 6 / a.z;
      if (a.prefs.smart !== false) {
        const xs = [0, W / 2, W], ys = [0, H / 2, H];
        const moving = new Set(op.ids.map((id) => topIdOf(s, id)));
        const list = a.scope ? (O.el(s, a.scope) || { els: [] }).els : s.els;
        for (const el of list) {
          if (moving.has(el.id) || el.hidden || op.ids.includes(el.id)) continue;
          const b = O.bbox(Object.assign({}, el, O.absBox(s, el.id)));
          xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h);
        }
        const mx = [u.x + dx, u.x + dx + u.w / 2, u.x + dx + u.w], my = [u.y + dy, u.y + dy + u.h / 2, u.y + dy + u.h];
        let bx = null, by = null;
        for (const c of xs) for (const m of mx) { const dd = c - m; if (Math.abs(dd) <= th && (!bx || Math.abs(dd) < Math.abs(bx.d))) bx = { d: dd, c }; }
        for (const c of ys) for (const m of my) { const dd = c - m; if (Math.abs(dd) <= th && (!by || Math.abs(dd) < Math.abs(by.d))) by = { d: dd, c }; }
        if (bx) { dx += bx.d; ED.guides.push({ x: bx.c }); }
        if (by) { dy += by.d; ED.guides.push({ y: by.c }); }
        if (bx || by) return [dx, dy];
      }
      if (a.prefs.snap) {
        const g = PR.cm2pt(a.prefs.gridCm || 0.4) / 2;
        const nx = Math.round((u.x + dx) / g) * g, ny = Math.round((u.y + dy) / g) * g;
        if (Math.abs(nx - (u.x + dx)) <= th) dx = nx - u.x;
        if (Math.abs(ny - (u.y + dy)) <= th) dy = ny - u.y;
      }
      return [dx, dy];
    },
    applyResize(s, op, p, ev) {
      const st = op.starts[op.primary];
      const [sx, sy] = HANDLES[op.h];
      const rot = st.b.rot || 0;
      const [ldx, ldy] = PR.rot(p.x - op.p0.x, p.y - op.p0.y, 0, 0, -rot);
      const center = ev && (ev.ctrlKey || ev.metaKey);
      let nw = st.b.w + sx * ldx * (center ? 2 : 1), nh = st.b.h + sy * ldy * (center ? 2 : 1);
      if (!sx) nw = st.b.w;
      if (!sy) nh = st.b.h;
      const keepAR = (ev && ev.shiftKey && sx && sy) || ((st.el.lockAR || st.el.type === 'icon') && sx && sy && !(ev && ev.shiftKey));
      if (keepAR && st.b.w && st.b.h) {
        const k = Math.max(nw / st.b.w, nh / st.b.h);
        nw = st.b.w * k; nh = st.b.h * k;
      }
      nw = Math.max(2, nw); nh = Math.max(2, nh);
      const fx = nw / (st.b.w || 1), fy = nh / (st.b.h || 1);
      for (const id of op.ids) {
        const o = op.starts[id];
        if (!o) continue;
        const b = o.b, r = b.rot || 0;
        const w2 = Math.max(2, b.w * fx), h2 = Math.max(2, b.h * fy);
        let cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        if (!center) { const [ox, oy] = PR.rot(sx * (w2 - b.w) / 2, sy * (h2 - b.h) / 2, 0, 0, r); cx += ox; cy += oy; }
        const el = O.el(s, id);
        if (!el) continue;
        if (el.type === 'group') O.scaleGroupTo(el, w2, h2);
        else if (el.type === 'table' && el.tbl) {
          const kx = w2 / (o.el.w || 1), ky = h2 / (o.el.h || 1);
          el.tbl.cols = o.el.tbl.cols.map((v) => PR.round(v * kx, 2));
          el.tbl.rows.forEach((row, i) => { row.h = PR.round(o.el.tbl.rows[i].h * ky, 2); });
        }
        if (el.type === 'shape' && el.tx && el.tx.fit === 'resize' && sy === 0) { /* el alto lo decide el texto */ }
        O.setAbs(s, id, { x: cx - w2 / 2, y: cy - h2 / 2, w: w2, h: h2, rot: r });
        O.fitParents(s, id);
      }
    },
    applyRotate(s, op, p, ev) {
      const c = op.center;
      const ang = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI;
      let delta = ang - op.a0;
      for (const id of op.ids) {
        const o = op.starts[id];
        if (!o) continue;
        let r = (o.b.rot || 0) + delta;
        if (ev && ev.shiftKey) r = Math.round(r / 15) * 15;
        r = ((r % 360) + 360) % 360;
        O.setAbs(s, id, Object.assign({}, o.b, { rot: r }));
        O.fitParents(s, id);
      }
    },
    applyAdjust(s, op, p) {
      const el = O.el(s, op.id), b = O.absBox(s, op.id);
      if (!el || !b) return;
      let [lx, ly] = PR.rot(p.x, p.y, b.x + b.w / 2, b.y + b.h / 2, -(b.rot || 0));
      lx -= b.x; ly -= b.y;
      if (el.flipH) lx = el.w - lx;
      if (el.flipV) ly = el.h - ly;
      const hs = PR.shapes.handles(el.shape, el.w, el.h, op.start.adj);
      const hd = hs[op.idx];
      if (!hd) return;
      const v = hd.set(lx, ly, el.w, el.h);
      if (Array.isArray(v)) el.adj = v.map((x) => PR.round(x, 3));
    },
    applyLineEnd(s, op, p, ev) {
      let q = p;
      if (ev && ev.shiftKey) q = snapAngle(op.other, p);
      const p1 = op.end === 1 ? q : op.other, p2 = op.end === 1 ? op.other : q;
      const L = lineFrom(p1, p2);
      const el = O.el(s, op.id);
      if (!el) return;
      el.flipH = L.flipH || undefined; el.flipV = L.flipV || undefined;
      if (!el.flipH) delete el.flipH;
      if (!el.flipV) delete el.flipV;
      O.setAbs(s, op.id, { x: L.x, y: L.y, w: L.w, h: L.h, rot: 0 });
      O.fitParents(s, op.id);
    },
    applyCrop(s, op, p) {
      const el = O.el(s, op.id), st = op.start;
      if (!el) return;
      const c = st.crop || {};
      const fw = 1 - (c.l || 0) - (c.r || 0), fh = 1 - (c.t || 0) - (c.b || 0);
      const iw = st.w / (fw || 1), ih = st.h / (fh || 1);
      const b0 = op.b0;
      const ix = b0.x - (c.l || 0) * iw, iy = b0.y - (c.t || 0) * ih;
      let x0 = b0.x, y0 = b0.y, x1 = b0.x + b0.w, y1 = b0.y + b0.h;
      const [sx, sy] = HANDLES[op.h];
      if (sx < 0) x0 = PR.clamp(p.x, ix - iw * 2, x1 - 4);
      if (sx > 0) x1 = PR.clamp(p.x, x0 + 4, ix + iw * 3);
      if (sy < 0) y0 = PR.clamp(p.y, iy - ih * 2, y1 - 4);
      if (sy > 0) y1 = PR.clamp(p.y, y0 + 4, iy + ih * 3);
      // la imagen conserva su tamaño: el recorte (puede ser negativo: margen) es la diferencia
      el.crop = { l: PR.round((x0 - ix) / iw, 4), t: PR.round((y0 - iy) / ih, 4), r: PR.round((ix + iw - x1) / iw, 4), b: PR.round((iy + ih - y1) / ih, 4) };
      O.setAbs(s, op.id, { x: x0, y: y0, w: x1 - x0, h: y1 - y0, rot: b0.rot || 0 });
      O.fitParents(s, op.id);
    },
    applyCropPan(s, op, p) {
      const el = O.el(s, op.id), st = op.start;
      if (!el) return;
      const c = st.crop || { l: 0, t: 0, r: 0, b: 0 };
      const fw = 1 - (c.l || 0) - (c.r || 0), fh = 1 - (c.t || 0) - (c.b || 0);
      const iw = st.w / (fw || 1), ih = st.h / (fh || 1);
      const sumX = (c.l || 0) + (c.r || 0), sumY = (c.t || 0) + (c.b || 0);
      const l = PR.clamp((c.l || 0) - (p.x - op.p0.x) / iw, Math.min(0, sumX), Math.max(0, sumX));
      const t = PR.clamp((c.t || 0) - (p.y - op.p0.y) / ih, Math.min(0, sumY), Math.max(0, sumY));
      el.crop = { l: PR.round(l, 4), r: PR.round(sumX - l, 4), t: PR.round(t, 4), b: PR.round(sumY - t, 4) };
    },

    // ------------------------------------------------------------ controladores
    startHandle(e, hk, id, p) {
      const a = A(), s = a.slide();
      const el = O.el(s, id);
      if (!el) return;
      if (TE().active) TE().end();
      if (hk === 'l1' || hk === 'l2') {
        const L = lineAbs(s, el);
        ED.begin(e, { kind: 'lineEnd', id, ids: [id], end: hk === 'l1' ? 1 : 2, other: hk === 'l1' ? L.p2 : L.p1, p0: p });
        return;
      }
      if (hk.startsWith('crop-')) { ED.begin(e, { kind: 'crop', id, ids: [id], h: hk.slice(5), start: PR.clone(el), b0: O.absBox(s, id), p0: p }); return; }
      if (hk.startsWith('adj')) { ED.begin(e, { kind: 'adjust', id, ids: [id], idx: +hk.slice(3), start: PR.clone(el), p0: p }); return; }
      const ids = a.sel.includes(id) ? a.sel.slice() : [id];
      const starts = {};
      for (const x of ids) { const b = O.absBox(s, x), e2 = O.el(s, x); if (b && e2) starts[x] = { b, el: PR.clone(e2) }; }
      if (hk === 'rot') {
        const b = starts[id].b;
        const center = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
        ED.begin(e, { kind: 'rotate', ids, starts, center, a0: Math.atan2(p.y - center.y, p.x - center.x) * 180 / Math.PI, p0: p });
        return;
      }
      ED.begin(e, { kind: 'resize', ids, starts, primary: id, h: hk, p0: p });
    },
    startCrop(id) {
      const a = A(), el = O.el(a.slide(), id || (a.one() && a.one().id));
      if (!el || el.type !== 'image') { PR.ui.toast('Selecciona una imagen para recortarla.'); return; }
      if (ED.crop && ED.crop.id === el.id) { ED.endCrop(true); return; }
      ED.crop = { id: el.id };
      a.select([el.id]);
      ED.drawOverlay();
      PR.ribbon.update();
    },
    endCrop() {
      if (!ED.crop) return;
      ED.crop = null;
      ED.drawOverlay();
      PR.ribbon.update();
    },

    // ------------------------------------------------------------ herramientas de dibujo
    startTool(e, p) {
      const a = A(), t = a.tool;
      if (TE().active) TE().end();
      if (t.kind === 'pen') { ED.begin(e, { kind: 'pen', ink: [p], color: PR.themes.color(t.c, a.deck.theme) || t.c, c: t.c, w: t.w || 2, hl: !!t.hl }); return; }
      if (t.kind === 'eraser') { ED.begin(e, { kind: 'erase', del: new Set() }); ED.eraseAt(ED.op, p); return; }
      if (t.kind === 'shape' && t.shape === 'scribble') { ED.begin(e, { kind: 'scribble', ink: [p], color: PR.themes.color('acc1', a.deck.theme), w: 1.5 }); return; }
      if (t.kind === 'shape' && t.shape === 'freeform') { ED.freeformClick(p, e); return; }
      if (t.kind === 'shape') ED.begin(e, { kind: 'draw', tool: t, p0: p, line: !!LINE_TOOLS[t.shape] });
    },
    finishDraw(op, ev) {
      const a = A(), t = op.tool, W = a.deck.size.w;
      let id = null;
      const lt = LINE_TOOLS[t.shape];
      a.tx('Insertar forma', () => {
        const s = a.slide();
        let el;
        if (lt) {
          let p1 = op.p0, p2 = op.lineP ? op.lineP[1] : { x: op.p0.x + 144, y: op.p0.y };
          if (!op.moved) p2 = { x: op.p0.x + 144, y: op.p0.y };
          const L = lineFrom(p1, p2);
          const line = { c: 'acc1', w: 1.5 };
          if (lt.head) line.head = { t: lt.head };
          if (lt.tail) line.tail = { t: lt.tail };
          el = O.newEl('line', Object.assign({ shape: lt.shape, line }, L), s);
          if (!el.flipH) delete el.flipH;
          if (!el.flipV) delete el.flipV;
        } else if (t.shape === 'textbox') {
          const r = op.moved && op.rect && op.rect.w > 8 ? op.rect : { x: op.p0.x, y: op.p0.y, w: Math.min(260, W - op.p0.x), h: 30 };
          el = O.textBox(s, r.x, r.y, Math.max(30, r.w), '');
          if (op.moved && op.rect && op.rect.h > 30) el.h = op.rect.h;
        } else if (t.shape === 'tableDraw') {
          // dibujar tabla: filas y columnas según el tamaño del rectángulo
          const r = op.moved && op.rect && op.rect.w > 20 && op.rect.h > 20 ? op.rect : { x: op.p0.x, y: op.p0.y, w: 300, h: 111 };
          const rows = PR.clamp(Math.round(r.h / 37), 1, 30), cols = PR.clamp(Math.round(r.w / 90), 1, 20);
          el = O.table(s, rows, cols, { x: r.x, y: r.y, w: r.w });
          el.tbl.cols = el.tbl.cols.map(() => PR.round(r.w / cols, 2));
          el.tbl.rows.forEach((row) => { row.h = PR.round(Math.max(20, r.h / rows), 2); });
          el.w = PR.round(r.w, 2); el.h = el.tbl.rows.reduce((k, row) => k + row.h, 0);
        } else {
          const r = op.moved && op.rect && op.rect.w > 2 && op.rect.h > 2 ? op.rect : { x: op.p0.x - 36, y: op.p0.y - 36, w: 72, h: 72 };
          el = O.newEl('shape', { shape: t.shape, x: r.x, y: r.y, w: r.w, h: r.h }, s);
        }
        el.x = PR.round(el.x, 2); el.y = PR.round(el.y, 2); el.w = PR.round(el.w, 2); el.h = PR.round(el.h, 2);
        ED.addToScope(s, el);
        id = el.id;
      });
      if (!a.toolLock) { a.tool = null; ED.cursor(); PR.ribbon.update(); }
      a.select([id]);
      if (t.shape === 'textbox') TE().begin(id);
    },
    // los elementos nuevos van al grupo que se está editando, si lo hay
    addToScope(s, el) {
      const a = A();
      const g = a.scope && O.el(s, a.scope);
      if (g && g.type === 'group') {
        const abs = { x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot || 0 };
        g.els.push(el);
        O.setAbs(s, el.id, abs);
        O.fitParents(s, el.id);
      } else s.els.push(el);
    },
    finishInk(op) {
      const a = A();
      const pts = op.ink;
      if (!pts.length) return;
      const pad = op.w / 2 + 1;
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad, w = Math.max(...xs) - x + pad, hh = Math.max(...ys) - y + pad;
      a.tx('Entrada de lápiz', () => {
        const s = a.slide();
        const el = O.newEl('ink', { x: PR.round(x, 2), y: PR.round(y, 2), w: PR.round(w, 2), h: PR.round(hh, 2), iw: PR.round(w, 2), ih: PR.round(hh, 2), strokes: [{ pts: pts.map((p) => [PR.round(p.x - x, 1), PR.round(p.y - y, 1)]), c: op.c, w: op.w, hl: op.hl || undefined }] }, s);
        el.name = O.nextName(s, 'Entrada de lápiz');
        s.els.push(el);
      });
    },
    finishScribble(op) {
      const a = A();
      const pts = op.ink;
      if (pts.length < 2) return;
      // trayectoria personalizada de una animación: los puntos son relativos al centro del elemento
      if (a.tool && a.tool.animPath) { PR.cmds.finishAnimPath(a.tool.animPath, pts); a.tool = null; ED.cursor(); PR.ribbon.update(); return; }
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), hh = Math.max(1, Math.max(...ys) - y);
      let id;
      a.tx('Forma libre', () => {
        const s = a.slide();
        const el = O.newEl('shape', { shape: 'custom', closed: false, pts: pts.map((p) => [PR.round((p.x - x) / w, 4), PR.round((p.y - y) / hh, 4)]), x, y, w, h: hh, fill: { t: 'none' }, line: { c: 'acc1', w: 1.5 } }, s);
        el.name = O.nextName(s, 'Forma libre');
        ED.addToScope(s, el);
        id = el.id;
      });
      a.tool = null; ED.cursor(); PR.ribbon.update();
      a.select([id]);
    },
    freeformClick(p, e) {
      const ff = ED.ff || (ED.ff = { pts: [] });
      const z = A().z;
      if (ff.pts.length > 2 && Math.hypot(p.x - ff.pts[0].x, p.y - ff.pts[0].y) * z < 8) { ED.finishFreeform(true); return; }
      if (e.detail >= 2 && ff.pts.length > 1) { ED.finishFreeform(false); return; }
      ff.pts.push(p);
      if (!ED._ffMove) {
        ED._ffMove = (ev) => { if (!ED.ff) { E().workspace.removeEventListener('pointermove', ED._ffMove); ED._ffMove = null; return; } ED.ff.hover = pt(ev); ED.drawOverlay(); };
        E().workspace.addEventListener('pointermove', ED._ffMove);
      }
      ED.drawOverlay();
    },
    finishFreeform(closed) {
      const ff = ED.ff;
      ED.ff = null;
      const a = A();
      if (!ff || ff.pts.length < 2) { ED.drawOverlay(); return; }
      const pts = ff.pts;
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), hh = Math.max(1, Math.max(...ys) - y);
      let id;
      a.tx('Forma libre', () => {
        const s = a.slide();
        const el = O.newEl('shape', { shape: 'custom', closed, pts: pts.map((p) => [PR.round((p.x - x) / w, 4), PR.round((p.y - y) / hh, 4)]), x, y, w, h: hh, fill: closed ? { t: 'solid', c: 'acc1' } : { t: 'none' }, line: { c: closed ? 'acc1-50' : 'acc1', w: 1.5 } }, s);
        el.name = O.nextName(s, 'Forma libre');
        ED.addToScope(s, el);
        id = el.id;
      });
      a.tool = null; ED.cursor(); PR.ribbon.update();
      a.select([id]);
    },
    eraseAt(op, p) {
      const a = A(), s = a.slide(), r = 6 / a.z;
      for (const el of s.els) {
        if (el.type !== 'ink' || op.del.has(el.id)) continue;
        const sx = el.w / (el.iw || el.w || 1), sy = el.h / (el.ih || el.h || 1);
        const near = (el.strokes || []).some((st) => {
          const pts = st.pts;
          for (let i = 0; i < pts.length; i++) {
            const x1 = el.x + pts[i][0] * sx, y1 = el.y + pts[i][1] * sy;
            const j = Math.min(i + 1, pts.length - 1);
            const x2 = el.x + pts[j][0] * sx, y2 = el.y + pts[j][1] * sy;
            if (distToSeg(p.x, p.y, x1, y1, x2, y2) <= r + (st.w || 2) / 2) return true;
          }
          return false;
        });
        if (near) {
          op.del.add(el.id);
          const dom = TE().elDom(el.id);
          if (dom) dom.style.visibility = 'hidden';
        }
      }
    },
    finishErase(op) {
      if (!op.del.size) return;
      const a = A();
      a.tx('Borrar entrada de lápiz', () => O.delEls(a.slide(), Array.from(op.del)));
    },

    // ------------------------------------------------------------ doble clic y menú contextual
    onDbl(e) {
      const a = A();
      if (!a.deck || a.tool || a.view === 'sorter' || a.view === 'notes') return;
      if (TE().active && TE().root && TE().root.contains(e.target)) return;
      if (e.target.closest('.ov-h')) {
        // doble clic en un controlador de recorte termina el recorte
        if (ED.crop) ED.endCrop(true);
        return;
      }
      const s = a.slide();
      const hit = ED.hit(e);
      if (!hit) return;
      const el = O.el(s, hit.id);
      if (!el) return;
      if (ED.crop && ED.crop.id === el.id) { ED.endCrop(true); return; }
      if (el.type === 'group') {
        // entrar en el grupo y seleccionar lo que hay debajo
        const inner = ED.pickChild(s, el.id, hit.inner);
        a.select([inner], { scope: el.id });
        const child = O.el(s, inner);
        if (child && a.hasText(child) && child.type !== 'table') TE().begin(inner, { at: { x: e.clientX, y: e.clientY } });
        return;
      }
      if (el.type === 'chart') { PR.cmds.chartData(); return; }
      if (el.type === 'image') { PR.ribbon.show('Imagen'); return; }
      if (el.type === 'zoom' && el.target) { const i = a.deck.indexOf(el.target); if (i >= 0) a.setSlide(i); return; }
      if (el.type === 'video' || el.type === 'audio') { PR.ribbon.show('Multimedia'); return; }
      if (a.hasText(el) && el.type !== 'table') {
        TE().begin(el.id, { at: { x: e.clientX, y: e.clientY } });
        // doble clic sobre una palabra: la selecciona
        const act = TE().active;
        if (act && act.sel) {
          const w = T.wordAt(TE().paras(), act.sel.a);
          if (w) { act.sel = w; TE().focus(); PR.chrome.selChanged(); }
        }
        return;
      }
      if (el.type === 'shape' || el.type === 'line' || el.type === 'icon') PR.ribbon.show('Forma');
    },
    // hijo directo del grupo que contiene un elemento
    pickChild(s, gid, inner) {
      const chain = [inner].concat(O.parents(s, inner).map((g) => g.id));
      const k = chain.indexOf(gid);
      return k > 0 ? chain[k - 1] : (O.el(s, gid).els[0] || {}).id;
    },
    onContext(e) {
      const a = A();
      if (!a.deck || a.view === 'sorter' || a.view === 'notes') return;
      if (TE().active && TE().root && TE().root.contains(e.target)) {
        e.preventDefault();
        PR.ui.menu(PR.cmds.textMenu(), { x: e.clientX, y: e.clientY });
        return;
      }
      e.preventDefault();
      PR.ui.menu(a.sel.length ? PR.cmds.objectMenu() : PR.cmds.slideMenu(), { x: e.clientX, y: e.clientY });
    },

    // ------------------------------------------------------------ vista Página de notas
    renderNotesPage() {
      const a = A(), d = a.deck.data, s = a.deck.slide(a.cur);
      if (!s) return;
      const box = E().altView;
      const W = Math.min(620, Math.max(320, box.clientWidth - 120));
      const ta = h('textarea.np-notes', { placeholder: 'Haz clic para agregar notas', 'aria-label': 'Notas del orador', spellcheck: 'true' });
      ta.value = s.notes || '';
      ta.addEventListener('input', () => {
        a.quiet = true;
        try { a.tx('Notas', () => { const s2 = a.deck.slide(a.cur); if (s2) s2.notes = ta.value; }, { merge: 'notes:' + s.id }); } finally { a.quiet = false; }
      });
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      const thumb = h('div.np-slide', { style: { width: W + 'px', height: W * d.size.h / d.size.w + 'px' } });
      thumb.innerHTML = PR.render.thumb(d, s, W);
      thumb.addEventListener('dblclick', () => a.setView('normal'));
      const nav = h('div.np-nav',
        h('button.btn.small', { type: 'button', disabled: a.cur === 0, onclick: () => a.setSlide(a.cur - 1) }, PR.ui.icon('up', 12), ' Anterior'),
        h('span.muted', 'Diapositiva ' + (a.cur + 1) + ' de ' + d.slides.length),
        h('button.btn.small', { type: 'button', disabled: a.cur >= d.slides.length - 1, onclick: () => a.setSlide(a.cur + 1) }, 'Siguiente ', PR.ui.icon('down', 12)));
      const page = h('div.np-page', { style: { width: W + 80 + 'px' } }, thumb, ta);
      box.replaceChildren(h('div.np-wrap', nav, page));
      const keep = document.activeElement && document.activeElement.classList.contains('np-notes');
      if (keep) ta.focus();
    },
  });
})();

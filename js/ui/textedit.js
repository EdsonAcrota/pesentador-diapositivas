/* Edición del texto de las formas y de las celdas de las tablas directamente en la diapositiva.
   El cuadro de texto se vuelve editable (contenteditable) y lo que escribes se pasa al modelo en cada
   cambio (sin volver a dibujar la diapositiva, para no estorbar al cursor). Entrar, Mayús+Entrar,
   Tabulador, pegar y escribir con un formato pendiente se resuelven en el modelo y se vuelve a dibujar
   solo el texto. También se ocupa del autoajuste (reducir el texto o ajustar la forma al texto). */
(function () {
  'use strict';
  const PR = window.PR;
  const T = PR.text, O = PR.ops;
  const A = () => PR.app;

  // párrafos de un elemento o de una celda (create: crea el texto de la celda si no lo tiene)
  function parasOf(el, cell, create) {
    if (!el) return null;
    if (cell && el.tbl) {
      const row = el.tbl.rows[cell[0]];
      const c = row && row.cells[cell[1]];
      if (!c) return null;
      if (!c.tx) { if (!create) return T.empty(); c.tx = { paras: T.empty() }; }
      return c.tx.paras;
    }
    return el.tx ? el.tx.paras : null;
  }
  function setParas(el, cell, paras) {
    if (cell && el.tbl) { const c = el.tbl.rows[cell[0]].cells[cell[1]]; if (!c.tx) c.tx = { paras }; else c.tx.paras = paras; return; }
    if (el.tx) el.tx.paras = paras;
  }
  const clampPos = (paras, pos) => {
    if (!pos) return T.end(paras);
    const p = PR.clamp(pos.p | 0, 0, paras.length - 1);
    return { p, o: PR.clamp(pos.o | 0, 0, T.len(paras[p])) };
  };
  // divide un párrafo en una posición; devuelve el principio del párrafo nuevo
  function splitPara(paras, pos) {
    const p = paras[pos.p];
    const i = T.split(p, pos.o);
    const tail = p.runs.splice(i);
    const lastRp = T.rp(p.runs[p.runs.length - 1] || tail[0] || {});
    if (!p.runs.length) p.runs = [Object.assign({}, T.rp(tail[0] || {}), { t: '' })];
    const np = Object.assign(T.pp(p), { runs: tail.length ? tail : [Object.assign({}, lastRp, { t: '' })] });
    T.norm(p); T.norm(np);
    paras.splice(pos.p + 1, 0, np);
    return { p: pos.p + 1, o: 0 };
  }
  // inserta párrafos (con sus tramos) en un intervalo; el formato de la posición se mantiene
  function insertParas(paras, a, b, ins, keepFmt) {
    let pos = T.replace(paras, a, b, '');
    const base = T.rp(T.runAt(paras, pos) || {});
    const runsOf = (p) => p.runs.map((r) => Object.assign({}, base, keepFmt ? r : { t: r.t }));
    const cur = paras[pos.p];
    if (ins.length === 1) {
      const i = T.split(cur, pos.o);
      cur.runs.splice(i, 0, ...runsOf(ins[0]));
      T.norm(cur);
      return { p: pos.p, o: pos.o + T.len(ins[0]) };
    }
    const i = T.split(cur, pos.o);
    const tail = cur.runs.splice(i);
    cur.runs.push(...runsOf(ins[0]));
    if (!cur.runs.length) cur.runs = [Object.assign({}, base, { t: '' })];
    T.norm(cur);
    const mids = ins.slice(1).map((p) => Object.assign(T.pp(cur), p.lvl != null ? { lvl: p.lvl } : {}, { runs: runsOf(p).length ? runsOf(p) : [Object.assign({}, base, { t: '' })] }));
    const last = mids[mids.length - 1];
    const endO = T.len(last);
    last.runs = last.runs.concat(tail);
    mids.forEach(T.norm);
    paras.splice(pos.p + 1, 0, ...mids);
    pos = { p: pos.p + mids.length, o: endO };
    return pos;
  }
  const linesToParas = (text) => String(text).replace(/\r\n?/g, '\n').split('\n').map((t) => ({ runs: [{ t }] }));

  const TE = (PR.textedit = {
    active: null, pending: null, composing: false,
    parasOf, insertParas, splitPara,
    init() {
      document.addEventListener('selectionchange', () => {
        const act = TE.active;
        if (!act || !act.root || !document.contains(act.root)) return;
        const s = T.getSel(act.root);
        if (!s) return;
        const moved = !act.sel || JSON.stringify(s) !== JSON.stringify(act.sel);
        act.sel = s;
        if (moved) { TE.pending = null; TE.stateLater(); }
      });
    },
    stateLater: PR.debounce(() => { if (TE.active) { PR.chrome.selChanged(); if (PR.panels.refreshText) PR.panels.refreshText(); } }, 90),
    get root() {
      const act = TE.active;
      if (!act) return null;
      if (act.root && document.contains(act.root)) return act.root;
      act.root = TE.findRoot(act);
      return act.root;
    },
    elDom(id) {
      const st = PR.chrome.els.stage;
      return st ? st.querySelector('.el[data-id="' + CSS.escape(id) + '"]') : null;
    },
    findRoot(act) {
      const d = TE.elDom(act.id);
      if (!d) return null;
      if (act.cell) return d.querySelector('td[data-row="' + act.cell[0] + '"][data-col="' + act.cell[1] + '"] .txi');
      return d.querySelector(':scope > .tx > .txi');
    },
    el() { const act = TE.active; return act ? O.el(A().slide(), act.id) : null; },
    paras() { const act = TE.active, el = TE.el(); return el ? parasOf(el, act.cell) : null; },

    // ------------------------------------------------------------ empezar y terminar
    begin(id, opts) {
      opts = opts || {};
      const a = A(), s = a.slide();
      const r = O.find(s.els, id);
      if (!r || !a.hasText(r.el)) return false;
      const el = r.el;
      let cell = opts.cell || null;
      if (el.type === 'table') {
        if (!cell) cell = [0, 0];
        // las celdas tapadas por una combinada no se editan: se edita la combinada
        const c = el.tbl.rows[cell[0]] && el.tbl.rows[cell[0]].cells[cell[1]];
        if (!c) cell = [0, 0];
        else if (c.merged) cell = TE.ownerCell(el, cell);
      }
      if (TE.active && (TE.active.id !== id || JSON.stringify(TE.active.cell) !== JSON.stringify(cell))) TE.end();
      if (PR.editor.crop) PR.editor.endCrop(false);
      const same = TE.active && TE.active.id === id;
      if (!same) TE.active = { id, cell, sel: null, root: null, focus: !opts.noFocus };
      TE.pending = null;
      a.select([id], { keepText: true, scope: r.group ? r.group.id : null, keepCells: !!cell });
      if (cell) a.cellSel = { id, r0: cell[0], c0: cell[1], r1: cell[0], c1: cell[1] };
      if (!same) PR.editor.render();
      const root = TE.root;
      if (!root) { TE.active = null; return false; }
      const paras = parasOf(el, cell);
      const act = TE.active;
      if (opts.sel) act.sel = { a: clampPos(paras, opts.sel.a), b: clampPos(paras, opts.sel.b) };
      else if (opts.selectAll) act.sel = { a: { p: 0, o: 0 }, b: T.end(paras) };
      else if (opts.at) {
        const pos = TE.posFromPoint(opts.at.x, opts.at.y);
        act.sel = pos ? { a: pos, b: pos } : { a: T.end(paras), b: T.end(paras) };
      } else if (!act.sel) act.sel = { a: T.end(paras), b: T.end(paras) };
      if (opts.noFocus) { act.focus = false; TE.highlight(act.sel); }
      else { act.focus = true; TE.focus(); }
      PR.editor.drawOverlay();
      PR.chrome.selChanged();
      return true;
    },
    ownerCell(el, cell) {
      const rows = el.tbl.rows;
      for (let r = cell[0]; r >= 0; r--) for (let c = cell[1]; c >= 0; c--) {
        const x = rows[r] && rows[r].cells[c];
        if (x && !x.merged && x.span && r + x.span[0] > cell[0] && c + x.span[1] > cell[1]) return [r, c];
      }
      return [0, 0];
    },
    // posición del texto bajo un punto de la pantalla
    posFromPoint(x, y) {
      const root = TE.root;
      if (!root) return null;
      let node = null, off = 0;
      if (document.caretPositionFromPoint) { const cp = document.caretPositionFromPoint(x, y); if (cp) { node = cp.offsetNode; off = cp.offset; } }
      else if (document.caretRangeFromPoint) { const rg = document.caretRangeFromPoint(x, y); if (rg) { node = rg.startContainer; off = rg.startOffset; } }
      if (!node || !root.contains(node)) return null;
      return T.posOf(root, node, off);
    },
    // vuelve a enlazar el cuadro editable después de dibujar la diapositiva
    reattach(hadFocus) {
      const act = TE.active;
      if (!act) return;
      act.root = null;
      const root = TE.root;
      if (!root) { TE.active = null; return; }
      TE.prepare(root);
      if (hadFocus || act.focus) {
        act.focus = true;
        root.focus({ preventScroll: true });
        if (act.sel) { const p = TE.paras(); act.sel = { a: clampPos(p, act.sel.a), b: clampPos(p, act.sel.b) }; T.setSel(root, act.sel); }
      } else if (act.sel) TE.highlight(act.sel);
    },
    prepare(root) {
      if (root._te) return;
      root._te = true;
      root.contentEditable = 'true';
      root.spellcheck = A().prefs.spell !== false;
      root.setAttribute('role', 'textbox');
      root.setAttribute('aria-multiline', 'true');
      root.setAttribute('aria-label', 'Texto');
      root.classList.add('editing');
      root.addEventListener('keydown', TE.onKeyDown);
      root.addEventListener('beforeinput', TE.onBeforeInput);
      root.addEventListener('input', () => { if (!TE.composing) TE.syncFromDom(); });
      root.addEventListener('compositionstart', () => { TE.composing = true; });
      root.addEventListener('compositionend', () => { TE.composing = false; TE.syncFromDom(); });
      root.addEventListener('focus', () => { A().focusArea = 'stage'; if (TE.active) TE.active.focus = true; });
      root.addEventListener('drop', (e) => {
        const text = e.dataTransfer && e.dataTransfer.getData('text/plain');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) return; // lo trata el lienzo
        e.preventDefault();
        if (text) { const pos = TE.posFromPoint(e.clientX, e.clientY); if (pos) TE.active.sel = { a: pos, b: pos }; TE.insertText(text); }
      });
    },
    end(noSync) {
      const act = TE.active;
      if (!act) return;
      if (!noSync) { try { TE.syncFromDom(); } catch (e) { console.warn(e); } }
      const root = act.root && document.contains(act.root) ? act.root : null;
      if (root) { root.removeAttribute('contenteditable'); root.classList.remove('editing'); root._te = false; }
      TE.active = null;
      TE.pending = null;
      TE.highlight(null);
      if (!noSync) {
        PR.editor.render();
        A().selChanged();
      }
    },
    focus() {
      const root = TE.root, act = TE.active;
      if (!root || !act) return;
      act.focus = true;
      TE.highlight(null);
      root.focus({ preventScroll: true });
      if (act.sel) T.setSel(root, act.sel);
    },
    // resaltado sin mover el foco (buscar y reemplazar)
    highlight(sel) {
      if (!window.CSS || !CSS.highlights || typeof Highlight === 'undefined') return;
      if (!sel || !TE.root) { CSS.highlights.delete('pr-find'); return; }
      try {
        const A1 = T.domOf(TE.root, sel.a), B1 = T.domOf(TE.root, sel.b);
        const rg = document.createRange();
        rg.setStart(A1.node, A1.offset); rg.setEnd(B1.node, B1.offset);
        CSS.highlights.set('pr-find', new Highlight(rg));
      } catch (e) { CSS.highlights.delete('pr-find'); }
    },

    // ------------------------------------------------------------ del DOM al modelo
    syncFromDom() {
      const act = TE.active, root = TE.root;
      if (!act || !root) return;
      const paras = T.parseDOM(root);
      const el = TE.el();
      if (!el) return;
      const old = parasOf(el, act.cell);
      if (old && JSON.stringify(old) === JSON.stringify(paras)) return;
      const sel = T.getSel(root);
      if (sel) act.sel = sel;
      const a = A();
      const needRender = !old || old.length !== paras.length || Array.from(root.childNodes).some((n) => !(n.nodeType === 1 && n.tagName === 'P' && n.classList.contains('pa')));
      a.quiet = true;
      try { a.tx('Escribir', () => { const e2 = TE.el(); if (e2) setParas(e2, act.cell, paras); }, { merge: 'type:' + act.id + ':' + (act.cell || '') }); }
      finally { a.quiet = false; }
      if (needRender) TE.renderRoot();
      TE.autofit(act.id);
      PR.editor.drawOverlay();
    },
    // vuelve a dibujar solo el texto que se edita
    renderRoot() {
      const act = TE.active, root = TE.root, el = TE.el();
      if (!act || !root || !el) return;
      const a = A();
      const paras = parasOf(el, act.cell);
      root.innerHTML = PR.render.textHTML(a.deck.data, a.slide(), el, paras, { mode: 'edit', editing: el.id, cell: act.cell });
      if (act.sel) { act.sel = { a: clampPos(paras, act.sel.a), b: clampPos(paras, act.sel.b) }; if (document.activeElement === root) T.setSel(root, act.sel); }
    },
    // cambia el texto en el modelo y vuelve a dibujar (Entrar, pegar, formato pendiente…)
    edit(label, fn, merge) {
      const act = TE.active;
      if (!act) return;
      TE.syncFromDom();
      const sel = act.sel || { a: T.end(TE.paras()), b: T.end(TE.paras()) };
      let pos = null;
      const a = A();
      a.quiet = true;
      try {
        a.tx(label, () => {
          const el = TE.el();
          const paras = parasOf(el, act.cell, true);
          pos = fn(paras, clampPos(paras, sel.a), clampPos(paras, sel.b));
        }, merge ? { merge: 'type:' + act.id + ':' + (act.cell || '') } : undefined);
      } finally { a.quiet = false; }
      if (pos) act.sel = { a: pos.a || pos, b: pos.b || pos };
      TE.renderRoot();
      if (TE.root) { TE.root.focus({ preventScroll: true }); T.setSel(TE.root, act.sel); }
      TE.autofit(act.id);
      PR.editor.drawOverlay();
      TE.stateLater();
    },
    insertText(text) {
      const pend = TE.pending;
      TE.edit('Escribir', (paras, a, b) => {
        const ins = linesToParas(text);
        const start = T.ordered(a, b)[0];
        const end = insertParas(paras, a, b, ins, false);
        if (pend) T.applyRun(paras, start, end, pend);
        return end;
      }, true);
      TE.pending = pend && String(text).length === 0 ? pend : null;
    },
    insert(text) { TE.insertText(text); },
    insertRuns(paras2) { TE.edit('Pegar', (paras, a, b) => insertParas(paras, a, b, paras2, true)); },

    // ------------------------------------------------------------ teclado
    onKeyDown(e) {
      const act = TE.active;
      if (!act) return;
      const k = A().keyName(e);
      if (k === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        const id = act.id;
        TE.end();
        A().select([id]);
        PR.editor.focus();
        return;
      }
      if (k === 'Enter' || k === 'Shift+Enter') {
        e.preventDefault(); e.stopPropagation();
        if (k === 'Shift+Enter') TE.edit('Salto de línea', (paras, a, b) => T.replace(paras, a, b, '\n'), true);
        else TE.edit('Párrafo nuevo', (paras, a, b) => splitPara(paras, T.replace(paras, a, b, '')), true);
        return;
      }
      if (k === 'Tab' || k === 'Shift+Tab') {
        e.preventDefault(); e.stopPropagation();
        const el = TE.el();
        if (el && el.type === 'table') { TE.nextCell(k === 'Shift+Tab' ? -1 : 1); return; }
        const sel = act.sel || { a: { p: 0, o: 0 }, b: { p: 0, o: 0 } };
        const paras = TE.paras();
        const p = paras[sel.a.p] || {};
        const multi = sel.a.p !== sel.b.p;
        if (multi || sel.a.o === 0 || p.bu || (p.lvl || 0) > 0 || (el && el.ph && el.ph.t === 'body')) A().run('indent', k === 'Shift+Tab' ? -1 : 1);
        else TE.edit('Tabulación', (ps, a, b) => T.replace(ps, a, b, '\t'), true);
        return;
      }
      if ((k === 'Backspace') && act.sel) {
        // al principio de un párrafo con nivel o viñeta, primero se quita el nivel
        const s = act.sel, paras = TE.paras();
        if (s.a.p === s.b.p && s.a.o === 0 && s.b.o === 0 && paras[s.a.p] && (paras[s.a.p].lvl || 0) > 0) { e.preventDefault(); A().run('indent', -1); return; }
      }
    },
    onBeforeInput(e) {
      const act = TE.active;
      if (!act) return;
      const t = e.inputType;
      if (t === 'insertParagraph') { e.preventDefault(); TE.edit('Párrafo nuevo', (paras, a, b) => splitPara(paras, T.replace(paras, a, b, '')), true); return; }
      if (t === 'insertLineBreak') { e.preventDefault(); TE.edit('Salto de línea', (paras, a, b) => T.replace(paras, a, b, '\n'), true); return; }
      if (/^format/.test(t)) {
        e.preventDefault();
        const m = { formatBold: 'bold', formatItalic: 'italic', formatUnderline: 'underline', formatStrikeThrough: 'strike', formatSuperscript: 'sup', formatSubscript: 'sub' }[t];
        if (m) A().run(m);
        return;
      }
      if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); A().run(t === 'historyUndo' ? 'undo' : 'redo'); return; }
      if (t === 'insertFromDrop' || t === 'insertFromPaste') { e.preventDefault(); return; }
      if (t === 'insertText' && TE.pending && e.data && !TE.composing) { e.preventDefault(); TE.insertText(e.data); }
    },
    // celda siguiente o anterior de una tabla (al final se añade una fila)
    nextCell(dir) {
      const act = TE.active, el = TE.el();
      if (!act || !el || !el.tbl) return;
      const rows = el.tbl.rows, nr = rows.length, nc = el.tbl.cols.length;
      let [r, c] = act.cell;
      for (let guard = 0; guard < nr * nc + 1; guard++) {
        c += dir;
        if (c >= nc) { c = 0; r++; }
        if (c < 0) { c = nc - 1; r--; }
        if (r < 0) { r = 0; c = 0; break; }
        if (r >= nr) {
          const id = el.id;
          TE.end();
          A().tx('Insertar fila', () => {
            const e2 = O.el(A().slide(), id);
            const last = e2.tbl.rows[e2.tbl.rows.length - 1];
            e2.tbl.rows.push({ h: last.h, cells: last.cells.map((x) => ({ tx: { paras: T.empty(T.rp(((x.tx && x.tx.paras[0] && x.tx.paras[0].runs[0]) || {}))) }, fill: x.fill, bd: x.bd ? PR.clone(x.bd) : undefined })) });
            e2.h = e2.tbl.rows.reduce((n, x) => n + x.h, 0);
          });
          TE.begin(id, { cell: [nr, 0] });
          return;
        }
        const cell = rows[r].cells[c];
        if (cell && !cell.merged) break;
      }
      const id = el.id;
      TE.end();
      TE.begin(id, { cell: [r, c], selectAll: true });
    },

    // ------------------------------------------------------------ pegar
    onPaste(e) {
      const act = TE.active;
      if (!act) return;
      e.preventDefault();
      const cd = e.clipboardData;
      if (!cd) return;
      const files = Array.from(cd.files || []).filter((f) => /^image\//.test(f.type));
      if (files.length && !cd.getData('text/plain')) { const id = act.id; TE.end(); A().select([id]); PR.cmds.insertFiles(files); return; }
      const html = cd.getData('text/html');
      const text = cd.getData('text/plain');
      if (html && !e.shiftKey && !TE.plainPaste) {
        try {
          const box = document.createElement('div');
          box.innerHTML = html.replace(/<(script|style|meta|link|title)[\s\S]*?(<\/\1>|>)/gi, '').replace(/<!--[\s\S]*?-->/g, '');
          for (const n of box.querySelectorAll('[style]')) {
            const st = n.getAttribute('style') || '';
            if (/font-weight:\s*(bold|[6-9]00)/i.test(st)) n.outerHTML = '<b>' + n.innerHTML + '</b>';
          }
          const paras = T.parseDOM(box).map((p) => ({ runs: p.runs.map((r) => { const o = { t: r.t }; if (r.b) o.b = true; if (r.i) o.i = true; if (r.u) o.u = r.u; return o; }) }));
          if (paras.length && T.plain(paras).trim()) { TE.insertRuns(paras); return; }
        } catch (err) { /* se pega como texto */ }
      }
      if (text) TE.insertText(text.replace(/\r\n?/g, '\n').replace(/\n$/, ''));
    },

    // ------------------------------------------------------------ objetivos para las órdenes de formato
    targets() {
      const a = A();
      if (!a.deck) return [];
      const s = a.slide();
      if (TE.active) {
        const el = O.el(s, TE.active.id);
        if (!el) return [];
        const paras = parasOf(el, TE.active.cell);
        if (!paras) return [];
        const sel = TE.active.sel || { a: T.end(paras), b: T.end(paras) };
        const [x, y] = T.ordered(clampPos(paras, sel.a), clampPos(paras, sel.b));
        return [{ el, cell: TE.active.cell, paras, a: x, b: y, editing: true }];
      }
      const out = [];
      const add = (el) => {
        if (el.type === 'group') { el.els.forEach(add); return; }
        if (el.type === 'table') {
          const cs = a.cellSel && a.cellSel.id === el.id ? a.cellSel : null;
          const r0 = cs ? Math.min(cs.r0, cs.r1) : 0, r1 = cs ? Math.max(cs.r0, cs.r1) : el.tbl.rows.length - 1;
          const c0 = cs ? Math.min(cs.c0, cs.c1) : 0, c1 = cs ? Math.max(cs.c0, cs.c1) : el.tbl.cols.length - 1;
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
            const cell = el.tbl.rows[r] && el.tbl.rows[r].cells[c];
            if (!cell || cell.merged) continue;
            if (!cell.tx) cell.tx = { paras: T.empty() };
            out.push({ el, cell: [r, c], paras: cell.tx.paras, a: { p: 0, o: 0 }, b: T.end(cell.tx.paras), whole: true });
          }
          return;
        }
        if (a.hasText(el) && el.tx) out.push({ el, cell: null, paras: el.tx.paras, a: { p: 0, o: 0 }, b: T.end(el.tx.paras), whole: true });
      };
      a.selEls().forEach(add);
      return out;
    },
    // formato de tramo: al editar sin selección se aplica a la palabra o queda pendiente para lo que escribas
    applyRun(patch, label) {
      const act = TE.active;
      if (act) {
        TE.syncFromDom();
        const paras = TE.paras();
        let s = act.sel ? { a: clampPos(paras, act.sel.a), b: clampPos(paras, act.sel.b) } : { a: T.end(paras), b: T.end(paras) };
        const collapsed = s.a.p === s.b.p && s.a.o === s.b.o;
        if (collapsed) {
          const w = T.wordAt(paras, s.a);
          if (!w) {
            TE.pending = Object.assign({}, TE.pending || T.rp(T.runAt(paras, s.a) || {}), patch);
            for (const k in TE.pending) if (TE.pending[k] == null || TE.pending[k] === false) delete TE.pending[k];
            PR.chrome.selChanged();
            return;
          }
          s = w;
        }
        const keep = act.sel;
        A().tx(label || 'Formato', () => T.applyRun(parasOf(TE.el(), act.cell, true), s.a, s.b, patch));
        act.sel = keep;
        return;
      }
      A().tx(label || 'Formato', () => { for (const tg of TE.targets()) T.applyRun(tg.paras, tg.a, tg.b, typeof patch === 'function' ? patch(tg) : patch); });
    },
    // formato de párrafo (alineación, viñetas, interlineado, nivel…)
    applyPara(patch, label) {
      const act = TE.active;
      if (act) {
        TE.syncFromDom();
        const keep = act.sel;
        const paras = TE.paras();
        const s = act.sel || { a: T.end(paras), b: T.end(paras) };
        A().tx(label || 'Párrafo', () => T.applyPara(parasOf(TE.el(), act.cell, true), s.a.p, s.b.p, patch));
        act.sel = keep;
        return;
      }
      A().tx(label || 'Párrafo', () => { for (const tg of TE.targets()) T.applyPara(tg.paras, 0, tg.paras.length - 1, patch); });
    },
    // cambia el texto de los objetivos (mayúsculas, reemplazar…) con una función (paras, a, b)
    applyText(fn, label) {
      const act = TE.active;
      if (act) { TE.edit(label || 'Texto', (paras, a, b) => { const [x, y] = T.ordered(a, b); fn(paras, x, y); return { a: x, b: y }; }); return; }
      A().tx(label || 'Texto', () => { for (const tg of TE.targets()) fn(tg.paras, tg.a, tg.b); });
    },

    // ------------------------------------------------------------ autoajuste
    autofit(id) {
      const a = A(), s = a.slide();
      const el = O.el(s, id);
      const dom = TE.elDom(id);
      if (!el || !dom) return;
      if (el.type === 'table') { TE.fitTable(el, dom); return; }
      const tx = el.tx;
      if (!tx || el.type !== 'shape') return;
      if (tx.fit === 'shrink') {
        const v = PR.render.measureFit(dom);
        const cur = tx.fs || 1;
        if (Math.abs(v - cur) > 0.001) a.deck.silent(() => { const e2 = O.el(a.slide(), id); if (e2 && e2.tx) { if (v >= 1) delete e2.tx.fs; else e2.tx.fs = v; } });
      } else if (tx.fit === 'resize' && !el.rot) {
        const hh = PR.render.measureHeight(dom, el);
        const minH = 12;
        const nh = Math.max(minH, hh);
        if (Math.abs(nh - el.h) > 0.5) {
          a.deck.silent(() => { const e2 = O.el(a.slide(), id); if (e2) { e2.h = nh; O.fitParents(a.slide(), id); } });
          dom.style.height = nh + 'px';
          const tx2 = dom.querySelector(':scope > .tx');
          if (tx2) { const ins = el.tx.ins || [7.2, 3.6, 7.2, 3.6]; tx2.style.height = Math.max(1, nh - ins[1] - ins[3]) + 'px'; }
        }
      }
    },
    // las filas crecen para que quepa el texto
    fitTable(el, dom) {
      const a = A(), trs = dom.querySelectorAll('tr');
      const hs = [];
      let changed = false;
      el.tbl.rows.forEach((row, r) => {
        const tr = trs[r];
        const need = tr ? Math.ceil(tr.offsetHeight) : row.h;
        hs.push(need > row.h + 0.5 ? need : row.h);
        if (need > row.h + 0.5) changed = true;
      });
      const total = hs.reduce((n, x) => n + x, 0);
      if (!changed && Math.abs(total - el.h) < 0.5) return;
      a.deck.silent(() => {
        const e2 = O.el(a.slide(), el.id);
        if (!e2) return;
        e2.tbl.rows.forEach((row, r) => { row.h = hs[r]; });
        e2.h = total;
        O.fitParents(a.slide(), el.id);
      });
      dom.style.height = total + 'px';
    },
    autofitAll() {
      const a = A(), s = a.slide();
      if (!s) return;
      for (const el of O.allEls(s.els)) {
        if ((el.type === 'shape' && el.tx && (el.tx.fit === 'shrink' || el.tx.fit === 'resize')) || el.type === 'table') TE.autofit(el.id);
      }
    },
  });
})();

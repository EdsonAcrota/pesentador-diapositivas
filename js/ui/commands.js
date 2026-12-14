/* Órdenes de la aplicación (las que usan la cinta, los atajos, los menús y la paleta de comandos).
   Este archivo tiene las órdenes generales: archivo, portapapeles, deshacer, diapositivas y secciones,
   selección, organizar, formato del texto y de las formas, vista, revisión, presentación y los menús
   contextuales. Las de insertar, diseño, transiciones y animaciones están en commands-insert.js y
   commands-design.js; las de IA, en assist.js. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, O = PR.ops, T = PR.text, TH = PR.themes;
  const A = () => PR.app, TE = () => PR.textedit;
  const C = (PR.cmds = PR.cmds || {});
  const D = () => PR.dialogs;
  const state = () => PR.chrome.computeState();
  const slide = () => A().slide();
  const els = () => A().selEls();
  const needSel = (msg) => { if (!A().sel.length) { ui.toast(msg || 'Selecciona primero un objeto.'); return false; } return true; };
  const deep = (list, fn) => { for (const el of list) { if (el.type === 'group') deep(el.els, fn); else fn(el); } };
  const later = (fn) => setTimeout(fn, 0);

  // formato de texto: al editar, en la selección; si no, en todo el texto de los objetos seleccionados
  function fmt(patch, label) {
    if (!TE().active && !TE().targets().length) { ui.toast('Selecciona texto o un objeto con texto.'); return; }
    TE().applyRun(patch, label);
  }
  function para(patch, label) {
    if (!TE().active && !TE().targets().length) { ui.toast('Selecciona texto o un objeto con texto.'); return; }
    TE().applyPara(patch, label);
  }
  // elementos con texto a los que afectan las opciones del cuadro (alineación vertical, columnas…)
  function textEls() {
    const a = A();
    if (TE().active) { const el = TE().el(); return el ? [el] : []; }
    const out = [];
    deep(a.selEls(), (el) => { if (el.tx && el.type === 'shape') out.push(el); });
    return out;
  }
  function eachTextEl(label, fn) {
    const ids = textEls().map((e) => e.id);
    if (!ids.length) { ui.toast('Selecciona un cuadro de texto o una forma.'); return; }
    A().tx(label, () => { const s = slide(); for (const id of ids) { const el = O.el(s, id); if (el) fn(el); } });
  }
  // aplica a las formas seleccionadas (entrando en los grupos)
  function eachShape(label, fn, opts) {
    const a = A();
    let ids = a.sel.slice();
    if (!ids.length && TE().active) ids = [TE().active.id];
    if (!ids.length) { ui.toast('Selecciona primero una forma.'); return; }
    a.tx(label, () => { const s = slide(); deep(ids.map((id) => O.el(s, id)).filter(Boolean), (el) => fn(el, s)); }, opts);
  }

  Object.assign(C, {
    // ------------------------------------------------------------ archivo
    new: () => PR.files.newDoc(),
    newDeckWindow: () => window.open(location.href.split('#')[0] + '#nueva', '_blank'),
    open: () => PR.files.open(),
    save: () => PR.files.save(),
    saveAs: (fmt2) => PR.files.saveAs(fmt2),
    versions: () => PR.files.versionsDialog(),
    templates: () => D().templates(),
    exportPdf: () => PR.exporter.pdf(),
    exportImage: (o) => PR.exporter.images(o || { all: false, type: 'png' }),
    exportVideo: () => PR.exporter.videoDialog(),
    exportHtml: () => PR.exporter.html(),
    exportOutline: (k) => PR.exporter.outline(k || 'md'),
    print: () => D().print(),
    properties: () => D().properties(),
    inspect: () => D().inspect(),
    options: () => D().options(),
    shortcuts: () => D().shortcuts(),
    about: () => D().about(),
    help: () => D().help(),
    whatsNew: () => D().whatsNew(),

    // ------------------------------------------------------------ deshacer
    undo() { if (TE().active) TE().syncFromDom(); if (!A().deck.canUndo()) { ui.toast('No hay nada que deshacer.'); return; } A().deck.undo(); },
    redo() { if (TE().active) TE().syncFromDom(); if (!A().deck.canRedo()) return; A().deck.redo(); },

    // ------------------------------------------------------------ portapapeles
    copy() { if (!document.execCommand('copy')) { const d = A().clipData(A().focusArea === 'thumbs' ? 'slides' : 'els'); if (d) A().clip = d; } ui.toast('Copiado.', 1200); },
    cut() { if (!document.execCommand('cut')) { const k = A().focusArea === 'thumbs' ? 'slides' : 'els'; const d = A().clipData(k); if (d) { A().clip = d; C[k === 'slides' ? 'delSlide' : 'delete'](); } } },
    async paste() {
      const a = A(), kind = a.focusArea === 'thumbs' || a.view === 'sorter' ? 'slides' : 'els';
      if (TE().active) {
        try { const t = await navigator.clipboard.readText(); if (t) TE().insertText(t); } catch (e) { ui.toast('Usa Ctrl+V para pegar aquí.'); }
        return;
      }
      if (a.clip) { a.pasteData(a.clip, kind); return; }
      try {
        const items = await navigator.clipboard.read();
        for (const it of items) {
          const img = it.types.find((t) => /^image\//.test(t));
          if (img) { const b = await it.getType(img); C.insertFiles([new File([b], 'imagen.' + (PR.EXT[img] || 'png'), { type: img })]); return; }
          if (it.types.includes('text/plain')) { const t = await (await it.getType('text/plain')).text(); if (t) { a.pasteText(t); return; } }
        }
      } catch (e) { ui.toast('Usa Ctrl+V para pegar (el navegador no deja leer el portapapeles desde un botón).'); }
    },
    async pasteSpecial(kind) {
      if (!kind) {
        ui.menu([
          { label: 'Pegar', icon: 'paste', action: () => C.paste() },
          { label: 'Pegar solo el texto', icon: 'pastePlain', action: () => C.pasteSpecial('text') },
          { label: 'Pegar como imagen', icon: 'image', action: () => C.pasteSpecial('image') },
        ], PR.chrome.els.ribbon);
        return;
      }
      if (kind === 'text') {
        let t = '';
        try { t = await navigator.clipboard.readText(); } catch (e) { /* sin permiso */ }
        if (!t && A().clip && A().clip.els) t = A().clip.els.map((el) => (el.tx ? T.plain(el.tx.paras) : '')).filter(Boolean).join('\n');
        if (!t) { ui.toast('No hay texto en el portapapeles.'); return; }
        if (TE().active) TE().insertText(t); else A().pasteText(t);
        return;
      }
      if (kind === 'image') {
        const clip = A().clip;
        if (clip && clip.els) {
          const url = await PR.exporter.elsToPNG(clip.els, clip.media);
          if (url) { C.insertPictureData(url, null, 'Imagen pegada'); return; }
        }
        try {
          const items = await navigator.clipboard.read();
          for (const it of items) { const img = it.types.find((t) => /^image\//.test(t)); if (img) { const b = await it.getType(img); C.insertFiles([new File([b], 'imagen.png', { type: img })]); return; } }
        } catch (e) { /* */ }
        ui.toast('No hay nada que pegar como imagen.');
      }
    },
    dup() {
      const a = A();
      if (a.focusArea === 'thumbs' || a.view === 'sorter') { C.dupSlide(); return; }
      if (!a.sel.length) { C.dupSlide(); return; }
      let ids = [];
      a.tx('Duplicar', () => { ids = O.dupEls(slide(), a.sel, 12, 12); ids.forEach((id) => O.fitParents(slide(), id)); });
      a.select(ids);
    },
    // copiar formato (brocha)
    formatPainter() {
      const a = A();
      if (a.painter) { a.painter = null; PR.editor.cursor(); PR.ribbon.update(); return; }
      const f = C.grabFormat();
      if (!f) { ui.toast('Selecciona el objeto o el texto con el formato que quieres copiar.'); return; }
      a.painter = f;
      PR.editor.cursor();
      PR.ribbon.update();
      ui.toast('Haz clic en el objeto al que quieres dar el formato (Esc para cancelar).', 2500);
    },
    grabFormat() {
      const a = A();
      const tg = TE().targets()[0];
      const el = a.one() || (TE().active ? TE().el() : null);
      if (!el && !tg) return null;
      const f = {};
      if (tg) { const pos = tg.editing ? tg.a : { p: 0, o: 0 }; f.run = T.rp(T.runAt(tg.paras, pos) || {}); delete f.run.link; delete f.run.fld; f.para = T.pp(tg.paras[pos.p] || {}); delete f.para.lvl; }
      if (el) { f.shape = { fill: el.fill ? PR.clone(el.fill) : el.fill, line: el.line ? PR.clone(el.line) : el.line, fx: el.fx ? PR.clone(el.fx) : null, type: el.type }; if (el.tx) f.tx = { c: el.tx.c, f: el.tx.f, va: el.tx.va }; }
      return f;
    },
    applyFormat(f, ids) {
      const a = A();
      if (!f) return;
      if (TE().active && f.run) { TE().applyRun(Object.assign({ b: null, i: null, u: null, s: null, sz: null, f: null, c: null, hl: null, ol: null, gf: null, fx: null, sp: null, cap: null }, f.run), 'Copiar formato'); return; }
      a.tx('Copiar formato', () => {
        const s = slide();
        deep(ids.map((id) => O.el(s, id)).filter(Boolean), (el) => {
          if (f.shape && (el.type === 'shape' || el.type === 'line') && (el.type === f.shape.type || (el.type === 'shape' && f.shape.type === 'shape'))) {
            if (f.shape.fill !== undefined && el.type === 'shape') el.fill = PR.clone(f.shape.fill);
            if (f.shape.line !== undefined) el.line = PR.clone(f.shape.line);
            if (f.shape.fx) el.fx = PR.clone(f.shape.fx); else delete el.fx;
          }
          const tps = el.type === 'table' ? el.tbl.rows.flatMap((r) => r.cells.filter((c) => c.tx).map((c) => c.tx.paras)) : el.tx ? [el.tx.paras] : [];
          for (const ps of tps) {
            if (f.run) T.applyRun(ps, { p: 0, o: 0 }, T.end(ps), Object.assign({ b: null, i: null, u: null, s: null, sz: null, f: null, c: null, hl: null, ol: null, gf: null, fx: null }, f.run));
            if (f.para) T.applyPara(ps, 0, ps.length - 1, f.para);
          }
          if (f.tx && el.tx) { for (const k of ['c', 'f']) { if (f.tx[k]) el.tx[k] = f.tx[k]; else delete el.tx[k]; } }
        });
      });
    },
    applyPainter(id) {
      const a = A(), f = a.painter;
      if (!f) return;
      a.select([id]);
      C.applyFormat(f, [id]);
      if (!f.sticky) { a.painter = null; PR.editor.cursor(); PR.ribbon.update(); }
    },
    copyFormat() { const f = C.grabFormat(); if (f) { A().fmtClip = f; ui.toast('Formato copiado.', 1200); } },
    pasteFormat() { const f = A().fmtClip; if (!f) { ui.toast('Primero copia un formato (Ctrl+Mayús+C).'); return; } C.applyFormat(f, A().sel); },

    // ------------------------------------------------------------ diapositivas
    newSlide(layoutId) {
      const a = A();
      if (a.view === 'master') a.setView('normal');
      if (TE().active) TE().end();
      const d = a.deck.data, cur = d.slides[a.cur];
      let L = typeof layoutId === 'string' ? layoutId : null;
      if (!L) L = !cur || cur.layout === 'title' ? 'content' : cur.layout;
      let at = a.cur + 1;
      a.tx('Nueva diapositiva', () => { const s = O.addSlide(d, L, at); if (cur && cur.bg && !(TH.layout(L).kind === 'title')) s.bg = PR.clone(cur.bg); });
      a.setSlide(at);
      if (a.view === 'outline') return;
      PR.editor.focus();
    },
    dupSlide() {
      const a = A(), d = a.deck.data;
      const ids = d.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
      if (!ids.length) ids.push(d.slides[a.cur].id);
      let out = [];
      a.tx('Duplicar diapositiva', () => { out = O.dupSlides(d, ids); });
      a.slideSel = new Set(out);
      a.setSlide(a.deck.indexOf(out[0]), { keepSlideSel: true });
    },
    delSlide() {
      const a = A(), d = a.deck.data;
      const ids = d.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
      if (!ids.length) ids.push(d.slides[a.cur].id);
      const first = Math.min(...ids.map((id) => a.deck.indexOf(id)));
      a.tx(ids.length > 1 ? 'Eliminar diapositivas' : 'Eliminar diapositiva', () => O.delSlides(d, ids));
      a.setSlide(Math.min(first, a.deck.slides.length - 1));
    },
    hideSlide() {
      const a = A(), d = a.deck.data;
      const ids = d.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
      const cur = d.slides[a.cur];
      const on = !cur.hidden;
      a.tx(on ? 'Ocultar diapositiva' : 'Mostrar diapositiva', () => { for (const s of a.deck.data.slides) if (ids.includes(s.id) || s.id === cur.id) s.hidden = on; });
    },
    moveSlides(dir) {
      const a = A(), d = a.deck.data;
      const ids = d.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
      if (!ids.length) return;
      const idx = ids.map((id) => a.deck.indexOf(id));
      const curId = d.slides[a.cur].id;
      if (dir < 0) { const i = Math.min(...idx); if (i <= 0) return; a.tx('Mover diapositivas', () => O.moveSlides(a.deck.data, ids, a.deck.data.slides[i - 1].id)); }
      else { const i = Math.max(...idx); if (i >= d.slides.length - 1) return; a.tx('Mover diapositivas', () => O.moveSlides(a.deck.data, ids, a.deck.data.slides[i + 2] ? a.deck.data.slides[i + 2].id : null)); }
      a.setSlide(a.deck.indexOf(curId), { keepSlideSel: true });
    },
    layout(id) {
      const a = A(), d = a.deck.data;
      const ids = d.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
      if (!ids.includes(d.slides[a.cur].id)) ids.push(d.slides[a.cur].id);
      if (TE().active) TE().end();
      a.tx('Diseño de diapositiva', () => { for (const sid of ids) { const s = a.deck.slideById(sid); if (s) O.setLayout(a.deck.data, s, id); } });
    },
    resetSlide() {
      const a = A(), d = a.deck.data;
      if (TE().active) TE().end();
      const ids = d.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
      a.tx('Restablecer diapositiva', () => { for (const sid of ids.length ? ids : [d.slides[a.cur].id]) { const s = a.deck.slideById(sid); if (s) O.resetSlide(a.deck.data, s); } });
    },
    async addSection() {
      const a = A();
      const name = await ui.prompt('Nombre de la sección', 'Sección sin título', { title: 'Agregar sección' });
      if (name == null) return;
      a.tx('Agregar sección', () => O.addSection(a.deck.data, a.cur, name.trim() || 'Sección sin título'));
    },
    async renameSection(id) {
      const a = A(), d = a.deck.data;
      const sec = typeof id === 'string' ? d.sections.find((x) => x.id === id) : O.sectionOf(d, a.cur);
      if (!sec) { ui.toast('Esta diapositiva no está en ninguna sección.'); return; }
      const name = await ui.prompt('Nombre de la sección', sec.name, { title: 'Cambiar nombre de sección' });
      if (name == null || !name.trim()) return;
      a.tx('Cambiar nombre de sección', () => { const s2 = a.deck.data.sections.find((x) => x.id === sec.id); if (s2) s2.name = name.trim(); });
    },
    removeSection(arg) {
      const a = A(), d = a.deck.data;
      let id = typeof arg === 'string' ? arg : arg && arg.id;
      if (!id) { const sec = O.sectionOf(d, a.cur); id = sec && sec.id; }
      if (!id) return;
      a.tx('Quitar sección', () => O.removeSection(a.deck.data, id, !!(arg && arg.withSlides)));
      a.setSlide(Math.min(a.cur, a.deck.slides.length - 1));
    },
    removeAllSections() { A().tx('Quitar todas las secciones', () => { A().deck.data.sections = []; }); },
    async goToSlide() {
      const a = A();
      const v = await ui.prompt('Número de diapositiva (1–' + a.deck.slides.length + ')', String(a.cur + 1), { title: 'Ir a la diapositiva' });
      const n = parseInt(v, 10);
      if (n >= 1 && n <= a.deck.slides.length) a.setSlide(n - 1);
    },
    slidesFromOutline: () => D().outlineImport(),
    reuseSlides: () => D().reuseSlides(),

    // ------------------------------------------------------------ selección
    selectAll() {
      const a = A();
      if (TE().active) { const act = TE().active; act.sel = { a: { p: 0, o: 0 }, b: T.end(TE().paras()) }; TE().focus(); PR.chrome.selChanged(); return; }
      if (a.focusArea === 'thumbs' || a.view === 'sorter') { a.slideSel = new Set(a.deck.slides.map((s) => s.id)); PR.thumbs.mark(); return; }
      const s = slide();
      const list = a.scope ? (O.el(s, a.scope) || { els: [] }).els : s.els;
      a.select(list.filter((e) => !e.hidden).map((e) => e.id), { scope: a.scope });
    },
    cycleSel(dir) {
      const a = A(), s = slide();
      const list = (a.scope ? (O.el(s, a.scope) || { els: [] }).els : s.els).filter((e) => !e.hidden);
      if (!list.length) return;
      const i = a.sel.length ? list.findIndex((e) => e.id === a.sel[a.sel.length - 1]) : -1;
      const j = ((i < 0 ? (dir > 0 ? -1 : 0) : i) + dir + list.length) % list.length;
      a.select([list[j].id], { scope: a.scope });
    },
    selectPane: () => PR.panels.toggle('sel'),
    editText() { const el = A().one(); if (el && A().hasText(el)) TE().begin(el.id, { selectAll: false }); },
    delete() {
      const a = A();
      if (TE().active) return;
      // celdas seleccionadas: se borra su contenido
      if (a.cellSel && a.sel.length === 1 && a.sel[0] === a.cellSel.id) {
        const cs = a.cellSel;
        const multi = cs.r0 !== cs.r1 || cs.c0 !== cs.c1;
        if (multi) { a.tx('Borrar celdas', () => { for (const tg of TE().targets()) tg.paras.splice(0, tg.paras.length, ...T.empty(T.rp(tg.paras[0].runs[0] || {}))); }); return; }
      }
      if (!a.sel.length) return;
      const s = slide();
      const sel = a.sel.map((id) => O.el(s, id)).filter(Boolean);
      // un marcador con contenido primero se vacía (como en PowerPoint)
      const phFull = sel.filter((el) => el.ph && el.tx && !T.isEmpty(el.tx.paras));
      if (phFull.length === sel.length) {
        a.tx('Eliminar texto', () => { for (const el of phFull) { const e2 = O.el(slide(), el.id); e2.tx.paras = T.empty(T.rp(e2.tx.paras[0].runs[0] || {}), T.pp(e2.tx.paras[0])); } });
        return;
      }
      const ids = a.sel.slice();
      a.tx('Eliminar', () => { const s2 = slide(); const parents = new Set(ids.flatMap((id) => O.parents(s2, id).map((g) => g.id))); O.delEls(s2, ids); for (const gid of parents) { const g = O.el(s2, gid); if (g && g.els.length) O.fitGroup(g); } });
      a.select([], { scope: a.scope && O.el(slide(), a.scope) ? a.scope : null });
    },
    nudge(o) {
      const a = A();
      if (!a.sel.length) return;
      const ids = a.sel.slice();
      a.tx('Mover', () => { const s = slide(); for (const id of ids) { const b = O.absBox(s, id); if (b) { O.setAbs(s, id, Object.assign({}, b, { x: b.x + o.dx, y: b.y + o.dy })); O.fitParents(s, id); } } }, { merge: 'nudge:' + ids.join() });
    },

    // ------------------------------------------------------------ organizar
    zorder(how) { if (!needSel()) return; const ids = A().sel.slice(); A().tx('Organizar', () => O.zorder(slide(), ids, how)); },
    alignObj(how) {
      const a = A();
      if (!needSel()) return;
      const ids = a.sel.slice();
      const toSlide = !!a.alignToSlide || ids.length < 2;
      a.tx('Alinear', () => {
        const s = slide();
        const list = ids.map((id) => O.el(s, id)).filter(Boolean);
        if (a.scope && toSlide) {
          // dentro de un grupo, se alinea con la diapositiva convirtiendo a coordenadas absolutas
          for (const id of ids) {
            const b = O.absBox(s, id), bb = O.bbox(b), W = a.deck.size.w, H = a.deck.size.h;
            let dx = 0, dy = 0;
            if (how === 'l') dx = -bb.x; else if (how === 'c') dx = W / 2 - (bb.x + bb.w / 2); else if (how === 'r') dx = W - (bb.x + bb.w);
            else if (how === 't') dy = -bb.y; else if (how === 'm') dy = H / 2 - (bb.y + bb.h / 2); else if (how === 'b') dy = H - (bb.y + bb.h);
            O.setAbs(s, id, Object.assign({}, b, { x: b.x + dx, y: b.y + dy }));
            O.fitParents(s, id);
          }
          return;
        }
        O.align(s, list, how, toSlide, a.deck.size);
        for (const id of ids) O.fitParents(s, id);
      });
    },
    distribute(axis) {
      const a = A();
      if (!needSel()) return;
      const ids = a.sel.slice();
      const toSlide = !!a.alignToSlide || ids.length < 3;
      a.tx('Distribuir', () => { const s = slide(); O.distribute(ids.map((id) => O.el(s, id)).filter(Boolean), axis, toSlide, a.deck.size); for (const id of ids) O.fitParents(s, id); });
    },
    group() {
      const a = A();
      if (a.sel.length < 2) { ui.toast('Selecciona al menos dos objetos para agruparlos.'); return; }
      let gid = null;
      const ids = a.sel.slice();
      a.tx('Agrupar', () => { gid = O.group(slide(), ids); });
      if (gid) a.select([gid]);
    },
    ungroup() {
      const a = A(), g = a.one();
      if (!g || g.type !== 'group') { ui.toast('Selecciona un grupo.'); return; }
      let ids = [];
      a.tx('Desagrupar', () => { ids = O.ungroup(slide(), g.id); });
      a.lastGroup = ids.slice();
      a.select(ids);
    },
    regroup() {
      const a = A();
      const ids = (a.lastGroup || []).filter((id) => O.el(slide(), id));
      if (ids.length < 2) return;
      let gid = null;
      a.tx('Reagrupar', () => { gid = O.group(slide(), ids); });
      if (gid) a.select([gid]);
    },
    rotate(deg) {
      if (!needSel()) return;
      const ids = A().sel.slice();
      A().tx('Girar', () => { const s = slide(); for (const id of ids) { const b = O.absBox(s, id); O.setAbs(s, id, Object.assign({}, b, { rot: (((b.rot || 0) + deg) % 360 + 360) % 360 })); O.fitParents(s, id); } }, { merge: 'rot:' + ids.join() });
    },
    flip(axis) {
      if (!needSel()) return;
      const ids = A().sel.slice();
      const flipEl = (el) => {
        if (el.type === 'group') {
          for (const c of el.els) { if (axis === 'h') c.x = PR.round(el.w - c.x - c.w, 2); else c.y = PR.round(el.h - c.y - c.h, 2); if (c.rot) c.rot = (360 - c.rot) % 360; flipEl(c); }
          return;
        }
        const k = axis === 'h' ? 'flipH' : 'flipV';
        if (el[k]) delete el[k]; else el[k] = true;
      };
      A().tx(axis === 'h' ? 'Voltear horizontalmente' : 'Voltear verticalmente', () => { const s = slide(); for (const id of ids) { const el = O.el(s, id); if (el) { flipEl(el); if (el.rot) el.rot = (360 - el.rot) % 360; } } });
    },
    setSize(o) {
      const a = A();
      if (!needSel()) return;
      const n = PR.num(String(o.v).replace(/[a-zñ"]+\s*$/i, ''));
      if (n == null || n <= 0) return;
      const v = PR.fromUnit(n);
      const ids = a.sel.slice();
      a.tx('Tamaño', () => {
        const s = slide();
        for (const id of ids) {
          const el = O.el(s, id), b = O.absBox(s, id);
          if (!el || !b) continue;
          let w = b.w, hh = b.h;
          const ar = b.w / (b.h || 1);
          if (o.k === 'w') { w = v; if (el.lockAR) hh = v / ar; } else { hh = v; if (el.lockAR) w = v * ar; }
          if (el.type === 'group') O.scaleGroupTo(el, w, hh);
          if (el.type === 'table') { const kx = w / el.w, ky = hh / el.h; el.tbl.cols = el.tbl.cols.map((c) => PR.round(c * kx, 2)); el.tbl.rows.forEach((r) => { r.h = PR.round(r.h * ky, 2); }); }
          O.setAbs(s, id, { x: b.x + (b.w - w) / 2 * 0, y: b.y, w, h: hh, rot: b.rot });
          O.fitParents(s, id);
        }
      });
    },

    // ------------------------------------------------------------ fuente
    bold() { fmt({ b: state().b ? null : true }, 'Negrita'); },
    italic() { fmt({ i: state().i ? null : true }, 'Cursiva'); },
    underline() { fmt({ u: state().u ? null : true }, 'Subrayado'); },
    strike() { fmt({ s: state().s ? null : true }, 'Tachado'); },
    sup() { fmt({ bl: state().sup ? null : 30 }, 'Superíndice'); },
    sub() { fmt({ bl: state().sub ? null : -25 }, 'Subíndice'); },
    font(f) { fmt({ f }, 'Fuente'); },
    fontSize(sz) { const v = PR.num(String(sz)); if (v && v > 0) fmt({ sz: PR.clamp(v, 1, 4000) }, 'Tamaño de fuente'); },
    fontStep(dir) {
      const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96];
      const step = (v) => {
        if (dir > 0) { const n = SIZES.find((x) => x > v + 0.01); return n || Math.round(v * 1.1); }
        const p = SIZES.slice().reverse().find((x) => x < v - 0.01);
        return p || Math.max(1, Math.round(v / 1.1));
      };
      if (TE().active) { const st = state(); fmt({ sz: step(st.sz || 18) }, 'Tamaño de fuente'); return; }
      const tgs = TE().targets();
      if (!tgs.length) { ui.toast('Selecciona texto o un objeto con texto.'); return; }
      A().tx('Tamaño de fuente', () => {
        for (const tg of TE().targets()) {
          tg.paras.forEach((p) => {
            const base = TH.styleFor(A().deck.theme, tg.el, p.lvl || 0);
            for (const r of p.runs) r.sz = step(r.sz || base.sz);
          });
          if (tg.el.tx && tg.el.tx.fs) delete tg.el.tx.fs;
        }
      }, { merge: 'fontStep' });
    },
    fontColor(c) { fmt({ c: c || null, gf: null }, 'Color de fuente'); },
    highlight(c) { fmt({ hl: c || null }, 'Resaltado'); },
    textOutline(c) { fmt({ ol: c ? { c, w: 0.75 } : null }, 'Contorno del texto'); },
    textShadow() { fmt({ fx: state().fx === 'shadow' ? null : 'shadow' }, 'Sombra del texto'); },
    charSpacing(v) { fmt({ sp: v || null }, 'Espaciado entre caracteres'); },
    clearFormat() { fmt({ b: null, i: null, u: null, s: null, sz: null, f: null, c: null, hl: null, bl: null, cap: null, sp: null, ol: null, gf: null, fx: null }, 'Borrar formato'); },
    case(mode) {
      if (!TE().active && !TE().targets().length) { ui.toast('Selecciona texto.'); return; }
      TE().applyText((paras, a, b) => T.changeCase(paras, a, b, mode), 'Mayúsculas y minúsculas');
    },
    cycleCase() { const order = ['lower', 'upper', 'title']; A()._case = order[(order.indexOf(A()._case) + 1) % 3]; C.case(A()._case); },
    textEffect(o) {
      const map = { shadow: 'shadow', refl: 'reflect', glow: 'glow' };
      if (o.k === 'fx') fmt({ fx: o.v }, 'Efecto de texto');
      else fmt({ fx: o.v ? map[o.k] : null }, 'Efecto de texto');
    },
    wordArtStyle(i) {
      const w = TH.WORDART[i];
      if (!w) return;
      fmt(Object.assign({ c: null, ol: null, gf: null, fx: null }, w.r), 'Estilo de WordArt');
    },

    // ------------------------------------------------------------ párrafo
    align(v) { para({ al: v }, 'Alinear'); },
    indent(dir) { para({ lvl: (l) => PR.clamp((l || 0) + dir, 0, 8) || null }, dir > 0 ? 'Aumentar nivel' : 'Disminuir nivel'); },
    bullets(ch) {
      const st = state();
      if (ch === null || (ch === '•' && st.bullet && st.bu && st.bu.ch === '•')) para({ bu: { t: 'none' } }, 'Viñetas');
      else para({ bu: { t: 'char', ch: ch || '•' } }, 'Viñetas');
    },
    numbering(s) {
      const st = state();
      if (s === null || (s === 'arabicPeriod' && st.num && st.bu && st.bu.s === 'arabicPeriod')) para({ bu: { t: 'none' } }, 'Numeración');
      else para({ bu: { t: 'num', s: s || 'arabicPeriod' } }, 'Numeración');
    },
    async numberStart() {
      const st = state();
      const v = await ui.prompt('Empezar en', String((st.bu && st.bu.start) || 1), { title: 'Numeración' });
      const n = parseInt(v, 10);
      if (!(n >= 0)) return;
      para({ bu: (b) => Object.assign({ t: 'num', s: 'arabicPeriod' }, b && b.t === 'num' ? b : {}, { start: n }) }, 'Numeración');
    },
    lineSpacing(v) { para({ lh: v }, 'Interlineado'); },
    valign(v) {
      const a = A();
      if (a.one() && a.one().type === 'table' && !TE().active) {
        a.tx('Alinear', () => { for (const tg of TE().targets()) { const cell = tg.el.tbl.rows[tg.cell[0]].cells[tg.cell[1]]; cell.tx = cell.tx || { paras: T.empty() }; cell.tx.va = v; } });
        return;
      }
      if (TE().active && TE().active.cell) { const act = TE().active; a.tx('Alinear', () => { const cell = TE().el().tbl.rows[act.cell[0]].cells[act.cell[1]]; cell.tx.va = v; }); return; }
      eachTextEl('Alinear texto', (el) => { el.tx.va = v; });
    },
    columns(n) { eachTextEl('Columnas', (el) => { if (n > 1) el.tx.cols = n; else delete el.tx.cols; }); },
    textDir(v) { eachTextEl('Dirección del texto', (el) => { if (v) el.tx.vert = v; else delete el.tx.vert; }); },
    textFit(v) { eachTextEl('Autoajuste', (el) => { el.tx.fit = v; if (v !== 'shrink') delete el.tx.fs; }); },
    fontDialog: () => D().font(),
    paraDialog: () => D().paragraph(),

    // ------------------------------------------------------------ formas
    shapeFill(c) {
      const a = A();
      if (a.one() && a.one().type === 'table') { C.cellFill(c); return; }
      eachShape('Relleno', (el) => { if (el.type === 'line' || el.type === 'ink') return; if (el.type === 'icon') { el.fill = c ? { t: 'solid', c } : { t: 'none' }; return; } el.fill = c ? { t: 'solid', c } : { t: 'none' }; });
    },
    shapeLine(c) {
      eachShape('Contorno', (el) => {
        if (el.type === 'ink') { for (const st of el.strokes || []) if (c) st.c = c; return; }
        if (el.type === 'table') return;
        el.line = c ? Object.assign({ w: el.type === 'line' ? 1.5 : 1 }, el.line || {}, { c }) : null;
      });
    },
    lineWeight(w) { eachShape('Grosor', (el) => { if (el.type === 'ink') { for (const st of el.strokes || []) st.w = w; return; } el.line = Object.assign({ c: el.type === 'line' ? 'acc1' : 'tx1' }, el.line || {}, { w }); }); },
    lineDash(k) { eachShape('Guiones', (el) => { el.line = Object.assign({ c: 'tx1', w: 1 }, el.line || {}); if (k === 'solid') delete el.line.dash; else el.line.dash = k; }); },
    arrows(o) {
      eachShape('Flechas', (el) => {
        if (el.type !== 'line') return;
        el.line = Object.assign({ c: 'acc1', w: 1.5 }, el.line || {});
        if (o.head === 'none') delete el.line.head; else el.line.head = { t: o.head };
        if (o.tail === 'none') delete el.line.tail; else el.line.tail = { t: o.tail };
      });
    },
    shapeEffect(o) {
      eachShape('Efectos de forma', (el) => {
        const fx = Object.assign({}, el.fx || {});
        if (o.v == null) delete fx[o.k]; else fx[o.k] = PR.clone(o.v);
        if (Object.keys(fx).length) el.fx = fx; else delete el.fx;
      });
    },
    quickStyle(id) {
      const st = TH.quickStyles().find((x) => x.id === id);
      if (!st) return;
      eachShape('Estilo rápido', (el) => {
        if (el.type === 'line') { el.line = Object.assign({}, el.line || {}, { c: st.line ? st.line.c : st.fill.c || 'acc1' }); return; }
        if (el.type !== 'shape') return;
        el.fill = PR.clone(st.fill);
        el.line = st.line ? PR.clone(st.line) : null;
        if (st.fx) el.fx = PR.clone(st.fx); else delete el.fx;
        if (el.tx) el.tx.c = st.tc;
      });
    },
    changeShape(id) { eachShape('Cambiar forma', (el) => { if (el.type === 'shape' && !el.txb) { el.shape = id; delete el.adj; } else if (el.type === 'image') { el.shape = id; delete el.adj; } }); },
    formatPane: (sec) => PR.panels.open('format', { section: sec }),
    async altText() {
      const el = A().one();
      if (!el) { ui.toast('Selecciona un objeto.'); return; }
      D().altText(el);
    },
    async mergeShapes(how) {
      const a = A();
      const list = a.selEls().filter((e) => e.type === 'shape');
      if (list.length < 2) { ui.toast('Selecciona al menos dos formas.'); return; }
      let res = null;
      try { res = await PR.geom.merge(slide(), list, how); } catch (e) { console.error(e); }
      const pieces = res ? res.pieces || [res] : [];
      if (!pieces.length) { ui.toast(how === 'intersect' ? 'Las formas no se superponen.' : 'No se pudieron combinar las formas.'); return; }
      const ids = [];
      const NAMES = { union: 'Unir formas', combine: 'Combinar formas', fragment: 'Fragmentar formas', intersect: 'Intersecar formas', subtract: 'Restar formas' };
      a.tx(NAMES[how] || 'Combinar formas', () => {
        const s = slide();
        const first = O.el(s, list[0].id);
        const gone = new Set(list.map((e) => e.id));
        let idx = 0;
        for (const e of s.els) { if (gone.has(e.id)) break; idx++; }
        const made = pieces.map((r) => {
          const el = O.newEl('shape', { shape: 'custom', paths: r.paths, closed: true, x: r.x, y: r.y, w: r.w, h: r.h, fill: PR.clone(first.fill || { t: 'solid', c: 'acc1' }), line: first.line ? PR.clone(first.line) : null }, s);
          if (first.fx) el.fx = PR.clone(first.fx);
          el.name = O.nextName(s, 'Forma libre');
          return el;
        });
        O.delEls(s, list.map((e) => e.id));
        s.els.splice(Math.max(0, Math.min(idx, s.els.length)), 0, ...made);
        made.forEach((e) => ids.push(e.id));
      });
      a.select(ids);
    },

    // ------------------------------------------------------------ vista
    togglePref(k) {
      const a = A();
      a.pref(k, !a.prefs[k]);
      if (k === 'thumbs') { PR.chrome.applyLayout(); PR.thumbs.render(); }
      if (k === 'gray') PR.chrome.applyPrefs();
      if (k === 'spell') PR.editor.render();
      PR.editor.layout();
      PR.editor.drawOverlay();
      PR.ribbon.update();
    },
    toggleNotes() { C.togglePref('notes'); PR.chrome.applyLayout(); PR.editor.layout(); },
    toggleRibbon() { const a = A(); a.pref('ribbonHidden', !a.prefs.ribbonHidden); PR.chrome.applyPrefs(); if (!a.prefs.ribbonHidden) PR.ribbon.show(PR.ribbon.current); setTimeout(() => { PR.editor.layout(); PR.editor.drawOverlay(); }, 0); },
    darkMode() { const a = A(); a.pref('dark', !a.prefs.dark); PR.chrome.applyPrefs(); PR.ribbon.update(); },
    fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => ui.toast('El navegador no permite la pantalla completa.')); },
    zoom(z) { A().setZoom(z); },
    zoomFit() { A().setZoom('fit'); },
    zoomDialog: () => D().zoom(),
    palette: () => PR.chrome.palette(),
    find: () => PR.chrome.find(false),
    replace: () => PR.chrome.find(true),
    tool(t) {
      const a = A();
      if (TE().active) TE().end();
      if (PR.editor.crop) PR.editor.endCrop();
      const same = t && a.tool && JSON.stringify(t) === JSON.stringify(a.tool);
      a.tool = !t || same ? null : PR.clone(t);
      if (a.tool && a.tool.kind === 'pen') { a.lastPen = a.tool.c; }
      PR.editor.ff = null;
      PR.editor.cursor();
      PR.editor.drawOverlay();
      PR.ribbon.update();
      if (a.tool && a.tool.kind === 'shape' && a.tool.shape !== 'textbox' && a.tool.shape !== 'freeform') ui.toast('Arrastra en la diapositiva para dibujar (Mayús mantiene las proporciones).', 2200);
      if (a.tool && a.tool.shape === 'freeform') ui.toast('Haz clic para añadir puntos; doble clic o Entrar para terminar, clic en el primer punto para cerrar.', 3500);
    },
    insertShape(id) { C.tool({ kind: 'shape', shape: id }); },
    penColor(c) { const a = A(); a.lastPen = c; if (a.tool && a.tool.kind === 'pen') { a.tool.c = c; delete a.tool.hl; } else C.tool({ kind: 'pen', c, w: 2 }); PR.ribbon.update(); },
    penWidth(w) { const a = A(); if (a.tool && a.tool.kind === 'pen') a.tool.w = w; else C.tool({ kind: 'pen', c: a.lastPen || '#e81123', w }); },
    inkToShape() {
      const a = A(), list = a.selEls().filter((e) => e.type === 'ink' || (e.type === 'shape' && e.shape === 'custom'));
      if (!list.length) { ui.toast('Selecciona un trazo de lápiz o una forma libre.'); return; }
      const ids = [];
      a.tx('Entrada de lápiz a forma', () => {
        const s = slide();
        for (const src of list) {
          const el = O.el(s, src.id);
          let pts = [];
          if (el.type === 'ink') { const sx = el.w / (el.iw || el.w), sy = el.h / (el.ih || el.h); for (const st of el.strokes || []) for (const p of st.pts) pts.push([el.x + p[0] * sx, el.y + p[1] * sy]); }
          else if (el.paths) continue; else pts = (el.pts || []).map((p) => [el.x + p[0] * el.w, el.y + p[1] * el.h]);
          const shp = PR.geom.recognize(pts);
          if (!shp) continue;
          const color = el.type === 'ink' ? ((el.strokes[0] || {}).c || 'tx1') : (el.line && el.line.c) || 'acc1';
          const w = el.type === 'ink' ? ((el.strokes[0] || {}).w || 2) : 1.5;
          let nel;
          if (shp.kind === 'line') nel = O.newEl('line', Object.assign({ shape: 'line', line: { c: color, w } }, shp.box), s);
          else nel = O.newEl('shape', Object.assign({ shape: shp.shape, fill: { t: 'none' }, line: { c: color, w } }, shp.box, shp.pts ? { shape: 'custom', pts: shp.pts, closed: true } : {}), s);
          const i = s.els.indexOf(el);
          s.els.splice(i, 1, nel);
          ids.push(nel.id);
        }
      });
      if (ids.length) a.select(ids); else ui.toast('No se reconoció ninguna forma.');
    },

    // ------------------------------------------------------------ revisar
    spelling() { C.togglePref('spell'); ui.toast(A().prefs.spell ? 'Revisión ortográfica activada: las faltas se subrayan al editar el texto.' : 'Revisión ortográfica desactivada.'); },
    stats: () => D().stats(),
    a11yCheck: () => PR.panels.toggle('a11y'),
    comments: () => PR.panels.toggle('comments'),
    newComment() { PR.panels.open('comments', { add: true }); },
    commentNav(dir) {
      const a = A(), d = a.deck.data, n = d.slides.length;
      for (let k = 1; k <= n; k++) {
        const i = (a.cur + dir * k + n * 2) % n;
        if ((d.slides[i].comments || []).length) { a.setSlide(i); PR.panels.open('comments'); return; }
      }
      ui.toast('No hay más comentarios.');
    },
    async deleteComments(scope) {
      const a = A();
      if (scope === 'all' && !(await ui.confirm('¿Eliminar todos los comentarios de la presentación?', { ok: 'Eliminar', danger: true }))) return;
      a.tx('Eliminar comentarios', () => { for (const s of a.deck.data.slides) if (scope === 'all' || s.id === a.deck.data.slides[a.cur].id) s.comments = []; });
      PR.panels.refresh();
    },
    readAloud() {
      const ss = window.speechSynthesis;
      if (!ss) { ui.toast('Este navegador no puede leer en voz alta.'); return; }
      if (ss.speaking) { ss.cancel(); PR.ribbon.update(); return; }
      let text = '';
      const tg = TE().targets();
      if (TE().active && tg[0] && (tg[0].a.p !== tg[0].b.p || tg[0].a.o !== tg[0].b.o)) { const ps = PR.clone(tg[0].paras); text = T.plain(ps).length ? (() => { const [x, y] = [tg[0].a, tg[0].b]; return T.plain(ps).split('\n').slice(x.p, y.p + 1).map((l, i, arr) => (arr.length === 1 ? l.slice(x.o, y.o) : i === 0 ? l.slice(x.o) : i === arr.length - 1 ? l.slice(0, y.o) : l)).join('\n'); })() : ''; }
      if (!text) text = O.slideText(A().deck.slide(A().cur)) || '';
      if (!text.trim()) { ui.toast('No hay texto que leer en esta diapositiva.'); return; }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'es-ES';
      u.onend = () => PR.ribbon.update();
      ss.speak(u);
      PR.ribbon.update();
    },
    // dictado con el reconocimiento de voz del navegador
    dictate() {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { ui.toast('Este navegador no permite el dictado (prueba con Chrome o Edge).'); return; }
      if (C._rec) { C._rec.stop(); C._rec = null; PR.ribbon.update(); return; }
      const a = A();
      if (!TE().active) {
        const el = a.one();
        if (el && a.hasText(el)) TE().begin(el.id);
        else { ui.toast('Haz clic en un cuadro de texto para dictar.'); return; }
      }
      const rec = new SR();
      rec.lang = a.deck.data.show.lang || 'es-ES';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (!ev.results[i].isFinal) continue;
          let t = ev.results[i][0].transcript.trim();
          t = t.replace(/\s*\b(punto y aparte|nueva línea)\b\s*/gi, '\n').replace(/\s*\bpunto\b/gi, '.').replace(/\s*\bcoma\b/gi, ',').replace(/\s*\bdos puntos\b/gi, ':').replace(/\s*\bsigno de interrogación\b/gi, '?');
          if (TE().active) TE().insertText((TE().active.sel && TE().active.sel.a.o > 0 ? ' ' : '') + t);
        }
      };
      rec.onerror = (e) => { if (e.error !== 'no-speech') ui.toast('Dictado: ' + e.error); };
      rec.onend = () => { if (C._rec === rec) { C._rec = null; PR.ribbon.update(); } };
      try { rec.start(); C._rec = rec; ui.toast('Dictando… habla con claridad. Pulsa Dictar otra vez para terminar.', 2500); } catch (e) { ui.toast('No se pudo empezar el dictado.'); }
      PR.ribbon.update();
    },
    dictating: () => !!C._rec,

    // ------------------------------------------------------------ presentación
    showFromStart: () => PR.show.start(0),
    showFromCurrent: () => PR.show.start(A().cur),
    showPresenter: () => PR.show.start(A().cur, { presenter: true }),
    showCustom: (id) => PR.show.start(0, { custom: id }),
    rehearse: () => PR.show.start(0, { rehearse: true }),
    coach: () => PR.show.start(A().cur, { coach: true }),
    setupShow: () => D().setupShow(),
    customShows: () => D().customShows(),
    toggleShowOpt(k) { const a = A(); a.tx('Configurar presentación', () => { a.deck.data.show[k] = !(a.deck.data.show[k] !== false && (k !== 'captions' || a.deck.data.show[k])); }); PR.ribbon.update(); },
    captionLang(v) { A().tx('Idioma de los subtítulos', () => { A().deck.data.show.lang = v; }); },

    // ------------------------------------------------------------ menús contextuales
    textMenu() {
      return [
        { label: 'Cortar', icon: 'cut', key: 'Ctrl+X', action: () => document.execCommand('cut') },
        { label: 'Copiar', icon: 'copy', key: 'Ctrl+C', action: () => document.execCommand('copy') },
        { label: 'Pegar', icon: 'paste', key: 'Ctrl+V', action: () => C.paste() },
        { label: 'Pegar solo el texto', icon: 'pastePlain', action: () => C.pasteSpecial('text') },
        '-',
        { label: 'Fuente…', icon: 'caseAa', action: () => C.fontDialog() },
        { label: 'Párrafo…', icon: 'alignL', action: () => C.paraDialog() },
        { label: 'Viñetas', icon: 'listBullet', sub: () => PR.ribbon.M.bullets() },
        { label: 'Numeración', icon: 'listNumber', sub: () => PR.ribbon.M.numbering() },
        { label: 'Vínculo…', icon: 'link', key: 'Ctrl+K', action: () => C.link() },
        '-',
        { label: 'Reescribir con IA', icon: 'sparkle', sub: () => [['formal', 'Más formal'], ['simple', 'Más sencillo'], ['short', 'Más corto'], ['long', 'Más detallado'], ['fix', 'Corregir']].map(([v, n]) => ({ label: n, action: () => A().run('aiRewrite', v) })) },
        { label: 'Traducir', icon: 'translate', sub: () => [['inglés', 'Inglés'], ['francés', 'Francés'], ['alemán', 'Alemán'], ['portugués', 'Portugués'], ['español', 'Español']].map(([v, n]) => ({ label: n, action: () => A().run('aiTranslate', v) })) },
        { label: 'Nuevo comentario', icon: 'comment', action: () => C.newComment() },
      ];
    },
    objectMenu() {
      const a = A(), el = a.one();
      const items = [
        { label: 'Cortar', icon: 'cut', key: 'Ctrl+X', action: () => C.cut() },
        { label: 'Copiar', icon: 'copy', key: 'Ctrl+C', action: () => C.copy() },
        { label: 'Pegar', icon: 'paste', key: 'Ctrl+V', action: () => C.paste() },
        { label: 'Duplicar', icon: 'dup', key: 'Ctrl+D', action: () => C.dup() },
        '-',
      ];
      if (el && a.hasText(el) && el.type !== 'table') items.push({ label: 'Editar texto', icon: 'textbox', action: () => C.editText() });
      if (el && el.type === 'image') items.push({ label: 'Recortar', icon: 'crop', action: () => PR.editor.startCrop(el.id) }, { label: 'Cambiar imagen…', icon: 'image', action: () => C.changePicture() }, { label: 'Guardar como imagen…', icon: 'download', action: () => C.saveElAsImage() });
      else if (el && el.type !== 'video' && el.type !== 'audio') items.push({ label: 'Guardar como imagen…', icon: 'download', action: () => C.saveElAsImage() });
      if (el && el.type === 'chart') items.push({ label: 'Editar datos…', icon: 'table', action: () => C.chartData() });
      items.push(
        { label: 'Agrupar', icon: 'group', sub: () => [{ label: 'Agrupar', icon: 'group', disabled: a.sel.length < 2, action: () => C.group() }, { label: 'Desagrupar', icon: 'ungroup', disabled: !(el && el.type === 'group'), action: () => C.ungroup() }, { label: 'Reagrupar', disabled: !a.lastGroup, action: () => C.regroup() }] },
        { label: 'Traer al frente', icon: 'front', sub: () => [{ label: 'Traer al frente', icon: 'front', action: () => C.zorder('front') }, { label: 'Traer adelante', icon: 'forward', action: () => C.zorder('forward') }] },
        { label: 'Enviar al fondo', icon: 'back', sub: () => [{ label: 'Enviar al fondo', icon: 'back', action: () => C.zorder('back') }, { label: 'Enviar atrás', icon: 'backward', action: () => C.zorder('backward') }] },
        { label: 'Alinear', icon: 'objL', sub: () => PR.ribbon.M.align() },
        '-',
        { label: 'Vínculo…', icon: 'link', action: () => C.link() },
        { label: 'Acción…', icon: 'action', action: () => C.action() },
        { label: 'Animación', icon: 'animation', sub: () => [['in', 'fade', 'Entrada: desvanecer'], ['in', 'fly', 'Entrada: desplazar hacia dentro'], ['in', 'zoom', 'Entrada: zoom'], ['em', 'pulse', 'Énfasis: pulso'], ['out', 'fade', 'Salida: desvanecer']].map(([k, f, n]) => ({ label: n, action: () => A().run('animAdd', { kind: k, fx: f }) })).concat(['-', { label: 'Panel de animación', action: () => C.animPane() }]) },
        { label: 'Texto alternativo…', icon: 'altText', action: () => C.altText() },
        { label: 'Tamaño y posición…', icon: 'slideSize', action: () => C.formatPane('size') },
        { label: 'Formato de forma…', icon: 'shapeFill', action: () => C.formatPane() },
        { label: 'Nuevo comentario', icon: 'comment', action: () => C.newComment() },
        '-',
        { label: 'Eliminar', icon: 'trash', key: 'Supr', action: () => C.delete() },
      );
      return items;
    },
    slideMenu() {
      const a = A(), s = a.deck.slide(a.cur);
      return [
        { label: 'Pegar', icon: 'paste', key: 'Ctrl+V', action: () => C.paste() },
        '-',
        { label: 'Diseño', icon: 'layout', sub: () => TH.LAYOUTS.map((L) => ({ label: L.n, checked: s.layout === L.id, action: () => C.layout(L.id) })) },
        { label: 'Restablecer diapositiva', icon: 'reset', action: () => C.resetSlide() },
        { label: 'Formato del fondo…', icon: 'background', action: () => C.formatBackground() },
        { label: s.hidden ? 'Mostrar diapositiva' : 'Ocultar diapositiva', icon: 'hide', action: () => C.hideSlide() },
        '-',
        { label: 'Cuadrícula y guías', icon: 'grid', sub: () => [{ label: 'Cuadrícula', checked: !!a.prefs.grid, action: () => C.togglePref('grid') }, { label: 'Guías', checked: !!a.prefs.guides, action: () => C.togglePref('guides') }, { label: 'Regla', checked: !!a.prefs.ruler, action: () => C.togglePref('ruler') }, { label: 'Ajustar a la cuadrícula', checked: !!a.prefs.snap, action: () => C.togglePref('snap') }, { label: 'Guías inteligentes', checked: a.prefs.smart !== false, action: () => C.togglePref('smart') }] },
        { label: 'Ideas de diseño', icon: 'designer', action: () => C.designer() },
        { label: 'Nuevo comentario', icon: 'comment', action: () => C.newComment() },
      ];
    },
    thumbMenu() {
      const a = A(), s = a.deck.slide(a.cur);
      return [
        { label: 'Cortar', icon: 'cut', action: () => { a.focusArea = 'thumbs'; C.cut(); } },
        { label: 'Copiar', icon: 'copy', action: () => { a.focusArea = 'thumbs'; C.copy(); } },
        { label: 'Pegar', icon: 'paste', action: () => { a.focusArea = 'thumbs'; C.paste(); } },
        '-',
        { label: 'Nueva diapositiva', icon: 'slideNew', action: () => C.newSlide() },
        { label: 'Duplicar diapositiva', icon: 'dup', action: () => C.dupSlide() },
        { label: 'Eliminar diapositiva', icon: 'trash', action: () => C.delSlide() },
        '-',
        { label: 'Agregar sección', icon: 'section', action: () => C.addSection() },
        { label: 'Diseño', icon: 'layout', sub: () => TH.LAYOUTS.map((L) => ({ label: L.n, checked: s.layout === L.id, action: () => C.layout(L.id) })) },
        { label: 'Restablecer diapositiva', icon: 'reset', action: () => C.resetSlide() },
        { label: 'Formato del fondo…', icon: 'background', action: () => C.formatBackground() },
        { label: s.hidden ? 'Mostrar diapositiva' : 'Ocultar diapositiva', icon: 'hide', action: () => C.hideSlide() },
        '-',
        { label: 'Subir', icon: 'up', key: 'Ctrl+↑', action: () => C.moveSlides(-1) },
        { label: 'Bajar', icon: 'down', key: 'Ctrl+↓', action: () => C.moveSlides(1) },
        { label: 'Presentar desde aquí', icon: 'play', action: () => C.showFromCurrent() },
      ];
    },
    async saveElAsImage() {
      const el = A().one();
      if (!el) return;
      const url = await PR.exporter.elsToPNG([O.absBox ? Object.assign(PR.clone(el), O.absBox(slide(), el.id)) : el], A().deck.data.media);
      if (!url) { ui.toast('No se pudo crear la imagen.'); return; }
      const { mime, bytes } = PR.dataURLParts(url);
      ui.download(new Blob([bytes], { type: mime }), PR.safeName(el.name || 'imagen') + '.png');
    },
  });
  void later;
})();

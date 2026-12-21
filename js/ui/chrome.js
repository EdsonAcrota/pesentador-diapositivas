/* Estructura de la ventana: barra de título con acceso rápido, pestañas de la cinta (y las contextuales),
   panel de miniaturas, lienzo, notas del orador, panel lateral y barra de estado. También calcula el
   «estado» del formato de la selección (fuente, tamaño, negrita…) que muestran los botones, y tiene el
   panel de buscar y reemplazar y la paleta de comandos (Alt+Q). */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops, T = PR.text, TH = PR.themes;
  const A = () => PR.app;

  const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96, 120];
  const tbBtn = (icon, title, fn, extra) => {
    const b = h('button.tb-btn', Object.assign({ type: 'button', title, 'aria-label': title }, extra || {}), ui.icon(icon, 16));
    b.addEventListener('pointerdown', (e) => e.preventDefault());
    b.addEventListener('click', fn);
    return b;
  };

  const C = (PR.chrome = {
    els: {}, state: {}, ctx: [],

    // ------------------------------------------------------------ construcción
    build() {
      const E = C.els, app = document.getElementById('app');
      // barra de título
      E.title = h('input#doc-title', { type: 'text', 'aria-label': 'Nombre de la presentación', spellcheck: 'false', autocomplete: 'off' });
      E.title.addEventListener('change', () => { const v = E.title.value.trim() || 'Presentación sin título'; if (v !== A().deck.data.title) A().tx('Cambiar nombre', () => { A().deck.data.title = v; }); });
      E.title.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') E.title.value = A().deck.data.title; E.title.blur(); A().focusEditor(); } });
      E.save = h('span#save-state', { 'aria-live': 'polite' });
      E.undo = tbBtn('undo', 'Deshacer (Ctrl+Z)', () => A().run('undo'));
      E.redo = tbBtn('redo', 'Rehacer (Ctrl+Y)', () => A().run('redo'));
      const undoMenu = tbBtn('down', 'Historial de cambios', () => C.undoMenu(undoMenu), { class: 'tb-btn qat-caret' });
      const qat = h('div.qat', tbBtn('download', 'Guardar (Ctrl+S)', () => A().run('save')), E.undo, undoMenu, E.redo, tbBtn('present', 'Presentar desde el principio (F5)', () => A().run('showFromStart')));
      E.search = h('button#search-box', { type: 'button', title: 'Buscar órdenes, ayuda y acciones (Alt+Q)' }, ui.icon('search', 14), h('span', 'Buscar (Alt+Q)'));
      E.search.addEventListener('click', () => C.palette());
      E.present = h('button#present-btn', { type: 'button', title: 'Iniciar la presentación' }, ui.icon('play', 15), h('span', 'Presentar'));
      E.present.addEventListener('click', () => A().run('showFromCurrent'));
      const presentMore = h('button#present-more', { type: 'button', title: 'Más opciones de presentación', 'aria-label': 'Más opciones de presentación' }, ui.icon('down', 10));
      presentMore.addEventListener('click', () => ui.menu([
        { label: 'Desde el principio', icon: 'present', key: 'F5', action: () => A().run('showFromStart') },
        { label: 'Desde la diapositiva actual', icon: 'playFrom', key: 'Mayús+F5', action: () => A().run('showFromCurrent') },
        { label: 'Vista Moderador', icon: 'presenter', key: 'Alt+F5', action: () => A().run('showPresenter') },
        '-',
        { label: 'Ensayar intervalos', icon: 'rehearse', action: () => A().run('rehearse') },
        { label: 'Configurar presentación…', icon: 'gear', action: () => A().run('setupShow') },
      ], presentMore));
      E.cmBtn = tbBtn('comment', 'Comentarios', () => A().run('comments'));
      E.darkBtn = tbBtn('moon', 'Modo oscuro', () => A().run('darkMode'));
      const titlebar = h('header#titlebar', h('span.app-ico', ui.icon('logo', 22)), qat, E.title, E.save, h('span.grow'), E.search, h('span.grow'), E.cmBtn, E.darkBtn, h('span.present-group', E.present, presentMore));
      // pestañas y cinta
      E.menubar = h('nav#menubar', { role: 'tablist', 'aria-label': 'Pestañas de la cinta' });
      for (const name of PR.ribbon.TABS_ORDER) E.menubar.appendChild(C.tabBtn(name, false));
      E.ctxBox = h('span.ctx-tabs');
      E.menubar.appendChild(E.ctxBox);
      E.menubar.appendChild(h('span.grow'));
      E.ribbonToggle = tbBtn('up', 'Contraer la cinta (Ctrl+F1)', () => A().run('toggleRibbon'), { class: 'tb-btn rb-toggle' });
      E.menubar.appendChild(E.ribbonToggle);
      E.ribbon = h('div#ribbon', { role: 'toolbar' });
      // zona principal
      E.thumbs = h('aside#thumbs', { 'aria-label': 'Diapositivas', tabindex: '-1' });
      E.thumbSplit = h('div#thumbs-split.splitter-v', { title: 'Arrastra para cambiar el ancho' });
      E.banner = h('div#banner', { hidden: true });
      E.stageScale = h('div.stage-scale');
      E.stage = h('div#stage', E.stageScale);
      E.overlay = h('div#overlay');
      E.stageWrap = h('div#stage-wrap', E.stage, E.overlay);
      E.altView = h('div#alt-view', { hidden: true });
      E.workspace = h('div#workspace', { tabindex: '-1', 'aria-label': 'Diapositiva' }, E.stageWrap, E.altView);
      E.notesEd = h('textarea#notes-ed', { placeholder: 'Haz clic para agregar notas', 'aria-label': 'Notas del orador', spellcheck: 'true' });
      E.notes = h('div#notes', E.notesEd);
      E.notesSplit = h('div#notes-split.splitter-h', { title: 'Arrastra para cambiar el alto de las notas' });
      E.center = h('div#center', E.banner, E.workspace, E.notesSplit, E.notes);
      E.side = h('aside#sidepanel', { hidden: true });
      E.main = h('div#main', E.thumbs, E.thumbSplit, E.center, E.side);
      // barra de estado
      E.stSlide = h('button.st-btn#st-slide', { type: 'button', title: 'Ir a una diapositiva' });
      E.stSlide.addEventListener('click', () => A().run('goToSlide'));
      E.stLang = h('span.st-lang', 'Español (España)');
      E.stA11y = h('button.st-btn#st-a11y', { type: 'button', title: 'Comprobar la accesibilidad' }, ui.icon('a11y', 13), h('span', ' Accesibilidad'));
      E.stA11y.addEventListener('click', () => A().run('a11yCheck'));
      E.stNotes = h('button.st-btn#st-notes', { type: 'button', title: 'Mostrar u ocultar las notas' }, ui.icon('note', 13), h('span', ' Notas'));
      E.stNotes.addEventListener('click', () => A().run('toggleNotes'));
      E.stCm = h('button.st-btn#st-cm', { type: 'button', title: 'Comentarios' }, ui.icon('comment', 13), h('span', ' Comentarios'));
      E.stCm.addEventListener('click', () => A().run('comments'));
      const views = h('div.st-views');
      E.viewBtns = {};
      for (const [v, icon, label] of [['normal', 'slides', 'Normal'], ['sorter', 'sorter', 'Clasificador de diapositivas'], ['reading', 'reading', 'Vista de lectura'], ['show', 'present', 'Presentación (Mayús+F5)']]) {
        const b = tbBtn(icon, label, () => (v === 'show' ? A().run('showFromCurrent') : A().setView(v)));
        E.viewBtns[v] = b;
        views.appendChild(b);
      }
      E.zoomRange = h('input#zoom-range', { type: 'range', min: '10', max: '400', step: '1', 'aria-label': 'Zoom' });
      E.zoomRange.addEventListener('input', () => A().setZoom(+E.zoomRange.value / 100));
      E.zoomLbl = h('button#zoom-lbl', { type: 'button', title: 'Zoom' });
      E.zoomLbl.addEventListener('click', () => A().run('zoomDialog'));
      const zoom = h('div#zoom', tbBtn('minus', 'Alejar', () => A().setZoom(Math.max(0.1, Math.round((A().z - 0.1) * 10) / 10))), E.zoomRange, tbBtn('plus', 'Acercar', () => A().setZoom(Math.min(4, Math.round((A().z + 0.1) * 10) / 10))), E.zoomLbl, tbBtn('fitPage', 'Ajustar la diapositiva a la ventana', () => A().setZoom('fit')));
      E.status = h('footer#statusbar', E.stSlide, E.stLang, E.stA11y, h('span.grow'), E.stNotes, E.stCm, views, zoom);
      app.replaceChildren(titlebar, E.menubar, E.ribbon, E.main, E.status);
      if (!document.getElementById('slide-css')) document.head.appendChild(h('style#slide-css', { text: PR.render.css() }));
      C.bindNotes();
      C.bindSplitters();
      C.applyPrefs();
    },
    tabBtn(name, ctx) {
      const label = PR.ribbon.LABELS[name] || name;
      const b = h('button.menu-btn' + (ctx ? '.ctx' : ''), { type: 'button', role: 'tab', 'data-tab': name }, label);
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', () => { if (A().prefs.ribbonHidden) { A().pref('ribbonHidden', false); C.applyPrefs(); } PR.ribbon.show(name); });
      b.addEventListener('dblclick', () => A().run('toggleRibbon'));
      return b;
    },
    applyPrefs() {
      const E = C.els, p = A().prefs;
      document.documentElement.dataset.theme = p.dark ? 'dark' : 'light';
      E.thumbs.style.width = p.thumbW + 'px';
      E.notes.style.height = p.notesH + 'px';
      E.ribbon.hidden = !!p.ribbonHidden;
      E.ribbonToggle.replaceChildren(ui.icon(p.ribbonHidden ? 'down' : 'up', 16));
      E.ribbonToggle.title = p.ribbonHidden ? 'Mostrar la cinta (Ctrl+F1)' : 'Contraer la cinta (Ctrl+F1)';
      document.body.classList.toggle('gray-view', !!p.gray);
      C.applyLayout();
    },
    // qué paneles se ven según la vista
    applyLayout() {
      const E = C.els, a = A(), p = a.prefs, v = a.view;
      const thumbs = p.thumbs && (v === 'normal' || v === 'outline' || v === 'master');
      E.thumbs.hidden = !thumbs; E.thumbSplit.hidden = !thumbs;
      const notes = p.notes && (v === 'normal' || v === 'outline');
      E.notes.hidden = !notes; E.notesSplit.hidden = !notes;
      E.stNotes.classList.toggle('on', !!p.notes);
      for (const k in E.viewBtns) E.viewBtns[k].classList.toggle('on', k === v || (k === 'normal' && (v === 'outline' || v === 'master')));
      E.banner.hidden = v !== 'master';
      if (v === 'master') E.banner.replaceChildren(ui.icon('master', 16), h('span', 'Vista Patrón de diapositivas: lo que agregues aquí aparece en todas las diapositivas. Cambia aquí también los colores, las fuentes y el fondo del tema.'), h('button.btn.small', { type: 'button', onclick: () => a.setView('normal') }, 'Cerrar vista Patrón'));
    },
    bindSplitters() {
      const E = C.els;
      const drag = (handle, onMove) => handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
        const mv = (ev) => onMove(ev);
        const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); A().savePrefs(); PR.editor.layout(); PR.editor.drawOverlay(); };
        handle.addEventListener('pointermove', mv);
        handle.addEventListener('pointerup', up);
      });
      drag(E.thumbSplit, (ev) => { const r = E.main.getBoundingClientRect(); const w = PR.clamp(ev.clientX - r.left, 110, 420); A().prefs.thumbW = Math.round(w); E.thumbs.style.width = w + 'px'; PR.thumbs.resized(); });
      drag(E.notesSplit, (ev) => { const r = E.center.getBoundingClientRect(); const hh = PR.clamp(r.bottom - ev.clientY, 40, r.height * 0.7); A().prefs.notesH = Math.round(hh); E.notes.style.height = hh + 'px'; });
    },

    // ------------------------------------------------------------ notas del orador
    bindNotes() {
      const ed = C.els.notesEd;
      ed.addEventListener('focus', () => { A().focusArea = 'notes'; });
      ed.addEventListener('input', () => {
        const a = A(), s = a.deck.slide(a.cur);
        if (!s) return;
        a.quiet = true;
        try { a.tx('Notas', () => { s.notes = ed.value; }, { merge: 'notes:' + s.id }); } finally { a.quiet = false; }
      });
    },
    loadNotes(keepFocused) {
      const ed = C.els.notesEd, a = A();
      if (keepFocused && document.activeElement === ed) return;
      const s = a.view === 'master' ? null : a.deck.slide(a.cur);
      ed.value = s ? s.notes || '' : '';
      ed.disabled = !s;
    },

    // ------------------------------------------------------------ estado
    onLoad() {
      C.onDeckMeta();
      C.applyLayout();
    },
    onDeckMeta() {
      const E = C.els, d = A().deck.data;
      if (document.activeElement !== E.title) E.title.value = d.title;
      document.title = d.title + ' · Presentaciones';
      C.undoState();
      C.status();
    },
    undoState() {
      const E = C.els, dk = A().deck;
      const u = dk.undoStack[dk.undoStack.length - 1], r = dk.redoStack[dk.redoStack.length - 1];
      E.undo.disabled = !u; E.redo.disabled = !r;
      E.undo.title = u ? 'Deshacer: ' + u.label + ' (Ctrl+Z)' : 'Deshacer (Ctrl+Z)';
      E.redo.title = r ? 'Rehacer: ' + r.label + ' (Ctrl+Y)' : 'Rehacer (Ctrl+Y)';
    },
    undoMenu(at) {
      const dk = A().deck, list = dk.undoStack.slice(-15).reverse();
      if (!list.length) { ui.menu([{ label: 'No hay nada que deshacer', disabled: true }], at); return; }
      ui.menu(list.map((e, i) => ({ label: (i ? 'Deshacer hasta: ' : 'Deshacer: ') + e.label, action: () => { for (let k = 0; k <= i; k++) dk.undo(); } })), at);
    },
    status() {
      const E = C.els, a = A();
      if (!a.deck) return;
      const n = a.deck.slides.length;
      E.stSlide.textContent = a.view === 'master' ? 'Patrón de diapositivas' : 'Diapositiva ' + (a.cur + 1) + ' de ' + n + (a.deck.slide(a.cur) && a.deck.slide(a.cur).hidden ? ' (oculta)' : '');
      E.zoomLbl.textContent = Math.round(a.z * 100) + ' %';
      E.zoomRange.value = String(Math.round(a.z * 100));
      const cms = a.deck.slides.reduce((k, s) => k + (s.comments || []).filter((c) => !c.done).length, 0);
      E.stCm.lastChild.textContent = cms ? ' Comentarios (' + cms + ')' : ' Comentarios';
      C.undoState();
      C.a11yLater();
    },
    a11yLater: PR.debounce(() => {
      if (!PR.panels || !PR.panels.a11yIssues) return;
      const issues = PR.panels.a11yIssues(A().deck.data);
      const bad = issues.filter((x) => x.level !== 'tip').length;
      C.els.stA11y.lastChild.textContent = bad ? ' Accesibilidad: revisar (' + bad + ')' : ' Accesibilidad: todo correcto';
      C.els.stA11y.classList.toggle('warn', bad > 0);
    }, 1200),
    setSaved(text, warn) { const e = C.els.save; e.textContent = text || ''; e.title = text || ''; e.classList.toggle('warn', !!warn); },

    selChanged() {
      C.computeState();
      C.updateCtxTabs();
      PR.ribbon.update();
      C.status();
    },
    // pestañas contextuales (Formato de forma, Formato de imagen, Diseño de tabla…)
    ctxTabsFor() {
      const a = A();
      if (a.view === 'master') return ['Patrón', 'Forma'];
      const els = a.selEls();
      if (!els.length) return [];
      const types = new Set(els.map((e) => e.type));
      const out = [];
      if (els.length === 1 && els[0].type === 'image') out.push('Imagen');
      if (els.length === 1 && els[0].type === 'table') out.push('Tabla', 'Disposición');
      if (els.length === 1 && els[0].type === 'chart') out.push('Gráfico');
      if (els.length === 1 && (els[0].type === 'video' || els[0].type === 'audio')) out.push('Multimedia');
      if ([...types].some((t) => t === 'shape' || t === 'line' || t === 'group' || t === 'icon' || t === 'ink' || t === 'zoom' || t === 'chart' || t === 'table' || t === 'image' || t === 'video')) out.push('Forma');
      return out;
    },
    updateCtxTabs() {
      const E = C.els, tabs = C.ctxTabsFor();
      if (tabs.join() !== C.ctx.join()) {
        C.ctx = tabs;
        E.ctxBox.replaceChildren(...tabs.map((t) => C.tabBtn(t, true)));
      }
      for (const b of E.menubar.querySelectorAll('[data-tab]')) b.classList.toggle('tab-on', b.dataset.tab === PR.ribbon.current);
      if (PR.ribbon.CONTEXT.includes(PR.ribbon.current) && !tabs.includes(PR.ribbon.current)) PR.ribbon.show('Inicio');
    },

    // formato de la selección para los botones de la cinta
    computeState() {
      const a = A(), st = { kind: a.selKind() };
      C.state = st;
      if (!a.deck) return st;
      const theme = a.deck.theme;
      let targets = [];
      try { targets = PR.textedit.targets(); } catch (e) { targets = []; }
      if (targets.length) {
        st.text = true;
        let props = null;
        const mixed = new Set();
        let pprops = null;
        const pmixed = new Set();
        for (const tg of targets) {
          const c = T.common(tg.paras, tg.a, tg.b);
          const lvl = (tg.paras[Math.min(tg.a.p, tg.b.p)] || {}).lvl || 0;
          const base = TH.styleFor(PR.render.themeFor(a.deck.data, a.slide()), tg.el, lvl);
          const eff = {};
          for (const k of T.RUN_KEYS) eff[k] = c.mixed.has(k) ? undefined : c.props[k];
          if (eff.f == null && !c.mixed.has('f')) eff.f = base.f;
          if (eff.sz == null && !c.mixed.has('sz')) eff.sz = base.sz;
          if (eff.b == null && !c.mixed.has('b')) eff.b = base.b || null;
          if (eff.i == null && !c.mixed.has('i')) eff.i = base.i || null;
          if (eff.c == null && !c.mixed.has('c')) eff.c = base.c;
          if (!props) { props = eff; for (const k of c.mixed) mixed.add(k); }
          else for (const k of T.RUN_KEYS) if (!mixed.has(k) && JSON.stringify(props[k]) !== JSON.stringify(eff[k])) { mixed.add(k); props[k] = undefined; }
          const pc = T.paraCommon(tg.paras, tg.a.p, tg.b.p);
          const peff = {};
          for (const k of T.PARA_KEYS) peff[k] = pc.mixed.has(k) ? undefined : pc.props[k];
          if (peff.al == null && !pc.mixed.has('al')) peff.al = base.al;
          if (peff.bu === null && !pc.mixed.has('bu')) peff.bu = base.bu;
          if (peff.lh == null && !pc.mixed.has('lh')) peff.lh = base.lh;
          if (!pprops) { pprops = peff; for (const k of pc.mixed) pmixed.add(k); }
          else for (const k of T.PARA_KEYS) if (!pmixed.has(k) && JSON.stringify(pprops[k]) !== JSON.stringify(peff[k])) { pmixed.add(k); pprops[k] = undefined; }
        }
        st.f = mixed.has('f') ? null : TH.font(props.f, theme);
        st.fRef = props.f;
        st.sz = mixed.has('sz') ? null : props.sz;
        st.b = !!props.b; st.i = !!props.i; st.u = props.u || null; st.s = props.s || null;
        st.sup = (props.bl || 0) > 0; st.sub = (props.bl || 0) < 0;
        st.c = props.c; st.hl = props.hl; st.cap = props.cap; st.sp = props.sp; st.fx = props.fx; st.ol = props.ol; st.gf = props.gf;
        st.al = pprops.al || 'l';
        st.bu = pprops.bu;
        st.bullet = !!(pprops.bu && pprops.bu.t === 'char');
        st.num = !!(pprops.bu && pprops.bu.t === 'num');
        st.lh = pprops.lh;
        st.lvl = pprops.lvl || 0;
        const el0 = targets[0].el;
        if (el0.tx) { st.va = el0.tx.va || 't'; st.vert = el0.tx.vert || null; st.cols = el0.tx.cols || 1; st.fit = el0.tx.fit; }
        else if (targets[0].cell) { const cell = el0.tbl.rows[targets[0].cell[0]].cells[targets[0].cell[1]]; st.va = (cell.tx && cell.tx.va) || 't'; }
      }
      const one = a.one();
      if (one) { st.fill = one.fill; st.line = one.line; st.el = one; }
      return st;
    },

    // ------------------------------------------------------------ listas para la cinta
    fontItems() {
      const a = A(), theme = a.deck.theme, st = C.state;
      const item = (ref, name, extra) => ({ label: name + (extra || ''), checked: st.f === name && (!extra || st.fRef === ref), preview: { fontFamily: PR.fontCss(name) }, action: () => a.run('font', ref) });
      const out = [{ title: 'Fuentes del tema' }, item('+mj', TH.font('+mj', theme), ' (Títulos)'), item('+mn', TH.font('+mn', theme), ' (Cuerpo)'), { title: 'Todas las fuentes' }];
      for (const f of PR.FONTS) out.push(item(f, f));
      return out;
    },
    sizeItems() {
      const a = A(), cur = C.state.sz;
      return SIZES.map((s) => ({ label: PR.fmtNum(s, 1), checked: cur === s, action: () => a.run('fontSize', s) })).concat(['-', { label: 'Otro tamaño…', action: async () => { const v = await ui.prompt('Tamaño de fuente (pt)', cur || 18); const n = PR.num(v); if (n) a.run('fontSize', PR.clamp(n, 1, 4000)); } }]);
    },
    spacingItems() {
      const a = A(), cur = C.state.lh;
      return [1, 1.15, 1.5, 2, 2.5, 3].map((v) => ({ label: PR.fmtNum(v, 2), checked: cur === v, action: () => a.run('lineSpacing', v) })).concat(['-', { label: 'Opciones de interlineado…', action: () => a.run('paraDialog') }]);
    },
    // cuadrícula para elegir filas y columnas de una tabla
    tableGrid() {
      const R = 8, Cc = 10;
      const label = h('div.tbl-grid-label', 'Insertar tabla');
      const grid = h('div.tbl-grid');
      const cells = [];
      for (let r = 0; r < R; r++) for (let c = 0; c < Cc; c++) {
        const cell = h('div.tbl-grid-cell');
        cell.addEventListener('pointerenter', () => { cells.forEach((x) => x.el.classList.toggle('on', x.r <= r && x.c <= c)); label.textContent = 'Tabla de ' + (c + 1) + ' × ' + (r + 1); });
        cell.addEventListener('click', () => { ui.closePopups(); A().run('insertTable', { rows: r + 1, cols: c + 1 }); });
        cells.push({ el: cell, r, c });
        grid.appendChild(cell);
      }
      const box = h('div.tbl-grid-pop', label, grid, h('button.cp-auto', { type: 'button', onclick: () => { ui.closePopups(); A().run('tableDialog'); } }, 'Insertar tabla…'), h('button.cp-auto', { type: 'button', onclick: () => { ui.closePopups(); A().run('drawTable'); } }, 'Dibujar tabla'));
      return box;
    },

    // ------------------------------------------------------------ buscar y reemplazar
    find(replace) {
      const E = C.els, a = A();
      if (!E.find) {
        const q = h('input.inp', { type: 'text', placeholder: 'Buscar en la presentación', 'aria-label': 'Buscar' });
        const r = h('input.inp', { type: 'text', placeholder: 'Reemplazar con', 'aria-label': 'Reemplazar con' });
        const count = h('span.find-count.muted');
        const opt = { case: false, word: false, notes: true };
        const prev = tbBtn('up', 'Anterior (Mayús+Entrar)', () => go(-1)), next = tbBtn('down', 'Siguiente (Entrar)', () => go(1));
        const close = tbBtn('close', 'Cerrar (Esc)', () => { E.find.hidden = true; a.focusEditor(); });
        let hits = [], idx = -1;
        const run = () => { hits = q.value ? O.findAll(a.deck.data, q.value, opt) : []; idx = -1; count.textContent = q.value ? (hits.length ? hits.length + ' resultados' : 'Sin resultados') : ''; q.classList.toggle('bad', !!q.value && !hits.length); };
        const show = (hit) => {
          a.setSlide(hit.s, { scroll: true });
          if (hit.notes) { const ed = E.notesEd; if (!a.prefs.notes) a.run('toggleNotes'); ed.focus(); const t = ed.value; let off = 0; const lines = t.split('\n'); for (let k = 0; k < hit.p; k++) off += lines[k].length + 1; ed.setSelectionRange(off + hit.o, off + hit.o + hit.len); return; }
          PR.textedit.begin(hit.el, { cell: hit.cell, sel: { a: { p: hit.p, o: hit.o }, b: { p: hit.p, o: hit.o + hit.len } }, noFocus: true });
        };
        const go = (dir) => { if (!hits.length) run(); if (!hits.length) return; idx = (idx + dir + hits.length) % hits.length; count.textContent = (idx + 1) + ' de ' + hits.length; show(hits[idx]); q.focus(); };
        q.addEventListener('input', run);
        q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.preventDefault(); close.click(); } e.stopPropagation(); });
        r.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close.click(); } e.stopPropagation(); });
        const repOne = h('button.btn.small', { type: 'button' }, 'Reemplazar');
        repOne.addEventListener('click', () => {
          if (idx < 0) { go(1); return; }
          const hit = hits[idx];
          if (!hit || hit.notes) { go(1); return; }
          if (PR.textedit.active) PR.textedit.end();
          a.tx('Reemplazar', () => { const s = a.deck.slide(hit.s); const el = O.el(s, hit.el); const paras = hit.cell ? el.tbl.rows[hit.cell[0]].cells[hit.cell[1]].tx.paras : el.tx.paras; T.replace(paras, { p: hit.p, o: hit.o }, { p: hit.p, o: hit.o + hit.len }, r.value); });
          run(); go(1);
        });
        const repAll = h('button.btn.small', { type: 'button' }, 'Reemplazar todo');
        repAll.addEventListener('click', () => { if (!q.value) return; if (PR.textedit.active) PR.textedit.end(); let n = 0; a.tx('Reemplazar todo', () => { n = O.replaceAll(a.deck.data, q.value, r.value, opt); }); run(); ui.toast(n ? 'Se reemplazaron ' + n + ' coincidencias.' : 'No se encontró «' + q.value + '».'); });
        const chk = (label, k) => ui.check(label, opt[k], (v) => { opt[k] = v; run(); });
        E.findRep = h('div.find-row', r, repOne, repAll);
        E.find = h('div#find-panel', h('div.find-row', q, count, prev, next, close), E.findRep, h('div.find-row.opts', chk('Coincidir mayúsculas y minúsculas', 'case'), chk('Solo palabras completas', 'word'), chk('Buscar en las notas', 'notes')));
        E.find.q = q;
        E.center.appendChild(E.find);
      }
      E.find.hidden = false;
      E.findRep.hidden = !replace;
      const sel = window.getSelection && String(window.getSelection() || '');
      if (sel && sel.length < 80 && !sel.includes('\n')) E.find.q.value = sel;
      E.find.q.focus(); E.find.q.select();
      E.find.q.dispatchEvent(new Event('input'));
    },

    // ------------------------------------------------------------ paleta de comandos
    palette() {
      const a = A();
      const items = PR.ribbon.allItems();
      const input = h('input.pal-input', { type: 'text', placeholder: '¿Qué quieres hacer? Escribe una orden, una diapositiva o una pregunta para la IA', 'aria-label': 'Buscar órdenes' });
      const list = h('div.pal-list', { role: 'listbox' });
      const back = h('div.pal-back', h('div.pal', h('div.pal-head', ui.icon('search', 16), input), list));
      let shown = [], on = 0;
      const close = () => { back.remove(); a.focusEditor(); };
      const render = () => {
        const q = PR.fold(input.value.trim().toLowerCase());
        shown = [];
        if (q) {
          // diapositivas cuyo título coincide
          a.deck.slides.forEach((s, i) => { const t = O.title(s) || ''; if (PR.fold(t.toLowerCase()).includes(q)) shown.push({ l: 'Ir a la diapositiva ' + (i + 1) + ': ' + t, i: 'slides', path: 'Diapositivas', run: () => a.setSlide(i) }); });
        }
        for (const it of items) {
          const hay = PR.fold((it.l + ' ' + (it.path || '') + ' ' + (it.t || '')).toLowerCase());
          if (!q || q.split(/\s+/).every((w) => hay.includes(w))) shown.push(it);
          if (shown.length > 60) break;
        }
        if (q && q.length > 3) shown.push({ l: 'Preguntar a la IA: «' + input.value.trim() + '»', i: 'sparkle', path: 'IA', run: () => a.run('aiAsk', input.value.trim()) });
        on = 0;
        list.replaceChildren(...(shown.length ? shown.map((it, k) => {
          const row = h('div.pal-item' + (k === on ? '.on' : ''), { role: 'option' }, h('span.pal-ico', ui.icon(it.i || 'command', 15)), h('span.pal-label', h('span', it.l), it.path ? h('span.pal-path', it.path) : null), it.k ? h('kbd', it.k) : null);
          row.addEventListener('click', () => pick(k));
          row.addEventListener('pointerenter', () => { on = k; mark(); });
          return row;
        }) : [h('div.pal-empty.muted', 'No hay resultados.')]));
      };
      const mark = () => Array.from(list.children).forEach((r, k) => { r.classList.toggle('on', k === on); if (k === on) r.scrollIntoView({ block: 'nearest' }); });
      const pick = (k) => { const it = shown[k]; if (!it) return; close(); setTimeout(() => (it.run ? it.run() : PR.ribbon.exec(it)), 0); };
      input.addEventListener('input', render);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { on = Math.min(shown.length - 1, on + 1); mark(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { on = Math.max(0, on - 1); mark(); e.preventDefault(); }
        else if (e.key === 'Enter') { pick(on); e.preventDefault(); }
        else if (e.key === 'Escape') { close(); e.preventDefault(); }
        e.stopPropagation();
      });
      back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
      document.body.appendChild(back);
      render();
      input.focus();
    },
  });
})();

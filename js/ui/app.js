/* Aplicación: estado del editor (presentación, diapositiva actual, selección, vista y zoom), arranque,
   atajos de teclado y portapapeles. Las órdenes están en commands.js (PR.cmds) y se ejecutan con
   PR.app.run(nombre, argumento) desde la cinta, los menús, los atajos y la paleta de comandos. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, O = PR.ops, T = PR.text;

  const PREF_KEY = 'pr.prefs';
  const DEF_PREFS = {
    dark: false, ruler: false, grid: false, guides: false, snap: true, smart: true, notes: true, thumbs: true,
    gridCm: 0.4, gray: false, author: '', thumbW: 172, notesH: 96, spell: true, autosave: true, units: 'cm',
  };
  const loadPrefs = () => { try { return Object.assign({}, DEF_PREFS, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch (e) { return Object.assign({}, DEF_PREFS); } };
  const MIME = 'application/x-presentaciones';
  const TE = () => PR.textedit;


  // Reuse the regular importer once restoration of the last document has finished.
  function listenForDocuments() {
    const extensions = {
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
      'application/vnd.ms-powerpoint.presentation.macroenabled.12': 'pptm',
      'application/vnd.openxmlformats-officedocument.presentationml.slideshow': 'ppsx',
      'application/vnd.ms-powerpoint.slideshow.macroenabled.12': 'ppsm',
      'application/vnd.openxmlformats-officedocument.presentationml.template': 'potx',
      'application/vnd.ms-powerpoint.template.macroenabled.12': 'potm',
    };
    const supported = new Set(Object.values(extensions).concat([]));
    async function receive() {
      try {
        const response = await fetch('/incoming-document', { cache: 'no-store' });
        if (response.status === 204) return false;
        if (!response.ok) throw new Error('Android no permitió leer el archivo. Ábrelo desde el menú Archivo.');
        const type = (response.headers.get('Content-Type') || '').split(';')[0].toLowerCase();
        let name = decodeURIComponent(response.headers.get('X-Document-Name') || 'Documento')
          .replace(/[\\/\x00-\x1f]/g, '-').trim() || 'Documento';
        const ext = name.split('.').pop().toLowerCase();
        if (!supported.has(ext)) {
          if (!extensions[type]) throw new Error('El formato del archivo no es compatible.');
          name += '.' + extensions[type];
        }
        const blob = await response.blob();
        if (PR.files.pending || PR.textedit.active) {
          const proceed = await ui.confirm('Hay cambios pendientes. ¿Quieres abrir «' + name + '» y sustituir el contenido actual?', { ok: 'Abrir' });
          if (!proceed) return true;
        }
        await PR.files.openFile(new File([blob], name, { type }));
      } catch (error) {
        ui.alert(error.message || 'No se pudo leer el archivo.', 'Abrir archivo');
      }
      return true;
    }
    let queue = receive();
    window.addEventListener('office-open', () => { queue = queue.then(receive, receive); });
    return queue;
  }

  const A = (PR.app = {
    deck: null, cur: 0, sel: [], scope: null, slideSel: new Set(), cellSel: null,
    view: 'normal', zoom: 'fit', z: 1, prefs: loadPrefs(), tool: null, painter: null, clip: null, quiet: false,
    docId: null, fileName: '', source: null, origin: null, linked: null, external: false, focusArea: 'stage', lastFontColor: 'acc2', lastHighlight: '#ffff00', lastFill: 'acc1', lastLine: 'acc1',

    savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(A.prefs)); } catch (e) { /* sin almacenamiento */ } },
    pref(k, v) { A.prefs[k] = v; A.savePrefs(); },

    // ------------------------------------------------------------ arranque
    async init() {
      PR.locale.units = A.prefs.units === 'in' ? 'in' : 'cm';
      document.documentElement.dataset.theme = A.prefs.dark ? 'dark' : 'light';
      PR.chrome.build();
      PR.editor.init();
      PR.thumbs.init();
      PR.textedit.init();
      PR.panels.init();
      A.bindKeys();
      A.bindClipboard();
      let restored = null;
      try { restored = await PR.files.restore(); } catch (e) { console.warn(e); }
      if (restored) A.load(restored.data, restored.meta);
      else A.load(PR.ops.newDeck({ theme: 'office' }), { fileName: '' });
      PR.ribbon.show('Inicio');
      // la aplicación ya está lista (los lectores de pantalla dejan de tratarla como «cargando»)
      document.getElementById('app').removeAttribute('aria-busy');
      window.addEventListener('beforeunload', (e) => { PR.files.flush(); if (PR.files.unsaved()) { e.preventDefault(); e.returnValue = ''; } });
      document.addEventListener('visibilitychange', () => { if (document.hidden) PR.files.flush(); });
      if (window.AndroidSlides && await listenForDocuments()) return;
      // el primer arranque enseña una guía breve
      if (!localStorage.getItem('pr.welcome')) { try { localStorage.setItem('pr.welcome', '1'); } catch (e) { /* */ } setTimeout(() => PR.dialogs.welcome(), 400); }
    },

    // abre unos datos (presentación nueva, archivo o copia guardada)
    load(data, meta) {
      meta = meta || {};
      if (TE().active) TE().end(true);
      if (PR.show && PR.show.active) PR.show.stop();
      if (!A.deck) {
        A.deck = new PR.Deck(data);
        A.deck.on('change', (info) => A.onChange(info));
        A.deck.selGetter = () => ({ cur: A.cur, sel: A.sel.slice(), scope: A.scope });
      } else A.deck.load(data);
      A.docId = meta.id || PR.uid('d');
      A.fileName = meta.fileName || '';
      // source: archivo en el que se guarda; origin: paquete de PowerPoint del que salió;
      // linked: archivo de una copia recuperada del navegador (hay que volver a abrirlo para guardar en él)
      A.source = meta.source || null;
      A.origin = meta.origin || null;
      A.external = !!(meta.external || meta.origin);
      A.linked = meta.linked || null;
      A.cur = PR.clamp(meta.cur || 0, 0, A.deck.slides.length - 1);
      A.sel = []; A.scope = null; A.cellSel = null; A.tool = null; A.painter = null;
      A.slideSel = new Set([A.deck.slide(A.cur).id]);
      if (A.view !== 'normal' && A.view !== 'sorter' && A.view !== 'outline') A.view = 'normal';
      PR.render.mediaURL && PR.editor.clearCache && PR.editor.clearCache();
      PR.chrome.onLoad();
      PR.thumbs.render();
      PR.editor.applyView();
      PR.editor.render();
      PR.chrome.loadNotes();
      A.selChanged();
      PR.files.loaded(meta);
      PR.editor.fitDeck();
    },

    // ------------------------------------------------------------ acceso al estado
    data() { return A.deck.data; },
    slide() { return A.view === 'master' ? A.masterSlide() : A.deck.slide(A.cur); },
    masterSlide() {
      const d = A.deck.data;
      if (!A._ms || A._ms.els !== d.master.els) A._ms = { id: '__master', layout: 'blank', els: d.master.els, anims: [], comments: [], notes: '', hideMaster: true };
      return A._ms;
    },
    el(id) { return O.el(A.slide(), id); },
    selEls() { const s = A.slide(); return A.sel.map((id) => O.el(s, id)).filter(Boolean); },
    one() { const e = A.selEls(); return e.length === 1 ? e[0] : null; },
    // tipo de selección (para las pestañas contextuales y los paneles)
    selKind() {
      const els = A.selEls();
      if (!els.length) return 'none';
      if (els.length > 1) return 'multi';
      const e = els[0];
      if (e.type === 'shape') return e.ph && e.ph.t === 'pic' ? 'shape' : 'shape';
      if (e.type === 'video' || e.type === 'audio') return 'media';
      return e.type;
    },
    hasText(el) { return !!el && ((el.type === 'shape' && !!el.tx && !(el.ph && el.ph.t === 'pic')) || el.type === 'table'); },
    inScope(id) { const r = O.find(A.slide().els, id); return !!r && (r.group ? r.group.id : null) === A.scope; },
    tx(label, fn, opts) { return A.deck.tx(label, fn, opts); },
    // aplica fn a cada elemento seleccionado (en una transacción)
    eachSel(label, fn, opts) {
      const ids = A.sel.slice();
      if (!ids.length) return false;
      A.tx(label, () => { const s = A.slide(); for (const id of ids) { const el = O.el(s, id); if (el) fn(el, s); } }, opts);
      return true;
    },

    // ------------------------------------------------------------ selección
    select(ids, opts) {
      opts = opts || {};
      ids = Array.from(new Set((ids || []).filter(Boolean)));
      const te = TE().active;
      if (te && !opts.keepText && !(ids.length === 1 && ids[0] === te.id)) TE().end();
      if (opts.scope !== undefined) A.scope = opts.scope;
      else if (A.scope && ids.some((id) => !A.inScope(id))) A.scope = null;
      A.sel = ids;
      if (!opts.keepCells) A.cellSel = null;
      A.focusArea = 'stage';
      A.selChanged();
    },
    selChanged() {
      PR.editor.drawOverlay();
      PR.chrome.selChanged();
      PR.panels.refresh();
    },
    setSlide(i, opts) {
      opts = opts || {};
      const n = A.deck.slides.length;
      i = PR.clamp(i | 0, 0, n - 1);
      if (A.view === 'master') { A.view = 'normal'; PR.editor.applyView(); }
      if (TE().active) TE().end();
      A.cur = i;
      if (!opts.keepSlideSel) A.slideSel = new Set([A.deck.slide(i).id]);
      A.sel = opts.sel || []; A.scope = null; A.cellSel = null;
      if (A.view === 'sorter' || A.view === 'notes') PR.editor.applyView();
      PR.editor.render();
      PR.thumbs.mark();
      if (opts.scroll !== false) PR.thumbs.scrollTo(i);
      PR.chrome.loadNotes();
      A.selChanged();
    },
    setView(v) {
      if (v === 'reading') { PR.show.start(A.cur, { windowed: true }); return; }
      if (TE().active) TE().end();
      A.view = v;
      A.sel = []; A.scope = null;
      PR.editor.applyView();
      PR.thumbs.render();
      PR.editor.render();
      PR.chrome.loadNotes();
      A.selChanged();
      PR.ribbon.show(v === 'master' ? 'Patrón' : PR.ribbon.current === 'Patrón' ? 'Inicio' : PR.ribbon.current);
    },
    setZoom(z) {
      A.zoom = z === 'fit' ? 'fit' : PR.clamp(+z || 1, 0.1, 4);
      PR.editor.layout();
      PR.editor.drawOverlay();
      PR.chrome.status();
    },

    // ------------------------------------------------------------ cambios en la presentación
    onChange(info) {
      const d = A.deck;
      if (info.undo || info.redo) {
        if (TE().active) TE().end(true);
        const s = info.sel;
        if (s) {
          A.cur = PR.clamp(s.cur || 0, 0, d.slides.length - 1);
          const sl = A.slide();
          A.sel = (s.sel || []).filter((id) => O.el(sl, id));
          A.scope = s.scope && O.el(sl, s.scope) ? s.scope : null;
        }
      }
      if (A.cur >= d.slides.length) A.cur = d.slides.length - 1;
      if (A.cur < 0) A.cur = 0;
      const sl = A.slide();
      A.sel = A.sel.filter((id) => O.el(sl, id));
      if (A.scope && !O.el(sl, A.scope)) A.scope = null;
      for (const id of Array.from(A.slideSel)) if (!d.slideById(id)) A.slideSel.delete(id);
      if (!A.slideSel.size || info.undo || info.redo) A.slideSel = new Set([d.slide(A.cur).id]);
      PR.files.dirty(info);
      if (info.silent) { PR.thumbs.update(info, true); return; }
      if (A.quiet) { PR.thumbs.update(info, true); PR.chrome.status(); PR.chrome.undoState(); return; }
      PR.editor.render();
      PR.thumbs.update(info);
      if (info.meta || info.struct || info.undo || info.redo) PR.chrome.onDeckMeta();
      PR.chrome.loadNotes(true);
      A.selChanged();
    },

    // ------------------------------------------------------------ órdenes
    run(cmd, arg) {
      const f = PR.cmds[cmd];
      if (!f) { console.warn('Orden desconocida:', cmd); return undefined; }
      try { return f(arg); }
      catch (e) { console.error(e); ui.toast('No se pudo completar la acción: ' + (e && e.message ? e.message : e)); }
      return undefined;
    },
    focusEditor() {
      if (PR.show && PR.show.active) return;
      if (TE().active) { TE().focus(); return; }
      const a = document.activeElement;
      if (!a || a === document.body || a.closest('#ribbon') || a.closest('#menubar') || a.closest('#popups')) PR.editor.focus();
    },

    // ------------------------------------------------------------ teclado
    bindKeys() {
      document.addEventListener('keydown', (e) => A.onKey(e));
      // Ctrl + rueda: zoom
      document.addEventListener('wheel', (e) => {
        if (!(e.ctrlKey || e.metaKey) || !e.target.closest || !e.target.closest('#workspace')) return;
        e.preventDefault();
        const z = A.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1);
        A.setZoom(Math.round(z * 100) / 100);
      }, { passive: false });
    },
    keyName(e) {
      let k = e.key;
      if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
      else if (/^Digit\d$/.test(e.code) && (e.ctrlKey || e.metaKey || e.altKey)) k = e.code.slice(5);
      else if (k.length === 1) k = k.toUpperCase();
      if (k === ' ') k = 'Space';
      return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && (k.length > 1 || /[A-Z0-9]/.test(k)) ? 'Shift+' : '') + k;
    },
    KEYS: {
      'Ctrl+Z': ['undo'], 'Ctrl+Y': ['redo'], 'Ctrl+Shift+Z': ['redo'], 'Ctrl+S': ['save'], 'Ctrl+Shift+S': ['saveAs'], F12: ['saveAs'],
      'Ctrl+O': ['open'], 'Ctrl+N': ['new'], 'Ctrl+M': ['newSlide'], 'Ctrl+D': ['dup'], 'Ctrl+P': ['print'], 'Ctrl+F': ['find'], 'Ctrl+H': ['replace'],
      'Ctrl+K': ['link'], 'Ctrl+B': ['bold'], 'Ctrl+I': ['italic'], 'Ctrl+U': ['underline'], 'Ctrl+T': ['fontDialog'],
      'Ctrl+E': ['align', 'c'], 'Ctrl+L': ['align', 'l'], 'Ctrl+R': ['align', 'r'], 'Ctrl+J': ['align', 'j'],
      'Ctrl+G': ['group'], 'Ctrl+Shift+G': ['ungroup'], 'Ctrl+]': ['fontStep', 1], 'Ctrl+[': ['fontStep', -1], 'Ctrl+>': ['fontStep', 1], 'Ctrl+<': ['fontStep', -1],
      'Ctrl+Space': ['clearFormat'], 'Ctrl+Shift+C': ['copyFormat'], 'Ctrl+Shift+V': ['pasteFormat'], 'Ctrl+Alt+V': ['pasteSpecial'],
      F5: ['showFromStart'], 'Shift+F5': ['showFromCurrent'], 'Alt+F5': ['showPresenter'], 'Alt+Q': ['palette'], F1: ['help'],
      'Ctrl+Alt+M': ['newComment'], 'Shift+F3': ['cycleCase'], 'Ctrl+=': ['sub'], 'Ctrl+Shift+=': ['sup'], 'Ctrl++': ['sup'],
      'Ctrl+Shift+N': ['newSlide'], 'Ctrl+Alt+N': ['newDeckWindow'], 'Ctrl+0': ['zoomFit'], 'Ctrl+1': ['zoom', 1], 'Ctrl+Shift+F': ['fontDialog'],
      'Alt+Shift+ArrowLeft': ['indent', -1], 'Alt+Shift+ArrowRight': ['indent', 1], 'Ctrl+Shift+L': ['bullets', '•'],
      F7: ['spelling'], 'Ctrl+F1': ['toggleRibbon'], 'Ctrl+Shift+H': ['hideSlide'],
    },
    onKey(e) {
      if (e.defaultPrevented) return;
      if (PR.show && PR.show.active) return;
      if (ui.dialogOpen() || ui.popupOpen()) return;
      const t = e.target;
      const te = TE().active;
      const inEditor = !!(te && TE().root && TE().root.contains(t));
      const inField = !inEditor && t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      const k = A.keyName(e);
      // palette, guardar y presentar funcionan en cualquier sitio
      if (['Alt+Q', 'Ctrl+S', 'Ctrl+Shift+S', 'F5', 'Shift+F5', 'Alt+F5', 'F12', 'Ctrl+P', 'Ctrl+O', 'Ctrl+N', 'F1', 'Ctrl+F1'].includes(k)) { e.preventDefault(); A.run(...A.KEYS[k]); return; }
      if (inField) return;
      if (t && t.closest && t.closest('#thumbs') && !inEditor) { if (PR.thumbs.onKey(e, k)) return; }
      const map = A.KEYS[k];
      if (inEditor) {
        // al escribir, la mayoría de atajos de formato van a la orden (no al formato del navegador)
        if (map && !['Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z'].includes(k) && !/^(Ctrl\+A|Ctrl\+C|Ctrl\+X|Ctrl\+V)$/.test(k)) { e.preventDefault(); A.run(...map); return; }
        if (k === 'Ctrl+Z' || k === 'Ctrl+Y' || k === 'Ctrl+Shift+Z') { e.preventDefault(); A.run(...map); return; }
        return; // el editor de texto se ocupa del resto
      }
      if (map) { e.preventDefault(); A.run(...map); return; }
      const sel = A.sel.length > 0;
      switch (k) {
        case 'Escape':
          if (A.tool) { A.run('tool', null); e.preventDefault(); return; }
          if (A.painter) { A.painter = null; PR.editor.cursor(); PR.ribbon.update(); e.preventDefault(); return; }
          if (PR.editor.crop) { PR.editor.endCrop(true); e.preventDefault(); return; }
          if (A.scope) { const g = A.scope; A.scope = null; A.select([g], { scope: null }); e.preventDefault(); return; }
          if (sel) { A.select([]); e.preventDefault(); }
          return;
        case 'Delete': case 'Backspace':
          if (sel) { e.preventDefault(); A.run('delete'); }
          return;
        case 'Ctrl+A': e.preventDefault(); A.run('selectAll'); return;
        case 'Tab': case 'Shift+Tab': e.preventDefault(); A.run('cycleSel', e.shiftKey ? -1 : 1); return;
        case 'Enter': case 'F2':
          if (A.cellSel) { e.preventDefault(); TE().begin(A.cellSel.id, { cell: [A.cellSel.r0, A.cellSel.c0], selectAll: true }); return; }
          if (sel && A.sel.length === 1 && A.hasText(A.one())) { e.preventDefault(); A.run('editText'); return; }
          if (sel && A.one() && A.one().type === 'group') { e.preventDefault(); const g = A.one(); A.select([g.els[0].id], { scope: g.id }); return; }
          if (!sel && k === 'Enter') { e.preventDefault(); A.run('newSlide'); }
          return;
        case 'PageDown': e.preventDefault(); A.setSlide(A.cur + 1); return;
        case 'PageUp': e.preventDefault(); A.setSlide(A.cur - 1); return;
        case 'Home': if (!sel) { e.preventDefault(); A.setSlide(0); } return;
        case 'End': if (!sel) { e.preventDefault(); A.setSlide(A.deck.slides.length - 1); } return;
        default: break;
      }
      const arrow = /^(Ctrl\+|Shift\+|Alt\+)*Arrow(Up|Down|Left|Right)$/.exec(k);
      if (arrow) {
        e.preventDefault();
        const dir = arrow[2];
        if (!sel) { if (dir === 'Up' || dir === 'Left') A.setSlide(A.cur - 1); else A.setSlide(A.cur + 1); return; }
        if (e.altKey && (dir === 'Left' || dir === 'Right') && !e.ctrlKey) { A.run('rotate', dir === 'Left' ? -15 : 15); return; }
        const step = e.ctrlKey || e.metaKey ? 1 : A.prefs.snap ? PR.cm2pt(A.prefs.gridCm) : 6;
        const dx = dir === 'Left' ? -step : dir === 'Right' ? step : 0, dy = dir === 'Up' ? -step : dir === 'Down' ? step : 0;
        A.run('nudge', { dx, dy });
        return;
      }
      // escribir con una forma seleccionada empieza a editar su texto (sustituye el que tenía)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && A.sel.length === 1 && A.hasText(A.one()) && A.one().type !== 'table') {
        e.preventDefault();
        TE().begin(A.sel[0], { selectAll: true });
        TE().insert(e.key);
      }
    },

    // ------------------------------------------------------------ portapapeles
    bindClipboard() {
      document.addEventListener('copy', (e) => A.onCopy(e, false));
      document.addEventListener('cut', (e) => A.onCopy(e, true));
      document.addEventListener('paste', (e) => A.onPaste(e));
    },
    clipTarget(e) {
      const t = e && e.target;
      if (ui.dialogOpen()) return null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || (t.isContentEditable && !(TE().root && TE().root.contains(t))))) return null;
      if (TE().active) return 'text';
      if ((t && t.closest && t.closest('#thumbs')) || A.focusArea === 'thumbs' || A.view === 'sorter') return 'slides';
      return 'els';
    },
    // datos que se copian: elementos (con sus medios) o diapositivas
    clipData(kind) {
      const d = A.deck.data;
      const media = {};
      const grab = (obj) => { const s = JSON.stringify(obj); for (const id of Object.keys(d.media)) if (s.includes('"' + id + '"')) media[id] = d.media[id]; };
      if (kind === 'slides') {
        const slides = d.slides.filter((s) => A.slideSel.has(s.id)).map((s) => PR.clone(s));
        if (!slides.length) return null;
        grab(slides);
        return { app: 'presentaciones', kind: 'slides', slides, media, theme: d.theme.id };
      }
      const els = A.selEls().map((el) => { const c = PR.clone(el); const ab = O.absBox(A.slide(), el.id); if (ab && c.type !== 'group') Object.assign(c, { x: ab.x, y: ab.y, rot: ab.rot }); return c; });
      if (!els.length) return null;
      grab(els);
      return { app: 'presentaciones', kind: 'els', els, media, from: A.slide().id };
    },
    onCopy(e, cut) {
      const kind = A.clipTarget(e);
      if (!kind || kind === 'text') { if (kind === 'text' && cut) setTimeout(() => TE().syncFromDom(), 0); return; }
      const data = A.clipData(kind);
      if (!data) return;
      e.preventDefault();
      A.clip = data;
      try {
        e.clipboardData.setData(MIME, JSON.stringify(data));
        const text = kind === 'slides' ? data.slides.map((s) => O.slideText(s)).join('\n\n') : data.els.map((el) => (el.tx ? T.plain(el.tx.paras) : '')).filter(Boolean).join('\n');
        e.clipboardData.setData('text/plain', text || ' ');
      } catch (err) { /* sin portapapeles del sistema */ }
      if (cut) A.run(kind === 'slides' ? 'delSlide' : 'delete');
    },
    async onPaste(e) {
      const kind = A.clipTarget(e);
      if (!kind) return;
      const cd = e.clipboardData;
      if (kind === 'text') { TE().onPaste(e); return; }
      e.preventDefault();
      let data = null;
      try { const raw = cd && cd.getData(MIME); if (raw) data = JSON.parse(raw); } catch (err) { data = null; }
      if (data && data.app === 'presentaciones') { A.pasteData(data, kind); return; }
      const files = cd ? Array.from(cd.files || []) : [];
      if (files.length) { PR.cmds.insertFiles(files); return; }
      const text = cd ? cd.getData('text/plain') : '';
      if (text) { A.pasteText(text); return; }
      if (A.clip) A.pasteData(A.clip, kind);
    },
    pasteData(data, kind) {
      const d = A.deck.data;
      if (data.kind === 'slides' && (kind === 'slides' || A.view === 'sorter')) {
        let ids = [];
        A.tx('Pegar diapositivas', () => {
          Object.assign(d.media, data.media || {});
          const copies = data.slides.map((s) => O.cloneSlide(s));
          d.slides.splice(A.cur + 1, 0, ...copies);
          ids = copies.map((c) => c.id);
        });
        A.slideSel = new Set(ids);
        A.setSlide(A.cur + 1, { keepSlideSel: true });
        return;
      }
      if (data.kind === 'slides') {
        // pegar diapositivas sobre el lienzo: se pegan detrás de la actual
        A.pasteData(data, 'slides');
        return;
      }
      if (data.kind === 'els') {
        let ids = [];
        const same = data.from === A.slide().id;
        A.tx('Pegar', () => {
          Object.assign(d.media, data.media || {});
          const s = A.slide();
          for (const src of data.els) {
            const c = O.cloneEl(src);
            delete c.ph;
            if (same) { c.x += 12; c.y += 12; }
            c.name = O.nextName(s, O.typeName(c));
            s.els.push(c);
            ids.push(c.id);
          }
        });
        A.select(ids);
        // para volver a pegar con otro desplazamiento
        if (same && A.clip === data) for (const el of data.els) { el.x += 12; el.y += 12; }
      }
    },
    pasteText(text) {
      const s = A.slide(), W = A.deck.size.w, H = A.deck.size.h;
      let id = null;
      // una URL de imagen o vídeo se inserta como tal
      if (/^https?:\/\/\S+\.(png|jpe?g|gif|webp|svg)(\?\S*)?$/i.test(text.trim())) { PR.cmds.insertImageURL(text.trim()); return; }
      if (PR.render.ytId(text.trim())) { PR.cmds.insertVideoURL(text.trim()); return; }
      A.tx('Pegar texto', () => {
        const lines = text.replace(/\r/g, '').split('\n');
        const tb = O.textBox(s, W * 0.2, H * 0.3, W * 0.6, '');
        tb.tx.paras = T.fromLines(lines);
        s.els.push(tb);
        id = tb.id;
      });
      A.select([id]);
    },
  });

  document.addEventListener('DOMContentLoaded', () => { A.init().catch((e) => { console.error(e); ui.alert('No se pudo iniciar la aplicación: ' + (e.message || e)); }); });
})();

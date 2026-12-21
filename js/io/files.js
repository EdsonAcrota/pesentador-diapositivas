/* Archivos: guardado automático en el .pptx abierto (disk.js y pptx-patch.js) y en el navegador (IndexedDB,
   con respaldo en localStorage), presentaciones recientes, historial de versiones, abrir (PowerPoint .pptx/.ppsx/.potx, copia completa .json, esquema
   .md/.txt e imágenes, que forman un álbum) y guardar (PowerPoint, plantilla, presentación con diapositivas
   o copia completa) en el mismo archivo cuando el navegador lo permite, o como descarga. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops;
  const A = () => PR.app;
  const CUR_KEY = 'pr.current';
  const AUTO_VERSION_MS = 10 * 60 * 1000;
  const MAX_AUTO_VERSIONS = 15;
  const r2 = (n) => Math.round(n * 100) / 100;
  const errText = (e) => (e && e.message ? e.message : String(e));
  const extOf = (name) => ((/\.([a-z0-9]+)$/i.exec(name || '') || [])[1] || '').toLowerCase();

  // ---------------------------------------------------------------- almacenamiento
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } },
  };
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
      // si IndexedDB no contesta (p. ej. algún navegador con archivos locales), se guarda en localStorage
      const t = setTimeout(() => resolve(null), 8000);
      const res = (v) => { clearTimeout(t); resolve(v); };
      try {
        if (!window.indexedDB) { res(null); return; }
        const rq = indexedDB.open('presentaciones', 1);
        rq.onupgradeneeded = () => { const d = rq.result; for (const s of ['meta', 'data', 'vmeta', 'vdata']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
        rq.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
    return dbp;
  }
  const reqP = (rq) => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
  const store = {
    async put(name, obj) {
      const d = await db();
      if (!d) { try { return LS.set('pr.' + name + '.' + obj.id, JSON.stringify(obj)); } catch (e) { return false; } }
      const tx = d.transaction(name, 'readwrite');
      tx.objectStore(name).put(obj);
      return new Promise((res) => { tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); });
    },
    async get(name, id) {
      const d = await db();
      if (!d) { try { return JSON.parse(LS.get('pr.' + name + '.' + id) || 'null'); } catch (e) { return null; } }
      return reqP(d.transaction(name).objectStore(name).get(id));
    },
    async all(name) {
      const d = await db();
      if (!d) {
        const out = [];
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('pr.' + name + '.')) { try { out.push(JSON.parse(localStorage.getItem(k))); } catch (e) { /* dañado */ } }
          }
        } catch (e) { /* sin almacenamiento */ }
        return out;
      }
      return reqP(d.transaction(name).objectStore(name).getAll());
    },
    async del(name, id) {
      const d = await db();
      if (!d) { LS.del('pr.' + name + '.' + id); return true; }
      const tx = d.transaction(name, 'readwrite');
      tx.objectStore(name).delete(id);
      return new Promise((res) => { tx.oncomplete = () => res(true); tx.onerror = () => res(false); });
    },
  };

  // ---------------------------------------------------------------- formatos
  const KINDS = {
    pptx: { ext: '.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', desc: 'Presentación de PowerPoint' },
    potx: { ext: '.potx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.template', desc: 'Plantilla de PowerPoint' },
    ppsx: { ext: '.ppsx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow', desc: 'Presentación con diapositivas de PowerPoint' },
    json: { ext: '.json', mime: 'application/json', desc: 'Copia completa de Presentaciones' },
  };
  const OPEN_ACCEPT = '.pptx,.pptm,.ppsx,.ppsm,.potx,.potm,.json,.md,.markdown,.txt,image/*';
  const isImage = (f) => /^image\//.test(f.type || '') || /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(f.name || '');
  async function decodeText(file) {
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.indexOf('�') >= 0) text = new TextDecoder('windows-1252').decode(buf);
    return text.replace(/^﻿/, '');
  }
  // esquema (# título, - viñeta, «Notas:») -> presentación
  function deckFromOutline(list, title) {
    const d = O.newDeck({ title: title || (list[0] && list[0].title) || 'Presentación sin título' });
    d.slides = [];
    list.forEach((it, k) => {
      const isTitle = k === 0 && it.lines.length <= 2;
      const layout = isTitle ? 'title' : it.section ? 'section' : it.lines.length ? 'content' : 'titleOnly';
      const s = O.addSlide(d, layout, d.slides.length);
      if (it.title) O.setTitle(d, s, it.title);
      if (it.lines.length) O.setBody(d, s, isTitle ? it.lines.map((x) => ({ lvl: 0, t: x.t })) : it.lines);
      if (it.notes) s.notes = it.notes;
    });
    if (!d.slides.length) d.slides.push(O.makeSlide(d, 'title'));
    return d;
  }
  // imágenes -> una diapositiva por imagen, centrada
  async function albumDeck(files) {
    const deck = new PR.Deck(O.newDeck({ title: files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : 'Álbum de fotografías', layout: 'blank' }));
    const d = deck.data;
    d.slides = [];
    const W = d.size.w, H = d.size.h;
    for (const f of files) {
      const url = PR.cmds && PR.cmds.prepImage ? await PR.cmds.prepImage(f) : await ui.readDataURL(f);
      const sz = (await ui.imageSize(url)) || { w: 800, h: 600 };
      const s = O.addSlide(d, 'blank', d.slides.length);
      const k = Math.min((W * 0.94) / sz.w, (H * 0.94) / sz.h);
      const w = sz.w * k, hh = sz.h * k;
      s.els.push(O.newEl('image', { src: deck.addMedia(url), x: r2((W - w) / 2), y: r2((H - hh) / 2), w: r2(w), h: r2(hh), alt: '' }, s));
    }
    if (!d.slides.length) d.slides.push(O.makeSlide(d, 'blank'));
    return d;
  }
  function blankDeck() {
    const d = O.newDeck({ theme: 'office' });
    try { const th = JSON.parse(LS.get('pr.defaultTheme') || 'null'); if (th && th.colors && th.fonts) d.theme = th; } catch (e) { /* tema dañado */ }
    return d;
  }

  const F = (PR.files = {
    diskVer: 0, diskTimer: null, writing: null, dropped: null,
    currentId: null, pending: false, timer: null, saving: null, lastVersion: 0, recent: [], warned: false,

    // ------------------------------------------------------------ guardado automático en el navegador
    async restore() {
      await F.refreshRecent();
      if (/^#nueva$/i.test(location.hash)) {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* archivo local */ }
        return null;
      }
      const id = LS.get(CUR_KEY);
      if (!id) return null;
      const rec = await store.get('data', id);
      if (!rec || !rec.data || !Array.isArray(rec.data.slides)) return null;
      const meta = (await store.get('meta', id)) || {};
      return { data: rec.data, meta: F.metaOf(meta, id) };
    },
    metaOf(meta, id) { return { id, fileName: meta.fileName || '', cur: meta.cur || 0, external: !!meta.external, linked: meta.handle && meta.handle.getFile ? { handle: meta.handle, name: meta.fileName } : null }; },
    // la aplicación avisa cuando abre unos datos
    loaded() {
      F.currentId = A().docId;
      clearTimeout(F.timer);
      F.pending = false;
      F.lastVersion = Date.now();
      clearTimeout(F.diskTimer);
      F.diskTimer = null;
      F.diskVer = A().deck.version;
      F.status();
    },
    dirty(info) {
      const a = A();
      // los ajustes que hace la aplicación al mostrar una diapositiva no son cambios del usuario
      if (info && info.silent && !F.changed(a.deck.version - 1)) F.diskVer = a.deck.version;
      F.pending = true;
      if (a.prefs.autosave === false) { F.status(); return; }
      F.scheduleDisk();
      F.status();
      clearTimeout(F.timer);
      F.timer = setTimeout(() => { F.saveNow(); }, 1200);
    },
    flush() {
      if (!A() || !A().deck || A().prefs.autosave === false) return;
      if (F.pending) F.saveNow();
      if (F.changed() && PR.disk.canAutosave(A().source)) F.saveDisk(true);
    },

    // ------------------------------------------------------------ guardado automático en el archivo abierto
    changed(ver) { return !!A().deck && (ver == null ? A().deck.version : ver) !== F.diskVer; },
    // ¿hay cambios que todavía no están en el archivo?
    unsaved() { const a = A(); return !!(a && a.deck && a.source && a.source.handle && (F.writing || F.changed())); },
    // indicador junto al título; lib = estado de la copia del navegador
    status(lib) {
      const a = A(), s = a.source, say = PR.chrome.setSaved;
      if (F.writing) return;
      if (s && s.handle) {
        const dirty = F.changed();
        if (s.paused) say('Sin guardar en el archivo · ' + s.paused, true);
        else if (dirty && s.lossy) say('Sin guardar en el archivo · Se perdería contenido de PowerPoint: pulsa Ctrl+S para decidir', true);
        else if (dirty) say(a.prefs.autosave !== false && PR.disk.canAutosave(s) ? 'Guardado pendiente…' : 'Cambios sin guardar · Ctrl+S');
        else say(s.saved ? 'Guardado en «' + s.name + '»' : PR.disk.canAutosave(s) && a.prefs.autosave !== false ? 'Autoguardado activo en «' + s.name + '»' : '');
        return;
      }
      if (a.linked) { say('Copia del navegador · Ctrl+S para volver a abrir «' + a.linked.name + '»'); return; }
      if (lib) say(lib + (a.fileName && !PR.android && /^Guardado/.test(lib) ? ' · el archivo no cambió' : ''), /^No se pudo/.test(lib));
      else say(F.pending ? (a.prefs.autosave === false ? 'Cambios sin guardar' : 'Cambios sin guardar…') : '');
    },
    scheduleDisk() {
      const a = A();
      if (F.diskTimer || F.writing || a.prefs.autosave === false || !F.changed() || !PR.disk.canAutosave(a.source)) return;
      // agrupa los cambios seguidos sin aplazar el guardado mientras se sigue escribiendo
      F.diskTimer = setTimeout(() => { F.diskTimer = null; F.saveDisk(true); }, 1500);
    },
    // guarda en el archivo abierto; las escrituras van siempre una detrás de otra
    async saveDisk(auto) {
      while (F.writing) await F.writing;
      const a = A();
      if (!F.changed() && !(a.source && a.source.paused)) { F.status(); return true; }
      if (!a.source || (auto && !PR.disk.canAutosave(a.source))) return false;
      clearTimeout(F.diskTimer);
      F.diskTimer = null;
      const src = a.source, wasLossy = src.lossy;
      const job = F.writeDisk(src, auto);
      F.writing = job;
      let ok = false;
      try { ok = await job; } finally {
        if (F.writing === job) F.writing = null;
        F.status();
      }
      // el indicador es corto: el motivo y cómo seguir se muestran completos una vez
      if (auto && a.source === src && src.paused) ui.toast('No se guardó en «' + src.name + '». ' + src.paused + ' Tus cambios siguen en pantalla.', 9000);
      else if (auto && a.source === src && src.lossy && !wasLossy) ui.toast('Este cambio haría perder contenido de PowerPoint en «' + src.name + '», así que no se guardó en el archivo. Pulsa Ctrl+S para decidir.', 9000);
      // lo que se editó durante la escritura necesita otra
      if (ok) F.scheduleDisk();
      return ok;
    },
    async writeDisk(src, auto) {
      const a = A(), id = a.docId, say = (t) => PR.chrome.setSaved(t);
      const mine = () => a.docId === id && a.source === src;
      try {
        if (!auto) src.paused = '';
        say('Guardando en «' + src.name + '»…');
        await PR.disk.authorize(src, () => say('Autoriza la escritura en el aviso del navegador'));
        await PR.disk.check(src);
        say('Guardando en «' + src.name + '»…');
        const ver = a.deck.version, org = a.origin, r = await F.build(extOf(src.name), org);
        const fresh = r.losses.filter((x) => !src.accepted.has(x));
        src.lossy = false;
        if (fresh.length) {
          if (auto) { src.lossy = true; return false; }
          const v = await F.askLoss(src.name, fresh);
          if (v === 'as') { setTimeout(() => F.saveAs('pptx'), 0); }
          if (v !== 'ok') { src.lossy = true; return false; }
          fresh.forEach((x) => src.accepted.add(x));
        }
        await PR.disk.write(src, r.blob);
        src.saved = true;
        if (mine()) {
          F.diskVer = ver;
          if (r.full && a.origin === org) { a.origin = null; a.external = false; }
        }
        return true;
      } catch (e) {
        console.warn(e);
        src.paused = errText(e);
        if (!auto) ui.alert(errText(e) + '\n\nTus cambios siguen en pantalla.', 'No se pudo guardar «' + src.name + '»');
        return false;
      }
    },
    // contenido del archivo: sobre el paquete original si se conserva -> {blob, losses, full}
    async build(fmt, org) {
      const a = A(), d0 = a.deck.data;
      const d = Object.assign({}, d0, { props: Object.assign({}, d0.props, { modified: new Date().toISOString(), author: (d0.props && d0.props.author) || (org ? '' : a.prefs.author) || '' }) });
      if (fmt === 'json') return { blob: new Blob([JSON.stringify(d)], { type: KINDS.json.mime }), losses: [] };
      let warns = [];
      const r = await PR.pptx.save(d, org, Object.assign({ kind: fmt, onWarnings: (w) => { warns = w || []; } }, PR.exporter ? PR.exporter.pptxHooks(d) : {}));
      r.warns = warns;
      return r;
    },
    askLoss(name, losses) {
      return new Promise((res) => {
        let v = null;
        ui.dialog({
          title: 'Se perdería contenido de «' + name + '»', width: 520,
          body: h('div', h('p.dlg-msg', 'Para guardar estos cambios en el mismo archivo hay que sustituir contenido de PowerPoint que esta aplicación no puede mantener:'), h('ul', ...losses.map((x) => h('li', x))), h('p.dlg-msg', 'Con «Guardar como…» el archivo original queda intacto. También puedes deshacer el cambio con Ctrl+Z.')),
          buttons: [{ label: 'Cancelar' }, { label: 'Guardar en el original', danger: true, action: () => { v = 'ok'; } }, { label: 'Guardar como…', primary: true, action: () => { v = 'as'; } }],
          onClose: () => res(v),
        });
      });
    },
    // antes de cambiar de presentación: termina de guardar la actual
    async leave() {
      F.flush();
      if (F.saving) await F.saving;
      const a = A();
      while (F.writing) await F.writing;
      if (a.prefs.autosave !== false && a.source && F.changed() && PR.disk.canAutosave(a.source)) await F.saveDisk(true);
      if (!F.unsaved()) return true;
      if (F.pending || a.prefs.autosave === false) await F.saveNow();
      return ui.confirm('Los últimos cambios no están guardados en «' + a.source.name + '». Quedan solo en la copia del navegador (Archivo › Recientes).', { title: 'Cambios sin guardar en el archivo', ok: 'Continuar', cancel: 'Volver' });
    },
    async saveNow() {
      const a = A();
      if (!a || !a.deck) return false;
      clearTimeout(F.timer);
      if (F.saving) await F.saving;
      F.pending = false;
      const id = (F.currentId = a.docId);
      const d = a.deck.data;
      const meta = { id, title: d.title || 'Presentación sin título', modified: new Date().toISOString(), slides: d.slides.length, fileName: a.fileName || '', cur: a.cur, external: a.external, handle: (a.source && a.source.handle) || (a.linked && a.linked.handle) || null };
      F.status('Guardando…');
      const job = (async () => {
        const ok1 = await store.put('data', { id, data: d });
        // el acceso al archivo se recuerda para volver a abrirlo tras recargar (el navegador pedirá permiso otra vez)
        const ok2 = await store.put('meta', meta).catch(() => store.put('meta', Object.assign({}, meta, { handle: null })));
        if (ok1 !== false) LS.set(CUR_KEY, id);
        return ok1 !== false && ok2 !== false;
      })();
      F.saving = job;
      let ok = false;
      try { ok = await job; } catch (e) { ok = false; }
      F.saving = null;
      if (!F.pending) F.status(ok ? 'Guardado en este navegador' : 'No se pudo guardar en el navegador');
      if (!ok && !F.warned) { F.warned = true; ui.toast('No se pudo guardar en el almacenamiento del navegador (quizá esté lleno). Guarda una copia con Ctrl+S.', 8000); }
      if (ok && Date.now() - F.lastVersion > AUTO_VERSION_MS && a.deck.undoStack.length) {
        F.lastVersion = Date.now();
        F.saveVersion('Versión automática', true).catch(() => {});
      }
      F.refreshRecent();
      return ok;
    },

    // ------------------------------------------------------------ recientes
    async refreshRecent() {
      try { F.recent = (await store.all('meta')).filter(Boolean).sort((x, y) => String(y.modified).localeCompare(String(x.modified))); } catch (e) { F.recent = []; }
      return F.recent;
    },
    recentList() { return F.recent.filter((m) => m.id !== F.currentId); },
    async openRecent(id) {
      if (id === F.currentId || !(await F.leave())) return;
      const rec = await store.get('data', id);
      if (!rec || !rec.data) { ui.toast('No se encontró la presentación.'); F.refreshRecent(); return; }
      const meta = (await store.get('meta', id)) || {};
      A().load(rec.data, F.metaOf(meta, id));
      LS.set(CUR_KEY, id);
      F.refreshRecent();
      ui.toast('Se abrió «' + (rec.data.title || 'Presentación') + '».');
    },
    async forget(id) {
      await store.del('data', id);
      await store.del('meta', id);
      for (const v of await store.all('vmeta')) if (v && v.docId === id) { await store.del('vmeta', v.id); await store.del('vdata', v.id); }
      await F.refreshRecent();
    },

    // ------------------------------------------------------------ nueva presentación
    async newDoc(data) {
      const a = A();
      if (!(await F.leave())) return false;
      a.load(data || blankDeck(), { fileName: '' });
      // las plantillas y las presentaciones creadas con IA se guardan enseguida
      if (data) await F.saveNow();
      a.focusEditor();
      return true;
    },

    // ------------------------------------------------------------ abrir
    async open() {
      let files = null, handle = null;
      if (!PR.android && window.showOpenFilePicker) {
        try {
          const hs = await window.showOpenFilePicker({
            multiple: true,
            types: [
              { description: 'Presentaciones', accept: { [KINDS.pptx.mime]: ['.pptx', '.pptm'], [KINDS.ppsx.mime]: ['.ppsx', '.ppsm'], [KINDS.potx.mime]: ['.potx', '.potm'], 'application/json': ['.json'], 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } },
              { description: 'Imágenes (álbum de fotografías)', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp'] } },
            ],
          });
          files = await Promise.all(hs.map((x) => x.getFile()));
          if (hs.length === 1) handle = hs[0];
        } catch (e) {
          if (e && e.name === 'AbortError') { A().focusEditor(); return; }
          files = null;
        }
      }
      if (!files) {
        const picked = await ui.pickFile(OPEN_ACCEPT, true);
        files = picked && picked.length ? picked : null;
      }
      if (!files) { A().focusEditor(); return; }
      if (files.length > 1 && files.every(isImage)) { await F.openImages(files); return; }
      await F.openFile(files[0], handle);
    },
    async openImages(files) {
      try {
        ui.toast('Creando el álbum…', 2000);
        const d = await albumDeck(files);
        await F.newDoc(d);
        ui.toast(files.length + ' imágenes, una en cada diapositiva.');
      } catch (e) { console.error(e); ui.alert('No se pudieron abrir las imágenes: ' + errText(e), 'Abrir'); }
    },
    async openDropped(file) {
      const d = F.dropped;
      F.dropped = null;
      const handle = d && d.file === file ? await d.handle : null;
      return F.openFile(file, handle && handle.kind === 'file' ? handle : null);
    },
    async openFile(file, handle) {
      if (!(await F.leave())) return;
      const name = file.name || 'presentación';
      const ext = extOf(name);
      ui.toast('Abriendo «' + name + '»…', 2500);
      try {
        // si se vuelve a elegir el mismo archivo hay que leer lo que se acaba de guardar
        if (handle) file = await handle.getFile();
        const data = await F.parseFile(file);
        const warns = data.warnings || [];
        delete data.warnings;
        // las plantillas se abren como una presentación nueva
        const keep = /^(pptx|pptm|ppsx|ppsm|json)$/.test(ext);
        const origin = data.origin || null;
        if (origin) origin.kind = PR.disk.direct(name) ? ext : /^pot/.test(ext) ? 'potx' : 'pptx';
        const source = keep && handle ? PR.disk.source(handle, file) : null;
        A().load(data, { fileName: keep ? name : '', source, origin });
        await F.saveNow();
        let msg = 'Se abrió «' + name + '».' + (PR.disk.canAutosave(source) && A().prefs.autosave !== false ? ' Los cambios se guardarán en este mismo archivo.' : '');
        if (ext === 'potm') msg += ' Las macros no se conservan.';
        if (origin && origin.hidden) msg += ' ' + (origin.hidden === 1 ? 'Hay un objeto que aquí no se ve' : 'Hay ' + origin.hidden + ' objetos que aquí no se ven') + ', pero se conserva' + (origin.hidden === 1 ? '' : 'n') + ' en el archivo.';
        if (warns.length) { msg += ' ' + warns.length + (warns.length === 1 ? ' aviso' : ' avisos') + ' al importar (detalles en la consola del navegador).'; console.warn('Avisos al importar «' + name + '»:\n- ' + warns.join('\n- ')); }
        ui.toast(msg, warns.length || (origin && origin.hidden) ? 7000 : 4000);
      } catch (e) {
        console.error(e);
        ui.alert('No se pudo abrir «' + name + '».\n' + errText(e), 'Abrir archivo');
      }
    },
    // lee un archivo y devuelve los datos de la presentación sin abrirla (también para reutilizar diapositivas)
    async parseFile(file) {
      const name = file.name || '', ext = extOf(name), type = file.type || '';
      if (/^(pptx|pptm|ppsx|ppsm|potx|potm)$/.test(ext)) {
        const data = await PR.pptx.read(await file.arrayBuffer());
        if (/^pot/.test(ext)) data.title = 'Presentación sin título';
        return data;
      }
      if (/^(ppt|pps|pot)$/.test(ext)) throw new Error('El formato antiguo de PowerPoint (.' + ext + ') no es compatible. Ábrelo en PowerPoint o LibreOffice y guárdalo como .pptx.');
      if (ext === 'odp') throw new Error('Las presentaciones de LibreOffice (.odp) todavía no se pueden abrir. Guárdala como .pptx desde LibreOffice Impress y vuelve a abrirla.');
      if (ext === 'key') throw new Error('Los archivos de Keynote no se pueden abrir. Expórtalo como PowerPoint (.pptx) desde Keynote.');
      if (ext === 'pdf') throw new Error('Los PDF no se pueden editar. Si tienes la presentación original, ábrela en su formato (.pptx).');
      if (ext === 'json') {
        let obj;
        try { obj = JSON.parse(await decodeText(file)); } catch (e) { throw new Error('El archivo .json no es válido.'); }
        const d = obj && obj.deck && Array.isArray(obj.deck.slides) ? obj.deck : obj;
        if (!d || !Array.isArray(d.slides)) throw new Error('El archivo .json no es una presentación de este programa.');
        return d;
      }
      if (/^(md|markdown|txt|text)$/.test(ext) || /^text\/(plain|markdown)/.test(type)) {
        const text = await decodeText(file);
        const list = PR.dialogs.parseOutline(text);
        if (!list.length) throw new Error('El archivo no tiene texto con el que crear diapositivas.');
        return deckFromOutline(list, name.replace(/\.[^.]+$/, ''));
      }
      if (isImage(file)) return albumDeck([file]);
      // sin extensión conocida: se mira el contenido
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      if (head[0] === 0x50 && head[1] === 0x4b) return PR.pptx.read(await file.arrayBuffer());
      if (head[0] === 0x7b) { try { const obj = JSON.parse(await decodeText(file)); if (obj && Array.isArray(obj.slides)) return obj; } catch (e) { /* no es JSON */ } }
      throw new Error('El archivo no tiene un formato reconocido. Se pueden abrir archivos .pptx, .ppsx, .potx, .json, .md, .txt e imágenes.');
    },

    // ------------------------------------------------------------ guardar
    async save() {
      const a = A(), ext = extOf(a.fileName);
      if (PR.textedit.active) PR.textedit.syncFromDom();
      // (los .json también se guardan en su archivo, pero solo con Ctrl+S)
      if (a.source && a.source.handle && (PR.disk.direct(a.source.name) || ext === 'json')) return F.saveDisk(false);
      if (a.linked) return F.reopenDialog();
      // sin acceso directo a los archivos (Firefox, Safari): se descarga con el mismo nombre
      if ((PR.android || !window.showSaveFilePicker) && /^(pptx|json)$/.test(ext)) return F.write(ext, null, a.fileName);
      return F.saveAs('pptx');
    },
    // copia recuperada tras recargar la página: el archivo hay que abrirlo otra vez para poder escribir en él
    reopenDialog() {
      const a = A(), l = a.linked;
      return new Promise((res) => {
        let v = null;
        ui.dialog({
          title: 'Volver a abrir «' + l.name + '»', width: 520,
          body: h('p.dlg-msg', 'Al recargar o cerrar la página, el navegador deja de dar acceso al archivo. Esta es la copia que quedó en el navegador.\n\nVuelve a abrir el archivo para seguir guardando en él. Si esta copia tiene cambios que no llegaron al archivo, seguirá en Archivo › Recientes.'),
          buttons: [{ label: 'Cancelar' }, { label: 'Guardar como…', action: () => { v = 'as'; } }, { label: 'Volver a abrir', primary: true, action: () => { v = 'open'; } }],
          onClose: () => res(v),
        });
      }).then(async (v) => {
        if (v === 'as') return F.saveAs('pptx');
        if (v !== 'open') return false;
        try {
          await PR.disk.authorize({ handle: l.handle });
          await F.openFile(await l.handle.getFile(), l.handle);
          return true;
        } catch (e) { ui.alert(errText(PR.disk.explain(e)).replace('para no perder los cambios', 'para guardar esta copia').replace(/Pulsa Ctrl\+S.*/, 'Usa Archivo › Abrir para elegirlo de nuevo.'), 'No se pudo abrir «' + l.name + '»'); return false; }
      });
    },
    async saveAs(fmt) {
      fmt = KINDS[fmt] ? fmt : 'pptx';
      const a = A(), d = a.deck.data, K = KINDS[fmt];
      const base = PR.safeName(a.fileName ? a.fileName.replace(/\.[^.]+$/, '') : d.title === 'Presentación sin título' ? 'Presentación' : d.title);
      let handle = null;
      if (!PR.android && window.showSaveFilePicker) {
        try { handle = await window.showSaveFilePicker({ suggestedName: base + K.ext, types: [{ description: K.desc, accept: { [K.mime]: [K.ext] } }] }); }
        catch (e) { if (e && e.name === 'AbortError') return false; handle = null; }
      }
      // elegir el mismo archivo es guardar en él, con las mismas comprobaciones
      if (handle && a.source && a.source.handle && handle.isSameEntry && (await handle.isSameEntry(a.source.handle)) && extOf(handle.name) === fmt) return F.saveDisk(false);
      while (F.writing) await F.writing;
      const ver = a.deck.version, id = a.docId;
      const ok = await F.write(fmt, handle, handle ? handle.name : base + K.ext);
      if (ok && (fmt === 'pptx' || fmt === 'json') && a.docId === id) {
        a.fileName = handle ? handle.name : base + K.ext;
        a.source = handle ? Object.assign(PR.disk.source(handle, await handle.getFile()), { saved: true }) : null;
        a.linked = null;
        if (ok.full) { a.origin = null; a.external = false; }
        if (handle) F.diskVer = ver;
        F.scheduleDisk();
        await F.saveNow();
        F.status();
      }
      return !!ok;
    },
    // escribe un archivo nuevo (el que eligió el usuario) o lo descarga; devuelve lo que se escribió
    async write(fmt, handle, name) {
      const a = A();
      PR.chrome.setSaved('Guardando el archivo…');
      try {
        const org = a.origin;
        const r = await F.build(fmt, org), warns = r.warns || [];
        const losses = r.losses.concat(fmt !== 'json' && !org && a.external && !PR.android ? ['Esta copia del navegador ya no incluye la plantilla ni los diseños originales del archivo de PowerPoint. Para conservarlos, vuelve a abrir el archivo original.'] : []);
        if (losses.length && !(await ui.confirm('El archivo nuevo no tendrá todo lo que tenía el original:\n\n• ' + losses.join('\n• '), { title: 'Guardar «' + name + '»', ok: 'Guardar de todos modos' }))) { F.status(); return null; }
        if (handle) {
          const w = await handle.createWritable();
          try { await w.write(r.blob); await w.close(); } catch (e) { try { await w.abort(); } catch (e2) { /* ya se cerró */ } throw e; }
        } else if (PR.android) {
          if (!(await PR.android.save(r.blob, name))) { F.status(); return null; }
        } else ui.download(r.blob, name);
        if (warns.length) console.warn('Avisos al guardar «' + name + '»:\n- ' + warns.join('\n- '));
        ui.toast(((handle || PR.android) ? 'Guardado en «' + name + '».' : 'Se descargó «' + name + '».') + (warns.length ? ' ' + warns.length + (warns.length === 1 ? ' aviso' : ' avisos') + ' (detalles en la consola).' : ''), warns.length ? 6000 : 3000);
        F.status(handle || PR.android ? 'Guardado' : 'Descarga iniciada');
        return r;
      } catch (e) {
        console.error(e);
        PR.chrome.setSaved('No se pudo guardar', true);
        ui.alert('No se pudo guardar «' + name + '»: ' + errText(PR.disk.explain(e)), 'Guardar');
        return null;
      }
    },

    // ------------------------------------------------------------ versiones
    async saveVersion(name, auto) {
      if (F.pending || !F.currentId) await F.saveNow();
      const d = A().deck.data;
      const id = PR.uid('v');
      await store.put('vdata', { id, data: d });
      await store.put('vmeta', { id, docId: F.currentId, name: name || 'Versión', date: new Date().toISOString(), slides: d.slides.length, title: d.title, auto: !!auto });
      if (auto) {
        const autos = (await F.listVersions()).filter((v) => v.auto);
        for (const v of autos.slice(MAX_AUTO_VERSIONS)) await F.deleteVersion(v.id);
      }
      return id;
    },
    async listVersions() { return (await store.all('vmeta')).filter((v) => v && v.docId === F.currentId).sort((x, y) => String(y.date).localeCompare(String(x.date))); },
    async loadVersion(id) { const r = await store.get('vdata', id); return r ? r.data : null; },
    async deleteVersion(id) { await store.del('vmeta', id); await store.del('vdata', id); },
    async restoreVersion(id) {
      const data = await F.loadVersion(id);
      if (!data) { ui.toast('No se encontró la versión.'); return; }
      await F.saveVersion('Antes de restaurar', true);
      const a = A();
      while (F.writing) await F.writing;
      a.load(PR.clone(data), { id: F.currentId, fileName: a.fileName, source: a.source, origin: a.origin, external: a.external, linked: a.linked, cur: a.cur });
      F.diskVer = -1;
      F.scheduleDisk();
      await F.saveNow();
      ui.toast('Versión restaurada. La anterior se guardó como «Antes de restaurar».', 5000);
    },
    async versionsDialog() {
      if (F.pending || !F.currentId) await F.saveNow();
      const fmt = (iso) => { try { return new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(iso); } };
      const list = h('div.ver-list', { role: 'list' });
      const prev = h('div.ver-prev', h('p.muted.small', 'Elige una versión para ver sus diapositivas.'));
      let close = null, selId = null;
      async function select(v, row) {
        selId = v.id;
        for (const r of list.children) r.classList.toggle('on', r === row);
        const data = await F.loadVersion(v.id);
        if (selId !== v.id) return;
        if (!data) { prev.replaceChildren(h('p.muted.small', 'No se pudo leer esta versión.')); return; }
        const dd = PR.Deck.normalize(PR.clone(data));
        const ths = dd.slides.slice(0, 12).map((s, i) => { const t = h('div.ver-th', { title: 'Diapositiva ' + (i + 1), style: { width: '132px', height: PR.round(132 * dd.size.h / dd.size.w, 1) + 'px' } }); t.innerHTML = PR.render.thumb(dd, s, 132); return t; });
        prev.replaceChildren(h('div.ver-ths', ...ths), dd.slides.length > 12 ? h('p.muted.small', 'Y ' + (dd.slides.length - 12) + ' diapositivas más.') : null);
      }
      async function fill() {
        const vs = await F.listVersions();
        list.replaceChildren();
        if (!vs.length) list.appendChild(h('p.muted.small', 'Todavía no hay versiones. Se guarda una automáticamente cada 10 minutos de trabajo, y puedes guardar otra cuando quieras.'));
        for (const v of vs) {
          const restore = h('button.btn.small', { type: 'button', title: 'Vuelve a esta versión (la actual se guarda antes)', onclick: (e) => { e.stopPropagation(); close(); F.restoreVersion(v.id); } }, 'Restaurar');
          const copy = h('button.btn.small', { type: 'button', title: 'Abre esta versión como una presentación nueva', onclick: async (e) => {
            e.stopPropagation();
            const data = await F.loadVersion(v.id);
            if (!data) return;
            close();
            const dd = PR.clone(data);
            dd.title = (dd.title || 'Presentación') + ' (versión)';
            F.newDoc(dd);
          } }, 'Abrir copia');
          const del = h('button.btn.small.icon-only', { type: 'button', title: 'Eliminar esta versión', 'aria-label': 'Eliminar esta versión', onclick: async (e) => { e.stopPropagation(); await F.deleteVersion(v.id); fill(); } }, ui.icon('trash', 14));
          const row = h('div.ver-row', { role: 'listitem', tabindex: '0' },
            h('div.ver-info', h('b', v.name || 'Versión'), h('span.muted.small', fmt(v.date) + ' · ' + v.slides + (v.slides === 1 ? ' diapositiva' : ' diapositivas') + (v.auto ? ' · automática' : ''))),
            h('div.ver-btns', restore, copy, del));
          row.addEventListener('click', () => select(v, row));
          row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === row) select(v, row); });
          list.appendChild(row);
        }
      }
      const saveBtn = h('button.btn', { type: 'button', onclick: async () => {
        const name = await ui.prompt('Nombre de la versión', 'Versión del ' + fmt(new Date().toISOString()), { title: 'Guardar versión', ok: 'Guardar' });
        if (name == null) return;
        await F.saveVersion(name.trim() || 'Versión', false);
        ui.toast('Versión guardada.');
        fill();
      } }, ui.icon('plus', 14), ' Guardar versión ahora');
      close = ui.dialog({ title: 'Historial de versiones', width: 760, body: h('div.ver-dlg', h('div.ver-side', saveBtn, list), prev), buttons: [{ label: 'Cerrar', primary: true }] });
      await fill();
    },
  });
})();

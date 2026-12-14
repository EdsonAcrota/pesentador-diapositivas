/* Modelo de la presentación: datos, transacciones con deshacer/rehacer y almacén de medios.
   Cada transacción compara una «instantánea» (JSON de cada diapositiva y del resto de la presentación)
   antes y después de los cambios: deshacer restaura la instantánea anterior. Las cadenas que no cambian
   se comparten entre instantáneas, así que el historial ocupa poco. Las imágenes y vídeos se guardan
   aparte (media) y los elementos solo guardan su identificador. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const MAX_UNDO = 200;

  class Deck {
    constructor(data) {
      this.ls = {};
      this.undoStack = [];
      this.redoStack = [];
      this.version = 0;
      this.selGetter = null;
      this.load(data || PR.ops.newDeck());
    }
    on(ev, fn) { (this.ls[ev] = this.ls[ev] || []).push(fn); return () => { this.ls[ev] = (this.ls[ev] || []).filter((f) => f !== fn); }; }
    emit(ev, x) { for (const f of (this.ls[ev] || []).slice()) { try { f(x); } catch (e) { if (typeof console !== 'undefined') console.error(e); } } }

    load(data) {
      this.data = Deck.normalize(data);
      this.snap = null;
      this.snap = this.snapshot();
      this.undoStack = [];
      this.redoStack = [];
      this.dirty = false;
      this.version++;
      this.emit('load');
    }
    get slides() { return this.data.slides; }
    get theme() { return this.data.theme; }
    get size() { return this.data.size; }
    slide(i) { return this.data.slides[i] || null; }
    slideById(id) { return this.data.slides.find((s) => s.id === id) || null; }
    indexOf(id) { return this.data.slides.findIndex((s) => s.id === id); }

    // ------------------------------------------------------------ instantáneas
    snapshot() {
      const d = this.data, prev = this.snap;
      const rest = {};
      for (const k in d) if (k !== 'slides' && k !== 'media') rest[k] = d[k];
      const meta = JSON.stringify(rest);
      const ids = d.slides.map((s) => s.id);
      const slides = d.slides.map((s) => JSON.stringify(s));
      if (prev) {
        const old = new Map();
        prev.ids.forEach((id, i) => old.set(id, prev.slides[i]));
        for (let i = 0; i < slides.length; i++) { const p = old.get(ids[i]); if (p === slides[i]) slides[i] = p; }
      }
      return { meta: prev && prev.meta === meta ? prev.meta : meta, ids, slides };
    }
    static diff(a, b) {
      const out = { meta: a.meta !== b.meta, struct: a.ids.length !== b.ids.length || a.ids.some((id, i) => id !== b.ids[i]), slides: new Set() };
      const old = new Map();
      a.ids.forEach((id, i) => old.set(id, a.slides[i]));
      b.ids.forEach((id, i) => { if (old.get(id) !== b.slides[i]) out.slides.add(id); });
      out.any = out.meta || out.struct || out.slides.size > 0;
      return out;
    }
    restore(snap, fresh) {
      const cur = this.snap;
      const d = JSON.parse(snap.meta);
      const byId = new Map(this.data.slides.map((s) => [s.id, s]));
      const curStr = new Map();
      cur.ids.forEach((id, i) => curStr.set(id, cur.slides[i]));
      d.slides = snap.ids.map((id, i) => (!fresh && curStr.get(id) === snap.slides[i] && byId.get(id)) || JSON.parse(snap.slides[i]));
      d.media = this.data.media;
      const info = Deck.diff(cur, snap);
      this.data = d;
      this.snap = snap;
      return info;
    }

    // ------------------------------------------------------------ transacciones
    // opts: {merge: clave para unir cambios seguidos (escribir), sel: selección tras el cambio}
    tx(label, fn, opts) {
      if (this.inTx) return fn();
      const selBefore = this.selGetter ? this.selGetter() : null;
      this.inTx = true;
      let r;
      try { r = fn(); }
      catch (e) { this.inTx = false; this.restore(this.snap, true); this.version++; this.emit('change', { label, abort: true, meta: true, struct: true, slides: new Set(this.data.slides.map((s) => s.id)), any: true }); throw e; }
      this.inTx = false;
      this.commit(label, opts, selBefore);
      return r;
    }
    commit(label, opts, selBefore) {
      opts = opts || {};
      const before = this.snap, after = this.snapshot();
      const info = Deck.diff(before, after);
      if (!info.any) return null;
      this.snap = after;
      const now = Date.now(), top = this.undoStack[this.undoStack.length - 1];
      const selAfter = this.selGetter ? this.selGetter() : null;
      if (opts.merge && top && top.merge === opts.merge && now - top.t < 2500 && !this.redoStack.length) { top.after = after; top.t = now; top.selAfter = selAfter; }
      else {
        this.undoStack.push({ label, before, after, merge: opts.merge || null, t: now, selBefore, selAfter });
        if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
      }
      this.redoStack = [];
      this.dirty = true;
      this.version++;
      info.label = label;
      this.emit('change', info);
      return info;
    }
    // cambios que no se pueden deshacer por separado (ajustes automáticos del tamaño del texto…)
    silent(fn) {
      fn();
      const after = this.snapshot();
      const info = Deck.diff(this.snap, after);
      this.snap = after;
      const top = this.undoStack[this.undoStack.length - 1];
      if (top && info.any) top.after = after;
      if (info.any) { this.version++; info.silent = true; this.emit('change', info); }
    }
    canUndo() { return this.undoStack.length > 0; }
    canRedo() { return this.redoStack.length > 0; }
    undo() {
      const e = this.undoStack.pop();
      if (!e) return null;
      const info = this.restore(e.before);
      this.redoStack.push(e);
      this.dirty = true; this.version++;
      this.emit('change', Object.assign(info, { label: e.label, undo: true, sel: e.selBefore }));
      return e;
    }
    redo() {
      const e = this.redoStack.pop();
      if (!e) return null;
      const info = this.restore(e.after);
      this.undoStack.push(e);
      this.dirty = true; this.version++;
      this.emit('change', Object.assign(info, { label: e.label, redo: true, sel: e.selAfter }));
      return e;
    }
    // ------------------------------------------------------------ medios (imágenes, vídeo y audio)
    addMedia(dataURL) {
      const media = this.data.media;
      const key = 'm' + PR.hash(dataURL);
      if (!media[key]) media[key] = dataURL;
      return key;
    }
    media(id) { return this.data.media[id] || (/^(data:|https?:|blob:)/.test(id || '') ? id : null); }
    // quita los medios que ya no se usan (ni en la presentación ni en el historial)
    gcMedia() {
      const used = JSON.stringify(Object.assign({}, this.data, { media: null }));
      const hist = this.undoStack.concat(this.redoStack);
      for (const id of Object.keys(this.data.media)) {
        if (used.includes('"' + id + '"')) continue;
        if (hist.some((e) => e.before.slides.some((s) => s.includes(id)) || e.after.slides.some((s) => s.includes(id)) || e.before.meta.includes(id))) continue;
        delete this.data.media[id];
      }
    }
    toJSON() { return this.data; }

    // ------------------------------------------------------------ normalización de datos de cualquier origen
    static normalize(d) {
      d = d && typeof d === 'object' ? d : {};
      d.v = 1;
      d.app = 'presentaciones';
      if (typeof d.title !== 'string') d.title = 'Presentación sin título';
      if (!d.size || !(d.size.w > 0) || !(d.size.h > 0)) d.size = { w: 960, h: 540, id: '16:9' };
      if (!d.theme || !d.theme.colors) d.theme = PR.themes.build((d.theme && d.theme.id) || 'office');
      if (!d.theme.fonts) d.theme.fonts = { mj: 'Calibri Light', mn: 'Calibri' };
      if (!d.master || typeof d.master !== 'object') d.master = { els: [] };
      if (!Array.isArray(d.master.els)) d.master.els = [];
      d.footer = Object.assign({ date: false, dateFixed: '', dateFmt: 'long', num: false, text: '', show: false, skipTitle: true }, d.footer || {});
      if (!Array.isArray(d.sections)) d.sections = [];
      if (!d.media || typeof d.media !== 'object') d.media = {};
      d.props = Object.assign({ author: '', subject: '', keywords: '', created: new Date().toISOString(), modified: new Date().toISOString() }, d.props || {});
      d.show = Object.assign({ loop: false, kiosk: false, noAnim: false, noTrans: false, useTimings: true, presenter: true, pen: '#e81123', laser: '#ff2a2a', from: null, to: null, custom: null, lang: 'es-ES' }, d.show || {});
      if (!Array.isArray(d.customShows)) d.customShows = [];
      if (!Array.isArray(d.slides) || !d.slides.length) d.slides = [PR.ops.makeSlide(d, 'title')];
      const ids = new Set();
      for (const s of d.slides) {
        if (!s.id || ids.has(s.id)) s.id = PR.uid('s');
        ids.add(s.id);
        if (!Array.isArray(s.els)) s.els = [];
        if (!Array.isArray(s.anims)) s.anims = [];
        if (!Array.isArray(s.comments)) s.comments = [];
        if (typeof s.notes !== 'string') s.notes = '';
        if (!s.layout) s.layout = 'blank';
        Deck.normEls(s.els);
      }
      Deck.normEls(d.master.els);
      // secciones que apuntan a diapositivas que ya no existen
      d.sections = d.sections.filter((x) => x && ids.has(x.from));
      return d;
    }
    static normEls(els) {
      for (const el of els) {
        if (!el.id) el.id = PR.uid('e');
        for (const k of ['x', 'y', 'w', 'h']) if (typeof el[k] !== 'number' || !isFinite(el[k])) el[k] = k === 'w' || k === 'h' ? 100 : 0;
        if (el.tx && !Array.isArray(el.tx.paras)) el.tx.paras = PR.text.empty();
        if (el.type === 'group') Deck.normEls(el.els || (el.els = []));
        if (el.type === 'table' && el.tbl) {
          for (const row of el.tbl.rows || []) for (const c of row.cells || []) { if (!c.tx) c.tx = { paras: PR.text.empty() }; if (!Array.isArray(c.tx.paras)) c.tx.paras = PR.text.empty(); }
        }
      }
    }
  }
  PR.Deck = Deck;
})(typeof window !== 'undefined' ? window : globalThis);

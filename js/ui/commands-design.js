/* Órdenes de diseño (temas, colores, fuentes, fondos y tamaño de diapositiva), transiciones y animaciones,
   y el generador de «Ideas de diseño»: propone distribuciones distintas del contenido de la diapositiva
   (imagen a un lado, imagen de fondo, banda de color, tarjetas, proceso…) que se aplican con un clic. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, O = PR.ops, T = PR.text, TH = PR.themes;
  const A = () => PR.app, D = () => PR.dialogs;
  const C = (PR.cmds = PR.cmds || {});
  const slide = () => A().slide();
  const r2 = (v) => PR.round(v, 2);

  // ---------------------------------------------------------------- temas
  C.theme = (id) => { A().tx('Tema', () => O.applyTheme(A().deck.data, id)); };
  C.themeColors = (id) => { A().tx('Colores del tema', () => O.applyColors(A().deck.data, id)); };
  C.themeFonts = (id) => { A().tx('Fuentes del tema', () => O.applyFonts(A().deck.data, id)); };
  C.bgStyle = (i) => { const b = TH.BG_STYLES[i]; if (b) A().tx('Estilo de fondo', () => O.applyBgStyle(A().deck.data, b.f)); };
  C.customColors = () => D().customColors();
  C.defaultTheme = () => {
    try { localStorage.setItem('pr.defaultTheme', JSON.stringify(A().deck.theme)); ui.toast('Las presentaciones nuevas usarán este tema.'); } catch (e) { ui.toast('No se pudo guardar el tema.'); }
  };
  C.themeFromFile = async () => {
    const f = await ui.pickFile('.pptx,.potx,.thmx');
    if (!f) return;
    try {
      const th = await PR.pptx.readTheme(f);
      if (!th) { ui.toast('El archivo no tiene un tema.'); return; }
      A().tx('Tema desde archivo', () => {
        const t = A().deck.data.theme;
        if (th.colors) { t.colors = Object.assign({}, t.colors, th.colors); t.colorsId = 'custom'; }
        if (th.fonts) { t.fonts = Object.assign({}, t.fonts, th.fonts); t.fontsId = 'custom'; }
        if (th.name) t.name = th.name;
      });
      ui.toast('Colores y fuentes de «' + f.name + '» aplicados.');
    } catch (e) { console.error(e); ui.toast('No se pudo leer el tema del archivo.'); }
  };
  C.slideSize = async (id) => {
    const a = A(), d = a.deck.data, z = TH.size(id);
    if (!z || (z.w === d.size.w && z.h === d.size.h)) return;
    let mode = 'fit';
    const sameAR = Math.abs(z.w / z.h - d.size.w / d.size.h) < 0.01;
    const hasContent = d.slides.some((s) => s.els.some((e) => !e.ph || !T.isEmpty((e.tx && e.tx.paras) || [])));
    if (!sameAR && hasContent) {
      mode = await C.choose('Vas a cambiar a un tamaño de diapositiva nuevo. ¿Quieres maximizar el tamaño del contenido o reducirlo para asegurarte de que quepa en la diapositiva?', [['fit', 'Asegurar ajuste'], ['max', 'Maximizar']], 'Tamaño de diapositiva');
      if (!mode) return;
    }
    C.applySize(z.w, z.h, sameAR ? 'scale' : mode);
  };
  C.applySize = (w, hh, mode) => {
    const a = A();
    if (PR.textedit.active) PR.textedit.end();
    a.tx('Tamaño de diapositiva', () => O.setSize(a.deck.data, PR.round(w, 2), PR.round(hh, 2), mode));
    PR.editor.fitDeck();
    PR.thumbs.render();
  };
  C.slideSizeDialog = () => D().slideSize();
  C.formatBackground = () => PR.panels.toggle('bg');
  C.designer = () => PR.panels.toggle('designer');
  // fondo de las diapositivas elegidas (o de todas); null = el del tema
  C.setBackground = (fill, all) => {
    const a = A(), d = a.deck.data;
    if (a.view === 'master') { a.tx('Fondo', () => { if (fill) O.applyBgStyle(a.deck.data, fill); }); return; }
    const ids = all ? d.slides.map((s) => s.id) : slideIds();
    a.tx(all ? 'Aplicar fondo a todas' : 'Fondo', () => { for (const id of ids) { const s = a.deck.slideById(id); if (s) s.bg = fill ? PR.clone(fill) : null; } }, { merge: all ? null : 'bg:' + ids.join() });
  };
  C.hideBgGraphics = (on) => { const ids = slideIds(); A().tx('Ocultar gráficos de fondo', () => { for (const id of ids) { const s = A().deck.slideById(id); if (s) { if (on) s.hideMaster = true; else delete s.hideMaster; } } }); };

  // ---------------------------------------------------------------- transiciones
  function slideIds() {
    const a = A(), d = a.deck.data;
    const ids = d.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
    const cur = d.slides[a.cur] && d.slides[a.cur].id;
    if (cur && !ids.includes(cur)) ids.push(cur);
    return ids;
  }
  const eachSlide = (label, fn, opts) => { const ids = slideIds(); A().tx(label, () => { for (const id of ids) { const s = A().deck.slideById(id); if (s) fn(s); } }, opts); };
  const preview = () => setTimeout(() => { if (PR.show && PR.show.previewTrans) PR.show.previewTrans(); }, 60);
  C.transition = (fx) => {
    const def = PR.anim.def('trans', fx);
    eachSlide('Transición', (s) => {
      if (fx === 'none' || !def) { s.trans = null; return; }
      const old = s.trans || {};
      s.trans = { fx, dur: old.fx === fx && old.dur ? old.dur : def.dur || 1 };
      if (def.dirs) s.trans.dir = def.dirs.includes(old.dir) ? old.dir : def.dirs[0];
    });
    if (fx !== 'none') preview();
  };
  C.transDir = (dir) => { eachSlide('Opciones de efectos', (s) => { if (s.trans) s.trans.dir = dir; }); preview(); };
  C.transDur = (v) => eachSlide('Duración de la transición', (s) => { if (s.trans) s.trans.dur = PR.clamp(+v || 0.01, 0.01, 59); }, { merge: 'transDur' });
  C.transApplyAll = () => {
    const a = A(), cur = a.deck.slide(a.cur);
    a.tx('Aplicar a todas', () => { for (const s of a.deck.data.slides) { s.trans = cur.trans ? PR.clone(cur.trans) : null; if (cur.advance) s.advance = PR.clone(cur.advance); else delete s.advance; } });
    ui.toast('Transición aplicada a todas las diapositivas.', 1800);
  };
  const setAdv = (s, k, v) => { const adv = Object.assign({}, s.advance || {}); if (v == null) delete adv[k]; else adv[k] = v; if (Object.keys(adv).length) s.advance = adv; else delete s.advance; };
  C.advanceClick = () => { const on = !(A().deck.slide(A().cur).advance && A().deck.slide(A().cur).advance.click === false); eachSlide('Avanzar al hacer clic', (s) => setAdv(s, 'click', on ? false : null)); };
  C.advanceAfterToggle = () => { const cur = A().deck.slide(A().cur); const on = !(cur.advance && cur.advance.after != null); eachSlide('Avanzar después de', (s) => setAdv(s, 'after', on ? 5 : null)); };
  C.advanceAfter = (v) => eachSlide('Avanzar después de', (s) => setAdv(s, 'after', PR.clamp(+v || 0, 0, 86399)), { merge: 'advAfter' });
  C.previewTrans = () => PR.show.previewTrans();

  // ---------------------------------------------------------------- animaciones
  // las animaciones sobre las que actúan las órdenes: la elegida en el panel o la última de cada objeto seleccionado
  function curAnims() {
    const a = A(), s = slide();
    const list = s.anims || [];
    if (a.animSel) { const m = list.find((x) => x.id === a.animSel); if (m && (!a.sel.length || a.sel.includes(m.el))) return [m.id]; }
    const out = [];
    for (const id of a.sel) { const l = list.filter((x) => x.el === id); if (l.length) out.push(l[l.length - 1].id); }
    return out;
  }
  C.curAnims = curAnims;
  const eachAnim = (label, fn, opts) => {
    const ids = curAnims();
    if (!ids.length) { ui.toast('Selecciona un objeto animado.'); return false; }
    A().tx(label, () => { const s = slide(); for (const id of ids) { const m = s.anims.find((x) => x.id === id); if (m) fn(m, s); } }, opts);
    PR.panels.refresh();
    return true;
  };
  const paraCount = (el) => (el && el.tx ? el.tx.paras.filter((p) => T.paraText(p).trim()).length : 0);
  function freshAnim(s, elId, kind, fx) {
    const def = PR.anim.def(kind, fx);
    const o = { dur: PR.anim.defaultDur(kind, fx) };
    if (def && def.dirs) o.dir = def.dirs[0];
    const el = O.el(s, elId);
    // los cuadros de viñetas se animan por párrafo
    if ((kind === 'in' || kind === 'out') && el && el.ph && el.ph.t === 'body' && paraCount(el) > 1) { o.byPara = true; o.paras = el.tx.paras.length; }
    return o;
  }
  const previewAnims = () => setTimeout(() => { if (PR.show && PR.show.previewAnim) PR.show.previewAnim(true); }, 60);
  C.animSet = (x) => {
    const a = A(), ids = a.sel.slice();
    if (!ids.length) { ui.toast('Selecciona el objeto que quieres animar.'); return; }
    let custom = null;
    a.tx(x ? 'Animación' : 'Quitar animación', () => {
      const s = slide();
      if (!x) { s.anims = s.anims.filter((m) => !ids.includes(m.el)); return; }
      for (const id of ids) {
        const list = s.anims.filter((m) => m.el === id);
        const o = freshAnim(s, id, x.kind, x.fx);
        if (list.length) {
          const m = list[list.length - 1];
          m.kind = x.kind; m.fx = x.fx; m.dur = o.dur;
          if (o.dir) m.dir = o.dir; else delete m.dir;
          if (o.byPara) { m.byPara = true; m.paras = o.paras; } else if (x.kind !== 'in' && x.kind !== 'out') { delete m.byPara; delete m.paras; }
          delete m.amt; delete m.rev; if (x.fx !== 'custom') delete m.pts;
          if (x.fx === 'custom') custom = m.id;
        } else { const m = O.addAnim(s, id, x.kind, x.fx, o); if (x.fx === 'custom') custom = m.id; }
      }
    });
    PR.panels.refresh();
    if (custom) { C.drawAnimPath(custom); return; }
    if (x) previewAnims();
  };
  C.animAdd = (x) => {
    const a = A(), ids = a.sel.slice();
    if (!ids.length) { ui.toast('Selecciona el objeto que quieres animar.'); return; }
    let last = null;
    a.tx('Agregar animación', () => { const s = slide(); for (const id of ids) last = O.addAnim(s, id, x.kind, x.fx, freshAnim(s, id, x.kind, x.fx)); });
    a.animSel = last && last.id;
    PR.panels.refresh();
    if (x.fx === 'custom' && last) { C.drawAnimPath(last.id); return; }
    previewAnims();
  };
  // trayectoria personalizada: se dibuja con el ratón
  C.drawAnimPath = (animId) => {
    C.tool({ kind: 'shape', shape: 'scribble', animPath: animId });
    ui.toast('Dibuja la trayectoria arrastrando el ratón desde el objeto.', 3500);
  };
  C.finishAnimPath = (animId, pts) => {
    if (pts.length < 2) return;
    const step = Math.max(1, Math.floor(pts.length / 120));
    const keep = pts.filter((p, i) => i % step === 0 || i === pts.length - 1);
    const p0 = keep[0];
    A().tx('Trayectoria personalizada', () => {
      const m = slide().anims.find((x) => x.id === animId);
      if (m) { m.pts = keep.map((p) => [PR.round(p.x - p0.x, 1), PR.round(p.y - p0.y, 1)]); m.kind = 'path'; m.fx = 'custom'; }
    });
    previewAnims();
  };
  C.animRemove = (id) => {
    const a = A();
    const ids = typeof id === 'string' ? [id] : curAnims();
    if (!ids.length) return;
    a.tx('Quitar animación', () => { const s = slide(); s.anims = s.anims.filter((m) => !ids.includes(m.id)); });
    if (ids.includes(a.animSel)) a.animSel = null;
    PR.panels.refresh();
  };
  C.animDir = (dir) => { if (eachAnim('Opciones de efectos', (m) => { m.dir = dir; })) previewAnims(); };
  C.animDur = (v) => eachAnim('Duración', (m) => { m.dur = PR.clamp(+v || 0, 0, 59); }, { merge: 'animDur' });
  C.animDelay = (v) => eachAnim('Retraso', (m) => { m.delay = PR.clamp(+v || 0, 0, 59); if (!m.delay) delete m.delay; }, { merge: 'animDelay' });
  C.animStart = (v) => eachAnim('Inicio', (m) => { m.start = v; });
  C.animTrigger = (elId) => eachAnim('Desencadenar', (m) => { if (elId) m.trig = elId; else delete m.trig; });
  C.animByPara = (on) => eachAnim('Opciones de efectos', (m, s) => { const el = O.el(s, m.el); if (on && el && el.tx) { m.byPara = true; m.paras = el.tx.paras.length; } else { delete m.byPara; delete m.paras; } });
  C.animRev = () => eachAnim('Invertir trayectoria', (m) => { if (m.rev) delete m.rev; else m.rev = true; });
  C.animRepeat = (v) => eachAnim('Repetir', (m) => { if (!v || v === 1) delete m.rep; else m.rep = v; });
  C.animMove = (dir) => {
    const ids = curAnims();
    if (!ids.length) return;
    A().tx('Reordenar animación', () => {
      const s = slide();
      const order = dir < 0 ? ids : ids.slice().reverse();
      for (const id of order) {
        const i = s.anims.findIndex((m) => m.id === id), j = i + dir;
        if (i < 0 || j < 0 || j >= s.anims.length) continue;
        const t = s.anims[i]; s.anims[i] = s.anims[j]; s.anims[j] = t;
      }
    });
    PR.panels.refresh();
  };
  C.animAmount = async () => {
    const ids = curAnims();
    const m = ids.length && slide().anims.find((x) => x.id === ids[0]);
    if (!m) return;
    const label = m.fx === 'spin' ? 'Grados de giro' : m.fx === 'growShrink' ? 'Tamaño (%)' : 'Transparencia (%)';
    const def = m.fx === 'spin' ? 360 : m.fx === 'growShrink' ? 150 : 75;
    const v = await ui.prompt(label, String(m.amt != null ? m.amt : def), { title: 'Cantidad' });
    const n = PR.num(v);
    if (n == null) return;
    eachAnim('Cantidad', (x) => { x.amt = n; });
  };
  C.animPane = () => PR.panels.toggle('anim');
  C.animPainter = () => {
    const a = A();
    if (a.animPainter) { a.animPainter = null; PR.editor.cursor(); PR.ribbon.update(); return; }
    const el = a.one(), s = slide();
    const list = el ? (s.anims || []).filter((m) => m.el === el.id) : [];
    if (!list.length) { ui.toast('Selecciona un objeto animado.'); return; }
    a.animPainter = list.map((m) => PR.clone(m));
    PR.editor.cursor();
    PR.ribbon.update();
    ui.toast('Haz clic en el objeto al que quieres copiar la animación.', 2500);
  };
  C.applyAnimPainter = (id) => {
    const a = A(), list = a.animPainter;
    if (!list) return;
    a.tx('Copiar animación', () => {
      const s = slide();
      s.anims = s.anims.filter((m) => m.el !== id);
      for (const m of list) s.anims.push(Object.assign(PR.clone(m), { id: PR.uid('a'), el: id }));
    });
    a.animPainter = null;
    PR.editor.cursor();
    a.select([id]);
    PR.panels.refresh();
  };
  C.previewAnim = () => PR.show.previewAnim();

  // ---------------------------------------------------------------- ideas de diseño
  const DS = (PR.designer = {});
  const isTitlePh = (e) => e.ph && (e.ph.t === 'title' || e.ph.t === 'ctrTitle');
  const isBodyPh = (e) => e.ph && (e.ph.t === 'body' || e.ph.t === 'subTitle') && e.tx;
  // contenido de la diapositiva: título, texto, imágenes y el resto
  function parts(s) {
    const title = s.els.find(isTitlePh) || null;
    const bodies = s.els.filter((e) => isBodyPh(e) && !T.isEmpty(e.tx.paras));
    const body = bodies[0] || null;
    const pics = s.els.filter((e) => e.type === 'image' || (e.type === 'video' && !e.embed));
    const other = s.els.filter((e) => e !== title && !bodies.includes(e) && !pics.includes(e) && !(e.ph && (!e.tx || T.isEmpty(e.tx.paras))));
    const bullets = body ? body.tx.paras.filter((p) => T.paraText(p).trim() && !(p.lvl > 0)) : [];
    return { title, body, bodies, pics, other, bullets };
  }
  const box = (el, x, y, w, hh) => Object.assign(el, { x: r2(x), y: r2(y), w: r2(w), h: r2(hh), rot: 0 });
  const coverCrop = (pic, w, hh, sz) => {
    const ra = sz ? sz.w / sz.h : pic.w / pic.h, rb = w / hh;
    if (ra > rb) { const fw = rb / ra; return { l: (1 - fw) / 2, r: (1 - fw) / 2, t: 0, b: 0 }; }
    const fh = ra / rb;
    return { l: 0, r: 0, t: (1 - fh) / 2, b: (1 - fh) / 2 };
  };
  const fullAspect = (pic) => { const c = pic.crop || {}; const fw = 1 - (c.l || 0) - (c.r || 0), fh = 1 - (c.t || 0) - (c.b || 0); return { w: pic.w / (fw || 1), h: pic.h / (fh || 1) }; };
  const setTextColor = (el, c) => { if (el && el.tx) { el.tx.c = c; for (const p of el.tx.paras) for (const r of p.runs) if (r.c && !/^#fff/i.test(r.c)) delete r.c; } };
  const shape = (s, props) => { const el = O.newEl('shape', Object.assign({ line: null }, props), s); el.tx.paras = T.empty(); return el; };
  // variantes de la diapositiva: [{n, s}]
  DS.ideas = function (d, src) {
    const W = d.size.w, H = d.size.h;
    const out = [];
    const make = (n, fn) => {
      const s = PR.clone(src);
      const p = parts(s);
      try { if (fn(s, p) !== false) out.push({ n, s }); } catch (e) { console.warn('Idea de diseño', n, e); }
    };
    const P = parts(src);
    const titleOnly = !P.body && !P.pics.length;
    const kind = TH.layout(src.layout).kind;
    if (P.pics.length) {
      for (const side of ['r', 'l']) {
        make(side === 'r' ? 'Imagen a la derecha' : 'Imagen a la izquierda', (s, p) => {
          const pic = p.pics[0], half = W * 0.46, px = side === 'r' ? W - half : 0;
          const fa = fullAspect(pic);
          box(pic, px, 0, half, H);
          pic.crop = coverCrop(pic, half, H, fa);
          delete pic.shape; pic.line = null;
          const tx = side === 'r' ? W * 0.06 : half + W * 0.05, tw = W - half - W * 0.11;
          if (p.title) box(p.title, tx, H * 0.1, tw, H * 0.22);
          if (p.body) box(p.body, tx, H * 0.36, tw, H * 0.54);
          p.pics.slice(1).forEach((q, i) => box(q, tx + i * 70, H * 0.82, 60, 60 * q.h / q.w));
        });
      }
      make('Imagen de fondo', (s, p) => {
        const pic = p.pics[0];
        const fa = fullAspect(pic);
        box(pic, 0, 0, W, H);
        pic.crop = coverCrop(pic, W, H, fa);
        delete pic.shape; pic.line = null; delete pic.fx;
        s.els.splice(s.els.indexOf(pic), 1);
        const veil = shape(s, { shape: 'rect', x: 0, y: 0, w: W, h: H, fill: { t: 'solid', c: '#000000', a: 0.45 } });
        veil.name = 'Velo';
        s.els.unshift(pic, veil);
        if (p.title) { box(p.title, W * 0.08, H * (p.body ? 0.18 : 0.36), W * 0.84, H * 0.22); setTextColor(p.title, '#ffffff'); }
        if (p.body) { box(p.body, W * 0.08, H * 0.42, W * 0.84, H * 0.48); setTextColor(p.body, '#ffffff'); }
      });
      if (P.pics.length >= 2 && P.pics.length <= 6) make('Mosaico de imágenes', (s, p) => {
        const n = p.pics.length, top = p.title ? H * 0.26 : H * 0.06, gap = 10;
        const cols = n <= 3 ? n : Math.ceil(n / 2), rows = n <= 3 ? 1 : 2;
        const cw = (W * 0.88 - gap * (cols - 1)) / cols, ch = (H * 0.94 - top - gap * (rows - 1)) / rows;
        if (p.title) box(p.title, W * 0.06, H * 0.06, W * 0.88, H * 0.16);
        if (p.body) { const i = s.els.indexOf(p.body); s.els.splice(i, 1); }
        p.pics.forEach((q, i) => { const fa = fullAspect(q); box(q, W * 0.06 + (i % cols) * (cw + gap), top + Math.floor(i / cols) * (ch + gap), cw, ch); q.crop = coverCrop(q, cw, ch, fa); delete q.shape; });
        return !p.body;
      });
    }
    if (kind === 'title' || titleOnly) {
      make('Fondo de color', (s, p) => { s.bg = { t: 'solid', c: 'acc1' }; s.hideMaster = true; setTextColor(p.title, '#ffffff'); for (const b of p.bodies) setTextColor(b, '#ffffff'); });
      make('Degradado', (s, p) => { s.bg = { t: 'grad', ang: 135, stops: [{ p: 0, c: 'acc1' }, { p: 1, c: 'acc2' }] }; s.hideMaster = true; setTextColor(p.title, '#ffffff'); for (const b of p.bodies) setTextColor(b, '#ffffff'); });
      make('Bloque lateral', (s, p) => {
        const band = shape(s, { shape: 'rect', x: 0, y: 0, w: W * 0.36, h: H, fill: { t: 'solid', c: 'acc1' } });
        band.name = 'Banda';
        s.els.unshift(band);
        s.hideMaster = true;
        if (p.title) { box(p.title, W * 0.42, H * 0.3, W * 0.52, H * 0.26); p.title.tx.va = 'b'; for (const q of p.title.tx.paras) q.al = 'l'; }
        for (const b of p.bodies) { box(b, W * 0.42, H * 0.6, W * 0.52, H * 0.18); for (const q of b.tx.paras) q.al = 'l'; }
      });
      make('Marco', (s, p) => {
        const fr = shape(s, { shape: 'rect', x: W * 0.05, y: H * 0.08, w: W * 0.9, h: H * 0.84, fill: { t: 'none' }, line: { c: 'acc1', w: 3 } });
        fr.name = 'Marco';
        s.els.unshift(fr);
        if (p.title) { box(p.title, W * 0.12, H * 0.28, W * 0.76, H * 0.26); for (const q of p.title.tx.paras) q.al = 'c'; }
        for (const b of p.bodies) { box(b, W * 0.12, H * 0.58, W * 0.76, H * 0.16); for (const q of b.tx.paras) q.al = 'c'; }
      });
    }
    if (P.body && !P.pics.length) {
      make('Banda de color', (s, p) => {
        const band = shape(s, { shape: 'rect', x: 0, y: 0, w: W * 0.34, h: H, fill: { t: 'solid', c: 'acc1' } });
        band.name = 'Banda';
        s.els.unshift(band);
        s.hideMaster = true;
        if (p.title) { box(p.title, W * 0.04, H * 0.12, W * 0.27, H * 0.76); p.title.tx.va = 'm'; setTextColor(p.title, '#ffffff'); }
        box(p.body, W * 0.39, H * 0.12, W * 0.55, H * 0.76);
        p.body.tx.va = 'm';
      });
      if (P.bullets.length >= 2 && P.bullets.length <= 6) {
        make('Tarjetas', (s, p) => {
          const items = p.bullets.map((q) => T.paraText(q).trim());
          const n = items.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols), gap = 16;
          const top = p.title ? H * 0.3 : H * 0.1;
          const cw = (W * 0.88 - gap * (cols - 1)) / cols, ch = Math.min(H * 0.6, (H * 0.92 - top - gap * (rows - 1)) / rows);
          s.els.splice(s.els.indexOf(p.body), 1);
          items.forEach((t, i) => {
            const card = O.newEl('shape', { shape: 'roundRect', adj: [8], x: r2(W * 0.06 + (i % cols) * (cw + gap)), y: r2(top + Math.floor(i / cols) * (ch + gap)), w: r2(cw), h: r2(ch), fill: { t: 'solid', c: ['acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6'][i % 6] }, line: null }, s);
            card.tx.paras = T.mk(t, { sz: n > 3 ? 18 : 20 });
            card.tx.paras[0].al = 'c';
            card.tx.c = 'auto';
            card.name = 'Tarjeta ' + (i + 1);
            s.els.push(card);
          });
          if (p.title) box(p.title, W * 0.06, H * 0.06, W * 0.88, H * 0.18);
        });
        make('Proceso', (s, p) => {
          const items = p.bullets.map((q) => ({ t: T.paraText(q).trim() }));
          const i = s.els.indexOf(p.body);
          const g = PR.smart.build('chevron', items, { x: W * 0.06, y: H * 0.36, w: W * 0.88, h: H * 0.36 }, s);
          s.els.splice(i, 1, g);
        });
        make('Lista numerada', (s, p) => {
          const items = p.bullets.map((q) => ({ t: T.paraText(q).trim() }));
          const i = s.els.indexOf(p.body);
          const g = PR.smart.build('numbered', items, { x: W * 0.08, y: H * 0.28, w: W * 0.84, h: H * 0.64 }, s);
          s.els.splice(i, 1, g);
        });
      }
      make('Título destacado', (s, p) => {
        if (!p.title) return false;
        box(p.title, W * 0.06, H * 0.08, W * 0.88, H * 0.18);
        for (const q of p.title.tx.paras) q.al = 'l';
        const ln = O.newEl('line', { shape: 'line', x: r2(W * 0.06), y: r2(H * 0.28), w: r2(W * 0.18), h: 0, line: { c: 'acc1', w: 4 } }, s);
        ln.name = 'Línea de acento';
        s.els.push(ln);
        box(p.body, W * 0.06, H * 0.34, W * 0.88, H * 0.56);
      });
      if (P.bullets.length === 1) make('Cita destacada', (s, p) => {
        const q = O.newEl('shape', { shape: 'rect', txb: true, fill: { t: 'none' }, line: null, x: r2(W * 0.06), y: r2(H * 0.08), w: 120, h: 120 }, s);
        q.tx.paras = T.mk('“', { sz: 140, c: 'acc1', f: 'Georgia' });
        q.name = 'Comillas';
        s.els.push(q);
        box(p.body, W * 0.14, H * 0.3, W * 0.76, H * 0.42);
        for (const r of p.body.tx.paras) { r.al = 'l'; r.bu = { t: 'none' }; for (const run of r.runs) { run.sz = 32; run.i = true; } }
        if (p.title) box(p.title, W * 0.14, H * 0.76, W * 0.76, H * 0.14);
      });
    }
    return out.slice(0, 8);
  };
  // aplica una idea a la diapositiva actual
  DS.apply = function (idea) {
    const a = A();
    if (PR.textedit.active) PR.textedit.end();
    const id = a.deck.slide(a.cur).id;
    a.tx('Ideas de diseño', () => {
      const s = a.deck.slideById(id);
      const v = idea.s;
      s.els = PR.clone(v.els);
      s.bg = v.bg ? PR.clone(v.bg) : null;
      if (v.hideMaster) s.hideMaster = true; else delete s.hideMaster;
      const ids = new Set(O.allEls(s.els).map((e) => e.id));
      s.anims = (s.anims || []).filter((m) => ids.has(m.el));
    });
    a.select([]);
  };
})();

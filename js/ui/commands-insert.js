/* Órdenes para insertar contenido (imágenes, iconos, tablas, gráficos, SmartArt, zoom, vínculos, campos,
   símbolos, WordArt, capturas, vídeo y audio) y las herramientas contextuales de imagen, tabla, gráfico y
   multimedia. Si la diapositiva tiene un marcador de contenido vacío, lo insertado ocupa su lugar. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops, T = PR.text, TH = PR.themes;
  const A = () => PR.app, TE = () => PR.textedit, D = () => PR.dialogs;
  const C = (PR.cmds = PR.cmds || {});
  const slide = () => A().slide();
  const W = () => A().deck.size.w, H = () => A().deck.size.h;
  const r2 = (v) => PR.round(v, 2);
  const isEmptyPh = (e) => !!e && !!e.ph && (!e.tx || T.isEmpty(e.tx.paras));
  const firstRp = (cell) => { const p = cell && cell.tx && cell.tx.paras && cell.tx.paras[0]; return p && p.runs[0] ? T.rp(p.runs[0]) : {}; };

  // ---------------------------------------------------------------- dónde va lo insertado
  // marcador elegido con sus botones, o un marcador de contenido vacío (para imágenes, tablas, gráficos…)
  function target(s, kind) {
    let ph = null;
    const pt = C._phTarget;
    C._phTarget = null;
    if (pt && pt.sid === s.id && Date.now() - pt.t < 180000) ph = O.el(s, pt.id);
    if (!ph && kind !== 'icon' && kind !== 'none' && !A().scope) {
      const ok = (e) => e && isEmptyPh(e) && !e.ph.st && (e.ph.t === 'body' || e.ph.t === 'pic') && e.w > W() * 0.25 && e.h > H() * 0.2 && (kind === 'pic' || e.ph.t === 'body');
      const sel = A().one();
      if (ok(sel)) ph = sel;
      else ph = (kind === 'pic' && s.els.find((e) => ok(e) && e.ph.t === 'pic')) || s.els.find(ok) || null;
    }
    return ph ? { x: ph.x, y: ph.y, w: ph.w, h: ph.h, ph } : null;
  }
  // coloca el elemento: en lugar del marcador o al final (dentro del grupo que se edita, si lo hay)
  function place(s, el, t) {
    if (t && t.ph) { const r = O.find(s.els, t.ph.id); if (r) { r.list.splice(r.idx, 1, el); return; } }
    PR.editor.addToScope(s, el);
  }
  const fitIn = (w, hh, box) => { const k = Math.min(box.w / w, box.h / hh); return { x: box.x + (box.w - w * k) / 2, y: box.y + (box.h - hh * k) / 2, w: w * k, h: hh * k }; };
  function coverCrop(w, hh, box) {
    const ra = w / hh, rb = box.w / box.h;
    if (ra > rb) { const fw = rb / ra; return { l: (1 - fw) / 2, r: (1 - fw) / 2, t: 0, b: 0 }; }
    const fh = ra / rb;
    return { l: 0, r: 0, t: (1 - fh) / 2, b: (1 - fh) / 2 };
  }
  // caja por defecto: centrada (o en el punto donde se soltó) y como mucho el 80 % de la diapositiva
  function defBox(w, hh, pt, k) {
    const m = Math.min(1, (W() * 0.8) / w, (H() * 0.8) / hh);
    w *= m; hh *= m;
    let x = pt ? pt.x - w / 2 : (W() - w) / 2, y = pt ? pt.y - hh / 2 : (H() - hh) / 2;
    if (k) { x += k * 18; y += k * 18; }
    return { x: PR.clamp(x, -w / 2, W() - w / 2), y: PR.clamp(y, -hh / 2, H() - hh / 2), w, h: hh };
  }
  // elegir entre varias opciones con botones
  C.choose = (msg, options, title) => new Promise((res) => {
    let out = null;
    ui.dialog({ title: title || 'Presentaciones', body: h('p.dlg-msg', msg), buttons: [{ label: 'Cancelar' }].concat(options.map(([v, label], i) => ({ label, primary: i === 0, action: () => { out = v; } }))), onClose: () => res(out) });
  });

  // ---------------------------------------------------------------- imágenes
  const loadImg = (url) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('No se pudo leer la imagen')); im.src = url; });
  // vuelve a muestrear una imagen (k: escala; crop: fracciones que se quitan) -> dataURL
  C.resample = async function (url, k, type, crop) {
    try {
      const im = await loadImg(url);
      const c = crop || {};
      const sx = im.naturalWidth * (c.l || 0), sy = im.naturalHeight * (c.t || 0);
      const sw = im.naturalWidth * Math.max(0.001, 1 - (c.l || 0) - (c.r || 0)), sh = im.naturalHeight * Math.max(0.001, 1 - (c.t || 0) - (c.b || 0));
      const w = Math.max(1, Math.round(sw * k)), hh = Math.max(1, Math.round(sh * k));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
      const g = cv.getContext('2d');
      if (type === 'image/jpeg') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, hh); }
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, sx, sy, sw, sh, 0, 0, w, hh);
      return cv.toDataURL(type || 'image/png', 0.88);
    } catch (e) { return null; }
  };
  // imagen de un archivo; las muy grandes se reducen para que la presentación no pese demasiado
  async function prepImage(blob) {
    const url = await ui.readDataURL(blob);
    if (!/^image\/(png|jpeg|webp|bmp)$/.test(blob.type)) return url;
    const sz = await ui.imageSize(url);
    if (!sz || (Math.max(sz.w, sz.h) <= 3000 && blob.size < 6e6)) return url;
    return (await C.resample(url, 2560 / Math.max(sz.w, sz.h), blob.type === 'image/png' || blob.type === 'image/webp' ? 'image/png' : 'image/jpeg')) || url;
  }
  C.prepImage = prepImage;
  C.insertPictureData = async function (url, pt, label, opts) {
    opts = opts || {};
    const a = A();
    const sz = (await ui.imageSize(url)) || { w: 400, h: 300 };
    let id = null;
    a.tx(label || 'Insertar imagen', () => {
      const s = slide();
      const src = /^data:/.test(url) ? a.deck.addMedia(url) : url;
      const w = sz.w * 0.75, hh = sz.h * 0.75;
      const t = opts.noPh ? null : target(s, 'pic');
      let box, crop = null;
      if (t && t.ph.ph.t === 'pic') { box = { x: t.x, y: t.y, w: t.w, h: t.h }; crop = coverCrop(w, hh, box); }
      else if (t) box = fitIn(w, hh, t);
      else box = defBox(w, hh, pt, opts.k);
      const el = O.newEl('image', { src, x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h), crop, alt: opts.alt || '' }, s);
      if (t && t.ph.ph.t === 'pic' && t.ph.shape && t.ph.shape !== 'rect') el.shape = t.ph.shape;
      place(s, el, t);
      id = el.id;
    });
    a.select([id]);
    return id;
  };
  C.insertImage = async function () {
    const files = await ui.pickFile('image/*', true);
    if (files && files.length) await C.insertFiles(files);
  };
  C.insertImageURL = async function (url) {
    if (typeof url !== 'string') url = await ui.prompt('Dirección (URL) de la imagen', 'https://', { title: 'Imagen desde una dirección web', hint: 'Si el servidor lo permite, la imagen se guarda dentro de la presentación.' });
    if (!url || !/^(https?:|data:image\/)/i.test(url.trim())) return;
    url = url.trim();
    let data = null;
    if (/^data:/i.test(url)) data = url;
    else {
      try { const r = await fetch(url, { mode: 'cors' }); if (r.ok) { const b = await r.blob(); if (/^image\//.test(b.type)) data = await prepImage(b); } } catch (e) { data = null; }
    }
    if (!data && !(await ui.imageSize(url))) { ui.toast('No se pudo cargar la imagen de esa dirección.'); return; }
    await C.insertPictureData(data || url, null, 'Insertar imagen');
    if (!data) ui.toast('La imagen se muestra desde internet: el servidor no deja guardarla dentro de la presentación.', 4500);
  };

  // archivos soltados, pegados o elegidos
  C.insertFiles = async function (files, pt) {
    files = Array.from(files || []);
    let k = 0;
    for (const f of files) {
      const ext = String(f.name || '').split('.').pop().toLowerCase();
      const type = f.type || PR.MIME[ext] || '';
      try {
        if (/^image\//.test(type)) {
          const blob = f.type ? f : new Blob([f], { type });
          const url = await prepImage(blob);
          await C.insertPictureData(url, pt, 'Insertar imagen', { noPh: k > 0, k });
          k++;
        } else if (/^video\//.test(type)) await C.insertMediaFile(f, 'video', pt);
        else if (/^audio\//.test(type)) await C.insertMediaFile(f, 'audio', pt);
        else if (/^(pptx|pptm|potx|potm|ppsx|ppsm|prs|json)$/.test(ext)) await C.deckFile(f);
        else if (/^(txt|md|markdown)$/.test(ext)) D().outlineImport(await f.text());
        else ui.toast('No se puede insertar «' + f.name + '»: tipo de archivo no admitido.');
      } catch (e) { console.error(e); ui.toast('No se pudo insertar «' + f.name + '».'); }
    }
  };
  C.deckFile = async function (f) {
    const v = await C.choose('¿Qué quieres hacer con «' + f.name + '»?', [['open', 'Abrir la presentación'], ['reuse', 'Insertar sus diapositivas']]);
    if (v === 'open') PR.files.openDropped(f);
    else if (v === 'reuse') D().reuseSlides(f);
  };

  // ---------------------------------------------------------------- vídeo y audio
  function mediaMeta(url, kind) {
    return new Promise((res) => {
      const m = document.createElement(kind);
      let done = false;
      const fin = (v) => { if (done) return; done = true; res(v); try { m.removeAttribute('src'); m.load(); } catch (e) { /* */ } };
      m.preload = 'metadata'; m.muted = true;
      m.onloadedmetadata = () => fin({ w: m.videoWidth || 640, h: m.videoHeight || 360, dur: isFinite(m.duration) ? m.duration : null });
      m.onerror = () => fin(null);
      setTimeout(() => fin(null), 8000);
      m.src = url;
    });
  }
  C.insertMediaFile = async function (f, kind, pt) {
    if (f.size > 150e6 && !(await ui.confirm('El archivo ocupa ' + Math.round(f.size / 1e6) + ' MB y la presentación será muy grande. ¿Insertarlo de todos modos?'))) return;
    ui.toast('Cargando «' + f.name + '»…', 1500);
    const url = await ui.readDataURL(f);
    await C.insertMediaData(url, kind, pt);
  };
  C.insertMediaData = async function (url, kind, pt, opts) {
    opts = opts || {};
    const a = A();
    const m = await mediaMeta(url, kind);
    let w = 48, hh = 48;
    if (kind === 'video') { w = (m ? m.w : 640) * 0.75; hh = (m ? m.h : 360) * 0.75; }
    let id;
    a.tx(kind === 'video' ? 'Insertar vídeo' : 'Insertar audio', () => {
      const s = slide();
      const src = /^data:/.test(url) ? a.deck.addMedia(url) : url;
      const t = kind === 'video' ? target(s, 'video') : null;
      const box = t ? fitIn(w, hh, t) : defBox(w, hh, pt);
      const el = O.newEl(kind, Object.assign({ src, x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h), lockAR: true }, opts.props || {}), s);
      if (m && m.dur) el.dur = PR.round(m.dur, 2);
      place(s, el, t);
      id = el.id;
    });
    a.select([id]);
    return id;
  };
  C.insertVideo = async function () { const f = await ui.pickFile('video/*'); if (f) await C.insertMediaFile(f, 'video'); };
  C.insertAudio = async function () { const f = await ui.pickFile('audio/*'); if (f) await C.insertMediaFile(f, 'audio'); };
  C.insertVideoURL = async function (url) {
    if (typeof url !== 'string') url = await ui.prompt('Dirección del vídeo (YouTube, Vimeo o un archivo .mp4/.webm)', '', { title: 'Vídeo en línea', placeholder: 'https://www.youtube.com/watch?v=…' });
    if (!url) return;
    url = url.trim();
    const yt = PR.render.ytId(url), vm = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
    let props;
    if (yt) props = { embed: 'https://www.youtube.com/embed/' + yt };
    else if (vm) props = { embed: 'https://player.vimeo.com/video/' + vm[1] };
    else if (/^https?:\/\/\S+\.(mp4|webm|ogv|m4v|mov)(\?\S*)?$/i.test(url)) props = { src: url };
    else { ui.toast('No se reconoce la dirección del vídeo.'); return; }
    const a = A();
    let id;
    a.tx('Insertar vídeo', () => {
      const s = slide();
      const t = target(s, 'video');
      const box = t ? fitIn(16, 9, t) : defBox(W() * 0.6, W() * 0.6 * 9 / 16);
      const el = O.newEl('video', Object.assign({ x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h), lockAR: true }, props), s);
      place(s, el, t);
      id = el.id;
    });
    a.select([id]);
    if (props.embed) ui.toast('El vídeo se reproduce desde internet durante la presentación.', 3000);
  };
  const recType = (list) => list.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  // grabar audio con el micrófono
  C.recordAudio = async function () {
    if (!navigator.mediaDevices || !window.MediaRecorder) { ui.toast('Este navegador no puede grabar audio.'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { ui.toast('No hay permiso para usar el micrófono.'); return; }
    const type = recType(['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/mp4']);
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    let t0 = 0, timer = null, keep = false;
    const time = h('div.rec-time', '0:00');
    const btn = h('button.btn.primary', { type: 'button' }, ui.icon('mic', 14), ' Grabar');
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      if (!keep || !chunks.length) return;
      const url = await ui.readDataURL(new Blob(chunks, { type: (mr.mimeType || 'audio/webm').split(';')[0] }));
      await C.insertMediaData(url, 'audio');
    };
    btn.addEventListener('click', () => {
      if (mr.state === 'inactive') { mr.start(500); t0 = Date.now(); timer = setInterval(() => { time.textContent = PR.durText((Date.now() - t0) / 1000); }, 250); btn.replaceChildren(ui.icon('stop', 14), ' Detener e insertar'); }
      else { keep = true; close(); }
    });
    const close = ui.dialog({ title: 'Grabar audio', width: 340, body: h('div.rec-box', time, btn), buttons: [{ label: 'Cancelar' }], onClose: () => { if (mr.state !== 'inactive') mr.stop(); else stream.getTracks().forEach((t) => t.stop()); } });
  };
  // grabar la pantalla (con el sonido si el navegador lo permite) e insertarla como vídeo
  C.screenRecord = async function () {
    if (C._screenRec) { if (C._screenRec.state !== 'inactive') C._screenRec.stop(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.MediaRecorder) { ui.toast('Este navegador no puede grabar la pantalla.'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }); } catch (e) { return; }
    const type = recType(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']);
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      C._screenRec = null;
      stream.getTracks().forEach((t) => t.stop());
      PR.ribbon.update();
      if (!chunks.length) return;
      const url = await ui.readDataURL(new Blob(chunks, { type: (mr.mimeType || 'video/webm').split(';')[0] }));
      await C.insertMediaData(url, 'video');
    };
    stream.getVideoTracks()[0].addEventListener('ended', () => { if (mr.state !== 'inactive') mr.stop(); });
    mr.start(1000);
    C._screenRec = mr;
    ui.toast('Grabando la pantalla…', 3600000, { label: 'Detener', run: () => { if (mr.state !== 'inactive') mr.stop(); } });
  };
  C.screenshot = async function () {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { ui.toast('Este navegador no puede capturar la pantalla.'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); } catch (e) { return; }
    try {
      const v = document.createElement('video');
      v.srcObject = stream; v.muted = true;
      await v.play();
      await PR.sleep(400);
      const cv = document.createElement('canvas');
      cv.width = v.videoWidth; cv.height = v.videoHeight;
      cv.getContext('2d').drawImage(v, 0, 0);
      await C.insertPictureData(cv.toDataURL('image/png'), null, 'Insertar captura', { noPh: true });
    } catch (e) { ui.toast('No se pudo hacer la captura.'); }
    finally { stream.getTracks().forEach((t) => t.stop()); }
  };
  // álbum de fotografías: una presentación de imágenes con varias por diapositiva
  C.photoAlbum = async function () {
    const files = await ui.pickFile('image/*', true);
    if (!files || !files.length) return;
    const per = ui.select([['1', '1 imagen'], ['2', '2 imágenes'], ['4', '4 imágenes'], ['1t', '1 imagen con título'], ['2t', '2 imágenes con título']], '1');
    const frame = ui.select([['rect', 'Rectángulo'], ['roundRect', 'Rectángulo redondeado'], ['ellipse', 'Óvalo'], ['frame', 'Marco blanco con sombra']], 'rect');
    const caps = ui.check('Pie de foto con el nombre del archivo', false);
    const cover = ui.check('Diapositiva de portada «Álbum de fotografías»', true);
    ui.dialog({
      title: 'Álbum de fotografías', width: 400,
      body: h('div.form', h('p.dlg-msg', files.length + (files.length === 1 ? ' imagen elegida.' : ' imágenes elegidas.')), ui.field('Diseño de imágenes', per), ui.field('Forma del marco', frame), caps, cover),
      buttons: [{ label: 'Cancelar' }, { label: 'Crear', primary: true, action: () => { makeAlbum(files, per.value, frame.value, caps.querySelector('input').checked, cover.querySelector('input').checked); } }],
    });
  };
  async function makeAlbum(files, per, frame, caps, cover) {
    ui.toast('Creando el álbum…', 2000);
    const pics = [];
    for (const f of files) { const url = await prepImage(f); const sz = (await ui.imageSize(url)) || { w: 400, h: 300 }; pics.push({ url, sz, name: f.name.replace(/\.[^.]+$/, '') }); }
    const a = A();
    const n = parseInt(per, 10), titled = /t$/.test(per);
    let first = null;
    a.tx('Álbum de fotografías', () => {
      const d = a.deck.data;
      let at = a.cur + 1;
      if (cover) { const s = O.addSlide(d, 'title', at++); O.setTitle(d, s, 'Álbum de fotografías'); O.setBody(d, s, [{ t: PR.dateText(new Date(), 'long') }]); first = first || s.id; }
      for (let i = 0; i < pics.length; i += n) {
        const s = O.addSlide(d, titled ? 'titleOnly' : 'blank', at++);
        first = first || s.id;
        if (titled) O.setTitle(d, s, pics[i].name);
        const group = pics.slice(i, i + n);
        const top = titled ? H() * 0.25 : H() * 0.06, bottom = H() * (caps ? 0.86 : 0.94);
        const cols = group.length === 1 ? 1 : 2, rows = group.length > 2 ? 2 : 1;
        const gap = 14, cw = (W() * 0.88 - gap * (cols - 1)) / cols, ch = (bottom - top - gap * (rows - 1)) / rows;
        group.forEach((p, k) => {
          const c = k % cols, r = Math.floor(k / cols);
          const box = fitIn(p.sz.w, p.sz.h, { x: W() * 0.06 + c * (cw + gap), y: top + r * (ch + gap), w: cw, h: ch - (caps ? 22 : 0) });
          const el = O.newEl('image', { src: a.deck.addMedia(p.url), x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h), alt: '' }, s);
          if (frame === 'frame') { el.line = { c: '#ffffff', w: 6 }; el.fx = { shadow: { c: '#000000', a: 0.35, blur: 6, dist: 3, ang: 45 } }; }
          else if (frame !== 'rect') el.shape = frame;
          s.els.push(el);
          if (caps) { const tb = O.textBox(s, box.x, box.y + box.h + 2, box.w, p.name, { sz: 12 }); tb.tx.paras[0].al = 'c'; s.els.push(tb); }
        });
      }
    });
    if (first) a.setSlide(a.deck.indexOf(first));
  }

  // ---------------------------------------------------------------- iconos, formas de texto y símbolos
  C.insertIcon = () => D().icons((ids) => C.insertIconId(ids));
  C.insertIconId = function (ids) {
    ids = [].concat(ids || []);
    if (!ids.length) return;
    const a = A(), out = [];
    a.tx('Insertar icono', () => {
      const s = slide();
      const t = ids.length === 1 ? target(s, 'icon') : null;
      ids.forEach((ic, i) => {
        let box;
        if (i === 0 && t) { const z = Math.min(t.w, t.h) * 0.6; box = { x: t.x + (t.w - z) / 2, y: t.y + (t.h - z) / 2, w: z, h: z }; }
        else { const cols = Math.min(ids.length, 6), sz = 84, gap = 24, tw = cols * sz + (cols - 1) * gap; box = { x: (W() - tw) / 2 + (i % cols) * (sz + gap), y: H() / 2 - sz / 2 + Math.floor(i / cols) * (sz + gap) - (ids.length > 6 ? sz / 2 : 0), w: sz, h: sz }; }
        const el = O.newEl('icon', { ic, x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h), fill: { t: 'solid', c: 'tx1' }, lockAR: true }, s);
        el.name = O.nextName(s, 'Icono');
        place(s, el, i === 0 ? t : null);
        out.push(el.id);
      });
    });
    a.select(out);
  };
  // escribe caracteres donde está el cursor (o en un cuadro de texto nuevo)
  C.insertChars = function (text, rp) {
    const a = A();
    if (!TE().active) {
      const el = a.one();
      if (el && a.hasText(el) && el.type !== 'table') TE().begin(el.id);
    }
    if (TE().active) { if (rp) TE().insertRuns([{ runs: [Object.assign({ t: text }, rp)] }]); else TE().insertText(text); return; }
    let id;
    a.tx('Insertar texto', () => { const s = slide(); const tb = O.textBox(s, W() * 0.3, H() * 0.42, W() * 0.4, text, rp); tb.tx.paras[0].al = 'c'; PR.editor.addToScope(s, tb); id = tb.id; });
    a.select([id]);
  };
  C.symbols = () => D().symbols((ch, font) => C.insertChars(ch, font ? { f: font } : null));
  C.equation = () => D().equation((text) => C.insertChars(text, { f: 'Cambria Math' }));
  C.insertWordArt = function (i) {
    const w = TH.WORDART[i | 0] || TH.WORDART[0];
    const a = A();
    let id;
    a.tx('Insertar WordArt', () => {
      const s = slide();
      const el = O.textBox(s, W() * 0.12, H() * 0.36, W() * 0.76, 'Escribe aquí el texto', Object.assign({ sz: 54 }, w.r));
      el.tx.paras[0].al = 'c';
      el.name = O.nextName(s, 'WordArt');
      PR.editor.addToScope(s, el);
      id = el.id;
    });
    a.select([id]);
    TE().begin(id, { selectAll: true });
  };
  C.insertField = function (kind) {
    if (TE().active) {
      TE().insertRuns([{ runs: [{ t: kind === 'num' ? '‹#›' : PR.dateText(new Date(), 'short'), fld: kind }] }]);
      return;
    }
    const a = A();
    a.tx(kind === 'num' ? 'Número de diapositiva' : 'Fecha y hora', () => { const f = a.deck.data.footer; if (kind === 'num') f.num = true; else f.date = true; });
    ui.toast((kind === 'num' ? 'Número de diapositiva' : 'Fecha') + ' activado en el pie de página. Más opciones en Insertar > Encabezado y pie.', 3500);
  };
  C.headerFooter = () => D().headerFooter();

  // ---------------------------------------------------------------- vínculos y acciones
  C.link = () => D().link(false);
  C.action = () => { if (!A().sel.length) { ui.toast('Selecciona el objeto al que quieres dar una acción.'); return; } D().link(true); };
  // aplica un vínculo ({url} | {slide} | {act}) o lo quita (null)
  C.setLink = function (L, display) {
    const a = A();
    if (TE().active) {
      const tg = TE().targets()[0];
      const collapsed = tg && tg.a.p === tg.b.p && tg.a.o === tg.b.o;
      if (collapsed && display && L) { TE().insertRuns([{ runs: [{ t: display, link: L }] }]); return; }
      TE().applyRun({ link: L || null }, L ? 'Insertar vínculo' : 'Quitar vínculo');
      return;
    }
    if (!a.sel.length) { ui.toast('Selecciona texto o un objeto.'); return; }
    a.eachSel(L ? 'Insertar vínculo' : 'Quitar vínculo', (el) => { if (L) el.link = PR.clone(L); else delete el.link; });
  };

  // ---------------------------------------------------------------- marcadores de contenido
  C.phInsert = function (act, id) {
    const s = slide();
    C._phTarget = { id, sid: s.id, t: Date.now() };
    A().select([id]);
    switch (act) {
      case 'ph-pic': C.insertImage(); break;
      case 'ph-table': C.tableDialog(); break;
      case 'ph-chart': D().chartPicker((i) => C.insertChart(i)); break;
      case 'ph-smart': C.insertSmart(); break;
      case 'ph-icon': C.insertIcon(); break;
      case 'ph-video': C.choose('¿De dónde es el vídeo?', [['file', 'De este dispositivo'], ['url', 'En línea (YouTube, Vimeo…)']], 'Insertar vídeo').then((v) => { if (v === 'file') C.insertVideo(); else if (v === 'url') C.insertVideoURL(); else C._phTarget = null; }); break;
      default: break;
    }
  };

  // ---------------------------------------------------------------- gráficos
  C.insertChart = function (i) {
    if (typeof i !== 'number') { D().chartPicker((k) => C.insertChart(k)); return; }
    const K = PR.chart.KINDS[i] || PR.chart.KINDS[0];
    const a = A();
    let id;
    a.tx('Insertar gráfico', () => {
      const s = slide();
      const ch = O.chartData(K.id);
      if (K.stack && K.stack !== 'none') ch.stack = K.stack;
      if (K.markers) ch.markers = true;
      if (K.smooth) ch.smooth = true;
      const t = target(s, 'chart');
      const box = t || { x: W() * 0.15, y: H() * 0.18, w: W() * 0.7, h: H() * 0.7 };
      const el = O.newEl('chart', { chart: ch, x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h) }, s);
      place(s, el, t);
      id = el.id;
    });
    a.select([id]);
    PR.ribbon.show('Gráfico');
  };
  const chartEl = () => { const el = A().one(); if (!el || el.type !== 'chart') { ui.toast('Selecciona un gráfico.'); return null; } return el; };
  const eachChart = (label, fn) => { const el = chartEl(); if (el) A().tx(label, () => { const e2 = O.el(slide(), el.id); fn(e2.chart, e2); }); };
  C.chartType = (i) => { const K = PR.chart.KINDS[i]; if (K) eachChart('Cambiar tipo de gráfico', (ch) => { ch.kind = K.id; if (K.stack && K.stack !== 'none') ch.stack = K.stack; else delete ch.stack; if (K.markers) ch.markers = true; if (K.smooth) ch.smooth = true; else delete ch.smooth; }); };
  C.chartOpt = (patch) => eachChart('Elementos de gráfico', (ch) => { for (const k of Object.keys(patch)) { if (patch[k] == null) delete ch[k]; else ch[k] = patch[k]; } });
  C.chartColors = (c) => eachChart('Cambiar colores', (ch) => {
    const tones = ['', '-25', '+40', '-50', '+60', '+20'];
    ch.series.forEach((s, i) => { if (c) s.c = c + tones[i % tones.length]; else delete s.c; });
    if (c && (ch.kind === 'pie' || ch.kind === 'doughnut' || ch.kind === 'funnel')) ch.pointColors = ch.cats.map((x, i) => c + tones[i % tones.length]);
    else delete ch.pointColors;
  });
  C.chartSwap = () => eachChart('Cambiar entre filas y columnas', (ch) => {
    const rows = PR.chart.toTable(ch);
    const tr = rows[0].map((x, c) => rows.map((r) => r[c]));
    const base = Object.assign({}, ch);
    delete base.pointColors;
    const nd = PR.chart.fromTable(tr, Object.assign(base, { series: [] }));
    ch.cats = nd.cats; ch.series = nd.series;
  });
  C.chartData = () => { const el = chartEl(); if (el) D().chartData(el); };
  C.setChartData = (id, data) => A().tx('Editar datos del gráfico', () => { const el = O.el(slide(), id); if (el) { el.chart.cats = data.cats; el.chart.series = data.series; } });

  // ---------------------------------------------------------------- SmartArt
  C.insertSmart = () => D().smartArt((layout, items) => C.insertSmartData(layout, items));
  C.insertSmartData = function (layout, items) {
    const a = A();
    let id;
    a.tx('Insertar SmartArt', () => {
      const s = slide();
      const t = target(s, 'smart');
      const box = t ? { x: t.x, y: t.y, w: t.w, h: t.h } : { x: W() * 0.1, y: H() * 0.2, w: W() * 0.8, h: H() * 0.68 };
      const g = PR.smart.build(layout, items, box, s);
      place(s, g, t);
      id = g.id;
    });
    a.select([id]);
  };
  // convierte el texto seleccionado en SmartArt, o cambia el diseño de un SmartArt
  C.convertSmart = function (layout) {
    const a = A(), el = a.one();
    if (!el) { C.insertSmart(); return; }
    if (TE().active) TE().end();
    if (el.type === 'group' && el.smart) {
      a.tx('Cambiar diseño de SmartArt', () => {
        const s = slide();
        const g = O.el(s, el.id);
        const items = PR.smart.readItems(g);
        const ng = PR.smart.build(layout, items, { x: g.x, y: g.y, w: g.w, h: g.h }, s, g.smart);
        ng.id = g.id; ng.name = g.name;
        const r = O.find(s.els, g.id);
        r.list.splice(r.idx, 1, ng);
      });
      a.select([el.id]);
      return;
    }
    if (!el.tx || T.isEmpty(el.tx.paras)) { C._phTarget = el.ph ? { id: el.id, sid: slide().id, t: Date.now() } : null; D().smartArt((lay, items) => C.insertSmartData(lay, items), layout); return; }
    const items = PR.smart.fromParas(el.tx.paras);
    let id;
    a.tx('Convertir en SmartArt', () => {
      const s = slide();
      const src = O.el(s, el.id);
      const g = PR.smart.build(layout, items, { x: src.x, y: src.y, w: src.w, h: src.h }, s);
      const r = O.find(s.els, src.id);
      r.list.splice(r.idx, 1, g);
      id = g.id;
    });
    a.select([id]);
  };

  // ---------------------------------------------------------------- zoom de diapositiva, sección y resumen
  function zoomGrid(n, area) {
    const ar = W() / H(), gap = 16;
    let best = null;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const w = Math.min((area.w - gap * (cols - 1)) / cols, ((area.h - gap * (rows - 1)) / rows) * ar);
      if (!best || w > best.w) best = { cols, rows, w };
    }
    const w = Math.min(best.w, W() * 0.32), hh = w / ar;
    const tw = best.cols * w + (best.cols - 1) * gap, th = best.rows * hh + (best.rows - 1) * gap;
    return Array.from({ length: n }, (x, i) => {
      const c = i % best.cols, r = Math.floor(i / best.cols);
      const inRow = Math.min(best.cols, n - r * best.cols), rw = inRow * w + (inRow - 1) * gap;
      return { x: area.x + (area.w - rw) / 2 + c * (w + gap), y: area.y + (area.h - th) / 2 + r * (hh + gap), w, h: hh };
    }).map((b) => (Object.assign(b, { tw }), b));
  }
  function addZooms(s, targets) {
    const area = s.els.some((e) => e.ph && (e.ph.t === 'title' || e.ph.t === 'ctrTitle')) ? { x: W() * 0.06, y: H() * 0.27, w: W() * 0.88, h: H() * 0.66 } : { x: W() * 0.06, y: H() * 0.08, w: W() * 0.88, h: H() * 0.84 };
    const boxes = zoomGrid(targets.length, area);
    return targets.map((t, i) => {
      const b = boxes[i];
      const el = O.newEl('zoom', Object.assign({ x: r2(b.x), y: r2(b.y), w: r2(b.w), h: r2(b.h), line: { c: 'tx1+50', w: 1 }, ret: true }, t), s);
      el.name = O.nextName(s, t.sec ? 'Zoom de sección' : 'Zoom de diapositiva');
      s.els.push(el);
      return el.id;
    });
  }
  C.insertZoom = async function (kind) {
    const a = A(), d = a.deck.data;
    if (kind === 'section') {
      const secs = O.sectionRanges(d).filter((r) => r.sec && r.end > r.start);
      if (!secs.length) { ui.toast('La presentación no tiene secciones. Agrégalas con Inicio > Sección.'); return; }
      let ids = [];
      a.tx('Zoom de sección', () => { ids = addZooms(slide(), secs.map((r) => ({ target: d.slides[r.start].id, sec: r.sec.id }))); });
      a.select(ids);
      return;
    }
    const pre = kind === 'summary' ? (d.sections.length ? O.sectionRanges(d).filter((r) => r.sec).map((r) => d.slides[r.start].id) : d.slides.filter((s, i) => i > 0 && s.layout === 'section').map((s) => s.id)) : [];
    const ids = await D().pickSlides(kind === 'summary' ? 'Zoom de resumen' : 'Zoom de diapositiva', kind === 'summary' ? 'Elige las diapositivas que quieres incluir en el resumen.' : 'Elige las diapositivas a las que quieres ir desde esta.', pre);
    if (!ids || !ids.length) return;
    if (kind === 'summary') {
      let sid = null;
      const firstIdx = Math.min(...ids.map((id) => a.deck.indexOf(id)));
      a.tx('Zoom de resumen', () => {
        const s = O.addSlide(a.deck.data, 'titleOnly', Math.max(0, firstIdx));
        O.setTitle(a.deck.data, s, 'Resumen');
        addZooms(s, ids.map((id) => ({ target: id, sum: true })));
        sid = s.id;
      });
      a.setSlide(a.deck.indexOf(sid));
      return;
    }
    let out = [];
    a.tx('Zoom de diapositiva', () => { out = addZooms(slide(), ids.map((id) => ({ target: id }))); });
    a.select(out);
  };

  // ---------------------------------------------------------------- herramientas de imagen
  const eachImg = (label, fn, opts) => {
    const a = A();
    const ids = a.selEls().filter((e) => e.type === 'image').map((e) => e.id);
    if (!ids.length) { ui.toast('Selecciona una imagen.'); return false; }
    a.tx(label, () => { const s = slide(); for (const id of ids) { const el = O.el(s, id); if (el) fn(el, s); } }, opts);
    return true;
  };
  C.picAdj = (patch) => eachImg('Ajustar imagen', (el) => {
    const ia = Object.assign({}, el.ia || {});
    // los cambios de color se sustituyen entre sí
    if (['gray', 'sepia', 'wash', 'bw', 'tint'].some((k) => patch[k])) for (const k of ['gray', 'sepia', 'wash', 'bw', 'tint']) delete ia[k];
    for (const k of Object.keys(patch)) { const v = patch[k]; if (v == null || v === 0 || v === false || (k === 'sat' && v === 100)) delete ia[k]; else ia[k] = v; }
    if (Object.keys(ia).length) el.ia = ia; else delete el.ia;
  });
  C.picAlpha = (v) => eachImg('Transparencia de la imagen', (el) => { if (v >= 1) delete el.alpha; else el.alpha = PR.clamp(v, 0, 1); });
  C.picStyle = (p) => eachImg('Estilo de imagen', (el) => {
    el.line = p.line ? PR.clone(p.line) : null;
    if (p.fx) el.fx = PR.clone(p.fx); else delete el.fx;
    if (p.shape && p.shape !== 'rect') el.shape = p.shape; else delete el.shape;
    delete el.adj;
  });
  C.crop = function () {
    if (PR.editor.crop) { PR.editor.endCrop(); return; }
    const el = A().one();
    if (!el || el.type !== 'image') { ui.toast('Selecciona una imagen para recortarla.'); return; }
    PR.editor.startCrop(el.id);
  };
  C.cropShape = (id) => eachImg('Recortar a la forma', (el) => { if (id === 'rect') delete el.shape; else el.shape = id; delete el.adj; });
  // tamaño de la imagen completa (en pt, a la escala actual) a partir del recorte
  const fullSize = (el) => { const c = el.crop || {}; const fw = 1 - (c.l || 0) - (c.r || 0), fh = 1 - (c.t || 0) - (c.b || 0); return { w: el.w / (fw || 1), h: el.h / (fh || 1) }; };
  C.cropAspect = (r) => {
    if (!eachImg('Relación de aspecto', (el) => {
      const f = fullSize(el), fa = f.w / f.h;
      const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
      el.crop = coverCrop(fa, 1, { w: r, h: 1 });
      const area = el.w * el.h;
      el.w = r2(Math.sqrt(area * r)); el.h = r2(el.w / r);
      el.x = r2(cx - el.w / 2); el.y = r2(cy - el.h / 2);
    })) return;
    const el = A().one();
    if (el && el.type === 'image') PR.editor.startCrop(el.id);
  };
  C.cropFit = (mode) => eachImg(mode === 'fit' ? 'Ajustar' : 'Rellenar', (el) => {
    const f = fullSize(el);
    if (mode === 'fill') { el.crop = coverCrop(f.w, f.h, { w: el.w, h: el.h }); return; }
    const box = fitIn(f.w, f.h, { x: el.x, y: el.y, w: el.w, h: el.h });
    el.crop = null; el.x = r2(box.x); el.y = r2(box.y); el.w = r2(box.w); el.h = r2(box.h);
  });
  C.changePicture = async function () {
    const el = A().one();
    if (!el || el.type !== 'image') { ui.toast('Selecciona una imagen.'); return; }
    const f = await ui.pickFile('image/*');
    if (!f) return;
    const url = await prepImage(f);
    const sz = (await ui.imageSize(url)) || { w: el.w, h: el.h };
    A().tx('Cambiar imagen', () => {
      const e2 = O.el(slide(), el.id);
      e2.src = A().deck.addMedia(url);
      e2.crop = coverCrop(sz.w, sz.h, { w: e2.w, h: e2.h });
      delete e2.orig;
    });
  };
  C.fillPicture = async function () {
    const a = A();
    const ids = a.sel.slice();
    if (!ids.length) { ui.toast('Selecciona una forma.'); return; }
    const f = await ui.pickFile('image/*');
    if (!f) return;
    const url = await prepImage(f);
    a.tx('Relleno de imagen', () => {
      const src = a.deck.addMedia(url);
      const s = slide();
      O.walk(ids.map((id) => O.el(s, id)).filter(Boolean), (el) => { if (el.type === 'shape') el.fill = { t: 'img', src }; });
    });
  };
  C.resetPicture = async function () {
    const el = A().one();
    if (!el || el.type !== 'image') { ui.toast('Selecciona una imagen.'); return; }
    const url = A().deck.media(el.orig || el.src);
    const sz = url ? await ui.imageSize(url) : null;
    A().tx('Restablecer imagen', () => {
      const e2 = O.el(slide(), el.id);
      if (e2.orig) { e2.src = e2.orig; delete e2.orig; }
      for (const k of ['ia', 'alpha', 'shape', 'adj', 'fx']) delete e2[k];
      e2.crop = null; e2.line = null;
      if (sz) e2.h = r2(e2.w * sz.h / sz.w);
    });
  };
  // quitar el fondo: se vuelve transparente el color uniforme que llega a los bordes
  async function removeBackground(url, tol) {
    const im = await loadImg(url);
    const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.max(1, Math.round(im.naturalWidth * k)), hh = Math.max(1, Math.round(im.naturalHeight * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    const g = cv.getContext('2d');
    g.drawImage(im, 0, 0, w, hh);
    const img = g.getImageData(0, 0, w, hh), px = img.data;
    const border = [];
    for (let x = 0; x < w; x++) border.push(x, (hh - 1) * w + x);
    for (let y = 0; y < hh; y++) border.push(y * w, y * w + w - 1);
    const med = [0, 1, 2].map((c) => { const v = border.map((i) => px[i * 4 + c]).sort((p, q) => p - q); return v[v.length >> 1]; });
    const lim = 3 * tol * tol;
    const dist = (i) => { const o = i * 4; const dr = px[o] - med[0], dg = px[o + 1] - med[1], db = px[o + 2] - med[2]; return dr * dr + dg * dg + db * db; };
    const seen = new Uint8Array(w * hh);
    const stack = border.slice();
    let cleared = 0;
    while (stack.length) {
      const i = stack.pop();
      if (seen[i]) continue;
      seen[i] = 1;
      if (px[i * 4 + 3] > 0 && dist(i) > lim) continue;
      px[i * 4 + 3] = 0; cleared++;
      const x = i % w;
      if (x > 0) stack.push(i - 1);
      if (x < w - 1) stack.push(i + 1);
      if (i >= w) stack.push(i - w);
      if (i < w * (hh - 1)) stack.push(i + w);
    }
    // borde suave
    for (let i = 0; i < w * hh; i++) {
      if (!px[i * 4 + 3] || seen[i]) continue;
      const x = i % w;
      const nb = (x > 0 && !px[(i - 1) * 4 + 3]) || (x < w - 1 && !px[(i + 1) * 4 + 3]) || (i >= w && !px[(i - w) * 4 + 3]) || (i < w * (hh - 1) && !px[(i + w) * 4 + 3]);
      if (nb && dist(i) < lim * 2.5) px[i * 4 + 3] = 140;
    }
    if (cleared < w * hh * 0.01) return null;
    g.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  }
  C.removeBg = async function () {
    const el = A().one();
    if (!el || el.type !== 'image') { ui.toast('Selecciona una imagen.'); return; }
    const url = A().deck.media(el.src);
    if (!url) return;
    ui.toast('Quitando el fondo…', 1500);
    let out = null;
    try { out = await removeBackground(url, 42); } catch (e) { out = null; }
    if (!out) { ui.toast('No se encontró un fondo uniforme que quitar (funciona mejor con fondos lisos).', 4000); return; }
    A().tx('Quitar fondo', () => { const e2 = O.el(slide(), el.id); if (!e2.orig) e2.orig = e2.src; e2.src = A().deck.addMedia(out); });
    ui.toast('Fondo quitado. «Restablecer imagen» recupera el original.', 3000);
  };
  C.compressImages = function () {
    const a = A();
    const selImgs = a.selEls().filter((e) => e.type === 'image');
    const res = ui.radios('ppi', [['220', 'Alta (220 ppp): buena calidad para pantallas grandes'], ['150', 'Web (150 ppp): para compartir y proyectar'], ['96', 'Correo electrónico (96 ppp): el menor tamaño']], '150');
    const delCrop = ui.check('Eliminar las áreas recortadas de las imágenes', true);
    const onlySel = ui.check('Aplicar solo a las imágenes seleccionadas', selImgs.length > 0);
    if (!selImgs.length) onlySel.querySelector('input').disabled = true;
    ui.dialog({
      title: 'Comprimir imágenes', width: 440,
      body: h('div.form', h('div.field-label', 'Resolución'), res, delCrop, onlySel),
      buttons: [{ label: 'Cancelar' }, { label: 'Comprimir', primary: true, action: () => { compress(+res.querySelector('input:checked').value, delCrop.querySelector('input').checked, onlySel.querySelector('input').checked ? selImgs.map((e) => e.id) : null); } }],
    });
  };
  async function compress(ppi, delCrop, onlyIds) {
    const a = A(), d = a.deck.data;
    const jobs = [];
    const scan = (s) => O.walk(s.els, (el) => { if (el.type === 'image' && (!onlyIds || onlyIds.includes(el.id)) && /^data:image\/(png|jpeg|webp|bmp)/.test(a.deck.media(el.src) || '')) jobs.push({ sid: s.id, id: el.id }); });
    if (onlyIds) scan(slide()); else d.slides.forEach(scan);
    if (!jobs.length) { ui.toast('No hay imágenes que comprimir.'); return; }
    ui.toast('Comprimiendo ' + jobs.length + (jobs.length === 1 ? ' imagen…' : ' imágenes…'), 2000);
    const results = [];
    let before = 0, after = 0;
    for (const j of jobs) {
      const s = a.view === 'master' && j.sid === '__master' ? slide() : a.deck.slideById(j.sid) || slide();
      const el = O.el(s, j.id);
      if (!el) continue;
      const url = a.deck.media(el.src);
      const sz = await ui.imageSize(url);
      if (!sz) continue;
      const c = el.crop || {};
      const fw = 1 - (c.l || 0) - (c.r || 0);
      const want = (el.w / 72) * ppi;
      const k = Math.min(1, want / Math.max(1, sz.w * fw));
      const hasCrop = delCrop && el.crop && (c.l || c.t || c.r || c.b);
      if (k > 0.95 && !hasCrop) continue;
      const type = /^data:image\/jpeg/.test(url) ? 'image/jpeg' : 'image/png';
      const out = await C.resample(url, k, type, hasCrop ? c : null);
      if (!out || (out.length >= url.length && !hasCrop)) continue;
      before += url.length; after += out.length;
      results.push({ sid: j.sid, id: j.id, out, crop: hasCrop });
    }
    if (!results.length) { ui.toast('Las imágenes ya tienen la resolución elegida.'); return; }
    a.tx('Comprimir imágenes', () => {
      for (const r of results) {
        const s = a.deck.slideById(r.sid) || slide();
        const el = O.el(s, r.id);
        if (!el) continue;
        el.src = a.deck.addMedia(r.out);
        if (r.crop) el.crop = null;
        delete el.orig;
      }
    });
    a.deck.gcMedia();
    ui.toast('Imágenes comprimidas: ahorro de unos ' + Math.max(0, Math.round((before - after) * 0.75 / 1024)) + ' KB.', 3500);
  }

  // ---------------------------------------------------------------- tablas
  C.insertTable = function (o) {
    o = o || {};
    const rows = PR.clamp((o.rows | 0) || 2, 1, 75), cols = PR.clamp((o.cols | 0) || 2, 1, 63);
    const a = A();
    let id;
    a.tx('Insertar tabla', () => {
      const s = slide();
      const t = target(s, 'table');
      const w = t ? t.w : Math.min(W() * 0.84, cols * 120);
      const el = O.table(s, rows, cols, { x: t ? t.x : (W() - w) / 2, y: t ? t.y : 0, w });
      if (!t) el.y = r2(Math.max(10, (H() - el.h) / 2));
      place(s, el, t);
      id = el.id;
    });
    a.select([id]);
    PR.ribbon.show('Tabla');
  };
  C.tableDialog = () => D().table();
  C.drawTable = () => { C.tool({ kind: 'shape', shape: 'tableDraw' }); };

  // celda propietaria de una celda combinada
  function owner(tbl, r, c) {
    const cell = tbl.rows[r] && tbl.rows[r].cells[c];
    if (!cell || !cell.merged) return [r, c];
    for (let rr = r; rr >= 0; rr--) for (let cc = c; cc >= 0; cc--) {
      const o = tbl.rows[rr].cells[cc];
      if (!o.merged && o.span && rr + o.span[0] > r && cc + o.span[1] > c) return [rr, cc];
    }
    return [r, c];
  }
  const spanOf = (cell) => (cell.span ? cell.span : [1, 1]);
  const emptyCell = (ref) => ({ tx: { paras: T.empty(firstRp(ref)), va: ref && ref.tx && ref.tx.va ? ref.tx.va : undefined } });
  function tidy(el) {
    const tb = el.tbl;
    for (const row of tb.rows) for (const cell of row.cells) { if (cell.span && cell.span[0] <= 1 && cell.span[1] <= 1) delete cell.span; if (cell.tx && cell.tx.va === undefined) delete cell.tx.va; }
    el.w = r2(tb.cols.reduce((k, w) => k + w, 0));
    el.h = r2(tb.rows.reduce((k, r) => k + r.h, 0));
  }
  function insRow(tbl, at, ref) {
    const nr = tbl.rows.length, nc = tbl.cols.length;
    const refRow = tbl.rows[PR.clamp(ref, 0, nr - 1)];
    const row = { h: refRow.h, cells: [] };
    for (let c = 0; c < nc; c++) {
      let cell = emptyCell(refRow.cells[c]);
      if (at > 0 && at < nr) {
        const [orow, ocol] = owner(tbl, at, c);
        const o = tbl.rows[orow].cells[ocol];
        if (orow < at && o.span && orow + o.span[0] > at) { cell = { merged: true, tx: { paras: T.empty() } }; if (c === ocol) o.span = [o.span[0] + 1, o.span[1]]; }
      }
      row.cells.push(cell);
    }
    tbl.rows.splice(at, 0, row);
  }
  function insCol(tbl, at, ref) {
    const nr = tbl.rows.length, nc = tbl.cols.length;
    const refC = PR.clamp(ref, 0, nc - 1);
    for (let r = 0; r < nr; r++) {
      let cell = emptyCell(tbl.rows[r].cells[refC]);
      if (at > 0 && at < nc) {
        const [orow, ocol] = owner(tbl, r, at);
        const o = tbl.rows[orow].cells[ocol];
        if (ocol < at && o.span && ocol + o.span[1] > at) { cell = { merged: true, tx: { paras: T.empty() } }; if (r === orow) o.span = [o.span[0], o.span[1] + 1]; }
      }
      tbl.rows[r].cells.splice(at, 0, cell);
    }
    tbl.cols.splice(at, 0, tbl.cols[refC]);
  }
  function delRows(tbl, r0, r1) {
    const nc = tbl.cols.length;
    for (let r = 0; r < tbl.rows.length; r++) for (let c = 0; c < nc; c++) {
      const cell = tbl.rows[r].cells[c];
      if (cell.merged || !cell.span || cell.span[0] <= 1) continue;
      const end = r + cell.span[0] - 1;
      const ov = Math.max(0, Math.min(end, r1) - Math.max(r, r0) + 1);
      if (!ov) continue;
      if (r >= r0 && r <= r1) {
        const nr = r1 + 1;
        if (nr <= end) { const nx = tbl.rows[nr].cells[c]; delete nx.merged; nx.span = [end - nr + 1, cell.span[1]]; nx.tx = cell.tx; if (cell.fill !== undefined) nx.fill = cell.fill; }
      } else cell.span = [cell.span[0] - ov, cell.span[1]];
    }
    tbl.rows.splice(r0, r1 - r0 + 1);
  }
  function delCols(tbl, c0, c1) {
    for (let r = 0; r < tbl.rows.length; r++) for (let c = 0; c < tbl.cols.length; c++) {
      const cell = tbl.rows[r].cells[c];
      if (cell.merged || !cell.span || cell.span[1] <= 1) continue;
      const end = c + cell.span[1] - 1;
      const ov = Math.max(0, Math.min(end, c1) - Math.max(c, c0) + 1);
      if (!ov) continue;
      if (c >= c0 && c <= c1) {
        const nc = c1 + 1;
        if (nc <= end) { const nx = tbl.rows[r].cells[nc]; delete nx.merged; nx.span = [cell.span[0], end - nc + 1]; nx.tx = cell.tx; if (cell.fill !== undefined) nx.fill = cell.fill; }
      } else cell.span = [cell.span[0], cell.span[1] - ov];
    }
    for (const row of tbl.rows) row.cells.splice(c0, c1 - c0 + 1);
    tbl.cols.splice(c0, c1 - c0 + 1);
  }
  // amplía el rango para que no corte celdas combinadas
  function expand(tbl, R) {
    let changed = true;
    while (changed) {
      changed = false;
      for (let r = 0; r < tbl.rows.length; r++) for (let c = 0; c < tbl.cols.length; c++) {
        const cell = tbl.rows[r].cells[c];
        if (cell.merged) continue;
        const [rs, cs] = spanOf(cell);
        const re = r + rs - 1, ce = c + cs - 1;
        if (re < R.r0 || r > R.r1 || ce < R.c0 || c > R.c1) continue;
        const n = { r0: Math.min(R.r0, r), c0: Math.min(R.c0, c), r1: Math.max(R.r1, re), c1: Math.max(R.c1, ce) };
        if (n.r0 !== R.r0 || n.c0 !== R.c0 || n.r1 !== R.r1 || n.c1 !== R.c1) { Object.assign(R, n); changed = true; }
      }
    }
    return R;
  }
  function mergeRange(tbl, R) {
    expand(tbl, R);
    const own = tbl.rows[R.r0].cells[R.c0];
    const paras = [];
    for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) {
      const cell = tbl.rows[r].cells[c];
      if (!cell.merged && cell.tx && !T.isEmpty(cell.tx.paras)) paras.push(...PR.clone(cell.tx.paras));
      if (r !== R.r0 || c !== R.c0) { cell.merged = true; delete cell.span; cell.tx = { paras: T.empty() }; }
    }
    delete own.merged;
    own.span = [R.r1 - R.r0 + 1, R.c1 - R.c0 + 1];
    own.tx = Object.assign({}, own.tx, { paras: paras.length ? paras : T.empty(firstRp(own)) });
  }
  function unmergeRange(tbl, R) {
    let any = false;
    for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) {
      const [orow, ocol] = owner(tbl, r, c);
      const o = tbl.rows[orow].cells[ocol];
      if (!o.span) continue;
      const [rs, cs] = o.span;
      for (let rr = orow; rr < orow + rs; rr++) for (let cc = ocol; cc < ocol + cs; cc++) { const x = tbl.rows[rr].cells[cc]; if (rr !== orow || cc !== ocol) { delete x.merged; x.tx = { paras: T.empty(firstRp(o)) }; if (o.fill !== undefined) x.fill = PR.clone(o.fill); } }
      delete o.span;
      any = true;
    }
    return any;
  }
  // tabla y rango de celdas sobre el que actúan las órdenes
  function tableCtx() {
    const a = A(), te = TE().active;
    let el = null, R = null;
    if (te && te.cell) {
      el = TE().el();
      const cs = a.cellSel && a.cellSel.id === te.id ? a.cellSel : null;
      R = cs ? { r0: Math.min(cs.r0, cs.r1), c0: Math.min(cs.c0, cs.c1), r1: Math.max(cs.r0, cs.r1), c1: Math.max(cs.c0, cs.c1) } : { r0: te.cell[0], c0: te.cell[1], r1: te.cell[0], c1: te.cell[1] };
    } else {
      el = a.one();
      if (!el || el.type !== 'table') { ui.toast('Selecciona una tabla.'); return null; }
      const cs = a.cellSel && a.cellSel.id === el.id ? a.cellSel : null;
      R = cs ? { r0: Math.min(cs.r0, cs.r1), c0: Math.min(cs.c0, cs.c1), r1: Math.max(cs.r0, cs.r1), c1: Math.max(cs.c0, cs.c1) } : { r0: 0, c0: 0, r1: el.tbl.rows.length - 1, c1: el.tbl.cols.length - 1, whole: true };
    }
    return { id: el.id, el, R };
  }
  function tableTx(label, fn, keepSel) {
    const x = tableCtx();
    if (!x) return;
    const a = A();
    if (TE().active) TE().end();
    let next = null;
    a.tx(label, () => {
      const s = slide();
      const el = O.el(s, x.id);
      next = fn(el.tbl, x.R, el, s);
      if (O.el(s, x.id)) tidy(el);
    });
    if (!O.el(slide(), x.id)) { a.select([]); return; }
    if (next) a.cellSel = Object.assign({ id: x.id }, next);
    else if (!keepSel) a.cellSel = null;
    a.select([x.id], { keepCells: true });
  }
  C.tableIns = (where) => tableTx('Insertar ' + (where === 'above' || where === 'below' ? 'fila' : 'columna'), (tbl, R) => {
    if (where === 'above') { insRow(tbl, R.r0, R.r0); return { r0: R.r0, r1: R.r0, c0: 0, c1: tbl.cols.length - 1 }; }
    if (where === 'below') { insRow(tbl, R.r1 + 1, R.r1); return { r0: R.r1 + 1, r1: R.r1 + 1, c0: 0, c1: tbl.cols.length - 1 }; }
    if (where === 'left') { insCol(tbl, R.c0, R.c0); return { r0: 0, r1: tbl.rows.length - 1, c0: R.c0, c1: R.c0 }; }
    insCol(tbl, R.c1 + 1, R.c1);
    return { r0: 0, r1: tbl.rows.length - 1, c0: R.c1 + 1, c1: R.c1 + 1 };
  });
  C.tableDel = (kind) => {
    const x = tableCtx();
    if (!x) return;
    const all = kind === 'row' ? x.R.r0 === 0 && x.R.r1 >= x.el.tbl.rows.length - 1 : x.R.c0 === 0 && x.R.c1 >= x.el.tbl.cols.length - 1;
    if (all) { if (TE().active) TE().end(); A().select([x.id]); C.delete(); return; }
    tableTx(kind === 'row' ? 'Eliminar filas' : 'Eliminar columnas', (tbl, R) => { if (kind === 'row') delRows(tbl, R.r0, R.r1); else delCols(tbl, R.c0, R.c1); return null; });
  };
  C.tableMerge = () => {
    const x = tableCtx();
    if (!x) return;
    if (x.R.r0 === x.R.r1 && x.R.c0 === x.R.c1) { ui.toast('Selecciona varias celdas para combinarlas (arrastra sobre ellas).'); return; }
    tableTx('Combinar celdas', (tbl, R) => { mergeRange(tbl, R); return { r0: R.r0, c0: R.c0, r1: R.r0, c1: R.c0 }; });
  };
  C.tableSplit = async () => {
    const x = tableCtx();
    if (!x) return;
    const tbl = x.el.tbl;
    const [orow, ocol] = owner(tbl, x.R.r0, x.R.c0);
    if (tbl.rows[orow].cells[ocol].span || x.R.r0 !== x.R.r1 || x.R.c0 !== x.R.c1) { tableTx('Dividir celdas', (t, R) => { unmergeRange(t, R); return null; }, true); return; }
    const cols = ui.numInput(2, { width: 70 }), rows = ui.numInput(1, { width: 70 });
    ui.dialog({
      title: 'Dividir celdas', width: 300,
      body: h('div.form', ui.field('Número de columnas', cols), ui.field('Número de filas', rows)),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        const nC = PR.clamp(ui.numOf(cols) | 0, 1, 20), nR = PR.clamp(ui.numOf(rows) | 0, 1, 20);
        if (nC === 1 && nR === 1) return;
        tableTx('Dividir celdas', (t, R) => { splitCell(t, R.r0, R.c0, nR, nC); return { r0: R.r0, c0: R.c0, r1: R.r0 + nR - 1, c1: R.c0 + nC - 1 }; });
      } }],
    });
  };
  function splitCell(tbl, r, c, nR, nC) {
    if (nC > 1) {
      const w = tbl.cols[c] / nC;
      for (let k = 1; k < nC; k++) insCol(tbl, c + 1, c);
      for (let k = 0; k < nC; k++) tbl.cols[c + k] = PR.round(w, 2);
      const done = new Set();
      for (let rr = 0; rr < tbl.rows.length; rr++) {
        if (rr === r) continue;
        const [orow, ocol] = owner(tbl, rr, c);
        const key = orow + ':' + ocol;
        if (done.has(key)) continue;
        done.add(key);
        const o = tbl.rows[orow].cells[ocol];
        const [rs, cs] = spanOf(o);
        if (ocol + cs - 1 >= c + nC - 1) continue;
        o.span = [rs, cs + nC - 1];
        for (let y = orow; y < orow + rs; y++) for (let k = 1; k < nC; k++) { const cell = tbl.rows[y].cells[c + k]; cell.merged = true; delete cell.span; cell.tx = { paras: T.empty() }; }
      }
    }
    if (nR > 1) {
      const hh = tbl.rows[r].h / nR;
      for (let k = 1; k < nR; k++) insRow(tbl, r + 1, r);
      for (let k = 0; k < nR; k++) tbl.rows[r + k].h = PR.round(Math.max(18, hh), 2);
      const done = new Set();
      for (let cc = 0; cc < tbl.cols.length; cc++) {
        if (cc >= c && cc < c + Math.max(1, nC)) continue;
        const [orow, ocol] = owner(tbl, r, cc);
        const key = orow + ':' + ocol;
        if (done.has(key)) continue;
        done.add(key);
        const o = tbl.rows[orow].cells[ocol];
        const [rs, cs] = spanOf(o);
        if (orow + rs - 1 >= r + nR - 1) continue;
        o.span = [rs + nR - 1, cs];
        for (let k = 1; k < nR; k++) for (let x = ocol; x < ocol + cs; x++) { const cell = tbl.rows[r + k].cells[x]; cell.merged = true; delete cell.span; cell.tx = { paras: T.empty() }; }
      }
    }
  }
  C.tableStyle = (o) => tableTx('Estilo de tabla', (tbl) => { tbl.st = Object.assign({}, tbl.st, { id: o.id, c: o.c }); delete tbl.st.classic; return null; }, true);
  C.tableOpt = (k) => tableTx('Opciones de estilo de tabla', (tbl) => { tbl.st = Object.assign({}, tbl.st); tbl.st[k] = !tbl.st[k]; return null; }, true);
  C.tableSize = (o) => {
    const n = PR.num(String(o.v).replace(/[a-zñ"]+\s*$/i, ''));
    if (n == null || n <= 0) return;
    const v = PR.fromUnit(n);
    tableTx(o.k === 'row' ? 'Alto de fila' : 'Ancho de columna', (tbl, R) => {
      if (o.k === 'row') for (let r = R.r0; r <= R.r1; r++) tbl.rows[r].h = PR.round(Math.max(10, v), 2);
      else for (let c = R.c0; c <= R.c1; c++) tbl.cols[c] = PR.round(Math.max(10, v), 2);
      return null;
    }, true);
  };
  C.tableDistribute = (k) => tableTx(k === 'rows' ? 'Distribuir filas' : 'Distribuir columnas', (tbl, R) => {
    if (k === 'rows') { const a0 = R.r0 === R.r1 ? 0 : R.r0, a1 = R.r0 === R.r1 ? tbl.rows.length - 1 : R.r1; let sum = 0; for (let r = a0; r <= a1; r++) sum += tbl.rows[r].h; for (let r = a0; r <= a1; r++) tbl.rows[r].h = PR.round(sum / (a1 - a0 + 1), 2); }
    else { const a0 = R.c0 === R.c1 ? 0 : R.c0, a1 = R.c0 === R.c1 ? tbl.cols.length - 1 : R.c1; let sum = 0; for (let c = a0; c <= a1; c++) sum += tbl.cols[c]; for (let c = a0; c <= a1; c++) tbl.cols[c] = PR.round(sum / (a1 - a0 + 1), 2); }
    return null;
  }, true);
  C.tableSelect = (kind) => {
    const x = tableCtx();
    if (!x) return;
    if (TE().active) TE().end();
    const tbl = x.el.tbl, R = x.R.whole ? { r0: 0, c0: 0, r1: 0, c1: 0 } : x.R;
    let cs;
    if (kind === 'cell') cs = { r0: R.r0, c0: R.c0, r1: R.r0, c1: R.c0 };
    else if (kind === 'row') cs = { r0: R.r0, r1: R.r1, c0: 0, c1: tbl.cols.length - 1 };
    else if (kind === 'col') cs = { r0: 0, r1: tbl.rows.length - 1, c0: R.c0, c1: R.c1 };
    else cs = { r0: 0, c0: 0, r1: tbl.rows.length - 1, c1: tbl.cols.length - 1 };
    A().cellSel = Object.assign({ id: x.id }, cs);
    A().select([x.id], { keepCells: true });
  };
  // celdas propietarias del rango
  function eachCell(tbl, R, fn) {
    const done = new Set();
    for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) {
      const [orow, ocol] = owner(tbl, r, c);
      const key = orow + ':' + ocol;
      if (done.has(key)) continue;
      done.add(key);
      fn(tbl.rows[orow].cells[ocol], orow, ocol);
    }
  }
  C.cellFill = (c) => tableTx('Sombreado', (tbl, R) => { eachCell(tbl, R, (cell) => { cell.fill = c ? { t: 'solid', c } : { t: 'none' }; }); return null; }, true);
  C.cellMargins = (v) => tableTx('Márgenes de celda', (tbl, R) => { eachCell(tbl, R, (cell) => { cell.tx = cell.tx || { paras: T.empty() }; cell.tx.ins = v.slice(); }); return null; }, true);
  C.cellBorders = (kind) => tableTx('Bordes', (tbl, R) => {
    const b = Object.assign({ c: 'tx1', w: 1 }, A().tableBorder || {});
    const none = { w: 0 };
    eachCell(tbl, R, (cell, r, c) => {
      const [rs, cs] = spanOf(cell);
      const top = r === R.r0, bottom = r + rs - 1 >= R.r1, left = c === R.c0, right = c + cs - 1 >= R.c1;
      const bd = Object.assign({}, cell.bd || {});
      const set = (k, on) => { if (on) bd[k] = Object.assign({}, b); };
      switch (kind) {
        case 'all': set('l', true); set('t', true); set('r', true); set('b', true); break;
        case 'outside': set('t', top); set('b', bottom); set('l', left); set('r', right); break;
        case 'inside': set('t', !top); set('b', !bottom); set('l', !left); set('r', !right); break;
        case 'top': set('t', top); break;
        case 'bottom': set('b', bottom); break;
        case 'left': set('l', left); break;
        case 'right': set('r', right); break;
        default: bd.l = bd.t = bd.r = bd.b = none;
      }
      cell.bd = bd;
    });
    return null;
  }, true);

  // ---------------------------------------------------------------- multimedia
  const mediaEl = () => { const el = A().one(); if (!el || (el.type !== 'video' && el.type !== 'audio')) { ui.toast('Selecciona un vídeo o un audio.'); return null; } return el; };
  C.mediaPlay = function () {
    const el = mediaEl();
    if (!el) return;
    if (el.embed) { window.open(el.embed.replace('/embed/', '/watch?v=').replace('youtube.com/watch?v=', 'youtube.com/watch?v='), '_blank', 'noopener'); return; }
    let m = null;
    const node = TE().elDom(el.id);
    if (el.type === 'video') m = node && node.querySelector('video');
    else { if (!C._aud || C._aud.dataset.id !== el.id) { if (C._aud) C._aud.pause(); C._aud = new Audio(A().deck.media(el.src)); C._aud.dataset.id = el.id; } m = C._aud; }
    if (!m) return;
    if (!m.paused) { m.pause(); return; }
    if (el.start && m.currentTime < el.start) m.currentTime = el.start;
    if (el.end && m.currentTime >= el.end) m.currentTime = el.start || 0;
    m.muted = false;
    m.ontimeupdate = () => { if (el.end && m.currentTime >= el.end) m.pause(); };
    m.play().catch(() => ui.toast('No se pudo reproducir.'));
  };
  C.mediaOpt = (patch) => { const el = mediaEl(); if (el) A().tx('Opciones de reproducción', () => { const e2 = O.el(slide(), el.id); for (const k of Object.keys(patch)) { if (patch[k] == null) delete e2[k]; else e2[k] = patch[k]; } }); };
  C.mediaToggle = (k) => { const el = mediaEl(); if (el) A().tx('Opciones de reproducción', () => { const e2 = O.el(slide(), el.id); if (e2[k]) delete e2[k]; else e2[k] = true; }); };
  C.mediaTrim = () => { const el = mediaEl(); if (el) D().mediaTrim(el); };
  C.posterFrame = async function (mode) {
    const el = mediaEl();
    if (!el || el.type !== 'video') return;
    if (mode === null) { A().tx('Restablecer póster', () => { delete O.el(slide(), el.id).poster; }); return; }
    let url = null;
    if (mode === 'file') { const f = await ui.pickFile('image/*'); if (!f) return; url = await prepImage(f); }
    else {
      const v = TE().elDom(el.id) && TE().elDom(el.id).querySelector('video');
      if (!v || !v.videoWidth) { ui.toast('Reproduce el vídeo hasta el fotograma que quieras y vuelve a elegir esta opción.'); return; }
      const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight;
      try { cv.getContext('2d').drawImage(v, 0, 0); url = cv.toDataURL('image/jpeg', 0.88); } catch (e) { ui.toast('No se pudo capturar el fotograma.'); return; }
    }
    A().tx('Marco del póster', () => { O.el(slide(), el.id).poster = A().deck.addMedia(url); });
  };
})();

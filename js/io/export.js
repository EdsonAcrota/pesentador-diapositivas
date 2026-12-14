/* Exportar: imprimir (diapositivas, páginas de notas, documentos y esquema), PDF (una imagen JPEG por página,
   con marcadores), imágenes PNG, JPEG o SVG, vídeo (MP4 o WebM grabado con MediaRecorder), página web de un
   solo archivo que se presenta sola con las mismas transiciones y animaciones, y esquema o notas en texto.
   Para convertir una diapositiva en imagen se dibuja su HTML dentro de un SVG (foreignObject) sobre un lienzo. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops, T = PR.text, TH = PR.themes, RD = PR.render;
  const A = () => PR.app, AN = () => PR.anim;
  const esc = PR.esc;
  const r2 = (n) => Math.round(n * 100) / 100;
  const tick = () => new Promise((res) => setTimeout(res, 0));
  const nameOf = (d) => PR.safeName(d.title && d.title !== 'Presentación sin título' ? d.title : 'Presentación');
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const errText = (e) => (e && e.message ? e.message : String(e));
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  // ---------------------------------------------------------------- progreso con «Cancelar»
  function progress(title, max) {
    let cancelled = false, finished = false;
    const bar = h('progress.ex-bar', { max: Math.max(1, max || 1), value: 0 });
    const st = h('div.ex-status', 'Preparando…');
    const note = h('div.muted.small.ex-note');
    const close = ui.dialog({ title, width: 440, body: h('div.ex-prog', st, bar, note), buttons: [{ label: 'Cancelar' }], onClose: () => { if (!finished) cancelled = true; } });
    return {
      get cancelled() { return cancelled; },
      set(v, text) { bar.value = v; if (text != null) st.textContent = text; },
      max(n) { bar.max = Math.max(1, n); },
      note(t) { note.textContent = t || ''; },
      done() { finished = true; close(); },
    };
  }

  // ---------------------------------------------------------------- de HTML a imagen
  // dentro de un SVG usado como imagen no se cargan archivos externos: las imágenes de internet se incrustan
  const remote = new Map();
  function fetchData(url) {
    if (!remote.has(url)) remote.set(url, fetch(url, { mode: 'cors', credentials: 'omit' }).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? ui.readDataURL(b) : null)).catch(() => null));
    return remote.get(url);
  }
  async function inlineRemote(root) {
    const jobs = [];
    for (const n of root.querySelectorAll('img[src^="http"], image[href^="http"]')) {
      const at = n.hasAttribute('src') ? 'src' : 'href';
      jobs.push(fetchData(n.getAttribute(at)).then((u) => n.setAttribute(at, u || BLANK)));
    }
    await Promise.all(jobs);
  }
  // HTML -> SVG con el HTML dentro de un foreignObject (XHTML bien formado, con su hoja de estilos)
  async function htmlToSvg(html, W, H, k, css) {
    const t = document.createElement('template');
    t.innerHTML = html;
    await inlineRemote(t.content);
    const wrap = document.createElement('div');
    wrap.setAttribute('style', 'position:relative;width:' + W + 'px;height:' + H + 'px;overflow:hidden');
    const st = document.createElement('style');
    st.textContent = css || RD.css();
    wrap.append(st, t.content);
    const xml = new XMLSerializer().serializeToString(wrap);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + r2(W * k) + '" height="' + r2(H * k) + '" viewBox="0 0 ' + W + ' ' + H + '"><foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' + xml + '</foreignObject></svg>';
  }
  function loadImage(url) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('El navegador no pudo dibujar la imagen.'));
      im.src = url;
    });
  }
  async function svgToCanvas(svg, w, hh, bg) {
    const im = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    if (im.decode) { try { await im.decode(); } catch (e) { /* ya está cargada */ } }
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(hh));
    const g = c.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(im, 0, 0, c.width, c.height);
    return c;
  }
  // HTML de W×H puntos -> lienzo k veces más grande
  async function rasterHTML(html, W, H, k, bg, css) {
    return svgToCanvas(await htmlToSvg(html, W, H, k, css), W * k, H * k, bg);
  }
  const slideMarkup = (d, s, i) => RD.slideHTML(d, s, { mode: 'export', inline: true, num: i + 1 });
  // una diapositiva como lienzo; opts: {scale, bg (null = transparente)}
  async function slideCanvas(d, s, opts) {
    opts = opts || {};
    const i = Math.max(0, d.slides.indexOf(s));
    return rasterHTML(slideMarkup(d, s, i), d.size.w, d.size.h, opts.scale || 1, opts.bg === undefined ? '#ffffff' : opts.bg);
  }
  const canvasBlob = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo crear la imagen.'))), type, q));
  // cualquier imagen que el navegador sepa dibujar (SVG, WebP, BMP…) -> PNG; null si no puede
  async function toPng(url) {
    try {
      const im = await loadImage(url);
      let w = im.naturalWidth || 0, hh = im.naturalHeight || 0;
      if (!w || !hh) { w = 512; hh = 512; }
      let k = 1;
      if (/^data:image\/svg/i.test(url) && Math.max(w, hh) < 1024) k = 1024 / Math.max(w, hh);
      if (Math.max(w, hh) * k > 4096) k = 4096 / Math.max(w, hh);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(hh * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }
  // elementos sueltos (coordenadas de la diapositiva) -> PNG transparente a doble resolución
  async function elsToPNG(els, media) {
    try {
      const a = A(), d0 = a.deck.data;
      if (!els || !els.length) return null;
      const d = Object.assign({}, d0, { media: Object.assign({}, d0.media || {}, media || {}) });
      const slide = a.slide();
      const ctx = RD.makeCtx(d, { mode: 'export', inline: true });
      ctx.slide = slide; ctx.num = a.cur + 1; ctx.theme = RD.themeFor(d0, slide);
      const box = O.union(els.map((e) => O.bbox(e)));
      const pad = 10;
      const x0 = Math.floor(box.x) - pad, y0 = Math.floor(box.y) - pad;
      const w = Math.ceil(box.w) + 2 * pad, hh = Math.ceil(box.h) + 2 * pad;
      const inner = els.map((e) => RD.elHTML(e, ctx, false)).join('');
      const html = '<div class="sl" style="width:' + w + 'px;height:' + hh + 'px;background:transparent;font-family:' + esc(PR.fontCss(TH.font('+mn', ctx.theme))) + '"><div style="position:absolute;left:' + -x0 + 'px;top:' + -y0 + 'px;width:0;height:0">' + inner + '</div></div>';
      const c = await rasterHTML(html, w, hh, 2, null);
      return c.toDataURL('image/png');
    } catch (e) { console.warn(e); return null; }
  }
  // ayudas para guardar en PowerPoint: miniatura de la diapositiva de destino de un zoom y conversión a PNG
  function pptxHooks(d) {
    return {
      raster: async (el, target) => {
        const k = Math.max(0.25, Math.min(1, (el.w * 2) / d.size.w));
        return (await slideCanvas(d, target, { scale: k })).toDataURL('image/png');
      },
      toPng,
    };
  }

  // ---------------------------------------------------------------- páginas (imprimir y PDF)
  const PAGE_CSS = [
    '.pg{position:relative;overflow:hidden;background:#fff;color:#000;font-family:"Segoe UI",Calibri,Arial,sans-serif;text-align:left}',
    '.pg.gray{filter:grayscale(1)}',
    '.pg.frame>.sl{outline:1px solid #000;outline-offset:-1px}',
    '.pg .th{position:absolute;overflow:hidden;background:#fff}',
    '.pg .th.bd{outline:1px solid #a6a6a6}',
    '.pg.frame .th{outline:1px solid #000}',
    '.pg .hd,.pg .ft{position:absolute;left:60px;right:60px;font-size:11px;color:#595959;display:flex;justify-content:space-between;gap:20px;white-space:nowrap;overflow:hidden}',
    '.pg .hd{top:28px}.pg .ft{bottom:26px;justify-content:center}',
    '.pg .nt{position:absolute;left:90px;right:90px;font-size:15px;line-height:1.45;white-space:pre-wrap;overflow:hidden;overflow-wrap:break-word}',
    '.pg .ln{position:absolute;height:0;border-bottom:1px solid #a6a6a6}',
    '.pg .ol{position:absolute;left:60px;width:674px;top:70px}',
    '.pg .ol-h{font-size:22px;font-weight:600;margin:0 0 12px}',
    '.pg .ol-t{font-size:16px;font-weight:600;margin:14px 0 4px}',
    '.pg .ol>:first-child{margin-top:0}',
    '.pg .ol-b{font-size:13px;line-height:1.45;margin:0 0 3px;padding-left:calc(var(--l,0) * 22px + 18px);text-indent:-14px;white-space:pre-wrap;overflow-wrap:break-word}',
    '.pg .ol-b::before{content:"•";display:inline-block;width:14px;text-indent:0}',
  ].join('\n');
  function ensureCss() {
    if (document.getElementById('ex-page-css')) return;
    const st = document.createElement('style');
    st.id = 'ex-page-css';
    st.textContent = PAGE_CSS;
    document.head.appendChild(st);
  }
  // A4 vertical a 96 ppp (un píxel menos de alto para que el navegador no añada páginas en blanco)
  const A4 = { w: 793, h: 1122, pw: 595.28, ph: 841.89 };
  const GRID = { h1: [1, 1], h2: [1, 2], h3: [1, 3], h4: [2, 2], h6: [2, 3], h9: [3, 3] };
  // texto de una diapositiva para el esquema: [{lvl, t}] (sin el título)
  function bodyLines(s) {
    const out = [];
    const tEl = O.titleEl(s);
    O.walk(s.els, (e) => {
      if (e === tEl || e.hidden) return;
      if (e.tx && e.tx.paras && !(e.ph && /^(dt|ftr|sldNum)$/.test(e.ph.t))) {
        for (const p of e.tx.paras) { const t = T.paraText(p).replace(/\s+/g, ' ').trim(); if (t) out.push({ lvl: Math.min(8, p.lvl || 0), t }); }
      }
      if (e.type === 'table' && e.tbl) {
        for (const row of e.tbl.rows) {
          const t = row.cells.filter((c) => !c.merged).map((c) => (c.tx ? T.plain(c.tx.paras, ' ').replace(/\s+/g, ' ').trim() : '')).join(' | ');
          if (t.replace(/[\s|]/g, '')) out.push({ lvl: 0, t });
        }
      }
    });
    return out;
  }
  // páginas listas para imprimir o convertir en imagen
  // o: {what, slides (índices), frame, gray, print} -> {w, h (px), pw, ph (puntos), pages: [html], marks: [{title, page}]}
  function pagesFor(d, o) {
    const W = d.size.w, H = d.size.h, list = o.slides || [];
    const what = o.what || 'slides';
    const cls = 'pg' + (o.gray ? ' gray' : '') + (o.frame ? ' frame' : '');
    const titleOf = (i) => (i + 1) + '. ' + (O.title(d.slides[i]) || 'Diapositiva ' + (i + 1));
    const marks = [];
    if (what === 'slides') {
      const ph = o.print ? H - 1 : H;
      const pages = list.map((i, k) => {
        marks.push({ title: titleOf(i), page: k });
        return '<div class="' + cls + '" style="width:' + W + 'px;height:' + ph + 'px">' + slideMarkup(d, d.slides[i], i) + '</div>';
      });
      return { w: W, h: H, pw: W, ph: H, pages, marks, slideSize: true };
    }
    const today = PR.dateText(new Date(), 'short');
    const pages = [];
    const head = () => '<div class="hd"><span>' + esc(d.title || '') + '</span><span>' + esc(today) + '</span></div><div class="ft">' + (pages.length + 1) + '</div>';
    const page = (body) => '<div class="' + cls + '" style="width:' + A4.w + 'px;height:' + A4.h + 'px">' + body + '</div>';
    const thumbAt = (i, x, y, w) => '<div class="th bd" style="left:' + r2(x) + 'px;top:' + r2(y) + 'px;width:' + r2(w) + 'px;height:' + r2((w * H) / W) + 'px">' + RD.thumb(d, d.slides[i], w, { mode: 'export', inline: true, num: i + 1 }) + '</div>';
    if (what === 'notes') {
      for (const i of list) {
        const s = d.slides[i];
        const tw = Math.min(614, (460 * W) / H), th = (tw * H) / W;
        marks.push({ title: titleOf(i), page: pages.length });
        pages.push(page(head() + thumbAt(i, (A4.w - tw) / 2, 80, tw) + '<div class="nt" style="top:' + r2(80 + th + 34) + 'px;bottom:70px">' + esc((s.notes || '').trim()) + '</div>'));
      }
    } else if (GRID[what]) {
      const [cols, rows] = GRID[what], per = cols * rows;
      const X0 = 60, Y0 = 70, CW = 673, CH = 990, gap = 22, lines = what === 'h3';
      const cw = lines ? CW * 0.46 : what === 'h2' ? 560 : (CW - gap * (cols - 1)) / cols;
      const ch = (CH - gap * (rows - 1)) / rows;
      for (let p = 0; p < list.length; p += per) {
        let body = head();
        list.slice(p, p + per).forEach((i, k) => {
          const c = k % cols, r = Math.floor(k / cols);
          const w = Math.min(cw, (ch * W) / H), hh = (w * H) / W;
          const x = lines ? X0 : what === 'h2' ? (A4.w - w) / 2 : X0 + c * (cw + gap) + (cw - w) / 2;
          const y = Y0 + r * (ch + gap) + (ch - hh) / 2;
          marks.push({ title: titleOf(i), page: pages.length });
          body += thumbAt(i, x, y, w);
          if (lines) {
            const lx = X0 + cw + 30, lw = X0 + CW - lx, step = (hh - 12) / 6;
            for (let L = 0; L < 7; L++) body += '<div class="ln" style="left:' + r2(lx) + 'px;width:' + r2(lw) + 'px;top:' + r2(y + 6 + L * step) + 'px"></div>';
          }
        });
        pages.push(page(body));
      }
    } else {
      // esquema: bloques de texto repartidos en páginas según su alto real
      const blocks = [{ html: '<div class="ol-h">' + esc(d.title || '') + '</div>' }];
      for (const i of list) {
        blocks.push({ html: '<div class="ol-t">' + esc(titleOf(i)) + '</div>', mark: titleOf(i) });
        for (const l of bodyLines(d.slides[i])) blocks.push({ html: '<div class="ol-b" style="--l:' + l.lvl + '">' + esc(l.t) + '</div>' });
      }
      ensureCss();
      const meas = document.createElement('div');
      meas.className = 'pg';
      meas.style.cssText = 'position:absolute;left:-30000px;top:0;width:' + A4.w + 'px;height:auto;visibility:hidden';
      const box = document.createElement('div');
      box.className = 'ol';
      box.style.position = 'static';
      box.innerHTML = blocks.map((b) => b.html).join('');
      meas.appendChild(box);
      document.body.appendChild(meas);
      const hs = Array.from(box.children).map((n) => { const cs = getComputedStyle(n); return n.offsetHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0); });
      meas.remove();
      const limit = A4.h - 70 - 70;
      let cur = [], used = 0;
      const flush = () => { if (!cur.length) return; for (const k of cur) if (blocks[k].mark) marks.push({ title: blocks[k].mark, page: pages.length }); pages.push(page(head() + '<div class="ol">' + cur.map((k) => blocks[k].html).join('') + '</div>')); cur = []; used = 0; };
      hs.forEach((hh, k) => {
        // un título no se queda solo al final de la página
        const need = blocks[k].mark && k + 1 < hs.length ? hh + hs[k + 1] : hh;
        if (cur.length && used + need > limit) flush();
        cur.push(k); used += hh;
      });
      flush();
    }
    return { w: A4.w, h: A4.h, pw: A4.pw, ph: A4.ph, pages, marks };
  }

  // ---------------------------------------------------------------- imprimir
  async function print(o) {
    const d = A().deck.data;
    if (!o || !o.slides || !o.slides.length) { ui.toast('No hay diapositivas que imprimir.'); return; }
    ui.toast('Preparando la impresión…', 1500);
    await tick();
    const P = pagesFor(d, Object.assign({}, o, { print: true }));
    const size = P.slideSize ? P.w + 'px ' + P.h + 'px' : 'A4 portrait';
    const css = RD.css() + '\n' + PAGE_CSS + '\n@page{size:' + size + ';margin:0}html,body{margin:0;padding:0;background:#fff}' +
      '.pg{break-after:page;page-break-after:always}.pg:last-child{break-after:auto;page-break-after:auto}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}';
    const html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + esc(d.title || 'Presentación') + '</title><style>' + css + '</style></head><body>' + P.pages.join('') + '</body></html>';
    if (PR.android) {
      PR.android.print(d.title, html, P.slideSize ? P.w * 0.75 : P.pw, P.slideSize ? P.h * 0.75 : P.ph);
      return;
    }
    const frame = h('iframe', { title: 'Impresión', style: { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' } });
    document.body.appendChild(frame);
    const fd = frame.contentDocument;
    fd.open(); fd.write(html); fd.close();
    await Promise.all(Array.from(fd.images).map((im) => (im.complete ? null : new Promise((res) => { im.onload = im.onerror = res; }))));
    try { if (fd.fonts && fd.fonts.ready) await fd.fonts.ready; } catch (e) { /* sin fuentes web */ }
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } finally { setTimeout(() => frame.remove(), 3000); }
  }

  // ---------------------------------------------------------------- PDF
  // texto de PDF: ASCII entre paréntesis o UTF-16 en hexadecimal
  function pdfText(s) {
    s = String(s == null ? '' : s);
    if (/^[\x20-\x7e]*$/.test(s)) return '(' + s.replace(/[\\()]/g, '\\$&') + ')';
    let hex = 'FEFF';
    for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
    return '<' + hex + '>';
  }
  function pdfDate(t) {
    const p = (n) => String(n).padStart(2, '0');
    const off = -t.getTimezoneOffset(), ao = Math.abs(off);
    return '(D:' + t.getFullYear() + p(t.getMonth() + 1) + p(t.getDate()) + p(t.getHours()) + p(t.getMinutes()) + p(t.getSeconds()) + (off >= 0 ? '+' : '-') + p(Math.floor(ao / 60)) + "'" + p(ao % 60) + "')";
  }
  // imgs: [{bytes (JPEG), w, h}]; pw, ph: tamaño de página en puntos; meta: {title, author, subject, keywords, marks}
  function buildPdf(imgs, pw, ph, meta) {
    meta = meta || {};
    const enc = new TextEncoder();
    const parts = [], offs = [];
    let size = 0;
    const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
    const begin = (n) => { offs[n] = size; put(n + ' 0 obj\n'); };
    const n = imgs.length, P0 = 5, M0 = P0 + 3 * n;
    const marks = (meta.marks || []).filter((m) => m.page >= 0 && m.page < n);
    const total = M0 + marks.length;
    const W = r2(pw), H = r2(ph);
    put('%PDF-1.4\n');
    put(new Uint8Array([37, 226, 227, 207, 211, 10]));
    begin(1); put('<< /Type /Catalog /Pages 2 0 R' + (marks.length ? ' /Outlines 4 0 R /PageMode /UseOutlines' : '') + ' >>\nendobj\n');
    begin(2); put('<< /Type /Pages /Count ' + n + ' /Kids [' + imgs.map((x, i) => P0 + 3 * i + ' 0 R').join(' ') + '] >>\nendobj\n');
    const info = ['/Producer (Presentaciones)', '/Creator (Presentaciones)', '/CreationDate ' + pdfDate(new Date())];
    if (meta.title) info.push('/Title ' + pdfText(meta.title));
    if (meta.author) info.push('/Author ' + pdfText(meta.author));
    if (meta.subject) info.push('/Subject ' + pdfText(meta.subject));
    if (meta.keywords) info.push('/Keywords ' + pdfText(meta.keywords));
    begin(3); put('<< ' + info.join(' ') + ' >>\nendobj\n');
    begin(4); put(marks.length ? '<< /Type /Outlines /First ' + M0 + ' 0 R /Last ' + (total - 1) + ' 0 R /Count ' + marks.length + ' >>\nendobj\n' : '<< /Type /Outlines /Count 0 >>\nendobj\n');
    imgs.forEach((im, i) => {
      const p = P0 + 3 * i;
      begin(p); put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im' + i + ' ' + (p + 2) + ' 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ' + (p + 1) + ' 0 R >>\nendobj\n');
      const cs = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im' + i + ' Do Q';
      begin(p + 1); put('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream\nendobj\n');
      begin(p + 2); put('<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n');
      put(im.bytes);
      put('\nendstream\nendobj\n');
    });
    marks.forEach((m, k) => {
      const o = M0 + k;
      begin(o); put('<< /Title ' + pdfText(m.title) + ' /Parent 4 0 R' + (k ? ' /Prev ' + (o - 1) + ' 0 R' : '') + (k < marks.length - 1 ? ' /Next ' + (o + 1) + ' 0 R' : '') + ' /Dest [' + (P0 + 3 * m.page) + ' 0 R /Fit] >>\nendobj\n');
    });
    const xref = size;
    let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (let i = 1; i < total; i++) x += String(offs[i] || 0).padStart(10, '0') + ' 00000 n \n';
    put(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }
  async function pdf(o) {
    if (!o) o = await PR.dialogs.pdfOptions();
    if (!o) return;
    if (!o.slides || !o.slides.length) { ui.toast('No hay diapositivas en ese intervalo.'); return; }
    const d = A().deck.data;
    const P = pagesFor(d, o);
    const k = o.scale || 1.5;
    const css = RD.css() + '\n' + PAGE_CSS;
    const pg = progress('Exportar a PDF', P.pages.length + 1);
    try {
      const imgs = [];
      for (let i = 0; i < P.pages.length; i++) {
        if (pg.cancelled) return;
        pg.set(i, 'Página ' + (i + 1) + ' de ' + P.pages.length + '…');
        const c = await rasterHTML(P.pages[i], P.w, P.h, k, '#ffffff', css);
        const b = await canvasBlob(c, 'image/jpeg', 0.92);
        imgs.push({ bytes: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height });
        c.width = c.height = 1;
      }
      if (pg.cancelled) return;
      pg.set(P.pages.length, 'Creando el archivo…');
      const pr = d.props || {};
      const blob = buildPdf(imgs, P.pw, P.ph, { title: d.title, author: pr.author, subject: pr.subject, keywords: pr.keywords, marks: P.marks });
      ui.download(blob, nameOf(d) + '.pdf');
      ui.toast('PDF creado: ' + imgs.length + (imgs.length === 1 ? ' página.' : ' páginas.'));
    } catch (e) {
      console.error(e);
      ui.alert('No se pudo crear el PDF: ' + errText(e), 'Exportar a PDF');
    } finally { pg.done(); }
  }

  // ---------------------------------------------------------------- imágenes
  // o: {all, type: 'png' | 'jpeg' | 'svg', scale}
  async function images(o) {
    o = o || {};
    const a = A(), d = a.deck.data, base = nameOf(d);
    const type = o.type || 'png';
    try {
      if (type === 'svg') {
        const s = a.deck.slide(a.cur);
        const svg = await htmlToSvg(slideMarkup(d, s, a.cur), d.size.w, d.size.h, 1);
        ui.download(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + svg], { type: 'image/svg+xml' }), base + ' - diapositiva ' + (a.cur + 1) + '.svg');
        return;
      }
      const mime = type === 'jpeg' ? 'image/jpeg' : 'image/png', ext = type === 'jpeg' ? '.jpg' : '.png';
      // 1920 píxeles de ancho en una diapositiva panorámica
      const k = o.scale || Math.max(1, 1920 / d.size.w);
      if (!o.all) {
        const c = await slideCanvas(d, a.deck.slide(a.cur), { scale: k });
        ui.download(await canvasBlob(c, mime, 0.92), base + ' - diapositiva ' + (a.cur + 1) + ext);
        return;
      }
      const n = d.slides.length;
      const pg = progress('Exportar imágenes', n + 1);
      try {
        const files = [];
        for (let i = 0; i < n; i++) {
          if (pg.cancelled) return;
          pg.set(i, 'Diapositiva ' + (i + 1) + ' de ' + n + '…');
          const c = await slideCanvas(d, d.slides[i], { scale: k });
          const b = await canvasBlob(c, mime, 0.92);
          files.push({ name: 'Diapositiva' + (i + 1) + ext, data: new Uint8Array(await b.arrayBuffer()), store: true });
          c.width = c.height = 1;
        }
        if (pg.cancelled) return;
        pg.set(n, 'Comprimiendo…');
        ui.download(await PR.zip.zip(files), base + ' (imágenes).zip');
        ui.toast(n + (n === 1 ? ' imagen exportada.' : ' imágenes exportadas.'));
      } finally { pg.done(); }
    } catch (e) {
      console.error(e);
      ui.alert('No se pudieron exportar las imágenes: ' + errText(e), 'Exportar imágenes');
    }
  }

  // ---------------------------------------------------------------- vídeo
  function videoMime() {
    if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return null;
    const list = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return list.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || null;
  }
  // diapositivas del vídeo con sus tiempos: {items: [{slide, t0, td, hold, tr}], total}
  function videoPlan(d, o) {
    const items = [];
    let t = 0;
    for (const s of d.slides) {
      if (s.hidden && !o.hidden) continue;
      const fx = o.trans && s.trans && s.trans.fx && s.trans.fx !== 'none' ? s.trans.fx : null;
      const td = fx ? Math.max(0.2, Math.min(5, s.trans.dur || (AN().def('trans', fx) || {}).dur || 0.7)) : 0;
      const after = o.timings && s.advance && s.advance.after != null && isFinite(+s.advance.after) ? +s.advance.after : null;
      const hold = Math.max(0.5, after != null ? after : o.secs);
      items.push({ slide: s, t0: t, td, hold, tr: fx ? Object.assign({}, s.trans) : null });
      t += td + hold;
    }
    return { items, total: t };
  }
  const easeIO = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  const DIRV = { b: [0, 1], t: [0, -1], l: [-1, 0], r: [1, 0] };
  // fotograma de una transición entre dos lienzos (a: anterior o null = negro, b: nuevo); p de 0 a 1
  function drawTrans(g, a, b, tr, p, W, H) {
    const e = easeIO(Math.max(0, Math.min(1, p)));
    const fx = tr.fx, dir = tr.dir || ((AN().def('trans', fx) || {}).dirs || ['b'])[0];
    const v = DIRV[dir] || [0, 1];
    const img = (c, x, y, w, hh, alpha) => {
      if (!c) return;
      g.globalAlpha = alpha == null ? 1 : Math.max(0, Math.min(1, alpha));
      g.drawImage(c, x, y, w == null ? W : w, hh == null ? H : hh);
      g.globalAlpha = 1;
    };
    g.save();
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    switch (fx) {
      case 'push': img(a, -v[0] * W * e, -v[1] * H * e); img(b, v[0] * W * (1 - e), v[1] * H * (1 - e)); break;
      case 'cover': img(a, 0, 0); img(b, v[0] * W * (1 - e), v[1] * H * (1 - e)); break;
      case 'uncover': case 'reveal': img(b, 0, 0); img(a, -v[0] * W * e, -v[1] * H * e, null, null, fx === 'reveal' ? 1 - e : 1); break;
      case 'wipe': case 'split': case 'shape': case 'ripple': case 'clock': case 'curtains': {
        img(a, 0, 0);
        g.beginPath();
        if (fx === 'wipe') {
          if (dir === 'b') g.rect(0, H * (1 - e), W, H * e);
          else if (dir === 't') g.rect(0, 0, W, H * e);
          else if (dir === 'l') g.rect(0, 0, W * e, H);
          else g.rect(W * (1 - e), 0, W * e, H);
        } else if (fx === 'split') {
          if (dir === 'h') g.rect(0, (H / 2) * (1 - e), W, H * e); else g.rect((W / 2) * (1 - e), 0, W * e, H);
        } else if (fx === 'curtains') g.rect((W / 2) * (1 - e), 0, W * e, H);
        else if (fx === 'clock') { g.moveTo(W / 2, H / 2); g.arc(W / 2, H / 2, Math.hypot(W, H), -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * e); g.closePath(); }
        else g.arc(W / 2, H / 2, (Math.hypot(W, H) / 2) * e * 1.02, 0, Math.PI * 2);
        g.clip();
        img(b, 0, 0);
        break;
      }
      case 'zoom': {
        img(a, -W * 0.2 * e, -H * 0.2 * e, W * (1 + 0.4 * e), H * (1 + 0.4 * e), 1 - e);
        const s = 0.25 + 0.75 * e;
        img(b, (W * (1 - s)) / 2, (H * (1 - s)) / 2, W * s, H * s, e);
        break;
      }
      default: img(a, 0, 0); img(b, 0, 0, W, H, e);
    }
    g.restore();
  }
  function videoDialog() {
    const mime = videoMime();
    if (!mime || !document.createElement('canvas').captureStream) { ui.alert('Este navegador no puede grabar vídeo. Usa una versión reciente de Chrome, Edge o Firefox.', 'Exportar vídeo'); return; }
    const d = A().deck.data;
    const res = ui.select([['1080', 'Full HD (1080p)'], ['720', 'HD (720p)'], ['480', 'Estándar (480p)']], '1080');
    const secs = ui.numInput('5', { unit: 's', width: 64, label: 'Segundos en cada diapositiva' });
    const secIn = secs.tagName === 'INPUT' ? secs : secs.querySelector('input');
    const timed = d.slides.some((s) => s.advance && s.advance.after != null);
    const useT = ui.check('Usar los intervalos guardados de cada diapositiva', timed);
    const trans = ui.check('Incluir las transiciones', true);
    const hidden = ui.check('Incluir las diapositivas ocultas', false);
    const est = h('p.muted.small');
    const read = () => ({ res: +res.value, secs: Math.max(0.5, Math.min(600, ui.numOf(secs) || 5)), timings: useT.input.checked, trans: trans.input.checked, hidden: hidden.input.checked });
    const upd = () => {
      const p = videoPlan(d, read());
      est.textContent = 'Duración: ' + mmss(p.total) + ' (' + p.items.length + (p.items.length === 1 ? ' diapositiva' : ' diapositivas') + '), en formato ' + (/mp4/.test(mime) ? 'MP4' : 'WebM') + '. La grabación tarda lo mismo que el vídeo: deja esta pestaña a la vista mientras tanto. Las animaciones de los objetos no se incluyen.';
    };
    for (const x of [res, secIn, useT.input, trans.input, hidden.input]) { x.addEventListener('input', upd); x.addEventListener('change', upd); }
    upd();
    ui.dialog({
      title: 'Exportar vídeo', width: 470,
      body: h('div.form', ui.field('Calidad', res), ui.field('Segundos en cada diapositiva', secs), h('div.check-grid', useT, trans, hidden), est),
      buttons: [{ label: 'Cancelar' }, { label: 'Crear vídeo', primary: true, action: () => { const o = read(); setTimeout(() => recordVideo(d, o, mime), 0); } }],
    });
  }
  async function recordVideo(d, o, mime) {
    const plan = videoPlan(d, o);
    if (!plan.items.length) { ui.toast('No hay diapositivas para el vídeo.'); return; }
    const VH = o.res || 1080, VW = Math.round((VH * d.size.w) / d.size.h / 2) * 2;
    const k = VH / d.size.h;
    const pg = progress('Exportar vídeo', plan.items.length);
    const frames = [];
    let stream = null;
    try {
      // 1. cada diapositiva como imagen
      for (let i = 0; i < plan.items.length; i++) {
        if (pg.cancelled) return;
        pg.set(i, 'Preparando la diapositiva ' + (i + 1) + ' de ' + plan.items.length + '…');
        frames.push(await slideCanvas(d, plan.items[i].slide, { scale: k }));
      }
      // 2. grabación en tiempo real del lienzo
      const cv = document.createElement('canvas');
      cv.width = VW; cv.height = VH;
      const g = cv.getContext('2d');
      g.fillStyle = '#000';
      g.fillRect(0, 0, VW, VH);
      stream = cv.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: VH >= 1080 ? 8000000 : VH >= 720 ? 5000000 : 2500000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      const stopped = new Promise((res) => { rec.onstop = res; });
      const drawAt = (t) => {
        let i = plan.items.length - 1;
        while (i > 0 && plan.items[i].t0 > t) i--;
        const it = plan.items[i];
        if (it.tr && t < it.t0 + it.td) drawTrans(g, i ? frames[i - 1] : null, frames[i], it.tr, (t - it.t0) / it.td, VW, VH);
        else g.drawImage(frames[i], 0, 0, VW, VH);
      };
      pg.max(Math.max(1, Math.ceil(plan.total)));
      pg.note('Formato: ' + (/mp4/.test(mime) ? 'MP4' : 'WebM') + ' · ' + VW + '×' + VH);
      drawAt(0);
      rec.start(1000);
      const t0 = performance.now();
      const ok = await new Promise((res) => {
        const step = () => {
          if (pg.cancelled) { res(false); return; }
          const t = (performance.now() - t0) / 1000;
          if (t >= plan.total) { drawAt(plan.total - 0.001); res(true); return; }
          drawAt(t);
          pg.set(t, 'Grabando… ' + mmss(t) + ' de ' + mmss(plan.total));
          setTimeout(step, 1000 / 30);
        };
        step();
      });
      // el último fotograma se mantiene un instante para que quede grabado
      if (ok) await new Promise((res) => setTimeout(res, 250));
      rec.stop();
      await stopped;
      if (!ok) return;
      const type = mime.split(';')[0];
      ui.download(new Blob(chunks, { type }), nameOf(d) + (/mp4/.test(type) ? '.mp4' : '.webm'));
      ui.toast('Vídeo creado (' + mmss(plan.total) + ').');
    } catch (e) {
      console.error(e);
      ui.alert('No se pudo crear el vídeo: ' + errText(e), 'Exportar vídeo');
    } finally {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      for (const c of frames) c.width = c.height = 1;
      pg.done();
    }
  }

  // ---------------------------------------------------------------- página web
  // Reproductor de la página exportada. Se copia tal cual (con toString): no puede usar nada de fuera de él.
  // D: datos de la presentación; PR: PR.anim (el mismo motor de animaciones del programa) y dos ayudas.
  function PLAYER(D, PR) {
    'use strict';
    const AN = PR.anim, W = D.W, H = D.H, doc = document;
    const $ = (id) => doc.getElementById(id);
    const frame = $('pr-frame'), inner = $('pr-inner'), bar = $('pr-bar'), count = $('pr-count'), endEl = $('pr-end'), blank = $('pr-blank'), typed = $('pr-typed');
    const cssEsc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\\]]/g, '\\$&'));
    const order = [];
    D.slides.forEach((s, i) => { if (!s.hidden) order.push(i); });
    if (!order.length) order.push(0);
    const x = { pos: -1, idx: -1, steps: [], step: 0, layer: null, running: [], tok: 0, slideTok: 0, busy: null, advT: null, ended: false, blank: null, history: [], trigDone: [], across: new Map(), t0: 0 };
    const elNode = (L, id) => (L ? L.querySelector('.el[data-id="' + cssEsc(id) + '"]') : null);

    function fit() {
      const k = Math.max(0.02, Math.min(innerWidth / W, innerHeight / H));
      frame.style.width = W * k + 'px';
      frame.style.height = H * k + 'px';
      inner.style.transform = 'scale(' + k + ')';
    }
    // ----- efectos
    function targetOf(L, it) {
      const n = elNode(L, it.el);
      if (!n || it.para == null) return n;
      return n.querySelectorAll('.pa')[it.para] || null;
    }
    function pathEnd(it) {
      let px = 0, py = 0;
      try {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = doc.createElementNS(NS, 'svg'), p = doc.createElementNS(NS, 'path');
        p.setAttribute('d', AN.pathDOf(it));
        svg.appendChild(p);
        svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
        doc.body.appendChild(svg);
        const e = p.getPointAtLength(p.getTotalLength()), s0 = p.getPointAtLength(0);
        svg.remove();
        px = e.x - s0.x; py = e.y - s0.y;
      } catch (e) { /* sin SVG */ }
      const k = it.amt ? it.amt / 100 : 1;
      return it.rev ? [-px * k, -py * k] : [px * k, py * k];
    }
    function applyFinal(node, it) {
      if (!node) return;
      if (it.kind === 'in') { node.classList.remove('anim-hide'); node.style.visibility = ''; return; }
      if (it.kind === 'out') { node.classList.add('anim-hide'); return; }
      if (it.kind === 'path') { const p = pathEnd(it); node.style.translate = PR.round(p[0], 2) + 'px ' + PR.round(p[1], 2) + 'px'; return; }
      if (it.kind === 'em') {
        const amt = it.amt;
        if (it.fx === 'spin' && (amt || 360) % 360) node.style.rotate = (amt || 360) + 'deg';
        else if (it.fx === 'growShrink') node.style.scale = String((amt || 150) / 100);
        else if (it.fx === 'desaturate') node.style.filter = 'grayscale(1)';
        else if (it.fx === 'darken') node.style.filter = 'brightness(.55)';
        else if (it.fx === 'lighten') node.style.filter = 'brightness(1.5)';
        else if (it.fx === 'transparency') node.style.opacity = String((amt || 50) / 100);
      }
    }
    const isInstant = (it) => (it.kind === 'in' || it.kind === 'out') && (it.fx === 'appear' || it.fx === 'disappear' || (it.dur != null && !(it.dur > 0.002)));
    function runItem(node, it, box) {
      const t0 = Math.max(0, it.t0 || 0) * 1000;
      if (isInstant(it)) {
        let timer = null, resolve = null;
        const done = new Promise((res) => { resolve = res; });
        const fire = () => { timer = null; applyFinal(node, it); resolve(true); };
        if (t0 > 0) timer = setTimeout(fire, t0); else fire();
        return { item: it, done, finish() { if (timer) { clearTimeout(timer); fire(); } } };
      }
      let r = null;
      try { r = AN.play(node, it, box, W, H, null, { delay: t0 / 1000 }); } catch (e) { applyFinal(node, it); return { item: it, done: Promise.resolve(true), finish() {} }; }
      return { item: it, done: r.done, finish() { try { r.anim.finish(); } catch (e) { /* bucle infinito */ } } };
    }
    const boxOf = (s, id) => (s.boxes && s.boxes[id]) || { x: 0, y: 0, w: W, h: H };
    function trigItems(s, id) {
      const list = (s.anims || []).filter((a) => a.trig === id);
      if (!list.length) return null;
      const items = [];
      let lastStart = 0, end = 0;
      list.forEach((a, i) => {
        const parts = a.byPara && a.paras > 1 ? Array.from({ length: a.paras }, (_, k) => Object.assign({}, a, { para: k, start: k ? 'after' : a.start, delay: k ? 0 : a.delay })) : [Object.assign({}, a)];
        parts.forEach((it, k) => {
          const dd = Math.max(0, it.dur == null ? 0.5 : it.dur) * (it.rep && it.rep !== 'loop' ? it.rep : 1);
          let st = i === 0 && k === 0 ? 0 : it.start === 'with' ? lastStart : end;
          lastStart = st;
          st += it.delay || 0;
          it.t0 = st;
          end = Math.max(end, st + dd);
          items.push(it);
        });
      });
      return items;
    }
    // ----- capas
    function prepMedia(L, s) {
      for (const m of s.media || []) {
        const node = elNode(L, m.id), v = node && node.querySelector('video, audio');
        if (!v) continue;
        if (x.across.has(m.id)) { v.removeAttribute('src'); continue; }
        v.preload = 'auto';
        if (v.tagName === 'VIDEO' && D.controls !== false) v.controls = true;
        const st = m.start || 0, en = m.end || 0;
        if (st) v.addEventListener('loadedmetadata', () => { try { v.currentTime = st; } catch (e) { /* */ } }, { once: true });
        if (m.loop) { v.loop = false; v.addEventListener('ended', () => { try { v.currentTime = st; } catch (e) { /* */ } v.play().catch(() => {}); }); }
        v.addEventListener('timeupdate', () => {
          const t = v.currentTime, endT = en || v.duration || 0;
          if (en && t >= en - 0.05) { if (m.loop) { try { v.currentTime = st; } catch (e) { /* */ } } else v.pause(); }
          let vol = 1;
          if (m.fadeIn) vol = Math.min(vol, Math.max(0, (t - st) / m.fadeIn));
          if (m.fadeOut && endT) vol = Math.min(vol, Math.max(0, (endT - t) / m.fadeOut));
          try { v.volume = Math.max(0, Math.min(1, vol)); } catch (e) { /* */ }
        });
      }
    }
    function build(idx, state, extra) {
      const s = D.slides[idx];
      const L = doc.createElement('div');
      L.className = 'pr-layer';
      L.innerHTML = s.html;
      if (!D.noAnim) {
        const hid = AN.initiallyHidden(s);
        for (const id of hid.els) { const n = elNode(L, id); if (n) n.classList.add('anim-hide'); }
        for (const id of hid.paras.keys()) { const n = elNode(L, id); if (n) n.querySelectorAll('.pa').forEach((p) => p.classList.add('anim-hide')); }
        const st = AN.steps(s);
        const upTo = state === 'end' ? st.length : state || 0;
        for (let k = 0; k < upTo && k < st.length; k++) for (const it of st[k].items) applyFinal(targetOf(L, it), it);
        for (const it of extra || []) applyFinal(targetOf(L, it), it);
      }
      prepMedia(L, s);
      return L;
    }
    function finishTrans() { for (const a of inner.getAnimations ? inner.getAnimations({ subtree: true }) : []) { try { a.finish(); } catch (e) { /* */ } } }
    function show(idx, state, tr, extra) {
      const old = x.layer, prev = x.idx;
      const L = build(idx, state, extra);
      const fx = tr && tr.fx && tr.fx !== 'none' ? tr.fx : null;
      let black = null;
      if (!old && fx) { black = doc.createElement('div'); black.className = 'pr-layer pr-black'; inner.appendChild(black); }
      inner.appendChild(L);
      x.layer = L; x.idx = idx;
      if (old) old.querySelectorAll('video,audio').forEach((m) => { try { m.pause(); } catch (e) { /* */ } });
      let p = null;
      try {
        if (fx === 'morph' && old && prev >= 0) p = AN.morph(old, L, D.slides[prev], D.slides[idx], tr.dur);
        else if (fx) p = AN.transition(old || black, L, tr, W, H);
      } catch (e) { p = null; }
      return Promise.resolve(p).catch(() => null).then(() => { if (old && old.parentNode && old !== x.layer) old.remove(); if (black) black.remove(); });
    }
    // ----- navegación
    function finishRunning() { const list = x.running; x.running = []; x.tok++; for (const r of list) r.finish(); }
    function playItems(items) {
      const s = D.slides[x.idx], runs = [];
      for (const it of items) { const node = targetOf(x.layer, it); if (node) runs.push(runItem(node, it, boxOf(s, it.el))); }
      x.running = runs;
      const tok = ++x.tok;
      Promise.all(runs.filter((r) => r.item.rep !== 'loop').map((r) => r.done)).then(() => { if (x.tok === tok) { x.running = []; schedule(); } });
    }
    function playStep(k) {
      const st = x.steps[k];
      if (!st) return;
      x.step = k + 1;
      clearTimeout(x.advT);
      playItems(st.items);
    }
    function next(auto) {
      if (x.blank) { setBlank(null); return; }
      if (x.ended) return;
      if (x.busy) { finishTrans(); return; }
      if (x.running.length) finishRunning();
      if (x.step < x.steps.length) { playStep(x.step); return; }
      advance();
    }
    function advance() {
      if (x.pos < order.length - 1) goPos(x.pos + 1);
      else if (D.loop || D.kiosk) goPos(0);
      else showEnd(true);
    }
    function prev() {
      if (x.blank) { setBlank(null); return; }
      if (x.ended) { showEnd(false); return; }
      if (x.busy) finishTrans();
      finishRunning();
      const first = x.steps[0] && x.steps[0].auto ? 1 : 0;
      if (x.step > first) { x.step--; clearTimeout(x.advT); show(x.idx, x.step, null, x.trigDone); schedule(); return; }
      if (x.pos > 0) goPos(x.pos - 1, { state: 'end', trans: false });
      else if (D.loop) goPos(order.length - 1, { state: 'end', trans: false });
    }
    function goIdx(idx, o) {
      if (idx < 0 || idx >= D.slides.length) return;
      let pos = order.indexOf(idx);
      if (pos < 0) {
        let at = order.findIndex((i) => i > idx);
        if (at < 0) at = order.length;
        order.splice(at, 0, idx);
        if (at <= x.pos) x.pos++;
        pos = at;
      }
      goPos(pos, o);
    }
    async function goPos(pos, o) {
      o = o || {};
      pos = Math.max(0, Math.min(order.length - 1, pos));
      finishRunning();
      clearTimeout(x.advT); x.advT = null;
      if (x.busy) finishTrans();
      x.blank = null; paintBlank();
      if (x.ended) showEnd(false);
      if (x.idx >= 0 && order[pos] !== x.idx) { x.history.push(x.idx); if (x.history.length > 100) x.history.shift(); }
      x.pos = pos;
      const idx = order[pos], s = D.slides[idx];
      x.steps = D.noAnim ? [] : AN.steps(s);
      x.step = o.state === 'end' ? x.steps.length : 0;
      x.trigDone = [];
      const tr = o.trans === false || D.noTrans ? null : o.trans || s.trans || null;
      const tok = ++x.slideTok;
      x.busy = show(idx, x.step, tr);
      paint();
      await x.busy;
      if (x.slideTok !== tok) return;
      x.busy = null;
      x.t0 = performance.now();
      startMedia(s);
      if (x.step === 0 && x.steps[0] && x.steps[0].auto) playStep(0); else schedule();
    }
    // avance automático con los intervalos guardados (o cada 8 s en modo quiosco)
    function schedule() {
      clearTimeout(x.advT); x.advT = null;
      if (x.ended || x.busy || x.running.length || x.idx < 0) return;
      const adv = D.slides[x.idx].advance || {};
      let after = D.useTimings && adv.after != null ? +adv.after : null;
      if (after == null && D.kiosk) after = 8;
      if (after == null || !isFinite(after)) return;
      const left = Math.max(0, x.steps.length - x.step);
      const remain = Math.max(0, after - (performance.now() - x.t0) / 1000);
      const wait = left ? Math.max(0.6, remain / (left + 1)) : remain;
      x.advT = setTimeout(() => { x.advT = null; next(true); }, wait * 1000);
    }
    // ----- multimedia, vínculos y desencadenadores
    function startMedia(s) {
      for (const m of s.media || []) {
        if (m.startMode !== 'auto') continue;
        const node = elNode(x.layer, m.id), v = node && node.querySelector('video, audio');
        if (!v) continue;
        if (m.across) {
          if (x.across.has(m.id)) continue;
          // el sonido sigue en las diapositivas siguientes: sale de la capa
          const au = new Audio(v.getAttribute('src'));
          au.loop = !!m.loop;
          v.removeAttribute('src');
          x.across.set(m.id, au);
          au.play().catch(() => {});
          continue;
        }
        v.play().catch(() => {});
      }
    }
    function toggleMedia(id) {
      const au = x.across.get(id);
      if (au) { if (au.paused) au.play().catch(() => {}); else au.pause(); return; }
      const node = elNode(x.layer, id), v = node && node.querySelector('video, audio');
      const m = (D.slides[x.idx].media || []).find((q) => q.id === id);
      if (v && m && m.across && v.getAttribute('src')) {
        const a2 = new Audio(v.getAttribute('src'));
        a2.loop = !!m.loop;
        v.removeAttribute('src');
        x.across.set(id, a2);
        a2.play().catch(() => {});
        return;
      }
      if (!v) return;
      if (v.paused) v.play().catch(() => {}); else v.pause();
    }
    function follow(link) {
      if (!link) return;
      if (link.url) { if (!/^\s*(javascript|data|vbscript):/i.test(link.url)) { try { window.open(link.url, '_blank', 'noopener'); } catch (e) { /* */ } } return; }
      if (link.slide) { const i = D.slides.findIndex((s) => s.id === link.slide); if (i >= 0) goIdx(i); return; }
      switch (link.act) {
        case 'next': finishRunning(); x.step = x.steps.length; advance(); break;
        case 'prev': if (x.pos > 0) goPos(x.pos - 1); break;
        case 'first': goPos(0); break;
        case 'last': goPos(order.length - 1); break;
        case 'lastViewed': if (x.history.length) goIdx(x.history.pop()); break;
        case 'end': showEnd(true); break;
        default: break;
      }
    }
    function playTrigger(id) {
      if (D.noAnim) return false;
      const items = trigItems(D.slides[x.idx], id);
      if (!items) return false;
      finishRunning();
      x.trigDone.push(...items);
      playItems(items);
      return true;
    }
    // ----- pantalla en negro o en blanco, final y barra
    function setBlank(kind) { x.blank = kind && x.blank !== kind ? kind : null; paintBlank(); }
    function paintBlank() { blank.className = x.blank || ''; }
    function showEnd(on) {
      x.ended = !!on;
      endEl.classList.toggle('on', x.ended);
      if (x.ended) { finishRunning(); clearTimeout(x.advT); }
      paint();
    }
    function paint() {
      count.textContent = (x.pos + 1) + ' / ' + order.length;
      const n = x.idx + 1;
      try { if (n > 0 && location.hash !== '#' + n) history.replaceState(null, '', '#' + n); } catch (e) { /* archivo local sin historial */ }
    }
    let hideT = null;
    function wake() {
      bar.classList.add('on');
      doc.body.classList.remove('nocursor');
      clearTimeout(hideT);
      hideT = setTimeout(() => { bar.classList.remove('on'); doc.body.classList.add('nocursor'); }, 2600);
    }
    function toggleFull() {
      try {
        if (doc.fullscreenElement) doc.exitFullscreen();
        else if (doc.documentElement.requestFullscreen) doc.documentElement.requestFullscreen();
      } catch (e) { /* sin pantalla completa */ }
    }
    // ----- eventos
    let num = '', touch = null, skipClick = false;
    function onClick(e) {
      if (e.button !== 0) return;
      if (skipClick) { skipClick = false; return; }
      if (x.blank) { setBlank(null); return; }
      if (x.ended) return;
      const t = e.target;
      if (t.closest('video[controls], iframe')) return;
      const ln = t.closest('.lnk[data-link], .el[data-link]');
      if (ln) { try { follow(JSON.parse(ln.getAttribute('data-link'))); } catch (err) { /* vínculo dañado */ } return; }
      const s = D.slides[x.idx];
      let node = t.closest('.el[data-id]');
      while (node) {
        const id = node.getAttribute('data-id');
        if (s.zooms && s.zooms[id] != null) { goIdx(s.zooms[id], { trans: { fx: 'zoom', dur: 0.8 } }); return; }
        if ((s.media || []).some((m) => m.id === id)) { toggleMedia(id); return; }
        if (playTrigger(id)) return;
        node = node.parentElement && node.parentElement.closest('.el[data-id]');
      }
      if (D.kiosk) return;
      const adv = s.advance || {};
      if (adv.click === false && x.step >= x.steps.length) return;
      next();
    }
    function onKey(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key;
      if (/^[0-9]$/.test(k)) { num += k; typed.textContent = num; typed.classList.add('on'); return; }
      if (k === 'Enter' && num) {
        const n = parseInt(num, 10);
        num = ''; typed.classList.remove('on');
        if (n >= 1 && n <= D.slides.length) goIdx(n - 1);
        e.preventDefault();
        return;
      }
      if (num && k !== 'Shift') { num = ''; typed.classList.remove('on'); }
      if (D.kiosk && k !== 'f' && k !== 'F' && k !== 'Escape') return;
      switch (k) {
        case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': case 'Enter': case 'n': case 'N': next(); break;
        case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': case 'p': case 'P': prev(); break;
        case 'Home': goPos(0); break;
        case 'End': goPos(order.length - 1); break;
        case 'b': case 'B': case '.': setBlank('black'); break;
        case 'w': case 'W': case ',': setBlank('white'); break;
        case 'f': case 'F': toggleFull(); break;
        default: return;
      }
      e.preventDefault();
    }
    addEventListener('resize', fit);
    frame.addEventListener('click', onClick);
    blank.addEventListener('click', () => setBlank(null));
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('mousemove', wake);
    frame.addEventListener('touchstart', (e) => { const p = e.changedTouches[0]; touch = { x: p.clientX, y: p.clientY }; }, { passive: true });
    frame.addEventListener('touchend', (e) => {
      if (!touch) return;
      const p = e.changedTouches[0], dx = p.clientX - touch.x, dy = p.clientY - touch.y;
      touch = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { skipClick = true; setTimeout(() => { skipClick = false; }, 400); if (dx < 0) next(); else prev(); }
    }, { passive: true });
    $('pr-prev').addEventListener('click', (e) => { e.stopPropagation(); prev(); });
    $('pr-next').addEventListener('click', (e) => { e.stopPropagation(); next(); });
    $('pr-full').addEventListener('click', (e) => { e.stopPropagation(); toggleFull(); });
    $('pr-restart').addEventListener('click', (e) => { e.stopPropagation(); goPos(0); });
    addEventListener('hashchange', () => { const m = /^#(\d+)$/.exec(location.hash); if (m && +m[1] - 1 !== x.idx) goIdx(+m[1] - 1); });
    fit();
    wake();
    const m0 = /^#(\d+)$/.exec(location.hash);
    goIdx(m0 && +m0[1] >= 1 && +m0[1] <= D.slides.length ? +m0[1] - 1 : order[0]);
  }
  const PLAYER_CSS = (W, H) => [
    'html,body{margin:0;height:100%;background:#000;overflow:hidden}',
    'body{font:14px/1.4 "Segoe UI",system-ui,-apple-system,sans-serif;color:#eee;-webkit-user-select:none;user-select:none}',
    'body.nocursor,body.nocursor *{cursor:none!important}',
    '#pr-stage{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}',
    '#pr-frame{position:relative;overflow:hidden;flex:none;background:#000}',
    '#pr-inner{position:absolute;left:0;top:0;width:' + W + 'px;height:' + H + 'px;transform-origin:0 0;perspective:1800px}',
    '.pr-layer{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;backface-visibility:hidden}',
    '.pr-black{background:#000}',
    '.anim-hide{visibility:hidden!important}',
    '#pr-frame .haslink,#pr-frame .lnk,#pr-frame .t-zoom,#pr-frame .t-video,#pr-frame .t-audio{cursor:pointer}',
    '#pr-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:4px;border-radius:8px;background:rgba(28,28,30,.78);opacity:0;transition:opacity .25s;z-index:6}',
    '#pr-bar.on,#pr-bar:hover,#pr-bar:focus-within{opacity:1}',
    '#pr-bar button{display:inline-flex;align-items:center;justify-content:center;height:34px;min-width:34px;padding:0 8px;border:0;border-radius:6px;background:none;color:#f2f2f2;cursor:pointer;font:inherit}',
    '#pr-bar button:hover{background:rgba(255,255,255,.16)}',
    '#pr-bar button:focus-visible,#pr-end button:focus-visible{outline:2px solid #ff9a6b;outline-offset:1px}',
    '#pr-count{min-width:70px;text-align:center;font-variant-numeric:tabular-nums}',
    '#pr-blank{position:fixed;inset:0;display:none;z-index:4}',
    '#pr-blank.black{display:block;background:#000}#pr-blank.white{display:block;background:#fff}',
    '#pr-end{position:fixed;inset:0;display:none;z-index:5;background:#000;color:#ccc;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-size:16px}',
    '#pr-end.on{display:flex}',
    '#pr-end button{padding:8px 16px;border-radius:6px;border:1px solid #666;background:#222;color:#eee;font:inherit;cursor:pointer}',
    '#pr-typed{position:fixed;right:18px;bottom:18px;padding:4px 10px;border-radius:6px;background:rgba(28,28,30,.8);font-size:18px;display:none;z-index:6}',
    '#pr-typed.on{display:block}',
  ].join('\n');
  const ICO = (d) => '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  const PLAYER_BODY = '<div id="pr-stage"><div id="pr-frame" role="region" aria-label="Diapositivas"><div id="pr-inner"></div></div></div>' +
    '<div id="pr-blank"></div><div id="pr-end"><div>Fin de la presentación.</div><button type="button" id="pr-restart">Volver a empezar</button></div><div id="pr-typed"></div>' +
    '<div id="pr-bar" role="toolbar" aria-label="Presentación"><button type="button" id="pr-prev" title="Anterior (flecha izquierda)" aria-label="Anterior">' + ICO('M10 3L5 8l5 5') + '</button>' +
    '<span id="pr-count" aria-live="polite"></span><button type="button" id="pr-next" title="Siguiente (flecha derecha o espacio)" aria-label="Siguiente">' + ICO('M6 3l5 5-5 5') + '</button>' +
    '<button type="button" id="pr-full" title="Pantalla completa (F)" aria-label="Pantalla completa">' + ICO('M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10') + '</button></div>';
  // datos de una diapositiva para el reproductor
  function playerSlide(d, s, i) {
    const theme = RD.themeFor(d, s);
    const anims = (s.anims || []).map((a) => (a.kind === 'em' ? Object.assign({}, a, { c: TH.color(a.c || 'acc2', theme) || '#ed7d31' }) : Object.assign({}, a)));
    const boxes = {};
    for (const a of anims) {
      if (boxes[a.el]) continue;
      const b = O.absBox(s, a.el);
      if (b) boxes[a.el] = { x: r2(b.x), y: r2(b.y), w: r2(b.w), h: r2(b.h) };
    }
    const media = [], zooms = {};
    O.walk(s.els, (e) => {
      if ((e.type === 'video' && !e.embed) || e.type === 'audio') media.push({ id: e.id, startMode: e.startMode || 'click', start: e.start || 0, end: e.end || 0, loop: !!e.loop, fadeIn: e.fadeIn || 0, fadeOut: e.fadeOut || 0, across: e.type === 'audio' && !!e.across });
      if (e.type === 'zoom' && e.target) { const ti = d.slides.findIndex((t) => t.id === e.target); if (ti >= 0) zooms[e.id] = ti; }
    });
    return {
      id: s.id, hidden: !!s.hidden, title: O.title(s),
      html: RD.slideHTML(d, s, { mode: 'show', inline: true, num: i + 1 }),
      trans: s.trans || null, advance: s.advance || null, anims, boxes, media, zooms,
      els: s.els.map((e) => ({ id: e.id, type: e.type, name: e.name || '', x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot || 0 })),
    };
  }
  // página HTML completa (también la usan las pruebas)
  function htmlPage(d) {
    const sh = d.show || {};
    const data = {
      title: d.title || 'Presentación', W: d.size.w, H: d.size.h,
      loop: !!sh.loop, kiosk: !!sh.kiosk, useTimings: sh.useTimings !== false, noAnim: !!sh.noAnim, noTrans: !!sh.noTrans, controls: sh.mediaControls !== false,
      slides: d.slides.map((s, i) => playerSlide(d, s, i)),
    };
    const json = JSON.stringify(data).replace(/</g, '\\u003c');
    const mini = 'window.PR={round:function(v,d){var k=Math.pow(10,d==null?2:d);return Math.round(v*k)/k},themes:{color:function(r){return /^#[0-9a-f]{3,8}$/i.test(r||"")?r:null}}};';
    return '<!DOCTYPE html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="generator" content="Presentaciones">' +
      '<title>' + esc(data.title) + '</title><style>' + RD.css() + '\n' + PLAYER_CSS(data.W, data.H) + '</style></head><body>' + PLAYER_BODY +
      '<script type="application/json" id="pr-data">' + json + '</script>\n<script>\n' + mini + '\n(' + AN().source + ')(window);\n(' + PLAYER.toString() + ')(JSON.parse(document.getElementById("pr-data").textContent), window.PR);\n</script></body></html>';
  }
  async function html() {
    const d = A().deck.data;
    ui.toast('Preparando la página web…', 2000);
    await tick();
    try {
      ui.download(new Blob([htmlPage(d)], { type: 'text/html;charset=utf-8' }), nameOf(d) + '.html');
      ui.toast('Página web creada: ábrela con cualquier navegador para presentar (flechas, espacio o clic; F para pantalla completa).', 6000);
    } catch (e) {
      console.error(e);
      ui.alert('No se pudo crear la página web: ' + errText(e), 'Exportar página web');
    }
  }

  // ---------------------------------------------------------------- esquema y notas en texto
  function outlineText(d, kind) {
    const lines = [];
    d.slides.forEach((s, i) => {
      const title = O.title(s);
      if (kind === 'notes') {
        lines.push('Diapositiva ' + (i + 1) + (title ? ': ' + title : ''));
        lines.push((s.notes || '').trim() || '(Sin notas)');
      } else if (kind === 'txt') {
        lines.push(title || 'Diapositiva ' + (i + 1));
        for (const l of bodyLines(s)) lines.push('\t'.repeat(l.lvl + 1) + l.t);
      } else {
        lines.push('# ' + (title || 'Diapositiva ' + (i + 1)));
        for (const l of bodyLines(s)) lines.push('  '.repeat(l.lvl) + '- ' + l.t);
        if (s.notes && s.notes.trim()) lines.push('', 'Notas: ' + s.notes.trim());
      }
      lines.push('');
    });
    return lines.join('\n');
  }
  function outline(kind) {
    const d = A().deck.data;
    const md = kind === 'md';
    ui.download(new Blob([outlineText(d, kind)], { type: (md ? 'text/markdown' : 'text/plain') + ';charset=utf-8' }), nameOf(d) + (kind === 'notes' ? ' (notas)' : '') + (md ? '.md' : '.txt'));
  }

  PR.exporter = {
    print, pdf, images, videoDialog, html, outline, elsToPNG, slideCanvas, toPng, pptxHooks,
    // para las pruebas y otros módulos
    pagesFor, buildPdf, rasterHTML, htmlToSvg, htmlPage, outlineText, videoPlan, bodyLines, PLAYER,
  };
})();

/* Presentación con diapositivas: pantalla completa, vista de lectura en ventana y vista Moderador (con una
   ventana aparte para la audiencia), transiciones, animaciones por pasos, desencadenadores, vínculos y acciones,
   zoom de diapositiva y de sección, lápiz, marcador, borrador y puntero láser, pantalla negra o blanca,
   todas las diapositivas, lupa, subtítulos en directo, ensayo de intervalos, entrenador de orador
   y vistas previas de transiciones y animaciones en el editor. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops;
  const A = () => PR.app, AN = () => PR.anim;
  const S = (PR.show = { active: false });

  let ss = null; // sesión en curso
  let pv = null; // vista previa en el editor
  const now = () => performance.now();
  const cssEsc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\\]]/g, '\\$&'));
  const r1 = (v) => Math.round(v * 10) / 10;
  const hms = (sec) => { sec = Math.max(0, Math.floor(sec)); const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), s2 = sec % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : String(mm)) + ':' + String(s2).padStart(2, '0'); };

  // ---------------------------------------------------------------- estilos (también para la ventana de la audiencia)
  const CSS = [
    '#show{position:fixed;inset:0;z-index:250;background:#000;color:#eee;font:13px/1.4 "Segoe UI",system-ui,-apple-system,sans-serif;user-select:none;-webkit-user-select:none;outline:none;overflow:hidden}',
    '#show *{box-sizing:border-box}',
    '.sh-host{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}',
    '.sh-frame{position:relative;overflow:hidden;flex:none;background:#000;touch-action:none}',
    '.sh-inner{position:absolute;left:0;top:0;transform-origin:0 0;perspective:1800px}',
    '.sh-layer{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;backface-visibility:hidden}',
    '.sh-layer.sh-black{background:#000}',
    '.anim-hide{visibility:hidden!important}',
    '.sh-ink{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}',
    '.sh-ink.off{display:none}',
    '.sh-laser{position:absolute;left:0;top:0;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;pointer-events:none;display:none;background:radial-gradient(circle,#fff 0 18%,currentColor 30% 55%,transparent 72%);filter:drop-shadow(0 0 6px currentColor)}',
    '.sh-blank{position:absolute;inset:0;display:none;z-index:3}',
    '.sh-blank.black{display:block;background:#000}.sh-blank.white{display:block;background:#fff}',
    '.sh-end{position:absolute;inset:0;display:none;z-index:3;background:#000;color:#ccc;font-size:16px;align-items:flex-start;justify-content:center;padding-top:6%}',
    '.sh-end.on{display:flex}',
    '.sh-cap{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);max-width:88%;padding:.3em .7em;background:rgba(0,0,0,.75);color:#fff;font-size:22px;line-height:1.35;border-radius:4px;text-align:center;display:none;z-index:4;white-space:pre-wrap}',
    '.sh-cap.on{display:block}',
    '#show .sh-frame a,#show .sh-frame .haslink,#show .sh-frame .lnk,#show .sh-frame .t-zoom{cursor:pointer}',
    '#show[data-tool=pen] .sh-frame,#show[data-tool=hl] .sh-frame{cursor:crosshair}',
    '#show[data-tool=eraser] .sh-frame{cursor:cell}',
    '#show[data-tool=laser] .sh-frame,#show[data-tool=laser] .sh-frame *{cursor:none!important}',
    '#show.nocursor,#show.nocursor *{cursor:none!important}',
    '.sh-bar{position:absolute;left:16px;bottom:16px;display:flex;gap:2px;padding:4px;border-radius:8px;background:rgba(28,28,30,.72);opacity:0;transition:opacity .25s;z-index:6}',
    '.sh-bar.on,.sh-bar:hover,.sh-bar:focus-within{opacity:1}',
    '.sh-bar button,.pv-btn,.sh-wbar button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;min-width:34px;padding:0 8px;border:0;border-radius:6px;background:none;color:#f2f2f2;cursor:pointer;font:inherit}',
    '.sh-bar button:hover,.pv-btn:hover,.sh-wbar button:hover{background:rgba(255,255,255,.16)}',
    '.sh-bar button.on,.pv-btn.on{background:rgba(255,154,107,.32)}',
    '.sh-bar button:focus-visible,.pv-btn:focus-visible,.sh-wbar button:focus-visible{outline:2px solid #ff9a6b;outline-offset:1px}',
    '.sh-typed{position:absolute;right:18px;bottom:18px;padding:4px 10px;border-radius:6px;background:rgba(28,28,30,.8);font-size:18px;display:none;z-index:6}',
    '.sh-typed.on{display:block}',
    '.sh-grid{position:absolute;inset:0;z-index:7;background:rgba(22,22,24,.97);overflow:auto;padding:22px;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:18px;align-content:start}',
    '.sh-gi{display:flex;flex-direction:column;gap:4px;padding:3px;border:2px solid transparent;border-radius:6px;background:none;color:#ddd;cursor:pointer;text-align:left;font:inherit}',
    '.sh-gi:hover{border-color:#777}.sh-gi.cur{border-color:#ff9a6b}.sh-gi.hid{opacity:.55}',
    '.sh-gth{position:relative;overflow:hidden;background:#fff;display:block}',
    '.sh-gi span.cap{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.sh-grid-head{grid-column:1/-1;display:flex;align-items:center;gap:12px;font-size:16px}',
    '.sh-grid-head button{margin-left:auto}',
    '.sh-rec,.sh-coach{position:absolute;top:12px;z-index:6;display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:8px;background:rgba(36,36,38,.9);font-variant-numeric:tabular-nums}',
    '.sh-rec{left:12px}.sh-coach{right:12px;flex-direction:column;align-items:flex-start;gap:2px;max-width:300px}',
    '.sh-rec b{font-size:16px;min-width:64px;text-align:center}',
    '#show.sh-window{background:#202124}',
    '#show.sh-window>.sh-host{bottom:40px}',
    '.sh-wbar{position:absolute;left:0;right:0;bottom:0;height:40px;display:flex;align-items:center;gap:6px;padding:0 10px;background:#2b2c30;color:#eee}',
    '.sh-wbar .ttl{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#bbb}',
    '.sh-count{font-variant-numeric:tabular-nums;padding:0 6px;color:#ddd;white-space:nowrap}',
    '#show.sh-presenter{background:#1d1e21;display:flex;flex-direction:column}',
    '.pv-top,.pv-bottom{flex:none;display:flex;align-items:center;gap:6px;padding:6px 12px;background:#2a2b2f}',
    '.pv-timer{font-size:22px;font-variant-numeric:tabular-nums;min-width:96px}',
    '.pv-clock{color:#aaa;font-variant-numeric:tabular-nums;margin-left:8px}',
    '.pv-sp{flex:1}',
    '.pv-main{flex:1;min-height:0;display:flex;gap:14px;padding:12px}',
    '.pv-curwrap{position:relative;flex:1.65;min-width:0;display:flex;flex-direction:column;gap:6px}',
    '.pv-cur{position:relative;flex:1;min-height:0}',
    '.pv-side{flex:1;min-width:240px;display:flex;flex-direction:column;gap:10px;min-height:0}',
    '.pv-label{color:#a8abb2;font-size:12px;display:flex;align-items:center;gap:8px}',
    '.pv-nexthost{position:relative;flex:0.95;min-height:80px}',
    '.pv-notesbar{display:flex;align-items:center;gap:4px}',
    '.pv-notes{flex:1.15;min-height:60px;overflow:auto;background:#27282c;border-radius:6px;padding:12px 14px;white-space:pre-wrap;line-height:1.45;color:#eee;user-select:text;-webkit-user-select:text}',
    '.pv-notes.empty{color:#888;font-style:italic}',
    '.pv-end{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#999;background:#000}',
    '.sh-audbody{margin:0;background:#000;overflow:hidden}',
    '.sh-prev{position:absolute;z-index:40;background:#000;cursor:pointer;display:flex;align-items:center;justify-content:center;overflow:hidden}',
    '.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
  ].join('\n');
  function injectCss(doc) {
    if (doc.getElementById('show-css')) return;
    const st = doc.createElement('style');
    st.id = 'show-css';
    st.textContent = CSS;
    doc.head.appendChild(st);
  }

  // ---------------------------------------------------------------- utilidades de animación
  // nodo animado: el elemento o, con «por párrafo», uno de sus párrafos
  function targetOf(layer, it) {
    if (!layer) return null;
    const n = layer.querySelector('.el[data-id="' + cssEsc(it.el) + '"]');
    if (!n || it.para == null) return n;
    const paras = n.querySelectorAll('.pa');
    return paras[it.para] || null;
  }
  const boxOf = (slide, id, W, H) => { const b = O.absBox(slide, id) || O.el(slide, id); return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : { x: 0, y: 0, w: W, h: H }; };
  // punto final de una trayectoria (para dibujar el estado tras la animación sin reproducirla)
  function pathEnd(it) {
    const d = AN().pathDOf(it);
    let x = 0, y = 0;
    try {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.appendChild(svg);
      const e = p.getPointAtLength(p.getTotalLength()), s0 = p.getPointAtLength(0);
      svg.remove();
      x = e.x - s0.x; y = e.y - s0.y;
    } catch (e) { /* sin SVG */ }
    const k = it.amt ? it.amt / 100 : 1;
    return it.rev ? [-x * k, -y * k] : [x * k, y * k];
  }
  // aplica sin animar el estado final de un efecto
  function applyFinal(node, it) {
    if (!node) return;
    if (it.kind === 'in') { node.classList.remove('anim-hide'); node.style.visibility = ''; return; }
    if (it.kind === 'out') { node.classList.add('anim-hide'); return; }
    if (it.kind === 'path') { const p = pathEnd(it); node.style.translate = PR.round(p[0], 2) + 'px ' + PR.round(p[1], 2) + 'px'; return; }
    if (it.kind === 'em') {
      const amt = it.amt;
      switch (it.fx) {
        case 'spin': if ((amt || 360) % 360) node.style.rotate = (amt || 360) + 'deg'; break;
        case 'growShrink': node.style.scale = String((amt || 150) / 100); break;
        case 'desaturate': node.style.filter = 'grayscale(1)'; break;
        case 'darken': node.style.filter = 'brightness(.55)'; break;
        case 'lighten': node.style.filter = 'brightness(1.5)'; break;
        case 'transparency': node.style.opacity = String((amt || 50) / 100); break;
        default: break;
      }
    }
  }
  const isInstant = (it) => (it.kind === 'in' || it.kind === 'out') && (it.fx === 'appear' || it.fx === 'disappear' || (it.dur != null && !(it.dur > 0.002)));
  // reproduce un efecto; devuelve {item, done, finish}
  function runItem(node, it, box, W, H, theme, speed) {
    const t0 = Math.max(0, it.t0 || 0) * 1000 * (speed || 1);
    if (isInstant(it)) {
      let timer = null, resolve = null;
      const done = new Promise((res) => { resolve = res; });
      const fire = () => { timer = null; applyFinal(node, it); resolve(true); };
      if (t0 > 0) timer = setTimeout(fire, t0); else fire();
      return { item: it, done, finish() { if (timer) { clearTimeout(timer); fire(); } } };
    }
    let r = null;
    try { r = AN().play(node, it, box, W, H, theme, { delay: t0 / 1000, speed }); } catch (e) { console.warn(e); applyFinal(node, it); return { item: it, done: Promise.resolve(true), finish() {} }; }
    return { item: it, done: r.done, finish() { try { r.anim.finish(); } catch (e) { /* bucle infinito */ } } };
  }
  // «zoom» entre una diapositiva y el recuadro de un elemento de zoom
  function zoomTrans(oldL, newL, box, W, H, out) {
    const sx = Math.max(0.01, box.w / W), sy = Math.max(0.01, box.h / H);
    const small = 'translate(' + box.x + 'px,' + box.y + 'px) scale(' + sx + ',' + sy + ')';
    const big = 'scale(' + 1 / sx + ',' + 1 / sy + ') translate(' + -box.x + 'px,' + -box.y + 'px)';
    const o = { duration: 900, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' };
    const anims = [];
    newL.style.transformOrigin = '0 0';
    if (oldL) oldL.style.transformOrigin = '0 0';
    if (!out) {
      anims.push(newL.animate([{ transform: small, opacity: 0.4 }, { transform: 'none', opacity: 1 }], o));
      if (oldL) anims.push(oldL.animate([{ transform: 'none', opacity: 1 }, { transform: big, opacity: 0 }], o));
    } else {
      if (oldL) { oldL.style.zIndex = 2; anims.push(oldL.animate([{ transform: 'none', opacity: 1 }, { transform: small, opacity: 0 }], o)); }
      anims.push(newL.animate([{ transform: big, opacity: 0.3 }, { transform: 'none', opacity: 1 }], o));
    }
    anims.forEach((a) => AN().guard(a));
    return Promise.all(anims.map((a) => a.finished.catch(() => null))).then(() => {
      for (const a of anims) { try { a.cancel(); } catch (e) { /* */ } }
      newL.style.transformOrigin = '';
      if (oldL) { oldL.style.zIndex = ''; oldL.style.transformOrigin = ''; }
    });
  }

  // ---------------------------------------------------------------- vista: dibuja diapositivas en un contenedor
  // opts: {live (participa de la tinta, el láser y la lupa), primary (con sonido), inline (medios en línea), mode, noAnim}
  class View {
    constructor(doc, host, d, opts) {
      this.doc = doc; this.host = host; this.d = d; this.opts = opts || {};
      const mk = (cls, tag) => { const n = doc.createElement(tag || 'div'); n.className = cls; return n; };
      this.frame = mk('sh-frame');
      this.inner = mk('sh-inner');
      this.ink = mk('sh-ink', 'canvas');
      this.laser = mk('sh-laser');
      this.blank = mk('sh-blank');
      this.end = mk('sh-end');
      this.end.textContent = 'Fin de la presentación. Haz clic para salir.';
      this.cap = mk('sh-cap');
      this.frame.append(this.inner, this.ink, this.laser, this.blank, this.end, this.cap);
      host.appendChild(this.frame);
      this.layer = null; this.idx = -1; this.k = 1; this.trans = null;
    }
    fit() {
      const W = this.d.size.w, H = this.d.size.h;
      const r = this.host.getBoundingClientRect();
      const k = Math.max(0.02, Math.min((r.width || W) / W, (r.height || H) / H));
      this.k = k;
      this.frame.style.width = W * k + 'px';
      this.frame.style.height = H * k + 'px';
      this.inner.style.width = W + 'px';
      this.inner.style.height = H + 'px';
      const dpr = (this.doc.defaultView && this.doc.defaultView.devicePixelRatio) || 1;
      this.ink.width = Math.max(1, Math.round(W * k * dpr));
      this.ink.height = Math.max(1, Math.round(H * k * dpr));
      this.applyZoom();
    }
    // transformación de la diapositiva al marco (con la lupa)
    xf() {
      const W = this.d.size.w, H = this.d.size.h, k = this.k;
      const z = this.opts.live && ss ? ss.zoom : null;
      if (!z || z.f <= 1) return { s: k, tx: 0, ty: 0 };
      const s = k * z.f;
      return { s, tx: PR.clamp(W * k / 2 - z.x * s, W * k - W * s, 0), ty: PR.clamp(H * k / 2 - z.y * s, H * k - H * s, 0) };
    }
    applyZoom() {
      const x = this.xf();
      this.inner.style.transform = 'translate(' + x.tx + 'px,' + x.ty + 'px) scale(' + x.s + ')';
      this.drawInk();
      this.placeLaser();
    }
    toSlide(cx, cy) { const r = this.frame.getBoundingClientRect(), x = this.xf(); return { x: (cx - r.left - x.tx) / x.s, y: (cy - r.top - x.ty) / x.s }; }
    slideId() { const s = this.d.slides[this.idx]; return s ? s.id : null; }
    drawInk() {
      const c = this.ink, g = c.getContext && c.getContext('2d');
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      if (!this.opts.live || !ss) return;
      c.classList.toggle('off', !!ss.inkHidden);
      const sid = this.slideId();
      const list = (ss.ink[sid] || []).concat(ss.stroke && ss.stroke.sid === sid ? [ss.stroke] : []);
      if (!list.length) return;
      const dpr = c.width / Math.max(1, this.d.size.w * this.k), x = this.xf();
      g.setTransform(dpr * x.s, 0, 0, dpr * x.s, dpr * x.tx, dpr * x.ty);
      for (const st of list) {
        if (!st.pts.length) continue;
        g.globalAlpha = st.hl ? 0.42 : 1;
        g.strokeStyle = st.c; g.lineWidth = st.w; g.lineCap = st.hl ? 'square' : 'round'; g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(st.pts[0][0], st.pts[0][1]);
        if (st.pts.length === 1) g.lineTo(st.pts[0][0] + 0.01, st.pts[0][1]);
        for (let i = 1; i < st.pts.length - 1; i++) { const p = st.pts[i], q = st.pts[i + 1]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
        if (st.pts.length > 1) { const l = st.pts[st.pts.length - 1]; g.lineTo(l[0], l[1]); }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    placeLaser() {
      const L = this.opts.live && ss ? ss.laser : null;
      if (!L || L.sid !== this.slideId()) { this.laser.style.display = 'none'; return; }
      const x = this.xf();
      this.laser.style.display = 'block';
      this.laser.style.color = ss.d.show.laser || '#ff2a2a';
      this.laser.style.left = x.tx + L.x * x.s + 'px';
      this.laser.style.top = x.ty + L.y * x.s + 'px';
    }
    // capa con la diapositiva idx en el estado «después de state pasos»
    build(idx, state) {
      const d = this.d, s = d.slides[idx];
      const L = this.doc.createElement('div');
      L.className = 'sh-layer';
      L.innerHTML = PR.render.slideHTML(d, s, { mode: this.opts.mode || 'show', inline: !!this.opts.inline });
      if (!this.opts.noAnim) {
        const hid = AN().initiallyHidden(s);
        for (const id of hid.els) { const n = L.querySelector('.el[data-id="' + cssEsc(id) + '"]'); if (n) n.classList.add('anim-hide'); }
        for (const id of hid.paras.keys()) { const n = L.querySelector('.el[data-id="' + cssEsc(id) + '"]'); if (n) n.querySelectorAll('.pa').forEach((p) => p.classList.add('anim-hide')); }
        const steps = AN().steps(s);
        const upTo = state === 'end' ? steps.length : state || 0;
        for (let k = 0; k < upTo && k < steps.length; k++) for (const it of steps[k].items) applyFinal(targetOf(L, it), it);
        // efectos desencadenados que ya se reprodujeron en esta visita
        if (this.opts.live && ss && ss.trigDone && idx === ss.order[ss.pos]) for (const it of ss.trigDone) applyFinal(targetOf(L, it), it);
      }
      if ((this.opts.mode || 'show') === 'show') this.prepMedia(L, s);
      return L;
    }
    // muestra la diapositiva (con transición, transformación o zoom)
    show(idx, state, tr, opts) {
      opts = opts || {};
      const d = this.d, W = d.size.w, H = d.size.h;
      const old = this.layer, prevIdx = this.idx;
      const L = this.build(idx, state);
      let black = null;
      const fx = tr && tr.fx && tr.fx !== 'none' ? tr.fx : null;
      if (!old && (fx || opts.zoomBox)) { black = this.doc.createElement('div'); black.className = 'sh-layer sh-black'; this.inner.appendChild(black); }
      this.inner.appendChild(L);
      this.layer = L; this.idx = idx;
      if (old) old.querySelectorAll('video,audio').forEach((m) => { try { m.pause(); } catch (e) { /* */ } });
      this.applyZoom();
      let p;
      if (opts.zoomBox) p = zoomTrans(old || black, L, opts.zoomBox, W, H, !!opts.zoomOut);
      else if (fx === 'morph' && old && prevIdx >= 0 && d.slides[prevIdx]) p = AN().morph(old, L, d.slides[prevIdx], d.slides[idx], tr.dur);
      else if (fx) p = AN().transition(old || black, L, tr, W, H);
      else p = Promise.resolve();
      const done = p.catch(() => null).then(() => { if (old && old.parentNode && old !== this.layer) old.remove(); if (black) black.remove(); if (this.trans === done) this.trans = null; });
      this.trans = done;
      return done;
    }
    finishTrans() {
      if (!this.trans) return;
      for (const a of this.inner.getAnimations ? this.inner.getAnimations({ subtree: true }) : []) { try { a.finish(); } catch (e) { /* */ } }
    }
    // reproduce los efectos de un paso
    play(items, slide) {
      const d = this.d, W = d.size.w, H = d.size.h, theme = PR.render.themeFor(d, slide);
      const out = [];
      for (const it of items) {
        const node = targetOf(this.layer, it);
        if (!node) continue;
        out.push(runItem(node, it, boxOf(slide, it.el, W, H), W, H, theme, this.opts.speed));
      }
      return out;
    }
    // vídeo y audio: recorte, fundidos, bucle y sonido
    prepMedia(L, slide) {
      const single = !ss || ss.views.filter((v) => v.opts.live).length <= 1;
      for (const node of L.querySelectorAll('.el.t-video, .el.t-audio')) {
        const el = O.el(slide, node.dataset.id);
        const m = node.querySelector('video, audio');
        if (!el || !m) continue;
        m.preload = 'auto';
        if (m.tagName === 'VIDEO' && single && this.d.show.mediaControls !== false) m.controls = true;
        if (!this.opts.primary) m.muted = true;
        const st = el.start || 0, en = el.end || 0;
        if (st) m.addEventListener('loadedmetadata', () => { try { m.currentTime = st; } catch (e) { /* */ } }, { once: true });
        if (el.loop) { m.loop = false; m.addEventListener('ended', () => { try { m.currentTime = st; } catch (e) { /* */ } m.play().catch(() => {}); }); }
        m.addEventListener('timeupdate', () => {
          const t = m.currentTime, endT = en || m.duration || 0;
          if (en && t >= en - 0.05) { if (el.loop) { try { m.currentTime = st; } catch (e) { /* */ } } else m.pause(); }
          let vol = 1;
          if (el.fadeIn) vol = Math.min(vol, Math.max(0, (t - st) / el.fadeIn));
          if (el.fadeOut && endT) vol = Math.min(vol, Math.max(0, (endT - t) / el.fadeOut));
          try { m.volume = PR.clamp(vol, 0, 1); } catch (e) { /* */ }
        });
      }
    }
    media(id) { const n = this.layer && this.layer.querySelector('.el[data-id="' + cssEsc(id) + '"]'); return n ? n.querySelector('video, audio') : null; }
    destroy() { this.frame.remove(); }
  }

  // ---------------------------------------------------------------- sesión: orden, estado y navegación
  const curSlide = () => ss.d.slides[ss.order[ss.pos]];
  const liveViews = () => ss.views.filter((v) => v.opts.live);

  function finishRunning() {
    if (!ss || !ss.running.length) return;
    const list = ss.running;
    ss.running = [];
    ss.stepTok++;
    for (const r of list) r.finish();
  }
  function playStep(k) {
    const x = ss, st = x.steps[k];
    if (!st) return;
    x.step = k + 1;
    clearTimeout(x.advT); x.advT = null;
    const slide = curSlide();
    const runs = [];
    for (const v of liveViews()) runs.push(...v.play(st.items, slide));
    x.running = runs;
    const tok = ++x.stepTok;
    Promise.all(runs.filter((r) => r.item.rep !== 'loop').map((r) => r.done)).then(() => {
      if (ss !== x || x.stepTok !== tok) return;
      x.running = [];
      schedule();
      updateUI();
    });
    updateUI();
  }
  // siguiente paso o diapositiva; auto: lo pide el temporizador
  function next(auto) {
    const x = ss;
    if (!x) return;
    if (x.blank) { setBlank(null); return; }
    if (x.ended) { if (auto) return; S.stop(); return; }
    if (x.busy) { for (const v of x.views) v.finishTrans(); return; }
    if (x.running.length) finishRunning();
    if (x.step < x.steps.length) { playStep(x.step); return; }
    advanceSlide();
  }
  function advanceSlide() {
    const x = ss;
    if (x.ret && x.order[x.pos] === x.ret.end) { const r = x.ret; x.ret = null; goIdx(r.from, { state: 'end', zoomBox: r.box, zoomOut: true }); return; }
    if (x.pos < x.order.length - 1) goPos(x.pos + 1);
    else if (x.loop) goPos(0);
    else showEnd(true);
  }
  function prev() {
    const x = ss;
    if (!x) return;
    if (x.blank) { setBlank(null); return; }
    if (x.ended) { showEnd(false); return; }
    if (x.busy) for (const v of x.views) v.finishTrans();
    finishRunning();
    const first = x.steps[0] && x.steps[0].auto ? 1 : 0;
    if (x.step > first) {
      x.step--;
      clearTimeout(x.advT);
      const idx = x.order[x.pos];
      for (const v of x.views) if (v.opts.live) v.show(idx, x.step, null);
      updateUI();
      schedule();
      return;
    }
    if (x.pos > 0) goPos(x.pos - 1, { state: 'end', trans: false });
    else if (x.loop) goPos(x.order.length - 1, { state: 'end', trans: false });
  }
  // va a la diapositiva idx (del documento); si no está en la secuencia (oculta) se intercala
  function goIdx(idx, opts) {
    const x = ss;
    if (!x || idx < 0 || idx >= x.d.slides.length) return;
    let pos = x.order.indexOf(idx);
    if (pos < 0) {
      let at = x.custom ? x.pos + 1 : x.order.findIndex((i) => i > idx);
      if (at < 0) at = x.order.length;
      x.order.splice(at, 0, idx);
      if (at <= x.pos) x.pos++;
      pos = at;
    }
    goPos(pos, opts);
  }
  async function goPos(pos, opts) {
    opts = opts || {};
    const x = ss;
    if (!x) return;
    pos = PR.clamp(pos, 0, x.order.length - 1);
    finishRunning();
    clearTimeout(x.advT); x.advT = null;
    if (x.busy) for (const v of x.views) v.finishTrans();
    closeGrid(true);
    x.blank = null; paintBlank();
    if (x.ended) { x.ended = false; paintEnd(); }
    const prevIdx = x.pos >= 0 ? x.order[x.pos] : -1;
    if (x.pos >= 0) leaveSlide();
    if (prevIdx >= 0 && x.order[pos] !== prevIdx) { x.history.push(prevIdx); if (x.history.length > 200) x.history.shift(); }
    x.pos = pos;
    const idx = x.order[pos], slide = x.d.slides[idx];
    x.steps = x.noAnim ? [] : AN().steps(slide);
    x.step = opts.state === 'end' ? x.steps.length : 0;
    x.trigDone = [];
    x.zoom = null; x.laser = null;
    const tr = opts.trans === false || x.noTrans ? null : opts.trans || slide.trans || null;
    const tok = ++x.slideTok;
    x.slideT0 = now();
    const ps = x.views.filter((v) => v.opts.live).map((v) => v.show(idx, x.step, tr, { zoomBox: opts.zoomBox, zoomOut: opts.zoomOut }));
    x.busy = Promise.all(ps);
    announce();
    updateUI();
    await x.busy;
    if (ss !== x || x.slideTok !== tok) return;
    x.busy = null;
    x.slideT0 = now();
    startMedia(slide);
    if (x.step === 0 && x.steps[0] && x.steps[0].auto) playStep(0);
    else schedule();
    updateUI();
  }
  // tiempo en la diapositiva que se deja (ensayo y entrenador)
  function leaveSlide() {
    const x = ss, s = x.d.slides[x.order[x.pos]];
    if (!s) return;
    const t = x.paused ? (x.pausedAt - x.slideT0) / 1000 : (now() - x.slideT0) / 1000;
    x.rec[s.id] = (x.rec[s.id] || 0) + Math.max(0, t);
  }
  // avance automático (intervalos guardados o modo quiosco): reparte el tiempo entre los pasos que faltan
  function schedule() {
    const x = ss;
    if (!x) return;
    clearTimeout(x.advT); x.advT = null;
    if (x.paused || x.ended || x.grid || x.opts.rehearse || x.busy || x.running.length) return;
    const adv = curSlide().advance || {};
    let after = x.useTimings && adv.after != null ? +adv.after : null;
    if (after == null && x.kiosk) after = 8;
    if (after == null || !isFinite(after)) return;
    const left = Math.max(0, x.steps.length - x.step);
    const remain = Math.max(0, after - (now() - x.slideT0) / 1000);
    const wait = left ? Math.max(0.6, remain / (left + 1)) : remain;
    x.advT = setTimeout(() => { if (ss === x && !x.paused) { x.advT = null; next(true); } }, wait * 1000);
  }
  function setPaused(on) {
    const x = ss;
    if (!x || !!x.paused === !!on) return;
    if (on) { x.paused = true; x.pausedAt = now(); clearTimeout(x.advT); x.advT = null; }
    else { const dt = now() - x.pausedAt; x.paused = false; x.pauseT += dt; x.slideT0 += dt; x.pausedAt = null; schedule(); }
    updateUI();
  }
  const elapsed = () => (ss ? ((ss.paused ? ss.pausedAt : now()) - ss.t0 - ss.pauseT) / 1000 : 0);
  const slideElapsed = () => (ss ? ((ss.paused ? ss.pausedAt : now()) - ss.slideT0) / 1000 : 0);

  // ---------------------------------------------------------------- multimedia
  function startMedia(slide) {
    const x = ss;
    const primary = x.views.find((v) => v.opts.live && v.opts.primary) || x.views.find((v) => v.opts.live);
    O.walk(slide.els, (el) => {
      if (el.type !== 'video' && el.type !== 'audio') return;
      if (el.type === 'audio' && el.across) {
        // sonido que sigue en las diapositivas siguientes: se reproduce fuera de la diapositiva
        for (const v of x.views) { const m = v.media(el.id); if (m) { m.pause(); m.removeAttribute('src'); } }
        if (el.startMode === 'auto' && !x.across.has(el.id)) acrossPlay(el);
        return;
      }
      if (el.startMode !== 'auto') return;
      for (const v of liveViews()) {
        const m = v.media(el.id);
        if (!m) continue;
        const p = m.play();
        if (p && p.catch) p.catch(() => { if (v === primary) ui.toast('El navegador no dejó reproducir el sonido automáticamente: haz clic en el objeto multimedia.', 4000); });
      }
    });
  }
  function acrossPlay(el) {
    const url = A().deck.media(el.src);
    if (!url) return;
    const au = new Audio(url);
    au.loop = !!el.loop;
    au.play().catch(() => {});
    ss.across.set(el.id, au);
  }
  function toggleMedia(id) {
    const x = ss, el = O.el(curSlide(), id);
    if (!el) return;
    if (el.type === 'audio' && el.across) { const au = x.across.get(id); if (!au) acrossPlay(el); else if (au.paused) au.play().catch(() => {}); else au.pause(); return; }
    let play = null;
    for (const v of liveViews()) {
      const m = v.media(id);
      if (!m) continue;
      if (play == null) play = m.paused;
      if (play) m.play().catch(() => {}); else m.pause();
    }
  }

  // ---------------------------------------------------------------- vínculos, desencadenadores y zoom
  function follow(link) {
    const x = ss;
    if (!x || !link) return;
    if (link.url) { try { window.open(link.url, '_blank', 'noopener'); } catch (e) { /* */ } return; }
    if (link.slide) { const i = x.d.slides.findIndex((s) => s.id === link.slide); if (i >= 0) goIdx(i); return; }
    switch (link.act) {
      case 'next': finishRunning(); x.step = x.steps.length; advanceSlide(); break;
      case 'prev': if (x.pos > 0) goPos(x.pos - 1); break;
      case 'first': goPos(0); break;
      case 'last': goPos(x.order.length - 1); break;
      case 'lastViewed': lastViewed(); break;
      case 'end': S.stop(); break;
      default: break;
    }
  }
  function lastViewed() { const x = ss; if (!x || !x.history.length) return; goIdx(x.history.pop()); }
  // efectos que se reproducen al hacer clic en un objeto (desencadenadores)
  function trigItems(slide, trigId) {
    const list = (slide.anims || []).filter((a) => a.trig === trigId);
    if (!list.length) return null;
    const items = [];
    let lastStart = 0, end = 0;
    list.forEach((a, i) => {
      const parts = a.byPara && a.paras > 1 ? Array.from({ length: a.paras }, (_, k) => Object.assign({}, a, { para: k, start: k ? 'after' : a.start, delay: k ? 0 : a.delay })) : [Object.assign({}, a)];
      parts.forEach((it, k) => {
        const d = Math.max(0, it.dur == null ? 0.5 : it.dur) * (it.rep && it.rep !== 'loop' ? it.rep : 1);
        let s = i === 0 && k === 0 ? 0 : it.start === 'with' ? lastStart : end;
        lastStart = s;
        s += it.delay || 0;
        it.t0 = s;
        end = Math.max(end, s + d);
        items.push(it);
      });
    });
    return items;
  }
  function playTrigger(trigId) {
    const x = ss, slide = curSlide();
    if (x.noAnim) return false;
    const items = trigItems(slide, trigId);
    if (!items) return false;
    finishRunning();
    const runs = [];
    for (const v of liveViews()) runs.push(...v.play(items, slide));
    x.trigDone.push(...items);
    x.running = runs;
    const tok = ++x.stepTok;
    Promise.all(runs.filter((r) => r.item.rep !== 'loop').map((r) => r.done)).then(() => { if (ss === x && x.stepTok === tok) { x.running = []; schedule(); } });
    return true;
  }
  function zoomInto(el) {
    const x = ss, d = x.d;
    const ti = d.slides.findIndex((s) => s.id === el.target);
    if (ti < 0) return;
    let end = ti;
    if (el.sec || el.sum) {
      const r = O.sectionRanges(d).find((g) => (el.sec ? g.sec && g.sec.id === el.sec : g.start === ti));
      if (r) end = r.end - 1;
    }
    // última diapositiva del tramo que se va a mostrar (las ocultas se saltan)
    let last = ti;
    for (let i = ti; i <= end; i++) if (!d.slides[i].hidden || i === ti) last = i;
    const box = boxOf(curSlide(), el.id, d.size.w, d.size.h);
    x.ret = el.ret !== false ? { from: x.order[x.pos], end: last, box } : null;
    goIdx(ti, { zoomBox: box });
  }
  // clic en la diapositiva (sin herramienta de dibujo)
  function onSlideClick(e) {
    const x = ss;
    if (!x) return;
    if (x.blank) { setBlank(null); return; }
    if (x.ended) { S.stop(); return; }
    const t = e.target;
    if (t && t.closest) {
      if (t.closest('video, audio, iframe') && t.closest('video[controls], iframe')) return;
      const ln = t.closest('.lnk[data-link], .el[data-link]');
      if (ln) { try { follow(JSON.parse(ln.getAttribute('data-link'))); } catch (err) { /* */ } return; }
      let node = t.closest('.el[data-id]');
      while (node) {
        const id = node.getAttribute('data-id');
        const el = O.el(curSlide(), id);
        if (el && el.type === 'zoom' && el.target) { zoomInto(el); return; }
        if (el && (el.type === 'video' || el.type === 'audio')) { toggleMedia(id); return; }
        if (el && playTrigger(id)) return;
        node = node.parentElement && node.parentElement.closest('.el[data-id]');
      }
    }
    if (x.kiosk) return;
    const adv = curSlide().advance || {};
    if (adv.click === false && x.step >= x.steps.length) return;
    next();
  }

  // ---------------------------------------------------------------- pantalla negra, final, subtítulos y avisos
  function setBlank(kind) {
    if (!ss) return;
    ss.blank = kind && ss.blank !== kind ? kind : null;
    paintBlank();
  }
  function paintBlank() { if (!ss) return; for (const v of ss.views) if (v.opts.live) v.blank.className = 'sh-blank' + (ss.blank ? ' ' + ss.blank : ''); }
  function showEnd(on) {
    if (!ss) return;
    if (on && ss.kiosk) { goPos(0); return; }
    ss.ended = !!on;
    paintEnd();
    clearTimeout(ss.advT);
    updateUI();
  }
  function paintEnd() { for (const v of ss.views) if (v.opts.live) v.end.classList.toggle('on', !!ss.ended); }
  function announce() {
    const x = ss;
    if (!x || !x.live) return;
    const idx = x.order[x.pos], s = x.d.slides[idx];
    x.live.textContent = 'Diapositiva ' + (idx + 1) + ' de ' + x.d.slides.length + (O.title(s) ? ': ' + O.title(s) : '');
  }
  function caption(text) {
    const x = ss;
    if (!x) return;
    clearTimeout(x.capT);
    const t = String(text || '').trim();
    const shown = t.length > 160 ? '…' + t.slice(-160) : t;
    for (const v of x.views) if (v.opts.live) { v.cap.textContent = shown; v.cap.classList.toggle('on', !!shown && !!x.captions); }
    if (shown) x.capT = setTimeout(() => { if (ss === x) for (const v of x.views) if (v.opts.live) v.cap.classList.remove('on'); }, 4500);
  }

  // ---------------------------------------------------------------- reconocimiento de voz (subtítulos y entrenador)
  function speechNeeded() { return !!(ss && (ss.captions || ss.coach)); }
  function speechSync() {
    const x = ss;
    if (!x) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (speechNeeded() && !x.rec2) {
      if (!SR) { if (!x.srWarned) { x.srWarned = true; ui.toast('Este navegador no tiene reconocimiento de voz (prueba con Chrome o Edge).', 5000); } x.captions = false; updateUI(); return; }
      const r = new SR();
      r.lang = x.d.show.lang || 'es-ES';
      r.continuous = true;
      r.interimResults = true;
      let finalBuf = '';
      r.onresult = (ev) => {
        let inter = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) { finalBuf = (finalBuf + ' ' + t).slice(-400); onSpeech(t); } else inter += t;
        }
        if (x.captions) caption(inter ? (finalBuf.slice(-80) + ' ' + inter) : finalBuf);
      };
      r.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
          ui.toast(ev.error === 'audio-capture' ? 'No se encontró ningún micrófono.' : 'No hay permiso para usar el micrófono.', 5000);
          x.captions = false; x.rec2 = null; try { r.abort(); } catch (e) { /* */ }
          updateUI();
        }
      };
      r.onend = () => { if (ss === x && x.rec2 === r && speechNeeded()) { try { r.start(); } catch (e) { /* */ } } };
      x.rec2 = r;
      try { r.start(); } catch (e) { /* ya iniciado */ }
    } else if (!speechNeeded() && x.rec2) { const r = x.rec2; x.rec2 = null; try { r.abort(); } catch (e) { /* */ } caption(''); }
  }
  function toggleCaptions() { if (!ss) return; ss.captions = !ss.captions; speechSync(); if (!ss.captions) caption(''); updateUI(); }
  const FILLERS = ['eh', 'ehh', 'ehm', 'em', 'emm', 'mmm', 'mm', 'o sea', 'en plan', 'digamos', 'basicamente', 'literalmente', 'tipo que', 'um', 'uh', 'erm', 'you know', 'i mean'];
  function onSpeech(text) {
    const x = ss;
    if (!x || !x.coach) return;
    const sid = curSlide().id;
    x.coach.text[sid] = ((x.coach.text[sid] || '') + ' ' + text).trim();
    x.coach.all += ' ' + text;
    updateCoach();
  }
  function fillerCount(text) {
    const f = ' ' + PR.fold(text).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    const out = {};
    for (const w of FILLERS) { const n = f.split(' ' + w + ' ').length - 1; if (n) out[w] = n; }
    return out;
  }
  function updateCoach() {
    const x = ss;
    if (!x || !x.coach || !x.coachBox) return;
    const words = PR.countWords(x.coach.all), min = Math.max(1 / 60, elapsed() / 60);
    const wpm = Math.round(words / min);
    const fill = Object.values(fillerCount(x.coach.all)).reduce((a, b) => a + b, 0);
    x.coachBox.replaceChildren(h('b', 'Entrenador de orador'), h('span', 'Ritmo: ' + (words > 15 ? wpm + ' palabras/min' + (wpm > 170 ? ' (rápido)' : wpm < 95 ? ' (lento)' : '') : 'escuchando…')), h('span', 'Muletillas: ' + fill), h('span', 'Tiempo: ' + hms(elapsed())));
  }

  // ---------------------------------------------------------------- lápiz, marcador, borrador, láser y lupa
  const TOOL_NAMES = { pen: 'Lápiz', hl: 'Marcador', eraser: 'Borrador', laser: 'Puntero láser' };
  function setTool(t) {
    const x = ss;
    if (!x) return;
    x.tool = t && x.tool !== t ? t : null;
    if (x.tool !== 'laser') { x.laser = null; for (const v of x.views) v.placeLaser(); }
    x.root.dataset.tool = x.tool || '';
    if (x.tool) x.root.classList.remove('nocursor');
    updateUI();
  }
  function clearInk(all) {
    const x = ss;
    if (!x) return;
    if (all) x.ink = {}; else delete x.ink[curSlide().id];
    for (const v of x.views) v.drawInk();
  }
  function redrawInk() { if (ss) for (const v of ss.views) v.drawInk(); }
  function eraseAt(p, v) {
    const x = ss, sid = v.slideId(), list = x.ink[sid];
    if (!list || !list.length) return;
    const tol = 8 / v.xf().s;
    const keep = list.filter((st) => !st.pts.some((q, i) => {
      const prev = st.pts[i - 1] || q;
      const dx = q[0] - prev[0], dy = q[1] - prev[1], L2 = dx * dx + dy * dy;
      const t = L2 ? PR.clamp(((p.x - prev[0]) * dx + (p.y - prev[1]) * dy) / L2, 0, 1) : 0;
      const cx = prev[0] + t * dx, cy = prev[1] + t * dy;
      return Math.hypot(p.x - cx, p.y - cy) <= tol + st.w / 2;
    }));
    if (keep.length !== list.length) { x.ink[sid] = keep; redrawInk(); }
  }
  function setLaser(sid, p) { if (!ss) return; ss.laser = p ? { sid, x: p.x, y: p.y } : null; for (const v of ss.views) v.placeLaser(); }
  function zoomBy(f, at) {
    const x = ss;
    if (!x) return;
    const W = x.d.size.w, H = x.d.size.h;
    const cur = x.zoom ? x.zoom.f : 1;
    const nf = PR.clamp(cur * f, 1, 4);
    if (nf <= 1.01) x.zoom = null;
    else x.zoom = { f: nf, x: at ? at.x : x.zoom ? x.zoom.x : W / 2, y: at ? at.y : x.zoom ? x.zoom.y : H / 2 };
    for (const v of x.views) if (v.opts.live) v.applyZoom();
    updateUI();
  }

  // eventos del puntero en una vista
  function bindView(v) {
    const fr = v.frame;
    let down = null;
    fr.addEventListener('pointerdown', (e) => {
      const x = ss;
      if (!x || e.button === 2) return;
      const p = v.toSlide(e.clientX, e.clientY), sid = v.slideId();
      const tool = x.tool || (e.ctrlKey || e.metaKey ? 'laser' : null);
      down = { x: e.clientX, y: e.clientY, tool, moved: false, target: e.target, pan: x.zoom ? { x: x.zoom.x, y: x.zoom.y } : null };
      if (tool === 'pen' || tool === 'hl') {
        x.stroke = { sid, pts: [[r1(p.x), r1(p.y)]], c: tool === 'hl' ? x.hlColor : x.penColor, w: tool === 'hl' ? 16 : x.penW, hl: tool === 'hl' };
        redrawInk();
      } else if (tool === 'eraser') eraseAt(p, v);
      else if (tool === 'laser') setLaser(sid, p);
      if (tool || x.zoom) { e.preventDefault(); try { fr.setPointerCapture(e.pointerId); } catch (err) { /* */ } }
    });
    fr.addEventListener('pointermove', (e) => {
      const x = ss;
      if (!x) return;
      const p = v.toSlide(e.clientX, e.clientY);
      if (!down) { if (x.tool === 'laser') setLaser(v.slideId(), p); return; }
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) down.moved = true;
      if (down.tool === 'pen' || down.tool === 'hl') {
        const st = x.stroke, l = st && st.pts[st.pts.length - 1];
        if (st && (!l || Math.hypot(p.x - l[0], p.y - l[1]) > 0.8)) { st.pts.push([r1(p.x), r1(p.y)]); redrawInk(); }
      } else if (down.tool === 'eraser') eraseAt(p, v);
      else if (down.tool === 'laser') setLaser(v.slideId(), p);
      else if (down.pan && x.zoom && down.moved) {
        const s = v.xf().s;
        x.zoom.x = down.pan.x - (e.clientX - down.x) / s;
        x.zoom.y = down.pan.y - (e.clientY - down.y) / s;
        for (const w of x.views) if (w.opts.live) w.applyZoom();
      }
    });
    const up = (e) => {
      const x = ss, d0 = down;
      down = null;
      if (!x || !d0) return;
      if (d0.tool === 'pen' || d0.tool === 'hl') {
        const st = x.stroke;
        x.stroke = null;
        if (st && st.pts.length) (x.ink[st.sid] = x.ink[st.sid] || []).push(st);
        redrawInk();
        return;
      }
      if (d0.tool === 'laser') { if (!x.tool) setLaser(null, null); return; }
      if (d0.tool === 'eraser') return;
      if (!d0.moved && e.type === 'pointerup') onSlideClick({ target: d0.target });
    };
    fr.addEventListener('pointerup', up);
    fr.addEventListener('pointercancel', up);
    fr.addEventListener('pointerleave', () => { if (ss && ss.tool === 'laser' && !down) setLaser(null, null); });
    fr.addEventListener('dblclick', (e) => e.preventDefault());
    fr.addEventListener('wheel', (e) => {
      if (!ss) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomBy(e.deltaY < 0 ? 1.25 : 0.8, v.toSlide(e.clientX, e.clientY));
      else if (!ss.wheelT) { ss.wheelT = setTimeout(() => { if (ss) ss.wheelT = null; }, 280); if (e.deltaY > 0) next(); else prev(); }
    }, { passive: false });
  }

  // ---------------------------------------------------------------- todas las diapositivas
  function toggleGrid() { if (ss && ss.grid) closeGrid(); else openGrid(); }
  function openGrid() {
    const x = ss;
    if (!x) return;
    closeGrid();
    clearTimeout(x.advT);
    const d = x.d, cur = x.order[x.pos];
    const box = h('div.sh-grid', { role: 'dialog', 'aria-label': 'Todas las diapositivas' });
    box.appendChild(h('div.sh-grid-head', h('b', 'Todas las diapositivas'), h('span', { style: { color: '#aaa' } }, 'Elige una diapositiva para ir a ella.'), h('button.pv-btn', { type: 'button', onclick: () => closeGrid() }, ui.icon('close', 14), ' Cerrar')));
    d.slides.forEach((s, i) => {
      const th = h('span.sh-gth');
      const w = 206;
      th.style.width = w + 'px'; th.style.height = Math.round(w * d.size.h / d.size.w) + 'px';
      th.innerHTML = PR.render.thumb(d, s, w);
      const b = h('button.sh-gi' + (i === cur ? '.cur' : '') + (s.hidden ? '.hid' : ''), { type: 'button', title: O.title(s) || 'Diapositiva ' + (i + 1) }, th, h('span.cap', (i + 1) + '. ' + (O.title(s) || 'Sin título') + (s.hidden ? ' (oculta)' : '')));
      b.addEventListener('click', (e) => { e.stopPropagation(); closeGrid(); goIdx(i); });
      box.appendChild(b);
    });
    (x.gridHost || x.root).appendChild(box);
    x.grid = box;
    setTimeout(() => { const c = box.querySelector('.sh-gi.cur'); if (c) { c.scrollIntoView({ block: 'center' }); c.focus(); } }, 0);
    updateUI();
  }
  function closeGrid(quiet) { if (!ss || !ss.grid) return; ss.grid.remove(); ss.grid = null; if (!quiet) { schedule(); updateUI(); } }

  // ---------------------------------------------------------------- interfaz de la sesión
  function btn(icon, title, fn, cls) {
    const b = h('button' + (cls || ''), { type: 'button', title, 'aria-label': title });
    b.appendChild(ui.icon(icon, 18));
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(e, b); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    return b;
  }
  function toolItems() {
    const x = ss;
    const colors = [['#e81123', 'Rojo'], ['#ffb900', 'Amarillo'], ['#107c10', 'Verde'], ['#0078d4', 'Azul'], ['#000000', 'Negro'], ['#ffffff', 'Blanco']];
    return [
      { label: 'Puntero láser', icon: 'laser', key: 'Ctrl+L', checked: x.tool === 'laser', action: () => setTool('laser') },
      { label: 'Lápiz', icon: 'pen', key: 'Ctrl+P', checked: x.tool === 'pen', action: () => setTool('pen') },
      { label: 'Marcador', icon: 'highlighter', key: 'Ctrl+I', checked: x.tool === 'hl', action: () => setTool('hl') },
      { label: 'Borrador', icon: 'eraser', key: 'Ctrl+E', checked: x.tool === 'eraser', action: () => setTool('eraser') },
      { label: 'Color de la tinta', sub: () => colors.map(([c, n]) => ({ label: n, swatch: c, checked: x.penColor === c, action: () => { x.penColor = c; if (x.tool !== 'pen') setTool('pen'); } })) },
      { label: 'Grosor', sub: () => [[2, 'Fino'], [3, 'Normal'], [6, 'Grueso']].map(([w, n]) => ({ label: n, checked: x.penW === w, action: () => { x.penW = w; } })) },
      '-',
      { label: 'Borrar la tinta de esta diapositiva', icon: 'trash', key: 'E', action: () => clearInk(false) },
      { label: 'Borrar toda la tinta', action: () => clearInk(true) },
      { label: x.inkHidden ? 'Mostrar la tinta' : 'Ocultar la tinta', key: 'Ctrl+M', action: () => { x.inkHidden = !x.inkHidden; redrawInk(); } },
      '-',
      { label: 'Flecha (sin herramienta)', icon: 'pointer', key: 'Ctrl+A', checked: !x.tool, action: () => setTool(null) },
    ];
  }
  function moreItems() {
    const x = ss;
    const timed = x.useTimings || x.kiosk;
    return [
      { label: 'Siguiente', icon: 'right', key: 'N', action: () => next() },
      { label: 'Anterior', icon: 'left', key: 'P', action: () => prev() },
      { label: 'Última vista', disabled: !x.history.length, action: lastViewed },
      { label: 'Ir a la diapositiva…', icon: 'goTo', action: goNumberPrompt },
      { label: 'Ver todas las diapositivas', icon: 'grid', key: 'G', action: openGrid },
      { label: 'Presentación personalizada', disabled: !x.d.customShows.length, sub: () => x.d.customShows.map((c) => ({ label: c.name, action: () => switchCustom(c.id) })) },
      '-',
      { label: x.zoom ? 'Quitar la ampliación' : 'Ampliar', icon: 'zoomIn', key: '+', action: () => (x.zoom ? zoomBy(0.01) : zoomBy(2)) },
      { label: 'Opciones de puntero', icon: 'pen', sub: toolItems },
      { label: 'Pantalla', icon: 'blackScreen', sub: () => [{ label: 'Pantalla negra', key: 'B', action: () => setBlank('black') }, { label: 'Pantalla blanca', key: 'W', action: () => setBlank('white') }] },
      { label: 'Subtítulos', icon: 'subtitles', key: 'J', checked: !!x.captions, action: toggleCaptions },
      timed ? { label: x.paused ? 'Reanudar el avance automático' : 'Pausar el avance automático', icon: x.paused ? 'play' : 'pause', key: 'S', action: () => setPaused(!x.paused) } : null,
      '-',
      { label: x.mode === 'presenter' ? 'Ocultar la vista Moderador' : 'Mostrar la vista Moderador', icon: 'presenter', action: () => setMode(x.mode === 'presenter' ? 'full' : 'presenter') },
      { label: 'Ayuda', icon: 'help', key: 'F1', action: help },
      { label: 'Fin de la presentación', icon: 'close', key: 'Esc', action: () => S.stop() },
    ].filter(Boolean);
  }
  function switchCustom(id) {
    const x = ss, d = x.d, cs = d.customShows.find((c) => c.id === id);
    if (!cs) return;
    const order = cs.slides.map((sid) => d.slides.findIndex((s) => s.id === sid)).filter((i) => i >= 0);
    if (!order.length) return;
    x.order = order; x.custom = id; x.pos = -1;
    goPos(0);
  }
  async function goNumberPrompt() {
    const x = ss;
    const v = await ui.prompt('Número de diapositiva (1 a ' + x.d.slides.length + '):', '', { title: 'Ir a la diapositiva' });
    const n = parseInt(v, 10);
    if (ss === x && n >= 1 && n <= x.d.slides.length) goIdx(n - 1);
  }
  function help() {
    const rows = [['N, Espacio, →, ↓, Av Pág, clic', 'Siguiente'], ['P, Retroceso, ←, ↑, Re Pág', 'Anterior'], ['número + Intro', 'Ir a esa diapositiva'], ['Inicio / Fin', 'Primera / última'], ['G', 'Ver todas las diapositivas'], ['B / W (o . / ,)', 'Pantalla negra / blanca'], ['+ / − (o Ctrl + rueda)', 'Ampliar / reducir'], ['Ctrl+L / Ctrl+P / Ctrl+I / Ctrl+E', 'Láser / lápiz / marcador / borrador'], ['Ctrl (mantener) + arrastrar', 'Láser momentáneo'], ['Ctrl+A', 'Flecha (sin herramienta)'], ['E / Ctrl+M', 'Borrar la tinta / mostrarla u ocultarla'], ['J', 'Subtítulos en directo'], ['S', 'Pausar o reanudar el avance automático'], ['Esc', 'Terminar']];
    const t = h('table.kbd-table');
    for (const [k, v] of rows) t.append(h('tr', h('td', k), h('td', v)));
    ui.dialog({ title: 'Ayuda de la presentación', width: 520, body: t, buttons: [{ label: 'Cerrar', primary: true }], noRefocus: true });
  }
  function contextMenu(e) {
    if (!ss) return;
    e.preventDefault();
    ui.menu(moreItems(), { x: e.clientX, y: e.clientY });
  }

  // construye la interfaz según el modo: full (pantalla completa), window (lectura) o presenter (Moderador)
  function requestFs(x) {
    if (!document.documentElement.requestFullscreen || document.fullscreenElement) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (ss === x) { x.fs = true; setTimeout(onResize, 60); } }).catch(() => {});
  }
  function setMode(mode) {
    const x = ss;
    if (!x) return;
    if (mode === 'full' && x.pos >= 0) requestFs(x);
    // las vistas de la audiencia (otra ventana) se conservan
    for (const v of x.views.slice()) if (v.doc === document) { v.destroy(); x.views.splice(x.views.indexOf(v), 1); }
    if (x.nextView) { x.nextView.destroy(); x.nextView = null; }
    x.mode = mode;
    const root = x.root;
    root.replaceChildren();
    root.className = 'sh-' + mode;
    x.gridHost = null; x.pv = null; x.bar = null; x.wbar = null; x.coachBox = null; x.recBox = null; x.typedBox = null;
    x.live = h('div.sr-only', { 'aria-live': 'polite' });
    root.appendChild(x.live);
    const aud = x.views.find((v) => v.doc !== document);
    if (mode === 'presenter') buildPresenter(root, !!aud);
    else {
      const host = h('div.sh-host');
      root.appendChild(host);
      const v = new View(document, host, x.d, { live: true, primary: !aud, noAnim: x.noAnim });
      x.views.push(v);
      bindView(v);
      v.fit();
      if (mode === 'window') {
        const count = h('span.sh-count');
        x.wbar = h('div.sh-wbar', h('span.ttl', x.d.title || ''), btn('left', 'Anterior', () => prev()), count, btn('right', 'Siguiente', () => next()), btn('more', 'Menú', (e, b) => ui.menu(moreItems(), b)), btn('close', 'Salir de la vista de lectura (Esc)', () => S.stop()));
        x.wbar.count = count;
        root.appendChild(x.wbar);
      } else {
        x.bar = h('div.sh-bar', { role: 'toolbar', 'aria-label': 'Controles de la presentación' },
          btn('left', 'Anterior', () => prev()), btn('right', 'Siguiente', () => next()),
          btn('pen', 'Opciones de puntero', (e, b) => ui.menu(toolItems(), b)),
          btn('grid', 'Ver todas las diapositivas (G)', () => toggleGrid()),
          btn('zoomIn', 'Ampliar (+)', () => (x.zoom ? zoomBy(0.01) : zoomBy(2))),
          btn('subtitles', 'Subtítulos (J)', () => toggleCaptions()),
          btn('more', 'Más opciones', (e, b) => ui.menu(moreItems(), b)));
        root.appendChild(x.bar);
        root.appendChild(x.typedBox = h('div.sh-typed'));
      }
      if (x.opts.rehearse) buildRehearse(root);
    }
    if (x.coach) { x.coachBox = h('div.sh-coach'); (x.pv ? x.pv.curHost : root).appendChild(x.coachBox); updateCoach(); }
    // la diapositiva actual en las vistas nuevas, sin transición
    if (x.pos >= 0) {
      const idx = x.order[x.pos];
      for (const v of x.views) if (v.doc === document && v.opts.live) v.show(idx, x.step, null);
      paintBlank(); paintEnd();
    }
    updateUI();
  }
  function buildRehearse(root) {
    const x = ss;
    const t = h('b'), tot = h('span');
    x.recBox = h('div.sh-rec', { role: 'toolbar', 'aria-label': 'Ensayo' }, btn('right', 'Siguiente', () => next(), '.pv-btn'), btn('pause', 'Pausar o reanudar', () => setPaused(!x.paused), '.pv-btn'), t, btn('restart', 'Repetir esta diapositiva', () => { x.slideT0 = x.paused ? x.pausedAt : now(); updateUI(); }, '.pv-btn'), tot);
    x.recBox.t = t; x.recBox.tot = tot;
    root.appendChild(x.recBox);
  }
  function buildPresenter(root, hasAudience) {
    const x = ss;
    const timer = h('span.pv-timer'), clock = h('span.pv-clock'), count = h('span.sh-count');
    const pauseB = btn('pause', 'Pausar el temporizador', () => setPaused(!x.paused), '.pv-btn');
    const audB = h('button.pv-btn', { type: 'button', title: 'Abre la presentación en otra ventana para el proyector o la segunda pantalla', onclick: () => openAudience(true) }, ui.icon('newWindow', 16), hasAudience ? 'Ventana de la audiencia' : 'Abrir ventana de la audiencia');
    const top = h('div.pv-top', ui.icon('timer', 18), timer, pauseB, btn('restart', 'Reiniciar el temporizador', () => { x.t0 = now(); x.pauseT = 0; if (x.paused) x.pausedAt = now(); updateUI(); }, '.pv-btn'), clock, h('span.pv-sp'), audB,
      h('button.pv-btn', { type: 'button', onclick: () => S.stop() }, ui.icon('close', 16), 'Terminar presentación'));
    const curHost = h('div.pv-cur.sh-host');
    const curWrap = h('div.pv-curwrap', curHost);
    const nextHost = h('div.pv-nexthost.sh-host');
    const nextLabel = h('div.pv-label', 'Siguiente');
    const notes = h('div.pv-notes', { tabindex: '0', 'aria-label': 'Notas del orador' });
    const nz = () => { const z = A().prefs.notesFont || 18; notes.style.fontSize = z + 'px'; };
    const fontB = (d) => btn(d > 0 ? 'fontGrow' : 'fontShrink', d > 0 ? 'Aumentar el texto de las notas' : 'Reducir el texto de las notas', () => { A().pref('notesFont', PR.clamp((A().prefs.notesFont || 18) + d * 2, 10, 44)); nz(); }, '.pv-btn');
    const side = h('div.pv-side', nextLabel, nextHost, h('div.pv-notesbar', h('span.pv-label', 'Notas'), h('span.pv-sp'), fontB(-1), fontB(1)), notes);
    const main = h('div.pv-main', curWrap, side);
    const bottom = h('div.pv-bottom',
      btn('pen', 'Opciones de puntero', (e, b) => ui.menu(toolItems(), b), '.pv-btn'),
      btn('laser', 'Puntero láser (Ctrl+L)', () => setTool('laser'), '.pv-btn'),
      btn('grid', 'Ver todas las diapositivas (G)', () => toggleGrid(), '.pv-btn'),
      btn('zoomIn', 'Ampliar (+)', () => (x.zoom ? zoomBy(0.01) : zoomBy(2)), '.pv-btn'),
      btn('blackScreen', 'Pantalla negra (B)', () => setBlank('black'), '.pv-btn'),
      btn('subtitles', 'Subtítulos (J)', () => toggleCaptions(), '.pv-btn'),
      btn('more', 'Más opciones', (e, b) => ui.menu(moreItems(), b), '.pv-btn'),
      h('span.pv-sp'), btn('left', 'Anterior', () => prev(), '.pv-btn'), count, btn('right', 'Siguiente', () => next(), '.pv-btn'));
    root.append(top, main, bottom);
    nz();
    const v = new View(document, curHost, x.d, { live: true, primary: !hasAudience, noAnim: x.noAnim });
    x.views.push(v);
    bindView(v);
    v.fit();
    x.nextView = new View(document, nextHost, x.d, { mode: 'export' });
    x.nextView.fit();
    x.gridHost = main;
    main.style.position = 'relative';
    x.pv = { timer, clock, count, pauseB, notes, nextLabel, nextHost, curHost, audB, toolBtns: bottom };
  }
  // ventana para la audiencia (proyector o segunda pantalla)
  function openAudience(focusOnly) {
    const x = ss;
    if (!x) return null;
    const ex = x.views.find((v) => v.doc !== document);
    if (ex && ex.win && !ex.win.closed) { try { ex.win.focus(); } catch (e) { /* */ } if (focusOnly) ui.toast('Arrastra la ventana de la audiencia a la otra pantalla y haz doble clic en ella para verla a pantalla completa.', 5000); return ex; }
    let w = null;
    try { w = window.open('', 'pr-audiencia', 'popup=yes,width=1024,height=600,left=60,top=40'); } catch (e) { w = null; }
    if (!w) { ui.toast('El navegador bloqueó la ventana de la audiencia: permite las ventanas emergentes de esta página y vuelve a intentarlo.', 6500); return null; }
    const doc = w.document;
    doc.open();
    doc.write('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + PR.esc(x.d.title || 'Presentación') + '</title></head><body class="sh-audbody"><div id="show"><div class="sh-host"></div></div></body></html>');
    doc.close();
    const st1 = doc.createElement('style'); st1.textContent = PR.render.css(); doc.head.appendChild(st1);
    injectCss(doc);
    try { if (w.CSS && w.CSS.registerProperty) w.CSS.registerProperty({ name: '--prclock', syntax: '<angle>', inherits: false, initialValue: '0deg' }); } catch (e) { /* ya registrada */ }
    const host = doc.querySelector('.sh-host');
    const v = new View(doc, host, x.d, { live: true, primary: true, inline: true, noAnim: x.noAnim });
    v.win = w;
    for (const o of x.views) o.opts.primary = false;
    x.views.push(v);
    bindView(v);
    v.fit();
    w.addEventListener('resize', () => v.fit());
    setTimeout(() => { if (!w.closed) v.fit(); }, 150);
    doc.addEventListener('keydown', onKey, true);
    doc.addEventListener('contextmenu', (e) => { e.preventDefault(); prev(); });
    doc.addEventListener('dblclick', () => { try { if (doc.fullscreenElement) doc.exitFullscreen(); else doc.documentElement.requestFullscreen(); } catch (e) { /* */ } });
    w.addEventListener('pagehide', () => { if (!ss) return; const i = ss.views.indexOf(v); if (i >= 0) { ss.views.splice(i, 1); const m = ss.views.find((o) => o.opts.live); if (m) m.opts.primary = true; } if (ss.pv) ss.pv.audB.lastChild.textContent = 'Abrir ventana de la audiencia'; });
    if (x.pos >= 0) { v.show(x.order[x.pos], x.step, null); paintBlank(); paintEnd(); }
    // los vídeos ya no tienen controles propios (se manejan desde las dos ventanas a la vez)
    for (const o of x.views) if (o.layer) o.layer.querySelectorAll('video[controls]').forEach((m) => { m.controls = false; });
    if (x.pv) x.pv.audB.lastChild.textContent = 'Ventana de la audiencia';
    ui.toast('Arrastra la ventana de la audiencia a la otra pantalla y haz doble clic en ella para verla a pantalla completa.', 6000);
    return v;
  }

  // actualiza contadores, notas, siguiente diapositiva y temporizadores
  function updateUI() {
    const x = ss;
    if (!x || x.pos < 0) return;
    const idx = x.order[x.pos], s = x.d.slides[idx];
    const countText = 'Diapositiva ' + (x.pos + 1) + ' de ' + x.order.length;
    if (x.wbar) x.wbar.count.textContent = (x.pos + 1) + ' / ' + x.order.length;
    if (x.bar) x.bar.querySelectorAll('button').forEach((b) => { const t = b.getAttribute('aria-label') || ''; b.classList.toggle('on', (t.startsWith('Opciones de puntero') && !!x.tool) || (t.startsWith('Subtítulos') && !!x.captions) || (t.startsWith('Ampliar') && !!x.zoom) || (t.startsWith('Ver todas') && !!x.grid)); });
    if (x.pv) {
      const p = x.pv;
      p.count.textContent = countText;
      p.pauseB.replaceChildren(ui.icon(x.paused ? 'play' : 'pause', 18));
      p.pauseB.title = x.paused ? 'Reanudar' : 'Pausar el temporizador';
      const notes = (s.notes || '').trim();
      if (p.notes.dataset.sid !== s.id || p.notes.dataset.txt !== notes) {
        p.notes.dataset.sid = s.id; p.notes.dataset.txt = notes;
        p.notes.textContent = notes || 'No hay notas para esta diapositiva.';
        p.notes.classList.toggle('empty', !notes);
        p.notes.scrollTop = 0;
      }
      p.toolBtns.querySelectorAll('button').forEach((b) => { const t = b.getAttribute('aria-label') || ''; b.classList.toggle('on', (t.startsWith('Puntero láser') && x.tool === 'laser') || (t.startsWith('Opciones de puntero') && !!x.tool && x.tool !== 'laser') || (t.startsWith('Subtítulos') && !!x.captions) || (t.startsWith('Ampliar') && !!x.zoom) || (t.startsWith('Pantalla negra') && !!x.blank) || (t.startsWith('Ver todas') && !!x.grid)); });
      // lo siguiente: el próximo paso de animación o la próxima diapositiva
      let nIdx = null, nState = 0, label = 'Siguiente diapositiva';
      if (x.ended) label = 'Fin de la presentación';
      else if (x.step < x.steps.length) { nIdx = idx; nState = x.step + 1; const left = x.steps.length - x.step; label = 'Siguiente: ' + (left === 1 ? 'última animación' : left + ' animaciones restantes'); }
      else if (x.ret && idx === x.ret.end) { nIdx = x.ret.from; nState = 'end'; label = 'Siguiente: volver al zoom'; }
      else if (x.pos < x.order.length - 1) { nIdx = x.order[x.pos + 1]; nState = firstState(nIdx); }
      else if (x.loop) { nIdx = x.order[0]; nState = firstState(nIdx); label = 'Siguiente: volver al principio'; }
      else label = 'Siguiente: fin de la presentación';
      p.nextLabel.textContent = label;
      const key = nIdx + ':' + nState;
      if (p.nextKey !== key) {
        p.nextKey = key;
        const nv = x.nextView;
        if (nIdx == null) { if (nv.layer) nv.layer.remove(); nv.layer = null; nv.idx = -1; }
        else nv.show(nIdx, nState, null);
      }
    }
    tick();
  }
  const firstState = (idx) => { const st = ss.noAnim ? [] : AN().steps(ss.d.slides[idx]); return st[0] && st[0].auto ? 1 : 0; };
  function tick() {
    const x = ss;
    if (!x) return;
    if (x.pv) {
      x.pv.timer.textContent = hms(elapsed());
      x.pv.clock.textContent = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    }
    if (x.recBox) { x.recBox.t.textContent = hms(slideElapsed()); x.recBox.tot.textContent = 'Total ' + hms(elapsed()); }
    if (x.coach) updateCoach();
  }

  // ---------------------------------------------------------------- teclado
  const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', 'PageDown', 'Space', 'N', 'Enter']);
  const PREV_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'P']);
  function onKey(e) {
    const x = ss;
    if (!x) return;
    if (ui.dialogOpen() || ui.popupOpen()) return;
    const k = A().keyName(e);
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    const t = e.target;
    // copiar texto de las notas y activar con el teclado los botones de la interfaz
    if (t && t.closest && t.closest('.pv-notes') && (k === 'Ctrl+C' || k === 'Ctrl+A')) return;
    if (t && t.tagName === 'BUTTON' && (k === 'Enter' || k === 'Space')) return;
    e.stopPropagation();
    const handled = () => { e.preventDefault(); };
    if (x.grid) { if (k === 'Escape' || k === 'G') { handled(); closeGrid(); } return; }
    if (x.blank && k !== 'Escape') { setBlank(null); handled(); return; }
    if (/^[0-9]$/.test(k)) { x.typed = (x.typed + k).slice(-4); if (x.typedBox) { x.typedBox.textContent = 'Ir a: ' + x.typed; x.typedBox.classList.add('on'); } handled(); return; }
    if (k === 'Enter' && x.typed) { const n = parseInt(x.typed, 10); x.typed = ''; if (x.typedBox) x.typedBox.classList.remove('on'); if (n >= 1 && n <= x.d.slides.length) goIdx(n - 1); handled(); return; }
    if (x.typed) { x.typed = ''; if (x.typedBox) x.typedBox.classList.remove('on'); }
    switch (k) {
      case 'Escape':
        handled();
        if (x.grid) closeGrid();
        else if (x.tool) setTool(null);
        else if (x.zoom) zoomBy(0.01);
        else S.stop();
        return;
      case 'Home': handled(); goPos(0); return;
      case 'End': handled(); goPos(x.order.length - 1); return;
      case 'B': case '.': handled(); setBlank('black'); return;
      case 'W': case ',': handled(); setBlank('white'); return;
      case 'G': handled(); toggleGrid(); return;
      case '+': case 'Shift++': case '=': case 'Shift+=': handled(); zoomBy(1.5); return;
      case '-': handled(); if (x.zoom) zoomBy(1 / 1.5); else toggleGrid(); return;
      case 'Ctrl+P': handled(); setTool('pen'); return;
      case 'Ctrl+I': handled(); setTool('hl'); return;
      case 'Ctrl+L': handled(); setTool('laser'); return;
      case 'Ctrl+E': handled(); setTool('eraser'); return;
      case 'Ctrl+A': handled(); setTool(null); return;
      case 'Ctrl+M': handled(); x.inkHidden = !x.inkHidden; redrawInk(); return;
      case 'E': handled(); clearInk(false); return;
      case 'J': handled(); toggleCaptions(); return;
      case 'S': handled(); setPaused(!x.paused); return;
      case 'F1': case 'Shift+?': case '?': handled(); help(); return;
      case 'H': handled(); { const nx = x.order[x.pos] + 1; if (nx < x.d.slides.length && x.d.slides[nx].hidden) goIdx(nx); else next(); } return;
      default: break;
    }
    if (x.kiosk && (NEXT_KEYS.has(k) || PREV_KEYS.has(k))) { handled(); return; }
    if (NEXT_KEYS.has(k)) { handled(); next(); return; }
    if (PREV_KEYS.has(k)) { handled(); prev(); return; }
    if (/^(F5|Shift\+F5|Alt\+F5|Ctrl\+S|Ctrl\+O|Ctrl\+N|Ctrl\+F1|Alt\+Q)$/.test(k)) handled();
  }
  function onMove() {
    const x = ss;
    if (!x || !x.bar) return;
    x.bar.classList.add('on');
    x.root.classList.remove('nocursor');
    clearTimeout(x.hideT);
    x.hideT = setTimeout(() => { if (ss !== x) return; if (!x.bar.matches(':hover')) x.bar.classList.remove('on'); if (!x.tool && !x.bar.matches(':hover')) x.root.classList.add('nocursor'); }, 2600);
  }
  function onResize() { if (!ss) return; for (const v of ss.views) if (v.doc === document) v.fit(); if (ss.nextView) ss.nextView.fit(); }
  function onFs() { if (ss && ss.fs && !document.fullscreenElement) S.stop(); }

  // ---------------------------------------------------------------- empezar y terminar
  S.start = function (i, opts) {
    opts = opts || {};
    const a = A();
    if (!a || !a.deck) return;
    if (ss) S.stop(true);
    closePreview();
    if (PR.textedit && PR.textedit.active) PR.textedit.end();
    ui.closePopups();
    const d = a.deck.data, n = d.slides.length;
    i = PR.clamp(i | 0, 0, n - 1);
    // secuencia de diapositivas
    let order = null, custom = opts.custom || (i === 0 && !opts.fromCurrent ? d.show.custom : null);
    if (custom) {
      const cs = d.customShows.find((c) => c.id === custom);
      if (cs) order = cs.slides.map((id) => d.slides.findIndex((s) => s.id === id)).filter((k) => k >= 0);
      if (!order || !order.length) { order = null; custom = null; }
    }
    if (!order) {
      let from = 0, to = n - 1;
      if (i === 0 && !opts.fromCurrent && d.show.from) { from = PR.clamp(d.show.from - 1, 0, n - 1); to = PR.clamp((d.show.to || n) - 1, from, n - 1); }
      order = [];
      for (let k = from; k <= to; k++) if (!d.slides[k].hidden || k === i) order.push(k);
      if (!order.length) order = [i];
    }
    let pos = custom ? 0 : order.indexOf(i);
    if (pos < 0) { pos = order.findIndex((k) => k >= i); if (pos < 0) pos = 0; }
    const mode = opts.presenter ? 'presenter' : opts.windowed || (d.show.window && !opts.rehearse && !opts.coach) ? 'window' : 'full';
    ss = {
      d, order, pos: -1, step: 0, steps: [], mode, opts, custom,
      kiosk: !!d.show.kiosk && !opts.rehearse && !opts.coach, loop: !!(d.show.loop || d.show.kiosk) && !opts.rehearse,
      noAnim: !!d.show.noAnim, noTrans: !!d.show.noTrans, useTimings: d.show.useTimings !== false && !opts.rehearse && !opts.coach,
      views: [], nextView: null, history: [], ret: null, ink: {}, inkHidden: false, tool: null, blank: null, running: [], busy: null, grid: null,
      t0: now(), pauseT: 0, pausedAt: null, paused: false, slideT0: now(), rec: {}, typed: '', across: new Map(), trigDone: [],
      penColor: d.show.pen || '#e81123', hlColor: '#ffe600', penW: 3, zoom: null, laser: null, stroke: null,
      captions: !!d.show.captions, coach: opts.coach ? { text: {}, all: '' } : null, slideTok: 0, stepTok: 0,
    };
    const x = ss;
    S.active = true;
    injectCss(document);
    x.root = h('div#show', { tabindex: '-1', role: 'application', 'aria-roledescription': 'presentación', 'aria-label': 'Presentación: ' + (d.title || '') });
    document.body.appendChild(x.root);
    x.root.addEventListener('contextmenu', contextMenu);
    x.root.addEventListener('pointermove', onMove);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFs);
    // la ventana de la audiencia se abre ahora (el navegador solo lo permite durante el clic o la tecla)
    if (mode === 'presenter') openAudience(false);
    setMode(mode);
    x.root.focus({ preventScroll: true });
    if (mode === 'full') requestFs(x);
    x.tickT = setInterval(tick, 500);
    speechSync();
    goPos(pos, { trans: opts.noFirstTrans ? false : undefined });
    if (opts.rehearse) ui.toast('Ensayo: avanza como en la presentación real; al terminar podrás guardar los intervalos.', 4500);
    if (opts.coach) ui.toast('Entrenador de orador: habla como en la presentación real; al terminar verás un informe.', 4500);
  };
  S.stop = function (silent) {
    const x = ss;
    if (!x) return;
    if (x.pos >= 0) leaveSlide();
    const total = elapsed();
    ss = null;
    S.active = false;
    clearTimeout(x.advT); clearTimeout(x.hideT); clearTimeout(x.capT); clearInterval(x.tickT);
    if (x.rec2) { try { x.rec2.abort(); } catch (e) { /* */ } x.rec2 = null; }
    for (const au of x.across.values()) { try { au.pause(); } catch (e) { /* */ } }
    for (const v of x.views) if (v.layer) v.layer.querySelectorAll('video,audio').forEach((m) => { try { m.pause(); } catch (e) { /* */ } });
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('fullscreenchange', onFs);
    for (const v of x.views) if (v.win && !v.win.closed) { try { v.win.close(); } catch (e) { /* */ } }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ui.closePopups();
    x.root.remove();
    if (silent) return;
    const idx = x.order[x.pos];
    const a = A();
    if (a.deck && idx != null && idx < a.deck.slides.length) a.setSlide(idx);
    a.focusEditor();
    // al terminar: conservar la tinta, guardar los intervalos del ensayo y el informe del entrenador
    Promise.resolve()
      .then(() => keepInk(x))
      .then(() => (x.opts.rehearse ? saveTimings(x, total) : null))
      .then(() => (x.coach ? coachReport(x, total) : null))
      .catch((e) => console.error(e));
  };
  function keepInk(x) {
    const entries = Object.entries(x.ink).filter(([, l]) => l && l.length);
    if (!entries.length || x.kiosk) return null;
    return ui.confirm('¿Quieres conservar las anotaciones que hiciste con el lápiz?', { title: 'Anotaciones de lápiz', ok: 'Conservar', cancel: 'Descartar' }).then((ok) => {
      if (!ok) return;
      const a = A();
      a.tx('Anotaciones de lápiz', () => {
        for (const [sid, list] of entries) {
          const s = a.deck.slideById(sid);
          if (!s) continue;
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (const st of list) for (const p of st.pts) { x0 = Math.min(x0, p[0] - st.w / 2); y0 = Math.min(y0, p[1] - st.w / 2); x1 = Math.max(x1, p[0] + st.w / 2); y1 = Math.max(y1, p[1] + st.w / 2); }
          const w = Math.max(1, x1 - x0), hh = Math.max(1, y1 - y0);
          s.els.push(O.newEl('ink', { x: PR.round(x0, 2), y: PR.round(y0, 2), w: PR.round(w, 2), h: PR.round(hh, 2), iw: PR.round(w, 2), ih: PR.round(hh, 2), name: 'Anotaciones', strokes: list.map((st) => ({ pts: st.pts.map((p) => [PR.round(p[0] - x0, 1), PR.round(p[1] - y0, 1)]), c: st.c, w: st.w, hl: st.hl || undefined })) }, s));
        }
      });
    });
  }
  function saveTimings(x, total) {
    const ids = Object.keys(x.rec);
    if (!ids.length) return null;
    return ui.confirm('La presentación duró ' + hms(total) + '. ¿Quieres guardar los intervalos de las diapositivas para usarlos al presentar?', { title: 'Ensayar intervalos', ok: 'Guardar', cancel: 'No guardar' }).then((ok) => {
      if (!ok) return;
      const a = A();
      a.tx('Ensayar intervalos', () => {
        for (const id of ids) {
          const s = a.deck.slideById(id);
          if (!s) continue;
          s.advance = Object.assign({}, s.advance || {}, { after: Math.max(1, Math.round(x.rec[id])) });
        }
        a.deck.data.show.useTimings = true;
      });
      ui.toast('Intervalos guardados. Puedes verlos en el clasificador de diapositivas.', 3500);
    });
  }
  // informe del entrenador de orador
  function readingRatio(slide, said) {
    const words = (t) => PR.fold(t).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2);
    const sw = words(O.slideText(slide)), heard = new Set();
    const hw = words(said);
    for (let i = 0; i + 2 < hw.length; i++) heard.add(hw[i] + ' ' + hw[i + 1] + ' ' + hw[i + 2]);
    let n = 0, hit = 0;
    for (let i = 0; i + 2 < sw.length; i++) { n++; if (heard.has(sw[i] + ' ' + sw[i + 1] + ' ' + sw[i + 2])) hit++; }
    return n >= 4 ? hit / n : 0;
  }
  function coachReport(x, total) {
    const c = x.coach, d = x.d;
    const words = PR.countWords(c.all), min = Math.max(1 / 60, total / 60), wpm = Math.round(words / min);
    const fill = fillerCount(c.all), nFill = Object.values(fill).reduce((a, b) => a + b, 0);
    const rows = [];
    const tips = [];
    const reading = [];
    for (const idx of x.order) {
      const s = d.slides[idx];
      const t = x.rec[s.id];
      if (t == null) continue;
      const said = c.text[s.id] || '';
      const ratio = readingRatio(s, said);
      if (ratio > 0.45) reading.push(idx + 1);
      rows.push(h('tr', h('td', String(idx + 1)), h('td', O.title(s) || 'Sin título'), h('td', hms(t)), h('td', String(PR.countWords(said))), h('td', ratio > 0.45 ? 'Lees la diapositiva' : '')));
    }
    if (!words) tips.push('No se oyó nada: comprueba que el micrófono funciona y que diste permiso al navegador. El informe solo incluye los tiempos.');
    else {
      if (wpm > 170) tips.push('Hablas rápido (' + wpm + ' palabras por minuto). Intenta bajar a unas 130–160 para que el público te siga.');
      else if (wpm < 95) tips.push('Hablas despacio (' + wpm + ' palabras por minuto). Un ritmo de 120–160 suele mantener mejor la atención.');
      else tips.push('Buen ritmo: ' + wpm + ' palabras por minuto.');
      if (nFill > Math.max(3, words / 120)) tips.push('Usaste muletillas ' + nFill + ' veces (' + Object.entries(fill).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w, n]) => '«' + w + '» ×' + n).join(', ') + '). Haz una pausa breve en su lugar.');
      else if (nFill) tips.push('Pocas muletillas (' + nFill + '). ¡Bien!');
      if (reading.length) tips.push('Parece que lees el texto de ' + (reading.length === 1 ? 'la diapositiva ' : 'las diapositivas ') + reading.join(', ') + '. Resume las ideas con tus palabras.');
    }
    const long = x.order.map((i) => d.slides[i]).filter((s) => (x.rec[s.id] || 0) > 180);
    if (long.length) tips.push('Te detienes más de 3 minutos en ' + long.length + (long.length === 1 ? ' diapositiva' : ' diapositivas') + '; plantéate dividir su contenido.');
    const report = 'Duración: ' + hms(total) + '. Palabras: ' + words + '. Ritmo: ' + wpm + ' ppm. Muletillas: ' + nFill + '. ' + tips.join(' ');
    const aiBox = h('div.coach-ai');
    const body = h('div.coach-rep',
      h('div.kv-row', h('b', 'Duración: '), hms(total), h('b', '   Ritmo: '), words ? wpm + ' palabras/min' : '—', h('b', '   Muletillas: '), String(nFill)),
      h('ul', ...tips.map((t) => h('li', t))),
      h('table.kv-table', h('tr', h('th', '#'), h('th', 'Diapositiva'), h('th', 'Tiempo'), h('th', 'Palabras'), h('th', '')), ...rows),
      aiBox);
    const buttons = [{ label: 'Cerrar', primary: true }];
    if (PR.assist && PR.assist.coachTips) buttons.unshift({ label: 'Consejos de la IA', action: () => {
      aiBox.textContent = 'Pidiendo consejos a la IA…';
      PR.assist.coachTips(report, c.all).then((t) => { aiBox.textContent = t || 'La IA no devolvió consejos.'; }).catch((e) => { aiBox.textContent = 'No se pudo consultar a la IA: ' + (e && e.message ? e.message : e); });
      return false;
    } });
    return new Promise((res) => ui.dialog({ title: 'Informe del entrenador de orador', width: 640, body, buttons, onClose: res }));
  }

  // ---------------------------------------------------------------- vistas previas en el editor
  function closePreview() {
    if (!pv) return;
    const p = pv;
    pv = null;
    p.alive = false;
    document.removeEventListener('keydown', p.key, true);
    p.host.remove();
  }
  function previewHost() {
    const a = A(), E = PR.chrome && PR.chrome.els;
    if (!a || !a.deck || S.active || !E || !E.stage || !E.overlay || a.view !== 'normal' || E.stageWrap.hidden) return null;
    closePreview();
    injectCss(document);
    const host = h('div.sh-prev', { title: 'Haz clic para detener la vista previa' });
    const ov = E.overlay;
    Object.assign(host.style, { left: ov.style.left, top: ov.style.top, width: ov.style.width, height: ov.style.height });
    E.overlay.parentNode.appendChild(host);
    const p = { host, alive: true };
    p.key = (e) => { if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); closePreview(); } };
    host.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); closePreview(); });
    document.addEventListener('keydown', p.key, true);
    pv = p;
    return p;
  }
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  S.previewTrans = function () {
    const a = A();
    const p = previewHost();
    if (!p) return;
    const d = a.deck.data, idx = a.cur, s = d.slides[idx];
    const v = new View(document, p.host, d, { mode: 'export' });
    v.fit();
    if (idx > 0) v.show(idx - 1, 'end', null);
    v.show(idx, 'end', s.trans || { fx: 'fade', dur: 0.5 }).then(() => wait(250)).then(() => { if (pv === p) closePreview(); });
  };
  // auto: solo los efectos elegidos (vista previa automática); fromId: desde ese efecto hasta el final
  S.previewAnim = async function (auto, fromId) {
    const a = A();
    if (!a || !a.deck) return;
    const s = a.slide();
    if (!s || !(s.anims || []).length || a.view !== 'normal') return;
    const steps = AN().steps(s);
    let seq = [];
    let startState = 0, pre = [];
    if (auto) {
      const ids = PR.cmds.curAnims ? PR.cmds.curAnims() : [];
      if (!ids.length) return;
      // cada efecto elegido por separado, partiendo del estado justo anterior
      for (const id of ids) {
        const k = steps.findIndex((st) => st.items.some((it) => it.id === id));
        if (k < 0) { const tr = (s.anims || []).find((m) => m.id === id); if (tr) seq.push({ state: 0, pre: [], items: [Object.assign({}, tr, { t0: 0, para: null })] }); continue; }
        const items = steps[k].items;
        const at = items.findIndex((it) => it.id === id);
        const mine = items.filter((it) => it.id === id).map((it) => Object.assign({}, it));
        const base = mine.length ? mine[0].t0 : 0;
        mine.forEach((it) => { it.t0 = Math.max(0, it.t0 - base); });
        seq.push({ state: k, pre: items.slice(0, at), items: mine });
      }
    } else {
      let k0 = 0;
      if (fromId) { k0 = steps.findIndex((st) => st.items.some((it) => it.id === fromId)); if (k0 < 0) k0 = 0; }
      startState = k0;
      pre = [];
      if (fromId) { const items = steps[k0].items; const at = items.findIndex((it) => it.id === fromId); pre = items.slice(0, at); const rest = items.slice(at).map((it) => Object.assign({}, it)); const base = rest.length ? rest[0].t0 : 0; rest.forEach((it) => { it.t0 = Math.max(0, it.t0 - base); }); seq.push({ items: rest }); for (let k = k0 + 1; k < steps.length; k++) seq.push({ items: steps[k].items }); }
      else seq = steps.map((st) => ({ items: st.items }));
      // los desencadenados, al final
      const trig = (s.anims || []).filter((m) => m.trig);
      if (trig.length && !fromId) { const byT = new Map(); for (const m of trig) { if (!byT.has(m.trig)) byT.set(m.trig, []); byT.get(m.trig).push(m.id); } for (const t of byT.keys()) { const its = trigItems(s, t); if (its) seq.push({ items: its }); } }
    }
    if (!seq.length) return;
    const p = previewHost();
    if (!p) return;
    const d = a.deck.data, idx = a.deck.data.slides.indexOf(s);
    const v = new View(document, p.host, d, { mode: 'export' });
    v.fit();
    const layerFor = (state, preItems) => { v.show(idx >= 0 ? idx : a.cur, state, null); for (const it of preItems) applyFinal(targetOf(v.layer, it), it); };
    if (!auto) layerFor(startState, pre);
    for (const part of seq) {
      if (!p.alive) return;
      if (auto) layerFor(part.state, part.pre);
      const runs = v.play(part.items, s);
      await Promise.race([Promise.all(runs.filter((r) => r.item.rep !== 'loop').map((r) => r.done)), wait(20000)]);
      if (!p.alive) { for (const r of runs) r.finish(); return; }
      await wait(auto ? 350 : 220);
    }
    await wait(450);
    if (pv === p) closePreview();
  };
  S.isPreviewing = () => !!pv;

  // para las pruebas y otros módulos
  S.next = () => next();
  S.prev = () => prev();
  S.go = (idx) => goIdx(idx);
  S.state = () => (ss ? { pos: ss.pos, idx: ss.order[ss.pos], step: ss.step, steps: ss.steps.length, mode: ss.mode, ended: !!ss.ended, order: ss.order.slice(), blank: ss.blank, tool: ss.tool } : null);
  S.View = View;
})();

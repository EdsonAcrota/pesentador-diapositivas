/* Paneles laterales (a la derecha del lienzo): Formato del objeto (relleno, línea, efectos, tamaño, texto,
   imagen y texto alternativo), Formato del fondo, Selección, Animación, Comentarios, Accesibilidad,
   Ideas de diseño y Asistente de IA. Se vuelven a dibujar cuando cambia la selección o la presentación,
   salvo mientras escribes en uno de sus campos (así no pierdes lo que estás tecleando). */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops, T = PR.text, TH = PR.themes;
  const A = () => PR.app, C = () => PR.cmds;
  const slide = () => A().slide();
  const theme = () => A().deck.theme;
  const R = () => PR.render;
  const fmt = (v, d) => PR.fmtNum(v, d == null ? 2 : d);
  const toU = (pt) => (PR.locale.units === 'in' ? PR.pt2in(pt) : PR.pt2cm(pt));
  const fromU = (v) => (PR.locale.units === 'in' ? PR.in2pt(v) : PR.cm2pt(v));

  const TITLES = { format: 'Formato', bg: 'Formato del fondo', sel: 'Selección', anim: 'Panel de animación', comments: 'Comentarios', a11y: 'Accesibilidad', designer: 'Ideas de diseño', ai: 'Asistente de IA' };

  // ================================================================ controles de los paneles
  const row = (label, ...ctl) => h('div.pp-row', h('span.pp-lbl', label), h('span.pp-ctl', ...ctl));
  const btn = (label, onclick, icon, title) => h('button.btn.pp-btn', { type: 'button', onclick, title: title || null }, icon ? ui.icon(icon, 14) : null, label ? h('span', label) : null);
  const iconBtn = (icon, title, onclick, on) => h('button.pp-ibtn' + (on ? '.on' : ''), { type: 'button', title, 'aria-label': title, onclick }, ui.icon(icon, 15));
  function selectBox(options, value, onchange) { const s = ui.select(options, value == null ? '' : value, onchange); s.classList.add('pp-sel'); return s; }
  // campo numérico con unidad; set(v) al confirmar (Intro, salir del campo o flechas)
  function numField(value, o) {
    const dg = o.digits == null ? 2 : o.digits;
    const n = h('input.inp.num.pp-num', { type: 'text', inputmode: 'decimal', value: value == null || Number.isNaN(value) ? '' : fmt(value, dg), 'aria-label': o.label || null });
    const clamp = (v) => PR.clamp(v, o.min == null ? -1e6 : o.min, o.max == null ? 1e6 : o.max);
    const commit = () => { const v = PR.num(n.value); if (v == null) return; const c = clamp(v); n.value = fmt(c, dg); o.set(c); };
    n.addEventListener('change', commit);
    n.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { commit(); e.preventDefault(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const v = clamp((PR.num(n.value) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * (o.step || 1));
        n.value = fmt(v, dg); o.set(v); e.preventDefault();
      }
    });
    return h('span.unit-wrap', n, o.unit ? h('span.unit', o.unit) : null);
  }
  // deslizador con su número; set(v) mientras arrastras (los cambios seguidos se deshacen de una vez)
  function slider(value, o) {
    const dg = o.digits || 0;
    const r = h('input.pp-range', { type: 'range', min: o.min, max: o.max, step: o.step || 1, value: value || 0, 'aria-label': o.label || null });
    const n = h('input.inp.num.pp-num', { type: 'text', inputmode: 'decimal', value: fmt(value || 0, dg) });
    r.addEventListener('input', () => { n.value = fmt(+r.value, dg); o.set(+r.value); });
    const commit = () => { const v = PR.num(n.value); if (v == null) { n.value = fmt(+r.value, dg); return; } const c = PR.clamp(v, o.min, o.max); r.value = c; n.value = fmt(c, dg); o.set(c); };
    n.addEventListener('change', commit);
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter') { commit(); e.preventDefault(); } });
    return h('span.pp-slider', r, h('span.unit-wrap', n, o.unit ? h('span.unit', o.unit) : null));
  }
  const colorBtn = (value, onPick, auto) => { const b = ui.colorButton(value, onPick, auto == null ? false : auto, true); b.classList.add('pp-color'); return b; };
  // sección plegable (recuerda si estaba abierta)
  function section(id, title, body) {
    const d = h('details.pp-sec', { 'data-sec': id }, h('summary', title), h('div.pp-body', body));
    d.open = !!P.secOpen[id];
    d.addEventListener('toggle', () => { P.secOpen[id] = d.open; });
    return d;
  }
  const note = (text) => h('p.pp-note', text);

  // ================================================================ cambios sobre la selección
  const leaves = (el) => (el.type === 'group' && !el.smart ? el.els.flatMap(leaves) : el.type === 'group' ? el.els.flatMap(leaves) : [el]);
  // aplica fn a los elementos seleccionados (y a los de dentro de los grupos)
  function applyLeaves(label, fn, mk) {
    const a = A(), ids = a.sel.slice();
    if (!ids.length) return;
    a.tx(label, () => { const s = slide(); for (const id of ids) { const el = O.el(s, id); if (el) leaves(el).forEach((x) => fn(x, s)); } }, mk ? { merge: 'pp:' + mk + ':' + ids.join() } : undefined);
  }
  function applySel(label, fn, mk) {
    const a = A(), ids = a.sel.slice();
    if (!ids.length) return;
    a.tx(label, () => { const s = slide(); for (const id of ids) { const el = O.el(s, id); if (el) fn(el, s); } }, mk ? { merge: 'pp:' + mk + ':' + ids.join() } : undefined);
  }
  const FILLABLE = new Set(['shape', 'chart', 'icon']);
  const LINEABLE = new Set(['shape', 'line', 'image', 'chart', 'video', 'zoom']);
  const FXABLE = new Set(['shape', 'line', 'image', 'chart', 'icon', 'video', 'zoom', 'table']);
  const isPicPh = (el) => el.ph && el.ph.t === 'pic';

  // ================================================================ colores
  const REF = /^(acc[1-6]|tx[12]|bg[12]|lt[12]|dk[12]|hlink|folHlink)$/;
  const tone = (c, k) => {
    if (REF.test(c)) return k ? c + (k > 0 ? '+' : '-') + Math.abs(k) : c;
    const hex = TH.color(c, theme()) || c || '#4472c4';
    return k > 0 ? PR.mixColor(hex, '#ffffff', k / 100) : k < 0 ? PR.mixColor(hex, '#000000', -k / 100) : hex;
  };
  const mainRef = (f) => {
    if (!f) return 'acc1';
    if (f.t === 'solid') return f.c || 'acc1';
    if (f.t === 'grad') { const s = (f.stops || [])[f.stops && f.stops.length > 1 ? f.stops.length - 1 : 0]; return (s && s.c) || 'acc1'; }
    if (f.t === 'pat') return f.fg || 'acc1';
    return 'acc1';
  };
  const baseRef = (c) => String(c || 'acc1').replace(/[+-]\d+$/, '');
  const gradFrom = (c) => { const b = baseRef(c); return { t: 'grad', ang: 90, stops: [{ p: 0, c: tone(b, 40) }, { p: 1, c: REF.test(b) ? b : c }] }; };
  const alphaPct = (a) => Math.round((1 - (a == null ? 1 : a)) * 100);
  const pctAlpha = (v) => (v <= 0 ? undefined : PR.round(1 - v / 100, 3));
  const withA = (obj, v) => { const o = Object.assign({}, obj); const a = pctAlpha(v); if (a == null) delete o.a; else o.a = a; return o; };

  // ================================================================ editor de rellenos (formas y fondo)
  const FILL_NAMES = { none: 'Sin relleno', solid: 'Relleno sólido', grad: 'Relleno degradado', img: 'Relleno con imagen', pat: 'Relleno de trama' };
  let radioN = 0;
  function fillEditor(fill, set, o) {
    o = o || {};
    const kinds = o.kinds || ['none', 'solid', 'grad', 'img', 'pat'];
    const t = fill && fill.t && kinds.includes(fill.t) ? fill.t : kinds[0];
    const box = h('div.pp-fill');
    const radios = ui.radios('ppf' + ++radioN, kinds.map((k) => [k, FILL_NAMES[k]]), t, (v) => {
      const base = mainRef(fill);
      if (v === 'none') set({ t: 'none' });
      else if (v === 'solid') set({ t: 'solid', c: base });
      else if (v === 'grad') set(gradFrom(base));
      else if (v === 'pat') set({ t: 'pat', pat: 'pct50', fg: baseRef(base), bg: 'bg1' });
      else if (v === 'img') pickImageFill(fill, set);
    });
    radios.classList.add('pp-radios');
    box.appendChild(radios);
    const f = fill || {};
    if (t === 'solid') {
      box.append(
        row('Color', colorBtn(f.c || 'acc1', (c) => set(Object.assign({}, f, { t: 'solid', c: c || 'acc1' })))),
        row('Transparencia', slider(alphaPct(f.a), { min: 0, max: 100, unit: '%', label: 'Transparencia', set: (v) => set(withA(f, v), 'fa') })));
    } else if (t === 'grad') box.appendChild(gradEditor(f, set));
    else if (t === 'img') {
      box.append(
        h('div.pp-btns', btn('Insertar imagen…', () => pickImageFill(f, set), 'image')),
        h('div.pp-row', ui.check('Mosaico (repetir la imagen)', !!f.tile, (on) => set(Object.assign({}, f, { tile: on || undefined })))),
        o.bg ? null : h('div.pp-row', ui.check('Estirar (sin recortar)', f.fit === 'stretch', (on) => set(Object.assign({}, f, { fit: on ? 'stretch' : undefined })))),
        f.tile ? row('Tamaño del mosaico', numField(f.tw || 96, { unit: 'pt', min: 8, max: 2000, digits: 0, set: (v) => set(Object.assign({}, f, { tw: v, th: v })) })) : null,
        row('Transparencia', slider(alphaPct(f.a), { min: 0, max: 100, unit: '%', set: (v) => set(withA(f, v), 'fa') })));
    } else if (t === 'pat') box.appendChild(patEditor(f, set));
    return box;
  }
  async function pickImageFill(fill, set) {
    const file = await ui.pickFile('image/*');
    if (!file) { P.refresh(); return; }
    let url;
    try { url = await C().prepImage(file); } catch (e) { url = await ui.readDataURL(file); }
    const id = A().deck.addMedia(url);
    const old = fill && fill.t === 'img' ? fill : {};
    set({ t: 'img', src: id, a: old.a, tile: old.tile, fit: old.fit });
  }
  function gradEditor(f, set) {
    const g = PR.clone(f);
    g.stops = (g.stops && g.stops.length >= 2 ? g.stops : [{ p: 0, c: 'acc1+40' }, { p: 1, c: 'acc1' }]).slice().sort((a, b) => (a.p || 0) - (b.p || 0));
    const put = (patch, mk) => set(Object.assign({}, g, patch), mk);
    const box = h('div.pp-grad');
    // degradados predefinidos con los colores del tema
    const pre = h('div.pp-presets');
    for (const c of ['acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6']) {
      for (const [n, stops] of [['claro', [{ p: 0, c: c + '+80' }, { p: 1, c: c + '+40' }]], ['medio', [{ p: 0, c: c + '+40' }, { p: 1, c }]], ['oscuro', [{ p: 0, c }, { p: 1, c: c + '-50' }]]]) {
        const pf = { t: 'grad', ang: g.ang == null ? 90 : g.ang, kind: g.kind, stops };
        pre.appendChild(h('button.pp-preset', { type: 'button', title: 'Degradado ' + n, style: { background: R().fillCss(pf, theme()) }, onclick: () => set(pf) }));
      }
    }
    box.append(h('div.pp-sub', 'Degradados predefinidos'), pre);
    box.append(row('Tipo', selectBox([['linear', 'Lineal'], ['radial', 'Radial']], g.kind === 'radial' ? 'radial' : 'linear', (v) => put({ kind: v === 'radial' ? 'radial' : undefined }))));
    if (g.kind !== 'radial') box.append(row('Ángulo', numField(g.ang || 0, { unit: '°', min: 0, max: 359, digits: 0, step: 15, set: (v) => put({ ang: v }, 'gang') })));
    // barra con la vista previa y los puntos
    box.append(h('div.pp-gbar', { style: { background: R().fillCss(Object.assign({}, g, { kind: undefined, ang: 0 }), theme()) } }));
    g.stops.forEach((s, i) => {
      const upd = (patch, mk) => { const st = g.stops.map((x, k) => (k === i ? Object.assign({}, x, patch) : x)); put({ stops: st }, mk); };
      box.append(h('div.pp-stop',
        h('span.pp-stop-n', String(i + 1)),
        colorBtn(s.c, (c) => upd({ c: c || 'acc1' })),
        numField(Math.round((s.p || 0) * 100), { unit: '%', min: 0, max: 100, digits: 0, label: 'Posición', set: (v) => upd({ p: v / 100 }, 'gp' + i) }),
        h('span.pp-stop-a', { title: 'Transparencia' }, numField(alphaPct(s.a), { unit: '%', min: 0, max: 100, digits: 0, label: 'Transparencia', set: (v) => upd({ a: pctAlpha(v) }, 'ga' + i) })),
        g.stops.length > 2 ? iconBtn('close', 'Quitar el punto', () => put({ stops: g.stops.filter((x, k) => k !== i) })) : null));
    });
    box.append(h('div.pp-btns',
      btn('Agregar punto', () => {
        const st = g.stops.slice(), k = st.length - 1;
        const a = st[k - 1], b = st[k];
        st.splice(k, 0, { p: PR.round(((a.p || 0) + (b.p || 0)) / 2, 3), c: a.c });
        put({ stops: st });
      }, 'plus'),
      btn('Invertir', () => put({ stops: g.stops.map((s) => Object.assign({}, s, { p: PR.round(1 - (s.p || 0), 3) })).reverse() }), 'flipH')));
    return box;
  }
  function patEditor(f, set) {
    const box = h('div.pp-patbox');
    const grid = h('div.pp-pats');
    const fg = TH.color(f.fg || 'acc1', theme()) || '#4472c4', bg = TH.color(f.bg || 'bg1', theme()) || '#ffffff';
    for (const k of Object.keys(R().PATTERN_NAMES)) {
      const svg = '<svg width="30" height="22" aria-hidden="true"><defs><pattern id="pppat-' + k + '" patternUnits="userSpaceOnUse" width="8" height="8"><rect width="8" height="8" fill="' + bg + '"/>' + R().PATTERNS[k](fg) + '</pattern></defs><rect width="30" height="22" fill="url(#pppat-' + k + ')"/></svg>';
      grid.appendChild(h('button.pp-pat' + ((f.pat || 'pct50') === k ? '.on' : ''), { type: 'button', title: R().PATTERN_NAMES[k], html: svg, onclick: () => set(Object.assign({}, f, { t: 'pat', pat: k })) }));
    }
    box.append(grid,
      row('Primer plano', colorBtn(f.fg || 'acc1', (c) => set(Object.assign({}, f, { fg: c || 'acc1' })))),
      row('Fondo', colorBtn(f.bg || 'bg1', (c) => set(Object.assign({}, f, { bg: c || 'bg1' })))));
    return box;
  }

  // ================================================================ línea
  function lineEditor(el, isLine) {
    const ln = el.line;
    const on = !!(ln && ln.c !== 'none' && ln.w !== 0);
    const set = (patch, mk, label) => applyLeaves(label || 'Línea', (x) => {
      if (!LINEABLE.has(x.type)) return;
      if (patch === null) { x.line = null; return; }
      x.line = Object.assign({ c: x.type === 'line' ? 'acc1' : 'tx1', w: x.type === 'line' ? 1.5 : 1 }, x.line || {}, patch);
      for (const k of Object.keys(x.line)) if (x.line[k] === undefined) delete x.line[k];
    }, mk);
    const box = h('div.pp-line');
    const radios = ui.radios('ppl' + ++radioN, [['none', 'Sin línea'], ['solid', 'Línea sólida']], on ? 'solid' : 'none', (v) => set(v === 'none' ? null : { c: (ln && ln.c) || (isLine ? 'acc1' : 'tx1') }));
    radios.classList.add('pp-radios');
    box.appendChild(radios);
    if (!on) return box;
    box.append(
      row('Color', colorBtn(ln.c, (c) => set({ c: c || 'tx1' }))),
      row('Transparencia', slider(alphaPct(ln.a), { min: 0, max: 100, unit: '%', set: (v) => set({ a: pctAlpha(v) }, 'la') })),
      row('Ancho', numField(ln.w == null ? 0.75 : ln.w, { unit: 'pt', min: 0.25, max: 100, step: 0.25, set: (v) => set({ w: v }, 'lw') })),
      row('Tipo de guion', selectBox(Object.keys(R().DASH_NAMES).map((k) => [k, R().DASH_NAMES[k]]), ln.dash || 'solid', (v) => set({ dash: v === 'solid' ? undefined : v }))));
    if (isLine) {
      const heads = Object.keys(R().HEAD_NAMES).map((k) => [k, R().HEAD_NAMES[k]]);
      box.append(
        row('Inicio de la flecha', selectBox(heads, (ln.head && ln.head.t) || 'none', (v) => set({ head: v === 'none' ? undefined : { t: v } }))),
        row('Final de la flecha', selectBox(heads, (ln.tail && ln.tail.t) || 'none', (v) => set({ tail: v === 'none' ? undefined : { t: v } }))));
    }
    return box;
  }

  // ================================================================ efectos
  const SHADOWS = [['Exterior abajo a la derecha', { c: '#000000', a: 0.4, blur: 4, dist: 3, ang: 45 }], ['Exterior abajo', { c: '#000000', a: 0.4, blur: 4, dist: 3, ang: 90 }], ['Exterior centrada', { c: '#000000', a: 0.45, blur: 10, dist: 0, ang: 90 }], ['Desplazamiento diagonal', { c: '#000000', a: 0.35, blur: 0, dist: 6, ang: 45 }], ['Perspectiva suave', { c: '#000000', a: 0.25, blur: 14, dist: 10, ang: 90 }]];
  function effectsEditor(el) {
    const fx = el.fx || {};
    const set = (k, v, mk) => applyLeaves('Efectos', (x) => {
      if (!FXABLE.has(x.type)) return;
      const n = Object.assign({}, x.fx || {});
      if (v == null) delete n[k]; else n[k] = PR.clone(v);
      if (Object.keys(n).length) x.fx = n; else delete x.fx;
    }, mk);
    const box = h('div.pp-fx');
    // sombra
    const sh = fx.shadow;
    box.append(h('div.pp-sub', 'Sombra'), row('Valor predefinido', selectBox([['', 'Sin sombra']].concat(SHADOWS.map((x, i) => [String(i), x[0]])).concat(sh ? [['custom', 'Personalizada']] : []), sh ? String(Math.max(-1, SHADOWS.findIndex((x) => JSON.stringify(x[1]) === JSON.stringify(sh)))).replace('-1', 'custom') : '', (v) => { if (v === 'custom') return; set('shadow', v === '' ? null : SHADOWS[+v][1]); })));
    if (sh) {
      const s2 = (patch, mk) => set('shadow', Object.assign({}, sh, patch), mk);
      box.append(
        row('Color', colorBtn(sh.c || '#000000', (c) => s2({ c: c || '#000000' }))),
        row('Transparencia', slider(alphaPct(sh.a == null ? 0.4 : sh.a), { min: 0, max: 100, unit: '%', set: (v) => s2({ a: pctAlpha(v) == null ? 1 : pctAlpha(v) }, 'sha') })),
        row('Desenfoque', slider(sh.blur == null ? 4 : sh.blur, { min: 0, max: 60, unit: 'pt', set: (v) => s2({ blur: v }, 'shb') })),
        row('Ángulo', slider(sh.ang == null ? 45 : sh.ang, { min: 0, max: 359, unit: '°', set: (v) => s2({ ang: v }, 'shg') })),
        row('Distancia', slider(sh.dist == null ? 3 : sh.dist, { min: 0, max: 100, unit: 'pt', set: (v) => s2({ dist: v }, 'shd') })));
    }
    // reflejo
    const rf = fx.refl;
    box.append(h('div.pp-sub', 'Reflejo'), h('div.pp-row', ui.check('Mostrar reflejo', !!rf, (on) => set('refl', on ? { size: 45, a: 0.35 } : null))));
    if (rf) box.append(
      row('Transparencia', slider(alphaPct(rf.a == null ? 0.35 : rf.a), { min: 0, max: 100, unit: '%', set: (v) => set('refl', Object.assign({}, rf, { a: pctAlpha(v) == null ? 1 : pctAlpha(v) }), 'rfa') })),
      row('Tamaño', slider(rf.size == null ? 50 : rf.size, { min: 5, max: 100, unit: '%', set: (v) => set('refl', Object.assign({}, rf, { size: v }), 'rfs') })),
      row('Distancia', slider(rf.dist || 0, { min: 0, max: 50, unit: 'pt', set: (v) => set('refl', Object.assign({}, rf, { dist: v }), 'rfd') })));
    // iluminado
    const gl = fx.glow;
    box.append(h('div.pp-sub', 'Iluminado'), h('div.pp-row', ui.check('Iluminado', !!gl, (on) => set('glow', on ? { c: 'acc1', r: 8, a: 0.6 } : null))));
    if (gl) box.append(
      row('Color', colorBtn(gl.c || 'acc1', (c) => set('glow', Object.assign({}, gl, { c: c || 'acc1' })))),
      row('Tamaño', slider(gl.r || 8, { min: 1, max: 60, unit: 'pt', set: (v) => set('glow', Object.assign({}, gl, { r: v }), 'glr') })),
      row('Transparencia', slider(alphaPct(gl.a == null ? 0.6 : gl.a), { min: 0, max: 100, unit: '%', set: (v) => set('glow', Object.assign({}, gl, { a: pctAlpha(v) == null ? 1 : pctAlpha(v) }), 'gla') })));
    if (el.type !== 'line') {
      box.append(h('div.pp-sub', 'Bordes suaves'), row('Tamaño', slider(fx.soft || 0, { min: 0, max: 50, unit: 'pt', set: (v) => set('soft', v || null, 'soft') })));
      box.append(h('div.pp-sub', 'Formato 3D'), row('Bisel', selectBox([['', 'Sin bisel'], ['circle', 'Círculo'], ['relaxed', 'Relieve']], fx.bevel || '', (v) => set('bevel', v || null))));
      const r3 = fx.rot3d || {};
      const s3 = (patch, mk) => { const n = Object.assign({ p: 900 }, r3, patch); set('rot3d', n.x || n.y || n.z ? n : null, mk); };
      box.append(h('div.pp-sub', 'Giro 3D'),
        row('Giro X', slider(r3.y || 0, { min: -80, max: 80, unit: '°', set: (v) => s3({ y: v }, 'r3y') })),
        row('Giro Y', slider(r3.x || 0, { min: -80, max: 80, unit: '°', set: (v) => s3({ x: v }, 'r3x') })),
        row('Giro Z', slider(r3.z || 0, { min: -180, max: 180, unit: '°', set: (v) => s3({ z: v }, 'r3z') })),
        row('Perspectiva', slider(r3.p || 900, { min: 300, max: 3000, step: 50, unit: 'px', set: (v) => s3({ p: v }, 'r3p') })));
    }
    box.append(h('div.pp-btns', btn('Quitar todos los efectos', () => applyLeaves('Quitar efectos', (x) => { delete x.fx; }), 'eraser')));
    return box;
  }

  // ================================================================ tamaño y posición
  function setBox(patch) {
    const a = A(), ids = a.sel.slice();
    a.tx('Tamaño y posición', () => {
      const s = slide();
      for (const id of ids) {
        const el = O.el(s, id), b = O.absBox(s, id);
        if (!el || !b) continue;
        const nb = Object.assign({}, b), ar = b.w / (b.h || 1), min = el.type === 'line' ? 0 : 1;
        if (patch.w != null) { nb.w = Math.max(min, patch.w); if (el.lockAR && patch.h == null && b.h) nb.h = nb.w / ar; }
        if (patch.h != null) { nb.h = Math.max(min, patch.h); if (el.lockAR && patch.w == null && b.w) nb.w = nb.h * ar; }
        if (patch.x != null) nb.x = patch.x;
        if (patch.y != null) nb.y = patch.y;
        if (patch.rot != null) nb.rot = ((patch.rot % 360) + 360) % 360;
        if ((nb.w !== b.w || nb.h !== b.h) && el.type === 'group') O.scaleGroupTo(el, nb.w, nb.h);
        if ((nb.w !== b.w || nb.h !== b.h) && el.type === 'table') { const kx = nb.w / (el.w || 1), ky = nb.h / (el.h || 1); el.tbl.cols = el.tbl.cols.map((c) => PR.round(c * kx, 2)); el.tbl.rows.forEach((r) => { r.h = PR.round(r.h * ky, 2); }); }
        O.setAbs(s, id, nb);
        O.fitParents(s, id);
      }
    }, { merge: 'pp:box:' + ids.join() });
  }
  function sizeEditor(el) {
    const s = slide(), b = O.absBox(s, el.id) || el, u = PR.unitLabel();
    const box = h('div.pp-size');
    box.append(
      row('Alto', numField(toU(b.h), { unit: u, min: 0, max: 1000, step: 0.1, set: (v) => setBox({ h: fromU(v) }) })),
      row('Ancho', numField(toU(b.w), { unit: u, min: 0, max: 1000, step: 0.1, set: (v) => setBox({ w: fromU(v) }) })),
      row('Giro', numField(b.rot || 0, { unit: '°', min: -360, max: 360, digits: 0, step: 1, set: (v) => setBox({ rot: v }) })),
      h('div.pp-row', ui.check('Bloquear relación de aspecto', !!el.lockAR, (on) => applySel('Bloquear relación de aspecto', (x) => { if (on) x.lockAR = true; else delete x.lockAR; }))),
      h('div.pp-sub', 'Posición (desde la esquina superior izquierda)'),
      row('Horizontal', numField(toU(b.x), { unit: u, min: -1000, max: 1000, step: 0.1, set: (v) => setBox({ x: fromU(v) }) })),
      row('Vertical', numField(toU(b.y), { unit: u, min: -1000, max: 1000, step: 0.1, set: (v) => setBox({ y: fromU(v) }) })),
      h('div.pp-btns',
        btn('Centrar en la diapositiva', () => { const d = A().deck.size; setBox({ x: (d.w - b.w) / 2, y: (d.h - b.h) / 2 }); }, 'objC'),
        el.type === 'image' ? btn('Restablecer tamaño', () => C().resetPicture(), 'reset') : null));
    return box;
  }

  // ================================================================ cuadro de texto
  function textEditor(el) {
    const tx = el.tx || {};
    const ins = tx.ins || [7.2, 3.6, 7.2, 3.6];
    const u = PR.unitLabel();
    const setIns = (i, v) => applySel('Márgenes del texto', (x) => { if (!x.tx) return; const n = (x.tx.ins || [7.2, 3.6, 7.2, 3.6]).slice(); n[i] = PR.round(Math.max(0, fromU(v)), 2); x.tx.ins = n; }, 'ins' + i);
    const box = h('div.pp-text');
    const fitR = ui.radios('ppt' + ++radioN, [['none', 'No autoajustar'], ['shrink', 'Reducir el texto al desbordarse'], ['resize', 'Ajustar el tamaño de la forma al texto']], tx.fit || 'none', (v) => C().textFit(v));
    fitR.classList.add('pp-radios');
    box.append(
      row('Alineación vertical', selectBox([['t', 'Arriba'], ['m', 'En el medio'], ['b', 'Abajo']], tx.va || 't', (v) => C().valign(v))),
      row('Dirección del texto', selectBox([['', 'Horizontal'], ['vert', 'Girar todo el texto 90°'], ['vert270', 'Girar todo el texto 270°'], ['stack', 'Apilado']], tx.vert || '', (v) => C().textDir(v || null))),
      h('div.pp-sub', 'Autoajustar'), fitR,
      h('div.pp-sub', 'Márgenes'),
      row('Izquierdo', numField(toU(ins[0]), { unit: u, min: 0, max: 50, step: 0.05, set: (v) => setIns(0, v) })),
      row('Derecho', numField(toU(ins[2]), { unit: u, min: 0, max: 50, step: 0.05, set: (v) => setIns(2, v) })),
      row('Superior', numField(toU(ins[1]), { unit: u, min: 0, max: 50, step: 0.05, set: (v) => setIns(1, v) })),
      row('Inferior', numField(toU(ins[3]), { unit: u, min: 0, max: 50, step: 0.05, set: (v) => setIns(3, v) })),
      h('div.pp-row', ui.check('Ajustar el texto en la forma', tx.wrap !== false, (on) => applySel('Ajustar el texto', (x) => { if (!x.tx) return; if (on) delete x.tx.wrap; else x.tx.wrap = false; }))),
      row('Columnas', numField(tx.cols || 1, { min: 1, max: 16, digits: 0, set: (v) => C().columns(Math.round(v)) })));
    return box;
  }

  // ================================================================ imagen
  function setIA(patch, mk) {
    applySel('Ajustar imagen', (el) => {
      if (el.type !== 'image') return;
      const ia = Object.assign({}, el.ia || {});
      if (['gray', 'sepia', 'wash', 'bw', 'invert', 'tint'].some((k) => k in patch)) for (const k of ['gray', 'sepia', 'wash', 'bw', 'invert', 'tint']) delete ia[k];
      for (const k of Object.keys(patch)) { const v = patch[k]; if (v == null || v === 0 || v === false || (k === 'sat' && v === 100)) delete ia[k]; else ia[k] = v; }
      if (Object.keys(ia).length) el.ia = ia; else delete el.ia;
    }, mk);
  }
  function pictureEditor(el) {
    const ia = el.ia || {};
    const recolor = ['gray', 'sepia', 'wash', 'bw', 'invert'].find((k) => ia[k]) || (ia.tint ? 'tint' : '');
    const box = h('div.pp-pic');
    box.append(
      h('div.pp-sub', 'Correcciones'),
      row('Brillo', slider(ia.br || 0, { min: -100, max: 100, unit: '%', set: (v) => setIA({ br: v }, 'br') })),
      row('Contraste', slider(ia.ct || 0, { min: -100, max: 100, unit: '%', set: (v) => setIA({ ct: v }, 'ct') })),
      row('Desenfoque', slider(ia.blur || 0, { min: 0, max: 20, step: 0.5, digits: 1, unit: 'pt', set: (v) => setIA({ blur: v }, 'blur') })),
      h('div.pp-sub', 'Color'),
      row('Saturación', slider(ia.sat == null ? 100 : ia.sat, { min: 0, max: 400, unit: '%', set: (v) => setIA({ sat: v }, 'sat') })),
      row('Temperatura', slider(ia.temp || 0, { min: -100, max: 100, set: (v) => setIA({ temp: v }, 'temp') })),
      row('Volver a colorear', selectBox([['', 'Sin cambios'], ['gray', 'Escala de grises'], ['sepia', 'Sepia'], ['wash', 'Decolorar'], ['bw', 'Blanco y negro'], ['invert', 'Negativo'], ['tint', 'Teñir con un color']], recolor, (v) => setIA(v === 'tint' ? { tint: ia.tint || 'acc1' } : v ? { [v]: true } : { gray: null, sepia: null, wash: null, bw: null, invert: null, tint: null }))),
      recolor === 'tint' ? row('Color del tinte', colorBtn(ia.tint || 'acc1', (c) => setIA({ tint: c || 'acc1' }))) : null,
      h('div.pp-sub', 'Transparencia'),
      row('Transparencia', slider(alphaPct(el.alpha), { min: 0, max: 100, unit: '%', set: (v) => applySel('Transparencia de la imagen', (x) => { if (x.type !== 'image') return; const a = pctAlpha(v); if (a == null) delete x.alpha; else x.alpha = a; }, 'alpha') })),
      h('div.pp-sub', 'Recortar'),
      h('div.pp-btns', btn('Recortar', () => C().crop(), 'crop'), btn('Rellenar', () => C().cropFit('fill')), btn('Ajustar', () => C().cropFit('fit'))),
      h('div.pp-btns', btn('Cambiar imagen…', () => C().changePicture(), 'image'), btn('Quitar el fondo', () => C().removeBg(), 'wand'), btn('Restablecer', () => C().resetPicture(), 'reset')));
    return box;
  }

  // ================================================================ texto alternativo
  function altEditor(el) {
    const ta = h('textarea.inp.pp-alt', { rows: 4, placeholder: 'Describe el objeto y su contexto para quien usa un lector de pantalla (una o dos frases).', disabled: !!el.decor });
    ta.value = el.alt || '';
    ta.addEventListener('change', () => applySel('Texto alternativo', (x) => { const v = ta.value.trim(); if (v) x.alt = v; else delete x.alt; }));
    return h('div.pp-altbox', ta,
      h('div.pp-row', ui.check('Marcar como decorativo', !!el.decor, (on) => applySel('Marcar como decorativo', (x) => { if (on) x.decor = true; else delete x.decor; }))),
      note('Los objetos decorativos (bordes, adornos…) no aportan información y los lectores de pantalla los omiten.'),
      h('div.pp-btns', btn('Generar descripción con IA', () => C().aiAltText(), 'sparkle')));
  }

  // ================================================================ panel Formato
  const PANES = {};
  PANES.format = {
    title() {
      const a = A(), one = a.one();
      if (!a.sel.length) return 'Formato';
      if (one && one.type === 'image') return 'Formato de imagen';
      if (one && (one.type === 'video' || one.type === 'audio')) return 'Formato de vídeo';
      if (one && one.type === 'chart') return 'Formato del área del gráfico';
      if (one && one.type === 'table') return 'Formato de tabla';
      return 'Formato de forma';
    },
    build(body, opts) {
      const a = A(), els = a.selEls();
      if (!els.length) {
        body.append(note('Selecciona un objeto de la diapositiva para cambiar su relleno, línea, efectos, tamaño y texto.'), h('div.pp-btns', btn('Formato del fondo…', () => P.open('bg'), 'background')));
        return;
      }
      if (opts.section) { P.secOpen[opts.section] = true; }
      const el = els[0];
      const all = els.flatMap(leaves);
      const fillEl = all.find((x) => FILLABLE.has(x.type) && !isPicPh(x));
      const lineEl = all.find((x) => LINEABLE.has(x.type));
      const fxEl = all.find((x) => FXABLE.has(x.type));
      const inkEl = all.find((x) => x.type === 'ink');
      const textEl = els.find((x) => x.type === 'shape' && x.tx && !isPicPh(x));
      if (fillEl) {
        const iconOnly = all.filter((x) => FILLABLE.has(x.type)).every((x) => x.type === 'icon');
        body.append(section('fill', 'Relleno', fillEditor(fillEl.fill, (f, mk) => applyLeaves('Relleno', (x) => { if (!FILLABLE.has(x.type) || isPicPh(x)) return; if (x.type === 'icon' && f.t !== 'solid' && f.t !== 'none') return; x.fill = PR.clone(f); }, mk), { kinds: iconOnly ? ['none', 'solid'] : null })));
      }
      if (lineEl) body.append(section('line', lineEl.type === 'line' ? 'Línea' : 'Línea (contorno)', lineEditor(lineEl, lineEl.type === 'line')));
      if (inkEl) {
        const st = (inkEl.strokes || [])[0] || {};
        body.append(section('ink', 'Lápiz', h('div',
          row('Color', colorBtn(st.c || 'tx1', (c) => C().shapeLine(c || 'tx1'))),
          row('Grosor', numField(st.w || 2, { unit: 'pt', min: 0.25, max: 60, step: 0.5, set: (v) => C().lineWeight(v) })),
          h('div.pp-btns', btn('Convertir en forma', () => C().inkToShape(), 'shapes')))));
      }
      if (fxEl) body.append(section('effects', 'Efectos', effectsEditor(fxEl)));
      body.append(section('size', 'Tamaño y posición', sizeEditor(el)));
      if (textEl) body.append(section('text', 'Cuadro de texto', textEditor(textEl)));
      if (els.length === 1 && el.type === 'image') body.append(section('pic', 'Imagen', pictureEditor(el)));
      if (els.length === 1 && !(el.ph && (el.ph.t === 'title' || el.ph.t === 'ctrTitle'))) body.append(section('alt', 'Texto alternativo', altEditor(el)));
      if (opts.section) {
        const d = body.querySelector('[data-sec="' + opts.section + '"]');
        if (d) setTimeout(() => d.scrollIntoView({ block: 'start' }), 0);
        delete opts.section;
      }
    },
  };

  // ================================================================ panel Formato del fondo
  PANES.bg = {
    build(body) {
      const a = A(), d = a.deck.data, master = a.view === 'master';
      const s = master ? null : a.deck.slide(a.cur);
      const L = s ? TH.layout(s.layout) : null;
      const cur = s ? s.bg || TH.bgFor(d.theme, L.kind) : d.theme.bg;
      if (master) body.append(note('Estás en la vista Patrón: el fondo que elijas se aplica al tema (a todas las diapositivas que no tengan un fondo propio).'));
      body.append(h('div.pp-sub', 'Relleno'), fillEditor(cur, (f) => C().setBackground(f), { kinds: ['solid', 'grad', 'img', 'pat'], bg: true }));
      if (!master) {
        body.append(h('div.pp-row', ui.check('Ocultar gráficos de fondo', !!s.hideMaster, (on) => C().hideBgGraphics(on))));
        body.append(h('div.pp-btns',
          btn('Aplicar a todo', () => { C().setBackground(s.bg || cur, true); ui.toast('Fondo aplicado a todas las diapositivas.'); }, 'slides'),
          btn('Restablecer fondo', () => C().setBackground(null), 'reset')));
        body.append(note('Selecciona varias miniaturas para cambiar el fondo de todas a la vez.'));
      }
    },
  };

  // ================================================================ panel Selección
  const TYPE_ICONS = { shape: 'shapes', line: 'lineStyle', image: 'image', table: 'table', chart: 'chart', group: 'group', icon: 'icons', video: 'video', audio: 'audio', ink: 'ink', zoom: 'zoomSlide' };
  PANES.sel = {
    tools() {
      return h('div.side-tools',
        btn('Mostrar todo', () => setHidden(null, false)), btn('Ocultar todo', () => setHidden(null, true)),
        h('span.grow'),
        iconBtn('up', 'Traer adelante', () => C().zorder('forward')), iconBtn('down', 'Enviar atrás', () => C().zorder('backward')));
    },
    build(body) {
      const a = A(), s = slide();
      if (!s.els.length) { body.append(note('No hay objetos en esta diapositiva.')); return; }
      const list = h('div.sel-list', { role: 'tree', 'aria-label': 'Objetos de la diapositiva' });
      const add = (els, depth, parent) => {
        for (let i = els.length - 1; i >= 0; i--) {
          const el = els[i];
          list.appendChild(selRow(el, depth, parent));
          if (el.type === 'group' && P.expanded.has(el.id)) add(el.els, depth + 1, el);
        }
      };
      add(s.els, 0, null);
      body.append(list, note('Arrastra para cambiar el orden (lo de arriba queda delante). Haz doble clic en un nombre para cambiarlo. El orden también es el de lectura de los lectores de pantalla, de abajo arriba.'));
    },
  };
  function setHidden(id, on) {
    A().tx(on ? 'Ocultar' : 'Mostrar', () => {
      const s = slide();
      const targets = id ? [O.el(s, id)] : O.allEls(s.els);
      for (const el of targets) if (el) { if (on) el.hidden = true; else delete el.hidden; }
    });
    if (on && id) A().select(A().sel.filter((x) => x !== id));
  }
  let dragId = null;
  function selRow(el, depth, parent) {
    const a = A();
    const name = el.name || O.typeName(el);
    const icon = el.ph ? 'textbox' : el.txb ? 'textbox' : TYPE_ICONS[el.type] || 'shapes';
    const label = h('span.sel-name', name);
    const r = h('div.sel-row' + (a.sel.includes(el.id) ? '.on' : '') + (el.hidden ? '.off' : ''), { role: 'treeitem', draggable: true, tabindex: '0', style: { paddingLeft: 6 + depth * 16 + 'px' } },
      el.type === 'group' ? h('button.sel-twisty', { type: 'button', 'aria-label': P.expanded.has(el.id) ? 'Contraer' : 'Expandir', onclick: (e) => { e.stopPropagation(); if (P.expanded.has(el.id)) P.expanded.delete(el.id); else P.expanded.add(el.id); P.build(); } }, ui.icon(P.expanded.has(el.id) ? 'down' : 'right', 12)) : h('span.sel-twisty'),
      ui.icon(icon, 14), label,
      iconBtn(el.hidden ? 'hide' : 'eye', el.hidden ? 'Mostrar' : 'Ocultar', (e) => { e.stopPropagation(); setHidden(el.id, !el.hidden); }));
    r.addEventListener('click', (e) => {
      if (el.hidden) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        const ids = a.sel.includes(el.id) ? a.sel.filter((x) => x !== el.id) : a.sel.concat([el.id]);
        a.select(ids, { scope: parent ? parent.id : null });
      } else a.select([el.id], { scope: parent ? parent.id : null });
    });
    r.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { r.click(); e.preventDefault(); } else if (e.key === 'F2') { rename(); e.preventDefault(); } });
    const rename = () => {
      const inp = h('input.inp.sel-edit', { type: 'text', value: name });
      label.replaceWith(inp);
      inp.focus(); inp.select();
      let done = false;
      const fin = (ok) => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== name) A().tx('Cambiar nombre', () => { const x = O.el(slide(), el.id); if (x) x.name = v; }); else P.build(); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { fin(true); e.preventDefault(); } else if (e.key === 'Escape') { fin(false); e.preventDefault(); e.stopPropagation(); } e.stopPropagation(); });
      inp.addEventListener('blur', () => fin(true));
      inp.addEventListener('click', (e) => e.stopPropagation());
    };
    label.addEventListener('dblclick', (e) => { e.stopPropagation(); rename(); });
    // arrastrar para cambiar el orden (dentro de la misma lista)
    r.addEventListener('dragstart', (e) => { dragId = el.id; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', el.id); } catch (x) { /* */ } r.classList.add('drag'); });
    r.addEventListener('dragend', () => { dragId = null; r.classList.remove('drag'); });
    r.addEventListener('dragover', (e) => {
      if (!dragId || dragId === el.id) return;
      e.preventDefault();
      const rc = r.getBoundingClientRect(), above = e.clientY < rc.top + rc.height / 2;
      r.classList.toggle('drop-above', above); r.classList.toggle('drop-below', !above);
    });
    r.addEventListener('dragleave', () => r.classList.remove('drop-above', 'drop-below'));
    r.addEventListener('drop', (e) => {
      e.preventDefault();
      const above = r.classList.contains('drop-above');
      r.classList.remove('drop-above', 'drop-below');
      const src = dragId;
      if (!src || src === el.id) return;
      A().tx('Cambiar el orden', () => {
        const s = slide();
        const fs = O.find(s.els, src), ft = O.find(s.els, el.id);
        if (!fs || !ft || fs.list !== ft.list) return;
        const list = fs.list;
        const [m] = list.splice(list.indexOf(fs.el), 1);
        const ti = list.indexOf(ft.el);
        // en la lista, arriba = delante = después en el orden de dibujo
        list.splice(above ? ti + 1 : ti, 0, m);
      });
    });
    return r;
  }

  // ================================================================ panel Animación
  const KIND_CLS = { in: 'k-in', em: 'k-em', out: 'k-out', path: 'k-path' };
  const START_NAMES = { click: 'Al hacer clic', with: 'Con la anterior', after: 'Después de la anterior' };
  PANES.anim = {
    tools() {
      const sel = curAnim();
      return h('div.side-tools',
        btn(sel ? 'Reproducir desde' : 'Reproducir todo', () => PR.show.previewAnim(false, sel ? sel.id : null), 'play'),
        h('span.grow'),
        iconBtn('up', 'Subir', () => C().animMove(-1)), iconBtn('down', 'Bajar', () => C().animMove(1)), iconBtn('trash', 'Quitar', () => C().animRemove()));
    },
    build(body) {
      const a = A(), s = slide();
      const list = s.anims || [];
      if (!list.length) {
        body.append(note('Esta diapositiva no tiene animaciones. Selecciona un objeto y elige un efecto en la pestaña Animaciones.'), h('div.pp-btns', btn('Ir a la pestaña Animaciones', () => PR.ribbon.show('Animaciones'), 'animation')));
        return;
      }
      const sel = curAnim();
      // número de paso de cada animación (el primero, 0, si empieza solo)
      let step = 0, first = true;
      const nums = new Map();
      for (const m of list.filter((x) => !x.trig)) {
        if (m.start === 'click') step++;
        else if (first) step = 0;
        nums.set(m.id, first || m.start === 'click' ? String(step) : '');
        first = false;
      }
      const box = h('div.an-list', { role: 'listbox', 'aria-label': 'Animaciones de la diapositiva' });
      const rowOf = (m) => {
        const el = O.el(s, m.el);
        const r = h('div.an-row' + (sel && sel.id === m.id ? '.on' : ''), { role: 'option', tabindex: '0', title: PR.anim.KIND_NAMES[m.kind] + ': ' + PR.anim.name(m) + ' · ' + START_NAMES[m.start || 'click'] },
          h('span.an-num', nums.get(m.id) || ''),
          h('span.an-start', ui.icon(m.start === 'after' ? 'clock' : m.start === 'with' ? 'minus' : 'pointer', 13)),
          h('span.an-kind.' + (KIND_CLS[m.kind] || 'k-in')),
          h('span.an-name', h('b', PR.anim.name(m)), h('span.muted', ' · ' + (el ? el.name || O.typeName(el) : '(objeto eliminado)'))),
          h('span.an-dur.muted', fmt(m.dur == null ? 0.5 : m.dur, 2) + ' s'),
          iconBtn('more', 'Opciones', (e) => { e.stopPropagation(); pick(); animMenu(m, e.currentTarget); }));
        const pick = () => { a.animSel = m.id; if (el) a.select([m.el]); else P.build(); };
        r.addEventListener('click', pick);
        r.addEventListener('dblclick', () => { pick(); PR.show.previewAnim(false, m.id); });
        r.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { pick(); e.preventDefault(); } else if (e.key === 'Delete') { C().animRemove(m.id); e.preventDefault(); } });
        r.addEventListener('contextmenu', (e) => { e.preventDefault(); pick(); animMenu(m, { x: e.clientX, y: e.clientY }); });
        return r;
      };
      for (const m of list.filter((x) => !x.trig)) box.appendChild(rowOf(m));
      // animaciones con desencadenador
      const trig = new Map();
      for (const m of list.filter((x) => x.trig)) { if (!trig.has(m.trig)) trig.set(m.trig, []); trig.get(m.trig).push(m); }
      for (const [tid, ms] of trig) {
        const te = O.el(s, tid);
        box.appendChild(h('div.an-trig', ui.icon('trigger', 13), ' Desencadenador: ' + (te ? te.name || O.typeName(te) : '(eliminado)')));
        ms.forEach((m) => box.appendChild(rowOf(m)));
      }
      body.append(box);
      if (sel) body.append(animDetails(sel, s));
      // escala de tiempo de la animación elegida
      body.append(note('Consejo: haz doble clic en una animación para verla; arrastra los objetos del lienzo con normalidad, la animación los sigue.'));
    },
  };
  function curAnim() {
    const ids = C().curAnims ? C().curAnims() : [];
    const s = slide();
    return ids.length ? (s.anims || []).find((m) => m.id === ids[0]) || null : null;
  }
  function animMenu(m, at) {
    const def = PR.anim.def(m.kind, m.fx);
    const items = [
      { label: 'Iniciar al hacer clic', checked: (m.start || 'click') === 'click', action: () => C().animStart('click') },
      { label: 'Iniciar con la anterior', checked: m.start === 'with', action: () => C().animStart('with') },
      { label: 'Iniciar después de la anterior', checked: m.start === 'after', action: () => C().animStart('after') },
      '-',
    ];
    if (def && def.dirs) items.push({ label: 'Opciones de efectos', sub: () => def.dirs.map((d) => ({ label: PR.anim.dirName(d, m.kind === 'out'), checked: m.dir === d, action: () => C().animDir(d) })) });
    items.push({ label: 'Reproducir desde aquí', icon: 'play', action: () => PR.show.previewAnim(false, m.id) }, '-', { label: 'Quitar', icon: 'trash', action: () => C().animRemove(m.id) });
    ui.menu(items, at);
  }
  function animDetails(m, s) {
    const el = O.el(s, m.el);
    const def = PR.anim.def(m.kind, m.fx);
    const kindList = PR.anim.list(m.kind);
    const box = h('div.an-detail');
    const setFx = (fx) => {
      A().tx('Animación', () => {
        const x = slide().anims.find((y) => y.id === m.id);
        if (!x) return;
        const d2 = PR.anim.def(x.kind, fx);
        x.fx = fx; x.dur = PR.anim.defaultDur(x.kind, fx);
        if (d2 && d2.dirs) x.dir = d2.dirs.includes(x.dir) ? x.dir : d2.dirs[0]; else delete x.dir;
        delete x.amt; if (fx !== 'custom') delete x.pts;
      });
      if (fx === 'custom') C().drawAnimPath(m.id);
      else setTimeout(() => PR.show.previewAnim(true), 60);
    };
    box.append(h('div.pp-sub', PR.anim.KIND_NAMES[m.kind] + ': ' + (el ? el.name || O.typeName(el) : '')),
      row('Efecto', selectBox(kindList.filter((x) => x.id !== 'none').map((x) => [x.id, x.n]), m.fx, setFx)));
    if (def && def.dirs) box.append(row('Dirección', selectBox(def.dirs.map((d) => [d, PR.anim.dirName(d, m.kind === 'out')]), m.dir || def.dirs[0], (v) => C().animDir(v))));
    box.append(
      row('Inicio', selectBox(Object.keys(START_NAMES).map((k) => [k, START_NAMES[k]]), m.start || 'click', (v) => C().animStart(v))),
      row('Duración', numField(m.dur == null ? 0.5 : m.dur, { unit: 's', min: 0, max: 59, step: 0.25, set: (v) => C().animDur(v) })),
      row('Retraso', numField(m.delay || 0, { unit: 's', min: 0, max: 59, step: 0.25, set: (v) => C().animDelay(v) })),
      row('Repetir', selectBox([['1', 'Ninguna'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['10', '10'], ['loop', 'Hasta el siguiente clic']], m.rep ? String(m.rep) : '1', (v) => C().animRepeat(v === 'loop' ? 'loop' : +v))));
    if ((m.kind === 'in' || m.kind === 'out') && el && el.tx && el.tx.paras.length > 1) box.append(h('div.pp-row', ui.check('Animar el texto por párrafos', !!m.byPara, (on) => C().animByPara(on))));
    if (m.kind === 'em' && ['spin', 'growShrink', 'transparency'].includes(m.fx)) box.append(h('div.pp-btns', btn('Cantidad…', () => C().animAmount())));
    if (m.kind === 'path') box.append(h('div.pp-btns', btn('Invertir la trayectoria', () => C().animRev(), 'flipH'), btn('Dibujar trayectoria', () => C().drawAnimPath(m.id), 'pen')));
    const others = O.allEls(s.els).filter((x) => x.id !== m.el && !x.hidden);
    box.append(row('Desencadenador', selectBox([['', 'Secuencia de clics']].concat(others.map((x) => [x.id, 'Al hacer clic en ' + (x.name || O.typeName(x))])), m.trig || '', (v) => C().animTrigger(v || null))));
    return box;
  }

  // ================================================================ panel Comentarios
  const authorColor = (name) => 'hsl(' + (String(name || '?').split('').reduce((k, ch) => (k * 31 + ch.charCodeAt(0)) % 100003, 7) % 360) + ' 62% 46%)';
  async function me() {
    const a = A();
    if (a.prefs.author) return a.prefs.author;
    const v = await ui.prompt('Tu nombre (aparece en tus comentarios)', '', { title: 'Comentarios', placeholder: 'Por ejemplo: Ana García' });
    const n = (v || '').trim() || 'Autor';
    a.pref('author', n);
    return n;
  }
  PANES.comments = {
    tools() {
      return h('div.side-tools',
        btn('Nuevo', () => { P.opts = Object.assign({}, P.opts, { add: true }); P.build(); }, 'plus'),
        iconBtn('left', 'Comentario anterior', () => C().commentNav(-1)), iconBtn('right', 'Comentario siguiente', () => C().commentNav(1)),
        h('span.grow'),
        ui.check('Todas', !!P.cmAll, (on) => { P.cmAll = on; P.build(); }));
    },
    build(body, opts) {
      const a = A(), d = a.deck.data;
      if (a.view === 'master') { body.append(note('Los comentarios se escriben en las diapositivas, no en el patrón.')); return; }
      const cur = d.slides[a.cur];
      if (opts.add) body.append(newCommentCard());
      const slides = P.cmAll ? d.slides : [cur];
      let any = false;
      for (const s of slides) {
        const list = (s.comments || []).filter((c) => P.cmDone || !c.done || c.id === opts.focus);
        if (!list.length) continue;
        any = true;
        if (P.cmAll) body.append(h('div.pp-sub.cm-slide', 'Diapositiva ' + (d.slides.indexOf(s) + 1) + (O.title(s) ? ': ' + O.title(s) : '')));
        for (const c of list) body.append(commentCard(s, c, opts));
      }
      const hiddenDone = slides.reduce((k, s) => k + (s.comments || []).filter((c) => c.done).length, 0);
      if (!any && !opts.add) body.append(h('div.cm-empty', note(P.cmAll ? 'No hay comentarios en la presentación.' : 'No hay comentarios en esta diapositiva.'), h('div.pp-btns', btn('Nuevo comentario', () => { P.opts = { add: true }; P.build(); }, 'comment'))));
      if (hiddenDone || P.cmDone) body.append(h('div.pp-row', ui.check('Mostrar los comentarios resueltos (' + hiddenDone + ')', !!P.cmDone, (on) => { P.cmDone = on; P.build(); })));
      if (opts.focus) { const f = body.querySelector('[data-cm="' + opts.focus + '"]'); if (f) setTimeout(() => f.scrollIntoView({ block: 'nearest' }), 0); }
    },
  };
  function newCommentCard() {
    const ta = h('textarea.inp.cm-input', { rows: 3, placeholder: A().one() ? 'Comenta el objeto seleccionado… (Ctrl+Intro para publicar)' : 'Escribe un comentario… (Ctrl+Intro para publicar)', autofocus: true });
    const post = async () => {
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      const author = await me();
      const a = A(), d = a.deck.data, sl = d.slides[a.cur], el = a.one();
      let x = 12, y = 12;
      if (el) { const b = O.absBox(a.slide(), el.id); if (b) { x = Math.min(d.size.w - 26, b.x + b.w - 6); y = Math.max(0, b.y - 10); } }
      else { const n = (sl.comments || []).length; x = 12 + (n % 10) * 28; }
      const c = { id: PR.uid('c'), author, t: new Date().toISOString(), text, replies: [], done: false, x: PR.round(x, 1), y: PR.round(y, 1) };
      if (el) c.el = el.id;
      P.opts = { focus: c.id };
      a.tx('Nuevo comentario', () => { const s2 = a.deck.slide(a.cur); s2.comments = (s2.comments || []).concat([c]); });
      P.build();
    };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { post(); e.preventDefault(); } else if (e.key === 'Escape') { P.opts = {}; P.build(); e.preventDefault(); e.stopPropagation(); } });
    setTimeout(() => ta.focus(), 0);
    return h('div.cm-card.cm-new', ta, h('div.cm-actions', h('button.btn', { type: 'button', onclick: () => { P.opts = {}; P.build(); } }, 'Cancelar'), h('button.btn.primary', { type: 'button', onclick: post }, 'Publicar')));
  }
  function cmTx(sid, label, fn) { A().tx(label, () => { const s = A().deck.slideById(sid); if (!s) return; fn(s); }); }
  function commentCard(s, c, opts) {
    const a = A(), d = a.deck.data;
    const target = c.el ? O.el(s, c.el) : null;
    const card = h('div.cm-card' + (c.done ? '.done' : '') + (opts.focus === c.id ? '.on' : ''), { 'data-cm': c.id, tabindex: '0' });
    const who = (name, t) => h('div.cm-who', h('span.cm-dot', { style: { background: authorColor(name) } }), h('b', name || 'Autor'), h('span.muted', t ? PR.agoText(t) : ''));
    card.append(who(c.author, c.t));
    if (target) card.append(h('div.cm-quote', 'Sobre: ' + (target.name || O.typeName(target))));
    const textEl = h('div.cm-text', c.text || '');
    card.append(textEl);
    for (const r of c.replies || []) card.append(h('div.cm-reply', who(r.author, r.t), h('div.cm-text', r.text || '')));
    // responder
    const rep = h('textarea.inp.cm-input', { rows: 1, placeholder: 'Responder… (Ctrl+Intro)' });
    const sendReply = async () => {
      const text = rep.value.trim();
      if (!text) return;
      const author = await me();
      P.opts = { focus: c.id };
      cmTx(s.id, 'Responder comentario', (sl) => { const x = (sl.comments || []).find((y) => y.id === c.id); if (x) x.replies = (x.replies || []).concat([{ id: PR.uid('r'), author, t: new Date().toISOString(), text }]); });
      P.build();
    };
    rep.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { sendReply(); e.preventDefault(); } e.stopPropagation(); });
    rep.addEventListener('input', () => { rep.rows = rep.value ? 3 : 1; });
    if (!c.done) card.append(rep);
    const edit = () => {
      const ta = h('textarea.inp.cm-input', { rows: 3 });
      ta.value = c.text || '';
      textEl.replaceWith(ta);
      ta.focus();
      const save = () => { const v = ta.value.trim(); if (v && v !== c.text) cmTx(s.id, 'Editar comentario', (sl) => { const x = (sl.comments || []).find((y) => y.id === c.id); if (x) x.text = v; }); else P.build(); };
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { save(); e.preventDefault(); } else if (e.key === 'Escape') { P.build(); e.preventDefault(); e.stopPropagation(); } e.stopPropagation(); });
      ta.addEventListener('blur', save);
    };
    card.append(h('div.cm-actions',
      rep && !c.done ? h('button.btn.small', { type: 'button', onclick: (e) => { e.stopPropagation(); sendReply(); } }, 'Responder') : null,
      h('button.btn.small', { type: 'button', onclick: (e) => { e.stopPropagation(); edit(); } }, 'Editar'),
      h('button.btn.small', { type: 'button', onclick: (e) => { e.stopPropagation(); P.opts = { focus: c.id }; cmTx(s.id, c.done ? 'Volver a abrir el comentario' : 'Resolver comentario', (sl) => { const x = (sl.comments || []).find((y) => y.id === c.id); if (x) x.done = !x.done; }); } }, c.done ? 'Volver a abrir' : 'Resolver'),
      h('button.btn.small.danger', { type: 'button', onclick: (e) => { e.stopPropagation(); cmTx(s.id, 'Eliminar comentario', (sl) => { sl.comments = (sl.comments || []).filter((y) => y.id !== c.id); }); } }, 'Eliminar')));
    card.addEventListener('click', (e) => {
      if (e.target.closest('textarea,button')) return;
      const i = d.slides.indexOf(s);
      P.opts = { focus: c.id };
      if (i !== a.cur) a.setSlide(i, { sel: target ? [target.id] : [] });
      else if (target) a.select([target.id]);
      else P.build();
    });
    return card;
  }

  // ================================================================ panel Accesibilidad
  const VAGUE = /^(aqu[ií]|haz clic aqu[ií]|clic aqu[ií]|pulsa aqu[ií]|click here|here|m[aá]s|leer m[aá]s|m[aá]s informaci[oó]n|enlace|v[ií]nculo|link)$/i;
  const LEVELS = { error: 'Error', warn: 'Advertencia', tip: 'Sugerencia' };
  // problemas de accesibilidad de la presentación: [{level, kind, msg, sid, el}]
  function a11yIssues(d) {
    const out = [];
    if (!d || !d.slides) return out;
    const titles = new Map();
    d.slides.forEach((s, i) => {
      const th = PR.render.themeFor(d, s);
      const L = TH.layout(s.layout);
      const bgFill = s.bg || TH.bgFor(th, L.kind);
      const bgHex = bgFill && bgFill.t === 'img' ? null : TH.fillMainColor(bgFill, th);
      const decos = s.hideMaster ? [] : TH.decoFor(th, L.kind, L.deco).filter((dc) => dc.shape !== 'frame' && dc.fill && dc.fill.t !== 'none');
      const backAt = (el) => {
        let back = bgHex;
        const cx = (el.x + el.w / 2) / d.size.w, cy = (el.y + el.h / 2) / d.size.h;
        for (const dc of decos) {
          if (cx < dc.x || cx > dc.x + dc.w || cy < dc.y || cy > dc.y + dc.h) continue;
          const c = TH.fillMainColor(dc.fill, th), al = dc.fill.a != null ? dc.fill.a : 1;
          back = back && al < 1 ? PR.mixColor(back, c, al) : c;
        }
        return back;
      };
      // título
      const tEl = O.titleEl(s);
      const title = O.title(s);
      if (!title) out.push({ level: 'error', kind: 'title', msg: 'Falta el título de la diapositiva', sid: s.id, el: tEl ? tEl.id : null });
      else {
        const k = title.toLowerCase();
        if (titles.has(k)) out.push({ level: 'warn', kind: 'dupTitle', msg: 'Título repetido: «' + title + '» (también en la diapositiva ' + (titles.get(k) + 1) + ')', sid: s.id, el: tEl ? tEl.id : null });
        else titles.set(k, i);
      }
      // orden de lectura: el título debería leerse primero
      if (tEl && s.els.indexOf(tEl) > 0 && s.els.slice(0, s.els.indexOf(tEl)).some((e) => e.tx && !T.isEmpty(e.tx.paras))) out.push({ level: 'tip', kind: 'order', msg: 'Comprueba el orden de lectura: el título no es lo primero que se lee', sid: s.id, el: tEl.id });
      let words = 0;
      const walk = (els, inSmart, top) => {
        for (const el of els) {
          if (el.hidden) continue;
          const name = el.name || O.typeName(el);
          const needsAlt = !inSmart && (el.type === 'image' || el.type === 'chart' || el.type === 'icon' || el.type === 'video' || el.type === 'ink' || (el.type === 'group' && el.smart));
          if (needsAlt && !(el.alt && el.alt.trim()) && !el.decor) out.push({ level: 'error', kind: 'alt', msg: 'Falta texto alternativo: ' + name, sid: s.id, el: el.id });
          if (el.type === 'table' && el.tbl && el.tbl.st && !el.tbl.st.hdr) out.push({ level: 'warn', kind: 'header', msg: 'La tabla no tiene fila de encabezado: ' + name, sid: s.id, el: el.id });
          if (el.type === 'table' && el.tbl && el.tbl.rows.some((r) => r.cells.some((c) => c.merged || c.span))) out.push({ level: 'tip', kind: 'merged', msg: 'Tabla con celdas combinadas (difícil de recorrer con un lector de pantalla): ' + name, sid: s.id, el: el.id });
          // contraste del texto de las celdas con su relleno (o con lo que hay detrás de la tabla)
          if (el.type === 'table' && el.tbl) {
            const tb = el.tbl, nr = tb.rows.length, nc = tb.cols.length, under = top ? backAt(el) : bgHex;
            let worst = 21, big = true;
            tb.rows.forEach((row, r) => row.cells.forEach((cell, c) => {
              if (cell.merged || !cell.tx) return;
              const cs = TH.tableCell(tb.st, r, c, nr, nc, th);
              const fill = cell.fill !== undefined ? cell.fill : cs.fill ? { t: 'solid', c: cs.fill, a: cs.fa } : null;
              let bk = under;
              if (fill && fill.t !== 'none' && fill.t !== 'img') { const fc = TH.fillMainColor(fill, th); bk = bk && fill.a != null && fill.a < 1 ? PR.mixColor(bk, fc, fill.a) : fc; }
              if (!bk) return;
              for (const p of cell.tx.paras) for (const ru of p.runs || []) {
                if (!ru.t || !ru.t.trim()) continue;
                const fg = TH.color(ru.c || cs.c, th);
                if (!fg) continue;
                const ratio = PR.contrast(fg, ru.hl ? TH.color(ru.hl, th) || bk : bk), sz = ru.sz || 18, bold = ru.b != null ? ru.b : cs.b;
                if (ratio < worst) { worst = ratio; big = sz >= 18 || (sz >= 14 && bold); }
              }
            }));
            if (worst < (big ? 3 : 4.5)) out.push({ level: 'warn', kind: 'tblContrast', msg: 'Texto difícil de leer en la tabla (contraste ' + PR.fmtNum(worst, 1) + ':1): ' + name + '. Prueba otro estilo de tabla.', sid: s.id, el: el.id });
          }
          if (el.tx && el.tx.paras) {
            const txt = T.plain(el.tx.paras);
            words += PR.countWords(txt);
            // contraste del texto con lo que tiene detrás
            if (txt.trim()) {
              let back = top ? backAt(el) : bgHex;
              if (el.fill && el.fill.t === 'solid' && (el.fill.a == null || el.fill.a > 0.6)) back = TH.color(el.fill.c, th);
              else if (el.fill && el.fill.t !== 'none' && el.fill.t !== 'solid') back = el.fill.t === 'img' ? null : TH.fillMainColor(el.fill, th);
              if (back) {
                let worst = 21, big = true;
                el.tx.paras.forEach((p) => {
                  const base = TH.styleFor(th, el, p.lvl || 0);
                  for (const r of p.runs || []) {
                    if (!r.t || !r.t.trim() || r.gf) continue;
                    const fg = TH.color(r.c || base.c, th);
                    if (!fg) continue;
                    const bk = r.hl ? TH.color(r.hl, th) || back : back;
                    const ratio = PR.contrast(fg, bk);
                    const sz = r.sz || base.sz || 18, bold = r.b != null ? r.b : base.b;
                    const large = sz >= 18 || (sz >= 14 && bold);
                    if (ratio < worst) { worst = ratio; big = large; }
                  }
                });
                if (worst < (big ? 3 : 4.5)) out.push({ level: 'warn', kind: 'contrast', msg: 'Texto difícil de leer (contraste ' + PR.fmtNum(worst, 1) + ':1): ' + name, sid: s.id, el: el.id, back });
              }
            }
            // vínculos con un texto poco descriptivo
            for (const p of el.tx.paras) for (const r of p.runs || []) {
              if (!r.link || !r.t) continue;
              const t = r.t.trim();
              if (VAGUE.test(t) || /^(https?:\/\/|www\.)/i.test(t)) out.push({ level: 'warn', kind: 'link', msg: 'Vínculo poco descriptivo: «' + (t.length > 40 ? t.slice(0, 40) + '…' : t) + '»', sid: s.id, el: el.id });
            }
          }
          if (el.type === 'group') walk(el.els || [], inSmart || !!el.smart, false);
        }
      };
      walk(s.els, false, true);
      if (words > 130) out.push({ level: 'tip', kind: 'words', msg: 'Mucho texto en la diapositiva (' + words + ' palabras): divídela o resume', sid: s.id, el: null });
      for (const m of s.anims || []) if (m.fx === 'blink' && m.rep === 'loop') out.push({ level: 'tip', kind: 'flash', msg: 'Animación de parpadeo continuo (puede molestar a algunas personas)', sid: s.id, el: m.el });
    });
    if (!d.title || /^Presentación sin título$/i.test(d.title)) out.push({ level: 'tip', kind: 'docTitle', msg: 'La presentación no tiene título (se usa en el navegador y en los lectores de pantalla)', sid: null, el: null });
    return out;
  }
  function goIssue(x) {
    const a = A(), d = a.deck.data;
    if (!x.sid) return;
    const i = d.slides.findIndex((s) => s.id === x.sid);
    if (i < 0) return;
    if (a.view !== 'normal') a.setView('normal');
    const s = d.slides[i];
    const sel = x.el && O.el(s, x.el) ? [x.el] : [];
    if (i !== a.cur) a.setSlide(i, { sel }); else a.select(sel);
  }
  function fixesFor(x) {
    const a = A(), d = a.deck.data;
    const s = x.sid ? a.deck.slideById(x.sid) : null;
    const out = [];
    const edTitle = async (cur) => {
      const v = await ui.prompt('Título de la diapositiva', cur || '', { title: 'Título' });
      if (v == null || !v.trim()) return;
      a.tx('Título de la diapositiva', () => O.setTitle(d, a.deck.slideById(x.sid), v.trim()));
    };
    switch (x.kind) {
      case 'alt':
        out.push(['Agregar descripción', () => { goIssue(x); P.open('format', { section: 'alt' }); }]);
        out.push(['Marcar como decorativo', () => a.tx('Marcar como decorativo', () => { const el = O.el(a.deck.slideById(x.sid), x.el); if (el) el.decor = true; })]);
        out.push(['Sugerir con IA', () => { goIssue(x); C().aiAltText(); }]);
        if (s && (O.el(s, x.el) || {}).type !== 'image') out.push(['Describir con sus datos', () => a.tx('Texto alternativo', () => { const sl = a.deck.slideById(x.sid), el = O.el(sl, x.el); if (el) el.alt = O.autoAlt(el, O.title(sl)) || el.alt; })]);
        break;
      case 'title': out.push(['Agregar título', () => { goIssue(x); edTitle(''); }]); break;
      case 'dupTitle': out.push(['Cambiar el título', () => { goIssue(x); edTitle(O.title(s)); }]); break;
      case 'order': out.push(['Leer el título primero', () => a.tx('Orden de lectura', () => { const sl = a.deck.slideById(x.sid); O.zorder(sl, [x.el], 'back'); })]); break;
      case 'contrast': out.push(['Usar un color legible', () => a.tx('Mejorar el contraste', () => {
        const el = O.el(a.deck.slideById(x.sid), x.el);
        if (!el || !el.tx) return;
        const best = PR.contrast('#000000', x.back) >= PR.contrast('#ffffff', x.back) ? '#000000' : '#ffffff';
        for (const p of el.tx.paras) for (const r of p.runs || []) delete r.c;
        el.tx.c = best;
      })]); break;
      case 'header': out.push(['Activar la fila de encabezado', () => a.tx('Fila de encabezado', () => { const el = O.el(a.deck.slideById(x.sid), x.el); if (el && el.tbl) el.tbl.st = Object.assign({}, el.tbl.st || {}, { hdr: true }); })]); break;
      case 'link': out.push(['Editar el vínculo', () => { goIssue(x); }]); break;
      case 'docTitle': out.push(['Propiedades…', () => C().properties()]); break;
      default: break;
    }
    return out;
  }
  PANES.a11y = {
    build(body) {
      const issues = a11yIssues(A().deck.data);
      const n = { error: 0, warn: 0, tip: 0 };
      issues.forEach((x) => { n[x.level]++; });
      if (!issues.length) {
        body.append(h('div.a11y-ok', ui.icon('check', 18), h('span', 'No se encontraron problemas de accesibilidad. ¡Buen trabajo!')));
        return;
      }
      body.append(h('div.a11y-summary', n.error + ' errores · ' + n.warn + ' advertencias · ' + n.tip + ' sugerencias'));
      const d = A().deck.data;
      for (const lvl of ['error', 'warn', 'tip']) {
        const list = issues.filter((x) => x.level === lvl);
        if (!list.length) continue;
        body.append(h('div.pp-sub', LEVELS[lvl] === 'Error' ? 'Errores' : LEVELS[lvl] === 'Advertencia' ? 'Advertencias' : 'Sugerencias'));
        for (const x of list) {
          const i = x.sid ? d.slides.findIndex((s) => s.id === x.sid) : -1;
          const item = h('div.a11y-item.a11y-' + lvl, { tabindex: '0' },
            h('div.sc-item-head', h('span.a11y-badge', LEVELS[lvl]), h('span', x.msg)),
            i >= 0 ? h('div.muted.small', 'Diapositiva ' + (i + 1)) : null,
            h('div.sc-actions', ...fixesFor(x).map(([label, fn]) => h('button.btn.small', { type: 'button', onclick: (e) => { e.stopPropagation(); fn(); } }, label))));
          item.addEventListener('click', () => goIssue(x));
          item.addEventListener('keydown', (e) => { if (e.key === 'Enter') { goIssue(x); e.preventDefault(); } });
          body.append(item);
        }
      }
      body.append(note('Los lectores de pantalla leen los objetos en el orden del panel Selección (de abajo arriba). Usa títulos únicos, texto alternativo y buen contraste.'));
    },
  };

  // ================================================================ panel Ideas de diseño
  PANES.designer = {
    key() { const a = A(); const s = a.deck.slide(a.cur); return a.cur + ':' + a.deck.data.theme.id + ':' + JSON.stringify(s); },
    build(body) {
      const a = A(), d = a.deck.data;
      if (a.view === 'master') { body.append(note('Las ideas de diseño se aplican a las diapositivas. Cierra la vista Patrón para verlas.')); return; }
      const s = d.slides[a.cur];
      let ideas = [];
      try { ideas = PR.designer.ideas(d, s) || []; } catch (e) { console.error(e); }
      body.append(note('Ideas para la diapositiva ' + (a.cur + 1) + '. Haz clic en una para aplicarla (puedes deshacerla con Ctrl+Z).'));
      if (!ideas.length) body.append(note('Agrega un título, texto o imágenes a la diapositiva para recibir ideas.'));
      const grid = h('div.ds-grid');
      ideas.forEach((idea) => {
        const b = h('button.ds-item', { type: 'button', title: idea.n });
        b.innerHTML = '<span class="ds-thumb" style="height:' + PR.round(132 * d.size.h / d.size.w, 1) + 'px">' + PR.render.thumb(d, idea.s, 132) + '</span>';
        b.appendChild(h('span.ds-name', idea.n));
        b.addEventListener('click', () => PR.designer.apply(idea));
        grid.appendChild(b);
      });
      body.append(grid, h('div.pp-btns', btn('Diseñar con IA', () => C().aiDesign(), 'sparkle'), btn('Cambiar el tema', () => PR.ribbon.show('Diseño'), 'theme')));
    },
  };

  // ================================================================ panel del asistente de IA
  PANES.ai = {
    keep: true,
    build(body, opts) {
      if (PR.assist && PR.assist.panel) PR.assist.panel(body, opts || {});
      else body.append(note('El asistente de IA no está disponible.'));
    },
    sync(body) { if (PR.assist && PR.assist.sync) PR.assist.sync(body); },
    reopen(body, opts) { if (PR.assist && PR.assist.reopen) PR.assist.reopen(body, opts || {}); else { body.replaceChildren(); this.build(body, opts); } },
    leave() { if (PR.assist && PR.assist.leave) PR.assist.leave(); },
  };

  // ================================================================ gestor de paneles
  const P = (PR.panels = {
    cur: null, opts: {}, box: null, body: null, stale: false, lastKey: null,
    secOpen: { fill: true, line: true, text: true, pic: true, ink: true },
    expanded: new Set(), cmAll: false, cmDone: false,
    init() {
      P.box = PR.chrome.els.side;
      P.box.setAttribute('aria-label', 'Panel lateral');
      P.box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !(e.target.closest && e.target.closest('input,textarea,select'))) { P.close(); e.preventDefault(); e.stopPropagation(); }
      });
      // si se dejó de redibujar mientras escribías, se redibuja al salir del campo
      P.box.addEventListener('focusout', () => setTimeout(() => { if (P.stale && !P.busy()) P.build(); }, 0));
    },
    isOpen: (name) => P.cur === name,
    open(name, opts) {
      if (!PANES[name] || !P.box) return;
      const was = P.cur;
      if (was === name && PANES[name].keep && P.body) { P.opts = opts || {}; PANES[name].reopen(P.body, P.opts); return; }
      if (was && was !== name && PANES[was].leave) PANES[was].leave();
      P.cur = name;
      P.opts = opts || {};
      P.box.hidden = false;
      P.build(true);
      if (was !== name) P.layout();
      if (name === 'anim' && PR.editor) PR.editor.drawOverlay();
    },
    close() {
      if (!P.cur) return;
      const was = P.cur;
      if (PANES[was].leave) PANES[was].leave();
      P.cur = null; P.opts = {}; P.body = null; P.lastKey = null;
      P.box.hidden = true;
      P.box.replaceChildren();
      P.layout();
      A().focusEditor();
    },
    toggle(name, opts) { if (P.cur === name) P.close(); else P.open(name, opts); },
    layout() {
      try { PR.editor.layout(); PR.editor.drawOverlay(); } catch (e) { /* todavía sin lienzo */ }
      if (PR.ribbon && PR.ribbon.update) PR.ribbon.update();
    },
    // ¿estás escribiendo en un campo del panel?
    busy() { const a = document.activeElement; return !!(a && P.box && P.box.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') && a.type !== 'checkbox' && a.type !== 'radio'); },
    build(fresh) {
      const name = P.cur, pane = PANES[name];
      if (!pane) return;
      const keepScroll = !fresh && P.body ? P.body.scrollTop : 0;
      const title = pane.title ? pane.title() : TITLES[name];
      const head = h('div.side-head', h('span', title), h('button.pp-ibtn', { type: 'button', title: 'Cerrar (Esc)', 'aria-label': 'Cerrar el panel', onclick: () => P.close() }, ui.icon('close', 14)));
      const body = h('div.side-scroll.pp-' + name);
      const kids = [head];
      if (pane.tools) { try { kids.push(pane.tools()); } catch (e) { console.error(e); } }
      kids.push(body);
      P.box.replaceChildren(...kids);
      P.body = body;
      try { pane.build(body, P.opts); } catch (e) { console.error(e); body.append(note('No se pudo mostrar este panel: ' + (e && e.message ? e.message : e))); }
      if (keepScroll) body.scrollTop = keepScroll;
      P.stale = false;
      P.lastKey = pane.key ? pane.key() : null;
    },
    refresh: PR.debounce(() => {
      if (!P.cur || !P.box || P.box.hidden) return;
      const pane = PANES[P.cur];
      if (pane.keep) { if (pane.sync && P.body) pane.sync(P.body); return; }
      if (P.busy()) { P.stale = true; return; }
      if (pane.key && P.lastKey === pane.key()) return;
      P.build(false);
    }, 70),
    refreshText() { /* el formato del texto se muestra en la cinta; los paneles no dependen del cursor */ },
    a11yIssues,
    fillEditor,
  });
})();

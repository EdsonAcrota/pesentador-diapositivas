/* Cinta de opciones: pestañas con grupos de botones, galerías (temas, formas, transiciones, animaciones,
   estilos…), listas y campos. El motor es el del procesador de texto (grupos que se pliegan cuando no
   caben, botones divididos, estado activo/desactivado) con galerías y campos numéricos añadidos.
   Elemento: {l: etiqueta, i: icono, k: atajo, t: ayuda, c: orden, a: argumento, fn, drop: () => menú,
   split: () => menú, grid, pick, txt: () => texto, w, on: () => bool, dis: () => bool, inp: {get, set},
   chk: () => bool, gal: {...}}. */
(function () {
  'use strict';
  const PR = window.PR;
  const A = () => PR.app, C = () => PR.chrome, S = () => PR.chrome.state || {};
  const TH = PR.themes, O = PR.ops;
  let stamp = 0;

  const run = (c, a) => () => A().run(c, a);
  const sel = () => A().sel.length > 0;
  const noSel = () => !sel();
  const one = () => A().one();
  const isType = (t) => () => { const e = one(); return !!e && e.type === t; };
  const noText = () => !S().text;
  const prefOn = (k) => () => !!A().prefs[k];
  const slideNow = () => A().deck.slide(A().cur);
  const animSel = () => { const e = one(); return e ? (A().slide().anims || []).filter((x) => x.el === e.id) : []; };
  const lastAnim = () => { const l = animSel(); return l[l.length - 1] || null; };
  const ui = () => PR.ui;

  // ---------------------------------------------------------------- menús reutilizados
  const M = {
    layouts: (cmd) => TH.LAYOUTS.map((L) => ({ label: L.n, action: () => A().run(cmd, L.id) })),
    sections: () => [
      { label: 'Agregar sección', icon: 'section', action: run('addSection') },
      { label: 'Cambiar nombre de sección', action: run('renameSection'), disabled: !O.sectionOf(A().deck.data, A().cur) },
      { label: 'Quitar sección', action: run('removeSection'), disabled: !O.sectionOf(A().deck.data, A().cur) },
      { label: 'Quitar todas las secciones', action: run('removeAllSections'), disabled: !A().deck.data.sections.length },
      '-',
      { label: 'Contraer todo', action: () => PR.thumbs.collapseAll(true) },
      { label: 'Expandir todo', action: () => PR.thumbs.collapseAll(false) },
    ],
    order: () => [
      { title: 'Ordenar objetos' },
      { label: 'Traer al frente', icon: 'front', action: run('zorder', 'front') },
      { label: 'Enviar al fondo', icon: 'back', action: run('zorder', 'back') },
      { label: 'Traer adelante', icon: 'forward', action: run('zorder', 'forward') },
      { label: 'Enviar atrás', icon: 'backward', action: run('zorder', 'backward') },
      { title: 'Agrupar objetos' },
      { label: 'Agrupar', icon: 'group', key: 'Ctrl+G', action: run('group'), disabled: A().sel.length < 2 },
      { label: 'Desagrupar', icon: 'ungroup', key: 'Ctrl+Mayús+G', action: run('ungroup'), disabled: !(one() && one().type === 'group') },
      { title: 'Posición de los objetos' },
      { label: 'Alinear', icon: 'objL', sub: () => M.align() },
      { label: 'Girar', icon: 'rotate', sub: () => M.rotate() },
      '-',
      { label: 'Panel de selección…', icon: 'selectPane', action: run('selectPane') },
    ],
    align: () => [
      { label: 'Alinear a la izquierda', icon: 'objL', action: run('alignObj', 'l') },
      { label: 'Centrar', icon: 'objC', action: run('alignObj', 'c') },
      { label: 'Alinear a la derecha', icon: 'objR', action: run('alignObj', 'r') },
      { label: 'Alinear en la parte superior', icon: 'objT', action: run('alignObj', 't') },
      { label: 'Alinear verticalmente', icon: 'objM', action: run('alignObj', 'm') },
      { label: 'Alinear en la parte inferior', icon: 'objB', action: run('alignObj', 'b') },
      '-',
      { label: 'Distribuir horizontalmente', icon: 'distH', action: run('distribute', 'h') },
      { label: 'Distribuir verticalmente', icon: 'distV', action: run('distribute', 'v') },
      '-',
      { label: 'Alinear a la diapositiva', checked: !!A().alignToSlide || A().sel.length < 2, action: () => { A().alignToSlide = true; } },
      { label: 'Alinear objetos seleccionados', checked: !A().alignToSlide && A().sel.length >= 2, action: () => { A().alignToSlide = false; } },
    ],
    rotate: () => [
      { label: 'Girar 90° a la derecha', icon: 'rotate', action: run('rotate', 90) },
      { label: 'Girar 90° a la izquierda', action: run('rotate', -90) },
      { label: 'Voltear verticalmente', icon: 'flipV', action: run('flip', 'v') },
      { label: 'Voltear horizontalmente', icon: 'flipH', action: run('flip', 'h') },
      '-',
      { label: 'Más opciones de giro…', action: run('formatPane', 'size') },
    ],
    weights: () => [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6].map((w) => ({ label: PR.fmtNum(w, 2) + ' pt', checked: S().line && S().line.w === w, preview: { borderBottom: Math.max(1, w) + 'px solid currentColor', paddingBottom: '2px' }, action: run('lineWeight', w) })),
    dashes: () => Object.keys(PR.render.DASH_NAMES).map((k) => ({ label: PR.render.DASH_NAMES[k], checked: (S().line && (S().line.dash || 'solid')) === k, action: run('lineDash', k) })),
    arrows: () => [['none', 'none', 'Sin flechas'], ['none', 'triangle', 'Flecha al final'], ['triangle', 'none', 'Flecha al principio'], ['triangle', 'triangle', 'Flechas en los dos extremos'], ['none', 'stealth', 'Punta afilada al final'], ['oval', 'triangle', 'Óvalo y flecha'], ['none', 'arrow', 'Flecha abierta al final'], ['diamond', 'diamond', 'Rombos']].map(([hd, tl, n]) => ({ label: n, action: run('arrows', { head: hd, tail: tl }) })),
    outline: () => [
      { label: 'Grosor', icon: 'lineStyle', sub: M.weights },
      { label: 'Guiones', sub: M.dashes },
      { label: 'Flechas', sub: M.arrows },
      '-',
      { label: 'Más opciones de línea…', action: run('formatPane', 'line') },
    ],
    effects: (target) => {
      const r = (k, v) => run(target === 'text' ? 'textEffect' : 'shapeEffect', { k, v });
      const shadows = [['Ninguna', null], ['Exterior abajo a la derecha', { c: '#000000', a: 0.4, blur: 4, dist: 3, ang: 45 }], ['Exterior abajo', { c: '#000000', a: 0.4, blur: 4, dist: 3, ang: 90 }], ['Exterior centrada', { c: '#000000', a: 0.45, blur: 10, dist: 0, ang: 90 }], ['Desplazamiento diagonal', { c: '#000000', a: 0.35, blur: 0, dist: 6, ang: 45 }], ['Perspectiva suave', { c: '#000000', a: 0.25, blur: 14, dist: 10, ang: 90 }]];
      const glows = [['Ninguno', null]].concat(['acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6'].map((c, i) => ['Iluminado de 8 pt, énfasis ' + (i + 1), { c, r: 8, a: 0.6 }]));
      const soft = [['Ninguno', null], ['2,5 pt', 2.5], ['5 pt', 5], ['10 pt', 10], ['25 pt', 25]];
      const refl = [['Ninguno', null], ['Reflejo ajustado', { size: 35, a: 0.4 }], ['Medio reflejo', { size: 55, a: 0.35 }], ['Reflejo completo', { size: 90, a: 0.3, dist: 4 }]];
      const rot3 = [['Sin giro', null], ['Perspectiva izquierda', { y: 25, p: 900 }], ['Perspectiva derecha', { y: -25, p: 900 }], ['Perspectiva arriba', { x: 25, p: 900 }], ['Isométrica', { x: 20, y: -30, z: 5, p: 1400 }], ['Inclinación', { x: 45, p: 700 }]];
      const items = [
        { label: 'Sombra', sub: () => shadows.map(([n, v]) => ({ label: n, action: r('shadow', v) })) },
        { label: 'Reflejo', sub: () => refl.map(([n, v]) => ({ label: n, action: r('refl', v) })) },
        { label: 'Iluminado', sub: () => glows.map(([n, v]) => ({ label: n, swatch: v ? TH.color(v.c, A().deck.theme) : null, action: r('glow', v) })) },
      ];
      if (target !== 'text') items.push({ label: 'Bordes suaves', sub: () => soft.map(([n, v]) => ({ label: n, action: r('soft', v) })) }, { label: 'Bisel', sub: () => [{ label: 'Sin bisel', action: r('bevel', null) }, { label: 'Círculo', action: r('bevel', 'circle') }, { label: 'Relieve', action: r('bevel', 'relaxed') }] }, { label: 'Giro 3D', sub: () => rot3.map(([n, v]) => ({ label: n, action: r('rot3d', v) })) });
      else items.push({ label: 'Transformar', sub: () => [{ label: 'Sin transformación', action: r('fx', null) }, { label: 'Neón', action: r('fx', 'neon') }, { label: 'Relieve', action: r('fx', 'emboss') }, { label: 'Bloque 3D', action: r('fx', '3d') }, { label: 'Sombra intensa', action: r('fx', 'shadowHard') }] });
      items.push('-', { label: 'Opciones de efectos…', action: run('formatPane', 'effects') });
      return items;
    },
    cases: () => [['sentence', 'Tipo oración.'], ['lower', 'minúsculas'], ['upper', 'MAYÚSCULAS'], ['title', 'Poner En Mayúsculas Cada Palabra'], ['toggle', 'tIPO iNVERSO']].map(([v, t]) => ({ label: t, action: run('case', v) })),
    spacing: () => [['Muy estrecho', -3], ['Estrecho', -1.5], ['Normal', 0], ['Amplio', 3], ['Muy amplio', 6]].map(([n, v]) => ({ label: n, checked: (S().sp || 0) === v, action: run('charSpacing', v) })).concat(['-', { label: 'Más espaciado…', action: run('fontDialog') }]),
    bullets: () => [{ label: 'Ninguna', action: run('bullets', null) }].concat(TH.BULLETS.map(([ch, n]) => ({ label: ch + '   ' + n, checked: S().bullet && S().bu && S().bu.ch === ch, action: run('bullets', ch) }))).concat(['-', { label: 'Numeración y viñetas…', action: run('paraDialog') }]),
    numbering: () => [{ label: 'Ninguna', action: run('numbering', null) }].concat(TH.NUM_SCHEMES.map(([s, n]) => ({ label: n, checked: S().num && S().bu && S().bu.s === s, action: run('numbering', s) }))).concat(['-', { label: 'Empezar en…', action: run('numberStart') }]),
    textDir: () => [['Horizontal', null], ['Girar todo el texto 90°', 'vert'], ['Girar todo el texto 270°', 'vert270'], ['Apilado', 'stack']].map(([n, v]) => ({ label: n, checked: (S().vert || null) === v, action: run('textDir', v) })),
    valign: () => [['Arriba', 't', 'valignT'], ['En el medio', 'm', 'valignM'], ['Abajo', 'b', 'valignB']].map(([n, v, i]) => ({ label: n, icon: i, checked: S().va === v, action: run('valign', v) })).concat(['-', { label: 'Más opciones…', action: run('formatPane', 'text') }]),
    columns: () => [1, 2, 3].map((n) => ({ label: n === 1 ? 'Una columna' : n === 2 ? 'Dos columnas' : 'Tres columnas', checked: (S().cols || 1) === n, action: run('columns', n) })),
    smartArt: () => PR.smart.LAYOUTS.map((L) => ({ label: L.n, action: run('convertSmart', L.id) })),
    charts: () => PR.chart.KINDS.map((k, i) => ({ label: k.n, action: run('insertChart', i) })),
    chartKinds: () => PR.chart.KINDS.map((k, i) => ({ label: k.n, action: run('chartType', i) })),
    selectMenu: () => [
      { label: 'Seleccionar todo', icon: 'selectAll', key: 'Ctrl+A', action: run('selectAll') },
      { label: 'Seleccionar objetos', icon: 'pointer', action: run('tool', null) },
      { label: 'Panel de selección…', icon: 'selectPane', action: run('selectPane') },
    ],
    recent: () => {
      const list = PR.files.recentList();
      if (!list.length) return [{ label: 'No hay presentaciones recientes', disabled: true }];
      return list.slice(0, 12).map((x) => ({ label: x.title || 'Sin título', hint: PR.agoText ? PR.agoText(x.modified) : '', action: () => PR.files.openRecent(x.id) }));
    },
  };

  // ---------------------------------------------------------------- galerías
  const svgShape = (id) => {
    if (id === 'line') return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 20L21 4" stroke="currentColor" stroke-width="1.4"/></svg>';
    if (id === 'arrowLine') return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 20L19 6" stroke="currentColor" stroke-width="1.4"/><path d="M21 4l-7 2 5 5z" fill="currentColor"/></svg>';
    if (id === 'dblArrowLine') return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 18L19 6" stroke="currentColor" stroke-width="1.4"/><path d="M21 4l-7 2 5 5zM3 20l7-2-5-5z" fill="currentColor"/></svg>';
    if (id === 'elbow') return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 20H12V4H21" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
    if (id === 'curve') return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 20C12 20 12 4 21 4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
    if (id === 'freeform') return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 18L7 6L12 14L16 4L21 12L17 20Z" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
    if (id === 'scribble') return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 15C6 5 9 21 12 11S18 3 21 13" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
    if (id === 'textbox') return '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="4" width="18" height="16" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 9h8M12 9v8" stroke="currentColor" stroke-width="1.4"/></svg>';
    const wide = /arrow|Arrow|chevron|homePlate|ribbon|wave|flowChartTerminator|flowChartProcess|flowChartPredefined|Callout/.test(id);
    const w = wide ? 20 : 18, hh = wide ? 14 : 18;
    const d = PR.shapes.path(id, w, hh, PR.shapes.adj(id));
    return '<svg viewBox="0 0 24 24" width="20" height="20"><g transform="translate(' + (12 - w / 2) + ' ' + (12 - hh / 2) + ')"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.1" vector-effect="non-scaling-stroke"/></g></svg>';
  };
  const LINES = [['line', 'Línea'], ['arrowLine', 'Flecha'], ['dblArrowLine', 'Flecha doble'], ['elbow', 'Conector angular'], ['curve', 'Conector curvo'], ['freeform', 'Forma libre: forma'], ['scribble', 'Forma libre: garabato']];
  const shapeTiles = (cmd) => {
    const out = [{ title: 'Líneas' }];
    for (const [id, n] of LINES) out.push({ key: id, label: n, html: svgShape(id), action: run(cmd, id) });
    for (const cat of PR.shapes.CATS) {
      out.push({ title: cat });
      for (const id of PR.shapes.byCat(cat)) out.push({ key: id, label: PR.shapes.name(id), html: svgShape(id), action: run(cmd, id) });
    }
    return out;
  };
  // miniatura de un tema (diapositiva de título con el tema aplicado)
  const themeCache = new Map();
  const themeTile = (id) => {
    const key = id + '|' + A().deck.size.w + 'x' + A().deck.size.h;
    if (themeCache.has(key)) return themeCache.get(key);
    const d = { size: A().deck.size, theme: TH.build(id), master: { els: [] }, slides: [], media: {}, footer: {}, sections: [] };
    const s = O.makeSlide(d, 'title');
    O.setTitle(d, s, 'Aa');
    d.slides.push(s);
    // la miniatura va escalada con transform: su caja necesita el tamaño final para no ocupar la diapositiva entera
    const html = '<span class="gal-thumb" style="width:84px;height:' + PR.round(84 * d.size.h / d.size.w, 1) + 'px">' + PR.render.thumb(d, s, 84) + '</span>';
    themeCache.set(key, html);
    return html;
  };
  const transIcon = (fx) => fx === 'none' ? 'close' : fx === 'morph' ? 'morph' : 'transition';
  const animColor = { in: '#2e9d4a', em: '#d9a400', out: '#d13438', path: '#7a7a7a' };
  const animTile = (kind, x) => '<span class="gal-anim"><svg viewBox="0 0 16 16" width="22" height="22"><path d="M8 1.5l1.9 4.1 4.5.5-3.4 3 1 4.4L8 11.3l-4 2.2 1-4.4-3.4-3 4.5-.5z" fill="' + animColor[kind] + '"/></svg><span>' + PR.esc(x.n) + '</span></span>';
  const qsTile = (s) => {
    const theme = A().deck.theme;
    const bg = PR.render.fillCss(s.fill, theme), bd = s.line ? Math.max(1, s.line.w) + 'px ' + (s.line.dash ? 'dashed' : 'solid') + ' ' + TH.color(s.line.c, theme) : '1px solid transparent';
    return '<span class="gal-qs" style="background:' + bg + ';border:' + bd + ';color:' + TH.color(s.tc, theme) + (s.fx ? ';box-shadow:1px 2px 4px rgba(0,0,0,.35)' : '') + '">Abc</span>';
  };
  const waTile = (w) => {
    const a = A(), d = a.deck.data, s = a.slide();
    const el = { id: 'wa', type: 'shape', txb: true, tx: { paras: [] } };
    const html = PR.render.textHTML(d, s, el, [{ runs: [Object.assign({ t: 'A', sz: 30, b: true }, w.r)] }]);
    return '<span class="gal-wa"><span class="sl" style="width:40px;height:40px;background:transparent;overflow:visible">' + html + '</span></span>';
  };
  const tableTile = (st) => {
    const theme = A().deck.theme;
    let out = '<span class="gal-tbl">';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      const s = TH.tableCell(Object.assign({ hdr: true, band: true }, st), r, c, 4, 5);
      const b = s.bd || {};
      const bd = (k) => (b[k] && b[k].w ? '1px solid ' + TH.color(b[k].c || 'tx1', theme) : '0');
      out += '<i style="background:' + (s.fill ? PR.rgba(TH.color(s.fill, theme), s.fa) : 'transparent') + ';border-top:' + bd('t') + ';border-bottom:' + bd('b') + ';border-left:' + bd('l') + ';border-right:' + bd('r') + '"></i>';
    }
    return out + '</span>';
  };
  const layoutTile = (L) => {
    const W = 72, H = 72 * A().deck.size.h / A().deck.size.w;
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + PR.round(H, 1) + '"><rect width="' + W + '" height="' + PR.round(H, 1) + '" fill="#fff" stroke="#bbb"/>';
    for (const ph of L.ph) s += '<rect x="' + PR.round(ph.x * W, 1) + '" y="' + PR.round(ph.y * H, 1) + '" width="' + PR.round(ph.w * W, 1) + '" height="' + PR.round(ph.h * H, 1) + '" fill="' + (ph.t === 'title' || ph.t === 'ctrTitle' ? '#d9d9d9' : '#eeeeee') + '" stroke="#999" stroke-width=".5" stroke-dasharray="2 1"/>';
    return s + '</svg>';
  };
  const colorsTile = (cs) => '<span class="gal-colors">' + ['dk2', 'lt2', 'acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6'].map((k) => '<i style="background:' + cs.c[k] + '"></i>').join('') + '</span>';
  const bgTile = (b) => '<span class="gal-bg" style="background:' + PR.render.fillCss(b.f, A().deck.theme) + '"></span>';
  const PIC_STYLES = [
    { n: 'Marco simple, blanco', p: { line: { c: '#ffffff', w: 6 }, fx: { shadow: { c: '#000000', a: 0.35, blur: 6, dist: 3, ang: 45 } }, shape: 'rect' } },
    { n: 'Rectángulo con sombra', p: { line: null, fx: { shadow: { c: '#000000', a: 0.45, blur: 10, dist: 5, ang: 45 } }, shape: 'rect' } },
    { n: 'Rectángulo redondeado', p: { line: null, fx: null, shape: 'roundRect' } },
    { n: 'Óvalo', p: { line: null, fx: null, shape: 'ellipse' } },
    { n: 'Bordes suaves', p: { line: null, fx: { soft: 10 }, shape: 'rect' } },
    { n: 'Reflejado', p: { line: null, fx: { refl: { size: 35, a: 0.4 } }, shape: 'roundRect' } },
    { n: 'Marco de metal', p: { line: { c: '#7f7f7f', w: 5 }, fx: { bevel: 'circle', shadow: { c: '#000000', a: 0.3, blur: 5, dist: 3, ang: 45 } }, shape: 'roundRect' } },
    { n: 'Perspectiva', p: { line: { c: '#ffffff', w: 4 }, fx: { rot3d: { y: -22, p: 900 }, shadow: { c: '#000000', a: 0.3, blur: 8, dist: 4, ang: 45 } }, shape: 'rect' } },
    { n: 'Hexágono', p: { line: null, fx: null, shape: 'hexagon' } },
    { n: 'Sin estilo', p: { line: null, fx: null, shape: 'rect' } },
  ];

  const G = {
    shapes: (n) => ({ gal: { id: 'shapes', rows: 3, cols: n || 6, tile: 24, items: () => shapeTiles('insertShape') } }),
    themes: { gal: { id: 'themes', rows: 1, cols: 6, tile: 'theme', items: () => TH.THEMES.map((t) => ({ key: t.id, label: t.n, html: themeTile(t.id), on: A().deck.theme.id === t.id, action: run('theme', t.id) })), more: () => [{ label: 'Buscar temas en un archivo .pptx…', action: run('themeFromFile') }, { label: 'Guardar como tema predeterminado', action: run('defaultTheme') }] } },
    trans: { gal: { id: 'trans', rows: 1, cols: 7, tile: 'icon', items: () => PR.anim.TRANS.map((t) => ({ key: t.id, label: t.n, icon: transIcon(t.id), on: ((slideNow() && slideNow().trans) || { fx: 'none' }).fx === t.id || (t.id === 'none' && !(slideNow() && slideNow().trans)), action: run('transition', t.id) })) } },
    anims: { gal: { id: 'anims', rows: 1, cols: 6, tile: 'anim', items: () => {
      const cur = lastAnim();
      const out = [{ key: 'none', label: 'Ninguna', html: '<span class="gal-anim"><svg viewBox="0 0 16 16" width="22" height="22"><path d="M8 1.5l1.9 4.1 4.5.5-3.4 3 1 4.4L8 11.3l-4 2.2 1-4.4-3.4-3 4.5-.5z" fill="none" stroke="#999"/></svg><span>Ninguna</span></span>', on: !cur, action: run('animSet', null) }];
      for (const [kind, list, title] of [['in', PR.anim.ENTR, 'Entrada'], ['em', PR.anim.EMPH, 'Énfasis'], ['out', PR.anim.EXIT, 'Salir'], ['path', PR.anim.PATHS, 'Trayectorias de la animación']]) {
        out.push({ title });
        for (const x of list) out.push({ key: kind + x.id, label: x.n, html: animTile(kind, x), on: !!cur && cur.kind === kind && cur.fx === x.id, action: run('animSet', { kind, fx: x.id }) });
      }
      return out;
    } }, dis: noSel },
    quick: { gal: { id: 'quick', rows: 3, cols: 7, tile: 'qs', items: () => TH.quickStyles().map((s) => ({ key: s.id, label: s.n, html: qsTile(s), action: run('quickStyle', s.id) })) }, dis: noSel },
    wordart: { gal: { id: 'wordart', rows: 1, cols: 5, tile: 'wa', items: () => TH.WORDART.map((w, i) => ({ key: 'w' + i, label: w.n, html: waTile(w), action: run('wordArtStyle', i) })) } },
    tables: { gal: { id: 'tables', rows: 1, cols: 6, tile: 'tbl', items: () => {
      const out = [];
      for (const st of TH.TABLE_STYLES) for (const c of st.id === 'none' || st.id === 'grid' ? ['tx1'] : ['acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6', 'tx1']) out.push({ key: st.id + c, label: st.n + (c === 'tx1' ? '' : ', énfasis ' + c.slice(3)), html: tableTile({ id: st.id, c }), action: run('tableStyle', { id: st.id, c }) });
      return out;
    } } },
    layouts: (cmd) => ({ gal: { id: 'layouts-' + cmd, rows: 1, cols: 4, tile: 'layout', items: () => TH.LAYOUTS.map((L) => ({ key: L.id, label: L.n, html: layoutTile(L), action: run(cmd, L.id) })) } }),
    picStyles: { gal: { id: 'pics', rows: 1, cols: 5, tile: 'icon', items: () => PIC_STYLES.map((p, i) => ({ key: 'p' + i, label: p.n, icon: 'image', action: run('picStyle', p.p) })) } },
  };
  const layoutMenu = (cmd) => () => TH.LAYOUTS.map((L) => ({ label: L.n, action: run(cmd, L.id) })).concat(cmd === 'newSlide' ? ['-', { label: 'Duplicar diapositivas seleccionadas', icon: 'dup', action: run('dupSlide') }, { label: 'Diapositivas del esquema…', icon: 'outline', action: run('slidesFromOutline') }, { label: 'Reutilizar diapositivas…', icon: 'folder', action: run('reuseSlides') }, { label: 'Nueva diapositiva con IA…', icon: 'sparkle', action: run('aiNewSlide') }] : []);

  // ---------------------------------------------------------------- campos de tamaño
  const sizeField = (k, label) => ({ l: label, inp: { get: () => { const e = one() || (A().sel.length ? A().selEls()[0] : null); if (!e) return ''; const b = O.absBox(A().slide(), e.id); return PR.toUnit(b[k]) + ' ' + PR.unitLabel(); }, set: (v) => A().run('setSize', { k, v }) }, w: 82, dis: noSel, i: k === 'h' ? 'up' : 'right' });
  const durField = (get, set, label) => ({ l: label, inp: { get: () => { const v = get(); return v == null ? '' : PR.fmtNum(v, 2); }, set: (v) => { const n = PR.num(v); if (n != null) set(Math.max(0, n)); } }, w: 60 });

  // ---------------------------------------------------------------- pestañas
  const TABS = () => ({
    Archivo: [
      { cap: 'Nuevo', gi: 'fileNew', items: [
        { l: 'Presentación en blanco', i: 'fileNew', c: 'new', k: 'Ctrl+N' },
        { l: 'Plantillas y temas', i: 'template', c: 'templates' },
        { l: 'Crear con IA', i: 'sparkle', c: 'aiCreateDeck', t: 'Describe el tema y la IA prepara el esquema y las diapositivas' },
      ] },
      { cap: 'Abrir', gi: 'folder', items: [
        { l: 'Abrir', i: 'folder', c: 'open', k: 'Ctrl+O', t: 'Abre un archivo .pptx, .json, .md o imágenes' },
        { l: 'Recientes', i: 'history', drop: M.recent },
      ] },
      { cap: 'Guardar', gi: 'download', items: [
        { l: 'Guardar', i: 'download', c: 'save', k: 'Ctrl+S' },
        { l: 'Guardar como', i: 'fPptx', drop: () => [
          { label: 'PowerPoint (.pptx)', icon: 'fPptx', action: run('saveAs', 'pptx') },
          { label: 'Copia completa (.json)', icon: 'fJson', action: run('saveAs', 'json') },
          { label: 'Plantilla de PowerPoint (.potx)', icon: 'template', action: run('saveAs', 'potx') },
          { label: 'Presentación con diapositivas (.ppsx)', icon: 'present', action: run('saveAs', 'ppsx') },
        ] },
        { l: 'Historial de versiones', i: 'history', c: 'versions' },
      ] },
      { cap: 'Exportar', gi: 'upload', items: [
        { l: 'PDF', i: 'fPdf', c: 'exportPdf' },
        { l: 'Imágenes', i: 'fPng', drop: () => [
          { label: 'Diapositiva actual (.png)', action: run('exportImage', { all: false, type: 'png' }) },
          { label: 'Todas las diapositivas (.zip de .png)', action: run('exportImage', { all: true, type: 'png' }) },
          { label: 'Todas las diapositivas (.zip de .jpg)', action: run('exportImage', { all: true, type: 'jpeg' }) },
          { label: 'Diapositiva actual (.svg)', action: run('exportImage', { all: false, type: 'svg' }) },
        ] },
        { l: 'Vídeo', i: 'fVideo', c: 'exportVideo' },
        { l: 'Página web', i: 'fHtml', c: 'exportHtml', t: 'Un solo archivo .html que se presenta en cualquier navegador' },
        { l: 'Esquema', i: 'outline', drop: () => [
          { label: 'Esquema en Markdown (.md)', icon: 'fMd', action: run('exportOutline', 'md') },
          { label: 'Texto sin formato (.txt)', icon: 'fTxt', action: run('exportOutline', 'txt') },
          { label: 'Notas del orador (.txt)', icon: 'note', action: run('exportOutline', 'notes') },
        ] },
      ] },
      { cap: 'Imprimir', gi: 'print', items: [
        { l: 'Imprimir', i: 'print', c: 'print', k: 'Ctrl+P', t: 'Diapositivas, páginas de notas, documentos o esquema' },
      ] },
      { cap: 'Información', gi: 'info', items: [
        { stack: [
          { l: 'Propiedades', i: 'info', c: 'properties' },
          { l: 'Inspeccionar presentación', i: 'search', c: 'inspect' },
          { l: 'Comprobar accesibilidad', i: 'a11y', c: 'a11yCheck' },
        ] },
      ] },
      { cap: 'Opciones', gi: 'gear', items: [
        { stack: [
          { l: 'Opciones', i: 'gear', c: 'options' },
          { l: 'Atajos de teclado', i: 'keyboard', c: 'shortcuts' },
          { l: 'Acerca de', i: 'help', c: 'about' },
        ] },
      ] },
    ],
    Inicio: [
      { cap: 'Portapapeles', gi: 'paste', pri: -1, items: [
        { l: 'Pegar', i: 'paste', c: 'paste', k: 'Ctrl+V', split: () => [
          { label: 'Pegar', icon: 'paste', key: 'Ctrl+V', action: run('paste') },
          { label: 'Pegar solo el texto', icon: 'pastePlain', action: run('pasteSpecial', 'text') },
          { label: 'Pegar como imagen', icon: 'image', action: run('pasteSpecial', 'image') },
          { label: 'Duplicar', icon: 'dup', key: 'Ctrl+D', action: run('dup') },
        ] },
        { rows: [
          [{ l: 'Cortar', i: 'cut', c: 'cut', k: 'Ctrl+X' }],
          [{ l: 'Copiar', i: 'copy', c: 'copy', k: 'Ctrl+C' }],
          [{ l: 'Copiar formato', i: 'paint', c: 'formatPainter', on: () => !!A().painter, t: 'Copia el formato y aplícalo haciendo clic en otro objeto o texto (doble clic para varios)' }],
        ] },
      ] },
      { cap: 'Diapositivas', gi: 'slideNew', pri: 1, items: [
        { l: 'Nueva diapositiva', i: 'slideNew', c: 'newSlide', k: 'Ctrl+M', split: layoutMenu('newSlide') },
        { stack: [
          { l: 'Diseño', i: 'layout', drop: layoutMenu('layout') },
          { l: 'Restablecer', i: 'reset', c: 'resetSlide', t: 'Devuelve los marcadores a su posición y formato del diseño' },
          { l: 'Sección', i: 'section', drop: M.sections },
        ] },
      ] },
      { cap: 'Fuente', gi: 'caseAa', pri: 3, launch: { l: 'Fuente', c: 'fontDialog' }, items: [{ rows: [
        [
          { l: 'Fuente', drop: () => C().fontItems(), menuCls: 'font-menu', txt: () => (S().text ? S().f || '' : ''), w: 128, dis: () => !S().text },
          { l: 'Tamaño de fuente', drop: () => C().sizeItems(), menuCls: 'size-menu', txt: () => (S().text && S().sz ? PR.fmtNum(S().sz, 1) : ''), w: 52, dis: () => !S().text },
          { l: 'Aumentar tamaño de fuente', i: 'fontGrow', c: 'fontStep', a: 1, k: 'Ctrl+]', dis: noText },
          { l: 'Disminuir tamaño de fuente', i: 'fontShrink', c: 'fontStep', a: -1, k: 'Ctrl+[', dis: noText },
          { l: 'Borrar todo el formato', i: 'clearFmt', c: 'clearFormat', k: 'Ctrl+Espacio', dis: noText },
        ],
        [
          { l: 'Negrita', i: 'bold', c: 'bold', k: 'Ctrl+B', on: () => !!S().b, dis: noText },
          { l: 'Cursiva', i: 'italic', c: 'italic', k: 'Ctrl+I', on: () => !!S().i, dis: noText },
          { l: 'Subrayado', i: 'underline', c: 'underline', k: 'Ctrl+U', on: () => !!S().u, dis: noText },
          { l: 'Tachado', i: 'strike', c: 'strike', on: () => !!S().s, dis: noText },
          { l: 'Sombra del texto', i: 'textEffects', c: 'textShadow', on: () => S().fx === 'shadow', dis: noText },
          { l: 'Espaciado entre caracteres', i: 'charSpacing', drop: M.spacing, dis: noText },
          { l: 'Cambiar mayúsculas y minúsculas', i: 'caseAa', drop: M.cases, dis: noText },
          { l: 'Color de fuente', i: 'fontColor', pick: 'fc', dis: noText },
          { l: 'Color de resaltado del texto', i: 'highlight', pick: 'hl', dis: noText },
        ],
      ] }] },
      { cap: 'Párrafo', gi: 'alignL', pri: 2, launch: { l: 'Párrafo', c: 'paraDialog' }, items: [{ rows: [
        [
          { l: 'Viñetas', i: 'listBullet', c: 'bullets', a: '•', on: () => !!S().bullet, split: M.bullets, dis: noText },
          { l: 'Numeración', i: 'listNumber', c: 'numbering', a: 'arabicPeriod', on: () => !!S().num, split: M.numbering, dis: noText },
          { l: 'Disminuir nivel de lista', i: 'indentLess', c: 'indent', a: -1, k: 'Mayús+Tab', dis: noText },
          { l: 'Aumentar nivel de lista', i: 'indentMore', c: 'indent', a: 1, k: 'Tab', dis: noText },
          { l: 'Interlineado', i: 'lineSpacing', drop: () => C().spacingItems(), dis: noText },
        ],
        [
          { l: 'Alinear a la izquierda', i: 'alignL', c: 'align', a: 'l', k: 'Ctrl+L', on: () => S().text && S().al === 'l', dis: noText },
          { l: 'Centrar', i: 'alignC', c: 'align', a: 'c', k: 'Ctrl+E', on: () => S().text && S().al === 'c', dis: noText },
          { l: 'Alinear a la derecha', i: 'alignR', c: 'align', a: 'r', k: 'Ctrl+R', on: () => S().text && S().al === 'r', dis: noText },
          { l: 'Justificar', i: 'alignJ', c: 'align', a: 'j', k: 'Ctrl+J', on: () => S().text && S().al === 'j', dis: noText },
          { l: 'Columnas', i: 'columns', drop: M.columns, dis: noText },
          { l: 'Dirección del texto', i: 'textDir', drop: M.textDir, dis: noText },
          { l: 'Alinear texto', i: 'valign', drop: M.valign, dis: noText },
          { l: 'Convertir en SmartArt', i: 'smartart', drop: M.smartArt, dis: noText },
        ],
      ] }] },
      { cap: 'Dibujo', gi: 'shapes', pri: 1, items: [
        G.shapes(5),
        { stack: [
          { l: 'Organizar', i: 'arrange', drop: M.order, dis: noSel },
          { l: 'Estilos rápidos', i: 'wand', drop: () => galleryMenu(G.quick.gal), dis: noSel },
          { l: 'Efectos de forma', i: 'effects', drop: () => M.effects('shape'), dis: noSel },
        ] },
        { stack: [
          { l: 'Relleno de forma', i: 'shapeFill', pick: 'fill', dis: noSel },
          { l: 'Contorno de forma', i: 'shapeLine', pick: 'line', dis: noSel },
          { l: 'Grosor y guiones', i: 'lineStyle', drop: M.outline, dis: noSel },
        ] },
      ] },
      { cap: 'Edición', gi: 'search', pri: 0, items: [{ stack: [
        { l: 'Buscar', i: 'search', c: 'find', k: 'Ctrl+F' },
        { l: 'Reemplazar', i: 'replace', c: 'replace', k: 'Ctrl+H' },
        { l: 'Seleccionar', i: 'selectAll', drop: M.selectMenu },
      ] }] },
      { cap: 'Voz', gi: 'mic', pri: -1, items: [{ l: 'Dictar', i: 'mic', c: 'dictate', on: () => !!(PR.cmds.dictating && PR.cmds.dictating()), t: 'Escribe con la voz en el cuadro de texto que estés editando' }] },
      { cap: 'Diseñador', gi: 'designer', pri: 0, items: [{ l: 'Ideas de diseño', i: 'designer', c: 'designer', t: 'Propuestas de diseño para la diapositiva actual' }] },
      { cap: 'IA', gi: 'sparkle', pri: 0, items: [{ l: 'Asistente', i: 'sparkle', c: 'aiPanel', on: () => PR.panels.isOpen('ai'), t: 'Crea, reescribe, resume y diseña con IA' }] },
    ],
    Insertar: [
      { cap: 'Diapositivas', gi: 'slideNew', items: [{ l: 'Nueva diapositiva', i: 'slideNew', c: 'newSlide', split: layoutMenu('newSlide') }] },
      { cap: 'Tablas', gi: 'table', items: [{ l: 'Tabla', i: 'table', grid: true }] },
      { cap: 'Imágenes', gi: 'image', items: [
        { l: 'Imágenes', i: 'image', c: 'insertImage', split: () => [
          { label: 'Este dispositivo…', icon: 'image', action: run('insertImage') },
          { label: 'Imagen desde una dirección web…', icon: 'globe', action: run('insertImageURL') },
          { label: 'Imágenes de archivo (iconos y formas)…', icon: 'icons', action: run('insertIcon') },
        ] },
        { stack: [
          { l: 'Captura', i: 'focus', c: 'screenshot', t: 'Inserta una captura de una ventana o pantalla' },
          { l: 'Álbum de fotografías', i: 'book', c: 'photoAlbum' },
        ] },
      ] },
      { cap: 'Ilustraciones', gi: 'shapes', items: [
        { l: 'Formas', i: 'shapes', drop: () => galleryMenu(G.shapes().gal) },
        { l: 'Iconos', i: 'icons', c: 'insertIcon' },
        { l: 'SmartArt', i: 'smartart', c: 'insertSmart' },
        { l: 'Gráfico', i: 'chart', c: 'insertChart', a: 0, split: M.charts },
      ] },
      { cap: 'Vínculos', gi: 'link', items: [
        { l: 'Zoom', i: 'zoomSlide', drop: () => [
          { label: 'Zoom de resumen', icon: 'agenda', action: run('insertZoom', 'summary') },
          { label: 'Zoom de diapositiva…', icon: 'zoomSlide', action: run('insertZoom', 'slide') },
          { label: 'Zoom de sección', icon: 'section', action: run('insertZoom', 'section') },
        ] },
        { stack: [
          { l: 'Vínculo', i: 'link', c: 'link', k: 'Ctrl+K' },
          { l: 'Acción', i: 'action', c: 'action' },
        ] },
      ] },
      { cap: 'Comentarios', gi: 'comment', items: [{ l: 'Comentario', i: 'comment', c: 'newComment' }] },
      { cap: 'Texto', gi: 'textbox', items: [
        { l: 'Cuadro de texto', i: 'textbox', c: 'tool', a: { kind: 'shape', shape: 'textbox' }, on: () => !!(A().tool && A().tool.shape === 'textbox') },
        { l: 'WordArt', i: 'wordart', drop: () => galleryMenu(G.wordart.gal, 'insertWordArt') },
        { stack: [
          { l: 'Encabezado y pie', i: 'footer', c: 'headerFooter' },
          { l: 'Fecha y hora', i: 'calendar', c: 'insertField', a: 'date' },
          { l: 'Número de diapositiva', i: 'hash', c: 'insertField', a: 'num' },
        ] },
      ] },
      { cap: 'Símbolos', gi: 'symbol', items: [{ stack: [
        { l: 'Ecuación', i: 'equation', c: 'equation' },
        { l: 'Símbolo', i: 'symbol', c: 'symbols' },
      ] }] },
      { cap: 'Multimedia', gi: 'video', items: [
        { l: 'Vídeo', i: 'video', drop: () => [
          { label: 'Este dispositivo…', icon: 'video', action: run('insertVideo') },
          { label: 'Vídeo en línea (YouTube, Vimeo…)…', icon: 'globe', action: run('insertVideoURL') },
        ] },
        { l: 'Audio', i: 'audio', drop: () => [
          { label: 'Audio en este dispositivo…', icon: 'audio', action: run('insertAudio') },
          { label: 'Grabar audio…', icon: 'mic', action: run('recordAudio') },
        ] },
        { l: 'Grabación de pantalla', i: 'record', c: 'screenRecord' },
      ] },
    ],
    Dibujar: [
      { cap: 'Herramientas de dibujo', gi: 'pen', items: [
        { l: 'Seleccionar', i: 'pointer', c: 'tool', a: null, on: () => !A().tool },
        { l: 'Lápiz negro', i: 'pen', c: 'tool', a: { kind: 'pen', c: 'tx1', w: 2 }, on: () => !!(A().tool && A().tool.kind === 'pen' && A().tool.c === 'tx1') },
        { l: 'Lápiz rojo', i: 'pen', c: 'tool', a: { kind: 'pen', c: '#e81123', w: 2 }, on: () => !!(A().tool && A().tool.kind === 'pen' && A().tool.c === '#e81123') },
        { l: 'Lápiz azul', i: 'pen', c: 'tool', a: { kind: 'pen', c: '#0063b1', w: 3 }, on: () => !!(A().tool && A().tool.kind === 'pen' && A().tool.c === '#0063b1') },
        { l: 'Marcador', i: 'highlighter', c: 'tool', a: { kind: 'pen', c: '#ffff00', w: 12, hl: true }, on: () => !!(A().tool && A().tool.hl) },
        { l: 'Borrador', i: 'eraser', c: 'tool', a: { kind: 'eraser' }, on: () => !!(A().tool && A().tool.kind === 'eraser') },
      ] },
      { cap: 'Lápiz', gi: 'ink', items: [{ stack: [
        { l: 'Color del lápiz', i: 'fontColor', pick: 'pen' },
        { l: 'Grosor del lápiz', i: 'lineStyle', drop: () => [0.75, 1.5, 2, 3, 4.5, 6, 9].map((w) => ({ label: PR.fmtNum(w, 2) + ' pt', action: () => A().run('penWidth', w) })) },
      ] }] },
      { cap: 'Convertir', gi: 'convert', items: [
        { l: 'Entrada de lápiz a forma', i: 'convert', c: 'inkToShape', t: 'Convierte el trazo seleccionado en la forma más parecida (línea, rectángulo, elipse o triángulo)' },
      ] },
    ],
    Diseño: [
      { cap: 'Temas', gi: 'theme', pri: 1, items: [G.themes] },
      { cap: 'Variantes', gi: 'fill', items: [{ stack: [
        { l: 'Colores', i: 'fill', drop: () => TH.COLORS.map((cs) => ({ label: cs.n, html: colorsTile(cs), checked: A().deck.theme.colorsId === cs.id, action: run('themeColors', cs.id) })).concat(['-', { label: 'Personalizar colores…', action: run('customColors') }]), menuCls: 'colors-menu' },
        { l: 'Fuentes', i: 'caseAa', drop: () => TH.FONTS.map((fs) => ({ label: fs.n + ' · ' + fs.mj + ' / ' + fs.mn, preview: { fontFamily: PR.fontCss(fs.mj) }, checked: A().deck.theme.fontsId === fs.id, action: run('themeFonts', fs.id) })), menuCls: 'font-menu' },
        { l: 'Estilos de fondo', i: 'background', drop: () => galleryMenu({ id: 'bgs', cols: 4, tile: 'bg', items: () => TH.BG_STYLES.map((b, i) => ({ key: 'b' + i, label: b.n, html: bgTile(b), action: run('bgStyle', i) })) }) },
      ] }] },
      { cap: 'Personalizar', gi: 'slideSize', items: [
        { l: 'Tamaño de diapositiva', i: 'slideSize', drop: () => TH.SIZES.map((z) => ({ label: z.n, checked: A().deck.size.id === z.id, action: run('slideSize', z.id) })).concat(['-', { label: 'Tamaño personalizado…', action: run('slideSizeDialog') }]) },
        { l: 'Formato del fondo', i: 'background', c: 'formatBackground', on: () => PR.panels.isOpen('bg') },
      ] },
      { cap: 'Diseñador', gi: 'designer', items: [
        { l: 'Ideas de diseño', i: 'designer', c: 'designer', on: () => PR.panels.isOpen('designer') },
      ] },
    ],
    Transiciones: [
      { cap: 'Vista previa', gi: 'play', items: [{ l: 'Vista previa', i: 'play', c: 'previewTrans' }] },
      { cap: 'Transición a esta diapositiva', gi: 'transition', pri: 1, items: [
        G.trans,
        { l: 'Opciones de efectos', i: 'more', drop: () => { const tr = slideNow().trans; const d = tr && PR.anim.def('trans', tr.fx); if (!d || !d.dirs) return [{ label: 'Esta transición no tiene opciones', disabled: true }]; return d.dirs.map((x) => ({ label: PR.anim.dirName(x), checked: tr.dir === x || (!tr.dir && x === d.dirs[0]), action: run('transDir', x) })); }, dis: () => !(slideNow() && slideNow().trans) },
      ] },
      { cap: 'Intervalos', gi: 'timer', items: [{ rows: [
        [durField(() => { const t = slideNow().trans; return t ? t.dur || (PR.anim.def('trans', t.fx) || {}).dur || 1 : null; }, (v) => A().run('transDur', v), 'Duración (s)')],
        [{ l: 'Aplicar a todas', i: 'check', c: 'transApplyAll', t: 'Usa esta transición e intervalos en todas las diapositivas' }],
        [{ l: 'Al hacer clic con el mouse', chk: () => !(slideNow().advance && slideNow().advance.click === false), c: 'advanceClick' }],
        [{ l: 'Después de', chk: () => !!(slideNow().advance && slideNow().advance.after != null), c: 'advanceAfterToggle' }, durField(() => { const a = slideNow().advance; return a && a.after != null ? a.after : null; }, (v) => A().run('advanceAfter', v), 'Segundos')],
      ] }] },
    ],
    Animaciones: [
      { cap: 'Vista previa', gi: 'play', items: [{ l: 'Vista previa', i: 'play', c: 'previewAnim' }] },
      { cap: 'Animación', gi: 'animation', pri: 1, items: [
        G.anims,
        { l: 'Opciones de efectos', i: 'more', drop: () => { const a = lastAnim(); const d = a && PR.anim.def(a.kind, a.fx); const out = []; if (d && d.dirs) out.push(...d.dirs.map((x) => ({ label: PR.anim.dirName(x, a.kind === 'out'), checked: a.dir === x, action: run('animDir', x) }))); const el = one(); if (el && el.tx && el.tx.paras.length > 1) out.push('-', { label: 'Como un objeto', checked: !a.byPara, action: run('animByPara', false) }, { label: 'Por párrafo', checked: !!a.byPara, action: run('animByPara', true) }); if (a && a.kind === 'em' && (a.fx === 'spin' || a.fx === 'growShrink' || a.fx === 'transparency')) out.push('-', { label: 'Cantidad…', action: run('animAmount') }); if (a && a.kind === 'path') out.push('-', { label: 'Invertir dirección de la trayectoria', checked: !!a.rev, action: run('animRev') }); return out.length ? out : [{ label: 'Esta animación no tiene opciones', disabled: true }]; }, dis: () => !lastAnim() },
      ] },
      { cap: 'Animación avanzada', gi: 'motion', items: [
        { l: 'Agregar animación', i: 'plus', drop: () => galleryMenu(Object.assign({}, G.anims.gal, { items: () => G.anims.gal.items().filter((x) => x.key !== 'none').map((x) => (x.title ? x : Object.assign({}, x, { on: false, action: run('animAdd', { kind: x.key.startsWith('path') ? 'path' : x.key.slice(0, 2) === 'em' ? 'em' : x.key.slice(0, 2) === 'in' ? 'in' : 'out', fx: x.key.replace(/^(in|em|out|path)/, '') }) }))) })), dis: noSel },
        { stack: [
          { l: 'Panel de animación', i: 'animation', c: 'animPane', on: () => PR.panels.isOpen('anim') },
          { l: 'Desencadenar', i: 'trigger', drop: () => { const a = lastAnim(); const s = A().slide(); const list = s.els.filter((e) => !a || e.id !== a.el); return [{ label: 'En la secuencia de clics', checked: !!a && !a.trig, action: run('animTrigger', null) }, '-'].concat(list.map((e) => ({ label: 'Al hacer clic en ' + (e.name || O.typeName(e)), checked: !!a && a.trig === e.id, action: run('animTrigger', e.id) }))); }, dis: () => !lastAnim() },
          { l: 'Copiar animación', i: 'paint', c: 'animPainter', on: () => !!A().animPainter, dis: () => !lastAnim() },
        ] },
      ] },
      { cap: 'Intervalos', gi: 'timer', items: [{ rows: [
        [{ l: 'Inicio', drop: () => [['click', 'Al hacer clic'], ['with', 'Con la anterior'], ['after', 'Después de la anterior']].map(([v, n]) => ({ label: n, checked: !!lastAnim() && lastAnim().start === v, action: run('animStart', v) })), txt: () => { const a = lastAnim(); return a ? { click: 'Al hacer clic', with: 'Con la anterior', after: 'Después de la anterior' }[a.start] : ''; }, w: 150, dis: () => !lastAnim() }],
        [durField(() => { const a = lastAnim(); return a ? a.dur : null; }, (v) => A().run('animDur', v), 'Duración (s)'), durField(() => { const a = lastAnim(); return a ? a.delay || 0 : null; }, (v) => A().run('animDelay', v), 'Retraso (s)')],
        [{ l: 'Mover antes', i: 'up', c: 'animMove', a: -1, dis: () => !lastAnim() }, { l: 'Mover después', i: 'down', c: 'animMove', a: 1, dis: () => !lastAnim() }, { l: 'Quitar animación', i: 'trash', c: 'animRemove', dis: () => !lastAnim() }],
      ] }] },
    ],
    Presentar: [
      { cap: 'Iniciar presentación con diapositivas', gi: 'present', items: [
        { l: 'Desde el principio', i: 'present', c: 'showFromStart', k: 'F5' },
        { l: 'Desde la diapositiva actual', i: 'playFrom', c: 'showFromCurrent', k: 'Mayús+F5' },
        { l: 'Vista Moderador', i: 'presenter', c: 'showPresenter', k: 'Alt+F5' },
        { l: 'Presentación personalizada', i: 'slides', drop: () => { const cs = A().deck.data.customShows; return cs.map((x) => ({ label: x.name, action: run('showCustom', x.id) })).concat(cs.length ? ['-'] : [], [{ label: 'Presentaciones personalizadas…', action: run('customShows') }]); } },
      ] },
      { cap: 'Configurar', gi: 'gear', items: [
        { l: 'Configurar presentación', i: 'gear', c: 'setupShow' },
        { l: 'Ocultar diapositiva', i: 'hide', c: 'hideSlide', on: () => !!(slideNow() && slideNow().hidden) },
        { l: 'Ensayar intervalos', i: 'rehearse', c: 'rehearse' },
        { stack: [
          { l: 'Usar intervalos', chk: () => A().deck.data.show.useTimings !== false, c: 'toggleShowOpt', a: 'useTimings' },
          { l: 'Mostrar controles multimedia', chk: () => A().deck.data.show.mediaControls !== false, c: 'toggleShowOpt', a: 'mediaControls' },
          { l: 'Reproducir narraciones', chk: () => A().deck.data.show.narration !== false, c: 'toggleShowOpt', a: 'narration' },
        ] },
      ] },
      { cap: 'Subtítulos', gi: 'cc', items: [
        { l: 'Subtítulos', i: 'cc', c: 'toggleShowOpt', a: 'captions', on: () => !!A().deck.data.show.captions, t: 'Muestra en la presentación lo que dices (reconocimiento de voz del navegador)' },
        { stack: [
          { l: 'Idioma de los subtítulos', i: 'globe', drop: () => [['es-ES', 'Español (España)'], ['es-MX', 'Español (México)'], ['en-US', 'Inglés'], ['fr-FR', 'Francés'], ['de-DE', 'Alemán'], ['pt-BR', 'Portugués'], ['it-IT', 'Italiano']].map(([v, n]) => ({ label: n, checked: A().deck.data.show.lang === v, action: run('captionLang', v) })) },
        ] },
      ] },
      { cap: 'Entrenador', gi: 'coach', items: [
        { l: 'Ensayar con el entrenador', i: 'coach', c: 'coach', t: 'Practica en voz alta: ritmo, muletillas y tiempo por diapositiva' },
      ] },
    ],
    Revisar: [
      { cap: 'Revisión', gi: 'spell', items: [
        { l: 'Ortografía', i: 'spell', c: 'spelling', on: () => !!A().prefs.spell, t: 'Subraya las faltas de ortografía mientras escribes (corrector del navegador)' },
        { l: 'Estadísticas', i: 'stats', c: 'stats' },
      ] },
      { cap: 'Accesibilidad', gi: 'a11y', items: [
        { l: 'Comprobar accesibilidad', i: 'a11y', c: 'a11yCheck', on: () => PR.panels.isOpen('a11y') },
        { l: 'Texto alternativo', i: 'altText', c: 'altText', dis: noSel },
      ] },
      { cap: 'Idioma', gi: 'translate', items: [
        { l: 'Traducir', i: 'translate', drop: () => [['inglés', 'Inglés'], ['francés', 'Francés'], ['alemán', 'Alemán'], ['portugués', 'Portugués'], ['italiano', 'Italiano'], ['catalán', 'Catalán'], ['español', 'Español']].map(([v, n]) => ({ label: n, action: run('aiTranslate', v) })) },
        { l: 'Leer en voz alta', i: 'speak', c: 'readAloud', on: () => !!(window.speechSynthesis && window.speechSynthesis.speaking) },
      ] },
      { cap: 'Comentarios', gi: 'comment', items: [
        { l: 'Nuevo comentario', i: 'comment', c: 'newComment' },
        { stack: [
          { l: 'Anterior', i: 'up', c: 'commentNav', a: -1 },
          { l: 'Siguiente', i: 'down', c: 'commentNav', a: 1 },
          { l: 'Mostrar comentarios', i: 'comment', c: 'comments', on: () => PR.panels.isOpen('comments') },
        ] },
        { l: 'Eliminar', i: 'trash', drop: () => [{ label: 'Eliminar los comentarios de esta diapositiva', action: run('deleteComments', 'slide') }, { label: 'Eliminar todos los comentarios', action: run('deleteComments', 'all') }] },
      ] },
      { cap: 'Proteger', gi: 'lock', items: [{ l: 'Inspeccionar', i: 'search', c: 'inspect', t: 'Busca y quita notas, comentarios y datos personales antes de compartir' }] },
    ],
    Vista: [
      { cap: 'Vistas de presentación', gi: 'slides', items: [
        { l: 'Normal', i: 'slides', fn: () => A().setView('normal'), on: () => A().view === 'normal' },
        { l: 'Vista Esquema', i: 'outlineView', fn: () => A().setView('outline'), on: () => A().view === 'outline' },
        { l: 'Clasificador', i: 'sorter', fn: () => A().setView('sorter'), on: () => A().view === 'sorter' },
        { l: 'Página de notas', i: 'notesPage', fn: () => A().setView('notes'), on: () => A().view === 'notes' },
        { l: 'Vista de lectura', i: 'reading', fn: () => A().setView('reading') },
      ] },
      { cap: 'Vistas patrón', gi: 'master', items: [{ l: 'Patrón de diapositivas', i: 'master', fn: () => A().setView('master'), on: () => A().view === 'master' }] },
      { cap: 'Mostrar', gi: 'grid', items: [{ stack: [
        { l: 'Regla', chk: prefOn('ruler'), c: 'togglePref', a: 'ruler' },
        { l: 'Cuadrícula', chk: prefOn('grid'), c: 'togglePref', a: 'grid' },
        { l: 'Guías', chk: prefOn('guides'), c: 'togglePref', a: 'guides' },
      ] }, { stack: [
        { l: 'Ajustar a la cuadrícula', chk: prefOn('snap'), c: 'togglePref', a: 'snap' },
        { l: 'Guías inteligentes', chk: prefOn('smart'), c: 'togglePref', a: 'smart' },
        { l: 'Notas', chk: prefOn('notes'), c: 'toggleNotes' },
      ] }] },
      { cap: 'Zoom', gi: 'zoomIn', items: [
        { l: 'Zoom', i: 'zoomIn', c: 'zoomDialog' },
        { l: 'Ajustar a la ventana', i: 'fitPage', fn: () => A().setZoom('fit') },
      ] },
      { cap: 'Color', gi: 'fill', items: [{ stack: [
        { l: 'Color', i: 'fill', fn: () => { if (A().prefs.gray) A().run('togglePref', 'gray'); }, on: () => !A().prefs.gray },
        { l: 'Escala de grises', i: 'dim', c: 'togglePref', a: 'gray', on: prefOn('gray') },
        { l: 'Modo oscuro', i: 'moon', c: 'darkMode', on: prefOn('dark') },
      ] }] },
      { cap: 'Ventana', gi: 'sidebar', items: [{ stack: [
        { l: 'Miniaturas', chk: prefOn('thumbs'), c: 'togglePref', a: 'thumbs' },
        { l: 'Panel de selección', i: 'selectPane', c: 'selectPane', on: () => PR.panels.isOpen('sel') },
        { l: 'Pantalla completa', i: 'fullscreen', c: 'fullscreen' },
      ] }] },
    ],
    IA: [
      { cap: 'Crear', gi: 'sparkle', items: [
        { l: 'Crear presentación', i: 'sparkle', c: 'aiCreateDeck', t: 'Escribe un tema o pega un texto: la IA propone un esquema que puedes revisar antes de crear las diapositivas' },
        { l: 'Nueva diapositiva sobre…', i: 'slideNew', c: 'aiNewSlide' },
        { stack: [
          { l: 'Agenda', i: 'agenda', c: 'aiAgenda' },
          { l: 'Resumen', i: 'summary', c: 'aiSummary' },
          { l: 'Cuestionario', i: 'quiz', c: 'aiQuiz' },
        ] },
      ] },
      { cap: 'Mejorar el texto', gi: 'wand', items: [
        { l: 'Reescribir', i: 'wand', drop: () => [['formal', 'Más formal'], ['simple', 'Más sencillo'], ['short', 'Más corto'], ['long', 'Más detallado'], ['persuasive', 'Más persuasivo'], ['bullets', 'En viñetas'], ['fix', 'Corregir ortografía y gramática']].map(([v, n]) => ({ label: n, action: run('aiRewrite', v) })) },
        { stack: [
          { l: 'Títulos', i: 'caseAa', c: 'aiTitles', t: 'Propone títulos más claros para las diapositivas' },
          { l: 'Traducir presentación', i: 'translate', drop: () => [['inglés', 'Inglés'], ['francés', 'Francés'], ['alemán', 'Alemán'], ['portugués', 'Portugués'], ['italiano', 'Italiano'], ['español', 'Español']].map(([v, n]) => ({ label: n, action: run('aiTranslate', v) })) },
          { l: 'Texto alternativo', i: 'altText', c: 'aiAltText', t: 'Describe las imágenes para lectores de pantalla' },
        ] },
      ] },
      { cap: 'Orador', gi: 'note', items: [
        { l: 'Notas del orador', i: 'note', c: 'aiNotes', t: 'Escribe las notas de la diapositiva actual o de todas' },
        { l: 'Entrenador', i: 'coach', c: 'aiCoach', t: 'Revisa la presentación y te da consejos para presentarla' },
      ] },
      { cap: 'Diseño', gi: 'designer', items: [
        { l: 'Diseñar con IA', i: 'designer', c: 'aiDesign', t: 'Elige el diseño, el tema y la distribución más adecuados para el contenido' },
      ] },
      { cap: 'Asistente', gi: 'sparkle', items: [
        { l: 'Abrir el asistente', i: 'sparkle', c: 'aiPanel', on: () => PR.panels.isOpen('ai') },
        { l: 'Configuración', i: 'gear', c: 'aiSettings' },
      ] },
    ],
    Ayuda: [
      { cap: 'Ayuda', gi: 'help', items: [
        { l: 'Guía rápida', i: 'book', c: 'help', k: 'F1' },
        { l: 'Atajos de teclado', i: 'keyboard', c: 'shortcuts' },
        { l: 'Buscar órdenes', i: 'command', c: 'palette', k: 'Alt+Q' },
        { l: 'Novedades', i: 'star', c: 'whatsNew' },
        { l: 'Acerca de', i: 'info', c: 'about' },
      ] },
    ],
    // ---------------------------------------------------- contextuales
    Forma: [
      { cap: 'Insertar formas', gi: 'shapes', items: [G.shapes(4), { stack: [
        { l: 'Cambiar forma', i: 'shapes', drop: () => galleryMenu(Object.assign({}, G.shapes().gal, { items: () => shapeTiles('changeShape').filter((x) => x.title || !['line', 'arrowLine', 'dblArrowLine', 'elbow', 'curve', 'freeform', 'scribble'].includes(x.key)) })), dis: noSel },
        { l: 'Cuadro de texto', i: 'textbox', c: 'tool', a: { kind: 'shape', shape: 'textbox' } },
        { l: 'Combinar formas', i: 'merge', drop: () => [['union', 'Unión'], ['combine', 'Combinar'], ['fragment', 'Fragmentar'], ['intersect', 'Intersecar'], ['subtract', 'Restar']].map(([v, n]) => ({ label: n, action: run('mergeShapes', v) })), dis: () => A().sel.length < 2 },
      ] }] },
      { cap: 'Estilos de forma', gi: 'wand', pri: 1, launch: { l: 'Formato de forma', c: 'formatPane' }, items: [
        G.quick,
        { stack: [
          { l: 'Relleno de forma', i: 'shapeFill', pick: 'fill', dis: noSel },
          { l: 'Contorno de forma', i: 'shapeLine', pick: 'line', dis: noSel },
          { l: 'Efectos de forma', i: 'effects', drop: () => M.effects('shape'), dis: noSel },
        ] },
      ] },
      { cap: 'Estilos de WordArt', gi: 'wordart', launch: { l: 'Formato de texto', c: 'formatPane', a: 'text' }, items: [
        { l: 'Estilos rápidos', i: 'wordart', drop: () => galleryMenu(G.wordart.gal), dis: noSel },
        { stack: [
          { l: 'Relleno de texto', i: 'textFill', pick: 'tfill', dis: noSel },
          { l: 'Contorno de texto', i: 'textOutline', pick: 'tline', dis: noSel },
          { l: 'Efectos de texto', i: 'textEffects', drop: () => M.effects('text'), dis: noSel },
        ] },
      ] },
      { cap: 'Accesibilidad', gi: 'altText', items: [{ l: 'Texto alternativo', i: 'altText', c: 'altText', dis: noSel }] },
      { cap: 'Organizar', gi: 'arrange', items: [{ stack: [
        { l: 'Traer adelante', i: 'forward', c: 'zorder', a: 'forward', split: () => [{ label: 'Traer adelante', icon: 'forward', action: run('zorder', 'forward') }, { label: 'Traer al frente', icon: 'front', action: run('zorder', 'front') }], dis: noSel },
        { l: 'Enviar atrás', i: 'backward', c: 'zorder', a: 'backward', split: () => [{ label: 'Enviar atrás', icon: 'backward', action: run('zorder', 'backward') }, { label: 'Enviar al fondo', icon: 'back', action: run('zorder', 'back') }], dis: noSel },
        { l: 'Panel de selección', i: 'selectPane', c: 'selectPane' },
      ] }, { stack: [
        { l: 'Alinear', i: 'objL', drop: M.align, dis: noSel },
        { l: 'Agrupar', i: 'group', drop: () => [{ label: 'Agrupar', icon: 'group', action: run('group'), disabled: A().sel.length < 2 }, { label: 'Desagrupar', icon: 'ungroup', action: run('ungroup'), disabled: !(one() && one().type === 'group') }, { label: 'Reagrupar', action: run('regroup'), disabled: !A().lastGroup }], dis: noSel },
        { l: 'Girar', i: 'rotate', drop: M.rotate, dis: noSel },
      ] }] },
      { cap: 'Tamaño', gi: 'slideSize', launch: { l: 'Tamaño y posición', c: 'formatPane', a: 'size' }, items: [{ rows: [[sizeField('h', 'Alto')], [sizeField('w', 'Ancho')]] }] },
    ],
    Imagen: [
      { cap: 'Ajustar', gi: 'wand', items: [
        { l: 'Quitar fondo', i: 'eraser', c: 'removeBg', t: 'Quita el color de fondo uniforme (el de los bordes) y lo vuelve transparente' },
        { stack: [
          { l: 'Correcciones', i: 'sparkle', drop: () => [-40, -20, 0, 20, 40].map((b) => ({ label: 'Brillo ' + (b > 0 ? '+' : '') + b + ' %', action: run('picAdj', { br: b }) })).concat(['-'], [-40, -20, 0, 20, 40].map((c) => ({ label: 'Contraste ' + (c > 0 ? '+' : '') + c + ' %', action: run('picAdj', { ct: c }) })), ['-', { label: 'Nitidez y más opciones…', action: run('formatPane', 'picture') }]) },
          { l: 'Color', i: 'fill', drop: () => [['Saturación 0 %', { sat: 0 }], ['Saturación 66 %', { sat: 66 }], ['Saturación 100 %', { sat: 100 }], ['Saturación 200 %', { sat: 200 }], '-', ['Escala de grises', { gray: true }], ['Sepia', { sepia: true }], ['Decolorar', { wash: true }], ['Blanco y negro', { bw: true }], ['Más cálido', { temp: 30 }], ['Más frío', { temp: -30 }], '-'].map((x) => (x === '-' ? '-' : { label: x[0], action: run('picAdj', x[1]) })).concat(['acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6'].map((c, i) => ({ label: 'Volver a colorear: énfasis ' + (i + 1), swatch: TH.color(c, A().deck.theme), action: run('picAdj', { tint: c }) })), ['-', { label: 'Sin cambio de color', action: run('picAdj', { gray: null, sepia: null, wash: null, bw: null, tint: null, sat: null, temp: null }) }]) },
          { l: 'Efectos artísticos', i: 'paint', drop: () => [['Ninguno', { blur: null, invert: null }], ['Desenfoque', { blur: 3 }], ['Desenfoque intenso', { blur: 8 }], ['Negativo', { invert: true }]].map(([n, v]) => ({ label: n, action: run('picAdj', v) })) },
        ] },
        { stack: [
          { l: 'Transparencia', i: 'dim', drop: () => [0, 15, 30, 50, 65, 80].map((v) => ({ label: v + ' %', action: run('picAlpha', 1 - v / 100) })) },
          { l: 'Comprimir imágenes', i: 'download', c: 'compressImages' },
          { l: 'Cambiar imagen', i: 'image', c: 'changePicture' },
        ] },
        { l: 'Restablecer imagen', i: 'reset', c: 'resetPicture' },
      ] },
      { cap: 'Estilos de imagen', gi: 'image', pri: 1, launch: { l: 'Formato de imagen', c: 'formatPane', a: 'picture' }, items: [
        G.picStyles,
        { stack: [
          { l: 'Borde de imagen', i: 'shapeLine', pick: 'line' },
          { l: 'Efectos de imagen', i: 'effects', drop: () => M.effects('shape') },
          { l: 'Texto alternativo', i: 'altText', c: 'altText' },
        ] },
      ] },
      { cap: 'Organizar', gi: 'arrange', items: [{ stack: [
        { l: 'Traer adelante', i: 'forward', c: 'zorder', a: 'forward' },
        { l: 'Enviar atrás', i: 'backward', c: 'zorder', a: 'backward' },
        { l: 'Alinear', i: 'objL', drop: M.align },
      ] }] },
      { cap: 'Tamaño', gi: 'crop', launch: { l: 'Tamaño y posición', c: 'formatPane', a: 'size' }, items: [
        { l: 'Recortar', i: 'crop', c: 'crop', on: () => !!PR.editor.crop, split: () => [
          { label: 'Recortar', icon: 'crop', action: run('crop') },
          { label: 'Recortar a la forma', icon: 'shapes', sub: () => ['rect', 'roundRect', 'ellipse', 'triangle', 'diamond', 'hexagon', 'octagon', 'star5', 'heart', 'cloud', 'snip1Rect', 'round2SameRect'].filter((id) => PR.shapes.has(id)).map((id) => ({ label: PR.shapes.name(id), action: run('cropShape', id) })) },
          { label: 'Relación de aspecto', sub: () => [['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16], ['3:2', 1.5]].map(([n, v]) => ({ label: n, action: run('cropAspect', v) })) },
          '-',
          { label: 'Rellenar', action: run('cropFit', 'fill') },
          { label: 'Ajustar', action: run('cropFit', 'fit') },
        ] },
        { rows: [[sizeField('h', 'Alto')], [sizeField('w', 'Ancho')]] },
      ] },
    ],
    Tabla: [
      { cap: 'Opciones de estilo de tabla', gi: 'headerRow', items: [{ stack: [
        { l: 'Fila de encabezado', chk: () => tblSt().hdr, c: 'tableOpt', a: 'hdr' },
        { l: 'Fila de totales', chk: () => tblSt().tot, c: 'tableOpt', a: 'tot' },
        { l: 'Filas con bandas', chk: () => tblSt().band, c: 'tableOpt', a: 'band' },
      ] }, { stack: [
        { l: 'Primera columna', chk: () => tblSt().first, c: 'tableOpt', a: 'first' },
        { l: 'Última columna', chk: () => tblSt().last, c: 'tableOpt', a: 'last' },
        { l: 'Columnas con bandas', chk: () => tblSt().bandCol, c: 'tableOpt', a: 'bandCol' },
      ] }] },
      { cap: 'Estilos de tabla', gi: 'table', pri: 1, items: [
        G.tables,
        { stack: [
          { l: 'Sombreado', i: 'cellColor', pick: 'cell' },
          { l: 'Bordes', i: 'borders', drop: () => [['all', 'Todos los bordes', 'borders'], ['outside', 'Bordes externos'], ['inside', 'Bordes internos'], ['top', 'Borde superior'], ['bottom', 'Borde inferior'], ['left', 'Borde izquierdo'], ['right', 'Borde derecho'], ['none', 'Sin borde', 'noBorders']].map(([v, n, ic]) => ({ label: n, icon: ic, action: run('cellBorders', v) })).concat(['-', { label: 'Color del borde', sub: () => ['tx1', 'acc1', 'acc2', 'bg1', '#7f7f7f', '#000000'].map((c) => ({ label: TH.colorName(c), swatch: TH.color(c, A().deck.theme) || c, action: () => { A().tableBorder = Object.assign({}, A().tableBorder, { c }); } })) }, { label: 'Grosor del borde', sub: () => [0.5, 1, 1.5, 2.25, 3].map((w) => ({ label: PR.fmtNum(w, 2) + ' pt', action: () => { A().tableBorder = Object.assign({}, A().tableBorder, { w }); } })) }]) },
        ] },
      ] },
    ],
    'Disposición': [
      { cap: 'Tabla', gi: 'table', items: [{ l: 'Seleccionar', i: 'selectAll', drop: () => [{ label: 'Seleccionar celda', action: run('tableSelect', 'cell') }, { label: 'Seleccionar columna', action: run('tableSelect', 'col') }, { label: 'Seleccionar fila', action: run('tableSelect', 'row') }, { label: 'Seleccionar tabla', action: run('tableSelect', 'table') }] }] },
      { cap: 'Filas y columnas', gi: 'rowAdd', items: [
        { l: 'Eliminar', i: 'rowDel', drop: () => [{ label: 'Eliminar columnas', icon: 'colDel', action: run('tableDel', 'col') }, { label: 'Eliminar filas', icon: 'rowDel', action: run('tableDel', 'row') }, { label: 'Eliminar tabla', icon: 'trash', action: run('delete') }] },
        { stack: [
          { l: 'Insertar arriba', i: 'rowAbove', c: 'tableIns', a: 'above' },
          { l: 'Insertar debajo', i: 'rowBelow', c: 'tableIns', a: 'below' },
        ] },
        { stack: [
          { l: 'Insertar a la izquierda', i: 'colLeft', c: 'tableIns', a: 'left' },
          { l: 'Insertar a la derecha', i: 'colRight', c: 'tableIns', a: 'right' },
        ] },
      ] },
      { cap: 'Combinar', gi: 'merge', items: [{ stack: [
        { l: 'Combinar celdas', i: 'merge', c: 'tableMerge' },
        { l: 'Dividir celdas', i: 'split', c: 'tableSplit' },
      ] }] },
      { cap: 'Tamaño de celda', gi: 'distribute', items: [{ rows: [
        [{ l: 'Alto de fila', inp: { get: () => { const x = tblCell(); return x ? PR.toUnit(x.el.tbl.rows[x.r].h) + ' ' + PR.unitLabel() : ''; }, set: (v) => A().run('tableSize', { k: 'row', v }) }, w: 80, i: 'up' }],
        [{ l: 'Ancho de columna', inp: { get: () => { const x = tblCell(); return x ? PR.toUnit(x.el.tbl.cols[x.c]) + ' ' + PR.unitLabel() : ''; }, set: (v) => A().run('tableSize', { k: 'col', v }) }, w: 80, i: 'right' }],
        [{ l: 'Distribuir filas', i: 'distV', c: 'tableDistribute', a: 'rows' }, { l: 'Distribuir columnas', i: 'distH', c: 'tableDistribute', a: 'cols' }],
      ] }] },
      { cap: 'Alineación', gi: 'alignC', items: [{ rows: [
        [{ l: 'Alinear a la izquierda', i: 'alignL', c: 'align', a: 'l', on: () => S().al === 'l' }, { l: 'Centrar', i: 'alignC', c: 'align', a: 'c', on: () => S().al === 'c' }, { l: 'Alinear a la derecha', i: 'alignR', c: 'align', a: 'r', on: () => S().al === 'r' }],
        [{ l: 'Alinear arriba', i: 'valignT', c: 'valign', a: 't', on: () => S().va === 't' }, { l: 'Centrar verticalmente', i: 'valignM', c: 'valign', a: 'm', on: () => S().va === 'm' }, { l: 'Alinear abajo', i: 'valignB', c: 'valign', a: 'b', on: () => S().va === 'b' }],
        [{ l: 'Márgenes de celda', i: 'pageSetup', drop: () => [['Normal', [7.2, 3.6, 7.2, 3.6]], ['Ninguno', [0, 0, 0, 0]], ['Estrecho', [3.6, 1.8, 3.6, 1.8]], ['Ancho', [14.4, 7.2, 14.4, 7.2]]].map(([n, v]) => ({ label: n, action: run('cellMargins', v) })) }],
      ] }] },
      { cap: 'Organizar', gi: 'arrange', items: [{ stack: [
        { l: 'Traer adelante', i: 'forward', c: 'zorder', a: 'forward' },
        { l: 'Enviar atrás', i: 'backward', c: 'zorder', a: 'backward' },
        { l: 'Alinear', i: 'objL', drop: M.align },
      ] }] },
    ],
    'Gráfico': [
      { cap: 'Diseños de gráfico', gi: 'chart', items: [
        { l: 'Agregar elemento de gráfico', i: 'plus', drop: () => { const ch = (one() || {}).chart || {}; return [
          { label: 'Título del gráfico', checked: !!ch.title, action: run('chartOpt', { title: ch.title ? '' : 'Título del gráfico' }) },
          { label: 'Etiquetas de datos', checked: !!ch.labels, action: run('chartOpt', { labels: !ch.labels }) },
          { label: 'Líneas de cuadrícula', checked: ch.grid !== false, action: run('chartOpt', { grid: ch.grid === false }) },
          { label: 'Marcadores', checked: !!ch.markers, action: run('chartOpt', { markers: !ch.markers }) },
          { label: 'Leyenda', sub: () => [['none', 'Ninguna'], ['r', 'Derecha'], ['t', 'Arriba'], ['l', 'Izquierda'], ['b', 'Abajo']].map(([v, n]) => ({ label: n, checked: (ch.legend || 'b') === v, action: run('chartOpt', { legend: v }) })) },
        ]; } },
        { l: 'Cambiar colores', i: 'fill', drop: () => [['Colores del tema', null], ['Monocromático 1', 'acc1'], ['Monocromático 2', 'acc2'], ['Monocromático 3', 'acc3'], ['Monocromático 4', 'acc4'], ['Monocromático 5', 'acc5'], ['Monocromático 6', 'acc6']].map(([n, v]) => ({ label: n, swatch: v ? TH.color(v, A().deck.theme) : null, action: run('chartColors', v) })) },
      ] },
      { cap: 'Datos', gi: 'table', items: [
        { l: 'Editar datos', i: 'table', c: 'chartData' },
        { l: 'Cambiar entre filas y columnas', i: 'convert', c: 'chartSwap' },
      ] },
      { cap: 'Tipo', gi: 'chart', items: [{ l: 'Cambiar tipo de gráfico', i: 'chart', drop: M.chartKinds }] },
    ],
    Multimedia: [
      { cap: 'Vista previa', gi: 'play', items: [{ l: 'Reproducir', i: 'play', c: 'mediaPlay' }] },
      { cap: 'Edición', gi: 'crop', items: [{ l: 'Recortar', i: 'crop', c: 'mediaTrim', t: 'Elige el inicio y el final de la reproducción' }] },
      { cap: 'Opciones', gi: 'gear', items: [{ rows: [
        [{ l: 'Inicio', drop: () => [['click', 'Al hacer clic'], ['auto', 'Automáticamente']].map(([v, n]) => ({ label: n, checked: ((one() || {}).startMode || 'click') === v, action: run('mediaOpt', { startMode: v }) })), txt: () => (((one() || {}).startMode || 'click') === 'auto' ? 'Automáticamente' : 'Al hacer clic'), w: 140 }],
        [{ l: 'Repetir hasta que se detenga', chk: () => !!(one() || {}).loop, c: 'mediaToggle', a: 'loop' }, { l: 'Silenciar', chk: () => !!(one() || {}).mute, c: 'mediaToggle', a: 'mute' }],
        [{ l: 'Ocultar durante la presentación', chk: () => !!(one() || {}).hideShow, c: 'mediaToggle', a: 'hideShow' }, { l: 'Reproducir en todas las diapositivas', chk: () => !!(one() || {}).across, c: 'mediaToggle', a: 'across' }],
      ] }] },
      { cap: 'Póster', gi: 'image', items: [{ l: 'Marco del póster', i: 'image', drop: () => [{ label: 'Fotograma actual', action: run('posterFrame', 'current') }, { label: 'Imagen desde archivo…', action: run('posterFrame', 'file') }, { label: 'Restablecer', action: run('posterFrame', null) }] }] },
    ],
    'Patrón': [
      { cap: 'Editar tema', gi: 'theme', items: [
        { l: 'Temas', i: 'theme', drop: () => galleryMenu(G.themes.gal) },
        { stack: [
          { l: 'Colores', i: 'fill', drop: () => TH.COLORS.map((cs) => ({ label: cs.n, html: colorsTile(cs), checked: A().deck.theme.colorsId === cs.id, action: run('themeColors', cs.id) })), menuCls: 'colors-menu' },
          { l: 'Fuentes', i: 'caseAa', drop: () => TH.FONTS.map((fs) => ({ label: fs.n + ' · ' + fs.mj + ' / ' + fs.mn, checked: A().deck.theme.fontsId === fs.id, action: run('themeFonts', fs.id) })), menuCls: 'font-menu' },
          { l: 'Estilos de fondo', i: 'background', drop: () => galleryMenu({ id: 'bgs', cols: 4, tile: 'bg', items: () => TH.BG_STYLES.map((b, i) => ({ key: 'b' + i, label: b.n, html: bgTile(b), action: run('bgStyle', i) })) }) },
        ] },
      ] },
      { cap: 'Fondo', gi: 'background', items: [{ l: 'Formato del fondo', i: 'background', c: 'formatBackground' }, { l: 'Encabezado y pie', i: 'footer', c: 'headerFooter' }] },
      { cap: 'Tamaño', gi: 'slideSize', items: [{ l: 'Tamaño de diapositiva', i: 'slideSize', drop: () => TH.SIZES.map((z) => ({ label: z.n, checked: A().deck.size.id === z.id, action: run('slideSize', z.id) })).concat(['-', { label: 'Tamaño personalizado…', action: run('slideSizeDialog') }]) }] },
      { cap: 'Cerrar', gi: 'close', items: [{ l: 'Cerrar vista Patrón', i: 'close', fn: () => A().setView('normal') }] },
    ],
  });
  const tblSt = () => { const e = one(); return (e && e.tbl && e.tbl.st) || {}; };
  const tblCell = () => {
    const e = one();
    if (!e || e.type !== 'table') return null;
    const te = PR.textedit.active;
    if (te && te.id === e.id && te.cell) return { el: e, r: te.cell[0], c: te.cell[1] };
    const cs = A().cellSel;
    if (cs && cs.id === e.id) return { el: e, r: cs.r0, c: cs.c0 };
    return { el: e, r: 0, c: 0 };
  };

  // galería como menú emergente (cuadrícula de muestras)
  function galleryMenu(gal, cmdOverride) {
    const ui = PR.ui, h = ui.h;
    const box = h('div.gal-pop.galp-' + (gal.tile || 'icon'));
    for (const it of gal.items()) {
      if (it.title) { box.appendChild(h('div.gal-title', it.title)); continue; }
      const b = h('button.gal-tile' + (it.on ? '.on' : ''), { type: 'button', title: it.label, 'aria-label': it.label });
      if (it.html) b.innerHTML = it.html; else b.appendChild(ui.icon(it.icon || 'more', 20));
      if (gal.tile === 'icon' || gal.tile === 'anim') { if (!it.html) b.appendChild(h('span.gal-lbl', it.label)); }
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        ui.closePopups();
        if (cmdOverride) A().run(cmdOverride, gal.items().filter((x) => !x.title).indexOf(it));
        else it.action();
        setTimeout(() => PR.ribbon.update(), 0);
      });
      box.appendChild(b);
    }
    if (gal.more) { box.appendChild(h('div.gal-title')); for (const m of gal.more()) box.appendChild(h('button.cp-auto', { type: 'button', onclick: () => { ui.closePopups(); m.action(); } }, m.label)); }
    return box;
  }

  const CONTEXT = ['Forma', 'Imagen', 'Tabla', 'Disposición', 'Gráfico', 'Multimedia', 'Patrón'];
  const LABELS = { Presentar: 'Presentación con diapositivas', Forma: 'Formato de forma', Imagen: 'Formato de imagen', Tabla: 'Diseño de tabla', 'Disposición': 'Disposición', 'Gráfico': 'Diseño de gráfico', Multimedia: 'Reproducción', 'Patrón': 'Patrón de diapositivas', IA: 'IA' };

  PR.ribbon = {
    current: 'Inicio', live: [], rendered: null, CONTEXT, LABELS, M, G, galleryMenu,
    TABS_ORDER: ['Archivo', 'Inicio', 'Insertar', 'Dibujar', 'Diseño', 'Transiciones', 'Animaciones', 'Presentar', 'Revisar', 'Vista', 'IA', 'Ayuda'],
    get el() { return C().els.ribbon; },
    show(name) {
      const E = C().els, tabs = TABS();
      if (!tabs[name]) name = 'Inicio';
      this.current = name;
      for (const b of E.menubar.querySelectorAll('[data-tab]')) b.classList.toggle('tab-on', b.dataset.tab === name);
      this.bindOnce();
      if (this.rendered !== name) this.render(tabs[name]); else this.update();
    },
    bindOnce() {
      if (this._bound) return;
      this._bound = true;
      const el = this.el;
      el.addEventListener('wheel', (e) => {
        if (e.target.closest && e.target.closest('.rb-gal')) return;
        if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        el.scrollLeft += e.deltaY;
        e.preventDefault();
      }, { passive: false });
      let lastW = el.clientWidth;
      const refit = PR.debounce(() => {
        if (el.hidden || Math.abs(el.clientWidth - lastW) < 2) return;
        lastW = el.clientWidth;
        this.render(TABS()[this.current]);
      }, 150);
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(refit).observe(el);
      else window.addEventListener('resize', refit);
    },
    render(groups) {
      const el = this.el;
      this.live = [];
      this.rendered = this.current;
      this.themeKey = this.key();
      this.groups = groups;
      el.replaceChildren(...groups.map((g) => (g.el = this.group(g))));
      el.setAttribute('aria-label', 'Botones de la pestaña ' + (LABELS[this.current] || this.current));
      this.fit();
      el.scrollLeft = 0;
      this.update();
    },
    key() { const d = A().deck; return d ? JSON.stringify([d.theme.colors, d.theme.fonts, d.theme.id, d.size.w, d.size.h]) : ''; },
    fit() {
      const el = this.el;
      if (window.matchMedia('(max-width: 720px)').matches) return;
      const fits = () => el.scrollWidth <= el.clientWidth + 1;
      const order = this.groups.map((g, i) => ({ g, i })).sort((x, y) => (x.g.pri || 0) - (y.g.pri || 0) || y.i - x.i);
      const folded = [];
      for (const { g } of order) {
        if (fits()) break;
        if (g.el.offsetWidth > 96) { this.fold(g); folded.push(g); }
      }
      for (let k = folded.length - 2; k >= 0; k--) { this.unfold(folded[k]); if (!fits()) this.fold(folded[k]); }
    },
    unfold(g) { g.el.replaceWith(g.full); g.el = g.full; this.live.push(...g.lost); },
    fold(g) {
      const ui = PR.ui, h = ui.h, old = g.el;
      g.full = old;
      g.lost = this.live.filter((x) => old.contains(x.el));
      this.live = this.live.filter((x) => !old.contains(x.el));
      const b = h('button.rb-btn.rb-l.rb-folded', { type: 'button', title: g.cap + ': todas sus opciones', 'aria-label': g.cap, 'aria-haspopup': 'true' }, ui.icon(g.gi || this.firstIcon(g), 24), h('span.rb-lbl', g.cap), h('span.rb-caret', ui.icon('down', 9)));
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', () => { C().computeState(); stamp++; ui.menu(this.menuOf(g, b), b); });
      g.el = h('div.rb-group.rb-group-folded', { role: 'group', 'aria-label': g.cap }, h('div.rb-body', b), h('div.rb-cap', h('span', ' ')));
      old.replaceWith(g.el);
    },
    firstIcon(g) {
      for (const e of g.items) {
        const list = e.stack || (e.rows ? [].concat(...e.rows) : [e]);
        const it = list.find((x) => x.i);
        if (it) return it.i;
      }
      return 'more';
    },
    menuOf(g, at) {
      const out = [];
      for (const e of g.items) {
        if (e.stack) e.stack.forEach((it) => out.push(this.menuItem(it, at)));
        else if (e.rows) e.rows.forEach((row, k) => { if (k) out.push('-'); row.forEach((it) => out.push(this.menuItem(it, at))); });
        else if (e.gal) out.push({ label: g.cap + '…', icon: g.gi, action: () => setTimeout(() => PR.ui.popup(galleryMenu(e.gal), at), 0) });
        else out.push(this.menuItem(e, at));
      }
      if (g.launch) out.push('-', { label: g.launch.l + '…', icon: 'launch', action: () => A().run(g.launch.c, g.launch.a) });
      return out;
    },
    menuItem(it, at) {
      const later = (f) => () => setTimeout(f, 0);
      if (it.inp) return { label: it.l + ': ' + it.inp.get(), icon: it.i, action: later(async () => { const v = await PR.ui.prompt(it.l, it.inp.get()); if (v != null) it.inp.set(v); }) };
      const m = { label: it.txt ? it.l + ': ' + it.txt() : it.l, icon: it.i, key: it.k, hint: it.t, checked: it.on ? !!it.on() : it.chk ? !!it.chk() : false, disabled: it.dis ? !!it.dis() : false };
      if (it.drop) m.sub = () => it.drop();
      else if (it.split) m.sub = () => [{ label: it.l, icon: it.i, key: it.k, action: () => this.exec(it) }, '-'].concat(it.split());
      else if (it.grid) m.action = later(() => PR.ui.popup(C().tableGrid(), at));
      else if (it.pick) m.action = later(() => this.picker(it.pick, at));
      else m.action = () => this.exec(it);
      return m;
    },
    group(g) {
      const ui = PR.ui, h = ui.h;
      const body = h('div.rb-body');
      for (const e of g.items) {
        if (e.stack) body.appendChild(h('div.rb-stack', e.stack.map((it) => this.button(it, 's'))));
        else if (e.rows) body.appendChild(h('div.rb-rows', e.rows.map((row) => h('div.rb-row', row.map((it) => this.button(it, row.length > 2 || it.i && !it.inp && !it.chk && !it.txt && row.length > 1 ? 'i' : 's'))))));
        else if (e.gal) body.appendChild(this.gallery(e));
        else body.appendChild(this.button(e, 'l'));
      }
      const cap = h('div.rb-cap', h('span', g.cap));
      if (g.launch) {
        const lb = h('button.rb-launch', { type: 'button', title: g.launch.l, 'aria-label': g.launch.l }, ui.icon('launch', 11));
        this.bind(lb, g.launch, true);
        cap.appendChild(lb);
      }
      return h('div.rb-group', { role: 'group', 'aria-label': g.cap }, body, cap);
    },
    tip(it) { return it.l + (it.k ? ' (' + it.k + ')' : '') + (it.t ? '. ' + it.t : ''); },
    // galería en la cinta: algunas muestras a la vista y el resto en un menú
    gallery(e) {
      const ui = PR.ui, h = ui.h, gal = e.gal;
      const box = h('div.rb-gal.rb-gal-' + (gal.tile || 'icon'));
      const grid = h('div.rb-gal-grid', { style: { gridTemplateRows: 'repeat(' + (gal.rows || 1) + ', auto)' } });
      const fill = () => {
        const items = gal.items().filter((x) => !x.title).slice(0, (gal.rows || 1) * (gal.cols || 6));
        grid.replaceChildren(...items.map((it) => {
          const b = h('button.gal-tile' + (it.on ? '.on' : ''), { type: 'button', title: it.label, 'aria-label': it.label });
          if (it.html) b.innerHTML = it.html; else { b.appendChild(ui.icon(it.icon || 'more', 20)); b.appendChild(h('span.gal-lbl', it.label)); }
          b.addEventListener('pointerdown', (ev) => ev.preventDefault());
          b.addEventListener('click', () => { if (e.dis && e.dis()) return; it.action(); setTimeout(() => this.update(), 0); });
          return b;
        }));
      };
      fill();
      const more = h('button.rb-btn.rb-gal-more', { type: 'button', title: 'Más', 'aria-label': 'Más opciones', 'aria-haspopup': 'true' }, ui.icon('down', 12));
      more.addEventListener('pointerdown', (ev) => ev.preventDefault());
      more.addEventListener('click', () => { C().computeState(); ui.popup(galleryMenu(gal), box); });
      box.appendChild(grid);
      box.appendChild(more);
      this.live.push({ el: box, it: { gal: true, refill: fill, dis: e.dis } });
      return box;
    },
    // kind: 'l' grande con texto, 's' pequeño con texto, 'i' solo icono
    button(it, kind) {
      const ui = PR.ui, h = ui.h;
      if (it.inp) {
        const inp = h('input.inp.rb-inp', { type: 'text', title: it.l, 'aria-label': it.l, style: { width: (it.w || 70) + 'px' } });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { it.inp.set(inp.value); A().focusEditor(); e.preventDefault(); } else if (e.key === 'Escape') { inp.value = it.inp.get(); A().focusEditor(); e.preventDefault(); } e.stopPropagation(); });
        inp.addEventListener('change', () => it.inp.set(inp.value));
        const wrap = h('label.rb-inpwrap', { title: it.l }, it.i ? ui.icon(it.i, 14) : h('span.rb-lbl', it.l), inp);
        this.live.push({ el: inp, it });
        return wrap;
      }
      if (it.chk) {
        const c = h('input', { type: 'checkbox', tabindex: '-1' });
        const b = h('button.rb-btn.rb-s.rb-chk', { type: 'button', title: this.tip(it), role: 'checkbox' }, c, h('span.rb-lbl', it.l));
        this.bind(b, it, false);
        this.live.push({ el: b, it });
        return b;
      }
      if (kind === 'l' && it.split) {
        const main = h('button.rb-btn.rb-bs-main', { type: 'button', title: this.tip(it), 'aria-label': it.l }, ui.icon(it.i, 24));
        const arrow = h('button.rb-btn.rb-bs-arrow', { type: 'button', title: it.l + ': más opciones', 'aria-label': it.l + ': más opciones', 'aria-haspopup': 'true' }, h('span.rb-lbl', it.l), h('span.rb-caret', ui.icon('down', 9)));
        this.bind(main, it, false);
        this.bind(arrow, it, true);
        this.track(main, it);
        return h('span.rb-bigsplit', main, arrow);
      }
      if ((kind === 'i' || kind === 's') && (it.split || it.pick)) {
        const main = h('button.rb-btn.rb-' + kind + '.rb-split-main', { type: 'button', title: this.tip(it), 'aria-label': it.l }, ui.icon(it.i, 16), kind === 's' ? h('span.rb-lbl', it.l) : null);
        const arrow = h('button.rb-btn.rb-split-arrow', { type: 'button', title: it.l + ': más opciones', 'aria-label': it.l + ': más opciones', 'aria-haspopup': 'true' }, ui.icon('down', 9));
        this.bind(main, it, false);
        this.bind(arrow, it, true);
        this.track(main, it);
        return h('span.rb-split', main, arrow);
      }
      const opens = !!(it.drop || it.grid || it.pick);
      let b;
      if (it.txt) {
        b = h('button.rb-btn.rb-field', { type: 'button', title: this.tip(it), 'aria-label': it.l, 'aria-haspopup': 'true', style: { width: (it.w || 100) + 'px' } }, h('span.rb-val'), ui.icon('down', 9));
      } else {
        b = h('button.rb-btn.rb-' + kind, { type: 'button', title: this.tip(it), 'aria-label': it.l, 'aria-haspopup': opens ? 'true' : null },
          ui.icon(it.i || 'more', kind === 'l' ? 24 : 16),
          kind === 'i' ? null : h('span.rb-lbl', it.l),
          opens ? h('span.rb-caret', ui.icon('down', 9)) : null);
      }
      this.bind(b, it, true);
      this.track(b, it);
      return b;
    },
    track(b, it) {
      if (it.on) b.setAttribute('aria-pressed', 'false');
      if (it.on || it.dis || it.txt || it.pick) this.live.push({ el: b, it });
    },
    bind(b, it, opens) {
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', () => this.activate(it, b, opens));
    },
    activate(it, b, opens) {
      const ui = PR.ui;
      C().computeState();
      const at = b.parentNode && (b.parentNode.classList.contains('rb-split') || b.parentNode.classList.contains('rb-bigsplit')) ? b.parentNode : b;
      if (opens && it.split) { ui.menu(it.split(), at); return; }
      if (opens && it.drop) { ui.menu(it.drop(), at, it.menuCls ? { cls: it.menuCls } : undefined); return; }
      if (opens && it.grid) { ui.popup(C().tableGrid(), at); return; }
      if (opens && it.pick) { this.picker(it.pick, at); return; }
      this.exec(it);
    },
    exec(it) {
      const a = A();
      if (it.pick === 'fc') a.run('fontColor', a.lastFontColor);
      else if (it.pick === 'hl') a.run('highlight', a.lastHighlight);
      else if (it.pick === 'fill') a.run('shapeFill', a.lastFill);
      else if (it.pick === 'line') a.run('shapeLine', a.lastLine);
      else if (it.pick === 'tfill') a.run('fontColor', a.lastFontColor);
      else if (it.pick === 'tline') a.run('textOutline', a.lastLine);
      else if (it.pick === 'cell') a.run('cellFill', a.lastFill);
      else if (it.pick === 'pen') a.run('penColor', a.lastPen || '#e81123');
      else if (it.fn) it.fn();
      else if (it.c) a.run(it.c, it.a);
      else if (it.drop) { const at = C().els.search; PR.ui.menu(it.drop(), at, it.menuCls ? { cls: it.menuCls } : undefined); }
      setTimeout(() => this.update(), 0);
    },
    picker(kind, at) {
      const a = A(), st = S();
      const after = () => this.update();
      const conf = {
        fc: { value: st.c, autoLabel: 'Automático', onPick: (c) => { if (c) a.lastFontColor = c; a.run('fontColor', c); after(); } },
        tfill: { value: st.c, autoLabel: 'Automático', onPick: (c) => { if (c) a.lastFontColor = c; a.run('fontColor', c); after(); }, extra: [{ label: 'Degradado…', action: () => a.run('formatPane', 'text') }] },
        tline: { value: st.ol && st.ol.c, autoLabel: 'Sin contorno', onPick: (c) => { a.run('textOutline', c); after(); } },
        hl: { value: st.hl, autoLabel: 'Sin color', palette: 'highlight', onPick: (c) => { if (c) a.lastHighlight = c; a.run('highlight', c); after(); } },
        fill: { value: st.fill && st.fill.c, autoLabel: 'Sin relleno', onPick: (c) => { if (c) a.lastFill = c; a.run('shapeFill', c); after(); }, extra: [{ label: 'Imagen…', action: () => a.run('fillPicture') }, { label: 'Degradado y más opciones…', action: () => a.run('formatPane', 'fill') }] },
        line: { value: st.line && st.line.c, autoLabel: 'Sin contorno', onPick: (c) => { if (c) a.lastLine = c; a.run('shapeLine', c); after(); }, extra: [{ label: 'Grosor, guiones y flechas…', action: () => setTimeout(() => PR.ui.menu(M.outline(), at), 0) }] },
        cell: { value: a.lastFill, autoLabel: 'Sin relleno', onPick: (c) => { if (c) a.lastFill = c; a.run('cellFill', c); after(); } },
        pen: { value: a.lastPen, autoLabel: null, onPick: (c) => { a.lastPen = c; a.run('penColor', c); after(); } },
      }[kind];
      PR.ui.colorPicker(at, conf);
    },
    update() {
      const el = this.el;
      if (!el || el.hidden || !A().deck) return;
      if (this.rendered !== this.current || this.themeKey !== this.key()) { this.render(TABS()[this.current]); return; }
      stamp++;
      for (const { el: b, it } of this.live) {
        try {
          if (it.gal) { it.refill(); b.classList.toggle('dis', !!(it.dis && it.dis())); continue; }
          if (it.inp) { if (document.activeElement !== b) b.value = it.inp.get(); b.disabled = !!(it.dis && it.dis()); continue; }
          if (it.chk) { const on = !!it.chk(); b.querySelector('input').checked = on; b.setAttribute('aria-checked', on ? 'true' : 'false'); }
          if (it.on) { const on = !!it.on(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
          if (it.dis) {
            const dis = !!it.dis();
            b.disabled = dis;
            if (b.parentNode.classList.contains('rb-split')) b.parentNode.lastChild.disabled = dis;
          }
          if (it.txt) { const v = b.querySelector('.rb-val') || b.querySelector('.rb-lbl'); if (v) v.textContent = it.txt(); }
          if (it.pick) {
            const sw = b.querySelector('.swatch');
            const a = A(), th = a.deck.theme;
            const c = { fc: a.lastFontColor, tfill: a.lastFontColor, hl: a.lastHighlight, fill: a.lastFill, line: a.lastLine, cell: a.lastFill, pen: a.lastPen || '#e81123', tline: a.lastLine }[it.pick];
            if (sw && c) sw.setAttribute('fill', TH.color(c, th) || c);
          }
        } catch (e) { /* estado no disponible todavía */ }
      }
    },
    // todas las órdenes (para la paleta de comandos)
    allItems() {
      const out = [], seen = new Set();
      const tabs = TABS();
      for (const name of Object.keys(tabs)) {
        for (const g of tabs[name]) {
          const path = (LABELS[name] || name) + ' › ' + g.cap;
          const add = (it) => {
            if (!it || !it.l || (!it.c && !it.fn && !it.drop && !it.split && !it.pick && !it.grid)) return;
            const key = it.l + '|' + (it.c || '') + '|' + JSON.stringify(it.a === undefined ? null : it.a);
            if (seen.has(key)) return;
            seen.add(key);
            out.push(Object.assign({}, it, { path }));
          };
          for (const e of g.items) {
            if (e.stack) e.stack.forEach(add);
            else if (e.rows) e.rows.forEach((r) => r.forEach(add));
            else if (!e.gal) add(e);
          }
          if (g.launch) add({ l: g.launch.l + '…', i: 'launch', c: g.launch.c, a: g.launch.a });
        }
      }
      return out;
    },
  };
})();

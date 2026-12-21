/* Pruebas del motor: utilidades, temas, texto, deshacer y rehacer, operaciones con diapositivas y elementos,
   SmartArt, descripciones automáticas, gráficos, dibujo a mano, animaciones, dibujo de las diapositivas,
   formato PowerPoint (.pptx) y plantillas. Ejecutar con: node tests/run.js */
const PR = require('./load.js');
const O = PR.ops, T = PR.text, TH = PR.themes;
let pass = 0, fail = 0;
const fails = [];
function check(name, got, want) {
  const g = typeof got === 'string' ? got : JSON.stringify(got), w = typeof want === 'string' ? want : JSON.stringify(want);
  if (g === w) pass++; else { fail++; fails.push('  ✗ ' + name + '\n      obtenido: ' + g + '\n      esperado: ' + w); }
}
function ok(name, cond) { check(name, !!cond, true); }
// dos presentaciones iguales (sin las propiedades del archivo ni los avisos, que cambian al leer)
function same(name, a, b) {
  const strip = (x) => { const c = PR.clone(x); delete c.props; delete c.warnings; return c; };
  const A = JSON.stringify(strip(a)), B = JSON.stringify(strip(b));
  if (A === B) { pass++; return; }
  let i = 0;
  while (A[i] === B[i]) i++;
  fail++;
  fails.push('  ✗ ' + name + '\n      original: …' + A.slice(Math.max(0, i - 120), i + 120) + '…\n      leída:    …' + B.slice(Math.max(0, i - 120), i + 120) + '…');
}
// escribe un .pptx y lo vuelve a leer
async function roundTrip(d) {
  const warns = [];
  const blob = await PR.pptx.write(d, { onWarnings: (w) => warns.push(...w) });
  const buf = new Uint8Array(await blob.arrayBuffer());
  return { buf, warns, back: await PR.pptx.read(buf) };
}
const blankSlide = () => ({ id: PR.uid('s'), layout: 'blank', els: [], anims: [], comments: [], notes: '' });

// ------------------------------------------------------------------ utilidades
{
  check('número con coma decimal', PR.num('1,5'), 1.5);
  check('número con punto decimal', PR.num('2.25'), 2.25);
  check('número con unidades', [PR.num('12 pt'), PR.num('3,5 cm'), PR.num('40 %')], [12, 3.5, 40]);
  check('miles con punto', PR.num('1.234,5'), 1234.5);
  check('miles con coma', PR.num('1,234.5'), 1234.5);
  check('millones', [PR.num('1.234.567'), PR.num('-2,500,000')], [1234567, -2500000]);
  check('miles con espacio', PR.num('12 345,6'), 12345.6);
  check('no son números', [PR.num('abc'), PR.num(''), PR.num('1,2,3'), PR.num(NaN)], [null, null, null, null]);
  check('formato de números', [PR.fmtNum(1234.5), PR.fmtNum(2.345, 1), PR.fmtNum(null)], ['1234,5', '2,3', '']);
  check('contraste', [PR.contrast('#000000', '#ffffff'), PR.contrast('#777777', '#777777')], [21, 1]);
  check('mezcla de colores', PR.mixColor('#000000', '#ffffff', 0.5), '#808080');
  check('colores', [PR.hex('#ABC'), PR.hex('red'), PR.hex('rgb(1,2,3)')], ['#aabbcc', '#ff0000', '#010203']);
  check('escapar HTML', PR.esc('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
  check('nombre de archivo seguro', PR.safeName('a/b:c*?'), 'a b c');
  check('quitar tildes', PR.fold('Canción ÁRBOL'), 'Cancion ARBOL');
  ok('identificadores únicos', new Set(Array.from({ length: 1000 }, () => PR.uid('e'))).size === 1000);
}

// ------------------------------------------------------------------ temas, colores y estilos de tabla
{
  const off = TH.build('office');
  check('colores del tema Office', [TH.color('acc1', off), TH.color('tx1', off), TH.color('acc1+40', off), TH.color('acc1-25', off)], ['#4472c4', '#000000', '#8faadc', '#335693']);
  const ion = TH.build('ion');
  check('tema oscuro: el texto 1 es claro', TH.color('tx1', ion), TH.color('lt1', ion));
  check('diseño desconocido', TH.layout('nope').id, 'content');
  for (const t of TH.THEMES) {
    const th = TH.build(t.id), ref = TH.accentOn(th, 'acc1');
    ok('tema ' + t.id + ': énfasis legible sobre el fondo (' + ref + ')', PR.contrast(TH.color(ref, th), TH.fillMainColor(th.bg, th)) >= 3);
  }
  // texto «auto»: claro sobre un relleno oscuro y oscuro sobre uno claro
  check('texto automático', [TH.autoText(off, { fill: { t: 'solid', c: 'acc1' } }), TH.autoText(off, { fill: { t: 'solid', c: 'acc1+80' } }), TH.autoText(off, { fill: { t: 'none' } })], ['lt1', 'dk1', 'tx1']);
  check('texto automático sobre un relleno casi transparente', TH.autoText(off, { fill: { t: 'solid', c: 'dk1', a: 0.1 } }), 'dk1');
  check('estilo con color automático', TH.styleFor(off, { type: 'shape', fill: { t: 'solid', c: 'acc1' }, tx: { c: 'auto', paras: T.mk('x') } }, 0).c, 'lt1');
  // estilos de tabla
  check('tabla oscura: encabezado', TH.tableCell({ id: 'dark1' }, 0, 0, 3, 3).fill, 'dk1');
  const lb = TH.tableCell({ id: 'light1' }, 2, 0, 4, 3);
  check('tabla clara: banda translúcida', [lb.fill, lb.fa], ['acc1', 0.2]);
  check('tabla media 2: texto del cuerpo', TH.tableCell({ id: 'medium2' }, 1, 0, 4, 3).c, 'dk1');
  const h2 = TH.tableCell({ id: 'medium2', tot: true }, 3, 0, 4, 3);
  check('tabla media 2: fila de totales', [h2.c, h2.b, h2.bd.t.w], ['lt1', true, 3]);
  // el texto de las tablas se lee bien en todos los temas y estilos (con las opciones habituales)
  for (const t of TH.THEMES) {
    const th = TH.build(t.id), bg = TH.fillMainColor(th.bg, th);
    let worst = 21, where = '';
    for (const st of TH.TABLE_STYLES) for (let r = 0; r < 4; r++) {
      const cs = TH.tableCell({ id: st.id }, r, 0, 4, 3, th);
      let back = bg;
      if (cs.fill) { const fc = TH.color(cs.fill, th); back = cs.fa != null ? PR.mixColor(bg, fc, cs.fa) : fc; }
      const c = PR.contrast(TH.color(cs.c, th), back);
      if (c < worst) { worst = c; where = st.id + ', fila ' + (r + 1); }
    }
    ok('tema ' + t.id + ': texto de las tablas legible (peor ' + PR.round(worst, 2) + ':1 en ' + where + ')', worst >= 3);
  }
  // con un énfasis claro, el encabezado pasa a texto oscuro; una tabla importada conserva el de PowerPoint
  const noche = TH.build('noche');
  check('encabezado sobre un énfasis claro', [TH.tableCell({ id: 'medium2' }, 0, 0, 4, 3, noche).c, TH.tableCell({ id: 'medium2' }, 0, 0, 4, 3, off).c], ['dk1', 'lt1']);
  check('tabla importada: colores del estilo', TH.tableCell({ id: 'medium2', classic: true }, 0, 0, 4, 3, noche).c, 'lt1');
  // decoraciones del patrón
  const mod = TH.build('moderno');
  check('decoración «libre» del tema Moderno', TH.decoFor(mod, 'content', 'free').map((x) => x.shape), ['rect']);
  ok('la decoración libre es una franja lateral', TH.decoFor(mod, 'content', 'free')[0].w < 0.05);
  check('variante que el tema no tiene', TH.decoFor(mod, 'content', 'nope'), TH.decoFor(mod, 'content'));
  check('el tema Office no tiene decoración', TH.decoFor(off, 'content', 'free'), []);
}

// ------------------------------------------------------------------ texto
{
  check('párrafos desde texto', T.mk('Uno\nDos').length, 2);
  check('texto sin formato', T.plain(T.mk('Uno\nDos')), 'Uno\nDos');
  check('Markdown en línea', T.inlineMd('Hola **mundo** y *tú*'), [{ t: 'Hola ' }, { t: 'mundo', b: true }, { t: ' y ' }, { t: 'tú', i: true }]);
  check('líneas con sangría', T.fromLines(['Uno', '\tDos', '- Tres']).map((p) => [p.lvl || 0, T.paraText(p)]), [[0, 'Uno'], [1, 'Dos'], [0, 'Tres']]);
  check('líneas de ida y vuelta', T.toLines(T.fromLines(['A', '\tB', '\t\tC'])), ['A', '\tB', '\t\tC']);
  const ps = T.mk('el árbol está aquí');
  T.changeCase(ps, { p: 0, o: 0 }, T.end(ps), 'title');
  check('mayúsculas de título', T.plain(ps), 'El Árbol Está Aquí');
  T.changeCase(ps, { p: 0, o: 0 }, T.end(ps), 'sentence');
  check('tipo oración', T.plain(ps), 'El árbol está aquí');
  T.changeCase(ps, { p: 0, o: 0 }, T.end(ps), 'upper');
  check('mayúsculas', T.plain(ps), 'EL ÁRBOL ESTÁ AQUÍ');
  check('buscar sin tener en cuenta las tildes', T.find(T.mk('Árbol y arbol'), 'arbol').length, 2);
  check('buscar distinguiendo tildes', T.find(T.mk('Árbol y arbol'), 'arbol', { accents: true }).length, 1);
  check('buscar palabras completas', T.find(T.mk('casa casado'), 'casa', { word: true }).length, 1);
  const rp = [T.norm({ runs: [{ t: 'Hola ', b: true }, { t: 'mundo' }] })];
  check('reemplazar conserva el formato', [T.replaceAll(rp, 'Hola', 'Adiós'), rp[0].runs.map((r) => r.t + (r.b ? '*' : ''))], [1, ['Adiós *', 'mundo']]);
}

// ------------------------------------------------------------------ presentación: deshacer y rehacer
{
  const deck = new PR.Deck(O.newDeck({ title: 'Prueba' }));
  const d = () => deck.data;
  check('presentación nueva', [d().slides.length, d().slides[0].layout, d().slides[0].els.map((e) => e.ph.t), d().size.w + '×' + d().size.h], [1, 'title', ['ctrTitle', 'subTitle'], '960×540']);
  deck.tx('Título', () => O.setTitle(d(), d().slides[0], 'Hola'));
  check('título', O.title(d().slides[0]), 'Hola');
  deck.tx('Diapositiva nueva', () => O.addSlide(d(), 'content'));
  check('añadir diapositiva', d().slides.length, 2);
  deck.undo();
  check('deshacer', d().slides.length, 1);
  deck.redo();
  check('rehacer', d().slides.length, 2);
  deck.undo(); deck.undo();
  check('deshacer dos veces', [d().slides.length, O.title(d().slides[0])], [1, '']);
  ok('no queda nada que deshacer', !deck.canUndo() && deck.canRedo());
  // una transacción que falla no deja cambios a medias
  try { deck.tx('Falla', () => { O.addSlide(d(), 'content'); throw new Error('a propósito'); }); } catch (e) { /* esperado */ }
  check('transacción fallida', d().slides.length, 1);
  // lo que se escribe seguido se deshace de una vez
  for (const ch of 'abc') deck.tx('Escribir', () => { const t = O.titleEl(d().slides[0]); t.tx.paras = T.mk(T.plain(t.tx.paras) + ch); }, { merge: 'type' });
  check('escritura agrupada', [O.title(d().slides[0]), deck.undoStack.length], ['abc', 1]);
  // el historial comparte las diapositivas que no cambian
  deck.tx('Dos más', () => { O.addSlide(d(), 'content'); O.addSlide(d(), 'content'); });
  const before = deck.snap;
  deck.tx('Cambia una', () => O.setTitle(d(), d().slides[2], 'Tercera'));
  ok('el historial comparte lo que no cambia', deck.snap.slides[1] === before.slides[1] && deck.snap.slides[2] !== before.slides[2]);
  deck.undo();
  check('deshacer en una diapositiva', O.title(d().slides[2]), '');
}

// ------------------------------------------------------------------ diapositivas y secciones
{
  const d = O.newDeck();
  const s2 = O.addSlide(d, 'content'), s3 = O.addSlide(d, 'content'), s4 = O.addSlide(d, 'section');
  O.setTitle(d, s2, 'Dos'); O.setTitle(d, s3, 'Tres'); O.setTitle(d, s4, 'Cuatro');
  const titles = () => d.slides.map((s) => O.title(s) || '·');
  O.moveSlides(d, [s4.id], s2.id);
  check('mover diapositivas', titles(), ['·', 'Cuatro', 'Dos', 'Tres']);
  const [copy] = O.dupSlides(d, [s2.id]);
  check('duplicar', titles(), ['·', 'Cuatro', 'Dos', 'Dos', 'Tres']);
  ok('la copia tiene identificadores nuevos', copy !== s2.id && d.slides[3].els.every((e) => !O.el(s2, e.id)));
  O.delSlides(d, [copy]);
  O.addSection(d, 2, 'Desarrollo');
  check('secciones', O.sectionRanges(d).map((r) => [r.sec ? r.sec.name : null, r.start, r.end]), [['Sección predeterminada', 0, 2], ['Desarrollo', 2, 4]]);
  O.delSlides(d, [s2.id]);
  check('si se borra la primera diapositiva de una sección, empieza en la siguiente', O.sectionRanges(d).map((r) => [r.sec.name, r.start, r.end]), [['Sección predeterminada', 0, 2], ['Desarrollo', 2, 3]]);
  O.moveSection(d, O.sectionRanges(d)[1].sec.id, -1);
  check('mover una sección', titles(), ['Tres', '·', 'Cuatro']);
  O.delSlides(d, d.slides.map((s) => s.id));
  check('nunca se queda sin diapositivas', d.slides.length, 1);
}

// ------------------------------------------------------------------ elementos
{
  const d = O.newDeck();
  const s = O.addSlide(d, 'blank');
  const add = (p) => { const e = O.newEl('shape', p, s); s.els.push(e); return e; };
  const a = add({ x: 100, y: 100, w: 50, h: 50 }), b = add({ x: 300, y: 200, w: 80, h: 40, rot: 90 });
  check('nombres automáticos', [a.name, b.name], ['Rectángulo 1', 'Rectángulo 2']);
  const abs0 = [a, b].map((e) => O.absBox(s, e.id));
  const gid = O.group(s, [a.id, b.id]);
  const g = O.el(s, gid);
  ok('agrupar', g && g.type === 'group' && g.els.length === 2 && s.els.length === 1);
  check('dentro del grupo, la posición en la diapositiva no cambia', [a, b].map((e) => O.absBox(s, e.id)), abs0);
  g.rot = 90;
  const vis = [a, b].map((e) => { const r = O.absBox(s, e.id); return [PR.round(r.x + r.w / 2, 1), PR.round(r.y + r.h / 2, 1), r.rot]; });
  O.ungroup(s, gid);
  check('desagrupar un grupo girado conserva lo que se ve', [a, b].map((e) => [PR.round(e.x + e.w / 2, 1), PR.round(e.y + e.h / 2, 1), e.rot]), vis);
  // alinear, distribuir y ordenar
  const p = [add({ x: 10, y: 10, w: 20, h: 20 }), add({ x: 100, y: 30, w: 40, h: 20 }), add({ x: 400, y: 50, w: 20, h: 20 })];
  O.align(s, p, 't', false, d.size);
  check('alinear arriba', p.map((e) => e.y), [10, 10, 10]);
  O.distribute(p, 'h', false, d.size);
  check('distribuir en horizontal', p.map((e) => e.x), [10, 195, 400]);
  O.align(s, [p[2]], 'r', true, d.size);
  check('alinear a la derecha de la diapositiva', p[2].x + p[2].w, 960);
  O.zorder(s, [p[0].id], 'front');
  check('traer al frente', s.els[s.els.length - 1].id, p[0].id);
  O.zorder(s, [p[0].id], 'backward');
  check('enviar atrás un paso', s.els[s.els.length - 2].id, p[0].id);
  // borrar un elemento quita sus animaciones; copiar una diapositiva copia las animaciones con sus elementos
  O.addAnim(s, p[1].id, 'in', 'fade');
  const cl = O.cloneSlide(s);
  const ca = cl.anims[0];
  ok('la copia anima sus propios elementos', ca.el !== p[1].id && O.el(cl, ca.el) && O.el(cl, ca.el).name === p[1].name);
  O.delEls(s, [p[1].id]);
  check('borrar un elemento quita sus animaciones', s.anims.length, 0);
  // diseños y marcadores
  const s2 = O.addSlide(d, 'content');
  O.setTitle(d, s2, 'Título');
  O.setBody(d, s2, [{ t: 'Uno' }, { t: '**Dos**', lvl: 1 }]);
  check('cuerpo con Markdown', s2.els.find((e) => e.ph && e.ph.t === 'body').tx.paras.map((q) => [q.lvl || 0, q.runs.map((r) => r.t + (r.b ? '*' : '')).join('')]), [[0, 'Uno'], [1, 'Dos*']]);
  O.setLayout(d, s2, 'two');
  check('cambiar de diseño conserva el texto', [s2.layout, O.title(s2), s2.els.filter((e) => e.ph && e.ph.t === 'body').length, O.slideText(s2)], ['two', 'Título', 2, 'Título\nUno\nDos']);
  O.setLayout(d, s2, 'titleOnly');
  check('el marcador con texto no se pierde', s2.els.filter((e) => e.ph && e.ph.t === 'body').length, 1);
  // tamaño de la diapositiva
  const d2 = O.newDeck();
  const t = d2.slides[0].els[0], t0 = { x: t.x, y: t.y, w: t.w };
  O.setSize(d2, 720, 540, 'fit');
  check('tamaño 4:3 (ajustar)', [d2.size.id, PR.round(t.w / t0.w, 3), PR.round(t.x, 1), PR.round(t.y, 1)], ['4:3', 0.75, PR.round(t0.x * 0.75, 1), PR.round(t0.y * 0.75 + 67.5, 1)]);
  // buscar y reemplazar en toda la presentación
  const d3 = O.newDeck();
  O.setTitle(d3, d3.slides[0], 'Canción del año');
  d3.slides[0].notes = 'La canción suena';
  check('buscar en la presentación', O.findAll(d3, 'cancion').length, 1);
  check('buscar también en las notas', O.findAll(d3, 'cancion', { notes: true }).length, 2);
  check('reemplazar todo', [O.replaceAll(d3, 'canción', 'pieza', { notes: true }), O.title(d3.slides[0]), d3.slides[0].notes], [2, 'pieza del año', 'La pieza suena']);
}

// ------------------------------------------------------------------ SmartArt
{
  const s = blankSlide();
  const items = [{ t: 'Uno', kids: [{ t: 'a' }] }, { t: 'Dos', kids: [] }, { t: 'Tres', kids: [] }, { t: 'Cuatro', kids: [] }];
  const th = TH.build('office');
  for (const L of PR.smart.LAYOUTS) {
    const g = PR.smart.build(L.id, items, { x: 50, y: 100, w: 800, h: 380 }, s);
    ok('SmartArt ' + L.id + ': grupo dentro de su caja', g.type === 'group' && g.els.length > 0 && g.x >= 49 && g.y >= 99 && g.x + g.w <= 851 && g.y + g.h <= 481);
    check('SmartArt ' + L.id + ': se recupera el texto', PR.smart.readItems(g).map((it) => it.t), ['Uno', 'Dos', 'Tres', 'Cuatro']);
    // el texto de las formas rellenas se lee bien sobre su relleno («auto»)
    let worst = 21;
    O.walk(g.els, (e) => {
      if (!e.tx || T.isEmpty(e.tx.paras) || !e.fill || e.fill.t !== 'solid') return;
      // lo que se ve detrás del texto: el relleno, mezclado con el fondo si es translúcido
      const back = e.fill.a != null && e.fill.a < 1 ? PR.mixColor(TH.fillMainColor(th.bg, th), TH.color(e.fill.c, th), e.fill.a) : TH.color(e.fill.c, th);
      worst = Math.min(worst, PR.contrast(TH.color(TH.styleFor(th, e, 0).c, th), back));
    });
    ok('SmartArt ' + L.id + ': texto legible (' + PR.round(worst, 2) + ':1)', worst >= 4.5);
  }
  check('SmartArt desde viñetas', PR.smart.fromParas([{ runs: [{ t: 'A' }] }, { lvl: 1, runs: [{ t: 'a1' }] }, { runs: [{ t: 'B' }] }]), [{ t: 'A', kids: [{ t: 'a1' }] }, { t: 'B', kids: [] }]);
}

// ------------------------------------------------------------------ descripciones automáticas (texto alternativo sin IA)
{
  const col = O.autoAlt(O.newEl('chart', { chart: O.chartData('col') }), 'Ventas por región');
  ok('gráfico de columnas', col.startsWith('Gráfico de columnas sobre ventas por región. Serie 1: Categoría 1 4,3, Categoría 2 2,5') && col.endsWith('Categoría 3 3 y Categoría 4 5.'));
  check('gráfico circular', O.autoAlt(O.newEl('chart', { chart: O.chartData('pie') })), 'Gráfico circular «Ventas». Ventas: 1.er trim. 8,2, 2.º trim. 3,2, 3.er trim. 1,4 y 4.º trim. 1,2.');
  const many = { kind: 'line', cats: Array.from({ length: 12 }, (_, i) => 'Mes ' + (i + 1)), series: [{ n: 'A', v: Array(12).fill(1) }] };
  check('gráfico con muchos datos: resumen', O.autoAlt(O.newEl('chart', { chart: many })), 'Gráfico de líneas. 1 serie en 12 categorías, de Mes 1 a Mes 12.');
  const s = blankSlide(), box = { x: 0, y: 0, w: 600, h: 300 };
  check('proceso', O.autoAlt(PR.smart.build('process', ['Idea', 'Diseño', 'Lanzamiento'], box, s)), 'Diagrama «Proceso básico» con 3 pasos: Idea, Diseño y Lanzamiento.');
  check('escala de tiempo', O.autoAlt(PR.smart.build('timeline', ['2024', '2025', '2026'], box, s)), 'Diagrama «Escala de tiempo» con 3 hitos: 2024, 2025 y 2026.');
  check('organigrama', O.autoAlt(PR.smart.build('hierarchy', [{ t: 'Dirección' }, { t: 'Ventas', kids: ['Norte', 'Sur'] }], box, s)), 'Diagrama «Organigrama»: Dirección; además, Ventas (Norte y Sur).');
  check('nada que describir', O.autoAlt(O.newEl('shape', {})), '');
}

// ------------------------------------------------------------------ gráficos
{
  const ch = O.chartData('col');
  const back = PR.chart.fromTable(PR.chart.toTable(ch), ch);
  check('datos del gráfico: tabla de ida y vuelta', [back.cats, back.series.map((x) => [x.n, x.v])], [ch.cats, ch.series.map((x) => [x.n, x.v])]);
  check('datos pegados con separador de miles', PR.chart.fromTable([['', 'Ingresos'], ['2025', '1.234,5'], ['2026', '2.000,25']]).series[0].v, [1234.5, 2000.25]);
  check('escala del eje', PR.chart.scale(0, 4.5).vals, [0, 1, 2, 3, 4, 5]);
  for (const k of PR.chart.KINDS) {
    const id = k.id || k;
    let svg = '';
    try { svg = PR.chart.svg(O.chartData(id), 400, 300, TH.build('office')); } catch (e) { svg = 'ERROR ' + e.message; }
    ok('gráfico ' + id + ' se dibuja', /^<svg[\s\S]*<\/svg>$/.test(svg.trim()));
  }
}

// ------------------------------------------------------------------ dibujo a mano: reconocer formas
{
  const seg = (pts, x0, y0, x1, y1) => { for (let i = 0; i < 10; i++) pts.push([x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10]); };
  check('trazo recto', PR.geom.recognize([[0, 0], [50, 1], [100, 0], [150, 1], [200, 0]]), { kind: 'line', box: { x: 0, y: 0, w: 200, h: 0 } });
  const circ = [];
  for (let i = 0; i <= 40; i++) { const an = i / 40 * Math.PI * 2; circ.push([100 + 50 * Math.cos(an), 100 + 50 * Math.sin(an)]); }
  check('círculo', PR.geom.recognize(circ), { kind: 'shape', shape: 'ellipse', box: { x: 50, y: 50, w: 100, h: 100 } });
  const rect = [];
  seg(rect, 0, 0, 200, 0); seg(rect, 200, 0, 200, 100); seg(rect, 200, 100, 0, 100); seg(rect, 0, 100, 0, 0); rect.push([0, 0]);
  check('rectángulo', PR.geom.recognize(rect), { kind: 'shape', shape: 'rect', box: { x: 0, y: 0, w: 200, h: 100 } });
  const tri = [];
  seg(tri, 100, 0, 200, 150); seg(tri, 200, 150, 0, 150); seg(tri, 0, 150, 100, 0); tri.push([100, 0]);
  check('triángulo', PR.geom.recognize(tri).shape, 'triangle');
  check('trazo demasiado pequeño', PR.geom.recognize([[0, 0], [1, 1]]), null);
}

// ------------------------------------------------------------------ animaciones: pasos y tiempos
{
  const s = { anims: [
    { id: 'a1', el: 'x', kind: 'in', fx: 'fade', start: 'click', delay: 0, dur: 0.5 },
    { id: 'a2', el: 'y', kind: 'in', fx: 'fade', start: 'with', delay: 0, dur: 1 },
    { id: 'a3', el: 'z', kind: 'in', fx: 'fade', start: 'after', delay: 0.25, dur: 0.5 },
    { id: 'a4', el: 'x', kind: 'out', fx: 'fade', start: 'click', delay: 0, dur: 0.5 },
  ] };
  const st = PR.anim.steps(s);
  check('pasos por clic y tiempos', st.map((p) => p.items.map((a) => a.id + '@' + a.t0)), [['a1@0', 'a2@0', 'a3@1.25'], ['a4@0']]);
  check('duración de cada paso', st.map((p) => p.dur), [1.75, 0.5]);
  check('empiezan ocultos los que tienen entrada', [...PR.anim.initiallyHidden(s).els].sort(), ['x', 'y', 'z']);
  s.anims.unshift({ id: 'a0', el: 'w', kind: 'em', fx: 'pulse', start: 'click' });
  s.anims.push({ id: 'a5', el: 'w', kind: 'in', fx: 'fade', start: 'click' });
  ok('si lo primero es un énfasis, el elemento empieza visible', !PR.anim.initiallyHidden(s).els.has('w'));
  const bp = PR.anim.steps({ anims: [{ id: 'b', el: 'q', kind: 'in', fx: 'fade', start: 'click', dur: 0.5, byPara: true, paras: 3 }] });
  check('por párrafos: un clic por párrafo', bp.map((p) => p.items.map((a) => a.para)), [[0], [1], [2]]);
  const auto = PR.anim.steps({ anims: [{ id: 'c', el: 'q', kind: 'in', fx: 'fade', start: 'after', dur: 0.5 }] });
  ok('la primera animación sin clic empieza sola', auto[0].auto === true);
}

// ------------------------------------------------------------------ dibujo de las diapositivas
{
  const d = O.newDeck();
  O.setTitle(d, d.slides[0], '<script>alert(1)</script> & «hola»');
  const html = PR.render.slideHTML(d, d.slides[0], { mode: 'export', num: 1 });
  ok('el texto se escapa al dibujar', !html.includes('<script>') && html.includes('&lt;script&gt;'));
  const s = O.addSlide(d, 'titleOnly');
  s.els.push(O.newEl('chart', { x: 100, y: 150, w: 500, h: 300, chart: O.chartData('col') }, s));
  s.els.push(O.table(s, 3, 3, { x: 620, y: 150, w: 300 }));
  ok('gráfico y tabla se dibujan', /<svg/.test(PR.render.slideHTML(d, s, { mode: 'export', num: 2 })));
  ok('miniatura escalada', PR.render.thumb(d, s, 160).includes('scale('));
}

// ------------------------------------------------------------------ PowerPoint (.pptx) y plantillas
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
// presentación con todo tipo de contenido
function richDeck() {
  const d = O.newDeck({ title: 'Prueba de ida y vuelta', theme: 'office' });
  const s1 = d.slides[0];
  s1.els[0].tx.paras = T.mk('Informe anual 2026');
  s1.els[1].tx.paras = T.mk('Resultados y próximos pasos');
  s1.notes = 'Notas del orador\nSegunda línea';
  s1.trans = { fx: 'push', dir: 'b', dur: 0.6 };
  const s2 = O.addSlide(d, 'content');
  s2.els[0].tx.paras = T.mk('Puntos clave');
  s2.els[1].tx.paras = [{ runs: [{ t: 'Primero ' }, { t: 'en negrita', b: true }] }, { lvl: 1, runs: [{ t: 'Subpunto con enlace', link: { url: 'https://example.com/' } }] }, { runs: [{ t: 'Tercero' }] }].map((p) => T.norm(p));
  const sh = O.newEl('shape', { shape: 'roundRect', x: 600, y: 300, w: 200, h: 120, fill: { t: 'grad', ang: 45, stops: [{ p: 0, c: 'acc1' }, { p: 1, c: 'acc2-25' }] }, line: { c: '#ff0000', w: 2, dash: 'dash' }, fx: { shadow: { c: '#000000', a: 0.4, blur: 6, dist: 3, ang: 45 } } }, s2);
  sh.tx.paras = T.mk('Forma');
  s2.els.push(sh);
  const ln = O.newEl('line', { x: 100, y: 450, w: 300, h: 0, line: { c: 'acc3', w: 2, tail: { t: 'triangle' } } }, s2);
  s2.els.push(ln);
  s2.anims.push({ id: 'a1', el: sh.id, kind: 'in', fx: 'flyIn', dir: 'l', start: 'click', delay: 0, dur: 0.5 });
  s2.anims.push({ id: 'a2', el: s2.els[1].id, kind: 'in', fx: 'fade', start: 'after', delay: 0.2, dur: 0.5, byPara: true });
  s2.anims.push({ id: 'a3', el: sh.id, kind: 'em', fx: 'spin', start: 'click', delay: 0, dur: 2, amt: 360 });
  s2.anims.push({ id: 'a4', el: ln.id, kind: 'path', fx: 'arcDown', start: 'with', delay: 0, dur: 2 });
  s2.comments.push({ id: 'c1', author: 'Ana López', t: '2026-01-15T10:00:00.000Z', text: 'Revisar cifras', x: 100, y: 100, replies: [{ author: 'Luis', t: '2026-01-15T11:00:00.000Z', text: 'Hecho' }] });
  const s3 = O.addSlide(d, 'titleOnly');
  s3.els[0].tx.paras = T.mk('Datos');
  const tb = O.table(s3, 3, 3, { x: 60, y: 140, w: 420 });
  tb.tbl.rows[0].cells[0].tx.paras = T.mk('Región');
  tb.tbl.rows[1].cells[0].tx.paras = T.mk('Norte');
  tb.tbl.rows[0].cells[1].span = [1, 2];
  tb.tbl.rows[0].cells[2].merged = true;
  s3.els.push(tb);
  s3.els.push(O.newEl('chart', { x: 500, y: 140, w: 400, h: 300, chart: O.chartData('col') }, s3));
  s3.els.push(O.newEl('chart', { x: 500, y: 140, w: 200, h: 200, chart: O.chartData('pie') }, s3));
  d.media.mimg = PNG;
  s3.els.push(O.newEl('image', { x: 60, y: 300, w: 120, h: 120, src: 'mimg', alt: 'Imagen de prueba' }, s3));
  s3.els.push(O.newEl('icon', { x: 200, y: 300, w: 48, h: 48, ic: 'star', c: 'acc2' }, s3));
  s3.els.push(O.newEl('ink', { x: 260, y: 300, w: 100, h: 60, iw: 100, ih: 60, strokes: [{ c: '#ff0000', w: 3, pts: [[0, 0], [20, 30], [50, 10], [100, 60]] }, { c: '#0000ff', w: 6, hl: true, pts: [[0, 60], [100, 0]] }] }, s3));
  const ga = O.newEl('shape', { shape: 'ellipse', x: 0, y: 0, w: 50, h: 50 }, s3);
  const gb = O.newEl('shape', { shape: 'rect', x: 60, y: 0, w: 50, h: 50 }, s3);
  s3.els.push({ id: 'g1', type: 'group', name: 'Grupo 1', x: 700, y: 460, w: 110, h: 50, rot: 0, els: [ga, gb] });
  s3.els.push(O.newEl('shape', { shape: 'custom', x: 400, y: 460, w: 100, h: 60, pts: [[0, 1], [0.5, 0], [1, 1]], closed: true, fill: { t: 'solid', c: 'acc4' } }, s3));
  s3.hidden = true;
  const s4 = O.addSlide(d, 'section');
  s4.els[0].tx.paras = T.mk('Segunda parte');
  s4.trans = { fx: 'morph', dur: 2 };
  s4.bg = { t: 'solid', c: 'dk2' };
  d.sections = [{ id: 'sec1', name: 'Introducción', from: s1.id }, { id: 'sec2', name: 'Cierre', from: s4.id }];
  d.footer = Object.assign(d.footer || {}, { num: true, text: 'Confidencial', date: true });
  d.customShows = [{ id: 'cs1', name: 'Corta', slides: [s1.id, s4.id] }];
  return PR.Deck.normalize(d);
}

(async () => {
  // ---------------------------------------------------------------- copia propia: se recupera exactamente
  const d = richDeck();
  const { buf, warns, back } = await roundTrip(d);
  check('PPTX: sin avisos al escribir', warns, []);
  same('PPTX: la copia leída es idéntica', d, back);
  const z = PR.zip.unzip(buf);
  const names = z.names();
  const need = ['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'ppt/presentation.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/theme/theme1.xml', 'ppt/slides/slide1.xml', 'ppt/slides/slide4.xml'];
  check('PPTX: partes obligatorias', need.filter((n) => !names.includes(n)), []);
  ok('PPTX: notas, gráficos e imágenes en sus partes', names.some((n) => /^ppt\/notesSlides\//.test(n)) && names.some((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)) && names.some((n) => /^ppt\/media\//.test(n)));

  // ---------------------------------------------------------------- archivo editado fuera: se lee el XML de PowerPoint
  const files = [];
  for (const n of names) {
    let data = await z.bytes(n);
    if (n === 'ppt/slides/slide2.xml') data = new TextDecoder().decode(data).replace('Puntos clave', 'Puntos clave (editado)');
    files.push({ name: n, data });
  }
  const im = await PR.pptx.read(new Uint8Array(await (await PR.zip.zip(files)).arrayBuffer()));
  check('importar: diseños', im.slides.map((s) => s.layout), ['title', 'content', 'titleOnly', 'section']);
  check('importar: texto cambiado fuera', O.title(im.slides[1]), 'Puntos clave (editado)');
  check('importar: notas', im.slides[0].notes, 'Notas del orador\nSegunda línea');
  check('importar: transiciones', im.slides.map((s) => s.trans && s.trans.fx), ['push', null, null, 'morph']);
  check('importar: diapositiva oculta', im.slides.map((s) => !!s.hidden), [false, false, true, false]);
  const i2 = im.slides[1];
  check('importar: formato del texto', i2.els[1].tx.paras.map((p) => [p.lvl || 0, p.runs.map((r) => r.t + (r.b ? '*' : '') + (r.link ? ' → ' + r.link.url : '')).join('')]), [[0, 'Primero en negrita*'], [1, 'Subpunto con enlace → https://example.com/'], [0, 'Tercero']]);
  check('importar: animaciones', i2.anims.map((a) => a.kind + ':' + a.fx + (a.dir ? ':' + a.dir : '')), ['in:flyIn:l', 'in:fade', 'em:spin', 'path:custom']);
  check('importar: animación por párrafos', [i2.anims[1].byPara, i2.anims[1].paras, i2.anims[1].start], [true, 3, 'after']);
  const path = i2.anims[3].pts || [];
  ok('importar: trayectoria en arco', path.length > 2 && Math.abs(path[path.length - 1][0] - 120) < 1 && Math.abs(path[path.length - 1][1] - 130) < 1);
  check('importar: comentarios', i2.comments.map((c) => [c.author, c.text, (c.replies || []).map((r) => r.author + ': ' + r.text)]), [['Ana López', 'Revisar cifras', ['Luis: Hecho']]]);
  const i3 = im.slides[2];
  const tb = i3.els.find((e) => e.type === 'table');
  check('importar: celdas combinadas', [tb.tbl.rows[0].cells[1].span, !!tb.tbl.rows[0].cells[2].merged, T.plain(tb.tbl.rows[1].cells[0].tx.paras)], [[1, 2], true, 'Norte']);
  check('importar: gráficos', i3.els.filter((e) => e.type === 'chart').map((e) => [e.chart.kind, e.chart.series.length, e.chart.cats.length]), [['col', 3, 4], ['pie', 1, 4]]);
  check('importar: datos del gráfico', i3.els.find((e) => e.type === 'chart').chart.series[0].v, [4.3, 2.5, 3.5, 4.5]);
  const img = i3.els.find((e) => e.type === 'image');
  ok('importar: imagen con su texto alternativo', img && img.alt === 'Imagen de prueba' && /^data:image\/png/.test(im.media[img.src] || ''));
  check('importar: grupo', i3.els.filter((e) => e.type === 'group' && e.name === 'Grupo 1').map((g) => g.els.map((c) => c.shape)), [['ellipse', 'rect']]);
  check('importar: secciones', im.sections.map((s) => s.name), ['Introducción', 'Cierre']);
  check('importar: presentación personalizada', im.customShows.map((c) => [c.name, c.slides.length]), [['Corta', 2]]);
  check('importar: pie de página', [im.footer.num, im.footer.text, im.footer.date], [true, 'Confidencial', true]);
  check('importar: fondo de la diapositiva', im.slides[3].bg, { t: 'solid', c: 'dk2' });
  // la importación da una presentación válida que se puede volver a guardar
  const again = await roundTrip(PR.Deck.normalize(im));
  same('importar y volver a guardar', PR.Deck.normalize(im), again.back);

  // ---------------------------------------------------------------- guardar en el archivo original
  {
    // el mismo paquete como si lo hubiera hecho PowerPoint, con partes que esta aplicación no conoce
    const outside = [];
    for (const n of names) {
      if (/^customXml\//.test(n)) continue;
      let t = /\.(xml|rels)$/.test(n) ? await z.text(n) : await z.bytes(n);
      if (n === 'docProps/app.xml') t = t.replace(/<Application>[^<]*/, '<Application>Microsoft Office PowerPoint');
      if (n === '_rels/.rels') t = t.replace(/<Relationship [^>]*customXml[^>]*\/>/g, '');
      if (n === 'ppt/slides/slide2.xml') t = t.replace('</p:spTree>', '<p:contentPart xmlns:x="urn:x" x:dato="se conserva"/></p:spTree>');
      if (n === '[Content_Types].xml') t = t.replace(/<Override [^>]*customXml[^>]*\/>/g, '').replace('</Types>', '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>');
      if (n === 'ppt/_rels/presentation.xml.rels') t = t.replace('</Relationships>', '<Relationship Id="rId900" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>');
      outside.push({ name: n, data: t });
    }
    outside.push({ name: 'ppt/vbaProject.bin', data: new Uint8Array([1, 2, 3, 4]) });
    const src = new Uint8Array(await (await PR.zip.zip(outside)).arrayBuffer());
    const open = async () => { const data = await PR.pptx.read(src), org = data.origin; return { org, deck: new PR.Deck(PR.clone(data)) }; };
    // partes distintas entre el original y lo guardado (sin contar la fecha de modificación)
    const diff = async (blob) => {
      const a = PR.zip.unzip(src), b = PR.zip.unzip(new Uint8Array(await blob.arrayBuffer())), out = [];
      for (const n of new Set(a.names().concat(b.names()))) {
        if (n === 'docProps/core.xml') continue;
        const x = a.names().includes(n) && await a.bytes(n), y = b.names().includes(n) && await b.bytes(n);
        if (!x || !y) out.push((x ? '-' : '+') + n);
        else if (Buffer.compare(Buffer.from(x), Buffer.from(y))) out.push(n);
      }
      return out.sort();
    };
    const edit = async (fn, opts) => { const t = await open(); if (opts && opts.kindIn) t.org.kind = opts.kindIn; t.deck.tx('x', () => fn(t.deck.data, t.deck)); return PR.pptx.save(t.deck.data, t.org, opts || {}); };
    const own = (s) => s.els.filter((e) => !String(e.o).includes(':L'));
    const reread = async (r) => PR.pptx.read(new Uint8Array(await r.blob.arrayBuffer()));

    let r = await edit(() => {});
    check('original: sin cambios no se modifica ninguna parte', [await diff(r.blob), r.losses], [[], []]);
    r = await edit((x) => { O.setTitle(x, x.slides[1], 'Otro título & <más>'); });
    check('original: editar un título solo cambia su diapositiva', [await diff(r.blob), r.losses], [['ppt/slides/slide2.xml'], []]);
    ok('original: conserva los objetos desconocidos de la diapositiva editada', (await PR.zip.unzip(new Uint8Array(await r.blob.arrayBuffer())).text('ppt/slides/slide2.xml')).includes('x:dato="se conserva"'));
    let bk = await reread(r);
    check('original: el texto editado se lee', O.title(bk.slides[1]), 'Otro título & <más>');
    check('original: conserva el formato del resto', own(bk.slides[1])[1].tx.paras[0].runs[1].b, true);
    r = await edit((x) => { const e = own(x.slides[1]).find((q) => q.type === 'shape' && !q.ph); e.x += 20; e.fill = { t: 'solid', c: 'acc3' }; });
    bk = await reread(r);
    const moved = own(bk.slides[1]).find((q) => q.type === 'shape' && !q.ph);
    check('original: mover y rellenar una forma', [await diff(r.blob), Math.round(moved.x), moved.fill], [['ppt/slides/slide2.xml'], 620, { t: 'solid', c: 'acc3' }]);
    r = await edit((x) => { x.slides.reverse(); });
    check('original: cambiar el orden solo toca la presentación', [await diff(r.blob), (await reread(r)).slides.map((s) => O.title(s))], [['ppt/presentation.xml'], im.slides.map((s) => O.title(s)).reverse().map((t) => t.replace(' (editado)', ''))]);
    r = await edit((x) => { O.delSlides(x, [x.slides[2].id]); });
    check('original: borrar una diapositiva quita sus partes', [(await diff(r.blob)).includes('-ppt/slides/slide3.xml'), (await reread(r)).slides.length], [true, 3]);
    r = await edit((x) => { O.dupSlides(x, [x.slides[1].id]); O.addSlide(x, 'content', 0); });
    bk = await reread(r);
    check('original: duplicar y añadir diapositivas', [bk.slides.length, O.title(bk.slides[2]) === O.title(bk.slides[3]), r.losses], [6, true, []]);

    const L = PR.pptx.LOSS;
    r = await edit((x) => { for (const s of x.slides) O.walk(s.els, (e) => { if (e.type === 'chart') e.chart.series[0].v[0] = 77; }); });
    check('original: editar un gráfico avisa de lo que se pierde', r.losses, [L.chart]);
    r = await edit((x) => { x.theme = TH.build(TH.THEMES[3].id); });
    check('original: cambiar el tema avisa y reescribe todo', [r.losses, r.full], [[L.design], true]);
    r = await edit((x) => { O.setTitle(x, x.slides[0], 'Con macros'); }, { kindIn: 'pptm', kind: 'pptm' });
    check('original: un .pptm conserva sus macros', [await diff(r.blob), r.losses], [['ppt/slides/slide1.xml'], []]);
    r = await edit(() => {}, { kindIn: 'pptm', kind: 'pptx' });
    check('original: pasar de .pptm a .pptx avisa', r.losses, [L.macros]);
  }

  // ---------------------------------------------------------------- plantillas
  for (const t of PR.templates.list()) {
    let td;
    try { td = PR.Deck.normalize(t.build()); } catch (e) { fail++; fails.push('  ✗ plantilla ' + t.id + ': ' + e.message); continue; }
    const probs = [];
    td.slides.forEach((s, i) => {
      const at = '#' + (i + 1) + ' ';
      if (!TH.LAYOUTS.some((l) => l.id === s.layout)) probs.push(at + 'diseño desconocido ' + s.layout);
      if (!O.title(s)) probs.push(at + 'sin título');
      for (const a of s.anims) if (!O.el(s, a.el)) probs.push(at + 'animación sin elemento');
      for (const e of s.els) {
        if ((e.type === 'chart' || e.type === 'image' || (e.type === 'group' && e.smart)) && !e.alt && !e.decor) probs.push(at + (e.name || e.type) + ' sin texto alternativo');
        if (e.x < -1 || e.y < -1 || e.x + e.w > td.size.w + 1 || e.y + e.h > td.size.h + 1) probs.push(at + (e.name || e.type) + ' se sale de la diapositiva');
      }
      try { PR.render.slideHTML(td, s, { mode: 'export', num: i + 1 }); } catch (e) { probs.push(at + 'error al dibujar: ' + e.message); }
    });
    check('plantilla ' + t.id + ': contenido', probs, []);
    const rt = await roundTrip(td);
    check('plantilla ' + t.id + ': sin avisos al escribir', rt.warns, []);
    same('plantilla ' + t.id + ': PowerPoint de ida y vuelta', td, rt.back);
  }

  console.log(`${pass} pruebas correctas, ${fail} fallos`);
  if (fails.length) { console.log(fails.join('\n')); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exitCode = 1; });

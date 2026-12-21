/* Cuadros de diálogo: bienvenida, plantillas, imprimir, propiedades, inspeccionar, opciones, atajos, ayuda,
   esquema a diapositivas, reutilizar diapositivas, fuente, párrafo, zoom, estadísticas, texto alternativo,
   configurar la presentación, presentaciones personalizadas, iconos, símbolos, ecuaciones, tablas,
   gráficos (tipo y datos), SmartArt, elegir diapositivas, vínculos y acciones, encabezado y pie,
   tamaño de diapositiva, colores personalizados y recorte de vídeo o audio. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops, T = PR.text, TH = PR.themes;
  const A = () => PR.app, C = () => PR.cmds, TE = () => PR.textedit;
  const D = (PR.dialogs = {});
  const fld = ui.field;
  const toU = (pt) => (PR.locale.units === 'in' ? PR.pt2in(pt) : PR.pt2cm(pt));
  const fromU = (v) => (PR.locale.units === 'in' ? PR.in2pt(v) : PR.cm2pt(v));
  const numBox = (v, unit, w, dg) => ui.numInput(v == null ? '' : PR.fmtNum(v, dg == null ? 2 : dg), { unit, width: w || 70 });
  const thumb = (d, s, w) => { const x = h('span.dl-thumb', { style: { width: w + 'px', height: PR.round(w * d.size.h / d.size.w, 1) + 'px' } }); x.innerHTML = PR.render.thumb(d, s, w); return x; };

  // ================================================================ bienvenida y plantillas
  D.welcome = function () {
    let close = null;
    const card = (icon, title, text, fn) => h('button.wl-card', { type: 'button', onclick: () => { if (close) close(); setTimeout(fn, 0); } }, ui.icon(icon, 26), h('b', title), h('span.muted.small', text));
    close = ui.dialog({
      title: 'Te damos la bienvenida a Presentaciones', width: 660,
      body: h('div.wl',
        h('p.dlg-msg', 'Crea presentaciones con diapositivas, temas, animaciones, transiciones, modo moderador y un asistente de IA, sin instalar nada. Tu trabajo se guarda solo: en el .pptx que abras o, si es nuevo, en este navegador hasta que elijas un archivo con Ctrl+S.'),
        h('div.wl-grid',
          card('fileNew', 'Presentación en blanco', 'Empieza con una diapositiva de título.', () => A().focusEditor()),
          card('template', 'Plantillas y temas', 'Elige un diseño ya preparado.', () => D.templates()),
          card('sparkle', 'Crear con IA', 'Describe el tema y la IA prepara las diapositivas.', () => C().aiCreateDeck()),
          card('folder', 'Abrir un archivo', 'PowerPoint (.pptx) o presentación (.json).', () => PR.files.open())),
        h('p.wl-tips', h('b', 'Atajos útiles: '), 'Ctrl+M nueva diapositiva · F5 presentar desde el principio · Mayús+F5 desde la actual · Alt+Q buscar cualquier orden · Ctrl+Z deshacer.')),
      buttons: [{ label: 'Empezar', primary: true }],
    });
  };
  D.templates = function () {
    let close = null;
    const pick = (build) => { if (close) close(); setTimeout(() => PR.files.newDoc(build()), 0); };
    const card = (data, name, desc, build) => {
      const b = h('button.tpl-card', { type: 'button', title: name });
      b.append(thumb(data, data.slides[0], 196), h('b', name), h('span.muted.small', desc));
      b.addEventListener('click', () => pick(build));
      return b;
    };
    const tpls = h('div.tpl-grid');
    for (const t of PR.templates ? PR.templates.list() : []) {
      let data;
      try { data = t.build(); } catch (e) { console.error(e); continue; }
      tpls.appendChild(card(data, t.n, t.desc || data.slides.length + ' diapositivas', t.build));
    }
    const themes = h('div.tpl-grid');
    for (const th of TH.THEMES) {
      const build = () => O.newDeck({ theme: th.id });
      themes.appendChild(card(build(), th.n, 'Tema en blanco', build));
    }
    const sizes = h('div.tpl-sizes', h('span.muted.small', 'Tamaño: '), ...TH.SIZES.slice(0, 3).map((sz) => h('button.btn.small', { type: 'button', onclick: () => pick(() => O.newDeck({ size: sz.id })) }, sz.n)));
    close = ui.dialog({ title: 'Nueva presentación', width: 900, body: h('div.tpl-dlg', ui.tabs([{ label: 'Plantillas', body: tpls }, { label: 'Temas', body: h('div', themes, sizes) }])), buttons: [{ label: 'Cancelar' }] });
  };

  // ================================================================ imprimir y PDF
  // «1-3, 5, 8» -> índices (desde 0)
  D.parseRange = function (text, n) {
    const out = [];
    for (const part of String(text || '').split(/[,;]+/)) {
      const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
      if (!m) continue;
      const a = +m[1], b = m[2] ? +m[2] : a;
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= n && !out.includes(i - 1)) out.push(i - 1);
    }
    return out;
  };
  function printOptions(defWhat) {
    const a = A(), d = a.deck.data;
    const what = ui.select([['slides', 'Diapositivas de página completa'], ['notes', 'Páginas de notas'], ['outline', 'Esquema'], ['h1', 'Documento: 1 diapositiva por página'], ['h2', 'Documento: 2 diapositivas por página'], ['h3', 'Documento: 3 diapositivas (con líneas para notas)'], ['h4', 'Documento: 4 diapositivas por página'], ['h6', 'Documento: 6 diapositivas por página'], ['h9', 'Documento: 9 diapositivas por página']], defWhat || 'slides');
    const range = ui.radios('prn', [['all', 'Todas'], ['cur', 'Diapositiva actual'], ['sel', 'Diapositivas seleccionadas'], ['custom', 'Intervalo:']], 'all');
    const custom = h('input.inp', { type: 'text', placeholder: 'Por ejemplo: 1-3, 5, 8' });
    custom.addEventListener('focus', () => { const r = range.querySelector('input[value=custom]'); if (r) r.checked = true; });
    const hidden = ui.check('Incluir las diapositivas ocultas', false);
    const frame = ui.check('Enmarcar las diapositivas', false);
    const gray = ui.check('Escala de grises', false);
    const body = h('div.pr-dlg', fld('Qué imprimir', what), h('div.field-label', 'Diapositivas'), range, custom, h('div.check-grid', hidden, frame, gray));
    const read = () => {
      const n = d.slides.length;
      let idx;
      const r = range.value();
      if (r === 'cur') idx = [a.cur];
      else if (r === 'sel') idx = d.slides.map((s, i) => (a.slideSel.has(s.id) ? i : -1)).filter((i) => i >= 0);
      else if (r === 'custom') idx = D.parseRange(custom.value, n);
      else idx = d.slides.map((s, i) => i);
      if (!hidden.input.checked && r === 'all') idx = idx.filter((i) => !d.slides[i].hidden);
      return { what: what.value, slides: idx, frame: frame.input.checked, gray: gray.input.checked };
    };
    return { body, read };
  }
  D.print = function () {
    const p = printOptions();
    ui.dialog({ title: 'Imprimir', width: 460, body: h('div', p.body, h('p.muted.small', 'Para obtener un PDF con el texto seleccionable, elige «Guardar como PDF» como impresora.')), buttons: [{ label: 'Cancelar' }, { label: 'Exportar PDF (imagen)', action: () => { PR.exporter.pdf(p.read()); } }, { label: 'Imprimir', primary: true, action: () => { const o = p.read(); if (!o.slides.length) { ui.toast('No hay diapositivas en ese intervalo.'); return false; } PR.exporter.print(o); return undefined; } }] });
  };
  D.pdfOptions = function () {
    return new Promise((res) => {
      const p = printOptions();
      let out = null;
      const q = ui.select([['1.5', 'Estándar (pantalla)'], ['2', 'Alta (impresión)'], ['1', 'Mínima (archivo pequeño)']], '1.5');
      ui.dialog({ title: 'Exportar a PDF', width: 460, body: h('div', p.body, fld('Calidad', q), h('p.muted.small', 'Cada diapositiva se guarda como una imagen. Si necesitas el texto seleccionable, usa Imprimir › Guardar como PDF.')), buttons: [{ label: 'Cancelar' }, { label: 'Exportar', primary: true, action: () => { out = Object.assign(p.read(), { scale: +q.value }); } }], onClose: () => res(out) });
    });
  };

  // ================================================================ propiedades e inspección
  D.properties = function () {
    const a = A(), d = a.deck.data, pr = d.props || {};
    const inp = (v, ph) => h('input.inp', { type: 'text', value: v || '', placeholder: ph || '' });
    const title = inp(d.title === 'Presentación sin título' ? '' : d.title, 'Presentación sin título');
    const subject = inp(pr.subject), author = inp(pr.author || a.prefs.author), keywords = inp(pr.keywords, 'Separadas por comas'), category = inp(pr.category);
    const comments = h('textarea.inp', { rows: 3 });
    comments.value = pr.comments || '';
    let words = 0, imgs = 0, media = 0;
    for (const s of d.slides) { words += PR.countWords(O.slideText(s)); O.walk(s.els, (e) => { if (e.type === 'image') imgs++; if (e.type === 'video' || e.type === 'audio') media++; }); }
    const bytes = JSON.stringify(d).length;
    const info = h('table.kv-table',
      ...[['Diapositivas', d.slides.length], ['Ocultas', d.slides.filter((s) => s.hidden).length], ['Palabras', words], ['Imágenes', imgs], ['Vídeos y audios', media], ['Tamaño aproximado', (bytes / 1048576).toFixed(bytes > 1048576 ? 1 : 2).replace('.', ',') + ' MB'], ['Creado', pr.created ? new Date(pr.created).toLocaleString('es-ES') : '—'], ['Modificado', pr.modified ? new Date(pr.modified).toLocaleString('es-ES') : '—']]
        .map(([k, v]) => h('tr', h('td', k), h('td', String(v)))));
    ui.dialog({
      title: 'Propiedades', width: 520,
      body: ui.tabs([{ label: 'Resumen', body: h('div', fld('Título', title), fld('Asunto', subject), fld('Autor', author), fld('Palabras clave', keywords), fld('Categoría', category), fld('Comentarios', comments)) }, { label: 'Estadísticas', body: info }]),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        a.tx('Propiedades', () => {
          d.title = title.value.trim() || 'Presentación sin título';
          d.props = Object.assign({}, d.props, { subject: subject.value.trim(), author: author.value.trim(), keywords: keywords.value.trim(), category: category.value.trim(), comments: comments.value.trim() });
        });
      } }],
    });
  };
  D.inspect = function () {
    const a = A();
    const body = h('div.insp');
    const W = () => a.deck.size.w, H = () => a.deck.size.h;
    const checks = [
      { n: 'Comentarios', count: (d) => d.slides.reduce((k, s) => k + (s.comments || []).length, 0), fix: (d) => d.slides.forEach((s) => { s.comments = []; }), msg: 'comentarios' },
      { n: 'Notas del orador', count: (d) => d.slides.filter((s) => s.notes && s.notes.trim()).length, fix: (d) => d.slides.forEach((s) => { s.notes = ''; }), msg: 'diapositivas con notas' },
      { n: 'Diapositivas ocultas', count: (d) => d.slides.filter((s) => s.hidden).length, fix: (d) => { d.slides = d.slides.filter((s) => !s.hidden); if (!d.slides.length) d.slides.push(O.makeSlide(d, 'title')); }, msg: 'diapositivas ocultas (se eliminarán)' },
      { n: 'Objetos ocultos', count: (d) => d.slides.reduce((k, s) => k + O.allEls(s.els).filter((e) => e.hidden).length, 0), fix: (d) => d.slides.forEach((s) => { O.delEls(s, O.allEls(s.els).filter((e) => e.hidden).map((e) => e.id)); }), msg: 'objetos ocultos (se eliminarán)' },
      { n: 'Contenido fuera de la diapositiva', count: (d) => d.slides.reduce((k, s) => k + s.els.filter((e) => e.x >= W() || e.y >= H() || e.x + e.w <= 0 || e.y + e.h <= 0).length, 0), fix: (d) => d.slides.forEach((s) => { O.delEls(s, s.els.filter((e) => e.x >= W() || e.y >= H() || e.x + e.w <= 0 || e.y + e.h <= 0).map((e) => e.id)); }), msg: 'objetos fuera del área visible (se eliminarán)' },
      { n: 'Información personal', count: (d) => (d.props && d.props.author ? 1 : 0), fix: (d) => { d.props = Object.assign({}, d.props, { author: '' }); d.slides.forEach((s) => (s.comments || []).forEach((c) => { c.author = 'Autor'; (c.replies || []).forEach((r) => { r.author = 'Autor'; }); })); }, msg: 'autor en las propiedades' },
    ];
    const paint = () => {
      const d = a.deck.data;
      body.replaceChildren(h('p.dlg-msg', 'Revisa la presentación antes de compartirla: puede contener datos ocultos o personales.'));
      for (const c of checks) {
        const n = c.count(d);
        body.append(h('div.insp-row', ui.icon(n ? 'info' : 'check', 16), h('div.grow', h('b', c.n), h('div.muted.small', n ? n + ' ' + c.msg : 'No se encontró nada.')),
          n ? h('button.btn.small', { type: 'button', onclick: () => { a.tx('Inspeccionar: ' + c.n, () => c.fix(a.deck.data)); paint(); } }, 'Quitar todo') : null));
      }
    };
    paint();
    ui.dialog({ title: 'Inspeccionar presentación', width: 520, body, buttons: [{ label: 'Cerrar', primary: true }] });
  };

  // ================================================================ opciones, atajos, ayuda y acerca de
  D.options = function () {
    const a = A(), p = a.prefs;
    const author = h('input.inp', { type: 'text', value: p.author || '', placeholder: 'Tu nombre (aparece en los comentarios)' });
    const units = ui.select([['cm', 'Centímetros'], ['in', 'Pulgadas']], p.units || 'cm');
    const dark = ui.check('Modo oscuro', !!p.dark), autosave = ui.check('Guardar automáticamente (en el archivo abierto y en este navegador)', p.autosave !== false), spell = ui.check('Revisar la ortografía al escribir', p.spell !== false);
    const snap = ui.check('Ajustar los objetos a la cuadrícula', p.snap !== false), smart = ui.check('Mostrar guías inteligentes al mover', p.smart !== false);
    const gridCm = numBox(p.gridCm || 0.4, 'cm', 70);
    const welcome = ui.check('Mostrar la bienvenida al abrir', !localStorage.getItem('pr.welcome'));
    const presenter = ui.check('Usar la vista Moderador al presentar con dos pantallas', A().deck.data.show.presenter !== false);
    ui.dialog({
      title: 'Opciones', width: 520,
      body: ui.tabs([
        { label: 'General', body: h('div', fld('Nombre', author), fld('Unidades', units), dark, welcome) },
        { label: 'Edición', body: h('div', autosave, spell, snap, smart, fld('Espaciado de la cuadrícula', gridCm)) },
        { label: 'Presentación', body: h('div', presenter, h('p.muted.small', 'Más opciones en Presentación › Configurar presentación.')) },
        { label: 'IA', body: h('div', h('p.dlg-msg', 'El asistente puede usar Claude (Anthropic), otros proveedores compatibles con OpenAI o un modelo local con Ollama.'), h('button.btn', { type: 'button', onclick: () => C().aiSettings() }, 'Configurar el asistente…')) },
      ]),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        Object.assign(a.prefs, { author: author.value.trim(), units: units.value, dark: dark.input.checked, autosave: autosave.input.checked, spell: spell.input.checked, snap: snap.input.checked, smart: smart.input.checked, gridCm: PR.clamp(ui.numOf(gridCm) || 0.4, 0.05, 5) });
        a.savePrefs();
        try { if (welcome.input.checked) localStorage.removeItem('pr.welcome'); else localStorage.setItem('pr.welcome', '1'); } catch (e) { /* */ }
        PR.locale.units = a.prefs.units;
        if (!!a.deck.data.show.presenter !== presenter.input.checked) a.tx('Vista Moderador', () => { a.deck.data.show.presenter = presenter.input.checked; });
        PR.chrome.applyPrefs();
        PR.editor.render();
        a.selChanged();
      } }],
    });
  };
  const SHORTCUTS = [
    ['Archivo', [['Ctrl+N', 'Nueva presentación'], ['Ctrl+O', 'Abrir'], ['Ctrl+S', 'Guardar'], ['Ctrl+Mayús+S / F12', 'Guardar como'], ['Ctrl+P', 'Imprimir']]],
    ['Edición', [['Ctrl+Z / Ctrl+Y', 'Deshacer / rehacer'], ['Ctrl+X / C / V', 'Cortar / copiar / pegar'], ['Ctrl+Alt+V', 'Pegado especial'], ['Ctrl+D', 'Duplicar'], ['Ctrl+A', 'Seleccionar todo'], ['Tab / Mayús+Tab', 'Objeto siguiente / anterior'], ['Flechas', 'Mover el objeto (Ctrl: con precisión)'], ['Alt+← / →', 'Girar 15°'], ['Ctrl+G / Ctrl+Mayús+G', 'Agrupar / desagrupar'], ['Ctrl+Mayús+C / V', 'Copiar / pegar formato'], ['Ctrl+F / Ctrl+H', 'Buscar / reemplazar'], ['Alt+Q', 'Buscar cualquier orden']]],
    ['Texto', [['Ctrl+B / I / U', 'Negrita, cursiva, subrayado'], ['Ctrl+E / L / R / J', 'Centrar, izquierda, derecha, justificar'], ['Ctrl+] / Ctrl+[', 'Aumentar / reducir la fuente'], ['Alt+Mayús+← / →', 'Disminuir / aumentar el nivel'], ['Mayús+F3', 'Cambiar mayúsculas y minúsculas'], ['Ctrl+K', 'Insertar vínculo'], ['Ctrl+T', 'Fuente'], ['Ctrl+Espacio', 'Borrar el formato']]],
    ['Diapositivas', [['Ctrl+M', 'Nueva diapositiva'], ['Re Pág / Av Pág', 'Diapositiva anterior / siguiente'], ['Inicio / Fin', 'Primera / última'], ['Ctrl+Mayús+H', 'Ocultar la diapositiva'], ['Ctrl+Alt+M', 'Nuevo comentario']]],
    ['Presentación', [['F5', 'Desde el principio'], ['Mayús+F5', 'Desde la diapositiva actual'], ['Alt+F5', 'Vista Moderador'], ['N, Espacio, →, ↓, Av Pág', 'Siguiente'], ['P, Retroceso, ←, ↑, Re Pág', 'Anterior'], ['número + Intro', 'Ir a esa diapositiva'], ['B / W', 'Pantalla negra / blanca'], ['Ctrl+P / Ctrl+L / Ctrl+A', 'Lápiz / puntero láser / flecha'], ['E', 'Borrar la tinta'], ['G', 'Todas las diapositivas'], ['+ / −', 'Acercar / alejar'], ['Esc', 'Terminar']]],
  ];
  D.shortcuts = function () {
    const t = h('table.kbd-table');
    for (const [g, rows] of SHORTCUTS) { t.append(h('tr', h('th', { colspan: 2 }, g))); for (const [k, v] of rows) t.append(h('tr', h('td', k), h('td', v))); }
    ui.dialog({ title: 'Atajos de teclado', width: 560, body: h('div.sc-scroll', t), buttons: [{ label: 'Cerrar', primary: true }] });
  };
  D.help = function () {
    const sec = (title, items) => h('div.help-sec', h('h3', title), h('ul', ...items.map((x) => h('li', x))));
    ui.dialog({
      title: 'Guía rápida', width: 640,
      body: h('div.help',
        sec('Crear', ['Inicio › Nueva diapositiva (Ctrl+M) y elige su diseño. Escribe en los marcadores de posición o usa los iconos para insertar tablas, gráficos, imágenes, SmartArt o vídeos.', 'Insertar: formas, iconos, cuadros de texto, WordArt, ecuaciones, símbolos, zoom de resumen y de diapositiva, grabación de audio o de pantalla.', 'Archivo › Abrir admite PowerPoint (.pptx). Puedes pegar un esquema (Inicio › Diapositivas desde esquema).']),
        sec('Diseñar', ['Diseño: temas, variantes de color y fuentes, fondo y tamaño de diapositiva. Ideas de diseño propone distribuciones para la diapositiva actual.', 'Haz doble clic en un objeto (o clic derecho › Formato) para abrir el panel de formato: relleno, línea, efectos, tamaño y texto.', 'Vista › Patrón de diapositivas: lo que pongas ahí sale en todas las diapositivas.']),
        sec('Animar', ['Transiciones: elige el efecto (Transformación anima los objetos que se repiten entre diapositivas), la duración y cuándo avanzar.', 'Animaciones: entrada, énfasis, salida y trayectorias. El panel de animación ordena los efectos y su sincronización.']),
        sec('Presentar', ['F5 empieza; la vista Moderador muestra las notas, la siguiente diapositiva y el cronómetro.', 'Durante la presentación: lápiz, marcador, puntero láser, subtítulos en directo, zoom y vista de todas las diapositivas.', 'Ensayar intervalos guarda el tiempo de cada diapositiva; el Entrenador de orador te da consejos sobre ritmo y muletillas.']),
        sec('IA', ['Pestaña IA: crea una presentación a partir de un tema o un texto, reescribe, traduce, genera notas del orador, texto alternativo, agenda, resumen y cuestionarios.', 'Configura el proveedor una vez (Claude, otros compatibles con OpenAI u Ollama en local). Tu presentación no sale del equipo salvo cuando pides algo a la IA.']),
        sec('Guardar', ['Si abres un .pptx con Archivo › Abrir en Chrome o Edge, los cambios se guardan solos en ese mismo archivo; el estado aparece junto al título y Ctrl+S reintenta si algo falla.', 'Además, el navegador conserva la presentación y sus versiones (Archivo › Historial de versiones). Guarda como .pptx para PowerPoint, .json para conservarlo todo o exporta a PDF, imágenes, vídeo o página web.'])),
      buttons: [{ label: 'Atajos de teclado', action: () => { setTimeout(D.shortcuts, 0); } }, { label: 'Cerrar', primary: true }],
    });
  };
  D.about = function () {
    ui.dialog({ title: 'Acerca de Presentaciones', width: 460, body: h('div.about', h('div.about-logo', ui.icon('present', 40)), h('h2', 'Presentaciones'), h('p', 'Programa de presentaciones con diapositivas para la web: funciona sin instalación ni servidor, con JavaScript sin dependencias, igual que el procesador de texto y la hoja de cálculo.'), h('p.muted.small', 'Lee y escribe PowerPoint (.pptx). Exporta a PDF, imágenes, vídeo y HTML. Asistente de IA opcional con tu propia clave o un modelo local.'), h('p.muted.small', 'Versión 1.0 · ' + new Date().getFullYear())), buttons: [{ label: 'Cerrar', primary: true }] });
  };
  D.whatsNew = function () {
    const items = [
      ['sparkle', 'Crear con IA', 'Escribe un tema o pega un documento y la IA propone el esquema; lo revisas y se crean las diapositivas con notas del orador.'],
      ['designer', 'Ideas de diseño', 'Distribuciones automáticas para la diapositiva actual según su contenido.'],
      ['morph', 'Transición Transformación', 'Los objetos que se repiten entre dos diapositivas se mueven y cambian de tamaño y color con suavidad.'],
      ['zoomSlide', 'Zoom de resumen y de sección', 'Navega por la presentación de forma no lineal desde una diapositiva índice.'],
      ['coach', 'Entrenador de orador', 'Ensaya y recibe consejos sobre tu ritmo, las muletillas y el texto leído de las diapositivas.'],
      ['subtitles', 'Subtítulos en directo', 'Muestra lo que dices como subtítulos durante la presentación (en navegadores con reconocimiento de voz).'],
      ['record', 'Grabar', 'Graba audio o la pantalla e insértalo en la diapositiva; exporta la presentación como vídeo.'],
      ['a11y', 'Accesibilidad', 'Comprueba títulos, texto alternativo, contraste y orden de lectura mientras trabajas.'],
    ];
    ui.dialog({ title: 'Novedades', width: 560, body: h('div.wn', ...items.map(([i, t, d]) => h('div.wn-row', ui.icon(i, 22), h('div', h('b', t), h('div.muted.small', d))))), buttons: [{ label: 'Cerrar', primary: true }] });
  };

  // ================================================================ esquema -> diapositivas
  // Formatos admitidos: Markdown (# título, - viñeta, «Notas:») o texto con sangría (los títulos sin sangría).
  D.parseOutline = function (text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const md = lines.some((l) => /^\s{0,3}#{1,3}\s+\S/.test(l));
    const slides = [];
    let cur = null, inNotes = false;
    const indentOf = (l) => { const m = /^[\t ]*/.exec(l)[0]; return m.replace(/\t/g, '    ').length; };
    for (const raw of lines) {
      if (!raw.trim()) { continue; }
      const l = raw.replace(/\s+$/, '');
      const head = /^\s{0,3}(#{1,3})\s+(.*)$/.exec(l);
      if (md ? head : indentOf(l) === 0 && !/^[-*•+]\s|^\d+[.)]\s/.test(l.trim())) {
        cur = { title: (head ? head[2] : l).replace(/\*\*/g, '').trim(), lines: [], notes: '', section: !!(head && head[1].length === 1 && md && lines.filter((x) => /^\s{0,3}##\s/.test(x)).length) };
        slides.push(cur);
        inNotes = false;
        continue;
      }
      if (!cur) { cur = { title: '', lines: [], notes: '' }; slides.push(cur); }
      const t = l.trim();
      const nm = /^(?:>\s*)?(?:notas?|notes?)(?: del orador)?\s*:\s*(.*)$/i.exec(t);
      if (nm) { inNotes = true; if (nm[1]) cur.notes += (cur.notes ? '\n' : '') + nm[1]; continue; }
      if (inNotes) { cur.notes += (cur.notes ? '\n' : '') + t.replace(/^>\s*/, ''); continue; }
      const lvl = Math.min(4, Math.floor(Math.max(0, indentOf(l) - (md ? 0 : 1)) / (md ? 2 : 4)) + (md ? 0 : 0));
      cur.lines.push({ lvl: md ? lvl : Math.max(0, lvl), t: t.replace(/^([-*•+]|\d+[.)])\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1') });
    }
    // con Markdown de dos niveles, los «#» son secciones (sus diapositivas se vuelven de sección)
    return slides.filter((s) => s.title || s.lines.length);
  };
  // inserta las diapositivas del esquema; where: 'after' | 'end' | 'replace'
  D.insertOutline = function (list, where) {
    const a = A(), d = a.deck.data;
    if (!list.length) return 0;
    let first = null;
    a.tx('Diapositivas desde esquema', () => {
      let at = where === 'end' ? d.slides.length : where === 'replace' ? 0 : a.cur + 1;
      if (where === 'replace') d.slides = [];
      list.forEach((it, k) => {
        const isTitle = where === 'replace' && k === 0 && it.lines.length <= 2;
        const layout = isTitle ? 'title' : it.section ? 'section' : it.lines.length ? 'content' : 'titleOnly';
        const s = O.addSlide(d, layout, at++);
        if (it.title) O.setTitle(d, s, it.title);
        if (it.lines.length) O.setBody(d, s, isTitle ? it.lines.map((x) => ({ lvl: 0, t: x.t })) : it.lines);
        if (it.notes) s.notes = it.notes;
        if (!first) first = s.id;
      });
      if (!d.slides.length) d.slides.push(O.makeSlide(d, 'title'));
    });
    const i = d.slides.findIndex((s) => s.id === first);
    if (i >= 0) a.setSlide(i);
    return list.length;
  };
  D.outlineImport = function (text) {
    const ta = h('textarea.inp.ol-in', { rows: 14, spellcheck: false, placeholder: '# Título de la primera diapositiva\n- Primer punto\n  - Detalle\n- Segundo punto\nNotas: lo que dirás en esta diapositiva\n\n# Otra diapositiva\n- …' });
    ta.value = text || '';
    const info = h('div.muted.small');
    const upd = () => { const n = D.parseOutline(ta.value).length; info.textContent = n ? 'Se crearán ' + n + (n === 1 ? ' diapositiva.' : ' diapositivas.') : 'Escribe o pega el esquema.'; };
    ta.addEventListener('input', upd);
    upd();
    const where = ui.radios('olw', [['after', 'Después de la diapositiva actual'], ['end', 'Al final'], ['replace', 'Sustituir todas las diapositivas']], 'after');
    const fromFile = h('button.btn.small', { type: 'button', onclick: async () => { const f = await ui.pickFile('.txt,.md,text/plain,text/markdown'); if (f) { ta.value = await f.text(); upd(); } } }, 'Abrir archivo de texto…');
    ui.dialog({ title: 'Diapositivas desde un esquema', width: 600, body: h('div', h('p.muted.small', 'Cada título (# o una línea sin sangría) es una diapositiva; las líneas con guion o sangría son sus viñetas. «Notas:» añade notas del orador.'), ta, h('div.row', info, h('span.fixed', fromFile)), h('div.field-label', 'Dónde'), where),
      buttons: [{ label: 'Cancelar' }, { label: 'Crear diapositivas', primary: true, action: () => { const list = D.parseOutline(ta.value); if (!list.length) { ui.toast('El esquema está vacío.'); return false; } const w = where.value(); if (w === 'replace') { ui.confirm('Se sustituirán todas las diapositivas (puedes deshacerlo con Ctrl+Z).', { ok: 'Sustituir', danger: true }).then((ok) => { if (ok) D.insertOutline(list, w); }); return undefined; } D.insertOutline(list, w); return undefined; } }] });
  };

  // ================================================================ reutilizar diapositivas de otro archivo
  // fija los colores y las fuentes del tema de origen (para «mantener el formato de origen»)
  function bakeTheme(obj, theme) {
    const COLOR_KEYS = new Set(['c', 'fg', 'bg', 'tint', 'hl', 'a', 'b']);
    const walk = (o, parentKey) => {
      if (Array.isArray(o)) { o.forEach((x) => walk(x, parentKey)); return; }
      if (!o || typeof o !== 'object') return;
      for (const k of Object.keys(o)) {
        const v = o[k];
        if (typeof v === 'string') {
          if ((k === 'f' || k === 'mj' || k === 'mn') && (v === '+mj' || v === '+mn')) o[k] = TH.font(v, theme);
          else if (COLOR_KEYS.has(k) && !(parentKey === 'gf' && false) && /^(acc[1-6]|tx[12]|bg[12]|lt[12]|dk[12]|hlink|folHlink)([+-]\d+)?$/.test(v)) o[k] = TH.color(v, theme) || v;
        } else if (v && typeof v === 'object') walk(v, k);
      }
    };
    walk(obj, null);
    return obj;
  }
  D.reuseSlides = async function (file) {
    if (!file) file = await ui.pickFile('.pptx,.ppsx,.potx,.pptm,.json,application/json');
    if (!file) return;
    let src;
    try { src = await PR.files.parseFile(file); } catch (e) { ui.alert('No se pudo leer el archivo: ' + (e && e.message ? e.message : e)); return; }
    if (!src || !src.slides || !src.slides.length) { ui.toast('El archivo no tiene diapositivas.'); return; }
    src = PR.Deck.normalize(src);
    const chosen = new Set(src.slides.map((s) => s.id));
    const grid = h('div.pick-grid');
    src.slides.forEach((s, i) => {
      const cb = h('input', { type: 'checkbox', checked: true });
      cb.addEventListener('change', () => { if (cb.checked) chosen.add(s.id); else chosen.delete(s.id); });
      grid.appendChild(h('label.pick-item', thumb(src, s, 150), h('span.pick-cap', cb, ' ' + (i + 1) + '. ' + (O.title(s) || 'Sin título'))));
    });
    const keep = ui.check('Mantener el formato de origen (colores y fuentes de su tema)', false);
    ui.dialog({ title: 'Reutilizar diapositivas: ' + file.name, width: 760, body: h('div', h('div.row', h('button.btn.small.fixed', { type: 'button', onclick: () => grid.querySelectorAll('input').forEach((x) => { x.checked = true; x.dispatchEvent(new Event('change')); }) }, 'Todas'), h('button.btn.small.fixed', { type: 'button', onclick: () => grid.querySelectorAll('input').forEach((x) => { x.checked = false; x.dispatchEvent(new Event('change')); }) }, 'Ninguna')), grid, keep),
      buttons: [{ label: 'Cancelar' }, { label: 'Insertar', primary: true, action: () => {
        const a = A(), d = a.deck.data;
        const list = src.slides.filter((s) => chosen.has(s.id));
        if (!list.length) return false;
        let first = null;
        a.tx('Reutilizar diapositivas', () => {
          for (const id of Object.keys(src.media || {})) if (!d.media[id]) d.media[id] = src.media[id];
          let at = a.cur + 1;
          for (const s of list) {
            const c = O.cloneSlide(s);
            if (keep.input.checked) { bakeTheme(c, src.theme); if (!c.bg) c.bg = bakeTheme(PR.clone(TH.bgFor(src.theme, TH.layout(c.layout).kind)), src.theme); }
            d.slides.splice(at++, 0, c);
            if (!first) first = c.id;
          }
        });
        const i = d.slides.findIndex((s) => s.id === first);
        if (i >= 0) a.setSlide(i);
        ui.toast(list.length + (list.length === 1 ? ' diapositiva insertada.' : ' diapositivas insertadas.'));
        return undefined;
      } }] });
  };

  // ================================================================ fuente y párrafo
  const hasText = () => TE().active || TE().targets().length;
  D.font = function () {
    if (!hasText()) { ui.toast('Selecciona texto o un objeto con texto.'); return; }
    const st = PR.chrome.state || {}, theme = A().deck.theme;
    const fonts = [['+mj', TH.font('+mj', theme) + ' (Títulos)'], ['+mn', TH.font('+mn', theme) + ' (Cuerpo)']].concat(PR.FONTS.map((f) => [f, f]));
    const curF = st.fRef && (st.fRef === '+mj' || st.fRef === '+mn') ? st.fRef : st.f || '';
    const font = ui.select([['', '(sin cambios)']].concat(fonts), curF);
    const style = ui.select([['', '(sin cambios)'], ['n', 'Normal'], ['i', 'Cursiva'], ['b', 'Negrita'], ['bi', 'Negrita cursiva']], st.b && st.i ? 'bi' : st.b ? 'b' : st.i ? 'i' : 'n');
    const size = numBox(st.sz, 'pt', 64, 1);
    const color = ui.colorButton(st.c || null, () => upd(), 'Automático', true);
    const und = ui.select([['', 'Sin subrayado'], ['1', 'Simple'], ['dbl', 'Doble'], ['heavy', 'Grueso'], ['dot', 'Punteado'], ['dash', 'Guiones'], ['wavy', 'Ondulado']], st.u === true ? '1' : st.u || '');
    const strike = ui.check('Tachado', !!st.s && st.s !== 'dbl'), dstrike = ui.check('Doble tachado', st.s === 'dbl');
    const sup = ui.check('Superíndice', !!st.sup), sub = ui.check('Subíndice', !!st.sub);
    const small = ui.check('Versalitas', st.cap === 'small'), caps = ui.check('Mayúsculas', st.cap === 'all');
    const sp = numBox(st.sp || 0, 'pt', 64, 1);
    const preview = h('div.preview-box', 'AaBbCcDdEe 123');
    const upd = () => {
      const f = font.value ? TH.font(font.value, theme) : st.f || 'Calibri';
      Object.assign(preview.style, { fontFamily: PR.fontCss(f), fontWeight: /b/.test(style.value) ? 700 : 400, fontStyle: /i/.test(style.value) ? 'italic' : 'normal', fontSize: Math.min(40, ui.numOf(size) || 18) + 'px', color: TH.color(color.getColor() || 'tx1', theme) || '#000', textDecoration: (und.value ? 'underline ' : '') + (strike.input.checked || dstrike.input.checked ? 'line-through' : ''), fontVariant: small.input.checked ? 'small-caps' : 'normal', textTransform: caps.input.checked ? 'uppercase' : 'none', letterSpacing: (ui.numOf(sp) || 0) + 'px' });
    };
    [font, style, und].forEach((x) => x.addEventListener('change', upd));
    [strike, dstrike, sup, sub, small, caps].forEach((x) => x.input.addEventListener('change', upd));
    [size, sp].forEach((x) => x.addEventListener('input', upd));
    upd();
    sup.input.addEventListener('change', () => { if (sup.input.checked) sub.input.checked = false; });
    sub.input.addEventListener('change', () => { if (sub.input.checked) sup.input.checked = false; });
    strike.input.addEventListener('change', () => { if (strike.input.checked) dstrike.input.checked = false; });
    dstrike.input.addEventListener('change', () => { if (dstrike.input.checked) strike.input.checked = false; });
    small.input.addEventListener('change', () => { if (small.input.checked) caps.input.checked = false; });
    caps.input.addEventListener('change', () => { if (caps.input.checked) small.input.checked = false; });
    ui.dialog({
      title: 'Fuente', width: 540,
      body: ui.tabs([
        { label: 'Fuente', body: h('div', h('div.row', fld('Fuente', font), h('div.fixed', fld('Estilo', style)), h('div.fixed', fld('Tamaño', size))), h('div.row', h('div.fixed', fld('Color', color)), fld('Subrayado', und)), h('div.field-label', 'Efectos'), h('div.check-grid', strike, dstrike, sup, sub, small, caps)) },
        { label: 'Espaciado entre caracteres', body: h('div', fld('Espaciado (positivo: expandido; negativo: comprimido)', sp)) },
      ]),
      buttons: [{ left: true, el: preview }, { label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        const p = {};
        if (font.value) p.f = font.value;
        if (style.value) { p.b = /b/.test(style.value) ? true : null; p.i = /i/.test(style.value) ? true : null; }
        const n = ui.numOf(size); if (n && n > 0) p.sz = PR.clamp(n, 1, 4000);
        p.c = color.getColor() || null;
        p.u = und.value === '1' ? true : und.value || null;
        p.s = dstrike.input.checked ? 'dbl' : strike.input.checked ? true : null;
        p.bl = sup.input.checked ? 30 : sub.input.checked ? -25 : null;
        p.cap = small.input.checked ? 'small' : caps.input.checked ? 'all' : null;
        const s2 = ui.numOf(sp); p.sp = s2 ? PR.clamp(s2, -20, 200) : null;
        TE().applyRun(p, 'Fuente');
      } }],
    });
  };
  D.paragraph = function () {
    if (!hasText()) { ui.toast('Selecciona texto o un objeto con texto.'); return; }
    const st = PR.chrome.state || {};
    let tg = null;
    try { tg = TE().targets()[0]; } catch (e) { tg = null; }
    const p0 = tg ? tg.paras[Math.min(tg.a.p, tg.b.p)] || {} : {};
    const al = ui.select([['l', 'Izquierda'], ['c', 'Centrado'], ['r', 'Derecha'], ['j', 'Justificado'], ['d', 'Distribuido']], st.al || 'l');
    const before = numBox(toU(p0.mar || 0), PR.unitLabel(), 70);
    const hang = numBox(toU(p0.hang || 0), PR.unitLabel(), 70);
    const sb = numBox(p0.sb || 0, 'pt', 64, 0), sa = numBox(p0.sa || 0, 'pt', 64, 0);
    const lhMode = ui.select([['1', 'Sencillo'], ['1.15', '1,15'], ['1.5', '1,5 líneas'], ['2', 'Doble'], ['m', 'Múltiple']], [1, 1.15, 1.5, 2].includes(st.lh) ? String(st.lh) : st.lh ? 'm' : '1');
    const lh = numBox(st.lh || 1, '', 64, 2);
    ui.dialog({
      title: 'Párrafo', width: 480,
      body: h('div', h('div.field-label', 'General'), fld('Alineación', al), h('div.field-label', 'Sangría'), h('div.row', fld('Antes del texto', before), fld('Sangría francesa', hang)),
        h('div.field-label', 'Espaciado'), h('div.row', fld('Anterior', sb), fld('Posterior', sa)), h('div.row', fld('Interlineado', lhMode), fld('En', lh))),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        const lv = lhMode.value === 'm' ? PR.clamp(ui.numOf(lh) || 1, 0.5, 9.99) : +lhMode.value;
        const mar = ui.numOf(before), hg = ui.numOf(hang);
        TE().applyPara({ al: al.value, mar: mar != null ? PR.round(fromU(mar), 2) || null : undefined, hang: hg != null ? PR.round(fromU(hg), 2) || null : undefined, sb: PR.clamp(ui.numOf(sb) || 0, 0, 1584) || null, sa: PR.clamp(ui.numOf(sa) || 0, 0, 1584) || null, lh: lv }, 'Párrafo');
      } }],
    });
  };

  // ================================================================ zoom y estadísticas
  D.zoom = function () {
    const a = A();
    const pct = numBox(Math.round(a.z * 100), '%', 64, 0);
    const presets = ui.radios('zm', [['fit', 'Ajustar'], ['4', '400 %'], ['2', '200 %'], ['1', '100 %'], ['0.66', '66 %'], ['0.5', '50 %'], ['0.33', '33 %']], a.zoom === 'fit' ? 'fit' : '', (v) => { if (v !== 'fit') pct.querySelector('input').value = Math.round(+v * 100); });
    ui.dialog({ title: 'Zoom', width: 320, body: h('div', presets, fld('Porcentaje', pct)), buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => { const v = presets.value(); if (v === 'fit') a.setZoom('fit'); else a.setZoom(PR.clamp((ui.numOf(pct) || 100) / 100, 0.1, 4)); } }] });
  };
  D.stats = function () {
    const d = A().deck.data;
    let words = 0, chars = 0, paras = 0, notesW = 0, imgs = 0, shapes = 0, anims = 0;
    for (const s of d.slides) {
      for (const b of O.bodies(s)) { const t = T.plain(b.paras); words += PR.countWords(t); chars += t.replace(/\s/g, '').length; paras += b.paras.filter((p) => T.paraText(p).trim()).length; }
      notesW += PR.countWords(s.notes || '');
      O.walk(s.els, (e) => { if (e.type === 'image') imgs++; else if (e.type !== 'group') shapes++; });
      anims += (s.anims || []).length;
    }
    const minutes = Math.max(1, Math.round((notesW || words * 1.6) / 130));
    const rows = [['Diapositivas', d.slides.length], ['Ocultas', d.slides.filter((s) => s.hidden).length], ['Palabras en las diapositivas', words], ['Caracteres (sin espacios)', chars], ['Párrafos', paras], ['Palabras en las notas', notesW], ['Imágenes', imgs], ['Otros objetos', shapes], ['Animaciones', anims], ['Duración estimada al presentar', '≈ ' + minutes + ' min']];
    ui.dialog({ title: 'Estadísticas', width: 400, body: h('table.kv-table', ...rows.map(([k, v]) => h('tr', h('td', k), h('td', String(v))))), buttons: [{ label: 'Cerrar', primary: true }] });
  };

  // ================================================================ texto alternativo
  D.altText = function (el) {
    const a = A();
    const ta = h('textarea.inp', { rows: 5, placeholder: 'Describe el objeto y su contexto para quien usa un lector de pantalla (una o dos frases).' });
    ta.value = el.alt || '';
    const deco = ui.check('Marcar como decorativo', !!el.decor, (on) => { ta.disabled = on; });
    ta.disabled = !!el.decor;
    const gen = h('button.btn.small', { type: 'button', onclick: async () => {
      if (!PR.assist) return;
      gen.disabled = true; gen.textContent = 'Generando…';
      try { const t = await PR.assist.altFor(el); if (t) ta.value = t; } catch (e) { ui.toast(e.message || String(e)); }
      gen.disabled = false; gen.textContent = 'Generar con IA';
    } }, 'Generar con IA');
    ui.dialog({ title: 'Texto alternativo', width: 460, body: h('div', ta, h('div.row', deco, h('span.fixed', gen)), h('p.muted.small', 'Los objetos decorativos (bordes, adornos…) no aportan información y los lectores de pantalla los omiten.')),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        a.tx('Texto alternativo', () => { const x = O.el(a.slide(), el.id); if (!x) return; const v = ta.value.trim(); if (v) x.alt = v; else delete x.alt; if (deco.input.checked) x.decor = true; else delete x.decor; });
      } }] });
  };

  // ================================================================ configurar la presentación y presentaciones personalizadas
  D.setupShow = function () {
    const a = A(), d = a.deck.data, sh = d.show;
    const type = ui.radios('sst', [['full', 'Realizada por un orador (pantalla completa)'], ['window', 'Examinada de forma individual (ventana)'], ['kiosk', 'Examinada en exposición (pantalla completa, bucle)']], sh.kiosk ? 'kiosk' : sh.window ? 'window' : 'full');
    const loop = ui.check('Repetir el ciclo hasta presionar Esc', !!sh.loop), noAnim = ui.check('Mostrar sin animación', !!sh.noAnim), noTrans = ui.check('Mostrar sin transiciones', !!sh.noTrans);
    const pen = ui.colorButton(sh.pen || '#e81123', null, false, false), laser = ui.colorButton(sh.laser || '#ff2a2a', null, false, false);
    const n = d.slides.length;
    const range = ui.radios('ssr', [['all', 'Todas'], ['range', 'Desde'], ['custom', 'Presentación personalizada']].filter((x) => x[0] !== 'custom' || d.customShows.length), sh.custom ? 'custom' : sh.from ? 'range' : 'all');
    const from = numBox(sh.from || 1, '', 50, 0), to = numBox(sh.to || n, '', 50, 0);
    const custom = ui.select(d.customShows.map((c) => [c.id, c.name]), sh.custom || (d.customShows[0] && d.customShows[0].id));
    const adv = ui.radios('ssa', [['manual', 'Manualmente'], ['timings', 'Usar los intervalos guardados']], sh.useTimings === false ? 'manual' : 'timings');
    const presenter = ui.check('Usar la vista Moderador', sh.presenter !== false);
    const lang = ui.select([['es-ES', 'Español (España)'], ['es-MX', 'Español (México)'], ['es-US', 'Español (EE. UU.)'], ['en-US', 'Inglés (EE. UU.)'], ['en-GB', 'Inglés (Reino Unido)'], ['fr-FR', 'Francés'], ['de-DE', 'Alemán'], ['it-IT', 'Italiano'], ['pt-BR', 'Portugués (Brasil)'], ['ca-ES', 'Catalán']], sh.lang || 'es-ES');
    ui.dialog({
      title: 'Configurar la presentación', width: 600,
      body: h('div.ss-dlg', h('div.row',
        h('div', h('div.field-label', 'Tipo de presentación'), type, h('div.field-label', 'Opciones'), loop, noAnim, noTrans, h('div.row', fld('Color del lápiz', pen), fld('Color del puntero láser', laser))),
        h('div', h('div.field-label', 'Mostrar diapositivas'), range, h('div.row', h('span.fixed', 'de'), h('span.fixed', from), h('span.fixed', 'a'), h('span.fixed', to)), d.customShows.length ? custom : null,
          h('div.field-label', 'Avance de diapositivas'), adv, h('div.field-label', 'Varios monitores'), presenter, fld('Idioma de los subtítulos', lang)))),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        a.tx('Configurar la presentación', () => {
          const t = type.value(), r = range.value();
          Object.assign(d.show, {
            kiosk: t === 'kiosk', window: t === 'window', loop: loop.input.checked || t === 'kiosk', noAnim: noAnim.input.checked, noTrans: noTrans.input.checked,
            pen: pen.getColor() || '#e81123', laser: laser.getColor() || '#ff2a2a', useTimings: adv.value() !== 'manual', presenter: presenter.input.checked, lang: lang.value,
            from: r === 'range' ? PR.clamp(ui.numOf(from) || 1, 1, n) : null, to: r === 'range' ? PR.clamp(ui.numOf(to) || n, 1, n) : null, custom: r === 'custom' ? custom.value || null : null,
          });
        });
      } }],
    });
  };
  D.customShows = function () {
    const a = A();
    const list = h('div.list.cs-list');
    let selId = null;
    const paint = () => {
      const d = a.deck.data;
      list.replaceChildren(...d.customShows.map((c) => { const it = h('div.list-item' + (c.id === selId ? '.on' : ''), c.name + ' (' + c.slides.length + ')'); it.addEventListener('click', () => { selId = c.id; paint(); }); it.addEventListener('dblclick', () => edit(c)); return it; }));
      if (!d.customShows.length) list.append(h('div.muted.small', { style: { padding: '8px' } }, 'Todavía no hay presentaciones personalizadas.'));
    };
    const edit = (cs) => {
      const d = a.deck.data;
      const name = h('input.inp', { type: 'text', value: cs ? cs.name : 'Presentación personalizada ' + (d.customShows.length + 1) });
      const order = cs ? cs.slides.filter((id) => d.slides.some((s) => s.id === id)) : [];
      const left = h('div.list.cs-src'), right = h('div.list.cs-dst');
      let pickL = new Set(), pickR = -1;
      const draw = () => {
        left.replaceChildren(...d.slides.map((s, i) => { const it = h('label.list-item', h('input', { type: 'checkbox', checked: pickL.has(s.id), onchange: (e) => { if (e.target.checked) pickL.add(s.id); else pickL.delete(s.id); } }), ' ' + (i + 1) + '. ' + (O.title(s) || 'Sin título')); return it; }));
        right.replaceChildren(...order.map((id, k) => { const s = d.slides.find((x) => x.id === id); const it = h('div.list-item' + (k === pickR ? '.on' : ''), (k + 1) + '. ' + (s ? O.title(s) || 'Sin título' : '')); it.addEventListener('click', () => { pickR = k; draw(); }); return it; }));
      };
      draw();
      const mid = h('div.cs-mid',
        h('button.btn.small', { type: 'button', onclick: () => { d.slides.forEach((s) => { if (pickL.has(s.id)) order.push(s.id); }); pickL = new Set(); draw(); } }, 'Agregar »'),
        h('button.btn.small', { type: 'button', onclick: () => { if (pickR >= 0) { order.splice(pickR, 1); pickR = Math.min(pickR, order.length - 1); draw(); } } }, '« Quitar'),
        h('button.btn.small', { type: 'button', onclick: () => { if (pickR > 0) { [order[pickR - 1], order[pickR]] = [order[pickR], order[pickR - 1]]; pickR--; draw(); } } }, 'Subir'),
        h('button.btn.small', { type: 'button', onclick: () => { if (pickR >= 0 && pickR < order.length - 1) { [order[pickR + 1], order[pickR]] = [order[pickR], order[pickR + 1]]; pickR++; draw(); } } }, 'Bajar'));
      ui.dialog({ title: 'Definir presentación personalizada', width: 680, body: h('div', fld('Nombre', name), h('div.cs-edit', h('div', h('div.field-label', 'Diapositivas de la presentación'), left), mid, h('div', h('div.field-label', 'Diapositivas de la personalizada'), right))),
        buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
          if (!order.length) { ui.toast('Agrega al menos una diapositiva.'); return false; }
          a.tx('Presentación personalizada', () => {
            const dd = a.deck.data;
            if (cs) { const x = dd.customShows.find((y) => y.id === cs.id); if (x) { x.name = name.value.trim() || x.name; x.slides = order.slice(); } }
            else { const nc = { id: PR.uid('cs'), name: name.value.trim() || 'Personalizada', slides: order.slice() }; dd.customShows.push(nc); selId = nc.id; }
          });
          paint();
          return undefined;
        } }] });
    };
    paint();
    const cur = () => a.deck.data.customShows.find((c) => c.id === selId);
    ui.dialog({ title: 'Presentaciones personalizadas', width: 480, body: h('div.cs-dlg', list, h('div.cs-btns',
      h('button.btn', { type: 'button', onclick: () => edit(null) }, 'Nueva…'),
      h('button.btn', { type: 'button', onclick: () => { if (cur()) edit(cur()); } }, 'Modificar…'),
      h('button.btn', { type: 'button', onclick: () => { const c = cur(); if (!c) return; a.tx('Quitar presentación personalizada', () => { const dd = a.deck.data; dd.customShows = dd.customShows.filter((x) => x.id !== c.id); if (dd.show.custom === c.id) dd.show.custom = null; }); selId = null; paint(); } }, 'Quitar'),
      h('button.btn', { type: 'button', onclick: () => { const c = cur(); if (!c) return; a.tx('Copiar presentación personalizada', () => { a.deck.data.customShows.push({ id: PR.uid('cs'), name: 'Copia de ' + c.name, slides: c.slides.slice() }); }); paint(); } }, 'Copiar'))),
    buttons: [{ label: 'Presentar', action: () => { const c = cur(); if (!c) { ui.toast('Elige una presentación personalizada.'); return false; } setTimeout(() => PR.show.start(0, { custom: c.id }), 50); return undefined; } }, { label: 'Cerrar', primary: true }] });
  };

  // ================================================================ iconos, símbolos y ecuaciones
  D.icons = function (cb) {
    const SH = PR.shapes, cats = SH.ICONS;
    const chosen = new Set();
    const q = h('input.inp', { type: 'search', placeholder: 'Buscar iconos (persona, flecha, correo…)', autofocus: true });
    const box = h('div.ic-scroll');
    const count = h('span.muted.small');
    const paint = () => {
      const f = PR.fold(q.value.trim());
      box.replaceChildren();
      for (const cat of Object.keys(cats)) {
        const ids = Object.keys(cats[cat]).filter((id) => !f || PR.fold(cats[cat][id][0]).includes(f) || PR.fold(cat).includes(f) || id.toLowerCase().includes(f));
        if (!ids.length) continue;
        const grid = h('div.ic-grid');
        for (const id of ids) {
          const b = h('button.ic-item' + (chosen.has(id) ? '.on' : ''), { type: 'button', title: cats[cat][id][0] });
          b.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + cats[cat][id][1] + '"/></svg>';
          b.addEventListener('click', () => { if (chosen.has(id)) chosen.delete(id); else chosen.add(id); b.classList.toggle('on', chosen.has(id)); count.textContent = chosen.size ? chosen.size + ' seleccionados' : ''; });
          b.addEventListener('dblclick', () => { chosen.add(id); close(); cb(Array.from(chosen)); });
          grid.appendChild(b);
        }
        box.append(h('div.field-label', cat), grid);
      }
      if (!box.children.length) box.append(h('p.muted', 'No hay iconos con ese nombre.'));
    };
    q.addEventListener('input', paint);
    paint();
    const close = ui.dialog({ title: 'Insertar iconos', width: 640, body: h('div', q, box), buttons: [{ left: true, el: count }, { label: 'Cancelar' }, { label: 'Insertar', primary: true, action: () => { if (!chosen.size) { ui.toast('Elige uno o varios iconos.'); return false; } cb(Array.from(chosen)); return undefined; } }] });
  };
  const SYMBOLS = {
    'Más usados': '©®™°±×÷≠≈≤≥∞√∑∏∫∂∆µπΩ€£¥¢§¶†‡•…‰′″←↑→↓↔⇒⇔✓✗★☆♥♦♣♠',
    'Latín': 'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿŒœŠšŽžŸ¡¿ªº',
    'Griego': 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψωϑϕϖ',
    'Matemáticas': '+−×÷=≠≈≡≤≥<>±∓∞∝∑∏∐∫∬∮∂∇∆√∛∜∠∡⊥∥∩∪⊂⊃⊆⊇∈∉∋∅∀∃∄¬∧∨⊕⊗⇒⇔∴∵ℕℤℚℝℂ℘ℵ⌊⌋⌈⌉⟨⟩°′″',
    'Flechas': '←↑→↓↔↕↖↗↘↙⇐⇑⇒⇓⇔⇕⟵⟶⟷↩↪↺↻➔➜➝➞➟➠➡⬅⬆⬇',
    'Monedas': '€$£¥¢₩₹₽₺₿₱₦₫₴₸฿',
    'Formas': '■□▪▫▲△▶▷▼▽◀◁◆◇○●◎◐◑★☆✦✧✩✪✱✲✳✴✵✶✷✸❖❤',
    'Puntuación': '«»‹›“”‘’„‚–—―…·•‣◦⁃※¡¿§¶†‡‰‱',
    'Emoji': '😀😃😄😁😊😍🤔😎👍👎👏🙌💡🔥⭐✅❌⚠️📈📉📊📌📎📝📅⏰🎯🚀💼🏆🎉🌍💬🔒🔑🛠️📦',
  };
  D.symbols = function (cb) {
    const font = ui.select([['', '(texto normal)'], ['Segoe UI Symbol', 'Segoe UI Symbol'], ['Cambria Math', 'Cambria Math'], ['Wingdings', 'Wingdings'], ['Segoe UI Emoji', 'Segoe UI Emoji']], '');
    const box = h('div.sym-scroll');
    const recentKey = 'pr.recentSymbols';
    const recent = (() => { try { return JSON.parse(localStorage.getItem(recentKey) || '[]'); } catch (e) { return []; } })();
    const info = h('span.muted.small');
    const put = (ch) => { cb(ch, font.value || null); try { localStorage.setItem(recentKey, JSON.stringify([ch].concat(recent.filter((x) => x !== ch)).slice(0, 20))); } catch (e) { /* */ } info.textContent = 'Insertado: ' + ch + ' (U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + ')'; };
    const groups = Object.assign(recent.length ? { 'Usados recientemente': recent.join('') } : {}, SYMBOLS);
    for (const g of Object.keys(groups)) {
      const grid = h('div.sym-grid');
      for (const ch of Array.from(groups[g])) { if (ch === '️') continue; grid.appendChild(h('button.sym', { type: 'button', title: 'U+' + ch.codePointAt(0).toString(16).toUpperCase(), onclick: () => put(ch) }, ch)); }
      box.append(h('div.field-label', g), grid);
    }
    const code = h('input.inp', { type: 'text', placeholder: 'Código Unicode (p. ej. 2192)', style: { width: '180px' } });
    const byCode = h('button.btn.small', { type: 'button', onclick: () => { const n = parseInt(code.value.replace(/^u\+/i, ''), 16); if (n > 31 && n < 0x10ffff) put(String.fromCodePoint(n)); } }, 'Insertar');
    ui.dialog({ title: 'Símbolos', width: 560, body: h('div', fld('Fuente', font), box, h('div.row', h('span.fixed', code), h('span.fixed', byCode))), buttons: [{ left: true, el: info }, { label: 'Cerrar', primary: true }] });
  };
  // ecuaciones en formato lineal sencillo -> texto matemático Unicode
  const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };
  const OPS = { sum: '∑', prod: '∏', int: '∫', iint: '∬', oint: '∮', partial: '∂', nabla: '∇', infty: '∞', inf: '∞', pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', propto: '∝', to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔', in: '∈', notin: '∉', subset: '⊂', supset: '⊃', cup: '∪', cap: '∩', forall: '∀', exists: '∃', emptyset: '∅', angle: '∠', perp: '⊥', parallel: '∥', degree: '°', deg: '°', cdots: '⋯', ldots: '…', sqrt: '√', cbrt: '∛', therefore: '∴', because: '∵', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ' };
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ', x: 'ˣ', y: 'ʸ', a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', k: 'ᵏ', m: 'ᵐ', t: 'ᵗ' };
  const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', a: 'ₐ', e: 'ₑ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', x: 'ₓ' };
  D.mathText = function (src) {
    let s = String(src || '');
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\(([^()\s]{1})\)\/\(([^()\s]{1})\)/g, '$1⁄$2');
    s = s.replace(/\\?sqrt\{([^{}]*)\}/g, '√($1)').replace(/\\([A-Za-z]+)/g, (m, w) => GREEK[w] || OPS[w] || m);
    const conv = (map) => (m, g1, g2) => { const t = g1 != null ? g1 : g2; const out = Array.from(t).map((ch) => map[ch]); return out.every(Boolean) ? out.join('') : null; };
    s = s.replace(/\^\{([^{}]*)\}|\^(\S)/g, (m, a, b) => conv(SUP)(m, a, b) || '^(' + (a != null ? a : b) + ')');
    s = s.replace(/_\{([^{}]*)\}|_(\S)/g, (m, a, b) => conv(SUB)(m, a, b) || '_(' + (a != null ? a : b) + ')');
    s = s.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠').replace(/\+-/g, '±').replace(/->/g, '→').replace(/\*/g, '·');
    return s;
  };
  const EQUATIONS = [
    ['Área del círculo', 'A = \\pi r^2'], ['Teorema de Pitágoras', 'a^2 + b^2 = c^2'], ['Fórmula cuadrática', 'x = (−b \\pm \\sqrt{b^2 − 4ac}) / 2a'],
    ['Binomio de Newton', '(x + a)^n = \\sum_{k=0}^n (n k) x^k a^{n−k}'], ['Identidad trigonométrica', '\\sin^2 \\theta + \\cos^2 \\theta = 1'], ['Energía', 'E = mc^2'],
    ['Serie de Taylor', 'e^x = 1 + x/1! + x^2/2! + x^3/3! + \\cdots'], ['Ley de Ohm', 'V = I · R'], ['Media', 'x̄ = (1/n) \\sum x_i'], ['Integral', '\\int_a^b f(x) dx = F(b) − F(a)'],
  ];
  D.equation = function (cb) {
    const inp = h('textarea.inp.eq-in', { rows: 3, spellcheck: false, placeholder: 'Por ejemplo: x^2 + y^2 = r^2   ·   \\alpha \\le \\beta   ·   \\sqrt{2}' });
    const out = h('div.eq-preview');
    const upd = () => { out.textContent = D.mathText(inp.value) || ' '; };
    inp.addEventListener('input', upd);
    const pre = h('div.eq-presets', ...EQUATIONS.map(([n, e]) => h('button.btn.small', { type: 'button', title: n, onclick: () => { inp.value = e; upd(); } }, n)));
    const keys = h('div.eq-keys', ...['α', 'β', 'π', 'θ', 'Σ', '∫', '√', '∞', '±', '≤', '≥', '≠', '≈', '→', '·', '×', '÷', '°', '²', '³', '½'].map((k) => h('button.sym', { type: 'button', onclick: () => { inp.setRangeText(k, inp.selectionStart, inp.selectionEnd, 'end'); inp.focus(); upd(); } }, k)));
    upd();
    ui.dialog({ title: 'Ecuación', width: 600, body: h('div', h('div.field-label', 'Ecuaciones frecuentes'), pre, fld('Escribe la ecuación (^ superíndice, _ subíndice, \\pi, \\sqrt{}, \\sum…)', inp), keys, h('div.field-label', 'Vista previa'), out),
      buttons: [{ label: 'Cancelar' }, { label: 'Insertar', primary: true, action: () => { const t = D.mathText(inp.value).trim(); if (!t) return false; cb(t); return undefined; } }] });
  };

  // ================================================================ tablas y gráficos
  D.table = function () {
    const rows = numBox(3, '', 60, 0), cols = numBox(4, '', 60, 0);
    ui.dialog({ title: 'Insertar tabla', width: 300, body: h('div.row', fld('Columnas', cols), fld('Filas', rows)), buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => { C().insertTable({ rows: PR.clamp(Math.round(ui.numOf(rows) || 3), 1, 75), cols: PR.clamp(Math.round(ui.numOf(cols) || 4), 1, 30) }); } }] });
  };
  D.chartPicker = function (cb) {
    const theme = A().deck.theme;
    let sel = 0;
    const grid = h('div.ch-grid');
    const big = h('div.ch-big');
    const showBig = () => { const K = PR.chart.KINDS[sel]; const ch = Object.assign(O.chartData(K.id), K.stack && K.stack !== 'none' ? { stack: K.stack } : {}, K.markers ? { markers: true } : {}, K.smooth ? { smooth: true } : {}); big.innerHTML = PR.chart.svg(ch, 420, 250, theme); };
    PR.chart.KINDS.forEach((K, i) => {
      const ch = Object.assign(O.chartData(K.id), K.stack && K.stack !== 'none' ? { stack: K.stack } : {}, K.markers ? { markers: true } : {}, K.smooth ? { smooth: true } : {}, { title: '', legend: 'none' });
      const b = h('button.ch-item' + (i === sel ? '.on' : ''), { type: 'button', title: K.n });
      b.innerHTML = '<span class="ch-svg">' + PR.chart.svg(ch, 120, 76, theme) + '</span>';
      b.appendChild(h('span.small', K.n));
      b.addEventListener('click', () => { sel = i; grid.querySelectorAll('.ch-item').forEach((x, k) => x.classList.toggle('on', k === i)); showBig(); });
      b.addEventListener('dblclick', () => { close(); cb(i); });
      grid.appendChild(b);
    });
    showBig();
    const close = ui.dialog({ title: 'Insertar gráfico', width: 860, body: h('div.ch-dlg', grid, big), buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => { cb(sel); } }] });
  };
  // hoja de datos del gráfico: primera fila = series, primera columna = categorías
  D.chartData = function (el) {
    const ch = el.chart;
    const scatter = ch.kind === 'scatter';
    const grid = [['', ...ch.series.map((s) => s.n)]].concat(ch.cats.map((c, i) => [String(c), ...ch.series.map((s) => (s.v[i] == null ? '' : PR.fmtNum(s.v[i], 4)))]));
    const tbl = h('table.cd-table');
    const preview = h('div.cd-preview');
    const read = () => {
      const rows = Array.from(tbl.rows).map((tr) => Array.from(tr.cells).map((td) => (td.querySelector('input') ? td.querySelector('input').value : '')));
      const head = rows[0] || [];
      const body = rows.slice(1).filter((r) => r.some((x) => String(x).trim()));
      const series = head.slice(1).map((n, k) => ({ n: n || 'Serie ' + (k + 1), v: body.map((r) => PR.num(r[k + 1])) })).filter((s, k) => head[k + 1] !== undefined);
      const old = ch.series;
      series.forEach((s, k) => { if (old[k] && old[k].c) s.c = old[k].c; if (old[k] && old[k].pc) s.pc = old[k].pc; });
      return { cats: body.map((r) => r[0]), series };
    };
    const repaint = () => { try { const dt = read(); preview.innerHTML = PR.chart.svg(Object.assign({}, ch, dt), 360, 220, A().deck.theme); } catch (e) { /* datos incompletos */ } };
    const build = (data) => {
      tbl.replaceChildren();
      data.forEach((r, ri) => {
        const tr = h('tr');
        r.forEach((v, ci) => {
          const inp = h('input.cd-cell' + (ri === 0 || ci === 0 ? '.hd' : ''), { type: 'text', value: v == null ? '' : v, 'aria-label': ri === 0 ? (ci === 0 ? 'Esquina' : 'Nombre de la serie ' + ci) : ci === 0 ? 'Categoría ' + ri : 'Valor' });
          inp.addEventListener('input', repaint);
          inp.addEventListener('keydown', (e) => {
            const move = (dr, dc) => { const t = tbl.rows[ri + dr] && tbl.rows[ri + dr].cells[ci + dc]; if (t) { const x = t.querySelector('input'); x.focus(); x.select(); e.preventDefault(); } };
            if (e.key === 'Enter' || e.key === 'ArrowDown') move(1, 0); else if (e.key === 'ArrowUp') move(-1, 0);
          });
          // pegar desde una hoja de cálculo (texto con tabuladores)
          inp.addEventListener('paste', (e) => {
            const t = (e.clipboardData || window.clipboardData).getData('text');
            if (!/[\t\n]/.test(t)) return;
            e.preventDefault();
            const cur = Array.from(tbl.rows).map((x) => Array.from(x.cells).map((td) => td.querySelector('input').value));
            const lines = t.replace(/\r/g, '').split('\n').filter((l, k, arr) => l || k < arr.length - 1).map((l) => l.split('\t'));
            lines.forEach((cells, dr) => cells.forEach((v, dc) => { const R2 = ri + dr, C2 = ci + dc; while (cur.length <= R2) cur.push(new Array(cur[0].length).fill('')); for (const row of cur) while (row.length <= C2) row.push(''); cur[R2][C2] = v; }));
            build(cur); repaint();
          });
          tr.appendChild(h('td', inp));
        });
        tbl.appendChild(tr);
      });
    };
    build(grid);
    repaint();
    const cur = () => Array.from(tbl.rows).map((x) => Array.from(x.cells).map((td) => td.querySelector('input').value));
    const tools = h('div.cd-tools',
      h('button.btn.small', { type: 'button', onclick: () => { const c = cur(); c.push(new Array(c[0].length).fill('')); c[c.length - 1][0] = scatter ? '' : 'Categoría ' + (c.length - 1); build(c); repaint(); } }, '+ Fila'),
      h('button.btn.small', { type: 'button', onclick: () => { const c = cur(); if (c.length > 2) { c.pop(); build(c); repaint(); } } }, '− Fila'),
      h('button.btn.small', { type: 'button', onclick: () => { const c = cur(); c.forEach((r, i) => r.push(i === 0 ? 'Serie ' + r.length : '')); build(c); repaint(); } }, '+ Serie'),
      h('button.btn.small', { type: 'button', onclick: () => { const c = cur(); if (c[0].length > 2) { c.forEach((r) => r.pop()); build(c); repaint(); } } }, '− Serie'),
      h('button.btn.small', { type: 'button', onclick: () => { const c = cur(); const t = c[0].map((_, k) => c.map((r) => r[k])); build(t); repaint(); } }, 'Intercambiar filas y columnas'));
    ui.dialog({ title: 'Datos del gráfico', width: 860, body: h('div.cd-dlg', h('div.cd-left', tools, h('div.cd-scroll', tbl), h('p.muted.small', 'Puedes pegar datos copiados de una hoja de cálculo.')), preview),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => { const dt = read(); if (!dt.series.length || !dt.cats.length) { ui.toast('El gráfico necesita al menos una serie y una categoría.'); return false; } C().setChartData(el.id, dt); return undefined; } }] });
  };

  // ================================================================ SmartArt
  D.smartArt = function (cb, layout) {
    const SM = PR.smart;
    let cur = layout || SM.LAYOUTS[0].id;
    const ta = h('textarea.inp.sm-in', { rows: 10, spellcheck: true });
    // texto inicial: el del objeto seleccionado (si lo hay) o un ejemplo
    const one = A().one();
    let items = null;
    if (one && one.smart) items = SM.readItems(one);
    else if (one && one.tx) items = SM.fromParas(one.tx.paras);
    if (!items || !items.length) items = [{ t: 'Primer paso', kids: [] }, { t: 'Segundo paso', kids: [] }, { t: 'Tercer paso', kids: [] }];
    ta.value = items.map((it) => it.t + (it.kids || []).map((k) => '\n  ' + k.t).join('')).join('\n');
    const parse = () => {
      const out = [];
      for (const l of ta.value.replace(/\r/g, '').split('\n')) {
        if (!l.trim()) continue;
        const t = l.trim().replace(/^[-*•]\s+/, '');
        if (/^\s+/.test(l) && out.length) out[out.length - 1].kids.push({ t });
        else out.push({ t, kids: [] });
      }
      return out;
    };
    const prev = h('div.sm-prev');
    const list = h('div.sm-list');
    const paintPrev = () => { prev.innerHTML = SM.preview(cur, 420, 260, parse()); };
    const cats = [];
    for (const L of SM.LAYOUTS) { if (!cats.includes(L.cat)) cats.push(L.cat); }
    for (const cat of cats) {
      list.append(h('div.field-label', cat));
      const g = h('div.sm-grid');
      for (const L of SM.LAYOUTS.filter((x) => x.cat === cat)) {
        const b = h('button.sm-item' + (L.id === cur ? '.on' : ''), { type: 'button', title: L.n });
        b.innerHTML = '<span class="sm-ico">' + SM.preview(L.id, 96, 60) + '</span>';
        b.appendChild(h('span.small', L.n));
        b.addEventListener('click', () => { cur = L.id; list.querySelectorAll('.sm-item').forEach((x) => x.classList.toggle('on', x === b)); paintPrev(); });
        g.appendChild(b);
      }
      list.append(g);
    }
    ta.addEventListener('input', PR.debounce(paintPrev, 200));
    paintPrev();
    ui.dialog({ title: 'Elegir un gráfico SmartArt', width: 900, body: h('div.sm-dlg', list, h('div.sm-right', prev, fld('Texto (una línea por elemento; con sangría, subelementos)', ta))),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => { const it = parse(); if (!it.length) { ui.toast('Escribe al menos un elemento.'); return false; } cb(cur, it); return undefined; } }] });
  };

  // ================================================================ elegir diapositivas
  D.pickSlides = function (title, msg, pre) {
    return new Promise((res) => {
      const d = A().deck.data;
      const chosen = new Set(pre || []);
      const grid = h('div.pick-grid');
      d.slides.forEach((s, i) => {
        const cb = h('input', { type: 'checkbox', checked: chosen.has(s.id) });
        cb.addEventListener('change', () => { if (cb.checked) chosen.add(s.id); else chosen.delete(s.id); });
        grid.appendChild(h('label.pick-item', thumb(d, s, 150), h('span.pick-cap', cb, ' ' + (i + 1) + '. ' + (O.title(s) || 'Sin título'))));
      });
      let out = null;
      ui.dialog({ title, width: 760, body: h('div', msg ? h('p.dlg-msg', msg) : null, grid), buttons: [{ label: 'Cancelar' }, { label: 'Insertar', primary: true, action: () => { if (!chosen.size) { ui.toast('Elige al menos una diapositiva.'); return false; } out = d.slides.filter((s) => chosen.has(s.id)).map((s) => s.id); return undefined; } }], onClose: () => res(out) });
    });
  };

  // ================================================================ vínculos y acciones
  // texto seleccionado entre dos posiciones {p, o}
  const selText = (paras, a, b) => {
    const [x, y] = T.ordered(a, b), out = [];
    for (let p = x.p; p <= y.p; p++) { const t = T.paraText(paras[p]); out.push(t.slice(p === x.p ? x.o : 0, p === y.p ? y.o : t.length)); }
    return out.join(' ').trim();
  };
  D.link = function (isAction) {
    const a = A(), d = a.deck.data;
    let curLink = null, display = '';
    if (TE().active) {
      try { const tg = TE().targets()[0]; const c = T.common(tg.paras, tg.a, tg.b); curLink = c.props.link || null; display = selText(tg.paras, tg.a, tg.b); } catch (e) { /* */ }
    } else if (a.one()) curLink = a.one().link || null;
    const kind = curLink ? (curLink.url && /^mailto:/i.test(curLink.url) ? 'mail' : curLink.url ? 'web' : curLink.slide || curLink.act ? 'place' : 'web') : 'web';
    const url = h('input.inp', { type: 'text', value: curLink && curLink.url && !/^mailto:/i.test(curLink.url) ? curLink.url : '', placeholder: 'https://…' });
    const tip = h('input.inp', { type: 'text', value: (curLink && curLink.tip) || '', placeholder: 'Texto de ayuda al pasar el ratón (opcional)' });
    const disp = h('input.inp', { type: 'text', value: display, placeholder: 'Texto que se muestra' });
    const mail = h('input.inp', { type: 'email', value: curLink && /^mailto:/i.test(curLink.url || '') ? decodeURIComponent(curLink.url.replace(/^mailto:/i, '').split('?')[0]) : '', placeholder: 'nombre@ejemplo.com' });
    const subj = h('input.inp', { type: 'text', placeholder: 'Asunto (opcional)' });
    const places = h('div.list.lk-places');
    let place = curLink ? (curLink.slide ? 's:' + curLink.slide : curLink.act ? 'a:' + curLink.act : null) : null;
    const PL = [['first', 'Primera diapositiva'], ['last', 'Última diapositiva'], ['next', 'Diapositiva siguiente'], ['prev', 'Diapositiva anterior'], ['lastViewed', 'Última diapositiva vista'], ['end', 'Terminar la presentación']];
    const paintPlaces = () => {
      places.replaceChildren(
        ...PL.map(([k, n]) => { const it = h('div.list-item' + (place === 'a:' + k ? '.on' : ''), n); it.addEventListener('click', () => { place = 'a:' + k; paintPlaces(); }); return it; }),
        h('div.list-sep', 'Títulos de las diapositivas'),
        ...d.slides.map((s, i) => { const it = h('div.list-item' + (place === 's:' + s.id ? '.on' : ''), (i + 1) + '. ' + (O.title(s) || 'Sin título')); it.addEventListener('click', () => { place = 's:' + s.id; paintPlaces(); }); return it; }));
    };
    paintPlaces();
    const tabs = [
      { label: 'Página web', body: h('div', fld('Dirección', url), !isAction && TE().active ? fld('Texto', disp) : null, fld('Información en pantalla', tip)) },
      { label: 'Lugar de esta presentación', body: places },
      { label: 'Correo electrónico', body: h('div', fld('Dirección de correo', mail), fld('Asunto', subj)) },
    ];
    const start = kind === 'place' ? 1 : kind === 'mail' ? 2 : 0;
    const tabsEl = ui.tabs(tabs, start);
    const activeTab = () => Array.from(tabsEl.querySelectorAll('.tab')).findIndex((x) => x.classList.contains('on'));
    const buttons = [];
    if (curLink) buttons.push({ left: true, el: h('button.btn.danger-text', { type: 'button', onclick: () => { C().setLink(null); closeD(); } }, 'Quitar vínculo') });
    buttons.push({ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
      const t = activeTab();
      let L = null;
      if (t === 0) { let u = url.value.trim(); if (!u) { ui.toast('Escribe la dirección.'); return false; } if (!/^[a-z][\w+.-]*:/i.test(u)) u = 'https://' + u; L = { url: u }; }
      else if (t === 1) { if (!place) { ui.toast('Elige un lugar.'); return false; } L = place.startsWith('s:') ? { slide: place.slice(2) } : { act: place.slice(2) }; }
      else { const m = mail.value.trim(); if (!m) { ui.toast('Escribe la dirección de correo.'); return false; } L = { url: 'mailto:' + m + (subj.value.trim() ? '?subject=' + encodeURIComponent(subj.value.trim()) : '') }; }
      if (tip.value.trim()) L.tip = tip.value.trim();
      C().setLink(L, (disp.value.trim() || (L.url ? L.url.replace(/^mailto:/i, '') : '')));
      return undefined;
    } });
    const closeD = ui.dialog({ title: isAction ? 'Acción al hacer clic' : 'Insertar vínculo', width: 520, body: tabsEl, buttons });
  };

  // ================================================================ encabezado y pie de página
  D.headerFooter = function () {
    const a = A(), d = a.deck.data, ft = d.footer || {};
    const s = d.slides[a.cur];
    const date = ui.check('Fecha y hora', !!ft.date);
    const mode = ui.radios('hfd', [['auto', 'Actualizar automáticamente'], ['fixed', 'Fija']], ft.dateFixed ? 'fixed' : 'auto');
    const fmt = ui.select([['long', PR.dateText(new Date(), 'long')], ['short', PR.dateText(new Date(), 'short')], ['iso', PR.dateText(new Date(), 'iso')], ['full', PR.dateText(new Date(), 'full')]], ft.dateFmt || 'long');
    const fixed = h('input.inp', { type: 'text', value: ft.dateFixed || PR.dateText(new Date(), 'long') });
    const num = ui.check('Número de diapositiva', !!ft.num);
    const first = numBox(d.firstNum || 1, '', 50, 0);
    const text = ui.check('Pie de página', !!ft.text);
    const txt = h('input.inp', { type: 'text', value: ft.text || '' });
    const skip = ui.check('No mostrar en la diapositiva de título', ft.skipTitle !== false);
    const hideHere = ui.check('Ocultar en esta diapositiva', !!(s && s.noFooter));
    const apply = (all) => {
      a.tx('Encabezado y pie de página', () => {
        d.footer = Object.assign({}, d.footer, { date: date.input.checked, dateFixed: mode.value() === 'fixed' ? fixed.value.trim() : '', dateFmt: fmt.value, num: num.input.checked, text: text.input.checked ? txt.value.trim() : '', skipTitle: skip.input.checked });
        d.firstNum = Math.max(0, Math.round(ui.numOf(first) || 1)) === 1 ? undefined : Math.round(ui.numOf(first));
        if (all) d.slides.forEach((x) => { delete x.noFooter; });
        const cur = d.slides[a.cur];
        if (cur) { if (hideHere.input.checked) cur.noFooter = true; else delete cur.noFooter; }
      });
    };
    ui.dialog({ title: 'Encabezado y pie de página', width: 480, body: h('div', date, h('div.hf-ind', mode, fmt, fixed), num, h('div.hf-ind', fld('Empezar la numeración en', first)), text, h('div.hf-ind', txt), skip, hideHere),
      buttons: [{ label: 'Cancelar' }, { label: 'Aplicar', action: () => apply(false) }, { label: 'Aplicar a todas', primary: true, action: () => apply(true) }] });
  };

  // ================================================================ tamaño de diapositiva y colores
  D.slideSize = function () {
    const d = A().deck.data;
    const u = PR.unitLabel();
    const preset = ui.select(TH.SIZES.map((s) => [s.id, s.n]).concat([['custom', 'Personalizado']]), TH.SIZES.some((s) => s.id === d.size.id) ? d.size.id : 'custom');
    const w = numBox(toU(d.size.w), u, 80), hh = numBox(toU(d.size.h), u, 80);
    preset.addEventListener('change', () => { const s = TH.size(preset.value); if (s) { w.querySelector('input').value = PR.fmtNum(toU(s.w), 2); hh.querySelector('input').value = PR.fmtNum(toU(s.h), 2); } });
    const orient = ui.radios('sso', [['h', 'Horizontal'], ['v', 'Vertical']], d.size.w >= d.size.h ? 'h' : 'v', (v) => { const W = ui.numOf(w), H = ui.numOf(hh); if ((v === 'v' && W > H) || (v === 'h' && H > W)) { w.querySelector('input').value = PR.fmtNum(H, 2); hh.querySelector('input').value = PR.fmtNum(W, 2); } });
    const mode = ui.radios('ssm', [['fit', 'Asegurar el ajuste (reduce el contenido)'], ['max', 'Maximizar (puede recortarse)']], 'fit');
    ui.dialog({ title: 'Tamaño de diapositiva', width: 420, body: h('div', fld('Tamaño', preset), h('div.row', fld('Ancho', w), fld('Alto', hh)), h('div.field-label', 'Orientación'), orient, h('div.field-label', 'Al cambiar de tamaño'), mode),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => { const W = fromU(ui.numOf(w) || 0), H = fromU(ui.numOf(hh) || 0); if (!(W >= 72 && H >= 72 && W <= 4000 && H <= 4000)) { ui.toast('Tamaño no válido (entre 2,54 y 141 cm).'); return false; } C().applySize(PR.round(W, 2), PR.round(H, 2), mode.value()); return undefined; } }] });
  };
  D.customColors = function () {
    const a = A(), d = a.deck.data, cs = d.theme.colors;
    const NAMES = [['dk1', 'Texto/fondo: oscuro 1'], ['lt1', 'Texto/fondo: claro 1'], ['dk2', 'Texto/fondo: oscuro 2'], ['lt2', 'Texto/fondo: claro 2'], ['acc1', 'Énfasis 1'], ['acc2', 'Énfasis 2'], ['acc3', 'Énfasis 3'], ['acc4', 'Énfasis 4'], ['acc5', 'Énfasis 5'], ['acc6', 'Énfasis 6'], ['hlink', 'Hipervínculo'], ['folHlink', 'Hipervínculo visitado']];
    const inputs = {};
    const rows = NAMES.map(([k, n]) => { const inp = h('input', { type: 'color', value: PR.hex(cs[k]) || '#000000' }); inputs[k] = inp; return h('label.cc-row', h('span', n), inp); });
    const name = h('input.inp', { type: 'text', value: 'Personalizado 1' });
    ui.dialog({ title: 'Crear colores del tema', width: 420, body: h('div', h('div.cc-grid', ...rows), fld('Nombre', name)),
      buttons: [{ left: true, el: h('button.btn.small', { type: 'button', onclick: () => { for (const [k] of NAMES) inputs[k].value = PR.hex(cs[k]) || '#000000'; } }, 'Restablecer') }, { label: 'Cancelar' }, { label: 'Guardar', primary: true, action: () => {
        a.tx('Colores del tema', () => { const c = {}; for (const [k] of NAMES) c[k] = inputs[k].value; d.theme.colors = c; d.theme.colorsId = 'custom'; d.theme.colorsName = name.value.trim() || 'Personalizado'; });
      } }] });
  };

  // ================================================================ recortar vídeo o audio
  D.mediaTrim = function (el) {
    const a = A();
    const url = el.embed ? null : a.deck.media(el.src);
    if (!url) { ui.toast('Solo se pueden recortar los vídeos y audios insertados desde un archivo.'); return; }
    const isV = el.type === 'video';
    const media = h(isV ? 'video.mt-media' : 'audio.mt-media', { src: url, controls: true, preload: 'metadata' });
    const s = h('input.mt-range', { type: 'range', min: 0, max: 100, step: 0.1, value: 0 }), e = h('input.mt-range', { type: 'range', min: 0, max: 100, step: 0.1, value: 100 });
    const sl = h('span.muted.small'), el2 = h('span.muted.small'), info = h('span.muted.small');
    const fin = numBox(el.fadeIn || 0, 's', 50, 1), fout = numBox(el.fadeOut || 0, 's', 50, 1);
    let dur = 0;
    const lbl = () => { sl.textContent = 'Inicio: ' + PR.durText(+s.value); el2.textContent = 'Fin: ' + PR.durText(+e.value); info.textContent = 'Duración: ' + PR.durText(Math.max(0, e.value - s.value)); };
    media.addEventListener('loadedmetadata', () => {
      dur = media.duration && isFinite(media.duration) ? media.duration : 0;
      s.max = e.max = String(dur);
      s.value = String(el.start || 0);
      e.value = String(el.end && el.end <= dur ? el.end : dur);
      lbl();
    });
    s.addEventListener('input', () => { if (+s.value > +e.value - 0.2) s.value = String(Math.max(0, +e.value - 0.2)); media.currentTime = +s.value; lbl(); });
    e.addEventListener('input', () => { if (+e.value < +s.value + 0.2) e.value = String(+s.value + 0.2); media.currentTime = +e.value; lbl(); });
    media.addEventListener('timeupdate', () => { if (dur && media.currentTime > +e.value) media.pause(); });
    ui.dialog({ title: isV ? 'Recortar vídeo' : 'Recortar audio', width: 560, body: h('div.mt-dlg', media, h('div.field-label', 'Hora de inicio'), s, sl, h('div.field-label', 'Hora de finalización'), e, el2, h('div', info), h('div.row', fld('Fundido de entrada', fin), fld('Fundido de salida', fout))),
      buttons: [{ label: 'Cancelar' }, { label: 'Aceptar', primary: true, action: () => {
        a.tx('Recortar', () => {
          const x = O.el(a.slide(), el.id);
          if (!x) return;
          const st = PR.round(+s.value, 2), en = PR.round(+e.value, 2);
          if (st > 0) x.start = st; else delete x.start;
          if (dur && en < dur - 0.05) x.end = en; else delete x.end;
          const fi = ui.numOf(fin), fo = ui.numOf(fout);
          if (fi > 0) x.fadeIn = PR.clamp(fi, 0, 60); else delete x.fadeIn;
          if (fo > 0) x.fadeOut = PR.clamp(fo, 0, 60); else delete x.fadeOut;
        });
      } }] });
  };
})();

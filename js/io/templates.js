/* Plantillas de presentaciones con contenido de ejemplo: cada una usa un tema distinto y combina diseños de
   diapositiva, tablas, gráficos, SmartArt, notas del orador, transiciones y animaciones. Se construyen con
   las mismas funciones del modelo que usa el editor (también en Node, para las pruebas). */
(function (root) {
  'use strict';
  const PR = root.PR;
  const O = PR.ops, T = PR.text;
  const r2 = (n) => Math.round(n * 100) / 100;

  // ---------------------------------------------------------------- ayudas
  // presentación vacía con un tema
  function deck(theme, title) {
    const d = O.newDeck({ theme, title });
    d.slides = [];
    return d;
  }
  // líneas de texto: dos espacios al principio por cada nivel de sangría
  const lines = (arr) => arr.map((t) => { const m = /^( *)(.*)$/.exec(t); return { lvl: Math.floor(m[1].length / 2), t: m[2] }; });
  // diapositiva con título, cuerpos (uno por marcador) y notas
  function slide(d, layout, title, bodies, notes) {
    const s = O.addSlide(d, layout, d.slides.length);
    if (title != null) O.setTitle(d, s, title);
    else if (layout === 'quote') { O.setTitle(d, s, 'Cita'); O.titleEl(s).hidden = true; }
    (bodies || []).forEach((b, i) => { if (b && b.length) O.setBody(d, s, lines(b), i); });
    if (notes) s.notes = notes;
    return s;
  }
  // zona de contenido debajo del título (en fracciones de la diapositiva)
  const box = (d, x, y, w, h) => ({ x: r2(d.size.w * x), y: r2(d.size.h * y), w: r2(d.size.w * w), h: r2(d.size.h * h) });
  const AREA = [0.069, 0.27, 0.863, 0.63];
  function smart(d, s, layout, items, b) {
    const g = PR.smart.build(layout, items, b || box(d, ...AREA), s);
    g.alt = O.autoAlt(g, O.title(s));
    s.els.push(g);
    return g;
  }
  function chart(d, s, kind, cats, series, opts, b) {
    const ch = Object.assign(O.chartData(kind), { cats, series, title: '' }, opts || {});
    const el = O.newEl('chart', Object.assign({ chart: ch }, b || box(d, ...AREA)), s);
    el.alt = O.autoAlt(el, O.title(s));
    s.els.push(el);
    return el;
  }
  function table(d, s, rows, b, st) {
    const bx = b || box(d, ...AREA);
    const el = O.table(s, rows.length, rows[0].length, bx);
    rows.forEach((row, r) => row.forEach((t, c) => { el.tbl.rows[r].cells[c].tx.paras = T.mk(String(t)); }));
    if (st) Object.assign(el.tbl.st, st);
    s.els.push(el);
    return el;
  }
  const body = (s) => s.els.find((e) => e.ph && (e.ph.t === 'body' || e.ph.t === 'subTitle') && e.tx);
  // entrada «por párrafo» del cuerpo (cada clic muestra un punto)
  function bulletsIn(s, fx, dir) {
    const b = body(s);
    if (!b) return;
    const n = b.tx.paras.length;
    O.addAnim(s, b.id, 'in', fx || 'fade', Object.assign(n > 1 ? { byPara: true, paras: n } : {}, dir ? { dir } : {}));
  }
  const trans = (s, fx, dir, dur) => { s.trans = Object.assign({ fx }, dir ? { dir } : {}, dur ? { dur } : {}); return s; };

  // ---------------------------------------------------------------- plantillas
  const LIST = [
    {
      id: 'proyecto', n: 'Plan de proyecto', desc: 'Objetivos, alcance, calendario, presupuesto y equipo',
      build() {
        const d = deck('corporativo', 'Plan del proyecto Horizonte');
        slide(d, 'title', 'Plan del proyecto Horizonte', [['Propuesta para el comité de dirección', 'Oficina de proyectos']],
          'Saluda, preséntate y explica en una frase qué decisión necesitas que tome el comité al final de la reunión.');
        slide(d, 'agenda', 'Agenda', [['Contexto y objetivos', 'Alcance', 'Calendario', 'Presupuesto', 'Equipo', 'Próximos pasos']]);
        const s3 = slide(d, 'content', 'Contexto y objetivos', [['Situación actual', '  Los procesos manuales retrasan las entregas una media de 6 días', '  La satisfacción de los clientes bajó 8 puntos en un año', 'Objetivos para los próximos 12 meses', '  Reducir a la mitad el tiempo de entrega', '  Automatizar el 70 % de las tareas repetitivas', '  Recuperar la satisfacción de los clientes']],
          'Cuenta primero el problema con datos y después los objetivos. Cada clic muestra un punto.');
        bulletsIn(s3, 'fade');
        slide(d, 'compare', 'Alcance', [['Incluye'], ['Rediseño del flujo de pedidos', 'Portal para clientes', 'Formación de los equipos'], ['No incluye'], ['Cambio del sistema contable', 'Apertura de nuevos almacenes']]);
        const s5 = slide(d, 'titleOnly', 'Calendario');
        smart(d, s5, 'timeline', [{ t: 'Enero', kids: ['Análisis'] }, { t: 'Marzo', kids: ['Diseño'] }, { t: 'Junio', kids: ['Piloto'] }, { t: 'Septiembre', kids: ['Despliegue'] }, { t: 'Diciembre', kids: ['Evaluación'] }]);
        const s6 = slide(d, 'titleOnly', 'Presupuesto', null, 'El 45 % del presupuesto es personal propio; los imprevistos se liberan solo con la aprobación del comité.');
        table(d, s6, [['Partida', 'Importe', '% del total'], ['Personal', '180.000 €', '45 %'], ['Software y licencias', '96.000 €', '24 %'], ['Consultoría externa', '60.000 €', '15 %'], ['Formación', '44.000 €', '11 %'], ['Imprevistos', '20.000 €', '5 %'], ['Total', '400.000 €', '100 %']], null, { tot: true });
        const s7 = slide(d, 'titleOnly', 'Equipo');
        smart(d, s7, 'hierarchy', [{ t: 'Dirección del proyecto', kids: ['Análisis', 'Desarrollo', 'Formación', 'Calidad'] }]);
        const s8 = slide(d, 'titleOnly', 'Próximos pasos');
        smart(d, s8, 'chevron', ['Aprobar el presupuesto', 'Formar el equipo', 'Empezar el análisis'], box(d, 0.069, 0.36, 0.863, 0.38));
        slide(d, 'section', '¿Preguntas?', [['Gracias por la atención']]);
        for (const s of d.slides.slice(1)) trans(s, 'push', 'b', 0.6);
        return d;
      },
    },
    {
      id: 'informe', n: 'Informe de resultados', desc: 'Dato destacado, gráficos, comparación y conclusiones',
      build() {
        const d = deck('moderno', 'Informe de resultados');
        slide(d, 'title', 'Informe de resultados', [['Resumen del año · Área comercial']]);
        const s2 = slide(d, 'bigNumber', '+24 %', [['Crecimiento de las ventas respecto al año anterior']], 'Empieza por el dato más importante: es lo que el público debe recordar.');
        const big = O.titleEl(s2);
        if (big) O.addAnim(s2, big.id, 'in', 'zoom', { start: 'after', dur: 0.6 });
        const s3 = slide(d, 'titleOnly', 'Ventas por trimestre (miles de euros)');
        chart(d, s3, 'col', ['1.er trim.', '2.º trim.', '3.er trim.', '4.º trim.'], [{ n: 'Año anterior', v: [310, 290, 340, 410] }, { n: 'Este año', v: [355, 380, 420, 520] }], { legend: 'b', grid: true });
        const s4 = slide(d, 'titleOnly', 'Ventas por región');
        chart(d, s4, 'doughnut', ['Norte', 'Centro', 'Sur', 'Este'], [{ n: 'Ventas', v: [28, 34, 22, 16] }], { legend: 'r', labels: true });
        slide(d, 'compare', 'Qué funcionó y qué mejorar', [['Aciertos'], ['Campaña de primavera: +18 % de pedidos', 'Nuevo canal en línea', 'Clientes recurrentes: 62 %'], ['Mejoras pendientes'], ['Plazos de entrega en el sur', 'Rotación del equipo comercial', 'Seguimiento de las ofertas']]);
        const s6 = slide(d, 'titleOnly', 'Prioridades para el próximo año');
        smart(d, s6, 'numbered', ['Abrir dos mercados nuevos', 'Reducir los plazos de entrega', 'Lanzar el programa de fidelización']);
        const s7 = slide(d, 'content', 'Conclusiones', [['El crecimiento se concentró en el segundo semestre', 'El canal en línea ya supone el 30 % de las ventas', 'La región Centro sigue siendo la más rentable', 'Proponemos invertir en logística y fidelización']]);
        bulletsIn(s7, 'floatIn', 'b');
        for (const s of d.slides) trans(s, 'fade', null, 0.7);
        return d;
      },
    },
    {
      id: 'leccion', n: 'Lección para clase', desc: 'Objetivos, ciclo, vocabulario y preguntas de repaso',
      build() {
        const d = deck('oceano', 'El ciclo del agua');
        slide(d, 'title', 'El ciclo del agua', [['Ciencias de la naturaleza · 5.º de primaria']]);
        const s2 = slide(d, 'content', 'Qué vamos a aprender', [['Qué es el ciclo del agua', 'Sus cuatro etapas', 'Los estados del agua', 'Por qué es importante cuidar el agua']], 'Pregunta a la clase de dónde creen que viene la lluvia antes de empezar.');
        bulletsIn(s2, 'wipe', 'l');
        const s3 = slide(d, 'titleOnly', 'Las cuatro etapas', null, 'Recorre el ciclo con un ejemplo: un charco que se seca al sol y vuelve como lluvia días después.');
        const g = smart(d, s3, 'cycle', ['Evaporación', 'Condensación', 'Precipitación', 'Escorrentía']);
        O.addAnim(s3, g.id, 'in', 'wheel', { dur: 1 });
        slide(d, 'two', 'Los estados del agua', [['Sólido: hielo y nieve', 'Líquido: ríos, lagos y mares', 'Gaseoso: vapor de agua'], ['El agua cambia de estado con la temperatura', '  Fusión: de sólido a líquido', '  Evaporación: de líquido a gas', '  Condensación: de gas a líquido', '  Solidificación: de líquido a sólido']]);
        const s5 = slide(d, 'titleOnly', 'Vocabulario');
        table(d, s5, [['Palabra', 'Qué significa'], ['Evaporación', 'El agua líquida se convierte en vapor por el calor del sol'], ['Condensación', 'El vapor se enfría y forma pequeñas gotas: las nubes'], ['Precipitación', 'El agua cae de las nubes como lluvia, nieve o granizo'], ['Escorrentía', 'El agua corre por el suelo hasta los ríos y el mar']], null, { id: 'light1' });
        const s6 = slide(d, 'content', 'Comprueba lo que sabes', [['¿Qué energía mueve el ciclo del agua?', '¿Cómo se forman las nubes?', '¿En qué estado está el agua de un glaciar?', 'Di dos formas de ahorrar agua en casa']], 'Deja tiempo para que respondan en parejas antes de mostrar cada pregunta.');
        bulletsIn(s6, 'flyIn', 'b');
        slide(d, 'quote', null, [['«Cada gota que ahorras vuelve a empezar el ciclo.»'], ['— La clase de 5.º']]);
        for (const s of d.slides.slice(1)) trans(s, 'wipe', 'l', 0.8);
        return d;
      },
    },
    {
      id: 'lanzamiento', n: 'Lanzamiento de producto', desc: 'Problema, solución, precios, embudo y hoja de ruta',
      build() {
        const d = deck('noche', 'Lanzamiento de producto');
        slide(d, 'title', 'Nombre del producto', [['Lanzamiento · Presentación para el equipo comercial']]);
        slide(d, 'compare', 'El problema y nuestra solución', [['El problema'], ['Los equipos pierden 5 horas a la semana buscando información', 'Las herramientas actuales no se hablan entre sí'], ['La solución'], ['Todo el conocimiento del equipo en un solo lugar', 'Búsqueda instantánea con IA', 'Se conecta con las herramientas que ya usáis']]);
        const s3 = slide(d, 'titleOnly', 'Características principales');
        const g = smart(d, s3, 'blocks', ['Rápido', 'Seguro', 'Fácil de usar', 'Conectado']);
        O.addAnim(s3, g.id, 'in', 'zoom', { dur: 0.6 });
        slide(d, 'bigNumber', '3 de cada 4', [['clientes de la prueba piloto lo recomendarían']]);
        const s5 = slide(d, 'titleOnly', 'Embudo de ventas previsto (primer año)');
        smart(d, s5, 'funnel', ['Visitas: 50.000', 'Registros: 8.000', 'Pruebas gratuitas: 2.000', 'Clientes: 600']);
        const s6 = slide(d, 'titleOnly', 'Precios', null, 'Insiste en que el plan Equipo es el que más conviene a la mayoría de los clientes.');
        table(d, s6, [['Plan', 'Precio al mes', 'Incluye'], ['Básico', '9 €', '1 usuario y 10 GB'], ['Equipo', '29 €', '5 usuarios y 100 GB'], ['Empresa', 'A medida', 'Usuarios ilimitados y soporte prioritario']], null, { id: 'light1', first: true });
        const s7 = slide(d, 'titleOnly', 'Hoja de ruta');
        smart(d, s7, 'timeline', [{ t: 'Mayo', kids: ['Lanzamiento'] }, { t: 'Julio', kids: ['Aplicación móvil'] }, { t: 'Octubre', kids: ['Integraciones'] }, { t: 'Enero', kids: ['Versión para empresas'] }]);
        slide(d, 'section', '¡Manos a la obra!', [['Fecha de lanzamiento: 15 de mayo']]);
        for (const s of d.slides.slice(1)) trans(s, 'zoom', null, 0.6);
        return d;
      },
    },
    {
      id: 'reunion', n: 'Reunión de equipo', desc: 'Agenda, indicadores, novedades, riesgos y tareas',
      build() {
        const d = deck('nordico', 'Reunión de equipo');
        slide(d, 'title', 'Reunión de equipo', [['Seguimiento semanal']]);
        slide(d, 'agenda', 'Agenda', [['Indicadores de la semana', 'Novedades por área', 'Riesgos y bloqueos', 'Tareas para la próxima semana']]);
        const s3 = slide(d, 'titleOnly', 'Indicadores de la semana');
        chart(d, s3, 'line', ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'], [{ n: 'Incidencias resueltas', v: [18, 22, 19, 27, 25] }, { n: 'Incidencias nuevas', v: [20, 17, 21, 16, 14] }], { legend: 'b', grid: true, markers: true });
        slide(d, 'two', 'Novedades por área', [['Producto', '  Versión 2.3 publicada', '  Nuevo panel de informes'], ['Atención al cliente', '  Tiempo de respuesta: 3 horas', '  Satisfacción: 4,6 sobre 5']]);
        const s5 = slide(d, 'titleOnly', 'Riesgos y bloqueos');
        table(d, s5, [['Riesgo', 'Impacto', 'Responsable', 'Acción'], ['Retraso del proveedor', 'Alto', 'Ana', 'Buscar una alternativa'], ['Vacaciones en agosto', 'Medio', 'Luis', 'Planificar turnos'], ['Servidor de pruebas lento', 'Bajo', 'Marta', 'Ampliar la memoria']]);
        const s6 = slide(d, 'content', 'Tareas para la próxima semana', [['Ana: cerrar el contrato con el proveedor', 'Luis: calendario de vacaciones', 'Marta: ampliar el servidor de pruebas', 'Todos: revisar el panel de informes']]);
        bulletsIn(s6, 'fade');
        for (const s of d.slides.slice(1)) trans(s, 'fade', null, 0.5);
        return d;
      },
    },
    {
      id: 'portafolio', n: 'Portafolio de fotografía', desc: 'Secciones y diapositivas para tus imágenes',
      build() {
        const d = deck('gala', 'Portafolio');
        slide(d, 'title', 'Portafolio', [['Fotografía de paisaje · Tu nombre']]);
        slide(d, 'section', 'Montaña', [['Primera serie']]);
        slide(d, 'picCaption', 'Amanecer en la sierra', [['Haz clic en el icono de la imagen para añadir tu fotografía.', 'Lugar, fecha y técnica.']]);
        slide(d, 'picCaption', 'Niebla en el valle', [['Describe aquí la fotografía.']]);
        slide(d, 'section', 'Costa', [['Segunda serie']]);
        slide(d, 'picCaption', 'Faro al atardecer', [['Describe aquí la fotografía.']]);
        slide(d, 'quote', null, [['«Mirar despacio es la mejor forma de ver.»'], ['— Tu nombre']]);
        slide(d, 'content', 'Contacto', [['Correo: nombre@ejemplo.com', 'Web: www.ejemplo.com', 'Redes sociales: @usuario']]);
        for (const s of d.slides.slice(1)) trans(s, 'gallery', 'l', 1.2);
        return d;
      },
    },
    {
      id: 'inversores', n: 'Presentación para inversores', desc: 'Problema, solución, mercado, tracción y equipo',
      build() {
        const d = deck('degradado', 'Presentación para inversores');
        slide(d, 'title', 'Nombre de la empresa', [['Ronda de financiación semilla']], 'Abre con una frase que resuma la empresa: qué hacéis y para quién.');
        const s2 = slide(d, 'content', 'El problema', [['Las pequeñas tiendas no pueden competir con los grandes en logística', 'Envíos caros y lentos: el 40 % de los carritos se abandona', 'No hay soluciones pensadas para menos de 100 pedidos al día']]);
        bulletsIn(s2, 'floatIn', 'b');
        const s3 = slide(d, 'content', 'Nuestra solución', [['Red compartida de almacenes de barrio', 'Entrega en el mismo día a precio fijo', 'Integración en cinco minutos con las tiendas en línea más usadas']]);
        bulletsIn(s3, 'floatIn', 'b');
        slide(d, 'bigNumber', '4.500 M€', [['Tamaño del mercado del comercio local en línea en Europa']]);
        const s5 = slide(d, 'titleOnly', 'Tracción: pedidos al mes');
        chart(d, s5, 'area', ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun'], [{ n: 'Pedidos', v: [420, 610, 980, 1450, 2100, 3050] }], { legend: 'none', grid: true });
        const s6 = slide(d, 'titleOnly', 'Competencia');
        smart(d, s6, 'matrix', ['Nosotros: rápido y asequible', 'Grandes operadores: caros para tiendas pequeñas', 'Mensajería local: sin tecnología', 'Soluciones propias: lentas de montar']);
        const s7 = slide(d, 'titleOnly', 'Equipo');
        smart(d, s7, 'hierarchy', [{ t: 'Dirección general', kids: ['Tecnología', 'Operaciones', 'Ventas'] }]);
        slide(d, 'bigNumber', '500.000 €', [['para crecer durante 18 meses: equipo, almacenes y ventas']], 'Explica en qué se gastará cada euro y qué hitos alcanzaréis con esta ronda.');
        slide(d, 'section', 'Gracias', [['nombre@empresa.com']]);
        for (const s of d.slides.slice(1)) trans(s, 'morph', null, 1.2);
        return d;
      },
    },
    {
      id: 'academico', n: 'Defensa de un trabajo académico', desc: 'Índice, metodología, resultados y bibliografía',
      build() {
        const d = deck('organico', 'Defensa del trabajo de fin de grado');
        slide(d, 'title', 'Título del trabajo', [['Trabajo de fin de grado · Nombre del autor', 'Dirección: nombre del director o directora']]);
        slide(d, 'agenda', 'Índice', [['Introducción', 'Objetivos', 'Metodología', 'Resultados', 'Conclusiones', 'Bibliografía']]);
        slide(d, 'content', 'Introducción y objetivos', [['Pregunta de investigación', '  ¿Qué factores influyen en…?', 'Objetivo general', '  Analizar…', 'Objetivos específicos', '  Describir…', '  Comparar…']], 'Dedica a esta parte menos de dos minutos: el tribunal ya ha leído el trabajo.');
        const s4 = slide(d, 'titleOnly', 'Metodología');
        smart(d, s4, 'process', ['Revisión bibliográfica', 'Diseño del estudio', 'Recogida de datos', 'Análisis estadístico']);
        const s5 = slide(d, 'titleOnly', 'Resultados');
        chart(d, s5, 'bar', ['Grupo A', 'Grupo B', 'Grupo C'], [{ n: 'Antes', v: [42, 38, 45] }, { n: 'Después', v: [61, 47, 58] }], { legend: 'b', grid: true }, box(d, 0.069, 0.27, 0.5, 0.63));
        table(d, s5, [['Grupo', 'Mejora'], ['A', '+19'], ['B', '+9'], ['C', '+13']], box(d, 0.62, 0.38, 0.31, 0.4), { id: 'medium4' });
        const s6 = slide(d, 'content', 'Conclusiones', [['Primera conclusión, relacionada con el objetivo general', 'Segunda conclusión', 'Limitaciones del estudio', 'Líneas de investigación futuras']]);
        bulletsIn(s6, 'fade');
        slide(d, 'content', 'Bibliografía', [['Apellido, N. (año). Título del libro. Editorial.', 'Apellido, N. y Apellido, N. (año). Título del artículo. Nombre de la revista, volumen(número), páginas.', 'Organismo (año). Título del informe. Dirección web.']]);
        slide(d, 'section', 'Gracias por la atención', [['Turno de preguntas']]);
        for (const s of d.slides.slice(1)) trans(s, 'fade', null, 0.6);
        return d;
      },
    },
  ];

  PR.templates = {
    list: () => LIST.slice(),
    get: (id) => LIST.find((t) => t.id === id) || null,
  };
})(typeof window !== 'undefined' ? window : globalThis);

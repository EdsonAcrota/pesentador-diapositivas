/* Temas de diseño, combinaciones de colores y fuentes, diseños de diapositiva (layouts), tamaños,
   estilos de texto por marcador de posición, estilos rápidos de forma, WordArt y estilos de tabla.
   Los colores del modelo pueden ser literales (#rrggbb) o referencias al tema: tx1, bg1, tx2, bg2,
   acc1…acc6, hlink, dk1, lt1, dk2, lt2, con un ajuste opcional: «acc1+40» (40 % más claro) o «acc1-25»
   (25 % más oscuro). Así, al cambiar de tema o de variante, toda la presentación cambia de color. */
(function (root) {
  'use strict';
  const PR = root.PR;

  // ---------------------------------------------------------------- combinaciones de colores (Diseño > Variantes > Colores)
  const C = (dk2, lt2, a1, a2, a3, a4, a5, a6, hl, fh, dk1, lt1) => ({ dk1: dk1 || '#000000', lt1: lt1 || '#ffffff', dk2, lt2, acc1: a1, acc2: a2, acc3: a3, acc4: a4, acc5: a5, acc6: a6, hlink: hl || '#0563c1', folHlink: fh || '#954f72' });
  const COLORS = [
    { id: 'office', n: 'Office', c: C('#44546a', '#e7e6e6', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47') },
    { id: 'office23', n: 'Office 2023', c: C('#0e2841', '#e8e8e8', '#156082', '#e97132', '#196b24', '#0f9ed5', '#a02b93', '#4ea72e', '#467886', '#96607d') },
    { id: 'gris', n: 'Escala de grises', c: C('#000000', '#f8f8f8', '#7f7f7f', '#a5a5a5', '#595959', '#bfbfbf', '#404040', '#d9d9d9', '#5f5f5f', '#919191') },
    { id: 'azulCalido', n: 'Azul cálido', c: C('#242852', '#acccea', '#4a66ac', '#629dd1', '#297fd5', '#7f8fa9', '#5aa2ae', '#9d90a0', '#9454c3', '#3eb5c4') },
    { id: 'azul', n: 'Azul', c: C('#17406d', '#dbeff9', '#0f6fc6', '#009dd9', '#0bd0d9', '#10cf9b', '#7cca62', '#a5c249', '#f49100', '#85dfd0') },
    { id: 'azulVerde', n: 'Azul verde', c: C('#373545', '#cee0e8', '#3494ba', '#58b6c0', '#75bda7', '#7a8c8e', '#84acb6', '#2683c6', '#6b9f25', '#9f6715') },
    { id: 'verde', n: 'Verde', c: C('#455f51', '#e3ded1', '#549e39', '#8ab833', '#c0cf3a', '#029676', '#4ab5c4', '#0989b1', '#6b9f25', '#ba6906') },
    { id: 'amarillo', n: 'Amarillo', c: C('#39302a', '#e5dec5', '#ffca08', '#f8931d', '#ce8d3e', '#ec7016', '#e64823', '#9c6a6a', '#2998e3', '#7f723d') },
    { id: 'naranja', n: 'Naranja', c: C('#637052', '#ccddea', '#e48312', '#bd582c', '#865640', '#9b8357', '#c2bc80', '#94a088', '#2998e3', '#8c8c8c') },
    { id: 'rojo', n: 'Rojo', c: C('#323232', '#e5c243', '#a5300f', '#d55816', '#e19825', '#b19c7d', '#7f5f52', '#b27d49', '#6b9f25', '#b26b02') },
    { id: 'rojoVioleta', n: 'Rojo violeta', c: C('#454551', '#d8d9dc', '#e32d91', '#c830cc', '#4ea6dc', '#4775e7', '#8971e1', '#d54773', '#6b9f25', '#8c8c8c') },
    { id: 'violeta', n: 'Violeta', c: C('#373545', '#dcd8dc', '#ad84c6', '#8784c7', '#5d739a', '#6997af', '#84acb6', '#6f8183', '#69a020', '#8c8c8c') },
    { id: 'papel', n: 'Papel', c: C('#444d26', '#fefac9', '#a5b592', '#f3a447', '#e7bc29', '#d092a7', '#9c85c0', '#809ec2', '#8e58b6', '#7f6f6f') },
    { id: 'marques', n: 'Marqués', c: C('#5e5e5e', '#ddddde', '#418ab3', '#a6b727', '#f69200', '#838383', '#fec306', '#df5327', '#f59e00', '#b2b2b2') },
    { id: 'tierra', n: 'Tierra', c: C('#4e3b30', '#fbeec9', '#f0a22e', '#a5644e', '#b58b80', '#c3986d', '#a19574', '#c17529', '#ad1f1f', '#ffc42f') },
    { id: 'oceano', n: 'Océano', c: C('#1f3449', '#e3edf7', '#1cade4', '#2683c6', '#27ced7', '#42ba97', '#3e8853', '#62a39f', '#6b9f25', '#b26b02') },
    { id: 'neon', n: 'Neón', c: C('#2b2d42', '#edf2f4', '#00b4d8', '#ff006e', '#8338ec', '#ffbe0b', '#3a86ff', '#fb5607', '#00b4d8', '#8338ec') },
    { id: 'oro', n: 'Gala', c: C('#2a2a2a', '#f4efe1', '#c9a227', '#8c6d1f', '#d8c27a', '#7a7a7a', '#b08d57', '#e6d3a3', '#d4af37', '#a68a64') },
  ];

  const FONTS = [
    { id: 'office', n: 'Office', mj: 'Calibri Light', mn: 'Calibri' },
    { id: 'office23', n: 'Office 2023', mj: 'Aptos Display', mn: 'Aptos' },
    { id: 'arial', n: 'Arial', mj: 'Arial', mn: 'Arial' },
    { id: 'cambria', n: 'Cambria y Calibri', mj: 'Cambria', mn: 'Calibri' },
    { id: 'georgia', n: 'Georgia', mj: 'Georgia', mn: 'Georgia' },
    { id: 'garamond', n: 'Garamond', mj: 'Garamond', mn: 'Garamond' },
    { id: 'century', n: 'Century Gothic', mj: 'Century Gothic', mn: 'Century Gothic' },
    { id: 'segoe', n: 'Segoe UI', mj: 'Segoe UI Light', mn: 'Segoe UI' },
    { id: 'trebuchet', n: 'Trebuchet MS', mj: 'Trebuchet MS', mn: 'Trebuchet MS' },
    { id: 'verdana', n: 'Verdana', mj: 'Verdana', mn: 'Verdana' },
    { id: 'franklin', n: 'Franklin Gothic', mj: 'Franklin Gothic Medium', mn: 'Calibri' },
    { id: 'twcen', n: 'Tw Cen MT', mj: 'Tw Cen MT', mn: 'Tw Cen MT' },
    { id: 'gill', n: 'Gill Sans MT', mj: 'Gill Sans MT', mn: 'Gill Sans MT' },
    { id: 'rockwell', n: 'Rockwell', mj: 'Rockwell', mn: 'Rockwell' },
    { id: 'corbel', n: 'Corbel', mj: 'Corbel', mn: 'Corbel' },
    { id: 'candara', n: 'Candara', mj: 'Candara', mn: 'Candara' },
    { id: 'constantia', n: 'Constantia', mj: 'Constantia', mn: 'Constantia' },
    { id: 'times', n: 'Times New Roman y Arial', mj: 'Times New Roman', mn: 'Arial' },
    { id: 'bahn', n: 'Bahnschrift', mj: 'Bahnschrift', mn: 'Segoe UI' },
    { id: 'impact', n: 'Impact y Arial', mj: 'Impact', mn: 'Arial' },
    { id: 'pizarra', n: 'A mano', mj: 'Segoe Print', mn: 'Segoe UI' },
  ];

  // ---------------------------------------------------------------- temas
  // deco: formas decorativas del patrón (coordenadas en fracciones de la diapositiva), por tipo de diseño
  const R = (x, y, w, h, c, a, sh, extra) => Object.assign({ shape: sh || 'rect', x, y, w, h, fill: { t: 'solid', c, a: a == null ? 1 : a } }, extra || {});
  const G = (c1, c2, ang, c3) => ({ t: 'grad', ang: ang == null ? 90 : ang, stops: c3 ? [{ p: 0, c: c1 }, { p: 0.5, c: c2 }, { p: 1, c: c3 }] : [{ p: 0, c: c1 }, { p: 1, c: c2 }] });
  const THEMES = [
    { id: 'office', n: 'Office', colors: 'office', fonts: 'office', bg: { t: 'solid', c: 'lt1' } },
    { id: 'moderno', n: 'Moderno', colors: 'office23', fonts: 'office23', bg: { t: 'solid', c: 'lt1' },
      deco: { title: [R(0, 0, 0.018, 1, 'acc1'), R(0.41, 0.516, 0.18, 0.006, 'acc2')], content: [R(0.06875, 0.235, 0.09, 0.006, 'acc1')], section: [R(0, 0, 0.018, 1, 'acc1')], free: [R(0, 0, 0.018, 1, 'acc1')] } },
    { id: 'faceta', n: 'Faceta', colors: 'verde', fonts: 'trebuchet', bg: { t: 'solid', c: 'lt1' }, ts: { title: { c: 'acc1-25' }, ctr: { c: 'acc1-25' } },
      deco: { title: [R(0.9, 0, 0.1, 1, 'acc1'), R(0.88, 0, 0.012, 1, 'acc2')], content: [R(0.965, 0, 0.035, 1, 'acc1'), R(0.952, 0, 0.008, 1, 'acc2')], section: [R(0.9, 0, 0.1, 1, 'acc1')] } },
    { id: 'ion', n: 'Ion', colors: 'azulVerde', fonts: 'century', bg: G('#1f4e5a', '#123540', 135), dark: true,
      deco: { title: [R(0, 0.86, 1, 0.14, 'acc1', 0.85)], content: [R(0, 0, 0.012, 1, 'acc2')], section: [R(0, 0.86, 1, 0.14, 'acc1', 0.85)] } },
    { id: 'noche', n: 'Noche', colors: 'neon', fonts: 'segoe', bg: G('#1b1d2a', '#252a40', 160), dark: true, ts: { title: { c: 'acc1' } },
      deco: { title: [R(-0.08, 0.62, 0.36, 0.64, 'acc2', 0.22, 'ellipse'), R(0.8, -0.2, 0.32, 0.56, 'acc1', 0.2, 'ellipse')], content: [R(0.9, -0.12, 0.2, 0.34, 'acc1', 0.18, 'ellipse')], section: [R(-0.08, 0.62, 0.36, 0.64, 'acc2', 0.22, 'ellipse')] } },
    { id: 'retro', n: 'Retrospectiva', colors: 'naranja', fonts: 'office', bg: { t: 'solid', c: 'lt1' },
      deco: { title: [R(0, 0.9, 1, 0.1, 'acc1'), R(0, 0.885, 1, 0.008, 'acc2')], content: [R(0, 0.955, 1, 0.045, 'acc1'), R(0, 0.946, 1, 0.005, 'acc2')], section: [R(0, 0.9, 1, 0.1, 'acc1')] } },
    { id: 'organico', n: 'Orgánico', colors: 'tierra', fonts: 'garamond', bg: { t: 'solid', c: '#f6f0e4' }, ts: { title: { c: 'tx2' }, ctr: { c: 'tx2' } },
      deco: { all: [R(0.018, 0.032, 0.964, 0.936, 'acc1', 0.9, 'frame', { adj: [1.2] })] } },
    { id: 'minimal', n: 'Minimalista', colors: 'gris', fonts: 'segoe', bg: { t: 'solid', c: 'lt1' }, accent: '#e03c31', ts: { title: { c: 'tx1' } },
      deco: { title: [R(0.125, 0.12, 0.06, 0.012, '#e03c31')], content: [R(0.06875, 0.035, 0.05, 0.01, '#e03c31')], section: [R(0.06875, 0.2, 0.06, 0.012, '#e03c31')] } },
    { id: 'corporativo', n: 'Corporativo', colors: 'azul', fonts: 'segoe', bg: { t: 'solid', c: 'lt1' }, titleBg: { t: 'solid', c: 'dk2' }, ts: { title: { c: 'lt1' }, ctr: { c: 'lt1' }, sub: { c: 'lt2' }, cap: { c: 'tx2' } },
      deco: { title: [R(0, 0.82, 1, 0.012, 'acc1')], content: [R(0, 0, 1, 0.255, 'dk2'), R(0, 0.255, 1, 0.008, 'acc1')], titleOnly: [R(0, 0, 1, 0.255, 'dk2'), R(0, 0.255, 1, 0.008, 'acc1')], free: [R(0, 0, 0.016, 1, 'dk2'), R(0.016, 0, 0.005, 1, 'acc1')] } },
    { id: 'degradado', n: 'Aurora', colors: 'violeta', fonts: 'century', bg: G('#3a1c71', '#d76d77', 135, '#ffaf7b'), dark: true },
    { id: 'pizarra', n: 'Pizarra', colors: 'verde', fonts: 'pizarra', bg: { t: 'solid', c: '#2f4a3a' }, dark: true,
      deco: { all: [R(0, 0, 1, 1, '#8b5a2b', 1, 'frame', { adj: [3.2] })] } },
    { id: 'atardecer', n: 'Atardecer', colors: 'rojoVioleta', fonts: 'bahn', bg: { t: 'solid', c: 'lt1' }, titleBg: G('#ff7e5f', '#feb47b', 120), ts: { ctr: { c: 'lt1' }, sub: { c: 'lt1' } },
      deco: { content: [R(0, 0, 1, 0.012, 'acc1'), R(0, 0.012, 1, 0.004, 'acc2')] } },
    { id: 'oceano', n: 'Océano', colors: 'oceano', fonts: 'segoe', bg: G('#e6f4fb', '#ffffff', 180), ts: { title: { c: 'acc2-25' }, ctr: { c: 'acc2-25' } },
      deco: { title: [R(-0.1, 0.78, 1.2, 0.5, 'acc1', 0.18, 'ellipse'), R(-0.1, 0.84, 1.2, 0.5, 'acc2', 0.2, 'ellipse')], content: [R(-0.1, 0.94, 1.2, 0.3, 'acc1', 0.15, 'ellipse')] } },
    { id: 'gala', n: 'Gala', colors: 'oro', fonts: 'georgia', bg: { t: 'solid', c: '#141414' }, dark: true, ts: { title: { c: 'acc1' }, ctr: { c: 'acc1' } },
      deco: { all: [R(0.025, 0.04, 0.95, 0.92, 'acc1', 0.85, 'frame', { adj: [0.25] })] } },
    { id: 'nordico', n: 'Nórdico', colors: 'azulCalido', fonts: 'gill', bg: { t: 'solid', c: '#f4f6f8' }, ts: { title: { c: 'tx2' } },
      deco: { title: [R(0.6, 0, 0.4, 1, 'acc1', 0.12), R(0.7, 0, 0.3, 1, 'acc1', 0.12)], content: [R(0.93, 0, 0.07, 1, 'acc1', 0.12)] } },
  ];

  // ---------------------------------------------------------------- diseños (layouts)
  // Marcadores: t (title, ctrTitle, subTitle, body, pic), i (índice), x,y,w,h (fracciones), st (estilo: label, plain, caption, quote, big)
  // deco: 'free' en los diseños cuyo título no es una franja superior (el patrón puede decorarlos de otra forma)
  const LAYOUTS = [
    { id: 'title', n: 'Diapositiva de título', kind: 'title', ph: [{ t: 'ctrTitle', i: 0, x: 0.125, y: 0.1637, w: 0.75, h: 0.348, va: 'b' }, { t: 'subTitle', i: 1, x: 0.125, y: 0.525, w: 0.75, h: 0.2414 }] },
    { id: 'content', n: 'Título y objetos', kind: 'content', ph: [{ t: 'title', i: 0, x: 0.06875, y: 0.0532, w: 0.8625, h: 0.1933 }, { t: 'body', i: 1, x: 0.06875, y: 0.2662, w: 0.8625, h: 0.6345 }] },
    { id: 'section', n: 'Encabezado de sección', kind: 'section', ph: [{ t: 'title', i: 0, x: 0.0682, y: 0.2493, w: 0.8625, h: 0.416, va: 'b', st: 'section' }, { t: 'body', i: 1, x: 0.0682, y: 0.6692, w: 0.8625, h: 0.2188, st: 'plain' }] },
    { id: 'two', n: 'Dos objetos', kind: 'content', ph: [{ t: 'title', i: 0, x: 0.06875, y: 0.0532, w: 0.8625, h: 0.1933 }, { t: 'body', i: 1, x: 0.06875, y: 0.2662, w: 0.425, h: 0.6345 }, { t: 'body', i: 2, x: 0.50625, y: 0.2662, w: 0.425, h: 0.6345 }] },
    { id: 'compare', n: 'Comparación', kind: 'content', ph: [{ t: 'title', i: 0, x: 0.0689, y: 0.0532, w: 0.8625, h: 0.1933 }, { t: 'body', i: 1, x: 0.0689, y: 0.2451, w: 0.423, h: 0.1201, st: 'label', va: 'b' }, { t: 'body', i: 2, x: 0.0689, y: 0.3653, w: 0.423, h: 0.5373 }, { t: 'body', i: 3, x: 0.5063, y: 0.2451, w: 0.4251, h: 0.1201, st: 'label', va: 'b' }, { t: 'body', i: 4, x: 0.5063, y: 0.3653, w: 0.4251, h: 0.5373 }] },
    { id: 'titleOnly', n: 'Solo el título', kind: 'titleOnly', ph: [{ t: 'title', i: 0, x: 0.06875, y: 0.0532, w: 0.8625, h: 0.1933 }] },
    { id: 'blank', n: 'En blanco', kind: 'blank', ph: [] },
    { id: 'caption', n: 'Contenido con título', kind: 'content', deco: 'free', ph: [{ t: 'title', i: 0, x: 0.0689, y: 0.0667, w: 0.3225, h: 0.2333, va: 'b', st: 'capTitle' }, { t: 'body', i: 1, x: 0.4251, y: 0.144, w: 0.5063, h: 0.7107 }, { t: 'body', i: 2, x: 0.0689, y: 0.3, w: 0.3225, h: 0.5558, st: 'caption' }] },
    { id: 'picCaption', n: 'Imagen con título', kind: 'content', deco: 'free', ph: [{ t: 'title', i: 0, x: 0.0689, y: 0.0667, w: 0.3225, h: 0.2333, va: 'b', st: 'capTitle' }, { t: 'pic', i: 1, x: 0.4251, y: 0.144, w: 0.5063, h: 0.7107 }, { t: 'body', i: 2, x: 0.0689, y: 0.3, w: 0.3225, h: 0.5558, st: 'caption' }] },
    { id: 'quote', n: 'Cita', kind: 'content', deco: 'free', ph: [{ t: 'body', i: 1, x: 0.1, y: 0.17, w: 0.8, h: 0.48, st: 'quote', va: 'm' }, { t: 'body', i: 2, x: 0.1, y: 0.68, w: 0.8, h: 0.12, st: 'author' }] },
    { id: 'bigNumber', n: 'Dato destacado', kind: 'content', deco: 'free', ph: [{ t: 'title', i: 0, x: 0.1, y: 0.14, w: 0.8, h: 0.44, st: 'big', va: 'b' }, { t: 'body', i: 1, x: 0.1, y: 0.6, w: 0.8, h: 0.22, st: 'plain' }] },
    { id: 'agenda', n: 'Agenda', kind: 'content', deco: 'free', ph: [{ t: 'title', i: 0, x: 0.06875, y: 0.0532, w: 0.32, h: 0.84, va: 'm', st: 'capTitle' }, { t: 'body', i: 1, x: 0.42, y: 0.12, w: 0.51, h: 0.76, va: 'm', st: 'numbered' }] },
  ];

  const SIZES = [
    { id: '16:9', n: 'Panorámica (16:9)', w: 960, h: 540 },
    { id: '4:3', n: 'Estándar (4:3)', w: 720, h: 540 },
    { id: '16:10', n: 'Pantalla (16:10)', w: 720, h: 450 },
    { id: 'A4', n: 'Papel A4', w: 780, h: 540 },
    { id: 'carta', n: 'Papel carta', w: 720, h: 540 },
    { id: '1:1', n: 'Cuadrada (1:1)', w: 540, h: 540 },
    { id: '9:16', n: 'Vertical para móviles (9:16)', w: 540, h: 960 },
    { id: 'A4v', n: 'A4 vertical', w: 540, h: 780 },
  ];

  const PROMPTS = { title: 'Haz clic para agregar un título', ctrTitle: 'Haz clic para agregar un título', subTitle: 'Haz clic para agregar un subtítulo', body: 'Haz clic para agregar texto', pic: 'Haz clic en el icono para agregar una imagen' };
  const PROMPT_ST = { label: 'Haz clic para agregar un encabezado', caption: 'Haz clic para agregar una descripción', quote: 'Escribe aquí una cita', author: '— Autor de la cita', big: '87 %', plain: 'Haz clic para agregar texto', section: 'Haz clic para agregar el nombre de la sección' };

  // ---------------------------------------------------------------- resolución de colores y fuentes
  const MAP_LIGHT = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' };
  const MAP_DARK = { tx1: 'lt1', bg1: 'dk1', tx2: 'lt2', bg2: 'dk2' };
  const REF = /^(tx1|tx2|bg1|bg2|acc[1-6]|hlink|folHlink|dk1|lt1|dk2|lt2)([+-]\d+(?:\.\d+)?)?$/;
  function color(ref, theme) {
    if (ref == null || ref === '' || ref === 'none') return null;
    const s = String(ref);
    if (s[0] === '#') return PR.hex(s) || s;
    const m = REF.exec(s);
    if (!m) return PR.hex(s);
    const t = theme || THEMES_BY.office.resolved;
    const map = t.dark ? MAP_DARK : MAP_LIGHT;
    let base = t.colors[map[m[1]] || m[1]] || '#000000';
    if (m[2]) { const v = parseFloat(m[2]); base = v > 0 ? PR.mixColor(base, '#ffffff', v / 100) : PR.mixColor(base, '#000000', -v / 100); }
    return base;
  }
  function font(f, theme) {
    if (!f) return null;
    if (f === '+mj') return (theme && theme.fonts && theme.fonts.mj) || 'Calibri Light';
    if (f === '+mn') return (theme && theme.fonts && theme.fonts.mn) || 'Calibri';
    return f;
  }

  // tema completo a partir de su identificador y de las variantes elegidas
  function build(id, opts) {
    opts = opts || {};
    const t = THEMES_BY[id] || THEMES_BY.office;
    const cs = COLORS.find((x) => x.id === (opts.colors || t.colors)) || COLORS[0];
    const fs = FONTS.find((x) => x.id === (opts.fonts || t.fonts)) || FONTS[0];
    const colors = Object.assign({}, cs.c);
    if (t.accent && !opts.colors) colors.acc1 = t.accent;
    return {
      id: t.id, name: t.n, colorsId: cs.id, fontsId: fs.id, colors, fonts: { mj: fs.mj, mn: fs.mn },
      bg: PR.clone(opts.bg || t.bg || { t: 'solid', c: 'lt1' }), titleBg: t.titleBg ? PR.clone(t.titleBg) : null,
      dark: opts.dark != null ? !!opts.dark : !!t.dark, ts: PR.clone(t.ts || {}), deco: PR.clone(t.deco || null),
    };
  }
  const THEMES_BY = {};
  for (const t of THEMES) THEMES_BY[t.id] = t;
  THEMES_BY.office.resolved = build('office');

  // ¿el fondo es oscuro? (para elegir el color de texto automático)
  function fillMainColor(fill, theme) {
    if (!fill) return color('bg1', theme);
    if (fill.t === 'solid') return color(fill.c, theme) || '#ffffff';
    if (fill.t === 'grad' && fill.stops && fill.stops.length) {
      const cs = fill.stops.map((s) => color(s.c, theme) || '#ffffff');
      return cs.reduce((acc, c, i) => (i ? PR.mixColor(acc, c, 1 / (i + 1)) : c), cs[0]);
    }
    return '#808080';
  }
  // énfasis legible sobre el fondo del tema: el mismo tono, más claro (temas oscuros) o más oscuro, hasta contrastar 3:1
  function accentOn(theme, ref, min) {
    if (!theme || !theme.colors) return ref;
    const bg = fillMainColor(theme.bg, theme);
    for (const k of theme.dark ? ['', '+25', '+50', '+75'] : ['', '-25', '-50', '-75']) {
      if (PR.contrast(color(ref + k, theme), bg) >= (min || 3)) return ref + k;
    }
    return theme.dark ? 'lt1' : 'dk1';
  }
  // color de texto «auto» de una forma: blanco si se lee bien sobre su relleno; si no, el que más contraste
  function autoText(theme, el) {
    const f = el && el.fill;
    if (!f || f.t === 'none' || f.t === 'img') return 'tx1';
    let bg = fillMainColor(f, theme);
    const a = f.t === 'solid' && f.a != null ? f.a : 1;
    if (a < 1) bg = PR.mixColor(fillMainColor(theme && theme.bg, theme), bg, a);
    const lt = PR.contrast(color('lt1', theme), bg), dk = PR.contrast(color('dk1', theme), bg);
    return lt >= 4.5 || lt >= dk ? 'lt1' : 'dk1';
  }

  // ---------------------------------------------------------------- estilos de texto según el marcador
  const BODY_SZ = [28, 24, 20, 18, 18, 18, 18, 18, 18];
  const MAR = [18, 54, 90, 126, 162, 198, 234, 270, 306];
  // estilo base de un párrafo de un elemento: tamaño, fuente, color, alineación, interlineado, viñeta…
  function styleFor(theme, el, lvl) {
    lvl = lvl || 0;
    const ts = (theme && theme.ts) || {};
    const ph = el.ph ? el.ph.t : null, st = el.ph ? el.ph.st : null;
    const s = { f: '+mn', sz: 18, c: 'tx1', b: false, i: false, al: 'l', lh: 1, sb: 0, sa: 0, bu: null, mar: 0, hang: 0 };
    if (el.type === 'shape' && !ph && !el.txb) { s.c = 'lt1'; s.al = 'c'; s.sz = 18; }
    if (ph === 'ctrTitle') Object.assign(s, { f: '+mj', sz: 54, al: 'c', lh: 0.9, c: (ts.ctr && ts.ctr.c) || (ts.title && ts.title.c) || 'tx1' });
    else if (ph === 'title') {
      Object.assign(s, { f: '+mj', sz: 40, lh: 0.9, c: (ts.title && ts.title.c) || 'tx1' });
      if (st === 'section') s.sz = 54;
      else if (st === 'capTitle') { s.sz = 32; if (ts.cap && ts.cap.c) s.c = ts.cap.c; }
      else if (st === 'big') Object.assign(s, { sz: 120, b: true, al: 'c', c: (ts.big && ts.big.c) || accentOn(theme, 'acc1') });
    } else if (ph === 'subTitle') Object.assign(s, { sz: 24, al: 'c', c: (ts.sub && ts.sub.c) || 'tx1' });
    else if (ph === 'body') {
      if (st === 'label') Object.assign(s, { sz: 24, b: true });
      else if (st === 'caption') Object.assign(s, { sz: 16 });
      else if (st === 'plain') Object.assign(s, { sz: 20, c: 'tx1+25', al: (el.ph && el.ph.al) || 'l' });
      else if (st === 'quote') Object.assign(s, { f: '+mj', sz: 36, i: true, al: 'c', lh: 1.05 });
      else if (st === 'author') Object.assign(s, { sz: 20, al: 'r', c: 'tx1+25' });
      else if (st === 'numbered') Object.assign(s, { sz: 24, sb: 12, mar: 40, hang: 40, bu: { t: 'num', s: 'arabicPeriod' } });
      else {
        const l = Math.min(8, lvl);
        Object.assign(s, { sz: BODY_SZ[l], lh: 0.9, sb: l ? 5 : 10, mar: MAR[l], hang: 18, bu: { t: 'char', ch: '•' } });
      }
      if (ts.body && ts.body.c) s.c = ts.body.c;
    }
    if (st === 'plain' && el.ph && el.ph.al) s.al = el.ph.al;
    if (el.type === 'table') { s.sz = 18; s.lh = 1; }
    // fuente y color predeterminados del propio elemento (estilos rápidos, WordArt…)
    const tx = el.tx || {};
    if (tx.c) s.c = tx.c === 'auto' ? autoText(theme, el) : tx.c;
    if (tx.f) s.f = tx.f;
    if (tx.sz) s.sz = tx.sz;
    return s;
  }

  // ---------------------------------------------------------------- estilos rápidos de forma
  const QS_COLORS = ['tx1', 'acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6'];
  const QS_ROWS = [
    { n: 'Contorno de color', f: (c) => ({ fill: { t: 'solid', c: 'lt1' }, line: { c, w: 1 }, tc: c === 'tx1' ? 'tx1' : c + '-25' }) },
    { n: 'Relleno de color', f: (c) => ({ fill: { t: 'solid', c }, line: { c: c + '-50', w: 1 }, tc: 'lt1' }) },
    { n: 'Efecto sutil', f: (c) => ({ fill: { t: 'solid', c: c + '+80' }, line: { c, w: 1 }, tc: c === 'tx1' ? 'tx1' : c + '-50' }) },
    { n: 'Efecto moderado', f: (c) => ({ fill: { t: 'grad', ang: 90, stops: [{ p: 0, c: c + '+20' }, { p: 1, c }] }, line: null, tc: 'lt1', fx: { shadow: { c: '#000000', a: 0.3, blur: 4, dist: 2, ang: 90 } } }) },
    { n: 'Efecto intenso', f: (c) => ({ fill: { t: 'grad', ang: 90, stops: [{ p: 0, c }, { p: 1, c: c + '-50' }] }, line: { c: 'lt1', w: 1.5 }, tc: 'lt1', fx: { shadow: { c: '#000000', a: 0.45, blur: 8, dist: 4, ang: 90 } } }) },
    { n: 'Sin relleno, línea punteada', f: (c) => ({ fill: { t: 'none' }, line: { c, w: 2, dash: 'dash' }, tc: c === 'tx1' ? 'tx1' : c + '-25' }) },
  ];
  function quickStyles() {
    const out = [];
    QS_ROWS.forEach((row, r) => QS_COLORS.forEach((c, k) => { const s = row.f(c); s.n = row.n + ', ' + (k ? 'énfasis ' + k : 'oscuro'); s.id = r + ':' + c; out.push(s); }));
    return out;
  }

  // ---------------------------------------------------------------- WordArt
  const WORDART = [
    { n: 'Relleno: negro, sombra', r: { c: 'tx1', fx: 'shadow' } },
    { n: 'Relleno: énfasis 1, sombra', r: { c: 'acc1', fx: 'shadow' } },
    { n: 'Relleno: énfasis 2, contorno', r: { c: 'acc2', ol: { c: 'lt1', w: 1 }, fx: 'shadow' } },
    { n: 'Relleno: blanco, contorno de color', r: { c: 'lt1', ol: { c: 'acc1', w: 1.5 } } },
    { n: 'Degradado: énfasis 1 a énfasis 5', r: { gf: { a: 'acc1', b: 'acc5', ang: 90 } } },
    { n: 'Solo contorno', r: { c: 'none', ol: { c: 'acc2', w: 1.5 } } },
    { n: 'Sombra intensa', r: { c: 'acc2', fx: 'shadowHard' } },
    { n: 'Iluminado', r: { c: 'acc4-25', fx: 'glow' } },
    { n: 'Reflejo', r: { c: 'acc1', fx: 'reflect' } },
    { n: 'Dorado', r: { gf: { a: '#f7d77a', b: '#a86c12', ang: 90 }, fx: 'shadow' } },
    { n: 'Neón', r: { c: '#e9fffd', fx: 'neon' } },
    { n: 'Relieve', r: { c: 'acc1', fx: 'emboss' } },
    { n: 'Bloque 3D', r: { c: 'acc2', fx: '3d' } },
    { n: 'Arcoíris', r: { gf: { a: '#ff512f', b: '#4776e6', ang: 0 } } },
    { n: 'Letras huecas en negro', r: { c: 'none', ol: { c: 'tx1', w: 2 } } },
  ];

  // ---------------------------------------------------------------- estilos de tabla
  const TABLE_STYLES = [
    { id: 'medium2', n: 'Estilo medio 2' },
    { id: 'light1', n: 'Estilo claro 1' },
    { id: 'light2', n: 'Estilo claro 2' },
    { id: 'medium4', n: 'Estilo medio 4' },
    { id: 'dark1', n: 'Estilo oscuro 1' },
    { id: 'grid', n: 'Cuadrícula de tabla' },
    { id: 'none', n: 'Sin estilo' },
  ];
  // estilo de una celda (relleno, color y negrita del texto, bordes) según el estilo y las opciones.
  // Con el tema, el texto claro sobre un relleno pasa a oscuro si así se lee mejor (p. ej. con un énfasis
  // claro); las tablas importadas (classic) conservan los colores fijos del estilo, como en PowerPoint.
  function tableCell(st, r, c, nr, nc, theme) {
    st = st || {};
    const id = st.id || 'medium2', a = st.c || 'acc1';
    const hdr = st.hdr !== false && r === 0, tot = st.tot && r === nr - 1 && nr > 1, first = st.first && c === 0, last = st.last && c === nc - 1;
    const bodyR = st.hdr !== false ? r - 1 : r, bodyC = st.first ? c - 1 : c;
    const band = st.band !== false && bodyR % 2 === 1, bandC = st.bandCol && bodyC % 2 === 1;
    const out = { fill: null, c: 'tx1', b: false, bd: null }; // fa: opacidad del relleno (si es translúcido)
    const W = { c: 'lt1', w: 1 }, A = { c: a, w: 1 }, D = { c: 'tx1', w: 1 };
    switch (id) {
      case 'medium2':
        out.fill = hdr || tot ? a : band || bandC ? a + '+60' : a + '+80';
        if (hdr || tot) { out.c = 'lt1'; out.b = true; } else out.c = 'dk1';
        out.bd = { l: W, r: W, t: W, b: W };
        if (tot) out.bd.t = { c: 'lt1', w: 3 };
        break;
      case 'light1':
        out.fill = !hdr && (band || bandC) ? a : null;
        if (out.fill) out.fa = 0.2;
        if (hdr) out.b = true;
        out.bd = { t: r === 0 ? { c: a, w: 1 } : null, b: hdr || r === nr - 1 ? { c: a, w: 1 } : null };
        break;
      case 'light2':
        out.fill = hdr ? a : null;
        if (hdr) { out.c = 'lt1'; out.b = true; }
        out.bd = { l: A, r: A, t: A, b: A };
        break;
      case 'medium4':
        out.fill = hdr ? a + '+60' : band || bandC ? a + '+80' : a + '+90';
        out.c = 'dk1';
        if (hdr) out.b = true;
        out.bd = { l: A, r: A, t: A, b: A };
        break;
      case 'dark1':
        out.fill = hdr ? 'dk1' : band || bandC ? a + '-25' : a;
        out.c = 'lt1'; if (hdr || tot) out.b = true;
        out.bd = { l: W, r: W, t: W, b: W };
        break;
      case 'grid':
        out.bd = { l: D, r: D, t: D, b: D };
        if (hdr) out.b = true;
        break;
      default: out.bd = null;
    }
    if ((first || last) && !hdr) out.b = true;
    if (tot) out.b = true;
    if (theme && !st.classic && out.fill && out.c === 'lt1') out.c = autoText(theme, { fill: Object.assign({ t: 'solid', c: out.fill }, out.fa != null ? { a: out.fa } : {}) });
    return out;
  }

  // ---------------------------------------------------------------- estilos de fondo
  const BG_STYLES = [
    { n: 'Estilo 1', f: { t: 'solid', c: 'lt1' } },
    { n: 'Estilo 2', f: { t: 'solid', c: 'lt2' } },
    { n: 'Estilo 3', f: { t: 'solid', c: 'dk2' } },
    { n: 'Estilo 4', f: { t: 'solid', c: 'dk1' } },
    { n: 'Estilo 5', f: G('lt1', 'lt2', 90) },
    { n: 'Estilo 6', f: G('lt2', 'lt2-15', 90) },
    { n: 'Estilo 7', f: G('dk2+25', 'dk2-25', 90) },
    { n: 'Estilo 8', f: G('dk1+35', 'dk1', 90) },
    { n: 'Estilo 9', f: { t: 'grad', kind: 'radial', stops: [{ p: 0, c: 'lt1' }, { p: 1, c: 'lt2' }] } },
    { n: 'Estilo 10', f: { t: 'grad', kind: 'radial', stops: [{ p: 0, c: 'acc1+60' }, { p: 1, c: 'acc1+20' }] } },
    { n: 'Estilo 11', f: { t: 'grad', kind: 'radial', stops: [{ p: 0, c: 'dk2+25' }, { p: 1, c: 'dk2-50' }] } },
    { n: 'Estilo 12', f: { t: 'grad', kind: 'radial', stops: [{ p: 0, c: 'acc1' }, { p: 1, c: 'acc1-50' }] } },
  ];

  // paleta de colores del tema para el selector de color (como Office: 10 columnas × 6 filas)
  function palette(theme) {
    const cols = ['bg1', 'tx1', 'bg2', 'tx2', 'acc1', 'acc2', 'acc3', 'acc4', 'acc5', 'acc6'];
    const names = { bg1: 'Fondo 1', tx1: 'Texto 1', bg2: 'Fondo 2', tx2: 'Texto 2' };
    const out = [cols.map((c) => ({ ref: c, hex: color(c, theme), n: names[c] || 'Énfasis ' + c.slice(3) }))];
    const mods = ['+80', '+60', '+40', '-25', '-50'];
    mods.forEach((m, r) => {
      out.push(cols.map((c) => {
        const base = color(c, theme), L = PR.luma(base);
        // el blanco y el negro solo se oscurecen o aclaran
        let mm = m;
        if (L > 0.95) mm = ['-5', '-15', '-25', '-35', '-50'][r];
        else if (L < 0.05) mm = ['+50', '+35', '+25', '+15', '+5'][r];
        const ref = c + mm, v = parseFloat(mm);
        return { ref, hex: color(ref, theme), n: (names[c] || 'Énfasis ' + c.slice(3)) + ', ' + (v > 0 ? 'más claro ' + v + ' %' : 'más oscuro ' + -v + ' %') };
      }));
    });
    return out;
  }
  // nombre legible de un color (para avisos de accesibilidad y la interfaz)
  function colorName(ref) {
    if (!ref) return 'automático';
    if (ref[0] === '#') return ref.toUpperCase();
    const m = REF.exec(ref);
    if (!m) return ref;
    const base = { tx1: 'Texto 1', tx2: 'Texto 2', bg1: 'Fondo 1', bg2: 'Fondo 2', hlink: 'Hipervínculo', dk1: 'Oscuro 1', lt1: 'Claro 1', dk2: 'Oscuro 2', lt2: 'Claro 2' }[m[1]] || 'Énfasis ' + m[1].slice(3);
    if (!m[2]) return base;
    const v = parseFloat(m[2]);
    return base + (v > 0 ? ', más claro ' + v + ' %' : ', más oscuro ' + -v + ' %');
  }

  // decoraciones del tema para un tipo de diseño; key: variante del diseño (p. ej. 'free'), si el tema la define
  function decoFor(theme, kind, key) {
    const d = theme && theme.deco;
    if (!d) return [];
    if (d.all) return d.all;
    if (key && d[key]) return d[key];
    return d[kind] || (kind === 'section' ? d.title : kind === 'titleOnly' || kind === 'blank' ? d.content : null) || [];
  }
  // fondo de una diapositiva según el tema (las de título pueden tener otro)
  function bgFor(theme, kind) {
    if ((kind === 'title' || kind === 'section') && theme.titleBg) return theme.titleBg;
    return theme.bg;
  }

  PR.themes = {
    COLORS, FONTS, THEMES, LAYOUTS, SIZES, PROMPTS, PROMPT_ST, WORDART, TABLE_STYLES, BG_STYLES, QS_COLORS, QS_ROWS,
    color, font, build, styleFor, quickStyles, tableCell, palette, colorName, decoFor, bgFor, fillMainColor, accentOn, autoText,
    get: (id) => THEMES_BY[id] || null,
    layout: (id) => LAYOUTS.find((l) => l.id === id) || LAYOUTS[1],
    size: (id) => SIZES.find((s) => s.id === id) || null,
    isRef: (c) => REF.test(String(c || '')),
    // prompt del marcador
    prompt(el) {
      if (!el.ph) return '';
      return (el.ph.st && PROMPT_ST[el.ph.st]) || PROMPTS[el.ph.t] || '';
    },
    // texto de numeración automática
    autonum(scheme, n) {
      const roman = (v) => { const m = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]; let s = ''; for (const [k, r] of m) while (v >= k) { s += r; v -= k; } return s; };
      const alpha = (v) => { let s = ''; while (v > 0) { v--; s = String.fromCharCode(97 + (v % 26)) + s; v = Math.floor(v / 26); } return s; };
      switch (scheme) {
        case 'arabicParenR': return n + ')';
        case 'arabicParenBoth': return '(' + n + ')';
        case 'arabicPlain': return String(n);
        case 'romanUcPeriod': return roman(n).toUpperCase() + '.';
        case 'romanLcPeriod': return roman(n) + '.';
        case 'alphaUcPeriod': return alpha(n).toUpperCase() + '.';
        case 'alphaLcPeriod': return alpha(n) + '.';
        case 'alphaLcParenR': return alpha(n) + ')';
        case 'alphaUcParenR': return alpha(n).toUpperCase() + ')';
        default: return n + '.';
      }
    },
    NUM_SCHEMES: [['arabicPeriod', '1. 2. 3.'], ['arabicParenR', '1) 2) 3)'], ['romanUcPeriod', 'I. II. III.'], ['romanLcPeriod', 'i. ii. iii.'], ['alphaUcPeriod', 'A. B. C.'], ['alphaLcPeriod', 'a. b. c.'], ['alphaLcParenR', 'a) b) c)']],
    BULLETS: [['•', 'Viñeta redonda'], ['○', 'Viñeta hueca'], ['■', 'Viñeta cuadrada'], ['□', 'Cuadrado hueco'], ['◆', 'Rombo'], ['➢', 'Flecha'], ['✓', 'Marca de verificación'], ['★', 'Estrella'], ['–', 'Guion'], ['»', 'Comillas']],
  };
})(typeof window !== 'undefined' ? window : globalThis);

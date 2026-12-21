/* Carga el motor de la aplicación (sin interfaz) en Node para las pruebas.
   Los módulos de js/core, js/model, js/view y js/io funcionan igual en el navegador y en Node.
   El de animaciones (js/ui/anim.js) solo necesita «window» al cargarse: se le presta un momento. */
const path = require('path');
const files = [
  'core/base.js', 'core/themes.js',
  'model/text.js', 'model/ops.js', 'model/deck.js', 'model/smart.js', 'model/geom.js',
  'view/shapes.js', 'view/chart.js', 'view/render.js',
  'io/zip.js', 'io/xml.js', 'io/pptx.js', 'io/pptx-write.js', 'io/pptx-patch.js', 'io/templates.js',
];
for (const f of files) require(path.join(__dirname, '..', 'js', f));

// animaciones: cálculo de pasos y trayectorias (lo usa también la escritura de PowerPoint)
const hadWindow = 'window' in globalThis;
if (!hadWindow) globalThis.window = globalThis;
try { require(path.join(__dirname, '..', 'js', 'ui', 'anim.js')); } finally { if (!hadWindow) delete globalThis.window; }

module.exports = globalThis.PR;

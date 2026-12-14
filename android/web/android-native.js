/* Integración de archivos y navegación del editor instalado en Android. */
(function () {
  'use strict';
  const PR = window.PR;
  const bridge = window.AndroidSlides;
  if (!PR || !bridge) return;

  const ui = PR.ui;
  const chunkSize = 192 * 1024;
  let exportCallback = null;
  let closing = false;

  async function save(blob, name) {
    if (exportCallback || !bridge.beginExport()) {
      throw new Error('Hay otra exportación en curso o el dispositivo carece de espacio.');
    }
    const result = new Promise((resolve) => { exportCallback = resolve; });
    try {
      for (let start = 0; start < blob.size; start += chunkSize) {
        const data = await ui.readDataURL(blob.slice(start, start + chunkSize));
        if (!bridge.appendExport(data.slice(data.indexOf(',') + 1))) {
          throw new Error('Android no pudo preparar el archivo.');
        }
      }
      const mime = (blob.type || 'application/octet-stream').split(';')[0];
      if (!bridge.finishExport(name, mime)) throw new Error('No se pudo elegir el destino.');
      const status = await result;
      if (status === 'saved') return true;
      if (status === 'cancel') return false;
      throw new Error('No se pudo guardar el archivo en el destino elegido.');
    } catch (error) {
      bridge.abortExport();
      throw error;
    } finally {
      exportCallback = null;
    }
  }

  function print(title, html, widthPoints, heightPoints) {
    if (bridge.printDocument(title || 'Presentación', html, widthPoints, heightPoints) === false) {
      ui.alert('Android no pudo iniciar la impresión.', 'Imprimir');
    }
  }

  async function close() {
    try {
      const saved = await PR.files.saveNow();
      if (saved || await ui.confirm('No se pudo guardar la presentación en el dispositivo. ¿Quieres salir de todos modos?', { ok: 'Salir sin guardar', title: 'Cerrar presentación' })) {
        bridge.closeEditor();
      }
    } finally {
      closing = false;
    }
  }

  function back() {
    if (ui.popupOpen()) { ui.closePopups(); return true; }
    const dialogs = document.querySelectorAll('.dlg-back .dlg-x');
    if (dialogs.length) { dialogs[dialogs.length - 1].click(); return true; }
    const palette = document.querySelector('.pal-input');
    if (palette) { palette.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    if (PR.show.active) { PR.show.stop(); return true; }
    if (PR.show.isPreviewing()) { document.querySelector('.sh-prev')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; }
    if (PR.textedit.active) { PR.textedit.end(); return true; }
    if (PR.panels.cur) { PR.panels.close(); return true; }
    const find = document.getElementById('find-panel');
    if (find && !find.hidden) { find.querySelector('[title^="Cerrar"]')?.click(); return true; }
    if (PR.app.tool) { PR.app.run('tool', null); return true; }
    if (PR.app.view !== 'normal') { PR.app.setView('normal'); return true; }
    if (!PR.app.deck) return false;
    if (!closing && !exportCallback) {
      closing = true;
      close().catch(() => ui.toast('No se pudo cerrar la presentación.'));
    }
    return true;
  }

  PR.android = {
    save, print, back,
    exportResult(status) { if (exportCallback) exportCallback(status); },
  };

  // El selector de documentos del sistema atiende los input[type=file].
  // No se conserva una referencia de escritura web a documentos del proveedor.
  window.showOpenFilePicker = undefined;
  window.showSaveFilePicker = undefined;
  ui.download = async function (blob, name) {
    try {
      const saved = await save(blob, name);
      if (saved) ui.toast('Archivo guardado.');
      return saved;
    } catch (error) {
      ui.alert(error.message, 'Guardar archivo');
      return false;
    }
  };

  // El reproductor web exportado mantiene sus vídeos incrustados. En el editor
  // instalado se abren en una aplicación externa, sin exponer el puente al vídeo.
  const renderSlide = PR.render.slideHTML;
  PR.render.slideHTML = function (deck, slide, options) {
    const html = renderSlide(deck, slide, options);
    if (!options || options.mode !== 'show' || options.inline || !html.includes('<iframe class="emb"')) return html;
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const frame of template.content.querySelectorAll('iframe.emb')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'android-video';
      button.dataset.url = frame.getAttribute('src');
      button.textContent = 'Abrir vídeo';
      frame.replaceWith(button);
    }
    return template.innerHTML;
  };

  function openExternal(url) {
    try {
      const dest = new URL(url);
      if (!['http:', 'https:', 'mailto:', 'tel:'].includes(dest.protocol)) return;
      if (bridge.openLink(dest.href) === false) ui.toast('No se encontró una aplicación para abrir el vínculo.');
    } catch (e) { ui.toast('El vínculo no es válido.'); }
  }
  // La vista del moderador ya contempla la ausencia de una segunda ventana.
  window.open = (url) => { if (url) openExternal(url); return null; };
  PR.cmds.newDeckWindow = () => PR.files.newDoc();
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    document.addEventListener(type, (e) => {
      const b = e.target.closest && e.target.closest('#show button.android-video');
      if (!b) return;
      e.stopPropagation();
      if (type === 'click') {
        const id = PR.render.ytId(b.dataset.url);
        openExternal(id ? 'https://www.youtube.com/watch?v=' + encodeURIComponent(id) : b.dataset.url);
      }
    }, true);
  }
})();

/* Controles táctiles de Presentaciones para Android. */
(function () {
  'use strict';
  const PR = window.PR;
  if (!PR || !PR.android) return;
  const app = PR.app;
  const ui = PR.ui;
  const compact = window.matchMedia('(max-width: 720px), (max-height: 480px)');

  if (compact.matches && !localStorage.getItem('pr.prefs')) {
    app.prefs.thumbs = false;
    app.prefs.notes = false;
    app.prefs.ribbonHidden = window.innerHeight < 480;
    app.savePrefs();
  }

  const welcome = PR.dialogs.welcome;
  PR.dialogs.welcome = function () {
    welcome();
    const intro = document.querySelector('.wl .dlg-msg');
    const tips = document.querySelector('.wl-tips');
    if (intro) intro.textContent = 'Crea o abre una presentación. Los cambios se guardan en este dispositivo. Para compartirla, guarda una copia en PowerPoint desde Archivo.';
    if (tips) tips.textContent = 'Toca un título para escribir. Arrastra los objetos para moverlos y usa dos dedos para ampliar o desplazar la diapositiva.';
  };
  PR.dialogs.about = function () {
    ui.dialog({
      title: 'Acerca de Presentaciones',
      body: ui.h('div.about', ui.h('div.about-logo', ui.icon('present', 40)),
        ui.h('h2', 'Presentaciones para Android'),
        ui.h('p', 'Crea, edita y presenta diapositivas en tu dispositivo. Abre y guarda archivos de PowerPoint (.pptx) y exporta copias en PDF.')),
      buttons: [{ label: 'Cerrar', primary: true }],
    });
  };

  function slideButton(icon, label, action) {
    const button = ui.h('button.tb-btn.android-slide-button', { type: 'button', title: label, 'aria-label': label }, ui.icon(icon, 17));
    button.addEventListener('pointerdown', (event) => event.preventDefault());
    button.addEventListener('click', action);
    return button;
  }

  function addNavigation(els) {
    const prev = slideButton('left', 'Diapositiva anterior', () => app.setSlide(app.cur - 1));
    const next = slideButton('right', 'Diapositiva siguiente', () => app.setSlide(app.cur + 1));
    const add = slideButton('plus', 'Agregar diapositiva', () => app.run('newSlide'));
    els.stSlide.before(prev);
    els.stSlide.after(next, add);
    const status = PR.chrome.status;
    PR.chrome.status = function () {
      status();
      prev.disabled = !app.deck || app.cur <= 0 || app.view === 'master';
      next.disabled = !app.deck || app.cur >= app.deck.slides.length - 1 || app.view === 'master';
      add.disabled = app.view === 'master';
    };
    PR.chrome.status();
  }

  function enableGestures(els) {
    const ws = els.workspace;
    const points = new Map();
    let gesture = null;

    function pair() {
      const [p, q] = points.values();
      return {
        x: (p.x + q.x) / 2,
        y: (p.y + q.y) / 2,
        length: Math.max(1, Math.hypot(q.x - p.x, q.y - p.y)),
      };
    }
    function consume(e) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }

    window.addEventListener('pointerdown', (e) => {
      if (!e.isTrusted || e.pointerType !== 'touch' || !ws.contains(e.target) || els.stageWrap.hidden || !app.deck) return;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size < 2) return;
      if (!gesture) {
        // El primer dedo ya puede estar previsualizando el movimiento de una
        // forma. Retira sus escuchas sin confirmar ese movimiento en el modelo.
        if (PR.editor.op) {
          PR.editor.op = null;
          PR.editor.guides = [];
          window.dispatchEvent(new PointerEvent('pointercancel'));
          PR.editor.render();
        }
        const middle = pair(), stage = els.stage.getBoundingClientRect();
        gesture = { length: middle.length, z: app.z, x: (middle.x - stage.left) / app.z, y: (middle.y - stage.top) / app.z };
      }
      for (const id of points.keys()) {
        try { ws.setPointerCapture(id); } catch (error) { /* dedo ya levantado */ }
      }
      consume(e);
    }, true);

    window.addEventListener('pointermove', (e) => {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!gesture) return;
      consume(e);
      if (points.size !== 2) return;
      const middle = pair();
      const zoom = PR.clamp(gesture.z * middle.length / gesture.length, 0.1, 4);
      if (Math.abs(zoom - app.z) >= 0.001) app.setZoom(zoom);
      const stage = els.stage.getBoundingClientRect();
      ws.scrollLeft += stage.left + gesture.x * app.z - middle.x;
      ws.scrollTop += stage.top + gesture.y * app.z - middle.y;
    }, true);

    function lift(e) {
      if (!points.delete(e.pointerId) || !gesture) return;
      consume(e);
      if (!points.size) gesture = null;
    }
    window.addEventListener('pointerup', lift, true);
    window.addEventListener('pointercancel', lift, true);
    window.addEventListener('blur', () => { points.clear(); gesture = null; });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const els = PR.chrome.els;
    if (!els.workspace) return;
    addNavigation(els);
    enableGestures(els);
    const landscape = window.matchMedia('(orientation: landscape) and (max-height: 480px)');
    let restoreRibbon = false;
    landscape.addEventListener('change', () => {
      if (PR.textedit.active || document.activeElement?.matches('input, textarea, [contenteditable=true]')) return;
      if (landscape.matches) {
        restoreRibbon = !app.prefs.ribbonHidden;
        if (restoreRibbon) app.run('toggleRibbon');
      } else if (restoreRibbon) {
        restoreRibbon = false;
        if (app.prefs.ribbonHidden) app.run('toggleRibbon');
      }
    });
    els.search.setAttribute('aria-label', 'Buscar órdenes');
    els.present.setAttribute('aria-label', 'Presentar desde la diapositiva actual');
    els.notesEd.placeholder = 'Toca para agregar notas';
    const ribbonState = () => {
      els.ribbonToggle.setAttribute('aria-label', els.ribbon.hidden ? 'Mostrar la cinta' : 'Contraer la cinta');
      els.ribbonToggle.setAttribute('aria-expanded', String(!els.ribbon.hidden));
    };
    new MutationObserver(ribbonState).observe(els.ribbon, { attributes: true, attributeFilter: ['hidden'] });
    ribbonState();
  });
})();

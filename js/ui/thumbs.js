/* Panel de miniaturas (vista Normal), clasificador de diapositivas y vista Esquema.
   Las miniaturas se agrupan por secciones (que se pueden contraer), se seleccionan con clic, Ctrl y
   Mayús, se reordenan arrastrando y tienen menú contextual. Solo se vuelven a dibujar las diapositivas
   que cambian; al escribir, con un pequeño retraso. */
(function () {
  'use strict';
  const PR = window.PR;
  const O = PR.ops, T = PR.text;
  const A = () => PR.app, E = () => PR.chrome.els;
  const h = (...x) => PR.ui.h(...x);
  const esc = PR.esc;
  const collapsed = new Set();
  let pending = new Set();

  const TH = (PR.thumbs = {
    sorterW: 220,
    init() {
      const box = E().thumbs;
      TH.bindList(box, 'thumbs');
      box.addEventListener('focusin', () => { A().focusArea = 'thumbs'; });
      box.addEventListener('pointerdown', () => { A().focusArea = 'thumbs'; });
    },
    width() { return Math.max(60, (A().prefs.thumbW || 172) - 46); },

    // ------------------------------------------------------------ dibujo
    render() {
      const a = A(), box = E().thumbs;
      if (!a.deck) return;
      if (a.view === 'outline') { TH.renderOutline(); return; }
      if (a.view === 'master') { TH.renderMaster(); return; }
      box.classList.remove('outline');
      box.innerHTML = '<div class="th-list" role="listbox" aria-label="Diapositivas" aria-multiselectable="true">' + TH.itemsHTML(TH.width(), false) + '</div>';
      TH.mark();
    },
    renderMaster() {
      const a = A(), d = a.deck.data, box = E().thumbs, w = TH.width();
      box.classList.remove('outline');
      const ms = a.masterSlide();
      let html = '<div class="th-list master"><div class="th cur" data-master="1"><div class="th-num">P</div><div class="th-img" style="width:' + w + 'px;height:' + PR.round(w * d.size.h / d.size.w, 1) + 'px">' + PR.render.thumb(d, ms, w) + '</div></div>';
      html += '<div class="th-cap muted">Diseños que usan el patrón</div>';
      const lw = Math.round(w * 0.8);
      for (const L of PR.themes.LAYOUTS) {
        const s = O.makeSlide(d, L.id);
        html += '<div class="th lay" title="' + esc(L.n) + '"><div class="th-num"></div><div class="th-img" style="width:' + lw + 'px;height:' + PR.round(lw * d.size.h / d.size.w, 1) + 'px">' + PR.render.thumb(d, s, lw, { mode: 'edit' }) + '</div></div>';
      }
      box.innerHTML = html + '</div>';
    },
    itemsHTML(w, sorter) {
      const a = A(), d = a.deck.data;
      const hgt = PR.round(w * d.size.h / d.size.w, 1);
      let html = '';
      for (const r of O.sectionRanges(d)) {
        const n = r.end - r.start;
        if (r.sec) {
          const col = collapsed.has(r.sec.id);
          html += '<div class="th-sec' + (col ? ' col' : '') + '" data-sec="' + esc(r.sec.id) + '" title="Sección: clic para contraer o expandir; doble clic para cambiar el nombre"><span class="th-caret">' + (col ? '▸' : '▾') + '</span><span class="th-sec-name">' + esc(r.sec.name) + '</span><span class="th-sec-n">(' + n + ')</span></div>';
          if (col) continue;
        }
        for (let i = r.start; i < r.end; i++) html += TH.itemHTML(d, d.slides[i], i, w, hgt, sorter);
      }
      return html;
    },
    itemHTML(d, s, i, w, hgt, sorter) {
      const marks = [];
      if (s.trans && s.trans.fx && s.trans.fx !== 'none') marks.push('<span class="th-mk" title="Transición: ' + esc(PR.anim.transName(s.trans)) + '">⇢</span>');
      if ((s.anims || []).length) marks.push('<span class="th-mk" title="Animaciones: ' + s.anims.length + '">★</span>');
      if ((s.comments || []).some((c) => !c.done)) marks.push('<span class="th-mk" title="Comentarios">💬</span>');
      const info = sorter ? '<div class="th-info">' + (s.advance && s.advance.after != null ? '<span>' + PR.fmtNum(s.advance.after, 1) + ' s</span>' : '') + marks.join('') + '</div>' : '';
      return '<div class="th' + (s.hidden ? ' hid' : '') + '" data-id="' + esc(s.id) + '" data-i="' + i + '" role="option" tabindex="-1" aria-label="Diapositiva ' + (i + 1) + (s.hidden ? ', oculta' : '') + '">' +
        '<div class="th-num">' + (i + 1) + (sorter ? '' : marks.join('')) + '</div>' +
        '<div class="th-img" style="width:' + w + 'px;height:' + hgt + 'px">' + PR.render.thumb(d, s, w) + '</div>' + info + '</div>';
    },
    // solo las miniaturas de las diapositivas que cambiaron
    update(info, lazy) {
      const a = A();
      if (!a.deck) return;
      if (a.view === 'master') { if (lazy) TH.later(); else TH.renderMaster(); return; }
      if (info && (info.struct || info.undo || info.redo || info.meta)) {
        if (lazy) { TH.later(true); return; }
        TH.render();
        if (a.view === 'sorter') TH.renderSorter(E().altView);
        return;
      }
      const ids = info && info.slides ? Array.from(info.slides) : a.deck.slides.map((s) => s.id);
      if (lazy) { ids.forEach((id) => pending.add(id)); TH.later(); return; }
      TH.redraw(ids);
    },
    later: PR.debounce((all) => {
      const a = A();
      if (!a.deck) return;
      if (all || a.view === 'master') { TH.render(); if (a.view === 'sorter') TH.renderSorter(E().altView); return; }
      const ids = Array.from(pending);
      pending = new Set();
      TH.redraw(ids);
    }, 350),
    redraw(ids) {
      const a = A(), d = a.deck.data;
      if (a.view === 'outline') {
        for (const id of ids) {
          const blk = E().thumbs.querySelector('.ol-slide[data-id="' + CSS.escape(id) + '"]');
          if (blk && !blk.contains(document.activeElement)) { const i = a.deck.indexOf(id); if (i >= 0) blk.replaceWith(TH.outlineBlock(d.slides[i], i)); }
        }
        return;
      }
      for (const root of [E().thumbs, a.view === 'sorter' ? E().altView : null]) {
        if (!root) continue;
        const sorter = root === E().altView;
        const w = sorter ? TH.sorterW : TH.width();
        for (const id of ids) {
          const it = root.querySelector('.th[data-id="' + CSS.escape(id) + '"]');
          const i = a.deck.indexOf(id);
          if (!it || i < 0) continue;
          const tmp = document.createElement('div');
          tmp.innerHTML = TH.itemHTML(d, d.slides[i], i, w, PR.round(w * d.size.h / d.size.w, 1), sorter);
          it.replaceWith(tmp.firstElementChild);
        }
      }
      TH.mark();
    },
    mark() {
      const a = A();
      if (!a.deck) return;
      const cur = a.deck.slide(a.cur);
      for (const root of [E().thumbs, E().altView]) {
        if (!root) continue;
        for (const it of root.querySelectorAll('.th[data-id]')) {
          const on = !!cur && it.dataset.id === cur.id;
          const sel = a.slideSel.has(it.dataset.id);
          it.classList.toggle('cur', on);
          it.classList.toggle('sel', sel);
          it.setAttribute('aria-selected', sel ? 'true' : 'false');
        }
        for (const it of root.querySelectorAll('.ol-slide')) it.classList.toggle('cur', !!cur && it.dataset.id === cur.id);
      }
      PR.chrome.status();
    },
    scrollTo(i) {
      const a = A(), s = a.deck.slide(i);
      if (!s) return;
      // si la diapositiva está en una sección contraída, se expande
      const sec = O.sectionOf(a.deck.data, i);
      if (sec && collapsed.has(sec.id)) { collapsed.delete(sec.id); TH.render(); }
      for (const root of [E().thumbs, a.view === 'sorter' ? E().altView : null]) {
        const it = root && root.querySelector('[data-id="' + CSS.escape(s.id) + '"]');
        if (it) it.scrollIntoView({ block: 'nearest' });
      }
    },
    resized() { TH.later(true); },
    collapseAll(on) {
      const d = A().deck.data;
      collapsed.clear();
      if (on) for (const s of d.sections) collapsed.add(s.id);
      TH.render();
      if (A().view === 'sorter') TH.renderSorter(E().altView);
    },

    // ------------------------------------------------------------ clasificador
    renderSorter(box) {
      const a = A();
      if (!a.deck) return;
      if (!box._bound) { TH.bindList(box, 'sorter'); box._bound = true; }
      const zoom = h('input', { type: 'range', min: '120', max: '420', value: String(TH.sorterW), 'aria-label': 'Tamaño de las miniaturas' });
      zoom.addEventListener('input', () => { TH.sorterW = +zoom.value; TH.renderSorter(box); });
      const bar = h('div.sorter-bar', h('span.muted', a.deck.slides.length + ' diapositivas'), h('span.grow'), h('label.muted', 'Tamaño ', zoom));
      const list = h('div.th-list.sorter', { role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Clasificador de diapositivas' });
      list.innerHTML = TH.itemsHTML(TH.sorterW, true);
      box.replaceChildren(bar, list);
      TH.mark();
    },

    // ------------------------------------------------------------ interacción (miniaturas y clasificador)
    bindList(box, mode) {
      box.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.ol-slide') || e.target.closest('.sorter-bar')) return;
        const sec = e.target.closest('.th-sec');
        if (sec) { if (e.button === 0) TH.toggleSection(sec.dataset.sec); return; }
        const it = e.target.closest('.th[data-id]');
        if (!it) return;
        const a = A();
        const id = it.dataset.id, i = a.deck.indexOf(id);
        if (i < 0) return;
        if (e.button === 2) { if (!a.slideSel.has(id)) { a.slideSel = new Set([id]); a.setSlide(i, { keepSlideSel: true, scroll: false }); } return; }
        if (e.button !== 0) return;
        it.focus({ preventScroll: true });
        a.focusArea = 'thumbs';
        if (e.ctrlKey || e.metaKey) {
          if (a.slideSel.has(id) && a.slideSel.size > 1) { a.slideSel.delete(id); TH.mark(); return; }
          a.slideSel.add(id);
          a.setSlide(i, { keepSlideSel: true, scroll: false });
          return;
        }
        if (e.shiftKey) {
          const from = a.cur;
          a.slideSel = new Set(a.deck.slides.slice(Math.min(from, i), Math.max(from, i) + 1).map((s) => s.id));
          TH.mark();
          return;
        }
        if (!a.slideSel.has(id)) { a.slideSel = new Set([id]); }
        if (a.cur !== i) a.setSlide(i, { keepSlideSel: true, scroll: false });
        else TH.mark();
        TH.startDrag(e, box, mode);
      });
      box.addEventListener('dblclick', (e) => {
        const sec = e.target.closest('.th-sec');
        if (sec) { A().run('renameSection', sec.dataset.sec); return; }
        const it = e.target.closest('.th[data-id]');
        if (it && mode === 'sorter') { A().setSlide(A().deck.indexOf(it.dataset.id)); A().setView('normal'); }
      });
      box.addEventListener('contextmenu', (e) => {
        if (e.target.closest('.ol-slide')) return;
        e.preventDefault();
        const sec = e.target.closest('.th-sec');
        if (sec) { PR.ui.menu(TH.sectionMenu(sec.dataset.sec), { x: e.clientX, y: e.clientY }); return; }
        const it = e.target.closest('.th[data-id]');
        PR.ui.menu(it ? PR.cmds.thumbMenu() : [{ label: 'Nueva diapositiva', icon: 'slideNew', action: () => A().run('newSlide') }, { label: 'Pegar', icon: 'paste', action: () => A().run('paste') }, { label: 'Agregar sección', icon: 'section', action: () => A().run('addSection') }], { x: e.clientX, y: e.clientY });
      });
    },
    toggleSection(id) {
      if (collapsed.has(id)) collapsed.delete(id); else collapsed.add(id);
      TH.render();
      if (A().view === 'sorter') TH.renderSorter(E().altView);
    },
    sectionMenu(id) {
      const a = A(), d = a.deck.data;
      const secs = d.sections, i = secs.findIndex((s) => s.id === id);
      return [
        { label: 'Cambiar nombre de sección', action: () => a.run('renameSection', id) },
        { label: 'Quitar sección', action: () => a.run('removeSection', id) },
        { label: 'Quitar sección y diapositivas', icon: 'trash', action: () => a.run('removeSection', { id, withSlides: true }) },
        { label: 'Quitar todas las secciones', action: () => a.run('removeAllSections') },
        '-',
        { label: 'Subir sección', icon: 'up', disabled: i <= 0, action: () => a.tx('Mover sección', () => O.moveSection(a.deck.data, id, -1)) },
        { label: 'Bajar sección', icon: 'down', disabled: i < 0 || i >= secs.length - 1, action: () => a.tx('Mover sección', () => O.moveSection(a.deck.data, id, 1)) },
        '-',
        { label: 'Contraer todo', action: () => TH.collapseAll(true) },
        { label: 'Expandir todo', action: () => TH.collapseAll(false) },
      ];
    },
    // arrastrar para reordenar
    startDrag(e, box, mode) {
      const a = A();
      const sx = e.clientX, sy = e.clientY;
      let drag = false, marker = null, before;
      const items = () => Array.from(box.querySelectorAll('.th[data-id]'));
      const move = (ev) => {
        if (!drag && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        if (!drag) { drag = true; document.body.classList.add('dragging-slides'); marker = h('div.th-drop' + (mode === 'sorter' ? '.v' : '')); box.appendChild(marker); }
        const list = items();
        let best = null;
        for (const it of list) {
          const r = it.getBoundingClientRect();
          if (mode === 'sorter') {
            if (ev.clientY < r.top - 8 || ev.clientY > r.bottom + 8) continue;
            const left = ev.clientX < r.left + r.width / 2;
            const d = Math.abs(ev.clientX - (r.left + r.width / 2));
            if (!best || d < best.d) best = { d, it, after: !left, r };
          } else {
            const d = Math.abs(ev.clientY - (r.top + r.height / 2));
            if (!best || d < best.d) best = { d, it, after: ev.clientY > r.top + r.height / 2, r };
          }
        }
        if (!best) return;
        const br = box.getBoundingClientRect();
        if (mode === 'sorter') Object.assign(marker.style, { left: (best.after ? best.r.right + 4 : best.r.left - 6) - br.left + box.scrollLeft + 'px', top: best.r.top - br.top + box.scrollTop + 'px', height: best.r.height + 'px' });
        else Object.assign(marker.style, { top: (best.after ? best.r.bottom + 2 : best.r.top - 3) - br.top + box.scrollTop + 'px' });
        const idx = list.indexOf(best.it) + (best.after ? 1 : 0);
        before = idx < list.length ? list[idx].dataset.id : null;
        // desplaza la lista al acercarse a los bordes
        if (mode !== 'sorter') { if (ev.clientY < br.top + 30) box.scrollTop -= 12; else if (ev.clientY > br.bottom - 30) box.scrollTop += 12; }
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        document.body.classList.remove('dragging-slides');
        if (marker) marker.remove();
        if (!drag) return;
        const ids = a.deck.slides.filter((s) => a.slideSel.has(s.id)).map((s) => s.id);
        if (!ids.length || ids.includes(before)) return;
        const curId = a.deck.slide(a.cur).id;
        a.tx('Mover diapositivas', () => O.moveSlides(a.deck.data, ids, before === undefined ? null : before));
        a.setSlide(a.deck.indexOf(curId), { keepSlideSel: true });
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    // teclado con el foco en las miniaturas
    onKey(e, k) {
      const a = A(), n = a.deck.slides.length;
      const go = (i, extend) => {
        i = PR.clamp(i, 0, n - 1);
        if (extend) { const from = a.deck.indexOf(TH.anchor || a.deck.slide(a.cur).id); a.slideSel = new Set(a.deck.slides.slice(Math.min(from, i), Math.max(from, i) + 1).map((s) => s.id)); a.setSlide(i, { keepSlideSel: true }); }
        else { TH.anchor = a.deck.slide(i).id; a.setSlide(i); }
        const it = E().thumbs.querySelector('.th.cur') || (a.view === 'sorter' && E().altView.querySelector('.th.cur'));
        if (it) it.focus({ preventScroll: true });
      };
      const cols = a.view === 'sorter' ? Math.max(1, Math.floor((E().altView.clientWidth - 20) / (TH.sorterW + 28))) : 1;
      switch (k) {
        case 'ArrowDown': e.preventDefault(); go(a.cur + cols); return true;
        case 'ArrowUp': e.preventDefault(); go(a.cur - cols); return true;
        case 'ArrowRight': if (a.view !== 'sorter') return false; e.preventDefault(); go(a.cur + 1); return true;
        case 'ArrowLeft': if (a.view !== 'sorter') return false; e.preventDefault(); go(a.cur - 1); return true;
        case 'Shift+ArrowDown': e.preventDefault(); go(a.cur + cols, true); return true;
        case 'Shift+ArrowUp': e.preventDefault(); go(a.cur - cols, true); return true;
        case 'Home': e.preventDefault(); go(0); return true;
        case 'End': e.preventDefault(); go(n - 1); return true;
        case 'Delete': case 'Backspace': e.preventDefault(); a.run('delSlide'); return true;
        case 'Enter': e.preventDefault(); a.run('newSlide'); return true;
        case 'Ctrl+A': e.preventDefault(); a.slideSel = new Set(a.deck.slides.map((s) => s.id)); TH.mark(); return true;
        case 'Ctrl+ArrowUp': case 'Ctrl+ArrowDown': e.preventDefault(); a.run('moveSlides', k === 'Ctrl+ArrowUp' ? -1 : 1); return true;
        case 'Ctrl+D': e.preventDefault(); a.run('dupSlide'); return true;
        default: return false;
      }
    },

    // ------------------------------------------------------------ vista Esquema
    renderOutline() {
      const a = A(), d = a.deck.data, box = E().thumbs;
      box.classList.add('outline');
      const list = h('div.ol-list', { 'aria-label': 'Esquema de la presentación' });
      d.slides.forEach((s, i) => list.appendChild(TH.outlineBlock(s, i)));
      box.replaceChildren(list);
      TH.mark();
    },
    outlineBlock(s, i) {
      const a = A();
      const o = O.outline(s);
      const title = h('div.ol-title', { contenteditable: 'true', spellcheck: 'true', role: 'textbox', 'aria-label': 'Título de la diapositiva ' + (i + 1), 'data-ph': 'Título' });
      title.textContent = o.title || '';
      const body = h('textarea.ol-body', { rows: '1', spellcheck: 'true', 'aria-label': 'Texto de la diapositiva ' + (i + 1), placeholder: '' });
      body.value = o.lines.map((l) => '\t'.repeat(l.lvl) + l.t).join('\n');
      const grow = () => { body.style.height = 'auto'; body.style.height = Math.max(18, body.scrollHeight) + 'px'; };
      const blk = h('div.ol-slide' + (s.hidden ? '.hid' : ''), { 'data-id': s.id }, h('div.ol-num', String(i + 1)), h('div.ol-ico', PR.ui.icon('slides', 14)), h('div.ol-main', title, body));
      const commit = PR.debounce(() => {
        const idx = a.deck.indexOf(s.id);
        if (idx < 0) return;
        const lines = body.value.split('\n').filter((l) => l.trim()).map((l) => { const m = /^(\t*)(.*)$/.exec(l); return { lvl: Math.min(8, m[1].length), t: m[2] }; });
        a.quiet = true;
        try {
          a.tx('Esquema', () => {
            const sl = a.deck.slide(idx);
            O.setTitle(a.deck.data, sl, title.textContent.replace(/\n/g, ' '));
            if (body.dataset.dirty) O.setBody(a.deck.data, sl, lines);
          }, { merge: 'outline:' + s.id });
        } finally { a.quiet = false; }
        if (idx === a.cur) PR.editor.render();
      }, 350);
      const focus = () => { const idx = a.deck.indexOf(s.id); if (idx >= 0 && idx !== a.cur) a.setSlide(idx, { scroll: false }); a.focusArea = 'outline'; };
      title.addEventListener('focus', focus);
      body.addEventListener('focus', focus);
      title.addEventListener('input', commit);
      body.addEventListener('input', () => { body.dataset.dirty = '1'; grow(); commit(); });
      title.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          if (e.ctrlKey) { body.focus(); return; }
          // Entrar en el título crea una diapositiva nueva detrás
          commit.flush ? commit.flush() : null;
          const idx = a.deck.indexOf(s.id);
          a.setSlide(idx);
          a.run('newSlide');
          setTimeout(() => { const nb = E().thumbs.querySelector('.ol-slide[data-id="' + CSS.escape(a.deck.slide(a.cur).id) + '"] .ol-title'); if (nb) nb.focus(); }, 30);
        } else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); body.focus(); }
      });
      body.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Tab') {
          e.preventDefault();
          const v = body.value, st = body.selectionStart, ls = v.lastIndexOf('\n', st - 1) + 1;
          if (e.shiftKey) { if (v[ls] === '\t') { body.value = v.slice(0, ls) + v.slice(ls + 1); body.selectionStart = body.selectionEnd = Math.max(ls, st - 1); } }
          else { body.value = v.slice(0, ls) + '\t' + v.slice(ls); body.selectionStart = body.selectionEnd = st + 1; }
          body.dataset.dirty = '1';
          commit();
        }
      });
      setTimeout(grow, 0);
      return blk;
    },
  });
})();

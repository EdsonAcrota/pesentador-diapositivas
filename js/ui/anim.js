/* Animaciones de los elementos (entrada, énfasis, salida y trayectorias) y transiciones entre diapositivas,
   con la API de animaciones web (WAAPI). Las animaciones usan las propiedades translate, scale y rotate,
   que se suman al giro propio del elemento (que está en transform), y opacity, clip-path y filter. */
(function () {
  'use strict';
  // el módulo es una función con nombre para poder copiarlo tal cual en la página web exportada (export.js)
  function animModule(window) {
    'use strict';
    const PR = window.PR;

    const DIRS = { b: 'Desde abajo', t: 'Desde arriba', l: 'Desde la izquierda', r: 'Desde la derecha', bl: 'Desde abajo a la izquierda', br: 'Desde abajo a la derecha', tl: 'Desde arriba a la izquierda', tr: 'Desde arriba a la derecha' };
    const DIRS_OUT = { b: 'Hacia abajo', t: 'Hacia arriba', l: 'Hacia la izquierda', r: 'Hacia la derecha', bl: 'Hacia abajo a la izquierda', br: 'Hacia abajo a la derecha', tl: 'Hacia arriba a la izquierda', tr: 'Hacia arriba a la derecha' };
    const D4 = ['b', 't', 'l', 'r'], D8 = ['b', 'bl', 'l', 'tl', 't', 'tr', 'r', 'br'];

    // catálogo: id, nombre, direcciones posibles y duración predeterminada
    const ENTR = [
      { id: 'appear', n: 'Aparecer', dur: 0 }, { id: 'fade', n: 'Desvanecer', dur: 0.5 }, { id: 'flyIn', n: 'Desplazar hacia dentro', dirs: D8, dur: 0.5 },
      { id: 'floatIn', n: 'Flotar hacia dentro', dirs: ['b', 't'], dur: 1 }, { id: 'split', n: 'Dividir', dirs: ['v', 'h'], dur: 0.5 }, { id: 'wipe', n: 'Barrido', dirs: D4, dur: 0.5 },
      { id: 'shape', n: 'Forma', dur: 1 }, { id: 'wheel', n: 'Rueda', dur: 1 }, { id: 'randomBars', n: 'Barras aleatorias', dur: 0.5 }, { id: 'growTurn', n: 'Aumentar y girar', dur: 0.5 },
      { id: 'zoom', n: 'Zoom', dur: 0.5 }, { id: 'swivel', n: 'Girar', dur: 1 }, { id: 'bounce', n: 'Rebote', dur: 1 }, { id: 'rise', n: 'Ascender', dur: 1 }, { id: 'expand', n: 'Expandir', dur: 0.5 },
    ];
    const EMPH = [
      { id: 'pulse', n: 'Impulso', dur: 0.5 }, { id: 'colorPulse', n: 'Pulso de color', dur: 0.5 }, { id: 'teeter', n: 'Balancín', dur: 1 }, { id: 'spin', n: 'Girar', dur: 2 },
      { id: 'growShrink', n: 'Aumentar o reducir', dur: 2 }, { id: 'desaturate', n: 'Desaturar', dur: 2 }, { id: 'darken', n: 'Oscurecer', dur: 2 }, { id: 'lighten', n: 'Aclarar', dur: 2 },
      { id: 'transparency', n: 'Transparencia', dur: 2 }, { id: 'blink', n: 'Parpadeo', dur: 0.5 }, { id: 'shake', n: 'Sacudida', dur: 0.6 }, { id: 'wave', n: 'Onda', dur: 1 },
    ];
    const EXIT = [
      { id: 'disappear', n: 'Desaparecer', dur: 0 }, { id: 'fade', n: 'Desvanecer', dur: 0.5 }, { id: 'flyOut', n: 'Desplazar hacia fuera', dirs: D8, dur: 0.5 },
      { id: 'floatOut', n: 'Flotar hacia fuera', dirs: ['t', 'b'], dur: 1 }, { id: 'split', n: 'Dividir', dirs: ['v', 'h'], dur: 0.5 }, { id: 'wipe', n: 'Barrido', dirs: D4, dur: 0.5 },
      { id: 'shape', n: 'Forma', dur: 1 }, { id: 'wheel', n: 'Rueda', dur: 1 }, { id: 'randomBars', n: 'Barras aleatorias', dur: 0.5 }, { id: 'shrinkTurn', n: 'Reducir y girar', dur: 0.5 },
      { id: 'zoom', n: 'Zoom', dur: 0.5 }, { id: 'swivel', n: 'Girar', dur: 1 }, { id: 'bounce', n: 'Rebote', dur: 1 }, { id: 'sink', n: 'Hundir', dur: 1 }, { id: 'collapse', n: 'Contraer', dur: 0.5 },
    ];
    const PATHS = [
      { id: 'down', n: 'Líneas: hacia abajo', d: 'M0 0L0 140' }, { id: 'up', n: 'Líneas: hacia arriba', d: 'M0 0L0 -140' }, { id: 'left', n: 'Líneas: izquierda', d: 'M0 0L-180 0' }, { id: 'right', n: 'Líneas: derecha', d: 'M0 0L180 0' },
      { id: 'arcDown', n: 'Arcos: hacia abajo', d: 'M0 0Q90 -10 120 130' }, { id: 'arcUp', n: 'Arcos: hacia arriba', d: 'M0 0Q90 10 120 -130' }, { id: 'arcRight', n: 'Arcos: derecha', d: 'M0 0Q90 -90 180 0' },
      { id: 'turn', n: 'Giros', d: 'M0 0Q120 0 120 120' }, { id: 'circle', n: 'Formas: círculo', d: 'M0 0a70 70 0 1 0 0.01 0' }, { id: 'diamond', n: 'Formas: rombo', d: 'M0 0L70 70L0 140L-70 70Z' },
      { id: 'square', n: 'Formas: cuadrado', d: 'M0 0H120V120H0Z' }, { id: 'loop', n: 'Bucles', d: 'M0 0C80 -90 160 60 80 60S0 -10 0 0' }, { id: 'zigzag', n: 'Zigzag', d: 'M0 0L40 50L80 0L120 50L160 0' },
      { id: 'wavePath', n: 'Onda', d: 'M0 0C40 -60 80 60 120 0S200 -60 240 0' }, { id: 'custom', n: 'Trayectoria personalizada', d: null },
    ];
    const TRANS = [
      { id: 'none', n: 'Ninguna' }, { id: 'morph', n: 'Transformación', dur: 2 }, { id: 'fade', n: 'Desvanecer', dur: 0.7 }, { id: 'push', n: 'Empujar', dirs: D4, dur: 0.6 },
      { id: 'wipe', n: 'Barrido', dirs: D4, dur: 0.8 }, { id: 'split', n: 'Dividir', dirs: ['v', 'h'], dur: 0.8 }, { id: 'reveal', n: 'Revelar', dirs: ['l', 'r'], dur: 1 },
      { id: 'cover', n: 'Cubrir', dirs: D4, dur: 0.6 }, { id: 'uncover', n: 'Descubrir', dirs: D4, dur: 0.6 }, { id: 'shape', n: 'Forma', dur: 1 }, { id: 'zoom', n: 'Zoom', dur: 0.6 },
      { id: 'dissolve', n: 'Disolver', dur: 0.8 }, { id: 'clock', n: 'Reloj', dur: 1.2 }, { id: 'ripple', n: 'Onda', dur: 1.2 }, { id: 'flip', n: 'Voltear', dirs: ['l', 'r'], dur: 0.8 },
      { id: 'cube', n: 'Cubo', dirs: ['l', 'r'], dur: 1 }, { id: 'gallery', n: 'Galería', dirs: ['l', 'r'], dur: 1.2 }, { id: 'curtains', n: 'Cortinas', dur: 1.5 }, { id: 'fall', n: 'Caer', dur: 1.5 }, { id: 'vortex', n: 'Vórtice', dur: 1.5 },
    ];
    const KIND_NAMES = { in: 'Entrada', em: 'Énfasis', out: 'Salida', path: 'Trayectoria' };
    const list = (kind) => (kind === 'in' ? ENTR : kind === 'em' ? EMPH : kind === 'out' ? EXIT : kind === 'path' ? PATHS : TRANS);
    const def = (kind, fx) => list(kind).find((x) => x.id === fx) || null;
    const dirName = (d, out) => (d === 'v' ? 'Vertical' : d === 'h' ? 'Horizontal' : (out ? DIRS_OUT : DIRS)[d] || d);

    // ---------------------------------------------------------------- fotogramas
    const EASE = 'cubic-bezier(.25,.8,.35,1)';
    // desplazamiento para entrar desde fuera de la diapositiva
    function offscreen(dir, box, W, H) {
      let dx = 0, dy = 0;
      if (dir.includes('b')) dy = H - box.y + 4;
      if (dir.includes('t')) dy = -(box.y + box.h) - 4;
      if (dir.includes('l')) dx = -(box.x + box.w) - 4;
      if (dir.includes('r')) dx = W - box.x + 4;
      return [dx, dy];
    }
    const WIPE_FROM = { b: 'inset(100% 0 0 0)', t: 'inset(0 0 100% 0)', l: 'inset(0 100% 0 0)', r: 'inset(0 0 0 100%)' };
    const FULL = 'inset(0 0 0 0)';
    // fotogramas de una entrada (las salidas usan los mismos, al revés)
    function entrance(fx, dir, box, W, H) {
      switch (fx) {
        case 'appear': case 'disappear': return { k: [{ opacity: 1 }, { opacity: 1 }], instant: true };
        case 'fade': return { k: [{ opacity: 0 }, { opacity: 1 }] };
        case 'flyIn': case 'flyOut': { const [dx, dy] = offscreen(dir || 'b', box, W, H); return { k: [{ translate: dx + 'px ' + dy + 'px' }, { translate: '0px 0px' }], e: EASE }; }
        case 'floatIn': case 'floatOut': return { k: [{ opacity: 0, translate: '0px ' + (dir === 't' ? -40 : 40) + 'px' }, { opacity: 1, translate: '0px 0px' }], e: EASE };
        case 'split': return { k: [{ clipPath: dir === 'h' ? 'inset(50% 0 50% 0)' : 'inset(0 50% 0 50%)' }, { clipPath: FULL }] };
        case 'wipe': return { k: [{ clipPath: WIPE_FROM[dir || 'b'] || WIPE_FROM.b }, { clipPath: FULL }] };
        case 'shape': return { k: [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }] };
        case 'wheel': return { k: [{ opacity: 0, rotate: '-180deg', scale: '0.6' }, { opacity: 1, rotate: '0deg', scale: '1' }], e: EASE };
        case 'randomBars': return { k: [{ clipPath: 'inset(0 0 100% 0)', opacity: 0.2 }, { clipPath: FULL, opacity: 1 }], e: 'steps(7, end)' };
        case 'growTurn': case 'shrinkTurn': return { k: [{ opacity: 0, scale: '0.1', rotate: '-90deg' }, { opacity: 1, scale: '1', rotate: '0deg' }], e: EASE };
        case 'zoom': return { k: [{ opacity: 0, scale: '0.3' }, { opacity: 1, scale: '1' }], e: EASE };
        case 'swivel': return { k: [{ opacity: 0, rotate: 'y 90deg' }, { opacity: 1, rotate: 'y 0deg' }] };
        case 'bounce': return { k: [{ opacity: 0, translate: '0px -160px', offset: 0 }, { opacity: 1, translate: '0px 0px', offset: 0.55 }, { translate: '0px -36px', offset: 0.72 }, { translate: '0px 0px', offset: 0.86 }, { translate: '0px -10px', offset: 0.93 }, { translate: '0px 0px', offset: 1 }] };
        case 'rise': case 'sink': return { k: [{ opacity: 0, translate: '0px 60px' }, { opacity: 1, translate: '0px 0px' }], e: EASE };
        case 'expand': case 'collapse': return { k: [{ opacity: 0, scale: '0.1 1' }, { opacity: 1, scale: '1 1' }], e: EASE };
        default: return { k: [{ opacity: 0 }, { opacity: 1 }] };
      }
    }
    function emphasis(fx, a, theme) {
      const acc = PR.themes.color(a.c || 'acc2', theme) || '#ed7d31';
      switch (fx) {
        case 'pulse': return { k: [{ scale: '1' }, { scale: '1.08' }, { scale: '1' }] };
        case 'colorPulse': return { k: [{ filter: 'none' }, { filter: 'drop-shadow(0 0 10px ' + acc + ') drop-shadow(0 0 4px ' + acc + ')' }, { filter: 'none' }] };
        case 'teeter': return { k: [{ rotate: '0deg' }, { rotate: '4deg' }, { rotate: '-4deg' }, { rotate: '3deg' }, { rotate: '-2deg' }, { rotate: '0deg' }] };
        case 'spin': return { k: [{ rotate: '0deg' }, { rotate: (a.amt || 360) + 'deg' }], keep: (a.amt || 360) % 360 !== 0 };
        case 'growShrink': return { k: [{ scale: '1' }, { scale: String((a.amt || 150) / 100) }], keep: true };
        case 'desaturate': return { k: [{ filter: 'grayscale(0)' }, { filter: 'grayscale(1)' }], keep: true };
        case 'darken': return { k: [{ filter: 'brightness(1)' }, { filter: 'brightness(.55)' }], keep: true };
        case 'lighten': return { k: [{ filter: 'brightness(1)' }, { filter: 'brightness(1.5)' }], keep: true };
        case 'transparency': return { k: [{ opacity: 1 }, { opacity: (a.amt || 50) / 100 }], keep: true };
        case 'blink': return { k: [{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }] };
        case 'shake': return { k: [{ translate: '0px 0px' }, { translate: '-10px 0px' }, { translate: '10px 0px' }, { translate: '-8px 0px' }, { translate: '6px 0px' }, { translate: '0px 0px' }] };
        case 'wave': return { k: [{ translate: '0px 0px', rotate: '0deg' }, { translate: '0px -12px', rotate: '-3deg' }, { translate: '0px 0px', rotate: '0deg' }, { translate: '0px 8px', rotate: '2deg' }, { translate: '0px 0px', rotate: '0deg' }] };
        default: return { k: [{ scale: '1' }, { scale: '1.05' }, { scale: '1' }] };
      }
    }
    // puntos de una trayectoria (navegador: se muestrea el trazado SVG)
    function pathPoints(a) {
      let d = null;
      if (a.fx === 'custom' && a.pts && a.pts.length > 1) d = 'M' + a.pts.map((p) => p[0] + ' ' + p[1]).join('L');
      else { const p = PATHS.find((x) => x.id === a.fx); d = p && p.d; }
      if (!d) return [[0, 0], [0, 100]];
      const sc = a.amt ? a.amt / 100 : 1;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.appendChild(svg);
      const L = path.getTotalLength(), n = 48, out = [];
      for (let i = 0; i <= n; i++) { const p = path.getPointAtLength((L * i) / n); out.push([p.x * sc, p.y * sc]); }
      svg.remove();
      if (a.rev) { const last = out[out.length - 1]; return out.reverse().map((p) => [p[0] - last[0], p[1] - last[1]]); }
      return out;
    }
    function pathDOf(a) {
      if (a.fx === 'custom' && a.pts && a.pts.length > 1) return 'M' + a.pts.map((p) => p[0] + ' ' + p[1]).join('L');
      const p = PATHS.find((x) => x.id === a.fx);
      return (p && p.d) || 'M0 0L0 100';
    }

    // respaldo: si el navegador no hace avanzar una animación (ventana oculta o sin fotogramas), se da por
    // terminada a su hora; así la presentación nunca se queda esperando a un efecto que no se ve
    function guard(anim) {
      let end = Infinity;
      try { end = anim.effect.getComputedTiming().endTime; } catch (e) { /* */ }
      if (!isFinite(end)) return anim;
      const t = setTimeout(() => { try { if (anim.playState === 'running') anim.finish(); } catch (e) { /* */ } }, end + 400);
      anim.finished.then(() => clearTimeout(t), () => clearTimeout(t));
      return anim;
    }

    // ---------------------------------------------------------------- reproducir una animación sobre un nodo
    // a: {kind, fx, dir, dur, delay, rep, amt}; box: caja del elemento; W, H: tamaño de la diapositiva
    // devuelve {anim, done: Promise}; para las entradas el nodo se hace visible al empezar
    function play(node, a, box, W, H, theme, opts) {
      opts = opts || {};
      const dur = Math.max(0.001, (a.dur == null ? 0.5 : a.dur) * 1000) * (opts.speed || 1);
      const delay = Math.max(0, (opts.delay != null ? opts.delay : a.delay || 0) * 1000);
      let spec, direction = 'normal', fill = 'both';
      if (a.kind === 'in') spec = entrance(a.fx, a.dir, box, W, H);
      else if (a.kind === 'out') { spec = entrance(a.fx, a.dir, box, W, H); direction = 'reverse'; }
      else if (a.kind === 'em') { spec = emphasis(a.fx, a, theme); fill = spec.keep ? 'forwards' : 'none'; }
      else if (a.kind === 'path') {
        const pts = pathPoints(a);
        spec = { k: pts.map((p) => ({ translate: PR.round(p[0], 2) + 'px ' + PR.round(p[1], 2) + 'px' })), e: 'ease-in-out' };
        fill = 'forwards';
      }
      if (a.kind === 'in') { node.classList.remove('anim-hide'); node.style.visibility = ''; }
      const iterations = a.rep === 'loop' ? Infinity : Math.max(1, a.rep || 1);
      let anim = null;
      if (spec.instant || dur < 2) {
        anim = node.animate([{ opacity: node.style.opacity || 1 }, { opacity: node.style.opacity || 1 }], { duration: Math.max(1, delay), fill: 'none' });
      } else {
        const k = direction === 'reverse' ? spec.k.slice().reverse().map((f, i, arr) => Object.assign({}, f, f.offset != null ? { offset: 1 - f.offset } : {}, i === 0 && arr.length ? {} : {})) : spec.k;
        // en las salidas con fotogramas marcados se recalculan los desplazamientos
        if (direction === 'reverse') k.sort((x, y) => (x.offset == null || y.offset == null ? 0 : x.offset - y.offset));
        anim = node.animate(k, { duration: dur, delay, easing: spec.e || 'ease-out', fill, iterations, direction: a.auto ? 'alternate' : 'normal' });
      }
      guard(anim);
      const done = anim.finished.then(() => {
        if (a.kind === 'out') { node.classList.add('anim-hide'); }
        if (a.kind === 'in' && fill !== 'forwards') { try { anim.cancel(); } catch (e) { /* */ } }
        return true;
      }).catch(() => false);
      return { anim, done };
    }

    // ---------------------------------------------------------------- transiciones
    let clockReg = false;
    function regClock() {
      if (clockReg) return true;
      try { if (window.CSS && CSS.registerProperty) { CSS.registerProperty({ name: '--prclock', syntax: '<angle>', inherits: false, initialValue: '0deg' }); clockReg = true; } } catch (e) { clockReg = true; }
      return clockReg;
    }
    const SLIDE = { b: [0, 1], t: [0, -1], l: [-1, 0], r: [1, 0] };
    // oldL y newL: capas superpuestas (newL encima); W, H: tamaño en píxeles de la capa
    function transition(oldL, newL, tr, W, H) {
      const fx = tr && tr.fx ? tr.fx : 'none';
      const dur = Math.max(50, ((tr && tr.dur) || (def('trans', fx) || {}).dur || 0.7) * 1000);
      const dir = (tr && tr.dir) || ((def('trans', fx) || {}).dirs || ['b'])[0];
      const anims = [];
      const A = (node, k, o) => { if (node) anims.push(guard(node.animate(k, Object.assign({ duration: dur, easing: 'ease-in-out', fill: 'both' }, o || {})))); };
      const v = SLIDE[dir] || [0, 1];
      switch (fx) {
        case 'none': return Promise.resolve();
        case 'fade': A(newL, [{ opacity: 0 }, { opacity: 1 }]); break;
        case 'dissolve': A(newL, [{ opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0)' }]); break;
        case 'push': A(newL, [{ translate: v[0] * W + 'px ' + v[1] * H + 'px' }, { translate: '0px 0px' }]); A(oldL, [{ translate: '0px 0px' }, { translate: -v[0] * W + 'px ' + -v[1] * H + 'px' }]); break;
        case 'cover': A(newL, [{ translate: v[0] * W + 'px ' + v[1] * H + 'px' }, { translate: '0px 0px' }], { easing: EASE }); break;
        case 'uncover': newL.style.zIndex = 0; oldL.style.zIndex = 1; A(oldL, [{ translate: '0px 0px' }, { translate: -v[0] * W + 'px ' + -v[1] * H + 'px' }], { easing: EASE }); break;
        case 'wipe': A(newL, [{ clipPath: WIPE_FROM[dir] || WIPE_FROM.b }, { clipPath: FULL }]); break;
        case 'split': A(newL, [{ clipPath: dir === 'h' ? 'inset(50% 0 50% 0)' : 'inset(0 50% 0 50%)' }, { clipPath: FULL }]); break;
        case 'reveal': newL.style.zIndex = 0; oldL.style.zIndex = 1; A(oldL, [{ translate: '0px 0px', opacity: 1 }, { translate: (dir === 'r' ? 1 : -1) * W * 0.35 + 'px 0px', opacity: 0 }]); A(newL, [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }]); break;
        case 'shape': A(newL, [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }]); break;
        case 'ripple': A(newL, [{ clipPath: 'circle(0% at 50% 50%)', opacity: 0.4, scale: '1.04' }, { clipPath: 'circle(75% at 50% 50%)', opacity: 1, scale: '1' }]); break;
        case 'zoom': A(newL, [{ scale: '0.25', opacity: 0 }, { scale: '1', opacity: 1 }], { easing: EASE }); A(oldL, [{ scale: '1', opacity: 1 }, { scale: '1.4', opacity: 0 }]); break;
        case 'clock':
          if (regClock()) { newL.style.maskImage = newL.style.webkitMaskImage = 'conic-gradient(#000 var(--prclock), transparent 0)'; A(newL, [{ '--prclock': '0deg' }, { '--prclock': '360deg' }], { easing: 'linear' }); }
          else A(newL, [{ opacity: 0 }, { opacity: 1 }]);
          break;
        case 'flip': {
          const s = dir === 'l' ? -1 : 1;
          A(oldL, [{ rotate: 'y 0deg', opacity: 1 }, { rotate: 'y ' + 90 * s + 'deg', opacity: 1, offset: 0.5 }, { rotate: 'y ' + 90 * s + 'deg', opacity: 0 }]);
          A(newL, [{ rotate: 'y ' + -90 * s + 'deg', opacity: 0 }, { rotate: 'y ' + -90 * s + 'deg', opacity: 0, offset: 0.5 }, { rotate: 'y ' + -90 * s + 'deg', opacity: 1, offset: 0.501 }, { rotate: 'y 0deg', opacity: 1 }]);
          break;
        }
        case 'cube': {
          const s = dir === 'l' ? -1 : 1;
          oldL.style.transformOrigin = s > 0 ? '0% 50%' : '100% 50%';
          newL.style.transformOrigin = s > 0 ? '100% 50%' : '0% 50%';
          A(oldL, [{ translate: '0px 0px', rotate: 'y 0deg' }, { translate: -s * W + 'px 0px', rotate: 'y ' + -90 * s + 'deg' }]);
          A(newL, [{ translate: s * W + 'px 0px', rotate: 'y ' + 90 * s + 'deg' }, { translate: '0px 0px', rotate: 'y 0deg' }]);
          break;
        }
        case 'gallery': {
          const s = dir === 'l' ? -1 : 1;
          A(oldL, [{ translate: '0px 0px', scale: '1', rotate: 'y 0deg' }, { translate: -s * W * 1.05 + 'px 0px', scale: '0.75', rotate: 'y ' + 25 * s + 'deg' }], { easing: EASE });
          A(newL, [{ translate: s * W * 1.05 + 'px 0px', scale: '0.75', rotate: 'y ' + 25 * s + 'deg' }, { translate: '0px 0px', scale: '1', rotate: 'y 0deg' }], { easing: EASE });
          break;
        }
        case 'curtains': newL.style.zIndex = 0; oldL.style.zIndex = 1; A(oldL, [{ clipPath: FULL, filter: 'brightness(1)' }, { clipPath: 'inset(0 50% 0 50%)', filter: 'brightness(.6)' }], { easing: 'ease-in' }); break;
        case 'fall': newL.style.zIndex = 0; oldL.style.zIndex = 1; oldL.style.transformOrigin = '50% 100%'; A(oldL, [{ rotate: 'x 0deg', opacity: 1 }, { rotate: 'x 80deg', opacity: 0 }], { easing: 'cubic-bezier(.55,0,1,.45)' }); break;
        case 'vortex': newL.style.zIndex = 0; oldL.style.zIndex = 1; A(oldL, [{ rotate: '0deg', scale: '1', opacity: 1 }, { rotate: '540deg', scale: '0', opacity: 0 }], { easing: 'ease-in' }); A(newL, [{ opacity: 0 }, { opacity: 1 }]); break;
        default: A(newL, [{ opacity: 0 }, { opacity: 1 }]);
      }
      return Promise.all(anims.map((a) => a.finished.catch(() => null))).then(() => {
        for (const a of anims) { try { a.cancel(); } catch (e) { /* */ } }
        newL.style.maskImage = newL.style.webkitMaskImage = '';
        newL.style.zIndex = oldL.style.zIndex = '';
      });
    }

    // Transformación: los elementos con el mismo nombre en las dos diapositivas se mueven de un sitio a otro
    function morph(oldL, newL, oldSlide, newSlide, dur) {
      dur = Math.max(100, (dur || 2) * 1000);
      const anims = [];
      const byName = new Map();
      for (const e of oldSlide.els) if (e.name) byName.set(e.type + '|' + e.name, e);
      const matched = new Set();
      const easing = 'cubic-bezier(.45,0,.25,1)';
      for (const e of newSlide.els) {
        const o = byName.get(e.type + '|' + e.name);
        const nNode = newL.querySelector('.el[data-id="' + CSS.escape(e.id) + '"]');
        if (!nNode) continue;
        if (!o) { anims.push(nNode.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: dur, easing, fill: 'both' })); continue; }
        matched.add(o.id);
        const oNode = oldL.querySelector('.el[data-id="' + CSS.escape(o.id) + '"]');
        const dx = o.x + o.w / 2 - (e.x + e.w / 2), dy = o.y + o.h / 2 - (e.y + e.h / 2);
        const sx = e.w ? o.w / e.w : 1, sy = e.h ? o.h / e.h : 1, dr = (o.rot || 0) - (e.rot || 0);
        anims.push(nNode.animate([{ translate: dx + 'px ' + dy + 'px', scale: sx + ' ' + sy, rotate: dr + 'deg', opacity: oNode ? 0 : 1 }, { translate: '0px 0px', scale: '1 1', rotate: '0deg', opacity: 1 }], { duration: dur, easing, fill: 'both' }));
        if (oNode) {
          const isx = o.w ? e.w / o.w : 1, isy = o.h ? e.h / o.h : 1;
          anims.push(oNode.animate([{ translate: '0px 0px', scale: '1 1', rotate: '0deg', opacity: 1 }, { translate: -dx + 'px ' + -dy + 'px', scale: isx + ' ' + isy, rotate: -dr + 'deg', opacity: 0 }], { duration: dur, easing, fill: 'both' }));
        }
      }
      // lo que solo está en la diapositiva anterior se desvanece; el fondo nuevo aparece
      for (const node of oldL.querySelectorAll('.sl > .el')) if (!matched.has(node.dataset.id)) anims.push(node.animate([{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: dur, fill: 'both' }));
      const bg = newL.querySelector('.sl > .bgl');
      const deco = newL.querySelectorAll('.sl > .deco, .sl > .ftr');
      if (bg) anims.push(bg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * 0.6, fill: 'both' }));
      for (const d of deco) anims.push(d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * 0.6, fill: 'both' }));
      anims.forEach(guard);
      return Promise.all(anims.map((a) => a.finished.catch(() => null))).then(() => { for (const a of anims) { try { a.cancel(); } catch (e) { /* */ } } });
    }

    // ---------------------------------------------------------------- secuencia de una diapositiva
    // Pasos: el primero lo que empieza solo (con/después al principio); cada «al hacer clic» abre un paso nuevo.
    // Las animaciones con desencadenador (trig) van aparte. Con «por párrafo», cada párrafo es un paso.
    function steps(slide) {
      const main = (slide.anims || []).filter((a) => !a.trig);
      const out = [];
      let cur = null;
      const push = (a, para) => {
        const item = Object.assign({}, a, para != null ? { para } : {});
        if (a.start === 'click' || !cur) { cur = { items: [] }; out.push(cur); if (a.start !== 'click') cur.auto = true; }
        cur.items.push(item);
      };
      for (const a of main) {
        if (a.byPara && a.paras > 1) {
          for (let k = 0; k < a.paras; k++) push(k === 0 ? a : Object.assign({}, a, { start: a.start === 'click' ? 'click' : 'after', delay: 0 }), k);
        } else push(a, null);
      }
      // la primera parte sin clic empieza sola
      if (out.length && main.length && main[0].start !== 'click') out[0].auto = true;
      // tiempos dentro de cada paso
      for (const st of out) {
        let t = 0, lastStart = 0, end = 0;
        st.items.forEach((a, i) => {
          const d = Math.max(0, a.dur == null ? 0.5 : a.dur) * (a.rep && a.rep !== 'loop' ? a.rep : 1);
          let s;
          if (i === 0 || a.start === 'click') s = 0;
          else if (a.start === 'with') s = lastStart;
          else s = end;
          s += a.delay || 0;
          a.t0 = s;
          lastStart = s - (a.delay || 0);
          end = Math.max(end, s + d);
          t = end;
        });
        st.dur = t;
      }
      return out;
    }
    // elementos que empiezan ocultos (los que tienen una entrada; también sus párrafos)
    function initiallyHidden(slide) {
      const els = new Set(), paras = new Map();
      const seen = new Set();
      for (const a of slide.anims || []) {
        if (seen.has(a.el + (a.byPara ? 'p' : ''))) continue;
        seen.add(a.el + (a.byPara ? 'p' : ''));
        // la primera animación del elemento decide: si es de entrada, empieza oculto
        const first = (slide.anims || []).find((x) => x.el === a.el);
        if (first !== a || a.kind !== 'in') continue;
        if (a.byPara) paras.set(a.el, true); else els.add(a.el);
      }
      return { els, paras };
    }

    PR.anim = {
      ENTR, EMPH, EXIT, PATHS, TRANS, KIND_NAMES, DIRS, DIRS_OUT, list, def, dirName, play, transition, morph, steps, initiallyHidden, pathDOf, entrance, guard,
      name(a) {
        if (!a) return '';
        const d = def(a.kind, a.fx);
        return (d ? d.n : a.fx) + (a.dir && d && d.dirs ? ' (' + dirName(a.dir, a.kind === 'out').toLowerCase() + ')' : '');
      },
      defaultDur(kind, fx) { const d = def(kind, fx); return d && d.dur != null ? d.dur : kind === 'em' ? 1 : kind === 'path' ? 2 : 0.5; },
      transName(tr) { const d = def('trans', tr && tr.fx); return d ? d.n : 'Ninguna'; },
    };
  }
  animModule(window);
  window.PR.anim.source = animModule.toString();
})();

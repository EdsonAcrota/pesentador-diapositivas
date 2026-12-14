/* Texto enriquecido de las diapositivas.
   Un cuerpo de texto es una lista de párrafos {runs, al, lvl, bu, lh, sb, sa, mar, hang};
   cada tramo (run) es {t: texto, b, i, u, s, sz, f, c, hl, bl, cap, sp, link, ol, gf, fx}.
   Los saltos de línea dentro de un párrafo son «\n». Las posiciones son {p: párrafo, o: carácter}.
   La parte final (lectura del DOM editable y de la selección) solo se usa en el navegador. */
(function (root) {
  'use strict';
  const PR = root.PR;
  // fld: campo que se calcula al mostrarlo ('num' = número de diapositiva, 'date' = fecha)
  const RUN_KEYS = ['b', 'i', 'u', 's', 'sz', 'f', 'c', 'hl', 'bl', 'cap', 'sp', 'link', 'ol', 'gf', 'fx', 'fld'];
  const PARA_KEYS = ['al', 'lvl', 'bu', 'lh', 'sb', 'sa', 'mar', 'hang'];
  const ZW = '​';

  const T = (PR.text = {
    RUN_KEYS, PARA_KEYS, ZW,
    // párrafos a partir de texto: cada «\n» empieza un párrafo nuevo
    mk(text, rp, pp) {
      return String(text == null ? '' : text).split('\n').map((line) => Object.assign({}, pp || {}, { runs: [Object.assign({}, rp || {}, { t: line })] }));
    },
    // un párrafo vacío con las propiedades dadas
    empty(rp, pp) { return [Object.assign({}, pp || {}, { runs: [Object.assign({}, rp || {}, { t: '' })] })]; },
    paraText: (p) => (p && p.runs ? p.runs.map((r) => r.t).join('') : ''),
    len: (p) => (p && p.runs ? p.runs.reduce((n, r) => n + r.t.length, 0) : 0),
    plain(paras, sep) { return (paras || []).map(T.paraText).join(sep == null ? '\n' : sep); },
    isEmpty(paras) { return !paras || !paras.some((p) => T.paraText(p).trim()); },
    rp(run) { const o = {}; for (const k of RUN_KEYS) if (run[k] != null && run[k] !== false) o[k] = run[k]; return o; },
    pp(p) { const o = {}; for (const k of PARA_KEYS) if (p[k] != null) o[k] = p[k]; return o; },
    same(a, b) {
      for (const k of RUN_KEYS) {
        const x = a[k] == null || a[k] === false ? null : a[k], y = b[k] == null || b[k] === false ? null : b[k];
        if (x === y) continue;
        if (x == null || y == null || typeof x !== 'object' || JSON.stringify(x) !== JSON.stringify(y)) return false;
      }
      return true;
    },
    // une tramos iguales y quita los vacíos (siempre queda al menos uno, con el formato del último)
    norm(p) {
      const out = [];
      for (const r of p.runs || []) {
        const t = String(r.t == null ? '' : r.t).split(ZW).join('');
        const run = Object.assign(T.rp(r), { t });
        const prev = out[out.length - 1];
        if (prev && T.same(prev, run)) prev.t += t;
        else out.push(run);
      }
      const nonEmpty = out.filter((r) => r.t.length);
      p.runs = nonEmpty.length ? nonEmpty : [out.length ? Object.assign(out[out.length - 1], { t: '' }) : { t: '' }];
      for (const k of Object.keys(p)) if (k !== 'runs' && (p[k] == null || !PARA_KEYS.includes(k))) delete p[k];
      return p;
    },
    normAll(paras) { (paras || []).forEach(T.norm); if (!paras || !paras.length) return T.empty(); return paras; },
    clone: (paras) => JSON.parse(JSON.stringify(paras || [])),
    ordered(a, b) { return a.p < b.p || (a.p === b.p && a.o <= b.o) ? [a, b] : [b, a]; },
    end(paras) { const i = paras.length - 1; return { p: i, o: T.len(paras[i]) }; },
    // parte los tramos de un párrafo en la posición o (devuelve el índice del primer tramo tras el corte)
    split(p, o) {
      let acc = 0;
      for (let i = 0; i < p.runs.length; i++) {
        const r = p.runs[i], n = r.t.length;
        if (o === acc) return i;
        if (o < acc + n) {
          const a = Object.assign({}, r, { t: r.t.slice(0, o - acc) }), b = Object.assign({}, r, { t: r.t.slice(o - acc) });
          p.runs.splice(i, 1, a, b);
          return i + 1;
        }
        acc += n;
      }
      return p.runs.length;
    },
    // aplica propiedades de tramo a un intervalo (valor null = quitar la propiedad)
    applyRun(paras, a, b, patch) {
      [a, b] = T.ordered(a, b);
      for (let pi = a.p; pi <= b.p; pi++) {
        const p = paras[pi];
        if (!p) continue;
        const s = pi === a.p ? a.o : 0, e = pi === b.p ? b.o : T.len(p);
        if (e <= s && !(T.len(p) === 0)) continue;
        if (T.len(p) === 0) { for (const r of p.runs) T.patch(r, patch); continue; }
        const i0 = T.split(p, s), i1 = T.split(p, e);
        for (let i = i0; i < i1; i++) T.patch(p.runs[i], patch);
        T.norm(p);
      }
      return paras;
    },
    patch(r, patch) { for (const k in patch) { if (patch[k] == null || patch[k] === false) delete r[k]; else r[k] = patch[k]; } return r; },
    applyPara(paras, pa, pb, patch) {
      for (let i = Math.min(pa, pb); i <= Math.max(pa, pb); i++) {
        const p = paras[i];
        if (!p) continue;
        for (const k in patch) { if (patch[k] == null) delete p[k]; else p[k] = typeof patch[k] === 'function' ? patch[k](p[k], p) : patch[k]; }
        for (const k of Object.keys(p)) if (p[k] == null) delete p[k];
      }
      return paras;
    },
    // propiedades comunes de los tramos de un intervalo: {props, mixed: Set}
    common(paras, a, b) {
      [a, b] = T.ordered(a, b);
      const props = {}, mixed = new Set();
      let first = true;
      const take = (r) => {
        for (const k of RUN_KEYS) {
          const v = r[k] == null || r[k] === false ? null : r[k];
          if (first) props[k] = v;
          else if (!mixed.has(k) && JSON.stringify(props[k]) !== JSON.stringify(v)) { mixed.add(k); props[k] = null; }
        }
        first = false;
      };
      const collapsed = a.p === b.p && a.o === b.o;
      if (collapsed) { take(T.runAt(paras, a)); return { props, mixed }; }
      for (let pi = a.p; pi <= b.p; pi++) {
        const p = paras[pi];
        if (!p) continue;
        const s = pi === a.p ? a.o : 0, e = pi === b.p ? b.o : T.len(p);
        let acc = 0;
        for (const r of p.runs) {
          const n = r.t.length;
          if ((acc + n > s && acc < e) || (!n && acc >= s && acc <= e && T.len(p) === 0)) take(r);
          acc += n;
        }
      }
      if (first) take(T.runAt(paras, a));
      return { props, mixed };
    },
    // formato del tramo en una posición (el carácter anterior, como al escribir)
    runAt(paras, pos) {
      const p = paras[Math.min(pos.p, paras.length - 1)];
      if (!p || !p.runs.length) return {};
      let acc = 0;
      for (const r of p.runs) { if (pos.o <= acc + r.t.length && (pos.o > acc || acc === 0)) return r; acc += r.t.length; }
      return p.runs[p.runs.length - 1];
    },
    paraCommon(paras, pa, pb) {
      const out = {}, mixed = new Set();
      for (let i = Math.min(pa, pb); i <= Math.max(pa, pb); i++) {
        const p = paras[i];
        if (!p) continue;
        for (const k of PARA_KEYS) {
          const v = p[k] == null ? null : p[k];
          if (i === Math.min(pa, pb)) out[k] = v;
          else if (!mixed.has(k) && JSON.stringify(out[k]) !== JSON.stringify(v)) { mixed.add(k); out[k] = null; }
        }
      }
      return { props: out, mixed };
    },
    // límites de la palabra en una posición (para aplicar formato con el cursor dentro de una palabra)
    wordAt(paras, pos) {
      const t = T.paraText(paras[pos.p] || { runs: [] });
      const isW = (ch) => /[\p{L}\p{N}_'’-]/u.test(ch || '');
      if (!isW(t[pos.o - 1]) || !isW(t[pos.o])) return null;
      let s = pos.o, e = pos.o;
      while (s > 0 && isW(t[s - 1])) s--;
      while (e < t.length && isW(t[e])) e++;
      return { a: { p: pos.p, o: s }, b: { p: pos.p, o: e } };
    },
    // sustituye el texto de un intervalo conservando el formato del primer tramo afectado
    replace(paras, a, b, text) {
      [a, b] = T.ordered(a, b);
      const pa = paras[a.p], pb = paras[b.p];
      const fmt = Object.assign({}, T.rp(T.runAt(paras, { p: a.p, o: a.o + (T.len(pa) > a.o ? 1 : 0) })));
      const i0 = T.split(pa, a.o);
      const before = pa.runs.slice(0, i0);
      const i1 = T.split(pb, b.o);
      const after = pb.runs.slice(i1);
      const lines = [String(text)];
      const first = Object.assign({}, pa, { runs: before.concat([Object.assign({}, fmt, { t: lines[0] })]) });
      const out = [first];
      for (let k = 1; k < lines.length; k++) out.push(Object.assign(T.pp(pa), { runs: [Object.assign({}, fmt, { t: lines[k] })] }));
      const last = out[out.length - 1];
      last.runs = last.runs.concat(after);
      paras.splice(a.p, b.p - a.p + 1, ...out);
      out.forEach(T.norm);
      const endP = a.p + out.length - 1;
      return { p: endP, o: T.len(paras[endP]) - after.reduce((n, r) => n + r.t.length, 0) };
    },
    // búsqueda: [{p, o, len}]
    find(paras, q, opts) {
      opts = opts || {};
      if (!q) return [];
      const out = [];
      const norm = (s) => { let x = opts.case ? s : s.toLowerCase(); if (!opts.accents) x = PR.fold(x); return x; };
      const nq = norm(q);
      (paras || []).forEach((p, pi) => {
        const t = norm(T.paraText(p));
        let i = 0;
        while ((i = t.indexOf(nq, i)) >= 0) {
          const okL = !opts.word || !/[\p{L}\p{N}_]/u.test(t[i - 1] || ''), okR = !opts.word || !/[\p{L}\p{N}_]/u.test(t[i + nq.length] || '');
          if (okL && okR) out.push({ p: pi, o: i, len: q.length });
          i += Math.max(1, nq.length);
        }
      });
      return out;
    },
    replaceAll(paras, q, rep, opts) {
      const hits = T.find(paras, q, opts);
      for (let k = hits.length - 1; k >= 0; k--) { const h = hits[k]; T.replace(paras, { p: h.p, o: h.o }, { p: h.p, o: h.o + h.len }, rep); }
      return hits.length;
    },
    // mayúsculas y minúsculas en un intervalo
    changeCase(paras, a, b, mode) {
      [a, b] = T.ordered(a, b);
      let prevEnd = true;
      for (let pi = a.p; pi <= b.p; pi++) {
        const p = paras[pi];
        const s = pi === a.p ? a.o : 0, e = pi === b.p ? b.o : T.len(p);
        let acc = 0;
        for (const r of p.runs) {
          const n = r.t.length, rs = Math.max(s, acc) - acc, re = Math.min(e, acc + n) - acc;
          if (re > rs) {
            const seg = r.t.slice(rs, re);
            let out = seg;
            if (mode === 'upper') out = seg.toLocaleUpperCase('es');
            else if (mode === 'lower') out = seg.toLocaleLowerCase('es');
            else if (mode === 'title') out = seg.toLocaleLowerCase('es').replace(/(^|[\s(«"¿¡-])(\p{L})/gu, (m, x, y) => x + y.toLocaleUpperCase('es'));
            else if (mode === 'toggle') out = Array.from(seg).map((ch) => (ch === ch.toLocaleUpperCase('es') ? ch.toLocaleLowerCase('es') : ch.toLocaleUpperCase('es'))).join('');
            else if (mode === 'sentence') {
              out = '';
              for (const ch of seg.toLocaleLowerCase('es')) { if (prevEnd && /\p{L}/u.test(ch)) { out += ch.toLocaleUpperCase('es'); prevEnd = false; } else { out += ch; if (/[.!?¡¿\n]/.test(ch)) prevEnd = true; } }
            }
            r.t = r.t.slice(0, rs) + out + r.t.slice(re);
          }
          acc += n;
        }
        prevEnd = true;
      }
      return paras;
    },
    // líneas con sangría (tabuladores) <-> párrafos con nivel
    toLines(paras) { return (paras || []).map((p) => '\t'.repeat(p.lvl || 0) + T.paraText(p).replace(/\n/g, ' ')); },
    fromLines(lines, rp) {
      const out = [];
      for (const raw of lines) {
        const m = /^(\t*| *)(?:[-*•–]\s+|\d+[.)]\s+)?(.*)$/.exec(raw);
        const lead = m[1] || '';
        const lvl = lead.includes('\t') ? lead.length : Math.floor(lead.length / 2);
        const p = { runs: [Object.assign({}, rp || {}, { t: m[2] })] };
        if (lvl) p.lvl = Math.min(8, lvl);
        out.push(p);
      }
      return out.length ? out : T.empty(rp);
    },
    // Markdown sencillo de una línea (**negrita**, *cursiva*) a tramos
    inlineMd(text, base) {
      const runs = [];
      const re = /(\*\*|__)(.+?)\1|(\*|_)(?!\s)(.+?)\3/g;
      let last = 0, m;
      while ((m = re.exec(text))) {
        if (m.index > last) runs.push(Object.assign({}, base || {}, { t: text.slice(last, m.index) }));
        if (m[2] != null) runs.push(Object.assign({}, base || {}, { t: m[2], b: true }));
        else runs.push(Object.assign({}, base || {}, { t: m[4], i: true }));
        last = re.lastIndex;
      }
      if (last < text.length || !runs.length) runs.push(Object.assign({}, base || {}, { t: text.slice(last) }));
      return runs;
    },
  });

  // ---------------------------------------------------------------- DOM editable (solo navegador)
  const isBlock = (n) => n.nodeType === 1 && /^(P|DIV|LI|H[1-6]|BLOCKQUOTE)$/.test(n.tagName);
  const safeJSON = (s, d) => { if (!s) return d; try { return JSON.parse(s); } catch (e) { return d; } };
  // ¿es el <br> final que solo sirve para dar altura a un párrafo vacío o a la última línea?
  function placeholderBr(br, pEl) {
    let n = br;
    for (;;) {
      if (n.nextSibling) { n = n.nextSibling; if (hasContent(n)) return false; }
      else { n = n.parentNode; if (!n || n === pEl) return true; }
    }
  }
  const hasContent = (n) => (n.nodeType === 3 ? n.data.split(ZW).join('').length > 0 : n.nodeType === 1 && (n.tagName === 'BR' || Array.from(n.childNodes).some(hasContent)));

  // lee los párrafos del cuerpo de texto editable
  T.parseDOM = function (rootEl) {
    const paras = [];
    let stray = null;
    const blocks = [];
    for (const n of Array.from(rootEl.childNodes)) {
      if (isBlock(n)) { stray = null; blocks.push(n); }
      else if (n.nodeType === 1 || (n.nodeType === 3 && n.data.trim())) { if (!stray) { stray = { stray: true, nodes: [] }; blocks.push(stray); } stray.nodes.push(n); }
    }
    for (const b of blocks) {
      const pp = b.stray ? {} : safeJSON(b.getAttribute('data-p'), {});
      const endRp = b.stray ? {} : safeJSON(b.getAttribute('data-rp'), {});
      const runs = [];
      let last = null;
      const walk = (n, cur, pEl) => {
        if (n.nodeType === 3) {
          const t = n.data.split(ZW).join('').replace(/\r/g, '');
          if (t) { const props = cur || last || endRp; runs.push(Object.assign({}, props, { t })); last = props; }
          else if (cur && !last) last = cur;
          return;
        }
        if (n.nodeType !== 1) return;
        if (n.tagName === 'BR') { if (!placeholderBr(n, pEl)) runs.push(Object.assign({}, cur || last || endRp, { t: '\n' })); return; }
        if (n.classList && (n.classList.contains('bu') || n.getAttribute('contenteditable') === 'false')) return;
        let c = cur;
        const dr = n.getAttribute && n.getAttribute('data-r');
        if (dr != null) c = safeJSON(dr, {});
        else if (/^(B|STRONG)$/.test(n.tagName)) c = Object.assign({}, cur || last || endRp, { b: true });
        else if (/^(I|EM)$/.test(n.tagName)) c = Object.assign({}, cur || last || endRp, { i: true });
        else if (n.tagName === 'U') c = Object.assign({}, cur || last || endRp, { u: true });
        for (const k of Array.from(n.childNodes)) walk(k, c, pEl);
        if (dr != null && !n.textContent.split(ZW).join('') && !last) last = c;
      };
      if (b.stray) b.nodes.forEach((k) => walk(k, null, rootEl));
      else for (const k of Array.from(b.childNodes)) walk(k, null, b);
      const p = Object.assign({}, pp, { runs: runs.length ? runs : [Object.assign({}, last || endRp, { t: '' })] });
      paras.push(T.norm(p));
    }
    return paras.length ? paras : T.empty();
  };

  // párrafo (hijo directo de la raíz) que contiene un nodo
  function paraEl(rootEl, node) {
    while (node && node.parentNode !== rootEl) node = node.parentNode;
    return node;
  }
  function paraIndex(rootEl, pEl) {
    let i = 0;
    for (const n of rootEl.childNodes) { if (n === pEl) return i; if (isBlock(n)) i++; }
    return Math.max(0, i - 1);
  }
  // nodos de texto y <br> de un párrafo, en orden
  function units(pEl) {
    const out = [];
    const walk = (n) => {
      if (n.nodeType === 3) out.push(n);
      else if (n.nodeType === 1) {
        if (n.tagName === 'BR') { if (!placeholderBr(n, pEl)) out.push(n); }
        else if (!(n.classList && n.classList.contains('bu'))) for (const k of n.childNodes) walk(k);
      }
    };
    walk(pEl);
    return out;
  }
  const ulen = (u) => (u.nodeType === 3 ? u.data.split(ZW).join('').length : 1);
  // posición del DOM -> {p, o}
  T.posOf = function (rootEl, node, offset) {
    if (!rootEl.contains(node)) return null;
    if (node === rootEl) {
      const kids = Array.from(rootEl.childNodes).filter(isBlock);
      if (!kids.length) return { p: 0, o: 0 };
      if (offset >= rootEl.childNodes.length) { const pEl = kids[kids.length - 1]; return { p: kids.length - 1, o: units(pEl).reduce((n, u) => n + ulen(u), 0) }; }
      const target = rootEl.childNodes[offset];
      const idx = Math.max(0, kids.indexOf(target));
      return { p: idx, o: 0 };
    }
    const pEl = paraEl(rootEl, node);
    if (!pEl) return { p: 0, o: 0 };
    const p = paraIndex(rootEl, pEl);
    let o = 0;
    const list = units(pEl);
    if (node.nodeType === 3) {
      for (const u of list) {
        if (u === node) return { p, o: o + node.data.slice(0, offset).split(ZW).join('').length };
        if (node.compareDocumentPosition(u) & Node.DOCUMENT_POSITION_FOLLOWING) break;
        o += ulen(u);
      }
      return { p, o };
    }
    // punto entre hijos de un elemento: cuenta lo que queda antes de ese punto
    const ref = node.childNodes[offset] || null;
    for (const u of list) {
      const before = ref ? !!(ref.compareDocumentPosition(u) & Node.DOCUMENT_POSITION_PRECEDING) && !ref.contains(u)
        : node.contains(u) || !!(node.compareDocumentPosition(u) & Node.DOCUMENT_POSITION_PRECEDING);
      if (!before) break;
      o += ulen(u);
    }
    return { p, o };
  };
  // {p, o} -> posición del DOM
  T.domOf = function (rootEl, pos) {
    const kids = Array.from(rootEl.childNodes).filter(isBlock);
    if (!kids.length) return { node: rootEl, offset: 0 };
    const pEl = kids[Math.min(pos.p, kids.length - 1)];
    let acc = 0;
    for (const u of units(pEl)) {
      const n = ulen(u);
      if (u.nodeType === 3) {
        if (pos.o <= acc + n) {
          // salta los espacios de anchura cero al contar
          let k = 0, real = 0;
          while (k < u.data.length && real < pos.o - acc) { if (u.data[k] !== ZW) real++; k++; }
          return { node: u, offset: k };
        }
      } else if (pos.o <= acc) return { node: u.parentNode, offset: Array.prototype.indexOf.call(u.parentNode.childNodes, u) };
      acc += n;
    }
    // al final del párrafo (antes del <br> de relleno si lo hay)
    const lastBr = pEl.lastChild && pEl.lastChild.nodeType === 1 && pEl.lastChild.tagName === 'BR' ? pEl.lastChild : null;
    if (lastBr) return { node: pEl, offset: Array.prototype.indexOf.call(pEl.childNodes, lastBr) };
    const lastText = (() => { const us = units(pEl).filter((u) => u.nodeType === 3); return us[us.length - 1]; })();
    if (lastText) return { node: lastText, offset: lastText.data.length };
    return { node: pEl, offset: pEl.childNodes.length };
  };
  T.getSel = function (rootEl) {
    const s = rootEl.ownerDocument.getSelection();
    if (!s || !s.rangeCount || !rootEl.contains(s.anchorNode)) return null;
    const a = T.posOf(rootEl, s.anchorNode, s.anchorOffset), b = T.posOf(rootEl, s.focusNode, s.focusOffset);
    if (!a || !b) return null;
    return { a, b };
  };
  T.setSel = function (rootEl, sel) {
    if (!sel) return;
    const s = rootEl.ownerDocument.getSelection();
    const A = T.domOf(rootEl, sel.a), B = T.domOf(rootEl, sel.b || sel.a);
    try { s.setBaseAndExtent(A.node, A.offset, B.node, B.offset); } catch (e) { /* posición no válida */ }
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* PowerPoint: guardar en el archivo original cambiando solo lo que se editó.
   Volver a escribir el paquete entero (pptx-write.js) sustituiría la plantilla, los diseños y todo lo que
   esta aplicación no sabe representar. Aquí se parte del paquete que se abrió: las partes que no cambian se
   copian byte a byte y, en las diapositivas editadas, solo se sustituye el trozo de XML del objeto, párrafo o
   propiedad que cambió. Lo que no se puede guardar sin perder algo se devuelve en «losses» para que la
   aplicación avise antes de escribir. También se carga en Node para las pruebas. */
(function (root) {
  'use strict';
  const PR = root.PR;
  const X = PR.xml, T = PR.text, TH = PR.themes, P = PR.pptx;
  const { IN, OUT } = P;
  const { Rels, RT, CT, HDR, NSA, tag } = OUT;
  const { bare } = IN;
  const EMU = 12700;
  const kid = X.kid, attr = X.attr, esc = X.esc;
  const els = (n) => (n && n.c ? n.c.filter((x) => x.n) : []);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const GEO = new Set(['x', 'y', 'w', 'h', 'rot', 'flipH', 'flipV']);
  const META = new Set(['name', 'alt', 'hidden', 'link']);
  const BODY = ['va', 'ins', 'wrap', 'vert', 'cols', 'colGap', 'fit'];
  const PIECES = { geom: ['a:prstGeom', 'a:custGeom'], fill: ['a:noFill', 'a:solidFill', 'a:gradFill', 'a:blipFill', 'a:pattFill', 'a:grpFill'], line: ['a:ln'], fx: ['a:effectLst', 'a:effectDag', 'a:scene3d', 'a:sp3d'] };
  const PIECE_OF = { shape: 'geom', adj: 'geom', pts: 'geom', paths: 'geom', closed: 'geom', fill: 'fill', line: 'line', fx: 'fx' };
  const LOSS = {
    smart: 'El SmartArt que editaste pasará a ser un grupo de formas normales.',
    chart: 'El gráfico que editaste perderá su libro de Excel incrustado y parte de su formato.',
    math: 'Las ecuaciones y otros contenidos especiales del párrafo que editaste se perderán.',
    anim: 'Las animaciones de una diapositiva se volverán a escribir y las que esta aplicación no conoce se simplificarán.',
    object: 'Un objeto avanzado de PowerPoint se sustituirá por su versión simplificada.',
    design: 'Cambiaste el tema, el patrón o el tamaño: los diseños y la plantilla originales de PowerPoint, y los objetos que esta aplicación no conoce, se sustituirán por los de esta aplicación.',
    macros: 'El archivo tiene macros, que no se pueden guardar en este formato.',
    sign: 'El archivo tiene una firma digital que dejará de ser válida.',
    strict: 'El archivo usa la variante «Strict» de Office y habría que volver a escribirlo entero, sin su plantilla original.',
  };

  // texto entre from y to con algunos tramos sustituidos: edits = [{s, e, x}]
  function splice(text, from, to, edits) {
    let out = '', at = from;
    for (const k of edits.slice().sort((a, b) => a.s - b.s || a.e - b.e)) { out += text.slice(at, k.s) + k.x; at = Math.max(at, k.e); }
    return out + text.slice(at, to);
  }
  const raw = (text, n) => text.slice(n.s, n.e);
  // cambia atributos en una etiqueta de apertura (null = quitar)
  function setAttrs(open, o) {
    for (const k in o) {
      open = open.replace(new RegExp('\\s' + k + '\\s*=\\s*("[^"]*"|\'[^\']*\')'), '');
      if (o[k] != null) open = open.replace(/\s*\/?>$/, (end) => ' ' + k + '="' + esc(o[k]) + '"' + end.trim());
    }
    return open;
  }
  // sustituye el contenido de un nodo conservando sus atributos
  function withInner(text, n, inner) {
    const open = text.slice(n.s, n.h), name = /^<([^\s/>]+)/.exec(open)[1];
    return open.replace(/\s*\/?>$/, '>') + inner + '</' + name + '>';
  }
  const inner = (text, n) => text.slice(n.h, n.z);
  const relsPath = (p) => { const i = p.lastIndexOf('/'); return p.slice(0, i + 1) + '_rels/' + p.slice(i + 1) + '.rels'; };

  // relaciones de una parte que ya existía: se conservan los identificadores
  class OldRels extends Rels {
    constructor(part, text) {
      super(part);
      for (const r of X.findAll(X.parse(text || ''), 'pr:Relationship')) {
        const o = { id: attr(r, 'Id'), type: attr(r, 'Type'), t: attr(r, 'Target') || '', external: attr(r, 'TargetMode') === 'External' };
        this.list.push(o);
        this.map.set(o.type + '|' + o.t + '|' + (o.external ? 1 : 0), o.id);
      }
      this.n = this.list.reduce((m, r) => Math.max(m, +(/(\d+)$/.exec(r.id) || [0, 0])[1] || 0), 0);
    }
    add(type, target, external) {
      const before = this.list.length, id = super.add(type, target, external);
      if (this.list.length === before) return id;
      const r = this.list[before];
      r.id = 'rId' + ++this.n;
      this.map.set(r.type + '|' + r.t + '|' + (external ? 1 : 0), r.id);
      return r.id;
    }
    get(id) { return this.list.find((r) => r.id === id) || null; }
    path(r) { let t = r.t; try { t = decodeURIComponent(t); } catch (e) { /* tal cual */ } return IN.resolve(this.part.split('/').slice(0, -1).join('/'), t); }
    drop(fn) { this.list = this.list.filter((r) => { const out = fn(r); if (out) this.map.delete(r.type + '|' + r.t + '|' + (r.external ? 1 : 0)); return !out; }); }
    file() { return relsPath(this.part); }
  }
  const kindOf = (r) => r.type.split('/').pop();

  async function patch(d0, org, opts) {
    opts = opts || {};
    const losses = new Set();
    const lose = (k) => losses.add(LOSS[k]);
    const base = org.base, z = org.z;
    const d = PR.Deck.normalize(PR.clone(Object.assign({}, d0, { media: null })));
    d.media = d0.media || {};
    const lang = (d.show && d.show.lang) || 'es-ES';
    const kindIn = org.kind || 'pptx', kind = opts.kind || kindIn;
    if (/m$/.test(kindIn) && kind !== kindIn) lose('macros');
    if (z.names().some((n) => /^_xmlsignatures\//i.test(n))) lose('sign');

    // ------------------------------------------------------------ cambios que afectan a toda la presentación
    const presText = org.texts.get(org.presPath);
    const strict = !/\bxmlns:p="http:\/\/schemas\.openxmlformats\.org\/presentationml\/2006\/main"/.test(presText);
    const cut = (t) => Object.assign({}, t, { colors: null, fonts: null, colorsId: null, fontsId: null, name: null });
    const themeText = org.theme ? org.texts.get(org.theme) : null;
    const design = !same(cut(d.theme), cut(base.theme)) || !same([d.size.w, d.size.h], [base.size.w, base.size.h]) || bare(d.master.els) !== bare(base.master.els);
    if (strict || design || !themeText) {
      lose(strict ? 'strict' : 'design');
      if (/m$/.test(kind)) throw new Error('Este cambio de diseño no se puede guardar en un archivo con macros. Usa «Guardar como» para crear una presentación .pptx.');
      return { full: true, losses: [...losses] };
    }

    const files = new Map(z.names().map((n) => [n, { name: n, packed: z.packed(n) }]));
    const put = (name, data, ct) => { files.set(name, { name, data }); if (ct) over.set('/' + name, ct); };
    const textOf = async (n) => { const f = files.get(n); return f && f.data != null ? f.data : z.text(n); };
    const nextNum = (re) => [...files.keys()].reduce((m, n) => Math.max(m, +(re.exec(n) || [0, 0])[1] || 0), 0);
    const added = [];
    const warnings = [], warn = (m) => { if (warnings.length < 50) warnings.push(m); };
    const pkg = OUT.makePkg(d, Object.assign({}, opts, { firstMedia: nextNum(/^ppt\/media\/\D*(\d+)\.\w+$/i) }), added, warn);
    const over = pkg.over;
    pkg.charts = nextNum(/^ppt\/charts\/chart(\d+)\.xml$/i);
    for (const [path, key] of org.mediaByPath) if (key && d.media[key]) { const bytes = org.mediaBytes.get(key); pkg.parts.set('raw|' + key, { path, bytes, src: key, mime: P.sniff(bytes) || PR.MIME[path.split('.').pop().toLowerCase()] || 'application/octet-stream' }); }
    const sizeOf = pkg.size;
    pkg.size = (src) => { const p = pkg.parts.get('raw|' + src); return sizeOf(src) || (p && P.imgSize(p.bytes)) || null; };
    const typesDoc = X.parse(await z.text('[Content_Types].xml'));
    const typeOf = new Map(X.findAll(typesDoc, 'ct:Override').map((n) => [String(attr(n, 'PartName')).toLowerCase(), attr(n, 'ContentType')]));

    const units = new Map();
    for (const s of org.slides.values()) for (const [k, u] of s.units) units.set(k, u);
    const relsFor = async (part) => new OldRels(part, await textOf(relsPath(part)));

    // copia una parte con las suyas (el gráfico de una diapositiva duplicada necesita su propio libro)
    const SHARED = /^(image|video|audio|media|hyperlink|slide|slideLayout|slideMaster|theme|notesMaster)$/;
    async function copyPart(path) {
      const m = /^(.*?)(\d*)(\.[^./]+)$/.exec(path) || [0, path, '', ''];
      let n = +m[2] || 1;
      while (files.has(m[1] + n + m[3])) n++;
      const to = m[1] + n + m[3], src = files.get(path);
      if (!src) return path;
      files.set(to, Object.assign({}, src, { name: to }));
      const ct = typeOf.get('/' + path.toLowerCase()) || over.get('/' + path);
      if (ct) over.set('/' + to, ct);
      if (files.has(relsPath(path))) {
        const from = await relsFor(path), out = new OldRels(to, '');
        for (const r of from.list) out.list.push(await copyRel(r, from, out));
        put(out.file(), out.xml());
      }
      return to;
    }
    async function copyRel(r, from, to) {
      if (r.external || !files.has(from.path(r))) return Object.assign({}, r);
      const path = SHARED.test(kindOf(r)) ? from.path(r) : await copyPart(from.path(r));
      const tmp = new Rels(to.part);
      tmp.add(r.type, path);
      return { id: r.id, type: r.type, t: tmp.list[0].t, external: false };
    }

    // ------------------------------------------------------------ diapositivas: qué parte le toca a cada una
    const presRels = await relsFor(org.presPath);
    const slidePath = new Map(), first = new Map();
    let nSlide = nextNum(/^ppt\/slides\/slide(\d+)\.xml$/i);
    const from = new Map();
    for (const s of d.slides) {
      const p = s.o && s.o.startsWith(org.id + ':') ? s.o.slice(org.id.length + 1) : null;
      const o = p && org.slides.get(p);
      if (o) from.set(s.id, o);
      if (o && !first.has(p)) { first.set(p, s.id); slidePath.set(s.id, p); }
      else slidePath.set(s.id, 'ppt/slides/slide' + ++nSlide + '.xml');
    }
    const gone = new Set([...org.slides.keys()].filter((p) => !first.has(p)));
    const footerChanged = !same(d.footer, base.footer);
    const authorsRel = presRels.list.find((r) => kindOf(r) === 'commentAuthors');
    let authors = null;
    const authorOf = async () => {
      if (authors) return authors;
      authors = new Map();
      const t = authorsRel && (await textOf(presRels.path(authorsRel)));
      for (const a of t ? X.findAll(X.parse(t), 'p:cmAuthor') : []) authors.set(attr(a, 'name') || 'Autor', { id: +attr(a, 'id') || 0, last: +attr(a, 'lastIdx') || 0 });
      return authors;
    };
    // diseños del archivo, para las diapositivas nuevas
    let layoutList = null;
    async function layouts() {
      if (layoutList) return layoutList;
      layoutList = [];
      for (const r of presRels.list.filter((x) => kindOf(x) === 'slideMaster')) {
        const mr = await relsFor(presRels.path(r));
        for (const l of mr.list.filter((x) => kindOf(x) === 'slideLayout')) { const li = await IN.layoutInfo(org.ctx, mr.path(l)); layoutList.push(Object.assign({ model: IN.modelLayout(li) }, li)); }
      }
      return layoutList;
    }
    async function layoutFor(s, i) {
      const list = await layouts();
      const near = d.slides.slice(0, i).reverse().map((x) => from.get(x.id)).find(Boolean);
      const master = near && (list.find((l) => l.path === near.layout) || {}).master;
      const pool = list.filter((l) => l.master === master).concat(list);
      return pool.find((l) => l.model === s.layout) || pool.find((l) => l.model === 'blank') || pool[0] || null;
    }

    // ------------------------------------------------------------ piezas generadas
    // los colores «texto» y «fondo» del modelo dependen de si la diapositiva es oscura; los del archivo, de su clrMap
    function fixColors(xml, sc) {
      if (sc.lit) return xml.replace(/<a:schemeClr val="(\w+)"(\/>|>([\s\S]*?)<\/a:schemeClr>)/g, (m, v, _r, body) => '<a:srgbClr val="' + TH.color({ accent1: 'acc1', accent2: 'acc2', accent3: 'acc3', accent4: 'acc4', accent5: 'acc5', accent6: 'acc6' }[v] || v, Object.assign({}, d.theme, { dark: sc.dark })).slice(1).toUpperCase() + '"' + (body ? '>' + body + '</a:srgbClr>' : '/>'));
      const want = sc.dark ? { tx1: 'lt1', bg1: 'dk1', tx2: 'lt2', bg2: 'dk2' } : { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' };
      return xml.replace(/<a:schemeClr val="(tx1|bg1|tx2|bg2)"/g, (m, v) => (sc.clrMap[v] === want[v] ? m : '<a:schemeClr val="' + want[v] + '"'));
    }
    // marcadores de posición del diseño original que corresponden a los del programa
    function fixPh(xml, sc) {
      return xml.replace(/<p:ph\b([^>]*)\/>/g, (m, a) => {
        const type = (/\btype="(\w+)"/.exec(a) || [0, 'obj'])[1];
        const group = /itle$/.test(type) && type !== 'subTitle' ? ['title', 'ctrTitle'] : type === 'subTitle' ? ['subTitle', 'body'] : type === 'pic' ? ['pic'] : /^(dt|ftr|sldNum)$/.test(type) ? [type] : ['obj', 'body', 'subTitle', 'tbl', 'chart', 'dgm', 'media', 'clipArt'];
        const p = group.map((t) => sc.phs.find((x) => x.type === t && !sc.usedPh.has(x.type + '|' + x.idx))).find(Boolean);
        if (!p) return '';
        sc.usedPh.add(p.type + '|' + p.idx);
        return tag('p:ph', { type: p.type === 'obj' ? null : p.type, idx: p.idx || null });
      });
    }
    const mark = (xml, sc) => { if (/\sr:\w+="rId/.test(xml)) sc.newRel = true; return xml; };
    const gen = async (el, sc) => fixPh(mark(fixColors(await OUT.elXml(el, sc.ctx), sc), sc), sc);
    const genPara = (p, el, sc, cell) => mark(fixColors(OUT.parasXml([p], el, sc.ctx, cell), sc), sc);

    // ------------------------------------------------------------ texto: se conserva el formato original de lo que no cambia
    const pp = (p) => { const o = Object.assign({}, p); delete o.runs; return JSON.stringify(o); };
    const rp = (r) => { const o = Object.assign({}, r); delete o.t; return JSON.stringify(o, Object.keys(o).sort()) + JSON.stringify([o.link, o.gf, o.ol]); };
    // formato original (rPr) de cada tramo del modelo
    function donors(text, node, old) {
      const map = new Map(), nodes = els(node).filter((n) => /^a:(r|br|fld)$/.test(n.n));
      let i = 0;
      for (const run of old.runs) {
        let left = run.t.length;
        let got = null;
        while (i < nodes.length && (left > 0 || !got)) {
          const n = nodes[i], t = n.n === 'a:br' ? '\n' : X.text(kid(n, 'a:t'));
          if (t.length > left && t.length) break;
          i++;
          left -= t.length;
          if (n.n === 'a:br' && got) continue;
          if (!got || got.n === 'a:br') got = n;
        }
        const k = rp(run);
        if (got && !map.has(k)) { const r = kid(got, 'a:rPr'); map.set(k, { rPr: r ? raw(text, r) : '', fld: got.n === 'a:fld' ? raw(text, got) : null }); }
      }
      const end = kid(node, 'a:endParaRPr');
      if (!nodes.length && end) map.set(rp(old.runs[0]), { rPr: raw(text, end).replace(/^<a:endParaRPr/, '<a:rPr').replace(/<\/a:endParaRPr>$/, '</a:rPr>'), fld: null });
      return map;
    }
    function paraXml(text, p, own, all, el, sc, cell) {
      // own: párrafo original que ocupa su lugar; si cambió el formato de párrafo, sirve de modelo otro igual
      const like = own && pp(own.old) === pp(p) ? own : all.find((x) => pp(x.old) === pp(p)) || null;
      const g = genPara(p, el, sc, cell), gn = X.root(X.parse(g));
      const pPr = like ? kid(like.node, 'a:pPr') : null;
      let out = like ? (pPr ? raw(text, pPr) : '') : raw(g, kid(gn, 'a:pPr'));
      const maps = [own, like].filter(Boolean).map((x) => donors(text, x.node, x.old));
      for (const run of p.runs) {
        // si cambió el formato de párrafo, la base del tramo es la misma: vale igualmente el formato original
        const don = maps.map((m) => m.get(rp(run))).find(Boolean);
        if (!run.t && !run.fld) continue;
        if (don && run.fld && don.fld) { out += don.fld; continue; }
        if (!don || run.fld) { out += els(X.root(X.parse(genPara({ runs: [run] }, el, sc, cell)))).filter((n) => /^a:(r|br|fld)$/.test(n.n)).map((n) => raw(genPara({ runs: [run] }, el, sc, cell), n)).join(''); continue; }
        run.t.split('\n').forEach((t, k) => { if (k) out += '<a:br>' + don.rPr + '</a:br>'; if (t) out += '<a:r>' + don.rPr + '<a:t>' + esc(t) + '</a:t></a:r>'; });
      }
      const ref = own || like, end = ref && kid(ref.node, 'a:endParaRPr');
      if (end) out += raw(text, end);
      else if (!p.runs.some((r) => r.t)) { const don = maps.map((m) => m.get(rp(p.runs[0]))).find(Boolean); out += don && don.rPr ? don.rPr.replace(/^<a:rPr/, '<a:endParaRPr').replace(/<\/a:rPr>$/, '</a:endParaRPr>') : raw(g, kid(gn, 'a:endParaRPr')); }
      return '<a:p>' + out + '</a:p>';
    }
    function parasXml(text, body, old, now, el, sc, cell) {
      const nodes = X.kids(body, 'a:p');
      if (nodes.length !== old.length) return fixColors(OUT.parasXml(now, el, sc.ctx, cell), sc);
      const all = nodes.map((node, i) => ({ node, old: old[i] }));
      let a = 0, b = 0;
      while (a < old.length && a < now.length && same(old[a], now[a])) a++;
      while (b < old.length - a && b < now.length - a && same(old[old.length - 1 - b], now[now.length - 1 - b])) b++;
      const special = (n) => els(n).some((c) => !/^a:(pPr|r|br|fld|endParaRPr)$/.test(c.n));
      return now.map((p, i) => {
        if (i < a) return raw(text, nodes[i]);
        if (i >= now.length - b) return raw(text, nodes[old.length - (now.length - i)]);
        const own = i < old.length - b ? all[i] : null;
        if (own && same(own.old, p)) return raw(text, own.node);
        if (own && special(own.node)) lose('math');
        return paraXml(text, p, own, all, el, sc, cell);
      }).join('');
    }

    // ------------------------------------------------------------ objetos
    const strip = (el) => JSON.parse(bare(el));
    // caja del modelo -> EMU en el sistema de coordenadas del nodo
    const toRaw = (el, xf) => ({ x: Math.round((el.x * EMU) / xf.sx + xf.ox), y: Math.round((el.y * EMU) / xf.sy + xf.oy), cx: Math.round((Math.max(0, el.w) * EMU) / xf.sx), cy: Math.round((Math.max(0, el.h) * EMU) / xf.sy) });
    const xfrmNode = (n) => (n.n === 'p:graphicFrame' ? kid(n, 'p:xfrm') : kid(kid(n, n.n === 'p:grpSp' ? 'p:grpSpPr' : 'p:spPr'), 'a:xfrm'));
    function xfrmEdits(text, n, el, old, xf, force, edits) {
      const X0 = xfrmNode(n), b = toRaw(el, xf);
      const ch = (k) => force || !old || el[k] !== old[k];
      if (!X0) {
        const pr = kid(n, 'p:spPr');
        if (pr) edits.unshift({ pre: pr, x: tag('a:xfrm', { rot: el.rot ? Math.round(el.rot * 60000) : null, flipH: el.flipH ? '1' : null, flipV: el.flipV ? '1' : null }, '<a:off x="' + b.x + '" y="' + b.y + '"/><a:ext cx="' + b.cx + '" cy="' + b.cy + '"/>') });
        return;
      }
      const at = {};
      if (ch('rot')) at.rot = el.rot ? Math.round(el.rot * 60000) : null;
      if (n.n !== 'p:grpSp') { if (ch('flipH')) at.flipH = el.flipH ? '1' : null; if (ch('flipV')) at.flipV = el.flipV ? '1' : null; }
      if (Object.keys(at).length) edits.push({ s: X0.s, e: X0.h, x: setAttrs(text.slice(X0.s, X0.h), at) });
      const off = kid(X0, 'a:off'), ext = kid(X0, 'a:ext');
      if (off && (ch('x') || ch('y'))) edits.push({ s: off.s, e: off.e, x: '<a:off x="' + (ch('x') ? b.x : attr(off, 'x')) + '" y="' + (ch('y') ? b.y : attr(off, 'y')) + '"/>' });
      if (ext && (ch('w') || ch('h'))) edits.push({ s: ext.s, e: ext.e, x: '<a:ext cx="' + (ch('w') ? b.cx : attr(ext, 'cx')) + '" cy="' + (ch('h') ? b.cy : attr(ext, 'cy')) + '"/>' });
    }
    const nvOf = (n) => els(n).find((c) => /^p:nv/.test(c.n)) || null;
    const spKind = (n) => ({ 'p:sp': 'sp', 'p:cxnSp': 'cxn', 'p:pic': 'pic', 'p:grpSp': 'grp', 'p:graphicFrame': 'gf' })[n.n];

    // objeto escrito de nuevo; si ocupa el lugar de uno original conserva su número (lo usan animaciones y conectores)
    async function fresh(el, sc, u) {
      const clear = (e) => { sc.ctx.spOf.delete(e.id); for (const c of e.type === 'group' ? e.els : []) clear(c); };
      clear(el);
      const ph = u && X.find(nvOf(u.node), 'p:ph');
      let xml = await (ph && el.ph ? OUT.elXml(el, sc.ctx).then((x) => fixColors(x, sc).replace(/<p:ph\b[^>]*\/>/, () => tag('p:ph', ph.a))) : gen(el, sc));
      if (u) {
        const id = attr(kid(nvOf(u.node), 'p:cNvPr'), 'id');
        xml = xml.replace(/(<p:cNvPr id=")\d+"/, '$1' + id + '"');
        if (sc.ctx.spOf.has(el.id)) sc.ctx.spOf.get(el.id).spid = id;
      }
      return xml;
    }
    function keepIds(el, sc) {
      const u = units.get(el.o);
      if (u) sc.ctx.spOf.set(el.id, { spid: attr(kid(nvOf(u.node), 'p:cNvPr'), 'id'), kind: spKind(u.node) });
      for (const c of el.type === 'group' ? el.els : []) keepIds(c, sc);
    }
    // copia de un objeto original que ya está en la diapositiva, o que viene de otra: números y relaciones propios
    async function asCopy(xml, el, sc, src) {
      const ids = new Map();
      xml = xml.replace(/(<p:cNvPr\b[^>]*?\sid=")(\d+)"/g, (m, a, id) => { ids.set(id, ++sc.ctx.nid); return a + ids.get(id) + '"'; });
      const visit = (e) => { const t = sc.ctx.spOf.get(e.id); if (t && ids.has(String(t.spid))) t.spid = ids.get(String(t.spid)); for (const c of e.type === 'group' ? e.els : []) visit(c); };
      visit(el);
      const old = src === sc.path && sc.o ? sc.rels : await relsFor(src);
      const map = new Map();
      for (const m of xml.matchAll(/\sr:\w+="([^"]+)"/g)) {
        if (map.has(m[1])) continue;
        const r = old.get(m[1]);
        if (!r) continue;
        const c = await copyRel(r, old, sc.rels);
        map.set(m[1], sc.rels.add(c.type, c.external ? c.t : sc.rels.path(c), c.external));
      }
      return xml.replace(/(\sr:\w+=")([^"]+)"/g, (m, a, id) => a + (map.get(id) || id) + '"');
    }
    async function elOut(el, sc, xf) {
      const u = units.get(el.o);
      if (!u || u.type !== el.type) return fresh(el, sc);
      const copy = !sc.copying && (sc.used.has(el.o) || u.src.path !== sc.src);
      const now = strip(el), old = JSON.parse(u.json);
      const diagram = u.node.n === 'p:graphicFrame' && el.type === 'group';
      if (!!now.ph !== !!old.ph || (copy && diagram)) return fresh(el, sc, copy ? null : u);
      sc.used.add(el.o);
      keepIds(el, sc);
      if (!copy) return merge(el, now, old, u, sc, xf, diagram);
      sc.copying = true; sc.newRel = false;
      const xml = await merge(el, now, old, u, sc, xf, diagram);
      sc.copying = false;
      // si lo nuevo lleva sus propias relaciones no se puede mezclar con las del original
      return sc.newRel ? fresh(el, sc) : asCopy(xml, el, sc, u.src.path);
    }
    async function merge(el, now, old, u, sc, xf, diagram) {
      const text = org.texts.get(u.src.path), n = u.node, whole = u.wrap || n;
      const moved = !same(xf, u.xf);
      const diff = new Set([...Object.keys(now), ...Object.keys(old)].filter((k) => !same(now[k], old[k])));
      for (const k of ['ph', 'txb', 'lockAR']) diff.delete(k);
      if (!diff.size && !moved) return raw(text, whole);
      // al cambiar el tamaño de un grupo cambian también las medidas de lo que contiene
      const noGeo = (list) => JSON.stringify(list, (k, v) => (GEO.has(k) ? undefined : v));
      if (diagram && diff.has('els')) { if (noGeo(now.els) === noGeo(old.els)) diff.delete('els'); else { lose('smart'); return fresh(el, sc, u); } }
      const edits = [];
      if (moved || [...diff].some((k) => GEO.has(k))) xfrmEdits(text, n, el, old, xf, moved, edits);
      const rest = [...diff].filter((k) => !GEO.has(k));
      let g = null, gText = '';
      const generated = async () => { if (!g) { const spOf = sc.ctx.spOf.get(el.id); gText = await gen(el, sc); g = X.root(X.parse(gText)); sc.ctx.spOf.set(el.id, spOf); } return g; };
      if (rest.some((k) => META.has(k))) {
        const c = kid(nvOf(n), 'p:cNvPr');
        edits.push({ s: c.s, e: c.h, x: setAttrs(text.slice(c.s, c.h), { name: el.name || '', descr: el.alt || null, hidden: el.hidden ? '1' : null }) });
        if (rest.includes('link')) {
          const hl = kid(c, 'a:hlinkClick'), gl = kid(kid(nvOf(await generated()), 'p:cNvPr'), 'a:hlinkClick');
          const x = gl ? raw(gText, gl) : '';
          if (hl) edits.push({ s: hl.s, e: hl.e, x });
          else if (x) { edits.pop(); const open = setAttrs(text.slice(c.s, c.h), { name: el.name || '', descr: el.alt || null, hidden: el.hidden ? '1' : null }); edits.push({ s: c.s, e: c.e, x: withInner(open + '</p:cNvPr>', { s: 0, h: open.length }, x + inner(text, c)) }); }
        }
      }
      let left = rest.filter((k) => !META.has(k));
      if (/^p:(sp|cxnSp|pic)$/.test(n.n)) {
        const want = new Set(left.map((k) => PIECE_OF[k]).filter(Boolean));
        left = left.filter((k) => !PIECE_OF[k]);
        const spPr = kid(n, 'p:spPr'), pre = edits.filter((e) => e.pre);
        if (want.size || pre.length) {
          const mine = els(spPr), g0 = want.size ? els(kid(await generated(), 'p:spPr')) : [];
          const own = edits.filter((e) => !e.pre && e.s >= spPr.h && e.e <= spPr.z);
          let x = pre.map((e) => e.x).join('');
          for (const c of mine) if (c.n === 'a:xfrm') x += splice(text, c.s, c.e, own);
          for (const k of ['geom', 'fill', 'line', 'fx']) {
            const pick = (list, t) => list.filter((c) => PIECES[k].includes(c.n)).map((c) => raw(t, c)).join('');
            x += want.has(k) ? pick(g0, gText) || (k === 'fx' ? '<a:effectLst/>' : '') : pick(mine, text);
          }
          for (const c of mine) if (c.n === 'a:extLst') x += raw(text, c);
          for (const e of [...own, ...pre]) edits.splice(edits.indexOf(e), 1);
          edits.push({ s: spPr.s, e: spPr.e, x: withInner(text, spPr, x) });
        }
        if (left.includes('tx') && n.n === 'p:sp') {
          left = left.filter((k) => k !== 'tx');
          const tb = kid(n, 'p:txBody'), o = old.tx || { paras: [] }, w = el.tx || { paras: T.empty() };
          if (!tb) { const gt = kid(await generated(), 'p:txBody'), at = kid(n, 'p:extLst'); if (gt) edits.push({ s: at ? at.s : n.z, e: at ? at.s : n.z, x: raw(gText, gt) }); }
          else {
            const bp = kid(tb, 'a:bodyPr'), ps = X.kids(tb, 'a:p');
            if (BODY.some((k) => !same(o[k], now.tx[k])) || !same(o.paras, now.tx.paras)) {
              // el ajuste automático se recalcula al cambiar el texto
              const gb = kid(kid(await generated(), 'p:txBody'), 'a:bodyPr'), warp = kid(bp, 'a:prstTxWarp');
              if (BODY.some((k) => !same(o[k], now.tx[k]))) edits.push({ s: bp.s, e: bp.e, x: withInner(gText, gb, (warp ? raw(text, warp) : '') + inner(gText, gb)) });
              else { const na = kid(bp, 'a:normAutofit'), gn = kid(gb, 'a:normAutofit'); if (na && gn) edits.push({ s: na.s, e: na.e, x: raw(gText, gn) }); }
            }
            if (!same(o.paras, now.tx.paras) && ps.length) edits.push({ s: ps[0].s, e: ps[ps.length - 1].e, x: parasXml(text, tb, o.paras, w.paras, el, sc) });
          }
        }
        if (n.n === 'p:pic' && left.length && left.every((k) => /^(src|crop|ia|alpha)$/.test(k))) {
          const bf = kid(n, 'p:blipFill'), gb = kid(await generated(), 'p:blipFill');
          left = [];
          if (gb) edits.push({ s: bf.s, e: bf.e, x: raw(gText, gb) });
        }
      } else if (n.n === 'p:grpSp') {
        if (left.includes('fill')) left = left.filter((k) => k !== 'fill');
        if (left.includes('els') || moved || diff.has('w') || diff.has('h')) {
          left = left.filter((k) => k !== 'els');
          const x0 = xfrmNode(n), b = toRaw(el, xf), che = kid(x0, 'a:chExt'), cho = kid(x0, 'a:chOff');
          const cw = +attr(che, 'cx') || 0, ch = +attr(che, 'cy') || 0;
          const sx = diff.has('w') || moved ? b.cx : +attr(kid(x0, 'a:ext'), 'cx'), sy = diff.has('h') || moved ? b.cy : +attr(kid(x0, 'a:ext'), 'cy');
          const cxf = { ox: +attr(cho, 'x') || 0, oy: +attr(cho, 'y') || 0, sx: xf.sx * (cw ? sx / cw : 1), sy: xf.sy * (ch ? sy / ch : 1) };
          const kidsNow = await tree(n, el.els, sc, cxf, null, u.src.path);
          const list = els(n).filter((c) => !/^p:(nvGrpSpPr|grpSpPr|extLst)$/.test(c.n));
          if (list.length) edits.push({ s: list[0].s, e: list[list.length - 1].e, x: kidsNow });
        }
      } else if (el.type === 'table' && left.includes('tbl')) {
        const done = await table(el, now, old, n, text, sc, edits, generated, () => gText);
        if (done) left = left.filter((k) => k !== 'tbl');
      }
      if (left.length) {
        if (el.type === 'chart') lose('chart');
        else if (u.wrap) lose('object');
        return fresh(el, sc, u);
      }
      if (!u.wrap) return splice(text, n.s, n.e, edits);
      // objeto con versión alternativa (mc:AlternateContent)
      const side = els(u.wrap).find((c) => c.s <= n.s && c.e >= n.e);
      const geoOnly = [...diff].every((k) => GEO.has(k));
      const all = edits.slice();
      for (const c of els(u.wrap)) {
        if (c === side) continue;
        const twins = els(c).filter((k) => spKind(k));
        if (geoOnly && twins.length === 1 && xfrmNode(twins[0])) xfrmEdits(text, twins[0], el, null, xf, true, all);
        else if (c.n === 'mc:Fallback') all.push({ s: c.s, e: c.e, x: '' });
        else { lose('object'); return splice(text, n.s, n.e, edits); }
      }
      return splice(text, u.wrap.s, u.wrap.e, all);
    }
    // tabla: celda a celda si no cambian las filas, las columnas ni el estilo
    async function table(el, now, old, n, text, sc, edits, generated, gText) {
      const a = old.tbl, b = now.tbl, tbl = X.find(n, 'a:tbl');
      const shape = (t) => JSON.stringify([t.st, t.cols.length, t.rows.map((r) => r.cells.map((c) => [c.merged, c.span]))]);
      if (!tbl || shape(a) !== shape(b)) return false;
      const grid = X.kids(kid(tbl, 'a:tblGrid'), 'a:gridCol'), trs = X.kids(tbl, 'a:tr');
      b.cols.forEach((w, i) => { if (w !== a.cols[i]) edits.push({ s: grid[i].s, e: grid[i].h, x: setAttrs(text.slice(grid[i].s, grid[i].h), { w: Math.round(w * EMU) }) }); });
      for (let r = 0; r < trs.length; r++) {
        if (b.rows[r].h !== a.rows[r].h) edits.push({ s: trs[r].s, e: trs[r].h, x: setAttrs(text.slice(trs[r].s, trs[r].h), { h: Math.round(b.rows[r].h * EMU) }) });
        const tcs = X.kids(trs[r], 'a:tc');
        for (let c = 0; c < tcs.length; c++) {
          const o = a.rows[r].cells[c], w = b.rows[r].cells[c];
          if (!o || same(o, w)) continue;
          const st = TH.tableCell(b.st, r, c, trs.length, b.cols.length, sc.ctx.theme), tb = kid(tcs[c], 'a:txBody');
          if (!tb) return false;
          if (!same(o.tx.paras, w.tx.paras)) { const ps = X.kids(tb, 'a:p'); edits.push({ s: ps[0].s, e: ps[ps.length - 1].e, x: parasXml(text, tb, o.tx.paras, w.tx.paras, el, sc, { c: st.c, b: st.b }) }); }
          if (!same([o.fill, o.bd, o.tx.va, o.tx.ins], [w.fill, w.bd, w.tx.va, w.tx.ins])) {
            const gc = X.kids(X.findAll(await generated(), 'a:tr')[r], 'a:tc')[c], pr = kid(tcs[c], 'a:tcPr'), x = raw(gText(), kid(gc, 'a:tcPr'));
            edits.push(pr ? { s: pr.s, e: pr.e, x } : { s: tb.e, e: tb.e, x });
          }
        }
      }
      return true;
    }
    // hijos de un árbol de formas: los del modelo, en su orden, y los que la aplicación no conoce, en su sitio
    async function tree(node, list, sc, xf, skip, path) {
      path = path || sc.src;
      const text = org.texts.get(path);
      const nodes = els(node).filter((n) => !/^p:(nvGrpSpPr|grpSpPr|extLst)$/.test(n.n));
      const nodeOf = new Map();
      for (const u of units.values()) if (u.src.path === path) nodeOf.set(u.wrap || u.node, u.key);
      const holds = (n) => nodeOf.has(n) || els(n).some(holds);
      const present = new Set(list.map((e) => e.o));
      const after = new Map([[null, '']]);
      let at = null;
      for (const n of nodes) {
        const k = nodeOf.get(n);
        if (k) { if (present.has(k)) { at = k; if (!after.has(k)) after.set(k, ''); } continue; }
        // (un grupo sin medidas se abre como objetos sueltos: se escriben uno a uno)
        if (holds(n) || (skip && skip(n))) continue;
        after.set(at, after.get(at) + raw(text, n));
      }
      let out = after.get(null);
      const seen = new Set();
      for (const el of list) {
        out += await elOut(el, sc, xf);
        if (after.has(el.o) && !seen.has(el.o)) { seen.add(el.o); out += after.get(el.o); }
      }
      return out;
    }

    // ------------------------------------------------------------ una diapositiva
    const sig = (s) => { const key = new Map(); const walk = (l) => l.forEach((e) => { key.set(e.id, e.o || e.id); if (e.type === 'group') walk(e.els); }); walk(s.els); return JSON.stringify((s.anims || []).map((a) => Object.assign({}, a, { id: null, el: key.get(a.el) || a.el, trig: a.trig ? key.get(a.trig) || a.trig : null }))); };
    const talk = (s) => JSON.stringify(s.comments || [], (k, v) => (k === 'id' ? undefined : v));
    const XF0 = { ox: 0, oy: 0, sx: 1, sy: 1 };
    const FOOT = /^(dt|ftr|sldNum)$/;
    function footers(s, i, sc) {
      const f = d.footer;
      if (!f || s.noFooter || (f.skipTitle && TH.layout(s.layout).kind === 'title')) return '';
      const one = (type, name, body) => { const x = fixPh('<p:ph type="' + type + '"/>', sc); return x ? '<p:sp><p:nvSpPr>' + tag('p:cNvPr', { id: ++sc.ctx.nid, name }) + '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>' + x + '</p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p>' + body + '</a:p></p:txBody></p:sp>' : ''; };
      const r = (t) => '<a:r><a:rPr lang="' + lang + '"/><a:t>' + esc(t) + '</a:t></a:r>';
      const fld = (type, seed, t) => '<a:fld id="' + OUT.guid(seed + i) + '" type="' + type + '"><a:rPr lang="' + lang + '"/><a:t>' + esc(t) + '</a:t></a:fld>';
      return (f.date ? one('dt', 'Marcador de fecha', f.dateFixed ? r(f.dateFixed) : fld(OUT.DATE_FLD[f.dateFmt] || 'datetime3', 'dt', PR.dateText(new Date(), f.dateFmt || 'long'))) : '') +
        (f.text ? one('ftr', 'Marcador de pie de página', r(f.text)) : '') + (f.num ? one('sldNum', 'Marcador de número de diapositiva', fld('slidenum', 'num', i + (d.firstNum || 1))) : '');
    }
    async function slide(s, i) {
      const path = slidePath.get(s.id), o = from.get(s.id) || null, dup = !!o && path !== o.path;
      const b = o ? o.model : null;
      let rels;
      if (!o) rels = new OldRels(path, '');
      else {
        rels = await relsFor(o.path);
        if (dup) {
          const src = rels;
          rels = new OldRels(path, '');
          for (const r of src.list) if (!/^(notesSlide|comments)$/.test(kindOf(r))) rels.list.push(await copyRel(r, src, rels));
          rels = new OldRels(path, rels.xml());
        }
      }
      const lay = o ? (await layouts()).find((l) => l.path === o.layout) || null : await layoutFor(s, i);
      if (!o && lay) rels.add(RT.layout, lay.path);
      const dark = OUT.darkOf(d, s);
      const text = o ? org.texts.get(o.path) : '';
      const nid = o ? Math.max(1, ...X.findAll(o.node, 'p:cNvPr').map((n) => +attr(n, 'id') || 0)) : 1;
      const ctx = { d, lang, pkg, slidePath, opts, warn, rels, part: path, layout: TH.layout(s.layout), theme: dark === !!d.theme.dark ? d.theme : Object.assign({}, d.theme, { dark }), spOf: new Map(), nid, num: i + (d.firstNum || 1), fldN: 0 };
      const layMaster = lay && lay.master ? await masterMap(lay.master) : {};
      const sc = { ctx, rels, path, src: o ? o.path : null, o, dark, lit: o ? !!o.lit : false, clrMap: o ? o.clrMap : Object.assign({}, layMaster, lay && lay.clrMap), used: new Set(), phs: lay ? lay.phs : [], usedPh: new Set() };
      if (o) for (const n of X.findAll(o.node, 'p:ph')) sc.usedPh.add((attr(n, 'type') || 'obj') + '|' + (attr(n, 'idx') || ''));
      const bgXml = async () => (s.bg ? '<p:bg><p:bgPr>' + fixColors(await OUT.fillXml(s.bg, ctx, d.size), sc) + '<a:effectLst/></p:bgPr></p:bg>' : '');

      let xml;
      if (!o) {
        let body = footers(s, i, sc);
        for (const el of s.els) body += await elOut(el, sc, XF0);
        const hdr = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
        xml = HDR + '<p:sld ' + NSA + (s.hidden ? ' show="0"' : '') + (s.hideMaster ? ' showMasterSp="0"' : '') + '><p:cSld>' + (await bgXml()) + '<p:spTree>' + hdr + body + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>' + OUT.transXml(s) + fixColors(OUT.timingXml(s, ctx), sc) + '</p:sld>';
      } else {
        const edits = [], root = o.node;
        // formas que vienen del diseño: siguen en él mientras no se toquen
        const isBack = (e) => typeof e.o === 'string' && e.o.startsWith(org.id + ':L');
        let lead = 0;
        while (lead < s.els.length && isBack(s.els[lead])) lead++;
        const backs = s.els.filter(isBack);
        const hideChanged = !!s.hideMaster !== !!b.hideMaster;
        const backChanged = backs.length !== lead || !same(backs.map((e) => [e.o, bare(e)]), o.back) || (hideChanged && s.hideMaster && backs.length > 0);
        const list = backChanged ? s.els : s.els.filter((e) => !isBack(e));
        const at = {};
        if (!!s.hidden !== !!b.hidden) at.show = s.hidden ? '0' : null;
        if (backChanged) at.showMasterSp = '0'; else if (hideChanged) at.showMasterSp = s.hideMaster ? '0' : null;
        let open = text.slice(root.s, root.h);
        if (Object.keys(at).length) open = setAttrs(open, at);
        for (const [p, uri] of [['a', 'http://schemas.openxmlformats.org/drawingml/2006/main'], ['r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships']]) if (!open.includes('xmlns:' + p + '=')) open = setAttrs(open, { ['xmlns:' + p]: uri });
        if (open !== text.slice(root.s, root.h)) edits.push({ s: root.s, e: root.h, x: open });
        const cSld = kid(root, 'p:cSld');
        if (!same(s.bg || null, b.bg || null)) { const bg = kid(cSld, 'p:bg'), p = bg || o.tree; edits.push({ s: p.s, e: bg ? bg.e : p.s, x: await bgXml() }); }
        // objetos
        const refoot = footerChanged || !!s.noFooter !== !!b.noFooter;
        const isFoot = (n) => { const ph = spKind(n) && IN.phOf(n); return !!ph && FOOT.test(ph.type); };
        if (refoot) for (const n of X.findAll(o.tree, 'p:ph')) if (FOOT.test(attr(n, 'type') || '')) sc.usedPh.delete(attr(n, 'type') + '|' + (attr(n, 'idx') || ''));
        if (refoot || backChanged || !same(list.map((e) => [e.o, bare(e)]), b.els.filter((e) => !isBack(e)).map((e) => [e.o, bare(e)]))) {
          let body = '';
          if (backChanged && !s.hideMaster) for (const el of d.master.els) body += await gen(el, sc);
          body += await tree(o.tree, list, sc, XF0, refoot ? isFoot : null);
          if (refoot) body += footers(s, i, sc);
          const kidsOf = els(o.tree), last = kidsOf.filter((n) => /^p:(nvGrpSpPr|grpSpPr)$/.test(n.n)).pop(), ext = kid(o.tree, 'p:extLst');
          edits.push({ s: last ? last.e : o.tree.h, e: ext ? ext.s : o.tree.z, x: body });
        } else s.els.forEach((e) => keepIds(e, sc));
        // transición y animaciones
        const tail = kid(root, 'p:clrMapOvr') || cSld;
        const tr = els(root).find((n) => n.n === 'p:transition' || (n.n === 'mc:AlternateContent' && X.find(n, 'p:transition')));
        if (!same([s.trans || null, s.advance || null], [b.trans || null, b.advance || null])) edits.push({ s: tr ? tr.s : tail.e, e: tr ? tr.e : tail.e, x: OUT.transXml(s) });
        const tm = kid(root, 'p:timing'), after = tm || tr || tail;
        const count = (sl) => { const m = {}; const walk = (l) => l.forEach((e) => { if (e.tx) m[e.o || e.id] = e.tx.paras.length; if (e.type === 'group') walk(e.els); }); walk(sl.els); return m; };
        const nowN = count(s), oldN = count(b);
        const byPara = (s.anims || []).some((a) => { if (!a.byPara) return false; const e = PR.ops.el(s, a.el); return e && nowN[e.o || e.id] !== oldN[e.o]; });
        if (sig(s) !== sig(b) || byPara) {
          const known = new Set([...Object.values(P.MAPS.ENTR_OUT), ...Object.values(P.MAPS.EXIT_OUT), ...Object.values(P.MAPS.EMPH_OUT), 47, 0]);
          if (tm && (s.anims || []).length + X.findAll(tm, 'p:video').length + X.findAll(tm, 'p:audio').length && (X.find(tm, 'p:video') || X.find(tm, 'p:audio') || X.find(tm, 'p:cmd') || X.findAll(tm, 'p:cTn').some((n) => attr(n, 'presetID') != null && !known.has(+attr(n, 'presetID'))))) lose('anim');
          edits.push({ s: tm ? tm.s : after.e, e: after.e, x: fixColors(OUT.timingXml(s, ctx), sc) });
        }
        // enlaces a diapositivas que ya no están
        const dead = new Set(rels.list.filter((r) => !r.external && kindOf(r) === 'slide' && gone.has(rels.path(r))).map((r) => r.id));
        xml = splice(text, 0, text.length, edits);
        if (dead.size) {
          xml = xml.replace(/<(a:hlink\w+)\b[^>]*?\sr:id="([^"]*)"[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/g, (m, n, id) => (dead.has(id) ? '' : m));
          rels.drop((r) => dead.has(r.id));
        }
        if (xml === text && !dup) xml = null;
      }

      // notas
      const nr = rels.list.find((r) => kindOf(r) === 'notesSlide');
      if (s.notes !== (dup || !b ? '' : b.notes)) await notes(s, path, rels, nr);
      // comentarios
      if (talk(s) !== (dup || !b ? '[]' : talk(b))) {
        rels.drop((r) => kindOf(r) === 'comments');
        if (s.comments.length) {
          const list = await authorOf(), of = (name) => { name = name || 'Autor'; if (!list.has(name)) list.set(name, { id: Math.max(-1, ...[...list.values()].map((a) => a.id)) + 1, last: 0 }); return list.get(name); };
          let n = 1;
          while (files.has('ppt/comments/comment' + n + '.xml')) n++;
          put('ppt/comments/comment' + n + '.xml', OUT.commentsXml(s.comments, of), CT.comments);
          rels.add(RT.comments, 'ppt/comments/comment' + n + '.xml');
        }
      }
      if (xml != null) put(path, xml, o && !dup ? null : CT.slide);
      put(relsPath(path), rels.xml());
    }
    async function masterMap(path) {
      const t = await textOf(path), n = X.find(X.parse(t), 'p:clrMap');
      return { bg1: attr(n, 'bg1'), tx1: attr(n, 'tx1'), bg2: attr(n, 'bg2'), tx2: attr(n, 'tx2') };
    }
    let notesMaster = presRels.list.find((r) => kindOf(r) === 'notesMaster');
    let newNotesMaster = null;
    async function notes(s, path, rels, nr) {
      if (nr) {
        const np = rels.path(nr), text = await textOf(np), doc = X.parse(text);
        const sp = X.findAll(doc, 'p:sp').find((n) => { const ph = IN.phOf(n); return ph && (ph.type === 'body' || (ph.type === 'obj' && ph.idx === '1')); });
        const tb = kid(sp, 'p:txBody'), ps = X.kids(tb, 'a:p');
        if (ps.length) {
          const old = ps.map((p) => IN.paraTexts({ c: [p] })[0]), now = s.notes.split('\n');
          let a = 0, b = 0;
          while (a < old.length && a < now.length && old[a] === now[a]) a++;
          while (b < old.length - a && b < now.length - a && old[old.length - 1 - b] === now[now.length - 1 - b]) b++;
          const x = now.map((t, i) => (i < a ? raw(text, ps[i]) : i >= now.length - b ? raw(text, ps[old.length - (now.length - i)]) : '<a:p>' + (t ? '<a:r><a:rPr lang="' + lang + '"/><a:t>' + esc(t) + '</a:t></a:r>' : '') + '</a:p>')).join('');
          put(np, splice(text, 0, text.length, [{ s: ps[0].s, e: ps[ps.length - 1].e, x }]));
          return;
        }
        rels.drop((r) => r === nr);
      }
      if (!s.notes.trim()) return;
      if (!notesMaster && !newNotesMaster) {
        const th = 'ppt/theme/theme' + (nextNum(/^ppt\/theme\/theme(\d+)\.xml$/i) + 1) + '.xml', mp = 'ppt/notesMasters/notesMaster1.xml', mr = new Rels(mp);
        mr.add(RT.theme, th);
        put(th, OUT.themeXml(TH.build('office'), 'Tema de Office'), CT.theme);
        put(mp, OUT.notesMasterXml(lang), CT.notesMaster);
        put(relsPath(mp), mr.xml());
        newNotesMaster = { rid: presRels.add(RT.notesMaster, mp), path: mp };
      }
      const np = 'ppt/notesSlides/notesSlide' + (nextNum(/^ppt\/notesSlides\/notesSlide(\d+)\.xml$/i) + 1) + '.xml', r = new Rels(np);
      r.add(RT.notesMaster, newNotesMaster ? newNotesMaster.path : presRels.path(notesMaster));
      r.add(RT.slide, path);
      put(np, OUT.notesXml(s.notes, lang), CT.notesSlide);
      put(relsPath(np), r.xml());
      rels.add(RT.notesSlide, np);
    }
    for (let i = 0; i < d.slides.length; i++) await slide(d.slides[i], i);

    // ------------------------------------------------------------ presentación: orden, secciones y opciones
    const pres = org.pres, edits = [];
    const LATE = ['p:photoAlbum', 'p:custDataLst', 'p:kinsoku', 'p:defaultTextStyle', 'p:modifyVerifier', 'p:extLst'];
    const lateAt = () => { const n = els(pres).find((x) => LATE.includes(x.n)); return n ? n.s : pres.z; };
    const lst = kid(pres, 'p:sldIdLst'), idNode = new Map();
    for (const n of X.kids(lst, 'p:sldId')) { const r = presRels.get(attr(n, 'r:id')); if (r) idNode.set(presRels.path(r), n); }
    let nextId = Math.max(255, ...X.findAll(pres, 'p:sldId').map((n) => +attr(n, 'id') || 0));
    const idOf = new Map(), ridOf = new Map();
    const ids = d.slides.map((s) => {
      const p = slidePath.get(s.id), n = idNode.get(p);
      if (n) { idOf.set(s.id, attr(n, 'id')); ridOf.set(s.id, attr(n, 'r:id')); return raw(presText, n); }
      idOf.set(s.id, String(++nextId)); ridOf.set(s.id, presRels.add(RT.slide, p));
      return '<p:sldId id="' + nextId + '" r:id="' + ridOf.get(s.id) + '"/>';
    }).join('');
    const orderChanged = !same(d.slides.map((s) => s.id), org.order);
    presRels.drop((r) => !r.external && kindOf(r) === 'slide' && gone.has(presRels.path(r)));
    if (newNotesMaster) { const m = kid(pres, 'p:sldMasterIdLst'); edits.push({ s: m.e, e: m.e, x: '<p:notesMasterIdLst><p:notesMasterId r:id="' + newNotesMaster.rid + '"/></p:notesMasterIdLst>' }); }
    if (orderChanged) {
      // (una presentación sin diapositivas no tiene la lista: va detrás de las de patrones)
      const m = lst || els(pres).filter((n) => /MasterIdLst$/.test(n.n)).pop();
      edits.push({ s: lst ? lst.s : m.e, e: m.e, x: '<p:sldIdLst>' + ids + '</p:sldIdLst>' });
    }
    const secNode = X.find(pres, 'p14:sectionLst');
    if (!same(d.sections, base.sections) || (orderChanged && secNode)) {
      const secs = d.sections.map((x) => ({ x, i: d.slides.findIndex((s) => s.id === x.from) })).filter((q) => q.i >= 0).sort((a, b) => a.i - b.i);
      if (secs.length && secs[0].i > 0) secs.unshift({ x: { id: 'def', name: 'Sección predeterminada' }, i: 0 });
      const uri = '{521415D9-36F7-43E2-AB2F-B90AF26B5E84}';
      const x = secs.length ? '<p:ext uri="' + uri + '"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main">' + secs.map((q, k) => '<p14:section name="' + esc(q.x.name || 'Sección') + '" id="' + OUT.guid('sec' + q.x.id) + '"><p14:sldIdLst>' + d.slides.slice(q.i, k + 1 < secs.length ? secs[k + 1].i : d.slides.length).map((s) => '<p14:sldId id="' + idOf.get(s.id) + '"/>').join('') + '</p14:sldIdLst></p14:section>').join('') + '</p14:sectionLst></p:ext>' : '';
      const extLst = kid(pres, 'p:extLst'), ext = X.kids(extLst, 'p:ext').find((n) => attr(n, 'uri') === uri);
      if (ext) edits.push(x || X.kids(extLst, 'p:ext').length > 1 ? { s: ext.s, e: ext.e, x } : { s: extLst.s, e: extLst.e, x: '' });
      else if (x) edits.push(extLst ? { s: extLst.h, e: extLst.h, x } : { s: pres.z, e: pres.z, x: '<p:extLst>' + x + '</p:extLst>' });
    }
    const shows = kid(pres, 'p:custShowLst');
    if (!same(d.customShows, base.customShows) || (gone.size && shows)) {
      const x = d.customShows.map((c, k) => { const l = (c.slides || []).filter((id) => ridOf.has(id)); return l.length ? '<p:custShow name="' + esc(c.name || 'Personalizada ' + (k + 1)) + '" id="' + k + '"><p:sldLst>' + l.map((id) => '<p:sld r:id="' + ridOf.get(id) + '"/>').join('') + '</p:sldLst></p:custShow>' : ''; }).join('');
      const at = shows ? shows.s : lateAt();
      edits.push({ s: at, e: shows ? shows.e : at, x: x ? '<p:custShowLst>' + x + '</p:custShowLst>' : '' });
    }
    if ((d.firstNum || 1) !== (base.firstNum || 1)) edits.push({ s: pres.s, e: pres.h, x: setAttrs(presText.slice(pres.s, pres.h), { firstSlideNum: d.firstNum && d.firstNum !== 1 ? d.firstNum : null }) });
    if (edits.length) put(org.presPath, splice(presText, 0, presText.length, edits));

    if (authors && authors.size) {
      const p = authorsRel ? presRels.path(authorsRel) : 'ppt/commentAuthors.xml';
      put(p, OUT.authorsXml(authors), authorsRel ? null : CT.cmAuthors);
      if (!authorsRel) presRels.add(RT.cmAuthors, p);
    }
    const opt = (s) => ['loop', 'kiosk', 'useTimings', 'noAnim'].map((k) => (s || {})[k]);
    const ppRel = presRels.list.find((r) => kindOf(r) === 'presProps');
    if (!same(opt(d.show), opt(base.show)) && ppRel) {
      const p = presRels.path(ppRel), t = await textOf(p), rt = X.find(X.parse(t), 'p:presentationPr'), sp = kid(rt, 'p:showPr'), h = d.show;
      const at = { loop: h.loop ? '1' : null, showAnimation: h.noAnim ? '0' : null, useTimings: h.useTimings === false ? '0' : null };
      const mode = sp && els(sp).find((n) => /^p:(present|browse|kiosk)$/.test(n.n));
      const own = !sp ? '' : els(sp).filter((n) => n !== mode).map((n) => raw(t, n)).join('');
      const head = sp ? setAttrs(t.slice(sp.s, sp.h), at).replace(/\s*\/?>$/, '>') : tag('p:showPr', at).replace(/\/>$/, '>');
      const x = head + (h.kiosk ? '<p:kiosk/>' : mode && mode.n !== 'p:kiosk' ? raw(t, mode) : '<p:present/>') + (own || '<p:sldAll/>') + '</p:showPr>';
      put(p, sp ? splice(t, 0, t.length, [{ s: sp.s, e: sp.e, x }]) : splice(t, 0, t.length, [{ s: rt.s, e: rt.e, x: withInner(t, rt, x + inner(t, rt)) }]));
    }
    // colores y fuentes del tema
    if (!same([d.theme.colors, d.theme.fonts], [base.theme.colors, base.theme.fonts])) {
      const doc = X.parse(themeText), g = OUT.themeXml(d.theme), gd = X.parse(g), list = [];
      if (!same(d.theme.colors, base.theme.colors)) { const a = X.find(doc, 'a:clrScheme'); list.push({ s: a.s, e: a.e, x: raw(g, X.find(gd, 'a:clrScheme')) }); }
      for (const [k, t] of [['mj', 'a:majorFont'], ['mn', 'a:minorFont']]) if (d.theme.fonts[k] !== base.theme.fonts[k]) { const l = kid(X.find(doc, t), 'a:latin'); list.push({ s: l.s, e: l.e, x: '<a:latin typeface="' + esc(d.theme.fonts[k]) + '"/>' }); }
      put(org.theme, splice(themeText, 0, themeText.length, list));
    }
    // propiedades del documento
    const coreName = [...files.keys()].find((n) => /^docProps\/core\.xml$/i.test(n));
    if (coreName) {
      let t = await textOf(coreName);
      const doc = X.parse(t), rt = X.root(doc), list = [];
      const set = (n, v) => { const k = X.find(doc, n); if (k) list.push({ s: k.s, e: k.e, x: withInner(t, k, esc(v)) }); else if (v) list.push({ s: rt.z, e: rt.z, x: '<' + n + (/^dc:/.test(n) && !/xmlns:dc=/.test(t) ? ' xmlns:dc="http://purl.org/dc/elements/1.1/"' : '') + '>' + esc(v) + '</' + n + '>' }); };
      if (d.title !== base.title) set('dc:title', d.title);
      for (const [k, n] of [['subject', 'dc:subject'], ['author', 'dc:creator'], ['keywords', 'cp:keywords']]) if ((d.props[k] || '') !== (base.props[k] || '')) set(n, d.props[k] || '');
      if (X.find(doc, 'dcterms:modified')) set('dcterms:modified', new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'));
      if (list.length) put(coreName, splice(t, 0, t.length, list));
    }
    if (kind !== kindIn) {
      over.set('/' + org.presPath, OUT.MAIN[kind]);
      presRels.drop((r) => kindOf(r) === 'vbaProject');
    }
    put(relsPath(org.presPath), presRels.xml());
    for (const f of added) files.set(f.name, f);

    // ------------------------------------------------------------ partes que ya no usa nadie y tipos de contenido
    async function reach(names, text) {
      const lower = new Map(names.map((n) => [n.toLowerCase(), n])), seen = new Set(), todo = [''];
      while (todo.length) {
        const p = todo.pop(), rn = lower.get(relsPath(p).toLowerCase());
        if (!rn) continue;
        const r = new OldRels(p, await text(rn));
        for (const x of r.list) { const t = !x.external && lower.get(r.path(x).toLowerCase()); if (t && !seen.has(t)) { seen.add(t); todo.push(t); } }
      }
      return seen;
    }
    const before = await reach(z.names(), (n) => z.text(n)), now = await reach([...files.keys()], textOf);
    for (const n of before) if (!now.has(n)) { files.delete(n); files.delete(relsPath(n)); }
    let types = await z.text('[Content_Types].xml');
    types = types.replace(/<(?:\w+:)?Override\b[^>]*?\/>/g, (m) => { const p = decodeURIComponent((/PartName="\/?([^"]*)"/.exec(m) || [0, ''])[1]); return over.has('/' + p) || !files.has(p) && ![...files.keys()].some((n) => n.toLowerCase() === p.toLowerCase()) ? '' : m; });
    const defs = new Set(X.findAll(typesDoc, 'ct:Default').map((n) => String(attr(n, 'Extension')).toLowerCase()));
    let extra = '';
    for (const [e, m] of pkg.defaults) if (!defs.has(e)) extra += '<Default Extension="' + e + '" ContentType="' + m + '"/>';
    for (const [p, t] of over) if (files.has(p.slice(1))) extra += '<Override PartName="' + p + '" ContentType="' + t + '"/>';
    if (extra) types = types.replace(/<\/(?:\w+:)?Types>\s*$/, (m) => extra + m);
    files.delete('[Content_Types].xml');
    const blob = await PR.zip.zip([{ name: '[Content_Types].xml', data: types }, ...files.values()], OUT.ZIP_MIME[kind] || 'application/vnd.ms-powerpoint.presentation.macroEnabled.12');
    if (opts.onWarnings && warnings.length) opts.onWarnings(warnings);
    return { blob, losses: [...losses] };
  }

  // escribe la presentación: sobre el paquete original si lo hay, o completa -> {blob, losses, full}
  async function save(d, org, opts) {
    if (org) {
      const r = await patch(d, org, opts);
      if (!r.full) return r;
      return { blob: await P.write(d, opts), losses: r.losses, full: true };
    }
    return { blob: await P.write(d, opts), losses: [], full: true };
  }
  Object.assign(PR.pptx, { patch, save, LOSS });
})(typeof window !== 'undefined' ? window : globalThis);

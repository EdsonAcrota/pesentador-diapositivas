/* Asistente de IA de las presentaciones, con la clave de API de cada persona (Claude, de Anthropic), con un
   modelo local de Ollama o con otros proveedores compatibles con la API de OpenAI (la misma capa de conexión
   que el procesador de texto: si ya lo configuraste allí, se aprovecha). Crea presentaciones a partir de un
   tema o de un documento, escribe diapositivas, agendas, resúmenes, cuestionarios y notas del orador,
   reescribe y traduce el texto conservando el formato, propone títulos, describe imágenes, elige el diseño y
   aconseja al orador. Panel lateral con conversación sobre la presentación. Todo se puede deshacer (Ctrl+Z).
   La presentación no sale del equipo hasta que se pide algo al asistente. */
(function () {
  'use strict';
  const PR = window.PR;
  const ui = PR.ui, h = ui.h, O = PR.ops, T = PR.text, TH = PR.themes;
  const A = () => PR.app, TE = () => PR.textedit, P = () => PR.panels;
  const C = (PR.cmds = PR.cmds || {});
  const STORE = 'pr.ai', KEY_SESSION = 'pr.ai.key';
  // configuración del asistente del procesador de texto (mismo formato): se usa si aquí todavía no hay ninguna
  const SHARED = 'pt.ai', SHARED_KEY = 'pt.ai.key';
  const API_VERSION = '2026-10-21';
  const MODELS = [
    ['claude-opus-5-5', 'Claude Opus 5.5 (recomendado)'],
    ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (más rápido)'],
    ['claude-haiku-5-5', 'Claude Haiku 5.5 (el más económico)'],
    ['claude-fable-5-2', 'Claude Fable 5.2 (el más capaz)'],
  ];
  // modelos que admiten el reintento automático con otro modelo si el primero rechaza la petición
  const FALLBACK = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']);
  const DEF = { provider: 'anthropic', key: '', model: 'claude-opus-5-5', effort: 'medium', remember: true, base: 'https://api.anthropic.com', ollama: 'http://localhost:11434', ollamaModel: 'llama3.2', compat: {} };
  // proveedores con la API de chat compatible con la de OpenAI (admiten llamadas directas desde el navegador)
  const COMPAT = [
    { id: 'openai', name: 'OpenAI (ChatGPT)', base: 'https://api.openai.com/v1', keys: 'platform.openai.com/api-keys', ex: 'el modelo GPT que prefieras' },
    { id: 'gemini', name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'aistudio.google.com/apikey', ex: 'un modelo gemini-…' },
    { id: 'mistral', name: 'Mistral AI', base: 'https://api.mistral.ai/v1', keys: 'console.mistral.ai', ex: 'mistral-large-latest' },
    { id: 'deepseek', name: 'DeepSeek', base: 'https://api.deepseek.com', keys: 'platform.deepseek.com', ex: 'deepseek-chat' },
    { id: 'groq', name: 'Groq (muy rápido)', base: 'https://api.groq.com/openai/v1', keys: 'console.groq.com/keys', ex: 'un modelo llama o qwen' },
    { id: 'openrouter', name: 'OpenRouter (cientos de modelos)', base: 'https://openrouter.ai/api/v1', keys: 'openrouter.ai/keys', ex: 'proveedor/modelo' },
    { id: 'xai', name: 'xAI (Grok)', base: 'https://api.x.ai/v1', keys: 'console.x.ai', ex: 'un modelo grok-…' },
    { id: 'together', name: 'Together AI', base: 'https://api.together.xyz/v1', keys: 'api.together.ai', ex: 'organización/modelo' },
    { id: 'perplexity', name: 'Perplexity', base: 'https://api.perplexity.ai', keys: 'perplexity.ai/settings/api', ex: 'sonar' },
    { id: 'lmstudio', name: 'LM Studio (local, sin internet)', base: 'http://localhost:1234/v1', local: true, ex: 'el modelo que tengas cargado' },
    { id: 'custom', name: 'Otro servicio compatible con OpenAI', base: '', ex: 'nombre del modelo' },
  ];

  const SYSTEM = 'Eres el asistente de un programa de presentaciones con diapositivas. Ayudas a crear y mejorar presentaciones claras y atractivas: títulos breves que expresan la idea principal, viñetas cortas, una idea por diapositiva y lenguaje sencillo. ' +
    'Responde únicamente con el resultado pedido, sin introducciones, explicaciones ni despedidas, y sin rodear la respuesta con comillas ni con bloques de código (cuando se pida JSON, escribe solo el JSON). ' +
    'Conserva el idioma del contenido salvo que se pida traducir; si no hay contenido, escribe en español. No inventes datos concretos (cifras, nombres, fechas, citas o fuentes) que no estén en el material o en la petición: si hacen falta, deja un marcador entre corchetes, como [dato] o [fuente].';
  const CHAT_SYSTEM = 'Eres el asistente de un programa de presentaciones con diapositivas. Respondes de forma breve, concreta y útil, en el idioma de la persona usuaria (por defecto, español). Puedes recibir entre etiquetas el contenido de la presentación, de una diapositiva o un texto seleccionado. ' +
    'Cuando propongas diapositivas, escríbelas con este formato: cada diapositiva empieza con «# Título», sus viñetas van con «- » (dos espacios más por cada subnivel) y, si procede, una línea «Notas: …» con lo que dirá el orador. Cuando propongas texto para una diapositiva, usa viñetas breves. ' +
    'No inventes datos concretos (cifras, nombres, fechas, citas o fuentes): si hacen falta, deja un marcador entre corchetes. Usa Markdown sencillo (negrita, cursiva y listas), sin tablas ni bloques de código salvo que se pidan.';
  const ALT_SYSTEM = 'Describes imágenes y objetos para hacer presentaciones accesibles. Respondes solo con el texto pedido.';
  const OUTLINE_SPEC = 'Formato obligatorio (Markdown), sin nada más antes ni después:\n' +
    '# Título de la diapositiva {diseño}\n- Viñeta\n  - Subviñeta (dos espacios delante)\nNotas: lo que dirá quien presenta\n\n' +
    'El diseño va entre llaves al final del título y es uno de estos: {portada} (título de la presentación; la primera viñeta es el subtítulo), {seccion} (separador de una parte; una viñeta opcional), {contenido} (título y viñetas; el más habitual), {dos} (dos columnas: separa las viñetas de cada columna con una línea «---»), {comparacion} (dos columnas con encabezado: la primera viñeta de cada columna es su encabezado; sepáralas con «---»), {cita} (la primera viñeta es la cita y la segunda, su autor), {dato} (una cifra o un dato muy destacado como título y su explicación en una viñeta), {agenda} (índice: los puntos como viñetas, sin números) o {titulo} (solo el título).';
  const KIND_LAYOUT = { portada: 'title', titulo: 'titleOnly', seccion: 'section', contenido: 'content', dos: 'two', columnas: 'two', comparacion: 'compare', cita: 'quote', dato: 'bigNumber', agenda: 'agenda', indice: 'agenda' };
  const DESIGN_LAYOUTS = ['title', 'content', 'section', 'two', 'compare', 'titleOnly', 'quote', 'bigNumber', 'agenda'];
  const LANGS = ['inglés', 'español', 'francés', 'alemán', 'italiano', 'portugués', 'catalán', 'gallego', 'euskera', 'neerlandés', 'chino', 'japonés', 'coreano', 'árabe', 'ruso'];
  const LANG_CODE = { inglés: 'en-US', español: 'es-ES', francés: 'fr-FR', alemán: 'de-DE', italiano: 'it-IT', portugués: 'pt-PT', catalán: 'ca-ES', gallego: 'gl-ES', euskera: 'eu-ES', neerlandés: 'nl-NL', chino: 'zh-CN', japonés: 'ja-JP', coreano: 'ko-KR', árabe: 'ar-SA', ruso: 'ru-RU' };
  const REWRITE = {
    improve: ['Mejorar la redacción', 'Mejora la redacción para que sea más clara, directa y adecuada para una diapositiva, sin cambiar el significado ni añadir información.'],
    formal: ['Más formal', 'Reescribe el texto con un tono más formal y profesional.'],
    simple: ['Más sencillo', 'Reescribe el texto de forma más sencilla: frases cortas, palabras comunes y sin tecnicismos innecesarios.'],
    short: ['Más corto', 'Acorta el texto aproximadamente a la mitad conservando las ideas clave; en las viñetas, menos de 10 palabras cada una.'],
    long: ['Más detallado', 'Desarrolla el texto con algo más de detalle y algún ejemplo, sin inventar datos concretos.'],
    persuasive: ['Más persuasivo', 'Reescribe el texto para que sea más persuasivo y motivador, con verbos de acción, sin exagerar ni inventar datos.'],
    bullets: ['En viñetas', 'Convierte el texto en viñetas breves (como mucho 6, de menos de 12 palabras cada una), una idea por viñeta.'],
    fix: ['Corregir ortografía y gramática', 'Corrige la ortografía, la gramática y la puntuación. Cambia solo lo imprescindible y respeta el estilo.'],
  };
  const SUGGEST = [
    ['¿Qué mejorarías de esta diapositiva?', 'slide'],
    ['Resume la presentación en tres frases', 'deck'],
    ['Propón tres títulos más claros para esta diapositiva', 'slide'],
    ['¿Qué preguntas podría hacer el público?', 'deck'],
    ['Sugiere una imagen o un gráfico para esta diapositiva', 'slide'],
    ['Escribe una diapositiva de cierre con una llamada a la acción', 'deck'],
  ];
  const PRIVACY = 'El asistente envía al proveedor que elijas solo el contenido necesario para cada petición, cuando se lo pides. Con Ollama o LM Studio todo se queda en tu equipo.';

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* almacenamiento bloqueado */ } },
    sget(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    sset(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* almacenamiento bloqueado */ } },
  };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const AS = (PR.assist = {
    cfg: null, chat: [], busy: null, ctx: 'slide', box: null, input: null, log: null,
    MODELS, COMPAT, LANGS,

    // ------------------------------------------------------------ configuración
    config() {
      if (this.cfg) return this.cfg;
      let saved = {}, shared = false;
      let raw = store.get(STORE);
      if (!raw && store.get(SHARED)) { raw = store.get(SHARED); shared = true; }
      try { saved = JSON.parse(raw || '{}') || {}; } catch (e) { saved = {}; }
      this.cfg = Object.assign({}, DEF, saved);
      this.cfg.compat = Object.assign({}, saved.compat || {});
      if (!this.cfg.remember) {
        // las claves solo se guardaron para esta sesión del navegador
        let ses = {};
        const sraw = store.sget(shared ? SHARED_KEY : KEY_SESSION) || '';
        try { ses = sraw[0] === '{' ? JSON.parse(sraw) : { key: sraw }; } catch (e) { ses = {}; }
        this.cfg.key = ses.key || '';
        for (const id in ses.compat || {}) this.cfg.compat[id] = Object.assign({}, this.cfg.compat[id], { key: ses.compat[id] });
      }
      this.cfg.shared = shared;
      return this.cfg;
    },
    saveConfig(c) {
      this.cfg = Object.assign({}, DEF, c);
      this.cfg.compat = JSON.parse(JSON.stringify(c.compat || {}));
      delete this.cfg.shared;
      const copy = JSON.parse(JSON.stringify(this.cfg));
      if (!copy.remember) {
        const ses = { key: copy.key || '', compat: {} };
        for (const id in copy.compat) { if (copy.compat[id].key) ses.compat[id] = copy.compat[id].key; delete copy.compat[id].key; }
        copy.key = '';
        store.sset(KEY_SESSION, JSON.stringify(ses));
      } else store.sset(KEY_SESSION, null);
      store.set(STORE, JSON.stringify(copy));
    },
    preset(c) { c = c || this.config(); return COMPAT.find((p) => p.id === c.provider) || null; },
    ready() {
      const c = this.config();
      if (c.provider === 'ollama') return !!c.ollamaModel;
      const pre = this.preset(c);
      if (pre) { const s = c.compat[pre.id] || {}; return !!s.model && (!!s.key || !!pre.local || pre.id === 'custom') && !!(s.base || pre.base); }
      return !!c.key;
    },
    label() {
      const c = this.config(), pre = this.preset(c);
      if (c.provider === 'ollama') return 'Ollama · ' + c.ollamaModel;
      if (pre) return pre.name.replace(/ \(.*\)$/, '') + ' · ' + ((c.compat[pre.id] || {}).model || '');
      return (MODELS.find((m) => m[0] === c.model) || [c.model, c.model])[1].replace(/ \(.*\)$/, '');
    },

    configure(then) {
      const c = Object.assign({}, this.config());
      c.compat = JSON.parse(JSON.stringify(c.compat || {}));
      const prov = h('select.inp');
      prov.append(h('option', { value: 'anthropic' }, 'Claude (Anthropic) con tu clave de API'), h('option', { value: 'ollama' }, 'Modelo local con Ollama (sin internet)'),
        h('optgroup', { label: 'Otros proveedores (API compatible con OpenAI)' }, ...COMPAT.map((p) => h('option', { value: p.id }, p.name))));
      prov.value = c.provider;
      if (prov.value !== c.provider) prov.value = 'anthropic';
      const key = h('input.inp', { type: 'password', value: c.key || '', placeholder: 'sk-ant-…', autocomplete: 'off', spellcheck: false, 'aria-label': 'Clave de API' });
      const show = h('button.btn.small', { type: 'button', onclick: () => { key.type = key.type === 'password' ? 'text' : 'password'; show.textContent = key.type === 'password' ? 'Mostrar' : 'Ocultar'; } }, 'Mostrar');
      const model = ui.select(MODELS, c.model);
      const effort = ui.select([['low', 'Bajo: respuestas más rápidas'], ['medium', 'Medio (recomendado)'], ['high', 'Alto: piensa más a fondo']], c.effort);
      const remember = ui.check('Recordar la clave en este navegador', c.remember);
      const base = h('input.inp', { type: 'text', value: c.base, spellcheck: false });
      const ourl = h('input.inp', { type: 'text', value: c.ollama, spellcheck: false });
      const omodel = h('input.inp', { type: 'text', value: c.ollamaModel, spellcheck: false, placeholder: 'llama3.1:8b, qwen2.5:7b, gemma3…', list: 'pr-ollama-models' });
      const olist = h('datalist#pr-ollama-models');
      const ostatus = h('span.muted.small');
      const loadModels = async () => {
        ostatus.textContent = 'Buscando modelos…';
        try {
          const names = await this.ollamaModels(ourl.value.trim().replace(/\/+$/, '') || DEF.ollama);
          olist.replaceChildren(...names.map((n) => h('option', { value: n })));
          ostatus.textContent = names.length ? names.length + ' modelos instalados: elige uno en la lista.' : 'No hay modelos: descarga uno con «ollama pull llama3.1:8b».';
          if (names.length && !names.includes(omodel.value)) omodel.value = names.find((n) => /^llama3/.test(n)) || names[0];
        } catch (e) { ostatus.textContent = location.protocol === 'file:' ? 'No se pudo leer la lista (página abierta como archivo: ver OLLAMA_ORIGINS).' : 'No se encontró Ollama en esa dirección.'; }
      };
      const result = h('div.ai-test.muted');
      const claudeBox = h('div.ai-cfg-group',
        ui.field('Clave de API', h('div.row', key, show), 'Créala en console.anthropic.com. Se usa solo desde este navegador para hablar con la API de Anthropic.'),
        ui.field('Modelo', model), ui.field('Esfuerzo', effort), remember,
        h('details.ai-adv', h('summary', 'Avanzado'), ui.field('Servidor de la API', base, 'Déjalo como está salvo que uses un proxy propio.')));
      const ollamaBox = h('div.ai-cfg-group',
        ui.field('Dirección de Ollama', ourl), ui.field('Modelo', h('div', omodel, olist), 'Los de 7–9 B (llama3.1:8b, qwen2.5:7b…) escriben bien en español. Si abres el programa con doble clic, Ollama necesita la variable OLLAMA_ORIGINS=*.'),
        h('div.row', h('button.btn.small', { type: 'button', onclick: loadModels }, 'Buscar modelos instalados'), ostatus));
      const ckey = h('input.inp', { type: 'password', autocomplete: 'off', spellcheck: false, 'aria-label': 'Clave de API del proveedor' });
      const cshow = h('button.btn.small', { type: 'button', onclick: () => { ckey.type = ckey.type === 'password' ? 'text' : 'password'; cshow.textContent = ckey.type === 'password' ? 'Mostrar' : 'Ocultar'; } }, 'Mostrar');
      const cmodel = h('input.inp', { type: 'text', spellcheck: false, list: 'pr-compat-models' });
      const clist = h('datalist#pr-compat-models');
      const cbase = h('input.inp', { type: 'text', spellcheck: false });
      const cstatus = h('span.muted.small');
      const keyHint = h('span.field-hint');
      const loadCompat = async () => {
        const pre = COMPAT.find((p) => p.id === prov.value);
        if (!pre) return;
        cstatus.textContent = 'Buscando modelos…';
        try {
          const names = await this.compatModels(cbase.value.trim().replace(/\/+$/, '') || pre.base, ckey.value.trim());
          clist.replaceChildren(...names.map((n) => h('option', { value: n })));
          cstatus.textContent = names.length ? names.length + ' modelos disponibles: elige uno en la lista o escribe su nombre.' : 'El servicio no devolvió modelos: escribe el nombre a mano.';
          if (names.length && !cmodel.value) cmodel.value = names[0];
        } catch (e) { cstatus.textContent = e.message; }
      };
      const compatBox = h('div.ai-cfg-group',
        ui.field('Clave de API', h('div.row', ckey, cshow)), keyHint,
        ui.field('Modelo', h('div', cmodel, clist)),
        h('div.row', h('button.btn.small', { type: 'button', onclick: loadCompat }, 'Buscar modelos disponibles'), cstatus),
        ui.field('Dirección del servicio', cbase, 'Termina en la versión de la API (…/v1). Las peticiones van a esta dirección + /chat/completions.'));
      let curCompat = null;
      // guarda lo escrito del proveedor que se deja y carga el que se elige
      const swapCompat = () => {
        if (curCompat) c.compat[curCompat] = { key: ckey.value.trim(), model: cmodel.value.trim(), base: cbase.value.trim().replace(/\/+$/, '') };
        const pre = COMPAT.find((p) => p.id === prov.value);
        curCompat = pre ? pre.id : null;
        if (!pre) return;
        const s = c.compat[pre.id] || {};
        ckey.value = s.key || ''; cmodel.value = s.model || ''; cbase.value = s.base || pre.base;
        cmodel.placeholder = 'Por ejemplo: ' + pre.ex;
        ckey.placeholder = pre.local ? 'No hace falta en un servidor local' : 'Tu clave de ' + pre.name.replace(/ \(.*\)$/, '');
        keyHint.textContent = pre.keys ? 'Consíguela en ' + pre.keys + '. Se usa solo desde este navegador para hablar con ese servicio.' : pre.local ? 'Arranca el servidor local de ' + pre.name.replace(/ \(.*\)$/, '') + ' y carga un modelo.' : 'Indica la dirección del servicio y, si la pide, su clave.';
        clist.replaceChildren(); cstatus.textContent = '';
        if (pre.local || s.key) loadCompat();
      };
      let loaded = false;
      const sync = () => {
        swapCompat();
        claudeBox.hidden = prov.value !== 'anthropic'; ollamaBox.hidden = prov.value !== 'ollama'; compatBox.hidden = !curCompat;
        if (!ollamaBox.hidden && !loaded) { loaded = true; loadModels(); }
      };
      prov.addEventListener('change', sync); sync();
      ckey.addEventListener('change', () => { if (ckey.value.trim() && !cmodel.value) loadCompat(); });
      const read = () => {
        if (curCompat) c.compat[curCompat] = { key: ckey.value.trim(), model: cmodel.value.trim(), base: cbase.value.trim().replace(/\/+$/, '') };
        return { provider: prov.value, key: key.value.trim(), model: model.value, effort: effort.value, remember: remember.input.checked, base: base.value.trim().replace(/\/+$/, '') || DEF.base, ollama: ourl.value.trim().replace(/\/+$/, '') || DEF.ollama, ollamaModel: omodel.value.trim() || DEF.ollamaModel, compat: c.compat };
      };
      const test = async () => {
        const prev = this.cfg;
        this.cfg = Object.assign({}, DEF, read());
        if (!this.ready()) { result.textContent = '✗ Falta ' + (this.preset() ? 'el modelo o la clave' : prov.value === 'ollama' ? 'el modelo' : 'la clave') + '.'; this.cfg = prev; return; }
        result.textContent = 'Probando…';
        try {
          const r = await this.complete({ prompt: 'Responde solo con la palabra: listo', effort: 'low', maxTokens: 2000 });
          result.textContent = '✓ Conexión correcta (' + (r.model || this.label()) + '): «' + r.text.trim().slice(0, 40) + '»';
        } catch (e) { result.textContent = '✗ ' + e.message; }
        this.cfg = prev;
      };
      ui.dialog({
        title: 'Asistente de IA', width: 540,
        body: h('div.ai-cfg',
          h('p.dlg-msg', PRIVACY),
          c.shared ? h('p.muted.small', 'Se ha tomado la configuración del asistente del procesador de texto. Al guardar, esta queda como propia de las presentaciones.') : null,
          ui.field('Proveedor', prov), claudeBox, ollamaBox, compatBox, h('div.row', h('button.btn.small', { type: 'button', onclick: test }, 'Probar la conexión'), result)),
        buttons: [
          { left: true, el: h('button.btn.small.danger-text', { type: 'button', onclick: () => { key.value = ''; ckey.value = ''; } }, 'Olvidar la clave') },
          { label: 'Cancelar' },
          { label: 'Guardar', primary: true, action: () => { this.saveConfig(read()); AS.paint(); if (PR.ribbon && PR.ribbon.update) PR.ribbon.update(); if (then) setTimeout(then, 0); } },
        ],
      });
    },

    // ------------------------------------------------------------ llamada al modelo
    // opts: {prompt | content, system, history [{role, content}], effort, maxTokens, signal, onText(acumulado), onThink, onStatus}
    async complete(opts) {
      const c = this.config();
      if (!this.ready()) throw new Error('Configura antes el asistente de IA (pestaña IA › Configuración).');
      if (c.provider === 'ollama') return this.callOllama(c, opts);
      if (this.preset(c)) return this.callCompat(c, opts);
      return this.callClaude(c, opts);
    },
    async callClaude(c, opts) {
      const fb = FALLBACK.has(c.model);
      const body = {
        model: c.model, max_tokens: opts.maxTokens || 64000, stream: true,
        thinking: { type: 'adaptive', display: 'summarized' },
        output_config: { effort: opts.effort || c.effort || 'medium' },
        system: opts.system || SYSTEM,
        messages: (opts.history || []).concat([{ role: 'user', content: opts.content || opts.prompt }]),
      };
      if (fb) body.fallbacks = 'default';
      const headers = { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': API_VERSION, 'anthropic-dangerous-direct-browser-access': 'true' };
      if (fb) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
      let resp;
      try { resp = await fetch((c.base || DEF.base) + '/v1/messages', { method: 'POST', headers, body: JSON.stringify(body), signal: opts.signal }); }
      catch (e) { if (e.name === 'AbortError') throw e; throw new Error('No se pudo conectar con la API de Anthropic. Comprueba la conexión a internet.'); }
      if (!resp.ok) throw new Error(await httpError(resp));
      const out = { text: '', think: '', stop: null, model: c.model, usage: {}, fellBack: false };
      for await (const { ev, data } of sse(resp)) {
        if (ev === 'error' || data.type === 'error') throw new Error(apiMessage(data.error && data.error.type, data.error && data.error.message));
        if (data.type === 'message_start' && data.message) { out.model = data.message.model || out.model; Object.assign(out.usage, data.message.usage || {}); }
        else if (data.type === 'content_block_start' && data.content_block) {
          const t = data.content_block.type;
          if (t === 'thinking' && opts.onStatus) opts.onStatus('Pensando…');
          else if (t === 'text' && opts.onStatus) opts.onStatus('Escribiendo…');
          else if (t === 'fallback') { out.fellBack = true; if (opts.onStatus) opts.onStatus('Continúa otro modelo…'); }
        } else if (data.type === 'content_block_delta' && data.delta) {
          if (data.delta.type === 'text_delta') { out.text += data.delta.text; if (opts.onText) opts.onText(out.text); }
          else if (data.delta.type === 'thinking_delta' && data.delta.thinking) { out.think += data.delta.thinking; if (opts.onThink) opts.onThink(out.think); }
        } else if (data.type === 'message_delta') {
          if (data.delta && data.delta.stop_reason) out.stop = data.delta.stop_reason;
          if (data.usage) Object.assign(out.usage, data.usage);
        }
      }
      if (out.stop === 'refusal') throw new Error('El modelo ha rechazado esta petición por sus normas de uso. Prueba a reformularla.');
      return out;
    },
    async callOllama(c, opts) {
      const messages = [{ role: 'system', content: opts.system || SYSTEM }].concat(opts.history || []);
      const content = opts.content || opts.prompt;
      if (typeof content === 'string') messages.push({ role: 'user', content });
      else messages.push({ role: 'user', content: content.filter((p) => p.type === 'text').map((p) => p.text).join('\n\n'), images: content.filter((p) => p.type === 'image' && p.source.type === 'base64').map((p) => p.source.data) });
      let resp;
      try { resp = await fetch(c.ollama + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: c.ollamaModel, messages, stream: true }), signal: opts.signal }); }
      catch (e) { if (e.name === 'AbortError') throw e; throw new Error(ollamaHelp(c)); }
      if (resp.status === 403) throw new Error(ollamaHelp(c));
      if (!resp.ok) {
        let msg = 'Ollama respondió con un error ' + resp.status + '.';
        try { const j = await resp.json(); if (j.error) msg = /not found/i.test(j.error) ? 'Ollama no tiene el modelo «' + c.ollamaModel + '». Descárgalo con «ollama pull ' + c.ollamaModel + '» o elige otro en la configuración.' : 'Ollama: ' + j.error; } catch (e) { /* sin cuerpo */ }
        throw new Error(msg);
      }
      const out = { text: '', think: '', stop: null, model: c.ollamaModel, usage: {} };
      if (opts.onStatus) opts.onStatus('Escribiendo…');
      const reader = resp.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line) continue;
          let j; try { j = JSON.parse(line); } catch (e) { continue; }
          if (j.error) throw new Error('Ollama: ' + j.error);
          if (j.message && j.message.content) { out.text += j.message.content; if (opts.onText) opts.onText(out.text); }
          if (j.done) { out.stop = j.done_reason === 'length' ? 'max_tokens' : 'end_turn'; out.usage = { input_tokens: j.prompt_eval_count, output_tokens: j.eval_count }; }
        }
      }
      return out;
    },
    // proveedores con la API de OpenAI: POST …/chat/completions con «stream», respuesta en eventos SSE
    async callCompat(c, opts) {
      const pre = this.preset(c), s = c.compat[pre.id] || {};
      const base = String(s.base || pre.base || '').replace(/\/+$/, '');
      const name = pre.name.replace(/ \(.*\)$/, '');
      const content = opts.content || opts.prompt;
      const msg = typeof content === 'string' ? content : content.map((p) => (p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image_url', image_url: { url: p.source.type === 'base64' ? 'data:' + p.source.media_type + ';base64,' + p.source.data : p.source.url } }));
      const body = { model: s.model, stream: true, messages: [{ role: 'system', content: opts.system || SYSTEM }].concat(opts.history || [], [{ role: 'user', content: msg }]) };
      const headers = { 'content-type': 'application/json' };
      if (s.key) headers.authorization = 'Bearer ' + s.key;
      let resp;
      try { resp = await fetch(base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify(body), signal: opts.signal }); }
      catch (e) { if (e.name === 'AbortError') throw e; throw new Error(pre.local ? 'No se pudo conectar con ' + name + ' en ' + base + '. ¿Está en marcha su servidor local con un modelo cargado?' : 'No se pudo conectar con ' + name + '. Comprueba la conexión a internet y la dirección del servicio.'); }
      if (!resp.ok) throw new Error(await compatError(resp, name, s.model));
      const out = { text: '', think: '', stop: null, model: s.model, usage: {} };
      if (opts.onStatus) opts.onStatus('Esperando la respuesta…');
      for await (const { data } of sse(resp)) {
        if (data.error) throw new Error(name + ': ' + (data.error.message || 'error del servicio'));
        if (data.model) out.model = data.model;
        if (data.usage) out.usage = { input_tokens: data.usage.prompt_tokens, output_tokens: data.usage.completion_tokens };
        const ch = data.choices && data.choices[0];
        if (!ch) continue;
        const d = ch.delta || ch.message || {};
        const think = d.reasoning_content || d.reasoning;
        if (think && !out.text) { out.think += think; if (opts.onThink) opts.onThink(out.think); if (opts.onStatus) opts.onStatus('Pensando…'); }
        if (d.content) { if (!out.text && opts.onStatus) opts.onStatus('Escribiendo…'); out.text += d.content; if (opts.onText) opts.onText(out.text); }
        if (ch.finish_reason) out.stop = ch.finish_reason === 'length' ? 'max_tokens' : ch.finish_reason === 'content_filter' ? 'refusal' : 'end_turn';
      }
      if (out.stop === 'refusal' && !out.text.trim()) throw new Error('El modelo ha rechazado esta petición por sus normas de uso. Prueba a reformularla.');
      return out;
    },
    // modelos disponibles en un servicio compatible con OpenAI (GET …/models)
    async compatModels(base, key) {
      let r;
      try { r = await fetch(base + '/models', { headers: key ? { authorization: 'Bearer ' + key } : {} }); }
      catch (e) { throw new Error('No se pudo conectar con el servicio para listar sus modelos.'); }
      if (r.status === 401 || r.status === 403) throw new Error(key ? 'La clave no es válida para este servicio.' : 'Escribe primero la clave de API y vuelve a buscar.');
      if (!r.ok) throw new Error('El servicio no permite listar sus modelos (' + r.status + '): escribe el nombre a mano.');
      const j = await r.json();
      const list = Array.isArray(j) ? j : j.data || j.models || [];
      return Array.from(new Set(list.map((m) => String((m && (m.id || m.name)) || '').replace(/^models\//, '')).filter((n) => n && !/embed|tts|whisper|dall-e|image|audio|moderation|realtime|transcri|rerank|guard/i.test(n)))).sort();
    },
    // texto alternativo de una imagen (data: o http:)
    async describeImage(src, signal) {
      const img = await imageSource(src);
      const content = [img, { type: 'text', text: 'Escribe el texto alternativo de esta imagen de una diapositiva para personas que usan lector de pantalla: una sola frase en español, concreta, de menos de 125 caracteres, sin empezar por «Imagen de» ni «Foto de». Si contiene texto importante, inclúyelo. Responde solo con el texto alternativo.' }];
      const r = await this.complete({ content, effort: 'low', maxTokens: 4000, system: ALT_SYSTEM, signal });
      return unquote(r.text);
    },
    // texto alternativo de cualquier objeto: las imágenes se miran; el resto se describe a partir de sus datos
    async altFor(el, signal) {
      const a = A();
      if (el.type === 'image' && el.src) {
        const url = a.deck.media(el.src);
        if (!url) throw new Error('No se encontró el archivo de la imagen.');
        return this.describeImage(url, signal);
      }
      let info;
      if (el.type === 'chart' && el.chart) {
        const ch = el.chart;
        info = 'Gráfico de tipo «' + ch.kind + '»' + (ch.title ? ' titulado «' + ch.title + '»' : '') + '. Categorías: ' + (ch.cats || []).join(', ') + '. Series: ' + (ch.series || []).map((s) => (s.n || 'Serie') + ' = ' + (s.v || []).join(', ')).join('; ') + '.';
      } else if (el.type === 'group') {
        const texts = [];
        O.walk(el.els, (e) => { if (e.tx && !T.isEmpty(e.tx.paras)) texts.push(T.plain(e.tx.paras, ' ')); });
        info = (el.smart ? 'Diagrama (SmartArt) con estos elementos, en orden: ' : 'Grupo de formas con estos textos: ') + (texts.join(' · ') || '(sin texto)');
      } else if (el.type === 'video') info = 'Vídeo' + (el.name ? ' llamado «' + el.name + '»' : '') + (el.embed ? ' insertado desde ' + el.embed : '');
      else if (el.type === 'icon') info = 'Icono «' + (el.icon || el.name || '') + '»';
      else if (el.type === 'table' && el.tbl) info = 'Tabla con estas filas: ' + el.tbl.rows.map((r) => r.cells.map((c) => (c.tx && !c.merged ? T.plain(c.tx.paras, ' ') : '')).join(' | ')).join(' / ');
      else info = O.typeName(el) + (el.shape ? ' (forma ' + el.shape + ')' : '') + (el.tx && !T.isEmpty(el.tx.paras) ? ' con el texto: ' + T.plain(el.tx.paras, ' ') : '');
      const s = a.slide();
      const prompt = 'Escribe el texto alternativo de este objeto de una diapositiva' + (O.title(s) ? ' titulada «' + O.title(s) + '»' : '') + ' para personas que usan lector de pantalla: una o dos frases en español, concretas, que transmitan la información importante (en un gráfico, la tendencia o la conclusión principal). No empieces por «Imagen de» ni «Gráfico que muestra». Responde solo con el texto.\n\n' + info.slice(0, 6000);
      const r = await this.complete({ prompt, effort: 'low', maxTokens: 4000, system: ALT_SYSTEM, signal });
      return unquote(r.text);
    },
    // consejos tras un ensayo con el entrenador de orador (los muestra el informe del modo presentación)
    async coachTips(report, transcript) {
      if (!this.ready()) throw new Error('Configura antes el asistente de IA (pestaña IA › Configuración).');
      const d = A().deck.data;
      const prompt = 'Resultado de un ensayo de la presentación:\n' + report + '\n\n<transcripcion>\n' + String(transcript || '(sin transcripción)').slice(0, 30000) + '\n</transcripcion>\n\n<presentacion>\n' + deckDigest(d, { max: 20000 }) + '\n</presentacion>\n\n' +
        'Actúa como entrenador de oratoria. Da de 4 a 6 consejos concretos y amables para mejorar la próxima vez (ritmo, muletillas, claridad, estructura y cómo enlazar las diapositivas), citando alguna frase de la transcripción si ayuda. Texto sencillo: un consejo por línea, empezando por «• ». Sin títulos ni Markdown.';
      const r = await this.complete({ prompt, effort: 'low', maxTokens: 8000 });
      return cleanAnswer(r.text).replace(/\*\*/g, '');
    },

    // ------------------------------------------------------------ panel lateral
    panel(body, opts) {
      this.box = body;
      this.paint();
      this.reopen(body, opts, true);
    },
    reopen(body, opts, fresh) {
      if (body !== this.box || !body.firstChild) { this.box = body; this.paint(); }
      opts = opts || {};
      if (opts.ask) this.send(opts.ask, opts.ctx);
      else if (opts.prompt && this.input) { this.input.value = opts.prompt; this.input.focus(); }
      else if (!fresh || opts.focus !== false) setTimeout(() => { if (this.input && this.input.isConnected) this.input.focus({ preventScroll: true }); }, 0);
    },
    sync() { this.paintCtx(); },
    leave() {
      if (this.busy) this.busy.abort();
      this.busy = null; this.box = null; this.input = null; this.log = null;
    },
    paint() {
      const body = this.box;
      if (!body || !body.isConnected) return;
      const ready = this.ready();
      const head = h('div.ai-head', ui.icon('sparkle', 16), h('span.ai-model', { title: 'Proveedor y modelo' }, ready ? this.label() : 'Sin configurar'), h('button.btn.small', { type: 'button', onclick: () => this.configure() }, ui.icon('gear', 13), ' Configurar'));
      const intro = ready ? null : h('div.ai-empty',
        h('p', 'Conecta el asistente con Claude (con tu clave de API), con un modelo local de Ollama o con otro proveedor compatible para crear y mejorar tus presentaciones.'),
        h('button.btn.primary', { type: 'button', onclick: () => this.configure() }, 'Configurar el asistente'));
      const QUICK = [
        { l: 'Crear presentación', i: 'sparkle', c: 'aiCreateDeck' },
        { l: 'Nueva diapositiva', i: 'slideNew', c: 'aiNewSlide' },
        { l: 'Reescribir', i: 'wand', menu: () => Object.keys(REWRITE).map((k) => ({ label: REWRITE[k][0], action: () => C.aiRewrite(k) })) },
        { l: 'Notas del orador', i: 'note', c: 'aiNotes' },
        { l: 'Resumen', i: 'summary', c: 'aiSummary' },
        { l: 'Agenda', i: 'agenda', c: 'aiAgenda' },
        { l: 'Cuestionario', i: 'quiz', c: 'aiQuiz' },
        { l: 'Títulos', i: 'caseAa', c: 'aiTitles' },
        { l: 'Traducir', i: 'translate', menu: () => LANGS.map((l) => ({ label: l[0].toUpperCase() + l.slice(1), action: () => C.aiTranslate(l) })) },
        { l: 'Texto alternativo', i: 'altText', c: 'aiAltText' },
        { l: 'Diseñar', i: 'designer', c: 'aiDesign' },
        { l: 'Entrenador', i: 'coach', c: 'aiCoach' },
      ];
      const acts = h('div.ai-actions', ...QUICK.map((q) => h('button.ai-act', { type: 'button', title: q.l, onclick: (e) => { if (q.menu) ui.menu(q.menu(), e.currentTarget); else C[q.c](); } }, ui.icon(q.i, 16), h('span', q.l))));
      this.log = h('div.ai-chat', { role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversación con el asistente' });
      this.ctxSel = ui.select([['slide', 'Diapositiva actual'], ['deck', 'Toda la presentación'], ['sel', 'Texto seleccionado'], ['none', 'Sin contexto']], this.ctx, (v) => { this.ctx = v; });
      this.input = h('textarea.inp.ai-in', { rows: 3, placeholder: 'Pregunta o pide algo sobre tu presentación… (Intro para enviar)', 'aria-label': 'Mensaje para el asistente' });
      this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send(this.input.value); } });
      this.sendBtn = h('button.btn.primary.small', { type: 'button', onclick: () => this.send(this.input.value) }, 'Enviar');
      this.stopBtn = h('button.btn.small', { type: 'button', hidden: true, onclick: () => { if (this.busy) this.busy.abort(); } }, ui.icon('stop', 12), ' Detener');
      const clear = h('button.btn.small', { type: 'button', title: 'Empieza una conversación nueva', onclick: () => { if (this.busy) this.busy.abort(); this.chat = []; this.paintLog(); } }, 'Nueva conversación');
      body.replaceChildren(head, intro, h('div.pp-sub', 'Acciones rápidas'), acts, h('div.pp-sub', 'Conversación'), this.log,
        h('div.ai-foot', h('label.ai-ctx', h('span.muted.small', 'Contexto:'), this.ctxSel), this.input, h('div.row.ai-btns', this.stopBtn, h('span.ai-sp'), clear, this.sendBtn)),
        h('p.muted.small.ai-privacy', PRIVACY));
      this.paintLog();
      this.paintCtx();
    },
    paintCtx() {
      const sel = this.ctxSel;
      if (!sel || !sel.isConnected) return;
      const a = A();
      if (sel.options[0]) sel.options[0].textContent = 'Diapositiva actual (' + (a.cur + 1) + ')';
      if (sel.options[2]) sel.options[2].textContent = selectedText() ? 'Texto seleccionado' : 'Texto seleccionado (no hay)';
    },
    paintBusy() {
      if (this.stopBtn) this.stopBtn.hidden = !this.busy;
      if (this.sendBtn) this.sendBtn.disabled = !!this.busy;
    },
    paintLog() {
      const log = this.log;
      if (!log || !log.isConnected) return;
      if (!this.chat.length) {
        log.replaceChildren(h('div.ai-sugg', h('div.muted.small', 'Prueba a pedir:'), ...SUGGEST.map(([t, ctx]) => h('button.ai-chip', { type: 'button', onclick: () => { this.ctx = ctx; if (this.ctxSel) this.ctxSel.value = ctx; this.send(t); } }, t))));
      } else {
        log.replaceChildren(...this.chat.map((m) => this.msgNode(m)));
        log.scrollTop = log.scrollHeight;
      }
      this.paintBusy();
    },
    msgNode(m) {
      if (m.role === 'user') return h('div.ai-msg.user', h('div.ai-bubble', m.text), m.ctxLabel ? h('div.ai-meta.muted', m.ctxLabel) : null);
      const node = h('div.ai-msg.ai');
      m.node = node;
      this.fillMsg(node, m);
      return node;
    },
    fillMsg(node, m) {
      const kids = [];
      if (m.text) kids.push(mdView(m.text));
      if (m.warn) kids.push(h('div.ai-warn.muted.small', m.warn));
      if (m.err) kids.push(h('div.ai-err', m.err));
      else if (!m.done && !m.text) kids.push(h('div.ai-status', h('span.ai-spin'), h('span', m.status || 'Conectando…')));
      if (m.done && m.text && !m.err) {
        const items = parseSlides(m.text);
        const b = (label, fn, title) => h('button.btn.small', { type: 'button', title: title || label, onclick: fn }, label);
        kids.push(h('div.ai-tools',
          items.length ? b(items.length === 1 ? 'Crear la diapositiva' : 'Crear ' + items.length + ' diapositivas', () => insertSlides(items, 'after'), 'Inserta las diapositivas después de la actual') : null,
          b('Agregar a la diapositiva', () => addTextBox(m.text), 'Agrega el texto a la diapositiva actual en un cuadro de texto'),
          b('Reemplazar la selección', () => replaceSel(m.text), 'Sustituye el texto seleccionado (o el del cuadro seleccionado)'),
          b('A las notas', () => addNotes(m.text), 'Añade el texto a las notas del orador de la diapositiva actual'),
          b('Copiar', () => copy(m.text))));
        const u = m.usage || {};
        kids.push(h('div.ai-meta.muted', (m.model || '') + (u.output_tokens ? ' · ' + ((u.input_tokens || 0) + (u.output_tokens || 0)).toLocaleString('es-ES') + ' tókenes' : '') + (m.fellBack ? ' · respondió un modelo de respaldo' : '') + (m.stopped ? ' · detenido' : '')));
      }
      node.replaceChildren(...kids);
    },
    repaintMsg(m) {
      if (!m.node || !m.node.isConnected) return;
      this.fillMsg(m.node, m);
      const log = this.log;
      if (log) log.scrollTop = log.scrollHeight;
    },
    // conversación: la petición va con el contexto elegido (diapositiva, presentación o selección)
    async send(text, ctxOverride) {
      text = String(text || '').trim();
      if (!text) return;
      if (!this.ready()) { this.configure(() => this.send(text, ctxOverride)); return; }
      if (this.busy) this.busy.abort();
      const ctx = ctxOverride || this.ctx;
      const cx = contextFor(ctx);
      const history = [];
      for (let i = 0; i + 1 < this.chat.length; i++) {
        const u = this.chat[i], r = this.chat[i + 1];
        if (u.role === 'user' && r.role === 'ai' && r.done && !r.err && r.text) { history.push({ role: 'user', content: u.text }, { role: 'assistant', content: r.text }); i++; }
      }
      const user = { role: 'user', text, ctxLabel: cx.label };
      const ans = { role: 'ai', text: '', status: 'Conectando…', done: false };
      this.chat.push(user, ans);
      if (this.input) this.input.value = '';
      this.paintLog();
      const ctrl = new AbortController();
      this.busy = ctrl;
      this.paintBusy();
      let raf = 0;
      try {
        const r = await this.complete({
          prompt: (cx.block ? cx.block + '\n\n' : '') + 'Petición: ' + text, system: CHAT_SYSTEM, history: history.slice(-12), signal: ctrl.signal, maxTokens: 16000,
          onStatus: (s) => { ans.status = s; if (!ans.text) this.repaintMsg(ans); },
          onText: (t) => { ans.text = t; if (!raf) raf = requestAnimationFrame(() => { raf = 0; this.repaintMsg(ans); }); },
        });
        ans.text = cleanAnswer(r.text); ans.model = r.model; ans.usage = r.usage; ans.fellBack = r.fellBack;
        if (!ans.text.trim()) ans.err = 'El modelo no devolvió texto.';
        if (r.stop === 'max_tokens') ans.warn = 'La respuesta se cortó por su longitud.';
      } catch (e) {
        if (e.name === 'AbortError') { ans.stopped = true; if (!ans.text) ans.err = 'Detenido.'; }
        else ans.err = e.message || String(e);
      }
      if (raf) cancelAnimationFrame(raf);
      ans.done = true;
      if (this.busy === ctrl) this.busy = null;
      this.repaintMsg(ans);
      this.paintBusy();
    },
  });

  // ================================================================ utilidades de conexión
  // por qué no conecta Ollama: al abrir el archivo con doble clic el navegador se presenta como «null»
  function ollamaHelp(c) {
    if (location.protocol === 'file:') return 'Ollama no acepta peticiones de una página abierta como archivo (doble clic). Solución: en Windows ejecuta «setx OLLAMA_ORIGINS *» en una consola, cierra Ollama desde la bandeja del sistema y vuelve a abrirlo; o abre el programa desde un servidor local.';
    return 'No se pudo conectar con Ollama en ' + c.ollama + '. Comprueba que está en marcha («ollama serve») y que la dirección es correcta.';
  }
  // modelos instalados en Ollama que sirven para escribir (sin los de «embeddings»)
  AS.ollamaModels = async function (url) {
    const r = await fetch((url || AS.config().ollama) + '/api/tags');
    if (!r.ok) throw new Error('Ollama respondió ' + r.status);
    const j = await r.json();
    return (j.models || []).map((m) => m.name).filter((n) => !/embed/i.test(n)).sort();
  };
  // eventos del flujo SSE de la API
  async function* sse(resp) {
    const reader = resp.body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        let ev = 'message', data = '';
        for (const line of chunk.split('\n')) { if (line.startsWith('event:')) ev = line.slice(6).trim(); else if (line.startsWith('data:')) data += line.slice(5).trim(); }
        if (!data || data === '[DONE]') continue;
        let json; try { json = JSON.parse(data); } catch (e) { continue; }
        yield { ev, data: json };
      }
    }
  }
  function apiMessage(type, msg) {
    switch (type) {
      case 'authentication_error': return 'La clave de API no es válida. Revísala en la configuración del asistente.';
      case 'permission_error': return 'Tu clave no tiene permiso para usar este modelo.';
      case 'not_found_error': return 'El modelo elegido no existe o no está disponible para tu cuenta.';
      case 'rate_limit_error': return 'Has alcanzado el límite de uso de la API. Espera un momento y vuelve a intentarlo.';
      case 'overloaded_error': return 'El servicio está saturado ahora mismo. Inténtalo de nuevo en unos segundos.';
      case 'request_too_large': return 'La presentación es demasiado larga para una sola petición. Prueba con menos diapositivas.';
      default: return 'La API respondió con un error' + (msg ? ': ' + msg : '.');
    }
  }
  // errores de los proveedores compatibles con OpenAI (cada uno responde con un formato algo distinto)
  async function compatError(resp, name, model) {
    let msg = '';
    try { const j = await resp.json(); const e = Array.isArray(j) ? j[0] && j[0].error : j.error; msg = (e && (e.message || e.msg)) || j.message || j.detail || (typeof e === 'string' ? e : ''); } catch (e) { /* sin cuerpo JSON */ }
    if (typeof msg !== 'string') msg = JSON.stringify(msg);
    switch (resp.status) {
      case 401: return 'La clave de API de ' + name + ' no es válida. Revísala en la configuración del asistente.';
      case 402: return name + ': no queda saldo en la cuenta.';
      case 403: return name + ': la clave no tiene permiso para usar este modelo.';
      case 404: return name + ' no encuentra el modelo «' + model + '». Usa «Buscar modelos disponibles» en la configuración.';
      case 429: return name + ': límite de uso alcanzado o sin saldo. Espera un momento y vuelve a intentarlo.';
      default: return name + ' respondió con un error ' + resp.status + (msg ? ': ' + msg.slice(0, 200) : '.');
    }
  }
  async function httpError(resp) {
    let type = '', msg = '';
    try { const j = await resp.json(); type = j.error && j.error.type; msg = j.error && j.error.message; } catch (e) { /* sin cuerpo JSON */ }
    if (!type) type = { 401: 'authentication_error', 403: 'permission_error', 404: 'not_found_error', 413: 'request_too_large', 429: 'rate_limit_error', 529: 'overloaded_error' }[resp.status] || '';
    return apiMessage(type, msg || 'código ' + resp.status);
  }
  // quita envoltorios habituales (bloque de código o comillas que rodean toda la respuesta)
  function cleanAnswer(t) {
    let s = String(t || '').trim();
    const fence = /^```(?:markdown|md|text)?\s*\n([\s\S]*?)\n```$/.exec(s);
    if (fence) s = fence[1].trim();
    return s;
  }
  const unquote = (t) => cleanAnswer(t).replace(/^["«“]|["»”]$/g, '').trim();
  // JSON de la respuesta (aunque venga dentro de un bloque de código o con texto alrededor)
  function parseJSON(text) {
    let s = String(text || '').trim();
    const fence = /```(?:json)?\s*\n([\s\S]*?)\n```/.exec(s);
    if (fence) s = fence[1].trim();
    const i = s.search(/[[{]/);
    if (i < 0) throw new Error('sin JSON');
    const j = Math.max(s.lastIndexOf(']'), s.lastIndexOf('}'));
    const raw = s.slice(i, j + 1);
    try { return JSON.parse(raw); } catch (e) { return JSON.parse(raw.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"')); }
  }
  // {número de diapositiva: texto} a partir de {"3": "…"} o de [{"n": 3, "campo": "…"}]
  function numMap(j, field) {
    const out = {};
    const val = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? x[field] || x.texto || x.text || Object.values(x).find((v) => typeof v === 'string' && v.length > 2) || '' : '');
    if (Array.isArray(j)) { for (const x of j) if (x && typeof x === 'object') { const n = parseInt(x.n != null ? x.n : x.numero != null ? x.numero : x.diapositiva != null ? x.diapositiva : x.slide, 10); const v = val(x); if (n && v) out[n] = String(v); } }
    else if (j && typeof j === 'object') { const src = j.diapositivas && typeof j.diapositivas === 'object' ? j.diapositivas : j; for (const k in src) { const n = parseInt(k, 10); const v = val(src[k]); if (n && v) out[n] = String(v); } }
    return out;
  }
  // imagen para la API: base64 (PNG, JPEG, GIF, WebP) o por dirección web; el resto (SVG…) se convierte a PNG
  async function imageSource(src) {
    const m = /^data:(image\/[\w+.-]+);base64,(.*)$/.exec(src || '');
    if (m && /^image\/(png|jpeg|gif|webp)$/.test(m[1]) && m[2].length < 6.5e6) return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
    if (/^https?:/i.test(src || '') && AS.config().provider !== 'ollama') return { type: 'image', source: { type: 'url', url: src } };
    const png = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => {
        // las imágenes muy grandes se reducen (las API limitan el tamaño)
        const k = Math.min(1, 1600 / Math.max(im.naturalWidth || 600, im.naturalHeight || 400));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round((im.naturalWidth || 600) * k)); cv.height = Math.max(1, Math.round((im.naturalHeight || 400) * k));
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
        try { res(cv.toDataURL('image/jpeg', 0.88)); } catch (e) { rej(new Error('No se pudo leer la imagen.')); }
      };
      im.onerror = () => rej(new Error('No se pudo leer la imagen.'));
      im.crossOrigin = 'anonymous'; im.src = src;
    });
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: png.split(',')[1] } };
  }

  // ================================================================ contenido de la presentación para la IA
  // resumen de una diapositiva: título, viñetas con su nivel, otros textos, tablas, imágenes y notas
  function slideDigest(d, s, i, opts) {
    opts = opts || {};
    const L = TH.layout(s.layout);
    const o = O.outline(s);
    const out = ['## Diapositiva ' + (i + 1) + (s.hidden ? ' (oculta)' : '') + (opts.layouts && L ? ' [diseño: ' + L.id + ']' : '') + ': ' + (o.title || '(sin título)')];
    for (const l of o.lines) out.push('  '.repeat(l.lvl) + '- ' + l.t);
    O.walk(s.els, (e) => {
      if (e.ph && /^(title|ctrTitle|body|subTitle)$/.test(e.ph.t)) return;
      if (e.type === 'image') out.push('[imagen' + (e.alt ? ': ' + e.alt : '') + ']');
      else if (e.type === 'chart' && e.chart) out.push('[gráfico ' + e.chart.kind + (e.chart.title ? ' «' + e.chart.title + '»' : '') + ': ' + (e.chart.series || []).slice(0, 4).map((x) => (x.n || '') + ' (' + (e.chart.cats || []).map((c, k) => c + ' ' + (x.v || [])[k]).join(', ') + ')').join('; ') + ']');
      else if (e.type === 'table' && e.tbl) out.push('[tabla]\n' + e.tbl.rows.slice(0, 20).map((r) => '| ' + r.cells.map((c) => (c.tx && !c.merged ? T.plain(c.tx.paras, ' ') : '')).join(' | ') + ' |').join('\n'));
      else if (e.type === 'video' || e.type === 'audio') out.push('[' + (e.type === 'video' ? 'vídeo' : 'audio') + (e.name ? ' ' + e.name : '') + ']');
      else if (e.tx && !T.isEmpty(e.tx.paras)) out.push(T.plain(e.tx.paras, ' / '));
    });
    if (opts.notes && s.notes && s.notes.trim()) out.push('Notas: ' + s.notes.trim().replace(/\n+/g, ' '));
    return out.join('\n');
  }
  function deckDigest(d, opts) {
    opts = opts || {};
    const max = opts.max || 60000;
    let out = '';
    for (let i = 0; i < d.slides.length; i++) {
      const part = slideDigest(d, d.slides[i], i, opts) + '\n\n';
      if (out.length + part.length > max) { out += '(… ' + (d.slides.length - i) + ' diapositivas más que no caben)\n'; break; }
      out += part;
    }
    return (d.title ? 'Título del archivo: ' + d.title + '\n' : '') + 'Diapositivas: ' + d.slides.length + '\n\n' + out.trim();
  }
  const deckEmpty = (d) => !d.slides.some((s) => O.slideText(s).trim());
  // texto del intervalo seleccionado (líneas con tabuladores para el nivel); sin selección, todo el texto
  function rangeText(paras, a, b) {
    if (a.p === b.p && a.o === b.o) return T.toLines(paras).join('\n');
    const out = [];
    for (let p = a.p; p <= b.p; p++) { const t = T.paraText(paras[p]); out.push((p === a.p ? '' : '\t'.repeat(paras[p].lvl || 0)) + t.slice(p === a.p ? a.o : 0, p === b.p ? b.o : t.length)); }
    return out.join('\n');
  }
  function selectedText() {
    const a = A();
    if (!a || !a.deck) return '';
    let tg = [];
    try { tg = TE().targets(); } catch (e) { tg = []; }
    return tg.map((x) => rangeText(x.paras, x.a, x.b)).filter((t) => t.trim()).join('\n\n');
  }
  function contextFor(ctx) {
    const a = A(), d = a.deck.data;
    if (ctx === 'deck') return { block: '<presentacion>\n' + deckDigest(d, { notes: true }) + '\n</presentacion>', label: 'Contexto: toda la presentación' };
    if (ctx === 'slide') return { block: '<diapositiva numero="' + (a.cur + 1) + '" de="' + d.slides.length + '">\n' + slideDigest(d, d.slides[a.cur], a.cur, { notes: true, layouts: true }) + '\n</diapositiva>', label: 'Contexto: diapositiva ' + (a.cur + 1) };
    if (ctx === 'sel') { const t = selectedText(); return t ? { block: '<texto>\n' + t + '\n</texto>', label: 'Contexto: texto seleccionado' } : { block: '', label: 'Sin texto seleccionado' }; }
    return { block: '', label: '' };
  }

  // ================================================================ esquema de la IA -> diapositivas
  // # Título {diseño} / - viñetas (dos espacios por nivel) / --- (otra columna) / Notas: …
  function parseSlides(text) {
    const out = [];
    let cur = null, notes = false;
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) continue;
      const hd = /^\s{0,3}#{1,3}\s+(.*)$/.exec(line);
      if (hd) {
        let title = hd[1].replace(/\*\*/g, '').trim(), kind = '';
        const m = /\s*[{[]\s*([\p{L} ]+?)\s*[}\]]\s*$/u.exec(title);
        if (m) { kind = norm(m[1]).replace(/\s+/g, ''); title = title.slice(0, m.index).trim(); }
        cur = { title: title.replace(/^diapositiva\s+\d+\s*[:.–-]\s*/i, ''), kind, cols: [[]], notes: '' };
        out.push(cur); notes = false;
        continue;
      }
      if (!cur) continue;
      const t = line.trim(), tt = t.replace(/\*\*/g, '');
      const nm = /^(?:>\s*)?(?:notas?|notes?)(?: del orador| para el orador)?\s*:\s*(.*)$/i.exec(tt);
      if (nm) { notes = true; if (nm[1]) cur.notes += (cur.notes ? '\n' : '') + nm[1].trim(); continue; }
      if (notes) { cur.notes += (cur.notes ? '\n' : '') + tt.replace(/^>\s*/, ''); continue; }
      if (/^(-{3,}|\*{3,}|_{3,}|\|\|)$/.test(t)) { cur.cols.push([]); continue; }
      const ind = /^[ \t]*/.exec(line)[0].replace(/\t/g, '  ').length;
      cur.cols[cur.cols.length - 1].push({ lvl: Math.min(4, Math.floor(ind / 2)), t: t.replace(/^([-*•+]|\d+[.)])\s+/, '') });
    }
    for (const s of out) s.cols = s.cols.filter((c, k) => c.length || k === 0);
    return out.filter((s) => s.title || s.cols.some((c) => c.length));
  }
  function layoutFor(it, first) {
    const k = it.kind && KIND_LAYOUT[it.kind];
    if (k) return k;
    const n = it.cols.reduce((x, c) => x + c.length, 0);
    if (first && n <= 2) return 'title';
    return n ? 'content' : 'titleOnly';
  }
  function twoCols(it) {
    if (it.cols.length >= 2) return [it.cols[0], [].concat(...it.cols.slice(1))];
    const lines = it.cols[0] || [];
    const tops = lines.map((l, i) => (l.lvl ? -1 : i)).filter((i) => i >= 0);
    if (tops.length < 2) return [lines, []];
    const cut = tops[Math.ceil(tops.length / 2)];
    return [lines.slice(0, cut), lines.slice(cut)];
  }
  function buildSlide(d, it, at, first) {
    const layout = layoutFor(it, first);
    const s = O.addSlide(d, layout, at);
    const all = [].concat(...it.cols);
    const flat = (ls) => ls.map((l) => ({ lvl: 0, t: l.t }));
    const title = it.title;
    switch (layout) {
      case 'title': case 'section': case 'bigNumber':
        if (title) O.setTitle(d, s, title);
        if (all.length) O.setBody(d, s, flat(all.slice(0, 2)));
        break;
      case 'two': { const [c1, c2] = twoCols(it); if (title) O.setTitle(d, s, title); O.setBody(d, s, c1, 0); O.setBody(d, s, c2, 1); break; }
      case 'compare': {
        const [c1, c2] = twoCols(it);
        if (title) O.setTitle(d, s, title);
        O.setBody(d, s, flat(c1.slice(0, 1)), 0); O.setBody(d, s, c1.slice(1), 1);
        O.setBody(d, s, flat(c2.slice(0, 1)), 2); O.setBody(d, s, c2.slice(1), 3);
        break;
      }
      case 'quote': {
        const q = all.length >= 2 ? all[0].t : title || (all[0] ? all[0].t : '');
        const au = all.length >= 2 ? all[1].t : all.length === 1 && title ? all[0].t : '';
        O.setBody(d, s, [{ lvl: 0, t: q.replace(/^[«"“]\s*|\s*[»"”]$/g, '') }], 0);
        if (au) O.setBody(d, s, [{ lvl: 0, t: '— ' + au.replace(/^[—–-]\s*/, '') }], 1);
        break;
      }
      case 'agenda': if (title) O.setTitle(d, s, title); O.setBody(d, s, flat(all)); break;
      case 'titleOnly': if (title) O.setTitle(d, s, title); break;
      default: if (title) O.setTitle(d, s, title); O.setBody(d, s, all);
    }
    if (it.notes) s.notes = it.notes.trim();
    return s;
  }
  // inserta diapositivas; where: 'after' | 'end' | 'replace' | índice. opts: {theme, label, sections, sectionName, title}
  function insertSlides(items, where, opts) {
    opts = opts || {};
    const a = A(), d = a.deck.data;
    if (!items.length) return 0;
    if (TE().active) TE().end();
    if (a.view === 'master') a.setView('normal');
    let first = null;
    a.tx(opts.label || 'Diapositivas con IA', () => {
      if (opts.theme && TH.THEMES.some((t) => t.id === opts.theme) && (!d.theme || d.theme.id !== opts.theme)) O.applyTheme(d, opts.theme);
      let at = typeof where === 'number' ? PR.clamp(where, 0, d.slides.length) : where === 'end' ? d.slides.length : where === 'replace' ? 0 : a.cur + 1;
      if (where === 'replace') { d.slides = []; d.sections = []; }
      items.forEach((it, k) => {
        const s = buildSlide(d, it, at++, where === 'replace' && k === 0);
        if (!first) first = s.id;
        if (opts.sections && it.kind === 'seccion' && it.title) O.addSection(d, at - 1, it.title);
      });
      if (opts.sectionName) { const i = d.slides.findIndex((s) => s.id === first); if (i >= 0) O.addSection(d, i, opts.sectionName); }
      if (!d.slides.length) d.slides.push(O.makeSlide(d, 'title'));
      if (where === 'replace' && opts.title && (!d.title || /sin t[ií]tulo/i.test(d.title))) d.title = opts.title.slice(0, 120);
    });
    const i = d.slides.findIndex((s) => s.id === first);
    if (i >= 0) a.setSlide(i);
    return items.length;
  }
  // diseño visual que eligió la IA («Diseño: id» antes del primer título)
  function themeOf(text) {
    const head = String(text || '').split(/\n\s{0,3}#/)[0];
    const m = /^\s*\**\s*(?:dise[ñn]o|tema)\s*\**\s*:\s*\**\s*([\p{L}\w-]+)/imu.exec(head);
    if (!m) return null;
    const id = norm(m[1]);
    const t = TH.THEMES.find((x) => x.id === id || norm(x.n) === id);
    return t ? t.id : null;
  }
  function stripTheme(text) {
    const lines = String(text || '').split('\n');
    let k = 0;
    while (k < lines.length && !/^\s{0,3}#/.test(lines[k]) && (!lines[k].trim() || /^\s*\**\s*(?:dise[ñn]o|tema)\s*\**\s*:/i.test(lines[k]))) k++;
    return lines.slice(k).join('\n').trim();
  }
  function themeList() {
    return TH.THEMES.map((t) => { let dark = false; try { dark = !!TH.build(t.id).dark; } catch (e) { dark = false; } return t.id + ' (' + t.n + (dark ? ', fondo oscuro' : '') + ')'; }).join(', ');
  }

  // ================================================================ texto con formato
  // Markdown de la IA -> líneas {lvl, t, bullet, num, head}
  function mdLines(text) {
    return cleanAnswer(text).split('\n').filter((l) => l.trim() && !/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)).map((l) => {
      const m = /^(\s*)(#{1,6}\s+|[-*•+]\s+|\d+[.)]\s+)?(.*)$/.exec(l);
      const mk = m[2] || '';
      return { lvl: Math.min(8, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), t: m[3], bullet: /^[-*•+]/.test(mk), num: /^\d/.test(mk), head: /^#/.test(mk) };
    });
  }
  // líneas -> párrafos conservando el formato que tenían (old): el del primer párrafo de cada nivel
  function toParas(lines, old, box) {
    const pick = (lvl) => (old || []).find((p) => (p.lvl || 0) === lvl) || (old || [])[0] || null;
    const out = lines.map((l) => {
      const src = pick(l.lvl);
      const pp = src ? T.pp(src) : {};
      delete pp.lvl;
      if (l.lvl) pp.lvl = l.lvl;
      if (box && (l.bullet || l.num)) { pp.bu = l.num ? { t: 'num', s: 'arabicPeriod' } : { t: 'char', ch: '•' }; pp.mar = 22 + 22 * (l.lvl || 0); pp.hang = 22; }
      const base = src && src.runs && src.runs[0] ? T.rp(src.runs[0]) : {};
      delete base.link; delete base.fld;
      const runs = T.inlineMd(l.t, base);
      if (l.head && box) runs.forEach((r) => { r.b = true; });
      return T.norm(Object.assign(pp, { runs }));
    });
    return out.length ? out : T.empty();
  }
  const tabLines = (text) => String(text || '').replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => {
    const m = /^(\t*| *)(?:[-*•–]\s+)?(.*)$/.exec(l);
    return { lvl: Math.min(8, m[1].includes('\t') ? m[1].length : Math.floor(m[1].length / 2)), t: m[2].trim() };
  });
  const mdPlain = (text) => cleanAnswer(text).split('\n').map((l) => l.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|\W)\*(?!\s)(.+?)\*/g, '$1$2').replace(/`([^`]+)`/g, '$1')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // vista de Markdown sencillo (títulos, listas, negrita, cursiva y código) sin usar HTML de la respuesta
  function mdView(text) {
    const box = h('div.ai-md');
    let list = null, tag = '';
    for (const raw of String(text || '').split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) { list = null; continue; }
      let m;
      if ((m = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(line))) { list = null; box.append(h('div.ai-h' + Math.min(3, m[1].length), inline(m[2]))); continue; }
      if ((m = /^(\s*)([-*•+]|\d+[.)])\s+(.*)$/.exec(line))) {
        const t = /\d/.test(m[2]) ? 'ol' : 'ul';
        const lvl = Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2));
        if (!list || tag !== t) { list = h(t); tag = t; box.append(list); }
        list.append(h('li' + (lvl ? '.lvl' + lvl : ''), inline(m[3])));
        continue;
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { list = null; box.append(h('hr')); continue; }
      list = null;
      box.append(h('p', inline(line.trim())));
    }
    return box;
  }
  function inline(t) {
    const out = [];
    // la cursiva no puede empezar en «**»: si no, se adelanta a la negrita (empieza un carácter antes) y la deja rota
    const re = /\*\*(.+?)\*\*|(^|[^\w*])\*(?![\s*])(.+?)\*|`([^`]+)`/g;
    let last = 0, m;
    while ((m = re.exec(t))) {
      const start = m.index + (m[2] ? m[2].length : 0);
      if (start > last) out.push(t.slice(last, start));
      out.push(m[1] != null ? h('b', m[1]) : m[3] != null ? h('i', m[3]) : h('code', m[4]));
      last = re.lastIndex;
    }
    if (last < t.length) out.push(t.slice(last));
    return out;
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(mdPlain(text)); ui.toast('Copiado.'); } catch (e) { ui.toast('No se pudo copiar.'); }
  }
  // texto de la respuesta en un cuadro de texto nuevo de la diapositiva actual
  function addTextBox(text) {
    const a = A();
    if (a.view !== 'normal' && a.view !== 'master') a.setView('normal');
    if (TE().active) TE().end();
    const W = a.deck.size.w, H = a.deck.size.h;
    const lines = mdLines(text);
    let id = null;
    a.tx('Texto del asistente', () => {
      const s = a.slide();
      const el = O.textBox(s, PR.round(W * 0.1, 2), PR.round(H * 0.24, 2), PR.round(W * 0.8, 2), '');
      el.tx.paras = toParas(lines, null, true);
      el.h = PR.round(Math.min(H * 0.7, 30 + lines.length * 26), 2);
      s.els.push(el);
      id = el.id;
    });
    if (id) a.select([id]);
  }
  // sustituye el texto seleccionado (o el de los cuadros seleccionados) por la respuesta
  function replaceSel(text) {
    const a = A(), te = TE();
    if (te.active) {
      const lines = mdLines(text);
      te.edit('Texto del asistente', (paras, x, y) => te.insertParas(paras, x, y, toParas(lines, null, false).map((p) => ({ lvl: p.lvl, runs: p.runs })), true));
      return;
    }
    const ids = a.selEls().filter((e) => e.tx && e.type === 'shape').map((e) => e.id);
    if (!ids.length) { ui.toast('Selecciona antes un texto o un cuadro de texto.'); return; }
    a.tx('Texto del asistente', () => {
      const s = a.slide();
      for (const id of ids) { const e = O.el(s, id); if (e && e.tx) e.tx.paras = toParas(mdLines(text), e.tx.paras, !e.ph); }
    });
  }
  function addNotes(text) {
    const a = A(), id = a.deck.slide(a.cur).id;
    a.tx('Notas del asistente', () => { const s = a.deck.slideById(id); if (s) s.notes = (s.notes && s.notes.trim() ? s.notes.replace(/\s+$/, '') + '\n\n' : '') + mdPlain(text); });
    ui.toast('Añadido a las notas de la diapositiva ' + (a.cur + 1) + '.');
  }

  // ================================================================ diálogos auxiliares
  // progreso de una petición, con «Cancelar»
  function progress(title, intro) {
    const ctrl = new AbortController();
    const st = h('span', 'Conectando…');
    const live = h('div.ai-live', { hidden: true });
    let finished = false;
    const close = ui.dialog({ title, width: 540, body: h('div.ai-run', intro ? h('p.muted.small', intro) : null, h('div.ai-status', h('span.ai-spin'), st), live), buttons: [{ label: 'Cancelar' }], onClose: () => { if (!finished) ctrl.abort(); } });
    return {
      signal: ctrl.signal,
      status(s) { st.textContent = s; },
      text(t) { live.hidden = false; live.textContent = t; live.scrollTop = live.scrollHeight; },
      done() { finished = true; close(); },
    };
  }
  // pide algo a la IA mostrando el progreso → texto o null (cancelado o error, que se muestra)
  async function ask(opts) {
    const pg = progress(opts.title || 'Asistente de IA', opts.intro);
    try {
      const r = await AS.complete(Object.assign({}, opts, {
        signal: pg.signal, onStatus: (s) => pg.status(s),
        onText: opts.live === false ? (t) => pg.status('Escribiendo… ' + t.length.toLocaleString('es-ES') + ' caracteres') : (t) => pg.text(t),
      }));
      pg.done();
      if (r.stop === 'max_tokens') ui.toast('La respuesta se cortó por ser demasiado larga.');
      return cleanAnswer(r.text);
    } catch (e) {
      pg.done();
      if (e.name !== 'AbortError') ui.alert(e.message || String(e), 'Asistente de IA');
      return null;
    }
  }
  async function askJSON(opts) {
    const t = await ask(Object.assign({ live: false, effort: 'low' }, opts));
    if (t == null) return null;
    try { return parseJSON(t); } catch (e) { ui.alert('La IA no devolvió la respuesta con el formato esperado. Vuelve a intentarlo (los modelos más capaces fallan menos).', 'Asistente de IA'); return null; }
  }
  const dlgOk = (title, body, ok, width) => new Promise((res) => {
    let go = false;
    ui.dialog({ title, width: width || 460, body, buttons: [{ label: 'Cancelar' }, { label: ok || 'Aceptar', primary: true, action: () => { go = true; } }], onClose: () => res(go) });
  });
  function showText(title, text, extra) {
    ui.dialog({ title, width: 620, body: h('div.ai-result', mdView(text)), buttons: [
      { left: true, el: h('button.btn.small', { type: 'button', onclick: () => copy(text) }, ui.icon('copy', 13), ' Copiar') },
      { label: 'Llevar al panel', action: () => { AS.chat.push({ role: 'user', text: title }, { role: 'ai', text, done: true }); P().open('ai'); AS.paintLog(); } },
      extra || null,
      { label: 'Cerrar', primary: true },
    ].filter(Boolean) });
  }
  // las órdenes que necesitan la IA abren antes la configuración si falta
  const need = (fn) => function (...args) {
    if (AS.ready()) return fn.apply(this, args);
    AS.configure(() => { if (AS.ready()) fn.apply(this, args); });
    return undefined;
  };
  // texto de un archivo para usarlo como material: .txt, .md, .docx, .pptx, .html, .csv…
  async function fileText(f) {
    const name = (f.name || '').toLowerCase();
    if (/\.docx$/.test(name)) return docxText(await f.arrayBuffer());
    if (/\.pptx$/.test(name)) {
      if (!PR.pptx || !PR.pptx.read) throw new Error('No se pueden leer archivos de PowerPoint.');
      const dd = await PR.pptx.read(await f.arrayBuffer());
      return dd.slides.map((s, i) => slideDigest(dd, s, i, { notes: true })).join('\n\n');
    }
    if (/\.html?$/.test(name)) {
      const doc = new DOMParser().parseFromString(await f.text(), 'text/html');
      doc.querySelectorAll('script,style,noscript').forEach((x) => x.remove());
      return (doc.body ? doc.body.textContent : '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
    }
    if (/\.(pdf|doc|ppt|xls|xlsx|odt|odp)$/.test(name)) throw new Error('Ese formato no se puede leer aquí. Usa un documento de Word (.docx), una presentación (.pptx) o texto (.txt, .md, .html).');
    return f.text();
  }
  async function docxText(buf) {
    const z = PR.zip.unzip(buf);
    const xml = await z.text('word/document.xml');
    if (!xml) throw new Error('El archivo no parece un documento de Word.');
    const X = PR.xml, root = X.root(X.parse(xml));
    const out = [];
    for (const p of X.findAll(root, 'w:p')) {
      const t = X.findAll(p, 'w:t').map(X.text).join('').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      const pPr = X.kid(p, 'w:pPr');
      const st = (X.val(pPr, 'w:pStyle') || '').toLowerCase();
      const m = /(?:heading|t[ií]?tulo|encabezado)\s*(\d)/.exec(st);
      if (m) out.push('#'.repeat(Math.min(3, +m[1])) + ' ' + t);
      else if (st === 'title' || /^t[ií]?tulo$/.test(st)) out.push('# ' + t);
      else out.push((X.find(pPr, 'w:numPr') ? '- ' : '') + t);
    }
    return out.join('\n');
  }
  const clampText = (s, n) => (s.length > n ? s.slice(0, n) + '\n(… texto recortado)' : s);

  // ================================================================ órdenes
  Object.assign(C, {
    aiPanel() { P().toggle('ai'); },
    aiSettings() { AS.configure(); },
    aiAsk(text) { P().open('ai', text ? { ask: String(text) } : {}); },

    // ---------------------------------------------------- crear una presentación
    aiCreateDeck: need((preset) => {
      const a = A(), d = a.deck.data;
      const empty = deckEmpty(d);
      const topic = h('textarea.inp.ai-topic', { rows: 4, autofocus: true, placeholder: 'Por ejemplo: «Plan de marketing digital para una librería de barrio: situación actual, objetivos, acciones por canal, presupuesto y calendario»' });
      if (typeof preset === 'string') topic.value = preset;
      let source = null;
      const srcInfo = h('div.ai-src');
      const paintSrc = () => {
        srcInfo.replaceChildren(...(source ? [ui.icon('file', 14), h('span', source.name + ' · ' + source.text.length.toLocaleString('es-ES') + ' caracteres'), h('button.btn.small', { type: 'button', onclick: () => { source = null; paintSrc(); } }, 'Quitar')] : []));
        srcInfo.hidden = !source;
      };
      const pick = h('button.btn.small', { type: 'button', onclick: async () => {
        const f = await ui.pickFile('.txt,.md,.markdown,.docx,.pptx,.html,.htm,.csv,.json,text/plain,text/markdown');
        if (!f) return;
        try { const text = await fileText(f); if (!text.trim()) ui.toast('El archivo no tiene texto.'); else source = { name: f.name, text }; } catch (e) { ui.alert(e.message || 'No se pudo leer el archivo.'); }
        paintSrc();
      } }, ui.icon('upload', 13), ' Usar un documento…');
      paintSrc();
      const count = ui.select([['auto', 'Automático'], '5', '8', '10', '12', '15', '20'], 'auto');
      const audience = ui.select(['Público general', 'Profesionales', 'Dirección', 'Clientes', 'Docentes', 'Estudiantes', 'Técnico'], 'Público general');
      const tone = ui.select(['Profesional', 'Cercano', 'Inspirador', 'Didáctico', 'Formal', 'Persuasivo'], 'Profesional');
      const lang = ui.select(LANGS.map((l) => [l, l[0].toUpperCase() + l.slice(1)]), 'español');
      const theme = ui.select([['auto', 'Que lo elija la IA'], ['keep', 'Mantener el actual'], ...TH.THEMES.map((t) => [t.id, t.n])], 'auto');
      const notes = ui.check('Escribir las notas del orador', true);
      const agenda = ui.check('Incluir una agenda', false);
      const closing = ui.check('Terminar con una diapositiva de cierre', true);
      const sections = ui.check('Organizar en secciones', false);
      const whereOpts = [['replace', 'Sustituir las diapositivas de esta presentación'], ['after', 'Después de la diapositiva actual'], ['end', 'Al final de esta presentación']];
      if (PR.files && PR.files.newDoc) whereOpts.unshift(['new', 'En una presentación nueva']);
      const where = ui.radios('aiw', whereOpts, empty ? 'replace' : PR.files && PR.files.newDoc ? 'new' : 'end');
      const o = () => ({ topic: topic.value.trim(), source, count: count.value, audience: audience.value, tone: tone.value, lang: lang.value, theme: theme.value, notes: notes.input.checked, agenda: agenda.input.checked, closing: closing.input.checked, sections: sections.input.checked, where: where.value() });
      ui.dialog({
        title: 'Crear una presentación con IA', width: 620,
        body: h('div.ai-create',
          ui.field('¿Sobre qué es la presentación?', topic),
          h('div.row', pick, h('span.muted.small', 'Opcional: la IA resume y organiza un documento tuyo (Word, PowerPoint, texto…).')), srcInfo,
          h('div.ai-grid3', ui.field('Diapositivas', count), ui.field('Público', audience), ui.field('Tono', tone), ui.field('Idioma', lang), ui.field('Diseño', theme)),
          h('div.ai-checks', notes, agenda, closing, sections),
          h('div.field-label', 'Dónde'), where),
        buttons: [{ label: 'Cancelar' }, { label: 'Generar esquema', primary: true, action: () => {
          const x = o();
          if (!x.topic && !x.source) { ui.toast('Describe el tema o elige un documento.'); topic.focus(); return false; }
          setTimeout(() => generateDeck(x), 0);
          return undefined;
        } }],
      });
    }),

    aiNewSlide: need(async (topic) => {
      const a = A(), d = a.deck.data;
      if (typeof topic !== 'string') topic = await ui.prompt('¿De qué trata la nueva diapositiva?', '', { title: 'Nueva diapositiva con IA', placeholder: 'Por ejemplo: ventajas del teletrabajo para la empresa' });
      if (!topic || !topic.trim()) return;
      const prompt = '<presentacion>\n' + deckDigest(d, { max: 20000 }) + '\n</presentacion>\n\nEscribe UNA diapositiva nueva para esta presentación, que irá después de la diapositiva ' + (a.cur + 1) + '. Tema de la diapositiva: ' + topic.trim() + '\nUsa el idioma y el estilo de la presentación, elige el diseño más adecuado e incluye notas del orador.\n' + OUTLINE_SPEC;
      const t = await ask({ title: 'Nueva diapositiva', prompt, maxTokens: 8000 });
      if (t == null) return;
      const items = parseSlides(t);
      if (!items.length) { ui.alert('La IA no devolvió una diapositiva con el formato esperado. Vuelve a intentarlo.'); return; }
      insertSlides(items.slice(0, 3), 'after', { label: 'Diapositiva con IA' });
    }),

    aiAgenda: need(async () => {
      const a = A(), d = a.deck.data;
      if (d.slides.length < 3 || deckEmpty(d)) { ui.toast('Agrega antes algunas diapositivas: la agenda se crea a partir de ellas.'); return; }
      const secs = (d.sections || []).map((s) => s.name).filter((n) => n && !/predeterminada/i.test(n));
      const prompt = '<presentacion>\n' + deckDigest(d, { max: 30000 }) + '\n</presentacion>\n' + (secs.length > 1 ? 'Secciones: ' + secs.join(' · ') + '\n' : '') +
        '\nEscribe una diapositiva de agenda {agenda} para esta presentación: de 3 a 7 puntos breves (menos de 6 palabras cada uno) que recorran sus partes principales en orden, y unas notas del orador con una o dos frases para presentar la agenda. Usa el idioma de la presentación.\n' + OUTLINE_SPEC;
      const t = await ask({ title: 'Agenda', prompt, maxTokens: 6000 });
      if (t == null) return;
      const items = parseSlides(t).slice(0, 1);
      if (!items.length) { ui.alert('La IA no devolvió la agenda con el formato esperado. Vuelve a intentarlo.'); return; }
      items[0].kind = 'agenda';
      const at = d.slides[0] && TH.layout(d.slides[0].layout).kind === 'title' ? 1 : 0;
      insertSlides(items, at, { label: 'Agenda con IA' });
    }),

    aiSummary: need(async () => {
      const a = A(), d = a.deck.data;
      if (deckEmpty(d)) { ui.toast('La presentación todavía no tiene contenido que resumir.'); return; }
      const mode = ui.radios('ais', [['slide', 'Añadir una diapositiva de resumen al final'], ['text', 'Escribir un resumen para compartir (correo, documento…)']], 'slide');
      if (!(await dlgOk('Resumen con IA', mode, 'Resumir'))) return;
      const ctx = '<presentacion>\n' + deckDigest(d, { max: 50000, notes: true }) + '\n</presentacion>\n\n';
      if (mode.value() === 'text') {
        const t = await ask({ title: 'Resumiendo…', prompt: ctx + 'Resume esta presentación para alguien que no la ha visto: un párrafo de 3 a 5 frases con el mensaje principal y, después, de 3 a 6 viñetas con las ideas clave. Usa el idioma de la presentación.', maxTokens: 6000 });
        if (t != null) showText('Resumen de la presentación', t);
        return;
      }
      const t = await ask({ title: 'Resumiendo…', prompt: ctx + 'Escribe una diapositiva de resumen {contenido} titulada «Resumen» (o «Ideas clave», en el idioma de la presentación) con las 3 a 5 ideas principales en viñetas breves, y sus notas del orador.\n' + OUTLINE_SPEC, maxTokens: 6000 });
      if (t == null) return;
      const items = parseSlides(t).slice(0, 1);
      if (!items.length) { ui.alert('La IA no devolvió el resumen con el formato esperado. Vuelve a intentarlo.'); return; }
      const last = d.slides[d.slides.length - 1];
      const closing = d.slides.length > 1 && /gracias|preguntas|\bfin\b|thank|questions|contacto|cierre/i.test(O.title(last));
      insertSlides(items, closing ? d.slides.length - 1 : 'end', { label: 'Resumen con IA' });
    }),

    aiQuiz: need(async () => {
      const a = A(), d = a.deck.data;
      if (deckEmpty(d)) { ui.toast('La presentación todavía no tiene contenido para preparar preguntas.'); return; }
      const n = ui.select(['3', '5', '8', '10'], '5');
      const kind = ui.radios('aiq', [['multi', 'Opción múltiple (A, B, C y D)'], ['tf', 'Verdadero o falso'], ['open', 'Preguntas abiertas']], 'multi');
      const answers = ui.check('Añadir al final una diapositiva con las respuestas', true);
      if (!(await dlgOk('Cuestionario con IA', h('div', ui.field('Número de preguntas', n), h('div.field-label', 'Tipo'), kind, answers, h('p.muted.small', 'Cada pregunta irá en una diapositiva, con la respuesta en las notas del orador.')), 'Crear cuestionario'))) return;
      const KIND = { multi: 'de opción múltiple con cuatro opciones (una sola correcta); escribe cada opción como viñeta empezando por «A) », «B) », «C) » y «D) »', tf: 'de verdadero o falso; escribe como viñetas «Verdadero» y «Falso»', open: 'abiertas de respuesta breve; como viñeta, una pista opcional' }[kind.value()];
      const prompt = '<presentacion>\n' + deckDigest(d, { max: 40000, notes: true }) + '\n</presentacion>\n\nCrea un cuestionario de repaso de ' + n.value + ' preguntas ' + KIND + ', basado solo en el contenido de la presentación. Empieza con una diapositiva {seccion} titulada «Cuestionario» con una viñeta breve de instrucciones. Después, cada pregunta es una diapositiva {contenido} cuyo título es la pregunta (breve) y cuyas notas dicen «Respuesta: …» con una explicación de una frase.' +
        (answers.input.checked ? ' Al final, una diapositiva {contenido} titulada «Respuestas» con una viñeta por pregunta con el formato «Pregunta 1: B) …».' : '') + ' Usa el idioma de la presentación.\n' + OUTLINE_SPEC;
      const t = await ask({ title: 'Creando el cuestionario…', prompt, maxTokens: 16000 });
      if (t == null) return;
      const items = parseSlides(t);
      if (!items.length) { ui.alert('La IA no devolvió el cuestionario con el formato esperado. Vuelve a intentarlo.'); return; }
      insertSlides(items, 'end', { label: 'Cuestionario con IA', sectionName: 'Cuestionario' });
    }),

    // ---------------------------------------------------- reescribir el texto
    aiRewrite: need(async (v) => {
      const mode = REWRITE[v] ? v : 'improve';
      const a = A(), te = TE();
      let targets = [];
      const tg = te.targets();
      if (te.active && tg.length) {
        const x = tg[0];
        const collapsed = x.a.p === x.b.p && x.a.o === x.b.o;
        targets = [{ id: x.el.id, cell: x.cell, kind: collapsed ? kindOf(x.el, x.cell) : 'selección', sel: !collapsed, text: rangeText(x.paras, x.a, x.b), editing: true }];
      } else if (tg.length) targets = tg.map((x) => ({ id: x.el.id, cell: x.cell, kind: kindOf(x.el, x.cell), text: T.toLines(x.paras).join('\n') }));
      else targets = O.bodies(a.slide()).filter((b) => !b.cell && !b.notes).map((b) => ({ id: b.el.id, cell: null, kind: kindOf(b.el), text: T.toLines(b.paras).join('\n') }));
      targets = targets.filter((x) => x.text.trim()).slice(0, 24);
      if (!targets.length) { ui.toast('No hay texto que reescribir: selecciona un texto o un cuadro con texto.'); return; }
      const prompt = 'Instrucción: ' + REWRITE[mode][1] + '\n\nAplica la instrucción a cada bloque <texto> y devuelve los mismos bloques, en el mismo orden y con las mismas etiquetas, solo con el texto nuevo. Mantén una línea por párrafo; los tabuladores al principio de una línea indican su nivel de viñeta y deben conservarse. Los títulos y subtítulos siguen siendo de una sola línea.\n\n' +
        targets.map((x, k) => '<texto id="' + (k + 1) + '" tipo="' + x.kind + '">\n' + x.text + '\n</texto>').join('\n');
      const t = await ask({ title: REWRITE[mode][0] + '…', prompt, maxTokens: 16000, effort: 'low' });
      if (t == null) return;
      const res = [];
      const re = /<texto id="(\d+)"[^>]*>\n?([\s\S]*?)\n?<\/texto>/g;
      let m;
      while ((m = re.exec(t))) res[+m[1] - 1] = m[2].replace(/^\n+|\s+$/g, '');
      if (!res.length && targets.length === 1) res[0] = t.replace(/^<texto[^>]*>|<\/texto>$/g, '').trim();
      const rows = targets.map((x, k) => ({ x, out: res[k] })).filter((r) => r.out != null && r.out.trim() && r.out.trim() !== r.x.text.trim());
      if (!rows.length) { ui.toast('La IA no propuso cambios.'); return; }
      // revisión: el texto propuesto se puede retocar antes de aplicarlo
      const areas = rows.map((r) => {
        const ta = h('textarea.inp.ai-rev-ta', { rows: Math.min(10, Math.max(2, r.out.split('\n').length + 1)), spellcheck: true });
        ta.value = r.out;
        return ta;
      });
      ui.dialog({
        title: REWRITE[mode][0], width: 640,
        body: h('div.ai-review', h('p.muted.small', 'Revisa el texto propuesto y retócalo si quieres. Los tabuladores al principio de una línea marcan el nivel de la viñeta.'),
          ...rows.map((r, k) => h('div.ai-rev-row', h('div.ai-rev-head', r.x.kind[0].toUpperCase() + r.x.kind.slice(1)), h('div.ai-rev-old', r.x.text), areas[k]))),
        buttons: [{ label: 'Cancelar' }, { label: 'Aplicar', primary: true, action: () => applyRewrite(rows.map((r, k) => Object.assign({}, r.x, { out: areas[k].value }))) }],
      });
    }),

    aiTitles: need(async () => {
      const a = A(), d = a.deck.data;
      const sel = a.slideSel && a.slideSel.size > 1 ? new Set(a.slideSel) : null;
      const list = d.slides.map((s, i) => ({ s, i })).filter((x) => O.titleEl(x.s) && (!sel || sel.has(x.s.id)) && O.slideText(x.s).trim());
      if (!list.length) { ui.toast('No hay diapositivas con título y contenido.'); return; }
      const prompt = '<presentacion>\n' + deckDigest(d, { max: 40000 }) + '\n</presentacion>\n\nPropón un título mejor para las diapositivas ' + list.map((x) => x.i + 1).join(', ') + ': claro, concreto y de menos de 8 palabras, que exprese su mensaje principal (por ejemplo, «Las ventas crecen un 12 %» en vez de «Ventas»). Mantén el idioma. La portada puede conservar el título si ya es bueno. Si un título ya es bueno, devuélvelo igual. Responde solo con JSON: {"número de diapositiva": "título", …}';
      const j = await askJSON({ title: 'Proponiendo títulos…', prompt, maxTokens: 8000 });
      if (!j) return;
      const map = numMap(j, 'titulo');
      const rows = list.map((x) => ({ x, old: O.title(x.s), neu: (map[x.i + 1] || '').replace(/\*\*/g, '').replace(/^["«“]|["»”]$/g, '').trim() })).filter((r) => r.neu && r.neu !== r.old);
      if (!rows.length) { ui.toast('La IA considera que los títulos ya son adecuados.'); return; }
      const checks = rows.map(() => h('input', { type: 'checkbox', checked: true }));
      const inputs = rows.map((r) => h('input.inp', { type: 'text', value: r.neu }));
      ui.dialog({
        title: 'Títulos propuestos', width: 680,
        body: h('div.ai-review', h('p.muted.small', 'Marca los títulos que quieres cambiar; puedes editarlos antes de aplicarlos.'),
          h('table.ai-titles', h('tr', h('th', ''), h('th', '#'), h('th', 'Título actual'), h('th', 'Propuesta')),
            ...rows.map((r, k) => h('tr', h('td', checks[k]), h('td', String(r.x.i + 1)), h('td.muted', r.old || '(sin título)'), h('td', inputs[k]))))),
        buttons: [{ label: 'Cancelar' }, { label: 'Aplicar', primary: true, action: () => {
          let n = 0;
          a.tx('Títulos con IA', () => rows.forEach((r, k) => { if (!checks[k].checked || !inputs[k].value.trim()) return; const s = a.deck.slideById(r.x.s.id); if (s) { O.setTitle(d, s, inputs[k].value.trim()); n++; } }));
          ui.toast(n ? 'Se cambiaron ' + n + (n === 1 ? ' título.' : ' títulos.') : 'No se cambió ningún título.');
        } }],
      });
    }),

    // ---------------------------------------------------- traducir conservando el formato
    aiTranslate: need(async (lang) => {
      const a = A(), d = a.deck.data;
      if (!lang) {
        const sel = ui.select(LANGS.map((l) => [l, l[0].toUpperCase() + l.slice(1)]), 'inglés');
        if (!(await dlgOk('Traducir la presentación', ui.field('Idioma', sel), 'Continuar', 360))) return;
        lang = sel.value;
      }
      const scope = ui.radios('aitr', [['all', 'Toda la presentación (' + d.slides.length + (d.slides.length === 1 ? ' diapositiva)' : ' diapositivas)')], ['cur', 'Solo la diapositiva actual']], 'all');
      const withNotes = ui.check('Traducir también las notas del orador', true);
      if (!(await dlgOk('Traducir al ' + lang, h('div', scope, withNotes, h('p.muted.small', 'Se conserva el formato del texto (negritas, colores, vínculos…). Puedes deshacer la traducción con Ctrl+Z.')), 'Traducir'))) return;
      const all = scope.value() === 'all';
      const slides = all ? d.slides.slice() : [d.slides[a.cur]];
      const segs = [];
      for (const s of slides) {
        for (const b of O.bodies(s)) {
          if (b.notes) continue;
          b.paras.forEach((p, pi) => { const sg = segOf(p); if (sg) segs.push(Object.assign(sg, { sid: s.id, el: b.el.id, cell: b.cell || null, pi })); });
        }
        if (withNotes.input.checked && s.notes && s.notes.trim()) segs.push({ sid: s.id, notes: true, text: s.notes, src: s.notes });
      }
      if (all && d.footer && d.footer.text && d.footer.text.trim()) segs.push({ footer: true, text: d.footer.text, src: d.footer.text });
      if (!segs.length) { ui.toast('No hay texto que traducir.'); return; }
      // lotes de unos 3500 caracteres
      const batches = [];
      let cur = [], size = 0;
      for (const sg of segs) { if (cur.length && (size + sg.src.length > 3500 || cur.length >= 40)) { batches.push(cur); cur = []; size = 0; } cur.push(sg); size += sg.src.length; }
      if (cur.length) batches.push(cur);
      const pg = progress('Traduciendo al ' + lang + '…');
      try {
        for (let k = 0; k < batches.length; k++) {
          const b = batches[k];
          pg.status('Traduciendo… ' + (batches.length > 1 ? 'parte ' + (k + 1) + ' de ' + batches.length : ''));
          const obj = {};
          b.forEach((sg, i) => { obj[i + 1] = sg.src; });
          const prompt = 'Traduce al ' + lang + ' los textos de este objeto JSON. Devuelve SOLO un objeto JSON con las mismas claves y sus traducciones. Conserva exactamente las etiquetas <x0>…</x0>, <x1>…</x1> rodeando el texto traducido equivalente, y conserva los números, los símbolos, las direcciones web, los nombres propios y los marcadores entre corchetes. Si un texto ya está en ' + lang + ', devuélvelo igual.\n\n' + JSON.stringify(obj);
          const r = await AS.complete({ prompt, effort: 'low', maxTokens: 32000, signal: pg.signal, onText: (t) => pg.status('Traduciendo… ' + (batches.length > 1 ? 'parte ' + (k + 1) + ' de ' + batches.length + ' · ' : '') + t.length.toLocaleString('es-ES') + ' caracteres') });
          const j = parseJSON(r.text);
          const map = Array.isArray(j) ? j.reduce((o, v, i) => { o[i + 1] = v; return o; }, {}) : j;
          b.forEach((sg, i) => { const v = map[i + 1] != null ? map[i + 1] : map[String(i + 1)]; if (typeof v === 'string' && v.trim()) sg.out = v; });
        }
      } catch (e) {
        pg.done();
        if (e.name !== 'AbortError') ui.alert(e.message === 'sin JSON' || e instanceof SyntaxError ? 'La IA no devolvió la traducción con el formato esperado. Vuelve a intentarlo.' : e.message || String(e), 'Asistente de IA');
        return;
      }
      pg.done();
      let done = 0, skipped = 0;
      if (TE().active) TE().end();
      a.tx('Traducir al ' + lang, () => {
        for (const sg of segs) {
          if (sg.out == null) continue;
          if (sg.footer) { if (d.footer.text === sg.text) { d.footer.text = sg.out; done++; } continue; }
          const s = a.deck.slideById(sg.sid);
          if (!s) { skipped++; continue; }
          if (sg.notes) { if (s.notes === sg.text) { s.notes = sg.out; done++; } else skipped++; continue; }
          const el = O.el(s, sg.el);
          const c = el && sg.cell && el.tbl ? el.tbl.rows[sg.cell[0]] && el.tbl.rows[sg.cell[0]].cells[sg.cell[1]] : null;
          const paras = sg.cell ? c && c.tx && c.tx.paras : el && el.tx && el.tx.paras;
          const p = paras && paras[sg.pi];
          if (!p || T.paraText(p) !== sg.text) { skipped++; continue; }
          setParaText(p, sg.out, sg.tagged);
          done++;
        }
        if (all && d.show && LANG_CODE[lang]) d.show.lang = LANG_CODE[lang];
      });
      const missing = segs.filter((s) => s.out == null).length;
      ui.toast('Traducción terminada: ' + done + ' textos' + (missing + skipped ? ' (' + (missing + skipped) + ' sin cambiar)' : '') + '. Ctrl+Z para deshacer.', 5000);
    }),

    // ---------------------------------------------------- texto alternativo
    aiAltText: need(async () => {
      const a = A(), d = a.deck.data;
      const ok = (e) => ['image', 'chart', 'video', 'icon'].includes(e.type) || (e.type === 'group' && e.smart);
      let list = a.selEls().filter(ok).map((el) => ({ el, sid: a.slide().id, i: a.cur }));
      if (!list.length) d.slides.forEach((s, i) => O.walk(s.els, (e) => { if (e.type === 'image' && !e.decor && !(e.alt && e.alt.trim())) list.push({ el: e, sid: s.id, i }); }));
      if (!list.length) { ui.toast('Todas las imágenes tienen ya texto alternativo. Selecciona una para volver a describirla.'); return; }
      if (list.length > 40) { ui.toast('Se describirán las 40 primeras imágenes.'); list = list.slice(0, 40); }
      const pg = progress('Texto alternativo');
      try {
        for (let k = 0; k < list.length; k++) {
          pg.status('Describiendo ' + (list.length > 1 ? 'el objeto ' + (k + 1) + ' de ' + list.length : 'el objeto') + '…');
          list[k].alt = await AS.altFor(list[k].el, pg.signal);
        }
      } catch (e) {
        pg.done();
        if (e.name !== 'AbortError') ui.alert(e.message || String(e), 'Asistente de IA');
        if (!list.some((x) => x.alt)) return;
      }
      pg.done();
      list = list.filter((x) => x.alt);
      const checks = list.map(() => h('input', { type: 'checkbox', checked: true }));
      const areas = list.map((x) => { const ta = h('textarea.inp', { rows: 2 }); ta.value = x.alt; return ta; });
      const thumb = (x) => {
        if (x.el.type === 'image' && x.el.src) return h('img.ai-alt-img', { src: a.deck.media(x.el.src), alt: '' });
        return h('div.ai-alt-img', ui.icon(x.el.type === 'chart' ? 'chart' : x.el.type === 'video' ? 'video' : x.el.type === 'group' ? 'smartart' : 'image', 26));
      };
      ui.dialog({
        title: 'Texto alternativo propuesto', width: 640,
        body: h('div.ai-review', h('p.muted.small', 'Revisa las descripciones antes de aplicarlas: la IA puede equivocarse con el contexto.'),
          ...list.map((x, k) => h('div.ai-alt-row', checks[k], thumb(x), h('div.ai-alt-txt', h('div.muted.small', 'Diapositiva ' + (x.i + 1) + ' · ' + (x.el.name || O.typeName(x.el))), areas[k])))),
        buttons: [{ label: 'Cancelar' }, { label: 'Aplicar', primary: true, action: () => {
          let n = 0;
          a.tx('Texto alternativo con IA', () => list.forEach((x, k) => {
            if (!checks[k].checked || !areas[k].value.trim()) return;
            const s = a.deck.slideById(x.sid), el = s && O.el(s, x.el.id);
            if (el) { el.alt = areas[k].value.trim(); delete el.decor; n++; }
          }));
          ui.toast(n + (n === 1 ? ' descripción aplicada.' : ' descripciones aplicadas.'));
        } }],
      });
    }),

    // ---------------------------------------------------- notas del orador
    aiNotes: need(async () => {
      const a = A(), d = a.deck.data;
      if (deckEmpty(d)) { ui.toast('Agrega antes contenido a las diapositivas.'); return; }
      const scope = ui.radios('ain', [['cur', 'Diapositiva actual (' + (a.cur + 1) + ')'], ['empty', 'Las diapositivas que no tienen notas'], ['all', 'Todas las diapositivas (sustituye sus notas)']], 'cur');
      const len = ui.select([['short', 'Breves (2–3 frases)'], ['mid', 'Normales (4–6 frases)'], ['long', 'Guion completo']], 'mid');
      const tone = ui.select(['Natural', 'Profesional', 'Cercano', 'Inspirador', 'Didáctico'], 'Natural');
      if (!(await dlgOk('Notas del orador con IA', h('div', h('div.field-label', 'Escribir las notas de'), scope, h('div.ai-grid2', ui.field('Extensión', len), ui.field('Tono', tone))), 'Escribir notas'))) return;
      const sc = scope.value();
      const ids = (sc === 'cur' ? [d.slides[a.cur]] : d.slides.filter((s) => sc === 'all' || !(s.notes || '').trim())).map((s) => s.id);
      if (!ids.length) { ui.toast('Todas las diapositivas tienen ya notas.'); return; }
      const LEN = { short: 'de 2 a 3 frases', mid: 'de 4 a 6 frases', long: 'un guion completo de uno o dos párrafos, tal como se diría en voz alta' }[len.value];
      const ctx = deckDigest(d, { max: 24000 });
      const groups = [];
      for (let i = 0; i < ids.length; i += 8) groups.push(ids.slice(i, i + 8));
      const out = {};
      const pg = progress('Notas del orador');
      try {
        for (let g = 0; g < groups.length; g++) {
          const idx = groups[g].map((id) => d.slides.findIndex((s) => s.id === id));
          pg.status('Escribiendo las notas…' + (groups.length > 1 ? ' parte ' + (g + 1) + ' de ' + groups.length : ''));
          const prompt = '<presentacion>\n' + ctx + '\n</presentacion>\n\n' + idx.map((i) => '<diapositiva n="' + (i + 1) + '">\n' + slideDigest(d, d.slides[i], i, { notes: true }) + '\n</diapositiva>').join('\n') +
            '\n\nEscribe las notas del orador de las diapositivas ' + idx.map((i) => i + 1).join(', ') + ': lo que dirá quien presenta, ' + LEN + ', en tono ' + tone.value.toLowerCase() + ', en primera persona, sin repetir literalmente el texto de la diapositiva y enlazando con la siguiente cuando tenga sentido. Usa el idioma de la presentación. Responde solo con JSON: {"número de diapositiva": "notas", …}';
          const r = await AS.complete({ prompt, effort: 'low', maxTokens: 24000, signal: pg.signal, onText: (t) => pg.status('Escribiendo las notas…' + (groups.length > 1 ? ' parte ' + (g + 1) + ' de ' + groups.length + ' ·' : '') + ' ' + t.length.toLocaleString('es-ES') + ' caracteres') });
          Object.assign(out, numMap(parseJSON(r.text), 'notas'));
        }
      } catch (e) {
        pg.done();
        if (e.name !== 'AbortError') ui.alert(e.message === 'sin JSON' || e instanceof SyntaxError ? 'La IA no devolvió las notas con el formato esperado. Vuelve a intentarlo.' : e.message || String(e), 'Asistente de IA');
        if (!Object.keys(out).length) return;
      }
      pg.done();
      let n = 0;
      a.tx('Notas del orador con IA', () => ids.forEach((id) => {
        const s = a.deck.slideById(id), i = d.slides.indexOf(s);
        const v = out[i + 1];
        if (s && v && v.trim()) { s.notes = mdPlain(v); n++; }
      }));
      if (n && a.prefs && !a.prefs.notes) a.run('toggleNotes');
      ui.toast(n ? 'Notas escritas en ' + n + (n === 1 ? ' diapositiva' : ' diapositivas') + '. Ctrl+Z para deshacer.' : 'La IA no devolvió notas.', 4500);
    }),

    // ---------------------------------------------------- entrenador y revisión
    aiCoach() {
      let close = null;
      const card = (icon, title, desc, fn) => h('button.ai-card', { type: 'button', onclick: () => { if (close) close(); fn(); } }, ui.icon(icon, 24), h('div', h('b', title), h('div.muted.small', desc)));
      close = ui.dialog({
        title: 'Entrenador de orador', width: 520,
        body: h('div.ai-cards',
          card('mic', 'Ensayar con el entrenador', 'Presenta en voz alta: mide tu ritmo, las muletillas y si lees las diapositivas, y al final te da un informe (necesita micrófono; funciona mejor en Chrome o Edge).', () => PR.show.start(0, { coach: true })),
          card('coach', 'Revisar la presentación con IA', 'La IA revisa el contenido y te aconseja cómo presentarlo: estructura, claridad, duración y preguntas que podría hacer el público.', () => need(reviewDeck)())),
        buttons: [{ label: 'Cerrar' }],
      });
    },

    // ---------------------------------------------------- diseño
    aiDesign: need(async () => {
      const a = A(), d = a.deck.data;
      if (TE().active) TE().end();
      const prompt = '<presentacion>\n' + deckDigest(d, { max: 30000, layouts: true }) + '\n</presentacion>\n\nTema actual: ' + (d.theme && d.theme.id) + '. Elige el tema visual más adecuado para el contenido y el público probable de esta presentación y, para cada diapositiva cuyo diseño actual no sea el mejor, la distribución que mejor le encaja.\n' +
        'Temas: ' + themeList() + '\nCombinaciones de colores (opcional): ' + TH.COLORS.map((c) => c.id).join(', ') + '\nFuentes (opcional): ' + TH.FONTS.map((f) => f.id).join(', ') + '\nDistribuciones: ' + DESIGN_LAYOUTS.map((id) => id + ' (' + TH.layout(id).n + ')').join(', ') +
        '\nCambia la distribución solo si mejora claramente: dos listas o una comparación → two o compare; una cifra destacada → bigNumber; una cita → quote; el inicio de una parte → section; un índice → agenda. La primera diapositiva suele ser title.\nResponde solo con JSON: {"tema": "id", "colores": "id o null", "fuentes": "id o null", "motivo": "una frase", "diapositivas": [{"n": número, "diseño": "id", "motivo": "frase breve"}]}';
      const j = await askJSON({ title: 'Diseñando con IA…', prompt, maxTokens: 8000 });
      if (!j || typeof j !== 'object') return;
      const themeId = TH.THEMES.some((t) => t.id === j.tema) ? j.tema : null;
      const colors = TH.COLORS.some((c) => c.id === j.colores) ? j.colores : null;
      const fonts = TH.FONTS.some((f) => f.id === j.fuentes) ? j.fuentes : null;
      const changes = (Array.isArray(j.diapositivas) ? j.diapositivas : []).map((x) => ({ i: parseInt(x.n, 10) - 1, layout: x['diseño'] || x.diseno || x.layout, why: x.motivo || '' }))
        .filter((x) => d.slides[x.i] && DESIGN_LAYOUTS.includes(x.layout) && d.slides[x.i].layout !== x.layout);
      const themeChange = (themeId && themeId !== (d.theme && d.theme.id)) || colors || fonts;
      if (!themeChange && !changes.length) { ui.toast('La IA considera que el diseño actual ya es adecuado.'); return; }
      // vista previa de la diapositiva actual con el tema propuesto (sin copiar las imágenes)
      const prev = Object.assign({}, d, { theme: PR.clone(d.theme) });
      if (themeId) O.applyTheme(prev, themeId);
      if (colors) O.applyColors(prev, colors);
      if (fonts) O.applyFonts(prev, fonts);
      const thumb = (dd) => { const x = h('div.ai-thumb', { style: { width: '220px', height: PR.round(220 * dd.size.h / dd.size.w, 1) + 'px' } }); x.innerHTML = PR.render.thumb(dd, dd.slides[a.cur], 220); return x; };
      const tName = themeId ? (TH.THEMES.find((t) => t.id === themeId) || {}).n : null;
      const themeChk = ui.check('Aplicar ' + [tName ? 'el tema «' + tName + '»' : null, colors ? 'los colores «' + colors + '»' : null, fonts ? 'las fuentes «' + fonts + '»' : null].filter(Boolean).join(', '), true);
      const checks = changes.map(() => h('input', { type: 'checkbox', checked: true }));
      ui.dialog({
        title: 'Diseño propuesto por la IA', width: 640,
        body: h('div.ai-review',
          j.motivo ? h('p.ai-why', String(j.motivo)) : null,
          themeChange ? h('div.ai-design', h('div.ai-design-prev', h('div', h('div.muted.small', 'Ahora'), thumb(d)), h('div', h('div.muted.small', 'Propuesta'), thumb(prev))), themeChk) : null,
          changes.length ? h('div.pp-sub', 'Distribución de las diapositivas') : null,
          ...changes.map((x, k) => h('label.ai-chg', checks[k], h('span', h('b', 'Diapositiva ' + (x.i + 1) + ': '), TH.layout(d.slides[x.i].layout).n + ' → ' + TH.layout(x.layout).n, x.why ? h('span.muted.small', ' · ' + x.why) : null)))),
        buttons: [{ label: 'Cancelar' }, { label: 'Aplicar', primary: true, action: () => {
          a.tx('Diseño con IA', () => {
            if (themeChange && themeChk.input.checked) { if (themeId) O.applyTheme(d, themeId); if (colors) O.applyColors(d, colors); if (fonts) O.applyFonts(d, fonts); }
            changes.forEach((x, k) => { if (checks[k].checked) { const s = a.deck.slideById(d.slides[x.i] && d.slides[x.i].id); if (s) relayout(d, s, x.layout); } });
          });
          ui.toast('Diseño aplicado. Ctrl+Z para deshacer.');
        } }],
      });
    }),
  });

  // ================================================================ ayudantes de las órdenes
  function kindOf(el, cell) {
    if (cell) return 'celda de tabla';
    if (el.ph) return el.ph.t === 'title' || el.ph.t === 'ctrTitle' ? 'título' : el.ph.t === 'subTitle' ? 'subtítulo' : 'viñetas';
    return el.txb ? 'cuadro de texto' : 'texto de una forma';
  }
  function applyRewrite(list) {
    const a = A(), te = TE();
    const one = list.length === 1 && list[0].editing && te.active && te.active.id === list[0].id;
    if (one) {
      const x = list[0];
      const lines = tabLines(x.out);
      if (x.sel) te.edit('Reescribir con IA', (paras, p, q) => te.insertParas(paras, p, q, toParas(lines, null, false).map((pp) => ({ lvl: pp.lvl, runs: pp.runs })), true));
      else te.edit('Reescribir con IA', (paras) => { const np = toParas(oneLine(x, lines), paras, false); paras.splice(0, paras.length, ...np); return T.end(paras); });
      return;
    }
    if (te.active) te.end();
    a.tx('Reescribir con IA', () => {
      const s = a.slide();
      for (const x of list) {
        const el = O.el(s, x.id);
        if (!el) continue;
        let tx = el.tx;
        if (x.cell && el.tbl) { const c = el.tbl.rows[x.cell[0]] && el.tbl.rows[x.cell[0]].cells[x.cell[1]]; tx = c && c.tx; }
        if (!tx) continue;
        tx.paras = toParas(oneLine(x, tabLines(x.out)), tx.paras, false);
      }
    });
  }
  // los títulos y subtítulos quedan en una línea
  const oneLine = (x, lines) => (x.kind === 'título' || x.kind === 'subtítulo' ? [{ lvl: 0, t: lines.map((l) => l.t).join(' ') }] : lines);
  // párrafo -> texto que se envía a traducir: con varios formatos, cada tramo va entre <xN>…</xN>
  function segOf(p) {
    const runs = (p.runs || []).filter((r) => r.t.length);
    const text = T.paraText(p);
    if (!text.trim() || runs.some((r) => r.fld)) return null;
    if (runs.length <= 1 || runs.every((r) => T.same(T.rp(r), T.rp(runs[0])))) return { text, src: text, tagged: false };
    return { text, src: runs.map((r, k) => '<x' + k + '>' + r.t + '</x' + k + '>').join(''), tagged: true };
  }
  function setParaText(p, out, tagged) {
    const runs = (p.runs || []).filter((r) => r.t.length);
    const base = runs[0] ? T.rp(runs[0]) : {};
    const strip = (s) => s.replace(/<\/?x\d+>/g, '');
    if (!tagged) { p.runs = [Object.assign(base, { t: strip(out) })]; T.norm(p); return; }
    const res = [];
    const re = /<x(\d+)>([\s\S]*?)<\/x\1>/g;
    let last = 0, m, cur = base;
    while ((m = re.exec(out))) {
      if (m.index > last) res.push(Object.assign({}, cur, { t: strip(out.slice(last, m.index)) }));
      const r = runs[+m[1]];
      cur = r ? T.rp(r) : base;
      res.push(Object.assign({}, cur, { t: strip(m[2]) }));
      last = re.lastIndex;
    }
    if (last < out.length) res.push(Object.assign({}, cur, { t: strip(out.slice(last)) }));
    p.runs = res.length ? res : [Object.assign(base, { t: strip(out) })];
    T.norm(p);
  }
  // cambia la distribución; al pasar a dos columnas reparte las viñetas
  function relayout(d, s, layout) {
    if (layout === 'two' || layout === 'compare') {
      const bodies = s.els.filter((e) => e.ph && (e.ph.t === 'body' || e.ph.t === 'subTitle') && e.tx && !T.isEmpty(e.tx.paras));
      const o = O.outline(s);
      if (bodies.length === 1 && o.lines.length >= 2) {
        const [c1, c2] = twoCols({ cols: [o.lines] });
        O.setLayout(d, s, layout);
        if (layout === 'two') { O.setBody(d, s, c1, 0); O.setBody(d, s, c2, 1); }
        else {
          O.setBody(d, s, [{ lvl: 0, t: c1[0].t }], 0); O.setBody(d, s, c1.slice(1), 1);
          O.setBody(d, s, c2.length ? [{ lvl: 0, t: c2[0].t }] : [], 2); O.setBody(d, s, c2.slice(1), 3);
        }
        return;
      }
    }
    O.setLayout(d, s, layout);
  }
  // crea la presentación: esquema en directo → revisión → diapositivas
  async function generateDeck(o) {
    const n = o.count === 'auto' ? 'la adecuada para el contenido (normalmente entre 6 y 14)' : o.count;
    const prompt = 'Crea el esquema de una presentación.\n' +
      (o.topic ? 'Tema o encargo: ' + o.topic + '\n' : 'Tema: el del documento adjunto.\n') +
      (o.source ? 'Material de partida (resume y organiza su contenido; no inventes datos que no estén en él):\n<documento nombre="' + o.source.name.replace(/"/g, '') + '">\n' + clampText(o.source.text, 80000) + '\n</documento>\n' : '') +
      'Número de diapositivas: ' + n + '. Público: ' + o.audience.toLowerCase() + '. Tono: ' + o.tone.toLowerCase() + '. Idioma de las diapositivas: ' + o.lang + '.\n' +
      'La primera diapositiva es la portada {portada}, con el título de la presentación y un subtítulo como viñeta.\n' +
      (o.agenda ? 'Después de la portada, una diapositiva de agenda {agenda}.\n' : '') +
      (o.sections ? 'Organiza el contenido en 2 a 4 partes y abre cada una con una diapositiva {seccion}.\n' : '') +
      (o.closing ? 'Termina con una diapositiva de cierre (conclusiones, llamada a la acción o preguntas).\n' : '') +
      (o.notes ? 'Escribe notas del orador en cada diapositiva (de 2 a 4 frases: lo que dirá quien presenta).\n' : 'No escribas notas del orador.\n') +
      (o.theme === 'auto' ? 'En la primera línea, antes de la portada, escribe «Diseño: id» con el diseño visual más adecuado de esta lista: ' + themeList() + '.\n' : '') +
      'Reglas: títulos de menos de 8 palabras que expresen la idea de la diapositiva; como mucho 5 viñetas por diapositiva y de menos de 15 palabras cada una; varía los diseños cuando ayuden ({dos}, {comparacion}, {cita}, {dato}), pero usa {contenido} en la mayoría; no uses negrita en los títulos.\n' + OUTLINE_SPEC;
    const t = await ask({ title: 'Creando el esquema…', intro: 'La IA está escribiendo el esquema. Podrás revisarlo y cambiarlo antes de crear las diapositivas.', prompt, maxTokens: 32000, effort: o.source ? 'medium' : undefined });
    if (t == null) return;
    const picked = themeOf(t);
    const body = stripTheme(t);
    if (!parseSlides(body).length) { ui.alert('La IA no devolvió un esquema con el formato esperado. Vuelve a intentarlo.'); return; }
    const ta = h('textarea.inp.ai-outline', { rows: 18, spellcheck: true });
    ta.value = body;
    const info = h('span.muted.small');
    const upd = () => { const k = parseSlides(ta.value).length; info.textContent = k ? k + (k === 1 ? ' diapositiva' : ' diapositivas') : 'El esquema está vacío.'; };
    ta.addEventListener('input', upd);
    upd();
    const themeSel = ui.select([['keep', 'Mantener el actual'], ...TH.THEMES.map((x) => [x.id, x.n])], o.theme === 'auto' ? picked || 'keep' : o.theme);
    let close = null;
    close = ui.dialog({
      title: 'Revisa el esquema', width: 700,
      body: h('div.ai-review', h('p.muted.small', 'Puedes editar el esquema: cada «#» es una diapositiva, las líneas con «-» son sus viñetas y «Notas:» las notas del orador. Entre llaves va el diseño ({portada}, {contenido}, {dos}, {comparacion}, {cita}, {dato}, {seccion}, {agenda}).'),
        ta, h('div.row', info, h('span.ai-sp'), h('label.ai-inline', h('span', 'Diseño '), themeSel))),
      buttons: [
        { left: true, el: h('button.btn.small', { type: 'button', onclick: () => { if (close) close(); generateDeck(o); } }, 'Volver a generar') },
        { label: 'Cancelar' },
        { label: 'Crear diapositivas', primary: true, action: () => {
          const items = parseSlides(ta.value);
          if (!items.length) { ui.toast('El esquema está vacío.'); return false; }
          const th = themeSel.value === 'keep' ? null : themeSel.value;
          setTimeout(() => createDeck(items, o, th), 0);
          return undefined;
        } },
      ],
    });
  }
  async function createDeck(items, o, theme) {
    const title = items[0] && items[0].title;
    if (o.where === 'new' && PR.files && PR.files.newDoc) {
      const ok = await PR.files.newDoc(O.newDeck({ theme: theme || (A().deck.data.theme && A().deck.data.theme.id) || 'office', size: A().deck.data.size.id }));
      if (ok === false) return;
      insertSlides(items, 'replace', { title, sections: o.sections, label: 'Presentación con IA' });
    } else insertSlides(items, o.where, { theme, title, sections: o.sections && o.where === 'replace', label: 'Presentación con IA' });
    ui.toast('Se crearon ' + items.length + (items.length === 1 ? ' diapositiva' : ' diapositivas') + '. Revisa el contenido: la IA puede equivocarse.', 5000);
  }
  async function reviewDeck() {
    const d = A().deck.data;
    if (deckEmpty(d)) { ui.toast('La presentación todavía no tiene contenido que revisar.'); return; }
    const words = d.slides.map((s, i) => [i + 1, PR.countWords(O.slideText(s))]).filter((x) => x[1] > 70).map((x) => x[0]);
    const prompt = '<presentacion>\n' + deckDigest(d, { notes: true, max: 50000 }) + '\n</presentacion>\n' + (words.length ? 'Diapositivas con más de 70 palabras: ' + words.join(', ') + '.\n' : '') +
      '\nActúa como entrenador de oratoria y revisa esta presentación antes de que la presente. Escribe en el idioma de la presentación, en Markdown breve, con estos apartados: «## Lo que funciona» (2–3 puntos), «## Mejoras prioritarias» (3–6 puntos concretos citando el número de diapositiva), «## Cómo presentarla» (duración aproximada, ritmo, en qué diapositivas detenerse, cómo empezar y cómo cerrar) y «## Preguntas que podría hacer el público» (3–5, con una pista breve para responder cada una).';
    const t = await ask({ title: 'Revisando la presentación…', prompt, maxTokens: 12000 });
    if (t != null) showText('Consejos para presentar', t);
  }

  // para las pruebas y otros módulos
  AS.parseSlides = parseSlides;
  AS.insertSlides = insertSlides;
  AS.deckDigest = deckDigest;
  AS.slideDigest = slideDigest;
  AS.parseJSON = parseJSON;
  AS.numMap = numMap;
  AS.themeOf = themeOf;
  AS.stripTheme = stripTheme;
  AS.segOf = segOf;
  AS.setParaText = setParaText;
  AS.mdLines = mdLines;
  AS.toParas = toParas;
  AS.fileText = fileText;
})();

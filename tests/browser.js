/* Pruebas de la edición directa. Las ejecuta tests/browser.py en una copia temporal de la aplicación.
   Los archivos y las escrituras son reales (almacenamiento privado del navegador); el selector de archivos
   y el aviso de permiso se simulan, porque un navegador automatizado no los puede mostrar. */
window.addEventListener('load', async () => {
  const result = { checks: [] };
  const progress = document.body.appendChild(document.createElement('output'));
  const A = PR.app, F = PR.files, O = PR.ops;
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const state = () => document.getElementById('save-state').textContent;
  function check(name, got, want) {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(name + ': ' + JSON.stringify(got) + ' ≠ ' + JSON.stringify(want));
    result.checks.push(name);
    progress.textContent = name;
  }
  const message = () => { const d = document.querySelector('.dlg-back'); return d ? d.innerText : ''; };
  async function until(what, test) {
    for (let i = 0; i < 6000; i++) { if (test()) return; await wait(10); }
    throw new Error('No terminó: ' + what + ' · ' + state() + ' · ' + message());
  }
  async function press(label) {
    await until('botón ' + label, () => Array.from(document.querySelectorAll('.dlg-foot button')).some((b) => b.textContent === label));
    Array.from(document.querySelectorAll('.dlg-foot button')).find((b) => b.textContent === label).click();
  }
  const key = (k) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true }));
  const idle = () => until('guardar', () => !F.writing && !F.diskTimer && !F.changed());
  const b64 = async (h) => PR.b64(new Uint8Array(await (await h.getFile()).arrayBuffer()));
  const text = (data) => data.slides.map((s) => O.title(s));
  const onDisk = async (h) => PR.pptx.read(await (await h.getFile()).arrayBuffer());
  const own = (s) => s.els.filter((e) => !String(e.o).includes(':L'));
  function type(i, t) { A.tx('Escribir', () => { own(A.data().slides[i])[0].tx.paras[0].runs[0].t = t; }); }
  async function put(dir, name, data) {
    const h = await dir.getFileHandle(name, { create: true }), w = await h.createWritable();
    await w.write(typeof data === 'string' ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : data);
    await w.close();
    return h;
  }
  const names = async (dir) => { const out = []; for await (const k of dir.keys()) out.push(k); return out.sort(); };
  const step = +new URLSearchParams(location.search).get('step');
  result.step = step;
  try {
    await until('arranque', () => A.deck && !document.getElementById('app').hasAttribute('aria-busy'));
    localStorage.setItem('pr.welcome', '1');
    await wait(600);
    PR.ui.closePopups();
    document.querySelectorAll('.dlg-x').forEach((b) => b.click());
    let downloads = 0;
    PR.ui.download = () => { downloads++; };
    window.showDirectoryPicker = async () => { throw new Error('No se debe pedir carpeta'); };
    window.showSaveFilePicker = async () => { throw new Error('Destino inesperado'); };
    const dir = await navigator.storage.getDirectory(), name = 'Expediente.pptx';
    const h = step !== 1 ? await put(dir, name, window.fixture) : await dir.getFileHandle(name);
    const real = h.createWritable.bind(h);
    let writes = 0, asked = 0, perm = 'prompt', reply = 'granted';
    h.createWritable = (o) => { writes++; return real(o); };
    h.queryPermission = async () => perm;
    h.requestPermission = async () => { asked++; return (perm = reply); };
    window.showOpenFilePicker = async () => [h];
    const open = async () => { key('o'); await until('abrir', () => A.source && A.source.handle === h && !F.saving); };

    if (step === 0) {
      await open();
      check('Ctrl+O abre sin pedir permiso ni escribir', [asked, writes, message()], [0, 0, '']);
      check('indicador de autoguardado', state(), 'Autoguardado activo en «Expediente.pptx»');
      for (let i = 0; i < A.deck.slides.length; i++) { A.setSlide(i); await wait(60); }
      await wait(1800);
      check('mirar las diapositivas no escribe', [writes, F.changed()], [0, false]);
      type(0, 'Expediente X'); type(0, 'Expediente EDITADO');
      check('aviso de guardado pendiente', state(), 'Guardado pendiente…');
      check('protección al cerrar con cambios', window.dispatchEvent(new Event('beforeunload', { cancelable: true })), false);
      await idle();
      check('ediciones agrupadas en una escritura', [writes, asked, state()], [1, 1, 'Guardado en «Expediente.pptx»']);
      check('se puede cerrar tras guardar', window.dispatchEvent(new Event('beforeunload', { cancelable: true })), true);
      check('el mismo archivo quedó actualizado', text(await onDisk(h))[0], 'Expediente EDITADO');
      A.tx('Editar', () => {
        const [, b, c] = A.data().slides;
        own(b)[1].tx.paras[0].runs[1].t = 'muy importante';
        c.els.find((e) => e.type === 'table').tbl.rows[1].cells[1].tx.paras[0].runs[0].t = '250';
      });
      key('s');
      await idle();
      await wait(1800);
      check('Ctrl+S inmediato sin duplicar', writes, 2);
      let release;
      const gate = new Promise((res) => { release = res; });
      h.createWritable = async (o) => { writes++; if (writes === 3) await gate; return real(o); };
      type(0, 'Mientras');
      await until('tercera escritura', () => writes === 3);
      type(0, 'Expediente EDITADO');
      await wait(1800);
      check('las escrituras van en serie', writes, 3);
      release();
      await idle();
      check('lo editado durante el guardado también se guarda', [writes, asked, text(await onDisk(h))[0]], [4, 1, 'Expediente EDITADO']);
      result.saved = await b64(h);
      type(0, 'Último cambio');
      await F.open();
      check('reabrir guarda antes lo pendiente', [writes, text(A.data())[0]], [5, 'Último cambio']);
      check('un solo archivo, sin copias ni descargas', [await names(dir), downloads], [[name], 0]);
    } else if (step === 1) {
      // la página se recargó: el navegador recupera su copia, pero no el acceso al archivo
      check('tras recargar avisa de que es la copia del navegador', [!!A.source, /^Copia del navegador/.test(state())], [false, true]);
      const l = A.linked.handle;
      l.queryPermission = async () => 'prompt';
      l.requestPermission = async () => 'granted';
      key('s');
      await press('Volver a abrir');
      await until('reabrir', () => A.source && A.source.handle === l);
      type(0, 'Tras recargar');
      await idle();
      check('vuelve a guardar en el mismo archivo', text(await onDisk(h))[0], 'Tras recargar');
    } else if (step === 2) {
      await open();
      const before = await b64(h);
      reply = 'denied';
      type(0, 'Sin permiso');
      await until('denegado', () => A.source.paused);
      type(0, 'Sin permiso 2');
      await wait(2000);
      check('permiso denegado: no insiste ni escribe', [asked, writes, message(), (await b64(h)) === before], [1, 0, '', true]);
      check('permiso denegado: explica el motivo en un aviso', /No se concedió permiso.*Ctrl\+S/.test(document.body.innerText), true);
      check('permiso denegado: conserva los cambios y explica cómo seguir', [text(A.data())[0], /Ctrl\+S/.test(state())], ['Sin permiso 2', true]);
      reply = 'granted';
      key('s');
      await idle();
      check('Ctrl+S reintenta', [text(await onDisk(h))[0], PR.disk.canAutosave(A.source)], ['Sin permiso 2', true]);
      const good = await b64(h);
      // corte real: se escribe una parte y falla
      h.createWritable = async (o) => { const w = await real(o), wr = w.write.bind(w); w.write = async (b) => { await wr(b.slice(0, 100)); throw new DOMException('', 'NoModificationAllowedError'); }; return w; };
      type(0, 'Cortado');
      await until('corte', () => A.source.paused);
      check('escritura interrumpida: el original queda intacto', [(await b64(h)) === good, /Otro programa tiene/.test(state()), text(A.data())[0]], [true, true, 'Cortado']);
      h.createWritable = real;
      key('s');
      await idle();
      check('se recupera con Ctrl+S', text(await onDisk(h))[0], 'Cortado');
      // otro programa cambia el archivo
      await put(dir, name, window.fixture);
      type(0, 'Conflicto');
      await until('conflicto', () => A.source.paused);
      check('cambio externo: no se sobrescribe', [(await b64(h)) === window.fixture, /Otro programa cambió/.test(state())], [true, true]);
      key('s');
      await until('aviso', () => /Otro programa cambió/.test(message()));
      await press('Aceptar');
      check('Ctrl+S tampoco lo sobrescribe', (await b64(h)) === window.fixture, true);
      window.showSaveFilePicker = async () => dir.getFileHandle('Otra.pptx', { create: true });
      check('Guardar como con otro nombre', [await F.saveAs('pptx'), text(await onDisk(A.source.handle))[0], A.source.name, (await b64(h)) === window.fixture], [true, 'Conflicto', 'Otra.pptx', true]);
      type(0, 'En la otra');
      await idle();
      check('sigue autoguardando en el archivo nuevo', text(await onDisk(A.source.handle))[0], 'En la otra');
      // cambio externo a mitad de la escritura
      await F.open();
      h.createWritable = async (o) => { const w = await real(Object.assign({}, o, { mode: 'siloed' })), wr = w.write.bind(w); w.write = async (b) => { await wr(b); await wait(20); const x = await real({ mode: 'siloed' }); await x.write('otro programa'); await x.close(); }; return w; };
      type(0, 'A la vez');
      await until('conflicto a medias', () => A.source.paused);
      check('cambio externo durante la escritura', await (await h.getFile()).text(), 'otro programa');
      h.createWritable = real;
      await put(dir, name, window.fixture);
      A.source.paused = ''; F.diskVer = A.deck.version;
    } else {
      // cambios que harían perder contenido
      await open();
      perm = 'granted';
      const before = await b64(h);
      A.tx('Gráfico', () => { A.data().slides[2].els.find((e) => e.type === 'chart').chart.series[0].v[0] = 9; });
      await until('aviso de pérdida', () => A.source.lossy);
      check('pérdida de contenido: el autoguardado no escribe', [writes, /Se perdería contenido/.test(state()), (await b64(h)) === before], [0, true, true]);
      A.run('undo');
      await idle();
      check('al deshacer vuelve a guardar', [A.source.lossy, writes], [false, 1]);
      A.run('redo');
      await until('aviso otra vez', () => A.source.lossy);
      key('s');
      await until('pregunta', () => /libro de Excel/.test(message()));
      await press('Guardar en el original');
      await idle();
      check('solo escribe si se confirma', (await onDisk(h)).slides[2].els.find((e) => e.type === 'chart').chart.series[0].v, [9, 6]);
      A.tx('Tema', () => { A.data().theme = PR.themes.build(PR.themes.THEMES[3].id); });
      await until('aviso del tema', () => A.source.lossy);
      check('cambiar el tema también avisa', /Se perdería contenido/.test(state()), true);
      key('s');
      await press('Guardar en el original');
      await idle();
      type(0, 'Con el tema nuevo');
      await idle();
      check('después sigue autoguardando', text(await onDisk(h))[0], 'Con el tema nuevo');
      // sin acceso directo (Firefox, Safari)
      const file = new File([Uint8Array.from(atob(window.fixture), (c) => c.charCodeAt(0))], 'Sin acceso.pptx');
      await F.openFile(file);
      type(0, 'Descargado');
      await until('copia', () => /el archivo no cambió/.test(state()));
      check('sin acceso al archivo lo dice', downloads, 0);
      window.showSaveFilePicker = undefined;
      key('s');
      await until('descarga', () => downloads === 1);
      check('sin acceso directo Ctrl+S descarga', downloads, 1);
      window.showOpenFilePicker = async () => { throw new DOMException('', 'AbortError'); };
      await F.open();
      check('cancelar el selector no cambia nada', [text(A.data())[0], message()], ['Descargado', '']);
      // Android: el puente nativo se simula; recibe el archivo con su plantilla
      let sent = null;
      PR.android = { save: async (blob, n) => { sent = { blob, n }; return true; } };
      await F.openFile(file);
      type(0, 'Desde el teléfono');
      key('s');
      await until('guardar en Android', () => sent);
      const z = PR.zip.unzip(new Uint8Array(await sent.blob.arrayBuffer()));
      check('Android (puente simulado): guarda con el mismo nombre y la plantilla original', [sent.n, text(await PR.pptx.read(await sent.blob.arrayBuffer()))[0], (await z.text('ppt/slideLayouts/slideLayout2.xml')).includes('Lateral')], ['Sin acceso.pptx', 'Desde el teléfono', true]);
    }
  } catch (e) { result.error = String((e && e.stack) || e); }
  await fetch('results', { method: 'POST', body: JSON.stringify(result) });
  // la segunda parte comprueba una recarga de verdad, en el mismo navegador
  if (step === 0 && !result.error) location.search = '?step=1';
});

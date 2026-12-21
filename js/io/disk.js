/* Acceso al archivo elegido: permiso de escritura, comprobación de cambios externos y escritura segura.
   Solo se usa el archivo que eligió el usuario; no se crean copias, respaldos ni carpetas.
   (Adaptado de la hoja de cálculo.) */
(function () {
  'use strict';
  const PR = window.PR;
  const fail = (code, text, cause) => Object.assign(new Error(text, cause ? { cause } : undefined), { code });

  function checkVersion(source, file) {
    if (source.size !== file.size || source.lastModified !== file.lastModified) {
      throw fail('conflict', 'Otro programa cambió el archivo y no se sobrescribió. Usa «Guardar como» para conservar tu versión con otro nombre, o vuelve a abrirlo para ver los cambios externos.');
    }
  }
  // los navegadores describen estos fallos en inglés y sin indicar qué hacer
  function explain(err) {
    if (err && err.code && typeof err.code === 'string') return err;
    const text = {
      NotFoundError: 'El archivo ya no está en su ubicación. Usa «Guardar como» para no perder los cambios.',
      NoModificationAllowedError: 'Otro programa tiene el archivo abierto. Ciérralo allí y pulsa Ctrl+S para reintentar.',
      InvalidStateError: 'El archivo cambió durante el guardado. Pulsa Ctrl+S para reintentar.',
      QuotaExceededError: 'No hay espacio suficiente en el disco. Libera espacio y pulsa Ctrl+S para reintentar.',
      SecurityError: 'Falta permiso para escribir en el archivo. Pulsa Ctrl+S para autorizarlo.',
      NotAllowedError: 'Falta permiso para escribir en el archivo. Pulsa Ctrl+S para autorizarlo.',
    }[err && err.name];
    return text ? fail(err.name, text, err) : err;
  }

  PR.disk = {
    explain,
    source: (handle, file) => ({ handle, name: file.name, size: file.size, lastModified: file.lastModified, paused: '', accepted: new Set() }),
    // formatos que se pueden guardar en el mismo archivo que se abrió
    direct: (name) => /\.(pptx|ppsx|pptm|ppsm)$/i.test(name || ''),
    canAutosave(source) { return !!(source && source.handle && source.handle.createWritable && this.direct(source.name) && !source.paused); },

    // se consulta primero: el aviso del navegador solo aparece si el permiso no sigue vigente
    async authorize(source, onAsk) {
      const h = source.handle, access = { mode: 'readwrite' };
      try {
        if (!h.requestPermission) return;
        if (h.queryPermission && (await h.queryPermission(access)) === 'granted') return;
        if (onAsk) onAsk();
        if ((await h.requestPermission(access)) === 'granted') return;
      } catch (err) { throw explain(err); }
      throw fail('denied', 'No se concedió permiso para guardar en el archivo. Pulsa Ctrl+S para volver a intentarlo.');
    },
    async check(source) {
      try { checkVersion(source, await source.handle.getFile()); } catch (err) { throw explain(err); }
    },
    async write(source, blob) {
      const h = source.handle;
      let stream = null;
      try {
        checkVersion(source, await h.getFile());
        // el navegador solo sustituye el original cuando close() termina bien
        stream = await h.createWritable({ mode: 'exclusive' });
        await stream.write(blob);
        checkVersion(source, await h.getFile());
        await stream.close();
        stream = null;
        const saved = await h.getFile();
        if (saved.size !== blob.size) throw fail('size', 'El archivo guardado no tiene el tamaño esperado. Pulsa Ctrl+S para reintentar.');
        Object.assign(source, { name: saved.name, size: saved.size, lastModified: saved.lastModified, paused: '' });
      } catch (err) {
        if (stream) { try { await stream.abort(); } catch (e) { /* el flujo ya se cerró */ } }
        throw explain(err);
      }
    },
  };
})();

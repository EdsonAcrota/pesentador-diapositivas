# Presentaciones

Programa de presentaciones con diapositivas, en español, para el navegador y Android. Funciona sin conexión y sin
instalar nada: HTML, CSS y JavaScript puro, sin bibliotecas ni paso de compilación. Abre y guarda PowerPoint
(.pptx) y trae un asistente de IA opcional.

Forma parte de la misma familia que la [Hoja de cálculo](https://github.com/jceronch1/Hoja-de-Calculo) y el
[Procesador de texto](https://github.com/jceronch1/procesador-texto).

## Android

Descarga la [APK 1.0.2](https://raw.githubusercontent.com/jceronch1/pesentador-de-diapositivas/main/dist/Presentaciones.apk),
ábrela desde **Archivos** en el teléfono e instálala. Si Android solicita autorización para esa fuente, actívala para
la aplicación desde la que estás abriendo el archivo. La APK está firmada para instalación directa y admite Android
8.0 o posterior.

Instala la APK encima de la versión anterior pulsando **Actualizar**. En el gestor de archivos, toca un archivo **.pptx** y selecciona **Abrir con → Presentaciones** si Android te ofrece varias aplicaciones.

- Desliza la fila de pestañas (Archivo, Inicio, Insertar…) con el dedo para ver todas; la flecha **^** recoge la cinta
  para dejar más espacio a la diapositiva.
- Toca un texto para escribir en él y usa la barra inferior para cambiar de diapositiva, añadir una nueva (**+**),
  ver las notas y hacer zoom.
- La presentación se guarda sola dentro de la app. Con **Archivo › Guardar como › PowerPoint** guardas una copia en
  la carpeta que elijas y con **Archivo › Abrir** la recuperas.
- El botón naranja **▶** empieza la presentación a pantalla completa.

## Pantallazos de Android

| Cinta Archivo | Asistente de IA |
| --- | --- |
| <img src="android/pantallazos/pantallazo1.jpeg" alt="Presentación nueva en el teléfono con la cinta Archivo: abrir, recientes, guardar, guardar como e historial de versiones" width="220"> | <img src="android/pantallazos/pantallazo2.jpeg" alt="Panel del asistente de IA en el teléfono con las acciones rápidas y la conversación" width="220"> |

## Pantallazos de la versión web

![Cinta Archivo con las opciones para crear, abrir, guardar, exportar a PDF, imágenes, vídeo o página web e imprimir](pantallazos/Pantallazo1.png)

![Pestaña IA con el panel del asistente abierto y sus acciones rápidas](pantallazos/Pantallazo2.png)

![Cuadro «Crear una presentación con IA» con el tema, el número de diapositivas, el público, el tono y el idioma](pantallazos/Pantallazo3.png)

## Cómo abrirlo

1. Descarga el proyecto: botón verde **Code › Download ZIP** en esta página y descomprímelo.
2. Haz doble clic en `index.html`. Se abre en tu navegador (Chrome, Edge o Firefox recientes).
3. En la pantalla de bienvenida elige cómo empezar: **en blanco**, con una de las **8 plantillas** con contenido de
   ejemplo, con uno de los **15 temas**, **creándola con IA** o **abriendo un archivo** (por ejemplo un .pptx).

Si abres un .pptx, los cambios se guardan solos en ese mismo archivo (lee **Abrir, editar y guardar**). Además, el
navegador guarda su propia copia de trabajo: **Archivo › Recientes** muestra las últimas presentaciones y
**Archivo › Historial de versiones** te deja volver atrás.

También puedes servir la carpeta con cualquier servidor estático, por ejemplo:

```powershell
python -m http.server 8767 --bind 127.0.0.1
```

y abrir `http://127.0.0.1:8767`.

## Abrir, editar y guardar

En Chrome y Edge de escritorio se trabaja directamente sobre el archivo, sin importarlo ni crear copias:

1. Pulsa **Ctrl+O** o **Archivo › Abrir** y elige el .pptx. También puedes arrastrarlo a la ventana.
2. Edita. Con el primer cambio, el navegador pregunta si la página puede guardar en ese archivo: acepta. No vuelve a
   preguntar mientras no cierres ni recargues la página.
3. Los cambios se guardan solos en el mismo archivo un par de segundos después. Junto al título se lee «Guardado
   pendiente…», «Guardando en…» y «Guardado en «archivo.pptx»». **Ctrl+S** guarda al momento.

No se crea ningún otro archivo ni se pide una carpeta. Funciona con .pptx, .ppsx, .pptm y .ppsm (las macros se
conservan, pero no se ejecutan). Las plantillas .potx y .potm se abren como una presentación nueva.

**Permiso de Chrome.** Lo exige el navegador y la aplicación no puede saltárselo. Si lo rechazas, los cambios siguen en
pantalla y **Ctrl+S** lo vuelve a pedir. Al cerrar o recargar la página se pierde el acceso al archivo: verás la copia
del navegador, y **Ctrl+S › Volver a abrir** abre otra vez el archivo del disco para seguir guardando en él. Chrome
puede pedir el permiso de nuevo.

**Si algo falla.** El navegador solo sustituye el archivo cuando la escritura termina bien, así que un corte deja el
original como estaba. Si otro programa cambió el archivo mientras tanto, no se sobrescribe: guarda tu versión con
**Guardar como** o vuelve a abrirlo. Cierra el archivo en PowerPoint antes de editarlo aquí, porque puede bloquearlo.

**Qué se conserva.** En el archivo solo se cambia lo que editaste. La plantilla, los diseños, los objetos incrustados y
lo que esta aplicación no muestra quedan como estaban. Hay cambios que no se pueden guardar sin perder algo:

- cambiar el tema, el patrón o el tamaño de las diapositivas (se sustituye la plantilla original);
- editar el contenido de un SmartArt (pasa a ser un grupo de formas) o de un gráfico (pierde su libro de Excel);
- editar un párrafo con ecuaciones, o las animaciones de una diapositiva que tiene efectos desconocidos;
- guardar cambios en un archivo con firma digital o en formato «Strict».

En esos casos el autoguardado se detiene y **Ctrl+S** te pregunta: guardar en el original, usar **Guardar como** o
cancelar. También puedes deshacer el cambio con **Ctrl+Z**.

**Otros navegadores.** Firefox y Safari no permiten que una página escriba en un archivo del disco: **Ctrl+S** descarga
el archivo editado. En Android se guarda con **Guardar** en la ubicación que elijas.

## Primeros pasos

Lo básico para hacer tu primera presentación en cinco minutos:

1. **Escribe el título**: haz clic en «Haz clic para agregar un título» y escribe. Debajo de la diapositiva está el
   cuadro de **notas** del orador.
2. **Añade diapositivas** con **Ctrl+M** o **Inicio › Nueva diapositiva**, y elige su diseño (título y objetos,
   comparación, dos objetos, cita…). Arrástralas en la columna de la izquierda para cambiar el orden.
3. **Inserta contenido** desde la pestaña **Insertar**: imágenes, formas, iconos, tablas, gráficos, SmartArt, vídeo
   o audio. Para mover algo, arrástralo; para cambiar su tamaño, tira de las esquinas.
4. **Dale estilo** en **Diseño**: un tema y sus colores. **Ideas de diseño** te propone distribuciones para la
   diapositiva que estás viendo.
5. **Anímala** en **Transiciones** (prueba **Transformación**) y **Animaciones**.
6. **Preséntala** con el botón naranja **Presentar** o **F5**. **Alt+F5** abre la vista Moderador con tus notas,
   la diapositiva siguiente y un cronómetro. Usa las flechas para avanzar y **Esc** para salir.
7. **Guárdala** con **Ctrl+S**. Una presentación nueva pide nombre y lugar la primera vez; después se guarda sola en
   ese archivo.
   En **Archivo** también puedes exportarla a **PDF**, **imágenes**, **vídeo** o una **página web** que se
   presenta sola.

Si no encuentras una orden, pulsa **Alt+Q** y escribe su nombre. **Ayuda › Guía rápida** repasa lo básico dentro
del programa.

## Asistente de IA

Abre la pestaña **IA** y pulsa **Abrir el asistente**. La primera vez entra en **Configuración** y elige el
proveedor:

- **Claude** (Anthropic), con tu propia clave de API. Por omisión usa Claude Opus 5.5; también puedes elegir
  Sonnet, Haiku o Fable.
- **Ollama**, un modelo local sin internet. Si abres el programa con doble clic, Ollama solo acepta la conexión si
  defines `OLLAMA_ORIGINS` con el valor `*`. En Windows:

  ```powershell
  setx OLLAMA_ORIGINS *
  ```

  Después reinicia Ollama.
- **Otros proveedores compatibles con la API de OpenAI**, cada uno con su clave y su modelo.

Si ya configuraste la IA en el procesador de texto, se aprovecha la misma configuración. La presentación no sale
del equipo hasta que le pides algo al asistente. Todo lo que hace se puede deshacer con **Ctrl+Z**.

Qué puedes pedirle:

- **Crear presentación** a partir de un tema o de un documento tuyo: indicas el público, el tono, el idioma y el
  número de diapositivas; revisas el esquema que propone y luego crea las diapositivas con sus notas del orador.
- Añadir una diapositiva sobre un tema, una **agenda**, un **resumen** o un **cuestionario**.
- **Reescribir** el texto seleccionado o el de la diapositiva: más formal, más sencillo, más corto, más detallado,
  más persuasivo, en viñetas o con la ortografía corregida.
- **Traducir** toda la presentación conservando el formato.
- Proponer **títulos**, escribir **notas del orador** y **texto alternativo** de las imágenes.
- **Diseñar con IA**: elegir el tema y la distribución de cada diapositiva según su contenido.
- **Entrenador**: consejos sobre ritmo, muletillas y texto leído de las diapositivas.
- Conversar sobre la presentación («¿Qué mejorarías de esta diapositiva?»).

## Atajos principales

| Atajo | Acción |
| --- | --- |
| Ctrl+N / Ctrl+O / Ctrl+S | Nueva / abrir / guardar |
| Ctrl+M | Nueva diapositiva |
| Ctrl+Z / Ctrl+Y | Deshacer / rehacer |
| Ctrl+D | Duplicar |
| Ctrl+G / Ctrl+Mayús+G | Agrupar / desagrupar |
| Ctrl+B, I, U | Negrita, cursiva, subrayado |
| Ctrl+E, L, R, J | Centrar, izquierda, derecha, justificar |
| Ctrl+F / Ctrl+H | Buscar / reemplazar |
| Alt+Q | Buscar cualquier orden |
| F5 / Mayús+F5 | Presentar desde el principio / desde la diapositiva actual |
| Alt+F5 | Vista Moderador |
| B / W | En la presentación: pantalla negra / blanca |
| Ctrl+P / Ctrl+L | En la presentación: lápiz / puntero láser |

**Ayuda › Atajos de teclado** muestra la lista completa.

## Qué incluye

- **Cinta de opciones** como la de PowerPoint: Archivo, Inicio, Insertar, Dibujar, Diseño, Transiciones,
  Animaciones, Presentación con diapositivas, Revisar, Vista, IA y Ayuda. Además aparecen pestañas según lo que
  tengas seleccionado: Forma, Imagen, Tabla y Disposición, Gráfico, Multimedia y Patrón.
- **Edición en el lienzo**: mover, duplicar con Ctrl, cambiar el tamaño y girar; controladores amarillos para
  ajustar las formas; recorte de imágenes; cuadrícula, guías inteligentes, regla y zoom; deshacer y rehacer hasta
  200 pasos.
- **Diapositivas**: 12 diseños, secciones, diapositivas ocultas, presentaciones personalizadas, patrón de
  diapositivas, encabezado y pie, y vistas Normal, Esquema, Clasificador, Página de notas y Lectura.
- **Texto**: fuentes, colores, resaltado, viñetas y numeración por niveles, columnas, WordArt, vínculos, dictado
  por voz, ortografía, y buscar y reemplazar (también en las notas).
- **Formas e imágenes**: 113 formas y 122 iconos; rellenos, degradados, sombras, resplandor, reflejo y bisel;
  combinar formas; alinear, distribuir, agrupar; filtros de imagen y álbum de fotos.
- **Tablas** con 7 estilos, **gráficos** de 16 tipos (los datos se pueden pegar desde una hoja de cálculo) y
  **SmartArt** con 15 diseños.
- **Multimedia**: vídeo y audio insertados o de YouTube, grabación de audio y de pantalla, y capturas.
- **Dibujar** con ratón, lápiz o dedo; **Entrada de lápiz a forma** pasa a limpio tus trazos.
- **Diseño**: 15 temas con variantes, 18 combinaciones de colores, 21 de fuentes, 8 tamaños de diapositiva e
  **Ideas de diseño**.
- **Transiciones y animaciones**: 20 transiciones (con **Transformación**, *Morph*), 57 efectos de entrada,
  énfasis, salida y trayectorias, y panel de animación.
- **Presentar**: pantalla completa, **vista Moderador**, lápiz, marcador, puntero láser, lupa, zoom de resumen,
  **subtítulos en directo** y ensayo de intervalos.
- **Revisar**: ortografía, traducción, lectura en voz alta, comentarios con respuestas e **Inspeccionar** para
  quitar datos personales antes de compartir.
- **Accesibilidad**: comprobador continuo (títulos, texto alternativo, contraste, orden de lectura) con arreglos
  de un clic, como **Describir con sus datos** para gráficos y SmartArt, sin IA.
- **Archivos**: abre PowerPoint (.pptx, .ppsx, .potx), copias completas (.json), esquemas en texto o Markdown e
  imágenes. Edita y **guarda solo en el mismo .pptx** (Chrome y Edge). Las presentaciones creadas aquí se vuelven a
  abrir **idénticas**.
- **Exportar**: imprimir (diapositivas, notas, documentos o esquema), PDF, PNG, JPEG, SVG, **vídeo** MP4 o WebM y
  **página web de un solo archivo** con las mismas transiciones y animaciones.
- **Modo oscuro** e interfaz que se adapta a pantallas pequeñas y táctiles.

## Límites conocidos

- No abre el formato antiguo .ppt (guárdalo antes como .pptx en PowerPoint).
- Al abrir un PowerPoint, lo que no tiene equivalente se aproxima: los SmartArt llegan como grupos de formas, las
  animaciones desconocidas como una parecida y los objetos incrustados (OLE) o modelos 3D como su imagen fija. En el
  archivo se conservan los originales mientras no los edites.
- En un PowerPoint abierto, cambiar el diseño de una diapositiva coloca sus objetos, pero dentro del archivo sigue
  ligada a su diseño original. Añadir o quitar filas o columnas vuelve a escribir la tabla.
- El PDF guarda cada página como imagen: el texto no se puede seleccionar.
- El vídeo se graba en tiempo real, así que tarda lo que dura la presentación. Si el navegador no admite MP4, se usa
  WebM.
- Las imágenes EMF y WMF no se pueden mostrar en el navegador.
- Los subtítulos en directo y el dictado dependen del reconocimiento de voz del navegador, que en Chrome necesita
  conexión.
- Lo que no está guardado como archivo vive solo en el navegador: si borras los datos del sitio, se pierde.
- La copia del navegador no incluye la plantilla original de PowerPoint. Para conservarla, abre el archivo.

## Para desarrolladores

### Cómo está hecho

```
index.html
css/app.css               interfaz: cinta, paneles, diálogos, lienzo, presentación, modo oscuro
js/core/                  espacio de nombres, unidades, colores, temas, fuentes y diseños
js/model/                 texto, operaciones, presentación con deshacer/rehacer, SmartArt, geometría
js/view/                  formas, gráficos en SVG y dibujo de las diapositivas
js/io/                    ZIP y XML propios, lectura y escritura de PowerPoint, plantillas, exportar
js/io/pptx-patch.js       guarda en el paquete original cambiando solo lo editado
js/io/disk.js             permiso, cambios externos y escritura segura del archivo abierto
js/io/files.js            abrir, guardar, autoguardado, recientes y versiones
js/ui/                    cinta, lienzo, edición de texto, paneles, diálogos, órdenes, animaciones,
                          presentación y asistente de IA
android/                  envoltorio Android (WebView) y script de compilación
dist/Presentaciones.apk   APK lista para instalar
tests/                    pruebas del motor en Node y del guardado en Chrome y Edge
```

Cada cambio se hace sobre los datos de la presentación dentro de una transacción; el historial guarda una
instantánea de cada diapositiva y comparte las que no cambian. Las animaciones usan la API de animaciones web
(WAAPI), y el mismo módulo se copia dentro de la página web exportada.

### Pruebas

```powershell
node tests/run.js
pip install python-pptx
python tests/browser.py
```

257 pruebas comprueban utilidades, temas y contraste, texto, deshacer y rehacer, SmartArt, gráficos, animaciones,
el dibujo de las diapositivas, la ida y vuelta exacta por PowerPoint de una presentación completa y de las 8
plantillas, y el guardado sobre un archivo original.

`tests/browser.py` prueba la edición directa en los Chrome y Edge que encuentre, con archivos temporales: apertura,
autoguardado en el mismo archivo, recarga, permiso denegado, escritura interrumpida, cambios externos y avisos de
pérdida. Las escrituras son reales, en el almacenamiento privado del navegador; el selector de archivos, la respuesta
al permiso y el puente de Android se simulan. El aviso real del navegador hay que comprobarlo a mano.

### Compilar la APK

Con JDK 17 o posterior, la plataforma Android 36 y Android SDK Build Tools 36.1.0, ejecuta en PowerShell desde la
raíz del proyecto:

```powershell
.\android\build.ps1 -Sdk "$env:LOCALAPPDATA\Android\Sdk" -Jdk "$env:JAVA_HOME"
```

El script toma el editor de `index.html`, `js` y `css`, añade los controles de `android/web` y deja la APK firmada
en `dist/`. La clave de firma queda en `android/.signing/`, que **no se sube al repositorio**: guarda una copia
privada de esa carpeta para poder firmar futuras actualizaciones.

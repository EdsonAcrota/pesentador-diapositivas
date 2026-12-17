# Presentaciones para Android

Abre `dist/Presentaciones.apk` en un dispositivo con Android 8.0 o posterior para instalar la aplicación. Si Android lo solicita, permite la instalación desde la aplicación con la que abriste el archivo.

Instala la APK encima de la versión anterior pulsando **Actualizar**. En el gestor de archivos, toca un archivo **.pptx** y selecciona **Abrir con → Presentaciones** si Android te ofrece varias aplicaciones.

El editor y los temas están incluidos en la APK. La presentación actual se guarda en el dispositivo. En **Archivo → Guardar como** puedes elegir PowerPoint y guardar una copia en la carpeta que prefieras. **Archivo → Abrir** permite recuperarla. La IA con un proveedor remoto y los enlaces a vídeos requieren conexión.

## Compilar en Windows

Desde la raíz del proyecto, con un JDK 17 o posterior, la plataforma Android 36 y Android SDK Build Tools 36.1.0 instalados, ejecuta en PowerShell:

```powershell
.\android\build.ps1 -Sdk "$env:LOCALAPPDATA\Android\Sdk" -Jdk "$env:JAVA_HOME"
```

El script toma el editor de `index.html`, `js` y `css`, añade los controles de `android/web` y genera la APK firmada en `dist`. La primera compilación crea la clave de esta aplicación en `android/.signing`. Conserva una copia privada de **toda esa carpeta** para firmar las siguientes versiones y permitir que Android las instale como actualizaciones.

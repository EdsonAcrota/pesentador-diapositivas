package com.programadepresentaciones.android;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import android.database.Cursor;
import android.os.Environment;
import android.provider.OpenableColumns;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String INDEX = "https://" + HOST + "/index.html";
    private static final String CSP = "default-src 'none'; script-src 'self'; "
            + "style-src 'self' 'unsafe-inline'; media-src 'self' data: blob: https:; img-src 'self' data: blob: https:; "
            + "connect-src https: http://localhost:* http://127.0.0.1:* blob: data:; "
            + "font-src 'self' data:; base-uri 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'";
    private static final int OPEN_DOCUMENT = 100;
    private static final int CREATE_DOCUMENT = 101;

    private final AtomicReference<Intent> incomingDocument = new AtomicReference<>();
    private WebView editorView;
    private PermissionRequest microphoneRequest;
    private View fullView;
    private WebChromeClient.CustomViewCallback fullCallback;
    private static final int REQUEST_MICROPHONE = 102;
    private FrameLayout content;
    private WebView printView;
    private ValueCallback<Uri[]> fileChooser;
    private final ExportBridge bridge = new ExportBridge();
    private boolean editorReady;
    private String pendingExportResult;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        content = new FrameLayout(this);
        content.setBackgroundColor(0xfffff5ed);
        editorView = new WebView(this);
        editorView.setBackgroundColor(0xfffff5ed);
        content.addView(editorView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        if (Build.VERSION.SDK_INT >= 35) {
            content.setOnApplyWindowInsetsListener((view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }

        setContentView(content);
        content.requestApplyInsets();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        WebSettings settings = editorView.getSettings();
        settings.setSupportZoom(false);
        // The editor uses its own canvas zoom. Refuse popups instead of opening them over the editor.
        settings.setSupportMultipleWindows(true);
        settings.setTextZoom(100);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // The document picker returns a user-granted content URI.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        editorView.addJavascriptInterface(bridge, "AndroidSlides");
        editorView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())
                        && "GET".equals(request.getMethod()) && "/incoming-document".equals(path)) {
                    return takeDocument();
                }
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())
                        && path != null && path.matches("/(?:index\\.html|(?:css|js)/(?:[\\w-]+/)*[\\w-]+\\.(?:css|js))")) {
                    try {
                        String mime = path.endsWith(".html") ? "text/html"
                                : path.endsWith(".css") ? "text/css" : "application/javascript";
                        return new WebResourceResponse(mime, "UTF-8", 200, "OK",
                                Collections.singletonMap("Content-Security-Policy", CSP),
                                getAssets().open(path.substring(1)));
                    } catch (IOException missingAsset) {
                        // Return an empty error response so WebView never resolves the synthetic host.
                    }
                }
                // The editor can fetch the provider chosen by the user and HTTPS images.
                // Keep executable scripts local via CSP and never navigate the editor to a remote page.
                boolean loopback = "localhost".equals(uri.getHost()) || "127.0.0.1".equals(uri.getHost());
                if (!request.isForMainFrame() && !HOST.equals(uri.getHost())
                        && ("https".equals(uri.getScheme()) || (loopback && "http".equals(uri.getScheme())))) return null;
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !INDEX.equals(request.getUrl().toString());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!INDEX.equals(url)) return;
                editorReady = true;
                if (pendingExportResult != null) {
                    notifyExportResult(pendingExportResult);
                    pendingExportResult = null;
                }
            }
        });
        editorView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                fullView = view;
                fullCallback = callback;
                editorView.setVisibility(View.INVISIBLE);
                content.addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }

            @Override
            public void onHideCustomView() {
                hideFullView();
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (!"https".equals(request.getOrigin().getScheme()) || !HOST.equals(request.getOrigin().getAuthority())
                        || !java.util.Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                        || microphoneRequest != null) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                } else {
                    microphoneRequest = request;
                    requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, REQUEST_MICROPHONE);
                }
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (microphoneRequest == request) microphoneRequest = null;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (fileChooser != null) fileChooser.onReceiveValue(null);
                fileChooser = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                String[] types = params.getAcceptTypes();
                if (types != null && types.length == 1 && types[0].matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.*+-]+")) {
                    intent.setType(types[0]);
                }
                try {
                    startActivityForResult(intent, OPEN_DOCUMENT);
                } catch (ActivityNotFoundException error) {
                    fileChooser = null;
                    callback.onReceiveValue(null);
                    showToast("El selector de archivos no está disponible.");
                }
                return true;
            }
        });
        bridge.waiting = state != null && state.getBoolean("exportPickerOpen") && exportFile().isFile();
        if (!bridge.waiting) exportFile().delete();
        receiveDocument(getIntent());
        editorView.loadUrl(INDEX);
    }

    private void hideFullView() {
        if (fullView == null) return;
        content.removeView(fullView);
        fullView = null;
        editorView.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        WebChromeClient.CustomViewCallback callback = fullCallback;
        fullCallback = null;
        callback.onCustomViewHidden();
        content.requestApplyInsets();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != REQUEST_MICROPHONE || microphoneRequest == null) return;
        PermissionRequest request = microphoneRequest;
        microphoneRequest = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        } else {
            request.deny();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        content.requestApplyInsets();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("exportPickerOpen", bridge.waiting);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == OPEN_DOCUMENT && fileChooser != null) {
            ValueCallback<Uri[]> callback = fileChooser;
            fileChooser = null;
            java.util.ArrayList<Uri> files = new java.util.ArrayList<>();
            ClipData items = result == RESULT_OK && data != null ? data.getClipData() : null;
            if (items != null) {
                for (int i = 0; i < items.getItemCount(); i++) {
                    Uri item = items.getItemAt(i).getUri();
                    if (item != null && "content".equals(item.getScheme())) files.add(item);
                }
            } else if (uri != null && "content".equals(uri.getScheme())) files.add(uri);
            callback.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
        } else if (request == CREATE_DOCUMENT) {
            if (uri != null && "content".equals(uri.getScheme())) {
                new Thread(() -> writeDocument(uri), "guardar-documento").start();
            } else {
                bridge.complete("cancel");
            }
        }
    }

    private File exportFile() {
        return new File(getCacheDir(), "exportacion.tmp");
    }

    private void writeDocument(Uri destination) {
        String result = "saved";
        try (FileInputStream source = new FileInputStream(exportFile());
                OutputStream out = getContentResolver().openOutputStream(destination, "wt")) {
            if (out == null) throw new IOException("Sin destino");
            byte[] buffer = new byte[64 * 1024];
            int length;
            while ((length = source.read(buffer)) != -1) out.write(buffer, 0, length);
        } catch (IOException | SecurityException error) {
            result = "error";
        }
        String status = result;
        runOnUiThread(() -> bridge.complete(status));
    }

    private void showToast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private void notifyExportResult(String status) {
        if (isDestroyed()) return;
        if (!editorReady) {
            pendingExportResult = status;
            return;
        }
        editorView.evaluateJavascript(
                "window.PR && PR.android && PR.android.exportResult(" + JSONObject.quote(status) + ")", null);
    }

    private void openDocumentDestination(String filename, String mime) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime)
                .putExtra(Intent.EXTRA_TITLE, filename);
        try {
            startActivityForResult(intent, CREATE_DOCUMENT);
        } catch (ActivityNotFoundException error) {
            bridge.complete("error");
        }
    }

    private void printDocument(String title, String html, PrintAttributes attributes) {
        if (printView != null) {
            showToast("Ya hay un documento en impresión.");
            return;
        }
        PrintManager manager = getSystemService(PrintManager.class);
        if (manager == null) {
            showToast("La impresión no está disponible.");
            return;
        }
        WebView view = new WebView(this);
        printView = view;
        view.getSettings().setBlockNetworkLoads(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            private boolean started;

            @Override
            public void onPageFinished(WebView loaded, String url) {
                if (started || isDestroyed()) return;
                started = true;
                PrintDocumentAdapter webAdapter = loaded.createPrintDocumentAdapter(title);
                PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                    @Override
                    public void onStart() { webAdapter.onStart(); }

                    @Override
                    public void onLayout(PrintAttributes previous, PrintAttributes current,
                            CancellationSignal cancel, LayoutResultCallback callback, Bundle extras) {
                        webAdapter.onLayout(previous, current, cancel, callback, extras);
                    }

                    @Override
                    public void onWrite(android.print.PageRange[] pages, ParcelFileDescriptor output,
                            CancellationSignal cancel, WriteResultCallback callback) {
                        webAdapter.onWrite(pages, output, cancel, callback);
                    }

                    @Override
                    public void onFinish() {
                        webAdapter.onFinish();
                        releasePrintView();
                    }
                };
                try {
                    manager.print(title, adapter, attributes);
                } catch (IllegalStateException error) {
                    releasePrintView();
                    showToast("No se pudo abrir la impresión.");
                }
            }
        });
        view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    private void releasePrintView() {
        if (printView != null) {
            printView.destroy();
            printView = null;
        }
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        if (fullView != null) {
            hideFullView();
            return;
        }
        editorView.evaluateJavascript(
                "window.PR && PR.android ? PR.android.back() : false",
                handled -> { if (!"true".equals(handled)) finish(); });
    }

    @Override
    protected void onDestroy() {
        bridge.abortExport();
        releasePrintView();
        if (fileChooser != null) {
            fileChooser.onReceiveValue(null);
            fileChooser = null;
        }
        editorView.removeJavascriptInterface("AndroidSlides");
        if (microphoneRequest != null) {
            microphoneRequest.deny();
            microphoneRequest = null;
        }
        hideFullView();
        content.removeView(editorView);
        editorView.destroy();
        super.onDestroy();
    }

    public final class ExportBridge {
        private FileOutputStream staging;
        private boolean waiting;

        @JavascriptInterface
        public synchronized boolean beginExport() {
            if (waiting || staging != null) return false;
            try {
                staging = new FileOutputStream(exportFile());
                return true;
            } catch (IOException error) {
                return false;
            }
        }

        @JavascriptInterface
        public synchronized boolean appendExport(String chunk) {
            if (staging == null || chunk == null || chunk.length() > 350_000) return false;
            try {
                staging.write(Base64.decode(chunk, Base64.DEFAULT));
                return true;
            } catch (IOException | IllegalArgumentException error) {
                abortExport();
                return false;
            }
        }

        @JavascriptInterface
        public synchronized boolean finishExport(String filename, String mime) {
            if (staging == null || filename == null || filename.isEmpty() || filename.length() > 255) return false;
            try {
                staging.close();
            } catch (IOException error) {
                abortExport();
                return false;
            }
            staging = null;
            waiting = true;
            String fileType = mime != null && mime.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+")
                    ? mime : "application/octet-stream";
            runOnUiThread(() -> openDocumentDestination(filename, fileType));
            return true;
        }

        @JavascriptInterface
        public synchronized void abortExport() {
            if (staging == null) return;
            try {
                staging.close();
            } catch (IOException ignored) {
                // The partial export is discarded below.
            }
            staging = null;
            exportFile().delete();
        }

        synchronized void complete(String result) {
            waiting = false;
            exportFile().delete();
            notifyExportResult(result);
        }

        @JavascriptInterface
        public void printDocument(String title, String html, double widthPoints, double heightPoints) {
            if (!(widthPoints > 0 && heightPoints > 0 && widthPoints <= 14400 && heightPoints <= 14400)) return;
            int width = Math.max(1, (int)Math.round(widthPoints * 1000 / 72));
            int height = Math.max(1, (int)Math.round(heightPoints * 1000 / 72));
            PrintAttributes.MediaSize paper = new PrintAttributes.MediaSize("doc", "Documento", width, height);
            // Android selects standard paper by ID. Allow rounding when comparing physical page sizes.
            for (PrintAttributes.MediaSize standard : new PrintAttributes.MediaSize[] {
                    PrintAttributes.MediaSize.ISO_A4, PrintAttributes.MediaSize.NA_LETTER,
                    PrintAttributes.MediaSize.NA_LEGAL, PrintAttributes.MediaSize.ISO_A5,
                    PrintAttributes.MediaSize.ISO_A3, PrintAttributes.MediaSize.ISO_B5}) {
                if (Math.abs(standard.getWidthMils() - Math.min(width, height)) < 8
                        && Math.abs(standard.getHeightMils() - Math.max(width, height)) < 8) {
                    paper = height >= width ? standard.asPortrait() : standard.asLandscape();
                    break;
                }
            }
            PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(paper)
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                    .build();
            runOnUiThread(() -> MainActivity.this.printDocument(title, html, attributes));
        }

        @JavascriptInterface
        public void closeEditor() {
            runOnUiThread(() -> finish());
        }

        @JavascriptInterface
        public void openLink(String url) {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)
                    && !"mailto".equalsIgnoreCase(scheme) && !"tel".equalsIgnoreCase(scheme)) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent("tel".equalsIgnoreCase(scheme) ? Intent.ACTION_DIAL
                            : Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException | SecurityException error) {
                    showToast("No hay una aplicación para abrir este vínculo.");
                }
            });
        }

        @JavascriptInterface
        public boolean copyText(String text) {
            try {
                ClipboardManager clipboard = getSystemService(ClipboardManager.class);
                if (clipboard == null) return false;
                clipboard.setPrimaryClip(ClipData.newPlainText("Texto", text));
                return true;
            } catch (RuntimeException unavailable) {
                return false;
            }
        }

        @JavascriptInterface
        public String pasteText() {
            ClipboardManager clipboard = getSystemService(ClipboardManager.class);
            ClipData clip = clipboard == null ? null : clipboard.getPrimaryClip();
            if (clip == null || clip.getItemCount() == 0) return null;
            CharSequence text = clip.getItemAt(0).getText();
            return text == null ? null : text.toString();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (receiveDocument(intent)) {
            setIntent(intent);
            editorView.evaluateJavascript("window.dispatchEvent(new Event('office-open'))", null);
        }
    }

    private boolean receiveDocument(Intent intent) {
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return false;
        Uri uri = intent.getData();
        if (uri == null || !("content".equals(uri.getScheme()) || "file".equals(uri.getScheme()))) return false;
        incomingDocument.set(intent);
        return true;
    }

    private String displayName(Uri uri) {
        String[] columns = {OpenableColumns.DISPLAY_NAME};
        try (Cursor cursor = getContentResolver().query(uri, columns, null, null, null)) {
            int column = cursor == null ? -1 : cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
            if (column >= 0 && cursor.moveToFirst() && !cursor.isNull(column)) return cursor.getString(column);
        } catch (RuntimeException ignored) {
            // Some providers allow streaming without exposing metadata.
        }
        return "Documento";
    }

    // Called on WebView's resource thread. Only the URI supplied by Android can be read.
    private WebResourceResponse takeDocument() {
        Intent document = incomingDocument.getAndSet(null);
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        if (document == null) return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content", headers, null);
        try {
            Uri uri = document.getData();
            String type = document.getType();
            if (type == null && "content".equals(uri.getScheme())) type = getContentResolver().getType(uri);
            String name;
            InputStream stream;
            if ("content".equals(uri.getScheme())) {
                name = displayName(uri);
                stream = getContentResolver().openInputStream(uri);
            } else {
                // Older file managers can pass a file URI. Exclude private app storage.
                File file = new File(uri.getPath()).getCanonicalFile();
                String shared = Environment.getExternalStorageDirectory().getCanonicalPath() + File.separator;
                if (!file.getPath().startsWith(shared) || file.getPath().startsWith(shared + "Android/")
                        || !file.isFile()) throw new IOException("Not a shared file");
                name = file.getName();
                stream = new FileInputStream(file);
            }
            if (stream == null) throw new IOException("Unavailable document");
            headers.put("X-Document-Name", Uri.encode(name));
            return new WebResourceResponse(type == null ? "application/octet-stream" : type, null, 200, "OK", headers, stream);
        } catch (IOException | RuntimeException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 403, "Unavailable", headers, null);
        }
    }
}

"""Pruebas de la edición directa de .pptx en Chrome y Edge. Requiere python-pptx (pip install python-pptx).

Trabaja en una carpeta temporal, con archivos creados aquí mismo: no toca presentaciones del usuario.
Ejecutar con: python tests/browser.py   (PR_BROWSER indica la ruta de otro navegador)
"""
import base64
import io
import json
import os
import queue
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import zipfile
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from lxml import etree
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE
from pptx.enum.shapes import MSO_SHAPE
from pptx.util import Inches

ROOT = Path(__file__).resolve().parents[1]
NS = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'


def fixture():
    """Presentación con lo que no se debe perder: plantilla propia, tabla, gráfico con su libro, grupo y notas."""
    deck = Presentation()
    deck.slide_layouts[1].shapes._spTree.append(etree.fromstring(
        f'<p:sp {NS}><p:nvSpPr><p:cNvPr id="91" name="Lateral"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>'
        '<a:xfrm><a:off x="0" y="0"/><a:ext cx="228600" cy="6858000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
        '<a:solidFill><a:srgbClr val="1F3864"/></a:solidFill></p:spPr></p:sp>'))
    slide = deck.slides.add_slide(deck.slide_layouts[0])
    slide.shapes.title.text = 'Expediente técnico'
    slide = deck.slides.add_slide(deck.slide_layouts[1])
    slide.shapes.title.text = 'Alcances'
    frame = slide.placeholders[1].text_frame
    frame.text = 'Primero '
    run = frame.paragraphs[0].add_run()
    run.text = 'importante'
    run.font.bold = True
    run.font.color.rgb = RGBColor(200, 0, 0)
    frame.add_paragraph().text = 'Segundo'
    slide.notes_slide.notes_text_frame.text = 'Nota original'
    slide = deck.slides.add_slide(deck.slide_layouts[5])
    slide.shapes.title.text = 'Cuadro y gráfico'
    table = slide.shapes.add_table(2, 2, Inches(.5), Inches(2), Inches(4), Inches(1)).table
    table.cell(1, 1).text = '100'
    data = CategoryChartData()
    data.categories = ['A', 'B']
    data.add_series('2026', (4, 6))
    slide.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(5), Inches(2), Inches(4), Inches(3), data)
    group = slide.shapes.add_group_shape()
    group.shapes.add_shape(MSO_SHAPE.OVAL, Inches(1), Inches(4), Inches(1), Inches(1)).text = 'Uno'
    group.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(3), Inches(4), Inches(1), Inches(1)).text = 'Dos'
    out = io.BytesIO()
    deck.save(out)
    return out.getvalue()


def check_saved(before, after):
    """El archivo editado, visto por otro programa (python-pptx) y comparado con el original."""
    deck = Presentation(io.BytesIO(after))
    slides = list(deck.slides)
    assert slides[0].shapes.title.text == 'Expediente EDITADO', slides[0].shapes.title.text
    runs = slides[1].placeholders[1].text_frame.paragraphs[0].runs
    assert (runs[1].text, runs[1].font.bold, str(runs[1].font.color.rgb)) == ('muy importante', True, 'C80000')
    chart = next(s for s in slides[2].shapes if s.has_chart).chart
    assert [list(s.values) for s in chart.plots[0].series] == [[4, 6]] and chart.part.chart_workbook.xlsx_part
    assert next(s for s in slides[2].shapes if s.has_table).table.cell(1, 1).text == '250'
    old, new = zipfile.ZipFile(io.BytesIO(before)), zipfile.ZipFile(io.BytesIO(after))
    assert set(old.namelist()) == set(new.namelist())
    changed = {n for n in old.namelist() if old.read(n) != new.read(n) and not n.endswith('.rels')}
    allowed = {'ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/slides/slide3.xml', 'docProps/core.xml', '[Content_Types].xml'}
    assert changed <= allowed, changed - allowed


def browsers():
    if os.environ.get('PR_BROWSER'):
        return [os.environ['PR_BROWSER']]
    found = [shutil.which(n) for n in ('google-chrome', 'chromium', 'microsoft-edge')]
    for base in (r'C:\Program Files', r'C:\Program Files (x86)'):
        found += [base + r'\Google\Chrome\Application\chrome.exe', base + r'\Microsoft\Edge\Application\msedge.exe']
    found = [p for p in found if p and Path(p).is_file()]
    if not found:
        raise RuntimeError('Indica la ruta del navegador en PR_BROWSER.')
    return found


class Site(SimpleHTTPRequestHandler):
    """Sirve la aplicación y recibe los resultados de cada parte."""
    def log_message(self, *args):
        pass

    def do_POST(self):
        self.server.results.put(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        self.send_response(204)
        self.end_headers()


def run(browser, folder, first, count):
    """Ejecuta `count` partes desde `first`, con su propio perfil y sus propios archivos."""
    site = folder / 'web'
    for name in ('js', 'css'):
        shutil.copytree(ROOT / name, site / name)
    shutil.copyfile(ROOT / 'tests/browser.js', site / 'browser.js')
    original = fixture()
    page = (ROOT / 'index.html').read_text(encoding='utf8')
    data = f'<script>window.fixture="{base64.b64encode(original).decode()}"</script><script src="browser.js"></script></body>'
    (site / 'index.html').write_text(page.replace('</body>', data), encoding='utf8')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Site, directory=str(site))) as server:
        server.results = queue.Queue()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        args = [browser, '--headless', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu',
                '--disable-background-networking', '--edge-skip-compat-layer-relaunch', '--remote-debugging-port=0',
                '--user-data-dir=' + str(folder / 'perfil'), '--window-size=1366,820', f'http://127.0.0.1:{server.server_port}/index.html?step={first}']
        if sys.platform.startswith('linux') and os.geteuid() == 0:
            args.insert(1, '--no-sandbox')
        proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        lines = []
        try:
            for _ in range(count):
                try:
                    result = server.results.get(timeout=120)
                except queue.Empty:
                    raise RuntimeError(f'La parte {first + 1} no terminó en dos minutos.') from None
                if 'error' in result:
                    raise RuntimeError(f"Parte {result['step'] + 1}, tras «{(result['checks'] or ['el arranque'])[-1]}»: {result['error']}")
                lines += [f"  ✓ {c}" for c in result['checks']]
                if result['step'] == 0:
                    check_saved(original, base64.b64decode(result['saved']))
                    lines.append('  ✓ python-pptx abre el archivo guardado y solo cambiaron las diapositivas editadas')
        finally:
            proc.terminate()
            proc.wait(20)
            server.shutdown()
        return lines


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    failed = False
    for path in browsers():
        print('===', Path(path).stem, '===', flush=True)
        with tempfile.TemporaryDirectory(prefix='presentaciones-pruebas-', ignore_cleanup_errors=True) as work, ThreadPoolExecutor(3) as pool:
            jobs = []
            for first, count in ((0, 2), (2, 1), (3, 1)):
                folder = Path(work).resolve() / str(first)
                folder.mkdir()
                jobs.append(pool.submit(run, path, folder, first, count))
            for job in jobs:
                try:
                    print('\n'.join(job.result()), flush=True)
                except Exception as e:
                    failed = True
                    print('  ✗', type(e).__name__, e, flush=True)
    print('Hay fallos.' if failed else 'Todo correcto.')
    sys.exit(failed)

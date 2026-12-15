# Builds icon + store images from the real compiled core output. Run from the product folder.
import subprocess, sys, os, tempfile
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp()
subprocess.check_call(['node', os.path.join(root, 'tools', 'dump.js'), tmp])
W, H, TB, SB = 1280, 800, 34, 26
def font(sz, bold=False):
    for f in (['segoeuib.ttf'] if bold else ['segoeui.ttf']):
        try: return ImageFont.truetype(f, sz)
        except Exception: pass
    return ImageFont.load_default()
def frame(shot, out, title):
    img = Image.new('RGB', (W, H), '#1e1e1e'); d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, TB], fill='#3c3c3c')
    for i, c in enumerate(('#ff5f56', '#ffbd2e', '#27c93f')): d.ellipse([14 + i * 22, 11, 26 + i * 22, 23], fill=c)
    d.text((W // 2, TB // 2), title, fill='#cccccc', font=font(14), anchor='mm')
    img.paste(Image.open(shot).convert('RGB').resize((W, H - TB - SB)), (0, TB))
    d.rectangle([0, H - SB, W, H], fill='#007acc')
    d.text((12, H - SB // 2), 'Rendered from the extension\'s real output (core modules + generated HTML) - not a captured VS Code window', fill='white', font=font(12), anchor='lm')
    img.save(out)
def icon(path, glyph):
    S = 512; im = Image.new('RGB', (S, S), '#1f6feb'); d = ImageDraw.Draw(im)
    glyph(d, S); im.resize((128, 128), Image.LANCZOS).save(path)
os.makedirs(os.path.join(root, 'store'), exist_ok=True); os.makedirs(os.path.join(root, 'media'), exist_ok=True)
def glyph(d, S):
    d.rounded_rectangle([60, 60, S - 60, S - 60], 40, fill='#ffffff')
    for r in range(3):
        y = 120 + r * 120
        d.ellipse([110, y, 160, y + 50], fill=['#f14c4c', '#cca700', '#1f9d55'][r])
        d.rounded_rectangle([190, y + 10, 400 - r * 40, y + 40], 12, fill='#1f2a44')
    d.line([(110, 140), (135, 165), (150, 120)], fill='white', width=8)
icon(os.path.join(root, 'media', 'icon.png'), glyph)
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge', headless=True)
    pg = b.new_page(viewport={'width': W, 'height': H - TB - SB})
    s = os.path.join(tmp, 's1.png')
    pg.goto('file:///' + os.path.join(tmp, 'tree.html').replace('\\', '/')); pg.screenshot(path=s)
    frame(s, os.path.join(root, 'store', 'screenshot_1.png'), 'Explorer - Todo Tree Pro: priority grouping (Pro) and file grouping (free)')
    pg.goto('file:///' + os.path.join(tmp, 'report.html').replace('\\', '/')); pg.screenshot(path=s)
    frame(s, os.path.join(root, 'store', 'screenshot_2.png'), 'todo-report.md - Markdown export (Pro)')
    b.close()
print('ok')

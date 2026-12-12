# Сборка одной страницы из исходников: python3 build.py
# Читает src/ и data/, пишет dist/index.html
import json, re, base64, os, glob
here = os.path.dirname(os.path.abspath(__file__)) + '/'
r = lambda n: open(here + n, encoding='utf-8').read()
FONTS = [('Wix Madefor Display', 'wix-madefor-display', '400 800'), ('Golos Text', 'golos-text', '400 900')]
RANGES = {'cyrillic': 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
          'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
          'latin': 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'}
faces = []
for name, slug, w in FONTS:
    for sub, rng in RANGES.items():
        b = base64.b64encode(open(f'{here}src/fonts/{slug}-{sub}-wght-normal.woff2', 'rb').read()).decode()
        faces.append(f"@font-face{{font-family:'{name}';font-style:normal;font-weight:{w};font-display:swap;src:url(data:font/woff2;base64,{b}) format('woff2');unicode-range:{rng}}}")
# порядок: основа, потом дополнения x-*.css и x-*.js по алфавиту, запуск zz-boot.js последним
base_css = ['base.css', 'home.css', 'flow.css', 'cabinet.css']
base_js = ['data.js', 'tiles.js', 'home.js', 'flow.js', 'performer.js', 'selection.js', 'app.js']
ext_css = sorted(os.path.basename(p) for p in glob.glob(here + 'src/css/x-*.css'))
ext_js = sorted(os.path.basename(p) for p in glob.glob(here + 'src/js/x-*.js'))
css = '\n'.join(r('src/css/' + n) for n in base_css + ext_css)
js = '\n'.join(r('src/js/' + n) for n in base_js + ext_js + ['zz-boot.js'])
def blob(path, default):
    try: return json.dumps(json.load(open(here + path, encoding='utf-8')), ensure_ascii=False, separators=(',', ':'))
    except FileNotFoundError: return default
photos = {}
for p in sorted(glob.glob(here + 'data/photos/*.jpg')):
    photos[os.path.basename(p)[:-4]] = 'data:image/jpeg;base64,' + base64.b64encode(open(p, 'rb').read()).decode()
ackk = json.loads(blob('data/ackk.json', '{"companies":[]}'))
js = (js.replace('/*DATA*/null', blob('data/seed.json', 'null')).replace('/*MARKET*/[]', blob('data/market.json', '[]'))
        .replace('/*PHOTOS*/{}', json.dumps(photos, separators=(',', ':'))).replace('/*CTEXT*/{}', blob('data/cases_text.json', '{}')).replace('/*QBANK*/null', blob('data/questions.json', 'null')).replace('/*VIZ*/{}', blob('data/cases_viz.json', '{}')).replace('/*ACKK*/[]', json.dumps(ackk.get('companies', []), ensure_ascii=False, separators=(',', ':'))))
assert '</script' not in js.lower()
out = r('src/shell.html').replace('/*FONTS*/', '\n'.join(faces)).replace('/*CSS*/', css).replace('/*JS*/', js)
os.makedirs(here + 'dist', exist_ok=True)
open(here + 'dist/index.html', 'w', encoding='utf-8').write(out)
text = re.sub(r'base64,[A-Za-z0-9+/=]+', '', out)
print('bytes', len(out.encode()), '| фото', len(photos), '| ёлочки и длинные тире:', len(re.findall(r'[«»—]', text)))

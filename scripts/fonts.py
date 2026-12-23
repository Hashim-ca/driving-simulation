"""Makes the small font files in media/fonts from the @fontsource npm packages: only the letters the game uses.
Usage: pip install fonttools brotli; npm i --prefix /tmp/f @fontsource/barlow ... ; python3 scripts/fonts.py /tmp/f/node_modules/@fontsource"""
import sys, os
from fontTools import subset
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'media', 'fonts'); os.makedirs(OUT, exist_ok=True)
ASCII = ''.join(map(chr, range(32, 127))); UI = ASCII + '\u00a0©·–—‘’“”…×→←↑↓éêñōệü'; SIGN = ASCII + '\u00a0’·–éêñ'
# name of the file: (package, weight, letters)
SET = {
  'barlow-500': ('barlow', 500, UI), 'barlow-600': ('barlow', 600, UI), 'barlow-title': ('barlow', 300, 'SoMa Drive'),
}
CAPS = ''.join(c for c in ASCII if not c.islower()) + '\u00a0’·–'
SET.update({
  'overpass-700': ('overpass', 700, SIGN), 'overpass-800': ('overpass', 800, SIGN),       # road signs, street names, plates, trains
  'hanken-grotesk': ('hanken-grotesk', 600, SIGN), 'jost': ('jost', 500, SIGN), 'archivo-black': ('archivo-black', 400, SIGN), 'archivo-narrow': ('archivo-narrow', 700, SIGN),
  'krona-one': ('krona-one', 400, SIGN), 'league-gothic': ('league-gothic', 400, SIGN), 'rokkitt': ('rokkitt', 700, SIGN), 'fraunces': ('fraunces', 600, SIGN),
  'libre-caslon': ('libre-caslon-text', 700, SIGN), 'cinzel': ('cinzel', 600, CAPS), 'yellowtail': ('yellowtail', 400, SIGN), 'tilt-neon': ('tilt-neon', 400, SIGN),
  'fredoka': ('fredoka', 600, SIGN), 'dm-mono': ('dm-mono', 500, SIGN), 'caveat-brush': ('caveat-brush', 400, SIGN),
})
tot = 0
for out, (pkg, w, text) in SET.items():
    f = f'{SRC}/{pkg}/files/{pkg}-latin-{w}-normal.woff2'; p = os.path.join(OUT, out + '.woff2')
    o = subset.Options(); o.flavor = 'woff2'; o.hinting = False; o.desubroutinize = True; o.layout_features = ['kern', 'mark', 'ccmp', 'tnum', 'lnum'] ; o.name_IDs = [0, 1, 2, 13, 14]; o.notdef_outline = True
    font = subset.load_font(f, o); s = subset.Subsetter(o); s.populate(text=text); s.subset(font); subset.save_font(font, p, o)
    miss = [c for c in text if ord(c) not in font.getBestCmap()]; n = os.path.getsize(p); tot += n; print(f'{out:22}{n / 1024:6.1f} KB  missing {"".join(miss)}')
print(f'total {tot / 1024:.1f} KB')

#!/usr/bin/env python3
"""Makes media/clouds.jpg, the picture of the low clouds, with scripts/sky/clouds.c. Usage: python3 scripts/sky/clouds.py
Where the clouds stand is read from src/far.js (PLACES), so each is lit from the side on which the sun stands for it."""
import json, math, os, re, subprocess, sys, tempfile
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
places = json.loads(re.search(r'const PLACES = (\[\[.*?\]\]);', open(os.path.join(ROOT, 'src/far.js')).read(), re.S).group(1))
sky = open(os.path.join(ROOT, 'src/sky.js')).read()
height, compass, axis = [float(re.search(r'\b%s = ([\d.]+)' % n, sky).group(1)) for n in ('ALT', 'AZ', 'AX')]  # degrees, as src/sky.js has them
SUN = (math.cos(math.radians(compass - axis)), math.cos(math.radians(compass - axis - 90)))  # x and z of the way to the sun
rows = []
for x, z, width, high, ragged in places:
    # angle from the way to the cloud round to the way to the sun, clockwise from above; looking along +x the right hand is +z
    cloud, sun = math.atan2(z, x), math.atan2(SUN[1], SUN[0])
    rows.append('{ %.1f, %d, %d, %.2f },' % (math.degrees(sun - cloud), width, high, ragged))
with tempfile.TemporaryDirectory() as t:
    open(os.path.join(t, 'clouds.inc'), 'w').write('\n'.join(rows))
    open(os.path.join(t, 'sun.inc'), 'w').write('static const float HEIGHT = %.2f;' % height)
    subprocess.check_call(['cc', '-O3', '-march=native', '-I', t, '-o', t + '/clouds', HERE + '/clouds.c', '-lm', '-lpthread'])
    subprocess.check_call([t + '/clouds', t + '/out.ppm'])
    im = Image.open(t + '/out.ppm')
    if len(sys.argv) > 1: im.save(sys.argv[1])
    im.save(os.path.join(ROOT, 'media/clouds.jpg'), quality=86, subsampling=0, optimize=True)
print(os.path.getsize(os.path.join(ROOT, 'media/clouds.jpg')), 'bytes')

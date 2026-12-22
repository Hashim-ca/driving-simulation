"""Fetches the one MakeHuman file that is too big for this repository (targets.npz, 31 MB, CC0) into models/mh/. Only needed to rebuild the people.
Usage: python3 models/get_makehuman.py"""
import glob, os, subprocess, sys, tempfile, zipfile
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mh', 'targets.npz')
if os.path.exists(out): sys.exit('Already there: ' + out)
with tempfile.TemporaryDirectory() as t:
    subprocess.run([sys.executable, '-m', 'pip', 'download', 'makehuman==1.3.2', '--no-deps', '-q', '-d', t], check=True)
    with zipfile.ZipFile(glob.glob(os.path.join(t, '*.whl'))[0]) as z, open(out, 'wb') as f: f.write(z.read('makehuman/data/targets.npz'))
print('Wrote', out)

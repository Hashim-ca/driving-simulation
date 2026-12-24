"""Small corrections to src/city.json found by walking the map with city data in hand (data/out_real_truth.md). Safe to run again.
4th Street: the posted limit is 20 mph (DataSF speed limits, 3t7b-gebn), one sign between Bryant and Brannan still said 25."""
import json, os
P = os.path.join(os.path.dirname(__file__), '../../src/city.json'); d = json.load(open(P)); s25, s20 = d['sgn'].index('speed25'), d['sgn'].index('speed20'); n = 0
for s in d['signs']:
    if s[0] == s25 and abs(s[1] + 27700) < 900 and -24000 < s[2] < 26000: s[0] = s20; n += 1
if n: json.dump(d, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
print(n, 'signs mended')

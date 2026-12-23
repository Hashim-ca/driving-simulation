# Adds the wooden poles of South Park to src/city.json (they are missing in OpenStreetMap). Run from the project folder; running it twice changes nothing.
# SOURCED: they stand in KartaView 2028487, 2028488, 580330 (north side) and 3855111, 3855121 (south side), 2016, and in the street picture of September 2026
# (north side, wires all along). Positions by eye from the houses next to them, about 3 m; the spacing between is assumed.
import re
P = [[5850, -17800, 0.0], [10500, -17850, 0.0], [14850, -17850, 0.0], [19400, -17850, 0.0], [17600, -13850, 3.14], [20900, -13900, 3.14]]
s = open('src/city.json').read(); m = re.search(r'"pole":\s*\[(.*?)\]\]', s, re.S)
have = m[0].replace(' ', ''); add = [p for p in P if '[%d,%d,' % tuple(p[:2]) not in have]
if add: s = s[:m.end() - 1] + ''.join(',[%d,%d,%g]' % tuple(p) for p in add) + s[m.end() - 1:]; open('src/city.json', 'w').write(s)
print(len(add), 'added')

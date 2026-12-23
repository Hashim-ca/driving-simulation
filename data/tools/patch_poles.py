# Adds the wooden poles of South Park to src/city.json (they are missing in OpenStreetMap). Run from the project folder; running it twice changes nothing.
# SOURCED: they stand in KartaView 2028484, 2028485, 2028488, 580328, 580330 (north side) and 3855111, 3855121 (south side), 2016, and in the street picture of September 2026
# (north side, wires all along). The three in Jack London Alley: landmark report of the Gran Oriente houses, pages 19 and 20, and KartaView 2028480. Positions by eye from the houses next to them, about 3 m; the spacing between is assumed.
import re
P = [[5850, -17800, 0.0], [9700, -17850, 0.0], [14450, -17850, 0.0], [19200, -17850, 0.0], [17600, -13850, 3.14], [20900, -13900, 3.14], [14290, -10150, 1.57], [14290, -12900, 1.57], [14330, -21900, 1.57]]
s = open('src/city.json').read(); m = re.search(r'"pole":\s*\[(.*?)\]\]', s, re.S)
have = m[0].replace(' ', ''); add = [p for p in P if '[%d,%d,' % tuple(p[:2]) not in have]
if add: s = s[:m.end() - 1] + ''.join(',[%d,%d,%g]' % tuple(p) for p in add) + s[m.end() - 1:]; open('src/city.json', 'w').write(s)
print(len(add), 'added')

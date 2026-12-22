from geo import *
import collections,xml.etree.ElementTree as ET
J=lambda f:json.load(open(f+'.json'))
c=J('curbs');print(collections.Counter((x.get('layer'),x.get('featsubtyp'),x['the_geom']['type']) for x in c))
for x in c[:4]:g=lshape(shape(x['the_geom']));print(g.geom_type,[round(v) for v in g.bounds],round(g.area),len(str(x)))
C=J('contours');print(sorted({float(x['elevation']) for x in C}),collections.Counter(x['isoline_ty'] for x in C))
s=J('signs');act=[x for x in s if not x.get('retirement_date')]
print(len(act),collections.Counter(x.get('status_code') for x in s))
print(collections.Counter((x.get('sign_code'),x.get('legend')) for x in act).most_common(60));print({k:v for k,v in act[5].items()})
t=J('trees');print(collections.Counter(x['species'] for x in t).most_common(22))
print({k:v for k,v in J('muni')[0].items()});print(collections.Counter(x.get('cap_color') for x in J('meters')))
print({k:v for k,v in J('signals')[0].items()})
r=ET.parse('map.osm').getroot();nd={n.get('id'):loc(float(n.get('lat')),float(n.get('lon'))) for n in r.iter('node')}
T=lambda e:{t.get('k'):t.get('v') for t in e.findall('tag')}
inb=lambda p:-330<p[0]<340 and -300<p[1]<300
k=collections.Counter()
for n in r.iter('node'):
  t=T(n)
  if inb(nd[n.get('id')]):
    for q in('highway','amenity','natural','barrier','emergency','man_made','traffic_calming','power','railway','public_transport'):
      if q in t:k[q+'='+t[q]]+=1
print(k)
for w in r.iter('way'):
  t=T(w);p=[nd[x.get('ref')] for x in w.findall('nd')]
  if t.get('name') in('3rd Street','Townsend Street','South Park','4th Street','Bryant Street','2nd Street','King Street','Brannan Street') and t.get('highway') not in('footway',) and any(map(inb,p)):
    print(t['name'],[round(v) for v in p[0]+p[-1]],{a:b for a,b in t.items() if a in('lanes','oneway','width','turn:lanes','cycleway:left','cycleway:right','cycleway','highway','lanes:bus','busway','parking:both','parking:left','parking:right','maxspeed')})

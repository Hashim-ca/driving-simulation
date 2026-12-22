import subprocess,json,urllib.parse
B="37.7845,-122.4005,37.7755,-122.3878"
def get(id,where='',order='',limit=20000,name=None):
    q={'$limit':limit}
    if where:q['$where']=where
    if order:q['$order']=order
    u=f"https://data.sfgov.org/resource/{id}.json?"+urllib.parse.urlencode(q)
    r=subprocess.run(['curl','-sL','-m','90',u],capture_output=True,text=True).stdout
    try:d=json.loads(r)
    except Exception:print(name,'BAD',r[:200]);return
    if isinstance(d,dict):print(name,'ERR',str(d)[:260]);return
    json.dump(d,open(name+'.json','w'));print(name,len(d),list(d[0])[:40] if d else '')
def cat(q):
    u="https://data.sfgov.org/api/catalog/v1?"+urllib.parse.urlencode({'q':q,'limit':5,'domains':'data.sfgov.org','search_context':'data.sfgov.org'})
    r=subprocess.run(['curl','-sL','-m','30',u],capture_output=True,text=True).stdout
    try:
        for x in json.loads(r)['results']:print('  ',q,'|',x['resource']['id'],x['resource']['name'],x['resource']['type'])
    except Exception as e:print(q,r[:100])
get('ynuv-fyni',f"intersects(shape,'POLYGON((-122.4005 37.7755,-122.3878 37.7755,-122.3878 37.7845,-122.4005 37.7845,-122.4005 37.7755))')",name='bldg')
get('tkzw-k3nq',"latitude between 37.7755 and 37.7845 and longitude between -122.4005 and -122.3878",name='trees')
for q in['parking meters','traffic signals','stop signs','bicycle parking racks','streetlights','assessor property tax rolls year built','mobile food facility permit','color curb','bikeway network','elevation contours','public art','speed limits','sidewalk widths','street centerlines','crosswalks','shared spaces parklet','muni stops','bus shelters']:cat(q)

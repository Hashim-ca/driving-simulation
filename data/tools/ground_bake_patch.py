"""From the ground owner. Run in data/: python3 ground_bake_patch.py && python3 bake.py. Three edits to bake.py, each applied once.
1 rails taken off the kerbed blocks, slivers and needless points dropped: halves the sidewalk triangles and makes city.json smaller
2 the King St sidewalk between x 290 and 480 on the bay side, which was missing
3 off-street lidar bumps smoothed (roads keep their exact heights)"""
s=open('bake.py').read()
def R(tag,a,b):
    global s
    if tag in s:print('already there:',tag[:50]);return
    assert s.count(a)==1,(a[:70],s.count(a));s=s.replace(a,b)
c='# rails run in the street, not on the kerb'
R(c,"BL=BL.buffer(.15,join_style=2).buffer(-.15,join_style=2)\n","BL=BL.buffer(.15,join_style=2).buffer(-.15,join_style=2)\nBL=BL.difference(RAILW).buffer(-.12).buffer(.12).simplify(.04).buffer(0)  "+c+"; drop slivers and needless points\n")
R('.union(sbox(290,240,480,330))',"shore=LAND.boundary.intersection(REG.buffer(-1)).buffer(60);prom=LAND.intersection(shore).intersection(sbox(300,-456,1240,330))","shore=LAND.boundary.intersection(REG.buffer(-1)).buffer(60).union(sbox(290,240,480,330));prom=LAND.intersection(shore).intersection(sbox(290,-456,1240,330))")
c='# away from the streets the lidar still holds building stubs and holes'
R(c,"    np.save('aer/H.npy',H)\n","    np.save('aer/H.npy',H)\n"+c+": smooth them out, more the farther from a road\n_R=unary_union([LineString(p) for p,t,_,_ in WY if t.get('highway') in('primary','secondary','tertiary','residential','unclassified') and len(p)>1 and t.get('bridge')!='yes' and t.get('tunnel')!='yes'])\n_w=np.array([[min(max((_R.distance(Point(x,z))-9)/10,0),1) for x in gx] for z in gz])\nfor _ in range(3):H=H*(1-_w)+gaussian_filter(H,1.6)*_w\n")
open('bake.py','w').write(s);print('bake.py patched')

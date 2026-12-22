"""Look at vehicles: python3 viewcars.py out.png name[,name..] [views=fq,rq,side] [width] [height] [samples]. One row per vehicle. CARS_OUT picks the folder."""
import bpy, sys, math, os
from mathutils import Vector
from PIL import Image
out, L = sys.argv[1], sys.argv[2].split(','); VW = (sys.argv[3] if len(sys.argv) > 3 else 'fq,rq,side').split(','); w = int(sys.argv[4]) if len(sys.argv) > 4 else 640; h = int(sys.argv[5]) if len(sys.argv) > 5 else 400; ns = int(sys.argv[6]) if len(sys.argv) > 6 else 20
D = os.environ.get('CARS_OUT', 'cars'); COL = dict(coupe=(.006,.006,.007), ev=(.55, .05, .02), sedan=(.03, .08, .2), hatch=(.35, .37, .39), suv=(.09, .16, .2), pickup=(.045, .05, .055), van=(.85, .85, .83))
# view: azimuth from the front (degrees, + = the car's left side), camera height, distance factor, look-at height, look-at forward
V = dict(fq=(35, 1.5, 1.0, .62, 0), fq2=(-50, 1.2, 1.0, .62, 0), rq=(145, 1.9, 1.0, .62, 0), rq2=(-150, 1.6, 1.0, .62, 0), side=(90, 1.0, 1.05, .66, 0), front=(0, .9, .95, .66, 0), rear=(180, 1.1, .95, .66, 0), game=(180, 2.6, 1.1, .75, 0), top=(150, 6, .75, .6, 0),
         nose=(28, 1.0, .5, .62, 1.6), tail=(153, 1.2, .5, .7, -1.6), wheel=(75, .6, .36, .4, 1.4), cabin=(65, 1.35, .45, 1.05, .1))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; tiles = []
c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; c.sensor_width = 36
l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; l.angle = .01; lo = bpy.data.objects.new('s', l); sc.collection.objects.link(lo); lo.rotation_euler = (math.radians(48), 0, math.radians(200))
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[2], r.inputs[0]); nt.links.new(r.outputs[0], nt.nodes['Background'].inputs[0])
e = r.color_ramp.elements; e[0].position = 0; e[0].color = (.16, .16, .17, 1); e[1].position = 1; e[1].color = (.18, .34, .66, 1)
for p, k in ((.02, (.20, .19, .18, 1)), (.10, (.30, .28, .27, 1)), (.13, (.80, .84, .88, 1)), (.45, (.38, .55, .82, 1))): q = e.new(p); q.color = k
bpy.ops.mesh.primitive_plane_add(size=400); pl = bpy.context.object; pm = bpy.data.materials.new('p'); pm.use_nodes = True; pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.10, .10, .105, 1); pm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; pl.data.materials.append(pm)
sc.render.engine = 'CYCLES'; sc.cycles.samples = ns; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = w, h
for f in L:
    pre = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{D}/{f}.glb'); new = [o for o in bpy.data.objects if o not in pre]; size = 0
    for o in new:
        if o.type != 'MESH': continue
        size = max(size, max(abs(v.co.y) for v in o.data.vertices)); m = bpy.data.materials.new(o.name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; nm = o.name.split('.')[0]
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = o.data.color_attributes[0].name; t = nt.nodes.new('ShaderNodeMix'); t.data_type = 'RGBA'; t.inputs[6].default_value = (1, 1, 1, 1); t.inputs[7].default_value = (*COL.get(f.replace('_lo', ''), (1, 1, 1)), 1); nt.links.new(vc.outputs['Alpha'], t.inputs[0])
        x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; nt.links.new(vc.outputs[0], x.inputs[6]); nt.links.new(t.outputs[2], x.inputs[7]); col = x.outputs[2]
        nt.links.new(col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = {'gloss': .12, 'glass': .03}.get(nm, .6); b.inputs['Metallic'].default_value = .28 if nm == 'gloss' else 0
        if nm in ('lamps', 'brake'): nt.links.new(col, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.2 if nm == 'lamps' else .4
        gm = nt.nodes.new('ShaderNodeNewGeometry'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader')           # hide back faces, as the game does
        o_ = nt.nodes['Material Output']; nt.links.new(gm.outputs['Backfacing'], mx.inputs[0]); nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o_.inputs[0])
        if nm == 'glass': b.inputs['Alpha'].default_value = .45
        o.data.materials.clear(); o.data.materials.append(m)
    for v in VW:
        az, H, k, lh, lf = V[v]; a = math.radians(az); d = size * 3.1 * k; tgt = Vector((0, lf * size / 2.4, lh * (1 if size < 3 else size / 3.6))); co.location = tgt + Vector((-math.sin(a) * d, math.cos(a) * d, 0)); co.location.z = H * (1 if size < 3 else size / 4)
        co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler(); c.lens = 50; p = f'{out}.{len(tiles)}.png'; sc.render.filepath = p; bpy.ops.render.render(write_still=True); tiles.append(Image.open(p).convert('RGB')); os.remove(p)
    for o in new: bpy.data.objects.remove(o)
n = min(len(VW), int(os.environ.get("NCOL", len(VW)))); im = Image.new('RGB', (w * n, h * ((len(tiles) + n - 1) // n))); [im.paste(t, (i % n * w, i // n * h)) for i, t in enumerate(tiles)]; im.save(out)

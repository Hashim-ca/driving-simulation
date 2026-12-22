"""preview renders: python3 pview.py out.png p0,p1 clip frame shot [size]   shot = face | body | lod | faces (three angles) | hand"""
import bpy,sys,math,os
from mathutils import Vector
out,fs,act,fr,mode=sys.argv[1],sys.argv[2].split(','),sys.argv[3],int(sys.argv[4]),sys.argv[5];D=os.environ.get('PDIR',os.path.join(os.path.dirname(os.path.abspath(__file__)),'people',''))
S=float(os.environ.get('S','1'))
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.fps=24
rots={'body':(25,205),'side':(90,),'front':(0,),'lod':(25,205),'face':(18,),'faces':(0,40,90),'back':(150,),'hand':(30,-60),'three':(20,90,180),'bust':(25,),'busts':(20,90,170),'legs':(25,205),'torso':(20,200)}[mode];step={'body':1.0,'side':1.1,'front':.9,'lod':1.0,'three':.95,'hand':.7,'bust':.62,'busts':.62,'legs':.9,'torso':.8}.get(mode,.42);x=0;head=None
for f in fs:
    for r in rots:
        pre=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=D+f+'.glb')
        for o in [o for o in bpy.data.objects if o not in pre]:
            if o.name.startswith('lod'):o.hide_render=(mode!='lod')
            if o.name.startswith('body') and mode=='lod':o.hide_render=True
            if o.type=='ARMATURE':
                e=bpy.data.objects.new('e',None);sc.collection.objects.link(e);e.location=(x,0,0);e.rotation_euler=(0,0,math.radians(r));o.parent=e;arm=o
                if o.animation_data:
                    for t in o.animation_data.nla_tracks:t.mute=t.name.split('.')[0]!=act
                    o.animation_data.action=None
        x+=step
sc.frame_set(fr);bpy.context.view_layer.update();n=(x/step);hz=(arm.matrix_world@arm.pose.bones['head'].head).z
c=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);sc.camera=co;cx=(x-step)/2
hs={'hand':.8,'bust':.62,'busts':.62,'legs':1.0,'torso':.85}.get(mode,.40 if mode in('face','faces','back') else 2.05);cz=hz+.075 if hs<.5 else (.95 if hs>1 else 1.05);cz={'legs':.48,'torso':hz-.28,'bust':hz+.0,'busts':hz}.get(mode,cz);dist=2.2*max(1,x/1.5) if hs<.7 else 9;co.location=(cx,-dist,cz+(0 if hs<1.2 else .1));co.rotation_euler=(math.radians(90 if hs<1.2 else 89.4),0,0);c.sensor_fit='VERTICAL';c.angle=2*math.atan(hs/2/dist)
if os.environ.get('ONE'):
    for m in bpy.data.materials:
        if m.name.startswith('person') and m.use_nodes:
            nt=m.node_tree;b=nt.nodes.get('Principled BSDF');g=nt.nodes.new('ShaderNodeNewGeometry');i=nt.nodes.new('ShaderNodeMath');i.operation='SUBTRACT';i.inputs[0].default_value=1;nt.links.new(g.outputs['Backfacing'],i.inputs[1]);nt.links.new(i.outputs[0],b.inputs['Alpha'])
def light(rx,rz,e,a=.02):
    l=bpy.data.lights.new('s','SUN');l.energy=e;l.angle=a;lo=bpy.data.objects.new('s',l);sc.collection.objects.link(lo);lo.rotation_euler=(math.radians(rx),0,math.radians(rz))
light(52,38,3.2);w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=(.62,.70,.82,1);b.inputs[1].default_value=.75
sc.render.engine='CYCLES';sc.cycles.samples=int(os.environ.get('SPP',12));sc.cycles.use_denoising=False;sc.view_settings.view_transform='Standard';sc.cycles.max_bounces=3
h=int((700 if hs>1 else 560)*S);sc.render.resolution_y=h;sc.render.resolution_x=int(h*x/hs);sc.render.filepath=out;bpy.ops.render.render(write_still=True)

"""Build the keyboard, mouse, and clasp hardware scene.

Exports assets/hardware.glb for Three.js and saves hardware.blend beside this script.
Run from the blender/ folder with Blender 4.0 or newer, so that `common` can be imported.
"""
import math
from math import pi, sin, cos
from pathlib import Path

import bpy

from common import area, assign, box, camera, mat, setup

OUT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
setup()
frame=mat('Graphite',(.023,.026,.03),.34,.68)
rubber=mat('Elastomer',(.009,.011,.013),.66,.035)
alloy=mat('Aluminium',(.54,.56,.59),.29,.79)
polish=mat('Polished',(.78,.81,.85),.20,.92)
def curve(v):
    """Signed 0.61 power that squares off the mouse shell profile."""
    return math.copysign(abs(v)**.61,v)
def button(name,loc,rad,depth,m,axis='z'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=rad,depth=depth,location=loc)
    o=bpy.context.object
    if axis=='y':o.rotation_euler.x=pi/2
    if axis=='x':o.rotation_euler.y=pi/2
    b=o.modifiers.new('Chamfer','BEVEL')
    b.width=min(rad/5,depth/4)
    b.segments=3
    o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return assign(o,name,m)
X=.16
box('Display housing',(X,.013,1.06),(2,.055,1.22),frame,.019,7)
box('Display lip',(X,-.018,1.06),(1.996,.024,1.216),alloy,.01,5)
box('Bezel',(X,-.024,1.06),(1.991,.021,1.211),frame,.009,5)
box('Black glass',(X,-.034,1.06),(1.948,.002,1.148),rubber,.0007)
box('Status lens',(X+.9,-.035,.472),(.021,.002,.003),polish,.0008)
box('Hinge',(X,.095,.53),(.24,.11,.155),rubber,.031,6)
box('Column',(X,.11,.302),(.185,.056,.57),alloy,.013,6)
box('Column seat',(X,.11,.038),(.198,.069,.025),frame,.008)
box('Foot',(X,.05,.017),(.8,.46,.027),alloy,.01,5)
box('Foot liner',(X,.05,.004),(.77,.43,.008),rubber,.003)
box('KeyboardBase',(X,-.86,.01),(1.475,.476,.016),rubber,.006)
box('Keyboard',(X,-.86,.026),(1.5,.5,.034),alloy,.012,5)
box('Key well',(X,-.86,.043),(1.443,.461,.004),frame,.0018)
mouse_start=set(bpy.data.objects)
def body(name,profile,m,steps=64):
    verts=[]
    faces=[]
    for k,(w,d,h) in enumerate(profile):
        for i in range(steps):
            a=i*2*pi/steps
            y=curve(sin(a))
            # Crown the glass along its long axis and taper both ends into the metal rim.
            depth=y*d
            arch=(depth/.221)**2
            verts.append((w*curve(cos(a))*(1-.028*y),depth,h*(1-.54*arch)))
            if k:
                a=(k-1)*steps+i
                b=(k-1)*steps+(i+1)%steps
                faces.append((a,b,b+steps,a+steps))
    faces.append(tuple(reversed(range(steps))))
    faces.append(tuple(range(len(verts)-steps,len(verts))))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for f in mesh.polygons:f.use_smooth=True
    o=bpy.data.objects.new(name,mesh)
    sc.collection.objects.link(o)
    assign(o,name,m)
glass=mat('Touch glass',(.476,.50,.535),.24,.065)
body('Satin chassis',[(.077,.136,.007),(.084,.161,.011),(.099,.195,.024),(.106,.211,.04),(.107,.215,.049)],alloy)
body('Glass gasket',[(.107,.215,.049),(.108,.216,.051)],frame)
body('Touch surface',[(.108,.216,.051),(.110,.219,.054),(.111,.221,.059),(.110,.220,.063),
    (.107,.216,.067),(.099,.207,.072),(.087,.191,.076),(.070,.165,.080),
    (.050,.128,.0825),(.028,.083,.0836),(.009,.03,.084)],glass)
for side,x in (('L',-.062),('R',.062)):
    box(f'Glide_{side}',(x,0,.006),(.018,.277,.012),rubber,.005,4)
mouse_parts=set(bpy.data.objects)-mouse_start
clip_start=set(bpy.data.objects)
box('Backing plate',(0,0,-.021),(.076,.011,.048),alloy,.004,4)
box('Strap insert',(0,-.006,-.018),(.067,.004,.034),rubber,.0019)
for s in [-1,1]:
    box('Folded edge',(.036*s,-.006,-.018),(.004,.01,.041),polish,.0019,4)
    box('Latch ear',(.014*s,-.012,-.04),(.004,.012,.023),alloy,.0015)
box('Bridge_L',(0,-.007,-.003),(.075,.008,.007),polish,.003,5)
box('Bridge_R',(0,-.007,-.034),(.074,.008,.005),polish,.0022,5)
box('Hook',(0,-.013,-.047),(.026,.007,.041),alloy,.003)
box('Fold',(0,-.005,-.062),(.025,.021,.006),polish,.0028)
button('Hinge pin',(0,-.014,-.038),.005,.036,polish,'x')
button('Snap',(0,-.017,-.052),.006,.003,frame,'y')
button('Snap crown',(0,-.019,-.052),.0048,.002,polish,'y')
clip_parts=set(bpy.data.objects)-clip_start
groups={}
for o in list(sc.objects):
    role='Clasp' if o in clip_parts else 'Mouse' if o in mouse_parts else 'Board' if o.name in ['Keyboard','KeyboardBase','Key well'] else 'Desk'
    groups.setdefault(role,[]).append(o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
for name,items in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in items:o.select_set(True)
    bpy.context.view_layer.objects.active=items[0]
    bpy.ops.object.join()
    o=bpy.context.object
    o.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for uv in list(o.data.uv_layers):o.data.uv_layers.remove(uv)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(OUT.parent/'assets'/'hardware.glb'),export_format='GLB',use_selection=True,export_yup=True,export_cameras=False,export_lights=False)
# Set up an editable studio scene. The browser supplies the live display and key legends.
sc.objects['Mouse'].location=(1.19,-.86,0)
sc.objects['Clasp'].location=(-.73,-.08,.59)
box('Matte desk',(0,0,-.04),(6,3,.08),mat('Matte',(.76,.76,.76),.77),.012)
area('Softbox',(2,-1,3),(0,0,.5),110,(1,.96,.92),2,3)
area('Strip',(-2,-1,2),(0,0,.5),45,(.85,.91,1),1,2)
camera((-.32,-4.9,1.5),(.08,0,.73))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'hardware.blend'),compress=True)


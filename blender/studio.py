import bpy, math, os, sys
from mathutils import Vector
from math import pi, sin, cos
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
out=Path(__file__).resolve().parent
def mat(name,color,rough=.4,metal=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    return m
def assign(o,n,m):
    o.name=n
    o.data.materials.append(m)
    return o
def lathe(name,profile,m,loc=(0,0,0),segs=96):
    verts=[(max(r,.00001)*cos(2*pi*i/segs),max(r,.00001)*sin(2*pi*i/segs),z) for r,z in profile for i in range(segs)]
    faces=[]
    for k in range(len(profile)-1):
        for i in range(segs):
            j=(i+1)%segs
            faces.append((k*segs+i,k*segs+j,(k+1)*segs+j,(k+1)*segs+i))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for f in mesh.polygons:f.use_smooth=True
    o=bpy.data.objects.new(name,mesh)
    sc.collection.objects.link(o)
    o.location=loc
    return assign(o,name,m)
def box(name,center,size,material,bevel=0,steps=3):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    o=bpy.context.object
    o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        b=o.modifiers.new('Machined edge','BEVEL')
        b.width=bevel
        b.segments=steps
        b.harden_normals=True
        o.modifiers.new('Face normals','WEIGHTED_NORMAL')
    return assign(o,name,material)
def area(name,pos,target,power,color,w,h):
    d=bpy.data.lights.new(name,'AREA')
    d.shape='RECTANGLE'
    d.energy=power
    d.color=color
    d.size=w
    d.size_y=h
    o=bpy.data.objects.new(name,d)
    sc.collection.objects.link(o)
    o.location=pos
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    return o
def camera(pos,target):
    d=bpy.data.cameras.new('Studio camera')
    o=bpy.data.objects.new('Camera',d)
    sc.collection.objects.link(o)
    o.location=pos
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    sc.camera=o
    return d
def setup():
    sc.render.engine='CYCLES'
    sc.cycles.samples=8
    sc.cycles.use_denoising=True
    sc.cycles.max_bounces=4
    sc.cycles.diffuse_bounces=2
    sc.cycles.use_adaptive_sampling=True
    sc.cycles.adaptive_threshold=.045
    sc.render.resolution_percentage=100
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGB'
    sc.render.image_settings.color_depth='8'
    sc.view_settings.view_transform='AgX'
    sc.world=bpy.data.worlds.new('Ambient')
    sc.world.use_nodes=True
    sc.render.use_persistent_data=True
def save(name):
    sc.render.filepath=str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)
setup()
# Seated camera, with the pendant centered at 13.3%, 28% of the wall.
cam=camera((0,-12,-1.45),(0,0,0))
cam.type='ORTHO'
cam.ortho_scale=8
sc.render.resolution_x=2560
sc.render.resolution_y=1600
x=-2.936
z=1.108
origin=(x,0,z)
bronze=mat('Satin graphite',(.053,.049,.046),.29,.8)
inside=mat('Ivory enamel',(.75,.67,.51),.32,.14)
brass=mat('Champagne rim',(.64,.43,.21),.245,.9)
wire=mat('Charcoal textile cable',(.012,.014,.015),.67)
glass=mat('Opaline glass',(.6,.605,.61),.26)
wall=mat('Matte plaster',(.765,.755,.729),.92)
box('Bare wall',(0,1.25,0),(12,.1,9),wall)
lathe('Cable',[(.0095,.24),(.0095,2.4)],wire,origin,36)
lathe('Cable gland',[(.056,.191),(.056,.256),(.053,.261),(.027,.263),(.024,.29),(.011,.293)],bronze,origin)
lathe('Knurled ferrule',[(.058,.218),(.058,.238),(.056,.24)],brass,origin)
r=.425
profile=[(r,-.112),(r+.002,-.106)]+[(r*cos(i*pi/2/48),-.102+.321*sin(i*pi/2/48)) for i in range(49)]
lathe('Spun metal outer dome',profile,bronze,origin,160)
lathe('Reflector',[(max(0,a-.009),b-.005) for a,b in profile[::-1]],inside,origin,128)
lathe('Rolled edge',[(.415,-.111),(.418,-.117),(.425,-.117),(.428,-.114),(.428,-.106),(.424,-.104)],brass,origin,144)
lathe('Opal diffuser',[(.164*sin(i*pi/64),-.085-.126*cos(i*pi/64)) for i in range(65)],glass,origin)
fill=area('Key from right',(4,-2,3),(1,1,0),900,(1,.974,.95),5,4)
edge=area('Edge strip',(-5,-1.8,1.3),origin,110,(1,.88,.75),.45,3)
bounce=area('Front bounce',(-1,-4,-.6),origin,105,(.91,.94,1),2.5,1.5)
warm=area('Light pool',(x,-.1,z-.22),(x,1,.05),62,(1,.59,.22),.5,.5)
bulb=glass.node_tree.nodes.get('Principled BSDF')
bulb.inputs['Emission Color'].default_value=(1,.63,.29,1)
bulb.inputs['Emission Strength'].default_value=22
ambient=sc.world.node_tree.nodes.get('Background')
ambient.inputs[0].default_value=(.74,.80,.87,1)
ambient.inputs[1].default_value=.65
sc.view_settings.exposure=.42
bpy.ops.wm.save_as_mainfile(filepath=str(out/'pendant.blend'),compress=True)
save('studio-lit')
bulb.inputs['Emission Strength'].default_value=0
warm.data.energy=0
fill.data.energy=18
fill.data.color=(.59,.7,.88)
edge.data.energy=4
bounce.data.energy=2
ambient.inputs[1].default_value=.009
sc.view_settings.exposure=-.65
save('studio-unlit')


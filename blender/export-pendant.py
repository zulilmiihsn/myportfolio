"""Export the pendant from the saved Cycles scene in local coordinates for Three.js."""
from pathlib import Path
import bpy

folder = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
parts = ['Cable', 'Cable gland', 'Knurled ferrule', 'Spun metal outer dome',
         'Reflector', 'Rolled edge', 'Opal diffuser']
with bpy.data.libraries.load(str(folder / 'pendant.blend')) as (source, target):
    target.objects = parts
for obj in target.objects:
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (0, 0, 0)
    if obj.name == 'Cable':
        obj.scale.z = 16
        obj.location.z = -.24 * 15
    if obj.name == 'Opal diffuser':
        shader = obj.active_material.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Emission Strength'].default_value = 0
    if obj.name in ('Spun metal outer dome', 'Reflector', 'Opal diffuser'):
        decimate = obj.modifiers.new('Web resolution', 'DECIMATE')
        decimate.ratio = .32
bpy.ops.export_scene.gltf(
    filepath=str(folder.parent / 'assets' / 'pendant.glb'),
    export_format='GLB', export_apply=True, export_yup=True,
    export_lights=False, export_cameras=False
)

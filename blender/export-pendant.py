"""Export the pendant from the saved Cycles scene in local coordinates for Three.js."""
from pathlib import Path

import bpy

PARTS = [
    "Cable",
    "Cable_gland",
    "Knurled_ferrule",
    "Spun_metal_outer_dome",
    "Reflector",
    "Rolled_edge",
    "Opal_diffuser",
]
DECIMATED = ("Spun_metal_outer_dome", "Reflector", "Opal_diffuser")


def main():
    """Load the saved pendant parts, normalize them at the origin, and export assets/pendant.glb."""
    if bpy.app.version < (4, 0, 0):
        raise RuntimeError(f"Blender 4.0 or newer required, found {bpy.app.version_string}")

    folder = Path(__file__).resolve().parent
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(str(folder / "pendant.blend")) as (source, target):
        target.objects = PARTS
    for obj in target.objects:
        bpy.context.scene.collection.objects.link(obj)
        obj.location = (0, 0, 0)
        if obj.name == "Cable":
            obj.scale.z = 16
            obj.location.z = -0.24 * 15
        if obj.name == "Opal_diffuser":
            shader = obj.active_material.node_tree.nodes.get("Principled BSDF")
            shader.inputs["Emission Strength"].default_value = 0
        if obj.name in DECIMATED:
            decimate = obj.modifiers.new("Web resolution", "DECIMATE")
            decimate.ratio = 0.32
    bpy.ops.export_scene.gltf(
        filepath=str(folder.parent / "assets" / "pendant.glb"),
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_lights=False,
        export_cameras=False,
    )


if __name__ == "__main__":
    main()

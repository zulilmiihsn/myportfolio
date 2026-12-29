"""Build the pendant studio scene, save pendant.blend, and render the lit and unlit stills.

Run from the blender/ folder with Blender 4.0 or newer, so that `common` can be imported.
"""
from math import cos, pi, sin
from pathlib import Path

import bpy

from common import area, box, camera, lathe, mat, setup

OUT = Path(__file__).resolve().parent


def save(name):
    """Render the active scene to OUT/<name>.png."""
    bpy.context.scene.render.filepath = str(OUT / (name + ".png"))
    bpy.ops.render.render(write_still=True)


def main():
    """Build the pendant scene, save it, and render both lighting states."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup()

    # Seated camera, with the pendant centered at 13.3%, 28% of the wall.
    cam = camera((0, -12, -1.45), (0, 0, 0))
    cam.type = "ORTHO"
    cam.ortho_scale = 8
    scene.render.resolution_x = 2560
    scene.render.resolution_y = 1600

    x = -2.936
    z = 1.108
    origin = (x, 0, z)
    bronze = mat("Satin graphite", (0.053, 0.049, 0.046), 0.29, 0.8)
    inside = mat("Ivory enamel", (0.75, 0.67, 0.51), 0.32, 0.14)
    brass = mat("Champagne rim", (0.64, 0.43, 0.21), 0.245, 0.9)
    wire = mat("Charcoal textile cable", (0.012, 0.014, 0.015), 0.67)
    glass = mat("Opaline glass", (0.6, 0.605, 0.61), 0.26)
    wall = mat("Matte plaster", (0.765, 0.755, 0.729), 0.92)

    box("Bare_wall", (0, 1.25, 0), (12, 0.1, 9), wall)
    lathe("Cable", [(0.0095, 0.24), (0.0095, 2.4)], wire, origin, 36)
    lathe(
        "Cable_gland",
        [(0.056, 0.191), (0.056, 0.256), (0.053, 0.261), (0.027, 0.263), (0.024, 0.29), (0.011, 0.293)],
        bronze,
        origin,
    )
    lathe("Knurled_ferrule", [(0.058, 0.218), (0.058, 0.238), (0.056, 0.24)], brass, origin)

    r = 0.425
    profile = [(r, -0.112), (r + 0.002, -0.106)] + [
        (r * cos(i * pi / 2 / 48), -0.102 + 0.321 * sin(i * pi / 2 / 48)) for i in range(49)
    ]
    lathe("Spun_metal_outer_dome", profile, bronze, origin, 160)
    lathe("Reflector", [(max(0, a - 0.009), b - 0.005) for a, b in profile[::-1]], inside, origin, 128)
    lathe(
        "Rolled_edge",
        [(0.415, -0.111), (0.418, -0.117), (0.425, -0.117), (0.428, -0.114), (0.428, -0.106), (0.424, -0.104)],
        brass,
        origin,
        144,
    )
    lathe(
        "Opal_diffuser",
        [(0.164 * sin(i * pi / 64), -0.085 - 0.126 * cos(i * pi / 64)) for i in range(65)],
        glass,
        origin,
    )

    fill = area("Key_from_right", (4, -2, 3), (1, 1, 0), 900, (1, 0.974, 0.95), 5, 4)
    edge = area("Edge_strip", (-5, -1.8, 1.3), origin, 110, (1, 0.88, 0.75), 0.45, 3)
    bounce = area("Front_bounce", (-1, -4, -0.6), origin, 105, (0.91, 0.94, 1), 2.5, 1.5)
    warm = area("Light_pool", (x, -0.1, z - 0.22), (x, 1, 0.05), 62, (1, 0.59, 0.22), 0.5, 0.5)

    bulb = glass.node_tree.nodes.get("Principled BSDF")
    bulb.inputs["Emission Color"].default_value = (1, 0.63, 0.29, 1)
    bulb.inputs["Emission Strength"].default_value = 22
    ambient = scene.world.node_tree.nodes.get("Background")
    ambient.inputs[0].default_value = (0.74, 0.80, 0.87, 1)
    ambient.inputs[1].default_value = 0.65
    scene.view_settings.exposure = 0.42

    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "pendant.blend"), compress=True)
    save("studio-lit")

    bulb.inputs["Emission Strength"].default_value = 0
    warm.data.energy = 0
    fill.data.energy = 18
    fill.data.color = (0.59, 0.7, 0.88)
    edge.data.energy = 4
    bounce.data.energy = 2
    ambient.inputs[1].default_value = 0.009
    scene.view_settings.exposure = -0.65
    save("studio-unlit")


if __name__ == "__main__":
    main()

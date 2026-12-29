"""Shared Blender helpers for the studio, hardware, and pendant export scripts."""
from math import cos, pi, sin

import bpy
from mathutils import Vector

if bpy.app.version < (4, 0, 0):
    raise RuntimeError(f"Blender 4.0 or newer required, found {bpy.app.version_string}")


def mat(name, color, rough=0.4, metal=0):
    """Create a Principled BSDF material with the given base color, roughness, and metalness."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return material


def assign(obj, name, material):
    """Rename an object, attach one material, and return the object."""
    obj.name = name
    obj.data.materials.append(material)
    return obj


def lathe(name, profile, material, loc=(0, 0, 0), segs=96):
    """Revolve (radius, z) points around the Z axis into a smooth-shaded mesh."""
    verts = [
        (max(r, 0.00001) * cos(2 * pi * i / segs), max(r, 0.00001) * sin(2 * pi * i / segs), z)
        for r, z in profile
        for i in range(segs)
    ]
    faces = []
    for k in range(len(profile) - 1):
        for i in range(segs):
            j = (i + 1) % segs
            faces.append((k * segs + i, k * segs + j, (k + 1) * segs + j, (k + 1) * segs + i))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    return assign(obj, name, material)


def box(name, center, size, material, bevel=0, steps=3):
    """Add a cube at center with exact dimensions, optionally beveled with hardened normals."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        bev = obj.modifiers.new("Machined edge", "BEVEL")
        bev.width = bevel
        bev.segments = steps
        bev.harden_normals = True
        obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return assign(obj, name, material)


def area(name, pos, target, power, color, w, h):
    """Add a rectangular area light at pos that aims at target."""
    light = bpy.data.lights.new(name, "AREA")
    light.shape = "RECTANGLE"
    light.energy = power
    light.color = color
    light.size = w
    light.size_y = h
    obj = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


def camera(pos, target):
    """Add a camera at pos aimed at target, make it the scene camera, and return its data block."""
    data = bpy.data.cameras.new("Studio camera")
    obj = bpy.data.objects.new("Camera", data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = obj
    return data


def setup():
    """Configure Cycles, AgX view transform, PNG output, and an empty world for the active scene."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.045
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("Ambient")
    scene.world.use_nodes = True
    scene.render.use_persistent_data = True

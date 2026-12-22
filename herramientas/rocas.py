# Aligera las rocas escaneadas y fotografía arbustos en 3D. blender -b --python herramientas/rocas.py
import bpy, os, math, sys
from mathutils import Vector, Matrix
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = f'{R}/fuentes/ligeros/roca'; os.makedirs(S, exist_ok=True)
def cargar(n):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{R}/fuentes/modelos/{n}/{n}.gltf'); ms = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in ms: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4); o.parent = None; o.matrix_world = Matrix.Identity(4)
    return ms
def caja(ms):
    p = [v.co for o in ms for v in o.data.vertices]; return Vector((min(q.x for q in p), min(q.y for q in p), min(q.z for q in p))), Vector((max(q.x for q in p), max(q.y for q in p), max(q.z for q in p)))
def sacar(o, f, tris, base=False):
    a, b = caja([o]); c = (a + b) / 2; r = max(b.x - a.x, b.y - a.y, b.z - a.z) / 2; e = 1 / r
    o.data.transform(Matrix.Diagonal((e, e, e, 1)) @ Matrix.Translation(-(Vector((c.x, c.y, a.z)) if base else c))); n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; d = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = d
    o.data.materials.clear(); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.export_scene.gltf(filepath=f'{S}/{f}.glb', export_format='GLB', use_selection=True, export_normals=True, export_materials='NONE', export_animations=False); print('@@', f, sum(len(p.vertices) - 2 for p in o.data.polygons), [round(v, 2) for v in (b - a) / 2])
SOLO = 'fotos' in sys.argv
for n in () if SOLO else ('namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'rock_09'): sacar(max(cargar(n), key=lambda o: len(o.data.vertices)), n, 1800)
ms = [] if SOLO else cargar('rock_moss_set_01')
for i, o in enumerate(sorted(ms, key=lambda o: -max(o.dimensions))[:3]): sacar(o, f'rock_moss_set_01_{i}', 900)
if not SOLO: ms = cargar('quiver_tree_02'); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1 and not SOLO: bpy.ops.object.join()
if not SOLO: sacar(bpy.context.view_layer.objects.active, 'quiver_tree_02', 7000, True)
# Arbustos: cuatro fotos ortográficas con alfa en un atlas.
for n in ('wild_rooibos_bush', 'shrub_04'):
    ms = cargar(n); ms = sorted(ms, key=lambda o: -max(o.dimensions))[:4]; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 512; sc.view_settings.view_transform = 'Standard'
    for m in bpy.data.materials:  # las hojas vienen sobre negro: se recortan por luminosidad
        nt = m.node_tree; b = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); im = next((q for q in nt.nodes if q.type == 'TEX_IMAGE' and 'diff' in q.image.name), None)
        if n == 'wild_rooibos_bush' and im: r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .012; r.color_ramp.elements[1].position = .03; nt.links.new(im.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Alpha'])
    w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.15
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    for i in range(4):
        o = ms[i % len(ms)]
        for q in bpy.data.objects:
            if q.type == 'MESH': q.hide_render = q != o
        a, b = caja([o]); c = (a + b) / 2; t = max(b.x - a.x, b.y - a.y, b.z - a.z) * 1.03; cam.data.ortho_scale = t; an = i * 1.3; cam.location = Vector((c.x + math.sin(an) * 20, c.y - math.cos(an) * 20, a.z + t / 2 - .005)); cam.rotation_euler = (math.pi / 2, 0, an); sc.render.filepath = f'{R}/herramientas/salida/{n}_{i}.png'; bpy.ops.render.render(write_still=True)
    print('@@ fotos', n)

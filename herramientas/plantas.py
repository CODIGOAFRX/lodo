# Plantas de la selva y copas de árbol: modelos ligeros y fotos con transparencia.
# blender -b --python herramientas/plantas.py -- plantas | copas
import bpy, os, math, sys
from mathutils import Vector, Matrix
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = f'{R}/fuentes/ligeros/planta'; T = f'{R}/herramientas/salida'; os.makedirs(S, exist_ok=True)
QUE = sys.argv[-1]
def cargar(n):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{R}/fuentes/modelos/{n}/{n}.gltf'); ms = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in ms: m = o.matrix_world.copy(); o.data = o.data.copy(); o.parent = None; o.data.transform(m); o.matrix_world = Matrix.Identity(4)
    bpy.context.view_layer.update(); return ms
def caja(ms):
    p = [v.co for o in ms for v in o.data.vertices]; return Vector([min(q[i] for q in p) for i in range(3)]), Vector([max(q[i] for q in p) for i in range(3)])
def escena(px):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 32; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = px; sc.view_settings.view_transform = 'Standard'
    w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.2
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; return sc, cam
def foto(sc, cam, a, b, giro, alza, f, pie=True):
    c = (a + b) / 2; d = Vector((math.sin(giro) * math.cos(alza), -math.cos(giro) * math.cos(alza), math.sin(alza))); t = max(b.x - a.x, b.y - a.y, (b.z - a.z)) * 1.05
    cam.data.ortho_scale = t; cam.location = c + d * 30; cam.data.clip_end = 100
    if pie: cam.location.z += (a.z + t / 2 - c.z) * math.cos(alza)
    cam.rotation_euler = (c + d * 30 - c).to_track_quat('Z', 'Y').to_euler(); sc.render.filepath = f; bpy.ops.render.render(write_still=True)
if QUE == 'plantas':
    for k, (n, malla, tris) in enumerate([('fern_02', 'fern_02_b', 1500), ('anthurium_botany_01', 'anthurium_botany_01_a', 1700), ('calathea_orbifolia_01', 'calathea_orbifolia_01_a', 1300), ('pachira_aquatica_01', 'pachira_aquatica_01_leaves_d', 2200)]):
        ms = cargar(n); o = bpy.data.objects[malla]
        for q in ms:
            if q != o: q.hide_render = True
        a, b = caja([o]); sc, cam = escena(512); foto(sc, cam, a, b, 0.4, 0.12, f'{T}/selva_{k}.png')
        c = Vector(((a.x + b.x) / 2, (a.y + b.y) / 2, a.z)); o.data.transform(Matrix.Translation(-c)); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / sum(len(p.vertices) - 2 for p in o.data.polygons)
        d = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = d; o.data.materials.clear(); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.export_scene.gltf(filepath=f'{S}/{n}.glb', export_format='GLB', use_selection=True, export_normals=True, export_materials='NONE', export_animations=False); print('@@', n, len(d.polygons), [round(v, 2) for v in b - a])
else:
    # Racimos de copa: cientos de hojas fotografiadas sobre una bola irregular. Dos de hoja compuesta y dos de hoja ancha.
    import random
    def material(f, n):
        m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f); r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .012; r.color_ramp.elements[1].position = .035
        at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; nt.links.new(i.outputs[0], mx.inputs[6]); nt.links.new(at.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color']); nt.links.new(i.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .8; b.inputs['Specular IOR Level'].default_value = .1; return m
    # Recortes: esquina del tallo, eje del tallo a la punta y ancho, en UV.
    COMP = [((.16, .75), (.83, 0), (0, .44)), ((1.0, .20), (-.76, 0), (0, .42))]; ANCHA = [((.07, .60), (0, .38), (.15, 0)), ((.25, .61), (0, .37), (.18, 0)), ((.29, .0), (0, .42), (.15, 0)), ((.49, .0), (0, .40), (.15, 0))]
    for k in range(4):
        bpy.ops.wm.read_factory_settings(use_empty=True); r = random.Random(k * 17 + 3); comp = k < 2; V, F, U, C = [], [], [], []
        for j in range(150 if comp else 520):
            d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, .8))).normalized(); rad = (.42 if comp else .74) * (r.random() ** (.45)) * (.8 + .3 * math.sin(d.x * 5 + k) * math.cos(d.z * 4)); o = Vector((d.x * rad, d.y * rad, d.z * rad * .72)); l = r.uniform(.42, .62) if comp else r.uniform(.17, .26)
            e = (d + Vector((r.gauss(0, .35), r.gauss(0, .35), r.gauss(-.12, .3)))).normalized(); lado = e.cross(Vector((r.gauss(0, .5), r.gauss(0, .5), 1))).normalized(); (u0, u1, u2) = r.choice(COMP if comp else ANCHA); an = l * (.53 if comp else .45); n = e.cross(lado).normalized(); q = len(V)
            for s in range(4):
                a = s / 3; c = o + e * l * a - Vector((0, 0, 1)) * l * .22 * a * a
                for w in (-.5, .5): V.append(c + lado * an * w + n * an * .1 * abs(w)); U.append((u0[0] + u1[0] * a + u2[0] * w, u0[1] + u1[1] * a + u2[1] * w))
            t = .55 + .75 * min(1, max(0, rad / (.42 if comp else .74))) * (.75 + .35 * d.z) + r.uniform(-.1, .12); C += [t] * 8
            for s in range(3): F.append((q + s * 2, q + s * 2 + 1, q + s * 2 + 3, q + s * 2 + 2))
        me = bpy.data.meshes.new('m'); me.from_pydata(V, [], F); uv = me.uv_layers.new(); co = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        for lp in me.loops: uv.data[lp.index].uv = U[lp.vertex_index]
        for i, c in enumerate(C): co.data[i].color = (c * (1.0 if comp else .95), c * 1.08, c * .8, 1)
        ob = bpy.data.objects.new('m', me); sc, cam = escena(512); sc.collection.objects.link(ob); me.materials.append(material(f'{R}/fuentes/modelos/' + ('jacaranda_tree/textures/jacaranda_tree_leaves_diff_1k.jpg' if comp else 'island_tree_02/textures/island_tree_02_leaves_diff_1k.jpg'), 'h'))
        su = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); su.data.energy = 1.6; su.rotation_euler = (.5, .3, 0); sc.collection.objects.link(su); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .9
        cam.data.ortho_scale = 2.06; cam.location = (0, -20, 0); cam.rotation_euler = (math.pi / 2, 0, 0); sc.render.filepath = f'{T}/copa_{k}.png'; bpy.ops.render.render(write_still=True); print('@@ racimo', k)

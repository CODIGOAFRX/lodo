# blender -b --python herramientas/modelos.py -- <id|todos> [vista]
# Modela los vehículos y los exporta a fuentes/glb/<id>.glb. Con `vista` guarda además una imagen.
import sys, os, math, bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import piezas as P
from piezas import *
import motos

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

import coches
for _n in 'lince gato halcon nomada coloso centella ranchera mamut cabra acorazado titan rayo siroco cantera coyote chacal escarabajo'.split(): globals()[_n] = getattr(coches, _n)

moto125 = lambda: motos.moto(dos_t=True, gorda=.92)
moto250 = lambda: motos.moto()
moto450 = lambda: motos.moto(gorda=1.1, doble=True)
motoraid = lambda: motos.moto(gorda=1.12, raid=True)
quad400 = lambda: motos.quad()
quad700 = lambda: motos.quad(ancho=1.12)
quad4x4 = lambda: motos.quad(ancho=1.06, utilitario=True, deportivo=False)

RUEDAS = {  # nombre: [(radio, ancho, opciones)] delantera y trasera
    'moto125': [(.35, .1, dict(llanta=.8, tacos=34, alto_taco=.02, radios=0, beadlock=False, tipo='moto')), (.33, .13, dict(llanta=.76, tacos=30, alto_taco=.024, radios=0, beadlock=False, tipo='moto'))],
    'moto250': [(.35, .1, dict(llanta=.8, tacos=34, alto_taco=.02, radios=0, beadlock=False, tipo='moto')), (.33, .13, dict(llanta=.76, tacos=30, alto_taco=.024, radios=0, beadlock=False, tipo='moto'))],
    'moto450': [(.35, .1, dict(llanta=.8, tacos=34, alto_taco=.02, radios=0, beadlock=False, tipo='moto')), (.33, .13, dict(llanta=.76, tacos=30, alto_taco=.024, radios=0, beadlock=False, tipo='moto'))],
    'motoraid': [(.35, .1, dict(llanta=.8, tacos=34, alto_taco=.02, radios=0, beadlock=False, tipo='moto')), (.33, .13, dict(llanta=.76, tacos=30, alto_taco=.024, radios=0, beadlock=False, tipo='moto'))],
    'quad400': [(.29, .2, dict(llanta=.5, tacos=20, alto_taco=.018, radios=5)), (.28, .27, dict(llanta=.48, tacos=18, alto_taco=.022, radios=5))],
    'quad700': [(.29, .2, dict(llanta=.5, tacos=20, alto_taco=.018, radios=5)), (.28, .27, dict(llanta=.48, tacos=18, alto_taco=.022, radios=5))],
    'quad4x4': [(.29, .2, dict(llanta=.5, tacos=20, alto_taco=.018, radios=5)), (.28, .27, dict(llanta=.48, tacos=18, alto_taco=.022, radios=5))],
    'coyote': [(.38, .24, dict(tacos=26, alto_taco=.022, radios=6)), (.43, .34, dict(tacos=22, alto_taco=.03, radios=6))],
    'chacal': [(.38, .24, dict(tacos=26, alto_taco=.022, radios=6)), (.43, .34, dict(tacos=22, alto_taco=.03, radios=6))],
    'escarabajo': [(.38, .24, dict(tacos=26, alto_taco=.022, radios=6)), (.43, .34, dict(tacos=22, alto_taco=.03, radios=6))],
    'lince': [(.34, .24, dict(llanta=.64, tacos=34, alto_taco=.014, radios=10, beadlock=False))],
    'gato': [(.34, .24, dict(llanta=.64, tacos=34, alto_taco=.014, radios=10, beadlock=False))],
    'halcon': [(.34, .24, dict(llanta=.64, tacos=34, alto_taco=.014, radios=10, beadlock=False))],
    'nomada': [(.46, .30, dict(llanta=.56, tacos=28, alto_taco=.022, radios=8))],
    'coloso': [(.48, .34, dict(tacos=26, alto_taco=.03, radios=8)), (.50, .36, dict(tacos=26, alto_taco=.03, radios=8))],
    'centella': [(.48, .34, dict(tacos=26, alto_taco=.03, radios=8)), (.50, .36, dict(tacos=26, alto_taco=.03, radios=8))],
    'ranchera': [(.48, .34, dict(tacos=26, alto_taco=.03, radios=8)), (.50, .36, dict(tacos=26, alto_taco=.03, radios=8))],
    'mamut': [(.68, .55, dict(llanta=.46, tacos=16, alto_taco=.06, radios=8))],
    'cabra': [(.62, .46, dict(llanta=.46, tacos=17, alto_taco=.05, radios=6))],
    'acorazado': [(.66, .52, dict(llanta=.5, tacos=18, alto_taco=.05, radios=8))],
    'titan': [(.56, .36, dict(llanta=.6, tacos=30, alto_taco=.022, radios=10, beadlock=False, tipo='cromo')), (.56, .52, dict(llanta=.6, tacos=28, alto_taco=.026, radios=10, beadlock=False, tipo='cromo'))],
    'rayo': [(.56, .36, dict(llanta=.6, tacos=30, alto_taco=.022, radios=10, beadlock=False, tipo='cromo')), (.56, .52, dict(llanta=.6, tacos=28, alto_taco=.026, radios=10, beadlock=False, tipo='cromo'))],
    'siroco': [(.60, .42, dict(llanta=.56, tacos=24, alto_taco=.034, radios=8, beadlock=False))],
    'cantera': [(.60, .42, dict(llanta=.56, tacos=24, alto_taco=.034, radios=8, beadlock=False)), (.60, .56, dict(llanta=.56, tacos=22, alto_taco=.036, radios=8, beadlock=False))],
}

def radios_moto(objs, radio):
    antes = len(P.PIEZAS); n = 32
    for i in range(n):  # radios cruzados
        t = 2 * math.pi * i / n; s = 1 if i % 2 else -1; q = t + (.42 if i % 4 < 2 else -.42)
        tubo_var('cromo', [(s * .034, .036 * math.sin(q), .036 * math.cos(q)), (s * .006, radio * .77 * math.sin(t), radio * .77 * math.cos(t))], [.0024, .0020], 4)
    cil('pintura2', (-.045, 0, 0), (.045, 0, 0), .026, lados=20, bis=.004)
    for s in (1, -1): cil('pintura2', (s * .036, 0, 0), (s * .028, 0, 0), .042, lados=24)
    ps = P.PIEZAS[antes:]; del P.PIEZAS[antes:]
    return objs + ps

def aplicar_ligero(o):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me

def reducir(o, ratio, nombre):
    d = o.copy(); d.data = o.data.copy(); d.name = nombre; bpy.context.collection.objects.link(d)
    m = d.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(d.evaluated_get(dg)); d.modifiers.clear(); d.data = me; me.name = nombre
    return d

NODOS = ('cuerpo', 'vidrio', 'manillar', 'horquilla', 'basculante', 'piloto')

def hacer(nombre, vista):
    P.SUB_CUERPO = 2 if nombre.startswith(('moto', 'quad')) else 1
    vaciar(); d = globals()[nombre]() or {}
    if P.PIEZAS: d.setdefault('cuerpo', []).extend(P.PIEZAS[:]); P.PIEZAS.clear()
    nodos = {k: unir(d[k], k) for k in NODOS if d.get(k)}; cuerpo = nodos['cuerpo']; ruedas = []
    for i, (r, w, op) in enumerate(RUEDAS[nombre]):
        ob = rueda(r, w, **op)
        if nombre.startswith('moto'): ob = radios_moto(ob, r)
        ruedas.append(unir(ob, f'rueda{i}'))
    todos = [o for k, o in nodos.items() if k != 'vidrio']
    for k, o in nodos.items(): oclusion(o, [q for q in todos if q != o], rayos=36)
    for r in ruedas: oclusion(r, suelo=False, alcance=.25, rayos=32)
    tr = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    # Tope de detalle: se reduce lo que no se nota.
    TOPE = {'cuerpo': 21000 if 'piloto' in nodos else 46000, 'piloto': 9000, 'manillar': 6000, 'horquilla': 5000}
    for k, o in nodos.items():
        if tr(o) > TOPE.get(k, 1e9): m = o.modifiers.new('d', 'DECIMATE'); m.ratio = TOPE[k] / tr(o); aplicar_ligero(o)
    # Versión lejana: todo el vehículo en una sola malla reducida.
    cop = []
    for o in nodos.values(): c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); cop.append(c)
    junto = unir(cop, 'junto'); lejos = [reducir(junto, 3400 / max(3400, tr(junto)), 'cuerpo_l')] + [reducir(r, .12, r.name + '_l') for r in ruedas]; bpy.data.objects.remove(junto)
    for o in [*nodos.values(), *ruedas, *lejos]: o.data.color_attributes.active_color_index = 0; o.data.color_attributes.render_color_index = 0
    os.makedirs(f'{RAIZ}/fuentes/glb', exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=f'{RAIZ}/fuentes/glb/{nombre}.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_tangents=False, export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)
    print('@@', nombre, {k: tr(o) for k, o in nodos.items()}, 'ruedas', [tr(r) for r in ruedas], 'lejos', [tr(o) for o in lejos], os.path.getsize(f'{RAIZ}/fuentes/glb/{nombre}.glb') // 1024, 'KB', [round(v, 2) for v in cuerpo.dimensions])
    if vista: foto(nombre, cuerpo, ruedas, lejos)

EJES = {'moto': [(0, .35, .74), (0, .33, -.72)]}
for _k, _v in {'quad': (.47, .29, .66, .45, .28, -.62), 'coyote': (.86, .38, 1.32, .86, .43, -1.12), 'chacal': (.86, .38, 1.32, .86, .43, -1.12), 'escarabajo': (.82, .38, 1.24, .84, .43, -1.06), 'lince': (.78, .34, 1.28, .78, .34, -1.26), 'gato': (.79, .34, 1.24, .79, .34, -1.18), 'halcon': (.78, .34, 1.34, .78, .34, -1.32), 'nomada': (.84, .46, 1.40, .84, .46, -1.32), 'coloso': (.97, .48, 1.6, .97, .5, -1.52), 'centella': (.97, .48, 1.6, .97, .5, -1.52), 'ranchera': (.97, .48, 1.6, .97, .5, -1.52), 'mamut': (1.06, .68, 1.5, 1.06, .68, -1.45), 'cabra': (.98, .62, 1.32, .98, .62, -1.18), 'acorazado': (1.08, .66, 1.52, 1.08, .66, -1.42), 'titan': (1.05, .56, 2.15, 1.03, .56, -1.35), 'rayo': (1.05, .56, 2.15, 1.03, .56, -1.35), 'siroco': (1.04, .60, 1.75, 1.04, .60, -1.75), 'cantera': (1.04, .60, 1.75, 1.02, .60, -1.20)}.items(): EJES[_k] = [(s * _v[i], _v[i + 1], _v[i + 2]) for i in (0, 3) for s in (1, -1)]
for _k, _z in (('titan', -2.55), ('rayo', -2.55), ('cantera', -2.45)): EJES[_k] += [(1.03, .58, _z), (-1.03, .58, _z)]

def foto(nombre, cuerpo, ruedas, lejos):
    import re
    for o in lejos + ruedas: o.hide_render = True
    pos = next((v for k, v in EJES.items() if nombre.startswith(k)), None)
    for x, y, z in pos:
        fr = ruedas[0] if z > 0 or len(ruedas) == 1 else ruedas[1]; d = fr.copy(); d.hide_render = False; bpy.context.collection.objects.link(d); d.matrix_world = Matrix.Translation(V(x, y, z)) @ (Matrix.Rotation(math.pi, 4, Vector((0, 0, 1))) if x < 0 else Matrix.Identity(4))
    for m in bpy.data.materials:  # oclusión en la vista previa
        if not m.use_nodes: continue
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; c = b.inputs['Base Color'].default_value[:]; at = nt.nodes.new('ShaderNodeVertexColor'); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .8; mx.inputs[6].default_value = c; nt.links.new(at.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        if m.name.startswith('luz'): b.inputs['Emission Color'].default_value = (1, .95, .85, 1); b.inputs['Emission Strength'].default_value = 1.2
    s = bpy.data.meshes.new('s'); s.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); so = bpy.data.objects.new('s', s); bpy.context.collection.objects.link(so); mt = bpy.data.materials.new('suelo'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.20, .17, .15, 1); s.materials.append(mt)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE_NEXT'; sc.eevee.taa_render_samples = 16; sc.eevee.use_raytracing = False; sc.render.resolution_x = 900; sc.render.resolution_y = 560; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; e = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'{RAIZ}/fuentes/cielos/kloofendal_48d_partly_cloudy_puresky.hdr'); w.node_tree.links.new(e.outputs[0], w.node_tree.nodes['Background'].inputs[0])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60; t = max(cuerpo.dimensions); alto = .3 if nombre.startswith(('moto', 'quad')) else 0
    for i, (a, el) in enumerate(((38, 10), (142, 16))):
        an = math.radians(a); D = t * 2.15; oy = t * .22 + alto; c = V(math.sin(an) * D, oy + D * math.sin(math.radians(el)), math.cos(an) * D); cam.location = c; cam.rotation_euler = (V(0, oy, 0) - c).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{RAIZ}/herramientas/salida/{nombre}_{i}.png'; bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    for n in (RUEDAS if a[0] == 'todos' else a[0].split(',')): hacer(n, 'vista' in a)

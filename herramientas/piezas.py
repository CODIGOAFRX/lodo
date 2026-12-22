# Utilidades de modelado para Blender. Todas las coordenadas van en el sistema del juego:
# +x izquierda, +y arriba, +z delante. `V` las pasa a Blender para que glTF las devuelva igual.
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

def V(x, y, z): return Vector((x, -z, y))

MATS = {
    'pintura': ((0.8, 0.16, 0.05), 0.0, 0.35), 'pintura2': ((0.92, 0.9, 0.85), 0.0, 0.4), 'negro': ((0.025, 0.025, 0.028), 0.0, 0.55),
    'metal': ((0.42, 0.42, 0.44), 1.0, 0.42), 'cromo': ((0.85, 0.85, 0.86), 1.0, 0.12), 'goma': ((0.022, 0.021, 0.02), 0.0, 0.9),
    'vidrio': ((0.02, 0.025, 0.03), 0.0, 0.06), 'luz': ((1, 0.95, 0.85), 0.0, 0.2), 'piloto': ((0.8, 0.02, 0.02), 0.0, 0.3),
    'traje': ((0.12, 0.14, 0.2), 0.0, 0.8), 'casco': ((0.9, 0.9, 0.9), 0.0, 0.25), 'calca': ((1, 1, 1), 0.0, 0.4), 'motor': ((0.2, 0.2, 0.21), 0.9, 0.5),
}

def material(n):
    m = bpy.data.materials.get(n)
    if m: return m
    m = bpy.data.materials.new(n); m.use_nodes = True
    c, me, ro = MATS[n]
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = me; b.inputs['Roughness'].default_value = ro
    m.diffuse_color = (*c, 1); m.metallic = me; m.roughness = ro
    return m

PIEZAS = []

def vaciar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PIEZAS.clear()

def nuevo(malla, mat, nombre='p', suave=35):
    o = bpy.data.objects.new(nombre, malla)
    bpy.context.collection.objects.link(o)
    if mat and not malla.materials: malla.materials.append(material(mat))
    for p in malla.polygons: p.use_smooth = True
    if suave: malla.set_sharp_from_angle(angle=math.radians(suave))
    PIEZAS.append(o)
    return o

def aplicar(o):
    """Aplica los modificadores y vuelve a marcar aristas vivas."""
    dg = bpy.context.evaluated_depsgraph_get()
    m = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); o.data = m
    for p in m.polygons: p.use_smooth = True
    m.set_sharp_from_angle(angle=math.radians(35))
    return o

def bisel(o, r, seg=2):
    if r <= 0: return o
    b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40)
    b.harden_normals = False
    return aplicar(o)

def rot(rx=0, ry=0, rz=0):
    """Giros en grados alrededor de los ejes del juego."""
    a = Matrix.Rotation(math.radians(rx), 4, Vector((1, 0, 0)))
    b = Matrix.Rotation(math.radians(ry), 4, Vector((0, 0, 1)))
    c = Matrix.Rotation(math.radians(rz), 4, Vector((0, -1, 0)))
    return b @ a @ c

def caja(mat, c, t, r=0.02, g=(0, 0, 0), estrecha=None, seg=2):
    """Caja centrada en `c` de tamaño `t` (x, y, z). `estrecha`=(fx, fz) reduce la cara superior."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        s = v.co.copy()
        fx, fz = (estrecha or (1, 1)) if s.z > 0 else (1, 1)
        v.co = Vector((s.x * t[0] * fx, s.y * t[2] * fz, s.z * t[1]))
    m = bpy.data.meshes.new('caja'); bm.to_mesh(m); bm.free()
    m.transform(Matrix.Translation(V(*c)) @ rot(*g))
    return bisel(nuevo(m, mat), min(r, min(t) * 0.45), seg)

def cil(mat, a, b, r, r2=None, lados=20, bis=0.0, tapa=True):
    """Cilindro o cono entre dos puntos."""
    a, b = V(*a), V(*b); d = b - a
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=tapa, segments=lados, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    m = bpy.data.meshes.new('cil'); bm.to_mesh(m); bm.free()
    m.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    return bisel(nuevo(m, mat), bis)

def esfera(mat, c, t, seg=20, g=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=1)
    m = bpy.data.meshes.new('esf'); bm.to_mesh(m); bm.free()
    m.transform(Matrix.Translation(V(*c)) @ rot(*g) @ Matrix.Diagonal((t[0], t[2], t[1], 1)))
    return nuevo(m, mat)

def tubo(mat, pts, r=0.022, lados=8, curva=0.06, cerrado=False):
    """Tubo por una lista de puntos con codos redondeados."""
    P = [V(*p) for p in pts]; Q = []
    n = len(P)
    for i, p in enumerate(P):
        if not cerrado and i in (0, n - 1): Q.append(p); continue
        a, b = P[i - 1], P[(i + 1) % n]
        da, db = (a - p), (b - p)
        k = min(curva, da.length * 0.45, db.length * 0.45)
        A, B = p + da.normalized() * k, p + db.normalized() * k
        for t in (0, 0.33, 0.67, 1): Q.append((1 - t) ** 2 * A + 2 * t * (1 - t) * p + t * t * B)
    cu = bpy.data.curves.new('tubo', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(0, lados // 4 - 1); cu.use_fill_caps = True
    s = cu.splines.new('POLY'); s.points.add(len(Q) - 1); s.use_cyclic_u = cerrado
    for i, q in enumerate(Q): s.points[i].co = (*q, 1)
    t = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(t)
    m = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(t)
    return nuevo(m, mat, suave=60)

def espejo(f, *a, **k):
    """Repite una pieza a izquierda y derecha: `f(s, ...)` recibe s = 1 o -1."""
    return [f(1, *a, **k), f(-1, *a, **k)]

def placa(mat, pts, grosor=0.02, r=0.006):
    """Chapa a partir de un contorno 3D (se extruye por su normal)."""
    bm = bmesh.new(); vs = [bm.verts.new(V(*p)) for p in pts]; f = bm.faces.new(vs); f.normal_update()
    n = f.normal.copy(); e = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in e['geom']:
        if isinstance(v, bmesh.types.BMVert): v.co += n * grosor
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new('placa'); bm.to_mesh(m); bm.free()
    return bisel(nuevo(m, mat), r)

def carroceria(est, mat='pintura', vidrio=None, sub=2, arista=(), extra=None):
    """Carrocería por secciones. Cada estación: (z, [(x, y) de abajo a arriba por la mitad izquierda]).
    `vidrio(i, j)` decide qué paños son cristal; `arista` lista las líneas con pliegue marcado (j, peso)."""
    n = len(est[0][1]); bm = bmesh.new(); anillos = []
    for z, half in est:
        izq = [bm.verts.new(V(x, y, z)) for x, y in half]
        der = [izq[k] if half[k][0] == 0 else bm.verts.new(V(-half[k][0], half[k][1], z)) for k in range(n)]
        anillos.append((izq, der))
    mats = [mat, 'vidrio'] + ([extra[0]] if extra else [])
    for i in range(len(est) - 1):
        for j in range(n - 1):
            for lado in (0, 1):
                a, b, c, d = anillos[i][lado][j], anillos[i][lado][j + 1], anillos[i + 1][lado][j + 1], anillos[i + 1][lado][j]
                vs = [a, b, c, d] if lado == 0 else [d, c, b, a]
                u = []
                for v in vs:
                    if v not in u: u.append(v)
                if len(u) < 3: continue
                f = bm.faces.new(u)
                f.material_index = 1 if vidrio and vidrio(i, j) else 2 if extra and extra[1](i, j) else 0
    for k, (izq, der) in ((0, anillos[0]), (1, anillos[-1])):
        for j in range(n - 1):
            u = []
            for v in (izq[j], izq[j + 1], der[j + 1], der[j]):
                if v not in u: u.append(v)
            if len(u) >= 3: bm.faces.new(u if k else u[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cr = bm.edges.layers.float.new('crease_edge')
    for j, peso in arista:
        for i in range(len(est) - 1):
            for lado in (0, 1):
                e = bm.edges.get((anillos[i][lado][j], anillos[i + 1][lado][j]))
                if e: e[cr] = peso
    for izq, der in (anillos[0], anillos[-1]):
        for L in (izq, der):
            for j in range(n - 1):
                e = bm.edges.get((L[j], L[j + 1])) if L[j] != L[j + 1] else None
                if e: e[cr] = 0.55
    m = bpy.data.meshes.new('carro'); bm.to_mesh(m); bm.free()
    for q in mats: m.materials.append(material(q))
    o = nuevo(m, None, 'carroceria', suave=0)
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = sub; s.render_levels = sub
    return aplicar(o)

def cortar(o, a, b, r, lados=40, mat='negro'):
    """Resta un cilindro (pasos de rueda)."""
    c = cil(mat, a, b, r, lados=lados); PIEZAS.remove(c)
    m = o.modifiers.new('c', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'
    aplicar(o); bpy.data.objects.remove(c)
    return o

def cortar_caja(o, c, t):
    k = caja('negro', c, t, r=0); PIEZAS.remove(k)
    m = o.modifiers.new('c', 'BOOLEAN'); m.object = k; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'
    aplicar(o); bpy.data.objects.remove(k)
    return o

def aleta(mat, x, y, z, r, ancho, a0=0, a1=180, grosor=0.05, seg=18, caida=0.02):
    """Aleta en arco sobre una rueda. `x` es el borde interior y `ancho` lo que vuela hacia fuera (con signo)."""
    bm = bmesh.new(); prev = None
    for i in range(seg + 1):
        t = math.radians(a0 + (a1 - a0) * i / seg); c, s = math.cos(t), math.sin(t)
        P = [(x, r), (x + ancho * 0.75, r), (x + ancho, r - caida), (x + ancho, r + grosor - caida * 1.4), (x + ancho * 0.7, r + grosor), (x, r + grosor)]
        fila = [bm.verts.new(V(px, y + s * q, z + c * q)) for px, q in P]
        if prev:
            for k in range(6): bm.faces.new((prev[k], prev[(k + 1) % 6], fila[(k + 1) % 6], fila[k]))
        else: bm.faces.new(fila)
        prev = fila
    bm.faces.new(prev[::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new('aleta'); bm.to_mesh(m); bm.free()
    return nuevo(m, mat, suave=40)

def calca(c, t, g=(0, 0, 0), hueco=0):
    """Pegatina rectangular con UV. `hueco` elige la celda del atlas: 0 dorsal, 1 patrocinadores, 2 nombre."""
    w, h = t[0] / 2, t[1] / 2
    m = bpy.data.meshes.new('calca'); m.from_pydata([V(-w, -h, 0), V(w, -h, 0), V(w, h, 0), V(-w, h, 0)], [], [(0, 1, 2, 3)])
    uv = m.uv_layers.new(name='UVMap'); cel = [(0, 0.5, 0.5, 1), (0, 0, 1, 0.25), (0, 0.25, 1, 0.5), (0.5, 0.5, 1, 1)][hueco]
    for i, (u, v) in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = (cel[0] + (cel[2] - cel[0]) * u, cel[1] + (cel[3] - cel[1]) * v)
    m.transform(Matrix.Translation(V(*c)) @ rot(*g))
    return nuevo(m, 'calca', suave=0)

def muelle(a, b, r=0.045, vueltas=7, grueso=0.011):
    A, B = Vector(a), Vector(b); d = (B - A); L = d.length; d.normalize()
    u = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized(); w = d.cross(u)
    pts = [tuple(A + d * (L * i / (vueltas * 8)) + u * r * math.cos(i * math.pi / 4) + w * r * math.sin(i * math.pi / 4)) for i in range(vueltas * 8 + 1)]
    return tubo('pintura2', pts, grueso, 4, 0.0)

def rueda(radio, ancho, llanta=0.56, tacos=22, alto_taco=0.03, radios=8, beadlock=True, tipo='trofeo'):
    """Rueda centrada en el origen, eje en x, cara exterior hacia +x."""
    antes = len(PIEZAS); R, w = radio, ancho / 2; rl = R * llanta
    seg = 56
    # Perfil del neumático: carcasa con hombro redondeado.
    base = R - alto_taco
    perf = [(-w * 0.72, rl), (-w * 0.94, rl + (R - rl) * 0.22), (-w, rl + (R - rl) * 0.5), (-w * 0.93, base - (R - rl) * 0.1), (-w * 0.78, base), (0, base + alto_taco * 0.25), (w * 0.78, base), (w * 0.93, base - (R - rl) * 0.1), (w, rl + (R - rl) * 0.5), (w * 0.94, rl + (R - rl) * 0.22), (w * 0.72, rl)]
    def torno(perfil, mat, n=seg, cerrar=False):
        bm = bmesh.new(); an = []
        for i in range(n):
            t = 2 * math.pi * i / n; an.append([bm.verts.new(V(x, r * math.sin(t), r * math.cos(t))) for x, r in perfil])
        for i in range(n):
            A, B = an[i], an[(i + 1) % n]
            for j in range(len(perfil) - (0 if cerrar else 1)): bm.faces.new((A[j], A[(j + 1) % len(perfil)], B[(j + 1) % len(perfil)], B[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        m = bpy.data.meshes.new('torno'); bm.to_mesh(m); bm.free(); return nuevo(m, mat, suave=40)
    torno(perf + [(w * 0.5, rl * 0.97), (-w * 0.5, rl * 0.97)], 'goma', cerrar=True)
    # Tacos: dos hileras centrales en V y hombros alternos.
    bm = bmesh.new()
    def taco(t, x, lx, lz, giro, h=alto_taco, r0=base):
        c = bmesh.ops.create_cube(bm, size=1)['verts']; M = Matrix.Rotation(-t, 4, Vector((1, 0, 0)))
        for v in c:
            s = v.co; k = 0.84 if s.z > 0 else 1
            q = Vector((s.x * lx * k, s.y * lz * k, 0)); q.rotate(Matrix.Rotation(giro, 3, 'Z'))
            v.co = M @ Vector((x + q.x, q.y, r0 + s.z * h * 1.3 + h * 0.35))
    paso = 2 * math.pi / tacos; arco = paso * R
    for i in range(tacos):
        t = i * paso
        taco(t, w * 0.27, w * 0.5, arco * 0.42, 0.42); taco(t + paso / 2, -w * 0.27, w * 0.5, arco * 0.42, -0.42)
        for s in (1, -1):
            largo = 1.0 if (i + (s > 0)) % 2 else 0.72
            taco(t + (paso / 4 if s > 0 else 3 * paso / 4), s * w * 0.8, w * 0.4 * largo, arco * 0.5, 0, alto_taco * 1.15, base - alto_taco * 0.35)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new('tacos'); bm.to_mesh(m); bm.free(); nuevo(m, 'goma', suave=30)
    # Llanta profunda con radios.
    torno([(w * 0.74, rl * 1.03), (w * 0.8, rl * 0.98), (w * 0.72, rl * 0.9), (w * 0.1, rl * 0.84), (-w * 0.7, rl * 0.88), (-w * 0.72, rl)], 'metal', 40)
    if beadlock:
        torno([(w * 0.76, rl * 1.07), (w * 0.86, rl * 1.05), (w * 0.86, rl * 0.93), (w * 0.76, rl * 0.92)], 'pintura2', 40, True)
        for i in range(16):
            t = 2 * math.pi * i / 16; y, z = rl * 0.99 * math.sin(t), rl * 0.99 * math.cos(t); cil('cromo', (w * 0.84, y, z), (w * 0.9, y, z), rl * 0.03, lados=6)
    if radios:
        for i in range(radios):
            t = 2 * math.pi * i / radios; s, c = math.sin(t), math.cos(t)
            o = caja('negro' if tipo != 'cromo' else 'cromo', (0, 0, 0), (w * 0.3, rl * 0.78, rl * 0.2), 0.008, estrecha=(0.7, 1.5), seg=1)
            o.data.transform(Matrix.Translation(V(w * 0.34, s * rl * 0.52, c * rl * 0.52)) @ Matrix.Rotation(math.pi / 2 - t, 4, Vector((-1, 0, 0))) )
    cil('metal', (-w * 0.4, 0, 0), (w * 0.5, 0, 0), rl * 0.27, rl * 0.22, 20, 0.006)
    cil('cromo', (w * 0.48, 0, 0), (w * 0.62, 0, 0), rl * 0.13, rl * 0.1, 12, 0.004)
    if tipo != 'moto': cil('motor', (-w * 0.35, 0, 0), (-w * 0.22, 0, 0), rl * 0.7, lados=28)  # disco de freno
    ps = PIEZAS[antes:]; del PIEZAS[antes:]
    return ps

def piloto(c, tumbado=0.0, brazos=((0.3, 0.1, 0.4),), piernas=True, esc=1.0, pies=(0.18, -0.55, 0.3), rodillas=(0.24, -0.12, 0.35)):
    """Conductor con casco. `c` es la cadera. `brazos`: posición de las manos respecto a la cadera."""
    x, y, z = c; t = math.radians(tumbado); e = esc
    P = lambda a, b, d: (x + a * e, y + (b * math.cos(t) - d * math.sin(t)) * e, z + (b * math.sin(t) + d * math.cos(t)) * e)
    # Torso por secciones: cadera, cintura, pecho y hombros con peto y dorsal.
    def anillo(alt, ancho, fondo, dz=0.0):
        return [(ancho * e * math.copysign(abs(math.cos(k)) ** 0.7, math.cos(k)), alt, (fondo * math.copysign(abs(math.sin(k)) ** 0.7, math.sin(k)) + dz)) for k in [i * math.pi / 8 for i in range(16)]]
    def loft(mat, anillos):
        bm = bmesh.new(); prev = None
        for an in anillos:
            fila = [bm.verts.new(V(x + q[0], P(0, q[1], q[2])[1], P(0, q[1], q[2])[2])) for q in an]
            if prev:
                for k in range(16): bm.faces.new((prev[k], prev[(k + 1) % 16], fila[(k + 1) % 16], fila[k]))
            else: bm.faces.new(fila[::-1])
            prev = fila
        bm.faces.new(prev); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('torso'); bm.to_mesh(me); bm.free(); o = nuevo(me, mat, suave=0); s = o.modifiers.new('s', 'SUBSURF'); s.levels = 1; return aplicar(o)
    loft('traje', [anillo(-.07, .13, .11), anillo(.02, .165, .135), anillo(.12, .15, .115), anillo(.17, .14, .105)])
    loft('pintura', [anillo(.13, .143, .11), anillo(.24, .165, .118), anillo(.36, .195, .13, .005), anillo(.46, .205, .12), anillo(.53, .15, .09), anillo(.56, .075, .065)])
    loft('negro', [anillo(.22, .10, .06, .085), anillo(.30, .135, .065, .09), anillo(.42, .15, .06, .088), anillo(.48, .10, .05, .08)])
    loft('pintura2', [anillo(.20, .06, .05, -.09), anillo(.30, .11, .055, -.095), anillo(.44, .13, .05, -.09), anillo(.49, .08, .04, -.08)])
    cil('traje', P(0, 0.54, 0), P(0, 0.63, 0.02), 0.06 * e, lados=12)
    esfera('casco', P(0, 0.735, 0.02), (0.128 * e, 0.138 * e, 0.155 * e), 28, (tumbado * 0.4, 0, 0))
    esfera('pintura', P(0, 0.748, -0.004), (0.1295 * e, 0.128 * e, 0.147 * e), 28, (tumbado * 0.4, 0, 0))
    esfera('vidrio', P(0, 0.742, 0.082), (0.108 * e, 0.058 * e, 0.106 * e), 24, (tumbado * 0.4, 0, 0))
    caja('negro', P(0, 0.742, 0.0), (0.268 * e, 0.04 * e, 0.16 * e), 0.015, (tumbado * 0.4, 0, 0))
    caja('casco', P(0, 0.645, 0.135), (0.13 * e, 0.075 * e, 0.13 * e), 0.034, (tumbado * 0.3, 0, 0), estrecha=(0.85, 0.8), seg=3)
    caja('pintura2', P(0, 0.84, 0.15), (0.19 * e, 0.016 * e, 0.17 * e), 0.007, (-10, 0, 0), estrecha=(0.9, 0.95))
    m = brazos[0]
    for s in (1, -1):
        h = P(s * 0.2, 0.46, 0); mano = (x + s * m[0], y + m[1], z + m[2])
        codo = tuple((h[i] + mano[i]) / 2 + (s * 0.12 if i == 0 else -0.09 if i == 1 else -0.02) for i in range(3))
        esfera('pintura', h, (0.082 * e,) * 3, 14)
        cil('pintura', h, codo, 0.07 * e, 0.055 * e, 12); esfera('negro', codo, (0.062 * e,) * 3, 12); cil('traje', codo, mano, 0.054 * e, 0.038 * e, 12)
        esfera('negro', mano, (0.05 * e, 0.045 * e, 0.06 * e), 10)
        if piernas:
            cad = P(s * 0.1, 0.0, 0.02); r = (x + s * rodillas[0], y + rodillas[1], z + rodillas[2]); p = (x + s * pies[0], y + pies[1], z + pies[2])
            esfera('traje', cad, (0.1 * e,) * 3, 14); cil('traje', cad, r, 0.1 * e, 0.075 * e, 14); esfera('pintura2', r, (0.08 * e, 0.085 * e, 0.085 * e), 14)
            med = tuple(r[i] + (p[i] - r[i]) * 0.45 for i in range(3)); cil('traje', r, med, 0.07 * e, 0.062 * e, 14); cil('casco', med, (p[0], p[1] + 0.03, p[2]), 0.07 * e, 0.055 * e, 14, 0.008)
            caja('casco', (p[0], p[1] + 0.0, p[2] + 0.055), (0.1 * e, 0.1 * e, 0.27 * e), 0.032, estrecha=(0.85, 0.8), seg=3); caja('negro', (p[0], p[1] - 0.045, p[2] + 0.055), (0.106 * e, 0.025 * e, 0.28 * e), 0.008)

def unir(objs, nombre):
    bpy.ops.object.select_all(action='DESELECT')
    # Rueda de reconocimiento: todas las mallas necesitan la misma capa UV para unirse bien.
    for o in objs:
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = nombre; o.data.name = nombre
    return o

def oclusion(o, otros=(), suelo=True, rayos=40, alcance=0.9):
    """Oclusión ambiental por vértice, trazando rayos contra todo el vehículo."""
    vs, fs = [], []
    for p in (o, *otros):
        b = len(vs); vs += [p.matrix_world @ v.co for v in p.data.vertices]; fs += [[b + i for i in f.vertices] for f in p.data.polygons]
    if suelo: b = len(vs); vs += [Vector((-6, -8, 0)), Vector((6, -8, 0)), Vector((6, 8, 0)), Vector((-6, 8, 0))]; fs.append([b, b + 1, b + 2, b + 3])
    arbol = BVHTree.FromPolygons(vs, fs); rng = random.Random(4); D = []
    while len(D) < rayos:
        d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized(); D.append(d)
    m = o.data; col = m.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for v in m.vertices:
        n, p = v.normal, v.co + v.normal * 0.006; s = t = 0.0
        for d in D:
            k = d.dot(n)
            if k <= 0.05: continue
            t += k; h = arbol.ray_cast(p, d, alcance)
            s += k if h[0] is None else k * min(1, h[3] / alcance) ** 0.7
        a = 0.12 + 0.88 * (s / t if t else 1); col.data[v.index].color_srgb = (a, a, a, 1)

# ---------------------------------------------------------------- segunda generación de piezas
def malla_de(verts, caras, mat, suave=35, nombre='m'):
    m = bpy.data.meshes.new(nombre); m.from_pydata([V(*v) for v in verts], [], caras); bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(m); bm.free()
    return nuevo(m, mat, nombre, suave)

def panel(mat, filas, grosor=0.006, sub=2, borde=0.35):
    """Chapa o plástico curvo: rejilla de puntos suavizada por subdivisión y con grosor."""
    n, k = len(filas), len(filas[0]); vs = [p for f in filas for p in f]; cs = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n - 1) for j in range(k - 1)]
    m = bpy.data.meshes.new('panel'); m.from_pydata([V(*v) for v in vs], [], cs); bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cr = bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        if e.is_boundary: e[cr] = borde
    bm.to_mesh(m); bm.free(); o = nuevo(m, mat, 'panel', 0)
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = sub; s.render_levels = sub
    if grosor: q = o.modifiers.new('g', 'SOLIDIFY'); q.thickness = grosor; q.offset = 0
    return aplicar(o)

def par(mat, filas, **k):
    """Panel y su reflejo."""
    return [panel(mat, filas, **k), panel(mat, [[(-x, y, z) for x, y, z in f][::-1] for f in filas], **k)]

def viga(mat, pts, a, b=None, sub=1, a2=None, b2=None):
    """Perfil rectangular redondeado a lo largo de una línea en un plano x constante. a: ancho en x, b: canto."""
    b = b or a; n = len(pts); vs, cs = [], []
    for i, p in enumerate(pts):
        q0, q1 = Vector(pts[max(0, i - 1)]), Vector(pts[min(n - 1, i + 1)]); t = (q1 - q0).normalized(); u = Vector((1, 0, 0)); u = (u - t * u.dot(t)).normalized(); w = t.cross(u)
        k = i / (n - 1); A = a + ((a2 or a) - a) * k; B = b + ((b2 or b) - b) * k
        for su, sw in ((.5, .3), (.3, .5), (-.3, .5), (-.5, .3), (-.5, -.3), (-.3, -.5), (.3, -.5), (.5, -.3)): vs.append(tuple(Vector(p) + u * A * su + w * B * sw))
        if i: j = i * 8; cs += [(j - 8 + e, j - 8 + (e + 1) % 8, j + (e + 1) % 8, j + e) for e in range(8)]
    cs += [tuple(range(8))[::-1], tuple(range((n - 1) * 8, n * 8))]; o = malla_de(vs, cs, mat, 0, 'viga')
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = sub; aplicar(o)
    else:
        o.data.set_sharp_from_angle(angle=math.radians(35))
    return o

def curva(pts, n=6):
    """Suaviza una lista de puntos con Catmull-Rom."""
    P = [Vector(p) for p in pts]; r = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for k in range(n): t = k / n; r.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return r + [tuple(P[-1])]

def tubo_var(mat, pts, radios, lados=14):
    """Tubo de radio variable: escapes, cámaras de expansión, mangas."""
    P = [Vector(p) for p in pts]; vs, cs = [], []; up = None
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(0, i - 1)]).normalized()
        if up is None: up = t.cross(Vector((0.31, 0.2, 0.93))).normalized()
        u = (up - t * up.dot(t)).normalized(); up = u; w = t.cross(u)
        for k in range(lados): an = 2 * math.pi * k / lados; vs.append(tuple(p + (u * math.cos(an) + w * math.sin(an)) * radios[i]))
        if i: j = i * lados; cs += [(j - lados + k, j - lados + (k + 1) % lados, j + (k + 1) % lados, j + k) for k in range(lados)]
    cs += [tuple(range(lados))[::-1], tuple(range((len(P) - 1) * lados, len(P) * lados))]
    return malla_de(vs, cs, mat, 40, 'tubo')

def disco(mat, c, r, grosor=0.004, ondas=0, agujeros=True):
    """Disco de freno, con borde ondulado opcional."""
    vs, cs, n = [], [], 48; ri = r * 0.68
    for i in range(n):
        t = 2 * math.pi * i / n; R = r * (1 - 0.035 * (0.5 + 0.5 * math.cos(ondas * t))) if ondas else r
        for x, q in ((-grosor, ri), (-grosor, R), (grosor, R), (grosor, ri)): vs.append((c[0] + x, c[1] + q * math.sin(t), c[2] + q * math.cos(t)))
    for i in range(n):
        a, b = i * 4, ((i + 1) % n) * 4; cs += [(a + k, a + (k + 1) % 4, b + (k + 1) % 4, b + k) for k in range(4)]
    malla_de(vs, cs, mat, 30, 'disco')
    for i in range(6): t = 2 * math.pi * i / 6; caja(mat, (c[0], c[1] + ri * .82 * math.sin(t), c[2] + ri * .82 * math.cos(t)), (grosor * 1.5, r * .3, r * .07), 0, (-math.degrees(t) + 90, 0, 0))
    if agujeros:
        for i in range(24): t = 2 * math.pi * (i + .5) / 24; q = r * (.78 if i % 2 else .88); cil('negro', (c[0] - grosor * 1.25, c[1] + q * math.sin(t), c[2] + q * math.cos(t)), (c[0] + grosor * 1.25, c[1] + q * math.sin(t), c[2] + q * math.cos(t)), r * .035, lados=6)

def tornillos(mat, c, r, n, t=0.006, eje_x=1):
    for i in range(n): a = 2 * math.pi * i / n; p = (c[0], c[1] + r * math.sin(a), c[2] + r * math.cos(a)); cil(mat, p, (p[0] + eje_x * t, p[1], p[2]), t * 1.1, lados=6)

SUB_CUERPO = 2
def organico(mat, nodos, huesos, sub=None):
    """Cuerpo con el modificador Skin: nodos {nombre: (punto, radio_a, radio_b)} y huesos [(a, b)]."""
    ks = list(nodos); m = bpy.data.meshes.new('org'); m.from_pydata([V(*nodos[k][0]) for k in ks], [(ks.index(a), ks.index(b)) for a, b in huesos], []); o = bpy.data.objects.new('org', m); bpy.context.collection.objects.link(o)
    s = o.modifiers.new('piel', 'SKIN'); s.use_smooth_shade = True; s.branch_smoothing = 0.6
    for i, k in enumerate(ks): d = o.data.skin_vertices[0].data[i]; d.radius = nodos[k][1:3]; d.use_root = i == 0
    q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub or SUB_CUERPO
    m.materials.append(material(mat)); aplicar(o); o.data.set_sharp_from_angle(angle=math.pi); PIEZAS.append(o); return o

def casco(c, incl=0, e=1.0, tipo='cross'):
    """Casco con mentonera, visera y gafas."""
    M = Matrix.Translation(V(*c)) @ rot(incl, 0, 0); antes = len(PIEZAS); a = lambda f, *q, **k: f(*q, **k)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=24, radius=1); me = bpy.data.meshes.new('casco')
    for v in bm.verts:
        x, z, y = v.co.x, -v.co.y, v.co.z  # al sistema del juego
        X, Y, Z = x * .122, y * .135 + .005, z * .15 - .008
        if y < -.15: Z += (-.15 - y) * .05 * (1 if z > 0 else -.3); X *= 1 - max(0, -y - .5) * .35
        if z > .45 and -.75 < y < -.1 and tipo == 'cross': Z += .055 * (z - .45) / .55; X *= .86
        v.co = Vector((X, -Z, Y))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -.112], context='FACES')
    vis = [f for f in bm.faces if -.052 < f.calc_center_median().z < .05 and -f.calc_center_median().y > .055]
    bm.to_mesh(me); bm.free(); o = nuevo(me, 'casco', suave=60)
    q = o.modifiers.new('g', 'SOLIDIFY'); q.thickness = .012; q.offset = -1; aplicar(o)
    k = caja('negro', (0, .006, .15), (.205, .088, .15), .03, seg=3); PIEZAS.remove(k); b = o.modifiers.new('c', 'BOOLEAN'); b.object = k; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; b.material_mode = 'TRANSFER'; aplicar(o); bpy.data.objects.remove(k)
    esfera('negro', (0, 0, -.004), (.108, .118, .125), 20)
    panel('pintura2', [[(k * .098, y, .128 - .055 * abs(k) ** 2.2) for k in (-1, -.6, 0, .6, 1)] for y in (.05, .008, -.036)], grosor=.012); panel('vidrio', [[(k * .084, y, .138 - .050 * abs(k) ** 2.2) for k in (-1, -.6, 0, .6, 1)] for y in (.038, .008, -.024)], grosor=.006)
    for s in (1, -1): caja('goma', (s * .119, .008, .0), (.008, .026, .16), .003)
    if tipo == 'cross':
        panel('pintura2', [[(-.098, .098, .045), (-.05, .124, .04), (0, .131, .038), (.05, .124, .04), (.098, .098, .045)], [(-.1, .104, .125), (-.05, .130, .135), (0, .137, .138), (.05, .130, .135), (.1, .104, .125)], [(-.086, .104, .2), (-.045, .125, .222), (0, .131, .23), (.045, .125, .222), (.086, .104, .2)]], grosor=.006)
        for i in range(3): caja('negro', (0, -.062 - i * .012, .185 - i * .004), (.05 - i * .008, .005, .02), .002)
        for s in (1, -1): caja('negro', (s * .055, -.066, .165), (.03, .018, .03), .006, (0, s * 28, 0))
    for s in (1, -1): panel('pintura', [[(s * .1215, .05, .03), (s * .1235, .02, -.03), (s * .115, -.005, -.09)], [(s * .108, .085, .02), (s * .11, .065, -.05), (s * .098, .04, -.11)]], grosor=.004); caja('pintura', (s * .06, .128, -.03), (.022, .012, .12), .005, (6, 0, s * 14))
    for p in PIEZAS[antes:]:
        p.data.transform(Matrix.Diagonal((e, e, e, 1))); p.data.transform(M)

def jinete(cad, pecho, cabeza, manos, rodillas, pies, e=1.0, incl_cabeza=0, tipo='cross', guantes=True):
    """Piloto con ropa de cross. Todo en coordenadas absolutas; manos, rodillas y pies son del lado izquierdo (x > 0)."""
    C, P, K = Vector(cad), Vector(pecho), Vector(cabeza); L = lambda a, b, t: tuple(a.lerp(b, t)); n = {}
    esp = (P - C).normalized(); at = Vector((0, esp.z, -esp.y)) * -1  # hacia la espalda
    n['cad'] = (tuple(C), .148 * e, .125 * e); n['cin'] = (L(C, P, .32), .125 * e, .1 * e); huesos = [('cad', 'cin')]
    pn = {'cad': n['cad'], 'cin': n['cin']}
    for s, l in ((1, 'i'), (-1, 'd')):
        r, p = Vector((s * rodillas[0], *rodillas[1:])), Vector((s * pies[0], *pies[1:])); h = C + Vector((s * .088 * e, -.03 * e, .015))
        pn['h' + l] = (tuple(h), .098 * e, .1 * e); pn['m' + l] = (L(h, r, .5), .082 * e, .088 * e); pn['r' + l] = (tuple(r), .062 * e, .066 * e); pn['g' + l] = (L(r, p, .35), .058 * e, .064 * e); pn['b' + l] = (L(r, p, .62), .05 * e, .054 * e)
        huesos += [('cad', 'h' + l), ('h' + l, 'm' + l), ('m' + l, 'r' + l), ('r' + l, 'g' + l), ('g' + l, 'b' + l)]
        # Rodillera, bota con puntera y hebillas.
        d = (p - r).normalized(); f = Vector((0, -d.z, d.y)); f = f if f.z > 0 else -f
        mu = (r - h).normalized(); q = r + (f + Vector((0, .25, .35))).normalized() * .046 * e; panel('pintura2', [[tuple(q + Vector((x * e, 0, 0)) + (d * t2 if t2 > 0 else mu * t2) * e + f * (.012 - abs(x) * .5) * e) for x in (-.044, -.02, .02, .044)] for t2 in (-.06, .0, .05, .10)], grosor=.012)
        tubo_var('casco', [tuple(p + d * -t * e + f * o2 * e) for t, o2 in ((.27, .004), (.2, .01), (.12, .008), (.05, .0), (0, .0))], [.064 * e, .067 * e, .058 * e, .054 * e, .05 * e], 16)
        z = Vector((0, 0, 1)); b0 = p + Vector((0, -.03 * e, 0))
        o = caja('casco', tuple(b0 + z * .065 * e), (.098 * e, .085 * e, .285 * e), .036 * e, estrecha=(.78, .62), seg=4); caja('goma', tuple(b0 + z * .068 * e - Vector((0, .046 * e, 0))), (.102 * e, .02 * e, .29 * e), .008); caja('negro', tuple(b0 + z * .165 * e + Vector((0, .0, 0))), (.09 * e, .055 * e, .075 * e), .024, seg=3)
        for t in (.07, .13, .2): c2 = p - d * t * e; caja('negro', (c2.x + s * .05 * e, c2.y, c2.z + .012), (.022 * e, .016 * e, .06 * e), .005)
    organico('traje', pn, huesos)
    jn = {'cin': (L(C, P, .22), .134 * e, .11 * e), 'med': (L(C, P, .6), .15 * e, .118 * e), 'pec': (tuple(P), .165 * e, .125 * e), 'cue': (L(P, K, .52), .07 * e, .068 * e)}; hj = [('cin', 'med'), ('med', 'pec'), ('pec', 'cue')]
    for s, l in ((1, 'i'), (-1, 'd')):
        m = Vector((s * manos[0], *manos[1:])); ho = P + Vector((s * .195 * e, .045 * e, 0)); medio = (ho + m) / 2; cod = medio + Vector((s * .13 * e, .05 * e, -.05 * e))
        jn['o' + l] = (tuple(ho), .068 * e, .07 * e); jn['x' + l] = (L(ho, cod, .5), .052 * e, .054 * e); jn['c' + l] = (tuple(cod), .044 * e, .046 * e); jn['a' + l] = (L(cod, m, .5), .041 * e, .042 * e); jn['u' + l] = (L(cod, m, .82), .036 * e, .036 * e)
        hj += [('pec', 'o' + l), ('o' + l, 'x' + l), ('x' + l, 'c' + l), ('c' + l, 'a' + l), ('a' + l, 'u' + l)]
        if guantes:
            d = (m - cod).normalized(); esfera('negro', tuple(m - d * .02), (.045 * e, .036 * e, .05 * e), 14); 
            for k in range(4): tubo('negro', [tuple(m + Vector((s * (k - 1.5) * .021, .024, -.012))), tuple(m + Vector((s * (k - 1.5) * .021, .03, .026))), tuple(m + Vector((s * (k - 1.5) * .021, -.008, .042))), tuple(m + Vector((s * (k - 1.5) * .021, -.024, .02)))], .0115 * e, 6, .012)
            tubo('negro', [tuple(m + Vector((-s * .045, .01, -.025))), tuple(m + Vector((-s * .05, -.016, .014)))], .012 * e, 6)
    organico('pintura', jn, hj); cil('traje', L(P, K, .30), L(P, K, .88), .060 * e, .056 * e, 14); tubo_var('negro', [L(P, K, .40), L(P, K, .52)], [.082 * e, .074 * e], 16)
    # Peto con espaldera y dorsal.
    u, v = (P - C).normalized(), Vector((1, 0, 0)); w = v.cross(u); w = w if w.z > 0 else -w
    pt = lambda x, y, z: tuple(P + v * x * e + u * y * e + w * z * e)
    panel('negro', [[pt(x, y, .135 - abs(x) ** 1.6 * 1.6 + c) for x in (-.13, -.07, 0, .07, .13)] for y, c in ((.07, -.035), (.02, .0), (-.07, .008), (-.16, -.004))], grosor=.014)
    panel('pintura2', [[pt(x, y, -(.142 - abs(x) ** 1.6 * 1.5 + c)) for x in (-.13, -.07, 0, .07, .13)] for y, c in ((.09, -.03), (.02, .0), (-.08, .004), (-.18, -.008), (-.24, -.02))], grosor=.014)
    o = calca((0, 0, 0), (.17, .15)); o.data.transform(V_base(pt(0, -.05, -.168), v * -1, u))
    casco(tuple(K), incl_cabeza, e, tipo)

def V_base(c, dx, dy):
    """Transformación que lleva el plano XY del juego a unos ejes dados."""
    dx, dy = Vector(dx).normalized(), Vector(dy).normalized(); dz = dx.cross(dy); g = lambda q: V(*q)
    m = Matrix((g(dx), -g(dz), g(dy))).transposed().to_4x4(); m.translation = V(*c); return m

def sobre(o, pts, eje_v, prof=3.0):
    """Proyecta puntos sobre la superficie de `o` siguiendo un eje. Devuelve [(punto, normal)]."""
    arbol = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); d = V(*eje_v).normalized(); r = []
    for p in pts:
        h = arbol.ray_cast(V(*p) - d * prof, d); r.append((h[0], h[1]) if h[0] else (None, None))
    return r

def junta(o, pts, eje_v, r=0.0045, mat='negro', n=8):
    """Línea de junta (puerta, capó, maletero) pegada a la chapa."""
    fino = []
    for a, b in zip(pts, pts[1:]): fino += [tuple(Vector(a).lerp(Vector(b), k / n)) for k in range(n)]
    fino.append(pts[-1]); tr = []; 
    def cerrar():
        if len(tr) > 1:
            cu = bpy.data.curves.new('j', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 0; s = cu.splines.new('POLY'); s.points.add(len(tr) - 1)
            for i, q in enumerate(tr): s.points[i].co = (*q, 1)
            t = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(t); m = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t); nuevo(m, mat, suave=60)
        tr.clear()
    for p, nn in sobre(o, fino, eje_v):
        if p is None: cerrar()
        else: tr.append(p + nn * r * .15)
    cerrar()

def calca_sobre(o, c, t, eje_v, hueco=0, nx=8, ny=5, sep=.004):
    """Pegatina que se adapta a la curva de la carrocería. `eje_v`: dirección en la que se mira."""
    e = Vector(eje_v).normalized(); arr = Vector((0, 1, 0)) if abs(e.y) < .7 else Vector((0, 0, -1 if e.y < 0 else 1)); der = e.cross(arr).normalized()
    pts = [tuple(Vector(c) + der * ((i / nx - .5) * t[0]) + arr * ((j / ny - .5) * t[1])) for j in range(ny + 1) for i in range(nx + 1)]; pr = sobre(o, pts, eje_v)
    vs = [(p + n * sep) if p else None for p, n in pr]; cs = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]; cs = [q for q in cs if all(vs[k] is not None for k in q)]
    m = bpy.data.meshes.new('calca'); m.from_pydata([v or Vector((0, 0, 0)) for v in vs], [], cs); uv = m.uv_layers.new(name='UVMap'); cel = [(0, .5, .5, 1), (0, 0, 1, .25), (0, .25, 1, .5), (.5, .5, 1, 1)][hueco]
    for l in m.loops: i, j = l.vertex_index % (nx + 1), l.vertex_index // (nx + 1); uv.data[l.index].uv = (cel[0] + (cel[2] - cel[0]) * i / nx, cel[1] + (cel[3] - cel[1]) * j / ny)
    return nuevo(m, 'calca', suave=80)

def abrir_cristales(o, grosor=.022, marco=.011):
    """Separa los cristales de una carrocería, da grosor a la chapa y pone gomas en los marcos. Devuelve el cristal."""
    m = o.data; idx = [i for i, q in enumerate(m.materials) if q.name.startswith('vidrio')]
    if not idx: return None
    bm = bmesh.new(); bm.from_mesh(m); bordes = [e for e in bm.edges if len(e.link_faces) == 2 and (e.link_faces[0].material_index in idx) != (e.link_faces[1].material_index in idx)]
    segs = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bordes]
    v = bm.copy(); bmesh.ops.delete(v, geom=[f for f in v.faces if f.material_index not in idx], context='FACES'); mv = bpy.data.meshes.new('vidrio'); v.to_mesh(mv); v.free(); mv.materials.append(material('vidrio'))
    for p in mv.polygons: p.material_index = 0
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in idx], context='FACES'); bm.to_mesh(m); bm.free()
    if 'negro' not in [q.name for q in m.materials]: m.materials.append(material('negro'))
    s = o.modifiers.new('g', 'SOLIDIFY'); s.thickness = grosor; s.offset = -1; s.material_offset = [q.name for q in m.materials].index('negro'); s.material_offset_rim = s.material_offset; s.use_rim = True
    for p in m.polygons: p.material_index = p.material_index
    # El desplazamiento de material es relativo: se corrige después marcando las caras interiores.
    s.material_offset = 0; n0 = len(m.polygons); aplicar(o); neg = [q.name for q in o.data.materials].index('negro')
    for p in o.data.polygons[n0:]: p.material_index = neg
    bm = bmesh.new(); vm = {}
    for a, b in segs:
        d = (b - a)
        if d.length < 1e-5: continue
        k = bmesh.ops.create_cone(bm, cap_ends=False, segments=5, radius1=marco, radius2=marco, depth=d.length * 1.12)['verts']; T = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        for q in k: q.co = T @ q.co
    g = bpy.data.meshes.new('goma'); bm.to_mesh(g); bm.free(); nuevo(g, 'negro', suave=60)
    gl = bpy.data.objects.new('vidrio', mv); bpy.context.collection.objects.link(gl)
    for p in mv.polygons: p.use_smooth = True
    return gl

def optica(c, r, g=(0, 0, 0), aro='negro', led=False):
    """Faro con aro, cuenco reflector, bombilla y lente. Mira a +z salvo giro `g`."""
    antes = len(PIEZAS); cil(aro, (0, 0, -.06), (0, 0, -.044), r * .9, r * 1.04, 28, .003); tubo_var(aro, [(0, 0, -.044), (0, 0, -.02), (0, 0, .004)], [r * 1.04, r * 1.12, r * 1.12], 28) if False else tubo(aro, [(r * 1.07 * math.cos(2 * math.pi * k / 24), r * 1.07 * math.sin(2 * math.pi * k / 24), -.006) for k in range(24)], max(.007, r * .10), 8, 0, True); malla_de([(q * math.cos(2 * math.pi * k / 24), q * math.sin(2 * math.pi * k / 24), z) for q, z in ((r * 1.04, -.044), (r * 1.10, -.004)) for k in range(24)], [(k, (k + 1) % 24, 24 + (k + 1) % 24, 24 + k) for k in range(24)], aro, 50)
    vs, cs, n = [], [], 28
    for rr, z in ((r, .006), (r * .82, -.012), (r * .5, -.032), (r * .2, -.042)): vs += [(rr * math.cos(2 * math.pi * k / n), rr * math.sin(2 * math.pi * k / n), z) for k in range(n)]
    for f in range(3): cs += [(f * n + k, f * n + (k + 1) % n, (f + 1) * n + (k + 1) % n, (f + 1) * n + k) for k in range(n)]
    cs.append(tuple(range(3 * n, 4 * n))); malla_de(vs, cs, 'cromo', 50)
    if led:
        for i in range(3): a = 2.09 * i + .5; esfera('luz', (r * .42 * math.cos(a), r * .42 * math.sin(a), -.012), (r * .27, r * .27, .016), 12)
    else: esfera('luz', (0, 0, -.012), (r * .42, r * .42, .02), 14)
    for p in PIEZAS[antes:]: p.data.transform(Matrix.Translation(V(*c)) @ rot(*g))

def rejilla(c, t, n=8, vertical=False, mat='negro', marco=True):
    x, y, z = c; w, h = t
    caja('negro', (x, y, z - .02), (w, h, .02), .004)
    if marco:
        for s in (1, -1): caja(mat, (x, y + s * h / 2, z), (w + .02, .018, .03), .006); caja(mat, (x + s * w / 2, y, z), (.018, h + .02, .03), .006)
    for i in range(n): k = (i + .5) / n - .5; caja(mat, (x + (w * k if vertical else 0), y + (0 if vertical else h * k), z - .003), ((.012, h, .014) if vertical else (w, .012, .014)), .003)

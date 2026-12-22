# Lista (y con `bajar`, descarga) los materiales CC0 de Poly Haven que usa el juego.
# python -I herramientas/materiales.py <carpeta destino> [bajar]
import json, sys, os, hashlib, urllib.request
from concurrent.futures import ThreadPoolExecutor
D = sys.argv[1]; BAJAR = 'bajar' in sys.argv
TEX = 'red_mud_stones dry_ground_rocks cliff_side gravelly_sand brown_mud_03 brown_mud_rocks_01 rock_face_04 rocky_terrain_02 brown_mud burned_ground_01 terrain_red_01 aerial_beach_01 coast_sand_02 damp_beach_sand rock_face_03 forest_ground_04 forest_leaves_02 mossy_rock pine_bark palm_tree_bark bark_willow_02 metal_plate weathered_brown_planks rusty_metal_02'.split()
HDR = 'qwantani_late_afternoon_puresky kloofendal_48d_partly_cloudy_puresky belfast_sunset_puresky kloppenheim_05_puresky sunflowers_puresky'.split()
MOD = 'namaqualand_boulder_03 namaqualand_boulder_04 namaqualand_boulder_05 rock_09 rock_moss_set_01 shrub_04 wild_rooibos_bush quiver_tree_02 fern_02 anthurium_botany_01 calathea_orbifolia_01 pachira_aquatica_01'.split()
SOLO_TEX = 'fir_tree_01 grass_medium_01 jacaranda_tree island_tree_02'.split()
def api(n): return json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{n}', headers={'User-Agent': 'asset-browser/1.0'}), timeout=40))
def lista(n):
    d = api(n); r = []
    if n in TEX:
        for m, ali in (('Diffuse', 'color'), ('nor_gl', 'normal'), ('Rough', 'rug'), ('Displacement', 'alt'), ('AO', 'ao')):
            if m in d: q = d[m]['2k']['jpg']; r.append((f'texturas/{n}/{ali}.jpg', q))
    elif n in HDR: r.append((f'cielos/{n}.hdr', d['hdri']['4k']['hdr']))
    else:
        g = d['gltf']['1k']['gltf']
        if n in MOD: r.append((f'modelos/{n}/{n}.gltf', g))
        r += [(f'modelos/{n}/{k}', v) for k, v in g['include'].items() if n in MOD or k.startswith('textures/')]
    return n, r
def bajar(a):
    ruta, q = a; f = os.path.join(D, ruta)
    if '..' in ruta or not q['url'].startswith('https://dl.polyhaven.org/'): raise SystemExit('ruta rara ' + ruta)
    if os.path.exists(f) and hashlib.md5(open(f, 'rb').read()).hexdigest() == q['md5']: return
    os.makedirs(os.path.dirname(f), exist_ok=True); b = urllib.request.urlopen(urllib.request.Request(q['url'], headers={'User-Agent': 'asset-browser/1.0'}), timeout=90).read()
    if hashlib.md5(b).hexdigest() != q['md5']: raise SystemExit('md5 distinto ' + ruta)
    open(f, 'wb').write(b)
with ThreadPoolExecutor(8) as ex:
    L = list(ex.map(lista, TEX + HDR + MOD + SOLO_TEX)); tot = {'TEX': 0, 'HDR': 0, 'MOD': 0}
    for n, r in L: tot['TEX' if n in TEX else 'HDR' if n in HDR else 'MOD'] += sum(q['size'] for _, q in r)
    print({k: f'{v/1e6:.0f} MB' for k, v in tot.items()}, sum(len(r) for _, r in L), 'archivos', f'{sum(tot.values())/1e6:.0f} MB')
    if BAJAR: list(ex.map(bajar, [a for _, r in L for a in r])); print('listo')

"""Rebuild Ív with blender -b --factory-startup --python-exit-code 1 -P scripts/chair.py."""
import json
from math import cos, sin, pi
from pathlib import Path
import struct
from tempfile import TemporaryDirectory

import bpy
import numpy as np

OUT = Path(__file__).resolve().parents[1] / 'public' / 'iv'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def atlas():
    # Straight-cut walnut with wandering growth rings and open pores. The upper
    # third is a separate wool swatch with alternating warp and weft highlights.
    rng = np.random.default_rng(42)
    y, x = np.indices((768, 1024))
    phase = y + 6*np.sin(x/190 + y/65) + 2*np.sin(x/77 - y/36)
    phase += 18*np.exp(-((x-483)**2/45000 + (y-344)**2/3800))
    grain = np.interp(phase, np.arange(820)-25, rng.normal(0, 9, 820))
    grain += 9*np.sin(phase*.31) + 6*np.sin(phase*.074) - 25*np.maximum(0, np.cos(phase*.82))**12
    grain += rng.normal(0, 5, x.shape)
    wood = [154, 91, 52] + grain[..., None]*[1.1, .9, .67]
    weave = 12*np.cos(x*1.6)*np.sin(y*1.6) + rng.normal(0, 15, x.shape)
    wool = [218, 59, 24] + weave[..., None]*[1, .8, .55]
    rgb = np.where((y < 512)[..., None], wood, wool).clip(0, 255)
    pixels = np.ones((*x.shape, 4), dtype='f')
    pixels[:, :, :3] = rgb / 255
    image = bpy.data.images.new('walnut', width=1024, height=768, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.scale(640, 480)
    image.filepath_raw = str(OUT / 'walnut.jpg')
    image.file_format = 'JPEG'
    image.save(quality=79)
    return bpy.data.images.load(image.filepath_raw)


verts, faces, uvs = [], [], []


def sweep(rings, count, point, mapping, reverse=False):
    """Sweep a closed section, welding its seam but letting the UVs wrap."""
    base = len(verts)
    for i, t in enumerate(rings):
        for j in range(count):
            verts.append(point(t, 2*pi*j/count))
        for j in range(count):
            if i:
                a = base + (i-1)*count
                b = (j+1) % count
                face = (a+j, a+b, a+b+count, a+j+count)
                uv = [mapping(s, f/count, v) for s, f, v in zip(
                    (rings[i-1], rings[i-1], t, t), (j, j+1, j+1, j), face)]
                faces.append(face[::-1] if reverse else face)
                uvs.extend(uv[::-1] if reverse else uv)
    for i, flip in [(0, not reverse), (len(rings)-1, reverse)]:
        cap = list(range(base + i*count, base + (i+1)*count))
        if flip:
            cap.reverse()
        faces.append(cap)
        uvs.extend(mapping(rings[i], j/count, v) for j, v in enumerate(cap))


def rounded(x, power=.62):
    return np.sign(x)*abs(x)**power


# A low, broad seat. A turned walnut rim supports a piped wool pad.
def seat(profile, fabric):
    def point(rz, a):
        r, z = rz
        x, y = r*.307*rounded(cos(a), .82), r*.28*rounded(sin(a), .82)
        if fabric:
            x, y = x*.84, y*.86 - .026
        return x, y, z - y*.086
    def uv(t, f, v):
        x, y, z = verts[v]
        return .5 + x*1.46, (.833 if fabric else .33) + y*.5 + (z-.4)*.35
    sweep(profile, 64, point, uv)


seat([(.86,.306),(.96,.306),(.99,.31),(1,.32),(1,.344),(.99,.353),(.97,.357),(.82,.358)], False)
seat([(.8,.35),(.95,.35),(.99,.36),(1,.378),(1,.403),(.998,.408),(1.004,.41),
      (1.004,.414),(.998,.416),(.99,.427),(.95,.44),(.86,.446),(.58,.448),(.29,.446)], True)

# Four tapered splayed legs and a fan of spindles that carry the curved crest.
def spindle(start, end, r0, r1, offset):
    def point(ts, a):
        t, scale = ts
        x, y, z = (s + t*(e-s) for s, e in zip(start, end))
        r = (r0 + t*(r1-r0))*scale
        return x+r*cos(a), y+r*sin(a), z
    sweep([(0,.8),(.008,.96),(.02,1),(.9,1),(1,.98)], 16, point,
          lambda ts, f, v: (.04 + ts[0]*.91, offset+.13*f))


for x in (-1, 1):
    for y in (-1, 1):
        spindle((x*.237, y*.218, 0), (x*.186, y*.158, .35-y*.014), .018, .034, .26+.11*x+.082*y)


def arc(t):
    a = t*1.97
    return .327*sin(a), .304*cos(a), .715 - .156*t*t


for t in np.linspace(-.97, .97, 15):
    x, y, z = arc(t)
    # Follow the superellipse of the rim, clear of the upholstered pad.
    u = t*1.97
    spindle((.289*rounded(sin(u), .82), .26*rounded(cos(u), .82), .33-y*.08), (x, y, z), .012, .015, .24+.2*t)


def rail(ts, a):
    t, scale = ts
    x, y, z = arc(t)
    r = .032*rounded(cos(a))*scale
    return x+r*sin(t*1.97), y+r*cos(t*1.97), z+(.062-.03*t*t)*rounded(sin(a))*scale


sweep([(-1.045,.65),(-1.04,.87),(-1.03,.98)] + [(t,1) for t in np.linspace(-1.02,1.02,65)]
      + [(1.03,.98),(1.04,.87),(1.045,.65)], 24, rail,
      lambda ts, f, v: (.5+.465*ts[0], .04+f*.56))

mesh = bpy.data.meshes.new('Iv')
mesh.from_pydata(verts, [], faces)
mesh.update()
assert not mesh.validate()
mesh.uv_layers.new().data.foreach_set('uv', np.array(uvs, dtype='f').ravel())
for polygon in mesh.polygons:
    polygon.use_smooth = len(polygon.vertices) == 4
obj = bpy.data.objects.new('Iv', mesh)
bpy.context.collection.objects.link(obj)
material = bpy.data.materials.new('Walnut_Wool')
material.use_backface_culling = True
nodes = material.node_tree.nodes
tex = nodes.new('ShaderNodeTexImage')
tex.image = atlas()
material.node_tree.links.new(tex.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])
mesh.materials.append(material)

# Keep the atlas addressable for caching, CSP and independent byte counts.
# Pack Blender's aligned buffer into a GLB, snapping floats to a fine binary
# grid for HTTP compression without changing the glTF accessor types.
with TemporaryDirectory() as tmp:
    path = Path(tmp) / 'iv.gltf'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLTF_SEPARATE',
                              export_animations=False, export_yup=True)
    doc = json.loads(path.read_text())
    assert len(doc['meshes']) == len(doc['meshes'][0]['primitives']) == len(doc['images']) == 1
    doc['images'][0]['uri'] = 'walnut.jpg'
    data = bytearray((path.parent / doc['buffers'][0].pop('uri')).read_bytes())
    for acc in doc['accessors']:
        view = doc['bufferViews'][acc['bufferView']]
        assert 'byteStride' not in view
        if acc['componentType'] == 5123:
            continue
        assert acc['componentType'] == 5126
        values = np.frombuffer(data, '<f4', view['byteLength']//4, view.get('byteOffset', 0))
        values[:] = np.round(values*16384)/16384
        if 'min' in acc:
            xyz = values.reshape(-1, 3)
            acc.update(min=xyz.min(0).tolist(), max=xyz.max(0).tolist())
    header = json.dumps(doc, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    binary = bytes(data) + bytes(-len(data) % 4)
    glb = struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(binary), len(header), b'JSON')
    glb += header + struct.pack('<I4s', len(binary), b'BIN\0') + binary
    (OUT / 'iv.glb').write_bytes(glb)
    print(json.dumps(dict(model=len(glb), atlas=tex.image.size[:], triangles=len(mesh.loop_triangles))))

"""Rebuild the Ív chair with blender -b --factory-startup --python-exit-code 1 -P scripts/chair.py."""
import json
from pathlib import Path
import struct
from tempfile import TemporaryDirectory

import bmesh
import bpy
import numpy as np
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / 'public' / 'iv'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def atlas():
    """Unrolled face veneer plus a padded edge strip of alternating walnut plies."""
    rng = np.random.default_rng(42)
    y, x = np.indices((480, 640))
    phase = y + 12*np.sin(x/132 + y/85) + 4*np.sin(x/51 - y/46)
    phase += 27*np.exp(-((x-330)**2/21000 + (y-269)**2/5500))
    phase -= 17*np.exp(-((x-480)**2/16000 + (y-175)**2/3300))
    grain = np.interp(phase, np.arange(550)-35, rng.normal(0, 6, 550))
    grain += 8*np.sin(phase*.073 + 2.7*np.sin(y/119))
    grain -= 13*np.maximum(0, np.cos(phase*.68 + .7*np.sin(phase*.19)))**11
    grain += 8*np.sin(y/87 + .47*np.sin(x/164))
    grain += rng.normal(0, 2.8, x.shape)
    wood = [121, 76, 48] + grain[..., None]*[1.16, .94, .72]
    ply = (y/480 - .82)*9/.14 + .09*np.sin(x/123)
    veneer = np.where(np.floor(ply) % 2, 118, 150)
    edge = veneer - 19*np.maximum(0, np.cos(ply*2*np.pi))**13
    edge += 2.4*np.sin(x/23) + rng.normal(0, 2, x.shape)
    stripes = edge[..., None]*[1.14, .80, .52]
    rgb = np.where((y/480 < .80)[..., None], wood, stripes).clip(0, 255)
    pixels = np.ones((*x.shape, 4), dtype='f')
    pixels[:, :, :3] = rgb / 255
    image = bpy.data.images.new('walnut', width=640, height=480, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(OUT / 'walnut.jpg')
    image.file_format = 'JPEG'
    image.save(quality=76)
    return bpy.data.images.load(image.filepath_raw)


# Profile coordinates in metres (depth, height), seen from the side. The three
# curves share the seat bend. At that junction the support peels away from the
# back and the front continues into the long waterfall bend.
UPPER = (.164, .369)
HEEL = (.215, .344)
INNER = (.143, .338)

# A curve segment supplies the two Bézier handles, the end point and resolution.
back_face = [
    ((.239,.361), (.252,.461), (.293,.573), 14),
    ((.315,.631), (.347,.705), (.385,.750), 16),
]
back_outer = [
    ((.248,.354), (.276,.468), (.316,.573), 14),
    ((.338,.631), (.370,.708), (.406,.744), 16),
]
seat_face = [
    ((.052,.368), (-.151,.411), (-.257,.414), 20),
    ((-.329,.418), (-.360,.398), (-.378,.338), 16),
    ((-.405,.234), (-.432,.087), (-.454,0), 16),
]
seat_inner = [
    ((.025,.338), (-.154,.379), (-.259,.384), 20),
    ((-.311,.387), (-.336,.372), (-.353,.326), 16),
    ((-.378,.224), (-.406,.083), (-.426,0), 16),
]
runner_outer = [
    ((.263,.328), (.288,.286), (.309,.241), 16),
    ((.349,.157), (.402,.054), (.431,0), 16),
]
runner_inner = [
    ((.211,.327), (.250,.264), (.273,.215), 16),
    ((.315,.130), (.364,.043), (.385,0), 16),
]


def curve(start, segments):
    points = [start]
    for b, c, d, steps in segments:
        a, b, c, end = map(np.array, (points[-1], b, c, d))
        for t in np.linspace(0, 1, steps+1)[1:]:
            points.append((1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t*t*c + t**3*end)
    return np.array(points)


verts, faces, uvs = [], [], []
across = np.linspace(-1, 1, 13)


def row(point, width, hollow, end_round=0):
    y, z = point
    ids = []
    for x in across:
        ids.append(len(verts))
        # A shallow transverse scoop and a slight radius at the crest corners.
        corner = end_round*x**8
        verts.append((width*x/2, y-corner, z-hollow*(1-x*x)-corner))
    return ids


def face(indices, coordinates):
    faces.append(indices)
    uvs.append(coordinates)


def ribbon(start_a, start_b, path_a, path_b, widths, scoops, offset, crest=False):
    """Two face grids and two exposed ply edges, welded into the shared seat."""
    a = curve(verts[start_a[0]][1:], path_a)
    b = curve(verts[start_b[0]][1:], path_b)
    speed = np.linalg.norm(np.diff((a+b)/2, axis=0), axis=1)
    distance = np.insert(np.cumsum(speed), 0, 0)
    us = .04 + .89 * distance/distance[-1]
    vs = np.linspace(.08+offset, .63+offset, len(across))
    rows = (start_a, start_b)
    for i, t in enumerate(distance[1:]/distance[-1], 1):
        width = np.interp(t, [0,.5,1], widths)
        scoop = np.interp(t, [0,.5,1], scoops)
        end = max(0, (t-.82)/.18)
        round_corner = .025*end*end*(3-2*end) if crest else 0
        next_rows = (row(a[i], width, scoop, round_corner), row(b[i], width, scoop, round_corner))
        u, next_u = us[i-1:i+1]
        for j in range(len(across)-1):
            v, next_v = vs[j:j+2]
            for previous, following in zip(rows, next_rows):
                face((previous[j], previous[j+1], following[j+1], following[j]),
                     ((u,v), (u,next_v), (next_u,next_v), (next_u,v)))
        for j in (0,-1):
            face((rows[0][j], rows[1][j], next_rows[1][j], next_rows[0][j]),
                 ((u,.82), (u,.96), (next_u,.96), (next_u,.82)))
        rows = next_rows
    for j in range(len(across)-1):
        u, next_u = np.linspace(.04,.94,len(across))[j:j+2]
        face((rows[0][j], rows[0][j+1], rows[1][j+1], rows[1][j]),
             ((u,.82), (next_u,.82), (next_u,.96), (u,.96)))


upper = row(UPPER, .516, .024)
heel = row(HEEL, .516, .024)
inner = row(INNER, .516, .024)
ribbon(upper, heel, back_face, back_outer, (.516,.491,.508), (.024,.022,.005), .02, crest=True)
ribbon(upper, inner, seat_face, seat_inner, (.516,.535,.503), (.024,.020,0), .12)
ribbon(heel, inner, runner_outer, runner_inner, (.516,.480,.462), (.024,.007,0), -.02)
for j in (0,-1):
    face((upper[j], heel[j], inner[j]), ((.04,.82), (.04,.96), (.10,.96)))

mesh = bpy.data.meshes.new('Iv')
mesh.from_pydata(verts, [], faces)
mesh.update()
assert not mesh.validate()
uv_layer = mesh.uv_layers.new()
uv_layer.data.foreach_set('uv', np.array([uv for face_uv in uvs for uv in face_uv], dtype='f').ravel())
for polygon in mesh.polygons:
    polygon.use_smooth = True

# The face grids share geometry with the layered edges but retain their own
# normals, so the sharp cut perimeter doesn't shade like a rolled tube.
edit = bmesh.new()
edit.from_mesh(mesh)
assert all(edge.is_manifold for edge in edit.edges)
assert all(polygon.calc_area() > 0 for polygon in edit.faces)
bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
for edge in edit.edges:
    edge.smooth = edge.calc_face_angle() < .75
edit.to_mesh(mesh)
edit.free()
mesh.update()

obj = bpy.data.objects.new('Iv', mesh)
bpy.context.collection.objects.link(obj)
material = bpy.data.materials.new('Walnut')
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
    mesh.calc_loop_triangles()
    print(json.dumps(dict(model=len(glb), atlas=(OUT / 'walnut.jpg').stat().st_size,
                          triangles=len(mesh.loop_triangles))))


def render_studio(path):
    """Render the empty plaster and concrete plate used under both chair states."""
    bpy.data.objects.remove(obj, do_unlink=True)
    for name, size, location, rotation, base, scale, relief in (
        ('Concrete', 12, (0,-2,0), (0,0,0), (.44,.41,.37), 90, .008),
        ('Plaster', 6, (0,1.58,3), (np.pi/2,0,0), (.42,.38,.34), 24, .013),
    ):
        bpy.ops.mesh.primitive_plane_add(size=size, location=location, rotation=rotation)
        surface = bpy.context.object
        surface.name = name
        finish = bpy.data.materials.new(name)
        bsdf = finish.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = .95
        noise = finish.node_tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = scale
        noise.inputs['Detail'].default_value = 4
        pigment = finish.node_tree.nodes.new('ShaderNodeValToRGB')
        pigment.color_ramp.elements[0].color = (*(n*.85 for n in base), 1)
        pigment.color_ramp.elements[1].color = (*(n*1.14 for n in base), 1)
        bump = finish.node_tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .21
        bump.inputs['Distance'].default_value = relief
        links = finish.node_tree.links
        links.new(noise.outputs['Fac'], pigment.inputs[0])
        links.new(noise.outputs['Fac'], bump.inputs['Height'])
        links.new(pigment.outputs['Color'], bsdf.inputs['Base Color'])
        links.new(bump.outputs[0], bsdf.inputs['Normal'])
        surface.data.materials.append(finish)

    scene = bpy.context.scene
    bpy.ops.object.camera_add(location=(0,-6,1.31))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0,0,.39))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 2.85
    scene.camera = camera

    bpy.ops.object.light_add(type='AREA', location=(-1.85,-.68,1.6))
    light = bpy.context.object
    light.rotation_euler = (Vector((.35,.8,.44))-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.shape = 'DISK'
    light.data.size = 2.1
    light.data.energy = 290
    scene.world = bpy.data.worlds.new('Daylight')
    scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (.92,.89,.83,1)
    scene.world.node_tree.nodes.get('Background').inputs[1].default_value = .34
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 752
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 84
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


render_studio(OUT / 'studio.webp')

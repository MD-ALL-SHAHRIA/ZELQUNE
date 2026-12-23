"""Builds the three rooms of the 3D view at real size and bakes their light (docs/3d-models.md).
blender -b --factory-startup -P rooms.py -- <bedside|window|desk> <out folder> <Poly Haven folder> [samples] [size]
With "photo" for samples it only takes test pictures. The piece stands at the origin, on the table
top; the visitor looks along +Y."""
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Matrix, Vector, noise

ROOM, OUT, FILES, SAMPLES, SIZE = (sys.argv[sys.argv.index("--") + 1:] + ["96", "2048"])[:5]
PHOTO = SAMPLES == "photo"; SAMPLES, SIZE = 96 if PHOTO else int(SAMPLES), int(SIZE)
os.makedirs(OUT, exist_ok=True)
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices: d.use = True
    scene.cycles.device = "GPU"
except Exception as e: print("CPU", e)
GROUP = {"top": [], "near": [], "far": []}

# ---------- materials: photographs of real surfaces, tinted to the room's colours
def lin(h): return np.array([(int(h[i:i+2], 16) / 255) ** 2.2 for i in (1, 3, 5)])
def rgb(h): return (*lin(h), 1)
def principled(m): return next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
def new_material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    if not any(x.type == "BSDF_PRINCIPLED" for x in m.node_tree.nodes):
        n = m.node_tree.nodes; b = n.new("ShaderNodeBsdfPrincipled"); o = next((x for x in n if x.type == "OUTPUT_MATERIAL"), None) or n.new("ShaderNodeOutputMaterial"); m.node_tree.links.new(b.outputs[0], o.inputs[0])
    return m
def picture(path, data=False):
    im = bpy.data.images.load(path, check_existing=True); im.colorspace_settings.name = "Non-Color" if data else "sRGB"; return im
def tinted(tex, tint, vivid):
    """The photograph with its average colour replaced: grain and marks stay, the hue is ours."""
    key = f"{tex}_{tint[1:]}"
    if key in bpy.data.images: return bpy.data.images[key]
    im = picture(f"{FILES}/{tex}/diff.jpg"); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    a = a.reshape(-1, 4); v = a[:, :3] ** 2.2; v = v / v.mean(0); v = np.clip(v, .05, 4) ** vivid; v = np.clip(v / v.mean(0) * lin(tint), 0, .95) ** (1 / 2.2)
    a[:, :3] = v; out = bpy.data.images.new(key, *im.size); out.pixels.foreach_set(a.ravel()); out.pack(); return out
def photo(name, tex, tint, metres, turn=0, rough=(.45, .7), relief=.6, vivid=1.0, sheen=0, through=0):
    m = new_material(name); m["metres"], m["turn"] = metres, turn
    t = m.node_tree; n = t.nodes; L = t.links.new; b = principled(m)
    uv = n.new("ShaderNodeUVMap"); uv.uv_map = "src"
    def tex_node(im): x = n.new("ShaderNodeTexImage"); x.image = im; L(uv.outputs[0], x.inputs[0]); return x
    c = tex_node(tinted(tex, tint, vivid)); L(c.outputs[0], b.inputs["Base Color"])
    r = tex_node(picture(f"{FILES}/{tex}/rough.jpg", True)); k = n.new("ShaderNodeMapRange"); im = r.image; a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    lo, hi = np.percentile(a[::4], (3, 97)); k.inputs[1].default_value, k.inputs[2].default_value = lo, max(hi, lo + .02); k.inputs[3].default_value, k.inputs[4].default_value = rough
    m["rough"] = (float(lo), float(max(hi, lo + .02)), *rough); L(r.outputs[0], k.inputs[0]); L(k.outputs[0], b.inputs["Roughness"])
    q = tex_node(picture(f"{FILES}/{tex}/nor.jpg", True)); w = n.new("ShaderNodeNormalMap"); w.uv_map = "src"; w.inputs[0].default_value = relief; L(q.outputs[0], w.inputs[1]); L(w.outputs[0], b.inputs["Normal"])
    if sheen: b.inputs["Sheen Weight"].default_value = sheen
    if through:  # cloth the sun shines through
        s = n.new("ShaderNodeBsdfTranslucent"); L(c.outputs[0], s.inputs[0]); x = n.new("ShaderNodeMixShader"); x.inputs[0].default_value = through
        o = next(i for i in n if i.type == "OUTPUT_MATERIAL"); L(b.outputs[0], x.inputs[1]); L(s.outputs[0], x.inputs[2]); L(x.outputs[0], o.inputs[0])
    return m
def plain(name, h, rough=.6, metal=0):
    m = new_material(name); b = principled(m); b.inputs["Base Color"].default_value = rgb(h); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; return m

# ---------- shapes
def add(me, name, mat, group, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    if mat: me.materials.clear(); me.materials.append(mat)
    if smooth: me.shade_smooth()
    GROUP[group].append(o); return o
def modify(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, v in k.items(): setattr(m, a, v)
    return m
def box(name, size, loc, mat, group, bevel=0.004, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector(a * b for a, b in zip(v.co, size))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = add(me, name, mat, group, loc, rot)
    if bevel: modify(o, "BEVEL", width=bevel, segments=3, limit_method="ANGLE"); me.shade_smooth(); modify(o, "WEIGHTED_NORMAL")
    return o
def lathe(name, profile, loc, mat, group, n=56, rot=(0, 0, 0)):
    bm = bmesh.new(); rows = []
    for r, z in profile: rows.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in (i * 2 * math.pi / n for i in range(n))])
    for a, b in zip(rows, rows[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = add(me, name, mat, group, loc, rot, True); modify(o, "SUBSURF", levels=1, render_levels=1); return o
def curtain(x, y0, y1, z0, z1, mat, folds=8, depth=.034):
    """Hangs from a rail: narrow pleats on top, wide loose folds below."""
    nx, ny = 260, 40; bm = bmesh.new(); g = []
    for j in range(ny + 1):
        v = j / ny; row = []
        for i in range(nx + 1):
            u = i / nx; q = u + .022 * noise.noise(Vector((u * 5, v * 1.3, x))); a = q * folds * 2 * math.pi
            d = depth * (.35 + .65 * (1 - v) ** .6) * (math.sin(a) + .35 * math.sin(2 * a + 2 * noise.noise(Vector((u * 3, v, 4)))) + .7 * noise.noise(Vector((u * 9, v * 2, 1))))
            row.append(bm.verts.new((d, u * (y1 - y0) + .01 * math.sin(a * 2) * (1 - v), v * (z1 - z0))))
        g.append(row)
    for j in range(ny):
        for i in range(nx): bm.faces.new((g[j][i], g[j][i+1], g[j+1][i+1], g[j+1][i]))
    me = bpy.data.meshes.new("curtain"); bm.to_mesh(me); bm.free(); return add(me, "curtain", mat, "far", (x, y0, z0), smooth=True)
def settle(o, frames, **k):
    """Lets cloth fall or fill until it lies still, and keeps that shape."""
    c = modify(o, "CLOTH").settings; c.quality = 8; c.mass = .25; c.tension_stiffness = c.compression_stiffness = 14; c.shear_stiffness = 6; c.bending_stiffness = .35
    for a, v in k.items(): setattr(c, a, v)
    cs = next(m for m in o.modifiers if m.type == "CLOTH").collision_settings; cs.distance_min = .006
    scene.frame_start, scene.frame_end = 1, frames; next(m for m in o.modifiers if m.type == "CLOTH").point_cache.frame_end = frames
    for f in range(1, frames + 1): scene.frame_set(f)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; me.shade_smooth()
    scene.frame_set(1); return o
def pillow(name, w, h, loc, rot, mat, fill=9):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=44, y_segments=int(44 * h / w), size=1)
    for v in bm.verts: v.co = Vector((v.co.x * w / 2, v.co.y * h / 2, .004))
    top = bm.verts[:]; r = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])
    low = [x for x in r["geom"] if isinstance(x, bmesh.types.BMVert)]
    for v in low: v.co.z = -.004
    bmesh.ops.reverse_faces(bm, faces=[x for x in r["geom"] if isinstance(x, bmesh.types.BMFace)])
    rim = [e for e in bm.edges if e.is_boundary]; bmesh.ops.bridge_loops(bm, edges=rim); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for v in bm.verts: v.co.z += .003 * noise.noise(v.co * 9 + Vector((loc[0] * 5, 0, 0)))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = add(me, name, mat, "far", smooth=True)
    scene.gravity = (0, 0, 0); settle(o, 34, use_pressure=True, uniform_pressure_force=fill, shrink_min=-.02); scene.gravity = (0, 0, -9.81)
    o.location, o.rotation_euler = loc, rot; return o
def cut(o, cutter):
    m = modify(o, "BOOLEAN", operation="DIFFERENCE", solver="EXACT", object=cutter); cutter.hide_render = True; return m
def arch_mesh(w, h, depth, n=48):
    r = w / 2; pts = [(-r, 0), (r, 0)] + [(r * math.cos(a), h - r + r * math.sin(a)) for a in (i * math.pi / n for i in range(n + 1))]
    bm = bmesh.new(); a = [bm.verts.new((x, 0, z)) for x, z in pts]; b = [bm.verts.new((x, depth, z)) for x, z in pts]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("arch"); bm.to_mesh(me); bm.free(); return me
def niche(wall, x, z, w, h, depth, y):
    c = bpy.data.objects.new("cutter", arch_mesh(w, h, depth + .05)); scene.collection.objects.link(c); c.location = (x, y - .05, z); cut(wall, c)
HIDDEN = []  # parts of the room that only shape its light: the camera stands there
def shell(wall, floor_mat, back, roof=2.0, floor=-.75):
    box("floor", (4.9, 4.9, .05), (.45, back - 2.4, floor - .025), floor_mat, "far", 0)
    box("wall_r", (.1, 4.9, roof - floor), (2.75, back - 2.4, (roof + floor) / 2), wall, "far", 0)
    box("skirt", (4, .016, .09), (.6, back - .008, floor + .045), bpy.data.materials["white"], "far", .003)
    for name, s, l in (("ceiling", (5, 5, .05), (.45, back - 2.4, roof + .025)), ("front", (5, .05, roof - floor), (.45, back - 4.7, (roof + floor) / 2))):
        o = box(name, s, l, wall, "far", 0); GROUP["far"].remove(o); o.visible_camera = False; HIDDEN.append(o)
def window_wall(x, mat, white, y0, y1, z0, z1, bars=(2, 3), floor=-.75, roof=2.0):
    w = box("wall_l", (.2, 4.9, roof - floor), (x - .1, -1.3, (roof + floor) / 2), mat, "far", 0)
    c = box("hole", (.7, y1 - y0, z1 - z0), (x, (y0 + y1) / 2, (z0 + z1) / 2), mat, "far", 0); GROUP["far"].remove(c); cut(w, c)
    ym, zm = (y0 + y1) / 2, (z0 + z1) / 2
    for y in (y0 + .025, y1 - .025, ym): box("frame", (.046, .05, z1 - z0 - .1), (x - .13, y, zm), white, "far", .004)
    for z in (z0 + .025, z1 - .025): box("frame", (.05, y1 - y0, .05), (x - .13, ym, z), white, "far", .004)
    for i in range(1, bars[1]): box("bar", (.03, y1 - y0, .022), (x - .13, ym, z0 + (z1 - z0) * i / bars[1]), white, "far", .004)
    box("sill", (.26, y1 - y0 + .1, .026), (x - .06, ym, z0 - .013), white, "far", .006)
def branches(n, x, y, z):
    """Outside the window: leaves that dapple the sun, seen only by their shadows."""
    leafy = plain("leaf", "#58683f")
    bm = bmesh.new()
    for i in range(n):
        q = Matrix.Translation((random.uniform(*x), random.uniform(*y), random.uniform(*z))) @ Matrix.Rotation(random.random() * 6, 4, "X") @ Matrix.Rotation(random.random() * 6, 4, "Y") @ Matrix.Rotation(random.random() * 6, 4, "Z"); s = random.uniform(.7, 1.2)
        bm.faces.new([bm.verts.new(q @ Vector((.12 * a * s, .034 * b * s, 0))) for a, b in ((0, 0), (.3, .8), (.65, .75), (1, 0), (.65, -.75), (.3, -.8))])
    me = bpy.data.meshes.new("leaves"); bm.to_mesh(me); bm.free(); o = add(me, "leaves", leafy, "far"); GROUP["far"].remove(o); o.visible_camera = False; HIDDEN.append(o)

# ---------- real things (Poly Haven, CC0)
def asset(name, group="near", loc=(0, 0, 0), turn=0, scale=1, only=None, drop=(), tilt=(0, 0, 0), keep=1.0):
    """Puts scanned objects down by the middle of their foot. `drop`: materials to leave out (glass)."""
    old = set(bpy.data.objects); f = f"{FILES}/{name}/{name}"
    if os.path.exists(f + ".gltf"): bpy.ops.import_scene.gltf(filepath=f + ".gltf")
    else:
        with bpy.data.libraries.load(f + ".blend") as (a, b): b.objects = [n for n in a.objects if only(n)]
        for o in b.objects: scene.collection.objects.link(o)
    bpy.context.view_layer.update(); new = [o for o in bpy.data.objects if o not in old]; parts = []
    for o in new:
        if o.type != "MESH" or (only and not only(o.name)): continue
        me = o.data.copy(); me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: me.flip_normals()
        gone = {i for i, m in enumerate(me.materials) if m and any(d in m.name for d in drop)}
        if gone:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[x for x in bm.faces if x.material_index in gone], context="FACES"); bm.to_mesh(me); bm.free()
        parts.append(me)
    for o in new: bpy.data.objects.remove(o)
    spin = Matrix.LocRotScale(None, Matrix.Rotation(turn, 3, "Z") @ Matrix.Rotation(tilt[0], 3, "X") @ Matrix.Rotation(tilt[1], 3, "Y") @ Matrix.Rotation(tilt[2], 3, "Z"), Vector((scale,) * 3))
    for me in parts: me.transform(spin)
    co = np.concatenate([np.array([v.co for v in me.vertices]) for me in parts]); lo, hi = co.min(0), co.max(0)
    shift = Vector((loc[0] - (lo[0] + hi[0]) / 2, loc[1] - (lo[1] + hi[1]) / 2, loc[2] - lo[2])); obs = []
    for me in parts:
        me.transform(Matrix.Translation(shift)); o = add(me, name, None, group); obs.append(o)
        if keep < 1: modify(o, "DECIMATE", ratio=keep)
    return obs
COVERS = {}
def book(number, colour, **k):
    """A worn hardcover, its printed jacket replaced by plain book cloth."""
    o, = asset("decorative_book_set_01", only=lambda n: n == f"book_hardcover_01_cover{number:02d}", **k)
    m = o.data.materials[0].copy(); o.data.materials[0] = m; t = m.node_tree
    for n in t.nodes:
        if n.type == "UVMAP": n.uv_map = "src"
    c = next(l for l in t.links if l.to_socket.name == "input_cover"); im = t.nodes.new("ShaderNodeTexImage"); im.image = tinted("rough_linen", colour, 1.6)
    u = t.nodes.new("ShaderNodeUVMap"); u.uv_map = "src"; mp = t.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.6,) * 3
    s = c.to_socket; t.links.new(u.outputs[0], mp.inputs[0]); t.links.new(mp.outputs[0], im.inputs[0]); t.links.new(im.outputs[0], s); return o
def lying(number, colour, x, y, z, turn): return book(number, colour, loc=(x, y, z), turn=turn, tilt=(0, math.pi / 2, 0))
def recolour(obs, hue, sat, val, keep_dark=False):
    for m in {m for o in obs for m in o.data.materials}:
        b = principled(m); l = next((l for l in m.node_tree.links if l.to_socket == b.inputs["Base Color"]), None)
        if not l: continue
        h = m.node_tree.nodes.new("ShaderNodeHueSaturation"); h.inputs["Hue"].default_value, h.inputs["Saturation"].default_value, h.inputs["Value"].default_value = hue, sat, val
        a = l.from_socket; m.node_tree.links.new(a, h.inputs["Color"]); m.node_tree.links.new(h.outputs[0], b.inputs["Base Color"])
def height(obs): return max((o.matrix_world @ v.co).z for o in obs for v in o.data.vertices)

# ---------- light
def lamp(kind, name, energy, color, loc, rot=(0, 0, 0), **k):
    l = bpy.data.lights.new(name, kind); l.energy, l.color = energy, color
    for a, v in k.items(): setattr(l, a, v)
    o = bpy.data.objects.new(name, l); scene.collection.objects.link(o); o.location, o.rotation_euler = loc, rot; o.visible_camera = False; return o
def sun_from(d): return Vector(d).to_track_quat("Z", "Y").to_euler()
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
wt = world.node_tree; sky = next((n for n in wt.nodes if n.type == "BACKGROUND"), None) or wt.nodes.new("ShaderNodeBackground")
wo = next((n for n in wt.nodes if n.type == "OUTPUT_WORLD"), None) or wt.nodes.new("ShaderNodeOutputWorld"); wt.links.new(sky.outputs[0], wo.inputs[0])
# The garden outside: a real photograph of all the light there. Its sun is left to the sun lamp.
co = wt.nodes.new("ShaderNodeTexCoord"); mp = wt.nodes.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value[2] = math.radians(150)
en = wt.nodes.new("ShaderNodeTexEnvironment"); en.image = bpy.data.images.load(f"{FILES}/garden_nook/garden_nook.hdr")
cl = wt.nodes.new("ShaderNodeVectorMath"); cl.operation = "MINIMUM"; cl.inputs[1].default_value = (3, 3, 3)
ti = wt.nodes.new("ShaderNodeVectorMath"); ti.operation = "MULTIPLY"
for a, b in ((co.outputs["Generated"], mp.inputs[0]), (mp.outputs[0], en.inputs[0]), (en.outputs[0], cl.inputs[0]), (cl.outputs[0], ti.inputs[0]), (ti.outputs[0], sky.inputs[0])): wt.links.new(a, b)
STATES = {}
FILL = sun_from((.25, -1, .5))

if ROOM == "bedside":
    white = photo("white", "beige_wall_001", "#ded5c8", 1.2, rough=(.35, .55)); wall = photo("wall", "clay_plaster", "#c9b49b", 1.9, rough=(.75, .95), relief=.7, vivid=.75)
    walnut = photo("walnut", "american_walnut_veneer", "#5c3d2a", .9, rough=(.34, .58), relief=.7, vivid=1.5); front = photo("front", "american_walnut_veneer", "#503423", .9, rough=(.4, .6), vivid=1.5)
    linen = photo("linen", "rough_linen", "#ded3c4", .27, rough=(.85, 1), relief=1, vivid=1.5, sheen=.3); rust = photo("rust", "rough_linen", "#9c5535", .27, rough=(.85, 1), relief=1, vivid=1.6, sheen=.3); sheer = photo("sheer", "rough_linen", "#e4dacb", .27, rough=(.9, 1), relief=.8, vivid=1.4, through=.4); board = photo("board", "hessian_230", "#8b7660", .24, rough=(.9, 1), relief=1)
    back = box("wall_b", (4.9, .5, 2.75), (.45, .72 + .25, .625), wall, "far", 0); niche(back, -.06, .0, .56, .56, .17, .72)
    window_wall(-1.25, wall, white, -1.1, .1, .15, 1.45); curtain(-1.17, .06, .56, -.73, 1.78, sheer); curtain(-1.17, -1.75, -1.02, -.73, 1.78, sheer)
    shell(wall, photo("floor", "laminate_floor_02", "#8c6544", 1.7, rough=(.35, .6)), .72)
    box("top", (1.3, 1.04, .035), (-.02, .19, -.0175), walnut, "top", .005)
    box("chest", (1.24, .98, .3), (-.02, .2, -.186), front, "far", .004)
    brass = plain("brass", "#b08a4e", .28, 1)
    for x in (-.33, .29): box("front", (.6, .014, .26), (x, -.292, -.186), front, "far", .003); lathe("knob", [(.004, 0), (.004, .012), (.011, .016), (.011, .024), (.002, .027)], (x, -.299, -.186), brass, "far", 24, (math.pi / 2, 0, 0))
    # the bed: linen that really fell over the mattress, pillows that were really filled
    box("board", (1.7, .09, .82), (1.55, .67, .02), board, "far", .035)
    m = box("bed", (1.6, 1.9, .36), (1.56, -.36, -.4), linen, "far", .07); modify(m, "COLLISION"); m.collision.thickness_outer = .004
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=110, y_segments=100, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * 1.02 * (1 + .03 * math.sin(v.co.y * 7)), v.co.y * .86, .03 * noise.noise(v.co * 4) + .02 * noise.noise(v.co * 11)))
    me = bpy.data.meshes.new("quilt"); bm.to_mesh(me); bm.free(); quilt = add(me, "quilt", linen, "far", (1.56, -.6, -.15), smooth=True); settle(quilt, 46, shrink_min=-.05)
    pillow("p1", .68, .48, (1.08, .52, .07), (1.2, 0, .06), linen); pillow("p2", .68, .48, (1.84, .52, .07), (1.2, 0, -.05), linen); pillow("p3", .44, .44, (1.24, .36, .035), (1.02, .06, .22), rust, 11)
    asset("ceramic_vase_01", loc=(-.29, .33, 0), turn=.7, scale=.66, keep=.7)
    a = lying(8, "#7e4630", -.27, .04, 0, 1.35); b = lying(75, "#cdbfa6", -.275, .04, height([a]), 1.62)
    asset("round_spectacles", loc=(-.265, .02, height([b])), turn=2.6, drop=("glass",), keep=.45)
    c = asset("alarm_clock_01", loc=(.185, .25, 0), turn=.18, scale=.72, drop=("Glass",)); recolour(c, .5, .45, .95)
    day = lamp("SUN", "day", 9, (1, .88, .72), (0, 0, 0), sun_from((-1.9, -1.0, 1.55)), angle=.016); fill = lamp("AREA", "fill", 22, (1, .95, .89), (.6, -2.8, 1.5), FILL, size=2.2)
    moon = lamp("SUN", "moon", .3, (.4, .58, 1), (0, 0, 0), sun_from((-1.9, -.75, 1.3)), angle=.04); dusk = lamp("AREA", "dusk", .9, (.5, .62, 1), (.6, -2.8, 1.5), FILL, size=2.2)
    bulb = lamp("POINT", "bulb", 5.5, (1, .63, .34), (0, 0, .15), shadow_soft_size=.045)
    STATES = {"day": ([day, fill], (1, 1, 1), 3.4), "night": ([moon, dusk], (.12, .22, .5), .32), "lamp": ([bulb], (0, 0, 0), 0)}

if ROOM == "window":
    white = photo("white", "beige_wall_001", "#e9e2d6", 1.2, rough=(.35, .55)); wall = photo("wall", "clay_plaster", "#d6cab8", 1.9, rough=(.75, .95), relief=.7, vivid=.7)
    stone = photo("stone", "clay_plaster", "#cbbda6", 1.1, .3, rough=(.3, .6), relief=.5, vivid=1.1); sheer = photo("sheer", "rough_linen", "#eee6d8", .27, rough=(.9, 1), relief=.8, vivid=1.4, through=.45)
    box("wall_b", (4.9, .5, 2.75), (.45, .5 + .25, .625), wall, "far", 0)
    window_wall(-.95, wall, white, -1.25, .12, .02, 1.5); curtain(-.87, .09, .47, -.73, 1.78, sheer, folds=6)
    shell(wall, photo("floor", "laminate_floor_02", "#b8946a", 1.7, rough=(.35, .6)), .5)
    box("top", (1.7, .84, .05), (.02, .08, -.025), stone, "top", .006); box("base", (1.56, .7, .68), (.02, .14, -.39), wall, "far", .01)
    asset("watering_can_metal_01", loc=(.25, .33, 0), turn=2.35, scale=.82)
    p = asset("planter_pot_clay", loc=(-.32, .29, 0), turn=.6, scale=.6)
    g = asset("garden_gloves_01", loc=(-.4, .02, 0), turn=2.5, scale=.8); recolour(g, .4, .4, .8)
    branches(230, (-1.75, -1.45), (-1.75, -.25), (.75, 2.1))
    day = lamp("SUN", "day", 8, (1, .88, .74), (0, 0, 0), sun_from((-1.9, -1.35, 1.35)), angle=.009); fill = lamp("AREA", "fill", 16, (1, .95, .88), (.6, -2.8, 1.5), FILL, size=2.2)
    STATES = {"day": ([day, fill], (1, 1, 1), 3.4)}

if ROOM == "desk":
    white = photo("white", "beige_wall_001", "#e6ded1", 1.2, rough=(.35, .55)); wall = photo("wall", "clay_plaster", "#c4b79f", 1.9, rough=(.75, .95), relief=.7, vivid=.75)
    oak = photo("oak", "oak_veneer_01", "#a98359", 1.5, math.pi / 2, rough=(.34, .6), relief=.7, vivid=1.1); sheer = photo("sheer", "rough_linen", "#e8dfcf", .27, rough=(.9, 1), relief=.8, vivid=1.4, through=.45)
    box("wall_b", (4.9, .5, 2.75), (.45, .46 + .25, .625), wall, "far", 0)
    window_wall(-.95, wall, white, -1.2, .1, .1, 1.5); curtain(-.87, .06, .43, -.73, 1.78, sheer, folds=6)
    shell(wall, photo("floor", "laminate_floor_02", "#9a744c", 1.7, rough=(.35, .6)), .46)
    box("top", (1.6, .84, .03), (.05, .04, -.015), oak, "top", .005)
    for x in (-.66, .76):
        for y in (-.3, .38): box("leg", (.05, .05, .7), (x, y, -.38), oak, "far", .005)
    x = -.13
    for i, (n, c) in enumerate(((8, "#7e4630"), (2, "#d9ccb5"), (13, "#5d6549"), (24, "#c39a62"), (51, "#3e3a36"), (75, "#d2bfa3"), (6, "#8d5b44"), (65, "#e2d8c6"), (15, "#4d5560"))):
        o = book(n, c, loc=(x, .345 + random.uniform(-.006, .006), 0), turn=random.uniform(-.02, .02), scale=random.uniform(.9, 1.0)); w = o.dimensions.x if o.dimensions.x else .04
        bpy.context.view_layer.update(); lo = min(v.co.x for v in o.data.vertices); hi = max(v.co.x for v in o.data.vertices); o.location.x += x - lo; x += hi - lo + .001
    # the frame gets our arches
    f = asset("standing_picture_frame_01", loc=(-.36, .32, 0), turn=-math.pi / 2 + .3, drop=("glass",)); art = next(i for i, m in enumerate(f[0].data.materials) if m and "artwork" in m.name)
    ps = [q for q in f[0].data.polygons if q.material_index == art]; c = sum((q.center * q.area for q in ps), Vector()) / sum(q.area for q in ps); nn = max(ps, key=lambda q: q.area).normal.copy()
    if nn.y > 0: nn.negate()
    up = (Vector((0, 0, 1)) - nn * nn.z).normalized(); side = up.cross(nn).normalized(); f[0].data.materials[art] = photo("paper", "beige_wall_001", "#eee6d8", .5, rough=(.8, .95))
    for w, h, col, k in ((.105, .15, "#ad5b3a", 1), (.062, .1, "#d9a566", 2)):
        me = arch_mesh(w, h, .0004); me.transform(Matrix((side, -nn, up)).transposed().to_4x4()); add(me, "print", photo("ink" + str(k), "beige_wall_001", col, .5, rough=(.8, .95)), "near", c + nn * (.0008 * k) - up * .075)
    n = asset("binder_notebook", loc=(.32, 0, 0), turn=-.28, only=lambda n: n == "binder_notebook", scale=.95, keep=.7)
    cup = (-.2, .2); asset("stationery_supplies", loc=(*cup, 0), only=lambda n: n.endswith("pencilcup"), scale=1)
    for i, k in enumerate(("pencil_new_a", "pencil_new_b", "pencil_used", "pen_fancy")):
        a = i * 1.7 + .4; asset("stationery_supplies", loc=(cup[0] + .014 * math.cos(a), cup[1] + .014 * math.sin(a), .006), only=lambda n, k=k: n.endswith(k), tilt=(0, math.pi / 2 + .13, 0), turn=a)
    s = asset("tea_set_01", loc=(-.32, .05, 0), only=lambda n: n.endswith("saucer_circular_03"), keep=.5); asset("tea_set_01", loc=(-.32, .05, .006), turn=2.4, only=lambda n: n.endswith("cup_small_01"), keep=.7)
    branches(90, (-1.9, -1.5), (-1.7, -.3), (1.0, 2.2))
    day = lamp("SUN", "day", 8, (1, .89, .75), (0, 0, 0), sun_from((-1.9, -1.1, 1.5)), angle=.014); fill = lamp("AREA", "fill", 16, (1, .95, .88), (.6, -2.8, 1.5), FILL, size=2.2)
    STATES = {"day": ([day, fill], (1, 1, 1), 3.4)}

# ---------- one mesh per group ("far" is shown behind the table and out of focus: whatever stands
# on the table is "near"), each with the texture coordinates of its photographs in "src"
def lay_out(me):
    """Wraps a photographed surface around a shape at its real size."""
    layer = me.uv_layers.new(name="src"); co = np.array([v.co for v in me.vertices]); uv = np.empty((len(me.loops), 2), np.float32); shift = np.array([random.random(), random.random()])
    for q in me.polygons:
        m = me.materials[q.material_index]; size, turn = m.get("metres", 1), m.get("turn", 0); a = max(range(3), key=lambda i: abs(q.normal[i])); u, v = ((1, 2), (0, 2), (0, 1))[a]
        c, s = math.cos(turn), math.sin(turn)
        for l in q.loop_indices: x, y = co[me.loops[l].vertex_index][[u, v]] / size; uv[l] = (c * x - s * y + shift[0], s * x + c * y + shift[1])
    layer.data.foreach_set("uv", uv.ravel())
dg = bpy.context.evaluated_depsgraph_get(); done = {}
for g, obs in GROUP.items():
    parts = []
    for o in obs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); q = bpy.data.objects.new(o.name, me); q.matrix_world = o.matrix_world; parts.append(q)
        scan = next((u for u in me.uv_layers if u.name in ("UVMap", "standard_uv")), None)
        if scan: scan.name = "src"
        else: lay_out(me)
        for u in [u.name for u in me.uv_layers if u.name != "src"]: me.uv_layers.remove(me.uv_layers[u])
    for o in obs: bpy.data.objects.remove(o)
    done[g] = parts
for parts in done.values():
    for q in parts: scene.collection.objects.link(q)
bpy.context.view_layer.update()
def join(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.object; o.name = name; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o
meshes = {g: join(p, g) for g, p in done.items()}

scene.cycles.samples = SAMPLES; scene.cycles.max_bounces = 8; scene.cycles.diffuse_bounces = 5; scene.cycles.glossy_bounces = 3; scene.cycles.sample_clamp_indirect = 3; scene.cycles.sample_clamp_direct = 12; scene.cycles.caustics_reflective = False
lights = [o for o in scene.objects if o.type == "LIGHT"]
def light(state):
    on, tint, power = STATES[state]
    for l in lights: l.hide_render = l not in on
    ti.inputs[1].default_value = tint; sky.inputs[1].default_value = power
def camera(theta, phi, away, at=(0, 0, .1), lens=26):
    c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(c); d = Vector((math.sin(phi) * math.sin(theta), -math.sin(phi) * math.cos(theta), math.cos(phi)))
    c.location = Vector(at) + d * away; c.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); c.data.sensor_fit = "VERTICAL"; c.data.angle_y = math.radians(lens); c.data.clip_start = .02; scene.camera = c; return c

if PHOTO:
    scene.cycles.use_denoising = True; scene.render.image_settings.file_format = "PNG"; scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.resolution_x, scene.render.resolution_y = 1100, 700
    for state in STATES:
        light(state); scene.view_settings.exposure = {"day": .3, "night": 3.4, "lamp": 1.2}[state]
        for i, (t, f, r) in enumerate(((.3, 1.43, 1.05), (.95, 1.35, 1.2), (-.7, 1.3, 1.2)) if state == "day" else ((.3, 1.43, 1.05),)):
            camera(t, f, r); scene.render.filepath = f"{OUT}/photo_{ROOM}_{state}{i}.png"; bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/{ROOM}_photo.blend"); print("DONE", ROOM, {g: len(o.data.polygons) for g, o in meshes.items()}); sys.exit()
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "rooms_bake.py")).read())

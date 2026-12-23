"""Builds the three rooms of the 3D view at real size and bakes their light (docs/3d-models.md).
blender -b --factory-startup -P rooms.py -- <bedside|window|desk> <out folder> [samples] [size]
The piece stands at the origin, on the table top; the visitor looks along +Y."""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, noise

ROOM, OUT, SAMPLES, SIZE = (sys.argv[sys.argv.index("--") + 1:] + ["256", "2048"])[:4]
SAMPLES, SIZE = int(SAMPLES), int(SIZE)
os.makedirs(OUT, exist_ok=True)
random.seed(7)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices: d.use = True
    scene.cycles.device = "GPU"
except Exception as e: print("CPU", e)
GROUP = {"top": [], "near": [], "far": []}

# ---------- materials (all matt: only light that looks the same from everywhere can be stored)
def rgb(h): return tuple((int(h[i:i+2], 16) / 255) ** 2.2 for i in (1, 3, 5)) + (1,)
def material(name, dark, light, scale=(3, 3, 3), detail=6, bump=0.0, rings=0.0, contrast=(0.3, 0.7)):
    m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; n = t.nodes; L = t.links.new
    b = next(x for x in n if x.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = 1; b.inputs["Specular IOR Level"].default_value = 0
    co = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = scale
    nz = n.new("ShaderNodeTexNoise"); nz.inputs["Detail"].default_value = detail; nz.inputs["Scale"].default_value = 1
    if rings: nz.inputs["Distortion"].default_value = rings
    r = n.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].color = rgb(dark); r.color_ramp.elements[1].color = rgb(light)
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = contrast
    L(co.outputs["Object"], mp.inputs[0]); L(mp.outputs[0], nz.inputs["Vector"]); L(nz.outputs[0], r.inputs[0]); L(r.outputs[0], b.inputs["Base Color"])
    if bump:
        k = n.new("ShaderNodeBump"); k.inputs["Strength"].default_value = bump; k.inputs["Distance"].default_value = 0.004
        L(nz.outputs[0], k.inputs["Height"]); L(k.outputs[0], b.inputs["Normal"])
    return m
def plain(name, h): return material(name, h, h, detail=0)
limewash = lambda a, b: material("limewash", a, b, (3.2, 3.2, 3.2), 9, 0.35, 0.6)
wood = lambda n, a, b, s=(2.2, 38, 38): material(n, a, b, s, 8, 0.12, 0.35, (0.28, 0.74))
linen = lambda n, a, b: material(n, a, b, (90, 90, 90), 3, 0.25)

# ---------- shapes
def add(me, name, mat, group, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    me.materials.append(mat)
    if smooth: me.shade_smooth()
    GROUP[group].append(o); return o
def modify(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, v in k.items(): setattr(m, a, v)
    return m
def box(name, size, loc, mat, group, bevel=0.004, rot=(0, 0, 0), cuts=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector(a * b for a, b in zip(v.co, size))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = add(me, name, mat, group, loc, rot)
    if bevel: modify(o, "BEVEL", width=bevel, segments=3, limit_method="ANGLE")
    return o
def lathe(name, profile, loc, mat, group, n=56, rot=(0, 0, 0)):
    """profile: (radius, height) from the bottom outside to the inside."""
    bm = bmesh.new(); rows = []
    for r, z in profile: rows.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in (i * 2 * math.pi / n for i in range(n))])
    for a, b in zip(rows, rows[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = add(me, name, mat, group, loc, rot, True); modify(o, "SUBSURF", levels=1, render_levels=1); return o
def sheet(name, w, h, mat, group, shape, loc, rot=(0, 0, 0), nx=120, ny=40):
    bm = bmesh.new(); g = [[bm.verts.new(shape(i / nx, j / ny, w, h)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx): bm.faces.new((g[j][i], g[j][i+1], g[j+1][i+1], g[j+1][i]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return add(me, name, mat, group, loc, rot, True)
def curtain(x, y0, y1, z0, z1, mat, group="far", folds=9, depth=0.035):
    def f(u, v, w, h):
        a = u * folds * 2 * math.pi
        return (depth * (0.5 + 0.5 * v) * (math.sin(a) + 0.4 * math.sin(2.3 * a + 1)) , u * w, v * h)
    return sheet("curtain", y1 - y0, z1 - z0, mat, group, f, (x, y0, z0), nx=220, ny=30)
def pillow(name, size, loc, rot, mat, group="far"):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=24, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co * 2
        t = (max(0, 1 - x * x) ** .45) * (max(0, 1 - y * y) ** .45)
        pinch = 1 - 0.07 * (1 - abs(x * y)) * (max(abs(x), abs(y)) ** 4)
        w = noise.noise(Vector((x * 2.2, y * 2.2, z + loc[0] * 9))) * 0.09
        v.co = Vector((x * pinch * size[0] / 2, y * pinch * size[1] / 2, z * (0.06 + 0.94 * t) * size[2] / 2 * (1 + w) + w * 0.05 * size[2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return add(me, name, mat, group, loc, rot, True)
def book(w, d, h, loc, turn, cover, pages, group="near"):
    z = loc[2]
    for part, s, at, m, b in (("lid", (w, d, .003), z + h - .0015, cover, .001), ("lid", (w, d, .003), z + .0015, cover, .001), ("pages", (w - .008, d - .008, h - .006), z + h / 2, pages, 0)):
        box(part, s, (loc[0], loc[1], at), m, group, b, (0, 0, turn))
    c, s = math.cos(turn), math.sin(turn)
    box("spine", (.004, d, h), (loc[0] - c * w / 2, loc[1] - s * w / 2, z + h / 2), cover, group, .0015, (0, 0, turn))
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
    c = bpy.data.objects.new("cutter", arch_mesh(w, h, depth + .05)); scene.collection.objects.link(c); c.location = (x, y - .05, z); cut(wall, c); return c
def window_wall(x, mat, white, y0, y1, z0, z1, bars=(2, 3), floor=-.75, roof=2.0):
    """A thick wall on the left with a window: the sun comes in through it."""
    w = box("wall_l", (.16, 4.6, roof - floor), (x - .08, -.95, (roof + floor) / 2), mat, "far", 0)
    c = box("hole", (.5, y1 - y0, z1 - z0), (x, (y0 + y1) / 2, (z0 + z1) / 2), mat, "far", 0); GROUP["far"].remove(c); cut(w, c)
    for i in range(bars[0] + 1): box("bar", (.035, .03, z1 - z0), (x - .09, y0 + (y1 - y0) * i / bars[0], (z0 + z1) / 2), white, "far", .004)
    for i in range(bars[1] + 1): box("bar", (.035, y1 - y0, .03), (x - .09, (y0 + y1) / 2, z0 + (z1 - z0) * i / bars[1]), white, "far", .004)
def sticks(loc, n, height, mat, group, spread=.25):
    for i in range(n):
        a = random.random() * 6.28; lean = spread * (.3 + .7 * random.random()); h = height * (.75 + .3 * random.random()); bm = bmesh.new(); prev = None
        for k in range(9):
            t = k / 8; c = Vector((math.cos(a) * lean * t ** 1.6 * h, math.sin(a) * lean * t ** 1.6 * h, h * t)); r = .0013 * (1 - .5 * t)
            ring = [bm.verts.new(c + Vector((r * math.cos(q * 1.257), r * math.sin(q * 1.257), 0))) for q in range(5)]
            if prev:
                for q in range(5): bm.faces.new((prev[q], prev[(q+1) % 5], ring[(q+1) % 5], ring[q]))
            prev = ring
        me = bpy.data.meshes.new("stem"); bm.to_mesh(me); bm.free(); add(me, "stem", mat, group, loc)
        for k in range(16):
            t = .55 + .45 * k / 15; c = Vector((math.cos(a) * lean * t ** 1.6 * h, math.sin(a) * lean * t ** 1.6 * h, h * t)) + Vector(loc)
            bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=.0045 * (1.2 - .5 * t)); me = bpy.data.meshes.new("bud"); 
            for v in bm.verts: v.co.z *= 1.9
            bm.to_mesh(me); bm.free(); q = k * 2.4; add(me, "bud", mat, group, c + Vector((.006 * math.cos(q), .006 * math.sin(q), 0)), (math.cos(q) * .7, math.sin(q) * .7, 0), True)

# ---------- light
def lamp(kind, name, energy, color, loc, rot=(0, 0, 0), **k):
    l = bpy.data.lights.new(name, kind); l.energy, l.color = energy, color
    for a, v in k.items(): setattr(l, a, v)
    o = bpy.data.objects.new(name, l); scene.collection.objects.link(o); o.location, o.rotation_euler = loc, rot; return o
def sun_from(d): return Vector(d).to_track_quat("Z", "Y").to_euler()
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
sky = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
STATES = {}

if ROOM == "bedside":
    wall = limewash("#b7a48d", "#d6c6b0"); white = plain("white", "#d8cdbd")
    oak = wood("walnut", "#4b2f1e", "#7d5637"); cloth = linen("linen", "#cbbda9", "#e6dccd"); rust = linen("rust", "#8a4a30", "#a86244")
    back = box("wall_b", (4.6, .5, 2.75), (.5, .72 + .25, .625), wall, "far", 0); niche(back, -.06, .0, .56, .56, .17, .72)
    window_wall(-1.25, wall, white, -1.1, .1, .15, 1.45); curtain(-1.19, .08, .52, -.72, 1.75, cloth); curtain(-1.19, -1.75, -1.05, -.72, 1.75, cloth)
    box("floor", (4.6, 4.6, .05), (.5, -.95, -.745), wood("floor", "#5d432f", "#8a6a4c", (30, 2, 30)), "far", 0)
    box("top", (1.3, 1.04, .035), (-.02, .19, -.0175), oak, "top", .006)
    box("chest", (1.24, .98, .3), (-.02, .2, -.186), oak, "far", .004)
    for x in (-.33, .29): box("front", (.6, .012, .26), (x, -.292, -.186), oak, "far", .003); lathe("knob", [(.004, 0), (.004, .012), (.011, .016), (.011, .024), (.002, .027)], (x, -.298, -.186), plain("brass", "#a67c3f"), "far", 24, (math.pi / 2, 0, 0))
    box("board", (1.6, .09, .8), (1.5, .66, .02), linen("board", "#6f5847", "#87705c"), "far", .03)
    box("bed", (1.6, 1.9, .32), (1.5, -.4, -.36), cloth, "far", .09)
    pillow("p1", (.66, .44, .2), (1.02, .5, .02), (1.15, 0, .05), cloth); pillow("p2", (.66, .44, .2), (1.72, .5, .02), (1.15, 0, -.05), cloth); pillow("p3", (.42, .42, .15), (1.12, .33, -.02), (1.0, .1, .2), rust)
    book(.15, .21, .026, (.33, .1, 0), 1.35, plain("c1", "#6d3a28"), plain("pg", "#e6dcc6")); book(.135, .19, .02, (.325, .1, .026), 1.6, plain("c2", "#c9b594"), plain("pg", "#e6dcc6"))
    lathe("cup", [(.026, 0), (.034, .006), (.038, .05), (.039, .066), (.036, .066), (.034, .05), (.03, .008), (.002, .007)], (.33, .1, .046), plain("cup", "#ded3c2"), "near")
    lathe("vase", [(.03, 0), (.052, .02), (.062, .06), (.05, .11), (.022, .15), (.02, .185), (.026, .2), (.022, .2), (.016, .185), (.002, .15)], (-.36, .2, 0), material("clay", "#5d4a3c", "#7c6654", (30, 30, 30), 4, .3), "near"); sticks((-.36, .2, .17), 11, .24, plain("dry", "#a98a5e"), "near")
    day = lamp("SUN", "day", 7.5, (1, .9, .76), (0, 0, 0), sun_from((-1.9, -1.0, 1.55)), angle=.02); fill = lamp("AREA", "fill", 50, (1, .95, .89), (.4, -2.6, 1.7), sun_from((0, -1, .45)), size=2.6)
    moon = lamp("SUN", "moon", .34, (.4, .58, 1), (0, 0, 0), sun_from((-1.9, -.75, 1.3)), angle=.05); dusk = lamp("AREA", "dusk", 1.9, (.5, .62, 1), (.4, -2.6, 1.7), sun_from((0, -1, .45)), size=2.6)
    bulb = lamp("POINT", "bulb", 5.5, (1, .63, .34), (0, 0, .15), shadow_soft_size=.045)
    STATES = {"day": ([day, fill], (.8, .88, 1), .9), "night": ([moon, dusk], (.2, .34, .75), .1), "lamp": ([bulb], (0, 0, 0), 0)}

if ROOM == "window":
    wall = limewash("#cbbfae", "#e2d8c9"); white = plain("white", "#efe7da"); cloth = linen("linen", "#ddd2c0", "#f3ebde")
    stone = material("travertine", "#c4b298", "#e3d6c0", (5, 26, 26), 10, .15, .8, (.25, .7))
    back = box("wall_b", (4.6, .5, 2.75), (.5, .5 + .25, .625), wall, "far", 0)
    window_wall(-.95, wall, white, -1.25, .12, .02, 1.5); curtain(-.88, .1, .44, -.72, 1.75, cloth, folds=7)
    box("floor", (4.6, 4.6, .05), (.5, -.95, -.745), wood("floor", "#a88c68", "#c9ae88", (30, 2, 30)), "far", 0)
    box("top", (1.7, .84, .05), (.02, .08, -.025), stone, "top", .007); box("base", (1.56, .7, .68), (.02, .14, -.39), wall, "far", .01)
    brass = plain("brass", "#6f6a4c")
    lathe("can", [(.05, 0), (.055, .002), (.056, .006), (.056, .05), (.056, .094), (.055, .099), (.05, .102), (.034, .106), (.031, .108), (.031, .118), (.029, .12), (.027, .117), (.002, .112)], (.38, .24, 0), brass, "near")
    for i, (r, k) in enumerate(((.007, 1), (.006, 1))):  # spout and handle
        pts = [(.054 + .16 * t, 0, .03 + .11 * t ** .8) for t in [j / 10 for j in range(11)]] if i == 0 else [(-.045 - .055 * math.sin(math.pi * t), 0, .02 + .085 * t) for t in [j / 14 for j in range(15)]]
        cu = bpy.data.curves.new("tube", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 5; s = cu.splines.new("POLY"); s.points.add(len(pts) - 1)
        for q, pt in zip(s.points, pts): q.co = (*pt, 1)
        t = bpy.data.objects.new("tube", cu); scene.collection.objects.link(t); me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t); me.materials.clear(); add(me, "tube", brass, "near", (.38, .24, 0), (0, 0, 2.6), True)
    book(.17, .23, .022, (-.36, .27, 0), .25, plain("c1", "#8a5a43"), plain("pg", "#efe6d2")); lathe("saucer", [(.045, 0), (.062, .012), (.064, .018), (.058, .016), (.042, .006), (.002, .006)], (-.36, .27, .022), plain("terra", "#b0653f"), "near")
    for i in range(7): a = i * 2.4; lathe("stone", [(.004, 0), (.011, .004), (.012, .009), (.006, .014), (.001, .015)], (-.36 + .022 * math.cos(a), .27 + .022 * math.sin(a), .029), plain("peb", random.choice(["#cfc6b8", "#a59a8b", "#e2dacd"])), "near", 14)
    # a branch outside the window: its leaves dapple the sun on the wall
    leafy = plain("leaf", "#58683f")
    for i in range(230):
        bm = bmesh.new(); L_ = .13; vs = [bm.verts.new((L_ * x, .034 * y, 0)) for x, y in ((0, 0), (.3, .8), (.65, .75), (1, 0), (.65, -.75), (.3, -.8))]; bm.faces.new(vs); me = bpy.data.meshes.new("leaf"); bm.to_mesh(me); bm.free()
        o = add(me, "leaf", leafy, "far", (-1.75 + random.random() * .3, -1.75 + random.random() * 1.5, .75 + random.random() * 1.35), [random.random() * 6 for _ in range(3)]); GROUP["far"].remove(o)
    day = lamp("SUN", "day", 6.6, (1, .9, .77), (0, 0, 0), sun_from((-1.9, -1.35, 1.35)), angle=.009); fill = lamp("AREA", "fill", 34, (1, .95, .88), (.5, -2.6, 1.7), sun_from((0, -1, .45)), size=2.6)
    STATES = {"day": ([day, fill], (.8, .9, 1), .8)}

if ROOM == "desk":
    wall = limewash("#b9ad97", "#d2c7b2"); white = plain("white", "#ebe3d6"); oak = wood("oak", "#93775a", "#bda283"); cloth = linen("linen", "#d5cab8", "#ede4d6")
    back = box("wall_b", (4.6, .5, 2.75), (.5, .46 + .25, .625), wall, "far", 0)
    window_wall(-.95, wall, white, -1.2, .1, .1, 1.5); curtain(-.88, .08, .4, -.72, 1.75, cloth, folds=6)
    box("floor", (4.6, 4.6, .05), (.5, -.95, -.745), wood("floor", "#8d6f4f", "#b3936c", (30, 2, 30)), "far", 0)
    box("top", (1.6, .84, .03), (.05, .04, -.015), oak, "top", .006)
    for x in (-.66, .76): box("leg", (.05, .7, .7), (x, .04, -.38), oak, "far", .005)
    x = -.2
    for i in range(11):
        w = random.uniform(.013, .03); h = random.uniform(.13, .2); c = random.choice(["#7a4a35", "#d8cbb4", "#59614c", "#b98d5a", "#3f3a36", "#c7b299", "#8c5a45", "#e6ddcd"]); box("b", (w, .13, h), (x + w / 2, .36, h / 2), plain("b", c), "near", .0015); x += w + .0015
    box("end", (.012, .12, .1), (x + .008, .36, .05), plain("end", "#3f3a36"), "near", .002)
    lathe("bowl", [(.03, 0), (.06, .03), (.075, .06), (.071, .06), (.055, .032), (.002, .012)], (-.36, .33, 0), plain("bowl", "#a5634a"), "near")
    # an arch print, leaning on the wall
    box("frame", (.27, .012, .36), (.5, .425, .18), wood("fr", "#5a3d28", "#7d5b3e"), "far", .002, (-.09, 0, 0)); box("paper", (.245, .004, .335), (.5, .4165, .18), plain("paper", "#eee5d5"), "far", 0, (-.09, 0, 0))
    for w, h, c, k in ((.15, .22, "#b5643f", 0), (.09, .15, "#e0b27a", 1)): add(arch_mesh(w, h, .001), "print", plain("ink", c), "far", (.5, .4095 - .0012 * k, .075), (-.09, 0, 0))
    # notebook, pencil, mug
    page = plain("page", "#efe7d6"); ink = plain("inkline", "#a99c88")
    for s in (-1, 1): box("page", (.13, .19, .008), (.27 + s * .066 * math.cos(-.25), .0 + s * .066 * math.sin(-.25), .005), page, "near", .002, (0, 0, -.25))
    for i in range(9): box("line", (.1, .0008, .0003), (.27 + .066 * math.cos(-.25) + (.07 - i * .0175) * math.sin(.25), .02 + .066 * math.sin(-.25) + (.07 - i * .0175) * math.cos(.25), .0092), ink, "near", 0, (0, 0, -.25))
    lathe("pencil", [(.0036, 0), (.0036, .15), (.0008, .165)], (.25, .13, .004), plain("pen", "#b5643f"), "near", 12, (math.pi / 2, 0, -1.3))
    lathe("mug", [(.034, 0), (.039, .004), (.04, .08), (.038, .084), (.036, .08), (.035, .01), (.002, .008)], (-.19, .17, 0), plain("mug", "#767d70"), "near")
    bpy.ops.mesh.primitive_torus_add(major_radius=.024, minor_radius=.0048, major_segments=32, minor_segments=10, location=(-.235, .17, .043), rotation=(math.pi / 2, 0, 0)); t = bpy.context.object; t.data.materials.append(bpy.data.materials["mug"]); t.data.shade_smooth(); GROUP["near"].append(t)
    book(.24, .32, .016, (-.42, .06, 0), .12, plain("c1", "#4a4540"), plain("pg", "#e9e0cd")); book(.15, .21, .02, (-.43, .07, .016), -.1, plain("c2", "#b98d5a"), plain("pg", "#e9e0cd"))
    day = lamp("SUN", "day", 5.8, (1, .91, .79), (0, 0, 0), sun_from((-1.9, -1.1, 1.5)), angle=.02); fill = lamp("AREA", "fill", 32, (1, .95, .88), (.5, -2.6, 1.7), sun_from((0, -1, .45)), size=2.6)
    STATES = {"day": ([day, fill], (.78, .88, 1), .85)}

# ---------- one mesh and one picture per group ("far" is shown behind the table and out of focus:
# whatever stands on the table is "near")
dg = bpy.context.evaluated_depsgraph_get()
done = {}
for g, obs in GROUP.items():
    parts = []
    for o in obs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); q = bpy.data.objects.new(o.name, me); q.matrix_world = o.matrix_world; parts.append(q)
    for o in obs: bpy.data.objects.remove(o)
    done[g] = parts
for g, parts in done.items():
    for q in parts: scene.collection.objects.link(q)
bpy.context.view_layer.update()
def join(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; return o
# the texture coordinates of a material follow its own object: write them down before joining
for parts in done.values():
    for q in parts:
        a = q.data.attributes.new("grain", "FLOAT_VECTOR", "POINT"); s = random.random() * 9 if q.name.startswith(("front", "b", "chest")) else 0
        a.data.foreach_set("vector", [c + s for v in q.data.vertices for c in v.co])
for m in bpy.data.materials:
    if not m.node_tree: continue
    t = m.node_tree
    for n in [n for n in t.nodes if n.type == "TEX_COORD"]:
        a = t.nodes.new("ShaderNodeAttribute"); a.attribute_name = "grain"
        for l in list(n.outputs["Object"].links): t.links.new(a.outputs["Vector"], l.to_socket)
meshes = {g: join(p, g) for g, p in done.items()}
def unwrap(obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name="bake")
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0015, area_weight=0, scale_to_bounds=False)
    if obs[0].name == "top":  # the small things on the table get more of the picture
        bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    if len(obs) > 1:
        uv = obs[1].data.uv_layers["bake"].data; 
        for l in uv: l.uv = Vector(l.uv) * 2.6
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(margin=.002, rotate=True, scale=True); bpy.ops.object.mode_set(mode="OBJECT")
unwrap([meshes["top"], meshes["near"]]); unwrap([meshes["far"]])

scene.cycles.samples = SAMPLES; scene.cycles.max_bounces = 6; scene.cycles.diffuse_bounces = 5; scene.cycles.sample_clamp_indirect = 4
scene.render.bake.margin = 6; scene.render.bake.use_pass_glossy = False; scene.render.bake.use_pass_transmission = False
lights = [o for o in scene.objects if o.type == "LIGHT"]
for state, (on, tint, power) in STATES.items():
    for l in lights: l.hide_render = l not in on
    sky.inputs[0].default_value = (*tint, 1); sky.inputs[1].default_value = power
    for pic, obs in (("near", [meshes["top"], meshes["near"]]), ("far", [meshes["far"]])):
        im = bpy.data.images.new(f"{state}_{pic}", SIZE, SIZE, float_buffer=True, alpha=True); im.colorspace_settings.name = "Linear Rec.709"
        for m in bpy.data.materials:
            if m.node_tree:
                n = m.node_tree.nodes.get("bake") or m.node_tree.nodes.new("ShaderNodeTexImage"); n.name = "bake"; n.image = im; m.node_tree.nodes.active = n
        bpy.ops.object.select_all(action="DESELECT")
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.bake(type="COMBINED", use_clear=True)
        im.filepath_raw = f"{OUT}/{ROOM}_{state}_{pic}.exr"; im.file_format = "OPEN_EXR"; im.save(); print("BAKED", im.name, flush=True)
bpy.ops.object.select_all(action="DESELECT")
white = bpy.data.materials.new("room")
for o in meshes.values():
    o.select_set(True); o.data.materials.clear(); o.data.materials.append(white); o.data.attributes.remove(o.data.attributes["grain"])
bpy.ops.export_scene.gltf(filepath=f"{OUT}/{ROOM}.glb", use_selection=True, export_normals=False, export_materials="NONE", export_yup=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/{ROOM}.blend")
print("DONE", ROOM, {g: len(o.data.polygons) for g, o in meshes.items()})

"""Print files -> light web model (GLB): assembled, only the surfaces a visitor can see, few triangles.
ZQ_ITEMS=... ZQ_PLANTS=... blender -b --factory-startup -P build.py -- <slug>, then optimise.mjs (docs/3d-models.md)."""
import bpy, bmesh, json, math, os, sys, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__))
ITEMS = os.environ["ZQ_ITEMS"]  # the "ZELQUNE ITEMS" folder with the print files
L = f"{ITEMS}/Zelqune Lamp"
PLANTS = os.environ["ZQ_PLANTS"]  # Poly Haven plants (CC0), 2k glTF
slug = sys.argv[sys.argv.index("--") + 1]; t0 = time.time()
E, V = "ZELQUNE Ember - ", [("02 Gold ring - silk gold", "gold"), ("03 Base - matte black", "charcoal"), ("04 Socket plate - black", "charcoal")]
CFG = {
 "ember-lamp": dict(blend=f"{L}/Ember - Lamp 05/ZELQUNE Ember.blend", objs=[(E+"Base", "charcoal"), (E+"Diffuser", "shade_ivory"), (E+"Shell", "terracotta")]),
 "velora-lamp": dict(blend=f"{L}/Velora - Lamp 01/Velora - 3D model.blend", objs=[("01 Shade - ivory", "shade_ivory")] + V),
 "velora-mini-lamp": dict(blend=f"{L}/Velora Mini - Lamp 01 (budget)/Velora Mini - 3D model.blend", objs=[("01 Shade - ivory", "shade_ivory")] + V),
 "arbora-lamp": dict(spec="arbora", tris=190000), "lamp-no-03": dict(spec="lamp3", tris=100000), "mallow-lamp": dict(spec="mallow"),
 "crescent-planter-set": dict(spec="crescent", tris=170000), "drape-tulip-planter-duo": dict(spec="drape-tulip"),
 "spiral-tide-planter-pair": dict(spec="spiral-tide"), "fairy-tree-planter": dict(spec="fairy-tree", tris=200000),
 "desk-organizer": dict(spec="desk", tris=50000), "ghost-pen-cup": dict(spec="ghost", tris=130000)}
c = CFG[slug]; BUDGET = c.get("tris", 120000)
log = lambda *a: print("@@", slug, f"{time.time()-t0:.0f}s", *a, flush=True)
mats = {}
def mat(k):
    if k not in mats: mats[k] = bpy.data.materials.new(k)
    return mats[k]
parts = []; plants = []
def pleated(me, count, rows=64, per=14):
    """A shade with `count` twisted pleats, rebuilt on a grid that follows them. Reducing the print file's
    triangles would break the pleats up; their radius, twist and shape are measured from it instead."""
    co = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    z, r, th = co[:, 2], np.hypot(co[:, 0], co[:, 1]), np.arctan2(co[:, 1], co[:, 0]) % (2*math.pi); H = float(z.max())
    fine = np.linspace(.0004, H-.0004, 400); n = count*48; x = np.arange(n); phase = []; prof = []; inner = []
    for h in fine:
        w = .0003; s = np.abs(z-h) < w
        while s.sum() < count*40: w += .0001; s = np.abs(z-h) < w
        R = np.full(n, -1.); np.maximum.at(R, (th[s]/(2*math.pi)*n).astype(int) % n, r[s])
        m = R > r[s].min()+.0008; R = np.interp(x, x[m], R[m], period=n); inner.append(float(r[s].min()))
        phase.append(np.angle(np.fft.rfft(R-R.mean())[count])); prof.append(R)
    phase = np.unwrap(phase); k = np.ones(9)/9; smooth = lambda a: np.convolve(np.pad(a, 4, mode="edge"), k, "valid")
    turn = -smooth(phase)/count; t = np.arange(per)/per; P = []
    for h, R in zip(range(len(fine)), prof):  # the average pleat at this height
        a = (turn[h]+(np.arange(count)[:, None]+t[None])*2*math.pi/count) % (2*math.pi); P.append(np.interp(a/(2*math.pi)*n, x, R, period=n).mean(0))
    P = np.apply_along_axis(smooth, 0, np.array(P)); inner = smooth(np.array(inner))
    hs = np.linspace(0, H, rows); at = lambda a: np.interp(hs, fine, a); tw = at(turn); cols = count*per
    a = tw[:, None]+np.arange(cols)[None]*2*math.pi/cols; Ro = np.stack([at(P[:, j]) for j in range(per)], 1)[:, np.arange(cols) % per]; Ri = np.repeat(at(inner)[:, None], cols, 1)
    v = np.concatenate([np.stack([q*np.cos(a), q*np.sin(a), np.repeat(hs[:, None], cols, 1)], -1).reshape(-1, 3) for q in (Ro, Ri)]); o = rows*cols; f = []
    for i in range(rows-1):
        for j in range(cols):
            p, q, e, g_ = i*cols+j, i*cols+(j+1) % cols, (i+1)*cols+(j+1) % cols, (i+1)*cols+j
            f.append((p, q, e, g_))
            if j % 7 == 0: k7 = (j+7) % cols; f.append((o+i*cols+k7, o+i*cols+j, o+(i+1)*cols+j, o+(i+1)*cols+k7))
    for i in (0, rows-1):
        for j in range(cols):
            w = (i*cols+j, o+i*cols+j, o+i*cols+(j+1) % cols, i*cols+(j+1) % cols); f.append(w if i == 0 else w[::-1])
    new = bpy.data.meshes.new("keep"); new.from_pydata(v.tolist(), [], f); new["keep"] = 1
    print("@@ pleats", count, "twist", round(math.degrees(tw[-1]-tw[0]), 1), "deg, depth mm", (np.ptp(P, axis=1)*1000).round(2)[[0, 200, 399]], len(f)); return new
if "blend" in c:
    bpy.ops.wm.open_mainfile(filepath=c["blend"]); src = [(bpy.data.objects[n], col) for n, col in c["objs"]]
    dg = bpy.context.evaluated_depsgraph_get()
    for o, col in src:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        me.materials.clear(); me.materials.append(mat(col)); parts.append((me, col, None))
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
else:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for p in json.load(open(f"{HERE}/specs/{c['spec']}.json"))["parts"]:
        bpy.ops.wm.stl_import(filepath=os.path.join(ITEMS, p["file"]), global_scale=0.001); o = bpy.context.active_object
        bpy.context.view_layer.update(); me = o.data; me.transform(o.matrix_world); bpy.data.objects.remove(o)
        col = {"ivory_glow": "shade_ivory", "buttercream_glow": "shade_cream", "amber": "shade_amber"}.get(p["color"], p["color"])
        if p.get("pleats"): me = pleated(me, p["pleats"])
        if p.get("spiral_mm"):  # a spiral print: the file is solid, the printer makes only its wall
            bm = bmesh.new(); bm.from_mesh(me); top = max(v.co.z for v in bm.verts)
            caps = [f for f in bm.faces if abs(f.normal.z) > .95 and (f.calc_center_median().z > top-.0002 if f.normal.z > 0 else f.calc_center_median().z > .0002)]
            bmesh.ops.delete(bm, geom=caps, context="FACES"); bm.to_mesh(me); bm.free()
            o = bpy.data.objects.new("wall", me); bpy.context.scene.collection.objects.link(o); w = o.modifiers.new("w", "SOLIDIFY"); w.thickness = p["spiral_mm"]*.001; w.offset = -1; w.use_rim = True
            me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
        if p.get("flip"):
            co = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get("co", co)
            me.transform(Matrix.Translation((0, 0, float(co[2::3].max()))) @ Matrix.Rotation(math.pi, 4, "X"))
        me.materials.clear(); me.materials.append(mat(col))
        if p.get("pockets"):  # colour inlay: faces set back from the smooth outer outline
            pk = p["pockets"]; me.materials.append(mat("face")); nf = len(me.polygons)
            C = np.empty(nf*3, np.float32); N = np.empty(nf*3, np.float32)
            me.polygons.foreach_get("center", C); me.polygons.foreach_get("normal", N); C = C.reshape(-1, 3); N = N.reshape(-1, 3)
            H = C[:, 2].max(); r = np.hypot(C[:, 0], C[:, 1]); th = np.degrees(np.arctan2(C[:, 1], C[:, 0])) % 360
            rad = (N[:, 0]*C[:, 0] + N[:, 1]*C[:, 1])/np.maximum(r, 1e-9); zb = (C[:, 2]/H*400).astype(int).clip(0, 399); tb = th.astype(int) % 360
            env = np.zeros((400, 360), np.float32); np.maximum.at(env, (zb[rad > .3], tb[rad > .3]), r[rad > .3])
            a = np.radians(np.arange(360)+.5); B = np.stack([np.ones(360)]+[f(k*a) for k in range(1, 7) for f in (np.cos, np.sin)], 1); fit = np.zeros_like(env)
            for z in range(400):
                ok = env[z] > 0
                if ok.sum() < 24: continue
                keep = ok.copy()
                for _ in range(4):
                    q, *_ = np.linalg.lstsq(B[keep], env[z, keep], rcond=None); f_ = B@q; keep = ok & (env[z] > f_-.0003)
                fit[z] = f_
            # A face belongs to the pocket when its deepest corner does: walls then change colour at the edge, cleanly
            vc = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get("co", vc); vc = vc.reshape(-1, 3)
            vs_ = fit[(vc[:, 2]/H*400).astype(int).clip(0, 399), (np.degrees(np.arctan2(vc[:, 1], vc[:, 0])) % 360).astype(int) % 360]-np.hypot(vc[:, 0], vc[:, 1])
            li = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", li); deep = vs_[li].reshape(nf, 3).max(1); sb = fit[zb, tb]-r; sb = np.where((deep > sb) & (deep < pk["max_mm"]*.001), deep, sb); sec = np.abs(((th-pk["front_deg"])+180) % 360-180) < pk["sector_deg"]
            sel = (sb > pk["min_mm"]*.001) & (sb < pk["max_mm"]*.001) & (C[:, 2] > pk["z_range"][0]*H) & (C[:, 2] < pk["z_range"][1]*H) & sec
            me.polygons.foreach_set("material_index", sel.astype(np.int32))
        me.transform(Matrix.Translation(Vector(p.get("loc", (0, 0, 0)))*.001)); parts.append((me, col, p.get("plant")))
log("loaded", [len(m.polygons) for m, *_ in parts])
sc = bpy.context.scene
def decimate(me, target):
    n = len(me.polygons)
    if n <= target or me.get("keep"): return me
    o = bpy.data.objects.new("tmp", me); sc.collection.objects.link(o)
    d = o.modifiers.new("d", "DECIMATE"); d.ratio = target/n; d.use_collapse_triangulate = True
    m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return m2
# soil and plant, from each pot's rim
leafy = []
for me, col, pl in parts:
    if not pl: continue
    co = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    zt = co[:, 2].max(); cxy = (co[:, :2].max(0)+co[:, :2].min(0))/2; rim = co[co[:, 2] > zt-.0015]
    ri = float(np.percentile(np.hypot(rim[:, 0]-cxy[0], rim[:, 1]-cxy[1]), 3)); base = Vector((float(cxy[0]), float(cxy[1]), float(zt)-pl.get("soil_depth_mm", 9)*.001))
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=64, radius=ri-.0008); bmesh.ops.translate(bm, verts=bm.verts, vec=base)
    s = bpy.data.meshes.new("soil"); bm.to_mesh(s); bm.free(); s.materials.append(mat("soil")); leafy.append(("soil", s))
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{PLANTS}/{pl['model']}/{pl['model']}_2k.gltf"); new = set(bpy.data.objects)-before
    bpy.context.view_layer.update(); o = next(x for x in new if x.name.startswith(pl["variant"])); m = o.data.copy(); m.transform(o.matrix_world)
    for x in new: bpy.data.objects.remove(x)
    co = np.empty(len(m.vertices)*3, np.float32); m.vertices.foreach_get("co", co); co = co.reshape(-1, 3); lo, hi = co.min(0), co.max(0)
    k = pl["width_mm"]*.001/max(hi[0]-lo[0], hi[1]-lo[1])
    m.transform(Matrix.Translation(base-Vector((0, 0, .004))) @ Matrix.Rotation(math.radians(pl.get("rot", 0)), 4, "Z") @ Matrix.Scale(k, 4) @ Matrix.Translation(Vector((-(lo[0]+hi[0])/2, -(lo[1]+hi[1])/2, -lo[2]))))
    log("plant", pl["variant"], len(m.polygons)); leafy.append(("plant", m))
total = sum(len(m.polygons) for m, *_ in parts)
# two passes: rough cut, drop what is never seen, then the final budget on what is left
rough = []
for me, col, _ in parts: rough.append((decimate(me, max(3000, int(BUDGET*3.2*(len(me.polygons)/total)**.7))), col))
log("rough", [len(m.polygons) for m, _ in rough])
vs, fs, off = [], [], 0
for m in [x for x, _ in rough]+[m for k, m in leafy if k == "soil"]:
    n = len(m.vertices); a = np.empty(n*3, np.float32); m.vertices.foreach_get("co", a); vs.append(a.reshape(-1, 3))
    fs += [[off+i for i in p.vertices] for p in m.polygons]; off += n
bvh = BVHTree.FromPolygons(np.concatenate(vs).tolist(), fs)
g = math.pi*(3-math.sqrt(5)); dirs = []
for i in range(72):
    z = 1-(i+.5)/36; q = math.sqrt(1-z*z)
    if z > -.12: dirs.append(Vector((q*math.cos(g*i), q*math.sin(g*i), z)))
import random; random.seed(1); random.shuffle(dirs)
for m, col in rough:
    bm = bmesh.new(); bm.from_mesh(m); dead = []
    for f in bm.faces:
        ce, n = f.calc_center_median(), f.normal; seen = False
        for d in dirs:
            if n.dot(d) > .04 and bvh.ray_cast(ce+n*.00008+d*.00005, d, 2)[0] is None: seen = True; break
        if not seen: dead.append(f)
    # keep a one-face margin so no hole shows at the edge of what is visible
    ds = set(dead); dead = [f for f in dead if all(x in ds for v in f.verts for x in v.link_faces)]
    bmesh.ops.delete(bm, geom=dead, context="FACES"); bm.to_mesh(m); bm.free()
log("visible", [len(m.polygons) for m, _ in rough])
left = sum(len(m.polygons) for m, _ in rough); final = [(decimate(m, int(BUDGET*len(m.polygons)/left)), col) for m, col in rough]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
objs = []
for i, (m, col) in enumerate(final):
    m.shade_smooth(); o = bpy.data.objects.new(f"part{i}_{col}", m); sc.collection.objects.link(o); objs.append(o)
    bpy.context.view_layer.objects.active = o; m.set_sharp_from_angle(angle=math.radians(42))
for i, (k, m) in enumerate(leafy): o = bpy.data.objects.new(f"{k}{i}", m); sc.collection.objects.link(o); objs.append(o)
for im in bpy.data.images:
    if im.size[0] > 512: im.scale(512, 512)
allv = [v.co for o in objs if o.name.startswith("part") for v in o.data.vertices]
lo = Vector([min(v[i] for v in allv) for i in range(3)]); hi = Vector([max(v[i] for v in allv) for i in range(3)])
shift = Matrix.Translation((-(lo.x+hi.x)/2, -(lo.y+hi.y)/2, -lo.z))
for o in objs: o.data.transform(shift)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=f"{HERE}/raw/{slug}.glb", export_format="GLB", export_image_format="WEBP", export_image_quality=80, export_apply=True, export_animations=False, export_cameras=False, export_lights=False)
log("DONE", "mm", [round((hi[i]-lo[i])*1000) for i in range(3)], "tris", [(o.name, len(o.data.polygons)) for o in objs], f"{os.path.getsize(f'{HERE}/raw/{slug}.glb')/1e6:.1f}MB")

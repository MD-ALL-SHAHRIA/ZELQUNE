"""Makes the plants and the soil of a planter, placed in its pots; plants.mjs puts them in the model.
blender -b --factory-startup -P plants.py -- <pots.json from plants.mjs> <Poly Haven plants folder> <out.glb>"""
import bpy, json, math, sys
import numpy as np
from mathutils import Matrix, Vector

POTS, FILES, OUT = sys.argv[sys.argv.index("--") + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; made = []
def scan(model):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{FILES}/{model}/{model}_2k.gltf"); bpy.context.view_layer.update(); out = {}
    for o in set(bpy.data.objects) - before:
        if o.type == "MESH": me = o.data.copy(); me.transform(o.matrix_world); out[o.name.split(".")[0]] = me
    for o in set(bpy.data.objects) - before: bpy.data.objects.remove(o)
    return out
def points(me): a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", a); return a.reshape(-1, 3)
def put(me, name, m):
    me.transform(m); me.materials[0].name = name; o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); made.append(o); return o
earth = scan("potted_plant_02")["potted_plant_02_dirt"]
for pot in json.load(open(POTS)):
    base = Vector(pot["at"]); r = pot["radius"]; turn = Matrix.Rotation(math.radians(pot.get("turn", 0)), 4, "Z"); at = Matrix.Translation(base)
    # the soil: real clods, filling the pot
    s = earth.copy(); k = r / .2; c = points(s); top = float(np.percentile(c[:, 2], 70))
    s = put(s, "soil", at @ turn @ Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -top))); d = s.modifiers.new("d", "DECIMATE"); d.ratio = .16
    found = scan(pot["model"])
    for name in pot["parts"]:
        me = found[name]; stem = points(found[pot["parts"][0]]); lo, hi = stem.min(0), stem.max(0)
        if pot["model"] == "potted_plant_02": origin = Vector((0, 0, top))
        else: foot = stem[stem[:, 2] < lo[2] + .03 * (hi[2] - lo[2])]; origin = Vector((*foot[:, :2].mean(0), lo[2] + .01 * (hi[2] - lo[2])))
        whole = np.concatenate([points(found[n]) for n in pot["parts"]]); wide = max(whole[:, 0].max() - whole[:, 0].min(), whole[:, 1].max() - whole[:, 1].min())
        put(me.copy(), "bark" if "bark" in name else "leaf", at @ turn @ Matrix.Scale(pot["width"] / float(wide), 4) @ Matrix.Translation(-origin))
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_apply=True, export_yup=True, export_tangents=False)
print("PLANTED", [(o.name, len(o.data.polygons)) for o in made])

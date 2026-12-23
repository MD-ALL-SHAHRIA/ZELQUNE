"""Turns the baked light of a room into web pictures: removes the noise, rolls off the highlights.
blender -b --factory-startup -P rooms_develop.py -- <folder with .exr> <out folder>"""
import bpy, glob, os, sys
import numpy as np

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
os.makedirs(out, exist_ok=True)
# dark pictures are stored brighter (8 bits have few dark steps); room.ts takes it back
EXPOSE = {"_night_": 14, "_lamp_": 6}
s = bpy.context.scene
t = bpy.data.node_groups.new("clean", "CompositorNodeTree"); s.compositing_node_group = t
t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
i = t.nodes.new("CompositorNodeImage"); d = t.nodes.new("CompositorNodeDenoise"); o = t.nodes.new("NodeGroupOutput")
t.links.new(i.outputs[0], d.inputs[0]); t.links.new(d.outputs[0], o.inputs[0])
s.render.engine = "BLENDER_WORKBENCH"; s.view_settings.view_transform = "Raw"
c = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(c); s.camera = c
for f in sorted(glob.glob(src + "/*.exr")):
    if f.endswith("_clean.exr"): continue
    im = bpy.data.images.load(f); i.image = im; w, h = im.size
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.render.image_settings.file_format = "OPEN_EXR"; s.render.filepath = f.replace(".exr", "_clean.exr"); bpy.ops.render.render(write_still=True)
    clean = bpy.data.images.load(s.render.filepath); a = np.empty(w * h * 4, np.float32); clean.pixels.foreach_get(a); a = a.reshape(-1, 4)
    v = np.maximum(a[:, :3], 0) * next((k for n, k in EXPOSE.items() if n in f), 1); print(os.path.basename(f), "bright", [round(float(np.percentile(v, q)), 3) for q in (50, 90, 99)])
    peak = v.max(1, keepdims=True); knee = .62
    new = np.where(peak > knee, knee + (1 - knee) * (1 - np.exp(-(peak - knee) / (1 - knee))), peak); v = v * new / np.maximum(peak, 1e-6)
    v = np.where(v <= .0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - .055)
    pic = bpy.data.images.new("pic", w, h, alpha=False); a[:, :3] = np.clip(v, 0, 1); a[:, 3] = 1; pic.pixels.foreach_set(a.ravel())
    pic.filepath_raw = out + "/" + os.path.basename(f).replace(".exr", ".webp"); pic.file_format = "WEBP"; pic.save(quality=82)
    os.remove(s.render.filepath)

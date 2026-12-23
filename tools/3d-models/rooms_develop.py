"""Turns the stored light of a room into web pictures and removes the noise.
blender -b --factory-startup -P rooms_develop.py -- <folder with .exr> <out folder> <room>"""
import bpy, glob, os, shutil, sys
import numpy as np

src, out, room = sys.argv[sys.argv.index("--") + 1:][:3]
os.makedirs(out, exist_ok=True)
# exposure in stops, and the brightest value a picture can hold; room.ts (HELD) takes that back
STATES = {"day": (.3, 4), "night": (3.4, 2), "lamp": (1.2, 4)}
s = bpy.context.scene
t = bpy.data.node_groups.new("clean", "CompositorNodeTree"); s.compositing_node_group = t
t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
i, g = t.nodes.new("CompositorNodeImage"), t.nodes.new("CompositorNodeImage"); d = t.nodes.new("CompositorNodeDenoise"); o = t.nodes.new("NodeGroupOutput")
t.links.new(i.outputs[0], d.inputs[0]); t.links.new(d.outputs[0], o.inputs[0])
s.render.engine = "BLENDER_WORKBENCH"; s.view_settings.view_transform = "Raw"; s.render.image_settings.file_format = "OPEN_EXR"
c = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(c); s.camera = c
def write(rgb, w, h, name, q):
    v = np.clip(rgb, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - .055)
    a = np.ones((w * h, 4), np.float32); a[:, :3] = v; pic = bpy.data.images.new("pic", w, h, alpha=False); pic.pixels.foreach_set(a.ravel())
    pic.filepath_raw = f"{out}/{name}.webp"; pic.file_format = "WEBP"; pic.save(quality=q)
def read(im): a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return np.maximum(a.reshape(-1, 4)[:, :3], 0)
for state, (stops, held) in STATES.items():
    for part in ("top", "near", "far"):
        f = f"{src}/{room}_{state}_{part}.exr"
        if not os.path.exists(f): continue
        im = bpy.data.images.load(f); i.image = im; w, h = im.size; guide = f"{src}/{room}_color_{part}.exr"
        for l in list(d.inputs["Albedo"].links): t.links.remove(l)
        if os.path.exists(guide): g.image = bpy.data.images.load(guide); t.links.new(g.outputs[0], d.inputs["Albedo"])
        s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; s.render.filepath = f"{src}/clean.exr"; bpy.ops.render.render(write_still=True)
        clean = bpy.data.images.load(s.render.filepath, check_existing=False); v = read(clean) * 2 ** stops; bpy.data.images.remove(clean)
        print(room, state, part, "light", [round(float(np.percentile(v, q)), 3) for q in (50, 90, 99)]); write(v / held, w, h, f"{room}_{state}_{part}", 84)
for f in (f"{room}_surface.webp", f"{room}_relief.webp"): shutil.copy(f"{src}/{f}", out)
# the light on the piece, balanced like a camera does, so its colours stay true
im = bpy.data.images.load(f"{src}/{room}_around.hdr"); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(-1, 4)
m = a[:, :3].mean(0); a[:, :3] *= np.array([1.05, 1, .92]) * m[1] / m; g = a[:, :3] @ np.array([.2126, .7152, .0722], np.float32); a[:, :3] = g[:, None] * np.array([1.05, 1, .93]) * .65 + a[:, :3] * .35; print(room, "around", m); im.pixels.foreach_set(a.ravel()); im.filepath_raw = f"{out}/{room}_around.hdr"; im.file_format = "HDR"; im.save()
f = f"{src}/{room}_garden.exr"
if os.path.exists(f): im = bpy.data.images.load(f); write(read(im) * 1.6 / 4, *im.size, "garden", 80)

"""Second half of rooms.py (which runs it): stores the light of the finished room in pictures.
top   the table: only the light falling on it. room.ts lays the photographed wood or stone under it
      and the live reflections over it, so it stays sharp up close.
near  what stands on the table; far: walls, floor, bed. Complete, shine included, as seen from where
      the visitor starts."""
def select(*obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
for g, o in meshes.items():
    for i, m in enumerate(o.data.materials):  # scans can bring empty material slots
        if not m: print("EMPTY", g, i, sum(q.material_index == i for q in o.data.polygons)); o.data.materials[i] = plain("empty", "#8a8078")
    o.data.uv_layers["src"].active_render = True; o.data.uv_layers.new(name="bake"); o.data.uv_layers.active = o.data.uv_layers["bake"]; select(o)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0012, area_weight=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode="OBJECT")
    o.data.uv_layers["src"].active_render = True
camera(.3, 1.43, 1.05)
bk = scene.render.bake; bk.margin = 5; bk.view_from = "ACTIVE_CAMERA"; bk.use_clear = True
def store(o, name, size, kind, **k):
    im = bpy.data.images.new(name, size, size, float_buffer=True, alpha=True); im.colorspace_settings.name = "Linear Rec.709"
    for m in o.data.materials:
        n = m.node_tree.nodes.get("bake") or m.node_tree.nodes.new("ShaderNodeTexImage"); n.name = "bake"; n.image = im; m.node_tree.nodes.active = n
    select(o); bk.use_pass_direct = bk.use_pass_indirect = k.get("light", True); bk.use_pass_color = k.get("color", True)
    bpy.ops.object.bake(type=kind); im.filepath_raw = f"{OUT}/{ROOM}_{name}.exr"; im.file_format = "OPEN_EXR"; im.save(); bpy.data.images.remove(im); print("BAKED", name, flush=True)
parts = {"near": SIZE, "far": SIZE}
light("day"); scene.cycles.samples = 8
for g, size in parts.items(): store(meshes[g], f"color_{g}", size, "DIFFUSE", light=False)  # helps the noise filter keep the detail
scene.cycles.samples = SAMPLES
for state in STATES:
    light(state); store(meshes["top"], f"{state}_top", SIZE // 2, "DIFFUSE", color=False)
    for g, size in parts.items(): store(meshes[g], f"{state}_{g}", size, "COMBINED")

# the light that reaches the piece itself, from all around
c = camera(0, 1, 1); c.location = (0, 0, .13); c.rotation_euler = (math.pi / 2, 0, -math.pi / 2); c.data.type = "PANO"; c.data.panorama_type = "EQUIRECTANGULAR"; c.data.clip_start = .001
def around(name, w, form): scene.render.resolution_x, scene.render.resolution_y = w, w // 2; scene.render.image_settings.file_format = form; scene.render.filepath = f"{OUT}/{ROOM}_{name}"; scene.cycles.samples = 256; scene.cycles.use_denoising = True; bpy.ops.render.render(write_still=True)
light("day"); around("around", 128, "HDR")
if ROOM == "window":  # the garden outside, for all rooms
    for o in list(scene.objects):
        if o.type in ("MESH", "LIGHT"): o.hide_render = True
    around("garden", 1024, "OPEN_EXR")

# the surface of the table: colour, and in one picture its relief (red, green) and roughness (blue)
m = meshes["top"].data.materials[0]; tex = next(n.image for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.name != "bake" and n.image.packed_file); src = next(n.image.filepath for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.name != "bake" and n.image.filepath.endswith("rough.jpg"))
def pixels(im, n=1024): im = im.copy(); im.scale(n, n); a = np.empty(n * n * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(-1, 4)
def webp(a, name, q): im = bpy.data.images.new(name, 1024, 1024); im.pixels.foreach_set(a.astype(np.float32).ravel()); im.filepath_raw = f"{OUT}/{ROOM}_{name}.webp"; im.file_format = "WEBP"; im.save(quality=q)
webp(pixels(tex), "surface", 84); lo, hi, r0, r1 = m["rough"]; r = pixels(picture(src, True))[:, 0]; n = pixels(picture(src.replace("rough.jpg", "nor.jpg"), True)); n[:, 2] = np.clip(r0 + (r - lo) / (hi - lo) * (r1 - r0), 0, 1); webp(n, "relief", 80)

bare = bpy.data.materials.new("room")
for g, o in meshes.items():
    uv = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers["src"].data.foreach_get("uv", uv); o.data.uv_layers.remove(o.data.uv_layers["src"])
    if g == "top": o.data.uv_layers.new(name="tile").data.foreach_set("uv", uv)  # second set: where the wood or stone goes
    o.data.materials.clear(); o.data.materials.append(bare)
select(*meshes.values())
bpy.ops.export_scene.gltf(filepath=f"{OUT}/{ROOM}.glb", use_selection=True, export_normals=False, export_materials="NONE", export_yup=True)
print("DONE", ROOM, {g: len(o.data.polygons) for g, o in meshes.items()}, "sun", [round(x, 3) for x in STATES["day"][0][0].matrix_world.to_quaternion() @ Vector((0, 0, 1))])

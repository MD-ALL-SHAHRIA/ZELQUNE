# 3D models on product pages

"View in 3D" opens `frontend/public/models/<slug>.glb` in `frontend/src/features/view3d`. The
button shows for every slug listed in `models.ts` (a test keeps the list and the files in step).

- **Source:** the real print files, assembled as in the photos. Plants are Poly Haven models (CC0).
- **What is published:** a light copy for viewing. Hidden inner surfaces are removed and up to
  4 million triangles become 40,000 to 270,000, so the file is not ready to print. Like every
  picture on a website it can still be downloaded, and a skilled person could rebuild a rough
  copy from it.
- **Size:** 0.3 to 1.9 MB, downloaded only when a visitor opens the view (limit 2 MB, tested).

## Add a piece

1. Describe its parts in `tools/3d-models/specs/<name>.json` (print file, colour, position in mm)
   and add the slug to `CFG` in `build.py`.
2. `ZQ_ITEMS="<ZELQUNE ITEMS folder>" ZQ_PLANTS="<plants folder>" blender -b --factory-startup -P build.py -- <slug>`
3. In `tools/3d-models`: `npm i --no-save @gltf-transform/core @gltf-transform/extensions
@gltf-transform/functions meshoptimizer sharp`, then
   `node optimise.mjs ../../frontend/public/models raw/<slug>.glb`.
4. Add the slug to `models.ts` (lamps also need the bulb height, as a share of the lamp's height).

The Ghost Pen Cup's print file is a 3MF: export its cup as `ghost_cup.stl` first.

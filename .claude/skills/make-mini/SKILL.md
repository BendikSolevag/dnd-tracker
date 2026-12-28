---
name: make-mini
description: Sculpt a 3D-printable miniature (STL) of a D&D character or NPC from a description or reference picture, preview it, and put it on their wiki page. Use whenever someone wants a new mini, figure or .stl for a character, or wants an existing one changed.
---

# Make a mini

Minis are sculpted in Python as a **signed-distance field**: shapes are blended into one volume, which is then meshed. `examples/bryn.py` is a complete armoured fighter; copy the parts you need (head, hand, plates, mail, shield, sword) instead of starting from nothing.

Do not assemble a figure from three.js primitives. That was the first attempt: it looked like a mannequin, and overlapping shells are not a clean solid to print.

## Files

- `sdf.py` – shapes, blending, `plate`, `wrap`, `scales`, `curve`, and `finish()` for meshing and checks.
- `examples/bryn.py` – the reference figure.
- `preview.mjs` – renders with the same material and lights as the wiki viewer.

## Setup (once per session, in the scratchpad, never in the repo)

```bash
python -m venv venv && venv/Scripts/python -m pip install numpy scikit-image manifold3d
npm init -y && npm i playwright-core
cp <skill>/sdf.py <skill>/preview.mjs . && cp <skill>/examples/bryn.py mychar.py
```

`preview.mjs` must sit next to that `node_modules`. It uses three.js from the repo and the installed Chrome.

## Workflow

1. **Study the reference first.** View the picture and list what makes the character recognisable: pose, silhouette, two or three signature items, expression. Read the wiki page too (`lore/<campaign>/...`). Match those before any small detail.
2. **Place a skeleton**: hips, knees, ankles, shoulders, elbows, hands as points. Everything hangs off these.
3. **Draft, look, fix.** Render the body and head in parallel, and look at every picture. Expect three or so rounds.
   ```bash
   (venv/Scripts/python mychar.py .005 body.stl && node preview.mjs <repo> body.stl body.png) &
   (venv/Scripts/python mychar.py .0016 head.stl .0002 head && node preview.mjs <repo> head.stl head.png head) & wait
   ```
4. **Final** at `.0027`: about 100 s and several GB of memory, so run it once, in the background, on its own. Then preview with `close` and `body`.
5. **Upload** (below).

Arguments are voxel size in metres, output file, simplify tolerance, region (`all` or `head`). Change `REGION` in your copy of `sdf.py` if the figure is bigger than its box; anything outside is silently cut off.

## Conventions

- Metres, **Z up, facing -Y**, feet at z = 0. The figure's right is -X, so it is on the left of the picture.
- **The highest point must be the top of the head or hair.** The app scales the whole file to the page's `height_cm` at 1:60, so a raised sword or staff would shrink the body. Bryn's sword rests on his shoulder and stays below his hair. If something must rise above the head, tell the user and work out the height to enter: `character height × model height / head height`.
- Final size is therefore about 1:60. **1 mm in print is 6 cm in the model.** Exaggerate: thin parts at least 2.5 cm (0.4 mm), and heads about 12 % oversized.
- Keep the file under **15 MB** so the wiki loads it without a click (`MAXTRI` handles this), and never over 50 MB.

## What gives a mini personality

- **Stance.** Straight figures look like shop dummies. Build upright, then pass `finish()` a warp that pushes the hips over one leg and twists and tips the chest the other way. Turn the head as well.
- **Asymmetry**: different arms, feet turned out differently, one larger shoulder, something hanging from the belt.
- **Face**: brow ridge, carved eye sockets, lids over eyeballs, lowered inner brows, turned head.
- **Layers**: cloth, mail, straps, plate, each a centimetre proud of the last.

## Lessons learned

| Problem | Fix |
|---|---|
| Bulging jowls or thick neck | Blend radius too large where head meets neck; keep `k` under .01 there |
| Brows and moustache look like sausages | Radius .002-.004 with a larger `k` |
| Hair looks like fingers | Use `curve()`, never a few straight capsules; 200+ thin locks with random sweep, lift and length |
| Fringe looks like a helmet | Uneven lengths in clumps, all swept one way |
| Plate edges look like twisted rope | Hard edges alias; use the rolled rim in `plate()` |
| Emblem has jagged outlines | Bevel it: height = `clip(-distance * 1.5, 0, max)`, never a vertical step |
| Overlapping armour plates look like one lump | Each lower plate slightly *smaller*, so the rim of the one above shows |
| Spikes at the elbows | No tapering capsules there; use a small `plate()` |
| Paper-thin scraps under the feet | Let soles go slightly *below* z = 0; `finish()` cuts them flat |
| Mesh not watertight | Simplify with `manifold3d` (in `finish()`), not `fast_simplification` |
| `LOOSE PIECE DROPPED` | Something floats; make it overlap the body. In `head` renders a clipped shoulder is normal |

## Putting it on the wiki

Easiest: hand the user the file and let them use **Upload model / Replace** on the page.

To do it for them, note this is **production data**: only when the user asked for it, and check first that you are not replacing a model they uploaded themselves.

1. Find the page id, campaign id and current `wiki_page_models` row (Supabase MCP `execute_sql`).
2. Upload to a **new** path, `campaigns/<campaign>/wiki/<page>/<new uuid>.stl`. Run from the file's folder with a relative name, because the CLI reads `C:` as a URL scheme. In Git Bash set `MSYS_NO_PATHCONV=1`.
   ```bash
   <repo>/node_modules/.bin/supabase --workdir <repo> --experimental storage cp --remote --yes \
     --content-type model/stl mychar.stl "ss:///wiki-models/campaigns/<campaign>/wiki/<page>/<uuid>.stl"
   ```
   `--yes` stands for the user's consent.
3. Copy it back and compare with `cmp`.
4. Insert or update the `wiki_page_models` row (`storage_path`, `file_name`, `size_bytes`), then remove the old file.
5. Do not invent a height. If the page has no `height_cm`, say that Download STL stays off until it is set.

## Tell the user

- Whether it was test-sliced or printed. A watertight mesh is not proof that it prints well.
- Raised arms, blades and shields need supports; resin suits this detail far better than filament.
- There is no base: add one in the slicer, or print with a brim.
- Take a reference's pose and gear as inspiration, and design emblems yourself.

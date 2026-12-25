# Avatar builder

The original 3D mascots are modelled entirely in code and written as VRM 1.0 files. Building needs Python 3.9 or later with `numpy` and `Pillow`.

- `vrmkit.py`: mesh tools and the VRM writer.
- `body.py`: the shared skeleton, face, expressions, garments and export.
- `momo.py`, `bori.py`, `ryu.py`, `nari.py`: one character each, with its palette, hair, outfit and accents.

To rebuild a character, here `momo`:

```bash
pnpm build:main
python3 scripts/avatars/momo.py assets/mascots/momo/momo.vrm
pnpm exec electron scripts/avatars/bake.cjs momo
pnpm exec biome check --fix assets/mascots/momo
```

`bake.cjs` renders the 2D fallback frames with the real 3D renderer and updates `sha256` and `camera.bounds` in the manifest. Run it after every model change, because the app rejects a VRM whose digest does not match. `preview.webp` is a trimmed copy of the idle frame. A change to `body.py` can affect every character.

## Layered drawings

Characters with `"kind": "puppet"` are drawings cut into layers instead of 3D models. `src/main/mascot-puppet-renderer.ts` moves the layers with the values under `puppet` in the manifest, which are pixels of the drawing. After changing a layer or a value, run `pnpm build:main` and then `bake.cjs` with the character id.

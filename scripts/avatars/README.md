# Avatar builder

`momo.py` models Momo, the original 3D mascot, entirely in code and writes a VRM 1.0 file. The palette, proportions, hair, outfit and expressions are plain values in that file. It needs Python 3.9 or later with `numpy` and `Pillow`.

```bash
pnpm build:main
python3 scripts/avatars/momo.py assets/mascots/momo/momo.vrm
pnpm exec electron scripts/avatars/bake.cjs momo
pnpm exec biome check --fix assets/mascots/momo
```

`bake.cjs` renders the 2D fallback frames with the real 3D renderer and updates `sha256` and `camera.bounds` in the manifest. Run it after every model change, because the app rejects a VRM whose digest does not match. `preview.webp` is a trimmed copy of the idle frame.

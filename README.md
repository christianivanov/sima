<p align="center"><img src="docs/banner.png" alt="Sima" width="100%"></p>

<h3 align="center">A bottomless baroque action RPG that fits in a browser tab.</h3>

<p align="center">
  One 340 KB Rust core with <b>zero dependencies</b>. A WebGL2 renderer with <b>radiance cascades</b>.<br>
  No engine, no image files, no 3D models, no audio files. Everything you see and hear is computed.
</p>

<p align="center"><a href="https://christianivanov.github.io/sima/"><b>▶ Play it now</b></a> &nbsp;·&nbsp; desktop and mobile &nbsp;·&nbsp; English and Spanish</p>

<p align="center"><img src="docs/tenebrae.gif" alt="Blowing out the candles: the dead stand up and fight for you" width="100%"></p>

## You can blow out the light

Every kill lights a candle. Blow them out and the room goes black: everything you killed stands up as a shadow, and the horde goes after them instead of you. Candles burn down one by one, and the last one goes off like thunder.

It comes from *Tenebrae*, the Holy Week service where candles are put out one at a time until the church is dark. It is also the reason the whole renderer is built around light.

| | |
|---|---|
| ![Flooded crypts](docs/crypts.jpg) | ![The ossuary](docs/ossuary.jpg) |
| ![The forge](docs/forge.jpg) | ![The void](docs/void.jpg) |
| ![At half life, a boss puts the room out](docs/eclipse.jpg) | ![The infinite passive tree](docs/altarpiece.jpg) |

## Under the hood

### Global illumination: radiance cascades in flatland

![Emitters, cascade 1, final light map, frame](docs/lighting.png)

*Left to right: emitters and walls, a cascade mid-merge, the final light map, the frame. Press <kbd>F2</kbd> in game to cycle through the buffers live.*

The dungeon is lit with radiance cascades: many short rays near each light probe, few long ones far away, merged from the outside in. A top-down game is close to its ideal case, because light can be solved in the plane of the floor.

| Cascade | Probe spacing | Rays per probe | Interval (texels) | Steps |
|:-:|:-:|:-:|:-:|:-:|
| 0 | 2 | 4 | 0 – 2 | 3 |
| 1 | 4 | 16 | 2 – 10 | 7 |
| 2 | 8 | 64 | 10 – 42 | 12 |
| 3 | 16 | 256 | 42 – 170 | 16 |

- **Fixed cost.** Each cascade is a single 256×256 pass. Ten fireballs or two hundred, the bill is the same.
- **Bounce light for free.** Walls re-emit what the previous frame's light map gave them, tinted by the biome. That feedback gives multiple bounces at no extra passes.
- **No shimmer.** The light map only moves in whole steps of the coarsest probe grid, so probes stay glued to the world while the camera glides.
- **The hero's torch stays analytic**, with soft raymarched wall shadows and the horde's animated meshes flattened onto the floor from torch height.

### Pixel art, rendered

Characters are procedural meshes, but nothing on screen is allowed to look like one.

1. The near-orthographic camera snaps to a fat-pixel grid. The sub-pixel remainder is given back by sliding the canvas, so scrolling is smooth and pixels never crawl.
2. Floor and wall tiles are baked in a shader at the *exact* texel density of the current screen. One texel, one pixel, on any display.
3. Light is quantised into seven steps, with Bayer dithering anchored to the **world** rather than the screen.
4. Outlines and lit edges come from a normal + ID buffer. Animation runs on eight poses and sixteen headings.
5. The frame is matched to a fixed 84-colour palette through an OKLab lookup table.

### Water

Flooded floors use a true planar reflection. The scene is drawn a second time with a mirrored view matrix, then sampled with ripples that only move in whole pixels.

### Sound without a single sample

- **Effects** are modelled at start-up from resonant modes, grains, formants and filtered noise. Each has several takes, and none plays twice in a row.
- **Voices have priorities.** When there are too many, what matters steals the slot. Dangerous attacks cut through with a rising, reversed scrape.
- **Music** is endless variations on *La Folía*, a 17th-century ground bass, played by Karplus-Strong guitar and harpsichord, viola, organ and choir. It stays in the background and steps forward with the fight.

### Simulation

- **Rust simulates, JavaScript draws.** The core writes instances, lights and effects into flat buffers in linear memory, and JS uploads them as they are. Nothing is serialised per frame.
- **The passive tree is not stored anywhere.** Every node is a hash of its coordinates, and each one hangs from a neighbour closer to the centre. It never ends and is always connected.
- **One flow field for the whole horde.** A single BFS from the player, instead of a path per enemy.
- **Bones live in the vertex shader.** Every vertex carries its bone and pivot, so a crowd costs one instanced draw per species.

### A frame budget that knows what to drop

When frames run long, the renderer gives things up in order: reflections, then light refresh rate, then projected shadows, and only then resolution.

## For people who read tooltips

![Item card with roll ranges](docs/item.jpg)

- **11 skills and 18 supports.** Chain, fork, return, echo, detonate, multiply. Each support shows its real multiplier on your DPS, including when it costs you some.
- **31 affixes and 13 uniques.** Every roll shows its possible range, and every piece tells you what share of your damage it carries.
- **Doors, not difficulty.** After each floor you pick one of three. The worse the modifiers, the better the loot.
- **Bosses that change the room.** At half life they put out every light and send waves with a single safe lane. Your own spells become the light source.
- **Crafting with a point of no return.** Embers to improve, tears to corrupt.

## Run it

```sh
rustup target add wasm32-unknown-unknown
./build.sh
python3 -m http.server -d web 8000
```

Then open http://localhost:8000. `web/` is fully static, and the included workflow deploys it to GitHub Pages on every push to `main`.

```sh
cargo test                  # floor connectivity, tree connectivity, save round-trip
node tools/lang.mjs         # both languages have every string
node tools/bot.mjs all 25   # a bot plays all three classes and reports deaths and timings
```

| Path | What lives there |
|---|---|
| `src/game.rs` | simulation, AI, combat, saves, render buffers |
| `src/map.rs` | floor generation, flow field, line of sight |
| `src/data.rs` | skills, supports, affixes, items, passive tree |
| `web/gl.js` | radiance cascades, shadows, reflections, pixel pipeline |
| `web/models.js` · `web/art.js` | procedural creatures, props and illustrations |
| `web/audio.js` | synthesis, mixer and generative music |
| `web/lang.js` | every word in the game, in English and Spanish |

**Controls:** WASD and mouse, <kbd>Q</kbd> <kbd>E</kbd> skills, <kbd>Space</kbd> dodge, <kbd>F</kbd> flask, <kbd>R</kbd> blow out the candles. On mobile, a floating stick and auto-attack.

## License

[MIT](LICENSE)

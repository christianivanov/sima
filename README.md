<p align="center"><img src="docs/banner.png" alt="Sima" width="100%"></p>

<h3 align="center">A bottomless baroque action RPG that fits in a browser tab.</h3>

<p align="center">
  A 350 KB Rust core with <b>zero dependencies</b>. A hand-written WebGL2 renderer with <b>radiance cascades</b>.<br>
  No engine, no image files, no 3D models, no audio files. Everything you see and hear is computed.
</p>

<p align="center"><a href="https://christianivanov.github.io/sima/"><b>▶ Play it now</b></a> &nbsp;·&nbsp; free, desktop and mobile &nbsp;·&nbsp; English and Spanish</p>

<p align="center"><img src="docs/tenebrae.gif" alt="Blowing out the candles: gold turns to blue and the dead stand up to fight for you" width="100%"></p>

## You can blow out the light

Every kill lights a candle, and every candle adds a ray to the golden halo behind your head. Blow them out and the room goes black. What you killed stands up as shadows, and the horde turns on them instead of you. The candles burn down one by one, and the last one goes off like thunder.

It comes from *Tenebrae*, the Holy Week service where candles are put out one at a time until the church is dark. It is also why the whole renderer is built around light.

| | |
|:-:|:-:|
| ![Sunken Crypts](docs/crypts.jpg)<br>**Sunken Crypts** · ochre, porphyry and still water | ![Frozen Ossuary](docs/ossuary.jpg)<br>**Frozen Ossuary** · trompe-l'œil marble cubes |
| ![The Forge](docs/forge.jpg)<br>**The Forge** · riveted iron and embers | ![Rotten Garden](docs/garden.jpg)<br>**Rotten Garden** · roots that ate the chapel |
| ![The Void](docs/void.jpg)<br>**The Void** · gold inlay on black stone | ![A boss wave with one safe lane](docs/eclipse.jpg)<br>**Bosses** · waves with a single safe lane |

## How a frame is made

```mermaid
flowchart LR
  A["Rust core<br/>60 Hz simulation"] -->|flat buffers| B["Emitters<br/>and walls"]
  B --> C["Radiance<br/>cascades"] --> D["Light map"]
  A --> E["Torch<br/>shadows"] --> F
  D --> F["Scene at<br/>pixel-art size"]
  A --> G["Mirrored<br/>scene"] --> F
  F --> H["Outlines, waves,<br/>tone curve"] --> I["84-colour<br/>palette"] --> J(("Screen"))
```

### Light: radiance cascades in flatland

![Emitters, cascade 1, final light map, frame](docs/lighting.png)

*Left to right: emitters and walls, a cascade mid-merge, the final light map, the frame. Press <kbd>F2</kbd> in game to cycle through the buffers live.*

Many short rays near each light probe, few long ones far away, merged from the outside in. A top-down game is close to the ideal case, because light can be solved in the plane of the floor.

| Cascade | Probe spacing | Rays per probe | Interval (texels) | Steps |
|:-:|:-:|:-:|:-:|:-:|
| 0 | 2 | 4 | 0 – 2 | 3 |
| 1 | 4 | 16 | 2 – 10 | 7 |
| 2 | 8 | 64 | 10 – 42 | 12 |
| 3 | 16 | 256 | 42 – 170 | 16 |

- **Fixed cost.** Each cascade is a single 256×256 pass. Ten fireballs or two hundred, the bill is the same.
- **Bounce light for free.** Walls re-emit what the previous frame's light map gave them, tinted by the zone. That feedback gives multiple bounces with no extra passes.
- **No shimmer.** The light map only moves in whole steps of the coarsest probe grid, so probes stay glued to the world while the camera glides.
- **The hero's torch stays analytic**, with raymarched wall shadows and the horde's animated meshes flattened onto the floor from torch height.

### Pixel art, rendered

Characters are procedural meshes, but nothing on screen is allowed to look like one.

1. **Fat-pixel camera.** The view snaps to the pixel grid, and the sub-pixel remainder is given back by sliding the canvas. Scrolling is smooth and pixels never crawl.
2. **One texel, one pixel.** Floor and wall tiles are baked in a shader at the exact density of the current screen.
3. **Light in steps.** Seven levels, with Bayer dithering anchored to the *world* rather than the screen.
4. **Few poses.** Eight per cycle and sixteen headings, the way someone would draw them by hand.
5. **Ink.** Outlines and lit edges come from a normal and ID buffer.
6. **One palette.** Every pixel is matched to 84 fixed colours through an OKLab lookup table.

### Baroque, by formula

- **Metal is reflected, not shaded.** Gold and steel read a painted horizon: a dark band, then a hard hit of light. Cloth gets cool shadows, warm highlights and a brocade pattern.
- **Marble inlay follows the walls.** The floor shader measures the distance to the nearest wall and lays a mitred border around every room, worn away where noise says so.
- **Every zone owns its shadows.** Only the dark tones are tinted per zone, so highlights stay warm and a single screenshot tells you where you are.
- **Bright does not mean white.** Highlights are compressed by their strongest channel before the tone curve. Fire stays orange and only its core burns out.
- **Rooms have a focal point.** Light falls through an oculus onto each marble medallion, and onto every unopened chest.
- **Flooded floors** reflect a second, mirrored drawing of the scene, with ripples that only move in whole pixels.

## Why hits feel like hits

- **Every element bends the screen differently.** Each blast sends a wave that displaces the finished frame. Physical ripples like water, fire has a ragged front, frost expands as a hexagon and lightning is a jagged ring that changes 24 times a second.
- **A real melee chain.** Two crossing slashes, then a wider and heavier third. Each arc is drawn in the direction the arm actually moves.
- **Stagger.** Heavy damage fills a bar under elites and bosses. Break it and they drop their guard, stop attacking and take 30% more.
- **Perfect dodge.** Roll through a blow at the last moment to light candles, win back mana and roll again sooner.
- **Nothing you press is lost.** Inputs are remembered for 200 ms, and a dodge cancels the recovery of any attack.
- **Aim with a magnet.** The cursor sticks gently to whatever is under it. Stop aiming and the hero turns to the nearest threat by themselves, and walks backwards when retreating.
- **The camera takes the hit.** It is pushed along the direction of the blow instead of shaking at random, and corpses fly further the more you overkill.
- **Kill streaks** make you faster for as long as you keep them alive.

## Sound without a single sample

- **44 effects**, modelled at start-up from resonant modes, grains, formants and filtered noise. Most have several takes.
- **Mastered in code.** Each effect goes through crossovers that limit its share of sub-bass and hiss, then loudness matching and a soft knee. That is what keeps forty enemies from turning into mud.
- **Voices have priorities.** When there are too many, what matters steals the slot. Dangerous attacks cut through with a rising, reversed scrape.
- **Music** is endless variations on *La Folía*, a 17th-century ground bass, on Karplus-Strong guitar and harpsichord, viola, organ and choir. It steps forward with the fight.

## The simulation

- **Rust simulates, JavaScript draws.** The core writes instances, lights and effects into flat buffers in linear memory, and JS uploads them as they are. Nothing is serialised per frame.
- **The passive tree is not stored anywhere.** Every node is a hash of its coordinates, and each one hangs from a neighbour closer to the centre. It never ends and is always connected.
- **One flow field for the whole horde.** A single breadth-first search from the player, instead of a path per enemy.
- **Bones live in the vertex shader.** Every vertex carries its bone and pivot, so a crowd costs one instanced draw per species.
- **Endless means endless.** Growth is exponential until floor 400 and linear after it, so numbers never overflow.
- **A frame budget that knows what to drop.** Reflections go first, then light refresh rate, then projected shadows, and only then resolution.

## For people who read tooltips

| | |
|:-:|:-:|
| ![Item card with roll ranges](docs/item.jpg) | ![The infinite passive tree](docs/altarpiece.jpg) |

- **11 skills and 18 supports.** Chain, fork, return, echo, detonate, multiply. Each support shows its real multiplier on your damage, including when it costs you some.
- **31 affixes and 13 uniques.** Every roll shows its possible range, and every piece tells you what share of your damage it carries.
- **Doors, not difficulty.** After each floor you pick one of three. The worse the modifiers, the better the loot.
- **Bosses that change the room.** At half life they put out every light, and your own spells become the light source.
- **Crafting with a point of no return.** Embers to improve, tears to corrupt.

## Controls

| | |
|---|---|
| Move · aim | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> · mouse |
| Skills | left and right click, <kbd>Q</kbd> <kbd>E</kbd> |
| Dodge · flask | <kbd>Space</kbd> · <kbd>F</kbd> |
| Blow out the candles | <kbd>R</kbd> |
| Mobile | floating stick, automatic attack |

## Run it

```sh
rustup target add wasm32-unknown-unknown
./build.sh
python3 -m http.server -d web 8000
```

Then open http://localhost:8000. `web/` is fully static, and the included workflow deploys it to GitHub Pages on every push to `main`.

```sh
cargo test                  # map and tree connectivity, stagger, dodge, input buffer, scaling, saves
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
| `web/audio.js` | synthesis, mastering, mixer and generative music |
| `web/lang.js` | every word in the game, in English and Spanish |

## License

[MIT](LICENSE)

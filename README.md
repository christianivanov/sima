<p align="center"><img src="docs/banner.png" alt="Sima. A colossal thing of melted wax, with a bronze bell for a head and one blue eye inside it, grips the edge of the pit and leans over the last candle, held by a tiny hooded figure" width="100%"></p>

<h3 align="center">A bottomless baroque action RPG that fits in a browser tab.</h3>

<p align="center">
  A 430 KB Rust core with <b>zero dependencies</b>. A custom <b>WebGPU</b> renderer.<br>
  No engine, no image files, no 3D models, no audio files. Everything you see and hear is computed.
</p>

<p align="center"><a href="https://christianivanov.github.io/sima/"><b>▶ Play it now</b></a> &nbsp;·&nbsp; free, desktop and mobile &nbsp;·&nbsp; English and Spanish</p>

<p align="center"><img src="docs/sima.webp" alt="The sorceress crosses a crypt, a colossus of melted wax with a bell for a head rises from the floor, the shadow of its bell falls on her until she blows out her candles and its blue eye opens, a fight in the forge, a frozen vigil, and the colossus bursting into light" width="100%"></p>

<p align="center"><i>Sima</i> is Spanish for a chasm with no bottom. Nobody dug this one.<br>It sank, little by little, under whoever prayed the hardest.</p>

> *The Brotherhood of the Last Candle went down on a Holy Wednesday with a thousand lights.*
> *On the seventh day a single candle came back up, step by step, with nobody holding it.*
> *Tonight it is your turn.*

## The light decides

Most games light the scene once the rules are done. In Sima the light **is** one of the rules. The GPU solves global illumination for the whole room, bounces included, and the simulation reads that same solution back to decide who gets hurt.

| Where you stand | What happens |
|---|---|
| **In the open light** | An enemy there is exposed and takes 25% more damage |
| **In the half-dark** | They barely notice you, and your first strike is an ambush for 2.5 times the damage |
| **In no light at all** | You blew out your own candles, and what you killed gets up to fight for you |

And every zone bends the rule its own way:

| Zone | Its law of light |
|---|---|
| **Sunken Crypts** | The plain rule. Learn it here |
| **Frozen Ossuary** | Whoever dies in the open light bursts into ice and takes the neighbours along |
| **The Forge** | Strike anything standing in the open light and it catches fire |
| **Rotten Garden** | The dark heals you, as long as you do not fight |
| **The Void** | Light and ambush hit far harder. In the open light, so do they |

There are no trigger volumes and no hand-placed zones. Throw a fireball into a corner and whoever is hiding there really is lit. When a brazier dies in the middle of a vigil, the dark it leaves behind is real cover.

<p align="center"><img src="docs/loop.png" alt="A loop in four steps. One, simulate: the Rust core writes down walls, lights and bodies. Two, solve: radiance cascades light the room on the GPU, and that light map also paints the picture. Three, read back: a 32 by 32 copy returns to the core a few frames later. Four, decide: enemies in the light take more damage, and from the dark you strike first and harder" width="100%"></p>

The loop closes. What you see and what the rules know come from the same solution, so they cannot disagree by more than a few frames:

```rust
let exposed = self.exposed(ex, ey);                  // read from the light the GPU solved
let ambush = !self.en[i].awake && self.veil > 0.5;   // you were in the dark and they never noticed
let grace = self.boon_dmg() * if exposed { 1.25 } else { 1. } * if ambush { 2.5 } else { 1. };
```

### You can blow out the light

Every kill lights a candle, and every candle adds a ray to the golden halo behind your head. Blow them out and the room goes black. What you killed stands up as shadows, and the horde turns on them instead of you. The candles burn down one by one, and the last one goes off like thunder.

It comes from *Tenebrae*, the Holy Week service where candles are put out one at a time until the church is dark. It is also why the whole renderer is built around light.

### You can cross the water

Look down. From the second floor on, whoever walks under you in the water is not you: a hooded brother holding a lit candle, copying your steps, a little later on every floor.

Blow out your candles in deep water and you trade places. The room turns inside out. Shadows give light, lamps give darkness, and a starry vault that was never up there opens under your feet. Your reflection stays behind and the horde goes for it, while you walk past unseen and unable to strike. Each candle is one short breath. Come up through other water and whatever is left bursts out as cold. Run out first and the water keeps a quarter of your life.

<p align="center"><img src="docs/crossing.jpg" alt="The other side of the water: the hero walks away in inverted light over a starry blue vault, while the reflection stays behind" width="100%"></p>

Twelve brothers never came back up. They kneel in the dark, each with a dead candle. Give one of yours and he tells you his part of what happened on the seventh day. From then on he lends you his light at the start of every floor.

## Five zones, five bosses, no last floor

| | |
|:-:|:-:|
| ![Sunken Crypts](docs/crypts.jpg)<br>**Sunken Crypts** · ochre, porphyry and still water | ![Frozen Ossuary](docs/ossuary.jpg)<br>**Frozen Ossuary** · trompe-l'œil marble cubes |
| ![The Forge](docs/forge.jpg)<br>**The Forge** · riveted iron and embers | ![Rotten Garden](docs/garden.jpg)<br>**Rotten Garden** · roots that ate the chapel |
| ![The Void](docs/void.jpg)<br>**The Void** · gold inlay on black stone | ![The Candle Snuffer in the dark, its bell tilted back and its blue eye open](docs/snuffer.jpg)<br>**Bosses** · the Candle Snuffer, once the lights are out |

- **A short opening.** Five scenes sculpted by formula, lit by candlelight and inked into coarse pixels at twelve frames a second, tell what happened to the Brotherhood. The hand on the wick owes everything to Juan de Valdés Leal's *In ictu oculi*; the thing it belongs to is made of every candle it ever put out. Watch the water in the fourth.
- **They make an entrance.** Bosses climb out of the ground, name themselves and roar. At half life they crack the arena open, and when they die the light they swallowed comes out. Every scene is staged by the simulation itself, and any key skips it.
- **The first one is the reason the candles went out.** The Candle Snuffer wears its bell while there is light, and almost nothing gets through. Every blow it lands puts out one of your candles. Blow out the rest yourself and it opens its eye to look for you: that is when it can be hurt.
- **After half life, each boss dances differently.** The Candle Snuffer drops the shadow of its bell on you three times and then has to look. The King marches rows of graves across the room with one winding gap. The Mother closes a fence around you and leaves one gate. The Smith blows up the floor like a chessboard, one colour and then the other. The One Who Watches sweeps the room like a lighthouse.
- **The vigil.** Some doors lead to ninety seconds in a round room with six braziers going out one by one. The horde grows with how fast you clear it, and every few seconds you choose one of three graces: a crown of embers, open sky, a frozen tide.
- **Doors, not difficulty.** After each floor you pick one of three. The worse the modifiers, the better the loot.
- **The daily descent.** One dungeon and one class for everybody, new each day, and one life per try. When you fall, a button copies your result. It never touches your saved game.
- **Endless means endless.** Growth is exponential until floor 400 and linear after it. A test plays floor 1,000,001 on every push.

<p align="center"><img src="docs/vigil.jpg" alt="A vigil in the Frozen Ossuary, with the horde closing in" width="100%"></p>

## How a frame is made

<p align="center"><img src="docs/frame.png" alt="Eight real buffers of one frame: emitters, radiance cascades, light map, light as a rule, normals, reflection, lit scene and glow, and the finished frame" width="100%"></p>

Nothing here is a mock-up: press <kbd>F2</kbd> in game to walk through these buffers live. Times are GPU milliseconds on the integrated graphics of a 2017 laptop, filling a 1440×900 Retina screen.

| Pass | A horde on floor 23 | What it buys |
|---|--:|---|
| Emitters, cascades, light map | 0.9 ms | Global illumination for any number of lights |
| Projected shadows | 0.5 ms | The horde's own silhouettes, thrown by your torch |
| Reflection | 1.7 ms | The room upside down, only inside the part of the screen that has water |
| Scene | 4.2 ms | Every creature, wall and tile, with normals for the ink |
| Fog and particles | 2.7 ms | Air that takes light, and 12,288 sparks |
| Water, glow and particle physics | 0.3 ms | Waves on a 256×256 grid, glow, sparks |
| **Whole frame** | **10.4 ms** | **It has to fit in 16.7 for 60 fps** |

### Light: radiance cascades in flatland

Many probes with a few short rays, few probes with many long ones, merged from the outside in. A top-down game is close to the ideal case, because light can be solved in the plane of the floor.

| Cascade | Probe spacing | Rays per probe | Interval (texels) | Steps |
|:-:|:-:|:-:|:-:|:-:|
| 0 | 2 | 4 | 0 – 2 | 3 |
| 1 | 4 | 16 | 2 – 10 | 7 |
| 2 | 8 | 64 | 10 – 42 | 12 |
| 3 | 16 | 256 | 42 – 170 | 16 |

The heart of it is a short march, run once per ray. Whatever a ray does not hit is answered by the cascade above:

```wgsl
for (var i = 0; i < n; i++) {
  let q = (pc + d * (t0 + (f32(i) + .5) * st)) / N;
  if (any(q < vec2f(0)) || any(q > vec2f(1))) { break; }
  let e = textureSampleLevel(tA, lin, q, lod);          // what burns here, and how much it blocks
  let a = min(e.a, .999); let tr = pow(1. - a, st);
  rad += T * e.rgb * select(st, (1. - tr) / max(a, 1e-4), a > .004);
  T *= tr * exp(-fk * st);                              // the mist eats some of it on the way
  if (T < .01) { break; }
}
```

- **Fixed cost.** Each cascade is one 256×256 compute dispatch. Ten fireballs or two hundred, the bill is the same.
- **Bounce light for free.** Walls re-emit what the previous frame's light map gave them, tinted by the zone. That feedback gives multiple bounces with no extra passes.
- **No shimmer.** The light map only moves in whole steps of the coarsest probe grid, so probes stay glued to the world while the camera glides.
- **Read back without a stall.** A 32×32 copy travels to the CPU a few frames behind, which is invisible to a player and free for the GPU. That copy is what the rules read.
- **The hero's torch stays analytic**, with raymarched wall shadows and the horde's animated meshes flattened onto the floor from torch height.

### Everything that floats

- **Particles never touch the CPU.** The simulation sends bursts, sixteen numbers each, and compute shaders spawn and move 12,288 particles that collide with the real walls. Ultra raises it to 32,768.
- **Fog you can light.** A short march through the air samples the same light map, so mist glows around a fire and goes grey in a corner.
- **Water is simulated, not scrolled.** A compute shader solves the wave equation around the camera. Every footstep, blast and drip from the ceiling pushes it, and the waves bounce off the real walls.
- **The reflection knows more than the room.** It is a second drawing of the scene at full resolution, and it holds things the first one does not: the brother under your feet, whoever is hiding in the dark and, once you cross, the starry vault.
- **Turning light inside out costs nothing.** Every surface asks one function how lit it is. On the other side, that single function answers the opposite.

### Pixel art, rendered

Characters are procedural meshes, but nothing on screen is allowed to look like one.

1. **Fat-pixel camera.** The view snaps to the pixel grid, and the sub-pixel remainder is given back by sliding the canvas. Scrolling is smooth and pixels never crawl.
2. **One texel, one pixel.** Floor and wall tiles are baked in a shader at the exact density of the current screen.
3. **Light in steps.** Seven levels, with Bayer dithering anchored to the *world* rather than the screen.
4. **Feet that stay put.** The step cycle advances with the distance really covered, never with a clock, so nobody skates. Legs follow the heading while the chest follows the aim, and the body leans into turns.
5. **Ink.** Outlines and lit edges come from a normal and ID buffer.
6. **One palette.** Every pixel is matched to 84 fixed colours through an OKLab lookup table.

### Baroque, by formula

- **Metal is reflected, not shaded.** Gold and steel read a painted horizon: a dark band, then a hard hit of light. Cloth gets cool shadows, warm highlights and a brocade pattern.
- **Marble inlay follows the walls.** The floor shader measures the distance to the nearest wall and lays a mitred border around every room, worn away where noise says so.
- **Every zone owns its shadows.** Only the dark tones are tinted per zone, so highlights stay warm and a single screenshot tells you where you are.
- **Bright does not mean white.** Highlights are compressed by their strongest channel before the tone curve. Fire stays orange and only its core burns out.
- **Rooms have a focal point.** Light falls through an oculus onto each marble medallion, and onto every unopened chest.

## Why hits feel like hits

- **Every element bends the screen differently.** Each blast sends a wave that displaces the finished frame. Physical ripples like water, fire has a ragged front, frost expands as a hexagon and lightning is a jagged ring that changes 24 times a second.
- **A real melee chain.** Two crossing slashes, then a wider and heavier third. Each arc is drawn in the direction the arm actually moves.
- **Weight in the pose.** Capes lag behind, skirts are pushed by the thighs, a hit jolts the chest and the dead fall the way they were struck. Attacks have a wind-up, a strike and a recovery, for you and for them, so a blow can be read before it lands.
- **Stagger.** Heavy damage fills a bar under elites and bosses. Break it and they drop their guard, stop attacking and take 30% more.
- **Perfect dodge.** Roll through a blow at the last moment to light candles, win back mana and roll again sooner.
- **Nothing you press is lost.** Inputs are remembered for 200 ms, and a dodge cancels the recovery of any attack.
- **Aim with a magnet.** The cursor sticks gently to whatever is under it. Stop aiming and the hero turns to the nearest threat by themselves, and walks backwards when retreating.
- **The camera takes the hit.** It is pushed along the direction of the blow instead of shaking at random, and corpses fly further the more you overkill.
- **Kill streaks** make you faster for as long as you keep them alive.

## Sound without a single sample

- **47 effects**, modelled at start-up from resonant modes, grains, formants and filtered noise. Most have several takes.
- **Mastered in code.** Each effect goes through crossovers that limit its share of sub-bass and hiss, then loudness matching and a soft knee. That is what keeps forty enemies from turning into mud.
- **Voices have priorities.** When there are too many, what matters steals the slot. Dangerous attacks cut through with a rising, reversed scrape.
- **Music** is endless variations on *La Folía*, a 17th-century ground bass, on Karplus-Strong guitar and harpsichord, viola, organ and choir. It steps forward with the fight.

## The simulation

- **Rust simulates, WebGPU draws.** The core is compiled with SIMD and streams in while the page loads. It writes instances, lights and effects into flat buffers in linear memory, and they are uploaded as they are. Nothing is serialised per frame.
- **The passive tree is not stored anywhere.** Every node is a hash of its coordinates, and each one hangs from a neighbour closer to the centre. It never ends and is always connected.
- **One flow field for the whole horde.** A single breadth-first search from the player, instead of a path per enemy.
- **Skeletons live in the vertex shader.** Hips, knees, elbows, spine, capes and skirts are solved per vertex from four numbers per creature. No animation files, and a crowd still costs one instanced draw per species.
- **A frame budget that knows what to drop.** Reflections go first, then light refresh rate, then projected shadows, and only then resolution.

### The hard parts

| Problem | Answer |
|---|---|
| Reading the GPU back stalls the frame | Nobody waits. The copy is mapped when it is ready, the rules stay neutral until it arrives, and a reading from the previous floor is thrown away |
| A crowd is mostly vertices, not pixels | Only what fits on screen is sent, solid things are drawn before the floor they hide, and reflections are clipped to the water and skip every other frame on slower machines |
| A smooth camera makes pixel art crawl | The world only moves in whole pixels, and the canvas slides by the fraction that is left |
| Light probes swim when the view moves | The light map travels in whole probe steps, never in between |
| Endless floors overflow their own numbers | Growth turns linear at floor 400, and a test walks floor 1,000,001 |
| Hundreds of things can die in the same step, by any hand | A test plays all eleven skills through vigils and bosses, looking for the one that breaks the core |

## For people who read tooltips

| | |
|:-:|:-:|
| ![The crafting bench on one affix](docs/item.jpg) | ![The infinite passive tree](docs/altarpiece.jpg) |

- **Gear without menus.** Point at a piece to see, attribute by attribute, what you would gain and lose. Right click, double click or drag to wear it or take it off. On a phone, hold and drag: the comparison follows your finger.
- **11 skills and 18 supports.** Chain, fork, return, echo, detonate, multiply. Each support shows its real multiplier on your damage, including when it costs you some.
- **31 affixes and 13 uniques.** Every roll shows its possible range, and every piece tells you what share of your damage it carries.
- **Luck decides what you find, not what you finish.** In an endless game, crafting needs a ceiling you can actually reach:

| | |
|---|---|
| **Gild** | Pushes one affix towards its maximum. It always goes up, and each time costs more |
| **Seal** | Protects one affix while you reforge the rest |
| **Votive** | Keeps an affix in wax and destroys the item it came from |
| **Graft** | Sets that votive into something better |
| **Corrupt** | One tear, no way back |

## Controls

| | |
|---|---|
| Move · aim | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> · mouse |
| Skills | left and right click, <kbd>Q</kbd> <kbd>E</kbd> |
| Dodge · flask | <kbd>Space</kbd> · <kbd>F</kbd> |
| Blow out the candles, or cross in deep water | <kbd>R</kbd> |
| Map | <kbd>Tab</kbd>, or tap the small one |
| Mobile | floating stick, automatic attack |

## Run it

```sh
rustup target add wasm32-unknown-unknown
./build.sh
python3 -m http.server -d web 8000
```

Then open http://localhost:8000 in a browser with WebGPU: current Chrome or Edge, on Android too, or Safari 26 and later. `web/` is fully static, and the included workflow deploys it to GitHub Pages on every push to `main`.

```sh
cargo test --release        # maps, tree, combat, zone laws, bosses, crafting, vigil, daily, water, old saves, floor 1,000,001
node tools/lang.mjs         # both languages have every string
node tools/bot.mjs all 25   # a bot plays all three classes and reports deaths and timings
```

| Path | What lives there |
|---|---|
| `src/game.rs` | simulation, AI, combat, saves, render buffers |
| `src/gait.rs` | footsteps: how far, which way and how much to lean |
| `src/map.rs` | floor generation, flow field, line of sight |
| `src/data.rs` | skills, supports, affixes, items, passive tree |
| `src/water.rs` | ripples, crossing to the other side, the lost brothers |
| `src/rites.rs` | cinematics, the vigil, light as a rule, the crafting bench |
| [`web/engine/`](web/engine/README.md) | WebGPU renderer: cascades, particles, fog, reflections, pixel pipeline |
| `web/opening.js`, `web/stage/opening.wgsl` | the opening: five distance-field sculptures, ink outlines, dithering and the game palette |
| `web/models.js` · `web/art.js` | procedural creatures, props and illustrations |
| `web/audio.js` | synthesis, mastering, mixer and generative music |
| `tools/cover.html` | the cover above: a sculpture of distance fields, lit by one candle |
| `web/lang.js` | every word in the game, in English and Spanish |

## License

[MIT](LICENSE)

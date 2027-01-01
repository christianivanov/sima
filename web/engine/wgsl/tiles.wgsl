// Default materials, to start without writing any: two-tone slab and plain block. Zone 0 slate, zone 1 terracotta.
fn wallTile(u: vec2f, B: i32, n: f32, n2: f32) -> Tile {
  let q = brick(u, vec2f(2, 2), .5); let c = select(vec3f(.16, .20, .30), vec3f(.34, .17, .13), B == 1);
  return Tile(ss(0., .05, q.x) * .5 + n * .15, 0., c * (.75 + .3 * q.y + .25 * n));
}
fn floorTile(u: vec2f, B: i32, n: f32, n2: f32) -> Tile {
  let q = brick(u, vec2f(4, 4), 0.); let p = floor(u * 4.); let k = md(p.x + p.y, 2.);
  let a = select(vec3f(.20, .25, .36), vec3f(.52, .33, .22), B == 1); let b = select(vec3f(.15, .19, .29), vec3f(.44, .26, .18), B == 1);
  return Tile(ss(0., .025, q.x) * .4 + n * .12, 0., mix(a, b, k) * (.85 + .2 * n + .1 * n2));
}

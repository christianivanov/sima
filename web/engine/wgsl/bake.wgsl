// Tiles baked at the exact density of the screen: one texel, one pixel.
// The game defines wallTile and floorTile in its tiles.wgsl; these are the tools to draw them.
override WALL: bool = false;
struct Tile { h: f32, em: f32, col: vec3f }
fn pn(p: vec2f, r: f32) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3. - 2. * f); let R = vec2f(r);
  return mix(mix(h21(md2(i, R)), h21(md2(i + vec2f(1, 0), R)), f.x), mix(h21(md2(i + vec2f(0, 1), R)), h21(md2(i + 1., R)), f.x), f.y);
}
fn pf(u: vec2f, r0: f32) -> f32 { var r = r0; var a = .5; var s = 0.; for (var i = 0; i < 5; i++) { s += a * pn(u * r, r); r *= 2.; a *= .5; } return s; }
// periodic voronoi: distance to the edge, cell identity and distance to the centre
fn vor(u: vec2f, r: f32, jit: f32) -> vec3f {
  let p = u * r; let i = floor(p); let f = fract(p); let R = vec2f(r); var d = 9.; var mg = vec2f(0); var mr = vec2f(0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y)); let q = g + .5 + (h22(md2(i + g, R)) - .5) * jit - f; let t = dot(q, q); if (t < d) { d = t; mr = q; mg = g; }
  } }
  var e = 9.;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let g = mg + vec2f(f32(x), f32(y)); let q = g + .5 + (h22(md2(i + g, R)) - .5) * jit - f;
    if (dot(mr - q, mr - q) > .0001) { e = min(e, dot(.5 * (mr + q), normalize(q - mr))); }
  } }
  return vec3f(e, h21(md2(i + mg, R) + .5), sqrt(d));
}
// staggered blocks
fn brick(u: vec2f, n: vec2f, off: f32) -> vec2f {
  var p = u * n; p.x += off * md(floor(p.y), 2.); let i = floor(p); let f = fract(p); let e = min(f, 1. - f) / n * max(n.x, n.y);
  return vec2f(min(e.x, e.y), h21(md2(i, n) + 7.));
}
fn vein(u: vec2f, r: f32) -> f32 { return 1. - abs(pf(u, r) * 2. - 1.); }

fn tile(u: vec2f) -> Tile {
  let B = i32(G.biome); let n = pf(u, 8.); let n2 = pf(u + .37, 24.);
  if (WALL) { return wallTile(u, B, n, n2); } return floorTile(u, B, n, n2);
}
struct MRT { @location(0) a: vec4f, @location(1) b: vec4f }
@fragment fn bake(i: VUv) -> MRT {
  let d = vec2f(dpdx(i.v.x), dpdy(i.v.y)); let T = tile(i.v); let h = T.h; var c = T.col;
  let hx = tile(i.v + vec2f(d.x, 0)).h; let hy = tile(i.v + vec2f(0, d.y)).h; let hz = tile(i.v - vec2f(0, d.y)).h;
  // volume is painted on the tile itself: light edge above, shadow below, and few tones per stone
  let l = max(lum(c), 1e-4); let sh = (hx - h) * .8 + (hy - h) * 1.5 - max(hz - h, 0.) * .4;
  var tn = sqrt(l) * (.70 + .42 * saturate(h)) * (1. + clamp(sh * 2.6, -.55, .75)); tn = max(floor(tn * 13. + .5 + bayer(vec2i(i.pos.xy)) * .30), 1.) / 13.;
  c *= tn * tn / l; c *= mix(vec3f(.80, .90, 1.30), vec3f(1.12, 1., .84), ss(.12, .50, tn)); c = mix(vec3f(lum(c)), c, .8);
  let n = normalize(vec3f(clamp(vec2f(h - hx, h - hy) * 2.2, vec2f(-1), vec2f(1)), 1.));
  return MRT(vec4f(sqrt(c), saturate(T.em)), vec4f(n.xy * .5 + .5, saturate(h), 1.));
}
// the grid vn reads from
@fragment fn grain(i: VUv) -> @location(0) vec4f { return vec4f(h21(floor(i.pos.xy)), 0, 0, 1); }

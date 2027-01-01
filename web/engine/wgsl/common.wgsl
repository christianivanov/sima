// Shared by every pass: frame data, noise, dithering and light lookup.
struct Globals {
  vp: mat4x4f,
  eye: vec3f, t: f32,
  hero: vec3f, dark: f32,
  amb: vec3f, tq: f32, // tq: time in ten steps per second, to animate like a sprite
  rim: vec3f, rough: f32,
  fog: vec3f, warm: f32, // warm: how bright the decoration candles burn
  right: vec3f, wet: f32,
  up: vec3f, biome: f32,
  lmr: vec4f, // origin and scale of the light map
  old: vec4f, // the one from the previous frame
  px: vec2f, res: vec2f,
  bounce: vec3f, dt: f32,
  grade: vec3f, bri: f32,
  shade: vec3f, fade: f32,
  post: vec4f, // damage, low life, lost colour, active waves
  bo: vec2i, tier: f32, fogk: f32,
  wv: array<vec4f, 8>, // waves on screen: centre, radius, strength
  we: array<vec4f, 8>, // element and flattening
  ww: array<vec4f, 8>, // the same waves in the world, to push particles
  oth: vec4f, // the other side of the water: centre, radius and whether we are there
  mir: vec4f, // 1 if this draw is the reflection, footsteps in the water, reference texels over the current ones
  sl: array<vec4f, 4>, // lights with a shadow: position, reach and strength. The first one is the torch
  shr: vec4f, // rectangle of the shadow map: origin and scale
  air: vec4f, // how motes fall and how much they sway
  sun: vec4f, // where the sun is, how long shadows get per unit of height, and 1 if there is a sun
  sunc: vec4f, // its colour and luminance
}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var lin: sampler;
@group(0) @binding(2) var rep: sampler;
@group(0) @binding(3) var tOcc: texture_2d<f32>;
@group(0) @binding(8) var tNo: texture_2d<f32>;
@group(0) @binding(9) var wrap: sampler;

const TAU = 6.2831853;
const MAP = 64.; // map side in tiles: the game sets it at start-up
const LUMA = vec3f(.35, .45, .2);
var<private> FC: vec2f; // pixel being painted

fn md(x: f32, y: f32) -> f32 { return x - y * floor(x / y); }
fn md2(x: vec2f, y: vec2f) -> vec2f { return x - y * floor(x / y); }
// accepts reversed edges, which the built-in function does not guarantee
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// value noise: the grid lives in a repeating 256 texture, and the GPU filter does the blending
fn vn(p: vec2f) -> f32 { let i = floor(p); let f = p - i; return textureSampleLevel(tNo, wrap, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = .5; var s = 0.; for (var i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
fn bayer(q: vec2i) -> f32 {
  var B = array<f32, 16>(0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (B[(q.x & 3) + (q.y & 3) * 4] + .5) / 16. - .5;
}
// dither anchored to the world: when walking, the dots travel with the floor and not with the screen
fn by4() -> f32 { return bayer(vec2i(FC) + G.bo); }
fn bnd(v: f32, n: f32) -> f32 { return max(floor(v * n + .5 + by4() * .5), 0.) / n; }
fn lum(c: vec3f) -> f32 { return dot(c, LUMA); }
// 1 where the world is upside down
fn oth(w: vec2f) -> f32 { return step(length(w - G.oth.xy), G.oth.z - .001); }
fn solid(w: vec2f) -> f32 { return textureLoad(tOcc, clamp(vec2i(floor(w)), vec2i(0), vec2i(i32(MAP) - 1)), 0).r; }

struct VUv { @builtin(position) pos: vec4f, @location(0) v: vec2f }
// triangle that covers the screen; v=(0,0) is the top corner
@vertex fn full(@builtin(vertex_index) i: u32) -> VUv {
  let v = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return VUv(vec4f(v * vec2f(2, -2) + vec2f(-1, 1), 0, 1), v);
}

// Lo que comparten todos los pases: datos del fotograma, ruido, trama y lectura de la luz.
struct Globals {
  vp: mat4x4f,
  eye: vec3f, t: f32,
  hero: vec3f, dark: f32,
  amb: vec3f, tq: f32, // tq: tiempo a diez saltos por segundo, para animar como un sprite
  rim: vec3f, rough: f32,
  fog: vec3f, warm: f32, // warm: cuánto arden las velas del decorado
  right: vec3f, wet: f32,
  up: vec3f, biome: f32,
  lmr: vec4f, // origen del mapa de luz y escala
  old: vec4f, // el del fotograma anterior
  px: vec2f, res: vec2f,
  bounce: vec3f, dt: f32,
  grade: vec3f, bri: f32,
  shade: vec3f, fade: f32,
  post: vec4f, // daño, vida baja, color perdido, ondas activas
  bo: vec2i, tier: f32, fogk: f32,
  wv: array<vec4f, 8>, // ondas en pantalla: centro, radio, fuerza
  we: array<vec4f, 8>, // elemento y achatamiento
  ww: array<vec4f, 8>, // las mismas ondas en el mundo, para empujar partículas
  oth: vec4f, // el otro lado del agua: centro, radio y si se está allí
  mir: vec4f, // 1 si este dibujo es el reflejo, pisadas en el agua
}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var lin: sampler;
@group(0) @binding(2) var rep: sampler;
@group(0) @binding(3) var tOcc: texture_2d<f32>;

const TAU = 6.2831853;
const LUMA = vec3f(.35, .45, .2);
var<private> FC: vec2f; // píxel que se está pintando

fn md(x: f32, y: f32) -> f32 { return x - y * floor(x / y); }
fn md2(x: vec2f, y: vec2f) -> vec2f { return x - y * floor(x / y); }
// admite bordes invertidos, cosa que la función del lenguaje no garantiza
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn vn(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2f(1, 0)), f.x), mix(h21(i + vec2f(0, 1)), h21(i + 1.), f.x), f.y);
}
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = .5; var s = 0.; for (var i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
fn bayer(q: vec2i) -> f32 {
  var B = array<f32, 16>(0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (B[(q.x & 3) + (q.y & 3) * 4] + .5) / 16. - .5;
}
// trama anclada al mundo: al andar, los puntos viajan con el suelo y no con la pantalla
fn by4() -> f32 { return bayer(vec2i(FC) + G.bo); }
fn bnd(v: f32, n: f32) -> f32 { return max(floor(v * n + .5 + by4() * .5), 0.) / n; }
fn lum(c: vec3f) -> f32 { return dot(c, LUMA); }
// 1 donde el mundo está del revés
fn oth(w: vec2f) -> f32 { return step(length(w - G.oth.xy), G.oth.z - .001); }
fn solid(w: vec2f) -> f32 { return textureLoad(tOcc, clamp(vec2i(floor(w)), vec2i(0), vec2i(63)), 0).r; }

struct VUv { @builtin(position) pos: vec4f, @location(0) v: vec2f }
// triángulo que cubre la pantalla; v=(0,0) es la esquina de arriba
@vertex fn full(@builtin(vertex_index) i: u32) -> VUv {
  let v = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return VUv(vec4f(v * vec2f(2, -2) + vec2f(-1, 1), 0, 1), v);
}

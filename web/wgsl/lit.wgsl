// Lectura del mapa de luz desde cualquier superficie.
@group(0) @binding(4) var tLM: texture_2d<f32>;
@group(0) @binding(5) var tSh: texture_2d<f32>;

fn luv(w: vec2f) -> vec2f { return (w - G.lmr.xy) * G.lmr.z; }
fn lm(w: vec2f) -> vec3f {
  let c = textureSampleLevel(tLM, lin, luv(w), 0.).rgb;
  let m = max(c.r, max(c.g, c.b));
  let k = c / (1. + max(m - .55, 0.) * .62);
  // al otro lado del agua la luz es la contraria: lo oscuro alumbra, frío, y lo encendido es un agujero
  if (G.oth.z > 0. && G.mir.x < .5 && oth(w) > .5) { let l = lum(c); return mix(vec3f(.10, .16, .22), vec3f(.36, .56, .66), 1. / (1. + l * l * 60.)); }
  return k;
}
// sombra de la antorcha: más borrosa cuanto más lejos del héroe
fn shd(w: vec2f) -> f32 {
  let d = length(w - G.hero.xz);
  let f = ss(9.5, 4.5, d) * ss(.15, .7, d);
  if (f <= 0.) { return 0.; }
  let u = luv(w); let r = .0009 + .00075 * d;
  let s = textureSampleLevel(tSh, lin, u, 0.).r * 2. + textureSampleLevel(tSh, lin, u + vec2f(r, r * .4), 0.).r
    + textureSampleLevel(tSh, lin, u + vec2f(-r * .4, r), 0.).r + textureSampleLevel(tSh, lin, u - vec2f(r, r * .4), 0.).r
    + textureSampleLevel(tSh, lin, u - vec2f(-r * .4, r), 0.).r;
  return s / 6. * f;
}
// la misma con una sola lectura, para la bruma: el ruido ya la difumina
fn sh1(w: vec2f) -> f32 { let d = length(w - G.hero.xz); return textureSampleLevel(tSh, lin, luv(w), 0.).r * ss(9.5, 4.5, d) * ss(.15, .7, d); }
// la luz cae en escalones, como la pintaría alguien con pocos colores
fn band(L: vec3f) -> vec3f {
  let l = lum(L); let q = max(floor(pow(l, .42) * 7. + .5 + by4() * .8), 0.);
  return L * pow(q / 7., 2.38) / max(l, 1e-4);
}
// de dónde viene la luz: el gradiente del propio mapa
fn ldir(w: vec2f, h: f32) -> vec3f {
  let e = .42;
  let a = lum(lm(w + vec2f(e, 0))); let b = lum(lm(w - vec2f(e, 0)));
  let c = lum(lm(w + vec2f(0, e))); let d = lum(lm(w - vec2f(0, e)));
  let g = vec2f(a - b, c - d) / (a + b + c + d + .05) * 4.;
  return normalize(vec3f(g.x, h, g.y));
}

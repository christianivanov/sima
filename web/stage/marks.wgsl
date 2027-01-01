// Luces propias de Sima: las vidrieras y lo que flota en el aire de cada zona.
// vidriera: gajos, pétalos y plomo
fn glass(u: vec2f) -> vec4f {
  let r = length(u); let a = atan2(u.y, u.x); if (r > .86) { return vec4f(0); } let B = i32(G.biome);
  let k = select(select(16., 8., r < .55), 1., r < .2); let sg = a / TAU * k + select(.5, 0., r < .55); let id = floor(sg); let f = abs(fract(sg) - .5);
  var ld = min((.5 - f) * TAU * max(r, .12) / k, min(abs(r - .2), min(abs(r - .55), .86 - r))); let pl = length(vec2f((fract(sg) - .5) * .62 * r / .4, r - .37)); var pet = 0.;
  if (k > 1. && k < 9.) { ld = min(ld, abs(pl - .13)); pet = step(pl, .13); }
  let c = md(id + select(0., 1., r > .55) + pet * 2. + select(0., 3., k < 2.), 4.);
  var A = array<vec3f, 5>(vec3f(.82, .05, .06), vec3f(.10, .32, .95), vec3f(.95, .16, .04), vec3f(.82, .05, .06), vec3f(.42, .12, .85));
  var Bc = array<vec3f, 5>(vec3f(.08, .16, .80), vec3f(.55, .85, 1.), vec3f(1., .62, .12), vec3f(.08, .16, .80), vec3f(.95, .62, .18));
  let Cc = select(vec3f(1., .66, .16), vec3f(.55, .05, .10), B == 2); let Dc = select(vec3f(.06, .42, .24), vec3f(.30, .12, .70), B == 1);
  return vec4f(select(select(select(Dc, Cc, c < 2.5), Bc[B], c < 1.5), A[B], c < .5), ss(.012, .03, ld));
}

fn mote(t: f32, seed: f32) -> Mote {
  let B = i32(G.biome); let f = .5 + .5 * sin(t * (.6 + seed * 2.) + seed * 40.); var k = 10.; var c = vec4f(1, 1, 1, f); var s = .018 + seed * .026;
  if (B == 2) { k = 0.; c = vec4f(vec3f(1.5, .42, .08) * f * f, 1); s = .04 + .04 * seed; } else if (B == 3 && seed > .7) { k = 0.; c = vec4f(vec3f(.45, .95, .20) * f * f * f, 1); s = .06; } else if (B == 1) { c = vec4f(1.3, 1.5, 1.8, .5 + .5 * f); s *= 1.15; } else if (B == 4 && seed > .6) { k = 0.; c = vec4f(vec3f(.55, .30, 1.1) * f * f, 1); s = .05; }
  return Mote(k, s, c);
}

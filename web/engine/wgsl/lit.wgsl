// Reading the light map from any surface.
@group(0) @binding(4) var tLM: texture_2d<f32>;
@group(0) @binding(5) var tSh: texture_2d<f32>; // one shadow per channel, one per light
@group(0) @binding(6) var tLD: texture_2d<f32>; // direction of the light, weighted by its intensity
@group(0) @binding(7) var tPt: texture_2d<f32>; // how much of the light each source provides

fn luv(w: vec2f) -> vec2f { return (w - G.lmr.xy) * G.lmr.z; }
fn lm(w: vec2f) -> vec3f {
  let c = textureSampleLevel(tLM, lin, luv(w), 0.).rgb;
  let m = max(c.r, max(c.g, c.b));
  let k = c / (1. + max(m - .55, 0.) * .62);
  // on the other side of the water light is reversed: the dark glows, cold, and what was lit is a hole
  if (G.oth.z > 0. && G.mir.x < .5 && oth(w) > .5) { let l = lum(c); return mix(vec3f(.10, .16, .22), vec3f(.36, .56, .66), 1. / (1. + l * l * 60.)); }
  return k;
}
// shadows of the lights: blurrier the further they fall, and each one removes only the light of its own source
fn shuv(w: vec2f) -> vec2f { return (w - G.shr.xy) * G.shr.z; }
fn shd(w: vec2f) -> f32 {
  let u = shuv(w); let p = textureSampleLevel(tPt, lin, luv(w), 0.);
  let all = dot(p, vec4f(1)); if (all < .004) { return 0.; }
  // first, how high the blocker is: the map stores 1 at floor level and goes down to .25 at the head
  let e = .07 * G.shr.z; var n = vec4f(0); var h = vec4f(0);
  for (var i = 0; i < 5; i++) {
    let o = select(vec2f(f32((i & 1) * 2 - 1), f32((i >> 1u) * 2 - 1)), vec2f(0), i == 4);
    let s = textureSampleLevel(tSh, lin, u + o * e, 0.); n += saturate(s * 4.); h += s;
  }
  let hit = dot(n, p); if (hit < .001) { return 0.; }
  // and from there the edge: sharp as a knife next to the foot, dissolving far away
  let d = dot(p, vec4f(select(length(w - G.sl[0].xy), 3., G.sun.w > 0.), length(w - G.sl[1].xy), length(w - G.sl[2].xy), length(w - G.sl[3].xy))) / all;
  let low = saturate(dot(h / max(n, vec4f(.01)), p * min(n, vec4f(1))) / max(dot(min(n, vec4f(1)), p), 1e-4));
  let r = mix(.085, .012, low) * (.45 + .13 * d) * G.shr.z; var a = (by4() + .5) * 1.5708; var o = vec4f(0);
  for (var i = 0; i < 8; i++) { let q = r * sqrt((f32(i) + .5) / 8.); o += saturate(textureSampleLevel(tSh, lin, u + vec2f(cos(a), sin(a)) * q, 0.) * 4.); a += 2.39996; }
  return saturate(dot(o, p) * .125 * mix(.9, 1., low));
}
// the same with a single read, for the fog: the noise already blurs it
fn sh1(w: vec2f) -> f32 { return saturate(dot(saturate(textureSampleLevel(tSh, lin, shuv(w), 0.) * 4.), textureSampleLevel(tPt, lin, luv(w), 0.))); }
// light falls in steps, as someone with few colours would paint it
fn band(L: vec3f) -> vec3f {
  let l = lum(L); let q = max(floor(pow(l, .42) * 7. + .5 + by4() * .8), 0.);
  return L * pow(q / 7., 2.38) / max(l, 1e-4);
}
// where the light comes from: the rays themselves tell. On the other side of the water, reversed
fn ldir(w: vec2f, h: f32) -> vec3f {
  let d = textureSampleLevel(tLD, lin, luv(w), 0.).xyz; var g = d.xy / (d.z + .02) * .7;
  if (G.oth.z > 0. && G.mir.x < .5 && oth(w) > .5) { g = -g; }
  return normalize(vec3f(g.x, h, g.y));
}

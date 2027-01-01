// Radiance cascades solved in the plane of the floor, in compute shaders.
@group(1) @binding(0) var tA: texture_2d<f32>;
@group(1) @binding(1) var tB: texture_2d<f32>;
@group(1) @binding(2) var oA: texture_storage_2d<rgba16float, write>;

// 1) what emits and what blocks: walls give back the light they received in the previous frame
@compute @workgroup_size(8, 8) fn rcwall(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(oA));
  if (any(vec2f(id.xy) >= n)) { return; }
  let w = G.lmr.xy + (vec2f(id.xy) + .5) / n / G.lmr.z;
  let a = solid(w); var o = vec4f(0);
  if (a >= .9) {
    var s = vec3f(0); var k = 0.;
    for (var i = 0; i < 4; i++) {
      var d = vec2f(0); d[i >> 1u] = select(-1., 1., (i & 1) == 0);
      let q = w + d * .55;
      if (solid(q) < .9) { s += textureSampleLevel(tA, lin, (q + d * .12 - G.old.xy) * G.old.z, 0.).rgb; k += 1.; }
    }
    o = vec4f(select(vec3f(0), min(s / max(k, 1.), vec3f(1.6)) * G.bounce, k > 0.), 1.);
  } else if (a >= .3) { o = vec4f(0, 0, 0, select(0., 1., length(fract(w) - .5) < .3)); }
  textureStore(oA, id.xy, o);
}
struct Li { @location(5) a: vec4f, @location(6) b: vec4f }
struct VEm { @builtin(position) pos: vec4f, @location(0) u: vec2f, @location(1) @interpolate(flat) c: vec3f }
fn corner(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }
fn lmpos(w: vec2f) -> vec4f { let q = (w - G.lmr.xy) * G.lmr.z * 2. - 1.; return vec4f(q.x, -q.y, 0, 1); }
@vertex fn emV(@builtin(vertex_index) i: u32, l: Li) -> VEm {
  let r = max(.26, l.a.z * .075); let p = corner(i);
  return VEm(lmpos(l.a.xy + p * r), p, l.b.rgb * pow(l.a.z * .25, .75) * 1.15 / r);
}
@fragment fn emF(i: VEm) -> @location(0) vec4f { let r = dot(i.u, i.u); if (r > 1.) { discard; } return vec4f(i.c * (1. - r * .5) * G.mir.z, 0.); }

@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) id: vec3u) {
  let q = vec2i(id.xy) * 2;
  textureStore(oA, id.xy, (textureLoad(tA, q, 0) + textureLoad(tA, q + vec2i(1, 0), 0) + textureLoad(tA, q + vec2i(0, 1), 0) + textureLoad(tA, q + 1, 0)) * .25);
}
// 2) each cascade: four times the rays, a quarter of the probes, intervals four times longer
override I: u32 = 0;
override TOP: u32 = 3;
@compute @workgroup_size(8, 8) fn rc(@builtin(global_invocation_id) id: vec3u) {
  let N = f32(textureDimensions(oA).x);
  let px = vec2i(id.xy); let s = 2i << I; let dc = px % s; let pr = px / s;
  let di = dc.x + dc.y * s; let nd = s * s; let pc = (vec2f(pr) + .5) * f32(s);
  let an = (f32(di) + .5) / f32(nd) * TAU; let d = vec2f(cos(an), sin(an));
  let k = pow(4., f32(I)); let t0 = 2. * (k - 1.) / 3.; let len = 2. * k;
  var steps = array<i32, 5>(3, 7, 12, 16, 20); let n = steps[I];
  let st = len / f32(n); let lod = max(0., log2(st) - .6);
  let fk = G.fogk / N; // the fog eats some of the light on the way
  var rad = vec3f(0); var T = 1.;
  for (var i = 0; i < n; i++) {
    let q = (pc + d * (t0 + (f32(i) + .5) * st)) / N;
    if (any(q < vec2f(0)) || any(q > vec2f(1))) { break; }
    let e = textureSampleLevel(tA, lin, q, lod); let a = min(e.a, .999); let tr = pow(1. - a, st);
    rad += T * e.rgb * select(st, (1. - tr) / max(a, 1e-4), a > .004);
    T *= tr * exp(-fk * st); if (T < .01) { break; }
  }
  if (I < TOP && T > .01) {
    let s2 = s * 2; let mx = vec2i(i32(N)) / s2 - 1; let u = pc / f32(s2) - .5; let b = vec2i(floor(u)); let f = u - vec2f(b);
    var acc = vec3f(0);
    for (var j = 0; j < 4; j++) {
      let oj = vec2i(j & 1, j >> 1u); let q = clamp(b + oj, vec2i(0), mx);
      let w = select(1. - f.x, f.x, oj.x == 1) * select(1. - f.y, f.y, oj.y == 1);
      var m = vec3f(0);
      for (var r = 0; r < 4; r++) { let z = di * 4 + r; m += textureLoad(tB, q * s2 + vec2i(z % s2, z / s2), 0).rgb; }
      acc += m * .25 * w;
    }
    rad += T * acc;
  }
  textureStore(oA, id.xy, vec4f(min(rad, vec3f(40.)), 1.));
}
// 3) cascade 0 becomes the light map: how much arrives and, along the way, from where
struct Lit { @location(0) c: vec4f, @location(1) d: vec4f }
@fragment fn rcsum(i: VUv) -> Lit {
  let N = f32(textureDimensions(tB).x); let u = i.v * N * .5 - .5; let b = vec2i(floor(u)); let mx = vec2i(i32(N) / 2 - 1); let f = u - vec2f(b);
  var c = vec3f(0); var d = vec3f(0);
  for (var j = 0; j < 4; j++) {
    let oj = vec2i(j & 1, j >> 1u); let q = clamp(b + oj, vec2i(0), mx) * 2;
    let w = select(1. - f.x, f.x, oj.x == 1) * select(1. - f.y, f.y, oj.y == 1);
    // the four rays of a probe look diagonally, in the same order the cascade stores them
    for (var k = 0; k < 4; k++) {
      let s = textureLoad(tB, q + vec2i(k & 1, k >> 1u), 0).rgb * w; let an = (f32(k) + .5) * TAU * .25;
      c += s; d += vec3f(cos(an), sin(an), 1.) * lum(s);
    }
  }
  return Lit(vec4f(c * .25, 1.), vec4f(d * .25, 1.));
}
// the hero's torch stays analytic, with a shadow traced against the walls
struct VLi { @builtin(position) pos: vec4f, @location(0) w: vec2f, @location(1) @interpolate(flat) a: vec4f, @location(2) @interpolate(flat) b: vec4f }
@vertex fn torchV(@builtin(vertex_index) i: u32, l: Li) -> VLi { let w = l.a.xy + corner(i) * l.a.z; return VLi(lmpos(w), w, l.a, l.b); }
// how much the walls let through between a point and its light
fn clear(w: vec2f, d: vec2f) -> f32 {
  let n = i32(clamp(length(d) * 2.6, 3., 20.)); var hit = 0.;
  for (var j = 0; j < n; j++) { let t = (f32(j) + .6) / f32(n); hit += ss(.42, .95, textureSampleLevel(tOcc, lin, (w + d * t) / MAP, 0.).r) * ss(0., .16, t); }
  return exp(-hit * 1.9);
}
fn flame(r: f32) -> f32 { let k = 1. - r * r; return k * k * (.10 + .90 / (1. + r * r * 9.)); }
@fragment fn torchF(i: VLi) -> Lit {
  let d = i.a.xy - i.w; let r = length(d) / i.a.z; if (r > 1.) { discard; }
  var s = 1.; if (i.a.z > 2.3) { s = clear(i.w, d); }
  let o = i.b.rgb * flame(r) * s; let y = lum(o); return Lit(vec4f(o, 1.), vec4f(d / max(length(d), 1e-3) * y, y, 1.));
}
// the sun comes in everywhere except where a wall blocks it. The wall is as tall as in the scene
const WALL = 1.95;
fn sunny(w: vec2f) -> f32 {
  let L = WALL * G.sun.z; let n = i32(clamp(L * 3., 4., 28.)); var hit = 0.;
  for (var j = 0; j < n; j++) { let t = (f32(j) + .5) / f32(n); hit = max(hit, ss(.40, .60, textureSampleLevel(tOcc, lin, (w + G.sun.xy * L * t) / MAP, 0.).r) * ss(1., .9, t)); }
  return 1. - hit;
}
@fragment fn sunF(i: VUv) -> Lit {
  let o = G.sunc.rgb * sunny(G.lmr.xy + i.v / G.lmr.z); let y = lum(o); return Lit(vec4f(o, 1.), vec4f(G.sun.xy * y, y, 1.));
}
// how much of the light at each point comes from each source: its shadow can only remove that part
struct VSh { @builtin(position) pos: vec4f, @location(0) w: vec2f, @location(1) @interpolate(flat) k: u32 }
@vertex fn shareV(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> VSh { 
  var w = G.sl[k].xy + corner(i) * 9.5; if (k == 0u && G.sun.w > 0.) { w = G.lmr.xy + (corner(i) * .5 + .5) / G.lmr.z; } return VSh(lmpos(w), w, k);
}
@fragment fn shareF(i: VSh) -> @location(0) vec4f {
  if (i.k == 0u && G.sun.w > 0.) { let all = textureSampleLevel(tB, lin, (i.w - G.lmr.xy) * G.lmr.z, 0.).z; return vec4f(min(G.sunc.w * sunny(i.w) / max(all, 1e-3) * 1.15, 1.), 0, 0, 0); }
  let s = G.sl[i.k]; let d = s.xy - i.w; let l = length(d); if (l > 9.5 || s.w <= 0.) { discard; }
  var y = 0.;
  if (i.k == 0u) { y = flame(min(l / s.z, 1.)); }
  // in the plane, the light of a disc falls with distance; the constants come from emV and from the fog in rc
  else { let R = max(.26, s.z * .075); y = 3.68 * pow(s.z * .25, .75) * R / max(l, R) * exp(-l * G.fogk / 30.); }
  let all = textureSampleLevel(tB, lin, (i.w - G.lmr.xy) * G.lmr.z, 0.).z;
  // the shadow does not start right at the flame nor reach further than its light
  let fade = ss(9.5, 4.5, l) * ss(.15, .7, l);
  var o = vec4f(0); o[i.k] = min(s.w * y * clear(i.w, d) / max(all, 1e-3) * 2., 1.) * fade; return o; // a theatrical touch: shadows weigh more than they should
}
// 4) light is also a rule: the game reads this grid to know who is in plain view and who is in the half-dark
@group(1) @binding(3) var<storage, read_write> lux: array<f32>;
@compute @workgroup_size(8, 8) fn measure(@builtin(global_invocation_id) id: vec3u) {
  let n = i32(textureDimensions(tB).x) / 32; let c = vec2i(id.xy) * n; var s = 0.;
  // four probes per cell, at the same distance from its centre, and the four directions of each: the first half of the bits picks the probe, the other, the ray
  for (var j = 0; j < 16; j++) {
    let q = vec2i(j & 1, (j >> 1u) & 1) * (n / 2 - 2) + n / 4 + vec2i((j >> 2u) & 1, j >> 3u);
    s += lum(textureLoad(tB, c + q, 0).rgb);
  }
  lux[id.y * 32 + id.x] = s / 16.;
}

// Radiance cascades resueltas en el plano de la mazmorra, en sombreadores de cómputo.
@group(1) @binding(0) var tA: texture_2d<f32>;
@group(1) @binding(1) var tB: texture_2d<f32>;
@group(1) @binding(2) var oA: texture_storage_2d<rgba16float, write>;

// 1) qué emite y qué tapa: los muros devuelven la luz que recibieron en el fotograma anterior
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
@fragment fn emF(i: VEm) -> @location(0) vec4f { let r = dot(i.u, i.u); if (r > 1.) { discard; } return vec4f(i.c * (1. - r * .5), 0.); }

@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) id: vec3u) {
  let q = vec2i(id.xy) * 2;
  textureStore(oA, id.xy, (textureLoad(tA, q, 0) + textureLoad(tA, q + vec2i(1, 0), 0) + textureLoad(tA, q + vec2i(0, 1), 0) + textureLoad(tA, q + 1, 0)) * .25);
}
// 2) cada cascada: cuatro veces más rayos, cuatro veces menos sondas, intervalos cuatro veces más largos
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
  let fk = G.fogk / N; // la bruma se come algo de luz por el camino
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
// 3) la cascada 0 pasa al mapa de luz
@fragment fn rcsum(i: VUv) -> @location(0) vec4f {
  let N = f32(textureDimensions(tB).x); let u = i.v * N * .5 - .5; let b = vec2i(floor(u)); let mx = vec2i(i32(N) / 2 - 1); let f = u - vec2f(b);
  var c = vec3f(0);
  for (var j = 0; j < 4; j++) {
    let oj = vec2i(j & 1, j >> 1u); let q = clamp(b + oj, vec2i(0), mx) * 2;
    let w = select(1. - f.x, f.x, oj.x == 1) * select(1. - f.y, f.y, oj.y == 1);
    c += w * (textureLoad(tB, q, 0).rgb + textureLoad(tB, q + vec2i(1, 0), 0).rgb + textureLoad(tB, q + vec2i(0, 1), 0).rgb + textureLoad(tB, q + 1, 0).rgb);
  }
  return vec4f(c * .25, 1.);
}
// la antorcha del héroe sigue siendo analítica, con sombra trazada contra los muros
struct VLi { @builtin(position) pos: vec4f, @location(0) w: vec2f, @location(1) @interpolate(flat) a: vec4f, @location(2) @interpolate(flat) b: vec4f }
@vertex fn torchV(@builtin(vertex_index) i: u32, l: Li) -> VLi { let w = l.a.xy + corner(i) * l.a.z; return VLi(lmpos(w), w, l.a, l.b); }
@fragment fn torchF(i: VLi) -> @location(0) vec4f {
  let d = i.a.xy - i.w; let r = length(d) / i.a.z; if (r > 1.) { discard; }
  var k = 1. - r * r; k *= k; k *= .10 + .90 / (1. + r * r * 9.);
  var s = 1.;
  if (i.a.z > 2.3) {
    let n = i32(clamp(length(d) * 2.6, 3., 20.)); var hit = 0.;
    for (var j = 0; j < n; j++) { let t = (f32(j) + .6) / f32(n); hit += ss(.42, .95, textureSampleLevel(tOcc, lin, (i.w + d * t) / 64., 0.).r) * ss(0., .16, t); }
    s = exp(-hit * 1.9);
  }
  return vec4f(i.b.rgb * k * s, 1.);
}
// 4) la luz también es una regla: el juego lee esta rejilla para saber quién está a la vista y quién en penumbra
@group(1) @binding(3) var<storage, read_write> lux: array<f32>;
@compute @workgroup_size(8, 8) fn measure(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(tB)); let c = (vec2f(id.xy) + .5) / 32.; var s = 0.;
  // cuatro direcciones por sonda y cuatro sondas por casilla: basta para una media sin ruido
  for (var j = 0; j < 16; j++) {
    let q = c + (vec2f(f32(j & 3), f32(j >> 2u)) - 1.5) / 128.;
    s += lum(textureLoad(tB, vec2i(clamp(q, vec2f(0), vec2f(.999)) * n), 0).rgb);
  }
  lux[id.y * 32 + id.x] = s / 16.;
}

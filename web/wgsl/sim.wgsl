// Partículas: nacen, vuelan, chocan con los muros y mueren sin volver nunca al procesador.
struct P { p: vec3f, t: f32, v: vec3f, life: f32, c: vec3f, size: f32, kind: f32, g: f32, seed: f32, rest: f32 }
struct E { p: vec3f, n: f32, c: vec3f, speed: f32, kind: f32, size: f32, life: f32, first: f32, dir: vec3f, cone: f32 }
struct Spawn { head: u32, count: u32, emitters: u32, motes: u32, total: u32, a: u32, b: u32, c: u32 }
@group(1) @binding(0) var<storage, read_write> ps: array<P>;
@group(1) @binding(1) var<storage, read> em: array<E>;
@group(1) @binding(2) var<uniform> S: Spawn;

fn rnd(s: ptr<function, u32>) -> f32 { // pcg
  let o = *s; *s = o * 747796405u + 2891336453u;
  let w = ((o >> ((o >> 28u) + 4u)) ^ o) * 277803737u;
  return f32((w >> 22u) ^ w) / 4294967296.;
}
@compute @workgroup_size(64) fn spawn(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= S.count) { return; }
  var k = 0u; while (k + 1u < S.emitters && em[k + 1u].first <= f32(i)) { k++; }
  let e = em[k]; var s = i * 1973u + u32(G.t * 1000.) * 9277u + 89173u; _ = rnd(&s);
  let a = rnd(&s) * TAU; let v = e.speed * mix(.25, 1., rnd(&s));
  var d = vec3f(cos(a) * v, mix(.1, 1., rnd(&s)) * e.speed * .75, sin(a) * v);
  d = mix(d, e.dir * e.speed * mix(.5, 1.25, rnd(&s)), e.cone); // chorro en la dirección del golpe
  var q: P;
  q.p = e.p + vec3f(cos(a), 0, sin(a)) * rnd(&s) * .08; q.t = 0.; q.v = d;
  q.life = e.life * mix(.6, 1.3, rnd(&s)); q.c = e.c; q.size = e.size * mix(.6, 1.3, rnd(&s));
  q.kind = e.kind; q.seed = rnd(&s); q.rest = 0.;
  q.g = select(12., select(-1., -.8, e.kind == 3.), e.kind == 0. || e.kind == 3. || e.kind == 4.);
  ps[S.motes + (S.head + i) % (S.total - S.motes)] = q;
}
fn swirl(p: vec3f) -> vec3f { // campo que gira sin acumular: rotacional de un ruido
  let e = .35; let q = p.xz * .55 + vec2f(G.t * .11, p.y * .7);
  return vec3f(vn(q + vec2f(0, e)) - vn(q - vec2f(0, e)), (vn(q.yx * 1.3 + 9.) - .5) * .5, vn(q - vec2f(e, 0)) - vn(q + vec2f(e, 0)));
}
@compute @workgroup_size(64) fn fly(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= S.total) { return; }
  var q = ps[i]; let dt = G.dt;
  // cada onda del suelo empuja lo que encuentra
  var push = vec3f(0);
  if (i < S.motes || q.t < q.life) {
    for (var k = 0; k < i32(G.post.w); k++) {
      let w = G.ww[k]; let d = q.p.xz - w.xy; let l = max(length(d), .05); let z = (l - w.z) / .55;
      push += vec3f(d.x / l, .55, d.y / l) * exp(-z * z) * w.w;
    }
  }
  if (i < S.motes) { // ambiente propio de cada zona, siempre alrededor del héroe
    var s = i * 7919u + 13u; let r = vec4f(rnd(&s), rnd(&s), rnd(&s), rnd(&s)); let B = i32(G.biome);
    var fall = array<f32, 5>(-.03, -.42, .75, .10, .34); var sway = array<f32, 5>(.35, .7, .9, .8, .45);
    if (q.life == 0.) { q.p = G.hero + vec3f((r.x - .5) * 22., r.y * 3., (r.z - .5) * 18.); q.life = 1.; q.seed = r.w; }
    q.v = q.v * exp(-2.2 * dt) + (swirl(q.p) * sway[B] * 5. + vec3f(0, fall[B] * (.5 + r.w) * 2.2, 0)) * dt + push * dt * 26.;
    q.p += q.v * dt;
    let c = G.hero + vec3f(0, 0, 0);
    q.p.x = c.x + (fract((q.p.x - c.x) / 22. + .5) - .5) * 22.; q.p.z = c.z + (fract((q.p.z - c.z) / 18. + .5) - .5) * 18.;
    if (q.p.y < .02) { q.p.y = 2.9; } if (q.p.y > 3.) { q.p.y = .05; }
    q.t += dt; ps[i] = q; return;
  }
  if (q.t >= q.life) { return; }
  q.t += dt; q.v.y -= q.g * dt; q.v += push * dt * 30.;
  if (q.kind == 0. || q.kind == 3. || q.kind == 4.) { q.v *= exp(-3. * dt); q.v += swirl(q.p) * dt * select(3., 9., q.kind == 3.); }
  var n = q.p + q.v * dt;
  if (n.y < 1.95 && q.kind != 3.) { // rebote contra el muro, eje por eje
    if (solid(vec2f(n.x, q.p.z)) > .9) { q.v.x *= -.38; n.x = q.p.x; }
    if (solid(vec2f(n.x, n.z)) > .9) { q.v.z *= -.38; n.z = q.p.z; }
  }
  if (n.y < .04) { n.y = .04; q.v = q.v * vec3f(.6, -.35, .6); q.rest = min(q.rest + .25, 1.); }
  q.p = n; ps[i] = q;
}

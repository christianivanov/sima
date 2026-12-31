// Luz con forma: chispas, llamas, haces, dibujos en el suelo y bruma con volumen.
@group(1) @binding(0) var tDepth: texture_depth_2d;
struct Pt { p: vec3f, t: f32, v: vec3f, life: f32, c: vec3f, size: f32, kind: f32, g: f32, seed: f32, rest: f32 }
@group(1) @binding(1) var<storage, read> pts: array<Pt>;
fn corner(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }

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

// ── dibujos en el suelo
struct GIn { @location(5) a: vec4f, @location(6) b: vec4f, @location(7) c: vec4f }
struct VGr { @builtin(position) pos: vec4f, @location(0) u: vec2f, @location(1) w: vec3f, @location(2) @interpolate(flat) C: vec4f, @location(3) @interpolate(flat) K: vec2f }
@vertex fn groundV(@builtin(vertex_index) i: u32, v: GIn) -> VGr {
  let p = corner(i); var q = p * v.a.zw; var r = v.b.x; var ce = v.a.xy;
  if (v.b.y < .5 && v.a.z == v.a.w) { let d = ce - G.hero.xz; let l = length(d); if (l > .05) { let st = min(l * .16, .75); q.x *= 1. + st; r = atan2(d.y, d.x); ce += d / l * v.a.z * st * .9; } }
  let s = sin(r); let k = cos(r); q = vec2f(k * q.x - s * q.y, s * q.x + k * q.y); let w = vec3f(ce.x + q.x, .02, ce.y + q.y);
  return VGr(G.vp * vec4f(w, 1), p, w, v.c, v.b.yz);
}
fn ring(r: f32, c: f32, s: f32) -> f32 { return ss(s, 0., abs(r - c)); }
fn lit(z: vec2f) -> vec3f { return band(lm(z) * (1. - .86 * shd(z))); }
@fragment fn groundF(i: VGr) -> @location(0) vec4f {
  FC = i.pos.xy; let u = i.u; let w = i.w; let z = w.xz; let C = i.C; let k = i32(i.K.x + .5); let t = i.K.y; let r = length(u); let a = atan2(u.y, u.x); let B = i32(G.biome);
  var c = vec3f(0); var al = 0.;
  switch (k) {
    case 0: { al = ss(1., .15, r) * C.a; }
    case 1: { // aviso de golpe: el tiempo se lee en el relleno
      let e = ring(r, .965, .035); let f = ss(t + .02, t - .02, r) * .30 + ring(r, t, .05) * .7; let s = .5 + .5 * sin(a * 12. + G.t * 4.);
      c = C.rgb * (e * 1.8 + f * (.6 + .4 * fbm(u * 4. + G.t)) + ring(r, .86, .02) * s) * step(r, 1.); al = .22 * step(r, 1.);
    }
    case 2: { // frente de onda, distinto para cada elemento
      let q = sqrt(t); let e = i32(C.a + .5); let R = q * .9; let wd = .13 * (1. - t) + .015; var m: f32;
      if (e == 1) { let n = fbm(vec2f(cos(a), sin(a)) * 2.6 + vec2f(0., -t * 3.)); let rr = r + (n - .5) * .34; m = ring(rr, R, wd * 1.5) + ss(.55, .75, n) * ring(rr, R * .8, .16) * .8; }
      else if (e == 2) { let h = md(a + .5236, 1.0472) - .5236; let rr = r * cos(h) * 1.08; let sp = pow(1. - abs(h) / .5236, 6.) * .16; m = ring(rr - sp * q, R, wd * .55) + ring(rr, R * .72, .018) * .8 + step(abs(h), .03) * step(r, R) * (1. - t) * .6; }
      else if (e == 3) { let s = floor(G.t * 24.); let y = vn(vec2f(a * 5., s)) * .6 + vn(vec2f(a * 13., s + 9.)) * .4; m = ss(.035, .0, abs(r - R - (y - .5) * .26)) * 1.5 + ss(.022, .0, abs(r - R * .7 - (y - .5) * .34)) * step(.45, vn(vec2f(a * 3., s + 4.))); }
      else { let ch = step(.34, vn(vec2f(a * 6., floor(r * 9.)))); m = ring(r, R, wd) * (.45 + .55 * ch) + ring(r, R * .66, .03) * .55 + ring(r, R * .4, .02) * .3; }
      c = C.rgb * (m + ss(q, q - .5, r) * step(r, q) * .10) * (1. - t) * 1.15;
    }
    case 3: { // charco: brilla con lo que tenga cerca
      let n = fbm(z * 3.5) + fbm(u * 2. + C.r * 9.) * .6; let m = max(ss(.95, .80, r + n * .62), ss(.72, .78, vn(z * 7.)) * ss(1., .8, r) * .8);
      let N = normalize(vec3f((vn(z * 6.) - .5) * .6, 1., (vn(z.yx * 6.) - .5) * .6)); let L = lm(z);
      c = (C.rgb * (L * (1. - .8 * shd(z)) * .42 + G.amb) + L * pow(max(dot(N, normalize(ldir(z, .6) + normalize(G.eye - w))), 0.), 50.) * .22) * m * C.a; al = m * C.a * .88;
    }
    case 4: { let n = fbm(u * 3. + z); let m = ss(1., .2, r + n * .4); al = m * .8 * C.a; c = vec3f(1.6, .4, .06) * ss(.62, .72, fbm(z * 5.)) * m * max(0., 1. - t * .6) * 1.6; }
    case 5: { // escarcha
      let q = z * 1.9; let qi = floor(q); let qf = fract(q); var d1 = 9.; var d2 = 9.;
      for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let v = g + h22(qi + g) - qf; let d = dot(v, v); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; } } }
      let e = ss(.02, .16, sqrt(d2) - sqrt(d1)); let m = ss(1., .82, r + vn(z * 5.) * .22); c = C.rgb * (.05 + .34 * (1. - e) + ring(r, .85, .1) * .5) * m * C.a * (.18 + lum(lm(z)) * .75); al = m * C.a * .55;
    }
    case 6: { // grieta
      let n = fbm(vec2f(u.x * 3., w.x + w.z)) - .5; let e = 1. - abs(u.x);
      let m = max(ss(.055 * e + .001, 0., abs(u.y + n * .8)) * step(0., e), ss(.035, 0., abs(u.y * .8 + u.x * .5 + n * .9)) * ss(.9, .4, r));
      let hot = step(C.b, C.r); c = (C.rgb * mix(1., .6, hot) + vec3f(1., .35, .1) * hot) * m * C.a * C.a * .55; al = m * min(C.a * 2., 1.) * .95;
    }
    case 7: { let s = fbm(vec2f(a * 1.6 + r * 5. - G.t * 1.1, r * 3. - G.t * .5)); let m = ss(1., .3, r); c = C.rgb * (m * s * .55 + ring(r, .93, .03) * .9 + ring(r, .78, .015) * step(.3, fract(a * 3.82 + G.t * .2))); al = m * .25; }
    case 8: { let n = fbm(z * 3. + vec2f(0, G.t * 2.)); c = C.rgb * ss(1., .2, r + (1. - n) * .6) * (1. + n) * 1.3; }
    case 9: { // tajo: se dibuja hacia donde va el brazo
      let aa = abs(a); let sp = 1.45; var m = ss(sp, .2, aa);
      if (C.a != 0.) { let av = a * C.a; let fr = mix(-sp, sp + .5, min(t * 2.4, 1.)); m *= ss(fr + .04, fr - .10, av) * ss(fr - 2.3, fr - .3, av); }
      let cr = ss(.55 + .35 * (aa / sp), .93, r) * ss(1., .95, r); c = C.rgb * m * cr * (1. - t) * 2.4 + m * ss(.90, .95, r) * ss(.99, .96, r) * (1. - t);
    }
    case 10: { let m = ring(r, .95, .025) + ring(r, .72, .02); let tk = step(.72, r) * step(r, .95) * step(.80, fract(a * 2.546)); let st = ring(r * cos(md(a, 1.2566) - .6283), .40, .022) * step(r, .72); c = C.rgb * (m + tk * .7 + st) * .9; }
    case 11: { c = C.rgb * (ring(r, .86, .05) * (.55 + .45 * step(.18, fract(a * 1.273 + G.t * .15))) + ss(.9, .2, r) * .05) * .42; }
    case 13: { let q = fract(u.x * 3. - abs(u.y) * .6 - t * 3.); let m = ss(1., .86, abs(u.y)); c = C.rgb * m * (.20 + .6 * ss(.55, 1., q) + ss(.80, .95, abs(u.y)) * .8); al = .15 * m; }
    case 14: { // lápida
      let bx = max(abs(u.x) - .93, abs(u.y) - .96); if (bx > 0.) { discard; } let b2 = max(abs(u.x) - .76, abs(u.y) - .86);
      let cx = max(abs(u.x) - .05, abs(u.y + .30) - .42); let cy = max(abs(u.x) - .27, abs(u.y + .42) - .045); let cr = ss(.02, -.01, min(cx, cy)); let sk = length((u - vec2f(0, .34)) * vec2f(1.9, 1.15));
      let ey = ss(.1, .05, length((vec2f(abs(u.x), u.y) - vec2f(.085, .34)) * vec2f(2., 1.2))); let sd = ss(.34, .28, sk) * (1. - ey);
      let tx = step(.52, u.y) * step(u.y, .78) * step(abs(u.x), .55) * step(.45, fract(u.y * 15.)) * step(.35, vn(vec2f(u.x * 22., floor(u.y * 15.) * 7. + C.r * 9.)));
      let rel = max(max(ss(.035, .0, abs(b2)), cr), max(sd, tx * .6)); let ck = ss(.035, .0, abs(vn(u * 2.2 + C.r * 30.) - .5)) * .8; let g = fbm(z * 3.) * .6 + vn(z * 17.) * .25;
      let N = normalize(vec3f((g - .4) * .6 - rel * u.x * .4, 1., (g - .4) * .5 + rel * .45)); let L = lm(z) * (1. - .86 * shd(z));
      c = vec3f(.115, .108, .098) * (.5 + g * 1.3) * (1. + rel * .75) * (1. - ck * .75) * ss(0., -.045, bx) * (L * (.15 + 1.1 * max(dot(N, ldir(z, .6)), 0.)) + G.amb * 1.6); al = 1.;
    }
    case 15: { if (r < 1.) { let g = glass(u); c = g.rgb * g.a * C.rgb * (.30 + .10 * sin(G.t * .7)) * (.65 + .7 * bnd(fbm(z * 1.7), 4.)) + C.rgb * ss(1., .7, r) * .012; } }
    case 16: { // alfombra
      let hs = vec2f(.95, 1.5); let ex = (1. - abs(u.x)) * hs.x; let ey = (1. - abs(u.y)) * hs.y; let e = min(ex, ey); let q = u * hs; let au = vec3f(.55, .34, .10); let dk = vec3f(.115, .010, .018);
      var m = vec2f(q.x / .42, q.y / .5); m.x += .5 * md(floor(m.y), 2.); let f = fract(m) - .5; let fl = length(f * vec2f(1., 1.15)); let fa = atan2(f.y, f.x);
      let pt = step(fl, .17 + .14 * abs(cos(fa * 2.))) * (1. - step(fl, .07)) + step(abs(abs(f.x) + abs(f.y) - .5), .035); c = vec3f(.30, .022, .026) * (1. + .75 * pt);
      if (e < .24) { c = dk; } if (e < .21 && e > .17) { c = au; } if (e < .17) { c = mix(dk, au * .75, step(length(vec2f(fract(select(q.x, q.y, ex < ey) * 5.) - .5, (e - .115) * 5.)), .26)); } if (e < .06) { c = au; }
      if (ey < .05) { c = au * .8; if (fract(w.x * 9.) < .45) { discard; } } let wn = fbm(z * 1.6 + 4.); if (wn > .70 && fbm(z * 7.) > .42) { discard; }
      c *= mix(1., .45, ss(.50, .72, wn)) * (.8 + .4 * bnd(vn(z * 9.), 2.)) * (lit(z) * 1.05 + G.amb * 2.); al = 1.;
    }
    case 17: { // medallón de mármoles
      if (r > 1.) { discard; } let sg = a * 16. / TAU; let st = abs(fract(sg) - .5) * 2.; let ha = step(.5, fract(sg)); let A = select(select(vec3f(.24, .13, .09), vec3f(.17, .13, .24), B == 4), vec3f(.20, .24, .27), B == 1); let Bb = vec3f(.42, .36, .27); let au = vec3f(.62, .40, .12);
      c = mix(A * .55, mix(Bb, A, ha), step(r, .36 + .34 * (1. - st))); if (r < .27) { c = mix(A * .6, Bb, step(.5, fract(a * 8. / TAU + .25 * step(.16, r)))); }
      if (abs(r - .29) < .022 || abs(r - .80) < .018 || abs(r - .965) < .03) { c = au; } if (r > .82 && r < .935) { c = mix(A * .5, Bb, step(.5, fract(a * 32. / TAU))); } if (r < .06) { c = au; }
      c *= 1. - step(abs(vn(z * 1.7 + C.r * 9.) - .5), .022) * .7; al = step(fbm(z * 1.3 + C.r * 7.), .66); c *= .7 + .5 * bnd(vn(z * 11.), 2.); let L = lit(z);
      let sp = pow(max(dot(vec3f(0, 1, 0), normalize(ldir(z, .62) + normalize(G.eye - w))), 0.), 30.); c = (c * .75 * (L + G.amb * 1.8) + L * bnd(sp, 4.) * .12) * al;
    }
    case 18: { // el suelo se abre: once grietas radiales al rojo que laten, cada una con su quiebro, y otras tantas ramas finas
      let q = ss(t + .05, t - .05, r); var cr = 0.;
      for (var b = 0; b < 2; b++) {
        let p = (a / TAU + .5) * 11. + f32(b) * .37; let id = floor(p) + f32(b) * 31.; let f = fract(p) - .5 + (fbm(vec2f(r * 7., id * 7.3)) - .5) * (.75 + .5 * f32(b));
        let far = .55 + .5 * h21(vec2f(id, 3.)); cr = max(cr, ss(.021 * (1.1 - r) / (1. + f32(b)) + .003, .0, abs(f) * r) * ss(far, far - .3, r) * ss(select(.02, .2, b == 1), select(.13, .4, b == 1), r));
      }
      c = C.rgb * cr * q * (.62 + .28 * sin(G.t * 6. - r * 9.)) * C.a; al = cr * q * C.a;
    }
    case 19: { // gota de cera: cuaja en el suelo y guarda un rato el calor
      let n = vn(z * 21.) * .35; let m = step(r + n, .82); let hot = exp(-t * .55); let L = lm(z);
      c = (C.rgb * (L * 1.1 + G.amb * 2.) * mix(.62, 1., step(u.y + n, .1)) + vec3f(1.3, .55, .14) * hot * ss(.9, .1, r) * .7) * m * C.a; al = m * C.a;
    }
    default: {}
  }
  if (al < .004 && dot(c, c) < .00002) { discard; } return vec4f(c, al);
}

// ── carteles de luz: los que manda el juego y los que calcula la gráfica comparten dibujo
struct FIn { @location(5) a: vec4f, @location(6) b: vec4f, @location(7) c: vec4f, @location(8) d: vec4f }
struct VFx { @builtin(position) pos: vec4f, @location(0) u: vec2f, @location(1) w: vec3f, @location(2) @interpolate(flat) C: vec4f, @location(3) @interpolate(flat) K: vec2f }
fn quad(p: vec2f, q: vec3f, s: f32, dr: vec3f, k: i32) -> vec3f {
  let t = p.y * .5 + .5;
  switch (k) {
    case 1, 2, 6: { let n = normalize(cross(dr, G.eye - q) + 1e-5); return q + dr * select(t, mix(-.04, 1.04, t), k == 2) + n * p.x * s * select(select(2.6, 1.6, k == 6), 1., k == 1); }
    case 11: { return q + vec3f(p, 0) * s; }
    case 12: { return q + dr * t + vec3f(p.x * s * (1. + .35 * t), 0, 0); }
    case 8: { return q + vec3f(p.x * .98, p.y * 1.12, 0) * s; }
    default: { return q + (G.right * p.x + G.up * p.y) * s; }
  }
}
@vertex fn fxV(@builtin(vertex_index) i: u32, v: FIn) -> VFx { let p = corner(i); let w = quad(p, v.a.xyz, v.a.w, v.b.xyz, i32(v.b.w + .5)); return VFx(G.vp * vec4f(w, 1), p, w, v.c, vec2f(v.b.w, v.d.x)); }
@vertex fn ptV(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> VFx {
  let q = pts[n]; let p = corner(i); let gone = VFx(vec4f(2, 2, 2, 1), p, vec3f(0), vec4f(0), vec2f(0)); let K = i32(q.kind + .5);
  if (q.life == 1. && q.size == 0.) { // ambiente
    if (solid(q.p.xz) > .9) { return gone; }
    let B = i32(G.biome); let f = .5 + .5 * sin(q.t * (.6 + q.seed * 2.) + q.seed * 40.); var k = 10.; var c = vec4f(1, 1, 1, f); var s = .018 + q.seed * .026;
    if (B == 2) { k = 0.; c = vec4f(vec3f(1.5, .42, .08) * f * f, 1); s = .04 + .04 * q.seed; } else if (B == 3 && q.seed > .7) { k = 0.; c = vec4f(vec3f(.45, .95, .20) * f * f * f, 1); s = .06; } else if (B == 1) { c = vec4f(1.3, 1.5, 1.8, .5 + .5 * f); s *= 1.15; } else if (B == 4 && q.seed > .6) { k = 0.; c = vec4f(vec3f(.55, .30, 1.1) * f * f, 1); s = .05; }
    let w = quad(p, q.p, s, vec3f(0), i32(k)); return VFx(G.vp * vec4f(w, 1), p, w, c, vec2f(k, 0));
  }
  if (q.t >= q.life) { return gone; } let k = 1. - q.t / q.life; var s = q.size; var c = vec4f(q.c, 0); var t = 0.;
  switch (K) {
    case 1: { c = vec4f(q.c * k * 1.5, 0); }
    case 3: { s *= 1.6 - k * .6; c.a = k * .5; t = q.seed * 9.; }
    case 4: { s *= .5 + k * .6; c = vec4f(q.c.r * k, q.c.g * k * k * sqrt(k), q.c.b * k, 0); t = q.t + q.seed * 31.; }
    case 5: { c.a = min(k * 3., 1.); t = q.t * 8. * (1. - q.rest) + q.seed * 20.; }
    default: { s *= k; }
  }
  let w = quad(p, q.p, s, q.v * .05, K); return VFx(G.vp * vec4f(w, 1), p, w, c, vec2f(q.kind, t));
}
@fragment fn fxF(i: VFx) -> @location(0) vec4f {
  FC = i.pos.xy; let u = i.u; let w = i.w; let C = i.C; let k = i32(i.K.x + .5); let t = i.K.y; let r = length(u); var c = vec3f(0); var al = 0.;
  switch (k) {
    case 0: { var g = max(0., 1. - r); g = saturate(floor(g * 6. + by4() * .9 + .35) / 6.); c = C.rgb * g * g * (1. + 2. * g * g); }
    case 1: { let e = 1. - abs(u.x); c = C.rgb * e * e * (u.y * .5 + .5) * 2.2; }
    case 2: { let x = abs(u.x); c = C.rgb * exp(-x * x * 9.) * .55 + C.b * ss(.16, .03, x) * .95; }
    case 3: { let n = fbm(u * 1.6 + t); al = ss(1., .15, r + n * .5) * C.a; c = (lm(w.xz) * .22 + C.rgb * .6) * al; }
    case 4: { // llama dibujada: lenguas que suben a saltos, con núcleo claro y borde encendido
      let mc = max(C.r, max(C.g, C.b)); let H = mc * pow(C.rgb / max(mc, .001), vec3f(1.45)); let T = floor(G.t * 12.) / 12.; var q = u; q.y += .35; q.x += sin(q.y * 3.4 - T * 7. + t * 5.) * .16 * max(q.y, 0.);
      let n = fbm(vec2f(q.x * 2.6 + t * 3.7, q.y * 1.7 - T * 2.6 - t)); let m = 1. - length(vec2f(q.x * (1.35 + max(q.y, 0.) * 1.1), q.y * select(.78, 1.6, q.y < 0.))) - (n - .42) * 1.05;
      if (m < .12) { discard; } if (m > .62) { c = mix(H, vec3f(mc), .55) * 1.25; } else if (m > .36) { c = H * 1.15; } else { c = H * select(vec3f(.75, .34, .22), vec3f(.30, .42, .75), H.b > H.r); } al = saturate(mc * 1.5) * .95;
    }
    case 5: { let q = mat2x2f(cos(t), sin(t), -sin(t), cos(t)) * u; if (max(abs(q.x) * 1.3, abs(q.y + q.x * .4)) > .72 || C.a < .05) { discard; } c = C.rgb * (lm(w.xz) * 1.25 + G.amb * 2. + max(C.b - .75, 0.) * 1.5) * (.55 + .5 * q.y) * min(C.a * 1.5, 1.); al = 1.; }
    case 6: { let x = 1. - abs(u.x); let y = u.y * .5 + .5; let n = .6 + .4 * vn(vec2f(u.x * 2., w.y * 2. - G.t * 2.)); c = C.rgb * (x * x * x * .7 + ss(.75, 1., x) * .9) * pow(1. - y, 1.4) * n * 1.5; }
    case 8: { let q = length(u * vec2f(1.15, .86)); let a = atan2(u.y, u.x); let s = fbm(vec2f(a * 1.3 + q * 4. - G.t * .7, q * 4. - G.t * .9)); let m = ss(.98, .72, q); c = C.rgb * m * (s * s * 1.5 + .05) + vec3f(.8, .92, 1.) * m * ss(.60, .8, s) * .45 + C.rgb * ss(.12, 0., abs(q - .86)) * .7; al = m * .85; }
    case 9: { let m = ss(1., .9, r); let n = fbm(u * 3. + vec2f(t * 2., -t * 3.)); c = C.rgb * m * (.08 + pow(saturate(r), 3.) * .95 + n * .18) + .9 * ss(.06, .0, abs(n - .48)) * m * .8; al = m * .35; }
    case 10: { c = lm(w.xz) * vec3f(1., .92, .8) * C.rgb * step(r, 1.) * C.a * C.a * .30; }
    case 11: { if (r > 1.) { discard; } let g = glass(u * .93); let fl = .85 + .15 * bnd(fbm(u * 3. + vec2f(G.t * .05, 0.)), 3.); c = g.rgb * g.a * C.rgb * 1.15 * fl + g.rgb * g.a * pow(max(0., 1. - r), 2.) * .5; al = 1.; if (r > .915) { let L = lm(w.xz + vec2f(0, .5)); c = vec3f(.50, .32, .10) * (L * (.6 + .5 * u.y + .35 * step(.5, fract(atan2(u.y, u.x) * 2.5465))) + .03); } }
    case 12: { let ra = .55 + .45 * step(.42, vn(vec2f(u.x * 5. + 3., G.t * .12))); let m = (1. - abs(u.x)) * (1. - (u.y * .5 + .5) * .75) * ra; c = C.rgb * max(floor(m * 5. + .5 + by4()) / 5., 0.) * .085; }
    case 13: { // nimbo: un rayo por vela encendida, como en las coronas de los santos
      let an = atan2(u.x, u.y) / 2.42; let li = C.a; let full = step(14.5, li); let au = C.rgb * (1. + full * (.25 + .15 * sin(G.t * 5.)));
      if (abs(r - .43) < .045) { c = au * (.55 + .45 * step(.5, fract(an * 12.))) * step(.5, li); al = step(.5, li); } else if (abs(r - .33) < .022) { c = au * .5 * step(.5, li); al = step(.5, li) * .8; }
      else if (abs(an) < 1. && r > .50) { let s = (an * .5 + .5) * 15.; let id = floor(s); let f = abs(fract(s) - .5) * 2.; let ln = select(.76, .98, md(id, 2.) < .5); if (id + .5 < li && r < ln && f < mix(.80, .16, (r - .50) / (ln - .50))) { c = au * select(.85, 1.25, r < .60) * select(.75, 1.25, f < .35); al = 1.; } }
      c += C.rgb * max(0., 1. - r) * .10 * min(li / 6., 1.);
    }
    default: {}
  }
  if (al < .004 && dot(c, c) < .00002) { discard; } return vec4f(c, al);
}

// ── bruma con volumen: se marcha por el aire entre la cámara y lo que haya detrás, recogiendo la luz de cada tramo
override STEPS: i32 = 8;
@fragment fn fogF(i: VUv) -> @location(0) vec4f {
  FC = i.pos.xy; let nd = i.v * vec2f(2, -2) + vec2f(-1, 1); let z = textureLoad(tDepth, vec2i(FC), 0);
  // la columna de aire: dirección del rayo según la cámara y tope en la superficie pintada
  let f = -cross(G.right, G.up); let tn = .100335; let rd = normalize(f + G.right * nd.x * tn * G.res.x / G.res.y + G.up * nd.y * tn);
  let y1 = 1.9; let t0 = (y1 - G.eye.y) / rd.y; var t1 = (.02 - G.eye.y) / rd.y;
  let dist = linearDepth(z) / max(dot(rd, f), .001); t1 = min(t1, dist); if (t1 <= t0) { return vec4f(0); }
  let st = (t1 - t0) / f32(STEPS); let wd = vec2f(G.t * .22, -G.t * .13); var c = vec3f(0); var T = 1.; let j = by4() + .5;
  for (var k = 0; k < STEPS; k++) {
    let p = G.eye + rd * (t0 + (f32(k) + j) * st); let hy = ss(1.9, .1, p.y);
    var d = ss(.50, .86, vn(p.xz * .48 + wd + p.y * .5) * .62 + vn(p.xz * 1.35 - wd * 1.6 + p.y * 1.1) * .38);
    for (var q = 0; q < i32(G.post.w); q++) { let v = G.ww[q]; let e = (length(p.xz - v.xy) - v.z) / .8; d = max(0., d - exp(-e * e) * v.w * 1.5 - ss(v.z, v.z * .4, length(p.xz - v.xy)) * v.w * .8); } // el estallido abre la niebla
    let hd = length(p.xz - G.hero.xz); let de = d * hy * (.55 + .45 * ss(.2, 1.2, hd)) * st;
    if (de < .0005) { continue; } // donde no hay bruma no se lee la luz
    let L = lm(p.xz) * (1. - .8 * sh1(p.xz) * ss(1.9, .3, p.y));
    let sh = .5 + .5 * step(.46, vn(vec2f((p.x * .62 + p.z * .36 + p.y * .75) + G.t * .02, 7.))); // haces inclinados
    c += T * de * (G.fog * (L * .50 * sh + .003)); T *= exp(-de * .10);
  }
  return vec4f(c, 1. - T);
}
fn linearDepth(z: f32) -> f32 { let n = G.old.w; let f = G.lmr.w; return n * f / (f - z * (f - n)); }

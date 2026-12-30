// Baldosas horneadas a la densidad exacta de la pantalla: un téxel, un píxel.
override WALL: bool = false;
struct Tile { h: f32, em: f32, col: vec3f }
fn pn(p: vec2f, r: f32) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3. - 2. * f); let R = vec2f(r);
  return mix(mix(h21(md2(i, R)), h21(md2(i + vec2f(1, 0), R)), f.x), mix(h21(md2(i + vec2f(0, 1), R)), h21(md2(i + 1., R)), f.x), f.y);
}
fn pf(u: vec2f, r0: f32) -> f32 { var r = r0; var a = .5; var s = 0.; for (var i = 0; i < 5; i++) { s += a * pn(u * r, r); r *= 2.; a *= .5; } return s; }
// voronoi periódico: distancia al borde, identidad de la celda y distancia al centro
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
// sillares desplazados
fn brick(u: vec2f, n: vec2f, off: f32) -> vec2f {
  var p = u * n; p.x += off * md(floor(p.y), 2.); let i = floor(p); let f = fract(p); let e = min(f, 1. - f) / n * max(n.x, n.y);
  return vec2f(min(e.x, e.y), h21(md2(i, n) + 7.));
}
fn vein(u: vec2f, r: f32) -> f32 { return 1. - abs(pf(u, r) * 2. - 1.); }

fn wallTile(u: vec2f, B: i32, n: f32, n2: f32) -> Tile {
  var h: f32; var em = 0.; var col: vec3f;
  if (B == 1) { // osario: cráneos apilados
    var P = u * 8.; let rw = floor(P.y); P.x += .5 * md(rw, 2.); let id = md2(vec2f(floor(P.x), rw), vec2f(8)); let k = h21(id + 3.);
    var c = fract(P) - .5; c += (h22(id + 9.) - .5) * .12; let tl = (k - .5) * .5; c = mat2x2f(cos(tl), sin(tl), -sin(tl), cos(tl)) * c; c *= .90 + .22 * h21(id + 1.);
    let cr = length(c * vec2f(1.08, 1.) + vec2f(0, .07)); let jaw = length((c - vec2f(0, .24)) * vec2f(1.5, 1.25));
    let dm = max(ss(.47, .12, cr), ss(.34, .05, jaw) * .8); let ey = ss(.115, .075, length((vec2f(abs(c.x), c.y) - vec2f(.155, .045)) * vec2f(1., 1.12)));
    let no = ss(.055, .03, length((c - vec2f(0, .185)) * vec2f(1.3, .8)));
    let te = ss(.02, .0, abs(fract(c.x * 13.) - .5) - .36) * step(abs(c.x), .15) * step(.26, c.y) * step(c.y, .37); let ho = max(max(ey, no), te * .6);
    h = dm * (1. - ho * .85) + n * .14;
    col = mix(vec3f(.05), mix(vec3f(.30, .27, .22), vec3f(.52, .48, .40), k * .6 + n * .5), ss(.05, .45, dm)); col *= 1. - ho * .9;
    col = mix(col, vec3f(.50, .55, .58), ss(.60, .78, pf(u + .4, 6.)) * .45);
  } else if (B == 3) { // jardín: sillería comida por las raíces
    let q = brick(u, vec2f(5, 8), .5); h = ss(.0, .16, q.x) * .5 + q.y * .2 + n * .4; col = mix(vec3f(.15, .14, .12), vec3f(.27, .25, .21), q.y * .6 + n * .5);
    let rt = max(ss(.86, .97, vein(u + .11, 4.)), ss(.90, .98, vein(u + .63, 7.)) * .8);
    h = mix(h, 1.05 + n2 * .3, rt); col = mix(col, mix(vec3f(.13, .09, .06), vec3f(.26, .19, .13), n2), rt); col = mix(col, vec3f(.11, .13, .07), ss(.52, .7, n) * .6 * (1. - rt));
  } else if (B == 4) { // vacío: piedra negra con vetas de oro
    let q = brick(u, vec2f(2, 4), .5); h = ss(0., .05, q.x) * .6 + n * .06; col = mix(vec3f(.045, .043, .052), vec3f(.10, .095, .11), q.y * .6 + n * .5);
    col = mix(col, vec3f(.42, .32, .17), ss(.965, .99, vein(u + .3, 5.)) * .8); let fr = ss(.02, .0, abs(q.x - .10));
    col = mix(col, vec3f(.46, .34, .17), fr * step(.45, q.y) * (.4 + n2)); h -= fr * .1; em = fr * step(.93, q.y) * .25;
  } else if (B == 2) { // fragua: planchas remachadas
    let q = brick(u, vec2f(4, 4), .5); let ri = ss(.16, .10, length(fract(u * 16.) - .5)) * ss(.10, .07, q.x) * step(.03, q.x);
    h = ss(0., .035, q.x) * .5 + ri * .35 + n * .16; let ru = ss(.42, .68, n + n2 * .25); col = mix(vec3f(.085, .082, .085), vec3f(.17, .16, .16), n2 + q.y * .3);
    col = mix(col, mix(vec3f(.105, .058, .036), vec3f(.18, .105, .066), n2), ru * .7); em = ss(.018, .0, q.x) * ss(.60, .74, pf(u + .2, 3.));
  } else {
    let q = brick(u, vec2f(4, 8), .5); h = ss(.0, .13, q.x) * .6 + q.y * .22 + n * .45; col = mix(vec3f(.13, .125, .12), vec3f(.29, .27, .24), q.y * .75 + n * .35);
    col *= .55 + .8 * n2; col = mix(col, vec3f(.045, .042, .04), ss(.55, .75, pf(u + .7, 6.)) * .7);
  }
  return Tile(h, em, col);
}
fn floorTile(u: vec2f, B: i32, n: f32, n2: f32) -> Tile {
  var h: f32; var em = 0.; var col: vec3f;
  if (B == 1) {
    let q = vor(u, 6., .95); let k = vor(u + .13, 19., 1.); h = ss(.0, .05, q.x) * .35 + q.y * .2 + n * .35 + ss(0., .05, k.x) * .04;
    col = mix(vec3f(.13, .145, .155), vec3f(.33, .35, .36), n * .8 + q.y * .3); col = mix(col, vec3f(.12, .10, .075), ss(.50, .72, pf(u + .8, 5.)) * .75); col = mix(col, vec3f(.52, .55, .57), ss(.60, .76, n) * .35);
    // solería de cubos en trampantojo: tres mármoles y ningún relieve de verdad; donde está gastada asoma la losa
    let r = vec2f(1., 1.75); let z = u * 7.; let A = md2(z, r) - r * .5; let Q = md2(z - r * .5, r) - r * .5; let g = select(Q, A, dot(A, A) < dot(Q, Q));
    let s = md(atan2(g.y, g.x) + .5236, TAU) / 2.0944; let fs = fract(s); let id = md2(z - g + .01, vec2f(7));
    let e2 = min(.5 - max(abs(g.x), dot(abs(g), vec2f(.5, .866))), length(g) * sin(min(min(fs, 1. - fs) * 2.0944, 1.57))); let kw = h21(floor(id * 4.) + floor(s) * 7.);
    let wr = ss(.50, .54, pf(u + .21, 4.) + n2 * .10); var mc = select(select(vec3f(.37, .355, .32), vec3f(.145, .18, .225), s < 2.), vec3f(.060, .066, .082), s < 1.);
    mc *= .72 + .35 * kw + .35 * (n - .5); mc = mix(mc, mc * 1.6 + .02, ss(.90, .97, vein(u + .77, 6.)) * .6);
    col = mix(col, mix(vec3f(.05, .045, .04), mc, ss(.008, .035, e2)), wr); h = mix(h, ss(.0, .03, e2) * .42 + kw * .10 + n * .10, wr);
  } else if (B == 2) {
    let q = brick(u, vec2f(4, 4), .5); let ri = ss(.17, .10, length(fract(u * 16.) - .5)) * ss(.12, .085, q.x) * step(.035, q.x);
    h = ss(.0, .03, q.x) * .5 + ri * .35 + n * .18 + n2 * .08; let ru = ss(.40, .66, n + n2 * .22); col = mix(vec3f(.075, .072, .075), vec3f(.17, .16, .155), n2 + q.y * .35);
    col = mix(col, mix(vec3f(.095, .054, .034), vec3f(.175, .105, .068), n2), ru * .7); em = ss(.020, .0, q.x) * ss(.56, .70, pf(u + .61, 3.));
  } else if (B == 3) {
    let q = vor(u, 12., .85); let mu = ss(.40, .62, pf(u + .2, 5.)); h = ss(.0, .2, q.x) * .55 + q.y * .2 + n * .2; col = mix(vec3f(.15, .14, .12), vec3f(.28, .26, .22), q.y);
    col = mix(col, mix(vec3f(.075, .06, .045), vec3f(.15, .12, .085), n2), mu * .9); h = mix(h, .35 + n2 * .25, mu * .85);
    let rt = max(ss(.90, .985, vein(u + .11, 5.)), ss(.93, .99, vein(u + .63, 9.)) * .7); h = mix(h, 1. + n2 * .35, rt); col = mix(col, mix(vec3f(.12, .085, .055), vec3f(.25, .185, .125), n2), rt);
  } else if (B == 4) {
    let q = brick(u, vec2f(4, 4), 0.); let c = fract(u * 4.) - .5; let r = length(c); let a = atan2(c.y, c.x); let st = min(abs(r - .30 - .07 * cos(a * 8.)), abs(r - .15));
    h = ss(0., .03, q.x) * .5 + n * .05; col = mix(vec3f(.040, .038, .046), vec3f(.095, .09, .105), n + q.y * .35); col = mix(col, vec3f(.20, .19, .20), ss(.95, .99, vein(u + .4, 5.)) * .6);
    let ins = ss(.016, .004, st) * step(.35, q.y) * ss(.35, .6, pf(u + .9, 7.)); col = mix(col, vec3f(.50, .36, .17), ins); em = ins * step(.93, q.y) * .2; h -= ins * .1;
  } else {
    let q = brick(u, vec2f(6, 6), .5); let k = vor(u, 9., 1.); let cr = ss(.025, .0, k.x) * step(.45, k.y) * step(.3, q.y); h = ss(.0, .07, q.x) * .5 + q.y * .26 + n * .38 - cr * .35;
    col = mix(vec3f(.12, .115, .11), vec3f(.29, .27, .24), q.y * .7 + n * .4); col *= .5 + .85 * n2; col *= 1. - cr * .6;
    // algunas losas llevan una estrella de pórfido, hueso y latón
    var P = u * 6.; let rw = floor(P.y); P.x += .5 * md(rw, 2.); let z = fract(P) - .5; let id = md2(vec2f(floor(P.x), rw), vec2f(6));
    let st = min((abs(z.x) + abs(z.y)) * .75, max(abs(z.x), abs(z.y)));
    if (h21(id + 31.) > .87 && st < .30) {
      let br = vec3f(.50, .34, .13); let m = select(select(select(vec3f(.40, .37, .30), br, st > .145), vec3f(.27, .055, .05), st > .17), br, st > .27);
      col = mix(col, m * (.75 + .5 * n2), .92 * (1. - cr * .7)); h = mix(h, .62 + n * .10, .8);
    }
    col = mix(col, vec3f(.05, .045, .042), ss(.52, .74, pf(u + .7, 5.)) * .75);
  }
  return Tile(h, em, col);
}
fn tile(u: vec2f) -> Tile {
  let B = i32(G.biome); let n = pf(u, 8.); let n2 = pf(u + .37, 24.);
  if (WALL) { return wallTile(u, B, n, n2); } return floorTile(u, B, n, n2);
}
struct MRT { @location(0) a: vec4f, @location(1) b: vec4f }
@fragment fn bake(i: VUv) -> MRT {
  let d = vec2f(dpdx(i.v.x), dpdy(i.v.y)); let T = tile(i.v); let h = T.h; var c = T.col;
  let hx = tile(i.v + vec2f(d.x, 0)).h; let hy = tile(i.v + vec2f(0, d.y)).h; let hz = tile(i.v - vec2f(0, d.y)).h;
  // el volumen se pinta en la propia baldosa: arista clara arriba, sombra abajo, y pocos tonos por piedra
  let l = max(lum(c), 1e-4); let sh = (hx - h) * .8 + (hy - h) * 1.5 - max(hz - h, 0.) * .4;
  var tn = sqrt(l) * (.70 + .42 * saturate(h)) * (1. + clamp(sh * 2.6, -.55, .75)); tn = max(floor(tn * 13. + .5 + bayer(vec2i(i.pos.xy)) * .30), 1.) / 13.;
  c *= tn * tn / l; c *= mix(vec3f(.80, .90, 1.30), vec3f(1.12, 1., .84), ss(.12, .50, tn)); c = mix(vec3f(lum(c)), c, .8);
  let n = normalize(vec3f(clamp(vec2f(h - hx, h - hy) * 2.2, vec2f(-1), vec2f(1)), 1.));
  return MRT(vec4f(sqrt(c), saturate(T.em)), vec4f(n.xy * .5 + .5, saturate(h), 1.));
}

// La intro: cinco esculturas de distancias a la luz de una vela. Cada cuadro se compila por separado con S.
struct U { r: vec4f, k: vec4f, c: vec4f } // ancho, alto, tiempo, fotograma · encuadre, mano, prendido, - · color del hábito
@group(0) @binding(0) var<uniform> u: U;
override S: i32 = 0;
const PI2 = 6.2831853;
const CT = 1.17; // donde acaba la vela del último cuadro
fn md(a: f32, b: f32) -> f32 { return a - b * floor(a / b); }
fn h2(p: vec2f) -> f32 { var q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vn(p: vec2f) -> f32 { let i = floor(p); var f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2f(1, 0)), f.x), mix(h2(i + vec2f(0, 1)), h2(i + 1.), f.x), f.y); }
fn fbm(q: vec2f) -> f32 { var p = q; var a = .5; var s = 0.; for (var i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
fn sm(a: f32, b: f32, v: f32) -> f32 { let t = clamp((v - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn el(p: vec3f, r: vec3f) -> f32 { let k = length(p / r); return k * (k - 1.) / max(length(p / (r * r)), 1e-5); }
fn cap(p: vec3f, a: vec3f, b: vec3f, r: f32, s: f32) -> f32 { let q = p - a; let d = b - a; let t = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * t) - mix(r, s, t); }
fn cyl(p: vec3f, r: f32, a: f32, b: f32) -> f32 { let d = vec2f(length(p.xz) - r, abs(p.y - (a + b) * .5) - (b - a) * .5); return min(max(d.x, d.y), 0.) + length(max(d, vec2f(0))); }
fn su(a: f32, b: f32, k: f32) -> f32 { let x = max(k - abs(a - b), 0.) / k; return min(a, b) - x * x * k * .25; }
fn cut(a: f32, b: f32, k: f32) -> f32 { return -su(-a, b, k); }
fn rot(v: vec2f, a: f32) -> vec2f { let s = sin(a); let c = cos(a); return v * mat2x2f(c, -s, s, c); }
fn mn(a: vec2f, d: f32, m: f32) -> vec2f { return select(a, vec2f(d, m), d < a.x); }
// 1 hueso 2 oro 4 paño 5 piedra 6 cera 7 hábito 8 gema 9 ojo 10 piel 11 noche

// ── un hermano, con los pies en el origen y mirando a +z
fn monk(p: vec3f, sw: f32) -> vec2f {
  let y = clamp(p.y / 1.38, 0., 1.); let a = atan2(p.x, p.z); let q = vec3f(abs(p.x), p.yz);
  let B = length(vec2f(length(p.xz), max(0., abs(p.y - .95) - .8))) - .62; if (B > .3) { return vec2f(B, 7.); }
  // el paño cae en pliegues que se abren hacia abajo
  let fo = (.026 * sin(a * 9. + 2. + sw) + .016 * sin(a * 17. + p.y * 3.)) * (1.05 - y);
  var d = (length(vec2f(p.x, p.z * 1.18 - sw * .05 * (1. - y))) - mix(.43, .15, pow(y, .72)) - fo) * .72; d = max(max(d, p.y - 1.36), -p.y);
  d = su(d, el(p - vec3f(0, 1.20, -.01), vec3f(.33, .17, .19)), .12);
  // esclavina
  d = su(d, max(abs((length(vec2f(p.x, p.z * 1.12)) - mix(.385, .15, sm(1.10, 1.44, p.y)) - .012 * sin(a * 13.)) * .7) - .014, max(1.09 + .05 * cos(a * 2.) - p.y, p.y - 1.44)), .012);
  var hd = el(p - vec3f(0, 1.53, -.02), vec3f(.175, .215, .20)); hd = su(hd, cap(p, vec3f(0, 1.68, -.06), vec3f(0, 1.83, -.17), .075, .012), .10);
  hd = cut(hd, el(p - vec3f(0, 1.50, .10), vec3f(.108, .150, .19)), .02); d = su(d, hd, .05);
  var m = su(cap(q, vec3f(.25, 1.18, .02), vec3f(.27, .90, .16), .080, .092), cap(q, vec3f(.27, .90, .16), vec3f(.085, .985, .385), .085, .098), .04);
  m = cut(m, cap(q, vec3f(.09, .995, .40), vec3f(.03, 1.01, .52), .055, .055), .02);
  m += .010 * sin(p.x * 40. + p.y * 26.) * sm(.1, .2, q.x); var r = vec2f(su(d, m, .02), 7.);
  // manos entrelazadas alrededor de la vela
  var g = 1e3; for (var i = 0; i < 4; i++) { let f = f32(i); g = min(g, cap(q, vec3f(.055, .965 + .030 * f, .425), vec3f(.012, .960 + .030 * f, .505), .021, .017)); }
  g = su(g, el(q - vec3f(.055, 1.00, .405), vec3f(.042, .062, .055)), .03); r = mn(r, g, 10.);
  r = mn(r, cyl(p - vec3f(0, 0, .465), select(.027, .034, S == 3), .88, select(1.30, CT, S == 3)), 6.);
  r = mn(r, (length(vec2f(length(vec2f(p.x, p.z * 1.18)) - .262, p.y - .84)) - .020) * .8, 1.);
  return r;
}
fn brick(a: vec2f, s: vec2f) -> f32 { let r = floor(a.y / s.y); let f = abs(fract(vec2f(a.x / s.x + .5 * md(r, 2.), a.y / s.y)) - .5) * s; return sm(.0, .035, min(s.x * .5 - f.x, s.y * .5 - f.y)); }
fn tone(a: vec2f, s: vec2f) -> f32 { let r = floor(a.y / s.y); return h2(vec2f(floor(a.x / s.x + .5 * md(r, 2.)), r)); }

// ── 0: la escalera y la procesión que baja hacia ti
const D = vec2f(.60, .80);
const GAP = 1.42;
fn walk() -> f32 { return u.r.z * .50; }
fn sk(k: f32) -> f32 { return k * GAP + walk(); }
fn yk(s: f32) -> f32 { let f = s / .62; let i = floor(f); return -.33 * (i + sm(.55, 1., f - i)); }
fn on(k: f32) -> f32 { return .93 + .14 * vn(vec2f(u.r.w * .8, k * 7.)); }
fn map0(P: vec3f) -> vec2f {
  let s = dot(P.xz, D); let c = dot(P.xz, vec2f(-D.y, D.x)); var r = vec2f(1e3, 5.);
  let i = floor(s / .62); for (var j = -1.; j < 2.; j += 1.) { let b = vec3f(abs(s - (i + j + .5) * .62) - .31, P.y + .33 * (i + j) , abs(c) - 1.15); r = mn(r, length(max(b, vec3f(0))) + min(max(b.x, max(b.y, b.z)), 0.) - .012, 5.); }
  // muro del fondo con nichos que bajan con la escalera
  let slope = P.y + .532 * s; let w = 2.84; let e = s - w * floor(s / w + .5); var wl = c + 1.15; let ar = vec2f(e, max(slope - 1.75, 0.)); wl = cut(wl, max(length(ar) - .52, max(.55 - slope, -c - 1.62)), .05);
  wl += .018 * (1. - brick(vec2f(s, P.y), vec2f(.74, .34))) + .012 * vn(vec2f(s, P.y) * 5.); r = mn(r, wl * .85, 5.);
  r = mn(r, (length(vec2f(length(ar) - .60, c + 1.13)) - .05) * .9 + step(slope, .55), 5.);
  let k = floor((s - walk()) / GAP + .5); let l = s - sk(k); r = mn(r, monk(vec3f(-c + .02 * sin(sk(k) * 5.), P.y - yk(sk(k)), l), sin(sk(k) * 10.13)).x * .9, -1.);
  if (r.y < 0.) { r.y = monk(vec3f(-c + .02 * sin(sk(k) * 5.), P.y - yk(sk(k)), l), sin(sk(k) * 10.13)).y; }
  return r;
}
fn lk(k: f32) -> vec3f { let s = sk(k) + .465; return vec3f(D.x * s, yk(sk(k)) + 1.37, D.y * s); }

// ── 1: el Matacandelas. Una campana por cabeza y, por cuerpo, la cera de todas las velas que ha apagado
const F1 = vec3f(-.78, .30, .62);
const BD = vec3f(-.690, -.500, .523); // hacia dónde mira la campana
const BC = vec3f(1.20, 1.12, -.86); // su corona
const EY = BC + BD * .93; // el ojo, dentro
fn bell(P: vec3f) -> vec2f {
  let v = P - BC; let h = dot(v, BD); let c = v - BD * h; let l = length(c); let B = length(v - BD * .6) - 1.25; if (B > .3) { return vec2f(B, 2.); }
  let w = .50 + .05 * h + .34 * sm(.55, 1.30, h) * sm(.2, 1.3, h); var o = max((l - w) * .80, h - 1.28); o = max(o, .34 - h); o = min(o, el(vec3f(l, h - .36, 0.), vec3f(.515, .40, .515)));
  let t = max((l - w + .075) * .80, .30 - h); o = max(o, -t);
  // cordones, y una grieta que nadie soldó
  o = min(o, (length(vec2f(l - w - .005, h - .46)) - .030) * .9); o = min(o, (length(vec2f(l - w - .005, h - .56)) - .018) * .9); o = min(o, (length(vec2f(l - w - .01, h - 1.02)) - .026) * .9); o = min(o, (length(vec2f(l - w + .03, h - 1.27)) - .055) * .9);
  let up = normalize(cross(BD, vec3f(1., 0., .2))); let sd = cross(BD, up); let a = atan2(dot(c, sd), dot(c, up)); o = max(o, .020 * sm(.55, 1.2, h) + .004 - abs(a - 1.62 - .10 * sin(h * 17.) - .05 * sin(h * 41.)) * l - step(h, .62));
  o -= .010 * sm(.60, .66, h) * sm(.96, .90, h) * sm(.42, .52, vn(vec2f(a * 9., h * 13.)));
  return vec2f(o, select(2., 16., (l - w + .04 < 0. && h < 1.262) && h > .1));
}
// los cabos que le han quedado clavados en el lomo, y su altura
fn stub(i: f32) -> vec4f { let x = .64 + .20 * i; let w = .30 + .52 * fract(i * .618); let v = (x - 1.55) / 1.62; return vec4f(x, -1.50 + 1.32 * sqrt(max(1. - v * v - w * w, 0.)), -1.05 + .84 * w, .20 + .34 * fract(i * .382 + .3)); }
fn map1(P: vec3f) -> vec2f {
  let o = u.k.y; let F = F1; var r = bell(P);
  { let e = length(P - EY) - .385; r = mn(r, e, 13.); }
  // cuello y lomo: cera que ha ido cayendo y cuajando en regueros
  let dr = .050 * abs(sin(P.x * 7. + 1.7 * sin(P.y * 2.3))) + .022 * sin(P.x * 19. + 2. * sin(P.y * 5.)); var d = (el(P - vec3f(1.55, -1.42, -1.05), vec3f(1.62, 1.32, .84)) - dr) * .62;
  d = su(d, cap(P, BC + BD * .05, vec3f(1.75, -.10, -1.35), .30, .52) - .018 * sin(P.y * 24. + P.x * 9.), .28);
  if (d < .7) { let n = floor((P.x - .64) / .20 + .5); for (var i = -1.; i < 2.; i += 1.) { let q = stub(clamp(n + i, 0., 11.)); let b = q.xyz; let t = b + vec3f(.10 * sin(q.x * 9.), q.w, .05); d = su(d, cap(P, b - vec3f(0, .10, 0), t, .105, .060) * .9, .07); r = mn(r, cap(P, t, t + vec3f(.012, .080, 0), .014, .010), 15.); } } else { d = d - .35; }
  // el cordón de la hermandad, al cuello
  { let a = BC + vec3f(.17, -.02, -.10); let n = normalize(vec3f(.62, -.62, -.30)); let v = P - a - n * .10; let h = dot(v, n); let l = length(v - n * h); r = mn(r, (length(vec2f(l - .40, h)) - .048 + .012 * sin(atan2(v.y, v.z) * 22.)) * .8, 4.); r = mn(r, cap(P, a + vec3f(-.12, -.42, .30), a + vec3f(-.16, -1.02 , .52), .036, .042) * .9, 4.); r = mn(r, el(P - a - vec3f(-.16, -1.10, .54), vec3f(.075, .12, .075)), 4.); }
  // cirio en su candelero
  let c = P - vec3f(F.x, 0, F.z); r = mn(r, cyl(c, .088 + .012 * sin(P.y * 3.), -.95, F.y - .09) - .008, 6.); r = mn(r, cap(vec3f(c.x - .085, c.y, c.z - .03), vec3f(0, F.y - .12, 0), vec3f(0, F.y - .42, 0), .020, .030), 6.); r = mn(r, cap(vec3f(c.x + .05, c.y, c.z - .075), vec3f(0, F.y - .12, 0), vec3f(0, F.y - .62, 0), .016, .028), 6.);
  { var g = el(c + vec3f(0, .97, 0), vec3f(.24, .05, .24)); g = min(g, el(c + vec3f(0, 1.12, 0), vec3f(.10, .10, .10))); g = min(g, el(c + vec3f(0, 1.32, 0), vec3f(.15, .07, .15))); g = min(g, cyl(c, .055, -2.2, -1.)); g = min(g, el(c + vec3f(0, 1.62, 0), vec3f(.12, .16, .12))); r = mn(r, g * .9, 2.); }
  // un brazo demasiado largo, de cera, que dobla en la muñeca y cae sobre la llama
  let H = F + vec3f(.33, .31 + .42 * o, .02); let E = vec3f(.46, -.66 + .10 * o, .62); let q = P - F;
  var g = su(cap(P, H + vec3f(.05, -.03, 0.), E, .050, .098), cap(P, E, vec3f(1.45, -.86, -.25), .100, .20), .07) - .010 * sin(P.y * 21. + P.x * 13.);
  if (min(g, length(P - H) - .35) < .35) {
    for (var i = 0; i < 5; i++) { let f = (f32(i) + .6) / 5.4; let b = mix(H, E, f); let l = .10 + .16 * h2(vec2f(f32(i), 4.)); g = su(g, cap(P, b - vec3f(0, .04, -.02), b - vec3f(0, .04 + l, -.03), .020, .030), .05); }
    g = su(g, el(P - H, vec3f(.105, .070, .100)), .06);
    for (var i = 0; i < 4; i++) { let f = f32(i) - 1.5; let k = vec3f(.13 - .012 * f * f, .315 + .36 * o, f * .066 * (1. + .35 * o)); let m = vec3f(-.075 - .04 * o, .275 + .33 * o, f * .076 * (1. + .7 * o)); let n = vec3f(-.135 - .10 * o, .13 + .27 * o, f * .062 * (1. + 1.2 * o)); let t = vec3f(-.05 - .17 * o, .015 + .21 * o, f * .036 * (1. + 2.6 * o));
      g = su(g, min(cap(q, H - F, k, .042, .036), min(cap(q, k, m, .036, .031), min(cap(q, m, n, .031, .027), cap(q, n, t, .027, .012)))), .018); }
    { let k = vec3f(.20, .20 + .34 * o, .15); let t = vec3f(.045 + .05 * o, .03 + .24 * o, .085 + .10 * o); g = su(g, min(cap(q, H - F, k, .044, .037), cap(q, k, t, .035, .014)), .02); }
  } else { g -= .10; }
  d = su(d, g, .06);
  return mn(r, d, 14.);
}

// ── 2: la vela que vuelve sola
fn climb() -> f32 { return clamp(u.r.z * 1.75 - .2, 0., 9.4); }
// en el agua, quien la lleva va por el borde, para que se le vea entero
fn cpos(who: bool) -> vec3f { let s = climb(); let i = floor(s); let f = s - i; let k = sm(.35, .95, f); return vec3f(-2.45 + (i + k) * .50, (min(i, 9.) + select(0., k, i < 9.)) * .17 + .05 * sin(k * 3.14), select(-.27, .20, who)); }
fn map2(P: vec3f, who: bool) -> vec2f {
  var r = vec2f(1e3, 5.); let i = clamp(floor((P.x + 2.2) / .50) + 1., 0., 9.);
  for (var j = -1.; j < 2.; j += 1.) { let n = clamp(i + j, 0., 9.); let x0 = -2.2 + (n - 1.) * .50; let x1 = select(x0 + .50, 9., n > 8.5); if (n > .5) { let b = vec3f(abs(P.x - (x0 + x1) * .5) - (x1 - x0) * .5, P.y - n * .17, abs(P.z + .75) - .75); r = mn(r, length(max(b, vec3f(0))) + min(max(b.x, max(b.y, b.z)), 0.) - .012, 5.); } }
  // muro, pilastras y el arco por donde entra la noche
  let A = vec2f(P.x - 3.15, P.y - 1.53); let ar = length(vec2f(A.x, max(A.y - .80, 0.))); var w = P.z + 1.5; w = max(cut(w, max(ar - .78, -A.y), .04), -P.z - 1.85); w += .02 * (1. - brick(P.xy, vec2f(.78, .36))) + .014 * vn(P.xy * 4.); r = mn(r, w * .85, 5.);
  r = mn(r, (length(vec2f(ar - .88, P.z + 1.44)) - .085) * .9 + step(A.y, 0.), 5.); r = mn(r, (length(vec2f(ar - .76, P.z + 1.42)) - .03) * .9 + step(A.y, 0.), 2.);
  let cx = md(P.x + 3.35, 2.45) - 1.225; if (P.x < 2.) { let q = vec3f(cx, P.y, P.z + 1.42); let t = atan2(q.x, q.z); r = mn(r, (length(q.xz) - .20 - .018 * cos(t * 10.)) * .85, 5.); r = mn(r, (length(vec2f(length(q.xz) - .23, md(P.y + .1, 3.55) - .4)) - .05) * .9, 5.); }
  if (who) { let c = cpos(true); let q = P - c; let m = monk(vec3f(-q.z, q.y, q.x) / .80, sin(climb() * 6.28)); r = mn(r, m.x * .75, m.y); }
  else { let c = cpos(false) + vec3f(.372, 0, 0); let q = P - c; r = mn(r, cyl(q, .042, .72, 1.05), 6.); r = mn(r, cap(q, vec3f(.036, 1.03, .015), vec3f(.040, .84, .018), .014, .020), 6.); }
  return r;
}

// ── 3: te toca a ti
fn map3(P: vec3f) -> vec2f {
  let b = .008 * sin(u.r.z * 1.6); let p = P - vec3f(0, b, 0); var r = monk(p, .0);
  // la cera ha corrido por los dedos y ha cuajado
  let q = p - vec3f(0, 0, .5); r = mn(r, su(cap(q, vec3f(-.034, 1.15, -.006), vec3f(-.046, .93, .030), .012, .017), su(cap(q, vec3f(.034, 1.13, .010), vec3f(.052, .88, .022), .011, .017), cap(q, vec3f(.006, 1.14, .034), vec3f(.004, .83, .045), .011, .016), .02), .02), 6.);
  let d = fract(u.r.z * .7); r = mn(r, el(q - vec3f(0, .82 - d * d * 1.3, .03), vec3f(.012, .022, .012)), 6.);
  r = mn(r, length(vec3f(abs(p.x) - .040, p.y - 1.525, p.z - .03)) - .009, 9.);
  if (P.z < -.6) { let k = floor(P.x / .86 + .5); if (k != 0.) { let m = monk(vec3f(P.x - k * .86, P.y + .10 - .14 * abs(k), P.z + 1.55 + .22 * abs(k)), k * 2.3); r = mn(r, m.x * .8, 12.); } else { r.x = min(r.x, .45); } }
  return r;
}
// ── 4: el pozo entero, con las mil luces bajando en espiral y el agua al fondo
const PR = 3.; const PP = 1.62; const PB = 10.6; const DA = .30;
fn gone(y: f32) -> f32 { return sm(-.5, .1, y + PB - u.k.y * (PB + 1.5)); } // se apagan de abajo arriba
fn pw() -> f32 { return u.r.z * .075; }
fn pk(k: f32) -> vec3f { let a = k * DA + pw(); return vec3f(cos(a) * (PR - .38), -PP * a / PI2 + .50, sin(a) * (PR - .38)); }
fn map4(P: vec3f) -> vec2f {
  let q = length(P.xz); var a = atan2(P.z, P.x); a = select(a, a + PI2, a < 0.); let f = P.y + PP * a / PI2; let n = floor(f / PP + .5); let y = f - n * PP; let th = a - n * PI2;
  let e = md(a, PI2 / 14.) - PI2 / 28.; let yn = md(f, PP); var w = PR - q; w = cut(w, max(length(vec2f(e * PR, max(yn - .72, 0.))) - .36, .16 - yn), .04);
  w += .03 * (1. - brick(vec2f(a * PR, P.y), vec2f(.673, .30))); var r = vec2f(max(w, q - PR - .45) * .8, 5.);
  let b = vec2f(abs(q - PR) - .72, abs(y + .10) - .10); r = mn(r, (length(max(b, vec2f(0))) + min(max(b.x, b.y), 0.) - .015) * .85, 5.);
  r = mn(r, (length(vec2f(q - PR + .70, y + .02)) - .045) * .85, 2.);
  let k = floor((th - pw()) / DA + .5); let m = vec3f((th - k * DA - pw()) * q, y, q - PR + .34); r = mn(r, su(cap(m, vec3f(0, .04, 0), vec3f(0, .36, 0), .125, .062), length(m - vec3f(0, .46, 0)) - .066, .04) * .8, 7.);
  return r;
}
fn lit4(p: vec3f, N: vec3f) -> vec3f {
  var a = atan2(p.z, p.x); a = select(a, a + PI2, a < 0.); let n = floor((p.y + PP * a / PI2) / PP); var E = 0.;
  for (var j = 0.; j < 2.; j += 1.) { let k = floor((a - (n + j) * PI2 - pw()) / DA + .5); for (var i = -1.; i < 2.; i += 1.) { if (k + i < 0.) { continue; } let F = pk(k + i); let l = F + vec3f(-F.x * .04, .08, -F.z * .04) - p; let d = dot(l, l); E += (max(dot(N, l) / sqrt(d), 0.) * .9 + .10) * gone(F.y) / (.06 + d * 5.2) * .125; } }
  return vec3f(1., .55, .21) * E;
}
fn lamps(ro: vec3f, rd: vec3f, t: f32) -> vec3f {
  var c = vec3f(0); let N = i32(PB / PP * PI2 / DA);
  for (var i = 0; i < N; i++) { let F = pk(f32(i)); let b = dot(F - ro, rd); if (b < .2 || F.y < -PB + .3) { continue; } let d = ro + rd * b - F; let r = dot(d, d); let w = max(.05, b * .0042); let o = gone(F.y) * (.8 + .4 * h2(vec2f(f32(i), u.r.w)));
    c += vec3f(1., .42, .11) * o * .0017 / (r + .010) * exp(-r * 5.); if (r < w * w && b < t + .15) { c += vec3f(2.4, 1.7, .7) * o; } }
  return c;
}
// lo que mira desde debajo del agua: los párpados se abren en el fondo y el reflejo de las velas le hace de iris
fn eye(w: vec2f, ta: f32, refl: vec3f) -> vec3f {
  let v = vec2f(-cos(ta) * w.x - sin(ta) * w.y, sin(ta) * w.x - cos(ta) * w.y) / 2.36; let q = vec2f(-v.x, v.y); let o = u.k.z; let l = length(q); let a = atan2(q.y, q.x);
  let lid = (1. - q.x * q.x * 1.08) * .74 * o; let d = lid - abs(q.y + .05 * (1. - o)); let out = refl * mix(1., .16, o) * (1. - .8 * sm(-.16, 0., d) * o);
  if (d < 0. || o < .02) { return out + vec3f(.9, .30, .07) * exp(d * 26.) * o * .30; }
  // esclerótica turbia, iris de fibras y pupila que se cierra al verte
  let pu = mix(.30, .115, sm(.55, 1., o)); let fib = vn(vec2f(a * 13., l * 5. - u.r.z * .3)) * .6 + vn(vec2f(a * 31. + 7., l * 9.)) * .4; let cold = u.k.y;
  var c = vec3f(.20, .13, .085) * (1.1 - l) * (.6 + .6 * fbm(q * 7.)); let veins = sm(.05, .0, abs(vn(q * vec2f(5., 13.) + 3.) - .5)); c = mix(c, vec3f(.30, .03, .02), veins * .55 * sm(.5, .9, l));
  if (l < .64) {
    let k = (l - pu) / (.64 - pu); let warm = mix(vec3f(1.5, .95, .30), vec3f(.75, .13, .03), sm(0., .85, k)); let ice = mix(vec3f(.62, .95, 1.15), vec3f(.05, .20, .48), sm(0., .85, k));
    c = mix(warm, ice, cold) * (.30 + 1.05 * fib * fib + .5 * exp(-k * 6.)) * sm(1.02, .80, k) + refl * .5; 
  }
  c *= sm(0., .20, d) * .85 + .15; if (l < pu) { c = vec3f(0.); } let g = q - vec2f(-.20, .20); if (dot(g, g) < .0042 && o > .5) { c = vec3f(1.6, 1.5, 1.3); }
  return c * mix(1., 1.15, cold);
}
fn map(P: vec3f, who: bool) -> vec2f { if (S == 4) { return map4(P); } if (S == 0) { return map0(P); } if (S == 1) { return map1(P); } if (S == 2) { return map2(P, who); } return map3(P); }
fn nor(p: vec3f, who: bool) -> vec3f { let e = vec2f(.0022, -.0022); return normalize(e.xyy * map(p + e.xyy, who).x + e.yyx * map(p + e.yyx, who).x + e.yxy * map(p + e.yxy, who).x + e.xxx * map(p + e.xxx, who).x); }
fn shade(p: vec3f, l: vec3f, who: bool) -> f32 {
  var d = l - p; let L = length(d); d /= L; var t = .05; var r = 1.;
  for (var i = 0; i < 26; i++) { let k = map(p + d * t, who).x; r = min(r, 9. * k / t); t += clamp(k, .03, .30); if (r < .01 || t > L - .13) { break; } }
  return clamp(r, 0., 1.);
}
struct Hit { c: vec3f, n: vec3f, t: f32 }
fn sky(rd: vec3f, uv: vec2f) -> vec3f {
  if (S == 2) { let m = rd.xy / -rd.z; return vec3f(.02, .035, .085) + m.y * .05; }
  if (S == 3) {
    return nimbus(uv, true);
  }
  return vec3f(.004, .005, .010);
}
fn nimbus(uv: vec2f, wall: bool) -> vec3f {
    // muro en penumbra y nimbo de quince rayos que prende uno a uno
    let q = uv; let r = length(q); let a = atan2(q.x, q.y); let T = PI2 / 15.; let id = floor(a / T + .5); let sa = a - T * id; let lit = step(md(id, 15.) + .5, u.k.z * 15.5);
    var c = select(vec3f(0), vec3f(.030, .022, .018), wall) * (.35 + .9 * fbm(q * 2.6 + 3.)) * (.55 + .45 * brick(q + 9., vec2f(.62, .30))) * (.5 + u.k.x * .9) * exp(-r * .55);
    c += vec3f(.55, .24, .06) * exp(-abs(r - .74) * 3.2) * .16 * u.k.z;
    let L = select(1.28, 1.56, md(id, 2.) < .5); let w = .085 * (1. - (r - .72) / (L - .72));
    if (r < L && r > .72 && abs(sa) * r < w) { let e = sa * r / w; c = mix(max(c, vec3f(.05, .025, .010) * select(0., 1., wall)), mix(vec3f(.42, .17, .03), vec3f(1.25, .74, .22), step(e, 0.)) * (1.25 - .35 * r), lit); }
    let e = abs(r - .72) / .045; if (e < 1.) { c = mix(max(c, vec3f(.06, .03, .012) * select(0., 1., wall)), vec3f(1.2, .70, .20) * (.35 + .75 * (1. - e)), u.k.z); }
    return c;
}
fn trace(ro: vec3f, rd: vec3f, uv: vec2f, who: bool, far: f32) -> Hit {
  var t = select(.6, .02, who && S == 2); var m = vec2f(0); var hit = false;
  for (var i = 0; i < 110; i++) { m = map(ro + rd * t, who); if (m.x < .0016 * t + .0004) { hit = true; break; } t += m.x * .88; if (t > far) { break; } }
  if (!hit) { return Hit(sky(rd, uv), vec3f(0, 0, 1), far); }
  let p = ro + rd * t; let N = nor(p, who); let id = m.y; let V = -rd; var A = vec3f(.5); var met = 0.;
  let gr = fbm(p.xy * 6. + p.z * 4.);
  if (id < 1.5) { A = mix(vec3f(.46, .32, .17), vec3f(.84, .72, .50), sm(.2, .75, gr)); }
  else if (id < 2.5) { A = vec3f(1., .62, .20); met = 1.; }
  else if (id < 4.5) { A = vec3f(.42, .022, .030) * (.7 + .6 * gr); }
  else if (id < 5.5) { var a = p.xy; if (S == 0) { a = vec2f(dot(p.xz, D), p.y); } if (S == 4) { a = vec2f(atan2(p.z, p.x) * PR, p.y); } A = vec3f(.33, .26, .20) * (.45 + .6 * gr + .45 * tone(a, select(vec2f(.78, .36), vec2f(.74, .34), S == 0))); }
  else if (id < 6.5) { A = vec3f(.88, .74, .50); }
  else if (id < 7.5) { A = u.c.rgb * (.75 + .5 * gr); }
  else if (id < 8.5) { A = vec3f(.75, .03, .05); }
  else if (id < 9.5) { return Hit(select(vec3f(1.6, 1.2, .8), vec3f(.7, 1.5, 2.4) * sm(.6, 0., u.k.x) , S == 1) * select(u.k.x, 1., S == 1), N, t); }
  else if (id == 16.) { A = vec3f(.022, .012, .007) * (.4 + 1.2 * gr); }
  else if (id == 14.) { A = mix(vec3f(.60, .43, .24), vec3f(.86, .70, .45), sm(.1, .9, gr)); }
  else if (id == 15.) { return Hit(vec3f(.012, .008, .006) + vec3f(1.9, .42, .06) * (1. - u.k.x) * step(2.25, u.r.z) * (.45 + .55 * vn(vec2f(p.x * 5., u.r.w * .35))), N, t); }
  else { A = vec3f(.66, .38, .22); }
  if (id == 12.) {
    // los que bajaron antes: solo se ven a la luz de tu nimbo
    let g = nimbus(uv, false); let l = vec3f(0, 1.5, -.7) - p; let k = max(dot(N, normalize(l)), 0.) / (.5 + dot(l, l) * .45) * u.k.z; let j = floor(p.x / .86 + .5); let f = (vec3f(p.x - j * .86, p.y + .10 - .14 * abs(j), p.z + 1.55 + .22 * abs(j)) - vec3f(0, 1.50, .10)) / vec3f(.112, .155, .20); let e = vec3f(.33, .19, .11) * step(1.03, length(f)) * (vec3f(1., .48, .17) * k * .62 + vec3f(.05, .09, .17) * pow(1. - max(dot(N, V), 0.), 2.) * u.k.z);
    return Hit(select(e + g * .06, g, max(g.r, g.g) > .30), N, t);
  }
  if (S == 3 && id == 7. && length((p - vec3f(0, 1.50, .10)) / vec3f(.112, .155, .20)) < 1.03) { return Hit(vec3f(.006, .003, .002), vec3f(0, 0, 1), 2.8); }
  if (id == 13.) {
    // el mismo ojo que esperaba en el fondo: abre cuando ya no queda luz
    let g = normalize(ro + vec3f(-.35, .02, 0) - EY); let x = normalize(cross(vec3f(0, 1, 0), g)); let y = cross(g, x); let q = vec2f(dot(N, x), dot(N, y)) * 1.02; let k = select(vec2f(0.), q, dot(N, g) > 0.); let op = sm(.45, 0., u.k.x) * sm(2.25, 2.9, u.r.z); let l = length(q); let a = atan2(q.y, q.x);
    let L = normalize(F1 - p); let wet = pow(max(dot(reflect(rd, N), L), 0.), 40.) * u.k.x; let d = (1. - q.x * q.x * .9) * .80 * op - abs(q.y); if (d < 0. || dot(N, g) <= 0.) { return Hit(vec3f(.007, .005, .005) * (1. + 1.5 * u.k.x * max(dot(N, L), 0.)) + vec3f(1., .6, .25) * wet * .22 + vec3f(.10, .28, .50) * exp(d * 14.) * op * .5, N, t); }
    let pu = mix(.34, .13, sm(.4, 1., op)); let fi = vn(vec2f(a * 13., l * 5.)) * .6 + vn(vec2f(a * 31. + 7., l * 9.)) * .4; var c = vec3f(.13, .12, .13) * (1.1 - l); if (l < .60) { let k = (l - pu) / (.60 - pu); c = mix(vec3f(.62, .95, 1.15), vec3f(.05, .20, .48), sm(0., .85, k)) * (.30 + 1.05 * fi * fi + .5 * exp(-k * 6.)) * sm(1.02, .80, k); if (l < pu) { c = vec3f(0.); } }
    if (length(q - vec2f(-.17, .19)) < .065) { c = vec3f(1.5); } return Hit(c * (sm(0., .16, d) * .85 + .15) * 1.15 * step(.001, op), N, t);
  }
  var ao = 1.; for (var i = 1; i < 5; i++) { let e = .035 * f32(i * i); ao -= (e - map(p + N * e, who).x) * (.62 / f32(i)); } ao = clamp(ao, 0., 1.);
  var E = vec3f(0); var Lm = vec3f(0, 1, 0); var key = 0.; let W = vec3f(1., .55, .21);
  if (S == 0) {
    let k0 = floor((dot(p.xz, D) - .465 - walk()) / GAP + .5);
    for (var j = -2.; j < 3.; j += 1.) { let l = lk(k0 + j) - p; let d2 = dot(l, l); let L = l / sqrt(d2); var w = max(dot(N, L), 0.) * on(k0 + j) * .95 / (.16 + d2 * 1.5); if (abs(j) < 1.5 && w > .015) { w *= shade(p + N * .012, lk(k0 + j), who); } E += W * w; if (abs(j) < .5) { Lm = L; key = w; } }
    E += vec3f(.05, .10, .22) * pow(1. - max(dot(N, V), 0.), 2.5) * max(N.y + .3, 0.) * .9 * ao;
  } else if (S == 4) {
    E = lit4(p, N) + vec3f(.05, .09, .17) * (max(N.y, 0.) + .15) * .55 * ao;
  } else if (S == 1) {
    let l = F1 - p; let d2 = dot(l, l); Lm = l / sqrt(d2); key = max(dot(N, Lm), 0.) / (.16 + d2 * .62) * 1.35 * u.k.x; if (key > .01) { key *= shade(p + N * .012, F1, who); } E += W * key;
    // la mano deja pasar algo de rojo mientras aplasta la llama
    if (id == 14.) { E += vec3f(1., .22, .04) * .05 / (.02 + d2 * 2.2) * u.k.x * (1. - u.k.y) * 1.4; }
    E += vec3f(.16, .34, .72) * (pow(1. - max(dot(N, V), 0.), 2.) * sm(-.1, .8, N.y - .35 * N.x) * (.42 + .75 * (1. - u.k.x)) + .05 * (1. - u.k.x)) * ao;
    E += vec3f(.004, .006, .012);
  } else if (S == 2) {
    let F = cpos(who) + vec3f(.372, 1.105, 0); let l = F - p; let d2 = dot(l, l); Lm = l / sqrt(d2); key = max(dot(N, Lm), 0.) / (.10 + d2 * .75) * select(1.15, 1.7, who); if (key > .01) { key *= shade(p + N * .012, F, who); } E += W * key;
    E += W * max(N.z, 0.) * select(.26, .55, who) / (.25 + d2 * .8) + W * max(N.y, 0.) * .05 / (.2 + d2);
    // luna por el arco
    let M = vec3f(3.05, 2.9, -1.9) - p; let q = normalize(vec3f(-.62, -.62, .48)); let o = p - vec3f(3.15, 2.5, -1.5); let ax = length(o - q * dot(o, q)); E += vec3f(.20, .42, .95) * max(dot(N, -q), 0.) * sm(.95, .55, ax) * step(0., dot(o, q)) * .9;
    E += vec3f(.045, .065, .13) * (.07 + .6 * exp(-dot(M, M) * .22)) * ao;
  } else {
    let F = vec3f(0, CT + .075, .465); let l = F - p; let d2 = dot(l, l); Lm = l / sqrt(d2); key = max(dot(N, Lm) * .92 + .08, 0.) / (.10 + d2 * 2.6) * .36 * u.k.x; if (key > .01) { key *= mix(.12, 1., shade(p + N * .012, F, who)); } E += W * key;
    E += vec3f(1.1, .58, .18) * pow(1. - max(dot(N, V), 0.), 2.4) * sm(-.3, .7, N.y + .4 * abs(N.x)) * .75 * u.k.z * ao + vec3f(.03, .05, .11) * pow(1. - max(dot(N, V), 0.), 2.) * ao;
  }
  var col = A * E * mix(.4, 1., ao); let Rf = reflect(rd, N);
  if (met > .5) { let y = Rf.y + .12 * vn(p.xy * 7.); let e = sm(-.10, .06, y) * sm(.75, .10, y); col = A * (E * .6 + vec3f(1.2, .95, .60) * e * ao * (dot(E, vec3f(.5)) * .8 + .03)); }
  if (id > 5.5 && id < 6.5) { let g = select(1., u.k.x, S == 1 || S == 3); var yf = 9.; if (S == 1) { yf = F1.y - .09 - p.y; } else if (S == 2) { yf = cpos(who).y + 1.05 - p.y; } else if (S == 3) { yf = CT - p.y; } else { yf = .12; } col += mix(vec3f(1.25, .62, .20), vec3f(.0), sm(0., .20, yf)) * g * .8; }
  col += clamp(A.r * 9., 0., 1.) * vec3f(1., .70, .38) * pow(max(dot(Rf, Lm), 0.), select(14., 26., met > .5 || id > 7.5)) * min(key, 1.2) * select(select(.10, .8, id > 7.5), .9, met > .5);
  if (S == 0) { col = mix(col, vec3f(.006, .009, .020), 1. - exp(-max(t - 4.2, 0.) * .13)); }
  return Hit(col, N, t);
}
// la llama y su halo, medidos en el punto del rayo que más se le acerca
fn flame(ro: vec3f, rd: vec3f, F: vec3f, s: f32, I: f32, t: f32) -> vec4f {
  let b = dot(F - ro, rd); let d = ro + rd * b - F; let r = length(d); var g = vec3f(1., .42, .11) * (.018 / (.03 + r * r / (s * s) * .06)) * .05 * I;
  if (t < b - .10) { return vec4f(g * .25, 0.); }
  let rt = normalize(vec3f(-rd.z, 0, rd.x)); let x = dot(d, rt) / s; let y = d.y / s / max(I, .15); let q = clamp((y + .055) / .235, 0., 1.); let f = u.r.w; let wx = x - (vn(vec2f(f * .7, F.x * 9. + y * 9.)) - .5) * .06 * q; let w = .052 * sin(3.14 * min(1., .22 + q * .78)) * (1.25 - q * .35);
  if (y > -.055 && y < .18 && abs(wx) < w && I > .05) { let e = max(abs(wx) / w, q * .9); return vec4f(select(select(vec3f(2.6, 2.2, 1.35), vec3f(2.2, 1.25, .30), e > .42), vec3f(1.5, .48, .06), e > .78), 1.); }
  return vec4f(g, 0.);
}
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(vec2f(f32(i & 1u), f32(i >> 1u)) * 4. - 1., 0., 1.); }
fn night(ro: vec3f, rd: vec3f, q: vec2f) -> vec3f {
  let g = ro + rd * ((-9. - ro.z) / rd.z); let m = length(g.xy - vec2f(5.25, 4.1)); if (m < .62) { return vec3f(.80, .92, 1.) * (.72 + .5 * vn(g.xy * 3.2) - .25 * m); }
  return vec3f(.018, .035, .10) + vec3f(.05, .10, .22) * exp(-m * .7) + vec3f(.55, .75, 1.) * step(.988, h2(q)) * .5;
}
struct Out { @location(0) c: vec4f, @location(1) g: vec4f }
@fragment fn fs(@builtin(position) q: vec4f) -> Out {
  let R = u.r.xy; let tall = R.y > R.x * 1.1; var uv = vec2f(q.x - .5 * R.x, .5 * R.y - q.y) / min(R.y, R.x * select(1., 1.32, tall)); let T = u.r.z;
  var ro = vec3f(0); var at = vec3f(0); var z = 1.5;
  if (tall) { uv.y -= .10; } else { uv.y -= .06; }
  if (S == 0) { let k = 3.5 + T * .10; let o = select(3.9, 4.3, tall); ro = vec3f(D.x * k - o * D.y, -.75 - T * .05, D.y * k + o * D.x); at = vec3f(.05, select(.52, 1.0, tall) - T * .04, .1); z = select(1.25, 1.55, tall); }
  else if (S == 1) { ro = vec3f(-.02 + T * .02, .12, 4.3 - T * .10); at = vec3f(select(.16, .16, tall), select(.24, .06, tall), 0); z = select(1.32, 1.02, tall); }
  else if (S == 2) { let c = cpos(false); let f = select(.35 + T * .05, c.x + .55, tall); ro = vec3f(f, .95, 6.6 - T * .08); at = vec3f(f, .08, 0); z = select(.98, 1.45, tall); }
  else { if (tall) { uv.y += .20; } else { uv.x -= .34; } ro = vec3f(0, 1.22, 2.95 - T * .09); at = vec3f(0, 1.24, 0); z = select(1.62, 1.5, tall); }
  if (S == 4) { ro = vec3f(.34 - T * .05, -.2 - T * .42, .75 - T * .13); at = vec3f(0, -PB, .12); z = select(.92, .95, tall); uv.y += .03; }
  let fw = normalize(at - ro); let ta = .75 - T * .15; let rt = normalize(cross(fw, select(vec3f(0, 1, 0), vec3f(sin(ta), 0., -cos(ta)), S == 4))); let up = cross(rt, fw); let rd = normalize(fw * z + rt * uv.x + up * uv.y);
  let hq = (uv - vec2f(0, .165)) * 2.75;
  var h = trace(ro, rd, hq, false, select(select(13., 7., S == 3), 18., S == 4));
  var c = h.c;
  if (S == 0) { let k0 = floor(-walk() / GAP); for (var j = -5.; j < 4.; j += 1.) { let F = lk(k0 + j); let b = dot(F - ro, rd); if (b < .3) { continue; } let f = flame(ro, rd, F, 1., on(k0 + j), h.t); let a = exp(-max(b - 4.2, 0.) * .10); c = select(c + f.rgb * a, f.rgb * a, f.a > .5); } }
  if (S == 1) { let f = flame(ro, rd, F1, 1.55, u.k.x, h.t); c = select(c + f.rgb * u.k.x, f.rgb, f.a > .5);
    // el humo de la llama muerta
    if (u.k.x < .5) { let b = dot(F1 - ro, rd); let d = ro + rd * b - F1; let y = d.y; let w = .02 + .07 * y; let x = d.x - (vn(vec2f(y * 3.5 - T * 1.6, 3.)) - .5) * .34 * sm(0., .6, y); if (y > 0. && y < 1.5) { c += vec3f(.10, .13, .20) * exp(-x * x / (w * w)) * (1. - y / 1.5) * (.5 - u.k.x) * 1.6 * step(b, h.t + .4); } } }
  if (S == 2) {
    let F = cpos(false) + vec3f(.372, 1.105, 0); let F2 = cpos(true) + vec3f(.372, 1.105, 0); let f = flame(ro, rd, F, 1.35, 1., h.t); c = select(c + f.rgb, f.rgb, f.a > .5);
    if (h.t > 12.9) { c = night(ro, rd, floor(q.xy)); }
    // el agua: por encima no hay nadie; por debajo, sí
    let tw = -ro.y / rd.y;
    if (rd.y < 0. && tw < h.t) {
      let w = ro + rd * tw; let s = floor(w.xz * vec2f(9., 26.)) / vec2f(9., 26.); let g = (vn(vec2f(s.x * 2. + T * .4, s.y * 7. - T * 1.5)) - .5) * .036 * sm(.0, 2.5, w.z + 1.);
      let n = normalize(vec3f(g, 1., g * .25)); let r2 = reflect(rd, n); let q2 = trace(w, r2, uv, true, 13.); let tm = (w.z + .75) / max(-r2.z, .01); var e = q2.c * select(.42, 1., q2.t < tm); let ff = flame(w, r2, F2, 1.35, 1., q2.t); e = select(e + ff.rgb, ff.rgb, ff.a > .5);
      if (q2.t > 12.9) { e = night(w, r2, s * 9.); }
      c = e * mix(vec3f(.72, .74, .80), vec3f(.95), pow(1. + rd.y, 3.)) + vec3f(.001, .003, .007); c += vec3f(.10, .16, .26) * step(.035, g) * dot(e, vec3f(.4)); h = Hit(c, vec3f(0, 1, 0), tw);
    }
  }
  if (S == 4) {
    var tw = (-PB - ro.y) / rd.y; if (rd.y > 0.) { tw = 99.; }
    if (tw < h.t) {
      let w = ro + rd * tw; let l = length(w.xz); let g = (sin(l * 9. - T * 5.) * .010 + (vn(w.xz * 5. + T * .5) - .5) * .03) * (1. + 2. * u.k.z * (1. - u.k.z)); let n = normalize(vec3f(w.x / max(l, .01) * g, 1., w.z / max(l, .01) * g));
      let r2 = reflect(rd, n); let q2 = trace(w, r2, uv, true, 14.); c = eye(w.xz + n.xz * 1.2, .75 - T * .15, q2.c * .75 + lamps(w, r2, q2.t) * .85) + vec3f(.002, .004, .008); h = Hit(c, vec3f(0, 1, 0), tw);
    }
    c = c * exp(-max(h.t - 6., 0.) * .06) + lamps(ro, rd, h.t);
  }
  if (S == 3) { let f = flame(ro, rd, vec3f(0, CT + .06 + .008 * sin(T * 1.6), .465), .80, u.k.x, h.t); c = select(c + f.rgb * u.k.x, f.rgb, f.a > .5); }
  let v = uv * vec2f(R.y / R.x, 1.) * select(1., 1.2, tall); c *= 1. - .55 * sm(.28, .78, length(v)); c = 1. - exp(-c * 1.9); c = pow(c, vec3f(.4545)); c = mix(c, c * c * (3. - 2. * c), .7);
  return Out(vec4f(c, 1.), vec4f(h.n * .5 + .5, min(h.t / 13., 1.)));
}

// ── de escultura a píxel: tinta en las siluetas, trama y la paleta del juego
@group(0) @binding(1) var tc: texture_2d<f32>;
@group(0) @binding(2) var tg: texture_2d<f32>;
@group(0) @binding(3) var tl: texture_2d<f32>;
fn bay(p: vec2i) -> f32 { var v = 0; for (var i = 0; i < 2; i++) { let b = (p >> vec2u(u32(i))) & vec2i(1); v = v * 4 + ((b.x ^ b.y) * 2 + b.y); } return (f32(v) + .5) / 16. - .5; }
@fragment fn ink(@builtin(position) q: vec4f) -> @location(0) vec4f {
  let p = vec2i(q.xy); let m = vec2i(u.r.xy) - 1; let g = textureLoad(tg, p, 0); var c = textureLoad(tc, p, 0).rgb; var near = 0.; var fold = 0.; var halo = vec3f(0);
  for (var i = 0; i < 4; i++) { let o = array(vec2i(1, 0), vec2i(-1, 0), vec2i(0, 1), vec2i(0, -1))[i]; let k = textureLoad(tg, clamp(p + o, vec2i(0), m), 0); near = max(near, (g.a - k.a) * 13.); if (i % 2 == 0) { fold = max(fold, 1. - dot(k.rgb * 2. - 1., g.rgb * 2. - 1.)); } }
  c *= 1. - .85 * step(.22, near); c *= 1. - .35 * step(.55, fold) * step(near, .22);
  // la luz fuerte se derrama un par de píxeles
  for (var y = -2; y < 3; y++) { for (var x = -2; x < 3; x++) { let s = textureLoad(tc, clamp(p + vec2i(x, y) * 2, vec2i(0), m), 0).rgb; halo += max(s - .72, vec3f(0)) * exp(-f32(x * x + y * y) * .35); } }
  c += halo * vec3f(.16, .10, .05);
  let b = bay(p); if (b + .5 > u.k.w) { return vec4f(5., 4., 4., 255.) / 255.; }
  let i = vec3i(clamp(round((c + b * mix(.022, .085, sm(.06, .42, max(c.r, c.b)))) * 31.), vec3f(0), vec3f(31))); return vec4f(textureLoad(tl, vec2i(i.b * 32 + i.r, i.g), 0).rgb, 1.);
}

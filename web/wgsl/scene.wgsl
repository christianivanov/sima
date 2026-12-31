// La mazmorra: suelo, muros, figuras y todo lo que se pinta sobre la piedra.
@group(1) @binding(0) var tA: texture_2d<f32>;
@group(1) @binding(1) var tN: texture_2d<f32>;
@group(1) @binding(2) var tRx: texture_2d<f32>;
@group(1) @binding(3) var tWv: texture_2d<f32>; // superficie del agua: altura ahora y antes
@group(1) @binding(4) var tWm: texture_2d<f32>; // dónde hay agua y cuánto cubre
// pendiente de la superficie; la rejilla se repite cada 32 casillas y va pegada al mundo
fn swell(z: vec2f) -> vec2f {
  let u = fract(z / 32.); let e = 1. / 256.;
  return vec2f(textureSampleLevel(tWv, lin, u + vec2f(e, 0), 0.).r - textureSampleLevel(tWv, lin, u - vec2f(e, 0), 0.).r,
    textureSampleLevel(tWv, lin, u + vec2f(0, e), 0.).r - textureSampleLevel(tWv, lin, u - vec2f(0, e), 0.).r);
}
// la bóveda que nadie ve desde abajo: solo existe reflejada. Azul de lapislázuli, nervios de oro y estrellas
fn vault(z: vec2f) -> vec3f {
  let B = i32(G.biome); let q = z + vec2f(0, -3.1); let c = fract(q / 5.) - .5; let a = abs(c); let ho = .5 + 1.1 * (1. - max(a.x, a.y) * 2.);
  var fs = array<vec3f, 5>(vec3f(.030, .055, .150), vec3f(.050, .085, .130), vec3f(0), vec3f(.035, .070, .050), vec3f(.055, .030, .120));
  let au = vec3f(.62, .38, .11); let L = .13 + min(lum(lm(z)), .7) * .20; var k = fs[B] * ho;
  let s = q * 1.9; let id = floor(s); let v = fract(s) - .5 - (h22(id) - .5) * .5; let sr = h21(id + 7.);
  let r = abs(v.x) + abs(v.y); if (sr > .45 && r < .05 + .07 * sr) { k = au * (1. + .5 * step(.93, h21(id + floor(G.t * 3.)))); } // estrellas
  let rib = min(abs(a.x - a.y) * .7, min(.5 - a.x, .5 - a.y)); if (rib < .008) { k = au * .75; } else if (rib < .020) { k = fs[B] * .25; } else if (rib < .026) { k = au * .28; }
  let bo = length(c); if (bo < .062) { k = au * select(.8, .22, bo < .040 && bo > .018); } // clave
  return k * L * 1.5;
}
struct GB { @location(0) o: vec4f, @location(1) g: vec4f }
fn corner(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }

struct VFl { @builtin(position) pos: vec4f, @location(0) w: vec3f }
@vertex fn floorV(@builtin(vertex_index) i: u32) -> VFl { let p = corner(i) * 40. + 32.; let w = vec3f(p.x, 0, p.y); return VFl(G.vp * vec4f(w, 1), w); }
@fragment fn floorF(i: VFl) -> GB {
  FC = i.pos.xy; let w = i.w; let B = i32(G.biome); let z = w.xz;
  let a = textureSampleLevel(tA, rep, z / 8., 0.); let n = textureSampleLevel(tN, rep, z / 8., 0.);
  var alb = a.rgb * a.rgb; var N = normalize(vec3f(n.x * 2. - 1., .9, n.y * 2. - 1.));
  let big = bnd(fbm(z * .23 + 3.), 7.); alb *= .50 + 1.05 * big;
  // cenefa de taracea: sigue los muros con ingletes, como el marco de un cuadro, y falta donde se ha gastado
  if (B != 3) {
    let ce = floor(z); let f = fract(z); var dd = 9.; var al = 0.;
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
      let c = vec2f(f32(x), f32(y)); if ((x != 0 || y != 0) && solid(ce + c) > .9) {
        let g = max(max(c - f, f - c - 1.), vec2f(0)); let m = max(g.x, g.y); if (m < dd) { dd = m; al = select(w.x, w.z, g.x > g.y); }
      }
    } }
    let ra = (dd - .30) / .34;
    if (ra > 0. && ra < 1. && fbm(z * .62 + 31.) + vn(z * 5.) * .10 > .42) {
      let au = select(vec3f(.50, .33, .12), vec3f(.42, .17, .07), B == 2);
      var hues = array<vec3f, 5>(vec3f(.38, .33, .25), vec3f(.40, .39, .36), vec3f(.20, .15, .13), vec3f(0), vec3f(.30, .20, .38));
      let ne = select(vec3f(.055, .045, .045), vec3f(.03, .025, .04), B == 4); let t = abs(fract(al * 2.) - .5) * 2.; let b = (ra - .15) / .70;
      var m = select(select(ne, hues[B], t < b), au, b < 0. || b > 1.); if (abs(b - .5) < .16 && t > .86) { m = select(vec3f(.34, .05, .045), vec3f(.10, .20, .34), B == 1); }
      alb = mix(alb, m * (.70 + .5 * alb.g / max(big * .2 + .1, .1)), .90); N = normalize(mix(N, vec3f(0, 1, 0), .6));
    }
  }
  let ao = 1. - .80 * ss(.06, .72, textureSampleLevel(tOcc, lin, z / 64., 1.4).r);
  var L = band(lm(z) * (1. - .86 * shd(z))); L = mix(vec3f(lum(L)), L, .66); let D = ldir(z, .62); let V = normalize(G.eye - w); let df = .30 + .95 * max(dot(N, D), 0.);
  let wet = ss(.52, .72, fbm(z * .55 + 9.)) * select(select(.7, 1., B == 1), .2, B == 2);
  var sp = pow(max(dot(normalize(mix(N, vec3f(0, 1, 0), wet * .55)), normalize(D + V)), 0.), mix(18., 90., wet)) * mix(.04, .85, wet); sp = bnd(sp, 4.);
  alb *= 1. - wet * .30; var c = alb * (L * df + G.amb * 1.6) * ao + L * sp * .52 * ao;
  if (a.a > .004) {
    let ec = select(vec3f(.8, .5, .2), vec3f(1.5, .26, .03), B == 2); let pu = .72 + .28 * sin(G.t * 1.3 + big * 14.);
    c += ec * a.a * pu * select(.5, 1., B == 2) * ss(.30, .62, fbm(z * .16 + 21.) + select(.4, 0., B == 2));
  }
  // agua en los hoyos de la losa: refleja la escena dibujada boca abajo y la mueve una superficie simulada
  if (G.wet > .5) {
    let ot = oth(z); let lv = max(textureSampleLevel(tWm, lin, z / 64., 0.).r + (vn(z * 2.7) - .5) * .030 - n.b * .030, ot);
    if (lv > .5 && solid(z) < .9) {
      let dp = ss(.5, .60, lv); let g = swell(z); let T = G.tq; let Lw = mix(L, vec3f(.30, .42, .50), ot);
      // la pendiente del agua desplaza el reflejo en píxeles enteros; en reposo, apenas respira
      let br = sin(w.z * 5. + T * 1.3 + vn(z * 1.7) * 6.) * .5; let of0 = floor(vec2f(g.x * 40. + br, g.y * 26.) * mix(.5, 1., dp) + .5);
      var Q = vec4f(0); if (G.wet > 1.5) { Q = textureLoad(tRx, clamp(vec2i(FC + of0), vec2i(0), vec2i(G.res) - 1), 0); } // 1: agua sin reflejo; 2: con él
      // la bóveda solo se ve desde el otro lado: a este, arriba no hay más que negrura
      let R = Q.rgb + vault(z + of0 / 32.) * (1. - min(Q.a, 1.)) * 1.5 * ot; let st3 = floor(dp * 3. + by4() * .5 + .5) / 3.;
      if (ot > .5) { let bod = vec3f(.13, .20, .28); c = c * mix(.62, .02, st3) * mix(vec3f(1), bod * 2.6, .55) + bod * (lum(Lw) * mix(.10, .13, st3) + .010) + R * mix(.40, 1.05, st3); }
      else {
        // agua turbia y sin color propio: se come la luz según el calado, y la losa se adivina hasta donde llega
        var tis = array<vec3f, 5>(vec3f(.30, .56, .62), vec3f(.36, .62, .84), vec3f(1), vec3f(.44, .60, .30), vec3f(.46, .38, .72)); let ti = tis[B]; let ll = lum(Lw);
        c = mix(c * mix(vec3f(1), ti, .75) * .62, ti * (ll * .040 + .006), min(st3 * 1.5, .97));
        // la luz de la sala se tiende en vetas sobre la superficie
        let ve = vn(vec2f(z.x * 1.0 + T * .10, z.y * 6. - T * .22) + g * 6.); c += mix(Lw, ti * ll, .45) * (step(.62, ve) * .045 + step(.78, ve) * .10) * (.25 + .75 * st3);
        c += R * mix(.30, 1.15, st3) * mix(vec3f(1), ti * 1.7, .45);
        let e = lv - .5; if (e < .007) { c = mix(Lw, ti * ll, .35) * (.16 + .30 * step(.40, vn(z * 4. + 3.))); } else if (e < .020) { c *= .45; } // filo de luz, a tramos, y su sombra
      }
      // desde el otro lado, las salidas se ven: por el agua de verdad entra la luz de arriba
      if (ot > .5 && G.oth.w > .5) {
        let d = textureSampleLevel(tWm, lin, z / 64., 0.).r - .56; let pul = .75 + .25 * sin(G.tq * 3.);
        if (d > 0.) { c += vec3f(.34, .20, .07) * (.35 + .5 * step(.5, vn(z * 5. + vec2f(T, -T * .6) + g * 4.))) * pul; } if (abs(d - .004) < .009) { c = vec3f(1.5, .95, .36) * pul; }
      }
      // la luz se quiebra solo en la cresta de cada onda
      let st = g.x * .7 - g.y; c += mix(Lw * .34 + .012, vec3f(.31, .42, .55) * (lum(Lw) * .8 + .05), ot) * (step(.030, st) * .22 + step(.062, st) * .45 + step(.12, st) * .8); c *= 1. - .30 * step(.035, -st);
    }
    // alrededor, la piedra está mojada: más oscura y sin corte limpio
    else if (lv > .452 && solid(z) < .9) { c *= 1. - .42 * step(by4() + .5, (lv - .452) / .048); }
    // frente de la marea: el mundo se da la vuelta en un anillo
    if (G.oth.z > 0.) { let e = length(z - G.oth.xy) - G.oth.z + (vn(z * 2.4 + G.tq) - .5) * .5; c += vec3f(.22, .52, .70) * (step(abs(e), .10) * 1.1 + step(abs(e + .42), .05) * .5 + exp(-e * e * 2.2) * .10) * step(G.oth.z, 40.); }
  }
  return GB(vec4f(c, 1), vec4f(.5, 1, 0, 1));
}

struct VWa { @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) n: vec3f, @location(2) t: f32 }
@vertex fn wallV(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) t: f32) -> VWa {
  var q = p; let k = floor(p.xz * 2. + .5) + p.y * 31.; let j = (h22(k) - .5) * G.rough * 2. * select(.35, 1., p.y > .05);
  q = vec3f(q.x + j.x, q.y + (h21(k + 4.) - .5) * G.rough * select(0., 2.4, p.y > 1.), q.z + j.y);
  return VWa(G.vp * vec4f(q, 1), q, n, t);
}
@fragment fn wallF(i: VWa) -> GB {
  FC = i.pos.xy; let w = i.w; let nn = i.n; let B = i32(G.biome); let top = i.t > .5; let V = normalize(G.eye - w); let gx = dpdx(w); let gy = dpdy(w);
  // en el reflejo, lo que caería sobre suelo seco no lo va a ver nadie: se deja sin sombrear
  if (G.mir.x > .5 && G.oth.z <= 0.) {
    let p = mix(G.eye.xz, w.xz, G.eye.y / (G.eye.y + max(w.y, 0.))) / 64.; let e = .5 / 64.;
    if (max(max(textureSampleLevel(tWm, lin, p + vec2f(e, e), 0.).r, textureSampleLevel(tWm, lin, p - vec2f(e, e), 0.).r), max(textureSampleLevel(tWm, lin, p + vec2f(e, -e), 0.).r, textureSampleLevel(tWm, lin, p + vec2f(-e, e), 0.).r)) < .44) { return GB(vec4f(0), vec4f(.5, 1, 0, 1)); }
  }
  // recorta en trama los muros que tapan al jugador
  let ro = G.hero + vec3f(0, .7, 0); let rd = normalize(G.eye - ro); let q0 = w - ro; let along = dot(q0, rd);
  if (along > .35 && ss(1.1, 2.5, length(q0 - rd * along)) < h21(floor(FC)) * .94 + .04) { discard; }
  var u: vec2f; var T: vec3f; var Bt: vec3f;
  if (top) { u = w.xz / 4.; T = vec3f(1, 0, 0); Bt = vec3f(0, 0, 1); } else if (abs(nn.x) > .5) { u = vec2f(w.z, -w.y) / 4.; T = vec3f(0, 0, 1); Bt = vec3f(0, -1, 0); } else { u = vec2f(w.x, -w.y) / 4.; T = vec3f(1, 0, 0); Bt = vec3f(0, -1, 0); }
  let a = textureSampleLevel(tA, rep, u, 0.); let m = textureSampleLevel(tN, rep, u, 0.); var alb = a.rgb * a.rgb;
  var Ge = normalize(cross(gx, gy)); if (dot(Ge, V) < 0.) { Ge = -Ge; } Ge = normalize(mix(nn, Ge, .6)); var N = normalize(Ge + T * (m.x * 2. - 1.) * .9 + Bt * (m.y * 2. - 1.) * .9);
  let s = w.xz + nn.xz * .45; let L = band(lm(s) * (1. - .75 * shd(w.xz + nn.xz * .15) * ss(1.9, .5, w.y))); let D = ldir(s, .30);
  let big = fbm(w.xz * .3 + w.y * .4); alb *= .45 + .95 * bnd(big, 7.);
  var trs = array<vec3f, 5>(vec3f(.33, .26, .18), vec3f(.40, .37, .31), vec3f(.24, .13, .08), vec3f(.33, .26, .18), vec3f(.42, .29, .11)); let tr = trs[B]; let au = vec3f(.62, .38, .10); var gd = 0.;
  if (!top && B != 3) { // orden clásico: zócalo, pilastras, arcos ciegos y cornisa dorada
    let hx = select(w.z, w.x, abs(nn.z) > .5); let y = w.y; let ph = abs(md(hx + 1., 2.) - 1.); var mo = -1.;
    if (y > 1.86) { mo = 1.7; } else if (y > 1.81) { mo = .35; } else if (y > 1.75) { mo = 1.; gd = 1.; }
    else if (y > 1.63) { mo = select(.28, 1.25, length(vec2f(fract(hx * 5.) - .5, (y - 1.69) * 5.)) < .42); } else if (y > 1.59) { mo = .9; }
    else if (y < .05) { mo = .35; } else if (y < .20) { mo = .75; } else if (y < .25) { mo = 1.5; }
    else if (ph < .17) {
      mo = select(select(.7, 1.15, ph < .03 || ph > .09), .35, ph > .125);
      if (y > 1.44) { mo = select(select(.5, 1.2, fract(ph * 14.) < .5), 1.3, y > 1.52); gd = select(0., 1., y > 1.52); } if (y < .36) { mo = 1.25; }
    } else if (B != 2 && h21(vec2f(floor(hx), 7.)) < .62) {
      let q = vec2f(fract(hx) - .5, y); let r = select(length(q - vec2f(0, .98)), abs(q.x), q.y < .98);
      if (q.y > .25 && r < .36) { mo = select(select(-1., .45, r > .275), 1.25, r > .31); if (r <= .275) { alb *= .40; } }
      if (q.y > .98 && abs(q.x) < .055 && r > .29 && r < .43) { mo = 1.6; gd = 1.; }
    }
    if (mo >= 0.) { alb = mix(tr, au, gd) * mo * (.75 + .5 * bnd(vn(vec2f(hx, y) * 13.), 3.)); N = normalize(mix(nn, N, .3)); }
  }
  var c: vec3f;
  if (top) {
    let edge = ss(.95, .35, textureSampleLevel(tOcc, lin, w.xz / 64., 1.).r);
    let E = max(max(lm(w.xz + vec2f(.8, 0)), lm(w.xz - vec2f(.8, 0))), max(lm(w.xz + vec2f(0, .8)), lm(w.xz - vec2f(0, .8))));
    c = alb * (E * .20 * edge + G.amb * (.25 + edge * 1.2)) * (.4 + .8 * max(dot(N, normalize(vec3f(.2, .8, .4))), 0.));
    // filo claro donde el muro se asoma a la sala
    let f = fract(w.xz); var dd = 9.;
    if (solid(w.xz + vec2f(1, 0)) < .9) { dd = min(dd, 1. - f.x); } if (solid(w.xz - vec2f(1, 0)) < .9) { dd = min(dd, f.x); }
    if (solid(w.xz + vec2f(0, 1)) < .9) { dd = min(dd, 1. - f.y); } if (solid(w.xz - vec2f(0, 1)) < .9) { dd = min(dd, f.y); }
    if (dd < .09) { c = tr * (E * .95 + G.amb * 3.); } else if (dd < .15) { c *= .25; } else if (dd < .24) { c = tr * .5 * (E * .7 + G.amb * 2.); }
  } else {
    let ao = mix(.30, 1., ss(0., .7, w.y)) * mix(1., .72, ss(1.2, 1.9, w.y)); let hz = mix(1.15, .62, ss(.2, 2., w.y));
    c = alb * (L * (.25 + max(dot(N, D), 0.)) * hz + G.amb * 2.) * ao + au * gd * L * .35 + L * pow(max(dot(N, normalize(D + V)), 0.), 26.) * .22 * ao;
  }
  // la luz que rebota en el agua tiembla en la pared
  if (!top && B != 2 && G.wet > .5) {
    let s2 = w.xz + nn.xz * .85; let wm = ss(.5, .56, textureSampleLevel(tWm, lin, s2 / 64., 0.).r);
    if (wm > 0.) {
      let q = vec2f(dot(w.xz, abs(nn.zx)), w.y * .8) * 3.1; let g = swell(s2) * 3.; let T = G.tq * .55;
      let v = abs(vn(q + vec2f(T, T * .4) + g) - vn(q * 1.13 + vec2f(-T * .7, 5. - T * .3) - g)); c += L * alb * step(v, .035) * wm * ss(1.75, .3, w.y) * 2.6 + L * vec3f(.05, .07, .07) * step(v, .035) * wm * ss(1.5, .2, w.y);
    }
  }
  c += select(vec3f(.8, .5, .2), vec3f(1.3, .24, .03), B == 2) * a.a * select(.5, .12, top) * (.7 + .3 * sin(G.t * 1.2 + w.x + w.z));
  return GB(vec4f(c, 1), vec4f(N.xy * .5 + .5, .25, 1));
}

// ── figuras: cada vértice lleva su hueso y su pivote, así que una horda es una sola llamada
struct VIn {
  @location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec4f, @location(3) bt: vec2f, @location(4) pv: vec3f,
  @location(5) i0: vec4f, @location(6) i1: vec4f, @location(7) i2: vec4f, @location(8) i3: vec4f,
  @location(9) i4: vec4f, // paso (0 quieto, 1 a la carrera), rumbo de las piernas, inclinación al girar y sacudida
  @location(10) j: vec4f, // codo o rodilla; en el cuarto, altura de la cadera (parte entera) y peso (decimales)
}
struct VMe {
  @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) n: vec3f, @location(2) c: vec4f, @location(3) lp: vec4f,
  @location(4) @interpolate(flat) fx: vec4f, @location(5) @interpolate(flat) tint: vec4f, @location(6) tw: f32,
}
fn rx(q: vec3f, a: f32) -> vec3f { let s = sin(a); let k = cos(a); return vec3f(q.x, k * q.y - s * q.z, s * q.y + k * q.z); }
fn ry(q: vec3f, a: f32) -> vec3f { let s = sin(a); let k = cos(a); return vec3f(k * q.x + s * q.z, q.y, -s * q.x + k * q.z); }
fn rz(q: vec3f, a: f32) -> vec3f { let s = sin(a); let k = cos(a); return vec3f(k * q.x - s * q.y, s * q.x + k * q.y, q.z); }
//POSE
fn body(v: VIn) -> VMe {
  let ph = v.i1.y; let an = v.i1.x; let g = v.i4.x; let t = G.t; let hy = v.i4.y; let fl = v.i4.w;
  var bone = i32(v.bt.x + .5); var em = v.c.a; if (bone >= 100) { bone -= 100; em *= G.warm; }
  let hip = floor(v.j.w) * .01; let jw = fract(v.j.w) / .98;
  var q = v.p; var m = v.n; var P = pose(v.i1.z, v.i3.w, ph, g, t);
  P.bend -= fl * .34; P.head -= fl * .4; P.arms += vec2f(.5, .35) * fl; P.knee += vec2f(.3) * abs(fl); // un golpe recibido echa el pecho atrás
  let leg = bone == 1 || bone == 2; let arm = bone == 3 || bone == 4; let spine = select(jw, 1., arm); let r = bone == 2 || bone == 4;
  if (leg) {
    let th = select(P.thigh.x, P.thigh.y, r); let kn = select(P.knee.x, P.knee.y, r);
    // el pie se mantiene casi plano al pisar y apunta al suelo cuando se levanta
    let an0 = vec3f(v.j.x, v.j.y * .36, 0.); let ft = saturate(jw * 2. - 1.); let fa = (th - kn) * .72 + kn * .30; q = an0 + rx(q - an0, fa * ft); m = rx(m, fa * ft);
    let kw = saturate(jw * 2.) * kn; q = v.j.xyz + rx(q - v.j.xyz, kw); m = rx(m, kw);
    q = v.pv + rx(q - v.pv, -th); m = rx(m, -th); q = ry(q, hy); m = ry(m, hy);
  } else if (arm) {
    let el = select(P.elb.x, P.elb.y, r) * saturate(jw * 2.); q = v.j.xyz + rx(q - v.j.xyz, el); m = rx(m, el);
    let a = select(P.arms.x, P.arms.y, r); let o = select(-P.open.x, P.open.y, r); q = rz(rx(q - v.pv, a), o) + v.pv; m = rz(rx(m, a), o);
  } else if (bone == 5 || bone == 7) { let a = select(P.jaw, P.head, bone == 5); q = v.pv + rx(q - v.pv, a); m = rx(m, a); }
  else if (bone == 6) { // capa: cuelga, se levanta con la carrera y la recorre una onda
    let k = clamp(v.pv.y - q.y, 0., 2.); let wv = sin(t * (3. + 5. * g) - k * 4.5 + v.p.x * 3. + ph * .5); let a = (.03 + .36 * P.cloth + wv * (.04 + .08 * g)) * ss(.10, .75, k);
    q = v.pv + rx(q - v.pv, a); m = rx(m, a); q.x += sin(t * 2.1 + v.p.y * 3.) * .03 * k;
  } else if (bone == 8) {
    let gt = ph * 1.4 + v.pv.x * 9. + v.pv.z * 5.; let sd = sign(v.pv.x); let lf = max(cos(gt), 0.) * .34 * ss(0., .2, g) + select(0., P.rear, v.pv.z > 0.); let sw = sin(gt) * .36 * ss(0., .2, g);
    q = rz(ry(q - v.pv, sw), lf * sd) + v.pv; m = ry(m, sw);
  } else if (bone == 9) { let a = t * 1.1 + v.pv.y * 3.; q = v.pv + ry(q - v.pv, a); m = ry(m, a); q.y += sin(t * 2. + v.pv.x * 5.) * .05; }
  else if (bone == 10) { q = v.pv + (q - v.pv) * (sin(t * 3. + v.pv.x * 4.) * .05 + 1.); }
  else if (bone == 11) { // falda: la empujan los muslos, arrastra al correr y no llega a pisarse
    let k = saturate((v.pv.y - q.y) / v.pv.y); q = ry(q, hy * k); m = ry(m, hy * k);
    let sd = saturate(q.x / (v.pv.y * .24) * .5 + .5); let th = mix(P.thigh.x, P.thigh.y, sd); let kn = mix(P.knee.x, P.knee.y, sd); let f = select(ss(.12, -.10, q.z), ss(-.12, .10, q.z), th > 0.);
    let len = v.pv.y * k; q.z += sin(th) * len * mix(.16, .52, f) - sin(max(kn - th, 0.)) * len * .22 * ss(.1, -.1, q.z); q.y += (1. - cos(th)) * len * f * .5;
    q.z -= .10 * P.cloth * k * k; q += vec3f(sin(t * 5. + v.p.y * 7. + v.p.z * 5.), 0., cos(t * 4.3 + v.p.x * 8.)) * .014 * k * (.4 + P.cloth); q.x *= 1. + .10 * k * P.cloth;
  }
  // el tronco se dobla y gira desde la cadera, y la cabeza mira al frente
  if (!leg) {
    let pv = vec3f(0., hip, 0.); q -= pv; let b = P.bend * spine; let tw = P.twist * spine; let sd = P.side * spine;
    q = rz(rx(ry(q, tw), b), sd); m = rz(rx(ry(m, tw), b), sd); q += pv;
  }
  // el cuerpo baja lo que doblen las piernas, para que un pie siempre toque el suelo
  let ex = .5 * cos(P.thigh) + .5 * cos(P.thigh - P.knee); q.y -= hip * (1. - max(ex.x, ex.y)) * .85;
  q *= P.sq; q.y += P.lift;
  if (P.sink > 0. || P.spin != 0.) { let ce = vec3f(0., max(hip * .85, .4), 0.); q = rx(q - ce, P.spin) + ce; m = rx(m, P.spin); q.y -= P.sink * hip * .25; }
  q = rz(q, -v.i4.z); m = rz(m, -v.i4.z);
  q = rx(q, v.i3.z); m = rx(m, v.i3.z); q.y += .13 * abs(sin(v.i3.z)) * step(.3, abs(v.i3.z));
  q = ry(q, an); m = ry(m, an);
  var o: VMe;
  o.w = q * v.i0.w + vec3f(floor(v.i0.x / G.px.x + .5) * G.px.x, v.i0.y, floor(v.i0.z / G.px.y + .5) * G.px.y);
  o.n = m; o.c = vec4f(v.c.rgb, em); o.lp = vec4f(v.p, q.y); o.fx = vec4f(v.i1.w, v.i2.w, v.i3.x, v.i3.y);
  o.tint = vec4f(v.i2.rgb, .5 + .49 * fract(sin(dot(v.i0.xz, vec2f(12.9898, 78.233))) * 43758.5453)); o.tw = v.bt.y; o.pos = G.vp * vec4f(o.w, 1);
  return o;
}
@vertex fn meshV(v: VIn) -> VMe { return body(v); }
@fragment fn meshF(i: VMe) -> GB {
  if (i.w.y < -.03) { discard; } // lo que aún está bajo tierra no se refleja en el agua
  FC = i.pos.xy; let w = i.w; let ot = oth(w.xz) * (1. - G.mir.x); let lp = i.lp.xyz; let hgt = i.lp.w; let dz = i.fx.w; let vc = i.c.rgb; let em = i.c.a; let tint = i.tint.rgb; var nz = 0.;
  if (dz > 0.) { nz = fbm(lp.xy * 7. + lp.z * 5.); if (nz < dz * .95) { discard; } }
  let N = normalize(i.n); let V = normalize(G.eye - w); let gq = lp.xy * 11. + lp.zx * 8.; let gr = vn(gq) * .62 + vn(gq * 2.03 + 17.1) * .32; var alb = mix(vc, vc * tint * 1.55, i.tw);
  let hard = i.tw < .5 && em < .05; let au = hard && vc.r > .34 && vc.r > vc.b * 2.; let fe = hard && vc.r > .26 && vc.r < .80 && abs(vc.r - vc.b) < .06;
  let hero = ss(.6, .2, length(G.hero.xz - w.xz)); var ice = i.fx.z; if (ice > 2.5) { ice = 2. * ot; }
  // tonos planos: sombra fría, medio, luz cálida y brillo; nada de grano, que en píxel solo ensucia
  alb = mix(vec3f(lum(alb)), alb, mix(.80, 1.04, hero)) * vec3f(1.02, .98, .94) * mix(.78, 1., hero); alb *= .88 + select(.24 * step(.52, gr), 0., au);
  // al héroe la luz lo tiñe menos: el violeta sigue violeta junto a una vela
  var L = lm(w.xz); var ll = lum(L); L = mix(vec3f(ll), L, mix(.44, .34, hero)) * min(1., .58 / max(ll, .01)); ll = min(ll, .58);
  // el agua no miente: enseña a quien se esconde en lo oscuro
  if (G.mir.x > .5) { L = max(L, vec3f(.17, .24, .29)); ll = max(ll, .23); } else if (ot > .5 && hero > .5) { L = vec3f(.46, .56, .66); ll = .5; }
  let D = ldir(w.xz, .75);
  var key = normalize(vec3f(G.hero.x - w.x, 1.7, G.hero.z - w.z + .6));
  if (i.tw > .5 && hero > .5 && em < .05) { // brocado
    var bq = vec2f(atan2(lp.x, lp.z) * 1.9, lp.y * 5.2); bq.x += .5 * md(floor(bq.y), 2.); let z = abs(fract(bq) - .5); if (z.x + z.y < .24) { alb = alb * 1.55 + vec3f(.05, .03, 0); }
  }
  key = normalize(mix(key, vec3f(-.55, .75, .6), hero));
  let df = mix(dot(N, D), dot(N, key), .55) * .62 + .38 + by4() * .02; var tn = select(select(select(1.24, .82, df < .76), .44, df < .52), .18, df < .30);
  // el oro y el acero no se sombrean: reflejan. Franja oscura en el horizonte y un golpe de luz encima
  let rf = dot(reflect(-V, N), normalize(vec3f(-.35, .85, .35)));
  if (au) { tn = select(select(select(.85, .42, rf > -.05), 1.35, rf > .35), 2.3, rf > .80); } else if (fe) { tn = select(select(select(.62, .34, rf > 0.), 1.05, rf > .40), 1.9, rf > .84); }
  let fr = pow(1. - max(dot(N, V), 0.), 2.8); let sp = step(.955, dot(N, normalize(key + V))); let gao = mix(.45, 1., ss(-.05, .6, hgt));
  let hue = mix(vec3f(.60, .74, 1.46), vec3f(1.14, 1., .80), ss(.2, .8, tn));
  var c = alb * (L * tn * 1.12 * hue + G.amb * (2.4 + N.y) + vec3f(.030, .034, .048) * (.5 + tn)) * gao + (alb * .8 + .12) * L * sp * .55
    + G.rim * step(.42, fr) * step(-.2, N.y) * (.05 + ll * .46) * (1. + .6 * (1. - hero));
  c += select(vc, tint, i.tw > .5) * em * (2. + .5 * sin(G.tq * 5. + w.x * 3.)); c += alb * i.fx.y * .7 + tint * i.fx.y * fr * 2.2;
  if (ice > 1.5) { let sm = fbm(w.xy * 3. + vec2f(0, -G.tq * 1.6)); c = vec3f(.004, .005, .009) + vec3f(.20, .30, .52) * pow(fr, .8) * (.35 + .9 * sm) + em * vec3f(1.7, 2., 2.6) * step(.3, em); }
  else if (ice > 0.) { let ic = vec3f(.42, .66, .85); c = mix(c, ic * (L * .6 + .05) + ic * fr * .7 + ss(.62, .7, gr) * .25, ice * .72); }
  c = c * (1. + i.fx.x * .6) + vec3f(.13, .09, .06) * i.fx.x;
  if (dz > .02) { c += vec3f(2.6, .6, .10) * ss(.07, .0, nz - dz * .95); }
  // el contorno del reflejo se dibuja aquí: el del sprite se añade al componer y el agua no pasa por ahí
  if (G.mir.x > .5 && fr > .55) { c *= .12; }
  return GB(vec4f(c, 1), vec4f(N.xy * .5 + .5, i.tint.w, 1));
}
// sombra: la misma malla animada, aplastada contra el suelo desde la altura de la antorcha
struct VSh { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) fx: vec2f }
@vertex fn shadowV(v: VIn) -> VSh {
  let o = body(v); let hy = clamp(o.w.y, 0., 1.42); let g = G.hero.xz + (o.w.xz - G.hero.xz) * (1.95 / (1.95 - hy)); let q = (g - G.lmr.xy) * G.lmr.z * 2. - 1.;
  return VSh(vec4f(q.x, -q.y, 0, 1), o.fx.zw);
}
@fragment fn shadowF(i: VSh) -> @location(0) vec4f { if (i.fx.y > .35 || i.fx.x > 1.5) { discard; } return vec4f(1); }

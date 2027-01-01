// El carácter de Sima sobre la sala del motor: bóveda, taracea, orden clásico, aguas y brasas de cada zona.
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
// dibujo del suelo junto a los muros
fn inlay(w: vec3f, big: f32, pa: ptr<function, vec3f>, pn: ptr<function, vec3f>) {
  let B = i32(G.biome); let z = w.xz; if (B == 3) { return; } var alb = *pa; var N = *pn;
  // cenefa de taracea: sigue los muros con ingletes, como el marco de un cuadro, y falta donde se ha gastado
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
    *pa = alb; *pn = N;
}
// cuánto brilla de húmeda la piedra
fn damp() -> f32 { let B = i32(G.biome); return select(select(.7, 1., B == 1), .2, B == 2); }
// la luz de las juntas
fn ember(z: vec2f, big: f32) -> vec3f { let B = i32(G.biome); let ec = select(vec3f(.8, .5, .2), vec3f(1.5, .26, .03), B == 2); let pu = .72 + .28 * sin(G.t * 1.3 + big * 14.); return ec * pu * select(.5, 1., B == 2) * ss(.30, .62, fbm(z * .16 + 21.) + select(.4, 0., B == 2)); }
fn emberWall() -> vec3f { let B = i32(G.biome); return select(vec3f(.8, .5, .2), vec3f(1.3, .24, .03), B == 2); }
fn waterTint() -> vec3f { var tis = array<vec3f, 5>(vec3f(.30, .56, .62), vec3f(.36, .62, .84), vec3f(1), vec3f(.44, .60, .30), vec3f(.46, .38, .72)); return tis[i32(G.biome)]; }
fn trim() -> vec3f { var trs = array<vec3f, 5>(vec3f(.33, .26, .18), vec3f(.40, .37, .31), vec3f(.24, .13, .08), vec3f(.33, .26, .18), vec3f(.42, .29, .11)); return trs[i32(G.biome)]; }
// orden clásico: zócalo, pilastras, arcos ciegos y cornisa dorada. Devuelve cuánto oro hay
fn order(w: vec3f, nn: vec3f, pa: ptr<function, vec3f>, pn: ptr<function, vec3f>) -> f32 {
  let B = i32(G.biome); if (B == 3) { return 0.; } var alb = *pa; var N = *pn; let tr = trim(); let au = vec3f(.62, .38, .10); var gd = 0.;
  { // orden clásico: zócalo, pilastras, arcos ciegos y cornisa dorada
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
  *pa = alb; *pn = N; return gd;
}

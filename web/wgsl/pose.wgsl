// Poses clave. «at» entre 1 y 2 es la preparación del golpe; de 1 a 0, el golpe y la recuperación.
struct Pose { legs: vec2f, arms: vec2f, head: f32, jaw: f32, cloth: f32, rear: f32, open: f32, twist: f32, bend: f32, lift: f32, sq: vec3f }
// el giro sale lanzado, pasa de largo y vuelve al sitio
fn swing(h: f32) -> f32 { return select(mix(0., -.95, h * 2.), mix(-.95, 1.1, h * 2. - 1.), h > .5); }
fn pose(at0: f32, kind: f32, ph: f32) -> Pose {
  let at = floor(at0 * 6. + .5) / 6.; // a saltos, como los fotogramas de un sprite
  let w = saturate(at - 1.); let h = select(saturate(at), 0., at > 1.); let hit = ss(.55, .95, h); // w: carga, h: golpe
  var P = Pose(vec2f(0), vec2f(-h * .9, -h * 2.3), h * .18, -h * 1.9, 0., 0., 0., 0., 0., 0., vec3f(1));
  let k = i32(kind + .5);
  switch (k) {
    case 1: { // mazazo: los dos brazos atrás, y todo el cuerpo cae detrás
      P.arms = vec2f(-2.7 * w - 1.1 * h, -2.9 * w - 1.1 * h); P.bend = -.38 * w + .55 * h; P.head = -.25 * w + .3 * h; P.lift = .10 * w; P.rear = .5 * w;
      P.sq = mix(vec3f(1), vec3f(.92, 1.12, .92), w); P.sq = mix(P.sq, vec3f(1.12, .86, 1.12), hit); P.cloth = .5 * hit;
    }
    case 2: { // barrido: carga la cadera y suelta el giro
      P.twist = 1.0 * w - 1.25 * h; P.arms = vec2f(-.4, -1.5) * max(w, h); P.open = .9 * max(w, h); P.bend = .15 * w + .12 * h; P.cloth = -.5 * w + .7 * hit; P.rear = .25 * w;
    }
    case 3: { // conjuro: brazos al cielo, el cuerpo flota
      let r = max(w, h); P.arms = vec2f(-2.5, -2.5) * r; P.open = .55 * r; P.head = -.4 * r; P.lift = .16 * r; P.cloth = .5 * r; P.bend = -.12 * r; P.rear = .8 * r; P.jaw = -1.2 * r;
    }
    case 4: { // salto: se encoge, se estira en el aire y aplasta al caer
      P.sq = mix(vec3f(1), vec3f(1.16, .74, 1.16), w); P.sq = mix(P.sq, vec3f(.86, 1.2, .86), h * (1. - hit)); P.sq = mix(P.sq, vec3f(1.24, .68, 1.24), hit);
      P.arms = vec2f(1.0 * w - 2.4 * h, .9 * w - 2.4 * h); P.legs = vec2f(-.7, .7) * h; P.bend = .35 * w; P.cloth = .9 * h; P.rear = .3 * w;
    }
    case 5: { // rugido
      let r = max(w, h); let sh = sin(G.tq * 60.) * .05 * r; P.arms = vec2f(-.7, -.7) * r; P.open = 1.15 * r; P.head = -.65 * r + sh; P.bend = -.28 * r + sh; P.jaw = -1.6 * r; P.cloth = .6 * r; P.rear = 1.1 * r; P.sq = mix(vec3f(1), vec3f(1.08, 1.08, 1.08), r);
    }
    case 6: { // surge del suelo, encorvado, y se yergue
      P.bend = 1.1 * w; P.head = .7 * w; P.arms = vec2f(-.5, -.5) * w; P.lift = -1.9 * w * w; P.sq = mix(vec3f(1), vec3f(1.05, .9, 1.05), w);
    }
    case 7: { // roto: de rodillas, sin guardia
      let r = saturate(at); P.bend = .62 * r; P.head = .75 * r; P.arms = vec2f(.25, .35) * r; P.lift = -.17 * r; P.legs = vec2f(-1.0, .9) * r; P.cloth = -.2 * r; P.rear = -.2 * r;
    }
    case 8: { // el héroe corta de derecha a izquierda
      P.twist = .9 * w + swing(h); P.arms = vec2f(-.6, -1.55) * max(w, h); P.open = 1.0 * h; P.bend = .16 * h; P.cloth = .6 * hit;
    }
    case 9: { // y de izquierda a derecha
      P.twist = -.9 * w - swing(h); P.arms = vec2f(-.6, -1.75) * max(w, h); P.open = -.35 * h; P.bend = .16 * h; P.cloth = .6 * hit;
    }
    case 10: { // arco: abre el pecho al tensar y vibra al soltar
      P.twist = -.55 * max(w, h); P.arms = vec2f(-1.45, -1.3 + .8 * h) * max(w, h); P.open = .3 * w; P.head = .08; P.bend = -.08 * h;
    }
    default: { P.arms = P.arms + vec2f(.5, 1.0) * w; P.bend = -.18 * w + .16 * hit; P.twist = .35 * w - .30 * hit; P.rear = .25 * w; }
  }
  return P;
}

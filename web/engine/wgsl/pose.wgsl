// Poses. "at" between 1 and 2 is the wind-up; from 1 to 0, the strike and the recovery.
// Arms: negative raises them forwards. Elbows: positive straightens. Thighs: positive moves forwards. Knees: positive bends.
struct Pose {
  thigh: vec2f, knee: vec2f, arms: vec2f, elb: vec2f, head: f32, jaw: f32, cloth: f32, rear: f32,
  open: vec2f, twist: f32, bend: f32, side: f32, lift: f32, spin: f32, sq: vec3f, sink: f32,
}
// starts slowly, accelerates and stops dead: the blow has weight
fn whip(a: f32, b: f32, x: f32) -> f32 { let t = saturate((x - a) / (b - a)); let q = t * t; return q * (1.6 - .6 * q * t) ; }
// the step: the thigh swings, the knee folds as it passes under and straightens on landing
fn stride(P0: Pose, ph: f32, g: f32) -> Pose {
  var P = P0; let s = vec2f(sin(ph), -sin(ph)); let c = vec2f(cos(ph), -cos(ph)); let run = ss(.55, 1., g);
  P.thigh = s * (.30 + .42 * g) * ss(0., .25, g) + .16 * run;
  let sw = max(vec2f(cos(ph + .45), -cos(ph + .45)), vec2f(0)); // only bends while travelling forwards
  P.knee = vec2f(.06 + .10 * g) + sw * sqrt(sw) * (.55 + 1.05 * run) * ss(0., .3, g);
  // arms opposite to the legs; the weapon hand swings half as much
  P.arms = vec2f(-s.y * .62, -s.x * .30) * g; P.elb = vec2f(-.55 * run - .18 * g * max(s.y, 0.), -.12 * run);
  P.twist = -s.x * .15 * g; P.side = c.x * .022 * g; P.bend = .05 * g + .17 * run; P.head = -.6 * P.bend;
  P.lift = .035 * run * abs(c.x); P.cloth = g * .8;
  return P;
}
fn pose(at: f32, kind: f32, ph: f32, g: f32, t: f32) -> Pose {
  var P = stride(Pose(vec2f(0), vec2f(0), vec2f(0), vec2f(0), 0., 0., 0., 0., vec2f(0), 0., 0., 0., 0., 0., vec3f(1), 0.), ph, g);
  // standing still is also alive: breathe, shift weight between legs and sway the weapon
  let q = 1. - ss(0., .35, g); let br = sin(t * 1.9 + ph);
  P.bend += .025 * br * q; P.arms += vec2f(.05, .035) * br * q; P.side += .025 * sin(t * .7 + ph) * q; P.thigh += vec2f(.10, -.06) * q; P.knee += vec2f(.10, .05) * q; P.head += .04 * sin(t * .9 + ph) * q;
  if (at <= 0.) { return P; }
  let hero = kind > 19.5; let k = i32(kind + .5) - select(0, 20, hero);
  let w = saturate(at - 1.); let u = select(1. - at, 0., at > 1.); // w: wind-up, u: 0 releases the blow, 1 is already back
  let back = 1. - ss(.45, 1., u); // how much of the gesture is left
  // the hero gives no warning: it enters the gesture in a couple of frames
  let e = select(select(1., w * w * (3. - 2. * w), at > 1.), ss(0., .07, u), hero) * back; let hit = whip(.04, .30, u);
  let still = 1. - .75 * g; // while walking, the legs mind their own business
  var A = Pose(vec2f(0), vec2f(0), vec2f(0), vec2f(0), 0., 0., 0., 0., vec2f(0), 0., 0., 0., 0., 0., vec3f(1), 0.);
  switch (k) {
    case 1: { // overhead smash: both arms up, and the whole body falls behind them
      A.arms = mix(vec2f(-2.7, -2.9), vec2f(-.75, -.75), hit); A.elb = mix(vec2f(-.5, -.6), vec2f(.55, .75), hit); A.bend = mix(-.34, .62, hit); A.head = mix(-.1, -.15, hit); A.rear = .5 * w;
      A.thigh = mix(vec2f(-.15, .25), vec2f(-.45, .75), hit) * still; A.knee = mix(vec2f(.1, .2), vec2f(.55, .85), hit) * still; A.cloth = .6 * hit;
    }
    case 2: { // sweep: load the hip and release the turn
      A.twist = mix(1.05, -1.2, hit); A.arms = mix(vec2f(-.3, -.9), vec2f(-.6, -.9), hit); A.elb = mix(vec2f(-.3, -.2), vec2f(.2, 1.), hit); A.open = mix(vec2f(.3, 1.), vec2f(.8, -.1), hit); A.bend = mix(.08, .30, hit);
      A.thigh = mix(vec2f(.35, -.2), vec2f(-.35, .5), hit) * still; A.knee = vec2f(.35, .45) * still; A.cloth = .7 * hit; A.rear = .25 * w;
    }
    case 3: { // spell: gather the light below and raise it
      let r = select(ss(.0, .25, u), w, at > 1.); A.arms = mix(vec2f(-.9), vec2f(-2.35, -2.1), r); A.elb = mix(vec2f(-.7), vec2f(.45, .2), r); A.open = vec2f(.55) * r; A.head = mix(.2, -.4, r); A.bend = mix(.25, -.18, r);
      A.lift = .06 * r; A.cloth = .5 * r; A.rear = .8 * r; A.jaw = -1.2 * r; A.knee = vec2f(.4, .4) * (1. - r) * still;
    }
    case 4: { // leap: crouch, stretch in the air and plant the landing
      let air = 1. - ss(.3, .5, u); let cr = select(ss(.4, .55, u), w, at > 1.);
      A.arms = mix(vec2f(-2.5, -2.6), vec2f(.9, .8), select(1. - air, 1., at > 1.)); A.thigh = mix(vec2f(-.5, .9) * air, vec2f(.85, .55), cr); A.knee = mix(vec2f(1.1, .8) * air, vec2f(1.5, 1.35), cr); A.bend = .5 * cr; A.cloth = .9 * (1. - w); A.rear = .3 * w; A.sq = mix(vec3f(1), vec3f(1.06, .92, 1.06), cr);
    }
    case 5: { // roar
      let r = select(1., w, at > 1.); let sh = sin(t * 60.) * .035 * r; A.arms = vec2f(-.5, -.5) * r; A.elb = vec2f(-.35) * r; A.open = vec2f(1.1) * r; A.head = -.55 * r + sh; A.bend = -.26 * r + sh; A.jaw = -1.6 * r; A.cloth = .6 * r; A.rear = 1.1 * r; A.thigh = vec2f(-.25, .3) * r; A.knee = vec2f(.35, .4) * r; A.sq = mix(vec3f(1), vec3f(1.04), r);
    }
    case 6: { // rises from the ground, hunched, and straightens up
      A.bend = 1.1 * w; A.head = .5 * w; A.arms = vec2f(-.9, -1.3) * w; A.elb = vec2f(-.5) * w; A.lift = -1.9 * w * w; A.thigh = vec2f(1., -.2) * w; A.knee = vec2f(1.3, .9) * w;
    }
    case 7: { // broken: on its knees, guard down
      let r = saturate(at); let sw = sin(t * 2.4) * .05; A.bend = (.5 + sw) * r; A.head = .6 * r; A.arms = vec2f(.25, .35) * r; A.elb = vec2f(.5) * r; A.thigh = vec2f(.12, .75) * r; A.knee = vec2f(1.6, 1.5) * r; A.side = sw * r; A.cloth = -.2 * r;
      return add(P, A, 1.);
    }
    case 8: { // cuts from side to side: the weapon leaves from behind the shoulder and ends up crossed
      A.twist = mix(1.15, -1.05, hit); A.arms = mix(vec2f(-.5, -1.35), vec2f(.35, -.65), hit); A.elb = mix(vec2f(-.4, .1), vec2f(-.2, 1.45), hit); A.open = mix(vec2f(.2, .75), vec2f(.55, -.25), hit); A.bend = mix(.02, .30, hit); A.head = -.12;
      A.thigh = mix(vec2f(.45, -.25), vec2f(-.45, .55), hit) * still; A.knee = mix(vec2f(.3, .35), vec2f(.4, .6), hit) * still; A.cloth = .8 * hit;
    }
    case 9: { // and comes back with a backhand
      A.twist = mix(-1.05, 1.10, hit); A.arms = mix(vec2f(-.2, -.85), vec2f(.5, -.75), hit); A.elb = mix(vec2f(-.3, .3), vec2f(-.1, 1.35), hit); A.open = mix(vec2f(.2, -.45), vec2f(.4, 1.15), hit); A.bend = mix(.22, .14, hit); A.head = -.10;
      A.thigh = mix(vec2f(-.35, .45), vec2f(.5, -.35), hit) * still; A.knee = mix(vec2f(.35, .5), vec2f(.6, .3), hit) * still; A.cloth = .8 * hit;
    }
    case 10: { // bow: opens the chest while drawing and recoils on release
      let r = select(1. - ss(.0, .16, u), w, at > 1.); let rec = ss(0., .10, u) * (1. - ss(.10, .5, u));
      A.twist = .48; A.arms = mix(vec2f(-.62, -.35), vec2f(-.62, -.95), r); A.elb = vec2f(.62, mix(.5, -.55, r)); A.open = vec2f(-.12, mix(.75, .45, r)); A.head = .02; A.bend = -.04 - .12 * rec;
      A.thigh = vec2f(.42, -.36) * still; A.knee = vec2f(.25, .25) * still;
    }
    case 11: { // hand cast: the free arm shoots out and the body follows
      A.twist = mix(-.75, .62, hit); A.arms = mix(vec2f(.35, -.2), vec2f(-1.35, .30), hit); A.elb = mix(vec2f(-1.1, -.2), vec2f(.55, .1), hit); A.open = mix(vec2f(.35, .1), vec2f(-.1, .4), hit); A.bend = mix(-.10, .24, hit); A.head = -.1;
      A.thigh = mix(vec2f(-.2, .1), vec2f(.6, -.45), hit) * still; A.knee = mix(vec2f(.2, .25), vec2f(.45, .25), hit) * still; A.cloth = .7 * hit;
    }
    case 12: { // death: the knees give way, it topples and lies flat. Here "at" goes from 0 to 1
      let kn = ss(0., .45, at); let dn = ss(.35, .85, at);
      A.thigh = mix(vec2f(.35, .15), vec2f(.25, -.10), dn) * kn; A.knee = mix(vec2f(1.35, 1.15), vec2f(.55, .20), dn) * kn; A.arms = mix(vec2f(-.6, -.3), vec2f(-1.5, -.9), dn) * kn; A.elb = vec2f(.4, .3) * kn; A.open = mix(vec2f(.4), vec2f(1., .8), dn) * kn; A.bend = .35 * kn * (1. - dn); A.head = .5 * kn; A.cloth = -.3 * kn;
      return add(A, A, 0.);
    }
    case 13: { // roll. "at" is what is left, from 1 to 0
      let v = 1. - at; let tk = ss(0., .22, v) * (1. - ss(.72, 1., v)); let sp = ss(.04, .86, v);
      A.spin = 6.2832 * sp; A.thigh = vec2f(1.75, 1.55) * tk; A.knee = vec2f(2.0, 1.8) * tk; A.bend = .95 * tk; A.head = .6 * tk; A.arms = vec2f(-1.0, -.7) * tk; A.elb = vec2f(-.6, -.3) * tk; A.cloth = -.8 * tk; A.sink = tk;
      return add(P, A, tk);
    }
    case 14: { // spin: the weapon far out and the body low
      A.arms = vec2f(-.35, -.75); A.elb = vec2f(.5, 1.45); A.open = vec2f(1.15, .95); A.bend = .16; A.thigh = vec2f(.35, .25); A.knee = vec2f(.6, .55); A.cloth = .9;
      return add(P, A, 1.);
    }
    default: { // claw
      A.arms = mix(vec2f(-1.3, -2.1), vec2f(-.8, -.45), hit); A.elb = mix(vec2f(-.4, -.7), vec2f(.4, .6), hit); A.bend = mix(-.14, .42, hit); A.twist = mix(.55, -.6, hit); A.open = mix(vec2f(.3, .5), vec2f(.1, -.1), hit); A.head = mix(-.2, -.1, hit); A.jaw = -1.2;
      A.thigh = mix(vec2f(.25, -.2), vec2f(-.4, .55), hit) * still; A.knee = vec2f(.3, .5) * still; A.rear = .25 * w;
    }
  }
  return add(P, A, e);
}
// adds a gesture to the step; the arms and torso of the step give way
fn add(P: Pose, A: Pose, e: f32) -> Pose {
  var o = P; let r = 1. - .8 * e; if (e <= 0.) { return P; }
  o.thigh = P.thigh * (1. - .5 * e * step(.01, abs(A.thigh.x) + abs(A.knee.x))) + A.thigh * e; o.knee = max(P.knee, vec2f(0)) * (1. - .4 * e) + A.knee * e;
  o.arms = P.arms * r + A.arms * e; o.elb = P.elb * r + A.elb * e; o.open = P.open + A.open * e; o.twist = P.twist * r + A.twist * e; o.bend = P.bend * r + A.bend * e; o.head = P.head * r + A.head * e;
  o.jaw = A.jaw * e; o.cloth = P.cloth + A.cloth * e; o.rear = A.rear * e; o.side = P.side + A.side * e; o.lift = P.lift * r + A.lift * e; o.spin = A.spin; o.sink = A.sink; o.sq = mix(vec3f(1), A.sq, e);
  return o;
}

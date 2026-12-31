// Bloom, contorno de sprite, ondas, gradación y paleta fija.
@group(1) @binding(0) var tS: texture_2d<f32>;
@group(1) @binding(1) var tBl: texture_2d<f32>;
@group(1) @binding(2) var tG: texture_2d<f32>;
@group(1) @binding(3) var tLut: texture_2d<f32>;
override FIRST: bool = false;

@fragment fn down(i: VUv) -> @location(0) vec4f {
  let x = 1. / vec2f(textureDimensions(tS)); var c = vec3f(0);
  var O = array<vec3f, 9>(vec3f(0, 0, .25), vec3f(-1, -1, .125), vec3f(1, -1, .125), vec3f(-1, 1, .125), vec3f(1, 1, .125), vec3f(-2, 0, .0625), vec3f(2, 0, .0625), vec3f(0, -2, .0625), vec3f(0, 2, .0625));
  for (var k = 0; k < 9; k++) { var s = textureSampleLevel(tS, lin, i.v + O[k].xy * x, 0.).rgb; if (FIRST) { s = min(s, vec3f(12.)); } c += s * O[k].z; }
  if (FIRST) { c *= ss(.55, 1.7, max(c.r, max(c.g, c.b))); } return vec4f(c, 1);
}
@fragment fn upF(i: VUv) -> @location(0) vec4f {
  let x = 1. / vec2f(textureDimensions(tS)); var c = vec3f(0);
  for (var a = -1; a <= 1; a++) { for (var b = -1; b <= 1; b++) { c += textureSampleLevel(tS, lin, i.v + vec2f(f32(a), f32(b)) * x, 0.).rgb * select(1., 2., a == 0) * select(1., 2., b == 0); } }
  return vec4f(c / 16., 1);
}
// cada onda empuja los píxeles enteros hacia fuera; el elemento decide el dibujo del frente
fn wave(p: vec2f) -> vec2f {
  var s = vec2f(0);
  for (var i = 0; i < i32(G.post.w); i++) {
    let w = G.wv[i]; let d = (p - w.xy) * vec2f(1., G.we[i].y); var l = length(d); if (l < 1. || l > w.z * 1.5 + 12.) { continue; } let a = atan2(d.y, d.x); let e = i32(G.we[i].x + .5);
    if (e == 1) { l += (vn(vec2f(a * 3., G.t * 9.)) - .5) * w.z * .34; } else if (e == 2) { l *= cos(md(a + .5236, 1.0472) - .5236) * 1.07; } else if (e == 3) { l += (vn(vec2f(a * 9., floor(G.t * 24.))) - .5) * w.z * .42; }
    let k = (l - w.z) / (w.z * .16 + 3.); s += normalize(d) * exp(-k * k) * w.w * select(1., cos(k * 2.4), e == 0);
  }
  return s;
}
fn aces(x: vec3f) -> vec3f { return saturate((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)); }
@fragment fn comp(i: VUv) -> @location(0) vec4f {
  FC = i.pos.xy; let mx = vec2i(G.res) - 1; let q = clamp(vec2i(FC - wave(FC)), vec2i(0), mx); var c = min(textureLoad(tS, q, 0).rgb, vec3f(30.)); let NT = vec3f(.3, .59, .11);
  // contorno de sprite: negro por fuera, aristas marcadas por dentro
  let g = textureLoad(tG, q, 0); let me = g.b > .45; let lu = dot(c, NT); var edge = 0.; var top = 0.; var nd = 0.;
  var D = array<vec2i, 4>(vec2i(1, 0), vec2i(-1, 0), vec2i(0, -1), vec2i(0, 1));
  for (var k = 0; k < 4; k++) {
    let h = textureLoad(tG, clamp(q + D[k], vec2i(0), mx), 0); let hm = h.b > .45; let dif = abs(h.b - g.b) > .004;
    if (hm && !me) { edge = 1.; } else if (hm && me && dif && g.b < h.b) { edge = max(edge, .8); } else if (me && !dif && k == 2) { nd = g.g - h.g; } if (me && !hm && k == 2) { top = 1.; }
  }
  c *= mix(1., mix(.10, 1., ss(.7, 2.2, lu)), edge); if (me && abs(nd) > .10) { c *= 1. + clamp(nd * 1.6, -.45, .55); }
  c *= 1. + top * .55; c += vec3f(.012, .013, .018) * top; c += textureSampleLevel(tBl, lin, i.v, 0.).rgb * .24;
  // pan de oro: un píxel muy claro chispea en cruz un instante
  let T = floor(G.t * 7.);
  for (var k = 0; k < 9; k++) {
    let m = (k + 1) / 2; let e = select(m - 2, m, m < 3); let d = select(select(vec2i(0, e), vec2i(e, 0), (k & 1) == 1), vec2i(0), k == 0) * select(1, -1, k > 4); let z = clamp(q + d, vec2i(0), mx);
    if (h21(vec2f(z) + T * 17.) < .9965) { continue; } let s = min(textureLoad(tS, z, 0).rgb, vec3f(4.)); if (dot(s, NT) > .62 && s.r > s.b * 1.5) { c += vec3f(1.5, 1.2, .75) * select(select(.35, .9, abs(d.x + d.y) == 1), 1.6, k == 0); }
  }
  c *= G.grade * G.bri;
  // el brillo se comprime sin perder el tono: el fuego sigue naranja y solo el corazón llega a blanco
  let hm = max(c.r, max(c.g, c.b)); if (hm > .9) { c = mix(c * (.9 + (hm - .9) / (1. + (hm - .9) * .75)) / hm, c, ss(4., 11., hm)); }
  c = pow(aces(c), vec3f(.4545)); c = mix(c, c * c * (3. - 2. * c), .50); let l = dot(c, NT); c = mix(vec3f(l), c, 1.30 - G.post.z * 1.15); c *= mix(G.shade, vec3f(1.05, 1., .92), ss(.02, .36, l));
  c = mix(c, vec3f(l * .62, l * .78, l * 1.15) + vec3f(.004, .008, .022), G.dark * .62 * ss(.8, .45, l));
  let dc = i.v - .5; let r = dot(dc, dc); c *= 1. - ss(.10, .55, r) * mix(.78, .95, G.dark); c = mix(c, vec3f(.42, .0, .02) * (.35 + l), ss(.06, .42, r) * (G.post.x * .7 + G.post.y * (.32 + .14 * sin(G.t * 5.))));
  c *= G.fade;
  // paleta fija con tramado ordenado; en las figuras casi nada, para que se lean en manchas limpias
  c = saturate(c + by4() * mix(.022, .050, ss(.02, .3, l)) * select(1., .35, me)); let k = vec3i(c * 31. + .5); return vec4f(textureLoad(tLut, vec2i(k.b * 32 + k.r, k.g), 0).rgb, 1);
}
@fragment fn dbg(i: VUv) -> @location(0) vec4f {
  // los mapas de luz son cuadrados y cubren el suelo; el resto ya tiene la forma de la pantalla
  let d = textureDimensions(tS); let ar = select(1., G.res.x / G.res.y, d.x == d.y); let q = (i.v - .5) * vec2f(max(ar, 1.), max(1. / ar, 1.)) + .5; if (any(q < vec2f(0)) || any(q > vec2f(1))) { return vec4f(.015, .013, .012, 1); }
  let c = textureSampleLevel(tS, lin, q, 0.).rgb; return vec4f(pow(c / (1. + c) * 1.25, vec3f(.4545)), 1);
}

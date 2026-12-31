// El agua como superficie: una ecuación de onda sobre una rejilla pegada al mundo, que las pisadas empujan.
@group(1) @binding(0) var tH: texture_2d<f32>;
@group(1) @binding(1) var tWm: texture_2d<f32>;
@group(1) @binding(2) var outH: texture_storage_2d<rgba16float, write>;
@group(1) @binding(3) var<uniform> D: array<vec4f, 64>; // x, y, radio y fuerza de cada golpe
const S = 256; // celdas de la rejilla, ocho por casilla

fn at(p: vec2i) -> f32 { return textureLoad(tH, p & vec2i(S - 1), 0).r; }
@compute @workgroup_size(8, 8) fn swell(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); let q = (vec2f(p) + .5) / 8.; let w = q + 32. * floor((G.hero.xz - q) / 32. + .5); // la repetición más cercana al héroe
  // solo se mueve donde hay agua; en la orilla rebota
  let lv = max(textureSampleLevel(tWm, lin, w / 64., 0.).r, oth(w)); if (lv < .49 || solid(w) > .9) { textureStore(outH, p, vec4f(0)); return; }
  let s = textureLoad(tH, p, 0).rg; var L = -4. * s.r;
  var E = array<vec2i, 4>(vec2i(1, 0), vec2i(-1, 0), vec2i(0, 1), vec2i(0, -1));
  for (var k = 0; k < 4; k++) { let v = w + vec2f(E[k]) / 8.; let dry = solid(v) > .9 || max(textureSampleLevel(tWm, lin, v / 64., 0.).r, oth(v)) < .49; L += select(at(p + E[k]), s.r, dry); }
  var h = s.r + (s.r - s.g) * .982 + L * .22; h *= .990;
  for (var k = 0; k < i32(G.mir.y); k++) { let d = D[k]; let e = length(w - d.xy) / d.z; if (e < 1.) { h -= (1. - e * e) * (1. - e * e) * d.w * .075; } }
  for (var k = 0; k < i32(G.post.w); k++) { let v = G.ww[k]; let e = (length(w - v.xy) - v.z) / .30; h += exp(-e * e) * v.w * .022; } // las explosiones también
  textureStore(outH, p, vec4f(clamp(h, -1.5, 1.5), s.r, 0, 0));
}

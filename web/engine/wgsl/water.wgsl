// Water as a surface: a wave equation on a grid fixed to the world, pushed by footsteps.
@group(1) @binding(0) var tH: texture_2d<f32>;
@group(1) @binding(1) var tWm: texture_2d<f32>;
@group(1) @binding(2) var outH: texture_storage_2d<rgba16float, write>;
@group(1) @binding(3) var<uniform> D: array<vec4f, 64>; // x, z, radius and strength of each hit
const S = 256; // grid cells, eight per tile

fn at(p: vec2i) -> f32 { return textureLoad(tH, p & vec2i(S - 1), 0).r; }
@compute @workgroup_size(8, 8) fn swell(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); let q = (vec2f(p) + .5) / 8.; let w = q + 32. * floor((G.hero.xz - q) / 32. + .5); // the repetition closest to the hero
  // it only moves where there is water; at the shore it bounces
  let lv = max(textureSampleLevel(tWm, lin, w / MAP, 0.).r, oth(w)); if (lv < .49 || solid(w) > .9) { textureStore(outH, p, vec4f(0)); return; }
  let s = textureLoad(tH, p, 0).rg; var L = -4. * s.r;
  var E = array<vec2i, 4>(vec2i(1, 0), vec2i(-1, 0), vec2i(0, 1), vec2i(0, -1));
  for (var k = 0; k < 4; k++) { let v = w + vec2f(E[k]) / 8.; let dry = solid(v) > .9 || max(textureSampleLevel(tWm, lin, v / MAP, 0.).r, oth(v)) < .49; L += select(at(p + E[k]), s.r, dry); }
  var h = s.r + (s.r - s.g) * .982 + L * .22; h *= .990;
  for (var k = 0; k < i32(G.mir.y); k++) { let d = D[k]; let e = length(w - d.xy) / d.z; if (e < 1.) { h -= (1. - e * e) * (1. - e * e) * d.w * .075; } }
  for (var k = 0; k < i32(G.post.w); k++) { let v = G.ww[k]; let e = (length(w - v.xy) - v.z) / .30; h += exp(-e * e) * v.w * .022; } // blasts too
  textureStore(outH, p, vec4f(clamp(h, -1.5, 1.5), s.r, 0, 0));
}

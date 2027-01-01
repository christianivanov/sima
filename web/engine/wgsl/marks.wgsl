// Default lights: a disc and pale motes.
fn glass(u: vec2f) -> vec4f { let r = length(u); return vec4f(vec3f(1), step(r, .8)); }
fn mote(t: f32, seed: f32) -> Mote { let f = .5 + .5 * sin(t * (.6 + seed) + seed * 40.); return Mote(10., .016 + seed * .02, vec4f(1., 1., 1.1, f)); }

// Default character of the room: no ornaments. Each game can bring its own.
fn vault(z: vec2f) -> vec3f { return vec3f(0); }
fn inlay(w: vec3f, big: f32, pa: ptr<function, vec3f>, pn: ptr<function, vec3f>) {}
fn damp() -> f32 { return .15; }
fn ember(z: vec2f, big: f32) -> vec3f { return vec3f(0); }
fn emberWall() -> vec3f { return vec3f(0); }
fn waterTint() -> vec3f { return vec3f(.30, .55, .75); }
fn trim() -> vec3f { return select(vec3f(.34, .42, .58), vec3f(.62, .36, .25), G.biome > .5); }
fn order(w: vec3f, nn: vec3f, pa: ptr<function, vec3f>, pn: ptr<function, vec3f>) -> f32 { return 0.; }

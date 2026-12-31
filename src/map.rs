//! Generación de plantas: salas, cavernas, claustros y arenas de jefe.
use crate::rng::Rng;
pub const N: usize = 64;
pub const NI: i32 = N as i32;

#[derive(Clone)]
pub struct Prop {
    pub x: f32,
    pub y: f32,
    pub kind: u8,
    pub a: f32,
    pub s: f32,
    pub on: bool,
    pub t: f32,
}
// tipos de prop: 0 urna, 1 cofre, 2 brasero, 3 pilar, 4 huesos, 5 velas, 6 cristal, 7 hongos, 8 santuario, 9 escombro,
// 10 hermano caído, 11 vela que flota
/// Lado de la rejilla del agua: dos muestras por casilla.
pub const NW: usize = N * 2;
/// Orilla y calado a partir del cual se puede cruzar.
pub const SHORE: f32 = 0.5;
pub const DEEP: f32 = 0.56;

pub struct Map {
    pub wall: Vec<u8>,
    pub seen: Vec<u8>,
    /// Altura del agua: por encima de `SHORE` moja, por encima de `DEEP` cubre.
    pub water: Vec<u8>,
    pub flow: Vec<u16>,
    pub props: Vec<Prop>,
    pub spawn: (f32, f32),
    pub exit: (f32, f32),
    pub biome: u8,
    pub version: u32,
}
#[inline]
pub fn ix(x: i32, y: i32) -> usize {
    (y * NI + x) as usize
}

impl Map {
    pub fn empty() -> Self {
        Map {
            wall: vec![1; N * N],
            seen: vec![0; N * N],
            water: vec![0; NW * NW],
            flow: vec![u16::MAX; N * N],
            props: vec![],
            spawn: (32., 32.),
            exit: (32., 32.),
            biome: 0,
            version: 0,
        }
    }
    #[inline]
    pub fn solid(&self, x: i32, y: i32) -> bool {
        x < 0 || y < 0 || x >= NI || y >= NI || self.wall[ix(x, y)] != 0
    }
    pub fn solid_f(&self, x: f32, y: f32) -> bool {
        self.solid(x.floor() as i32, y.floor() as i32)
    }

    fn carve(&mut self, x: i32, y: i32, w: i32, h: i32) {
        for j in y..y + h {
            for i in x..x + w {
                if i > 1 && j > 1 && i < NI - 2 && j < NI - 2 {
                    self.wall[ix(i, j)] = 0;
                }
            }
        }
    }
    fn corridor(&mut self, a: (i32, i32), b: (i32, i32), r: &mut Rng) {
        let (mut x, mut y) = a;
        let hor = r.p(0.5);
        let w = if r.p(0.3) { 4 } else { 3 };
        for leg in 0..2 {
            if (leg == 0) == hor {
                while x != b.0 {
                    self.carve(x - 1, y - 1, w, w);
                    x += (b.0 - x).signum();
                }
            } else {
                while y != b.1 {
                    self.carve(x - 1, y - 1, w, w);
                    y += (b.1 - y).signum();
                }
            }
        }
        self.carve(x - 1, y - 1, w, w);
    }

    /// `bro`: qué hermano espera en esta planta, si queda alguno.
    pub fn generate(&mut self, depth: u32, boss: bool, bro: Option<u8>, r: &mut Rng) {
        self.version += 1;
        self.wall.iter_mut().for_each(|w| *w = 1);
        self.seen.iter_mut().for_each(|w| *w = 0);
        self.props.clear();
        self.biome = (((depth - 1) / 5) % 5) as u8;
        let mut rooms: Vec<(i32, i32, i32, i32)> = vec![];
        if boss {
            let c = 30;
            let rad = 12.5;
            for y in 0..NI {
                for x in 0..NI {
                    let (dx, dy) = ((x - 32) as f32, (y - c) as f32);
                    if (dx * dx + dy * dy).sqrt() < rad + ((dx.atan2(dy)) * 8.0).sin() * 0.8 {
                        self.wall[ix(x, y)] = 0;
                    }
                }
            }
            self.carve(30, 40, 5, 14);
            self.spawn = (32.5, 51.0);
            self.exit = (32.5, 24.5);
            for k in 0..6 {
                let a = k as f32 * 1.0472 + 0.52;
                let (px, py) = (32.5 + a.cos() * 8.2, 30.5 + a.sin() * 8.2);
                self.wall[ix(px as i32, py as i32)] = 2;
                self.props.push(Prop { x: 32.5 + a.cos() * 10.6, y: 30.5 + a.sin() * 10.6, kind: 2, a: 0., s: 1., on: true, t: 0. });
            }
        } else {
            let kind = if depth <= 2 { 0 } else { r.i(3) };
            match kind {
                0 | 2 => {
                    let want = if kind == 0 { 9 } else { 12 };
                    let mut tries = 0;
                    while rooms.len() < want && tries < 400 {
                        tries += 1;
                        let (w, h) = if kind == 0 { (r.ri(8, 14), r.ri(7, 12)) } else { (r.ri(7, 10), r.ri(7, 10)) };
                        let (x, y) = (r.ri(3, NI - w - 4), r.ri(3, NI - h - 4));
                        if rooms.iter().any(|q| x < q.0 + q.2 + 2 && q.0 < x + w + 2 && y < q.1 + q.3 + 2 && q.1 < y + h + 2) {
                            continue;
                        }
                        rooms.push((x, y, w, h));
                    }
                    for q in rooms.clone() {
                        self.carve(q.0, q.1, q.2, q.3);
                        if q.2 >= 9 && q.3 >= 9 && r.p(0.75) {
                            // columnatas
                            for (i, j) in [(2, 2), (q.2 - 3, 2), (2, q.3 - 3), (q.2 - 3, q.3 - 3)] {
                                self.wall[ix(q.0 + i, q.1 + j)] = 2;
                            }
                        }
                    }
                    let cen = |q: &(i32, i32, i32, i32)| (q.0 + q.2 / 2, q.1 + q.3 / 2);
                    let mut inn = vec![0usize];
                    let mut out: Vec<usize> = (1..rooms.len()).collect();
                    while !out.is_empty() {
                        let mut best = (i32::MAX, 0, 0);
                        for &a in &inn {
                            for (k, &b) in out.iter().enumerate() {
                                let (p, q) = (cen(&rooms[a]), cen(&rooms[b]));
                                let d = (p.0 - q.0).abs() + (p.1 - q.1).abs();
                                if d < best.0 {
                                    best = (d, a, k);
                                }
                            }
                        }
                        let b = out.remove(best.2);
                        self.corridor(cen(&rooms[best.1]), cen(&rooms[b]), r);
                        inn.push(b);
                    }
                    for _ in 0..3 {
                        let (a, b) = (r.i(rooms.len()), r.i(rooms.len()));
                        if a != b {
                            self.corridor(cen(&rooms[a]), cen(&rooms[b]), r);
                        }
                    }
                }
                _ => {
                    for y in 3..NI - 3 {
                        for x in 3..NI - 3 {
                            self.wall[ix(x, y)] = r.p(0.44) as u8;
                        }
                    }
                    for _ in 0..5 {
                        let o = self.wall.clone();
                        for y in 2..NI - 2 {
                            for x in 2..NI - 2 {
                                let mut c = 0;
                                for j in -1..=1 {
                                    for i in -1..=1 {
                                        c += o[ix(x + i, y + j)] as i32;
                                    }
                                }
                                self.wall[ix(x, y)] = (c >= 5) as u8;
                            }
                        }
                    }
                    // ensancha los pasos estrechos
                    let o = self.wall.clone();
                    for y in 3..NI - 3 {
                        for x in 3..NI - 3 {
                            if o[ix(x, y)] == 0 {
                                self.wall[ix(x + 1, y)] = 0;
                                self.wall[ix(x, y + 1)] = 0;
                                self.wall[ix(x + 1, y + 1)] = 0;
                            }
                        }
                    }
                }
            }
            // componente mayor
            let mut comp = vec![0u16; N * N];
            let mut best = (0, 0u16);
            let mut id = 0;
            for s in 0..N * N {
                if self.wall[s] == 0 && comp[s] == 0 {
                    id += 1;
                    let mut st = vec![s];
                    comp[s] = id;
                    let mut c = 0;
                    while let Some(p) = st.pop() {
                        c += 1;
                        for q in [p - 1, p + 1, p - N, p + N] {
                            if self.wall[q] == 0 && comp[q] == 0 {
                                comp[q] = id;
                                st.push(q);
                            }
                        }
                    }
                    if c > best.0 {
                        best = (c, id);
                    }
                }
            }
            for s in 0..N * N {
                if self.wall[s] == 0 && comp[s] != best.1 {
                    self.wall[s] = 1;
                }
            }
            // entrada y salida: los dos puntos más alejados
            let open: Vec<usize> = (0..N * N).filter(|&s| self.wall[s] == 0 && self.roomy((s % N) as i32, (s / N) as i32)).collect();
            let s0 = open[r.i(open.len())];
            self.bfs((s0 % N) as i32, (s0 / N) as i32);
            let far = |m: &Map| *open.iter().max_by_key(|&&s| if m.flow[s] == u16::MAX { 0 } else { m.flow[s] }).unwrap();
            let a = far(self);
            self.bfs((a % N) as i32, (a / N) as i32);
            let b = far(self);
            self.spawn = ((a % N) as f32 + 0.5, (a / N) as f32 + 0.5);
            self.exit = ((b % N) as f32 + 0.5, (b / N) as f32 + 0.5);
        }
        self.decorate(boss, r);
        if let Some(b) = bro {
            self.seat(b);
        }
        self.flood(boss);
    }
    /// Sienta al hermano en un hueco despejado, a medio camino entre la entrada y la salida.
    fn seat(&mut self, b: u8) {
        self.bfs(self.spawn.0 as i32, self.spawn.1 as i32);
        let goal = self.flow[ix(self.exit.0 as i32, self.exit.1 as i32)] as i32 * 9 / 20;
        let mut best = (i32::MAX, 0, 0);
        for y in 4..NI - 5 {
            for x in 4..NI - 5 {
                let open = (-1..=2).all(|j| (-1..=1).all(|i| !self.solid(x + i, y + j)));
                let d = (self.flow[ix(x, y)] as i32 - goal).abs();
                let free = !self.props.iter().any(|p| matches!(p.kind, 1 | 2 | 8) && (p.x - x as f32).hypot(p.y - y as f32) < 2.5);
                if open && free && d < best.0 {
                    best = (d, x, y);
                }
            }
        }
        if best.0 < i32::MAX {
            let (x, y) = (best.1 as f32 + 0.5, best.2 as f32 + 0.5);
            self.props.retain(|p| (p.x - x).hypot(p.y - y) > 1.1);
            self.props.push(Prop { x, y, kind: 10, a: b as f32, s: 1., on: true, t: 0. });
        }
    }
    /// Nivel del agua en un punto, entre 0 y 1.
    pub fn depth_at(&self, x: f32, y: f32) -> f32 {
        let (u, v) = ((x * 2. - 0.5).clamp(0., NW as f32 - 1.01), (y * 2. - 0.5).clamp(0., NW as f32 - 1.01));
        let (i, j, f, g) = (u as usize, v as usize, u.fract(), v.fract());
        let at = |i: usize, j: usize| self.water[j * NW + i] as f32 / 255.;
        (at(i, j) * (1. - f) + at(i + 1, j) * f) * (1. - g) + (at(i, j + 1) * (1. - f) + at(i + 1, j + 1) * f) * g
    }
    /// Charcos donde la losa se ha hundido y unas cuantas pozas hondas con velas flotando.
    /// Lleva su propio azar, sacado de los muros: así el agua no mueve nada de lo demás.
    fn flood(&mut self, boss: bool) {
        self.water.fill(0);
        if self.biome == 2 {
            return; // en la fragua no queda ni gota
        }
        let seed = self.wall.iter().fold(0xcbf2_9ce4_8422_2325u64, |h, &w| (h ^ w as u64).wrapping_mul(0x100_0000_01b3));
        let mut r = Rng::new(seed);
        let salt = seed as u32;
        let hash = |x: i32, y: i32| {
            let mut h = (x as u32).wrapping_mul(0x9E37_79B1) ^ (y as u32).wrapping_mul(0x85EB_CA77) ^ salt;
            h = (h ^ h >> 15).wrapping_mul(0x2C1B_3C6D);
            h = (h ^ h >> 12).wrapping_mul(0x297A_2D39);
            (h ^ h >> 15) as f32 / u32::MAX as f32
        };
        let vn = |x: f32, y: f32| {
            let (i, j) = (x.floor(), y.floor());
            let s = |t: f32| t * t * (3. - 2. * t);
            let (f, g) = (s(x - i), s(y - j));
            let (i, j) = (i as i32, j as i32);
            (hash(i, j) * (1. - f) + hash(i + 1, j) * f) * (1. - g) + (hash(i, j + 1) * (1. - f) + hash(i + 1, j + 1) * f) * g
        };
        let mut pools: Vec<(f32, f32, f32)> = vec![];
        let want = if boss { 0 } else { 2 + (r.f() < 0.4) as usize };
        for k in 0..600 {
            if pools.len() >= want {
                break;
            }
            let (x, y) = (r.ri(4, NI - 5), r.ri(4, NI - 5));
            // en mitad de una sala, si la hay: cortadas por un muro parecen un error
            let tall = if k < 450 { 2 } else { 1 };
            let open = (-tall..=tall).all(|j| (-2..=2).all(|i| !self.solid(x + i, y + j)));
            let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
            // la primera queda cerca de la entrada, para que se descubra pronto
            let near = (fx - self.spawn.0).hypot(fy - self.spawn.1);
            let fits = if pools.is_empty() { (3.5..if k < 300 { 13. } else { 99. }).contains(&near) } else { near > 9. };
            if open && fits && (fx - self.exit.0).hypot(fy - self.exit.1) > 5. && pools.iter().all(|p| (p.0 - fx).hypot(p.1 - fy) > 9.) {
                pools.push((fx, fy, r.r(1.7, 2.5)));
            }
        }
        // cada hermano caído tiene el agua delante
        pools.extend(self.props.iter().filter(|p| p.kind == 10).map(|p| (p.x, p.y + 1.5, 1.7)));
        // cada planta tiene su humedad: casi todas están secas salvo las pozas, y de vez en cuando toca una inundada
        let damp = match r.f() {
            f if f < 0.5 => 9.,
            f if f < 0.85 => 0.09,
            _ => 0.03,
        };
        let low = [0.505, 0.545, 9., 0.50, 0.52][self.biome as usize] + damp;
        for j in 0..NW {
            for i in 0..NW {
                let (x, y) = (i as f32 * 0.5 + 0.25, j as f32 * 0.5 + 0.25);
                let (mut u, mut v, mut a, mut f) = (x * 0.31, y * 0.31, 0.5, 0.031);
                for _ in 0..3 {
                    f += a * vn(u, v);
                    (u, v, a) = (u * 2.03 + 17.1, v * 2.03 + 17.1, a * 0.5);
                }
                f += SHORE - low;
                for p in &pools {
                    let d = ((x - p.0).hypot((y - p.1) * 1.25) + (vn(x * 1.3, y * 1.3) - 0.5) * 0.9) / p.2;
                    f = f.max(SHORE + 0.20 * (1. - d));
                }
                self.water[j * NW + i] = (f.clamp(0., 1.) * 255.) as u8;
            }
        }
        for p in pools.iter().take(want) {
            for k in 0..3 {
                let a = k as f32 * 2.1 + r.r(0., 1.2);
                let (x, y) = (p.0 + a.cos() * p.2 * 0.42, p.1 + a.sin() * p.2 * 0.34);
                if !self.box_hit(x, y, 0.2) {
                    self.props.push(Prop { x, y, kind: 11, a: r.r(0., 6.28), s: r.r(0.85, 1.2), on: true, t: r.f() * 9. });
                }
            }
        }
    }
    pub fn roomy(&self, x: i32, y: i32) -> bool {
        for j in -1..=1 {
            for i in -1..=1 {
                if self.solid(x + i, y + j) {
                    return false;
                }
            }
        }
        true
    }

    fn decorate(&mut self, boss: bool, r: &mut Rng) {
        let (sp, ex) = (self.spawn, self.exit);
        for y in 2..NI - 2 {
            for x in 2..NI - 2 {
                if self.wall[ix(x, y)] != 0 {
                    continue;
                }
                let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
                if (fx - ex.0).hypot(fy - ex.1) < 2.6 || (fx - sp.0).hypot(fy - sp.1) < 1.5 {
                    continue;
                }
                let near = [(1, 0), (-1, 0), (0, 1), (0, -1)].iter().find(|d| self.solid(x + d.0, y + d.1)).copied();
                let mut put = |k: u8, dx: f32, dy: f32, s: f32, r: &mut Rng| {
                    let a = r.r(0., 6.28);
                    self.props.push(Prop { x: fx + dx, y: fy + dy, kind: k, a, s, on: true, t: r.f() * 9. })
                };
                if let Some(d) = near {
                    let (ox, oy) = (d.0 as f32 * 0.2, d.1 as f32 * 0.2);
                    let q = r.f();
                    if q < 0.035 && !boss {
                        put(2, ox * 0.6, oy * 0.6, 1.0, r);
                    } else if q < 0.09 {
                        put(5, ox, oy, r.r(0.8, 1.2), r);
                    } else if q < 0.16 {
                        put(0, ox, oy, r.r(0.85, 1.15), r);
                        if r.p(0.5) {
                            put(0, ox + r.r(-0.4, 0.4), oy + r.r(-0.4, 0.4), r.r(0.7, 1.0), r);
                        }
                    } else if q < 0.24 {
                        put(9, ox, oy, r.r(0.7, 1.3), r);
                    } else if q < 0.31 {
                        put(if self.biome == 3 { 7 } else { 6 }, ox, oy, r.r(0.6, 1.3), r);
                    }
                } else {
                    let q = r.f();
                    if q < 0.02 {
                        put(4, 0., 0., r.r(0.8, 1.2), r);
                    } else if q < 0.03 {
                        put(9, 0., 0., r.r(0.5, 0.9), r);
                    } else if q < 0.036 && self.biome == 3 {
                        put(7, 0., 0., 1., r);
                    }
                }
            }
        }
        if !boss {
            let pick = |m: &Map, r: &mut Rng| {
                for _ in 0..200 {
                    let (x, y) = (r.ri(3, NI - 4), r.ri(3, NI - 4));
                    if m.roomy(x, y) {
                        let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
                        if (fx - sp.0).hypot(fy - sp.1) > 10. && (fx - ex.0).hypot(fy - ex.1) > 5. {
                            return Some((fx, fy));
                        }
                    }
                }
                None
            };
            for _ in 0..r.ri(2, 4) {
                if let Some(p) = pick(self, r) {
                    self.props.push(Prop { x: p.0, y: p.1, kind: 1, a: 0., s: 1., on: true, t: 0. });
                }
            }
            for _ in 0..r.ri(1, 2) {
                if let Some(p) = pick(self, r) {
                    let k = r.i(4) as f32;
                    self.props.push(Prop { x: p.0, y: p.1, kind: 8, a: k, s: 1., on: true, t: 0. });
                }
            }
        }
    }
    /// Campo de flujo: distancia de cada celda al jugador. Toda la horda lo comparte.
    pub fn bfs(&mut self, x: i32, y: i32) {
        self.flow.iter_mut().for_each(|f| *f = u16::MAX);
        if self.solid(x, y) {
            return;
        }
        let mut q = Vec::with_capacity(2048);
        q.push(ix(x, y));
        self.flow[ix(x, y)] = 0;
        let mut h = 0;
        while h < q.len() {
            let p = q[h];
            h += 1;
            let d = self.flow[p] + 1;
            for n in [p - 1, p + 1, p - N, p + N] {
                if self.wall[n] == 0 && self.flow[n] > d {
                    self.flow[n] = d;
                    q.push(n);
                }
            }
        }
    }
    pub fn los(&self, x0: f32, y0: f32, x1: f32, y1: f32) -> bool {
        let d = (x1 - x0).hypot(y1 - y0);
        let n = (d * 3.5) as i32 + 1;
        for i in 1..n {
            let t = i as f32 / n as f32;
            if self.solid_f(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) {
                return false;
            }
        }
        true
    }
    pub fn slide(&self, x: &mut f32, y: &mut f32, dx: f32, dy: f32, r: f32) -> bool {
        let mut hit = false;
        let nx = *x + dx;
        if !self.box_hit(nx, *y, r) {
            *x = nx
        } else {
            hit = true
        }
        let ny = *y + dy;
        if !self.box_hit(*x, ny, r) {
            *y = ny
        } else {
            hit = true
        }
        hit
    }
    pub fn box_hit(&self, x: f32, y: f32, r: f32) -> bool {
        self.solid_f(x - r, y - r) || self.solid_f(x + r, y - r) || self.solid_f(x - r, y + r) || self.solid_f(x + r, y + r)
    }
}

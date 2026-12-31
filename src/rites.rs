//! Los ritos: cinemáticas, la vigilia, la luz como regla y el taller de exvotos.
use super::*;

/// Escena guionizada. Mientras dura, el mundo contiene la respiración: nadie ataca y se puede saltar.
#[derive(Default)]
pub struct Cine {
    /// 1 entrada del jefe, 2 cambio de fase, 3 muerte del jefe, 4 prólogo de zona
    pub k: u8,
    pub t: f32,
    pub dur: f32,
    x: f32,
    y: f32,
    beat: u32,
    /// Camino del umbral al héroe, para que la cámara no cruce muros.
    path: Vec<(f32, f32)>,
}
/// La vigilia: noventa segundos en una sala redonda mientras se apagan los seis braseros.
#[derive(Default)]
pub struct Vigil {
    pub on: bool,
    pub t: f32,
    next: f32,
    offers: u8,
    pub pending: bool,
    pub cards: [u8; 3],
    pub have: [u8; NBOON],
    out: usize,
    elite: bool,
    cd: [f32; NBOON],
}
pub const NBOON: usize = 8;
pub const VIGIL: f32 = 90.;
const CROWN: usize = 0;
const VAULT: usize = 1;
const TIDE: usize = 2;
const ZEAL: usize = 3;
const WIND: usize = 4;
const BALM: usize = 5;
const WAX: usize = 6;
const HALO: usize = 7;
/// Luz del escenario medida en la gráfica: una rejilla de 32×32 alrededor de la cámara.
/// Los tres primeros valores son origen y lado; el resto, luminancia.
pub const LUX: usize = 32;

impl Game {
    // ── cinemáticas
    pub fn play(&mut self, k: u8, dur: f32, x: f32, y: f32) {
        if !self.bot {
            self.cine = Cine { k, dur, x, y, ..Default::default() };
        }
    }
    pub fn skip(&mut self) {
        if self.cine.k > 0 {
            self.cine.t = self.cine.t.max(self.cine.dur - 0.01);
        }
    }
    pub fn prologue(&mut self) {
        let e = self.map.exit;
        self.play(4, 9., e.0, e.1);
        self.map.bfs(self.x as i32, self.y as i32);
        let mut p = ix(e.0 as i32, e.1 as i32);
        let mut path = vec![];
        while self.map.flow[p] != u16::MAX && path.len() < 4096 {
            let (x, y) = ((p % N) as f32 + 0.5, (p / N) as f32 + 0.5);
            let l = self.lean_at(x, y);
            path.push((x + l.0 * 0.8, y + l.1 * 0.8));
            if self.map.flow[p] == 0 {
                break;
            }
            p = [p - 1, p + 1, p - N, p + N].into_iter().min_by_key(|&n| self.map.flow[n]).unwrap_or(p);
        }
        self.cam = path.first().copied().unwrap_or(e);
        self.cine.path = path;
    }
    /// Avanza la escena. Devuelve si esta vuelta era suya.
    pub fn cine_step(&mut self, dt: f32) -> bool {
        if self.cine.k == 0 {
            return false;
        }
        self.time += dt;
        self.cine.t += dt;
        let (k, t, dur, x, y) = (self.cine.k, self.cine.t, self.cine.dur, self.cine.x, self.cine.y);
        let end = t >= dur;
        // un pulso cada décima y media marca el ritmo de chispas y cascotes
        let beat = (t / 0.15) as u32;
        let tick = beat != self.cine.beat;
        self.cine.beat = beat;
        let near = |c: f32, g: f32, v: f32| c + (g - c) * (1. - (-v * dt).exp());
        let boss = self.en.iter().position(|e| e.rar == 3 && !e.dead);
        match (k, boss) {
            (4, _) => {
                // la cámara recorre la planta desde el umbral hasta el héroe
                let f = (t / dur).clamp(0., 1.);
                let f = f * f * (3. - 2. * f);
                let p = &self.cine.path;
                let q = p.get((f * p.len().saturating_sub(1) as f32) as usize).copied().unwrap_or((self.x, self.y));
                self.cam = (near(self.cam.0, q.0, 2.6), near(self.cam.1, q.1, 2.6));
            }
            _ => self.cam = (near(self.cam.0, x, 3.2), near(self.cam.1, y - 0.6, 3.2)),
        }
        match (k, boss) {
            (1, Some(i)) => {
                let ty = self.en[i].ty;
                let c = ELC[BOSS_EL[(ty - 8) as usize] as usize];
                self.en[i].born = ((t - 0.5) / 1.4).clamp(0., 1.);
                self.en[i].ang = turn(self.en[i].ang, (self.x - x).atan2(self.y - y), dt * 4.);
                if t < 1.9 && t > 0.4 && tick {
                    self.shake = self.shake.max(0.22);
                    self.burst(x, y, 0.1, 9, [0.42, 0.36, 0.30], 4.5, 5, 0.16, 0.9);
                    self.burst(x, y, 0.1, 3, [0.16, 0.14, 0.13], 1.6, 3, 1.0, 1.0);
                    if beat % 3 == 0 {
                        self.sound(5, 0.4, 0.);
                        self.decal(x, y, 3.2, 6, c);
                    }
                }
                if t > 1.9 {
                    let old = self.en[i].t;
                    self.en[i].st = 1;
                    self.en[i].pat = 7;
                    self.en[i].t = t - 1.9;
                    if old < 0.7 && t - 1.9 >= 0.7 {
                        self.roar(x, y, c);
                    }
                }
            }
            (2, Some(i)) => {
                let c = ELC[BOSS_EL[(self.en[i].ty - 8) as usize] as usize];
                let old = self.en[i].t;
                self.en[i].t = t.min(1.6);
                if old < 0.7 && t >= 0.7 {
                    self.roar(x, y, c);
                }
                if t > 0.7 && tick {
                    let a = self.r.r(0., 6.28);
                    let d = self.r.r(2., 9.);
                    self.burst(x + a.cos() * d, y + a.sin() * d, 0.1, 6, c, 5., 1, 0.06, 0.7);
                    self.burst(x + a.cos() * d, y + a.sin() * d, 0.1, 4, [0.3, 0.26, 0.24], 4., 5, 0.16, 0.8);
                }
            }
            (3, _) => {
                // por las grietas del cuerpo se escapa la luz que se había tragado
                let c = self.last_el;
                if tick && t < 1.9 {
                    let a = beat as f32 * 2.4;
                    let up = [a.cos() * 0.5, a.sin() * 0.5, 0.9];
                    self.jet(x, y, 1.0, 14, c, 9. + t * 3., 1, 0.07, 0.8, up, 0.92);
                    self.zo_light(x, y, 4. + t * 2., c);
                    self.shake = self.shake.max(0.12 + t * 0.12);
                    if beat % 3 == 0 {
                        self.ring(x, y, 2. + t * 1.5, 0.5, c, 10, 0.);
                        self.sound(36, 0.35 + t * 0.2, 0.);
                    }
                }
                if t >= 1.9 && t - dt < 1.9 {
                    self.farewell(x, y, c);
                }
            }
            _ => {}
        }
        self.fade_fx(if k == 3 { dt * 0.55 } else { dt }, dt);
        if end {
            if let (1 | 2, Some(i)) = (k, boss) {
                let e = &mut self.en[i];
                e.born = 1.;
                e.t = 0.;
                e.cnt = 0;
                if k == 1 {
                    e.st = 0;
                    e.cd = 0.8;
                }
            }
            if k == 3 && t - dt < 1.9 {
                self.farewell(x, y, self.last_el);
            }
            self.cine = Cine::default();
        }
        self.draw();
        true
    }
    fn roar(&mut self, x: f32, y: f32, c: [f32; 3]) {
        self.sound(24, 1.1, 0.);
        self.shake = 1.;
        for q in 0..3 {
            self.wave(x, y, 5. + q as f32 * 3., 0.7 + q as f32 * 0.18, 1.5, 0);
        }
        self.ring(x, y, 6., 0.8, c, 2, 0.);
        self.burst(x, y, 1.4, 40, c, 11., 1, 0.07, 0.9);
        self.burst(x, y, 0.2, 14, [0.16, 0.14, 0.13], 6., 3, 1.2, 1.2);
    }
    fn farewell(&mut self, x: f32, y: f32, c: [f32; 3]) {
        self.shake = 1.;
        self.sound(31, 1.2, 0.);
        for q in 0..3 {
            self.wave(x, y, 6. + q as f32 * 4., 0.6 + q as f32 * 0.2, 1.1, 0);
            self.ring(x, y, 4. + q as f32 * 3., 0.6 + q as f32 * 0.18, if q % 2 == 0 { c.map(|v| v * 0.5) } else { [0.8, 0.42, 0.14] }, 2, 0.);
        }
        self.zo_light(x, y, 7., [1.0, 0.62, 0.28]);
        self.burst(x, y, 1., 80, [1.0, 0.52, 0.16], 14., 1, 0.07, 1.4);
        self.burst(x, y, 1., 46, c.map(|v| v * 0.5), 9., 5, 0.16, 1.3);
        self.burst(x, y, 0.8, 10, [0.9, 0.42, 0.12], 6., 0, 0.22, 1.2);
        self.decal(x, y, 5., 4, [0.; 3]);
    }

    // ── la luz como regla: el mismo mapa que pinta la escena decide quién está expuesto
    /// Luminancia del escenario en un punto, sin contar la antorcha del héroe. `None` si aún no hay medida.
    pub fn lux(&self, x: f32, y: f32) -> Option<f32> {
        let [ox, oy, span] = [self.luxb[0], self.luxb[1], self.luxb[2]];
        if span <= 0. {
            return None;
        }
        let n = LUX as f32;
        let (u, v) = ((x - ox) / span * n - 0.5, (y - oy) / span * n - 0.5);
        if u < 0. || v < 0. || u >= n - 1. || v >= n - 1. {
            return None;
        }
        let (i, j) = (u as usize, v as usize);
        let (f, g) = (u.fract(), v.fract());
        let at = |i: usize, j: usize| self.luxb[3 + j * LUX + i];
        Some((at(i, j) * (1. - f) + at(i + 1, j) * f) * (1. - g) + (at(i, j + 1) * (1. - f) + at(i + 1, j + 1) * f) * g)
    }
    pub fn exposed(&self, x: f32, y: f32) -> bool {
        !self.dark && self.lux(x, y).map_or(false, |l| l > LIT)
    }
    pub fn veil_step(&mut self, dt: f32) {
        let hid = !self.dark && self.lux(self.x, self.y).map_or(false, |l| l < DIM);
        let calm = self.atk <= 0. && self.dash <= 0.;
        let goal = if hid && calm { 1. } else { 0. };
        let v = if goal > self.veil { 1.6 } else { 5. };
        self.veil += (goal - self.veil).clamp(-v * dt, v * dt);
        // en el jardín la penumbra cura: lo que crece a oscuras también te crece a ti
        if self.map.biome == GARDEN && self.veil > 0.5 && !self.dead && self.hp < self.d.life {
            self.hp = (self.hp + self.d.life * 0.04 * dt).min(self.d.life);
            if self.r.p(dt * 7.) {
                let (x, y) = (self.x + self.r.r(-0.5, 0.5), self.y + self.r.r(-0.5, 0.5));
                self.burst(x, y, 0.2, 1, [0.35, 0.8, 0.22], 0.7, 1, 0.05, 1.2);
            }
        }
    }

    // ── la vigilia
    pub fn vigil_begin(&mut self) {
        self.vig = Vigil { on: true, next: 1.2, ..Default::default() };
        self.portal = false;
        self.total = 100_000;
    }
    pub fn boon(&self, k: usize) -> f32 {
        self.vig.have[k] as f32
    }
    pub fn boon_dmg(&self) -> f32 {
        1. + 0.22 * self.boon(ZEAL)
    }
    pub fn boon_speed(&self) -> f32 {
        1. + 0.10 * self.boon(WIND)
    }
    pub fn boon_wax(&self) -> f32 {
        1. + 0.6 * self.boon(WAX)
    }
    pub fn vigil_pick(&mut self, k: usize) {
        if self.vig.pending && k < 3 {
            self.vig.pending = false;
            self.vig.have[self.vig.cards[k] as usize] += 1;
            self.sound(16, 0.9, 0.);
            let (x, y) = (self.x, self.y);
            self.ring(x, y, 3., 0.6, [1.0, 0.8, 0.4], 10, 0.);
            self.burst(x, y, 0.3, 24, [1.0, 0.74, 0.34], 5., 1, 0.05, 0.9);
        }
    }
    fn vigil_offer(&mut self) {
        let mut c = [0u8; 3];
        for i in 0..3 {
            c[i] = loop {
                let k = self.r.i(NBOON) as u8;
                if !c[..i].contains(&k) {
                    break k;
                }
            };
        }
        self.vig.cards = c;
        self.vig.pending = true;
        self.vig.offers += 1;
        if self.bot {
            self.vigil_pick(0);
        }
    }
    pub fn vigil_step(&mut self, dt: f32) {
        if !self.vig.on || self.dead {
            return;
        }
        self.vig.t += dt;
        let t = self.vig.t;
        if t > 4. + self.vig.offers as f32 * 13.5 && self.vig.offers < 6 && !self.vig.pending {
            self.vigil_offer();
        }
        // cada catorce segundos muere un brasero, y la sala se estrecha con él
        if self.vig.out < 6 && t > 8. + self.vig.out as f32 * 14. {
            self.vig.out += 1;
            if let Some(p) = self.map.props.iter_mut().find(|p| p.kind == 2 && p.on) {
                p.on = false;
                let (x, y) = (p.x, p.y);
                self.sound(30, 1., 0.);
                self.burst(x, y, 1.2, 10, [0.06, 0.06, 0.07], 1.4, 3, 1., 1.6);
                self.event(16., (6 - self.vig.out) as f32, 0.);
            }
        }
        self.vig.next -= dt;
        if self.vig.next <= 0. && t < VIGIL - 3. {
            // la horda se mide contra los que quedan en pie: si limpias deprisa, llegan más deprisa
            let want = 16 + (t * 0.6) as usize;
            self.vig.next = (1.5 - t * 0.012).max(0.42) * if self.en.len() < want { 0.4 } else { 1. };
            const SET: [[u8; 4]; 5] = [[0, 1, 2, 0], [6, 2, 0, 6], [0, 4, 5, 0], [1, 5, 0, 1], [6, 3, 7, 2]];
            let bi = self.map.biome as usize;
            let a = self.r.r(0., 6.283);
            for _ in 0..3 + (t / 22.) as i32 {
                if self.en.len() > 130 {
                    break;
                }
                let (q, d) = (a + self.r.r(-0.35, 0.35), self.r.r(9., 11.4));
                let (x, y) = (32.5 + q.cos() * d, 30.5 + q.sin() * d);
                if !self.map.box_hit(x, y, 0.4) {
                    let ty = SET[bi][self.r.i(if t > 25. { 4 } else { 2 })];
                    self.spawn(ty, x, y, 0, 0, true);
                    if let Some(e) = self.en.last_mut() {
                        e.minion = false;
                        e.max *= 0.5;
                        e.hp = e.max;
                    }
                }
            }
            if t > 45. && !self.vig.elite {
                self.vig.elite = true;
                self.spawn(4, 32.5, 22.5, 2, 1 << 1, true);
            }
        }
        self.boons_step(dt);
        if t >= VIGIL {
            self.vig.on = false;
            self.zo.retain(|z| z.friend);
            self.strepitus();
            let h = Hit::default();
            for i in 0..self.en.len() {
                self.en[i].hp = -1.;
                self.kill(i, &h, 0., 0., false);
            }
            self.portal = true;
            self.purged = true;
            self.total = self.killed.max(1);
            let (x, y) = (32.5, 30.5);
            for k in 0..4 {
                let rar = if k == 0 && self.r.p(0.25) { 3 } else { 2 };
                let it = self.gen_item(rar, self.depth + 2);
                self.drop(x, y, LK::Item(it));
            }
            self.drop_gem(x, y);
            self.drop(x, y, LK::Tear);
            for _ in 0..6 {
                let v = self.ember(5.);
                self.drop(x, y, LK::Ember(v));
            }
            self.event(17., 0., 0.);
        }
    }
    /// Las gracias pelean solas: tú solo te mueves.
    fn boons_step(&mut self, dt: f32) {
        for c in self.vig.cd.iter_mut() {
            *c -= dt;
        }
        let (x, y, t) = (self.x, self.y, self.time);
        let area = 1. + 0.2 * self.boon(HALO);
        let dps = self.dps(&self.d);
        let hit = |el: usize, f: f32| {
            let mut h = Hit { crit: 10., multi: 1.6, kb: 1.2, status: 35., fl: H_QUIET, ..Default::default() };
            h.d[el] = dps * f;
            h
        };
        let n = self.boon(CROWN);
        if n > 0. && self.vig.cd[CROWN] <= 0. {
            self.vig.cd[CROWN] = 0.22;
            for k in 0..n as i32 + 1 {
                let a = t * 2.8 + k as f32 * 6.283 / (n + 1.);
                let (cx, cy) = (x + a.cos() * 2.1 * area, y + a.sin() * 2.1 * area);
                let mut near = vec![];
                self.near(cx, cy, 0.6 * area, &mut near);
                for i in near {
                    let (dx, dy) = (self.en[i].x - x, self.en[i].y - y);
                    let d = dx.hypot(dy).max(0.1);
                    self.strike(i, &hit(1, 0.14), 1., dx / d, dy / d);
                }
            }
        }
        let n = self.boon(VAULT);
        if n > 0. && self.vig.cd[VAULT] <= 0. {
            self.vig.cd[VAULT] = 1.7 / (1. + 0.25 * n);
            for _ in 0..n as i32 + 1 {
                if self.en.is_empty() {
                    break;
                }
                let k = self.r.i(self.en.len());
                let (ex, ey) = (self.en[k].x, self.en[k].y);
                if (ex - x).hypot(ey - y) < 10. {
                    self.ring(ex, ey, 0.6, 0.3, [0.9, 0.8, 1.6], 12, 0.);
                    self.blast_fx(ex, ey, 1.2 * area, 3);
                    self.blast(ex, ey, 1.2 * area, &hit(3, 0.5), 1.);
                }
            }
        }
        let n = self.boon(TIDE);
        if n > 0. && self.vig.cd[TIDE] <= 0. {
            self.vig.cd[TIDE] = 4.2 / (1. + 0.15 * n);
            let r = (3. + 0.4 * n) * area;
            self.blast_fx(x, y, r, 2);
            self.blast(x, y, r, &hit(2, 0.35 + 0.15 * n), 1.);
        }
        self.hp = (self.hp + self.d.life * 0.012 * self.boon(BALM) * dt).min(self.d.life);
    }
    pub fn vigil_draw(&mut self) {
        let n = self.boon(CROWN);
        let area = 1. + 0.2 * self.boon(HALO);
        for k in 0..if n > 0. { n as i32 + 1 } else { 0 } {
            let a = self.time * 2.8 + k as f32 * 6.283 / (n + 1.);
            let (cx, cy) = (self.x + a.cos() * 2.1 * area, self.y + a.sin() * 2.1 * area);
            self.b(4., [cx, cy, 0.7], 0.5 * area, [0.; 3], [1.0, 0.5, 0.14], 0., self.time + k as f32);
            self.l(cx, cy, 2.6, [1.0, 0.5, 0.2], 0.5);
        }
        // las grietas que deja el jefe al enfurecerse
        if self.crack > 0. {
            let c = ELC[BOSS_EL[boss_of(self.depth) as usize - 8] as usize];
            self.g(18., 32.5, 30.5, 11.5, 11.5, 0., c, 0.85, self.crack.min(1.));
            self.l(32.5, 30.5, 9., c, 0.35 * self.crack.min(1.));
        }
    }
    /// Con la sala partida, el fuego de abajo sube por tres grietas que van girando.
    pub fn cracks(&mut self, dt: f32, dm: f32, el: u8) {
        if self.crack <= 0. {
            return;
        }
        self.crack = (self.crack + dt * 0.6).min(1.);
        self.crackt -= dt;
        if self.ecl <= 0. && self.crackt <= 0. {
            self.crackt = 5.4;
            self.crackn += 1;
            let a0 = self.crackn as f32 * 0.7;
            for k in 0..3 {
                let a = a0 + k as f32 * 2.0944;
                for q in 1..9 {
                    let d = q as f32 * 1.35;
                    let (x, y) = (32.5 + a.cos() * d, 30.5 + a.sin() * d);
                    if !self.map.solid_f(x, y) {
                        self.ezone(x, y, 0.8, 1. + q as f32 * 0.06, dm * 0.7, el);
                    }
                }
            }
        }
    }

    // ── el taller
    /// Precio en ascuas de cada labor sobre un objeto.
    pub fn craft_cost(it: &Item, kind: u8) -> f32 {
        let k = 1. + it.ilvl as f32 * 0.1;
        let base = match kind {
            0 => 8.,
            1 if it.seal >= 0 => 24.,
            1 => 14.,
            2 => 26.,
            3 => 20.,
            5 if it.seal >= 0 => 0.,
            5 => 10.,
            6 => 12.,
            7 => 22.,
            8 => 12. * 1.7f32.powi(it.wax as i32),
            _ => 0.,
        };
        (base * k).ceil()
    }
    /// 5 lacrar un atributo · 6 sacarlo como exvoto y perder el objeto · 7 injertar un exvoto · 8 dorar un atributo hacia su techo
    pub fn bench(&mut self, bag: bool, idx: usize, kind: u8, p: usize) -> i32 {
        let slot = if bag { self.bag.get(idx).cloned() } else { self.equip.get(idx).cloned().flatten() };
        let Some(mut it) = slot else { return 0 };
        let c = Self::craft_cost(&it, kind);
        let (m, v) = if kind == 7 { (p % 16, p / 16) } else { (p, 0) };
        if it.cor || m >= it.mods.len() || self.embers < c || (it.uniq >= 0 && m < 3) {
            return 0;
        }
        let (lo, hi) = mod_range(&it, m);
        let mut res = 1;
        match kind {
            5 => it.seal = if it.seal == m as i8 { -1 } else { m as i8 },
            6 => {
                if self.votives.len() >= 8 || !bag {
                    return 0;
                }
                self.votives.push((it.mods[m].0, ((it.mods[m].1 - lo) / (hi - lo).max(1e-6)).clamp(0., 1.)));
                self.embers -= c;
                self.bag.remove(idx);
                self.recalc();
                return 6;
            }
            7 => {
                let Some(&(st, q)) = self.votives.get(v) else { return 0 };
                let fits = AFFIX.iter().any(|a| a.0 == st as usize && a.3 & (1 << it.slot.min(6)) != 0);
                if !fits || it.rar == 0 || it.mods.iter().enumerate().any(|(i, x)| i != m && x.0 == st) {
                    return 0;
                }
                it.mods[m].0 = st;
                let (lo, hi) = mod_range(&it, m);
                it.mods[m].1 = lo + (hi - lo) * q;
                if it.seal == m as i8 {
                    it.seal = -1;
                }
                self.votives.remove(v);
                res = 7;
            }
            _ => {
                // siempre sube y nunca pasa del techo: el azar decide lo que encuentras, no lo que terminas
                if it.mods[m].1 >= hi * 0.999 {
                    return 0;
                }
                it.mods[m].1 = (it.mods[m].1 + (hi - lo) * 0.2).min(hi);
                it.wax = it.wax.saturating_add(1);
                res = 8;
            }
        }
        self.embers -= c;
        if bag {
            self.bag[idx] = it;
        } else {
            self.equip[idx] = Some(it);
        }
        self.recalc();
        res
    }
}
/// Por encima, un enemigo está a plena luz; por debajo, el héroe cabe en la penumbra.
const LIT: f32 = 0.42;
const DIM: f32 = 0.10;

//! El agua: lo que enseña, lo que esconde y cómo se cruza.
use super::*;

/// Los hermanos que bajaron y no subieron.
pub const BROTHERS: u32 = 12;
/// Segundos que dura cada vela al otro lado.
const BREATH: f32 = 0.6;
/// Lo que tarda el frente del agua en alcanzar los bordes de la pantalla, en casillas por segundo.
const TIDE: f32 = 26.;

/// El otro lado. Mientras `on`, el héroe anda bajo el reflejo y su sitio lo ocupa una copia.
#[derive(Default)]
pub struct Mirror {
    pub on: bool,
    /// Centro y radio del círculo donde el mundo está del revés.
    pub x: f32,
    pub y: f32,
    pub r: f32,
    /// Dónde se quedó el reflejo, y hacia dónde mira.
    echo: (f32, f32, f32),
    wick: f32,
    /// Últimas posturas del héroe: su reflejo las repite con retraso.
    past: std::collections::VecDeque<[f32; 20]>,
    /// Gotas que caen del techo: dónde y cuánto les falta.
    drops: Vec<(f32, f32, f32)>,
    next: f32,
    wax: (f32, f32),
    asked: f32,
}

impl Game {
    /// Qué hermano espera en una planta: dos por cada cinco, y nunca uno que ya tenga luz.
    pub fn brother_at(&self, depth: u32) -> Option<u8> {
        let k = match depth % 5 {
            2 => 0,
            4 => 1,
            _ => return None,
        };
        let b = depth / 5 * 2 + k;
        if b < BROTHERS {
            return (self.bros >> b & 1 == 0).then_some(b as u8);
        }
        // más abajo aparecen los que te hayas dejado
        (0..BROTHERS).find(|b| self.bros >> b & 1 == 0).map(|b| b as u8)
    }
    pub fn on_deep(&self) -> bool {
        self.map.depth_at(self.x, self.y) > DEEP
    }
    /// Dónde te buscan los enemigos.
    pub fn bait(&self) -> (f32, f32) {
        if self.mir.on {
            (self.mir.echo.0, self.mir.echo.1)
        } else {
            (self.x, self.y)
        }
    }
    pub fn ripple(&mut self, x: f32, y: f32, r: f32, f: f32) {
        if self.drip.len() < 4 * 48 {
            self.drip.extend([x, y, r, f]);
        }
    }
    fn splash(&mut self, x: f32, y: f32, k: f32) {
        self.ripple(x, y, 0.5 + 0.5 * k, 2.5 * k);
        self.burst(x, y, 0.1, (16. * k) as i32, [0.34, 0.52, 0.58], 3.4 + 2.2 * k, 5, 0.09, 0.7);
        self.burst(x, y, 0.2, (7. * k) as i32, [0.16, 0.26, 0.30], 1.6, 3, 0.7, 0.7);
        self.snd_at(45, 0.6 + 0.4 * k, x, y);
    }
    /// Se apagan las velas dentro del agua y el que se queda arriba es el reflejo.
    pub fn cross(&mut self) {
        let (x, y) = (self.x, self.y);
        self.mir.on = true;
        (self.mir.x, self.mir.y, self.mir.r) = (x, y, 0.2);
        self.mir.echo = (x, y, self.ang);
        self.mir.wick = BREATH * 1.5;
        self.queue.clear();
        self.gcd = 0.;
        self.atk = 0.;
        self.stop = 0.1;
        self.shake = self.shake.max(0.25);
        self.wave(x, y, 6., 0.7, 1.2, 0);
        self.splash(x, y, 1.);
        self.sound(46, 1., 0.);
        self.event(19., self.souls.floor(), 0.);
    }
    /// Salir por otra agua: lo que quede de luz revienta hacia arriba.
    pub fn emerge(&mut self) {
        let n = self.souls.floor();
        let (x, y) = (self.x, self.y);
        self.surface();
        let r = 2.4 + n * 0.16;
        let h = Hit { d: [0., 0., self.dps(&self.d) * 0.55 * n, 0.], crit: 25., multi: 2., kb: 7., status: 100., ..Default::default() };
        self.inv = self.inv.max(0.7);
        self.stop = 0.12;
        self.shake = self.shake.max(0.7);
        self.wave(x, y, r * 2., 0.6, 1.7, 0);
        self.ring(x, y, r, 0.5, [0.30, 0.60, 0.75], 2, 2.);
        self.zo_light(x, y, r * 0.7, [0.25, 0.38, 0.46]);
        self.splash(x, y, 1. + n * 0.06);
        self.sound(47, 1., 0.);
        self.blast(x, y, r, &h, 1.);
        // a quien aún aguante de pie lo deja helado del susto
        for e in self.en.iter_mut().filter(|e| e.rar < 3 && (e.x - x).hypot(e.y - y) < r) {
            e.frz = e.frz.max(1.4);
            e.chill = 3.;
        }
        self.event(20., n, 0.);
    }
    /// La última vela se consume lejos de la orilla.
    fn drown(&mut self) {
        let (x, y) = (self.x, self.y);
        self.surface();
        self.hp = (self.hp - self.d.life * 0.25).max(1.);
        self.hurt = 1.;
        self.slow = 1.6;
        self.inv = self.inv.max(0.8);
        self.shake = self.shake.max(0.5);
        self.wave(x, y, 5., 0.6, 1.2, 0);
        self.splash(x, y, 1.);
        self.sound(12, 0.8, 0.);
        self.event(21., 0., 0.);
    }
    fn surface(&mut self) {
        self.mir.on = false;
        (self.mir.x, self.mir.y) = (self.x, self.y);
        self.mir.r = self.mir.r.min(11.);
        self.mir.past.clear();
        self.souls = 0.;
        self.skind.clear();
    }
    /// Un hermano sin luz. Si te queda alguna vela, se la das y te cuenta lo suyo.
    pub fn meet(&mut self, k: usize) {
        if self.mir.on || self.dark {
            return;
        }
        let (x, y, b) = (self.map.props[k].x, self.map.props[k].y, self.map.props[k].a as u32);
        if self.souls < 1. {
            if self.mir.asked <= 0. {
                self.mir.asked = 6.;
                self.event(23., b as f32, 0.);
            }
            return;
        }
        self.map.props[k].on = false;
        self.map.props[k].t = self.time;
        self.souls = self.souls.floor() - 1.;
        self.bros |= 1 << b;
        self.burst(x, y, 0.9, 26, [1.0, 0.7, 0.3], 2.6, 0, 0.18, 1.3);
        self.ring(x, y, 2.4, 0.9, [1.0, 0.78, 0.42], 2, 0.);
        self.zo_light(x, y, 3., [1.0, 0.75, 0.4]);
        self.ripple(x, y + 1., 0.7, 1.4);
        self.sound(37, 1., 0.);
        self.event(22., b as f32, 0.);
    }

    pub fn water_step(&mut self, dt: f32) {
        let m = &mut self.mir;
        m.asked -= dt;
        m.r = if m.on { (m.r + TIDE * dt).min(48.) } else { (m.r - TIDE * 1.4 * dt).max(0.) };
        if self.mir.on {
            if self.dead {
                self.surface();
                return;
            }
            self.mir.wick -= dt;
            if self.mir.wick <= 0. {
                self.mir.wick = BREATH;
                self.souls = (self.souls.floor() - 1.).max(0.);
                self.sound(30, 0.7, 0.);
                if self.souls < 1. {
                    self.drown();
                }
            }
        }
        // pisadas: cada cuerpo que anda por el agua la mueve lo que pesa
        let wet = self.map.depth_at(self.x, self.y) > SHORE;
        if wet && (self.moving || self.dash > 0.) && !self.dead {
            let (x, y) = (self.x, self.y);
            self.ripple(x, y, 0.28, if self.dash > 0. { 0.75 } else { 0.3 });
            if self.r.p(dt * 9.) {
                self.burst(x, y, 0.05, 2, [0.30, 0.46, 0.50], 1.6, 5, 0.06, 0.4);
            }
        }
        let feet: Vec<_> = self
            .en
            .iter()
            .filter(|e| e.gait.amp > 0.2 && e.ty != 6 && (e.x - self.cam.0).abs() < 11. && (e.y - self.cam.1).abs() < 9.)
            .filter(|e| self.map.depth_at(e.x, e.y) > SHORE)
            .take(32)
            .map(|e| (e.x, e.y, e.r * 0.8, e.gait.amp * 0.22 * e.r / 0.36))
            .collect();
        for f in feet {
            self.ripple(f.0, f.1, f.2, f.3);
        }
        // gotas del techo
        self.mir.next -= dt;
        if self.mir.next <= 0. {
            self.mir.next = self.r.r(0.25, 1.1);
            for _ in 0..6 {
                let (x, y) = (self.cam.0 + self.r.r(-8., 8.), self.cam.1 + self.r.r(-6., 6.));
                if !self.map.solid_f(x, y) && self.map.depth_at(x, y) > SHORE + 0.02 {
                    self.mir.drops.push((x, y, 0.62));
                    self.jet(x, y, 2.4, 1, [0.5, 0.72, 0.8], 0.05, 5, 0.07, 0.75, [0., 0., 0.], 1.);
                    break;
                }
            }
        }
        let mut drops = std::mem::take(&mut self.mir.drops);
        drops.retain_mut(|d| {
            d.2 -= dt;
            if d.2 <= 0. {
                self.ripple(d.0, d.1, 0.14, 1.1);
                self.snd_at(40, 0.8, d.0, d.1);
            }
            d.2 > 0.
        });
        self.mir.drops = drops;
        // la cera que gotea marca por dónde se ha pasado
        let w = self.mir.wax;
        if self.souls >= 1. && !self.mir.on && !self.dark && !wet && (self.x - w.0).hypot(self.y - w.1) > 1.7 {
            self.mir.wax = (self.x, self.y);
            let (x, y) = (self.x + self.r.r(-0.2, 0.2), self.y + self.r.r(-0.1, 0.2));
            if !self.de.iter().any(|d| d.kind == 19 && (d.x - x).hypot(d.y - y) < 1.2) {
                let s = self.r.r(0.13, 0.2);
                self.decal(x, y, s, 19, [0.80, 0.70, 0.50]);
            }
        }
    }

    // ── dibujo
    pub fn draw_brother(&mut self, p: &Prop, t: f32) {
        let fed = !p.on;
        self.g(0., p.x, p.y, 0.7, 0.6, 0., [0.; 3], 0.75, 0.);
        self.deep[1].extend([p.x, 0., p.y, 1., 0., 0., 0., 0., 0.20, 0.15, 0.13, 0., 0., 0., 0., 0., 0., 0., 0., 0.]);
        // en el agua está de pie, con la vela encendida y mirándote
        let a = (self.x - p.x).atan2(self.y - p.y);
        self.deep[0].extend([p.x, 0., p.y, 1., a, 0., 0., 0., 0.26, 0.19, 0.16, 0., 0., 0., 0., 0., 0., 0., 0., 0.]);
        if fed {
            let k = 1. + (t * 12.).sin() * 0.06;
            self.l(p.x, p.y + 0.3, 4.6, [1.0, 0.66, 0.32], 0.95 * k);
            self.b(4., [p.x + 0.02, p.y + 0.42, 0.74], 0.24, [0.; 3], [1.0, 0.62, 0.26], 0., t + p.x);
            self.b(0., [p.x + 0.02, p.y + 0.42, 0.74], 0.8, [0.; 3], [0.26, 0.14, 0.05], 0., 0.);
        } else {
            self.l(p.x, p.y + 0.8, 2.6, [0.36, 0.55, 0.70], 0.30 + 0.06 * (t * 1.7).sin());
            self.g(11., p.x, p.y, 0.95, 0.95, 0., [0.18, 0.30, 0.38], 0., t);
        }
    }
    pub fn draw_float(&mut self, p: &Prop, t: f32, lit: f32) {
        let (x, y) = (p.x + (t * 0.31 + p.t).sin() * 0.16, p.y + (t * 0.23 + p.t * 2.).cos() * 0.12);
        let bob = (t * 1.9 + p.t).sin() * 0.018;
        self.deep[2].extend([x, bob, y, p.s, p.a + t * 0.2, 0., 0., 0., 0.85, 0.76, 0.58, 0., 0., 0., 0., 0., 0., 0., 0., 0.]);
        let k = 1. + (t * 13. + p.t * 3.).sin() * 0.08;
        self.l(x, y, 2.8, [1.0, 0.60, 0.26], 0.62 * k);
        self.b(4., [x, y, 0.24 * p.s + bob], 0.15, [0.; 3], [1.0 * lit, 0.6 * lit, 0.24 * lit], 0., t + p.t);
        self.b(0., [x, y, 0.24 * p.s], 0.42, [0.; 3], [0.34 * lit, 0.17 * lit, 0.06 * lit], 0., 0.);
        if self.time.fract() < 0.02 {
            self.ripple(x, y, 0.12, 0.10);
        }
    }
    /// El reflejo del héroe. En la primera planta es el suyo; desde la segunda, el de otro, y cada vez tarda más en imitarlo.
    pub fn draw_mirror(&mut self, t: f32) {
        let c = self.class as usize;
        let n = self.mesh[c].len();
        if n < 20 {
            return;
        }
        let mut now = [0.; 20];
        now.copy_from_slice(&self.mesh[c][n - 20..]);
        if self.mir.on {
            // arriba, donde estabas, queda la copia; bajo tus pies no hay nadie
            let e = self.mir.echo;
            let mut q = now;
            (q[0], q[2], q[4], q[5], q[6], q[7]) = (e.0, e.1, e.2, 0., 0., 0.);
            q[12] = 3.;
            q[13] = 0.;
            q[14] = 0.;
            q[16..].fill(0.);
            self.mesh[c].extend(q);
            self.b(13., [e.0, e.1 - 0.30, 1.18], 0.84, [0.; 3], [0.5, 0.33, 0.10], 15., t);
            return;
        }
        if self.depth < 2 || self.dead {
            return;
        }
        let past = &mut self.mir.past;
        past.push_back(now);
        let lag = ((self.depth - 1) as usize).min(26);
        while past.len() > lag + 1 {
            past.pop_front();
        }
        let q = past[0];
        self.deep[0].extend([q[0], 0., q[2], 1., q[4], q[5], 0., 0., 0.26, 0.19, 0.16, 0., 0., 0., q[14], 0., 0., 0., 0., 0.]);
    }
}

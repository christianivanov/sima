//! El paso: convierte lo que de verdad se ha movido un cuerpo en zancadas, para que los pies no patinen.

#[derive(Clone, Copy, Default)]
pub struct Gait {
    /// 0 quieto, 1 a la carrera.
    pub amp: f32,
    /// Rumbo de las piernas respecto al pecho.
    pub yaw: f32,
    /// Inclinación al tomar una curva.
    pub bank: f32,
    ang: f32,
    back: bool,
    pub fresh: bool,
}
/// Lleva un ángulo a (-π, π].
pub fn wrap(a: f32) -> f32 {
    a - (a / std::f32::consts::TAU).round() * std::f32::consts::TAU
}
impl Gait {
    /// Cuánto avanza el cuerpo por radián de ciclo. Las piernas del sombreador abren lo mismo.
    fn reach(amp: f32, v: f32) -> f32 {
        let run = ((amp - 0.55) / 0.45).clamp(0., 1.);
        let step = 1.3 * (0.30 + 0.42 * amp).sin() * (1. + 0.35 * run) + 0.10 * (v - 3.8).max(0.);
        step / std::f32::consts::PI
    }
    /// Recibe el desplazamiento real y hacia dónde mira el pecho; devuelve cuánto avanza el ciclo.
    pub fn walk(&mut self, dx: f32, dy: f32, ang: f32, size: f32, dt: f32) -> f32 {
        if dt < 1e-5 {
            return 0.;
        }
        self.fresh = true;
        let d = dx.hypot(dy) / size;
        let v = d / dt;
        let goal = if v < 0.2 { 0. } else { (v / 3.8).min(1.).sqrt() };
        let ease = |r: f32| 1. - (-r * dt).exp();
        self.amp += (goal - self.amp) * ease(if goal > self.amp { 16. } else { 11. });
        // al andar de espaldas la cadera no da la vuelta: el ciclo va al revés
        let mut rel = 0.;
        if goal > 0. {
            rel = wrap(dx.atan2(dy) - ang);
            self.back = rel.abs() > if self.back { 1.5 } else { 1.85 };
            if self.back {
                rel = wrap(rel + std::f32::consts::PI);
            }
        }
        self.yaw += (rel.clamp(-1.25, 1.25) - self.yaw) * ease(12.);
        let spin = wrap(ang - self.ang) / dt;
        self.ang = ang;
        self.bank += ((spin * 0.035 * self.amp).clamp(-0.2, 0.2) - self.bank) * ease(9.);
        d / Self::reach(self.amp.max(0.3), v) * if self.back { -1. } else { 1. }
    }
}

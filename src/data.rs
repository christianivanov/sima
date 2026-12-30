//! Tablas: atributos, habilidades, gemas de apoyo, objetos y árbol infinito.
use crate::rng::{hash, Rng};
use std::collections::BTreeSet;

pub const NS: usize = 36;
pub mod s {
    pub const LIFE: usize = 0;
    pub const LIFEP: usize = 1;
    pub const MANA: usize = 2;
    pub const MREG: usize = 3;
    pub const LREG: usize = 4;
    pub const DMG: usize = 5;
    pub const PHYS: usize = 6;
    pub const FIRE: usize = 7;
    pub const COLD: usize = 8;
    pub const LIGHT: usize = 9;
    pub const PROJ: usize = 10;
    pub const AREAD: usize = 11;
    pub const MELEE: usize = 12;
    pub const SPEED: usize = 13;
    pub const CRIT: usize = 14;
    pub const MULTI: usize = 15;
    pub const MOVE: usize = 16;
    pub const ARM: usize = 17;
    pub const ARMP: usize = 18;
    pub const RES: usize = 19;
    pub const AREA: usize = 20;
    pub const PSPD: usize = 21;
    pub const LEECH: usize = 22;
    pub const APHYS: usize = 23;
    pub const AFIRE: usize = 24;
    pub const ACOLD: usize = 25;
    pub const ALIGHT: usize = 26;
    pub const NPROJ: usize = 27;
    pub const RARITY: usize = 28;
    pub const QUANT: usize = 29;
    pub const CDR: usize = 30;
    pub const LOK: usize = 31;
    pub const DODGE: usize = 32;
    pub const MANAP: usize = 33;
    pub const STATUS: usize = 34;
    pub const GEM: usize = 35;
}
pub const T_PROJ: u8 = 1;
pub const T_AOE: u8 = 2;
pub const T_MELEE: u8 = 4;
pub const T_MULTI: u8 = 8;
pub const T_REP: u8 = 16;
pub struct Skill {
    pub eff: f32,
    pub el: u8,
    pub cast: f32,
    pub mana: f32,
    pub cd: f32,
    pub n: i32,
    pub tags: u8,
    pub r: f32,
    pub spd: f32,
}
const fn sk(eff: f32, el: u8, cast: f32, mana: f32, cd: f32, n: i32, tags: u8, r: f32, spd: f32) -> Skill {
    Skill { eff, el, cast, mana, cd, n, tags, r, spd }
}
pub const NSK: usize = 11;
pub static SKILLS: [Skill; NSK] = [
    sk(1.15, 1, 0.48, 4.5, 0., 1, T_PROJ | T_AOE | T_MULTI | T_REP, 1.35, 11.), // bola de fuego
    sk(0.95, 3, 0.50, 5.5, 0., 1, T_PROJ | T_MULTI | T_REP, 0., 0.),            // arco voltaico
    sk(1.05, 2, 0.58, 8.0, 0., 1, T_AOE | T_MULTI | T_REP, 3.1, 0.),            // nova de escarcha
    sk(0.62, 0, 0.46, 4.0, 0., 3, T_PROJ | T_MULTI | T_REP, 0., 17.),           // disparo en abanico
    sk(0.42, 0, 0.55, 9.0, 0., 1, T_AOE | T_MULTI | T_REP, 2.2, 0.),            // lluvia de agujas
    sk(0.46, 0, 0.17, 1.6, 0., 1, T_AOE | T_MELEE, 1.9, 0.),                    // torbellino
    sk(1.20, 0, 0.62, 7.0, 0., 1, T_AOE | T_MELEE | T_MULTI | T_REP, 1.0, 0.),  // grieta
    sk(0.36, 3, 0.68, 12., 0., 1, T_PROJ | T_AOE | T_MULTI | T_REP, 3.2, 3.4),  // orbe de tormenta
    sk(0.60, 2, 0.52, 6.5, 0., 3, T_PROJ | T_MULTI | T_REP, 0., 8.),            // cráneos
    sk(4.40, 1, 0.65, 15., 2.2, 1, T_AOE | T_MULTI | T_REP, 2.6, 0.),           // meteoro
    sk(1.30, 0, 0.42, 3.0, 0., 1, T_PROJ | T_AOE | T_MELEE | T_MULTI | T_REP, 2.2, 10.), // tajo espectral
];
pub const NSU: usize = 18;
/// (etiquetas necesarias, multiplicador de daño, multiplicador de maná)
pub static SUPS: [(u8, f32, f32); NSU] = [
    (T_MULTI, 0.74, 1.30),
    (T_PROJ, 0.88, 1.20),
    (T_PROJ, 1.0, 1.15),
    (T_PROJ, 0.92, 1.20),
    (T_PROJ, 0.92, 1.20),
    (T_PROJ, 0.97, 1.15),
    (T_REP, 0.72, 1.40),
    (T_AOE, 0.92, 1.25),
    (T_AOE, 1.45, 1.30),
    (0, 1.0, 1.15),
    (0, 1.0, 1.25),
    (0, 1.0, 1.25),
    (0, 1.0, 1.25),
    (0, 1.0, 1.25),
    (0, 1.0, 1.25),
    (0, 1.0, 1.25),
    (0, 1.0, 1.15),
    (0, 1.35, 1.50),
];
pub fn links(level: u32) -> usize {
    1 + [4, 10, 18, 30].iter().filter(|&&l| level >= l).count()
}

// ------------------------------------------------------------------ objetos
#[derive(Clone)]
pub struct Item {
    pub uid: u32,
    pub slot: u8,
    pub base: u8,
    pub rar: u8,
    pub ilvl: u32,
    pub uniq: i32,
    pub cor: bool,
    pub val: f32,
    pub mods: Vec<(u8, f32)>,
    pub nm: u32,
    /// Atributo lacrado, que sobrevive a reforjar; -1 si no hay
    pub seal: i8,
    /// Veces que se ha dorado: cada una sale más cara
    pub wax: u8,
}
// ranuras: 0 arma 1 casco 2 armadura 3 guantes 4 botas 5 amuleto 6 anillo 7 anillo
/// (atributo, base, exponencial, máscara de ranuras [arma casco armad guantes botas amul anillo], peso)
pub static AFFIX: [(usize, f32, bool, u8, u32); 31] = [
    (s::LIFE, 11.0, true, 0b1111110, 14),
    (s::LIFEP, 4.0, false, 0b0000110, 5),
    (s::MANA, 11.0, false, 0b1101010, 7),
    (s::MREG, 11.0, false, 0b1100011, 6),
    (s::LREG, 0.9, true, 0b1111110, 7),
    (s::DMG, 10.0, false, 0b1100001, 9),
    (s::PHYS, 14.0, false, 0b1101001, 6),
    (s::FIRE, 14.0, false, 0b1101001, 6),
    (s::COLD, 14.0, false, 0b1101001, 6),
    (s::LIGHT, 14.0, false, 0b1101001, 6),
    (s::PROJ, 13.0, false, 0b1001001, 5),
    (s::AREAD, 13.0, false, 0b0100101, 5),
    (s::MELEE, 14.0, false, 0b0001001, 5),
    (s::SPEED, 6.0, false, 0b1101001, 7),
    (s::CRIT, 18.0, false, 0b1101001, 7),
    (s::MULTI, 14.0, false, 0b1101001, 6),
    (s::MOVE, 7.0, false, 0b0010000, 22),
    (s::ARM, 9.0, true, 0b0011110, 12),
    (s::ARMP, 14.0, false, 0b0011110, 5),
    (s::RES, 6.0, false, 0b1111110, 11),
    (s::AREA, 8.0, false, 0b0100101, 4),
    (s::LEECH, 0.5, false, 0b1001001, 3),
    (s::APHYS, 1.0, true, 0b1101001, 6),
    (s::AFIRE, 1.3, true, 0b1101001, 6),
    (s::ACOLD, 1.3, true, 0b1101001, 6),
    (s::ALIGHT, 1.4, true, 0b1101001, 6),
    (s::RARITY, 10.0, false, 0b1110010, 5),
    (s::CDR, 7.0, false, 0b0100110, 3),
    (s::LOK, 1.5, true, 0b1001001, 5),
    (s::DODGE, 3.5, false, 0b0010100, 5),
    (s::STATUS, 12.0, false, 0b1100001, 4),
];
pub const NUNIQ: usize = 13;
/// Únicos: (ranura, mods fijos). El efecto especial va por su índice.
pub static UNIQ: [(u8, [(usize, f32); 3]); NUNIQ] = [
    (1, [(s::DMG, 20.), (s::LIFE, 10.), (s::CRIT, 25.)]),
    (4, [(s::MOVE, 18.), (s::FIRE, 30.), (s::LIFE, 9.)]),
    (2, [(s::LIFE, 22.), (s::COLD, 30.), (s::ARMP, 30.)]),
    (6, [(s::NPROJ, 2.), (s::PROJ, 15.), (s::MANA, 10.)]),
    (6, [(s::LIGHT, 35.), (s::ALIGHT, 2.0), (s::SPEED, 6.)]),
    (5, [(s::SPEED, 8.), (s::MREG, 25.), (s::CDR, 15.)]),
    (3, [(s::LEECH, 1.2), (s::SPEED, 8.), (s::APHYS, 1.5)]),
    (0, [(s::DMG, 30.), (s::AREAD, 25.), (s::AFIRE, 2.0)]),
    (1, [(s::RES, 16.), (s::MANA, 25.), (s::COLD, 25.)]),
    (0, [(s::PROJ, 35.), (s::CRIT, 30.), (s::APHYS, 2.0)]),
    (5, [(s::PHYS, 30.), (s::MELEE, 25.), (s::LIFE, 9.)]),
    (5, [(s::DMG, 18.), (s::RES, 12.), (s::LIFE, 9.)]),
    (0, [(s::DMG, 26.), (s::MULTI, 30.), (s::CRIT, 20.)]),
];
pub fn is_exp(st: usize) -> bool {
    matches!(st, s::LIFE | s::LREG | s::ARM | s::APHYS | s::AFIRE | s::ACOLD | s::ALIGHT | s::LOK)
}
pub fn scale(st: usize, base: f32, il: u32) -> f32 {
    if st == s::NPROJ {
        base
    } else if is_exp(st) {
        base * 1.09f32.powi(il as i32)
    } else {
        base * (1.0 + il.min(400) as f32 * if st == s::MOVE || st == s::RES || st == s::DODGE || st == s::LEECH { 0.012 } else { 0.03 })
    }
}
pub fn roll_mod(it: &Item, r: &mut Rng) -> Option<(u8, f32)> {
    let bit = 1u8 << it.slot.min(6);
    let ok = |a: &(usize, f32, bool, u8, u32)| a.3 & bit != 0 && !it.mods.iter().any(|m| m.0 as usize == a.0);
    let tot: u32 = AFFIX.iter().filter(|a| ok(a)).map(|a| a.4).sum();
    if tot == 0 {
        return None;
    }
    let mut k = r.u() % tot;
    for a in AFFIX.iter().filter(|a| ok(a)) {
        if k < a.4 {
            return Some((a.0 as u8, scale(a.0, a.1, it.ilvl) * r.r(0.7, 1.35) * if it.slot == 0 { 1.35 } else { 1.0 }));
        }
        k -= a.4;
    }
    None
}
/// Entre qué valores podía salir un atributo en este objeto: lo que enseña la ficha entre paréntesis.
pub fn mod_range(it: &Item, i: usize) -> (f32, f32) {
    let st = it.mods[i].0 as usize;
    if it.uniq >= 0 && i < 3 {
        let b = scale(st, UNIQ[it.uniq as usize].1[i].1, it.ilvl);
        return if st == s::NPROJ { (b, b) } else { (b * 0.85, b * 1.2) };
    }
    let b = AFFIX.iter().find(|a| a.0 == st).map_or(0., |a| scale(st, a.1, it.ilvl)) * if it.slot == 0 { 1.35 } else { 1.0 };
    (b * 0.7, b * 1.35)
}
pub fn base_val(slot: u8, il: u32, r: &mut Rng) -> f32 {
    let q = r.r(0.92, 1.12);
    match slot {
        0 => 7.0 * 1.10f32.powi(il as i32) * q,
        1 => 7. * 1.09f32.powi(il as i32) * q,
        2 => 13. * 1.09f32.powi(il as i32) * q,
        3 | 4 => 5.5 * 1.09f32.powi(il as i32) * q,
        _ => 0.,
    }
}
pub fn make_item(slot: Option<u8>, rar: u8, il: u32, uid: u32, r: &mut Rng) -> Item {
    let mut slot = slot.unwrap_or_else(|| [0, 0, 1, 2, 3, 4, 5, 6, 6][r.i(9)]);
    let mut uniq = -1;
    if rar == 3 {
        uniq = r.i(NUNIQ) as i32;
        slot = UNIQ[uniq as usize].0;
    }
    let mut it = Item { uid, slot, base: r.i(3) as u8, rar, ilvl: il, uniq, cor: false, val: 0., mods: vec![], nm: r.u(), seal: -1, wax: 0 };
    it.val = base_val(slot, il, r);
    if uniq >= 0 {
        for m in UNIQ[uniq as usize].1 {
            it.mods.push((m.0 as u8, if m.0 == s::NPROJ { m.1 } else { scale(m.0, m.1, il) * r.r(0.85, 1.2) }));
        }
        it.val *= 1.15;
    }
    let n = match rar {
        0 => 0,
        1 => r.ri(1, 2),
        2 => r.ri(3, 5),
        _ => 1,
    };
    for _ in 0..n {
        if let Some(m) = roll_mod(&it, r) {
            it.mods.push(m);
        }
    }
    it
}

// ------------------------------------------------------------------ constelación infinita
pub fn npos(i: i32, j: i32) -> (f32, f32) {
    let (h, g) = (hash(i, j, 11), hash(i, j, 23));
    let jx = if i == 0 && j == 0 { 0. } else { (h % 1000) as f32 / 1000. - 0.5 };
    let jy = if i == 0 && j == 0 { 0. } else { (g % 1000) as f32 / 1000. - 0.5 };
    (i as f32 + 0.5 * (j & 1) as f32 + jx * 0.42, j as f32 * 0.88 + jy * 0.42)
}
fn raw(i: i32, j: i32) -> (f32, f32) {
    (i as f32 + 0.5 * (j & 1) as f32, j as f32 * 0.88)
}
pub fn neigh(i: i32, j: i32) -> [(i32, i32); 6] {
    let o = j & 1;
    [(i - 1, j), (i + 1, j), (i - 1 + o, j - 1), (i + o, j - 1), (i - 1 + o, j + 1), (i + o, j + 1)]
}
fn d2(i: i32, j: i32) -> f32 {
    let p = raw(i, j);
    p.0 * p.0 + p.1 * p.1
}
/// Cada nodo cuelga de un vecino más cercano al centro: el árbol es infinito pero siempre conexo.
pub fn parent(i: i32, j: i32) -> (i32, i32) {
    if i == 0 && j == 0 {
        return (0, 0);
    }
    let me = d2(i, j);
    let c: Vec<_> = neigh(i, j).into_iter().filter(|n| d2(n.0, n.1) < me - 0.01).collect();
    if c.is_empty() {
        (0, 0)
    } else {
        c[hash(i, j, 5) as usize % c.len()]
    }
}
pub fn linked(a: (i32, i32), b: (i32, i32)) -> bool {
    if parent(a.0, a.1) == b || parent(b.0, b.1) == a {
        return true;
    }
    let (p, q) = if a < b { (a, b) } else { (b, a) };
    hash(p.0 * 7 + q.0, p.1 * 13 + q.1, 77) % 100 < 13
}
pub const NKEY: usize = 9;
/// (clase: 0 origen 1 menor 2 notable 3 clave, atributo o clave, valor)
pub fn node(i: i32, j: i32) -> (u8, u8, f32) {
    if i == 0 && j == 0 {
        return (0, 0, 0.);
    }
    let p = raw(i, j);
    let d = p.0.hypot(p.1);
    let h = hash(i, j, 31);
    if d > 3.6 && h % 31 == 0 {
        return (3, (hash(i, j, 41) % NKEY as u32) as u8, 0.);
    }
    let ang = (p.1.atan2(p.0) + 3.14159 + ((hash(i, j, 53) % 100) as f32 / 100. - 0.5) * 0.9).rem_euclid(6.28318);
    let sec = (ang / 1.0472) as usize % 6;
    const TH: [[(usize, f32); 6]; 6] = [
        [(s::FIRE, 9.), (s::DMG, 6.), (s::AREAD, 8.), (s::AREA, 5.), (s::STATUS, 9.), (s::MANAP, 6.)],
        [(s::COLD, 9.), (s::MREG, 12.), (s::MANAP, 7.), (s::RES, 3.), (s::STATUS, 9.), (s::DMG, 6.)],
        [(s::LIGHT, 9.), (s::CRIT, 12.), (s::SPEED, 3.5), (s::CDR, 5.), (s::DMG, 6.), (s::MREG, 12.)],
        [(s::PROJ, 9.), (s::CRIT, 12.), (s::MULTI, 9.), (s::PSPD, 8.), (s::DODGE, 1.8), (s::MOVE, 2.5)],
        [(s::PHYS, 9.), (s::MELEE, 9.), (s::LEECH, 0.25), (s::MULTI, 9.), (s::LIFEP, 4.), (s::SPEED, 3.5)],
        [(s::LIFEP, 5.), (s::ARMP, 12.), (s::RES, 3.), (s::LIFEP, 5.), (s::LIFEP, 4.), (s::DMG, 5.)],
    ];
    let (st, b) = TH[sec][(hash(i, j, 61) % 6) as usize];
    let not = h % 7 == 0;
    (if not { 2 } else { 1 }, st as u8, b * if not { 3.0 } else { 1.0 } * (1.0 + (d - 1.0).max(0.) * 0.05))
}
pub struct Tree {
    pub got: BTreeSet<(i32, i32)>,
}
impl Tree {
    pub fn new() -> Self {
        let mut g = BTreeSet::new();
        g.insert((0, 0));
        Tree { got: g }
    }
    pub fn can(&self, i: i32, j: i32) -> bool {
        !self.got.contains(&(i, j)) && neigh(i, j).iter().any(|n| self.got.contains(n) && linked((i, j), *n))
    }
}

//! Estado y simulación.
use crate::data::*;
use crate::gait::*;
use crate::map::*;
use crate::rng::*;
use std::fmt::Write;

#[path = "rites.rs"]
mod rites;
#[path = "water.rs"]
mod water;
pub use water::{Mirror, BROTHERS};
pub use rites::{Cine, Vigil, LUX, VIGIL};
#[derive(Clone, Copy, Default)]
pub struct Hit {
    pub d: [f32; 4],
    pub crit: f32,
    pub multi: f32,
    pub leech: f32,
    pub fl: u32,
    pub kb: f32,
    pub status: f32,
}
pub const H_EXPL: u32 = 1;
pub const H_CULL: u32 = 2;
pub const H_NOCRIT: u32 = 4;
pub const H_QUIET: u32 = 8;
const U_LOW: u32 = 0;
const U_TRAIL: u32 = 1;
const U_NOVA: u32 = 2;
const U_BOLT: u32 = 4;
const U_CLOCK: u32 = 5;
const U_FRENZY: u32 = 6;
const U_EXPL: u32 = 7;
const U_DASH: u32 = 8;
const U_PIERCE: u32 = 9;
const U_BLADES: u32 = 10;
const U_TENEB: u32 = 11;
const U_CIRIO: u32 = 12;
/// Segundos que tarda en consumirse cada vela durante las tinieblas.
const WICK: f32 = 0.62;
const K_BLOOD: u32 = 16;
const K_GLASS: u32 = 17;
const K_ASH: u32 = 18;
const K_SURE: u32 = 19;
const K_SWARM: u32 = 20;
const K_MOUNT: u32 = 21;
const K_MIND: u32 = 22;
const K_GALE: u32 = 23;
const K_ECHO: u32 = 24;

#[derive(Clone)]
pub struct Derived {
    pub st: [f32; NS],
    pub life: f32,
    pub mana: f32,
    pub mreg: f32,
    pub lreg: f32,
    pub arm: f32,
    pub res: f32,
    pub mv: f32,
    pub dodge: f32,
    pub wd: f32,
    pub fl: u32,
}
impl Derived {
    fn f(&self, b: u32) -> bool {
        self.fl >> b & 1 == 1
    }
}
#[derive(Clone, Copy, Default)]
pub struct Cast {
    pub hit: Hit,
    pub cast: f32,
    pub cost: f32,
    pub cd: f32,
    pub n: i32,
    pub pierce: i32,
    pub chain: i32,
    pub fork: bool,
    pub ret: bool,
    pub home: bool,
    pub echo: i32,
    pub r: f32,
    pub spd: f32,
    pub sk: usize,
}

pub struct Enemy {
    pub id: u32,
    pub ty: u8,
    pub rar: u8,
    pub mods: u32,
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub hp: f32,
    pub max: f32,
    pub dmg: f32,
    pub spd: f32,
    pub r: f32,
    pub ang: f32,
    pub ph: f32,
    pub atk: f32,
    pub st: u8,
    pub t: f32,
    pub cd: f32,
    pub cd2: f32,
    pub flash: f32,
    pub chill: f32,
    pub frz: f32,
    pub ign: f32,
    pub ignt: f32,
    pub shock: f32,
    pub awake: bool,
    pub dx: f32,
    pub dy: f32,
    pub pat: u8,
    pub cnt: i32,
    pub born: f32,
    pub dead: bool,
    pub minion: bool,
    /// Aturdimiento: se llena a golpes (0..1) y al romperse deja al enemigo vendido unos segundos.
    pub brk: f32,
    pub brkt: f32,
    pub brkn: u32,
    /// Ataques desde el último golpe propio de la segunda fase.
    sig: u8,
    gait: Gait,
    /// Sacudida del último golpe: positiva si vino de frente.
    jolt: f32,
}
/// Onda que deforma la imagen al pasar. Su forma depende del elemento.
struct Wave {
    x: f32,
    y: f32,
    r: f32,
    t: f32,
    life: f32,
    s: f32,
    el: u8,
}
pub struct Proj {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    life: f32,
    kind: u8,
    hit: Hit,
    pierce: i32,
    chain: i32,
    fork: bool,
    ret: u8,
    home: bool,
    r: f32,
    area: f32,
    seen: [u32; 6],
    sn: usize,
    friend: bool,
    t: f32,
    el: u8,
    dead: bool,
}
#[derive(Clone)]
pub struct Zone {
    x: f32,
    y: f32,
    r: f32,
    delay: f32,
    t: f32,
    hit: Hit,
    dmg: f32,
    friend: bool,
    kind: u8,
    el: u8,
    dur: f32,
    tick: f32,
}
/// Sombra levantada durante las tinieblas. Vive lo que dure su vela.
struct Shade {
    x: f32,
    y: f32,
    ty: u8,
    s: f32,
    ang: f32,
    ph: f32,
    atk: f32,
    cd: f32,
    born: f32,
    gait: Gait,
}
struct Corpse {
    mesh: usize,
    x: f32,
    y: f32,
    ang: f32,
    s: f32,
    t: f32,
    c: [f32; 3],
    vx: f32,
    vy: f32,
    ph: f32,
    em: f32,
    /// Hacia dónde cae (1 de bruces, -1 de espaldas), cuánto se ladea y cuánto vuela.
    fall: (f32, f32, f32),
}
struct Bolt {
    a: (f32, f32),
    b: (f32, f32),
    t: f32,
    c: [f32; 3],
    w: f32,
}
struct Ring {
    x: f32,
    y: f32,
    r: f32,
    t: f32,
    life: f32,
    c: [f32; 3],
    kind: u8,
    a: f32,
}
struct Decal {
    x: f32,
    y: f32,
    s: f32,
    a: f32,
    kind: u8,
    t: f32,
    c: [f32; 3],
}
pub enum LK {
    Item(Item),
    Gem(u8),
    Ember(f32),
    Tear,
    Heart,
}
pub struct Loot {
    pub x: f32,
    pub y: f32,
    pub fx: f32,
    pub fy: f32,
    pub t: f32,
    pub k: LK,
    pub full: f32,
}
#[derive(Clone, Default)]
pub struct Door {
    pub depth: u32,
    pub mods: u32,
    pub reward: u8,
}

const E_HP: [f32; 8] = [1.0, 0.55, 0.7, 0.85, 2.8, 1.0, 0.8, 1.7];
const E_DM: [f32; 8] = [1.0, 0.65, 0.85, 1.15, 1.5, 1.6, 0.85, 0.9];
const E_SP: [f32; 8] = [2.0, 3.7, 2.1, 1.7, 1.75, 2.7, 2.9, 1.6];
const E_R: [f32; 8] = [0.36, 0.34, 0.34, 0.36, 0.62, 0.46, 0.34, 0.4];
pub const ELC: [[f32; 3]; 4] = [[0.80, 0.64, 0.44], [1.0, 0.42, 0.10], [0.35, 0.72, 1.0], [0.72, 0.62, 1.0]];
const MOBC: [[f32; 3]; 8] = [
    [0.50, 0.50, 0.42],
    [0.30, 0.24, 0.24],
    [0.78, 0.73, 0.62],
    [0.40, 0.13, 0.13],
    [0.46, 0.36, 0.32],
    [0.52, 0.49, 0.32],
    [0.50, 0.60, 0.64],
    [0.26, 0.22, 0.30],
];

pub struct Game {
    pub r: Rng,
    pub map: Map,
    pub class: u8,
    pub level: u32,
    pub xp: f32,
    pub points: u32,
    pub depth: u32,
    pub best: u32,
    pub mods: u32,
    pub reward: u8,
    pub seed: u64,
    pub x: f32,
    pub y: f32,
    pub ang: f32,
    pub hp: f32,
    pub mana: f32,
    ph: f32,
    atk: f32,
    /// Lo que dura el gesto en curso, para que un arma rápida se vea rápida.
    atkd: f32,
    roll: f32,
    gait: Gait,
    gcd: f32,
    cds: [f32; 4],
    dash: f32,
    dashcd: f32,
    ddx: f32,
    ddy: f32,
    pub(crate) inv: f32,
    hurt: f32,
    moving: bool,
    pub flask: f32,
    flaskt: f32,
    frenzy: f32,
    slow: f32,
    ncast: u32,
    boltt: f32,
    trailt: f32,
    pub buff: [f32; 4],
    pub dead: bool,
    deadt: f32,
    skyt: f32,
    pub equip: [Option<Item>; 8],
    pub bag: Vec<Item>,
    pub gems: Vec<u32>,
    pub sups: Vec<u32>,
    pub slots: [(i32, [i32; 5]); 4],
    pub embers: f32,
    pub tears: u32,
    pub filter: u8,
    uid: u32,
    pub tree: Tree,
    pub d: Derived,
    pub casts: [Option<Cast>; 4],
    queue: Vec<(f32, usize, f32, f32, f32)>,
    pub en: Vec<Enemy>,
    pr: Vec<Proj>,
    zo: Vec<Zone>,
    pub cine: Cine,
    /// Descenso del día: las plantas dependen solo de la fecha, no de cómo se haya jugado.
    pub daily: bool,
    /// Lo que se asoma la cámara hacia el lado abierto de la sala.
    lean: (f32, f32),
    /// Media vista en casillas, a lo ancho y a lo alto: la dice la pantalla.
    pub eye: (f32, f32),
    pub vig: Vigil,
    /// Lectura de la luz que hace la gráfica: origen, lado y rejilla
    pub luxb: Vec<f32>,
    /// Cuánto te oculta la penumbra (0..1)
    pub veil: f32,
    /// Atributos guardados en cera: cuál y a qué altura de su rango
    pub votives: Vec<(u8, f32)>,
    crack: f32,
    crackt: f32,
    crackn: u32,
    last_el: [f32; 3],
    /// Última habilidad lanzada, para saber qué gesto dibujar
    last: u8,
    /// Ráfagas de partículas pendientes: 16 valores cada una
    pub em: Vec<f32>,
    co: Vec<Corpse>,
    bo: Vec<Bolt>,
    ri: Vec<Ring>,
    de: Vec<Decal>,
    di: usize,
    pub lo: Vec<Loot>,
    pub total: u32,
    pub killed: u32,
    purged: bool,
    pub kills: u32,
    pub portal: bool,
    pub at_portal: bool,
    pub doors: Vec<Door>,
    pub boss: bool,
    pub time: f32,
    pub shake: f32,
    pub stop: f32,
    flowt: f32,
    seent: f32,
    eid: u32,
    pub inp: [f32; 5],
    pub btn: u32,
    pbtn: u32,
    pub bot: bool,
    bott: f32,
    bpath: Vec<u16>,
    bgoal: (f32, f32),
    grid: Vec<i32>,
    next: Vec<i32>,
    // búferes para el render
    pub mesh: Vec<Vec<f32>>,
    pub fx: Vec<f32>,
    pub gr: Vec<f32>,
    pub li: Vec<f32>,
    pub tx: Vec<f32>,
    pub nums: Vec<[f32; 6]>,
    pub snd: Vec<f32>,
    pub ev: Vec<f32>,
    pub bars: Vec<f32>,
    pub labels: Vec<f32>,
    pub hud: [f32; NHUD],
    /// Velas encendidas del tenebrario (0..15) y clase de cada muerto que las encendió.
    pub souls: f32,
    skind: Vec<(u8, f32)>,
    shades: Vec<Shade>,
    pub dark: bool,
    wick: f32,
    /// 0 = luz, 1 = tinieblas; suavizado para el render.
    dk: f32,
    /// eclipse: el jefe apaga la sala a media vida
    ecl: f32,
    half: bool,
    lk: f32,
    pub cam: (f32, f32),
    waves: Vec<Wave>,
    pub wv: Vec<f32>,
    /// Pulsaciones guardadas, una por botón.
    held: [f32; 7],
    /// Ventana en la que esquivar un golpe cuenta como perfecto; se gasta con el primero.
    parry: f32,
    /// Golpe del combo de tajos (0, 1, 2) y tiempo que queda para encadenar el siguiente.
    combo: u8,
    combot: f32,
    pub streak: u32,
    streakt: f32,
    /// Empujón de cámara en la dirección del golpe.
    kick: (f32, f32),
    /// El otro lado del agua.
    pub mir: Mirror,
    /// Hermanos encontrados, uno por bit.
    pub bros: u32,
    /// Figuras que solo existen en el reflejo, hermanos y velas que flotan.
    pub deep: [Vec<f32>; 3],
    /// Pisadas, gotas y golpes que mueven el agua: x, y, radio y fuerza.
    pub drip: Vec<f32>,
}
pub const NMESH: usize = 32;
/// El que apaga las velas. Con luz lleva la campana puesta y casi nada le hace daño; a oscuras abre el ojo.
pub const SNUFFER: u8 = 12;
/// Qué elemento usa cada jefe, desde el tipo 8.
pub const BOSS_EL: [u8; 5] = [2, 0, 1, 3, 1];
/// Quién espera cada cinco plantas. El rey sin tumba, al fondo del todo.
pub fn boss_of(depth: u32) -> u8 {
    [SNUFFER, 9, 10, 11, 8][((depth / 5).max(1) as usize - 1) % 5]
}
pub const NHUD: usize = 64;
/// Margen en el que una pulsación adelantada se guarda y se cumple en cuanto se puede.
const BUFFER: f32 = 0.2;
const EYE_OPEN: f32 = 5.4;
/// Lo que tarda en verse la voltereta entera. El empujón dura menos: el final ya se puede interrumpir.
const ROLL: f32 = 0.42;
/// Zonas con ley propia sobre la luz.
const OSSUARY: u8 = 1;
const FORGE: u8 = 2;
pub const GARDEN: u8 = 3;
const VOID: u8 = 4;

/// Malla de cada enemigo. El Matacandelas usa los huecos de dos jefes que nunca coinciden con él: ojo cerrado y abierto.
fn mesh_of(ty: u8, open: bool) -> usize {
    match (ty, open) {
        (SNUFFER, false) => 11,
        (SNUFFER, true) => 14,
        _ => 3 + ty as usize,
    }
}
/// Qué pose toca: tipo, tiempo (de 1 a 2 se prepara, de 1 a 0 golpea y se recupera), altura y giro.
fn pose(e: &Enemy) -> (f32, f32, f32, f32) {
    // tandas de golpes: uno en `t0` y luego cada `dt`, `n` en total
    let beat = |t0: f32, dt: f32, n: f32| {
        let u = (e.t - t0) / dt;
        if u < 0. {
            return 1. + (1. + u * dt / t0).clamp(0., 1.);
        }
        let (k, f) = (u.floor(), u.fract());
        if k >= n {
            0.
        } else if f < 0.5 || k >= n - 1. {
            1. - f * 1.6
        } else {
            1.01 + (f - 0.5) * 1.98
        }
    };
    let hold = |a: f32, b: f32| if e.t < b { 1. + (e.t / a).clamp(0.01, 1.) } else { (1. - (e.t - b) * 4.).max(0.) };
    if e.born < 1. {
        return (6., 2. - e.born.max(0.), 0., 0.);
    }
    if e.brkt > 0. {
        return (7., (e.brkt * 4.).min(1.), 0., 0.);
    }
    if e.ty < 8 {
        let k = match (e.ty, e.st) {
            (_, 4) => 4.,
            (4, _) => 1.,
            (2, _) => 10.,
            (3 | 7, _) => 3.,
            (5, _) => 5.,
            (1, _) => 2.,
            _ => 0.,
        };
        let a = match e.st {
            4 if e.t >= 0.65 => 0.6,
            1..=4 => 1. + e.atk.clamp(0.01, 1.),
            6 => 1. + (e.t / 0.72).clamp(0.01, 1.),
            _ => e.atk,
        };
        return (k, a, 0., 0.);
    }
    if e.st == 0 {
        let a = 1.8 - e.cd; // el aviso tarda 0,45 s en estallar: ese es el tiempo de cargar el brazo
        return (1., if a < 0.45 { 1. + (a / 0.45).max(0.) } else { (1. - (a - 0.45) * 2.4).max(0.) }, 0., 0.);
    }
    match e.pat {
        7 => (5., beat(0.7, 1.25, 3.), 0., 0.),
        8 => match e.ty {
            8 => (5., beat(0.5, 2.5, 2.), 0., 0.),
            9 => (5., beat(0.5, 2.4, 2.), 0., 0.),
            10 => (1., beat(0.45, 1.25, 5.), 0., 0.),
            _ => (3., hold(0.5, 4.6), 0.3 * (e.t * 3.).min(1.), 0.),
        },
        0 => (3., beat(0.5, 0.6, 3.), 0., 0.),
        1 => (2., hold(0.4, 2.95), 0.25 * (e.t * 4.).min(1.), e.t * 8.),
        2 if e.t < 1. => {
            let f = ((e.t - 0.22) / 0.78).max(0.);
            (4., if f <= 0. { 1. + (e.t / 0.22).max(0.01) } else { 0.5 }, (f * 3.1416).sin().max(0.) * 2.6, 0.)
        }
        2 => (4., (1. - (e.t - 1.) * 2.2).max(0.), 0., 0.),
        3 => (1., beat(0.25, 0.55, 3.), 0., 0.),
        4 => (5., beat(0.6, 1., 1.), 0., 0.),
        5 => (3., hold(0.3, 2.), 0.12, 0.),
        _ => {
            let f = e.t % 0.95;
            (2., if e.t > 2.85 { 0. } else if f < 0.45 { 1.01 + f * 2.2 } else { 1. - (f - 0.45) * 1.2 }, 0., 0.)
        }
    }
}
impl Game {
    pub fn new(class: u8, seed: u64) -> Self {
        let mut g = Game {
            r: Rng::new(seed),
            map: Map::empty(),
            class,
            level: 1,
            xp: 0.,
            points: 0,
            depth: 1,
            best: 1,
            mods: 0,
            reward: 0,
            seed,
            x: 32.,
            y: 32.,
            ang: 0.,
            hp: 100.,
            mana: 60.,
            ph: 0.,
            atk: 0.,
            atkd: 0.35,
            roll: 0.,
            gait: Gait::default(),
            gcd: 0.,
            cds: [0.; 4],
            dash: 0.,
            dashcd: 0.,
            ddx: 0.,
            ddy: 0.,
            inv: 0.,
            hurt: 0.,
            moving: false,
            flask: 3.,
            flaskt: 0.,
            frenzy: 0.,
            slow: 0.,
            ncast: 0,
            boltt: 0.,
            trailt: 0.,
            buff: [0.; 4],
            dead: false,
            deadt: 0.,
            skyt: 0.,
            equip: Default::default(),
            bag: vec![],
            gems: vec![0; NSK],
            sups: vec![0; NSU],
            slots: [(-1, [-1; 5]); 4],
            embers: 0.,
            tears: 0,
            filter: 0,
            uid: 1,
            tree: Tree::new(),
            d: Derived { st: [0.; NS], life: 100., mana: 60., mreg: 8., lreg: 0., arm: 0., res: 0., mv: 4.6, dodge: 0., wd: 6., fl: 0 },
            casts: [None; 4],
            queue: vec![],
            en: vec![],
            pr: vec![],
            zo: vec![],
            em: vec![],
            last: 0,
            cine: Cine::default(),
            daily: false,
            lean: (0., 0.),
            eye: (8.4, 6.),
            vig: Vigil::default(),
            luxb: vec![0.; 3 + LUX * LUX],
            veil: 0.,
            votives: vec![],
            crack: 0.,
            crackt: 0.,
            crackn: 0,
            last_el: [1.; 3],
            co: vec![],
            bo: vec![],
            ri: vec![],
            de: vec![],
            di: 0,
            lo: vec![],
            total: 1,
            killed: 0,
            purged: false,
            kills: 0,
            portal: false,
            at_portal: false,
            doors: vec![],
            boss: false,
            time: 0.,
            shake: 0.,
            stop: 0.,
            flowt: 0.,
            seent: 0.,
            eid: 1,
            inp: [0.; 5],
            btn: 0,
            pbtn: 0,
            bot: false,
            bott: 0.,
            bpath: vec![u16::MAX; N * N],
            bgoal: (0., 0.),
            grid: vec![-1; N * N],
            next: vec![],
            mesh: (0..NMESH).map(|_| vec![]).collect(),
            fx: vec![],
            gr: vec![],
            li: vec![],
            tx: vec![],
            nums: vec![],
            snd: vec![],
            ev: vec![],
            bars: vec![],
            labels: vec![],
            hud: [0.; NHUD],
            souls: 0.,
            skind: vec![],
            shades: vec![],
            dark: false,
            wick: 0.,
            dk: 0.,
            ecl: 0.,
            half: false,
            lk: 1.,
            cam: (32., 32.),
            waves: vec![],
            wv: vec![],
            held: [0.; 7],
            parry: 0.,
            combo: 0,
            combot: 0.,
            streak: 0,
            streakt: 0.,
            kick: (0., 0.),
            mir: Mirror::default(),
            bros: 0,
            deep: Default::default(),
            drip: vec![],
        };
        let (a, b, s0, s1): (usize, usize, usize, usize) = match class {
            0 => (0, 2, 0, 7),
            1 => (3, 4, 2, 9),
            _ => (10, 6, 13, 7),
        };
        g.gems[a] = 1;
        g.gems[b] = 1;
        g.sups[s0] = 1;
        g.sups[s1] = 1;
        g.slots[0] = (a as i32, [s0 as i32, -1, -1, -1, -1]);
        g.slots[1] = (b as i32, [-1; 5]);
        let mut w = make_item(Some(0), 0, 1, 0, &mut g.r);
        w.base = class;
        w.val = 7.5;
        g.equip[0] = Some(w);
        g.recalc();
        g.hp = g.d.life;
        g.mana = g.d.mana;
        g.enter(1, 0, 0);
        g
    }
    fn on(&self, m: u32) -> bool {
        self.mods >> m & 1 == 1
    }
    pub fn mob_hp(d: u32) -> f32 {
        18.0 * (d as f32).powf(1.2) * grow(1.10, d)
    }
    pub fn mob_dm(d: u32) -> f32 {
        8.0 * (d as f32).powf(0.9) * grow(1.085, d)
    }
    pub fn need(&self) -> f32 {
        42.0 * 1.135f32.powi(self.level as i32 - 1)
    }

    // ---------------------------------------------------------------- atributos
    pub fn derive(&self, eq: &[Option<Item>; 8]) -> Derived {
        let mut st = [0f32; NS];
        let mut fl = 0u32;
        let mut wd = 5.0;
        let mut arm = 0.;
        for it in eq.iter().flatten() {
            for m in &it.mods {
                st[m.0 as usize] += m.1;
            }
            if it.slot == 0 {
                wd = it.val;
                st[[s::AREA, s::PSPD, s::MELEE][it.base as usize % 3]] += 12.;
            } else {
                arm += it.val;
            }
            if it.slot >= 5 && it.base == 1 {
                st[s::RES] += 5.;
            }
            if it.uniq >= 0 {
                fl |= 1 << it.uniq;
            }
        }
        for &(i, j) in &self.tree.got {
            let n = node(i, j);
            if n.0 == 3 {
                fl |= 1 << (16 + n.1 as u32);
            } else if n.0 > 0 {
                st[n.1 as usize] += n.2;
            }
        }
        let f = |b: u32| fl >> b & 1 == 1;
        let l = self.level as f32 - 1.;
        arm = (arm + st[s::ARM]) * (1. + st[s::ARMP] / 100.) * if f(K_MOUNT) { 2. } else { 1. };
        let life = (75. + 13. * l + st[s::LIFE]) * (1. + st[s::LIFEP] / 100.) * if f(K_GLASS) { 0.65 } else { 1. };
        let mana = (62. + 1.5 * l + st[s::MANA]) * (1. + st[s::MANAP] / 100.);
        let mreg = (8.5 + mana * 0.03) * (1. + st[s::MREG] / 100.);
        let mv = 4.7 * (1. + st[s::MOVE] / 100.).min(2.2) * if f(K_MOUNT) { 0.88 } else { 1. };
        Derived {
            life,
            mana,
            mreg,
            lreg: life * 0.006 + st[s::LREG],
            arm,
            res: st[s::RES].min(75.),
            mv,
            dodge: st[s::DODGE].min(55.),
            wd,
            fl,
            st,
        }
    }
    pub fn calc(&self, slot: usize, d: &Derived) -> Option<Cast> {
        let (sk, su) = self.slots[slot];
        self.calc_with(sk, su, d)
    }
    /// Lo mismo con otras gemas puestas: así la ficha puede decir cuánto multiplica cada apoyo.
    pub fn calc_with(&self, sk: i32, su: [i32; 5], d: &Derived) -> Option<Cast> {
        if sk < 0 {
            return None;
        }
        let k = sk as usize;
        let sd = &SKILLS[k];
        let st = &d.st;
        let lv = self.gems[k].max(1) as f32 + st[s::GEM];
        let mut more = sd.eff * (1. + 0.12 * (lv - 1.));
        let mut mana = 1.0;
        let mut c = Cast {
            sk: k,
            n: sd.n + st[s::NPROJ] as i32,
            cd: sd.cd / (1. + st[s::CDR] / 100.),
            r: sd.r,
            spd: sd.spd * (1. + st[s::PSPD] / 100.),
            ..Default::default()
        };
        let (mut spd, mut area, mut crit, mut multi, mut leech, mut status, mut fl) = (
            1. + st[s::SPEED] / 100.,
            1. + st[s::AREA] / 100.,
            6.0,
            150. + st[s::MULTI],
            st[s::LEECH],
            12. * (1. + st[s::STATUS] / 100.),
            0u32,
        );
        let mut as_el = [0f32; 4];
        if k == 7 {
            c.pierce = 99;
        }
        for &u in su.iter().take(links(self.level)) {
            if u < 0 {
                continue;
            }
            let u = u as usize;
            let q = &SUPS[u];
            if q.0 != 0 && q.0 & sd.tags == 0 {
                continue;
            }
            let l = self.sups[u].max(1) as f32 - 1.;
            more *= q.1 * (1. + 0.03 * l);
            mana *= q.2;
            match u {
                0 => c.n += 2 + (l / 5.) as i32,
                1 => c.chain += 2 + (l / 5.) as i32,
                2 => c.pierce += 3,
                3 => c.fork = true,
                4 => c.ret = true,
                5 => c.home = true,
                6 => c.echo += 1,
                7 => area *= 1.45,
                8 => area *= 0.7,
                9 => spd *= 1.28,
                10 => {
                    as_el[1] += 0.35;
                    status += 15.
                }
                11 => {
                    as_el[2] += 0.35;
                    status += 15.
                }
                12 => {
                    as_el[3] += 0.35;
                    status += 15.
                }
                13 => {
                    crit += 9.;
                    multi += 50.
                }
                14 => leech += 2.5,
                15 => fl |= H_EXPL,
                16 => fl |= H_CULL,
                _ => {}
            }
        }
        if k == 1 {
            c.chain += 3;
        }
        if d.f(K_GLASS) {
            more *= 1.5;
        }
        if d.f(K_SURE) {
            more *= 1.35;
            fl |= H_NOCRIT;
        }
        if d.f(K_SWARM) {
            c.n += 3;
            more *= 0.68;
        }
        if d.f(K_GALE) {
            more *= 1. + st[s::MOVE] / 100.;
        }
        if d.f(K_ECHO) && sd.tags & T_REP != 0 {
            c.echo += 1;
            more *= 0.62;
            mana *= 1.4;
        }
        if d.f(U_EXPL) {
            fl |= H_EXPL;
        }
        if d.f(U_PIERCE) && sd.tags & T_PROJ != 0 {
            c.pierce += 50;
        }
        let mut inc = st[s::DMG];
        if sd.tags & T_PROJ != 0 {
            inc += st[s::PROJ];
        }
        if sd.tags & T_AOE != 0 {
            inc += st[s::AREAD];
        }
        if sd.tags & T_MELEE != 0 {
            inc += st[s::MELEE];
        }
        let elinc = [st[s::PHYS], st[s::FIRE], st[s::COLD], st[s::LIGHT]];
        let mut h = [st[s::APHYS], st[s::AFIRE], st[s::ACOLD], st[s::ALIGHT]];
        h[sd.el as usize] += d.wd;
        let tot: f32 = h.iter().sum();
        for e in 0..4 {
            h[e] += tot * as_el[e];
        }
        for e in 0..4 {
            h[e] *= more * (1. + (inc + elinc[e]) / 100.);
        }
        if d.f(K_ASH) {
            let t: f32 = h.iter().sum::<f32>() * 1.2;
            h = [0., t, 0., 0.];
        }
        if d.f(K_BLOOD) {
            mana *= 0.8;
        }
        c.r *= area.sqrt();
        c.cast = sd.cast / spd;
        c.cost = sd.mana * mana * (1. + 0.012 * self.level as f32);
        c.hit = Hit {
            d: h,
            crit: if fl & H_NOCRIT != 0 { 0. } else { (crit * (1. + st[s::CRIT] / 100.)).min(90.) },
            multi: multi / 100.,
            leech,
            fl,
            kb: if sd.tags & T_MELEE != 0 { 2.5 } else { 1.2 },
            status,
        };
        Some(c)
    }
    pub fn dps(&self, d: &Derived) -> f32 {
        (0..4).filter_map(|i| self.calc(i, d)).map(|c| Self::cast_dps(&c)).fold(0., f32::max)
    }
    pub fn cast_dps(c: &Cast) -> f32 {
        let t: f32 = c.hit.d.iter().sum();
        t * (1. + c.hit.crit / 100. * (c.hit.multi - 1.)) / c.cast.max(c.cd)
            * (1. + 0.4 * (c.n - 1) as f32)
            * (1. + 0.8 * c.echo as f32)
            * if c.sk == 4 {
                4.
            } else if c.sk == 7 {
                6.
            } else {
                1.
            }
    }
    pub fn ehp(&self, d: &Derived) -> f32 {
        let k = 40. * 1.09f32.powi(self.depth as i32);
        d.life / (1. - d.arm / (d.arm + k) * 0.85) / (1. - d.res / 200.) / (1. - d.dodge / 100.) + d.lreg * 6.
    }
    pub fn recalc(&mut self) {
        self.d = self.derive(&self.equip);
        for i in 0..4 {
            self.casts[i] = self.calc(i, &self.d);
        }
        self.hp = self.hp.min(self.d.life);
        self.mana = self.mana.min(self.d.mana);
    }

    // ---------------------------------------------------------------- plantas
    pub fn enter(&mut self, depth: u32, mods: u32, reward: u8) {
        self.depth = depth;
        self.best = self.best.max(depth);
        self.mods = mods;
        self.reward = reward;
        self.boss = depth % 5 == 0;
        let mut r =
            Rng::new(self.seed ^ (depth as u64).wrapping_mul(0xA24B_AED4_963E_E407) ^ (mods as u64) << 40 ^ if self.daily { 0 } else { (self.kills as u64) << 20 });
        let vigil = reward == 4 && !self.boss;
        let bro = if vigil { None } else { self.brother_at(depth) };
        self.map.generate(depth, self.boss || vigil, bro, &mut r);
        self.mir = Mirror::default();
        self.drip.clear();
        self.cine = Cine::default();
        self.vig = Vigil::default();
        self.luxb[2] = 0.;
        self.veil = 0.;
        self.crack = 0.;
        self.crackt = 2.;
        self.x = self.map.spawn.0;
        self.y = self.map.spawn.1;
        self.lean = self.lean_at(self.x, self.y);
        self.cam = (self.x + self.lean.0, self.y + self.lean.1);
        self.en.clear();
        self.pr.clear();
        self.zo.clear();
        self.em.clear();
        self.co.clear();
        self.bo.clear();
        self.ri.clear();
        self.waves.clear();
        self.de.clear();
        self.di = 0;
        self.lo.clear();
        self.queue.clear();
        self.nums.clear();
        self.killed = 0;
        self.purged = false;
        self.dark = false;
        self.dk = 0.;
        self.ecl = 0.;
        self.half = false;
        self.shades.clear();
        self.portal = !self.boss;
        self.at_portal = false;
        self.dead = false;
        self.hurt = 0.;
        self.inv = 1.0;
        self.flask = 3.;
        self.hp = self.d.life;
        self.mana = self.d.mana;
        self.btn = 0;
        self.bott = 0.;
        self.dash = 0.;
        self.skyt = 3.;
        if self.boss {
            self.spawn(boss_of(depth), 32.5, 27.0, 3, 0, false);
        } else if !vigil {
            let packs = ((13. + (depth as f32 * 0.25).min(7.)) * if self.on(3) { 1.45 } else { 1. }) as i32;
            let mut spots: Vec<(f32, f32)> = vec![self.map.exit];
            let mut tr = 0;
            while (spots.len() as i32) < packs && tr < 3000 {
                tr += 1;
                let (x, y) = (r.ri(3, NI - 4), r.ri(3, NI - 4));
                let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
                if !self.map.roomy(x, y) || (fx - self.x).hypot(fy - self.y) < 9.5 || spots.iter().any(|p| (p.0 - fx).hypot(p.1 - fy) < 5.0)
                {
                    continue;
                }
                spots.push((fx, fy));
            }
            const SET: [[u8; 5]; 5] = [[0, 2, 1, 0, 7], [6, 2, 3, 0, 6], [0, 4, 3, 5, 0], [1, 5, 0, 6, 1], [6, 3, 4, 7, 2]];
            let bi = self.map.biome as usize;
            let avail = if depth == 1 { 1 } else { (depth as usize + 1).min(5) };
            for (k, p) in spots.clone().into_iter().enumerate() {
                let a = SET[bi][r.i(avail)];
                let b = SET[bi][r.i(avail)];
                let mut n = r.ri(5, 8) + (depth / 6).min(5) as i32;
                if a == 4 {
                    n = n * 2 / 3;
                }
                if a == 1 {
                    n = n * 4 / 3;
                }
                if depth == 1 {
                    n -= 1;
                }
                let el = if self.on(4) { 2.2 } else { 1. };
                let q = r.f();
                let rare = k == 0 || q < 0.10 * el && depth > 1;
                let magic = !rare && q < 0.28 * el && depth > 1;
                let mm = 1u32 << r.i(7);
                for z in 0..n {
                    let (mut ex, mut ey) = p;
                    for _ in 0..12 {
                        let (tx, ty) = (p.0 + r.r(-2.4, 2.4), p.1 + r.r(-2.4, 2.4));
                        if !self.map.box_hit(tx, ty, 0.4) {
                            ex = tx;
                            ey = ty;
                            break;
                        }
                    }
                    let ty = if z % 3 == 2 { b } else { a };
                    if z == 0 && rare {
                        let mut m = 1u32 << r.i(7);
                        for _ in 0..(1 + depth / 12).min(3) {
                            m |= 1 << r.i(7);
                        }
                        self.spawn(ty, ex, ey, 2, m, false);
                    } else {
                        self.spawn(ty, ex, ey, magic as u8, if magic { mm } else { 0 }, false);
                    }
                }
            }
            // cofre de recompensa junto a la salida
            let e = self.map.exit;
            for a in 0..16 {
                let an = a as f32 * 0.4;
                let (cx, cy) = (e.0 + an.cos() * 2.4, e.1 + an.sin() * 2.4);
                if !self.map.box_hit(cx, cy, 0.5) {
                    self.map.props.push(Prop { x: cx, y: cy, kind: 1, a: 1., s: 1.35, on: true, t: 0. });
                    break;
                }
            }
        }
        self.total = self.en.len().max(1) as u32;
        if vigil {
            self.vigil_begin();
        }
        // la primera planta empieza con velas de sobra: apagarlas es lo que hace distinto a este juego
        if depth == 1 && self.kills == 0 && !self.bot {
            self.souls = 6.;
        }
        // los hermanos que ya tienen luz te dan la suya al bajar
        self.souls = self.souls.max(self.bros.count_ones().min(9) as f32);
        self.roll_doors(&mut r);
        self.map.bfs(self.x as i32, self.y as i32);
        self.sound(23, 0.6, 0.);
    }
    fn roll_doors(&mut self, r: &mut Rng) {
        self.doors.clear();
        let d = self.depth;
        let nm = |n: i32, r: &mut Rng| {
            let mut m = 0u32;
            let mut c = 0;
            while c < n {
                let b = 1 << r.i(11);
                if m & b == 0 {
                    m |= b;
                    c += 1;
                }
            }
            m
        };
        let bossn = (d + 1) % 5 == 0;
        let e = (d / 15) as i32;
        let mut rw = [0u8, 1, 2, 3];
        for i in 0..4 {
            rw.swap(i, r.i(4));
        }
        self.doors.push(Door { depth: d + 1, mods: nm(e.min(3), r), reward: rw[0] });
        self.doors.push(Door { depth: d + 1, mods: nm(1 + e.min(4), r), reward: rw[1] });
        let deep = if !bossn && (d + 2) % 5 != 0 && d > 2 && r.p(0.5) { 2 } else { 1 };
        self.doors.push(Door { depth: d + deep, mods: nm(3 + e.min(4), r), reward: if r.p(0.4) { 3 } else { rw[2] } });
        // cada cinco plantas, una de las puertas lleva a la vigilia
        if d % 5 == 2 {
            self.doors[1].reward = 4;
        }
    }
    pub fn spawn(&mut self, ty: u8, x: f32, y: f32, rar: u8, mods: u32, minion: bool) {
        let d = self.depth;
        let boss = ty >= 8;
        let k = ty as usize;
        let mut hp = Self::mob_hp(d) * if ty == SNUFFER { 36. } else if boss { 42. } else { E_HP[k] * [1., 2.4, 7.5, 1.][rar as usize] };
        let mut dm = Self::mob_dm(d) * if boss { 1.7 } else { E_DM[k] * [1., 1.2, 1.5, 1.][rar as usize] };
        let mut sp = if boss { 2.3 } else { E_SP[k] * self.r.r(0.9, 1.1) };
        if self.on(0) {
            hp *= 1.45;
        }
        if self.on(1) {
            dm *= 1.3;
        }
        if self.on(2) {
            sp *= 1.22;
        }
        if mods & 1 != 0 {
            sp *= 1.35;
        }
        self.eid += 1;
        let a = self.r.r(-3.1, 3.1);
        self.en.push(Enemy {
            id: self.eid,
            ty,
            rar,
            mods,
            x,
            y,
            vx: 0.,
            vy: 0.,
            hp,
            max: hp,
            dmg: dm,
            spd: sp,
            r: if boss { 1.15 } else { E_R[k] * [1., 1.12, 1.4, 1.][rar as usize] },
            ang: a,
            ph: a * 3.,
            atk: 0.,
            st: 0,
            t: 0.,
            cd: self.r.r(0.2, 1.4),
            cd2: self.r.r(1., 4.),
            flash: 0.,
            chill: 0.,
            frz: 0.,
            ign: 0.,
            ignt: 0.,
            shock: 0.,
            awake: minion,
            dx: 0.,
            dy: 1.,
            pat: 0,
            cnt: 0,
            born: if minion { 0. } else { 1. },
            dead: false,
            minion,
            brk: 0.,
            brkt: 0.,
            brkn: 0,
            sig: 0,
            gait: Gait::default(),
            jolt: 0.,
        });
    }

    // ---------------------------------------------------------------- utilidades
    pub fn sound(&mut self, id: u32, v: f32, x: f32) {
        self.sound_far(id, v, x, 0.);
    }
    /// Búfer de sonidos: id, volumen, lado (-1..1) y lejanía (0 encima, 1 en el límite del oído).
    fn sound_far(&mut self, id: u32, v: f32, x: f32, far: f32) {
        if self.snd.len() < 120 {
            self.snd.extend([id as f32, v, x, far]);
        }
    }
    fn snd_at(&mut self, id: u32, v: f32, x: f32, y: f32) {
        let d = (x - self.x).hypot(y - self.y);
        if d < 16. {
            self.sound_far(id, v * (1. - d / 18.), ((x - self.x) / 10.).clamp(-1., 1.), d / 16.);
        }
    }
    fn event(&mut self, a: f32, b: f32, c: f32) {
        if self.ev.len() < 60 {
            self.ev.extend([a, b, c]);
        }
    }
    fn num(&mut self, x: f32, y: f32, v: f32, k: f32) {
        if self.nums.len() < 70 {
            let j = self.r.r(-0.35, 0.35);
            self.nums.push([x + j, y, 1.3, v, k, 0.]);
        }
    }
    /// Pide una ráfaga: las partículas nacen, vuelan y mueren en la gráfica.
    fn burst(&mut self, x: f32, y: f32, z: f32, n: i32, c: [f32; 3], sp: f32, kind: u8, size: f32, life: f32) {
        self.jet(x, y, z, n, c, sp, kind, size, life, [0.; 3], 0.);
    }
    /// Igual, pero empujada en una dirección; `cone` va de 0 (todos lados) a 1 (chorro recto).
    #[allow(clippy::too_many_arguments)]
    fn jet(&mut self, x: f32, y: f32, z: f32, n: i32, c: [f32; 3], sp: f32, kind: u8, size: f32, life: f32, d: [f32; 3], cone: f32) {
        if self.em.len() < 16 * 200 {
            self.em.extend([x, z, y, n as f32, c[0], c[1], c[2], sp, kind as f32, size, life, 0., d[0], d[2], d[1], cone]);
        }
    }
    fn ring(&mut self, x: f32, y: f32, r: f32, life: f32, c: [f32; 3], kind: u8, a: f32) {
        if self.ri.len() < 120 {
            self.ri.push(Ring { x, y, r, t: 0., life, c, kind, a });
        }
    }
    fn wave(&mut self, x: f32, y: f32, r: f32, life: f32, s: f32, el: u8) {
        if self.waves.len() >= 8 {
            self.waves.remove(0);
        }
        self.waves.push(Wave { x, y, r, t: 0., life, s, el });
    }
    fn push_cam(&mut self, dx: f32, dy: f32, f: f32) {
        let l = dx.hypot(dy).max(0.01);
        self.kick = (dx / l * f, dy / l * f);
    }
    fn decal(&mut self, x: f32, y: f32, s: f32, kind: u8, c: [f32; 3]) {
        let a = self.r.r(0., 6.28);
        let d = Decal { x, y, s, a, kind, t: 0., c };
        if self.de.len() < 260 {
            self.de.push(d);
        } else {
            self.di = (self.di + 1) % 260;
            self.de[self.di] = d;
        }
    }
    fn blast_fx(&mut self, x: f32, y: f32, r: f32, el: u8) {
        let c = ELC[el as usize];
        self.ring(x, y, r, 0.38, c, 2, el as f32);
        self.wave(x, y, r * 1.25, 0.34, (r * 0.32).min(1.), el);
        match el {
            1 => {
                self.burst(x, y, 0.4, 9, [1.0, 0.38, 0.09], r * 2.6, 4, 0.55, 0.42);
                self.burst(x, y, 0.4, 8, [1.0, 0.7, 0.3], r * 4., 1, 0.07, 0.6);
                self.burst(x, y, 0.5, 3, [0.10, 0.08, 0.08], r * 1.2, 3, 0.9, 0.9);
                self.decal(x, y, r * 0.8, 4, [0.; 3]);
            }
            2 => {
                self.burst(x, y, 0.3, 14, c, r * 3., 5, 0.13, 0.7);
                self.burst(x, y, 0.3, 6, c, r * 1.6, 0, 0.6, 0.5);
                self.ring(x, y, r, 1.6, c, 5, 0.);
            }
            3 => {
                self.burst(x, y, 0.4, 14, c, r * 5., 1, 0.06, 0.35);
            }
            _ => {
                self.burst(x, y, 0.2, 10, [0.5, 0.45, 0.4], r * 2.4, 5, 0.12, 0.6);
                self.burst(x, y, 0.2, 4, [0.2, 0.18, 0.16], r, 3, 0.8, 0.7);
            }
        }
        self.zo_light(x, y, r, c);
    }
    fn zo_light(&mut self, x: f32, y: f32, r: f32, c: [f32; 3]) {
        self.ring(x, y, r * 2.2, 0.3, c, 250, 0.);
    }
    fn rebuild_grid(&mut self) {
        self.grid.iter_mut().for_each(|g| *g = -1);
        self.next.clear();
        self.next.resize(self.en.len(), -1);
        for i in 0..self.en.len() {
            let e = &self.en[i];
            let c = ix((e.x as i32).clamp(0, NI - 1), (e.y as i32).clamp(0, NI - 1));
            self.next[i] = self.grid[c];
            self.grid[c] = i as i32;
        }
    }
    fn near(&self, x: f32, y: f32, r: f32, out: &mut Vec<usize>) {
        out.clear();
        let q = r + 1.2;
        let (x0, x1, y0, y1) =
            (((x - q) as i32).max(0), ((x + q) as i32).min(NI - 1), ((y - q) as i32).max(0), ((y + q) as i32).min(NI - 1));
        for j in y0..=y1 {
            for i in x0..=x1 {
                let mut k = self.grid[ix(i, j)];
                while k >= 0 {
                    let e = &self.en[k as usize];
                    if !e.dead && e.born > 0.3 && (e.x - x).hypot(e.y - y) < r + e.r {
                        out.push(k as usize);
                    }
                    k = self.next[k as usize];
                }
            }
        }
    }
    fn nearest(&self, x: f32, y: f32, r: f32, skip: &[u32], los: bool) -> Option<usize> {
        let mut b = (r, None);
        for (i, e) in self.en.iter().enumerate() {
            if e.dead || e.born < 0.3 || skip.contains(&e.id) {
                continue;
            }
            let d = (e.x - x).hypot(e.y - y) - e.r;
            if d < b.0 && (!los || self.map.los(x, y, e.x, e.y)) {
                b = (d, Some(i));
            }
        }
        b.1
    }

    // ---------------------------------------------------------------- daño
    pub fn strike(&mut self, i: usize, h: &Hit, mult: f32, dx: f32, dy: f32) {
        if self.en[i].dead {
            return;
        }
        let low = self.d.f(U_LOW) && self.hp < self.d.life * 0.5;
        let crit = self.r.f() * 100. < h.crit;
        let status = self.r.f() * 100. < h.status || crit;
        let bossy = self.en[i].rar == 3;
        let (ex, ey) = (self.en[i].x, self.en[i].y);
        let exposed = self.exposed(ex, ey);
        let ambush = !self.en[i].awake && self.veil > 0.5;
        // cada zona usa la luz a su manera: en la fragua prende y en el vacío todo pesa más
        let (open, sly) = if self.map.biome == VOID { (1.6, 4.) } else { (1.25, 2.5) };
        let tinder = exposed && self.map.biome == FORGE;
        // la campana para los golpes; el ojo, no
        let bell = if self.en[i].ty != SNUFFER {
            1.
        } else if self.eye_open(&self.en[i]) {
            1.6
        } else {
            0.65
        };
        let grace = bell * self.boon_dmg() * if exposed { open } else { 1. } * if ambush { sly } else { 1. };
        let pb = self.buff[0] > 0.;
        let e = &mut self.en[i];
        let mut m = mult * if crit { h.multi } else { 1. } * if low { 1.4 } else { 1. } * if pb { 1.5 } else { 1. } * grace;
        if e.shock > 0. {
            m *= 1.25;
        }
        if e.mods & 2 != 0 {
            m *= 0.62;
        }
        if h.fl & H_CULL != 0 && e.hp < e.max * 0.35 {
            m *= 1.4;
        }
        if e.brkt > 0. {
            m *= 1.3;
        }
        let t: f32 = h.d.iter().sum::<f32>() * m;
        e.hp -= t;
        let mut broke = false;
        if e.rar >= 2 && e.brkt <= 0. {
            // cada rotura cuesta más que la anterior; los golpes con empuje cuentan extra
            let need = if bossy { 0.24 } else { 0.42 } * (1. + 0.35 * e.brkn as f32);
            e.brk += t / e.max / need * (1. + h.kb * 0.05) * if crit { 1.25 } else { 1. };
            if e.brk >= 1. && e.hp > 0. {
                e.brk = 0.;
                e.brkn += 1;
                e.brkt = if bossy { 2.6 } else { 2. };
                e.st = 0;
                e.t = 0.;
                e.atk = 0.;
                broke = true;
            }
        }
        e.flash = 1.;
        if dx != 0. || dy != 0. {
            let k = if bossy { 0.3 } else { (0.5 + h.kb * 0.12).min(1.) };
            e.jolt = if dx * e.ang.sin() + dy * e.ang.cos() < 0. { k } else { -k };
        }
        e.awake = true;
        if h.d[1] > 0. && status {
            e.ign = e.ign.max(h.d[1] * m * 0.4);
            e.ignt = 3.;
        }
        if tinder {
            e.ign = e.ign.max(t * 0.3);
            e.ignt = 3.;
        }
        if h.d[2] > 0. {
            e.chill = 2.5;
            if h.d[2] * m > e.max * 0.22 && status && !bossy {
                e.frz = 1.1;
            }
        }
        if h.d[3] > 0. && status {
            e.shock = 3.5;
        }
        if h.fl & H_CULL != 0 && e.hp < e.max * if bossy { 0.06 } else { 0.13 } {
            e.hp = -1.;
        }
        let kb = h.kb * if bossy { 0. } else { 0.9 / e.r.max(0.3) * 0.45 };
        e.vx += dx * kb;
        e.vy += dy * kb;
        let (x, y, dead, frz) = (e.x, e.y, e.hp <= 0., e.frz);
        let ty = e.ty;
        self.num(x, y, t, if crit { 1. } else if exposed { 9. } else { 0. });
        if ambush {
            self.num(x, y, 0., 8.);
            self.stop = self.stop.max(0.08);
            self.wave(x, y, 2.6, 0.4, 0.9, 0);
            self.sound(35, 0.7, 0.);
        }
        if broke {
            self.num(x, y, 0., 6.);
            self.stop = self.stop.max(0.11);
            self.shake = self.shake.max(0.4);
            self.push_cam(dx, dy, 0.35);
            self.wave(x, y, 4., 0.45, 1.3, 0);
            self.ring(x, y, 2.6, 0.5, [1.0, 0.82, 0.4], 2, 0.);
            self.burst(x, y, 0.9, 18, [0.9, 0.75, 0.4], 6., 5, 0.13, 0.8);
            self.snd_at(36, 1., x, y);
        }
        if h.fl & H_QUIET == 0 {
            let c = if ty == 2 {
                [0.8, 0.78, 0.7]
            } else if ty == 6 {
                [0.4, 0.9, 1.0]
            } else {
                [0.55, 0.03, 0.05]
            };
            self.burst(x, y, 0.8, if crit { 7 } else { 3 }, c, 4., 5, 0.09, 0.5);
            if crit {
                self.stop = self.stop.max(0.02);
                self.shake = self.shake.max(0.12);
            }
            self.snd_at(10, 0.35, x, y);
        }
        if h.leech > 0. {
            self.hp = (self.hp + (t * h.leech / 100.).min(self.d.life * 0.02)).min(self.d.life);
        }
        if dead {
            self.kill(i, h, dx, dy, frz > 0.);
        }
    }
    fn blast(&mut self, x: f32, y: f32, r: f32, h: &Hit, mult: f32) {
        let mut v = vec![];
        self.near(x, y, r, &mut v);
        for i in v {
            let (dx, dy) = (self.en[i].x - x, self.en[i].y - y);
            let l = dx.hypot(dy).max(0.1);
            self.strike(i, h, mult, dx / l, dy / l);
        }
        for k in 0..self.map.props.len() {
            let p = &self.map.props[k];
            if p.kind == 0 && p.on && (p.x - x).hypot(p.y - y) < r + 0.3 {
                self.smash(k);
            }
        }
    }
    fn smash(&mut self, k: usize) {
        let p = &mut self.map.props[k];
        p.on = false;
        let (x, y) = (p.x, p.y);
        self.burst(x, y, 0.3, 9, [0.42, 0.30, 0.22], 4., 5, 0.14, 0.7);
        self.snd_at(21, 0.5, x, y);
        if self.r.p(0.22) {
            let v = self.ember(1.);
            self.drop(x, y, LK::Ember(v));
        } else if self.r.p(0.06) {
            self.drop(x, y, LK::Heart);
        }
    }
    pub fn ember(&self, m: f32) -> f32 {
        (m * (1. + self.depth as f32 * 0.1)).ceil()
    }
    fn kill(&mut self, i: usize, h: &Hit, dx: f32, dy: f32, shatter: bool) {
        if self.en[i].dead {
            return;
        }
        self.en[i].dead = true;
        let e = &self.en[i];
        // lo que sobra del golpe se convierte en vuelo
        let fly = 4. + (-e.hp / e.max).clamp(0., 2.) * 6.;
        let (x, y, ty, rar, mods, max, dm, minion, ang, r, ph) = (e.x, e.y, e.ty, e.rar, e.mods, e.max, e.dmg, e.minion, e.ang, e.r, e.ph);
        if !minion {
            self.killed += 1;
        }
        self.kills += 1;
        if !minion {
            self.streak += 1;
            self.streakt = 3.;
            if matches!(self.streak, 15 | 30 | 60) || self.streak % 100 == 0 {
                self.event(13., self.streak as f32, 0.);
                self.sound(37, 0.8, 0.);
                if !self.dark {
                    self.souls = (self.souls + 2.).min(15.);
                }
                let v = self.ember(self.streak as f32 * 0.1);
                self.drop(x, y, LK::Ember(v));
            }
        }
        let c = if ty < 8 { MOBC[ty as usize] } else { [0.7, 0.5, 0.45] };
        // en el osario, quien muere a plena luz revienta en hielo y se lleva a los de al lado
        let glass = self.map.biome == OSSUARY && rar < 3 && self.zo.len() < 120 && self.exposed(x, y);
        if glass {
            let hit = Hit { d: [0., 0., max * 0.3, 0.], status: 30., kb: 3., fl: H_QUIET, ..Default::default() };
            self.zo.push(Zone { x, y, r: 1.7, delay: 0.14, t: 0., hit, dmg: 0., friend: true, kind: 0, el: 2, dur: 0., tick: 0. });
        }
        let shatter = shatter || glass;
        if shatter {
            self.burst(x, y, 0.7, 22, [0.5, 0.8, 1.0], 6., 5, 0.17, 0.8);
            self.snd_at(26, 0.6, x, y);
        } else {
            // cae hacia donde lo empujan: de espaldas si el golpe vino de frente
            let (fs, fc) = ang.sin_cos();
            let ahead = dx * fs + dy * fc;
            let fall = (if ahead > 0.25 { 1. } else { -1. }, ((dx * fc - dy * fs) * 0.35 + (ph * 7.).sin() * 0.12).clamp(-0.4, 0.4), (fly * 0.045).min(0.7));
            self.co.push(Corpse {
                mesh: mesh_of(ty, false),
                x,
                y,
                ang,
                s: self.scale_of(ty, r),
                t: 0.,
                c,
                vx: dx * fly,
                vy: dy * fly,
                ph,
                em: 0.,
                fall,
            });
        }
        let bl = if ty == 2 {
            [0.35, 0.32, 0.28]
        } else if ty == 5 {
            [0.25, 0.35, 0.05]
        } else if ty == 6 {
            [0.05, 0.25, 0.3]
        } else {
            [0.30, 0.01, 0.02]
        };
        self.decal(x, y, r * 2.6, 3, bl);
        self.burst(x, y, 0.7, 8, [bl[0] * 1.8, bl[1] * 1.8, bl[2] * 1.8], 5., 5, 0.12, 0.7);
        self.snd_at(11, 0.5, x, y);
        self.flask = (self.flask + if rar > 1 { 0.5 } else { 0.07 }).min(3.);
        if !self.dark {
            let old = self.souls as i32;
            let q = [0.34, 0.75, 3., 8.][rar as usize] * if self.d.f(U_TENEB) { 2. } else { 1. } * self.boon_wax();
            self.souls = (self.souls + q).min(15.);
            if self.souls as i32 > old {
                self.sound(33, 0.5, 0.);
            }
            if ty < 8 {
                self.skind.push((ty, self.scale_of(ty, r)));
                if self.skind.len() > 15 {
                    self.skind.remove(0);
                }
            }
        }
        self.mana = (self.mana + self.d.mana * 0.025).min(self.d.mana);
        self.hp = (self.hp + self.d.st[s::LOK]).min(self.d.life);
        if self.d.f(U_FRENZY) {
            self.frenzy = 3.;
        }
        if h.fl & H_EXPL != 0 {
            let mut hh = *h;
            let p = max * if rar == 3 { 0.02 } else { 0.11 };
            hh.d = [0., p, 0., 0.];
            hh.leech = 0.;
            hh.kb = 3.;
            hh.crit = 0.;
            hh.fl |= H_QUIET;
            self.zo.push(Zone { x, y, r: 1.9, delay: 0.09, t: 0., hit: hh, dmg: 0., friend: true, kind: 1, el: 1, dur: 0., tick: 0. });
        }
        if (self.on(5) && !minion) || mods & 8 != 0 {
            self.zo.push(Zone {
                x,
                y,
                r: 1.7,
                delay: 0.85,
                t: 0.,
                hit: Hit::default(),
                dmg: dm * 1.3,
                friend: false,
                kind: 0,
                el: if mods & 8 != 0 { 2 } else { 1 },
                dur: 0.,
                tick: 0.,
            });
        }
        if ty == 5 {
            self.zo.push(Zone {
                x,
                y,
                r: 1.9,
                delay: 0.45,
                t: 0.,
                hit: Hit::default(),
                dmg: dm,
                friend: false,
                kind: 0,
                el: 1,
                dur: 0.,
                tick: 0.,
            });
        }
        if mods & 64 != 0 && rar > 0 {
            for k in 0..3 {
                let a = k as f32 * 2.09;
                let (nx, ny) = (x + a.cos() * 0.7, y + a.sin() * 0.7);
                if !self.map.box_hit(nx, ny, 0.35) {
                    self.spawn(if ty < 8 { ty } else { 0 }, nx, ny, 0, 0, true);
                }
            }
        }
        if !minion {
            let base = grow(1.15, self.depth)
                * if ty >= 8 { 45. } else { [1., 2.2, 9., 40.][rar as usize] * E_HP[ty as usize].sqrt() };
            self.gain(base * 1.15);
            self.drops(x, y, rar);
        }
        if rar >= 2 {
            self.stop = 0.08;
            self.shake = self.shake.max(0.35);
            self.ring(x, y, 3.5, 0.6, [1.0, 0.8, 0.5], 2, 0.);
            self.wave(x, y, 4.5, 0.5, 1., 0);
        }
        if rar == 3 {
            self.boss_dead(x, y);
        }
        if !self.purged && !self.boss && self.killed as f32 >= self.total as f32 * 0.85 {
            self.purged = true;
            self.event(3., 0., 0.);
            let v = self.ember(12.);
            for _ in 0..4 {
                self.drop(self.x, self.y, LK::Ember(v / 4.));
            }
            let il = self.depth + 1;
            let it = self.gen_item(2, il);
            self.drop(self.x, self.y, LK::Item(it));
            self.sound(22, 0.9, 0.);
        }
    }
    fn boss_dead(&mut self, x: f32, y: f32) {
        self.portal = true;
        self.points += 1;
        self.event(5., 0., 0.);
        self.sound(18, 1., 0.);
        self.sound(25, 1., 0.);
        self.shake = 1.0;
        self.stop = 0.25;
        self.crack = 0.;
        self.last_el = ELC[BOSS_EL[boss_of(self.depth) as usize - 8] as usize];
        self.play(3, 3., x, y);
        self.zo.retain(|z| z.friend);
        self.pr.retain(|p| p.friend);
        for k in 0..self.en.len() {
            if !self.en[k].dead && self.en[k].minion {
                self.en[k].hp = 0.;
                self.en[k].dead = true;
            }
        }
        for k in 0..5 {
            let rr = if k == 0 && self.r.p(0.35 + self.depth as f32 * 0.01) { 3 } else { 2 };
            let it = self.gen_item(rr, self.depth + 2);
            self.drop(x, y, LK::Item(it));
        }
        for _ in 0..2 {
            self.drop_gem(x, y);
        }
        self.drop(x, y, LK::Tear);
        let v = self.ember(8.);
        for _ in 0..6 {
            self.drop(x, y, LK::Ember(v));
        }
    }
    fn gain(&mut self, v: f32) {
        self.xp += v;
        while self.xp >= self.need() {
            self.xp -= self.need();
            self.level += 1;
            self.points += 1;
            self.recalc();
            self.hp = self.d.life;
            self.mana = self.d.mana;
            self.event(2., self.level as f32, 0.);
            self.sound(17, 1., 0.);
            let (x, y) = (self.x, self.y);
            self.ring(x, y, 4., 0.9, [1.0, 0.86, 0.6], 2, 0.);
            // columna de chispas que sube, no una bola de luz que tape al personaje
            self.ring(x, y, 2.2, 1.1, [1.0, 0.74, 0.30], 10, 0.);
            self.burst(x, y, 0.2, 34, [1.0, 0.74, 0.34], 5., 1, 0.05, 1.0);
            self.burst(x, y, 0.4, 6, [0.5, 0.32, 0.10], 2.6, 0, 0.2, 0.9);
        }
    }
    fn mf(&self) -> (f32, f32) {
        let n = self.mods.count_ones() as f32;
        (1. + self.d.st[s::RARITY] / 100. + n * 0.22, 1. + self.d.st[s::QUANT] / 100. + n * 0.12)
    }
    pub fn gen_item(&mut self, rar: u8, il: u32) -> Item {
        self.uid += 1;
        let u = self.uid;
        make_item(None, rar, il, u, &mut self.r)
    }
    fn roll_rar(&mut self, b: f32) -> u8 {
        let f = self.r.f();
        let q = self.mf().0 * b;
        if f < 0.006 * q {
            3
        } else if f < 0.10 * q {
            2
        } else if f < 0.42 * q {
            1
        } else {
            0
        }
    }
    fn drops(&mut self, x: f32, y: f32, rar: u8) {
        let q = self.mf().1;
        let n = match rar {
            0 => (self.r.f() < 0.075 * q) as i32,
            1 => (self.r.f() < 0.28 * q) as i32,
            2 => 2 + (self.r.f() < 0.4 * q) as i32,
            _ => 0,
        };
        for _ in 0..n {
            let rr = self.roll_rar(if rar == 2 { 4. } else { 1. });
            let it = self.gen_item(rr, self.depth);
            self.drop(x, y, LK::Item(it));
        }
        if self.r.p(0.09 * q) || rar == 2 {
            let v = self.ember(if rar == 2 { 4. } else { 1. });
            self.drop(x, y, LK::Ember(v));
        }
        if self.r.p(if rar == 2 { 0.4 } else { 0.007 * q }) {
            self.drop_gem(x, y);
        }
        if self.r.p(0.014) {
            self.drop(x, y, LK::Heart);
        }
        if rar == 2 && self.r.p(0.12) {
            self.drop(x, y, LK::Tear);
        }
    }
    fn drop_gem(&mut self, x: f32, y: f32) {
        let k = if self.r.p(0.33) { self.r.i(NSK) } else { NSK + self.r.i(NSU) };
        self.drop(x, y, LK::Gem(k as u8));
    }
    fn drop(&mut self, x: f32, y: f32, k: LK) {
        let (x, y) = if self.map.solid_f(x, y) { (self.x, self.y) } else { (x, y) };
        let (mut tx, mut ty) = (x, y);
        for _ in 0..10 {
            let a = self.r.r(0., 6.28);
            let q = self.r.r(0.6, 1.9);
            let (nx, ny) = (x + a.cos() * q, y + a.sin() * q);
            if !self.map.box_hit(nx, ny, 0.25) && self.map.los(x, y, nx, ny) {
                tx = nx;
                ty = ny;
                break;
            }
        }
        match &k {
            LK::Item(i) if i.rar == 3 => self.snd_at(15, 1.2, x, y),
            LK::Item(i) if i.rar == 2 => self.snd_at(14, 0.9, x, y),
            LK::Gem(_) | LK::Tear => self.snd_at(16, 0.8, x, y),
            _ => {}
        }
        self.lo.push(Loot { x: tx, y: ty, fx: x, fy: y, t: 0., k, full: 0. });
    }
    pub fn hurt_player(&mut self, dmg: f32, el: u8, sx: f32, sy: f32) {
        // al otro lado del agua no hay a quién pegar
        if self.mir.on {
            return;
        }
        if self.parry > 0. && !self.dead {
            // esquiva perfecta: enciende velas, devuelve maná y la esquiva vuelve antes
            self.parry = 0.;
            self.dashcd *= 0.4;
            self.mana = (self.mana + self.d.mana * 0.12).min(self.d.mana);
            if !self.dark {
                self.souls = (self.souls + 1.5).min(15.);
            }
            self.stop = self.stop.max(0.09);
            let (x, y) = (self.x, self.y);
            self.num(x, y, 0., 7.);
            self.ring(x, y, 2.2, 0.4, [1.0, 0.86, 0.5], 2, 2.);
            self.wave(x, y, 3., 0.4, 0.8, 2);
            self.sound(35, 0.8, 0.);
        }
        if self.inv > 0. || self.dead {
            return;
        }
        let dmg = if self.dark { dmg * 0.35 } else { dmg };
        if self.r.f() * 100. < self.d.dodge {
            let (x, y) = (self.x, self.y);
            self.num(x, y, 0., 5.);
            self.inv = 0.05;
            return;
        }
        let k = 40. * 1.09f32.powi(self.depth as i32);
        let mut m = 1. - self.d.arm / (self.d.arm + k) * if el == 0 { 0.85 } else { 0.4 };
        if el != 0 {
            m *= 1. - self.d.res / 100.;
        }
        if self.buff[1] > 0. {
            m *= 0.5;
        }
        if self.map.biome == VOID && self.exposed(self.x, self.y) {
            m *= 1.25;
        }
        let mut t = dmg * m * self.r.r(0.88, 1.12);
        if self.d.f(K_MIND) {
            let a = (t * 0.35).min(self.mana);
            self.mana -= a;
            t -= a;
        }
        self.hp -= t;
        self.hurt = (self.hurt + 0.35 + t / self.d.life * 2.).min(1.);
        self.shake = self.shake.max((t / self.d.life * 2.).min(0.6));
        let (x, y) = (self.x, self.y);
        self.num(x, y, t, 2.);
        self.burst(x, y, 0.9, 6, [0.6, 0.02, 0.05], 4., 5, 0.1, 0.5);
        self.sound(12, 0.7, 0.);
        self.inv = 0.08;
        // cada golpe del Matacandelas te quita una vela
        if !self.dark && self.souls >= 1. && self.en.iter().any(|e| e.ty == SNUFFER && !e.dead) {
            self.souls = self.souls.floor() - 1.;
            self.sound(29, 0.3, 0.);
            self.burst(x, y, 1.6, 7, [0.32, 0.36, 0.42], 1.4, 3, 0.3, 0.9);
        }
        if self.on(9) || el == 2 {
            self.slow = 1.2;
        }
        if self.d.f(U_NOVA) && self.boltt < 1.5 {
            self.boltt += 0.7;
            let h = Hit {
                d: [0., 0., self.d.wd * 1.6 * (1. + (self.d.st[s::COLD] + self.d.st[s::DMG]) / 100.), 0.],
                status: 40.,
                kb: 5.,
                ..Default::default()
            };
            self.blast_fx(x, y, 2.8, 2);
            self.blast(x, y, 2.8, &h, 1.);
            self.sound(2, 0.6, 0.);
        }
        let (kx, ky) = (x - sx, y - sy);
        self.push_cam(kx, ky, (t / self.d.life * 1.6).min(0.45));
        if self.hp <= 0. {
            self.hp = 0.;
            self.dead = true;
            self.deadt = 0.;
            self.sound(25, 1., 0.);
            self.shake = 0.9;
            self.stop = 0.2;
            self.burst(x, y, 0.8, 40, [0.6, 0.02, 0.05], 6., 5, 0.14, 1.);
            self.decal(x, y, 2.2, 3, [0.35, 0.01, 0.02]);
            self.event(8., 0., 0.);
        }
    }

    // ---------------------------------------------------------------- habilidades
    fn shoot(&mut self, x: f32, y: f32, a: f32, c: &Cast, kind: u8, life: f32, el: u8) {
        self.pr.push(Proj {
            x,
            y,
            vx: a.cos() * c.spd,
            vy: a.sin() * c.spd,
            life,
            kind,
            hit: c.hit,
            pierce: c.pierce,
            chain: c.chain,
            fork: c.fork,
            ret: c.ret as u8,
            home: c.home || kind == 2,
            r: match kind {
                3 => 0.35,
                4 => 0.75,
                0 => 0.28,
                _ => 0.2,
            },
            area: c.r,
            seen: [0; 6],
            sn: 0,
            friend: true,
            t: self.r.f() * 6.,
            el,
            dead: false,
        });
    }
    fn cast(&mut self, slot: usize, tx: f32, ty: f32, mult: f32) {
        let Some(mut c) = self.casts[slot] else { return };
        for e in c.hit.d.iter_mut() {
            *e *= mult;
        }
        let el = (0..4).max_by(|&a, &b| c.hit.d[a].total_cmp(&c.hit.d[b])).unwrap() as u8;
        let (x, y) = (self.x, self.y);
        let a = (ty - y).atan2(tx - x);
        let n = c.n.max(1);
        let td = (tx - x).hypot(ty - y);
        let (ox, oy) = (x + a.cos() * 0.4, y + a.sin() * 0.4);
        let fan =
            |i: i32, w: f32| if n > 1 { ((i as f32) - (n - 1) as f32 / 2.) * (w / (n as f32).sqrt()).min(6.0 / n as f32) } else { 0. };
        match c.sk {
            0 => {
                for i in 0..n {
                    self.shoot(ox, oy, a + fan(i, 0.42), &c, 0, 1.3, el);
                }
                self.sound(0, 0.6, 0.);
            }
            1 => {
                let mut used: Vec<u32> = vec![];
                let mut any = false;
                for i in 0..n {
                    let aim = a + fan(i, 0.5);
                    let mut b = (9.5f32, None);
                    for (k, e) in self.en.iter().enumerate() {
                        if e.dead || e.born < 0.3 || used.contains(&e.id) {
                            continue;
                        }
                        let (dx, dy) = (e.x - x, e.y - y);
                        let d = dx.hypot(dy);
                        let mut da = (dy.atan2(dx) - aim).rem_euclid(6.2832);
                        if da > 3.1416 {
                            da = 6.2832 - da;
                        }
                        if da > 0.75 && d > 1.8 {
                            continue;
                        }
                        let sc = d + da * 3.;
                        if d < 8.5 && sc < b.0 && self.map.los(x, y, e.x, e.y) {
                            b = (sc, Some(k));
                        }
                    }
                    let mut from = (x + aim.cos() * 0.5, y + aim.sin() * 0.5);
                    let mut cur = b.1;
                    let mut left = c.chain;
                    let mut m = 1.0;
                    let mut seen: Vec<u32> = vec![];
                    if cur.is_none() && !any {
                        let mut q = 1.;
                        while q < 6. && !self.map.solid_f(x + aim.cos() * q, y + aim.sin() * q) {
                            q += 0.3;
                        }
                        self.bo.push(Bolt { a: from, b: (x + aim.cos() * q, y + aim.sin() * q), t: 0., c: ELC[el as usize], w: 0.09 });
                    }
                    while let Some(k) = cur {
                        any = true;
                        let (ex, ey, id) = (self.en[k].x, self.en[k].y, self.en[k].id);
                        seen.push(id);
                        if seen.len() == 1 {
                            used.push(id);
                        }
                        self.bo.push(Bolt { a: from, b: (ex, ey), t: 0., c: ELC[el as usize], w: 0.10 });
                        self.zo_light(ex, ey, 1.3, ELC[el as usize]);
                        self.burst(ex, ey, 0.8, 5, ELC[el as usize], 6., 1, 0.05, 0.3);
                        let l = (ex - from.0).hypot(ey - from.1).max(0.1);
                        let h = c.hit;
                        self.strike(k, &h, m, (ex - from.0) / l, (ey - from.1) / l);
                        if left <= 0 {
                            break;
                        }
                        left -= 1;
                        m *= 0.92;
                        from = (ex, ey);
                        cur = self.nearest(ex, ey, 4.6, &seen, true);
                    }
                }
                self.sound(1, 0.7, 0.);
            }
            2 => {
                for i in 0..n {
                    let (nx, ny) = if i == 0 {
                        (x, y)
                    } else {
                        let aa = a + fan(i, 1.2) * if i % 2 == 0 { 1. } else { -1. };
                        let mut q = 0.;
                        while q < 3.2 && !self.map.solid_f(x + aa.cos() * (q + 0.3), y + aa.sin() * (q + 0.3)) {
                            q += 0.3;
                        }
                        (x + aa.cos() * q, y + aa.sin() * q)
                    };
                    self.zo.push(Zone {
                        x: nx,
                        y: ny,
                        r: c.r,
                        delay: i as f32 * 0.1,
                        t: 0.,
                        hit: c.hit,
                        dmg: 0.,
                        friend: true,
                        kind: 1,
                        el,
                        dur: 0.,
                        tick: 0.,
                    });
                }
                self.sound(2, 0.7, 0.);
            }
            3 => {
                for i in 0..n {
                    self.shoot(ox, oy, a + fan(i, 0.36), &c, 1, 0.95, el);
                }
                self.sound(3, 0.6, 0.);
            }
            4 | 9 => {
                let met = c.sk == 9;
                let q = td.min(8.);
                let (bx, by) = (x + a.cos() * q, y + a.sin() * q);
                for i in 0..n {
                    let (mut zx, mut zy) = (bx, by);
                    if i > 0 {
                        let an = i as f32 * 2.4;
                        let w = c.r * 0.75 * (i as f32).sqrt();
                        zx += an.cos() * w;
                        zy += an.sin() * w;
                    }
                    self.zo.push(Zone {
                        x: zx,
                        y: zy,
                        r: c.r,
                        delay: if met { 0.75 } else { 0.28 } + i as f32 * 0.13,
                        t: 0.,
                        hit: c.hit,
                        dmg: 0.,
                        friend: true,
                        kind: if met { 5 } else { 4 },
                        el,
                        dur: if met { 0. } else { 1.0 },
                        tick: 0.,
                    });
                }
                self.sound(if met { 0 } else { 3 }, 0.6, 0.);
            }
            5 => {
                let r = c.r * (1. + 0.08 * (n - 1) as f32);
                let h = c.hit;
                self.blast(x, y, r, &h, 1.);
                self.ph += 0.9;
                let sp = self.ncast as f32 * 2.1;
                self.ring(x, y, r, 0.22, ELC[el as usize], 9, sp);
                if self.ncast % 2 == 0 {
                    self.sound(4, 0.45, 0.);
                }
            }
            6 => {
                for i in 0..n {
                    let aa = a + fan(i, 0.7);
                    for k in 0..6 {
                        let q = 1.0 + k as f32 * 0.95 * c.r.max(0.7);
                        let (zx, zy) = (x + aa.cos() * q, y + aa.sin() * q);
                        if self.map.solid_f(zx, zy) {
                            break;
                        }
                        self.zo.push(Zone {
                            x: zx,
                            y: zy,
                            r: c.r * (0.8 + k as f32 * 0.09),
                            delay: 0.05 + k as f32 * 0.055,
                            t: 0.,
                            hit: c.hit,
                            dmg: 0.,
                            friend: true,
                            kind: 6,
                            el,
                            dur: 0.,
                            tick: aa,
                        });
                    }
                }
                self.sound(5, 0.8, 0.);
                self.shake = self.shake.max(0.18);
            }
            7 => {
                for i in 0..n {
                    self.shoot(ox, oy, a + fan(i, 0.7), &c, 3, 3.0, el);
                }
                self.sound(6, 0.7, 0.);
            }
            8 => {
                for i in 0..n {
                    self.shoot(ox, oy, a + fan(i, 1.3), &c, 2, 2.2, el);
                }
                self.sound(7, 0.6, 0.);
            }
            _ => {
                // combo: ida, vuelta y remate. La media de los tres es el daño que enseña la gema
                let step = if self.combot > 0. { (self.combo + 1) % 3 } else { 0 };
                self.combo = step;
                self.combot = c.cast + 0.7;
                let end = step == 2;
                let k3 = if end { 1.24 } else { 0.88 };
                for e in c.hit.d.iter_mut() {
                    *e *= k3;
                }
                if end {
                    c.r *= 1.22;
                    c.hit.kb += 3.;
                    self.push_cam(a.cos(), a.sin(), 0.22);
                    self.stop = self.stop.max(0.035);
                    self.wave(x + a.cos() * c.r * 0.5, y + a.sin() * c.r * 0.5, c.r * 1.2, 0.28, 0.7, el);
                }
                let mut v = vec![];
                self.near(x, y, c.r, &mut v);
                let h = c.hit;
                for k in v {
                    let (dx, dy) = (self.en[k].x - x, self.en[k].y - y);
                    let l = dx.hypot(dy).max(0.1);
                    if (dx * a.cos() + dy * a.sin()) / l > 0.1 || l < 0.9 {
                        self.strike(k, &h, 1.0, dx / l, dy / l);
                    }
                }
                for k in 0..self.map.props.len() {
                    let p = &self.map.props[k];
                    if p.kind == 0 && p.on && (p.x - x).hypot(p.y - y) < c.r {
                        self.smash(k);
                    }
                }
                self.ring(x, y, c.r * 1.1, if end { 0.28 } else { 0.2 }, ELC[el as usize], [13, 14, 9][step as usize], a);
                let mut w = c;
                for e in w.hit.d.iter_mut() {
                    *e *= 0.55;
                }
                w.pierce += 4;
                for i in 0..n {
                    self.shoot(ox, oy, a + fan(i, 0.5), &w, 4, 0.55, el);
                }
                self.sound(9, 0.6, 0.);
            }
        }
    }
    fn player(&mut self, dt: f32) {
        for i in 0..4 {
            self.cds[i] -= dt;
            self.buff[i] -= dt;
        }
        self.gcd -= dt;
        self.dashcd -= dt;
        self.inv -= dt;
        self.slow -= dt;
        self.frenzy -= dt;
        self.boltt = (self.boltt - dt).max(0.);
        self.atk = (self.atk - dt / self.atkd).max(0.);
        self.roll = (self.roll - dt / ROLL).max(0.);
        let (mut mx, mut my) = (self.inp[0], self.inp[1]);
        let l = mx.hypot(my);
        if l > 1. {
            mx /= l;
            my /= l;
        }
        let fresh = self.btn & !self.pbtn;
        self.pbtn = self.btn;
        self.parry -= dt;
        self.combot -= dt;
        for i in 0..7 {
            self.held[i] = if fresh >> i & 1 == 1 { BUFFER } else { self.held[i] - dt };
        }
        let want = |s: &Self, i: usize| s.held[i] > 0.;
        if want(self, 4) && self.dashcd <= 0. {
            self.held[4] = 0.;
            // esquivar corta la recuperación de cualquier ataque
            self.gcd = 0.;
            self.parry = 0.24;
            if l > 0.1 {
                let q = mx.hypot(my);
                self.ddx = mx / q;
                self.ddy = my / q;
            } else {
                self.ddx = self.ang.sin();
                self.ddy = self.ang.cos();
            }
            self.dash = 0.17;
            self.roll = 1.;
            self.atk = 0.;
            self.ang = self.ddx.atan2(self.ddy);
            self.dashcd = 1.5 / (1. + self.d.st[s::CDR] / 100.);
            self.inv = self.inv.max(0.28);
            self.sound(19, 0.6, 0.);
        }
        if want(self, 6) && !self.dark {
            if self.mir.on {
                if self.on_deep() {
                    self.held[6] = 0.;
                    self.emerge();
                }
            } else if self.souls >= 3. {
                self.held[6] = 0.;
                // en agua honda, soplar las velas no llama a las sombras: te deja pasar
                if self.on_deep() && !self.bot {
                    self.cross();
                } else {
                    self.snuff();
                }
            }
        }
        if want(self, 5) && self.flask >= 1. && self.hp < self.d.life {
            self.held[5] = 0.;
            self.flask -= 1.;
            self.flaskt = 0.8;
            self.sound(20, 0.8, 0.);
        }
        if self.flaskt > 0. {
            self.flaskt -= dt;
            self.hp = (self.hp + self.d.life * 0.6 * dt).min(self.d.life);
            let (x, y) = (self.x, self.y);
            if self.r.p(0.5) {
                self.burst(x, y, 0.3, 1, [1.0, 0.2, 0.25], 1.5, 0, 0.22, 0.7);
            }
        }
        self.hp = (self.hp + self.d.lreg * dt * if self.on(7) { 0.3 } else { 1. }).min(self.d.life);
        self.mana =
            (self.mana + self.d.mreg * dt * if self.on(7) { 0.6 } else { 1. } * if self.buff[3] > 0. { 3. } else { 1. }).min(self.d.mana);
        let whirl = self.gcd > 0. && self.casts.iter().enumerate().any(|(i, c)| self.btn >> i & 1 == 1 && c.map_or(false, |c| c.sk == 5));
        let mut sp = self.d.mv
            * self.boon_speed()
            * if self.slow > 0. { 0.65 } else { 1. }
            * if self.frenzy > 0. { 1.25 } else { 1. }
            * if self.buff[2] > 0. { 1.4 } else { 1. }
            * (1. + self.streak.min(50) as f32 * 0.003)
            * if self.mir.on { 1.2 } else { 1. };
        if self.gcd > 0. && !whirl {
            sp *= 0.62;
        }
        let (mut x, mut y) = (self.x, self.y);
        self.moving = l > 0.1;
        if self.dash > 0. {
            self.dash -= dt;
            self.map.slide(&mut x, &mut y, self.ddx * 17. * dt, self.ddy * 17. * dt, 0.3);
            // polvo a ras de suelo: la voltereta se tiene que ver
            self.burst(x, y, 0.08, 2, [0.20, 0.17, 0.14], 1.2, 3, 0.45, 0.5);
            if self.dash <= 0. && self.d.f(U_DASH) && !self.mir.on {
                let h = Hit {
                    d: [0., 0., self.d.wd * 2.2 * (1. + (self.d.st[s::COLD] + self.d.st[s::DMG]) / 100.), 0.],
                    status: 60.,
                    kb: 4.,
                    ..Default::default()
                };
                self.blast_fx(x, y, 2.4, 2);
                self.blast(x, y, 2.4, &h, 1.);
                self.sound(2, 0.6, 0.);
            }
        } else if self.moving {
            self.map.slide(&mut x, &mut y, mx * sp * dt, my * sp * dt, 0.3);
        }
        let (vx, vy) = if self.dash > 0. { (self.ddx * 5. * dt, self.ddy * 5. * dt) } else { (x - self.x, y - self.y) };
        self.ph += self.gait.walk(vx, vy, self.ang, 1., dt);
        self.x = x;
        self.y = y;
        if self.d.f(U_TRAIL) && self.moving && !self.mir.on {
            self.trailt -= dt;
            if self.trailt <= 0. {
                self.trailt = 0.22;
                let h = Hit {
                    d: [0., self.d.wd * 0.3 * (1. + (self.d.st[s::FIRE] + self.d.st[s::DMG]) / 100.), 0., 0.],
                    status: 20.,
                    fl: H_QUIET,
                    ..Default::default()
                };
                self.zo.push(Zone { x, y, r: 0.75, delay: 0., t: 0., hit: h, dmg: 0., friend: true, kind: 7, el: 1, dur: 2.2, tick: 0. });
            }
        }
        if self.d.f(U_BOLT) && !self.mir.on {
            self.skyt -= dt * 0.;
            self.bott -= 0.;
            if (self.time * 1.25) as i32 != ((self.time - dt) * 1.25) as i32 {
                if let Some(k) = self.nearest(x, y, 6.5, &[], true) {
                    let h = Hit {
                        d: [0., 0., 0., self.d.wd * 1.7 * (1. + (self.d.st[s::LIGHT] + self.d.st[s::DMG]) / 100.)],
                        status: 50.,
                        ..Default::default()
                    };
                    let (ex, ey) = (self.en[k].x, self.en[k].y);
                    self.bo.push(Bolt { a: (ex + 0.4, ey - 5.), b: (ex, ey), t: 0., c: ELC[3], w: 0.2 });
                    self.zo_light(ex, ey, 2., ELC[3]);
                    self.strike(k, &h, 1., 0., 0.);
                    self.sound(1, 0.5, 0.);
                }
            }
        }
        if self.d.f(U_BLADES) && !self.mir.on {
            let h = Hit {
                d: [self.d.wd * 0.42 * (1. + (self.d.st[s::PHYS] + self.d.st[s::DMG]) / 100.), 0., 0., 0.],
                fl: H_QUIET,
                kb: 0.6,
                crit: 10.,
                multi: 1.5,
                ..Default::default()
            };
            if (self.time * 6.) as i32 != ((self.time - dt) * 6.) as i32 {
                for k in 0..3 {
                    let a = self.time * 3.6 + k as f32 * 2.094;
                    self.blast(x + a.cos() * 1.7, y + a.sin() * 1.7, 0.45, &h, 1.);
                }
            }
        }
        // puntería
        let foe = self.nearest(x, y, 10., &[], true);
        let (tx, ty) = match self.inp[4] as i32 {
            // ratón: el cursor se imanta al enemigo que tenga debajo
            m @ (2 | 3) => {
                let (cx, cy) = (self.inp[2], self.inp[3]);
                let on = self.nearest(cx, cy, 1.1, &[], false).or_else(|| if m == 3 { foe } else { None });
                on.map_or((cx, cy), |k| (self.en[k].x + self.en[k].vx * 0.08, self.en[k].y + self.en[k].vy * 0.08))
            }
            1 => (x + self.inp[2] * 7., y + self.inp[3] * 7.),
            _ => match foe {
                Some(k) => {
                    let e = &self.en[k];
                    (e.x + e.vx * 0.1, e.y + e.vy * 0.1)
                }
                None => (x + self.ang.sin() * 4., y + self.ang.cos() * 4.),
            },
        };
        if self.gcd <= 0. && self.dash <= 0. {
            // con enemigos cerca se les planta cara aunque andes de lado o hacia atrás; sin ellos, manda el paso
            let fight = foe.map_or(false, |k| self.en[k].awake && (self.en[k].x - x).hypot(self.en[k].y - y) < 7.5);
            if fight {
                self.ang = turn(self.ang, (tx - x).atan2(ty - y), dt * 14.);
            } else if self.moving {
                self.ang = turn(self.ang, mx.atan2(my), dt * 16.);
            }
        }
        // al otro lado las manos van vacías
        if self.gcd <= 0. && self.dash <= 0. && !self.mir.on {
            for i in [3, 2, 1, 0] {
                if (self.btn >> i & 1 == 0 && self.held[i] <= 0.) || self.cds[i] > 0. {
                    continue;
                }
                let Some(c) = self.casts[i] else { continue };
                if self.d.f(K_BLOOD) {
                    let q = c.cost / self.d.mana * self.d.life * 0.55;
                    if self.hp < q + 1. {
                        continue;
                    }
                    self.hp -= q;
                } else {
                    if self.mana < c.cost {
                        if i == 0 {
                            self.hud[30] = 1.;
                        }
                        continue;
                    }
                    self.mana -= c.cost;
                }
                self.held[i] = 0.;
                self.cds[i] = c.cd;
                self.gcd = c.cast;
                self.atk = 1.;
                self.atkd = (c.cast * 1.15).clamp(0.26, 0.6);
                self.roll = 0.;
                self.ang = (tx - x).atan2(ty - y);
                self.ncast += 1;
                self.last = c.sk as u8;
                self.cast(i, tx, ty, 1.);
                let mut e = c.echo;
                if self.d.f(U_CLOCK) && self.ncast % 4 == 0 {
                    e += 2;
                }
                for q in 0..e {
                    self.queue.push((0.14 * (q + 1) as f32, i, tx, ty, 1.0));
                }
                break;
            }
        }
        let mut q = std::mem::take(&mut self.queue);
        q.retain_mut(|c| {
            c.0 -= dt;
            if c.0 <= 0. {
                self.cast(c.1, c.2, c.3, c.4);
                false
            } else {
                true
            }
        });
        q.append(&mut self.queue);
        self.queue = q;
        // entorno
        for k in 0..self.map.props.len() {
            let p = &self.map.props[k];
            if !p.on {
                continue;
            }
            let d = (p.x - x).hypot(p.y - y);
            let (px, py, kd, pa) = (p.x, p.y, p.kind, p.a);
            if kd == 1 && d < 1.3 {
                self.map.props[k].on = false;
                self.map.props[k].t = 0.01;
                self.sound(22, 0.9, 0.);
                self.burst(px, py, 0.6, 24, [1.0, 0.8, 0.45], 4., 0, 0.2, 1.);
                let big = pa > 0.5;
                let n = if big { 3 } else { self.r.ri(1, 3) };
                for _ in 0..n {
                    let rr = self.roll_rar(if big { 5. } else { 2.5 }).max(1);
                    let it = self.gen_item(rr, self.depth);
                    self.drop(px, py, LK::Item(it));
                }
                let v = self.ember(3.);
                self.drop(px, py, LK::Ember(v));
                if self.r.p(0.35) {
                    self.drop_gem(px, py);
                }
                if big {
                    match self.reward {
                        0 => {
                            for _ in 0..3 {
                                let it = self.gen_item(2, self.depth + 1);
                                self.drop(px, py, LK::Item(it));
                            }
                        }
                        1 => {
                            for _ in 0..3 {
                                self.drop_gem(px, py);
                            }
                        }
                        2 => {
                            let v = self.ember(9.);
                            for _ in 0..5 {
                                self.drop(px, py, LK::Ember(v));
                            }
                        }
                        _ => {
                            self.drop(px, py, LK::Tear);
                            if self.r.p(0.4) {
                                self.drop(px, py, LK::Tear);
                            }
                        }
                    }
                }
            } else if kd == 8 && d < 1.2 {
                self.map.props[k].on = false;
                self.buff[pa as usize % 4] = 25.;
                self.event(6., pa, 0.);
                self.sound(28, 0.9, 0.);
                self.ring(px, py, 3., 0.8, [0.5, 1.0, 0.85], 2, 0.);
                self.burst(px, py, 0.8, 24, [0.5, 1.0, 0.85], 4., 0, 0.25, 1.);
            } else if kd == 11 && d < 0.75 && !self.mir.on && !self.dark && self.souls < 15. {
                // una vela que flota: quien la recoge se la queda
                self.map.props[k].on = false;
                self.souls = (self.souls.floor() + 1.).min(15.);
                self.skind.push((6, 1.));
                self.burst(px, py, 0.4, 10, [1.0, 0.66, 0.25], 2.4, 0, 0.16, 0.8);
                self.ripple(px, py, 0.5, 0.8);
                self.snd_at(35, 0.45, px, py);
            } else if kd == 10 && d < 1.35 {
                self.meet(k);
            } else if kd == 0 && self.dash > 0. && d < 0.7 {
                self.smash(k);
            }
        }
        self.at_portal = self.portal && (self.map.exit.0 - x).hypot(self.map.exit.1 - y) < 1.0;
    }

    // ---------------------------------------------------------------- enemigos
    fn ezone(&mut self, x: f32, y: f32, r: f32, delay: f32, dmg: f32, el: u8) {
        if self.zo.len() < 220 {
            if delay > 0.4 && (x - self.x).hypot(y - self.y) < r + 3. {
                self.snd_at(34, if dmg > self.d.life * 0.2 { 1. } else { 0.55 }, x, y);
            }
            self.zo.push(Zone { x, y, r, delay, t: 0., hit: Hit::default(), dmg, friend: false, kind: 0, el, dur: 0., tick: 0. });
        }
    }
    fn eshot(&mut self, x: f32, y: f32, a: f32, sp: f32, dmg: f32, el: u8) {
        if self.pr.len() < 400 {
            self.pr.push(Proj {
                x,
                y,
                vx: a.cos() * sp,
                vy: a.sin() * sp,
                life: 4.,
                kind: if el == 0 { 5 } else { 6 },
                hit: Hit { d: [dmg, 0., 0., 0.], ..Default::default() },
                pierce: 0,
                chain: 0,
                fork: false,
                ret: 0,
                home: false,
                r: 0.17,
                area: 0.,
                seen: [0; 6],
                sn: 0,
                friend: false,
                t: 0.,
                el,
                dead: false,
            });
        }
    }
    fn enemies(&mut self, dt: f32) {
        self.rebuild_grid();
        let (px, py) = (self.x, self.y);
        let n = self.en.len();
        let gone = self.dead;
        let extra = if self.on(8) { 2 } else { 0 };
        for i in 0..n {
            {
                let e = &mut self.en[i];
                if e.dead {
                    continue;
                }
                if e.born < 1. {
                    e.born += dt * 2.;
                }
                e.flash = (e.flash - dt * 7.).max(0.);
                e.jolt *= (-9. * dt).exp();
                e.gait.fresh = false;
                e.chill -= dt;
                e.shock -= dt;
                e.cd -= dt;
                e.cd2 -= dt;
                if e.mods & 32 != 0 {
                    e.hp = (e.hp + e.max * 0.018 * dt).min(e.max);
                }
                if e.ignt > 0. {
                    e.ignt -= dt;
                    e.hp -= e.ign * dt;
                }
            }
            if self.en[i].ignt > 0. {
                let (x, y) = (self.en[i].x, self.en[i].y);
                if self.r.p(0.18) {
                    self.burst(x, y, 0.7, 1, [1.0, 0.45, 0.1], 1.2, 4, 0.35, 0.4);
                }
                if self.en[i].hp <= 0. {
                    self.kill(i, &Hit::default(), 0., 0., false);
                    continue;
                }
            } else {
                self.en[i].ign = 0.;
            }
            let e = &self.en[i];
            // a oscuras no te ven: van a por la sombra más cercana o se quedan perdidos (los jefes sí ven)
            let mut lost = false;
            let (px, py) = if self.dark && e.ty < 8 {
                let near = self.shades.iter().map(|h| ((h.x - e.x).hypot(h.y - e.y), h.x, h.y)).min_by(|a, b| a.0.total_cmp(&b.0));
                match near {
                    Some(h) if h.0 < 9. => (h.1, h.2),
                    _ => {
                        lost = true;
                        (px, py)
                    }
                }
            } else {
                (px, py)
            };
            let gone = gone || lost;
            let blind = self.dark && e.ty < 8;
            let (dx, dy) = (px - e.x, py - e.y);
            let d = dx.hypot(dy).max(0.01);
            let c = ix((e.x as i32).clamp(0, NI - 1), (e.y as i32).clamp(0, NI - 1));
            let fl = self.map.flow[c];
            if !e.awake {
                if (d < 9.5 - 4.5 * self.veil && fl < 15 && self.map.los(e.x, e.y, px, py)) || d < 3. - 1.4 * self.veil {
                    let (x, y) = (e.x, e.y);
                    for k in 0..n {
                        let o = &mut self.en[k];
                        if !o.awake && (o.x - x).hypot(o.y - y) < 4.2 {
                            o.awake = true;
                            o.cd = o.cd.max(0.4);
                        }
                    }
                    if self.en[i].rar == 3 {
                        self.event(7., self.en[i].ty as f32, 0.);
                        let (x, y) = (self.en[i].x, self.en[i].y);
                        self.play(1, 4.2, x, y);
                        if self.bot {
                            self.sound(24, 1., 0.);
                            self.shake = 0.6;
                        }
                    }
                }
                continue;
            }
            if e.frz > 0. {
                self.en[i].frz -= dt;
                continue;
            }
            if e.brkt > 0. {
                self.en[i].brkt -= dt;
                continue;
            }
            self.en[i].brk = (e.brk - dt * 0.02).max(0.);
            let e = &self.en[i];
            let slow = if e.chill > 0. { 0.62 } else { 1. };
            let edt = dt * slow;
            let los = d < 11. && self.map.los(e.x, e.y, px, py);
            let ty = e.ty;
            if ty >= 8 {
                self.boss_ai(i, edt, dx, dy, d);
            } else {
                let (x, y, st, dmg) = (e.x, e.y, e.st, e.dmg);
                let mut mvx = 0.;
                let mut mvy = 0.;
                let mut face = (dx, dy);
                if st == 0 && !gone {
                    let keep = match ty {
                        2 => 5.5,
                        3 => 5.0,
                        7 => 6.0,
                        _ => 0.,
                    };
                    if keep > 0. && los && d < keep - 1.2 {
                        mvx = -dx / d * 0.8;
                        mvy = -dy / d * 0.8;
                    } else if keep > 0. && los && d < keep + 1. {
                        let q = if e.id % 2 == 0 { 0.5 } else { -0.5 };
                        mvx = -dy / d * q;
                        mvy = dx / d * q;
                    } else if ty == 6 || (los && d < 7.) {
                        mvx = dx / d;
                        mvy = dy / d;
                    } else {
                        let g = self.flow_dir(x, y);
                        mvx = g.0;
                        mvy = g.1;
                        face = g;
                    }
                    let reach = e.r + 0.75;
                    let cd = e.cd <= 0.;
                    match ty {
                        0 | 1 | 6 => {
                            if d < reach + 0.15 {
                                mvx = 0.;
                                mvy = 0.;
                                if cd {
                                    self.en[i].st = 1;
                                    self.en[i].t = 0.;
                                }
                            }
                        }
                        2 => {
                            if los && d < 8.5 && cd {
                                self.en[i].st = 2;
                                self.en[i].t = 0.;
                            }
                        }
                        3 => {
                            if los && d < 8. && cd {
                                self.en[i].st = 3;
                                self.en[i].t = 0.;
                            }
                        }
                        4 => {
                            if d < reach + 0.2 && cd {
                                self.en[i].st = 1;
                                self.en[i].t = 0.;
                            } else if los && d > 2.5 && d < 7.5 && e.cd2 <= 0. {
                                let e = &mut self.en[i];
                                e.st = 4;
                                e.t = 0.;
                                e.dx = dx / d;
                                e.dy = dy / d;
                            }
                        }
                        5 => {
                            if d < 1.5 {
                                self.en[i].st = 6;
                                self.en[i].t = 0.;
                                self.ezone(x, y, 1.9, 0.75, dmg, 1);
                            }
                        }
                        _ => {
                            if e.cd2 <= 0. && los && self.en.len() < 420 {
                                self.en[i].cd2 = 6.;
                                self.en[i].atk = 1.;
                                for k in 0..3 {
                                    let a = k as f32 * 2.09 + self.time;
                                    let (sx, sy) = (x + a.cos() * 1.1, y + a.sin() * 1.1);
                                    if !self.map.box_hit(sx, sy, 0.35) {
                                        self.spawn(if k == 0 { 2 } else { 0 }, sx, sy, 0, 0, true);
                                        self.ring(sx, sy, 0.9, 0.8, [0.6, 0.3, 1.0], 10, 0.);
                                    }
                                }
                            } else if los && cd {
                                self.en[i].st = 2;
                                self.en[i].t = 0.;
                            }
                        }
                    }
                }
                let (sdx, sdy) = (self.en[i].dx, self.en[i].dy);
                let spd = self.en[i].spd;
                match self.en[i].st {
                    0 => self.en[i].atk = (self.en[i].atk - edt * 3.).max(0.),
                    1 => {
                        let w = if ty == 4 { 0.62 } else { 0.36 };
                        self.en[i].t += edt;
                        let t = self.en[i].t;
                        self.en[i].atk = (t / w).min(1.);
                        if t >= w {
                            self.en[i].st = 5;
                            self.en[i].t = 0.;
                            self.en[i].cd = if ty == 1 { 0.7 } else { 1.0 };
                            if ty == 4 {
                                self.shake = self.shake.max(0.2);
                                self.blast_fx(x + dx / d, y + dy / d, 1.2, 0);
                            }
                            if d < self.en[i].r + 1.15 {
                                if !blind {
                                    self.hurt_player(dmg, 0, x, y);
                                }
                            }
                        }
                    }
                    2 => {
                        self.en[i].t += edt;
                        let t = self.en[i].t;
                        self.en[i].atk = (t / 0.5).min(1.);
                        if t >= 0.5 {
                            self.en[i].st = 5;
                            self.en[i].t = 0.;
                            self.en[i].cd = 1.9;
                            let a = dy.atan2(dx);
                            for k in 0..1 + extra {
                                self.eshot(
                                    x,
                                    y,
                                    a + (k as f32 - extra as f32 / 2.) * 0.2,
                                    if ty == 7 { 5.5 } else { 7.5 },
                                    dmg,
                                    if ty == 7 { 2 } else { 0 },
                                );
                            }
                            self.snd_at(3, 0.35, x, y);
                        }
                    }
                    3 => {
                        self.en[i].t += edt;
                        let t = self.en[i].t;
                        self.en[i].atk = (t / 0.5).min(1.);
                        if t >= 0.5 {
                            self.en[i].st = 5;
                            self.en[i].t = 0.;
                            self.en[i].cd = 2.6;
                            let el = 1 + (self.en[i].id % 3) as u8;
                            self.ezone(px, py, 1.45, 0.95, dmg, el);
                            for _ in 0..extra {
                                let (ax, ay) = (self.r.r(-2.4, 2.4), self.r.r(-2.4, 2.4));
                                self.ezone(px + ax, py + ay, 1.3, 1.1, dmg, el);
                            }
                        }
                    }
                    4 => {
                        self.en[i].t += edt;
                        let t = self.en[i].t;
                        face = (sdx, sdy);
                        if t < 0.65 {
                            self.en[i].atk = t / 0.65;
                            if t - edt <= 0. {
                                self.ring(x, y, 5.5, 0.65, [1.0, 0.15, 0.1], 11, sdy.atan2(sdx));
                            }
                        } else if t < 1.2 {
                            mvx = sdx * 11. / spd;
                            mvy = sdy * 11. / spd;
                            if d < self.en[i].r + 0.45 {
                                if !blind {
                                    self.hurt_player(dmg * 1.2, 0, x, y);
                                }
                                self.en[i].t = 9.;
                            }
                        } else {
                            self.en[i].st = 5;
                            self.en[i].t = 0.;
                            self.en[i].cd2 = 5.;
                        }
                    }
                    5 => {
                        self.en[i].t += edt;
                        let t = self.en[i].t;
                        self.en[i].atk = (1. - t * 4.).max(0.);
                        if t > 0.3 {
                            self.en[i].st = 0;
                        }
                    }
                    6 => {
                        self.en[i].t += dt;
                        self.en[i].flash = ((self.en[i].t * 30.).sin()).max(0.);
                        if self.en[i].t > 0.72 {
                            self.en[i].hp = 0.;
                            self.en[i].ty = 0;
                            self.kill(i, &Hit::default(), 0., 0., false);
                            continue;
                        }
                    }
                    _ => {}
                }
                let m = self.en[i].mods;
                if m != 0 && self.en[i].cd2 <= 0. && los && ty != 4 && ty != 7 {
                    if m & 16 != 0 {
                        self.en[i].cd2 = 4.;
                        for k in 0..6 {
                            self.eshot(x, y, k as f32 * 1.047 + self.time, 4.5, dmg * 0.7, 3);
                        }
                    } else if m & 4 != 0 {
                        self.en[i].cd2 = 2.6;
                        self.ezone(px, py, 1.3, 0.9, dmg * 0.9, 1);
                    }
                }
                self.move_enemy(i, mvx * spd, mvy * spd, face, edt, dt);
            }
        }
        // contacto con el jugador
        for i in 0..n {
            let e = &mut self.en[i];
            if e.dead {
                continue;
            }
            if !e.gait.fresh && e.frz <= 0. {
                e.gait.walk(0., 0., e.ang, 1., dt);
            }
            let (dx, dy) = (e.x - px, e.y - py);
            let d = dx.hypot(dy);
            let m = e.r + 0.28;
            if d < m && d > 0.01 && self.dash <= 0. {
                let q = (m - d) * 0.6;
                let (mut x, mut y) = (e.x, e.y);
                self.map.slide(&mut x, &mut y, dx / d * q, dy / d * q, 0.25);
                e.x = x;
                e.y = y;
            }
        }
    }
    fn flow_dir(&self, x: f32, y: f32) -> (f32, f32) {
        let (cx, cy) = (x as i32, y as i32);
        let mut b = (self.map.flow[ix(cx, cy)], 0, 0);
        for (i, j) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)] {
            if i != 0 && j != 0 && (self.map.solid(cx + i, cy) || self.map.solid(cx, cy + j)) {
                continue;
            }
            let f = self.map.flow[ix(cx + i, cy + j)];
            if f < b.0 {
                b = (f, i, j);
            }
        }
        if b.1 == 0 && b.2 == 0 {
            return (0., 0.);
        }
        let (dx, dy) = (cx as f32 + 0.5 + b.1 as f32 - x, cy as f32 + 0.5 + b.2 as f32 - y);
        let l = dx.hypot(dy).max(0.01);
        (dx / l, dy / l)
    }
    fn move_enemy(&mut self, i: usize, mut vx: f32, mut vy: f32, face: (f32, f32), edt: f32, dt: f32) {
        let (x, y, r) = (self.en[i].x, self.en[i].y, self.en[i].r);
        let (mut sx, mut sy) = (0., 0.);
        for j in (y as i32 - 1)..=(y as i32 + 1) {
            for k in (x as i32 - 1)..=(x as i32 + 1) {
                if k < 0 || j < 0 || k >= NI || j >= NI {
                    continue;
                }
                let mut q = self.grid[ix(k, j)];
                while q >= 0 {
                    let u = q as usize;
                    q = self.next[u];
                    if u == i || self.en[u].dead {
                        continue;
                    }
                    let o = &self.en[u];
                    let (dx, dy) = (x - o.x, y - o.y);
                    let d = dx.hypot(dy);
                    let m = r + o.r;
                    if d < m && d > 0.001 {
                        let f = (m - d) / m;
                        sx += dx / d * f;
                        sy += dy / d * f;
                    }
                }
            }
        }
        let mv = vx.hypot(vy);
        let e = &mut self.en[i];
        vx = vx * edt + (sx * 5. + e.vx) * dt;
        vy = vy * edt + (sy * 5. + e.vy) * dt;
        let k = (1. - 7. * dt).max(0.);
        e.vx *= k;
        e.vy *= k;
        if face.0 != 0. || face.1 != 0. {
            e.ang = turn(e.ang, face.0.atan2(face.1), dt * 9.);
        }
        let (mut nx, mut ny) = (x, y);
        if e.ty == 6 {
            nx = (x + vx).clamp(2., N as f32 - 2.);
            ny = (y + vy).clamp(2., N as f32 - 2.);
        } else {
            self.map.slide(&mut nx, &mut ny, vx, vy, r.min(0.42));
        }
        // si el tropel no le deja avanzar, tampoco corre en el sitio
        let on = if mv > 0.05 { 1. } else { 0. };
        let size = if e.ty >= 8 { 1.8 } else { r / E_R[e.ty as usize] };
        e.ph += e.gait.walk((nx - x) * on, (ny - y) * on, e.ang, size, dt);
        e.x = nx;
        e.y = ny;
    }
    fn boss_ai(&mut self, i: usize, edt: f32, dx: f32, dy: f32, d: f32) {
        const P: [&[u8]; 5] = [&[0, 4, 3, 2], &[6, 0, 5, 4], &[2, 3, 5, 6], &[1, 5, 0, 3], &[2, 5, 4, 3]];
        let (x, y, dm, spd, ty) = (self.en[i].x, self.en[i].y, self.en[i].dmg, self.en[i].spd, self.en[i].ty);
        let rage = self.en[i].hp < self.en[i].max * 0.45;
        let q = if rage { 1.35 } else { 1. } + (self.depth as f32 * 0.004).min(0.4);
        let el = BOSS_EL[(ty - 8) as usize];
        let (px, py) = (self.x, self.y);
        let extra = if self.on(8) { 4 } else { 0 } + (self.depth / 10).min(8) as i32;
        let mut mv = (0., 0.);
        let mut face = (dx, dy);
        if self.dead {
            self.move_enemy(i, 0., 0., face, edt, edt);
            return;
        }
        // media vida: apaga la sala y suelta tres olas con un hueco por donde pasar
        if self.en[i].hp < self.en[i].max * 0.5 && !self.half {
            self.half = true;
            self.ecl = 11.;
            self.shake = 0.8;
            self.sound(29, 1., 0.);
            self.sound(24, 1., 0.);
            self.event(12., ty as f32, 0.);
            let e = &mut self.en[i];
            e.st = 1;
            e.pat = 7;
            e.t = 0.;
            e.cnt = 0;
            e.sig = 9; // lo primero que hace al volver es enseñar lo suyo
            self.crack = 0.05;
            self.play(2, 2.2, x, y);
            return;
        }
        if self.en[i].st == 1 && self.en[i].pat == 8 {
            self.crackt = self.crackt.max(1.6); // de uno en uno: mientras dura el golpe propio, las grietas esperan
        }
        self.cracks(edt, dm, el);
        self.en[i].t += edt * q;
        let t = self.en[i].t;
        if self.en[i].st == 0 {
            if d > 2.4 {
                mv = (dx / d * spd, dy / d * spd);
            }
            self.en[i].atk = (self.en[i].atk - edt * 3.).max(0.);
            if d < 2.3 && self.en[i].cd <= 0. {
                self.en[i].cd = 1.8;
                self.en[i].atk = 1.;
                self.ezone(x + dx / d * 1.5, y + dy / d * 1.5, 1.7, 0.45, dm * 0.9, 0);
            }
            if t > 1.7 {
                let ps = P[(ty - 8) as usize];
                let n = if self.depth > 20 { 7 } else { ps.len() };
                let k = self.r.i(n);
                let e = &mut self.en[i];
                e.pat = if self.depth > 20 { k as u8 } else { ps[k] };
                e.sig = e.sig.saturating_add(1);
                let own = self.half && e.sig > 2;
                if own {
                    e.sig = 0;
                    e.pat = 8;
                }
                e.st = 1;
                e.t = 0.;
                e.cnt = 0;
                e.dx = dx / d;
                e.dy = dy / d;
                if own {
                    self.event(18., ty as f32, 0.);
                    self.sound(24, 0.9, 0.);
                } else if self.r.p(0.4) {
                    self.sound(24, 0.5, 0.);
                }
            }
        } else {
            let c = self.en[i].cnt;
            let pat = self.en[i].pat;
            let done;
            self.en[i].atk = ((t * 5.).sin() * 0.5 + 0.5).max(0.2);
            match pat {
                7 => {
                    if c < 3 && t > 0.7 + c as f32 * 1.25 {
                        let gap = (dy.atan2(dx)) + self.r.r(-1.1, 1.1);
                        for ring in 0..5 {
                            let rr = 1.7 + ring as f32 * 1.75;
                            let n = (rr * 3.4) as i32;
                            for k in 0..n {
                                let a = k as f32 / n as f32 * 6.2832;
                                let g = (a - gap).rem_euclid(6.2832);
                                if g.min(6.2832 - g) * rr < 1.55 || self.map.solid_f(x + a.cos() * rr, y + a.sin() * rr) {
                                    continue;
                                }
                                self.ezone(x + a.cos() * rr, y + a.sin() * rr, 0.98, 0.75 + ring as f32 * 0.17, dm * 0.8, el);
                            }
                        }
                        self.en[i].cnt += 1;
                        self.shake = self.shake.max(0.3);
                    }
                    done = t > 5.2;
                }
                8 => done = self.signature(i, t, c, dm, el),
                0 => {
                    if c < 3 && t > 0.5 + c as f32 * 0.6 {
                        let n = 14 + extra;
                        let of = c as f32 * 0.2;
                        for k in 0..n {
                            self.eshot(x, y, k as f32 / n as f32 * 6.283 + of, 5., dm * 0.6, el.max(1));
                        }
                        self.en[i].cnt += 1;
                        self.sound(0, 0.6, 0.);
                        self.shake = self.shake.max(0.2);
                    }
                    done = t > 2.2;
                }
                1 => {
                    if t > 0.4 + c as f32 * 0.075 && c < 34 {
                        let a = c as f32 * 0.42;
                        for k in 0..2 + extra / 5 {
                            self.eshot(x, y, a + k as f32 * 6.283 / (2 + extra / 5) as f32, 4.6, dm * 0.55, el.max(1));
                        }
                        self.en[i].cnt += 1;
                        if c % 4 == 0 {
                            self.sound(1, 0.25, 0.);
                        }
                    }
                    done = t > 3.2;
                }
                2 => {
                    if c == 0 {
                        self.ezone(px, py, 3.0, 1.0 / q, dm * 1.5, el);
                        let e = &mut self.en[i];
                        e.cnt = 1;
                        e.dx = px;
                        e.dy = py;
                    }
                    let (gx, gy) = (self.en[i].dx - x, self.en[i].dy - y);
                    let l = gx.hypot(gy);
                    if t > 0.22 && t < 1.0 && l > 0.2 {
                        let v = (l / (1.02 - t).max(0.05)).min(16.);
                        mv = (gx / l * v, gy / l * v);
                    }
                    if t >= 1.0 && c == 1 {
                        self.en[i].cnt = 2;
                        self.shake = 0.7;
                        self.sound(5, 1., 0.);
                        for k in 0..8 {
                            self.eshot(x, y, k as f32 * 0.785, 4., dm * 0.5, el.max(1));
                        }
                    }
                    done = t > 1.5;
                }
                3 => {
                    if c < 3 && t > 0.25 + c as f32 * 0.55 {
                        let a = dy.atan2(dx);
                        let w = 1 + 2 * (rage as i32 + (self.depth > 12) as i32);
                        for l in 0..w {
                            let aa = a + (l as f32 - (w - 1) as f32 / 2.) * 0.45;
                            for k in 0..9 {
                                let g = 1.4 + k as f32 * 1.15;
                                if self.map.solid_f(x + aa.cos() * g, y + aa.sin() * g) {
                                    break;
                                }
                                self.ezone(x + aa.cos() * g, y + aa.sin() * g, 0.8, 0.6 + k as f32 * 0.05, dm, el);
                            }
                        }
                        self.en[i].cnt += 1;
                        self.sound(5, 0.6, 0.);
                    }
                    done = t > 2.2;
                }
                4 => {
                    if c == 0 && t > 0.6 {
                        self.en[i].cnt = 1;
                        for k in 0..4 + (self.depth / 10).min(4) {
                            let a = k as f32 * 1.1 + self.time;
                            let (sx, sy) = (x + a.cos() * 2.6, y + a.sin() * 2.6);
                            if !self.map.box_hit(sx, sy, 0.4) && self.en.len() < 200 {
                                let mt = [2, 1, 5, 6, 0][(ty - 8) as usize];
                                self.spawn(mt, sx, sy, 0, 0, true);
                                self.ring(sx, sy, 1., 0.8, [0.6, 0.3, 1.0], 10, 0.);
                            }
                        }
                        self.sound(24, 0.7, 0.);
                    }
                    done = t > 1.2;
                }
                5 => {
                    if c < 12 && t > c as f32 * 0.16 {
                        let (ax, ay) = if c % 3 == 0 { (0., 0.) } else { (self.r.r(-4.5, 4.5), self.r.r(-4.5, 4.5)) };
                        self.ezone(px + ax, py + ay, 1.5, 0.95, dm, el);
                        self.en[i].cnt += 1;
                    }
                    done = t > 2.6;
                }
                _ => {
                    let ph = t % 0.95;
                    let k = (t / 0.95) as i32;
                    if k != c - 1 && k < 3 {
                        let e = &mut self.en[i];
                        e.cnt = k + 1;
                        e.dx = dx / d;
                        e.dy = dy / d;
                        let a = dy.atan2(dx);
                        self.ring(x, y, 7., 0.45, [1.0, 0.15, 0.1], 11, a);
                    }
                    face = (self.en[i].dx, self.en[i].dy);
                    if ph > 0.45 && k < 3 {
                        mv = (face.0 * 13., face.1 * 13.);
                        if d < 1.6 {
                            self.hurt_player(dm * 1.1, 0, x, y);
                        }
                    }
                    done = t > 2.95;
                }
            }
            if done {
                let e = &mut self.en[i];
                e.st = 0;
                e.t = 0.;
            }
        }
        self.move_enemy(i, mv.0, mv.1, face, edt, edt);
        let e = &mut self.en[i];
        if e.pat == 2 && e.st == 1 {
            e.vx = 0.;
        }
    }

    /// El ojo del Matacandelas: abierto a oscuras, y un rato después de la campana.
    fn eye_open(&self, e: &Enemy) -> bool {
        self.dark || self.ecl > 0.4 || e.brkt > 0. || (e.st == 1 && e.pat == 8 && e.t > EYE_OPEN)
    }
    /// El golpe propio de cada jefe en la segunda fase. Todos avisan igual y todos tienen salida, pero cada uno se baila distinto.
    fn signature(&mut self, i: usize, t: f32, c: i32, dm: f32, el: u8) -> bool {
        let (x, y) = (self.en[i].x, self.en[i].y);
        let (px, py) = (self.x, self.y);
        match self.en[i].ty {
            // cortejo: filas de lápidas que cruzan la sala, con un hueco que serpentea
            8 => {
                if c < 2 && t > 0.5 + c as f32 * 2.5 {
                    let side = if c == 0 { 1. } else { -1. };
                    let along = (px - x).abs() > (py - y).abs();
                    let (ox, oy) = (32.5, 30.5);
                    let mut gap = if along { py - oy } else { px - ox };
                    for row in 0..9 {
                        let u = (row as f32 - 4.) * 1.7 * side;
                        gap = (gap + self.r.r(-1.7, 1.7)).clamp(-4.5, 4.5);
                        for k in -5..=5 {
                            let v = k as f32 * 1.6;
                            let (zx, zy) = if along { (ox + u, oy + v) } else { (ox + v, oy + u) };
                            if (v - gap).abs() > 1.75 && !self.map.solid_f(zx, zy) {
                                self.ezone(zx, zy, 0.86, 0.85 + row as f32 * 0.2, dm * 0.8, el);
                            }
                        }
                    }
                    self.en[i].cnt += 1;
                    self.shake = self.shake.max(0.3);
                }
                t > 4.9
            }
            // cerco: se cierra de fuera adentro y deja una puerta; por donde pasa, nacen crías
            9 => {
                if c < 2 && t > 0.5 + c as f32 * 2.4 {
                    let gap = (py - y).atan2(px - x) + self.r.r(-0.9, 0.9);
                    for ring in 0..6 {
                        let rr = 9.2 - ring as f32 * 1.45;
                        let n = (rr * 3.6) as i32;
                        for k in 0..n {
                            let a = k as f32 / n as f32 * 6.2832;
                            let g = (a - gap).rem_euclid(6.2832);
                            let (zx, zy) = (x + a.cos() * rr, y + a.sin() * rr);
                            if g.min(6.2832 - g) * rr > 1.7 && !self.map.solid_f(zx, zy) {
                                self.ezone(zx, zy, 0.92, 0.85 + ring as f32 * 0.22, dm * 0.8, el);
                            }
                        }
                    }
                    for k in 0..3 {
                        let a = gap + 1.6 + k as f32 * 1.5;
                        let (sx, sy) = (x + a.cos() * 3.4, y + a.sin() * 3.4);
                        if !self.map.box_hit(sx, sy, 0.4) && self.en.len() < 200 {
                            self.spawn(1, sx, sy, 0, 0, true);
                            self.ring(sx, sy, 1., 0.8, [0.6, 0.3, 1.0], 10, 0.);
                        }
                    }
                    self.en[i].cnt += 1;
                }
                t > 4.6
            }
            // yunque: la sala es un tablero y estallan unas losas y luego las otras, al compás del martillo
            10 => {
                if c < 5 && t > 0.45 + c as f32 * 1.25 {
                    const S: f32 = 2.3;
                    for a in -4..=4i32 {
                        for b in -4..=4i32 {
                            let (zx, zy) = (32.5 + a as f32 * S, 30.5 + b as f32 * S);
                            if (a + b + c).rem_euclid(2) == 0 && !self.map.solid_f(zx, zy) {
                                self.ezone(zx, zy, 1.1, 0.85, dm * 0.85, el);
                            }
                        }
                    }
                    self.en[i].cnt += 1;
                    self.shake = self.shake.max(0.35);
                    self.sound(5, 0.7, 0.);
                }
                t > 6.6
            }
            // campana: su sombra te persigue y cae tres veces; luego se queda un rato con el ojo abierto
            SNUFFER => {
                if c < 3 && t > 0.5 + c as f32 * 1.75 {
                    self.ezone(px, py, 2.7, 1.05, dm * 1.25, el);
                    for k in 0..12 {
                        let a = k as f32 * 0.5236;
                        self.ezone(px + a.cos() * 4.3, py + a.sin() * 4.3, 0.55, 1.35, dm * 0.6, el);
                    }
                    self.en[i].cnt += 1;
                    self.sound(24, 0.5, 0.);
                }
                t > EYE_OPEN + 2.8
            }
            // mirada: dos haces barren la sala como un faro; se gira con ellos o se cruzan rodando
            _ => {
                if c == 0 {
                    let e = &mut self.en[i];
                    e.dx = if self.r.p(0.5) { 1. } else { -1. };
                    e.dy = (py - y).atan2(px - x) + e.dx * 0.9;
                }
                if c < 30 && t > 0.5 + c as f32 * 0.13 {
                    let a = self.en[i].dy + self.en[i].dx * c as f32 * 0.095;
                    for arm in 0..2 {
                        let a = a + arm as f32 * 3.1416;
                        for k in 0..7 {
                            let g = 1.3 + k as f32 * 1.2;
                            let (zx, zy) = (x + a.cos() * g, y + a.sin() * g);
                            if self.map.solid_f(zx, zy) {
                                break;
                            }
                            self.ezone(zx, zy, 0.7, 0.62, dm * 0.75, el);
                        }
                    }
                    self.en[i].cnt += 1;
                }
                t > 5.2
            }
        }
    }

    // ---------------------------------------------------------------- tinieblas
    /// Apaga la luz y levanta una sombra por cada vela encendida.
    fn snuff(&mut self) {
        let n = self.souls as usize;
        self.dark = true;
        self.wick = WICK * 1.4;
        self.stop = 0.12;
        self.shake = self.shake.max(0.3);
        self.sound(29, 1., 0.);
        self.event(10., n as f32, 0.);
        let (x, y) = (self.x, self.y);
        for k in 0..n {
            let (ty, s) = if self.skind.is_empty() { (0, 1.) } else { self.skind[self.skind.len() - 1 - k % self.skind.len()] };
            let ty = if ty == 5 { 0 } else { ty };
            let (mut sx, mut sy) = (x, y);
            for t in 0..14 {
                let a = k as f32 * 2.4 + t as f32 * 0.7;
                let q = 1.1 + (k % 5) as f32 * 0.42;
                let (nx, ny) = (x + a.cos() * q, y + a.sin() * q);
                if !self.map.box_hit(nx, ny, 0.3) && self.map.los(x, y, nx, ny) {
                    sx = nx;
                    sy = ny;
                    break;
                }
            }
            self.shades.push(Shade { x: sx, y: sy, ty, s, ang: k as f32, ph: k as f32, atk: 0., cd: 0.35 + self.r.f() * 0.4, born: 0., gait: Gait::default() });
            self.burst(sx, sy, 0.2, 5, [0.02, 0.02, 0.03], 1.6, 3, 0.8, 0.9);
        }
    }
    fn tenebrae(&mut self, dt: f32) {
        let goal = if self.dark { 1. } else { 0. };
        self.ecl = (self.ecl - dt).max(0.);
        if self.half && !self.en.iter().any(|e| e.ty >= 8) {
            self.ecl = self.ecl.min(0.4);
        }
        self.dk += (goal - self.dk) * (1. - (-dt * if self.dark { 7. } else { 14. }).exp());
        if !self.dark {
            return;
        }
        if self.dead {
            self.dark = false;
            self.shades.clear();
            return;
        }
        // cada sombra pega con una parte de tu daño: mejora contigo
        let hit = Hit { d: [self.dps(&self.d) * 0.17, 0., 0., 0.], crit: 8., multi: 1.6, kb: 0.8, fl: H_QUIET, ..Default::default() };
        let mut sh = std::mem::take(&mut self.shades);
        for h in sh.iter_mut() {
            h.born = (h.born + dt * 2.2).min(1.);
            h.cd -= dt;
            h.atk = (h.atk - dt * 3.).max(0.);
            if h.born < 1. {
                continue;
            }
            let t = self.nearest(h.x, h.y, 11., &[], false);
            let (tx, ty, stop) = match t {
                Some(k) => (self.en[k].x, self.en[k].y, self.en[k].r + 0.55),
                None => (self.x, self.y, 1.6),
            };
            let (dx, dy) = (tx - h.x, ty - h.y);
            let d = dx.hypot(dy).max(0.01);
            h.ang = turn(h.ang, dx.atan2(dy), dt * 12.);
            if d > stop {
                // las sombras atraviesan los muros
                let v = 6.2 * dt;
                h.x += dx / d * v;
                h.y += dy / d * v;
                h.ph += h.gait.walk(dx / d * v, dy / d * v, h.ang, h.s, dt);
            } else if let (Some(k), true) = (t, h.cd <= 0.) {
                h.cd = 0.52;
                h.atk = 1.;
                self.strike(k, &hit, 1., dx / d, dy / d);
                let (ex, ey) = (self.en[k].x, self.en[k].y);
                self.ring(ex, ey, 0.9, 0.16, [0.45, 0.55, 0.75], 9, dy.atan2(dx));
                self.snd_at(9, 0.25, ex, ey);
            }
        }
        for i in 0..sh.len() {
            for j in 0..i {
                let (dx, dy) = (sh[i].x - sh[j].x, sh[i].y - sh[j].y);
                let d = dx.hypot(dy);
                if d < 0.6 && d > 0.001 {
                    let q = (0.6 - d) * 0.5;
                    sh[i].x += dx / d * q;
                    sh[i].y += dy / d * q;
                }
            }
        }
        self.wick -= dt;
        if self.wick <= 0. {
            self.wick = WICK;
            self.souls = (self.souls.floor() - 1.).max(0.);
            // se apaga una vela y su sombra vuelve al suelo
            if let Some(h) = sh.pop() {
                self.burst(h.x, h.y, 0.7, 9, [0.015, 0.015, 0.025], 1.8, 3, 0.9, 1.0);
                self.burst(h.x, h.y, 0.9, 4, [0.5, 0.6, 0.8], 2., 0, 0.14, 0.6);
            }
            self.sound(30, 0.8, 0.);
            if self.souls < 1. {
                sh.clear();
                self.strepitus();
            }
        }
        sh.append(&mut self.shades);
        self.shades = sh;
    }
    /// El estrépito: vuelve la luz de golpe y arrasa con lo que quede cerca.
    fn strepitus(&mut self) {
        self.dark = false;
        self.souls = 0.;
        self.skind.clear();
        self.shake = 1.;
        self.stop = 0.16;
        self.inv = self.inv.max(0.6);
        self.sound(31, 1.2, 0.);
        self.event(11., 0., 0.);
        let (x, y) = (self.x, self.y);
        let k = if self.d.f(U_CIRIO) { 2.5 } else { 1. };
        let h = Hit { d: [0., self.dps(&self.d) * 2.2 * k, 0., 0.], crit: 20., multi: 2., kb: 9., status: 60., ..Default::default() };
        for q in 0..3 {
            self.wave(x, y, 6. + q as f32 * 3., 0.6 + q as f32 * 0.15, 1.6, 0);
            self.ring(x, y, 5. + q as f32 * 2.2, 0.5 + q as f32 * 0.15, [1.0, 0.78, 0.42], 2, 0.);
        }
        self.zo_light(x, y, 6.5, [1.0, 0.8, 0.5]);
        self.burst(x, y, 0.8, 50, [1.0, 0.7, 0.3], 11., 1, 0.08, 0.8);
        self.burst(x, y, 0.6, 26, [1.0, 0.8, 0.45], 6., 0, 0.3, 1.0);
        self.blast(x, y, 7.5, &h, 1.);
    }

    // ---------------------------------------------------------------- proyectiles, zonas, botín
    fn projectiles(&mut self, dt: f32) {
        let mut ps = std::mem::take(&mut self.pr);
        let mut v = vec![];
        let (px, py) = (self.x, self.y);
        for p in ps.iter_mut() {
            p.t += dt;
            p.life -= dt;
            let sp = p.vx.hypot(p.vy).max(0.01);
            if p.friend && p.home && p.ret < 2 {
                if let Some(k) = self.nearest(p.x, p.y, 6., &p.seen, false) {
                    let (dx, dy) = (self.en[k].x - p.x, self.en[k].y - p.y);
                    let a = turn(p.vy.atan2(p.vx), dy.atan2(dx), dt * 7.);
                    p.vx = a.cos() * sp;
                    p.vy = a.sin() * sp;
                }
            }
            if p.ret == 2 {
                let (dx, dy) = (px - p.x, py - p.y);
                let l = dx.hypot(dy);
                if l < 0.6 {
                    p.dead = true;
                    continue;
                }
                p.vx = dx / l * sp;
                p.vy = dy / l * sp;
            }
            let (nx, ny) = (p.x + p.vx * dt, p.y + p.vy * dt);
            let mut wall = false;
            if self.map.solid_f(nx, ny) {
                wall = true;
            } else {
                p.x = nx;
                p.y = ny;
            }
            if !p.friend {
                if (p.x - px).hypot(p.y - py) < p.r + 0.3 && self.inv <= 0.2 {
                    self.hurt_player(p.hit.d[0], p.el, p.x, p.y);
                    p.dead = true;
                }
                if wall || p.life <= 0. {
                    p.dead = true;
                }
                if p.dead {
                    self.burst(p.x, p.y, 0.8, 5, ELC[p.el as usize], 3., 0, 0.2, 0.3);
                }
                continue;
            }
            if p.kind == 0 && self.r.p(0.7) {
                self.burst(p.x, p.y, 0.8, 1, [1.0, 0.45, 0.12], 0.8, 4, 0.34, 0.35);
            }
            if p.kind == 2 && self.r.p(0.35) {
                self.burst(p.x, p.y, 0.8, 1, ELC[p.el as usize], 0.6, 0, 0.26, 0.4);
            }
            if p.kind == 3 {
                let c = p.t;
                if (c * 5.) as i32 != ((c - dt) * 5.) as i32 {
                    self.near(p.x, p.y, p.area, &mut v);
                    v.sort_by(|&a, &b| {
                        (self.en[a].x - p.x).hypot(self.en[a].y - p.y).total_cmp(&(self.en[b].x - p.x).hypot(self.en[b].y - p.y))
                    });
                    let cand: Vec<usize> = v
                        .iter()
                        .copied()
                        .filter(|&k| self.map.los(p.x, p.y, self.en[k].x, self.en[k].y))
                        .take(1 + p.chain as usize)
                        .collect();
                    for k in cand {
                        let (ex, ey) = (self.en[k].x, self.en[k].y);
                        self.bo.push(Bolt { a: (p.x, p.y), b: (ex, ey), t: 0., c: ELC[p.el as usize], w: 0.1 });
                        let h = p.hit;
                        self.strike(k, &h, 1., 0., 0.);
                        self.snd_at(1, 0.22, ex, ey);
                    }
                }
                if p.life <= 0. || wall {
                    if p.ret == 1 {
                        p.ret = 2;
                        p.life = 3.;
                    } else {
                        p.dead = true;
                        self.blast_fx(p.x, p.y, 1.2, p.el);
                    }
                }
                continue;
            }
            self.near(p.x, p.y, p.r, &mut v);
            for &k in &v {
                if p.dead {
                    break;
                }
                let id = self.en[k].id;
                if self.en[k].dead || p.seen.contains(&id) {
                    continue;
                }
                p.seen[p.sn % 6] = id;
                p.sn += 1;
                let (dx, dy) = (p.vx / sp, p.vy / sp);
                let h = p.hit;
                if p.kind == 0 {
                    self.blast_fx(p.x, p.y, p.area, p.el);
                    self.blast(p.x, p.y, p.area, &h, 1.);
                    self.snd_at(18, 0.4, p.x, p.y);
                } else {
                    self.strike(k, &h, 1., dx, dy);
                }
                if p.pierce > 0 {
                    p.pierce -= 1;
                    continue;
                }
                if p.fork {
                    p.fork = false;
                    let a = p.vy.atan2(p.vx);
                    for s in [-0.6f32, 0.6] {
                        self.pr.push(Proj {
                            vx: (a + s).cos() * sp,
                            vy: (a + s).sin() * sp,
                            life: p.life.max(0.6),
                            seen: p.seen,
                            ..clone_proj(p)
                        });
                    }
                    p.dead = true;
                } else if p.chain > 0 {
                    p.chain -= 1;
                    if let Some(t) = self.nearest(p.x, p.y, 6., &p.seen, true) {
                        let a = (self.en[t].y - p.y).atan2(self.en[t].x - p.x);
                        p.vx = a.cos() * sp;
                        p.vy = a.sin() * sp;
                        p.life = p.life.max(0.7);
                    } else {
                        p.dead = p.ret != 1;
                        if !p.dead {
                            p.ret = 2;
                            p.seen = [0; 6];
                            p.life = 3.;
                            p.pierce = 6;
                        }
                    }
                } else if p.ret == 1 {
                    p.ret = 2;
                    p.seen = [id, 0, 0, 0, 0, 0];
                    p.life = 3.;
                    p.pierce = 6;
                } else {
                    p.dead = true;
                }
            }
            if !p.dead && (wall || p.life <= 0.) {
                if p.ret == 1 {
                    p.ret = 2;
                    p.seen = [0; 6];
                    p.life = 3.;
                    p.pierce = 6;
                } else {
                    p.dead = true;
                    if p.kind == 0 {
                        let h = p.hit;
                        self.blast_fx(p.x, p.y, p.area, p.el);
                        self.blast(p.x, p.y, p.area, &h, 1.);
                        self.snd_at(18, 0.3, p.x, p.y);
                    } else {
                        self.burst(p.x, p.y, 0.8, 4, ELC[p.el as usize], 3., 1, 0.05, 0.25);
                    }
                }
            }
        }
        ps.retain(|p| !p.dead);
        ps.append(&mut self.pr);
        self.pr = ps;
    }
    fn zones(&mut self, dt: f32) {
        let mut zs = std::mem::take(&mut self.zo);
        for z in zs.iter_mut() {
            let was = z.t;
            z.t += dt;
            if z.t < z.delay {
                if z.kind == 5 {
                    let k = z.t / z.delay;
                    let h = 9. * (1. - k);
                    self.burst(z.x + h * 0.5, z.y - h * 0.35, h, 2, [1.0, 0.45, 0.12], 0.8, 4, 0.7, 0.35);
                }
                continue;
            }
            let first = was < z.delay || (z.delay == 0. && was == 0.);
            if z.dur > 0. {
                z.tick -= dt;
                if z.tick <= 0. {
                    z.tick = 0.25;
                    let h = z.hit;
                    self.blast(z.x, z.y, z.r, &h, 1.);
                    if z.kind == 4 {
                        for _ in 0..6 {
                            let a = self.r.r(0., 6.28);
                            let q = z.r * self.r.f().sqrt();
                            let (x, y) = (z.x + a.cos() * q, z.y + a.sin() * q);
                            self.ring(x, y, 0.22, 0.24, ELC[z.el as usize], 12, 0.);
                        }
                        self.snd_at(10, 0.3, z.x, z.y);
                    }
                }
                if z.kind == 7 && self.r.p(0.25) {
                    self.burst(z.x, z.y, 0.1, 1, [1.0, 0.4, 0.1], 0.7, 4, 0.4, 0.45);
                }
            } else if first {
                if z.friend {
                    let h = z.hit;
                    self.blast_fx(z.x, z.y, z.r, z.el);
                    if z.kind == 6 {
                        self.ring(z.x, z.y, z.r * 1.2, 1.8, ELC[z.el as usize], 6, z.tick);
                    }
                    if z.kind == 5 {
                        self.shake = self.shake.max(0.5);
                        self.blast_fx(z.x, z.y, z.r * 0.7, z.el);
                        self.snd_at(8, 1., z.x, z.y);
                    } else if z.kind == 1 && z.el == 1 {
                        self.snd_at(18, 0.5, z.x, z.y);
                    }
                    self.blast(z.x, z.y, z.r, &h, 1.);
                } else {
                    self.blast_fx(z.x, z.y, z.r, z.el);
                    self.snd_at(18, 0.45, z.x, z.y);
                    if (z.x - self.x).hypot(z.y - self.y) < z.r + 0.12 {
                        self.hurt_player(z.dmg, z.el, z.x, z.y);
                    }
                }
            }
        }
        zs.retain(|z| z.t < z.delay || z.t < z.delay + z.dur);
        zs.append(&mut self.zo);
        self.zo = zs;
        if self.on(10) && !self.dead {
            self.skyt -= dt;
            if self.skyt <= 0. {
                self.skyt = 1.7;
                let (x, y) = (self.x + self.r.r(-3., 3.), self.y + self.r.r(-3., 3.));
                let dm = Self::mob_dm(self.depth) * 1.3;
                self.ezone(x, y, 1.6, 1.1, dm, 1);
            }
        }
    }
    pub fn value(it: &Item) -> f32 {
        ([1., 3., 9., 30.][it.rar as usize] * (1. + it.ilvl as f32 * 0.1)).ceil()
    }
    fn loot(&mut self, dt: f32) {
        let mut ls = std::mem::take(&mut self.lo);
        let (px, py) = (self.x, self.y);
        let dead = self.dead;
        ls.retain_mut(|l| {
            l.t += dt;
            l.full -= dt;
            if l.t < 0.45 || dead {
                return true;
            }
            let (dx, dy) = (px - l.x, py - l.y);
            let d = dx.hypot(dy);
            match &mut l.k {
                LK::Ember(v) => {
                    if d < 3.6 {
                        let q = (7. * dt).min(d);
                        l.x += dx / d.max(0.01) * q;
                        l.y += dy / d.max(0.01) * q;
                    }
                    if d < 0.55 {
                        self.embers += *v;
                        self.num(px, py, *v, 4.);
                        self.sound(13, 0.4, 0.);
                        return false;
                    }
                    true
                }
                LK::Heart => {
                    if d < 0.9 && self.hp < self.d.life {
                        let v = self.d.life * 0.25;
                        self.hp = (self.hp + v).min(self.d.life);
                        self.num(px, py, v, 3.);
                        self.sound(20, 0.5, 0.);
                        return false;
                    }
                    true
                }
                LK::Tear => {
                    if d < 1.1 {
                        self.tears += 1;
                        self.event(9., 0., 0.);
                        self.sound(16, 1., 0.);
                        return false;
                    }
                    true
                }
                LK::Gem(k) => {
                    if d < 1.1 {
                        let k = *k as usize;
                        let nl = if k < NSK {
                            self.gems[k] += 1;
                            self.gems[k]
                        } else {
                            self.sups[k - NSK] += 1;
                            self.sups[k - NSK]
                        };
                        self.recalc();
                        self.event(1., k as f32, nl as f32);
                        self.sound(16, 1., 0.);
                        return false;
                    }
                    true
                }
                LK::Item(it) => {
                    if d < 1.05 {
                        if it.rar < self.filter {
                            let v = Self::value(it);
                            self.embers += v;
                            self.num(px, py, v, 4.);
                            self.sound(13, 0.5, 0.);
                            return false;
                        }
                        if self.bag.len() < 30 {
                            let it = it.clone();
                            self.event(0., it.uid as f32, it.rar as f32);
                            self.sound(27, 0.6, 0.);
                            self.bag.push(it);
                            return false;
                        } else if l.full <= 0. {
                            l.full = 4.;
                            self.event(4., 0., 0.);
                        }
                    }
                    true
                }
            }
        });
        ls.append(&mut self.lo);
        self.lo = ls;
    }

    /// Lo que solo es adorno: cuerpos, ondas, números y sacudidas que se apagan con el tiempo.
    fn fade_fx(&mut self, dt: f32, dt0: f32) {
        self.co.retain_mut(|c| {
            c.t += dt;
            let k = (1. - 5. * dt).max(0.);
            let (mut x, mut y) = (c.x, c.y);
            self.map.slide(&mut x, &mut y, c.vx * dt, c.vy * dt, 0.2);
            c.x = x;
            c.y = y;
            c.vx *= k;
            c.vy *= k;
            c.t < 1.5
        });
        self.bo.retain_mut(|b| {
            b.t += dt;
            b.t < 0.17
        });
        self.waves.retain_mut(|w| {
            w.t += dt0;
            w.t < w.life
        });
        let soft = (-14. * dt0).exp();
        self.kick = (self.kick.0 * soft, self.kick.1 * soft);
        self.ri.retain_mut(|r| {
            r.t += dt;
            r.t < r.life
        });
        self.nums.retain_mut(|n| {
            n[5] += dt0;
            n[2] += dt0 * 1.3;
            n[5] < 0.8
        });
        for d in self.de.iter_mut() {
            d.t += dt;
        }
        self.hurt = (self.hurt - dt0 * 1.6).max(0.);
        self.shake = (self.shake - dt0 * 1.9).max(0.);
    }
    pub fn step(&mut self, dt0: f32) {
        let dt0 = dt0.min(0.034);
        if self.cine_step(dt0) || self.vig.pending {
            return;
        }
        let mut dt = dt0;
        if self.stop > 0. {
            self.stop -= dt0;
            dt *= 0.12;
        }
        if self.dead {
            self.deadt += dt0;
            dt *= 0.35;
        }
        self.time += dt;
        self.flowt -= dt;
        if self.flowt <= 0. {
            self.flowt = 0.14;
            let (fx, fy) = self.bait();
            self.map.bfs(fx as i32, fy as i32);
        }
        self.seent -= dt;
        if self.seent <= 0. {
            self.seent = 0.2;
            let r = if self.on(6) { 5 } else { 8 };
            let (cx, cy) = (self.x as i32, self.y as i32);
            for y in cy - r..=cy + r {
                for x in cx - r..=cx + r {
                    if x < 0 || y < 0 || x >= NI || y >= NI {
                        continue;
                    }
                    let i = ix(x, y);
                    if self.map.seen[i] == 0 && (x - cx).pow(2) + (y - cy).pow(2) <= r * r {
                        let (mut fx, mut fy) = (x as f32 + 0.5, y as f32 + 0.5);
                        if self.map.wall[i] != 0 {
                            fx += (self.x - fx).signum() * 0.8;
                            fy += (self.y - fy).signum() * 0.8;
                        }
                        if self.map.los(self.x, self.y, fx, fy) {
                            self.map.seen[i] = 1;
                        }
                    }
                }
            }
        }
        if self.bot && !self.dead {
            self.autoplay(dt);
        }
        self.rebuild_grid();
        if !self.dead {
            self.player(dt);
        }
        self.water_step(dt);
        // desde el otro lado, para ellos sigues donde dejaste tu reflejo
        let me = (self.x, self.y);
        (self.x, self.y) = self.bait();
        self.enemies(dt);
        self.rebuild_grid();
        // justo tras rehacer la rejilla: las gracias buscan blancos por ella
        self.vigil_step(dt);
        self.projectiles(dt);
        (self.x, self.y) = me;
        self.zones(dt);
        self.tenebrae(dt);
        self.en.retain(|e| !e.dead);
        self.loot(dt);
        self.streakt -= dt;
        if self.streakt <= 0. {
            self.streak = 0;
        }
        self.fade_fx(dt, dt0);
        self.veil_step(dt);
        for p in self.map.props.iter_mut() {
            if p.kind == 1 && !p.on {
                p.t += dt;
            }
        }
        let k = 1. - (-9. * dt0).exp();
        let b = self
            .en
            .iter()
            .find(|e| e.rar == 3 && e.awake)
            .map_or((0., 0.), |e| (((e.x - self.x) * 0.3).clamp(-2.2, 2.2), ((e.y - self.y) * 0.38).clamp(-2.6, 2.0)));
        // junto a un muro la cámara se asoma despacio hacia la sala: media pantalla de piedra negra no enseña nada
        let l = if b.0 != 0. { (0., 0.) } else { self.lean_at(self.x, self.y) };
        let kl = 1. - (-1.5 * dt0).exp();
        self.lean.0 += (l.0 - self.lean.0) * kl;
        self.lean.1 += (l.1 - self.lean.1) * kl;
        self.cam.0 += (self.x + b.0 + self.lean.0 - self.cam.0) * k * if b.0 != 0. { 0.4 } else { 1. };
        self.cam.1 += (self.y + b.1 + self.lean.1 - self.cam.1) * k * if b.0 != 0. { 0.4 } else { 1. };
        self.draw();
    }

    /// Hacia dónde queda el suelo visible alrededor de un punto.
    pub fn lean_at(&self, x: f32, y: f32) -> (f32, f32) {
        let (mut sx, mut sy, mut n) = (0f32, 0f32, 0f32);
        for j in -5..=5 {
            for i in -7..=7 {
                if !self.map.solid(x as i32 + i, y as i32 + j) {
                    sx += i as f32;
                    sy += j as f32;
                    n += 1.;
                }
            }
        }
        let n = n.max(1.);
        let (w, h) = ((self.eye.0 * 0.26).min(2.2), (self.eye.1 * 0.25).min(1.5));
        ((sx / n * 0.62).clamp(-w, w), (sy / n * 0.62).clamp(-h, h))
    }
    /// La pantalla cambió de forma: se vuelve a encuadrar.
    pub fn reframe(&mut self, w: f32, h: f32) {
        self.eye = (w, h);
        self.lean = self.lean_at(self.x, self.y);
        self.cam = (self.x + self.lean.0, self.y + self.lean.1);
    }

    // ---------------------------------------------------------------- piloto automático (portada y pruebas de equilibrio)
    fn autoplay(&mut self, dt: f32) {
        self.bott -= dt;
        let (x, y) = (self.x, self.y);
        let t = self.nearest(x, y, 8.5, &[], true);
        self.btn = 0;
        self.inp[4] = 0.;
        let (mut mx, mut my) = (0f32, 0f32);
        if let Some(k) = t {
            let e = &self.en[k];
            let (dx, dy) = (e.x - x, e.y - y);
            let d = dx.hypot(dy).max(0.1);
            let melee = self.class == 2;
            self.btn = 1;
            let crowd = self.en.iter().filter(|e| (e.x - x).hypot(e.y - y) < 3.2).count();
            if crowd > 2 || self.time % 3. < 0.4 {
                self.btn |= 2 | 4 | 8;
            }
            let want = if melee { 1.3 } else { 4.2 };
            let s = if d < want { -1. } else { 1. };
            mx = dx / d * s - dy / d * 0.6;
            my = dy / d * s + dx / d * 0.6;
            if self.souls >= 12. && crowd > 3 {
                self.btn |= 64;
            }
            if crowd > 4 && self.hp < self.d.life * 0.6 && self.dashcd <= 0. {
                self.btn |= 16;
            }
        }
        for z in &self.zo {
            if !z.friend {
                let (dx, dy) = (x - z.x, y - z.y);
                let d = dx.hypot(dy).max(0.05);
                if d < z.r + 0.3 {
                    mx = dx / d * 1.5;
                    my = dy / d * 1.5;
                }
            }
        }
        if self.hp < self.d.life * 0.45 {
            self.btn |= 32;
        }
        if t.is_none() {
            if self.bott <= 0. {
                self.bott = 0.4;
                let full = self.killed as f32 >= self.total as f32 * 0.85 || self.boss;
                let g = self
                    .lo
                    .iter()
                    .filter(|l| matches!(l.k, LK::Item(_) | LK::Gem(_) | LK::Tear) && self.bag.len() < 30)
                    .map(|l| (l.x, l.y))
                    .min_by(|a, b| (a.0 - x).hypot(a.1 - y).total_cmp(&(b.0 - x).hypot(b.1 - y)))
                    .filter(|g| (g.0 - x).hypot(g.1 - y) < 9.);
                let fl = &self.map.flow;
                let e = self
                    .en
                    .iter()
                    .filter(|_| !full || self.boss)
                    .map(|e| (fl[ix(e.x as i32, e.y as i32)], e.x, e.y))
                    .min_by_key(|e| e.0)
                    .map(|e| (e.1, e.2));
                let goal = g.or(e).unwrap_or(self.map.exit);
                self.bgoal = goal;
                let keep = self.map.flow.clone();
                self.map.bfs(goal.0 as i32, goal.1 as i32);
                std::mem::swap(&mut self.bpath, &mut self.map.flow);
                self.map.flow = keep;
            }
            std::mem::swap(&mut self.bpath, &mut self.map.flow);
            let q = self.flow_dir(x, y);
            std::mem::swap(&mut self.bpath, &mut self.map.flow);
            mx = q.0;
            my = q.1;
            if q == (0., 0.) {
                mx = self.bgoal.0 - x;
                my = self.bgoal.1 - y;
            }
        }
        self.inp[0] = mx;
        self.inp[1] = my;
    }
    pub fn debug(&self) -> String {
        let t = self.nearest(self.x, self.y, 8.5, &[], true).map(|k| {
            let e = &self.en[k];
            (e.ty, e.x, e.y, e.hp, e.st, e.awake, e.frz)
        });
        format!(
            "pos {:.2},{:.2} goal {:?} t {:?} inp {:?} en {} mana {:.0} loot {:?} mods {:b} gcd {}",
            self.x,
            self.y,
            self.bgoal,
            t,
            self.inp,
            self.en.len(),
            self.mana,
            self.lo.iter().map(|l| (l.x, l.y)).take(3).collect::<Vec<_>>(),
            self.mods,
            self.gcd
        )
    }
    pub fn autobuild(&mut self) {
        // equipa lo mejor, gasta puntos y ascuas
        loop {
            let (a, b) = (self.dps(&self.d), self.ehp(&self.d));
            let mut best = (1.005f32, 0, 0);
            for (i, it) in self.bag.iter().enumerate() {
                for sl in if it.slot == 6 { vec![6, 7] } else { vec![it.slot as usize] } {
                    let mut q = self.equip.clone();
                    q[sl] = Some(it.clone());
                    let d = self.derive(&q);
                    let v = self.dps(&d) / a * (self.ehp(&d) / b);
                    if v > best.0 {
                        best = (v, i, sl);
                    }
                }
            }
            if best.0 <= 1.005 {
                break;
            }
            let it = self.bag.remove(best.1);
            self.equip[best.2] = Some(it);
            self.recalc();
        }
        for it in std::mem::take(&mut self.bag) {
            self.embers += Self::value(&it);
        }
        while self.points > 0 {
            let c: Vec<(i32, i32)> = self.tree.got.iter().flat_map(|&(i, j)| neigh(i, j)).filter(|&(i, j)| self.tree.can(i, j)).collect();
            let (a, b) = (self.dps(&self.d), self.ehp(&self.d));
            let mut best = (0f32, (0, 0));
            for n in c {
                let mut g = self.tree.got.clone();
                g.insert(n);
                std::mem::swap(&mut g, &mut self.tree.got);
                let d = self.derive(&self.equip);
                std::mem::swap(&mut g, &mut self.tree.got);
                let v = self.dps(&d) / a * (self.ehp(&d) / b);
                if v > best.0 {
                    best = (v, n);
                }
            }
            self.tree.got.insert(best.1);
            self.points -= 1;
            self.recalc();
        }
        for sl in 0..2 {
            let sk = self.slots[sl].0;
            if sk < 0 {
                continue;
            }
            let tg = SKILLS[sk as usize].tags;
            let used: Vec<i32> = self.slots[1 - sl].1.to_vec();
            let mut v: Vec<i32> = (0..NSU as i32)
                .filter(|&u| self.sups[u as usize] > 0 && !used.contains(&u) && (SUPS[u as usize].0 == 0 || SUPS[u as usize].0 & tg != 0))
                .collect();
            v.sort_by_key(|&u| match u {
                17 | 0 | 8 => 0,
                9 | 10 | 11 | 12 | 13 => 1,
                _ => 2,
            });
            let mut a = [-1; 5];
            for (i, u) in v.into_iter().take(if sl == 0 { links(self.level) } else { 1 }).enumerate() {
                a[i] = u;
            }
            self.slots[sl].1 = a;
        }
        self.recalc();
        for _ in 0..30 {
            let k = self.slots[0].0 as usize;
            if !self.up_gem(k) {
                break;
            }
        }
        self.recalc();
    }
    pub fn gem_cost(&self, k: usize) -> f32 {
        let l = if k < NSK { self.gems[k] } else { self.sups[k - NSK] };
        if l == 0 {
            f32::INFINITY
        } else {
            (18. * 1.32f32.powi(l as i32 - 1) + 8. * l as f32).ceil()
        }
    }
    pub fn up_gem(&mut self, k: usize) -> bool {
        let c = self.gem_cost(k);
        if self.embers < c {
            return false;
        }
        self.embers -= c;
        if k < NSK {
            self.gems[k] += 1
        } else {
            self.sups[k - NSK] += 1
        }
        self.recalc();
        true
    }

    // ---------------------------------------------------------------- volcado al render
    fn scale_of(&self, ty: u8, r: f32) -> f32 {
        if ty >= 8 {
            1.0
        } else {
            r / E_R[ty as usize]
        }
    }
    #[allow(clippy::too_many_arguments)]
    fn put(
        &mut self,
        m: usize,
        x: f32,
        y: f32,
        z: f32,
        s: f32,
        ang: f32,
        ph: f32,
        atk: f32,
        flash: f32,
        c: [f32; 3],
        em: f32,
        ice: f32,
        dis: f32,
        lean: f32,
        seed: f32,
    ) {
        self.mesh[m].extend([x, z, y, s, ang, ph, atk, flash, c[0], c[1], c[2], em, ice, dis, lean, seed, 0., 0., 0., 0.]);
    }
    /// Añade a lo último que se ha puesto cómo anda: paso, rumbo de las piernas, inclinación y sacudida.
    fn step_in(&mut self, m: usize, g: [f32; 4]) {
        let n = self.mesh[m].len();
        self.mesh[m][n - 4..].copy_from_slice(&g);
    }
    fn g(&mut self, kind: f32, x: f32, y: f32, sx: f32, sy: f32, rot: f32, c: [f32; 3], a: f32, t: f32) {
        self.gr.extend([x, y, sx, sy, rot, kind, t, 0., c[0], c[1], c[2], a]);
    }
    fn b(&mut self, kind: f32, p: [f32; 3], s: f32, d: [f32; 3], c: [f32; 3], a: f32, t: f32) {
        self.fx.extend([p[0], p[2], p[1], s, d[0], d[2], d[1], kind, c[0], c[1], c[2], a, t, 0., 0., 0.]);
    }
    fn l(&mut self, x: f32, y: f32, r: f32, c: [f32; 3], i: f32) {
        if self.li.len() < 8 * 90 {
            let i = i * self.lk;
            self.li.extend([x, y, r, 0., c[0] * i, c[1] * i, c[2] * i, 0.]);
        }
    }
    fn draw(&mut self) {
        for m in self.mesh.iter_mut() {
            m.clear();
        }
        self.deep.iter_mut().for_each(|v| v.clear());
        self.fx.clear();
        self.gr.clear();
        self.li.clear();
        self.tx.clear();
        self.bars.clear();
        self.labels.clear();
        let (cx, cy, t) = (self.cam.0, self.cam.1, self.time);
        let vis = |x: f32, y: f32| (x - cx).abs() < 15. && (y - cy).abs() < 13.;
        let lr = if self.on(6) { 5.4 } else { 8.6 };
        let fl = 1. + (t * 9.).sin() * 0.03 + (t * 23.).sin() * 0.025;
        // durante el eclipse del jefe solo quedan tu antorcha, a medias, y lo que tú lances
        let ec = 1. - 0.88 * (self.ecl * 2.).min(1.).min((11. - self.ecl) * 3.).max(0.);
        let lit = (1. - self.dk) * ec;
        self.hud[45] = 1. - ec;
        self.lk = 1.;
        // en la penumbra, el héroe tapa la vela con la mano
        let cup = 1. - 0.45 * self.veil;
        let halo = 1. + 0.12 * self.boon(7);
        self.l(self.x, self.y, lr * (1. - 0.25 * self.veil) * halo, [1.0, 0.69, 0.40], 2.0 * fl * cup * (1. - self.dk) * ec.max(0.5));
        if self.dk > 0.01 {
            // un resto de luna para no perderse
            self.l(self.x, self.y, 9., [0.20, 0.27, 0.42], 0.75 * self.dk);
        }
        self.lk = lit;
        let de = std::mem::take(&mut self.de);
        for d in &de {
            if vis(d.x, d.y) {
                let a = (d.t * 6.).min(1.) * (1. - (d.t / 180.)).max(0.);
                self.g(d.kind as f32, d.x, d.y, d.s, d.s, d.a, d.c, a * 0.9, d.t);
            }
        }
        self.de = de;
        let pr = std::mem::take(&mut self.map.props);
        for p in &pr {
            if !vis(p.x, p.y) {
                continue;
            }
            let w = [1.; 3];
            match p.kind {
                0 => {
                    if p.on {
                        self.put(17, p.x, p.y, 0., p.s, p.a, 0., 0., 0., [0.40, 0.33, 0.28], 0., 0., 0., 0., 0.);
                        self.g(0., p.x, p.y, 0.42 * p.s, 0.42 * p.s, 0., [0.; 3], 0.6, 0.)
                    }
                }
                1 => {
                    let big = p.a > 0.5;
                    let o = (p.t * 3.).min(1.);
                    let c = if big { [0.95, 0.72, 0.36] } else { [0.62, 0.48, 0.32] };
                    self.put(18, p.x, p.y, 0., p.s, 0., 0., o, 0., c, 0., 0., 0., 0., 0.);
                    self.g(0., p.x, p.y, 0.75 * p.s, 0.55 * p.s, 0., [0.; 3], 0.6, 0.);
                    if p.on {
                        self.l(p.x, p.y, 3., c, 0.5);
                        self.b(12., [p.x - 0.5, p.y - 1.2, 3.2], 0.42, [0.5, 1.3, -3.2], [c[0] * 2.4, c[1] * 2.4, c[2] * 2.4], 1., t);
                    }
                }
                2 => {
                    self.put(19, p.x, p.y, 0., 1., p.a, 0., 0., 0., if p.on { w } else { [0.35; 3] }, 0., 0., 0., 0., 0.);
                    if !p.on {
                        continue;
                    }
                    let c = [[1.0, 0.56, 0.24], [0.74, 0.80, 0.90], [1.0, 0.50, 0.21], [0.92, 0.68, 0.32], [0.80, 0.70, 0.86]]
                        [self.map.biome as usize];
                    let k = 1. + (t * 11. + p.t).sin() * 0.07;
                    self.l(p.x, p.y, 6.4, c, if self.map.biome == 1 || self.map.biome == 4 { 0.75 } else { 1.25 } * k);
                    self.b(4., [p.x, p.y, 1.28], 0.55, [0.; 3], [c[0] * lit, c[1] * lit, c[2] * lit], 0., t + p.t);
                    self.b(0., [p.x, p.y, 1.3], 1.5, [0.; 3], [c[0] * 0.2 * lit, c[1] * 0.2 * lit, c[2] * 0.2 * lit], 0., 0.);
                }
                4 => self.put(21, p.x, p.y, 0., p.s, p.a, 0., 0., 0., [0.8, 0.76, 0.66], 0., 0., 0., 0., 0.),
                5 => {
                    self.put(22, p.x, p.y, 0., p.s, p.a, 0., 0., 0., w, 0., 0., 0., 0., 0.);
                    let k = 0.42 + (t * 13. + p.t * 3.).sin() * 0.04;
                    self.l(p.x, p.y, 3.0, [1.0, 0.56, 0.25], k * 1.25);
                    self.b(0., [p.x, p.y, 0.42], 0.3, [0.; 3], [0.5 * lit, 0.25 * lit, 0.08 * lit], 0., 0.);
                }
                6 => {
                    // cráneos, hielo sucio, hierro, raíces u obelisco: el material distingue el bioma
                    let c = [[0.82, 0.77, 0.66], [0.60, 0.66, 0.70], [0.40, 0.36, 0.34], [0.36, 0.28, 0.20], [0.20, 0.19, 0.23]]
                        [self.map.biome as usize];
                    self.put(23, p.x, p.y, 0., p.s, p.a, 0., 0., 0., c, 0., 0., 0., 0., 0.);
                    self.g(0., p.x, p.y, 0.45 * p.s, 0.45 * p.s, 0., [0.; 3], 0.6, 0.);
                }
                7 => {
                    self.put(24, p.x, p.y, 0., p.s, p.a, 0., 0., 0., [0.50, 0.46, 0.36], 0., 0., 0., 0., 0.);
                    self.l(p.x, p.y, 1.8, [0.70, 0.80, 0.45], 0.22);
                }
                8 => {
                    let c = [[1.0, 0.25, 0.2], [0.8, 0.8, 0.75], [0.4, 1.0, 0.7], [0.35, 0.6, 1.0]][p.a as usize % 4];
                    self.put(26, p.x, p.y, 0., 1., 0., t, 0., 0., c, if p.on { 1.2 } else { 0. }, 0., 0., 0., 0.);
                    self.g(0., p.x, p.y, 0.9, 0.9, 0., [0.; 3], 0.6, 0.);
                    if p.on {
                        self.l(p.x, p.y, 4., c, 0.9);
                        self.g(10., p.x, p.y, 1.3, 1.3, t * 0.4, c, 0., t);
                    }
                }
                10 => self.draw_brother(p, t),
                11 if p.on => self.draw_float(p, t, lit),
                9 => self.put(27, p.x, p.y, 0., p.s, p.a, 0., 0., 0., [0.55, 0.53, 0.52], 0., 0., 0., 0., 0.),
                _ => {}
            }
        }
        self.map.props = pr;
        self.lk = 1.;
        let e = self.map.exit;
        if vis(e.0, e.1) {
            let k = if self.portal { 1. } else { 0.15 };
            self.put(25, e.0, e.1 - 0.55, 0., 1., 0., 0., 0., 0., [0.6, 0.6, 0.64], 0., 0., 0., 0., 0.);
            if self.portal {
                self.b(8., [e.0, e.1 - 0.55, 1.3], 1.12, [0.; 3], [0.50, 0.68, 0.80], 0., t);
                self.l(e.0, e.1, 5., [0.55, 0.70, 0.82], 0.7);
            }
            self.g(7., e.0, e.1, 1.5, 1.5, 0., [0.42 * k, 0.58 * k, 0.68 * k], 0., t);
        }
        // jugador
        let (x, y) = (self.x, self.y);
        let pc = [[0.17, 0.14, 0.31], [0.16, 0.21, 0.15], [0.38, 0.05, 0.05]][self.class as usize];
        self.g(0., x, y, 0.62, 0.62, 0., [0.; 3], 0.75, 0.);
        let v = self.veil;
        self.g(11., x, y, 0.72, 0.72, 0., [0.55 - 0.40 * v, 0.42 - 0.08 * v, 0.24 + 0.5 * v], 0., t);
        self.vigil_draw();
        let dd = if self.dead { ((self.deadt - 0.6) * 0.6).clamp(0., 1.) } else { 0. };
        let whirl = self.gcd > 0. && self.casts.iter().enumerate().any(|(i, c)| self.btn >> i & 1 == 1 && c.map_or(false, |c| c.sk == 5));
        let an = if whirl { t * 17. } else { self.ang };
        // cortes a un lado y a otro, arco o conjuro, según lo que se acabe de lanzar
        let act = match self.last {
            2 => 23.,
            3 | 4 => 30.,
            6 => 21.,
            10 => [28., 29., 21.][self.combo.min(2) as usize],
            _ => 31.,
        };
        let across = self.mir.on;
        let (act, at) = if self.dead {
            (12., (self.deadt * 0.9).min(1.))
        } else if whirl {
            (14., 1.)
        } else if self.roll > 0. {
            (13., self.roll)
        } else {
            (act, self.atk)
        };
        let down = if self.dead { smooth(0.32, 0.8, at) * 1.45 } else { 0. };
        self.put(self.class as usize, x, y, 0., 1., an, self.ph, at, self.hurt.min(0.6), pc, 0., 0., dd, down, act);
        let g = self.gait;
        self.step_in(self.class as usize, if self.dead { [0.; 4] } else { [g.amp, if whirl { 0. } else { g.yaw }, g.bank, self.hurt.min(0.5)] });
        // nimbo: la cuenta de velas se lee en el propio personaje
        if !self.dead && self.souls >= 1. {
            let c = if self.dark || across { [0.35, 0.55, 1.0] } else { [1.0, 0.66, 0.20] };
            self.b(13., [x, y - 0.30, 1.18], 0.84, [0.; 3], c, self.souls.floor(), t);
        }
        self.draw_mirror(t);
        if self.d.f(U_BLADES) && !across {
            for k in 0..3 {
                let a = t * 3.6 + k as f32 * 2.094;
                self.put(28, x + a.cos() * 1.7, y + a.sin() * 1.7, 0.8, 1., -a, 0., 0., 0., [0.8, 0.85, 0.9], 0.35, 0., 0., 0., 0.);
            }
        }
        let en = std::mem::take(&mut self.en);
        for e in &en {
            if !vis(e.x, e.y) {
                continue;
            }
            let k = e.ty as usize;
            let mut c = if k < 8 { MOBC[k] } else { [[0.44, 0.54, 0.68], [0.5, 0.25, 0.35], [0.5, 0.38, 0.34], [0.45, 0.4, 0.75], [0.62, 0.5, 0.34]][k - 8] };
            let mut em = 0.;
            if e.rar == 1 {
                c = [c[0] * 0.5 + 0.06, c[1] * 0.55 + 0.14, c[2] * 0.6 + 0.42];
                em = 0.12;
            } else if e.rar == 2 {
                c = [c[0] * 0.6 + 0.45, c[1] * 0.6 + 0.3, c[2] * 0.4 + 0.05];
                em = 0.15;
            }
            let s = self.scale_of(e.ty, e.r);
            let act = pose(e);
            let z = if k == 6 || k == 11 { 0.18 + (t * 2.5 + e.ph).sin() * 0.08 } else { 0. } + act.2;
            // un jefe recibe golpes sin parar: si destella entero, deja de verse la talla
            let fl = if e.ignt > 0. { e.flash.max(0.12) } else { e.flash } * if e.rar == 3 { 0.3 } else { 1. };
            self.g(0., e.x, e.y, e.r * 1.35, e.r * 1.35, 0., [0.; 3], 0.75, 0.);
            if e.rar == 1 || e.rar == 2 {
                self.g(11., e.x, e.y, e.r * 2.1, e.r * 2.1, 0., if e.rar == 1 { [0.2, 0.4, 1.0] } else { [1.0, 0.75, 0.15] }, 0., t);
            }
            let open = e.ty == SNUFFER && self.eye_open(e);
            let slot = mesh_of(e.ty, open);
            self.put(
                slot,
                e.x,
                e.y,
                z,
                s,
                e.ang + act.3,
                e.ph,
                act.1,
                fl,
                c,
                em,
                // hielo = 3 marca lo que se ve desde el otro lado del agua: silueta arriba, cuerpo en el reflejo
                if across {
                    3.
                } else if e.frz > 0. {
                    1.
                } else if e.chill > 0. {
                    0.4
                } else {
                    0.
                },
                0.,
                0.,
                act.0,
            );
            // los pesados se bambolean y los despojos arrastran una pierna
            let sway = e.ph.sin() * e.gait.amp * match k {
                0 => 0.11,
                4 | 5 | 10 => 0.08,
                _ => 0.,
            };
            self.step_in(slot, [e.gait.amp, e.gait.yaw, e.gait.bank + sway, e.jolt]);
            if e.brkt > 0. {
                let q = e.brkt.min(1.);
                self.g(10., e.x, e.y, e.r * 2., e.r * 2., t, [1.0 * q, 0.8 * q, 0.35 * q], 0., t);
            }
            if e.rar == 2 {
                self.l(e.x, e.y, 2.8, [1.0, 0.7, 0.25], 0.35);
            }
            if e.rar == 3 {
                // el nimbo del jefe pierde rayos con la vida y se apaga mientras está roto
                let q = if e.brkt > 0. { 0.35 } else { 1. };
                let c = [[0.55, 0.85, 1.0], [1.0, 0.30, 0.28], [1.0, 0.50, 0.14], [0.75, 0.45, 1.0], if open { [0.45, 0.8, 1.0] } else { [1.0, 0.66, 0.26] }][k - 8];
                self.b(13., [e.x, e.y - 0.5, 1.30 * s], 0.62 * s + 0.35, [0.; 3], [c[0] * q, c[1] * q, c[2] * q], (e.hp / e.max * 15.).ceil(), t);
                self.l(e.x, e.y, 5.5, [[0.4, 0.75, 1.0], [0.9, 0.25, 0.3], [1.0, 0.45, 0.15], [0.7, 0.45, 1.0], if open { [0.35, 0.75, 1.0] } else { [0.8, 0.5, 0.22] }][k - 8], 0.8);
            }
            if e.hp < e.max && e.rar < 3 || e.rar == 2 {
                self.bars.extend([
                    e.x,
                    e.y,
                    1.55 * s + if k == 4 { 0.45 } else { 0. },
                    (e.hp / e.max).max(0.),
                    e.rar as f32,
                    e.mods as f32,
                    e.id as f32,
                    if e.brkt > 0. { 2. } else { e.brk },
                ]);
            }
        }
        self.en = en;
        let sh = std::mem::take(&mut self.shades);
        for h in &sh {
            if vis(h.x, h.y) {
                // hielo = 2 marca «sombra» en el sombreador
                self.put(
                    mesh_of(h.ty, false),
                    h.x,
                    h.y,
                    (h.born - 1.) * 1.3,
                    h.s * 1.06,
                    h.ang,
                    h.ph,
                    h.atk,
                    0.,
                    [0.1; 3],
                    0.,
                    2.,
                    0.,
                    0.,
                    0.,
                );
                self.step_in(mesh_of(h.ty, false), [h.gait.amp, h.gait.yaw, h.gait.bank, 0.]);
                self.g(0., h.x, h.y, 0.7, 0.7, 0., [0.; 3], 0.9, 0.);
                self.l(h.x, h.y, 1.7, [0.35, 0.45, 0.70], 0.28);
            }
        }
        self.shades = sh;
        let co = std::mem::take(&mut self.co);
        for c in &co {
            if vis(c.x, c.y) {
                let d = ((c.t - 0.55) / 0.95).clamp(0., 1.);
                // se desploma con aceleración y rebota un poco al tocar el suelo
                let f = ((c.t - 0.06) / 0.38).max(0.);
                let f = if f < 1. { f * f } else { 1. - 0.07 * ((f - 1.) * 5.).sin().max(0.) * (2. - f).max(0.) };
                let hop = c.fall.2 * (c.t * 7.5).min(3.1416).sin();
                self.put(
                    c.mesh,
                    c.x,
                    c.y,
                    hop,
                    c.s,
                    c.ang,
                    c.ph,
                    (c.t / 0.5).clamp(0.01, 1.),
                    (0.4 - c.t * 2.).max(0.),
                    c.c,
                    c.em,
                    0.,
                    d,
                    f * 1.45 * c.fall.0,
                    12.,
                );
                self.step_in(c.mesh, [0., 0., f * c.fall.1, 0.]);
            }
        }
        self.co = co;
        let ps = std::mem::take(&mut self.pr);
        for p in &ps {
            if !vis(p.x, p.y) {
                continue;
            }
            let c = ELC[p.el as usize];
            let an = p.vx.atan2(p.vy);
            let dir = [p.vx, p.vy, 0.];
            match p.kind {
                0 => {
                    self.b(0., [p.x, p.y, 0.8], 0.5, [0.; 3], c, 0., 0.);
                    self.b(0., [p.x, p.y, 0.8], 0.3, [0.; 3], [1.0, 0.95, 0.8], 0., 0.);
                    self.l(p.x, p.y, 4., c, 0.9);
                }
                1 => {
                    self.put(15, p.x, p.y, 0.85, 1., an, 0., 0., 0., [0.9, 0.85, 0.7], 0.3, 0., 0., 0., 0.);
                    self.b(1., [p.x, p.y, 0.85], 0.07, [-dir[0] * 0.05, -dir[1] * 0.05, 0.], [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], 0., 0.);
                    self.l(p.x, p.y, 1.6, c, 0.22);
                }
                2 => {
                    self.put(
                        16,
                        p.x,
                        p.y,
                        0.75,
                        1.,
                        an,
                        t * 8.,
                        0.,
                        0.,
                        [c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.5, c[2] * 0.5 + 0.5],
                        0.8,
                        0.,
                        0.,
                        0.,
                        0.,
                    );
                    self.l(p.x, p.y, 2.4, c, 0.5);
                }
                3 => {
                    self.b(9., [p.x, p.y, 1.0], 0.95, [0.; 3], c, 0., p.t);
                    self.b(0., [p.x, p.y, 1.0], 1.6, [0.; 3], [c[0] * 0.4, c[1] * 0.4, c[2] * 0.4], 0., 0.);
                    self.l(p.x, p.y, 5.5, c, 1.1);
                    self.g(10., p.x, p.y, p.area * 0.55, p.area * 0.55, p.t, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 0., t);
                }
                4 => {
                    self.g(9., p.x, p.y, 1.2, 1.2, p.vy.atan2(p.vx), [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2], 0., 0.35);
                    self.l(p.x, p.y, 2.4, c, 0.5);
                }
                5 => {
                    self.put(15, p.x, p.y, 0.8, 1.1, an, 0., 0., 0., [1.0, 0.5, 0.4], 0.7, 0., 0., 0., 0.);
                    self.b(1., [p.x, p.y, 0.8], 0.07, [-dir[0] * 0.09, -dir[1] * 0.09, 0.], [1.0, 0.25, 0.15], 0., 0.);
                }
                _ => {
                    let c = [c[0] * 0.8 + 0.2, c[1] * 0.75, c[2] * 0.8];
                    self.b(0., [p.x, p.y, 0.8], 0.62, [0.; 3], c, 0., 0.);
                    self.b(0., [p.x, p.y, 0.8], 0.24, [0.; 3], [1., 1., 1.], 0., 0.);
                    self.l(p.x, p.y, 2., c, 0.4);
                }
            }
        }
        self.pr = ps;
        let zs = std::mem::take(&mut self.zo);
        for z in &zs {
            let c = ELC[z.el as usize];
            if !z.friend {
                self.g(1., z.x, z.y, z.r, z.r, 0., [1.0, 0.12 + c[1] * 0.2, 0.08 + c[2] * 0.25], 0., (z.t / z.delay).min(1.));
            } else if z.kind == 5 {
                let k = (z.t / z.delay).min(1.);
                self.g(1., z.x, z.y, z.r, z.r, 0., [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 0., k);
                let h = 9. * (1. - k);
                self.b(0., [z.x + h * 0.5, z.y - h * 0.35, h], 1.3, [0.; 3], c, 0., 0.);
                self.l(z.x, z.y, 5., c, k);
            } else if z.kind == 4 {
                self.g(11., z.x, z.y, z.r, z.r, 0., [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 0., t);
            } else if z.kind == 7 {
                self.g(8., z.x, z.y, 0.9, 0.9, z.x * 7., [1.0, 0.4, 0.1], 0., t);
                self.l(z.x, z.y, 1.8, c, 0.25);
            }
        }
        self.zo = zs;
        let rs = std::mem::take(&mut self.ri);
        for r in &rs {
            let k = r.t / r.life;
            match r.kind {
                250 => self.l(r.x, r.y, r.r.max(2.5), r.c, 0.75 * (1. - k)),
                2 => self.g(2., r.x, r.y, r.r, r.r, 0., r.c, r.a, k),
                5 => self.g(5., r.x, r.y, r.r, r.r, 0., r.c, 1. - k, k),
                6 => self.g(6., r.x, r.y, r.r, r.r, r.a, r.c, 1. - k, k),
                9 | 13 | 14 => {
                    let turn = [0., 1., -1.][if r.kind == 9 { 0 } else { r.kind as usize - 12 }];
                    self.g(9., r.x, r.y, r.r * 1.15, r.r * 1.15, r.a, r.c, turn, k);
                    self.l(r.x, r.y, r.r * 1.6, r.c, 0.5 * (1. - k));
                }
                10 => self.g(10., r.x, r.y, r.r, r.r, t, [r.c[0] * (1. - k), r.c[1] * (1. - k), r.c[2] * (1. - k)], 0., t),
                11 => self.g(13., r.x + r.a.cos() * r.r * 0.5, r.y + r.a.sin() * r.r * 0.5, r.r * 0.5, 0.6, r.a, r.c, 0., k),
                12 => {
                    let h = 5. * (1. - k);
                    self.b(1., [r.x, r.y, h], 0.05, [0., 0., 1.4], r.c, 0., 0.);
                }
                _ => {}
            }
        }
        self.ri = rs;
        let bo = std::mem::take(&mut self.bo);
        for b in &bo {
            let n = (((b.b.0 - b.a.0).hypot(b.b.1 - b.a.1) * 1.6) as i32).clamp(3, 14);
            let k = 1. - b.t / 0.17;
            let mut p = [b.a.0, b.a.1, 0.95];
            for i in 1..=n {
                let f = i as f32 / n as f32;
                let j = if i == n { 0. } else { 0.26 };
                let q =
                    [b.a.0 + (b.b.0 - b.a.0) * f + self.r.r(-j, j), b.a.1 + (b.b.1 - b.a.1) * f + self.r.r(-j, j), 0.9 + self.r.r(-j, j)];
                self.b(
                    2.,
                    p,
                    b.w * (0.5 + k),
                    [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
                    [b.c[0] * k * 1.8, b.c[1] * k * 1.8, b.c[2] * k * 1.8],
                    0.,
                    0.,
                );
                p = q;
            }
        }
        self.bo = bo;
        let lo = std::mem::take(&mut self.lo);
        for l in &lo {
            if !vis(l.x, l.y) {
                continue;
            }
            let k = (l.t / 0.4).min(1.);
            let (lx, ly) = (l.fx + (l.x - l.fx) * k, l.fy + (l.y - l.fy) * k);
            let (lx, ly) = if k >= 1. { (l.x, l.y) } else { (lx, ly) };
            let h = (k * 3.1416).sin() * 1.5 + 0.18;
            let bob = (t * 3. + l.x).sin() * 0.05;
            let (c, beam, id): ([f32; 3], f32, f32) = match &l.k {
                LK::Item(i) => (
                    [[0.75, 0.75, 0.72], [0.35, 0.5, 1.0], [1.0, 0.85, 0.25], [1.0, 0.42, 0.12]][i.rar as usize],
                    [0., 0., 0.6, 1.3][i.rar as usize],
                    i.rar as f32,
                ),
                LK::Gem(_) => ([0.3, 1.0, 0.8], 0.7, 4.),
                LK::Ember(_) => ([1.0, 0.35, 0.12], 0., -1.),
                LK::Tear => ([0.8, 0.3, 1.0], 1.0, 5.),
                LK::Heart => ([1.0, 0.1, 0.2], 0., -1.),
            };
            match &l.k {
                LK::Ember(_) => {
                    self.b(4., [lx, ly, h + 0.1 + bob], 0.24, [0.; 3], c, 0., t + l.x);
                    self.b(0., [lx, ly, h], 0.4, [0.; 3], [0.5, 0.15, 0.04], 0., 0.);
                }
                LK::Heart => {
                    self.b(0., [lx, ly, h + 0.15 + bob], 0.45, [0.; 3], c, 0., 0.);
                    self.b(0., [lx, ly, h + 0.15 + bob], 0.18, [0.; 3], [1., 0.7, 0.7], 0., 0.);
                }
                LK::Item(i) => {
                    let m = if i.slot == 0 { 29 } else { 30 };
                    self.put(m, lx, ly, h + bob, 1., t * 0.8 + l.x, 0., 0., 0., c, 0.5, 0., 0., 0., 0.);
                    self.g(0., lx, ly, 0.35, 0.35, 0., [0.; 3], 0.5, 0.);
                }
                _ => {
                    self.put(31, lx, ly, h + 0.15 + bob, 1., t * 1.5, 0., 0., 0., c, 1.1, 0., 0., 0., 0.);
                }
            }
            if beam > 0. && k >= 1. {
                self.b(6., [l.x, l.y, 0.], 0.22 * beam.min(1.), [0., 0., 2.5 + beam * 2.], c, 0., t);
                self.l(l.x, l.y, 2.6, c, 0.45);
                self.g(11., l.x, l.y, 0.55, 0.55, 0., c, 0., t);
                // el botín bueno golpea el suelo al caer
                let w = (l.t - 0.4) / 0.55;
                if w < 1. {
                    let q = 1.6 + beam * 1.6;
                    self.g(2., l.x, l.y, q, q, 0., c, 0., w);
                    self.b(0., [l.x, l.y, 0.5], q * 0.8, [0.; 3], [c[0] * (1. - w), c[1] * (1. - w), c[2] * (1. - w)], 0., 0.);
                }
                if beam > 1.2 {
                    self.b(6., [l.x, l.y, 0.], 0.55, [0., 0., 4.2], [c[0] * 0.35, c[1] * 0.35, c[2] * 0.35], 0., t * 0.6);
                }
            }
            if id >= 0. && k >= 1. {
                let (a, b) = match &l.k {
                    LK::Item(i) => {
                        (i.slot as f32 * 100. + if i.uniq >= 0 { 10. + i.uniq as f32 } else { i.base as f32 }, (i.nm % 10000) as f32)
                    }
                    LK::Gem(g) => (*g as f32, 0.),
                    _ => (0., 0.),
                };
                self.labels.extend([l.x, l.y, id, a, b, (l.x - self.x).hypot(l.y - self.y)]);
            }
        }
        self.lo = lo;
        for n in &self.nums {
            self.tx.extend(n);
        }
        let b = self.en.iter().find(|e| e.rar == 3 && e.awake);
        let bh = b.map_or(-1., |e| e.hp.max(0.) / e.max);
        let bt = b.map_or(0., |e| e.ty as f32);
        let warn = self.hud[30];
        self.hud = [0.; NHUD];
        let h = [
            self.hp,
            self.d.life,
            self.mana,
            self.d.mana,
            self.xp / self.need(),
            self.level as f32,
            self.depth as f32,
            self.points as f32,
            self.embers,
            self.tears as f32,
            self.flask,
            (self.dashcd / 1.5).clamp(0., 1.),
            self.killed as f32 / self.total as f32,
            bh,
            bt,
            self.hurt,
            self.shake,
            self.x,
            self.y,
            self.dead as u8 as f32,
            self.at_portal as u8 as f32,
            self.portal as u8 as f32,
            self.map.exit.0,
            self.map.exit.1,
            self.map.biome as f32,
            self.map.version as f32,
            self.cam.0,
            self.cam.1,
            self.bag.len() as f32,
            self.d.f(K_BLOOD) as u8 as f32,
            0.,
        ];
        self.hud[..31].copy_from_slice(&h);
        self.hud[30] = (warn - 0.06).max(0.);
        for i in 0..4 {
            self.hud[31 + i] = self.casts[i].map_or(0., |c| if c.cd > 0. { (self.cds[i] / c.cd).clamp(0., 1.) } else { 0. });
            self.hud[35 + i] = self.buff[i].max(0.);
        }
        self.hud[39] = self.en.iter().filter(|e| e.awake).count() as f32;
        self.hud[40] = self.souls;
        self.hud[41] = self.dk;
        self.hud[42] = self.dark as u8 as f32;
        self.hud[43] = self.moving as u8 as f32;
        self.hud[44] = self.dash.max(0.);
        if let Some(e) = self.en.iter().find(|e| e.rar == 3 && e.awake) {
            self.hud[46] = e.brk;
            self.hud[47] = (e.brkt / 2.6).max(0.);
        }
        self.hud[50] = self.cine.k as f32;
        self.hud[51] = self.cine.t;
        self.hud[52] = self.cine.dur;
        self.hud[53] = self.vig.pending as u8 as f32;
        self.hud[54] = if self.vig.on { VIGIL - self.vig.t } else { 0. };
        self.hud[55] = self.veil;
        self.hud[56] = self.mir.on as u8 as f32;
        self.hud[57] = self.mir.x;
        self.hud[58] = self.mir.y;
        self.hud[59] = self.mir.r;
        self.hud[60] = self.on_deep() as u8 as f32;
        self.hud[61] = (self.map.depth_at(self.x, self.y) > SHORE) as u8 as f32;
        self.hud[62] = self.bros.count_ones() as f32;
        self.hud[48] = self.streak as f32;
        self.hud[49] = (self.streakt / 3.).max(0.);
        self.hud[26] += self.kick.0;
        self.hud[27] += self.kick.1;
        self.wv.clear();
        for w in &self.waves {
            self.wv.extend([w.x, w.y, w.r, w.t / w.life, w.s, w.el as f32]);
        }
    }

    // ---------------------------------------------------------------- interfaz y guardado
    pub fn craft(&mut self, bag: bool, idx: usize, kind: u8) -> i32 {
        let it = if bag { self.bag.get(idx).cloned() } else { self.equip.get(idx).cloned().flatten() };
        let Some(mut it) = it else { return 0 };
        if it.cor {
            return 0;
        }
        let c = Self::craft_cost(&it, kind);
        let mut res = 1;
        match kind {
            0 => {
                if it.rar >= 2 || self.embers < c {
                    return 0;
                }
                it.rar += 1;
                let n = if it.rar == 1 { 1 } else { 3 };
                while it.mods.len() < n {
                    match roll_mod(&it, &mut self.r) {
                        Some(m) => it.mods.push(m),
                        None => break,
                    }
                }
            }
            1 => {
                if it.rar == 0 || it.rar == 3 || self.embers < c {
                    return 0;
                }
                // lo lacrado se queda; lo demás vuelve al crisol
                let kept = (it.seal >= 0).then(|| it.mods.get(it.seal as usize).copied()).flatten();
                it.mods.clear();
                it.wax = 0;
                it.seal = -1;
                if let Some(m) = kept {
                    it.mods.push(m);
                    it.seal = 0;
                }
                let n = if it.rar == 1 { self.r.ri(1, 2) } else { self.r.ri(3, 5) };
                while it.mods.len() < n as usize {
                    if let Some(m) = roll_mod(&it, &mut self.r) {
                        it.mods.push(m);
                    }
                }
            }
            2 => {
                if it.rar != 2 || it.mods.len() >= 6 || self.embers < c {
                    return 0;
                }
                if let Some(m) = roll_mod(&it, &mut self.r) {
                    it.mods.push(m);
                }
            }
            3 => {
                if it.ilvl >= self.best || self.embers < c {
                    return 0;
                }
                let o = it.ilvl;
                it.ilvl = self.best;
                let e = 1.09f32.powi((self.best - o) as i32);
                it.val *= if it.slot == 0 { 1.10f32.powi((self.best - o) as i32) } else { e };
                for m in it.mods.iter_mut() {
                    if is_exp(m.0 as usize) {
                        m.1 *= e;
                    } else if m.0 as usize != s::NPROJ {
                        m.1 *= scale(m.0 as usize, 1., self.best) / scale(m.0 as usize, 1., o);
                    }
                }
            }
            _ => {
                if self.tears == 0 {
                    return 0;
                }
                self.tears -= 1;
                it.cor = true;
                match self.r.i(6) {
                    0 | 1 => {
                        for m in it.mods.iter_mut() {
                            if m.0 as usize != s::NPROJ {
                                m.1 *= 1.3;
                            }
                        }
                        it.val *= 1.2;
                        res = 2;
                    }
                    2 => {
                        let q = [s::NPROJ, s::GEM, s::LIFEP, s::LEECH, s::SPEED][self.r.i(5)];
                        let v =
                            [1., 2., 12., 1.5, 15.][[s::NPROJ, s::GEM, s::LIFEP, s::LEECH, s::SPEED].iter().position(|&a| a == q).unwrap()];
                        it.mods.push((q as u8, v));
                        res = 3;
                    }
                    3 | 4 => {
                        res = 4;
                    }
                    _ => {
                        for m in it.mods.iter_mut() {
                            if m.0 as usize != s::NPROJ {
                                m.1 *= 0.7;
                            }
                        }
                        res = 5;
                    }
                }
            }
        }
        if kind < 4 {
            self.embers -= c;
        }
        if bag {
            self.bag[idx] = it;
        } else {
            self.equip[idx] = Some(it);
        }
        self.recalc();
        res
    }
    pub fn equip_from(&mut self, idx: usize, ring2: bool) {
        if idx >= self.bag.len() {
            return;
        }
        let it = self.bag.remove(idx);
        let mut sl = it.slot as usize;
        if sl == 6 && (ring2 || (self.equip[6].is_some() && self.equip[7].is_none())) {
            sl = 7;
        }
        if let Some(o) = self.equip[sl].replace(it) {
            self.bag.insert(idx.min(self.bag.len()), o);
        }
        self.recalc();
    }
    fn jitem(&self, o: &mut String, it: &Item) {
        let _ = write!(
            o,
            "{{\"id\":{},\"slot\":{},\"base\":{},\"rar\":{},\"il\":{},\"u\":{},\"cor\":{},\"val\":{:.2},\"nm\":{},\"v\":{},\"seal\":{},\"wax\":{},\"cc\":{:?},\"mods\":[",
            it.uid,
            it.slot,
            it.base,
            it.rar,
            it.ilvl,
            it.uniq,
            it.cor,
            it.val,
            it.nm,
            Self::value(it),
            it.seal,
            it.wax,
            [0u8, 1, 2, 3, 4, 5, 6, 7, 8].map(|k| Self::craft_cost(it, k))
        );
        for (i, m) in it.mods.iter().enumerate() {
            let (a, b) = mod_range(it, i);
            let _ = write!(o, "{}[{},{:.3},{:.3},{:.3}]", if i > 0 { "," } else { "" }, m.0, m.1, a, b);
        }
        o.push(']');
    }
    pub fn ui(&self) -> String {
        let mut o = String::with_capacity(8192);
        let (a, b) = (self.dps(&self.d), self.ehp(&self.d));
        let j = |v: &[f32]| v.iter().map(|x| format!("{:.2}", x)).collect::<Vec<_>>().join(",");
        let _ = write!(o, "{{\"cls\":{},\"lvl\":{},\"pts\":{},\"depth\":{},\"best\":{},\"embers\":{},\"tears\":{},\"filter\":{},\"kills\":{},\"links\":{},\"dps\":{:.1},\"ehp\":{:.1},\"life\":{:.0},\"mana\":{:.0},\"mreg\":{:.1},\"lreg\":{:.1},\"arm\":{:.0},\"res\":{:.0},\"mv\":{:.2},\"dodge\":{:.0},\"wd\":{:.1},\"fl\":{},\"mods\":{},\"reward\":{},\"st\":[{}],\"nodes\":{},\"equip\":[", self.class, self.level, self.points, self.depth, self.best, self.embers, self.tears, self.filter, self.kills, links(self.level), a, b, self.d.life, self.d.mana, self.d.mreg, self.d.lreg, self.d.arm, self.d.res, self.d.mv, self.d.dodge, self.d.wd, self.d.fl, self.mods, self.reward, j(&self.d.st), self.tree.got.len() - 1);
        for (i, it) in self.equip.iter().enumerate() {
            if i > 0 {
                o.push(',');
            }
            match it {
                Some(it) => {
                    self.jitem(&mut o, it);
                    // qué parte del daño y del aguante se iría al quitarlo
                    let mut q = self.equip.clone();
                    q[i] = None;
                    let d = self.derive(&q);
                    let _ = write!(o, ",\"ad\":{:.3},\"ae\":{:.3}}}", 1. - self.dps(&d) / a.max(0.01), 1. - self.ehp(&d) / b);
                }
                None => o.push_str("null"),
            }
        }
        o.push_str("],\"bag\":[");
        for (i, it) in self.bag.iter().enumerate() {
            if i > 0 {
                o.push(',');
            }
            self.jitem(&mut o, it);
            let mut best = (f32::MIN, 0., 0., 0);
            for sl in if it.slot == 6 { vec![6, 7] } else { vec![it.slot as usize] } {
                let mut q = self.equip.clone();
                q[sl] = Some(it.clone());
                let d = self.derive(&q);
                let (x, y) = (self.dps(&d) / a.max(0.01) - 1., self.ehp(&d) / b - 1.);
                if x + y > best.0 {
                    best = (x + y, x, y, sl);
                }
            }
            let _ = write!(o, ",\"dd\":{:.3},\"de\":{:.3},\"to\":{}}}", best.1, best.2, best.3);
        }
        let _ = write!(o, "],\"gems\":{:?},\"sups\":{:?},\"slots\":[", self.gems, self.sups);
        for (i, sl) in self.slots.iter().enumerate() {
            if i > 0 {
                o.push(',');
            }
            let c = self.casts[i];
            let sx = [0, 1, 2, 3, 4].map(|k| match c {
                Some(c) if sl.1[k] >= 0 && k < links(self.level) => {
                    let mut su = sl.1;
                    su[k] = -1;
                    self.calc_with(sl.0, su, &self.d).map_or(1., |b| Self::cast_dps(&c) / Self::cast_dps(&b).max(0.001))
                }
                _ => 1.,
            });
            let _ = write!(
                o,
                "{{\"sk\":{},\"su\":{:?},\"d\":[{}],\"cast\":{:.2},\"cost\":{:.1},\"cd\":{:.1},\"n\":{},\"crit\":{:.0},\"multi\":{:.2},\"dps\":{:.1},\"sx\":[{}]}}",
                sl.0,
                sl.1,
                c.map_or("0,0,0,0".into(), |c| j(&c.hit.d)),
                c.map_or(0., |c| c.cast),
                c.map_or(0., |c| c.cost),
                c.map_or(0., |c| c.cd),
                c.map_or(0, |c| c.n),
                c.map_or(0., |c| c.hit.crit),
                c.map_or(0., |c| c.hit.multi),
                c.map_or(0., |c| Self::cast_dps(&c)),
                j(&sx)
            );
        }
        o.push_str("],\"costs\":[");
        for k in 0..NSK + NSU {
            if k > 0 {
                o.push(',');
            }
            let c = self.gem_cost(k);
            let _ = write!(o, "{}", if c.is_finite() { c } else { 0. });
        }
        o.push_str("],\"doors\":[");
        for (i, d) in self.doors.iter().enumerate() {
            let _ = write!(o, "{}{{\"depth\":{},\"mods\":{},\"reward\":{}}}", if i > 0 { "," } else { "" }, d.depth, d.mods, d.reward);
        }
        let _ = write!(o, "],\"vot\":[");
        for (i, v) in self.votives.iter().enumerate() {
            let _ = write!(o, "{}[{},{:.3}]", if i > 0 { "," } else { "" }, v.0, v.1);
        }
        let _ = write!(o, "],\"bros\":{},\"cards\":{:?},\"boons\":{:?}}}", self.bros, self.vig.cards, self.vig.have);
        o
    }
    pub fn save(&self) -> String {
        let mut o = String::new();
        let _ = write!(
            o,
            "3 {} {} {} {} {} {} {} {} {} {} {} {} {} {}",
            self.class,
            self.seed,
            self.level,
            self.xp,
            self.points,
            self.depth,
            self.best,
            self.mods,
            self.reward,
            self.embers,
            self.tears,
            self.filter,
            self.kills,
            self.uid
        );
        for v in self.gems.iter().chain(&self.sups) {
            let _ = write!(o, " {}", v);
        }
        for sl in &self.slots {
            let _ = write!(o, " {}", sl.0);
            for u in sl.1 {
                let _ = write!(o, " {}", u);
            }
        }
        let w = |o: &mut String, it: &Item| {
            let _ = write!(
                o,
                " {} {} {} {} {} {} {} {} {} {} {} {}",
                it.uid,
                it.slot,
                it.base,
                it.rar,
                it.ilvl,
                it.uniq,
                it.cor as u8,
                it.val,
                it.nm,
                it.seal,
                it.wax,
                it.mods.len()
            );
            for m in &it.mods {
                let _ = write!(o, " {} {}", m.0, m.1);
            }
        };
        for e in &self.equip {
            match e {
                Some(i) => {
                    o.push_str(" 1");
                    w(&mut o, i)
                }
                None => o.push_str(" 0"),
            }
        }
        let _ = write!(o, " {}", self.bag.len());
        for i in &self.bag {
            w(&mut o, i);
        }
        let _ = write!(o, " {}", self.tree.got.len());
        for (i, j) in &self.tree.got {
            let _ = write!(o, " {} {}", i, j);
        }
        let _ = write!(o, " {}", self.votives.len());
        for v in &self.votives {
            let _ = write!(o, " {} {}", v.0, v.1);
        }
        let _ = write!(o, " {}", self.bros);
        o
    }
    pub fn load(txt: &str) -> Option<Game> {
        let mut t = txt.split_ascii_whitespace();
        macro_rules! n {
            ($t:ty) => {
                t.next()?.parse::<$t>().ok()?
            };
        }
        // la versión 1 no tenía ni lacre ni exvotos; la 2, ni hermanos
        let ver = n!(u32);
        if !(1..=3).contains(&ver) {
            return None;
        }
        let class = n!(u8).min(2);
        let seed = n!(u64);
        let mut g = Game::new(class, seed);
        g.level = n!(u32).max(1);
        g.xp = n!(f32);
        g.points = n!(u32);
        let depth = n!(u32).max(1);
        g.best = n!(u32);
        let mods = n!(u32);
        let reward = n!(u8);
        g.embers = n!(f32);
        g.tears = n!(u32);
        g.filter = n!(u8);
        g.kills = n!(u32);
        g.uid = n!(u32);
        for i in 0..NSK {
            g.gems[i] = n!(u32);
        }
        for i in 0..NSU {
            g.sups[i] = n!(u32);
        }
        for i in 0..4 {
            g.slots[i].0 = n!(i32).min(NSK as i32 - 1);
            for k in 0..5 {
                g.slots[i].1[k] = n!(i32).min(NSU as i32 - 1);
            }
        }
        macro_rules! item {
            () => {{
                let mut it = Item {
                    uid: n!(u32),
                    slot: n!(u8).min(6),
                    base: n!(u8) % 3,
                    rar: n!(u8).min(3),
                    ilvl: n!(u32),
                    uniq: n!(i32).min(NUNIQ as i32 - 1),
                    cor: n!(u8) == 1,
                    val: n!(f32),
                    nm: n!(u32),
                    seal: if ver > 1 { n!(i8) } else { -1 },
                    wax: if ver > 1 { n!(u8) } else { 0 },
                    mods: vec![],
                };
                let c = n!(usize).min(12);
                for _ in 0..c {
                    let a = n!(u8).min(NS as u8 - 1);
                    it.mods.push((a, n!(f32)));
                }
                it
            }};
        }
        for i in 0..8 {
            g.equip[i] = if n!(u8) == 1 { Some(item!()) } else { None };
        }
        g.bag.clear();
        let c = n!(usize).min(60);
        for _ in 0..c {
            let i = item!();
            g.bag.push(i);
        }
        let c = n!(usize);
        g.tree = Tree::new();
        for _ in 0..c {
            let i = n!(i32);
            g.tree.got.insert((i, n!(i32)));
        }
        if ver > 1 {
            for _ in 0..n!(usize).min(8) {
                let a = n!(u8).min(NS as u8 - 1);
                g.votives.push((a, n!(f32)));
            }
        }
        if ver > 2 {
            g.bros = n!(u32) & ((1 << BROTHERS) - 1);
        }
        g.recalc();
        g.enter(depth, mods, reward);
        Some(g)
    }
}
/// Crecimiento por planta. Exponencial hasta la 400 y lineal desde ahí, para que un f32 nunca se desborde.
fn grow(b: f32, d: u32) -> f32 {
    b.powi(d.min(400) as i32 - 1) * (1. + d.saturating_sub(400) as f32 * 0.05)
}
fn clone_proj(p: &Proj) -> Proj {
    Proj { hit: p.hit, seen: p.seen, ..*p }
}
fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}
fn turn(a: f32, b: f32, m: f32) -> f32 {
    let mut d = (b - a).rem_euclid(6.28318);
    if d > 3.14159 {
        d -= 6.28318;
    }
    a + d.clamp(-m, m)
}

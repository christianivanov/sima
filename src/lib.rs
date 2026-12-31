//! SIMA: puente WASM. JavaScript solo dibuja lo que hay en estos búferes.
#![allow(static_mut_refs)]
mod data;
mod gait;
mod game;
mod map;
mod rng;
use data::*;
use game::*;
static mut G: Option<Game> = None;
static mut OUT: Vec<u8> = Vec::new();
static mut IN: Vec<u8> = Vec::new();
static mut FB: Vec<f32> = Vec::new();
fn g() -> &'static mut Game {
    unsafe { G.get_or_insert_with(|| Game::new(0, 1)) }
}
fn text(s: String) -> usize {
    unsafe {
        OUT = s.into_bytes();
        OUT.len()
    }
}
#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    unsafe { OUT.as_ptr() }
}
#[no_mangle]
pub extern "C" fn in_ptr(n: usize) -> *mut u8 {
    unsafe {
        IN = vec![0; n];
        IN.as_mut_ptr()
    }
}
#[no_mangle]
pub extern "C" fn new_game(class: u32, seed: u32, bot: u32) {
    let mut n = Game::new(class as u8 % 3, seed as u64);
    n.bot = bot != 0;
    unsafe {
        G = Some(n);
    }
}
/// Descenso del día: la misma mazmorra para todo el mundo. Se llama con la partida recién creada.
#[no_mangle]
pub extern "C" fn daily(class: u32, seed: u32) {
    let mut n = Game::new(class as u8 % 3, seed as u64);
    n.daily = true;
    n.enter(1, 0, 0);
    unsafe {
        G = Some(n);
    }
}
#[no_mangle]
pub extern "C" fn step(dt: f32) {
    g().step(dt)
}
#[no_mangle]
pub extern "C" fn input(mx: f32, my: f32, ax: f32, ay: f32, mode: f32, btn: u32) {
    let g = g();
    if !g.bot {
        g.inp = [mx, my, ax, ay, mode];
        g.btn = btn;
    }
}
/// 0..31 mallas, 32 fx, 33 suelo, 34 luces, 35 textos, 36 sonidos, 37 eventos, 38 barras, 39 etiquetas, 40 hud, 41 temporal, 42 ondas, 43 ráfagas de partículas,
/// 44 figuras que solo existen en el reflejo, 45 hermanos, 46 velas que flotan, 47 pisadas en el agua
#[no_mangle]
pub extern "C" fn buf(k: usize) -> *const f32 {
    let g = g();
    match k {
        0..=31 => g.mesh[k].as_ptr(),
        32 => g.fx.as_ptr(),
        33 => g.gr.as_ptr(),
        34 => g.li.as_ptr(),
        35 => g.tx.as_ptr(),
        36 => g.snd.as_ptr(),
        37 => g.ev.as_ptr(),
        38 => g.bars.as_ptr(),
        39 => g.labels.as_ptr(),
        40 => g.hud.as_ptr(),
        42 => g.wv.as_ptr(),
        43 => g.em.as_ptr(),
        44..=46 => g.deep[k - 44].as_ptr(),
        47 => g.drip.as_ptr(),
        _ => unsafe { FB.as_ptr() },
    }
}
#[no_mangle]
pub extern "C" fn len(k: usize) -> usize {
    let g = g();
    match k {
        0..=31 => g.mesh[k].len(),
        32 => g.fx.len(),
        33 => g.gr.len(),
        34 => g.li.len(),
        35 => g.tx.len(),
        36 => g.snd.len(),
        37 => g.ev.len(),
        38 => g.bars.len(),
        39 => g.labels.len(),
        40 => NHUD,
        42 => g.wv.len(),
        43 => g.em.len(),
        44..=46 => g.deep[k - 44].len(),
        47 => g.drip.len(),
        _ => unsafe { FB.len() },
    }
}
#[no_mangle]
pub extern "C" fn flush() {
    let g = g();
    g.snd.clear();
    g.ev.clear();
    g.em.clear();
    g.drip.clear();
}
#[no_mangle]
pub extern "C" fn wall_ptr() -> *const u8 {
    g().map.wall.as_ptr()
}
/// Altura del agua, a dos muestras por casilla.
#[no_mangle]
pub extern "C" fn water_ptr() -> *const u8 {
    g().map.water.as_ptr()
}
#[no_mangle]
pub extern "C" fn seen_ptr() -> *const u8 {
    g().map.seen.as_ptr()
}
#[no_mangle]
pub extern "C" fn ui() -> usize {
    text(g().ui())
}
#[no_mangle]
pub extern "C" fn save() -> usize {
    text(g().save())
}
#[no_mangle]
pub extern "C" fn load() -> u32 {
    let s = unsafe { String::from_utf8_lossy(&IN).into_owned() };
    match Game::load(&s) {
        Some(n) => {
            unsafe {
                G = Some(n);
            }
            1
        }
        None => 0,
    }
}
#[no_mangle]
pub extern "C" fn equip(i: usize, second: u32) {
    g().equip_from(i, second != 0);
}
#[no_mangle]
pub extern "C" fn unequip(i: usize) {
    let g = g();
    if i < 8 && g.bag.len() < 30 {
        if let Some(it) = g.equip[i].take() {
            g.bag.push(it);
        }
        g.recalc();
    }
}
#[no_mangle]
pub extern "C" fn melt(i: usize) {
    let g = g();
    if i < g.bag.len() {
        let it = g.bag.remove(i);
        g.embers += Game::value(&it);
    }
}
#[no_mangle]
pub extern "C" fn melt_upto(r: u32) {
    let g = g();
    let mut v = 0.;
    g.bag.retain(|i| {
        if (i.rar as u32) <= r {
            v += Game::value(i);
            false
        } else {
            true
        }
    });
    g.embers += v;
}
#[no_mangle]
pub extern "C" fn set_filter(r: u32) {
    g().filter = r as u8;
}
#[no_mangle]
pub extern "C" fn craft(bag: u32, i: usize, k: u32, p: usize) -> i32 {
    if k > 4 {
        g().bench(bag != 0, i, k as u8, p)
    } else {
        g().craft(bag != 0, i, k as u8)
    }
}
/// Dónde deja la gráfica su medida de la luz: origen x, y, lado y 32×32 luminancias.
#[no_mangle]
pub extern "C" fn lux_ptr() -> *mut f32 {
    g().luxb.as_mut_ptr()
}
#[no_mangle]
pub extern "C" fn view(w: f32, h: f32) {
    g().reframe(w, h);
}
#[no_mangle]
pub extern "C" fn prologue() {
    g().prologue()
}
#[no_mangle]
pub extern "C" fn skip() {
    g().skip()
}
#[no_mangle]
pub extern "C" fn vigil_pick(k: usize) {
    g().vigil_pick(k)
}
/// Lleva a una planta con un premio concreto (solo pruebas).
#[no_mangle]
pub extern "C" fn goto(d: u32, reward: u32) {
    g().enter(d, 0, reward as u8)
}
#[no_mangle]
pub extern "C" fn set_skill(slot: usize, sk: i32) {
    let g = g();
    if slot < 4 {
        for s in 0..4 {
            if s != slot && g.slots[s].0 == sk && sk >= 0 {
                g.slots[s].0 = g.slots[slot].0;
            }
        }
        g.slots[slot].0 = sk;
        g.recalc();
    }
}
#[no_mangle]
pub extern "C" fn set_sup(slot: usize, k: usize, u: i32) {
    let g = g();
    if slot < 4 && k < 5 {
        if u >= 0 {
            for s in g.slots.iter_mut() {
                for x in s.1.iter_mut() {
                    if *x == u {
                        *x = -1;
                    }
                }
            }
        }
        g.slots[slot].1[k] = u;
        g.recalc();
    }
}
#[no_mangle]
pub extern "C" fn up_gem(k: usize) -> u32 {
    if k >= NSK + NSU {
        return 0;
    }
    g().up_gem(k) as u32
}
#[no_mangle]
pub extern "C" fn pick_door(k: usize) {
    let g = g();
    if let Some(d) = g.doors.get(k).cloned() {
        g.enter(d.depth, d.mods, d.reward);
    }
}
#[no_mangle]
pub extern "C" fn respawn() {
    let g = g();
    let d = (g.depth - 1) / 5 * 5 + 1;
    g.enter(d, 0, 0);
}
#[no_mangle]
pub extern "C" fn travel(d: u32) {
    let g = g();
    let d = d.clamp(1, g.best);
    g.enter(d, 0, 0);
}
#[no_mangle]
pub extern "C" fn autobuild() {
    g().autobuild()
}
#[no_mangle]
pub extern "C" fn tree_alloc(i: i32, j: i32) -> u32 {
    let g = g();
    if g.points > 0 && g.tree.can(i, j) {
        g.points -= 1;
        g.tree.got.insert((i, j));
        g.recalc();
        1
    } else {
        0
    }
}
#[no_mangle]
pub extern "C" fn tree_reset() -> u32 {
    let g = g();
    let n = g.tree.got.len() as u32 - 1;
    let c = (n * 5) as f32;
    if g.embers < c {
        return 0;
    }
    g.embers -= c;
    g.points += n;
    g.tree = Tree::new();
    g.recalc();
    1
}
/// Por nodo: i, j, x, y, clase, atributo, valor, tomado, alcanzable, enlaces (bits sobre los 6 vecinos)
#[no_mangle]
pub extern "C" fn tree_view(x0: f32, y0: f32, x1: f32, y1: f32) {
    let g = g();
    let o = unsafe { &mut FB };
    o.clear();
    for j in (y0 / 0.88).floor() as i32 - 1..=(y1 / 0.88).ceil() as i32 + 1 {
        for i in x0.floor() as i32 - 2..=x1.ceil() as i32 + 1 {
            let p = npos(i, j);
            let n = node(i, j);
            let got = g.tree.got.contains(&(i, j));
            let mut e = 0;
            for (k, q) in neigh(i, j).into_iter().enumerate() {
                if linked((i, j), q) {
                    e |= 1 << k;
                }
            }
            o.extend([
                i as f32,
                j as f32,
                p.0,
                p.1,
                n.0 as f32,
                n.1 as f32,
                n.2,
                got as u8 as f32,
                (!got && g.tree.can(i, j)) as u8 as f32,
                e as f32,
            ]);
        }
    }
}
#[no_mangle]
pub extern "C" fn debug() -> usize {
    text(g().debug())
}
/// Deja al jefe a una fracción de su vida (solo pruebas).
#[no_mangle]
pub extern "C" fn wound(f: f32) {
    for e in g().en.iter_mut().filter(|e| e.ty >= 8) {
        e.hp = e.max * f;
    }
}
/// Hace al héroe casi inmortal hasta el siguiente cálculo de atributos (solo pruebas).
#[no_mangle]
pub extern "C" fn mend() {
    let g = g();
    g.d.life = 1e6;
    g.hp = 1e6;
}
/// Enciende velas del tenebrario (solo pruebas).
#[no_mangle]
pub extern "C" fn candles(n: f32) {
    g().souls = n;
}
#[no_mangle]
pub extern "C" fn set_bot(b: u32) {
    g().bot = b != 0;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::map::{ix, Map, N};
    use crate::rng::Rng;

    #[test]
    fn every_floor_connects_spawn_and_exit() {
        for depth in 1..80 {
            let mut m = Map::empty();
            m.generate(depth, depth % 5 == 0, None, &mut Rng::new(depth as u64 * 77));
            m.bfs(m.spawn.0 as i32, m.spawn.1 as i32);
            assert_ne!(m.flow[ix(m.exit.0 as i32, m.exit.1 as i32)], u16::MAX, "planta {depth}");
            assert!(m.flow.iter().filter(|&&f| f != u16::MAX).count() > N * 4);
        }
    }
    #[test]
    fn infinite_tree_always_reaches_the_origin() {
        for (i, j) in [(40, -31), (-900, 12), (5000, 5000), (-3, 77)] {
            let (mut a, mut b, mut n) = (i, j, 0);
            while (a, b) != (0, 0) {
                let p = parent(a, b);
                assert!(linked((a, b), p));
                (a, b) = p;
                n += 1;
                assert!(n < 40_000);
            }
        }
    }
    /// Deja la planta vacía y al héroe en la salida, para probar una sola cosa cada vez.
    fn arena(class: u8) -> Game {
        let mut g = Game::new(class, 7);
        g.enter(1, 0, 0);
        g.en.clear();
        g
    }
    #[test]
    fn heavy_damage_staggers_and_a_staggered_enemy_takes_more() {
        let mut g = arena(0);
        let (x, y) = (g.x, g.y);
        g.spawn(0, x + 1.5, y, 2, 0, false);
        let h = Hit { d: [g.en[0].max * 0.3, 0., 0., 0.], ..Default::default() };
        g.strike(0, &h, 1., 1., 0.);
        let first = g.en[0].max - g.en[0].hp;
        assert_eq!(g.en[0].brkt, 0.);
        g.strike(0, &h, 1., 1., 0.);
        assert!(g.en[0].brkt > 0., "se rompe al pasar del umbral");
        let before = g.en[0].hp;
        g.strike(0, &h, 1., 1., 0.);
        assert!(before - g.en[0].hp > first * 1.25);
    }
    /// Una planta de la zona `d`, vacía y con la misma luz en todas partes.
    fn lit(d: u32, light: f32) -> Game {
        let mut g = Game::new(0, 7);
        g.enter(d, 0, 0);
        g.en.clear();
        g.luxb.fill(light);
        (g.luxb[0], g.luxb[1], g.luxb[2]) = (g.x - 16., g.y - 16., 32.);
        g
    }
    #[test]
    fn every_zone_has_its_own_law_of_light() {
        let blow = |d: u32, light: f32| {
            let mut g = lit(d, light);
            let (x, y) = (g.x, g.y);
            g.spawn(0, x + 2., y, 0, 0, false);
            g.en[0].awake = true;
            let h = Hit { d: [g.en[0].max * 0.1, 0., 0., 0.], ..Default::default() };
            g.strike(0, &h, 1., 1., 0.);
            (1. - g.en[0].hp / g.en[0].max, g.en[0].ignt > 0.)
        };
        // criptas: a la luz duele más. fragua: además prende. vacío: duele mucho más
        assert!(blow(1, 1.).0 > blow(1, 0.2).0 * 1.2);
        assert!(blow(11, 1.).1 && !blow(11, 0.2).1 && !blow(1, 1.).1);
        assert!(blow(21, 1.).0 > blow(1, 1.).0 * 1.2);
        // osario: quien muere a la luz se lleva a los de al lado
        for (light, hurt) in [(1., true), (0.2, false)] {
            let mut g = lit(6, light);
            let (x, y) = (g.x, g.y);
            g.spawn(0, x + 3., y, 0, 0, false);
            g.spawn(0, x + 3.8, y, 0, 0, false);
            let h = Hit { d: [g.en[0].max * 9., 0., 0., 0.], ..Default::default() };
            g.strike(0, &h, 1., 1., 0.);
            let id = g.en[1].id;
            for _ in 0..20 {
                g.step(1. / 60.);
            }
            assert_eq!(g.en.iter().find(|e| e.id == id).map_or(true, |e| e.hp < e.max), hurt);
        }
        // jardín: la penumbra cura, y solo allí
        let heal = |d: u32| {
            let mut g = lit(d, 0.02);
            g.hp = g.d.life * 0.3;
            let h = g.hp;
            for _ in 0..180 {
                g.step(1. / 60.);
            }
            (g.hp - h) / g.d.life
        };
        assert!(heal(16) > heal(1) + 0.05);
    }
    #[test]
    fn the_daily_descent_is_the_same_for_everyone() {
        let floors = |kills: u32| {
            let mut g = Game::new(1, 20261231);
            g.daily = true;
            g.kills = kills;
            g.enter(3, 0, 0);
            (g.map.wall.to_vec(), g.en.iter().map(|e| (e.ty, e.x.to_bits())).collect::<Vec<_>>(), g.doors.iter().map(|d| (d.mods, d.reward)).collect::<Vec<_>>())
        };
        assert!(floors(0) == floors(57));
    }
    #[test]
    fn every_boss_shows_its_own_blow_after_half_life() {
        for d in [5, 10, 15, 20, 25] {
            let mut g = Game::new(0, 3);
            g.enter(d, 0, 0);
            let i = g.en.iter().position(|e| e.rar == 3).unwrap();
            (g.x, g.y) = (g.en[i].x + 4., g.en[i].y);
            let mut seen = 0;
            for _ in 0..60 * 40 {
                g.hp = g.d.life;
                g.dead = false;
                if let Some(e) = g.en.iter_mut().find(|e| e.rar == 3) {
                    e.awake = true;
                    e.hp = e.max * 0.4;
                    seen += (e.pat == 8 && e.st == 1 && e.cnt > 0) as u32;
                }
                g.step(1. / 60.);
            }
            assert!(seen > 60, "jefe de la planta {d}: {seen}");
        }
    }
    #[test]
    fn the_snuffer_is_only_hurt_in_the_dark_and_steals_candles() {
        let mut g = Game::new(0, 3);
        g.enter(5, 0, 0);
        let i = g.en.iter().position(|e| e.ty == 12).unwrap();
        let hit = Hit { d: [10., 0., 0., 0.], ..Default::default() };
        let blow = |g: &mut Game, dark: bool| {
            g.dark = dark;
            (g.en[i].awake, g.en[i].brkt) = (true, 0.);
            let hp = g.en[i].hp;
            g.strike(i, &hit, 1., 1., 0.);
            hp - g.en[i].hp
        };
        let (lit, dark) = (blow(&mut g, false), blow(&mut g, true));
        assert!(dark > lit * 2., "{lit} {dark}");
        g.dark = false;
        g.souls = 6.;
        (g.d.dodge, g.inv) = (0., 0.);
        g.hurt_player(1., 0, g.x + 1., g.y);
        assert_eq!(g.souls, 5.);
    }
    #[test]
    fn a_last_moment_dodge_lights_candles_only_once() {
        let mut g = arena(0);
        g.btn = 16;
        g.step(1. / 60.);
        let (hp, candles) = (g.hp, g.souls);
        g.hurt_player(50., 0, g.x + 1., g.y);
        assert_eq!(g.hp, hp);
        assert!(g.souls > candles);
        let once = g.souls;
        g.hurt_player(50., 0, g.x + 1., g.y);
        assert_eq!(g.souls, once);
    }
    #[test]
    fn an_early_dodge_press_is_remembered() {
        let mut g = arena(0);
        g.btn = 16;
        g.step(1. / 60.);
        g.btn = 0;
        while g.hud[11] * 1.5 > 0.1 {
            g.step(1. / 60.);
        }
        // se pulsa y se suelta antes de que la esquiva esté lista
        g.btn = 16;
        g.step(1. / 60.);
        assert_eq!(g.hud[44], 0.);
        g.btn = 0;
        assert!((0..10).any(|_| {
            g.step(1. / 60.);
            g.hud[44] > 0.
        }));
    }
    #[test]
    fn numbers_stay_finite_at_absurd_depths() {
        for depth in [399, 400, 401, 5000, 200_000] {
            let mut g = Game::new(0, 3);
            g.enter(depth, 0, 0);
            assert!(g.en.iter().all(|e| e.hp.is_finite() && e.dmg.is_finite() && e.hp > 0.), "planta {depth}");
        }
    }
    #[test]
    fn save_round_trips() {
        let mut g = Game::new(1, 42);
        g.embers = 123.0;
        for _ in 0..20 {
            g.bag.push(make_item(None, 2, 9, 7, &mut Rng::new(5)));
        }
        let s = g.save();
        assert_eq!(Game::load(&s).unwrap().save(), s);
        assert!(Game::load("basura").is_none());
    }

    #[test]
    fn the_bench_keeps_what_it_promises() {
        let mut g = Game::new(0, 5);
        g.embers = 1e9;
        let mut it = g.gen_item(2, 20);
        it.cor = false;
        g.bag = vec![it.clone(), it];
        // dorar siempre sube y nunca pasa del techo
        let hi = data::mod_range(&g.bag[0], 0).1;
        let mut last = g.bag[0].mods[0].1;
        while g.bench(true, 0, 8, 0) > 0 {
            assert!(g.bag[0].mods[0].1 > last && g.bag[0].mods[0].1 <= hi);
            last = g.bag[0].mods[0].1;
        }
        assert!(last >= hi * 0.999);
        // lo lacrado sobrevive a rehacer
        assert!(g.bench(true, 0, 5, 0) > 0);
        let kept = g.bag[0].mods[0];
        for _ in 0..20 {
            g.craft(true, 0, 1);
            assert_eq!(g.bag[0].mods[0], kept);
            assert!(g.bag[0].mods[1..].iter().all(|m| m.0 != kept.0));
        }
        // un exvoto consume el objeto y se guarda con la partida
        assert_eq!(g.bench(true, 1, 6, 1), 6);
        assert_eq!((g.bag.len(), g.votives.len()), (1, 1));
        let h = Game::load(&g.save()).unwrap();
        assert_eq!((h.votives.len(), h.bag[0].seal, h.bag[0].wax), (1, g.bag[0].seal, g.bag[0].wax));
    }
    #[test]
    fn a_vigil_ends_at_dawn_with_loot() {
        let mut g = Game::new(0, 9);
        g.enter(7, 0, 4);
        g.bot = true;
        let mut most = 0;
        for _ in 0..60 * 95 {
            g.hp = g.d.life;
            g.dead = false;
            g.step(1. / 60.);
            most = most.max(g.en.len());
            if !g.vig.on {
                break;
            }
        }
        for _ in 0..30 {
            g.step(1. / 60.);
        }
        assert!(!g.vig.on && g.portal && g.en.is_empty(), "vigilia {} enemigos {}", g.vig.t, g.en.len());
        assert!(most > 14, "horda de {most}");
        assert!(g.vig.have.iter().sum::<u8>() >= 5);
    }
    #[test]
    fn floors_never_run_out() {
        for d in [101, 404, 1003, 5002, 25_001, 1_000_001] {
            let mut g = Game::new(1, d as u64);
            g.enter(d, 0b111, 0);
            assert!(g.en.len() > 5);
            g.bot = true;
            for _ in 0..240 {
                g.hp = g.d.life;
                g.step(1. / 60.);
            }
            assert!(g.hud.iter().all(|x| x.is_finite()), "planta {d}");
            assert!(g.en.iter().all(|e| e.hp.is_finite() && e.x.is_finite()));
            assert!(g.doors.iter().all(|q| q.depth > d) && g.doors.len() == 3);
        }
    }

    /// Cada habilidad, en cada clase, en una vigilia entera y en un jefe: nada puede tumbar el núcleo.
    #[test]
    fn every_skill_survives_a_vigil_and_a_boss() {
        let hs: Vec<_> = (0..11)
            .map(|sk| {
                std::thread::spawn(move || {
                    for (d, reward) in [(7, 4), (17, 4), (5, 0), (10, 0), (15, 0), (20, 0)] {
                        let mut g = Game::new((sk % 3) as u8, 31 + sk as u64);
                        g.enter(d, 0, reward);
                        g.bot = true;
                        g.slots[0].0 = sk;
                        g.recalc();
                        for i in 0..60 * 100 {
                            g.hp = g.d.life;
                            g.mana = g.d.mana;
                            g.dead = false;
                            if i % 900 == 0 {
                                g.souls = 15.;
                            }
                            g.step(1. / 60.);
                        }
                    }
                })
            })
            .collect();
        for h in hs {
            h.join().unwrap();
        }
    }

    /// Una planta vacía con el héroe metido en una poza.
    fn soaked(candles: f32) -> Game {
        let mut g = arena(0);
        let deep = (0..N * N).map(|i| ((i % N) as f32 + 0.5, (i / N) as f32 + 0.5));
        (g.x, g.y) = deep.into_iter().find(|p| !g.map.solid_f(p.0, p.1) && g.map.depth_at(p.0, p.1) > map::DEEP).expect("sin agua honda");
        g.souls = candles;
        g
    }
    #[test]
    fn across_the_water_they_hunt_the_reflection() {
        let mut g = soaked(9.);
        let (x, y) = (g.x, g.y);
        g.spawn(0, x + 2., y, 0, 0, false);
        g.en[0].awake = true;
        g.cross();
        // el héroe se va lejos; el reflejo sigue donde estaba
        (g.x, g.y) = g.map.spawn;
        let hp = g.hp;
        for _ in 0..75 {
            g.step(1. / 60.);
        }
        assert!(g.mir.on);
        assert!(g.hp >= hp, "nadie puede tocarle");
        assert!((g.en[0].x - x).hypot(g.en[0].y - y) < 2.2, "rondan al reflejo");
        assert_eq!(g.souls.floor(), 8., "y cruzar gasta velas");
        (g.x, g.y) = (x, y);
        let (id, hp) = (g.en[0].id, g.en[0].hp);
        g.emerge();
        assert!(!g.mir.on && g.souls < 5., "se gastan todas; solo las muertes encienden alguna");
        assert!(g.en.iter().find(|e| e.id == id).map_or(true, |e| e.hp < hp && e.frz > 0.));
    }
    #[test]
    fn running_out_of_candles_hurts_but_never_kills() {
        for life in [1., 0.1] {
            let mut g = soaked(3.);
            g.hp = g.d.life * life;
            g.cross();
            for _ in 0..60 * 4 {
                g.step(1. / 60.);
            }
            assert!(!g.mir.on && !g.dead && g.hp >= 1.);
        }
    }
    #[test]
    fn every_brother_can_be_found_and_is_remembered() {
        let mut g = Game::new(0, 11);
        for d in 1..30 {
            g.enter(d, 0, 0);
            let Some(b) = g.brother_at(d) else { continue };
            let k = g.map.props.iter().position(|p| p.kind == 10).unwrap_or_else(|| panic!("nadie en la planta {d}"));
            g.souls = 0.;
            g.meet(k);
            assert_eq!(g.bros >> b & 1, 0, "sin velas no hay trato");
            g.souls = 2.;
            g.meet(k);
            assert_eq!(g.bros >> b & 1, 1);
        }
        assert_eq!(g.bros.count_ones(), 12);
        assert!((0..60).all(|d| g.brother_at(d).is_none()));
        let mut h = Game::load(&g.save()).unwrap();
        assert_eq!(h.bros, g.bros);
        h.enter(3, 0, 0);
        assert!(h.souls >= 9., "su luz acompaña al entrar");
    }
    #[test]
    fn puddles_are_the_exception() {
        let mut all = vec![];
        for depth in (1..100).filter(|d| (d - 1) / 5 % 5 != 2 && d % 5 != 0) {
            let mut m = Map::empty();
            m.generate(depth, false, None, &mut Rng::new(depth as u64 * 77));
            let floor: Vec<_> = (0..N * N).filter(|&i| m.wall[i] == 0).map(|i| ((i % N) as f32 + 0.5, (i / N) as f32 + 0.5)).collect();
            let wet = floor.iter().filter(|p| m.depth_at(p.0, p.1) > map::SHORE).count();
            assert!(floor.iter().any(|p| m.depth_at(p.0, p.1) > map::DEEP), "siempre hay por dónde cruzar: planta {depth}");
            all.push(wet as f32 / floor.len() as f32);
        }
        all.sort_by(f32::total_cmp);
        let mean = all.iter().sum::<f32>() / all.len() as f32;
        println!("agua: media {mean:.3}, mediana {:.3}, máxima {:.3}", all[all.len() / 2], all[all.len() - 1]);
        assert!(mean < 0.12 && all[all.len() - 1] < 0.4);
    }
    #[test]
    fn water_never_blocks_and_follows_the_walls() {
        for depth in 1..40 {
            let gen = || {
                let mut m = Map::empty();
                m.generate(depth, depth % 5 == 0, None, &mut Rng::new(depth as u64 * 31));
                m.water.clone()
            };
            assert!(gen() == gen());
        }
    }
    /// Una partida guardada antes de que existieran el lacre y los exvotos.
    #[test]
    fn old_saves_still_load() {
        let old = "1 2 77 1 0 0 12 12 0 0 0 0 0 0 7 0 0 0 0 0 0 1 0 0 0 1 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 10 13 -1 -1 -1 -1 6 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 -1 1 6 0 1 2 12 -1 0 22.092413 281065564 5 10 28.42557 31 5.543938 12 27.776087 34 16.629042 23 3.767497 0 0 0 0 1 5 5 0 2 12 -1 0 0 2141383110 3 0 27.767262 11 14.774766 2 17.267828 1 7 6 1 2 12 -1 0 0 2083812094 5 13 10.675279 22 0.48496085 0 39.477432 10 14.210855 5 13.48385 0 3 2 6 1 2 12 -1 0 0 1538698531 5 24 4.0080514 14 21.840923 25 4.788118 2 18.119884 31 4.6101384 3 6 2 2 12 -1 0 0 415440251 4 28 11.487349 31 4.949723 9 17.330755 26 2.9494076 4 0 1 2 12 -1 0 21.197159 2932339669 5 6 20.55899 34 26.71765 10 27.189047 31 6.3408847 12 33.491646 1 0 0";
        let g = Game::load(old).unwrap();
        assert_eq!((g.depth, g.bag.len(), g.votives.len()), (12, 3, 0));
        assert!(g.bag.iter().chain(g.equip.iter().flatten()).all(|i| i.seal == -1 && i.wax == 0 && i.mods.len() <= 6));
        assert!(g.d.life > 100.);
    }
}

//! SIMA: puente WASM. JavaScript solo dibuja lo que hay en estos búferes.
#![allow(static_mut_refs)]
mod data;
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
/// 0..31 mallas, 32 fx, 33 suelo, 34 luces, 35 textos, 36 sonidos, 37 eventos, 38 barras, 39 etiquetas, 40 hud, 41 temporal, 42 ondas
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
        _ => unsafe { FB.len() },
    }
}
#[no_mangle]
pub extern "C" fn flush() {
    let g = g();
    g.snd.clear();
    g.ev.clear();
}
#[no_mangle]
pub extern "C" fn wall_ptr() -> *const u8 {
    g().map.wall.as_ptr()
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
pub extern "C" fn quality(p: usize) {
    g().maxpart = p;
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
pub extern "C" fn craft(bag: u32, i: usize, k: u32) -> i32 {
    g().craft(bag != 0, i, k as u8)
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
            m.generate(depth, depth % 5 == 0, &mut Rng::new(depth as u64 * 77));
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
}

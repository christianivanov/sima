// Juega solo miles de fotogramas para vigilar el equilibrio: node tools/bot.mjs [clase] [plantas]
import fs from 'fs';
const w = (
  await WebAssembly.instantiate(fs.readFileSync(new URL(process.env.W || '../target/wasm32-unknown-unknown/release/sima.wasm', import.meta.url)), {})
).instance.exports;
const cls = [0, 1, 2].filter((c) => process.argv[2] === undefined || +process.argv[2] === c || process.argv[2] === 'all'),
  max = +(process.argv[3] || 20);
const hud = () => new Float32Array(w.memory.buffer, w.buf(40), 40);
const ui = () => {
  const n = w.ui();
  return JSON.parse(new TextDecoder().decode(new Uint8Array(w.memory.buffer, w.out_ptr(), n)));
};
for (const c of cls) {
  w.new_game(c, 1234 + c * 7, 1);
  let deaths = 0,
    tot = 0,
    t0 = performance.now(),
    worst = 0,
    died = {};
  for (let f = 0; f < max;) {
    let t = 0,
      dead = 0,
      mn = 1;
    const d0 = hud()[6];
    while (t < 420) {
      const a = performance.now();
      w.step(1 / 60);
      worst = Math.max(worst, performance.now() - a);
      w.flush();
      t += 1 / 60;
      const h = hud();
      mn = Math.min(mn, h[0] / h[1]);
      if (h[19]) {
        dead = 1;
        break;
      }
      if (h[20] && (h[12] >= 0.85 || d0 % 5 == 0)) break;
    }
    if (t >= 419) {
      for (let i = 0; i < 3; i++) {
        const n = w.debug();
        console.log(new TextDecoder().decode(new Uint8Array(w.memory.buffer, w.out_ptr(), n)));
        for (let k = 0; k < 20; k++) w.step(1 / 60);
      }
    }
    const h = hud();
    tot += t;
    w.autobuild();
    const u = ui();
    if (dead) {
      deaths++;
      died[d0] = (died[d0] || 0) + 1;
      if (deaths > 60) {
        console.log('ATASCO en', d0);
        break;
      }
      w.respawn();
    } else {
      f++;
      if (d0 % 5 == 0 || d0 < 4 || t >= 419)
        console.log(
          `c${c} p${d0} ${t.toFixed(0)}s nv${u.lvl} dps${u.dps.toFixed(0)} vida${u.life} ehp${u.ehp.toFixed(0)} muertos ${(h[12] * 100).toFixed(0)}% minvida ${(mn * 100).toFixed(0)}% gemas ${u.gems.filter(Boolean).length + u.sups.filter(Boolean).length} lagr ${u.tears}`,
        );
      w.pick_door(0);
    }
  }
  console.log(
    `clase ${c}: muertes ${deaths} ${JSON.stringify(died)} tiempo ${(tot / 60).toFixed(1)}min peor frame ${worst.toFixed(1)}ms cpu ${((performance.now() - t0) / tot).toFixed(2)}ms/s`,
  );
}
const n = w.save();
const s = new Uint8Array(w.memory.buffer, w.out_ptr(), n).slice();
new Uint8Array(w.memory.buffer, w.in_ptr(n), n).set(s);
console.log('guardado', n, 'bytes, carga', w.load());

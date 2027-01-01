// Sonido sintetizado en vivo, sin un solo archivo.
//  · Efectos: se modelan una vez (modos resonantes, granos, formantes) y se guardan en búferes con variaciones.
//  · Música: variaciones sin fin sobre La Folía, el bajo ostinato ibérico del XVII, con guitarra pulsada,
//    viola, clave, órgano, coro y percusión. La intensidad sigue al combate.
'use strict';
const SND = (() => {
  const TAU = Math.PI * 2,
    on = { sfx: 1, mus: 1 };
  let ac,
    SR = 44100,
    out,
    sfx,
    low,
    mus,
    amb,
    rev,
    revM,
    duck,
    far,
    bed,
    revS,
    choirIn,
    organW,
    bank = {},
    pluck = {},
    last = {},
    noiseB;
  const R = (a, b) => a + Math.random() * (b - a),
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ────────────────────────────── taller de sonidos (Float32Array)
  const buf = (s) => new Float32Array(Math.ceil(s * SR));
  const add = (d, s, at = 0, g = 1) => {
    const o = Math.floor(at * SR);
    for (let i = 0, n = Math.min(s.length, d.length - o); i < n; i++) d[o + i] += s[i] * g;
    return d;
  };
  // filtro de estado variable; f puede ser una curva en el tiempo
  function filt(b, type, f, q = 0.7) {
    let a = 0,
      c = 0;
    const fn = typeof f === 'function',
      k = 1 / q;
    let g = 0;
    for (let i = 0; i < b.length; i++) {
      if (!(i & 15)) g = Math.tan(Math.PI * Math.min(0.45, (fn ? f(i / SR) : f) / SR));
      const h = 1 / (1 + g * (g + k)),
        v3 = b[i] - c,
        v1 = h * a + h * g * v3,
        v2 = c + g * h * a + g * g * h * v3;
      a = 2 * v1 - a;
      c = 2 * v2 - c;
      b[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : b[i] - k * v1 - v2;
    }
    return b;
  }
  const env = (b, f) => {
    for (let i = 0; i < b.length; i++) b[i] *= f(i / SR);
    return b;
  };
  const noise = (s) => {
    const b = buf(s);
    for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
    return b;
  };
  const dec = (k) => (t) => Math.exp(-t * k);
  const hit = (a, k) => (t) => (t < a ? t / a : Math.exp(-(t - a) * k));
  const swell =
    (s, p = 0.5) =>
    (t) => {
      const x = t / s;
      return x < p ? Math.pow(x / p, 1.6) : Math.pow(Math.max(0, 1 - (x - p) / (1 - p)), 1.5);
    };
  // cuerpo resonante: suma de modos [frecuencia, caída, amplitud]
  function modal(s, modes, at = 0.0008) {
    const b = buf(s);
    for (const [f, k, a] of modes) {
      if (f > SR * 0.45) continue;
      const w = (TAU * f) / SR,
        r = Math.exp(-k / SR),
        c = 2 * r * Math.cos(w),
        d = r * r;
      let y1 = Math.sin(w) * a,
        y2 = 0;
      for (let i = 0; i < b.length; i++) {
        b[i] += y1;
        const y = c * y1 - d * y2;
        y2 = y1;
        y1 = y;
      }
    }
    const n = at * SR;
    for (let i = 0; i < n; i++) b[i] *= i / n;
    return b;
  }
  const sweep = (s, f0, f1, k, p = 1) => {
    const b = buf(s);
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / SR,
        x = Math.pow(Math.min(1, t / s), p);
      ph += (TAU * f0 * Math.pow(f1 / f0, x)) / SR;
      b[i] = Math.sin(ph) * Math.exp(-t * k) * Math.min(1, t * 700);
    }
    return b;
  };
  const drive = (b, k) => {
    for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k);
    return b;
  };
  const norm = (b, p = 0.9) => {
    let m = 1e-6;
    for (const v of b) m = Math.max(m, Math.abs(v));
    for (let i = 0; i < b.length; i++) b[i] *= p / m;
    const f = Math.min(b.length, SR * 0.012);
    for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f;
    return b;
  };
  const stone = (f, s = 0.12) =>
    modal(s, [
      [f, R(38, 60), 1],
      [f * R(1.5, 1.7), 70, 0.6],
      [f * R(2.3, 2.7), 95, 0.4],
      [f * R(3.4, 4.1), 130, 0.25],
    ]);
  const bone = (f) =>
    modal(0.09, [
      [f, 75, 1],
      [f * 2.71, 110, 0.55],
      [f * 5.1, 160, 0.3],
    ]);
  const metal = (f, s, k = 9) =>
    modal(
      s,
      [1, 1.483, 1.932, 2.546, 2.97, 3.77, 4.62, 5.81].map((m, i) => [f * m * R(0.99, 1.01), k * (1 + i * 0.5), 1 / (1 + i * 0.55)]),
    );
  const bell = (f, s, k = 1.1) =>
    modal(
      s,
      [
        [0.5, 0.6, 0.55],
        [1, 1, 0.9],
        [1.19, 1.5, 0.6],
        [1.5, 1.9, 0.4],
        [2, 2.2, 0.75],
        [2.52, 3.4, 0.3],
        [2.67, 3.9, 0.3],
        [3.01, 4.5, 0.25],
        [4.17, 7, 0.16],
        [5.43, 9, 0.1],
      ].map(([m, d, a]) => [f * m, k * d, a]),
      0.002,
    );
  const glass = (n, a, b, s, k) => {
    const d = buf(s);
    for (let i = 0; i < n; i++)
      add(
        d,
        modal(s * 0.7, [
          [R(a, b), R(k, k * 2.4), 1],
          [R(a, b) * 1.6, k * 2.6, 0.4],
        ]),
        Math.pow(Math.random(), 1.6) * s * 0.35,
        R(0.25, 1),
      );
    return d;
  };
  const grains = (s, n, f, spread = 0.7, pow = 1.4) => {
    const d = buf(s);
    for (let i = 0; i < n; i++) add(d, f(i), Math.pow(Math.random(), pow) * s * spread, R(0.25, 1));
    return d;
  };
  // garganta: diente de sierra con temblor y formantes
  function voice(s, f, forms, { breath = 0.2, rough = 0, e } = {}) {
    const src = buf(s);
    let ph = 0,
      jit = 0;
    for (let i = 0; i < src.length; i++) {
      const t = i / SR;
      if (!(i % 90)) jit = R(-1, 1) * rough;
      ph += (f(t) * (1 + jit)) / SR;
      src[i] = (2 * (ph % 1) - 1) * (rough ? 0.65 + 0.35 * Math.sin(ph * TAU * 0.5) : 1) + R(-1, 1) * breath;
    }
    const d = buf(s);
    for (const [ff, q, g] of forms) add(d, filt(src.slice(), 'bp', ff, q), 0, g);
    return env(d, e || swell(s, 0.25));
  }
  const thump = (f, k = 16, s = 0.35) => sweep(s, f, f * 0.42, k, 0.4);
  const crackle = (s, n) => grains(s, n, () => env(filt(noise(0.012), 'bp', R(1800, 6500), 2), dec(420)), 0.95, 1);

  // el ataque de un sonido: un clic con banda, lo que hace que un golpe «pegue»
  const snap = (f, k) => env(filt(noise(0.045), 'bp', f * R(0.9, 1.1), 0.7), dec(k));
  // temblor irregular, como el aire dentro de una llama
  const flutter = (b, hz, d, e) => {
    let v = 1,
      w = 1;
    const n = Math.floor(SR / hz);
    for (let i = 0; i < b.length; i++) {
      if (!(i % n)) w = 1 - Math.random() * d;
      v += (w - v) * 0.0016;
      b[i] *= v * e(i / SR);
    }
    return b;
  };

  // ruido con caída de 3 dB por octava: suena a aire y a tierra, no a televisor sin señal
  const pink = (s) => {
    const b = buf(s);
    let x = 0,
      y = 0,
      z = 0;
    for (let i = 0; i < b.length; i++) {
      const w = Math.random() * 2 - 1;
      x = 0.99765 * x + w * 0.099046;
      y = 0.963 * y + w * 0.2965164;
      z = 0.57 * z + w * 1.0526913;
      b[i] = (x + y + z + w * 0.1848) * 0.22;
    }
    return b;
  };

  // cada efecto: [variantes, receta, envío a la reverberación, nivel en dB]
  const FX = {
    0: [
      4,
      () => {
        // ignición: chasquido, bocanada que se abre y brasas
        const b = add(buf(0.95), snap(2100, 240), 0, 0.6);
        add(b, sweep(0.26, 190, 82, 15, 0.5), 0.002, 0.8);
        add(b, env(filt(pink(0.8), 'bp', (t) => 260 + 1500 * Math.exp(-Math.pow((t - 0.06) * 10, 2)), 0.7), hit(0.022, 6.5)), 0, 2.4);
        add(b, flutter(filt(pink(0.85), 'lp', 780), 24, 0.8, hit(0.05, 5)), 0, 1.3);
        return add(b, crackle(0.8, 22), 0.08, 0.3);
      },
      0.14,
      -1,
    ],
    1: [
      5,
      () => {
        // descarga: el chasquido manda; detrás, un zumbido que se rompe y un trueno corto
        const b = add(buf(0.7), env(filt(noise(0.03), 'hp', 1500), dec(170)), 0, 1.5);
        let t0 = 0;
        for (let k = 0; k < 5; k++) {
          const a = Math.exp(-k * 0.42),
            z = buf(0.12),
            f = R(95, 150),
            m = R(1.9, 3.1);
          for (let i = 0; i < z.length; i++) {
            const t = i / SR,
              c = (t * f) % 1;
            z[i] = Math.sin(TAU * f * 9 * m * t) * (c < 0.35 ? 1 : 0.12) * (0.5 + 0.5 * Math.random()) * Math.exp(-t * 30);
          }
          add(b, snap(R(2300, 4200), 230), t0, 0.9 * a);
          add(b, filt(z, 'bp', R(1100, 2300), 0.8), t0, 1.4 * a);
          t0 += R(0.02, 0.075);
        }
        add(b, env(filt(pink(0.6), 'bp', (t) => 520 * Math.exp(-t * 4) + 150, 0.8), hit(0.012, 8)), 0.01, 1.8);
        return add(b, crackle(0.5, 14), 0.1, 0.22);
      },
      0.2,
      -2,
    ],
    2: [
      5,
      () => {
        // escarcha: se raja una placa y las esquirlas tintinean en el tono de la música
        const b = add(buf(1.25), snap(2600, 260), 0, 0.8);
        add(b, stone(R(1150, 1500), 0.1), 0, 1);
        add(b, stone(R(480, 640), 0.16), 0.014, 1.2);
        for (let i = 0; i < 13; i++) {
          const f = [587.3, 880, 1174.7, 1396.9, 1760, 2349.3][(Math.random() * 6) | 0] * R(0.994, 1.006);
          add(b, modal(0.5, [[f, R(9, 20), 1], [f * 2.76, 34, 0.25]]), Math.pow(Math.random(), 1.7) * 0.42, R(0.12, 0.42));
        }
        add(b, env(filt(pink(1.1), 'bp', (t) => 3000 * Math.exp(-t * 3) + 500, 0.8), hit(0.02, 5)), 0.01, 1.1);
        return add(b, sweep(0.24, 170, 84, 14, 0.5), 0, 0.7);
      },
      0.28,
      -2,
    ],
    3: [
      6,
      () => {
        // arco: cuerda que suelta, madera y la flecha que pasa
        const b = add(buf(0.42), snap(1900, 420), 0, 0.6);
        add(
          b,
          modal(0.3, [
            [104 * R(0.94, 1.06), 20, 1],
            [209, 27, 0.55],
            [318, 38, 0.35],
            [640, 70, 0.3],
          ]),
          0,
          0.9,
        );
        add(b, bone(R(560, 820)), 0.003, 0.55);
        return add(
          b,
          env(
            filt(noise(0.34), 'bp', (t) => 2900 - t * 5600, 1.6),
            swell(0.34, 0.16),
          ),
          0.012,
          1.15,
        );
      },
      0.1,
      -2,
    ],
    4: [
      6,
      () => {
        const l = R(0.24, 0.32),
          b = env(
            filt(noise(l), 'bp', (t) => 330 + R(1300, 1500) * Math.sin(Math.min(1, t / l) * Math.PI), 1.5),
            swell(l, 0.42),
          );
        add(b, env(filt(noise(l), 'lp', 300), swell(l, 0.5)), 0, 1.1);
        return add(b, env(metal(R(2100, 2900), l, 12), swell(l, 0.6)), 0, 0.07);
      },
      0.08,
      -7,
    ],
    5: [
      4,
      () => {
        // golpe al suelo: chasquido, bajón, losa que parte y cascotes que caen después
        const b = add(buf(1.6), snap(1500, 160), 0, 1);
        add(b, sweep(1.1, 118, 31, 4.6, 0.32), 0.002, 1.9);
        add(
          b,
          env(
            filt(noise(0.7), 'lp', (t) => 2600 * Math.exp(-t * 11) + 120),
            dec(6),
          ),
          0,
          1.5,
        );
        for (let i = 0; i < 5; i++) add(b, stone(R(240, 620), 0.18), i * 0.011, 0.9);
        add(
          b,
          grains(1.4, 30, () => stone(R(420, 2100), 0.07), 0.95, 0.8),
          0.12,
          0.42,
        );
        return drive(b, 1.9);
      },
      0.32,
      2,
    ],
    6: [
      2,
      () => {
        const b = buf(1);
        let p = 0;
        for (let i = 0; i < b.length; i++) {
          const t = i / SR;
          p += (TAU * (130 + t * 190)) / SR;
          b[i] = Math.sin(p + Math.sin(p * 2.51) * 2.4) * swell(1, 0.3)(t);
        }
        return add(b, glass(9, 2200, 5200, 1, 6), 0, 0.4);
      },
      0.45,
      -3,
    ],
    7: [
      3,
      () =>
        add(
          voice(
            0.62,
            (t) => 205 - t * 120,
            [
              [330, 7, 1],
              [760, 8, 0.6],
              [2300, 7, 0.15],
            ],
            { breath: 0.5 },
          ),
          grains(0.4, 5, () => bone(R(500, 1100)), 0.8),
          0,
          0.5,
        ),
      0.5,
      -3,
    ],
    8: [
      2,
      () => {
        const b = add(buf(2.2), thump(78, 2.6, 2), 0, 1.8);
        add(
          b,
          env(
            filt(noise(2), 'lp', (t) => 2600 * Math.exp(-t * 3.4) + 70),
            dec(2.6),
          ),
          0,
          1.6,
        );
        add(
          b,
          grains(2, 34, () => stone(R(130, 700), 0.2), 0.75),
          0.05,
          0.55,
        );
        return drive(add(b, crackle(1.7, 60), 0.05, 0.4), 1.9);
      },
      0.5,
      3,
    ],
    9: [
      4,
      () => {
        const b = env(
          filt(noise(0.32), 'bp', (t) => 1500 + 5200 * Math.exp(-Math.pow((t - 0.08) * 15, 2)), 1.7),
          swell(0.32, 0.24),
        );
        return add(b, metal(1650 * R(0.94, 1.06), 0.32, 13), 0.03, 0.16);
      },
      0.14,
      -6,
    ],
    10: [
      12,
      () => {
        // impacto: nudillo, carne y un crujido; seco y corto para que cien seguidos no cansen
        const b = add(buf(0.2), snap(R(1300, 2100), 380), 0, 0.7);
        add(b, sweep(0.12, R(250, 320), R(105, 135), 34, 0.45), 0, 1);
        add(b, env(filt(pink(0.1), 'bp', R(520, 900), 0.8), dec(52)), 0.001, 2.6);
        for (let i = 0; i < 3; i++) add(b, bone(R(420, 1050)), R(0.004, 0.04), R(0.15, 0.45));
        if (Math.random() < 0.25) add(b, metal(R(620, 980), 0.16, 34), 0.001, 0.28);
        return b;
      },
      0.05,
      -1,
    ],
    11: [
      8,
      () => {
        // cae: golpe, huesos que se sueltan, tela y el último aire
        const b = add(buf(0.95), sweep(0.3, 170, 58, 15, 0.4), 0, 1.2);
        add(b, snap(1500, 300), 0, 0.6);
        add(
          b,
          grains(0.7, 14, () => bone(R(330, 1700)), 0.85, 0.9),
          0.02,
          0.75,
        );
        add(
          b,
          env(
            filt(noise(0.5), 'bp', (t) => 950 - t * 1200, 0.8),
            hit(0.03, 9),
          ),
          0.02,
          0.9,
        );
        const f0 = R(92, 150);
        add(
          b,
          voice(
            0.55,
            (t) => f0 * (1 - t * 0.7),
            [
              [430, 5, 1],
              [980, 6, 0.6],
            ],
            { breath: 0.95, rough: 0.08, e: hit(0.05, 6) },
          ),
          0.03,
          0.4,
        );
        return drive(b, 1.35);
      },
      0.16,
      -3,
    ],
    12: [
      6,
      () => {
        // te dan: chapa hundida, cuerpo y aire que se escapa. Tiene que oírse en un móvil
        const b = add(buf(0.55), snap(1100, 190), 0, 0.8);
        add(b, sweep(0.24, 230, 92, 15, 0.45), 0, 1);
        add(b, metal(R(300, 370), 0.4, 20), 0, 0.55);
        add(b, env(filt(pink(0.22), 'bp', 620, 0.8), dec(20)), 0, 2.4);
        const f0 = R(138, 156);
        return add(
          b,
          voice(
            0.36,
            (t) => f0 - t * 110,
            [
              [560, 6, 1],
              [1050, 7, 0.7],
              [2300, 8, 0.15],
            ],
            { breath: 0.45, rough: 0.05, e: hit(0.02, 9) },
          ),
          0.02,
          0.9,
        );
      },
      0.1,
      3,
    ],
    13: [
      5,
      () => {
        const f = R(2300, 3100),
          b = metal(f, 0.4, 13);
        return add(b, metal(f * 1.19, 0.3, 15), 0.055, 0.7);
      },
      0.18,
      -9,
    ],
    14: [2, () => add(bell(587, 2.2, 1.6), bell(880, 2, 2), 0.09, 0.6), 0.55, -1],
    15: [
      1,
      () => {
        const b = add(buf(4.6), bell(147, 4.6, 0.7), 0, 1.2);
        add(b, bell(294, 4, 0.9), 0.02, 0.6);
        add(b, glass(14, 1800, 5200, 2, 3), 0.2, 0.25);
        for (const [f, a] of [
          [294, 0.5],
          [440, 0.4],
          [587, 0.35],
        ])
          add(
            b,
            voice(
              3.6,
              () => f * (1 + 0.004 * Math.sin(performance.now())),
              [
                [640, 6, 1],
                [1080, 8, 0.6],
                [2650, 9, 0.15],
              ],
              { breath: 0.12, e: swell(3.6, 0.3) },
            ),
            0.25,
            a,
          );
        return b;
      },
      0.7,
      1,
    ],
    16: [2, () => glass(9, 1300, 4300, 1.2, 4), 0.5, -2],
    17: [
      1,
      () => {
        const b = buf(3);
        [
          [294, 0],
          [440, 0.1],
          [587, 0.2],
          [740, 0.32],
          [880, 0.44],
        ].forEach(([f, t]) => add(b, bell(f, 2.4, 1.2), t, 0.6));
        return b;
      },
      0.6,
      -1,
    ],
    18: [
      4,
      () => {
        const b = add(buf(1.7), snap(1800, 110), 0, 1.3);
        add(b, sweep(1.2, 135, 29, 3.8, 0.3), 0.002, 2);
        add(
          b,
          env(
            filt(noise(1.4), 'lp', (t) => 4200 * Math.exp(-t * 5.5) + 130),
            dec(4),
          ),
          0,
          1.7,
        );
        add(b, flutter(filt(noise(1.4), 'bp', 420, 0.7), 17, 0.8, hit(0.06, 3.2)), 0.03, 0.9);
        add(
          b,
          grains(1.4, 24, () => stone(R(500, 2600), 0.05), 0.95, 0.8),
          0.1,
          0.35,
        );
        return drive(add(b, crackle(1.4, 44), 0.05, 0.4), 2.1);
      },
      0.34,
      2,
    ],
    19: [
      3,
      () => {
        const b = env(
          filt(noise(0.3), 'bp', (t) => 900 - t * 2100, 0.9),
          swell(0.3, 0.2),
        );
        return env(b, (t) => 0.7 + 0.3 * Math.sin(t * 160));
      },
      0.1,
      -5,
    ],
    20: [
      2,
      () => {
        const b = buf(0.75);
        for (let i = 0; i < 4; i++) add(b, sweep(0.12, R(260, 340), R(560, 760), 16), 0.05 + i * 0.13, 0.8);
        return add(b, metal(2900, 0.3, 18), 0, 0.25);
      },
      0.15,
      -5,
    ],
    21: [
      4,
      () => {
        const b = grains(
          0.7,
          15,
          () =>
            modal(0.1, [
              [R(700, 3600), R(45, 90), 1],
              [R(1800, 5200), 100, 0.5],
            ]),
          0.55,
          2,
        );
        return add(b, env(filt(noise(0.2), 'bp', 1700, 0.9), dec(24)), 0, 0.7);
      },
      0.18,
      -5,
    ],
    22: [
      2,
      () => {
        const b = buf(1.7);
        let p = 0;
        for (let i = 0; i < SR * 0.6; i++) {
          const t = i / SR;
          p += (46 + 60 * t + 18 * Math.sin(t * 37)) / SR;
          b[i] = (2 * (p % 1) - 1) * Math.sin((t / 0.6) * Math.PI) * 0.9;
        }
        filt(b, 'bp', 640, 2.4);
        add(b, stone(210, 0.3), 0.58, 1.3);
        return add(b, bell(880, 1.1, 3), 0.62, 0.4);
      },
      0.35,
      -1,
    ],
    23: [
      1,
      () => {
        const b = env(
          filt(noise(2.6), 'bp', (t) => 180 + 700 * Math.pow(t / 2.6, 2), 2),
          swell(2.6, 0.72),
        );
        for (const f of [147, 220, 294])
          add(
            b,
            voice(
              2.6,
              () => f,
              [
                [430, 6, 1],
                [820, 8, 0.5],
              ],
              { breath: 0.2, e: swell(2.6, 0.6) },
            ),
            0,
            0.5,
          );
        return b;
      },
      0.6,
      -5,
    ],
    24: [
      2,
      () => {
        const b = voice(
          2.1,
          (t) => 62 + 26 * Math.sin(t * 2.4) - t * 9,
          [
            [260, 3, 1.3],
            [620, 4, 1],
            [1350, 5, 0.5],
            [2500, 6, 0.2],
          ],
          { breath: 0.7, rough: 0.16, e: hit(0.12, 1.7) },
        );
        return drive(add(b, thump(60, 2, 1.6), 0, 0.8), 2.2);
      },
      0.55,
      3,
    ],
    25: [
      1,
      () => {
        const b = add(buf(5.5), bell(98, 5.5, 0.55), 0, 1.3);
        add(b, bell(92.5, 4, 0.7), 1.5, 0.9);
        return add(b, thump(56, 2, 1.8), 0, 0.9);
      },
      0.75,
      2,
    ],
    26: [3, () => add(glass(20, 1700, 7000, 0.9, 9), env(filt(noise(0.2), 'hp', 3200), dec(30)), 0, 0.8), 0.3, -6],
    27: [
      3,
      () => {
        const b = env(filt(noise(0.16), 'bp', 900, 1), dec(28));
        add(b, metal(R(900, 1300), 0.24, 26), 0.05, 0.6);
        return add(add(buf(0.4), b), bone(420), 0.11, 0.5);
      },
      0.1,
      -5,
    ],
    28: [
      1,
      () => {
        const b = buf(3.4);
        [293.7, 440, 587.3, 698.5].forEach((f, i) => {
          const s = buf(3);
          for (let k = 0; k < s.length; k++) {
            const t = k / SR;
            s[k] = Math.sin(TAU * f * t + 0.35 * Math.sin(TAU * 5 * t)) * swell(3, 0.35)(t);
          }
          add(b, s, i * 0.12, 0.45);
        });
        return add(b, bell(587, 2.6, 1), 0, 0.6);
      },
      0.7,
      -1,
    ],
    // 29 se apagan las velas: soplo hacia dentro y golpe de oscuridad
    29: [
      1,
      () => {
        const b = env(
          filt(noise(2.4), 'bp', (t) => 2600 * Math.exp(-t * 2.2) + 120, 0.9),
          (t) => (t < 0.35 ? Math.pow(t / 0.35, 3) : Math.exp(-(t - 0.35) * 2.4)),
        );
        add(b, thump(66, 2.2, 1.9), 0.33, 1.7);
        for (const f of [98, 103.8, 146.8, 155.6])
          add(
            b,
            voice(
              2,
              () => f,
              [
                [380, 5, 1],
                [760, 7, 0.5],
              ],
              { breath: 0.6, e: swell(2, 0.4) },
            ),
            0.35,
            0.4,
          );
        return b;
      },
      0.7,
      3,
    ],
    30: [
      4,
      () => {
        const b = env(
          filt(noise(0.4), 'bp', (t) => 3600 * Math.exp(-t * 9) + 700, 0.9),
          hit(0.012, 17),
        );
        return add(b, crackle(0.35, 7), 0.05, 0.4);
      },
      0.35,
      -6,
    ],
    // 31 estrépito: matracas, trueno y campana
    31: [
      1,
      () => {
        const b = add(buf(4.6), thump(52, 1.5, 3), 0, 2.2);
        add(
          b,
          env(
            filt(noise(3.6), 'lp', (t) => 3200 * Math.exp(-t * 2) + 60),
            dec(1.5),
          ),
          0,
          1.8,
        );
        for (let i = 0; i < 46; i++)
          add(
            b,
            modal(0.09, [
              [R(430, 620), 60, 1],
              [R(1000, 1500), 90, 0.7],
              [R(2200, 3100), 130, 0.4],
            ]),
            i * 0.026 + R(0, 0.008),
            1.1 * Math.exp(-i * 0.045),
          );
        add(b, bell(73.4, 4.4, 0.6), 0.02, 1.1);
        return drive(b, 1.8);
      },
      0.75,
      4,
    ],
    // 32 pasos: suela que roza la piedra; muchas variantes y casi sin golpe
    32: [
      14,
      () => {
        const soft = R(0.05, 0.11),
          b = env(filt(noise(0.17), 'bp', R(330, 760), R(0.5, 0.9)), hit(R(0.012, 0.03), R(26, 40)));
        if (Math.random() < 0.6) add(b, env(filt(noise(0.09), 'bp', R(1100, 2100), 0.7), hit(0.02, 45)), soft, R(0.1, 0.28));
        if (Math.random() < 0.18) add(b, stone(R(900, 1600), 0.05), R(0.03, 0.09), 0.12);
        return filt(b, 'lp', 2100);
      },
      0.1,
      -13,
    ],
    33: [
      3,
      () =>
        add(
          env(filt(noise(0.4), 'bp', 2300, 0.8), hit(0.05, 9)),
          modal(0.4, [
            [1174, 9, 0.35],
            [1760, 12, 0.2],
          ]),
          0,
          1,
        ),
      0.4,
      -9,
    ],
    // 34 aviso: lo peligroso empieza agudo y al revés, para oírlo por encima de todo
    34: [
      4,
      () => {
        // sube y se corta justo antes del golpe; metal afinado, sin arañar
        const l = 0.42,
          b = env(filt(pink(l), 'bp', (t) => 700 + 2300 * Math.pow(t / l, 2), 2), (t) => Math.pow(Math.min(1, t / l), 2.2) * 2.4);
        for (const f of [587.3, 880, 932.3])
          add(b, env(modal(l, [[f * R(0.997, 1.003), 0.6, 1], [f * 2.01, 1, 0.3]]), (t) => Math.pow(Math.min(1, t / l), 2.6)), 0, 0.32);
        return add(b, snap(2400, 420), l - 0.03, 0.5);
      },
      0.1,
      1,
    ],
    // 35 esquiva perfecta: el aire se aparta y queda una nota limpia
    35: [
      3,
      () => {
        const b = env(filt(pink(0.7), 'bp', (t) => 700 + 2600 * Math.exp(-Math.pow((t - 0.09) * 11, 2)), 1.1), swell(0.7, 0.16));
        for (const [f, at, g] of [
          [880, 0.05, 0.5],
          [1174.7, 0.09, 0.42],
          [1760, 0.13, 0.2],
        ])
          add(b, modal(0.6, [[f, 7, 1], [f * 2.76, 18, 0.2]], 0.004), at, g);
        return b;
      },
      0.4,
      0,
    ],
    // 36 se rompe la guardia: piedra que parte y campana corta
    36: [
      3,
      () => {
        const b = add(buf(1.1), snap(1500, 150), 0, 1.1);
        add(b, sweep(0.4, 190, 70, 11, 0.4), 0, 1.3);
        for (let i = 0; i < 6; i++) add(b, stone(R(260, 760), 0.2), i * 0.012, 0.8);
        add(b, grains(0.8, 16, () => stone(R(500, 1500), 0.07), 0.9, 0.8), 0.08, 0.35);
        return add(b, bell(293.7, 1, 4), 0.01, 0.7);
      },
      0.3,
      3,
    ],
    // 37 racha: dos campanadas que suben
    37: [1, () => add(bell(440, 1.5, 2.2), bell(587.3, 1.4, 2.2), 0.11, 0.9), 0.45, -2],
    // 45 chapoteo: aire que entra en el agua y burbujas que suben de tono
    45: [
      4,
      () => {
        const b = env(
          filt(noise(0.4), 'bp', (t) => 900 + 1500 * Math.exp(-t * 14), 0.8),
          hit(0.008, 16),
        );
        for (let i = 0; i < 5; i++) add(b, sweep(0.09, R(320, 620), R(800, 1500), 32), 0.03 + Math.random() * 0.2, R(0.15, 0.4));
        return b;
      },
      0.45,
      -8,
    ],
    // 46 cruzar: todo se hunde de golpe y queda un coro bajo el agua
    46: [
      1,
      () => {
        const b = env(
          filt(noise(2.2), 'lp', (t) => 3800 * Math.exp(-t * 3.2) + 130, 0.8),
          (t) => Math.min(1, t * 40) * Math.exp(-t * 1.5),
        );
        add(b, sweep(1.6, 150, 38, 1.8, 0.5), 0, 1.4);
        for (const f of [220, 277.2, 329.6]) add(b, bell(f, 2, 1.5), 0.18, 0.13);
        for (let i = 0; i < 12; i++) add(b, sweep(0.12, R(180, 420), R(500, 1100), 24), R(0.2, 1.5), R(0.08, 0.25));
        return b;
      },
      0.8,
      1,
    ],
    // 47 emerger: el agua sube y rompe hacia arriba
    47: [
      1,
      () => {
        const b = env(
          filt(noise(1.7), 'bp', (t) => 300 + 3400 * Math.exp(-Math.pow((t - 0.16) * 5, 2)) + 500 * Math.exp(-t * 2), 0.7),
          (t) => (t < 0.14 ? Math.pow(t / 0.14, 2) : Math.exp(-(t - 0.14) * 3.4)),
        );
        add(b, thump(84, 4, 1), 0.12, 1.5);
        add(b, glass(14, 1500, 5200, 1.2, 8), 0.14, 0.5);
        return b;
      },
      0.7,
      2,
    ],
    // 38 corazón: solo se oye cuando te queda poca vida
    38: [2, () => add(sweep(0.5, 96, 58, 15, 0.5), sweep(0.3, 84, 52, 17, 0.5), 0.19, 0.7), 0.05, -5],
    // ambiente: gota, cadena, susurro, lamento
    40: [4, () => add(sweep(0.16, R(900, 1500), R(1700, 2400), 34), env(filt(noise(0.03), 'hp', 3000), dec(200)), 0, 0.3), 0.95, -21],
    41: [3, () => grains(1.6, 13, () => metal(R(800, 1700), 0.14, 34), 0.9, 1), 0.85, -24],
    42: [
      3,
      () => {
        const b = buf(2);
        for (let i = 0; i < 6; i++) add(b, env(filt(noise(0.26), 'bp', R(1500, 3600), 2.4), swell(0.26, 0.3)), i * 0.27 + R(0, 0.1), R(0.4, 1));
        return b;
      },
      0.9,
      -24,
    ],
    43: [
      3,
      () => {
        const f0 = R(150, 230);
        return voice(
          2.6,
          (t) => f0 * (1 - 0.16 * Math.pow(t / 2.6, 2) + 0.012 * Math.sin(t * 27)),
          [
            [520, 7, 1],
            [880, 8, 0.6],
            [2400, 9, 0.12],
          ],
          { breath: 0.25, e: swell(2.6, 0.35) },
        );
      },
      1,
      -20,
    ],
    44: [
      3,
      () =>
        voice(
          R(0.6, 0.9),
          (t) => R(76, 84) - t * 14,
          [
            [340, 4, 1],
            [780, 5, 0.8],
            [1700, 6, 0.35],
          ],
          { breath: 0.6, rough: 0.13, e: hit(0.06, 4.5) },
        ),
      0.4,
      -6,
    ],
  };
  function wide(f) {
    // graves al centro y agudos abiertos: el canal derecho pasa por dos filtros paso-todo
    const lo = filt(f.slice(), 'lp', 260),
      r = f.map((v, i) => v - lo[i]);
    for (const [ms, g] of [
      [3.1, 0.55],
      [7.3, -0.45],
    ]) {
      const n = Math.floor((ms / 1000) * SR),
        z = new Float32Array(n);
      for (let i = 0, k = 0; i < r.length; i++, k = (k + 1) % n) {
        const y = z[k] - g * r[i];
        z[k] = r[i] + g * y;
        r[i] = y;
      }
    }
    return [f, r.map((v, i) => v + lo[i])];
  }
  const wrap = (two) => {
    const b = ac.createBuffer(2, two[0].length, SR);
    two.forEach((d, i) => b.copyToChannel(d, i));
    return b;
  };
  const toBuf = (f) => wrap(wide(f));
  // ── masterización: cada toma sale con el mismo reparto de graves y agudos y la misma sonoridad,
  //    así que el nivel de la tabla significa lo mismo para una campana que para un trueno
  const HEAVY = { 5: 0.45, 8: 0.5, 18: 0.4, 24: 0.45, 25: 0.45, 29: 0.5, 31: 0.5, 36: 0.35, 38: 0.6 };
  const power = (b) => b.reduce((a, v) => a + v * v, 0);
  // el oído pesa poco los graves y algo más los medios altos; manda el tramo más fuerte de 90 ms
  function loudness(b) {
    const k = filt(b.slice(), 'hp', 110, 0.6),
      hi = filt(b.slice(), 'hp', 1500, 0.6),
      n = Math.floor(SR * 0.09);
    let e = 0,
      m = 1e-9;
    for (let i = 0; i < b.length; i++) {
      k[i] += hi[i] * 0.45;
      e += k[i] * k[i];
      if (i >= n) e -= k[i - n] * k[i - n];
      if (e > m) m = e;
    }
    return Math.sqrt(m / Math.min(n, b.length));
  }
  function master(b, id) {
    // cruces de cuarto orden: al sumarlos vuelve la señal, y cada banda se puede tocar por separado
    const cut = (x, type, f) => filt(filt(x.slice(), type, f), type, f),
      lo = cut(b, 'lp', 150),
      top = cut(b, 'hp', 150),
      hi = cut(top, 'hp', 5000),
      mid = cut(top, 'lp', 5000),
      M = power(mid) + 1e-9,
      cap = (x, share) => Math.min(1, Math.sqrt((M * share) / (1 - share) / (power(x) + 1e-9))),
      gl = cap(lo, HEAVY[id] || 0.2),
      gh = cap(hi, 0.12);
    for (let i = 0; i < b.length; i++) b[i] = mid[i] + lo[i] * gl + hi[i] * gh;
    filt(b, 'hp', HEAVY[id] ? 34 : 62);
    const g = 0.16 / loudness(b);
    // rodilla suave: por debajo de 0,6 no toca nada
    for (let i = 0; i < b.length; i++) {
      const v = b[i] * g,
        a = Math.abs(v);
      b[i] = a < 0.6 ? v : Math.sign(v) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35));
    }
    const f = Math.min(b.length, SR * 0.012);
    for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f;
    return b;
  }
  const dB = (v) => Math.pow(10, v / 20);
  // prioridad de cada sonido: si no caben todos, el importante le quita la voz al que menos importa
  const PRI = {
      34: 4,
      35: 4,
      36: 4,
      37: 3,
      38: 3,
      12: 4,
      15: 4,
      24: 4,
      25: 4,
      31: 4,
      29: 4,
      17: 3,
      14: 3,
      16: 3,
      20: 3,
      28: 3,
      8: 3,
      22: 3,
      33: 0,
      13: 0,
      32: 0,
      10: 0,
      11: 1,
      21: 0,
      4: 1,
    },
    CAP = { 10: 4, 11: 4, 18: 4, 33: 2, 34: 2, 13: 2, 1: 4, 2: 4 },
    voices = [];
  const take = (id) => wide(master(FX[id][1](), id));
  const cook = (id) => {
    if (!bank[id] && FX[id]) bank[id] = [];
    const k = bank[id];
    if (k && k.length < FX[id][0]) {
      k.push(wrap(take(id)));
    }
    return k;
  };

  // ────────────────────────────── cuerda pulsada (Karplus-Strong): guitarra barroca y clave
  function string(midi, kind) {
    const f = 440 * Math.pow(2, (midi - 69) / 12),
      s = kind === 'clave' ? 1.7 : 2.6,
      b = buf(s),
      N = SR / f,
      n = Math.floor(N - 0.5),
      fr = N - 0.5 - n,
      line = new Float32Array(n + 2);
    let lp = 0;
    const soft = kind === 'clave' ? 0.92 : 0.42;
    for (let i = 0; i <= n; i++) {
      lp += (Math.random() * 2 - 1 - lp) * soft;
      line[i] = lp;
    }
    // el punto donde se pulsa vacía algunos armónicos
    const p = Math.floor(n * (kind === 'clave' ? 0.11 : 0.19)),
      cp = line.slice();
    for (let i = 0; i <= n; i++) line[i] = cp[i] - 0.85 * cp[(i + p) % n];
    let k = 0,
      prev = 0,
      ap = 0,
      y1 = 0;
    const loss = Math.pow(0.001, 1 / (f * (kind === 'clave' ? 2.1 : 3.1))),
      br = kind === 'clave' ? 0.72 : 0.54;
    for (let i = 0; i < b.length; i++) {
      const x = line[k],
        y = (x * br + prev * (1 - br)) * loss;
      prev = x;
      const c = (1 - fr) / (1 + fr),
        z = c * y + ap - c * y1;
      ap = y;
      y1 = z;
      line[k] = z;
      k = (k + 1) % n;
      b[i] = x;
    }
    if (kind === 'guit') {
      // caja de madera
      const w = b.slice();
      add(b, filt(w.slice(), 'bp', 112, 5), 0, 0.9);
      add(b, filt(w.slice(), 'bp', 225, 6), 0, 0.7);
      add(b, filt(w, 'bp', 430, 4), 0, 0.4);
    } else filt(b, 'hp', 160);
    return norm(
      env(b, (t) => (t > s - 0.25 ? Math.max(0, (s - t) / 0.25) : 1)),
      0.8,
    );
  }
  function pl(kind, midi) {
    const m = Math.round(midi / 2) * 2,
      id = kind + m;
    if (!pluck[id]) pluck[id] = toBuf(string(m, kind));
    return [pluck[id], Math.pow(2, (midi - m) / 12)];
  }

  // ────────────────────────────── arranque
  function build(ctx) {
    ac = ctx;
    SR = ac.sampleRate;
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -12;
    lim.knee.value = 10;
    lim.ratio.value = 4;
    lim.attack.value = 0.006;
    lim.release.value = 0.22;
    const top = ac.createWaveShaper(),
      curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) {
      const v = (i / 1024 - 1) * 2,
        a = Math.abs(v);
      curve[i] = a < 0.7 ? v : Math.sign(v) * (0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26));
    }
    top.curve = curve;
    top.oversample = '4x';
    const half = ac.createGain();
    half.gain.value = 0.5;
    out = ac.createGain();
    out.gain.value = 1.25;
    out.connect(lim).connect(half).connect(top).connect(ac.destination);
    // la nave: reflexiones tempranas y cola larga que se oscurece
    const ir = (s, k) => {
      const b = ac.createBuffer(2, SR * s, SR);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < d.length; i++) {
          const t = i / SR,
            a = 0.62 * Math.exp(-t * 1.5) + 0.05;
          lp += (Math.random() * 2 - 1 - lp) * a;
          d[i] = lp * Math.exp(-t * k) * Math.min(1, t * 26);
        }
        for (let e = 0; e < 11; e++) d[Math.floor(R(0.011, 0.11) * SR)] += R(-0.5, 0.5) * (1 - e / 14);
      }
      return b;
    };
    const mk = (s, k, g) => {
      // a la nave no le entran graves (embarran) ni siseo
      const h = ac.createBiquadFilter(),
        l = ac.createBiquadFilter(),
        c = ac.createConvolver(),
        w = ac.createGain();
      h.type = 'highpass';
      h.frequency.value = 220;
      l.type = 'lowpass';
      l.frequency.value = 4200;
      c.buffer = ir(s, k);
      w.gain.value = g;
      h.connect(l).connect(c).connect(w).connect(out);
      return h;
    };
    rev = mk(2.6, 2.5, 0.8);
    revM = mk(4.6, 1.35, 0.75);
    sfx = ac.createGain();
    low = ac.createGain();
    low.connect(sfx);
    amb = ac.createGain();
    mus = ac.createGain();
    duck = ac.createGain();
    // la reverberación de la música pasa por su mismo volumen y su mismo filtro
    revS = ac.createConvolver();
    revS.buffer = ir(4.2, 1.5);
    revS.connect(mus);
    sfx.connect(out);
    amb.connect(out);
    // la música vive detrás: un filtro la aleja en calma y se abre cuando hay pelea
    far = ac.createBiquadFilter();
    far.type = 'lowpass';
    far.Q.value = 0.3;
    far.frequency.value = 1500;
    bed = ac.createGain();
    bed.gain.value = 0.4;
    mus.connect(far).connect(bed).connect(duck).connect(out);
    apply();
    organW = ac.createPeriodicWave(new Float32Array([0, 1, 0.75, 0.42, 0.5, 0.12, 0.26, 0.05, 0.28, 0.02, 0.06, 0, 0.09]), new Float32Array(13));
    noiseB = toBuf(noise(1.5));
    // coro: todas las voces cantan a través de los mismos formantes («a» oscura)
    choirIn = ac.createGain();
    const cg = ac.createGain();
    cg.gain.value = 0.85;
    for (const [f, q, g] of [
      [310, 2.2, 0.55],
      [610, 6, 1],
      [1010, 8, 0.62],
      [2550, 9, 0.17],
      [3300, 10, 0.08],
    ]) {
      const b = ac.createBiquadFilter(),
        w = ac.createGain();
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = q;
      w.gain.value = g;
      choirIn.connect(b).connect(w).connect(cg);
    }
    cg.connect(mus);
    send(cg, 1.1);
    bar = 0;
    nextT = ac.currentTime + 0.25;
  }
  function start() {
    if (ac) {
      if (ac.state !== 'running') ac.resume().catch(() => {});
      return;
    }
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    try {
      // en iPhone, que suene aunque el interruptor lateral esté en silencio
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {}
    try {
      build(new A());
    } catch {
      ac = null;
      return;
    }
    // el resto del banco se cocina en otro hilo: una toma de cada efecto, las cuerdas de la música y luego las variaciones
    const q = [];
    for (let v = 0; v < 14; v++) {
      for (const id in FX) if (v < FX[id][0]) q.push(id);
      if (!v) for (const [kind, a, b] of STRINGS) for (let m = a; m <= b; m += 2) q.push([kind, m]);
    }
    helper(q);
  }
  // notas que llega a pedir la música; si alguna faltase, se hace al momento
  const STRINGS = [
      ['guit', 44, 90],
      ['clave', 66, 98],
    ],
    ME = typeof document === 'undefined' ? '' : document.currentScript?.src;
  function helper(q) {
    const mine = bank;
    // sin segundo hilo, poco a poco en este para no dar tirones. Lo que ya esté hecho no se repite
    const alone = () => {
      const left = q.filter((id) => !Array.isArray(id)),
        go = () => {
          const t = performance.now();
          while (left.length && performance.now() - t < 7) cook(left.shift());
          if (left.length) setTimeout(go, 24);
        };
      setTimeout(go, 60);
    };
    let w;
    try {
      w = new Worker(ME);
    } catch {
      return alone();
    }
    w.onerror = (e) => {
      e.preventDefault();
      w.terminate();
      alone();
    };
    w.onmessage = ({ data: [id, two] }) => {
      if (!id) return w.terminate();
      if (bank !== mine) return;
      if (Array.isArray(id)) return void (pluck[id.join('')] ??= wrap(two));
      const k = (bank[id] ??= []);
      if (k.length < FX[id][0]) k.push(wrap(two));
    };
    w.postMessage([SR, q]);
  }
  // esto corre en el otro hilo: las mismas cuentas, y cada sonido vuelve en cuanto está listo, sin copiarlo
  function work([rate, q], post) {
    SR = rate;
    for (const id of q) {
      const two = Array.isArray(id) ? wide(string(id[1], id[0])) : take(id);
      post([id, two], [two[0].buffer, two[1].buffer]);
    }
    post([0]);
  }
  function apply() {
    if (!ac) return;
    sfx.gain.value = 0.95 * Math.min(on.sfx, 1.35);
    amb.gain.value = 0.7 * Math.min(on.sfx, 1.2);
    mus.gain.value = 0.86 * on.mus;
  }
  const send = (n, g, to) => {
    const w = ac.createGain();
    w.gain.value = g;
    n.connect(w).connect(to || revS);
  };
  const prev = {};
  const cut = (v) => {
    v.g.gain.cancelScheduledValues(0);
    v.g.gain.setTargetAtTime(0, ac.currentTime, 0.012);
    v.s.stop(ac.currentTime + 0.07);
    voices.splice(voices.indexOf(v), 1);
  };
  // cuánta pelea hay sonando: cada golpe la sube y se vacía sola en un cuarto de segundo
  let crowd = 0,
    crowdT = 0;
  const CROWD = { 1: 0.5, 10: 1, 11: 1, 13: 0.6, 18: 0.7, 21: 0.6 };
  function play(id, v = 1, pan = 0, dist = 0, bus) {
    if (!ac || !FX[id] || (!on.sfx && !bus)) return;
    const t = ac.currentTime,
      pri = PRI[id] ?? 2;
    if (t - (last[id] ?? -1) < (pri < 2 ? 0.055 : id == 34 ? 0.16 : 0.03)) return;
    const same = voices.filter((q) => q.id == id);
    if (same.length >= (CAP[id] || 5)) {
      if (pri < 1) return;
      cut(same[0]);
    }
    if (voices.length >= 26) {
      const w = voices.reduce((a, q) => (q.pri < a.pri || (q.pri === a.pri && q.t < a.t) ? q : a));
      if (w.pri > pri) return;
      cut(w);
    }
    last[id] = t;
    const k = bank[id] && bank[id].length ? bank[id] : cook(id);
    if (!k || !k.length) return;
    // en una matanza cada golpe suelto cede sitio, y así la horda suena a masa y no a metralleta
    crowd *= Math.exp(-(t - crowdT) * 4);
    crowdT = t;
    const room = CROWD[id] ? 1 / Math.sqrt(1 + crowd * 0.55) : 1;
    crowd += CROWD[id] || 0;
    const s = ac.createBufferSource(),
      g = ac.createGain(),
      tuned = [2, 14, 15, 16, 17, 25, 28, 31, 23, 34, 35, 36, 37].includes(+id);
    let n0 = (Math.random() * k.length) | 0;
    if (n0 === prev[id]) n0 = (n0 + 1) % k.length; // nunca dos veces seguidas la misma toma
    prev[id] = n0;
    s.buffer = k[n0];
    s.playbackRate.value = tuned ? 1 : R(0.94, 1.06);
    g.gain.value = Math.min(v, 1.3) * dB(FX[id][3]) * room * (tuned ? 1 : R(0.85, 1));
    let n = g;
    s.connect(g);
    // lejos no es solo más bajo: también más sordo y con más nave
    const near = 1 - clamp(dist, 0, 1);
    if (near < 0.75) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1100 + 13000 * near * near;
      n.connect(f);
      n = f;
    }
    if (ac.createStereoPanner && pan) {
      const p = ac.createStereoPanner();
      p.pan.value = clamp(pan * 0.75, -1, 1);
      n.connect(p);
      n = p;
    }
    n.connect(bus || (pri > 2 ? sfx : low));
    if (on.sfx)
      send(n, FX[id][2] * room * (1.5 - 0.7 * near) * (bus === mus ? 1 : Math.min(on.sfx, 1.35)), bus === mus ? revS : FX[id][2] > 0.65 ? revM : rev);
    // lo grave del momento aparta un instante al resto
    if (pri > 3 && !bus) {
      low.gain.cancelScheduledValues(t);
      low.gain.setTargetAtTime(id == 34 ? 0.7 : 0.45, t, 0.02);
      low.gain.setTargetAtTime(1, t + (id == 34 ? 0.3 : 0.5), 0.2);
    }
    const V = { id, pri, g, s, t };
    voices.push(V);
    s.onended = () => {
      const i = voices.indexOf(V);
      if (i >= 0) voices.splice(i, 1);
    };
    s.start(t);
  }

  // ────────────────────────────── instrumentos
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const pan = (x) => {
    if (!ac.createStereoPanner) return mus;
    const p = ac.createStereoPanner();
    p.pan.value = x;
    p.connect(mus);
    return p;
  };
  function pluckN(kind, t, m, v, x = 0, wet = 0.3) {
    const [b, r] = pl(kind, m),
      s = ac.createBufferSource(),
      g = ac.createGain();
    s.buffer = b;
    s.playbackRate.value = r * R(0.9985, 1.0015);
    g.gain.value = v;
    s.connect(g).connect(pan(x));
    send(g, wet);
    s.start(Math.max(t, ac.currentTime));
  }
  // viola y chelo: dos sierras, cuerpo resonante y vibrato que entra tarde
  function bow(t, m, d, v, x = 0, { cut = 1500, att = 0.09, wet = 0.45 } = {}) {
    const g = ac.createGain(),
      lp = ac.createBiquadFilter(),
      body = ac.createBiquadFilter(),
      vib = ac.createOscillator(),
      vg = ac.createGain();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cut * 0.45, t);
    lp.frequency.linearRampToValueAtTime(cut, t + att * 2);
    lp.frequency.linearRampToValueAtTime(cut * 0.6, t + d);
    body.type = 'peaking';
    body.frequency.value = 420;
    body.gain.value = 7;
    body.Q.value = 1.3;
    vib.frequency.value = R(4.9, 5.6);
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(d > 0.5 ? 9 : 2, t + Math.min(d, 0.7));
    vib.connect(vg);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + att);
    g.gain.linearRampToValueAtTime(v * 0.78, t + d * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + d + 0.14);
    for (const c of [-5, 5]) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(m);
      o.detune.value = c;
      vg.connect(o.detune);
      o.connect(lp);
      o.start(t);
      o.stop(t + d + 0.2);
    }
    vib.start(t);
    vib.stop(t + d + 0.2);
    lp.connect(body).connect(g).connect(pan(x));
    send(g, wet);
  }
  function organ(t, m, d, v) {
    for (const [k, a] of [
      [0, 1],
      [12, 0.45],
      [-12, 0.5],
    ]) {
      const o = ac.createOscillator(),
        g = ac.createGain();
      o.setPeriodicWave(organW);
      o.frequency.value = hz(m + k);
      o.detune.value = R(-3, 3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v * a, t + 0.05);
      g.gain.setValueAtTime(v * a, t + d - 0.03);
      g.gain.linearRampToValueAtTime(0.0001, t + d + 0.12);
      o.connect(g).connect(mus);
      if (!k) send(g, 0.55);
      o.start(t);
      o.stop(t + d + 0.2);
    }
  }
  function sing(t, m, d, v, att = 0.5) {
    for (const c of [-9, 2, 10]) {
      const o = ac.createOscillator(),
        g = ac.createGain(),
        l = ac.createOscillator(),
        lg = ac.createGain();
      o.type = 'sawtooth';
      o.frequency.value = hz(m);
      o.detune.value = c;
      l.frequency.value = R(4.3, 5.7);
      lg.gain.value = 8;
      l.connect(lg).connect(o.detune);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + Math.min(att, d * 0.45));
      g.gain.setValueAtTime(v, t + d * 0.75);
      g.gain.linearRampToValueAtTime(0.0001, t + d + 0.35);
      o.connect(g).connect(choirIn);
      for (const n of [o, l]) {
        n.start(t);
        n.stop(t + d + 0.4);
      }
    }
  }
  function drum(t, f, v, k = 0.32) {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.frequency.setValueAtTime(f * 1.9, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + k);
    o.connect(g).connect(mus);
    send(g, 0.3);
    o.start(t);
    o.stop(t + k + 0.05);
    hiss(t, 0.07, f * 9, 1, v * 0.35);
  }
  function hiss(t, d, f, q, v, type = 'bandpass') {
    const s = ac.createBufferSource(),
      b = ac.createBiquadFilter(),
      g = ac.createGain();
    s.buffer = noiseB;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    s.connect(b).connect(g).connect(mus);
    send(g, 0.2);
    s.start(t, Math.random());
    s.stop(t + d + 0.02);
  }

  // ────────────────────────────── La Folía, sin fin
  // i V i VII · III VII i V · i V i VII · III VII i-V i   (tercera menor o mayor según el grado)
  const FOL = [0, 7, 0, 10, 3, 10, 0, 7, 0, 7, 0, 10, 3, 10, 7, 0],
    MAJ = { 0: 0, 7: 1, 10: 1, 3: 1 };
  // melodía tradicional, en semitonos sobre la tónica: [negra, negra con puntillo, corchea]
  const TEMA = [
    [12, 12, 14],
    [11, 11, 11],
    [12, 12, 14],
    [14, 14, 15],
    [15, 15, 17],
    [14, 14, 15],
    [12, 12, 14],
    [11, 11, 11],
    [12, 12, 14],
    [11, 11, 11],
    [12, 12, 14],
    [14, 14, 15],
    [15, 15, 17],
    [14, 14, 12],
    [12, 11, 11],
    [12, 12, 12],
  ];
  const NAT = [0, 2, 3, 5, 7, 8, 10],
    ARM = [0, 2, 3, 5, 7, 8, 11];
  let bar = 0,
    nextT = 0,
    mood = 0,
    rest = 0,
    lvl = 0,
    beat = 1,
    key = 50,
    plan = {},
    prevV = [62, 65, 69],
    seed = 1;
  const rr = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const scaleOf = (deg) => (deg === 7 ? ARM : NAT);
  const toScale = (m, deg) => {
    // nota de la escala más cercana
    const sc = scaleOf(deg);
    for (let d = 0; d < 4; d++) for (const s of [0, d, -d]) if (sc.includes((((m + s) % 12) + 12) % 12)) return m + s;
    return m;
  };
  const step = (m, n, deg) => {
    const s = Math.sign(n);
    for (let i = Math.abs(n); i > 0; i--) {
      do m += s;
      while (!scaleOf(deg).includes(((m % 12) + 12) % 12));
    }
    return m;
  };
  const chordOf = (deg) => [deg, deg + (MAJ[deg] ? 4 : 3), deg + 7];
  function voicing(deg) {
    // cada voz del coro va a la nota del acorde que le pilla más cerca
    const pcs = chordOf(deg).map((p) => (((p + key) % 12) + 12) % 12);
    prevV = prevV.map((v, i) => {
      let b = v,
        d = 99;
      for (let m = 55; m < 77; m++) {
        const q = pcs.indexOf(m % 12);
        if (q < 0) continue;
        const e = Math.abs(m - v) + (q === i ? 0 : 1.2) + (Math.abs(m - (60 + i * 4)) > 7 ? 3 : 0);
        if (e < d) {
          d = e;
          b = m;
        }
      }
      return b;
    });
    return prevV;
  }
  function newPlan() {
    // cada vuelta de dieciséis compases elige una variación nueva
    seed = (Math.random() * 1e9) | 0 || 7;
    plan = {
      solo: ['viola', 'guit', 'clave', 'coro', 'viola'][(rr() * 5) | 0],
      arp: (rr() * 4) | 0,
      fig: (rr() * 5) | 0,
      tema: rr() < 0.55,
      orn: rr(),
      calla: rr() < 0.5,
    };
  }
  function schedule(danger, boss, biome, dark) {
    const i = bar % 16;
    if (i === 0) {
      newPlan();
      key = 50 + [0, -2, 3, -4, 1][biome || 0];
    }
    if (i === 0 && !lvl && !dark && !boss && bar && !rest) rest = 5 + ((Math.random() * 5) | 0);
    if (bar % 2 === 0 || rest) lvl = boss ? 3 : mood > 0.72 ? 2 : mood > 0.3 ? 1 : 0;
    const goal = 60 / [50, 64, 98, 114][lvl];
    beat += (goal - beat) * (goal < beat ? 0.75 : 0.35);
    const t = nextT,
      B = beat,
      L = B * 3,
      deg = FOL[i],
      nx = FOL[(i + 1) % 16],
      ch = chordOf(deg).map((c) => c + key),
      root = key + (deg > 7 ? deg - 12 : deg),
      half = i === 14, // i-V repartidos en el compás
      hum = () => R(-0.012, 0.012);
    if (rest && (lvl || dark)) rest = 0;
    if (rest) {
      // la música también calla: queda una nota de coro muy lejos y la mazmorra
      if (rest % 2) sing(t, key - 12 + (rest % 4 === 1 ? 0 : 7), L * 1.8, 0.012, 2.4);
      if (rest === 2) pluckN('guit', t + B, key + 12, 0.12, 0.2, 0.8);
      rest--;
      nextT += L;
      return;
    }
    if (!dark) {
      // bajo de viola
      if (lvl < 2) {
        bow(t, root - 12, lvl ? B * 1.95 : L * 0.95, lvl ? 0.17 : 0.13, -0.15, { cut: 780, att: 0.16 });
        if (lvl) bow(t + B * 2, half ? key - 5 : root - 12 + (rr() < 0.5 ? 7 : 12), B * 0.9, 0.12, -0.15, { cut: 780 });
      } else
        for (let k = 0; k < 6; k++)
          bow(t + k * B * 0.5, root - 12 + [0, 0, 7, 12, 7, half ? -1 : 0][k], B * 0.36, k % 3 ? 0.14 : 0.2, -0.2, {
            cut: 1050,
            att: 0.025,
            wet: 0.2,
          });
      // coro
      const vo = voicing(deg);
      if (lvl > 1 || i % 2 === 0)
        vo.forEach((m, k) =>
          sing(t, m, L * (lvl < 2 ? 1.9 : 0.96), [0.013, 0.013, 0.02, 0.032][lvl] * (k === 2 ? 1.15 : 1), [2.2, 1.2, 0.3, 0.12][lvl]),
        );
      if (lvl === 3) {
        [root - 12, ...ch].forEach((m, k) => organ(t, m, L * 0.94, k ? 0.03 : 0.07));
        if (i % 4 === 0) sing(t, ch[2] + 12, L * 1.9, 0.02, 0.4);
      }
      // guitarra: arpegio tranquilo o rasgueado de zarabanda
      if (lvl < 2) {
        const P = [
            [0, 1, 2, 3, 2, 1],
            [0, 2, 1, 2, 3, 2],
            [0, 1, 2, 1, 3, 2],
            [3, 2, 1, 0, 1, 2],
          ][plan.arp],
          nt = [ch[0], ch[1], ch[2], ch[0] + 12];
        for (let k = 0; k < 6; k++)
          if (k === 0 || rr() < (lvl ? 0.7 : 0.4))
            pluckN('guit', t + k * B * 0.5 + hum(), nt[P[k]] + (k === 0 ? 0 : 12), (k ? 0.17 : 0.27) * R(0.8, 1.1), 0.28, 0.42);
        pluckN('guit', t + hum(), root - 12 + 12, 0.24, 0.1, 0.4);
      } else {
        const st = lvl === 3 ? [0, 0.5, 1, 1.5, 2, 2.5] : i % 2 ? [0, 1, 1.5, 2, 2.5] : [0, 1, 2.5];
        st.forEach((b, n) => {
          const up = n % 2,
            nn = [root, ch[0], ch[1], ch[2], ch[0] + 12, ch[1] + 12];
          (up ? nn.reverse() : nn).forEach((m, k) => pluckN('guit', t + b * B + k * 0.013, m, (b === 1 ? 0.17 : 0.115) * (up ? 0.75 : 1), 0.3, 0.16));
        });
      }
      // voz solista
      const M = TEMA[i],
        nxt = key + TEMA[(i + 1) % 16][0],
        tones = [M[0], half ? 11 : M[1], M[2]].map((m) => m + key);
      if (lvl < 2) {
        if (!plan.calla || i > 7) {
          const say = (at, m, d, v) =>
            plan.solo === 'viola'
              ? bow(t + at, m, d, v * 0.62, 0.05, { cut: 2100, att: 0.12, wet: 0.65 })
              : plan.solo === 'coro'
                ? sing(t + at, m, d, v * 0.12, 0.25)
                : pluckN(
                    plan.solo === 'clave' ? 'clave' : 'guit',
                    t + at + hum(),
                    m + (plan.solo === 'clave' ? 12 : 12),
                    v * (plan.solo === 'clave' ? 0.8 : 1.3),
                    -0.25,
                    0.6,
                  );
          if (plan.tema || lvl) {
            say(0, tones[0], B * 0.9, 0.13);
            say(B, tones[1], B * 1.4, 0.16);
            say(B * 2.5, tones[2], B * 0.45, 0.11);
            if (plan.orn > 0.5 && rr() < 0.3) say(B * 0.86, step(tones[1], 1, deg), 0.09, 0.09);
          } else if (i % 2 === 0) say(B * (rr() < 0.5 ? 0 : 1), toScale(ch[(rr() * 3) | 0] + 12, deg), B * 2, 0.12);
        }
      } else {
        // disminuciones: cada tiempo se rompe en notas rápidas que conducen a la siguiente
        const N = lvl === 3 || plan.fig > 2 ? 4 : 2,
          tg = [tones[0], tones[1], half ? key + 11 : ch[(i + 1) % 3] + 12, nxt];
        for (let b = 0; b < 3; b++) {
          let m = tg[b];
          const go = tg[b + 1] - m;
          for (let k = 0; k < N; k++) {
            const q = [m, [step(m, 1, deg), m, step(m, -1, deg)][k - 1] ?? m][k ? 1 : 0],
              n =
                plan.fig === 0
                  ? [m, ch[0] + 12, ch[1] + 12, ch[2] + 12][k]
                  : plan.fig === 1
                    ? step(m, k * (Math.sign(go) || 1), deg)
                    : plan.fig === 2
                      ? [m, step(m, 2, deg), step(m, 1, deg), step(m, 3, deg)][k]
                      : plan.fig === 3
                        ? step(m, [0, -1, -2, -1][k], deg)
                        : q;
            pluckN('clave', t + (b + k / N) * B, n + 12, (k ? 0.12 : 0.18) * (lvl === 3 ? 1.1 : 0.9), -0.3, 0.22);
            if (lvl === 3 && k % 2 === 0) bow(t + (b + k / N) * B, n, (B / N) * 1.4, 0.055, 0.35, { cut: 2600, att: 0.02, wet: 0.3 });
          }
        }
        if (i % 8 === 7) for (let k = 0; k < 4; k++) pluckN('clave', t + B * 2 + k * B * 0.25, step(nxt, 4 - k, deg) + 12, 0.15, -0.3, 0.25);
      }
      // percusión
      if (lvl >= 1) drum(t, 62, [0, 0.1, 0.32, 0.52][lvl], 0.4);
      if (lvl >= 2) {
        drum(t + B * 1.5, 88, 0.2, 0.2);
        drum(t + B * 2, 74, 0.27, 0.25);
        for (let k = 0; k < 6; k++) hiss(t + k * B * 0.5, 0.06, 7200, 1.5, (k % 2 ? 0.022 : 0.045) * (lvl === 3 ? 0.7 : 0.35), 'highpass');
        if (lvl === 3) {
          drum(t + B * 2.5, 74, 0.25, 0.22);
          if (i % 4 === 3) for (let k = 0; k < 6; k++) drum(t + B * 2 + (k * B) / 6, 66, 0.12 + k * 0.05, 0.16);
        }
      }
      if (i === 0 && lvl > 1) play(14, 0.35, 0.2, 0, mus);
    } else {
      // tinieblas: solo un bordón de coro en semitonos y un corazón
      for (const m of [38, 45, 50, 51]) sing(t, m + (m > 46 ? (bar % 2) * 1 : 0), L, 0.026, 0.6);
      for (const b of [0, 0.32]) drum(t + b * B, 48, b ? 0.35 : 0.55, 0.3);
      drum(t + B * 1.5, 48, 0.55, 0.3);
      drum(t + B * 1.82, 48, 0.35, 0.3);
    }
    void nx;
    nextT += L;
    bar++;
  }

  let beatT = 0,
    ambT = 4,
    stepT = 0,
    walkT = 0,
    near = -1,
    foot = 0,
    wasDark = false;
  function tick(danger, boss, biome, s = {}) {
    if (!ac || ac.state !== 'running') return;
    const now = ac.currentTime;
    mood += (Math.min(1, danger / 9 + (boss ? 0.7 : 0)) - mood) * (danger ? 0.03 : 0.006);
    // cuánto se acerca la música: en calma apenas se adivina
    const nr = s.dark ? 1 : boss ? 3 : lvl;
    if (nr !== near) {
      near = nr;
      bed.gain.setTargetAtTime([0.34, 0.4, 0.5, 0.74][nr], now, 1.6);
      far.frequency.setTargetAtTime([1050, 1400, 2400, 6000][nr], now, 1.6);
    }
    if (nextT < now - 0.5) nextT = now + 0.1;
    if (!!s.dark !== wasDark) {
      // al apagar o encender la luz la música corta donde esté
      wasDark = !!s.dark;
      duck.gain.cancelScheduledValues(now);
      duck.gain.setValueAtTime(duck.gain.value, now);
      duck.gain.linearRampToValueAtTime(0.0001, now + (wasDark ? 0.12 : 0.03));
      duck.gain.linearRampToValueAtTime(1, now + (wasDark ? 1.1 : 2.6));
      nextT = now + (wasDark ? 0.9 : 1.6);
      if (!wasDark) bar = 0;
    }
    while (nextT < now + 0.4) schedule(danger, boss, biome, wasDark);
    if (s.walk && on.sfx) {
      stepT -= s.dt || 0.016;
      if (stepT <= 0) {
        // el pie izquierdo y el derecho pesan distinto, y al rato de andar el oído deja de atenderlos
        foot ^= 1;
        stepT = R(0.3, 0.37);
        walkT = Math.min(walkT + stepT, 12);
        if (s.wet) play(45, 0.16 * R(0.6, 1.1), foot ? 0.09 : -0.09);
        play(32, (s.wet ? 0.4 : 1) * (foot ? 0.34 : 0.24) * R(0.6, 1.1) * (1 - walkT * 0.045) * (danger ? 0.5 : 1), foot ? 0.09 : -0.09);
      }
    }
    if (!s.walk) walkT = Math.max(0, walkT - (s.dt || 0.016) * 2);
    // el corazón se acelera según baja la vida
    if (s.low > 0 && on.sfx) {
      beatT -= s.dt || 0.016;
      if (beatT <= 0) {
        beatT = 1.05 - s.low * 0.45;
        play(38, 0.5 + s.low * 0.5);
      }
    } else beatT = 0;
    ambT -= s.dt || 0.016;
    if (ambT <= 0 && s.play) {
      ambT = R(3, 9);
      play([40, 40, 41, 42, 43, 40][(Math.random() * 6) | 0], R(0.6, 1.2), R(-1, 1), 0, amb);
    }
  }
  return {
    start,
    play,
    tick,
    set(k, v) {
      on[k] = v;
      apply();
    },
    get ac() {
      return ac;
    },
    get out() {
      return out;
    },
    on,
    pause(p) {
      if (ac) p ? ac.suspend() : ac.resume().catch(() => {});
    },
    // para pruebas: renderiza sin altavoz
    async offline(sec, o = {}) {
      const keep = [ac, SR],
        c = new OfflineAudioContext(2, sec * 44100, 44100);
      build(c);
      bank = {};
      pluck = {};
      if (o.fx !== undefined) {
        cook(o.fx);
        nextT = 1e9;
        voices.length = crowd = crowdT = 0;
        last = {};
        play(o.fx, 1, 0);
        for (const [at, id, v, x, d] of o.scene || [])
          c.suspend(Math.floor((at * 44100) / 128) * (128 / 44100)).then(() => {
            play(id, v, x, d);
            c.resume();
          });
      } else {
        mood = o.mood || 0;
        const n = o.dark ? 1 : o.boss ? 3 : mood > 0.72 ? 2 : mood > 0.3 ? 1 : 0;
        bed.gain.value = [0.34, 0.4, 0.5, 0.74][n];
        far.frequency.value = [1050, 1400, 2400, 6000][n];
        while (nextT < sec) schedule(0, o.boss, o.biome || 0, o.dark);
      }
      const b = await c.startRendering();
      [ac, SR] = keep;
      return [b.getChannelData(0), b.getChannelData(1)];
    },
    ids: () => Object.keys(FX),
    work,
  };
})();
// este mismo archivo, abierto como segundo hilo, solo cocina
if (typeof document === 'undefined') onmessage = (e) => SND.work(e.data, postMessage);

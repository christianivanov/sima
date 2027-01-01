// Lo que Sima pone sobre el motor: sus zonas, su decorado y cómo se lee cada fotograma del núcleo.
'use strict';
const STAGE = (() => {
  const ZONES = [
    // ambiente, rim, niebla, gradación, rugosidad de muro, luz de fondo
    { air: [-.03, .35], amb: [0.011, 0.012, 0.015], rim: [0.3, 0.3, 0.32], fog: [0.13, 0.12, 0.11], grade: [1.04, 1.0, 0.93], shade: [0.76, 0.98, 1.2], rough: 0.06, bounce: [0.42, 0.33, 0.24] },
    {
      air: [-.42, .7], amb: [0.012, 0.015, 0.019],
      rim: [0.36, 0.42, 0.48],
      fog: [0.13, 0.145, 0.16],
      grade: [0.93, 1.0, 1.1],
      shade: [0.76, 0.92, 1.44],
      rough: 0.08,
      bounce: [0.42, 0.42, 0.42],
    },
    {
      air: [.75, .9], amb: [0.013, 0.01, 0.009],
      rim: [0.42, 0.27, 0.18],
      fog: [0.17, 0.11, 0.08],
      grade: [1.08, 0.97, 0.88],
      shade: [1.16, 0.78, 0.94],
      rough: 0.05,
      dry: true, // en la forja no hay agua
      bounce: [0.46, 0.27, 0.17],
    },
    {
      air: [.10, .8], amb: [0.011, 0.013, 0.01],
      rim: [0.31, 0.34, 0.27],
      fog: [0.12, 0.13, 0.095],
      grade: [0.97, 1.04, 0.88],
      shade: [0.82, 1.12, 0.84],
      rough: 0.17,
      bounce: [0.3, 0.32, 0.2],
    },
    { air: [.34, .45], amb: [0.01, 0.01, 0.014], rim: [0.34, 0.32, 0.42], fog: [0.1, 0.095, 0.125], grade: [1.0, 0.96, 1.08], shade: [0.96, 0.78, 1.46], rough: 0.03, bounce: [0.4, 0.3, 0.36] },
  ];

  // ── decorado: nace de la rejilla de muros, siempre igual para el mismo piso
  const retNear = (at, x, y, biome) => {
    const c = x - (x % 11) + 5;
    if (biome === 3) return false;
    for (let i = -2; i <= 2; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(c + i, y + j) === 1)) return false;
    return true;
  };
  function dress({ at, zone: biome, water, N }) {
    const colsB = [],
      banB = [],
      nicB = [],
      chaB = [],
      nicL = [],
      staB = [],
      canB = [],
      retB = [],
      winB = [];
    let slaB = [];
    const hs = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const meds = [],
      win = (x, y) => {
        if (biome === 3 || at(x, y) !== 1 || x % 6 !== 2 || hs(x + 3, y * 7) > 0.62) return false;
        for (let i = -1; i <= 1; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(x + i, y + j) === 1)) return false;
        for (let i = -4; i <= 4; i++) if ((x + i) % 11 === 5 && retNear(at, x + i, y, biome)) return false;
        return true;
      };
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const w = at(x, y);
        // vidriera: rosetón en el muro, haz de luz y su dibujo caído en el suelo
        if (win(x, y)) {
          const c = [
            [1, 0.92, 0.85],
            [0.8, 0.95, 1.1],
            [1.1, 0.85, 0.7],
            [1, 1, 1],
            [1, 0.9, 1.1],
          ][biome];
          winB.push(x + 0.5, 1.05, y + 1.05, 0.8, 0, 0, 0, 11, ...c, 1, 0, 0, 0, 0);
          winB.push(x + 0.5, 1.7, y + 1.08, 0.72, 0.35, -1.66, 2.5, 12, ...c, 1, 0, 0, 0, 0);
          slaB.push(x + 0.85, y + 3.15, 0.98, 1.3, 0, 15, 0, 0, ...c, 1);
          nicL.push(
            x + 0.8,
            y + 2.8,
            3.6,
            0,
            ...[
              [0.34, 0.2, 0.27],
              [0.18, 0.28, 0.42],
              [0.42, 0.18, 0.08],
              [0, 0, 0],
              [0.32, 0.2, 0.42],
            ][biome],
            0,
          );
        }
        // medallón de mármoles en las salas abiertas
        if (!w && biome !== 3 && x % 8 === 4 && y % 7 === 3 && hs(x, y + 5) < 0.6) {
          let ok = true;
          for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2; i++) if (at(x + i, y + j)) ok = false;
          if (ok) {
            meds.push([x, y]);
            slaB.unshift(x + 0.5, y + 0.5, 1.95, 1.95, 0, 17, 1, 0, hs(x, y), 0, 0, 1);
            const c = [
              [1, 0.78, 0.5],
              [0.6, 0.84, 1.2],
              [1.2, 0.5, 0.2],
              [0, 0, 0],
              [0.8, 0.6, 1.2],
            ][biome];
            winB.push(x - 0.7, 3.4, y - 1.3, 0.85, 1.2, -3.4, 1.9, 12, ...c.map((q) => q * 1.5), 1, 0, 0, 0, 0);
            nicL.push(x + 0.5, y + 0.6, 4.2, 0, ...c.map((q) => q * 0.42), 0);
          }
        }
        if (w === 2) {
          colsB.push(x + 0.5, 0, y + 0.5, 1, hs(x, y) * 6, 0, 0, 0, 0.9, 0.88, 0.86, 0, 0, 0, 0, 0);
          continue;
        }
        if (!w) {
          // lápidas en el suelo abierto y candelabros en los rincones
          const op = (r) => {
            for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (at(x + i, y + j)) return false;
            return true;
          };
          if (
            biome !== 2 &&
            x % 4 === 1 &&
            y % 5 === 2 &&
            hs(x + 9, y) < 0.42 &&
            op(1) &&
            !meds.some((m) => Math.abs(m[0] - x) < 4 && Math.abs(m[1] - y) < 4)
          )
            slaB.push(x + 0.5, y + 0.5, 0.62, 1.02, (hs(y, x) - 0.5) * 0.3 + (hs(x, y + 3) < 0.3 ? 1.5708 : 0), 14, 0, 0, hs(x, y), 0, 0, 1);
          if (at(x, y - 1) === 1 && (at(x - 1, y) === 1) !== (at(x + 1, y) === 1) && !at(x, y + 1) && hs(x, y * 3) < 0.6) {
            const sx = at(x - 1, y) === 1 ? -0.12 : 0.12;
            canB.push(x + 0.5 + sx, 0, y + 0.36, 1, hs(x, y) * 6, 0, 0, 0, 0.8, 0.78, 0.74, 0, 0, 0, 0, 0);
            nicL.push(x + 0.5 + sx, y + 0.5, 5.2, 0, 1.0, 0.56, 0.25, 0);
          }
          continue;
        }
        if (at(x, y + 1) === 1) continue;
        // retablo dorado donde haya cinco muros seguidos y sala delante
        let run = x % 11 === 5 && biome !== 3;
        for (let i = -2; i <= 2 && run; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(x + i, y + j) === 1)) run = false;
        if (run) {
          slaB.push(x + 0.5, y + 2.95, 0.95, 1.5, 0, 16, 1, 0, 1, 1, 1, 1);
          retB.push(x + 0.5, 0, y + 1.04, 1, 0, 0, 0, 0, 0.8, 0.78, 0.74, 0, 0, 0, 0, 0);
          for (const [a, b] of [
            [-0.9, 2.6],
            [0.9, 2.6],
            [0, 4.2],
          ])
            nicL.push(x + 0.5 + a, y + 1.7, b, 0, 0.8, 0.46, 0.2, 0);
        }
        const by = (n) => x % 11 >= 5 - n && x % 11 <= 5 + n && retNear(at, x, y, biome);
        // colgaduras, nichos con cráneos y cadenas en los muros que miran a cámara
        if (
          at(x - 1, y) === 1 &&
          at(x + 1, y) === 1 &&
          !at(x - 1, y + 1) &&
          !at(x + 1, y + 1) &&
          x % 3 === 1 &&
          !by(2) &&
          !win(x, y) &&
          !win(x + 1, y) &&
          !win(x - 1, y)
        ) {
          const k = hs(x, y),
            put = (b, c) => b.push(x + 0.5, 0, y + 1.03, 1, 0, hs(y, x) * 6, 0, 0, ...c, 0, 0, 0, 0, 0);
          if (k < 0.2)
            put(
              banB,
              [
                [0.42, 0.07, 0.06],
                [0.3, 0.3, 0.32],
                [0.32, 0.1, 0.04],
                [0.2, 0.19, 0.1],
                [0.17, 0.12, 0.2],
              ][biome],
            );
          else if (k < 0.5) {
            put(nicB, [0.85, 0.82, 0.76]);
            nicL.push(x + 0.5, y + 1.35, 3.1, 0, 0.62, 0.34, 0.15, 0);
          } else if (k < 0.68) put(chaB, [0.6, 0.55, 0.5]);
          else if (k < 0.86) {
            put(staB, [0.8, 0.77, 0.72]);
            for (const s of [-0.7, 0.7]) nicL.push(x + 0.5 + s, y + 1.4, 2.4, 0, 0.42, 0.23, 0.1, 0);
          }
        }
      }
    // ni alfombras ni lápidas dentro del agua
    const dry = (x, y, a, b) => [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => water[Math.floor((y + j * b * 0.9) * 2) * N * 2 + Math.floor((x + i * a * 0.9) * 2)] < 126));
    slaB = Array.from({ length: slaB.length / 12 }, (_, i) => slaB.slice(i * 12, i * 12 + 12)).filter((s) => s[5] === 15 || dry(...s)).flat();
    return {
      props: [
        { mesh: 20, data: colsB },
        { mesh: 40, data: canB },
        { mesh: 39, data: staB, cast: false },
        { mesh: 38, data: chaB, cast: false },
        { mesh: 37, data: nicB, cast: false },
        { mesh: 32, data: banB, cast: false },
        { mesh: 41, data: retB, cast: false },
      ],
      lights: nicL,
      slabs: slaB,
      beams: winB,
    };
  }

  // ── fotograma
  let zone = 0;
  const FLAT = new Set([15, 20, 25]); // mallas que no dan sombra, además de todo lo que pasa de 27
  // el jefe y dos de las criaturas cambian de cuerpo según la zona
  const mesh = (i) => (i === 23 ? [23, 33, 34, 35, 36][zone] : zone === 0 && i === 11 ? 45 : zone === 0 && i === 14 ? 46 : i);
  // get(n) da la lista n del núcleo y h es su tabla de números sueltos
  function scene(get, h) {
    zone = h[24];
    const odd = get(44),
      // en el agua, desde la segunda planta, el héroe no se ve a sí mismo
      lost = odd.length > 0 && h[6] >= 2,
      figures = Array.from({ length: 32 }, (_, i) => ({ mesh: mesh(i), data: get(i), self: i < 3, mirror: !(lost && i < 3), cast: i < 28 && !FLAT.has(i) })),
      life = h[0] / h[1];
    figures.push({ mesh: 42, data: odd, scene: false, cast: false }, { mesh: 43, data: get(45), mirror: false, cast: false }, { mesh: 44, data: get(46), cast: false });
    return {
      hero: [h[17], h[18]],
      at: [h[26], h[27]],
      figures,
      lights: get(34),
      carried: h[41] > 0.01 ? 2 : 1,
      ground: get(33),
      air: get(32),
      waves: get(42),
      dark: h[41],
      snuff: h[45],
      hurt: h[15],
      low: life < 0.35 && !h[19] ? 1 - life / 0.35 : 0,
      gray: h[19] ? 0.85 : 0,
      tide: [h[57], h[58], h[59], h[56]],
    };
  }
  return {
    zones: ZONES,
    wgsl: { tiles: 'stage/tiles.wgsl', dress: 'stage/dress.wgsl', marks: 'stage/marks.wgsl' },
    warm: new Set([19, 22, 37, 39, 40, 41]), // mallas con velas del decorado
    models: MODELS.build,
    palette: PAL.lut,
    dress,
    scene,
  };
})();

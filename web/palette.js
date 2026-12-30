// Paleta única del juego: 84 tonos de óleo viejo. Todo (escena, iconos, marcos) acaba cayendo en ella.
'use strict';
const PAL = (() => {
  const HEX = (
    '050404 0b0908 14100d 1e1813 2a2119 3a2d20 4d3b28 654c31 80623d 9c7b4d b99763 d3b684 e8d5aa f7ecd0 ' + // sombra, ocre, hueso
    '160b05 2a1608 45240c 663610 8a4c15 b0681c d28a2b eaac45 f8cd72 fee9ab ' + // pan de oro
    '140506 260809 3f0b0d 5c0f11 7d1518 a01e1f c4342c e0573f f08a62 ' + // sangre
    '1c0f06 381604 60240a 943a0c c9560f f07c1c ffab3a ffd968 ' + // brasa
    '08090b 101316 1a1f23 273036 38444b 4e5d64 6b7c82 8e9ea1 b4c0bf d9e0db ' + // piedra fría
    '060a14 0c1629 142544 1f3c69 2f5f97 4a8cc4 78b8e2 b2ddf2 e4f6fb ' + // azul mágico
    '0c0713 1b1029 301c47 4c2f6d 71499a 9a70c4 c4a0e3 ' + // violeta
    '080b05 131a0b 212c12 36431d 53602c 778143 a3a765 ' + // musgo
    '1e1210 38231c 583a2c 80573f a87b5a cba07c 27584e 4b9a83 93d6b8'
  ) // piel y verdín
    .split(' ')
    .map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const lab = (r, g, b) => {
    r = lin(r);
    g = lin(g);
    b = lin(b);
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b),
      m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b),
      s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  };
  const LAB = HEX.map((c) => lab(...c));
  function near(r, g, b) {
    const q = lab(r, g, b);
    let d = 1e9,
      n = 0;
    for (let i = 0; i < LAB.length; i++) {
      const p = LAB[i],
        e = (p[0] - q[0]) ** 2 * 1.5 + (p[1] - q[1]) ** 2 * 1.9 + (p[2] - q[2]) ** 2 * 1.9;
      if (e < d) {
        d = e;
        n = i;
      }
    }
    return n;
  }
  // tabla 32×32×32 → color de la paleta, como textura de 1024×32
  let table;
  function lut() {
    if (table) return table;
    table = new Uint8Array(1024 * 32 * 4);
    for (let b = 0; b < 32; b++)
      for (let g = 0; g < 32; g++)
        for (let r = 0; r < 32; r++) {
          const c = HEX[near((r * 255) / 31, (g * 255) / 31, (b * 255) / 31)],
            i = (g * 1024 + b * 32 + r) * 4;
          table[i] = c[0];
          table[i + 1] = c[1];
          table[i + 2] = c[2];
          table[i + 3] = 255;
        }
    return table;
  }
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
  // pasa una imagen a la paleta con tramado; los píxeles medio transparentes se vuelven sólidos o nada
  function quantize(im, amp = 26) {
    const t = lut(),
      d = im.data,
      w = im.width;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 110) {
        d[i + 3] = 0;
        continue;
      }
      const x = (i / 4) % w,
        y = ((i / 4) | 0) / w,
        k = BAY[((y | 0) % 4) * 4 + (x % 4)] * amp,
        q = (v) => Math.max(0, Math.min(31, Math.round(((v + k) * 31) / 255))),
        j = (q(d[i + 1]) * 1024 + q(d[i + 2]) * 32 + q(d[i])) * 4;
      d[i] = t[j];
      d[i + 1] = t[j + 1];
      d[i + 2] = t[j + 2];
      d[i + 3] = 255;
    }
    return im;
  }
  return { HEX, lut, quantize, BAY };
})();

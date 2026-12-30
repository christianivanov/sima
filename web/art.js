// Ilustraciones del juego: iconos, relieves dorados y marcos. Se pintan en el navegador y se pasan a la paleta.
'use strict';
const ART = (() => {
  const TAU = Math.PI * 2,
    cv = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
    ctx = (c) => c.getContext('2d', { willReadFrequently: true }),
    rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646,
    hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)),
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ── rasterizador de mallas: la misma escultura del juego, hecha sprite
  function raster(
    v,
    {
      size = 48,
      yaw = -0.45,
      pitch = 0.22,
      scale = 28,
      cy = 1,
      tint = [0.5, 0.5, 0.5],
      light = [-0.6, 0.62, 0.5],
      roll = 0,
      warm = [1.7, 1.25, 0.8],
      fill = 0.05,
      edge = 0.22,
    },
  ) {
    const S = size,
      col = new Float32Array(S * S * 3),
      zb = new Float32Array(S * S).fill(-1e9),
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      cr = Math.cos(roll),
      sr = Math.sin(roll);
    const tr = (x, y, z) => {
      const X = cs * x + sn * z,
        Z = -sn * x + cs * z,
        Y = cp * y - sp * Z;
      return [cr * X - sr * Y, sr * X + cr * Y, sp * y + cp * Z];
    };
    for (let k = 0; k < v.length; k += 45) {
      const P = [],
        C = [];
      for (let q = 0; q < 3; q++) {
        const o = k + q * 15,
          a = tr(v[o], v[o + 1] - cy, v[o + 2]),
          n = tr(v[o + 3], v[o + 4], v[o + 5]);
        P.push([S / 2 + a[0] * scale, S / 2 - a[1] * scale, a[2]]);
        const d = Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]),
          df = d * (0.35 + 0.65 * d),
          hl = Math.pow(d, 14) * 0.5,
          rim = Math.pow(1 - Math.max(0, n[2]), 3) * Math.max(0, n[0]) * edge,
          e = v[o + 9],
          t = v[o + 11],
          // oro y acero reflejan: horizonte oscuro y golpe de luz, como en la partida
          R = v[o + 6],
          Bl = v[o + 8],
          au = t < 0.5 && e < 0.05 && R > 0.34 && R > Bl * 2,
          fe = t < 0.5 && e < 0.05 && R > 0.26 && R < 0.8 && Math.abs(R - Bl) < 0.06,
          rf = (2 * n[2] * (-0.35 * n[0] + 0.85 * n[1] + 0.35 * n[2]) - 0.35) / 0.984,
          mt = au || fe ? 0.3 + 1.5 * Math.pow(Math.max(0, rf), 1.6) + (rf < -0.35 ? 0.35 : 0) : 0,
          mw = au ? [1.15, 0.98, 0.7] : [1.02, 0.98, 0.98];
        C.push(
          [0, 1, 2].map(
            (m) =>
              v[o + 6 + m] * (1 - t + t * tint[m] * 1.9) * (mt ? fill + (mt * 0.75 + df * 0.5) * mw[m] : fill + df * warm[m]) +
              hl * warm[m] * 0.35 +
              rim * [0.5, 0.6, 0.8][m] +
              v[o + 6 + m] * (1 - t + t * tint[m] * 1.5) * e,
          ),
        );
      }
      const [A, B, D] = P,
        ar = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      if (Math.abs(ar) < 1e-6) continue;
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], D[0]))),
        x1 = Math.min(S - 1, Math.ceil(Math.max(A[0], B[0], D[0]))),
        y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], D[1]))),
        y1 = Math.min(S - 1, Math.ceil(Math.max(A[1], B[1], D[1])));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5,
            py = y + 0.5,
            w1 = ((px - A[0]) * (D[1] - A[1]) - (py - A[1]) * (D[0] - A[0])) / ar,
            w2 = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / ar,
            w0 = 1 - w1 - w2;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = A[2] * w0 + B[2] * w1 + D[2] * w2,
            q = y * S + x;
          if (z < zb[q]) continue;
          zb[q] = z;
          for (let m = 0; m < 3; m++) col[q * 3 + m] = C[0][m] * w0 + C[1][m] * w1 + C[2][m] * w2;
        }
    }
    const c = cv(S),
      g = ctx(c),
      im = g.createImageData(S, S);
    for (let q = 0; q < S * S; q++) {
      if (zb[q] > -1e8) {
        for (let m = 0; m < 3; m++) im.data[q * 4 + m] = 255 * Math.pow(Math.min(1, col[q * 3 + m]), 0.6);
        im.data[q * 4 + 3] = 255;
        // arista interior donde salta la profundidad
        const u = q >= S ? zb[q - S] : -1e9,
          l = q % S ? zb[q - 1] : -1e9;
        if ((u > -1e8 && u - zb[q] > 0.09) || (l > -1e8 && l - zb[q] > 0.09)) for (let m = 0; m < 3; m++) im.data[q * 4 + m] *= 0.35;
      } else if (
        (q % S && zb[q - 1] > -1e8) ||
        (q % S < S - 1 && zb[q + 1] > -1e8) ||
        (q >= S && zb[q - S] > -1e8) ||
        (q < S * (S - 1) && zb[q + S] > -1e8)
      ) {
        im.data[q * 4 + 3] = 254;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  // ── relieve tallado: se dibuja un mapa de alturas y se ilumina como talla dorada
  const RAMP = {
    gold: ['#160b05', '#2a1608', '#45240c', '#663610', '#8a4c15', '#b0681c', '#d28a2b', '#eaac45', '#f8cd72', '#fee9ab'],
    dim: ['#050404', '#0b0908', '#14100d', '#1c140d', '#26190e', '#342110', '#452b13', '#5a3817', '#73481c', '#8a5a24'],
    bone: ['#14100d', '#2a2119', '#3a2d20', '#4d3b28', '#654c31', '#80623d', '#9c7b4d', '#b99763', '#d3b684', '#f7ecd0'],
    iron: ['#050404', '#08090b', '#101316', '#1a1f23', '#273036', '#38444b', '#4e5d64', '#6b7c82', '#8e9ea1', '#d9e0db'],
    fire: ['#1c0f06', '#381604', '#60240a', '#7a2f0b', '#943a0c', '#c9560f', '#f07c1c', '#ffab3a', '#ffd968', '#fee9ab'],
    ice: ['#060a14', '#0c1629', '#142544', '#1f3c69', '#2f5f97', '#4a8cc4', '#61a2d2', '#78b8e2', '#b2ddf2', '#e4f6fb'],
    volt: ['#0c0713', '#1b1029', '#301c47', '#4c2f6d', '#5e3c83', '#71499a', '#9a70c4', '#b48ad6', '#c4a0e3', '#f7ecd0'],
    blood: ['#140506', '#260809', '#3f0b0d', '#5c0f11', '#7d1518', '#a01e1f', '#c4342c', '#d2463a', '#e0573f', '#f08a62'],
    verdi: ['#080b05', '#131a0b', '#17302c', '#1f3f39', '#27584e', '#397967', '#4b9a83', '#6fb79d', '#93d6b8', '#f7ecd0'],
  };
  for (const k in RAMP) RAMP[k] = RAMP[k].map(hex);
  function lightUp(h, ramp = 'gold', { k = 5, amb = 0.1, cut = 6, line = true } = {}) {
    const w = h.width,
      H = h.height,
      src = ctx(h).getImageData(0, 0, w, H).data,
      c = cv(w, H),
      g = ctx(c),
      im = g.createImageData(w, H),
      R = RAMP[ramp],
      at = (x, y) => src[(clamp(y, 0, H - 1) * w + clamp(x, 0, w - 1)) * 4] / 255;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4,
          v = at(x, y);
        if (src[i] < cut && src[i + 3] < 250) {
          if (line && Math.max(at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)) * 255 >= cut) im.data[i + 3] = 255;
          continue;
        }
        const dx = at(x + 1, y) - at(x - 1, y),
          dy = at(x, y + 1) - at(x, y - 1),
          l = Math.hypot(dx * k, dy * k, 1),
          n = [(-dx * k) / l, (-dy * k) / l, 1 / l],
          d = Math.max(0, n[0] * -0.52 + n[1] * -0.62 + n[2] * 0.58),
          s = Math.pow(d, 9) * 0.55,
          q = clamp((amb + d * 0.8) * (0.45 + 0.65 * v) + s * v + (PAL.BAY[(y % 4) * 4 + (x % 4)] * 0.7) / R.length, 0, 0.999) * R.length,
          p = R[q | 0];
        im.data.set([p[0], p[1], p[2], 255], i);
      }
    g.putImageData(im, 0, 0);
    return c;
  }
  // golpes de gubia sobre el mapa de alturas
  const heightmap = (w, h, base) => {
    const c = cv(w, h),
      g = ctx(c);
    if (base !== undefined) {
      g.fillStyle = `rgb(${base},${base},${base})`;
      g.fillRect(0, 0, w, h);
    }
    g.globalCompositeOperation = 'lighten';
    return [c, g];
  };
  const dab = (g, x, y, r, v = 255) => {
    const q = g.createRadialGradient(x, y, 0, x, y, r),
      c = (k) => `rgb(${(v * k) | 0},${(v * k) | 0},${(v * k) | 0})`;
    q.addColorStop(0, c(1));
    q.addColorStop(0.55, c(0.8));
    q.addColorStop(0.85, c(0.42));
    q.addColorStop(1, c(0.1));
    g.fillStyle = q;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  // voluta de acanto: espiral que se afina, con hojas hacia fuera
  function scroll(g, x, y, r, a0, dir, turns = 1.35, v = 230) {
    for (let i = 0; i <= 60; i++) {
      const t = i / 60,
        a = a0 + dir * t * turns * TAU,
        q = r * Math.pow(1 - t, 0.85),
        px = x + Math.cos(a) * q,
        py = y + Math.sin(a) * q;
      dab(g, px, py, Math.max(1.1, r * 0.17 * (1 - t * 0.6)), v * (0.7 + 0.3 * t));
      if (i % 7 === 3 && t < 0.72)
        for (let k = 1; k < 5; k++) {
          const b = a + dir * -0.55 * (k / 5);
          dab(g, px + Math.cos(b) * k * r * 0.075, py + Math.sin(b) * k * r * 0.075, r * 0.105 * (1 - k * 0.17), v * (0.9 - k * 0.1));
        }
    }
    dab(g, x, y, r * 0.16, 255);
  }
  function leaf(g, x, y, l, a, v = 220) {
    for (let i = 0; i < 9; i++) {
      const t = i / 8,
        w = Math.sin(t * Math.PI * 0.9 + 0.25) * l * 0.2,
        px = x + Math.cos(a) * l * t,
        py = y + Math.sin(a) * l * t;
      for (const s of [-1, 0, 1])
        dab(g, px + Math.cos(a + 1.57) * w * s * 0.8, py + Math.sin(a + 1.57) * w * s * 0.8, l * 0.12 * (1.15 - t * 0.6), v * (s ? 0.72 : 1));
    }
  }
  const mirror = (q) => {
    const w = q.width,
      c = cv(w * 2, q.height * 2),
      g = ctx(c);
    for (const [sx, sy] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      g.setTransform(sx, 0, 0, sy, sx < 0 ? w * 2 : 0, sy < 0 ? q.height * 2 : 0);
      g.drawImage(q, 0, 0);
    }
    return c;
  };

  // ── glifos (los trazos de TXT) convertidos en relieve
  function glyph(g, key, x, y, s) {
    const src = TXT.raw(key);
    g.save();
    g.translate(x, y);
    g.scale(s / 24, s / 24);
    g.lineCap = g.lineJoin = 'round';
    for (const m of src.matchAll(/<(path|circle)([^>]*)>/g)) {
      const at = (n) => (m[2].match(new RegExp(n + '="([^"]*)"')) || [])[1],
        p = new Path2D(),
        no = at('fill') === 'none';
      if (m[1] === 'circle') p.arc(+at('cx'), +at('cy'), +at('r'), 0, 7);
      else
        p.addPath(
          new Path2D(at('d')),
          new DOMMatrix(
            (at('transform') || '').startsWith('translate')
              ? `translate(${at('transform')
                  .match(/-?[\d.]+/g)
                  .join('px,')}px)`
              : '',
          ),
        );
      if (!no) g.fill(p, at('fill-rule') || 'nonzero');
      g.lineWidth = (+at('stroke-width') || 1.3) * (no ? 1.35 : 0.7);
      g.stroke(p);
    }
    g.restore();
  }
  function emboss(key, size, ramp, bg) {
    // talla con bisel: el mismo trazo cada vez más pequeño y más alto
    const [h, g] = heightmap(size, size);
    const mask = cv(size * 2),
      mg = ctx(mask);
    mg.fillStyle = mg.strokeStyle = '#fff';
    glyph(mg, key, size * 0.38, size * 0.38, size * 1.24);
    g.imageSmoothingEnabled = true;
    for (const [b, v] of [
      [2.6, 0.35],
      [1.5, 0.6],
      [0.7, 0.85],
      [0, 1],
    ]) {
      g.globalAlpha = v;
      g.filter = b ? `blur(${b}px)` : 'none';
      g.drawImage(mask, 0, 0, size, size);
    }
    g.filter = 'none';
    // recorta el desenfoque sobrante
    const d = g.getImageData(0, 0, size, size),
      m2 = cv(size),
      m3 = ctx(m2);
    m3.drawImage(mask, 0, 0, size, size);
    const md = m3.getImageData(0, 0, size, size).data;
    for (let i = 0; i < d.data.length; i += 4) {
      const v = (d.data[i] * d.data[i + 3]) / 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = md[i + 3] > 60 ? Math.max(40, v) : 0;
      d.data[i + 3] = md[i + 3] > 60 ? 255 : 0;
    }
    g.globalCompositeOperation = 'copy';
    g.putImageData(d, 0, 0);
    return lightUp(h, ramp, { k: 4.2, amb: 0.2 });
  }

  // ── fondos y pinceladas de luz para los cuadros de habilidades
  const paint = (size, f, amp = 22) => {
    const c = cv(size),
      g = ctx(c);
    f(g, size);
    const im = PAL.quantize(g.getImageData(0, 0, size, size), amp);
    g.putImageData(im, 0, 0);
    return c;
  };
  const back = (g, S, a, b, x = 0.5, y = 0.45) => {
    const q = g.createRadialGradient(S * x, S * y, 1, S * x, S * y, S * 0.75);
    q.addColorStop(0, a);
    q.addColorStop(0.55, b);
    q.addColorStop(1, '#050404');
    g.fillStyle = q;
    g.fillRect(0, 0, S, S);
  };
  const glow = (g, x, y, r, c, a = 1) => {
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, c);
    q.addColorStop(1, c.slice(0, 7) + '00');
    g.globalAlpha = a;
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = q;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  };
  const line = (g, pts, w, c) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.stroke();
  };
  const bolt = (g, x0, y0, x1, y1, r, c, n = 7, j = 5) => {
    const p = [[x0, y0]];
    for (let i = 1; i < n; i++) p.push([x0 + ((x1 - x0) * i) / n + (r() - 0.5) * j, y0 + ((y1 - y0) * i) / n + (r() - 0.5) * j]);
    p.push([x1, y1]);
    line(g, p, 4, c + '66');
    line(g, p, 2, c);
    line(g, p, 1, '#ffffff');
    return p;
  };
  // nimbo de santo: quince rayos, doble aro y resplandor
  const nimbus = (g, x, y, r, n = 15, arc = 2.42) => {
    glow(g, x, y, r * 1.25, '#8a4c15', 0.8);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 2 * arc - arc,
        l = i % 2 ? r * 0.78 : r,
        p = (q, k) => [x + Math.sin(a + q) * k, y - Math.cos(a + q) * k];
      for (const [w, c] of [
        [0.11, '#8a4c15'],
        [0.05, i % 2 ? '#d28a2b' : '#f8cd72'],
      ]) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(...p(-w, r * 0.55));
        g.lineTo(...p(0, l));
        g.lineTo(...p(w, r * 0.55));
        g.fill();
      }
    }
    for (const [k, w, c] of [
      [0.5, 2.4, '#8a4c15'],
      [0.5, 1.1, '#fee9ab'],
      [0.38, 1, '#b0681c'],
    ]) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.arc(x, y, r * k, 0, TAU);
      g.stroke();
    }
  };
  // orla grabada: marco fino, esquinas de hoja y ráfaga de fondo según la rareza
  const engrave = (g, S, c, rays = 0) => {
    g.strokeStyle = c;
    if (rays) {
      g.globalAlpha = 0.24;
      g.fillStyle = c;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TAU,
          w = Math.PI / rays / 2;
        g.beginPath();
        g.moveTo(S / 2, S / 2);
        g.lineTo(S / 2 + Math.cos(a - w) * S, S / 2 + Math.sin(a - w) * S);
        g.lineTo(S / 2 + Math.cos(a + w) * S, S / 2 + Math.sin(a + w) * S);
        g.fill();
      }
    }
    g.globalAlpha = 0.75;
    g.lineWidth = 1;
    g.strokeRect(2.5, 2.5, S - 5, S - 5);
    for (const [x, y, u, v] of [
      [0, 0, 1, 1],
      [S, 0, -1, 1],
      [0, S, 1, -1],
      [S, S, -1, -1],
    ]) {
      g.beginPath();
      g.arc(x + u * 6, y + v * 6, 4, 0, TAU);
      g.moveTo(x + u * 10, y + v * 4);
      g.quadraticCurveTo(x + u * 16, y + v * 4, x + u * 17, y + v * 9);
      g.moveTo(x + u * 4, y + v * 10);
      g.quadraticCurveTo(x + u * 4, y + v * 16, x + u * 9, y + v * 17);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const spr = (key, o) => raster(MODELS.mesh(key), o);
  const ground = (g, S, c = '#1e1813') => {
    g.fillStyle = c;
    g.fillRect(0, S * 0.78, S, S);
    for (let i = 0; i < 9; i++)
      line(
        g,
        [
          [i * S * 0.16 - 6, S],
          [i * S * 0.12 + 3, S * 0.78],
        ],
        1,
        '#0b0908',
      );
  };
  const SK = [
    // bola de fuego
    (g, S) => {
      back(g, S, '#7d2a10', '#24100a', 0.62, 0.4);
      const r = rnd(7);
      for (let i = 0; i < 60; i++) {
        const t = r();
        glow(
          g,
          S * (0.66 - t * 0.6) + (r() - 0.5) * S * 0.2 * (0.4 + t),
          S * (0.38 + t * 0.5) + (r() - 0.5) * S * 0.18,
          S * (0.2 - t * 0.13),
          t < 0.4 ? '#ffab3a' : '#c9560f',
          0.42,
        );
      }
      glow(g, S * 0.66, S * 0.38, S * 0.27, '#ffd968');
      glow(g, S * 0.68, S * 0.36, S * 0.17, '#ffffff');
    },
    // arco voltaico
    (g, S) => {
      back(g, S, '#3b2359', '#150c20', 0.5, 0.3);
      const r = rnd(21);
      glow(g, S * 0.2, S * 0.14, S * 0.4, '#71499a', 0.8);
      const p = bolt(g, S * 0.14, S * 0.06, S * 0.86, S * 0.9, r, '#9a70c4', 8, S * 0.2);
      bolt(g, ...p[3], S * 0.92, S * 0.34, r, '#71499a', 5, S * 0.14);
      bolt(g, ...p[5], S * 0.22, S * 0.86, r, '#71499a', 5, S * 0.14);
      for (const q of [p[3], p[5], p[8]]) glow(g, ...q, S * 0.16, '#c4a0e3');
    },
    // nova de escarcha
    (g, S) => {
      back(g, S, '#1f3c69', '#0a1222');
      for (let i = 0; i < 14; i++) {
        const a = (i * TAU) / 14,
          l = S * (i % 2 ? 0.44 : 0.33),
          x = S / 2,
          y = S / 2,
          w = 0.13;
        g.fillStyle = i % 2 ? '#4a8cc4' : '#2f5f97';
        g.beginPath();
        g.moveTo(x + Math.cos(a - w) * l * 0.4, y + Math.sin(a - w) * l * 0.4);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.lineTo(x + Math.cos(a + w) * l * 0.4, y + Math.sin(a + w) * l * 0.4);
        g.fill();
        line(
          g,
          [
            [x + Math.cos(a) * l * 0.35, y + Math.sin(a) * l * 0.35],
            [x + Math.cos(a) * l * 0.95, y + Math.sin(a) * l * 0.95],
          ],
          1,
          '#e4f6fb',
        );
      }
      glow(g, S / 2, S / 2, S * 0.34, '#78b8e2');
      glow(g, S / 2, S / 2, S * 0.16, '#ffffff');
    },
    // disparo en abanico
    (g, S) => {
      back(g, S, '#4d3b28', '#14100d', 0.5, 0.8);
      for (const a of [-0.62, 0, 0.62]) {
        const x = S / 2 + Math.sin(a) * S * 0.12,
          y = S * 0.92,
          X = S / 2 + Math.sin(a) * S * 0.56,
          Y = S * 0.92 - Math.cos(a) * S * 0.78;
        line(
          g,
          [
            [x, y],
            [X, Y],
          ],
          3,
          '#0b0908',
        );
        line(
          g,
          [
            [x, y],
            [X, Y],
          ],
          1.4,
          '#b99763',
        );
        g.save();
        g.translate(X, Y);
        g.rotate(a);
        g.fillStyle = '#d9e0db';
        g.beginPath();
        g.moveTo(0, -S * 0.1);
        g.lineTo(S * 0.065, S * 0.06);
        g.lineTo(0, S * 0.02);
        g.lineTo(-S * 0.065, S * 0.06);
        g.fill();
        g.fillStyle = '#6b7c82';
        g.beginPath();
        g.moveTo(0, -S * 0.1);
        g.lineTo(S * 0.065, S * 0.06);
        g.lineTo(0, S * 0.02);
        g.fill();
        g.restore();
        glow(g, X, Y, S * 0.12, '#eaac45', 0.5);
      }
    },
    // lluvia de agujas
    (g, S) => {
      back(g, S, '#38444b', '#101316', 0.5, 0.1);
      ground(g, S);
      const r = rnd(5);
      for (let i = 0; i < 15; i++) {
        const x = S * (0.08 + r() * 0.86),
          y = S * (0.1 + r() * 0.62),
          l = S * (0.22 + r() * 0.14);
        line(
          g,
          [
            [x + l * 0.3, y - l],
            [x, y],
          ],
          2.6,
          '#08090b',
        );
        line(
          g,
          [
            [x + l * 0.3, y - l],
            [x, y],
          ],
          1,
          i % 3 ? '#8e9ea1' : '#d9e0db',
        );
        glow(g, x, y, 3, '#d9e0db', 0.7);
      }
    },
    // torbellino
    (g, S) => {
      back(g, S, '#5c0f11', '#140506');
      for (let k = 0; k < 3; k++)
        for (let i = 0; i < 40; i++) {
          const t = i / 40,
            a = (k * TAU) / 3 + t * 3.6,
            r = S * (0.1 + t * 0.36);
          g.fillStyle = `rgba(${220 - t * 90},${215 - t * 120},${200 - t * 120},${0.9 - t * 0.55})`;
          g.beginPath();
          g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r * 0.82, S * 0.055 * (1.2 - t * 0.7), 0, 7);
          g.fill();
        }
      glow(g, S / 2, S / 2, S * 0.18, '#f08a62');
    },
    // grieta
    (g, S) => {
      back(g, S, '#3a2d20', '#0b0908', 0.5, 0.95);
      const r = rnd(12),
        p = [];
      for (let i = 0; i < 9; i++) p.push([S * (0.5 + (r() - 0.5) * 0.3), S * (0.06 + i * 0.12)]);
      for (let i = 0; i < 12; i++) {
        const y = S * (0.1 + r() * 0.8),
          s = r() < 0.5 ? -1 : 1,
          x = S / 2 + s * S * (0.2 + r() * 0.2),
          q = S * (0.06 + r() * 0.08);
        g.fillStyle = ['#4d3b28', '#654c31', '#3a2d20'][i % 3];
        g.fillRect(x - q, y - q * 0.7, q * 2, q * 1.3);
        g.fillStyle = '#80623d';
        g.fillRect(x - q, y - q * 0.7, q * 2, 1);
      }
      line(g, p, 9, '#050404');
      line(g, p, 5, '#943a0c');
      line(g, p, 2.4, '#ffab3a');
      line(g, p, 1, '#fee9ab');
      for (const q of p) glow(g, ...q, S * 0.14, '#c9560f', 0.6);
    },
    // orbe de tormenta
    (g, S) => {
      back(g, S, '#301c47', '#0c0713');
      const r = rnd(33);
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7 + 0.3;
        bolt(
          g,
          S / 2 + Math.cos(a) * S * 0.2,
          S / 2 + Math.sin(a) * S * 0.2,
          S / 2 + Math.cos(a) * S * 0.48,
          S / 2 + Math.sin(a) * S * 0.48,
          r,
          '#71499a',
          4,
          S * 0.1,
        );
      }
      g.fillStyle = '#1b1029';
      g.beginPath();
      g.arc(S / 2, S / 2, S * 0.25, 0, 7);
      g.fill();
      glow(g, S * 0.5, S * 0.5, S * 0.3, '#9a70c4', 0.9);
      glow(g, S * 0.44, S * 0.42, S * 0.14, '#ffffff', 0.9);
    },
    // cráneos
    (g, S) => {
      back(g, S, '#27584e', '#080b05', 0.5, 0.5);
      const r = rnd(8);
      for (let i = 0; i < 46; i++) glow(g, S * (0.2 + r() * 0.6), S * (0.08 + r() * 0.6), S * (0.05 + r() * 0.1), '#4b9a83', 0.35);
      g.drawImage(spr('skull', { size: S, scale: S * 1.95, cy: -0.03, yaw: -0.35, pitch: 0.1, tint: [0.62, 0.6, 0.5], warm: [1.5, 1.35, 1] }), 0, 0);
      glow(g, S * 0.42, S * 0.5, S * 0.09, '#93d6b8');
      glow(g, S * 0.63, S * 0.49, S * 0.08, '#93d6b8');
    },
    // meteoro
    (g, S) => {
      back(g, S, '#60240a', '#1c0f06', 0.4, 0.75);
      const r = rnd(3);
      for (let i = 0; i < 46; i++) {
        const t = r();
        glow(
          g,
          S * (0.4 + t * 0.56) + (r() - 0.5) * S * 0.16,
          S * (0.62 - t * 0.6) + (r() - 0.5) * S * 0.16,
          S * (0.17 - t * 0.1),
          t < 0.3 ? '#ffab3a' : '#943a0c',
          0.4,
        );
      }
      for (let i = 0; i < 26; i++) {
        const a = r() * TAU,
          q = Math.sqrt(r()) * S * 0.19;
        g.fillStyle = ['#2a1608', '#45240c', '#1c0f06', '#663610'][i % 4];
        g.fillRect(S * 0.37 + Math.cos(a) * q - 3, S * 0.65 + Math.sin(a) * q - 3, 6, 5);
      }
      line(
        g,
        [
          [S * 0.26, S * 0.58],
          [S * 0.36, S * 0.66],
          [S * 0.33, S * 0.78],
        ],
        1.4,
        '#ffd968',
      );
      line(
        g,
        [
          [S * 0.36, S * 0.66],
          [S * 0.5, S * 0.62],
        ],
        1.4,
        '#ffab3a',
      );
      glow(g, S * 0.28, S * 0.76, S * 0.2, '#f07c1c', 0.7);
    },
    // tajo espectral
    (g, S) => {
      back(g, S, '#273036', '#08090b', 0.3, 0.7);
      for (let i = 0; i < 34; i++) {
        const o = i / 34;
        g.strokeStyle = `rgba(${200 + o * 55},${215 + o * 40},${225 + o * 30},${0.05 + o * 0.13})`;
        g.lineWidth = S * 0.17 * (1 - o);
        g.beginPath();
        g.arc(S * 0.12, S * 0.12, S * (0.62 + o * 0.03), 0.12, 1.45);
        g.stroke();
      }
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(S * 0.12, S * 0.12, S * 0.7, 0.1, 1.47);
      g.stroke();
      for (const a of [0.3, 0.8, 1.25]) glow(g, S * 0.12 + Math.cos(a) * S * 0.7, S * 0.12 + Math.sin(a) * S * 0.7, S * 0.09, '#e4f6fb');
    },
  ];
  const SUR = [
    'bone',
    'volt',
    'iron',
    'bone',
    'gold',
    'verdi',
    'volt',
    'gold',
    'gold',
    'verdi',
    'fire',
    'ice',
    'volt',
    'blood',
    'blood',
    'fire',
    'iron',
    'blood',
  ];

  const RARC = [
      ['#3a2d20', '#14100d'],
      ['#1f3c69', '#0c1220'],
      ['#8a5a18', '#1e1408'],
      ['#943a0c', '#1c0c06'],
    ],
    RART = [
      [0.42, 0.4, 0.38],
      [0.3, 0.5, 0.95],
      [0.95, 0.72, 0.22],
      [1, 0.36, 0.1],
    ];
  const cache = {},
    urls = {};
  function icon(key) {
    if (cache[key]) return cache[key];
    const S = 64;
    let c;
    if (key[0] === 's' && key.length < 4 && key !== 'star') c = paint(S, SK[+key.slice(1)]);
    else if (key[0] === 'u') {
      const n = +key.slice(1),
        rp = SUR[n],
        R = RAMP[rp];
      c = paint(S, (g) => back(g, S, `rgb(${R[3]})`, `rgb(${R[1]})`));
      ctx(c).drawImage(emboss(key, S, rp), 0, 0);
    } else if (key[0] === 'i' && key.includes(':')) {
      const [sl, b, r, u] = key.slice(1).split(':').map(Number),
        s = Math.min(sl, 6);
      c = paint(S, (g) => {
        back(g, S, ...RARC[r]);
        const q = rnd(b * 7 + s * 13 + 5);
        for (let i = 0; i < 10; i++) glow(g, q() * S, q() * S, 2 + q() * 9, RARC[r][0], 0.35);
        engrave(g, S, ['#4d3b28', '#4a8cc4', '#d28a2b', '#f07c1c'][r], [0, 0, 16, 24][r]);
      });
      const g = ctx(c),
        spz = [
          { scale: 35, cy: 0.9, roll: -0.78, yaw: -0.5, pitch: 0 },
          { scale: 86, cy: 0.3, yaw: -0.5, pitch: 0.16 },
          { scale: 51, cy: 0.5, yaw: -0.4, pitch: 0.12 },
          { scale: 69, cy: 0.36, yaw: -0.4, pitch: 0.15 },
          { scale: 69, cy: 0.36, yaw: -0.8, pitch: 0.2 },
          { scale: 61, cy: 0.44, yaw: -0.25, pitch: 0.05 },
          { scale: 98, cy: 0.27, yaw: -0.55, pitch: 0.42 },
        ][s];
      const sp = raster(MODELS.item(s, b, u), {
        size: S,
        tint:
          u >= 0
            ? [
                [1, 0.3, 0.12],
                [0.95, 0.8, 0.4],
                [0.45, 0.75, 1],
                [0.75, 0.5, 1],
              ][u % 4]
            : RART[r],
        warm: [1.42, 1.24, 1.02],
        ...spz,
      });
      g.globalAlpha = 0.55;
      g.filter = 'brightness(0)';
      g.drawImage(sp, 3, 4);
      g.filter = 'none';
      g.globalAlpha = 1;
      if (u >= 0) for (let i = 0; i < 3; i++) glow(g, S * 0.5, S * 0.5, S * 0.4, '#943a0c', 0.3);
      g.drawImage(sp, 0, 0);
      g.putImageData(PAL.quantize(g.getImageData(0, 0, S, S), 14), 0, 0);
    } else if (key[0] === 'i') c = emboss(key, S, 'dim');
    else {
      const M = { dash: 'verdi', flask: 'blood', bag: 'gold', gem: 'ice', star: 'gold', gear: 'bone' }[key] || 'gold',
        R = RAMP[M];
      c = paint(S, (g) => back(g, S, `rgb(${R[3]})`, `rgb(${R[1]})`));
      ctx(c).drawImage(emboss(key, S, M), 0, 0);
    }
    return (cache[key] = c);
  }
  const url = (key) => urls[key] || (urls[key] = icon(key).toDataURL());
  const img = (key) => `<img class="px" alt="" draggable="false" src="${url(key)}">`;
  const itemKey = (i) => `i${i.slot}:${i.base}:${i.rar}:${i.u}`;

  // ── marcos: esquinas de acanto y listón dorado
  function frame(size, ramp, corner) {
    const [q, g] = heightmap(size, size);
    for (let i = 0; i < size; i++) {
      dab(g, i, 3.5, 2.6, 150);
      dab(g, 3.5, i, 2.6, 150);
      if (i % 6 === 2 && i > corner) {
        dab(g, i, 3.5, 2.2, 235);
        dab(g, 3.5, i, 2.2, 235);
      }
    }
    if (corner > 8) {
      scroll(g, corner * 0.62, corner * 0.62, corner * 0.42, -2.35, 1, 1.1, 240);
      leaf(g, corner * 0.75, 4.5, corner * 0.75, 0.1);
      leaf(g, 4.5, corner * 0.75, corner * 0.75, 1.47);
      dab(g, 5, 5, 5, 255);
    } else dab(g, 4, 4, 4, 255);
    return lightUp(mirror(q), ramp, { k: 3.4, amb: 0.14 });
  }
  // corona de acanto; la de los orbes lleva una calavera arriba
  function ring(size, ramp = 'gold', bare) {
    const [h, g] = heightmap(size, size),
      c = size / 2,
      R = size * 0.42;
    for (let i = 0; i < 90; i++) {
      const a = (i * TAU) / 90;
      dab(g, c + Math.cos(a) * R, c + Math.sin(a) * R, size * 0.042, 165);
    }
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16 + 0.2;
      leaf(g, c + Math.cos(a) * (R + 0.5), c + Math.sin(a) * (R + 0.5), size * 0.1, a + 1.25, 235);
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.5708 + 0.785;
      dab(g, c + Math.cos(a) * R, c + Math.sin(a) * R, size * 0.062, 255);
    }
    const r = lightUp(h, ramp, { k: 4, amb: 0.12 });
    if (bare) return r;
    const sk = spr('skull', { size: Math.round(size * 0.3), scale: size * 0.72, cy: -0.02, yaw: 0, pitch: 0.05, tint: [0.62, 0.55, 0.42] });
    ctx(sk).putImageData(PAL.quantize(ctx(sk).getImageData(0, 0, sk.width, sk.width), 10), 0, 0);
    ctx(r).drawImage(sk, Math.round(c - sk.width / 2), 0);
    return r;
  }
  // ── medallones del menú: cada panel es un objeto esculpido con su nimbo, no un símbolo
  const navs = {};
  function medallion(k) {
    if (navs[k]) return navs[k];
    const S = 60,
      c = paint(
        S,
        (g) => {
          back(g, S, ...{ gear: ['#6a4218', '#1f130a'], gems: ['#1f4a78', '#0a1626'], tree: ['#5a1a1c', '#1c0a0a'], opts: ['#24504a', '#0b1a18'] }[k], 0.5, 0.42);
          nimbus(g, 30, 29, 23, 15, Math.PI);
          const put = (sp, x = 0, y = 0) => {
              g.globalAlpha = 0.65;
              g.filter = 'brightness(0)';
              g.drawImage(sp, x + 2, y + 3);
              g.filter = 'none';
              g.globalAlpha = 1;
              g.drawImage(sp, x, y);
            },
            poly = (f, ...p) => {
              g.fillStyle = f;
              g.beginPath();
              for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
              g.fill();
            },
            box = (f, x, y, w, h) => {
              g.fillStyle = f;
              g.fillRect(x, y, w, h);
            };
          if (k === 'gear') put(raster(MODELS.item(2, 1, -1), { size: S, scale: 43, cy: 0.5, yaw: -0.4, pitch: 0.12, tint: [0.62, 0.6, 0.62], warm: [1.7, 1.35, 1] }));
          else if (k === 'gems') {
            // talla rosa: tabla, corona y pabellón, con la luz entrando por la izquierda
            poly('#050404', 14, 26, 21, 14, 39, 14, 46, 26, 30, 48);
            poly('#b2ddf2', 16, 25, 22, 16, 26, 25);
            poly('#e9f6ff', 22, 16, 30, 16, 26, 25);
            poly('#74b4dc', 30, 16, 38, 16, 34, 25, 26, 25);
            poly('#4a8cc4', 38, 16, 44, 25, 34, 25);
            poly('#74b4dc', 16, 26, 26, 26, 30, 45);
            poly('#4a8cc4', 26, 26, 34, 26, 30, 45);
            poly('#2a5a94', 34, 26, 44, 26, 30, 45);
            box('#fff', 23, 18, 2, 2);
            box('#fff', 20, 22, 1, 1);
            for (const [x, y] of [[13, 25], [45, 25], [29, 46]]) {
              box('#8a4c15', x - 1, y - 1, 5, 5);
              box('#f8cd72', x, y, 3, 2);
            }
          } else if (k === 'tree') {
            // un tríptico abierto: tres arcos dorados y la vela del centro
            for (const [x, y, w, h, a, b] of [[12, 24, 10, 20, '#2a5a94', '#74b4dc'], [38, 24, 10, 20, '#2a5a94', '#74b4dc'], [22, 14, 16, 31, '#7a1518', '#c23a30']]) {
              g.fillStyle = '#050404';
              g.beginPath();
              g.moveTo(x - 2, y + h + 2);
              g.lineTo(x - 2, y + 3);
              g.lineTo(x + w / 2, y - 5);
              g.lineTo(x + w + 2, y + 3);
              g.lineTo(x + w + 2, y + h + 2);
              g.fill();
              poly('#d28a2b', x - 1, y + h + 1, x - 1, y + 3, x + w / 2, y - 3, x + w + 1, y + 3, x + w + 1, y + h + 1);
              poly('#f8cd72', x - 1, y + 3, x + w / 2, y - 3, x + w / 2, y - 1, x, y + 4);
              poly(a, x + 1, y + h - 1, x + 1, y + 5, x + w / 2, y, x + w - 1, y + 5, x + w - 1, y + h - 1);
              poly(b, x + 1, y + h - 1, x + 1, y + 5, x + w / 2, y, x + w / 2 - 1, y + h - 1);
            }
            box('#d3b684', 28, 30, 4, 13);
            box('#fee9ab', 28, 30, 4, 3);
            glow(g, 30, 25, 11, '#f07c1c', 0.9);
            poly('#ffab3a', 27, 28, 30, 18, 33, 28);
            box('#fff1c4', 29, 24, 2, 4);
            for (const x of [16, 42]) for (const y of [30, 35, 40]) box('#f8cd72', x, y, 2, 2);
          } else {
            // la rueda de un reloj de sacristía
            const cog = (r, f) => {
              g.fillStyle = f;
              g.beginPath();
              for (let i = 0; i < 64; i++) {
                const a = (i / 64) * TAU,
                  q = r + (i % 8 < 4 ? 4 : 0);
                g.lineTo(30 + Math.cos(a) * q, 30 + Math.sin(a) * q);
              }
              g.fill();
            };
            cog(17, '#050404');
            cog(15, '#8a4c15');
            g.translate(-1, -1);
            cog(14, '#d28a2b');
            g.translate(1, 1);
            for (const [r, f] of [[12, '#f8cd72'], [11, '#8a4c15'], [10, '#14100d']]) {
              g.fillStyle = f;
              g.beginPath();
              g.arc(30, 30, r, 0, TAU);
              g.fill();
            }
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * TAU + 0.3;
              g.strokeStyle = i % 2 ? '#8a4c15' : '#d28a2b';
              g.lineWidth = 2;
              g.beginPath();
              g.moveTo(30, 30);
              g.lineTo(30 + Math.cos(a) * 11, 30 + Math.sin(a) * 11);
              g.stroke();
            }
            box('#8a4c15', 26, 26, 8, 8);
            box('#fee9ab', 27, 27, 5, 4);
          }
        },
        12,
      ),
      m = cv(S),
      g = ctx(m);
    g.beginPath();
    g.arc(30, 30, 26, 0, TAU);
    g.clip();
    g.drawImage(c, 0, 0);
    const o = cv(S),
      q = ctx(o);
    q.drawImage(m, 0, 0);
    q.drawImage(ring(S, 'gold', 1), 0, 0);
    return (navs[k] = `<img class="px" alt="" draggable="false" src="${o.toDataURL()}">`);
  }
  // ── predela: el cuadro de mando. Un hilo dorado, seis hornacinas y nada más: lo que manda es la escena
  const PRED = { w: 360, h: 62, cell: [71, 102, 133, 227, 258, 289] };
  function predella(c) {
    const { w, h, cell } = PRED,
      [m, g] = heightmap(w, h);
    for (let x = 50; x <= 310; x++) dab(g, x, 58.5, 1.5, 175); // raíl de experiencia
    for (const k of [-1, 1]) {
      const X = (x) => 180 + k * x,
        out = k > 0 ? 0 : Math.PI;
      leaf(g, X(118), 55, 13, k > 0 ? -1.1 : 4.24, 215);
      leaf(g, X(26), 58, 13, k > 0 ? out - 0.25 : out + 0.25, 215);
      dab(g, X(24), 58, 2.6, 255);
    }
    for (const x of cell) {
      for (let y = 36; y < 54; y++) for (const q of [-1, 1]) dab(g, x + q * 13.5, y, 1.3, 190);
      for (let i = 0; i <= 30; i++) {
        const a = Math.PI + (i * Math.PI) / 30;
        dab(g, x + Math.cos(a) * 13.5, 36 + Math.sin(a) * 13, 1.3, 200);
      }
      dab(g, x, 22.5, 2.3, 255);
    }
    c.width = w;
    c.height = h;
    const q = ctx(c);
    // hueco de cada hornacina: sombra, y una cruz donde aún no hay nada
    for (const x of cell)
      for (let j = 0; j < 31; j++)
        for (let i = 0; i < 26; i++) {
          const dx = i + 0.5 - 13,
            dy = 13 - j - 0.5;
          if (dy > 0 && Math.hypot(dx, dy) > 13) continue;
          const cr = (Math.abs(dx) < 1 && j > 10 && j < 23) || (Math.abs(dx) < 4 && j > 13 && j < 16),
            p = RAMP.dim[cr ? 4 : j > 24 ? 2 : 1];
          q.fillStyle = `rgba(${p},${cr ? 1 : 0.82})`;
          q.fillRect(x - 13 + i, 23 + j, 1, 1);
        }
    q.drawImage(lightUp(m, 'gold', { k: 3.2, amb: 0.16 }), 0, 0);
    for (const x of cell) {
      q.fillStyle = '#c4342c';
      q.fillRect(x - 1, 22, 2, 2);
    }
  }
  // ── tenebrario: triángulo de quince velas
  const TN = { w: 60, h: 54, pos: [] };
  for (let i = 0; i < 15; i++) {
    const s = i === 14 ? 0 : i % 2 ? 1 : -1,
      k = i === 14 ? 7 : i >> 1;
    TN.pos.push([30 + s * (24.5 - k * 3.4), i === 14 ? 9 : 33 - k * 3.4]);
  }
  let tbase;
  function tenebrario(c, souls, t, dark) {
    if (!tbase) {
      const [h, g] = heightmap(60, 54);
      for (let k = 0; k <= 30; k++) {
        const q = k / 30;
        for (const s of [-1, 1]) dab(g, 30 + s * 26 * (1 - q), 39 - 26 * q, 2.1, 190);
        dab(g, 30 + (q - 0.5) * 54, 40, 2.3, 220);
      }
      for (let y = 14; y < 52; y++) dab(g, 30, y, 1.7, 170);
      for (const s of [-1, 1]) scroll(g, 30 + s * 9, 32, 6, s < 0 ? 0 : 3.14, s, 1.2, 230);
      dab(g, 30, 46, 3.4, 255);
      for (let i = -8; i <= 8; i++) dab(g, 30 + i, 52, 2, 200);
      tbase = lightUp(h, 'gold', { k: 3.6, amb: 0.14 });
    }
    const g = ctx(c);
    g.clearRect(0, 0, 60, 54);
    g.drawImage(tbase, 0, 0);
    TN.pos.forEach(([x, y], i) => {
      const X = Math.round(x),
        Y = Math.round(y),
        on = i < Math.floor(souls),
        half = i === Math.floor(souls) ? souls % 1 : 0;
      g.fillStyle = '#050404';
      g.fillRect(X - 1, Y - 1, 3, 6);
      g.fillStyle = on ? '#e8d5aa' : half > 0.3 ? '#9c7b4d' : '#4d3b28';
      g.fillRect(X, Y, 1, 5);
      if (on) {
        const f = Math.sin(t * 9 + i * 2.1) > 0 ? 1 : 0;
        g.fillStyle = dark ? '#78b8e2' : '#f07c1c';
        g.fillRect(X - (f ? 0 : 1), Y - 3, 2, 3);
        g.fillStyle = dark ? '#e4f6fb' : '#fee9ab';
        g.fillRect(X, Y - 2 - f, 1, 2);
      }
    });
  }

  // ── puerta de planta: arco dorado con remolino del color del peligro
  const doorsC = {};
  function door(ramp) {
    if (doorsC[ramp]) return doorsC[ramp];
    const w = 72,
      h = 88,
      c = cv(w, h),
      g = ctx(c),
      P = RAMP[ramp === 'gold' ? 'fire' : ramp === 'iron' ? 'ice' : 'blood'],
      im = g.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = (x - 36) / 22,
          dy = (y - 36) / 24,
          arch = y > 36 ? Math.abs(dx) : Math.hypot(dx, dy);
        if (arch > 1 || y > 80) continue;
        const a = Math.atan2(y - 46, x - 36),
          r = Math.hypot(x - 36, (y - 46) * 0.75) / 26,
          s = Math.sin(a * 3 + r * 9) * 0.5 + 0.5,
          l = clamp((1 - r) * 0.75 + s * 0.34 * (1 - r * 0.5) - Math.pow(arch, 6) * 0.3 + PAL.BAY[(y % 4) * 4 + (x % 4)] * 0.12, 0, 0.99),
          p = P[(l * 10) | 0];
        im.data.set([p[0], p[1], p[2], 255], (y * w + x) * 4);
      }
    g.putImageData(im, 0, 0);
    const [H, q] = heightmap(w, h);
    for (const s of [-1, 1]) {
      for (let y = 38; y < 80; y++) dab(q, 36 + s * (27 + Math.sin(y * 0.55) * 1.6), y, 3.6, 200);
      for (const y of [37, 80]) for (let i = -5; i <= 5; i++) dab(q, 36 + s * 27 + i, y, 2.6, 240);
      scroll(q, 36 + s * 20, 9, 8, s > 0 ? 2.6 : 0.5, s, 1.2, 235);
    }
    for (let i = 0; i <= 50; i++) {
      const a = Math.PI + (i * Math.PI) / 50;
      dab(q, 36 + Math.cos(a) * 26, 37 + Math.sin(a) * 27, 3.4, i % 5 === 0 ? 255 : 180);
    }
    for (let i = 0; i < 66; i++) dab(q, 3 + i, 85, 2.6, 210);
    g.drawImage(lightUp(H, 'gold', { k: 4, amb: 0.13 }), 0, 0);
    const sk = spr('skull', { size: 22, scale: 50, cy: -0.02, yaw: 0, pitch: 0.05, tint: [0.62, 0.55, 0.42] });
    g.drawImage(sk, 25, 0);
    g.putImageData(PAL.quantize(g.getImageData(0, 0, w, h), 6), 0, 0);
    return (doorsC[ramp] = `<img class="dg" alt="" draggable="false" src="${c.toDataURL()}">`);
  }

  // ── orbe: cristal, líquido y corona
  let rings = {};
  function orb(c, v, ramp, t) {
    const S = c.width,
      g = ctx(c),
      R = Math.round(S * 0.37),
      C = S / 2;
    if (!rings[S]) rings[S] = ring(S);
    if (!rings[ramp + S]) {
      rings[ramp + S] = g.createImageData(S, S);
    }
    const im = rings[ramp + S],
      P = RAMP[ramp],
      top = C + R - v * R * 2,
      d = im.data;
    d.fill(0);
    for (let y = Math.floor(C - R); y < C + R; y++)
      for (let x = Math.floor(C - R); x < C + R; x++) {
        const dx = (x + 0.5 - C) / R,
          dy = (y + 0.5 - C) / R,
          r = dx * dx + dy * dy;
        if (r > 1) continue;
        const wave = top + Math.sin(x * 0.22 + t * 2.4) * 1.3 + Math.sin(x * 0.11 - t * 1.6) * 1.1,
          wet = y + 0.5 > wave,
          z = Math.sqrt(1 - r),
          dep = clamp((y - wave) / (R * 1.6), 0, 1),
          sw = Math.sin(x * 0.17 + y * 0.21 + t * 1.3 + Math.sin(y * 0.16 - t) * 2) * 0.09;
        let l = wet ? 0.2 + z * 0.42 * (1 - dep * 0.55) + sw + (y - wave < 1.6 ? 0.28 : 0) : 0.02 + z * 0.05;
        const sp = Math.max(0, 1 - Math.hypot(dx + 0.36, dy + 0.42) * 3.4),
          sq = Math.max(0, 1 - Math.hypot(dx - 0.42, dy - 0.5) * 3.2);
        l += sp * 0.6 + sq * 0.16 + PAL.BAY[(y % 4) * 4 + (x % 4)] * 0.09;
        const p = (wet ? P : RAMP.dim)[clamp(Math.floor(l * 10), 0, 9)],
          i = (y * S + x) * 4;
        d[i] = p[0];
        d[i + 1] = p[1];
        d[i + 2] = p[2];
        d[i + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    g.drawImage(rings[S], 0, 0);
  }

  // ── piezas del retablo de pasivas
  let ret;
  const STG = (s) =>
    ({
      7: 's0',
      11: 'u15',
      20: 'u7',
      8: 's2',
      33: 'u14',
      3: 'u14',
      9: 's1',
      13: 'u9',
      30: 'dash',
      0: 'u14',
      1: 'u14',
      4: 'u14',
      17: 'i2',
      18: 'i2',
      19: 'i1',
      14: 'u5',
      15: 'u13',
      6: 'u17',
      12: 'u16',
      22: 'u14',
      10: 's3',
      21: 'u2',
      16: 'i4',
      32: 'dash',
      5: 'u15',
      34: 's0',
    })[s] || 'gem';
  const STR = (s) =>
    [7, 11, 20, 5, 34].includes(s)
      ? 'fire'
      : [8, 33, 3].includes(s)
        ? 'ice'
        : [9, 13, 30].includes(s)
          ? 'volt'
          : [0, 1, 4, 22].includes(s)
            ? 'blood'
            : [17, 18, 19].includes(s)
              ? 'iron'
              : [14, 15, 6, 12].includes(s)
                ? 'bone'
                : 'verdi';
  function retablo() {
    if (ret) return ret;
    // talla de fondo: cuarto con volutas, repetido en espejo
    const Q = 128,
      [q, g] = heightmap(Q, Q, 26);
    scroll(g, 44, 46, 34, 2.2, 1, 1.6, 150);
    scroll(g, 94, 92, 27, -0.8, -1, 1.5, 140);
    scroll(g, 98, 28, 18, 0.4, 1, 1.3, 125);
    scroll(g, 26, 102, 19, -1.4, -1, 1.3, 125);
    for (const [x, y, l, a] of [
      [70, 62, 26, 0.8],
      [62, 74, 24, 2.3],
      [78, 48, 22, -0.7],
      [54, 86, 20, 1.6],
      [112, 60, 20, 1.3],
      [60, 114, 20, 0.2],
      [10, 66, 18, 1.5],
      [70, 10, 18, 0],
    ])
      leaf(g, x, y, l, a, 130);
    for (let i = 0; i < 6; i++) dab(g, 0, 0, 24 - i * 4, 80 + i * 22);
    for (let i = 0; i < 5; i++) leaf(g, 0, 0, 30, i * 0.3927, 120);
    for (let i = 0; i < 5; i++) dab(g, Q, Q, 18 - i * 3.4, 70 + i * 22);
    const tile = lightUp(mirror(q), 'dim', { k: 3.6, amb: 0.2 });
    const sun = (S, n, r0, r1, ramp) => {
      const [h, g] = heightmap(S, S),
        c = S / 2;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n,
          l = i % 2 ? r1 : r1 * 0.76;
        for (let k = 0; k <= 14; k++) {
          const t = k / 14,
            wv = i % 2 ? 0 : Math.sin(t * 9) * 0.05;
          dab(
            g,
            c + Math.cos(a + wv) * (r0 + (l - r0) * t),
            c + Math.sin(a + wv) * (r0 + (l - r0) * t),
            Math.max(0.9, S * 0.032 * (1.1 - t)),
            230 - t * 60,
          );
        }
      }
      return [h, g, c, ramp];
    };
    const medal = (S, ramp, key, lit, halo) => {
      const rr = lit ? 'gold' : 'dim',
        [h, g, c] = halo ? sun(S, halo, S * 0.25, S * 0.485) : [...heightmap(S, S), S / 2],
        R = S * (halo ? 0.28 : 0.42);
      for (let i = 0; i < 60; i++) {
        const a = (i * TAU) / 60;
        dab(g, c + Math.cos(a) * R, c + Math.sin(a) * R, S * (halo ? 0.05 : 0.07), 200);
      }
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        dab(g, c + Math.cos(a) * R, c + Math.sin(a) * R, S * (halo ? 0.05 : 0.066), 255);
      }
      const out = lightUp(h, rr, { k: 4, amb: lit ? 0.2 : 0.1 }),
        o = ctx(out),
        rp = RAMP[ramp],
        r2 = R - S * 0.035;
      o.fillStyle = `rgb(${lit ? rp[2] : [8, 6, 5]})`;
      o.beginPath();
      o.arc(c, c, r2, 0, 7);
      o.fill();
      if (lit) {
        const gd = o.createRadialGradient(c, c * 0.9, 1, c, c, r2);
        gd.addColorStop(0, `rgb(${rp[5]})`);
        gd.addColorStop(1, `rgb(${rp[1]})`);
        o.fillStyle = gd;
        o.fill();
      }
      if (key) {
        const k = Math.round(r2 * 2.15);
        if (key === 'skull') {
          const s = spr('skull', {
            size: k,
            scale: k * 2.1,
            cy: -0.02,
            yaw: 0,
            pitch: 0.05,
            tint: lit ? [0.66, 0.56, 0.38] : [0.2, 0.17, 0.13],
            warm: lit ? [1.7, 1.3, 0.8] : [0.7, 0.6, 0.5],
          });
          o.drawImage(s, Math.round(c - k / 2), Math.round(c - k / 2));
        } else o.drawImage(emboss(key, k, lit ? ramp : 'dim'), Math.round(c - k / 2), Math.round(c - k / 2));
      }
      o.putImageData(PAL.quantize(o.getImageData(0, 0, S, S), 8), 0, 0);
      return out;
    };
    const memo = {},
      M = (kd, s, lit) => {
        const id = [kd, s, lit].join();
        return (
          memo[id] ||
          (memo[id] =
            kd === 0
              ? medal(93, 'gold', 'skull', 1, 28)
              : kd === 3
                ? medal(61, ['blood', 'ice', 'fire', 'iron', 'verdi', 'iron', 'volt', 'verdi', 'volt'][s], KEYG[s], lit, 20)
                : kd === 2
                  ? medal(33, STR(s), STG(s), lit)
                  : medal(17, STR(s), null, lit))
        );
      };
    return (ret = { tile, node: M });
  }
  const KEYG = ['u14', 'gem', 's0', 'u5', 'u0', 'i2', 's8', 'dash', 'u6'];

  // hoja de estilos con los marcos ya tallados
  // ────────────────────────────── portada: nave en penumbra, rosetón encendido y velas
  const glassJ = (x, y) => {
    const r = Math.hypot(x, y),
      a = Math.atan2(y, x);
    if (r > 0.98) return r < 1.12 ? 'ring' : null;
    const k = r < 0.2 ? 1 : r < 0.56 ? 8 : 16,
      sg = (a / 6.28318) * k + (r < 0.56 ? 0 : 0.5),
      id = Math.floor(sg),
      f = sg - id - 0.5,
      px = f * 0.62 * (r / 0.4),
      pet = k === 8 ? Math.hypot(px, r - 0.38) : 9;
    let ld = Math.min(((0.5 - Math.abs(f)) * 6.28318 * Math.max(r, 0.12)) / k, Math.abs(r - 0.2), Math.abs(r - 0.56), Math.abs(r - 0.79), 0.98 - r);
    if (k === 8) ld = Math.min(ld, Math.abs(pet - 0.135));
    if (k === 1) ld = Math.min(0.2 - r, 0.1);
    if (ld < 0.017) return [0.02, 0.018, 0.022];
    const c = (((id + (r > 0.79 ? 1 : 0) + (pet < 0.135 ? 2 : 0) + (k === 1 ? 2 : 0)) % 4) + 4) % 4;
    // cada vidrio, más claro por el centro y desigual entre paños, como el soplado de verdad
    const pn = Math.sin(id * 7.3 + Math.floor(r * 5) * 3.1) * 0.5 + 0.5,
      jew = (0.42 + 0.3 * pn + 1.1 * Math.min(0.6, ld * 7)) * (1.15 - r * 0.42);
    return [
      [0.74, 0.03, 0.045],
      [0.03, 0.1, 0.72],
      [0.95, 0.5, 0.09],
      [0.02, 0.26, 0.24],
    ][k === 1 ? 2 : c].map((q) => q * jew + (ld > 0.075 ? 0.07 : 0));
  };
  let cov = null;
  function cover(c, vw, vh, t) {
    const p = Math.max(2, Math.round(Math.min(vh / 250, vw / 170))),
      W = Math.ceil(vw / p),
      H = Math.ceil(vh / p);
    if (!cov || cov.W !== W || cov.H !== H) cov = paintCover(W, H);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
      cov.f = -1;
    }
    const f = Math.floor(t * 10);
    if (cov.f === f) return;
    cov.f = f;
    const g = c.getContext('2d');
    g.drawImage(cov.im, 0, 0);
    // llamas: tres tonos y un salto cada décima
    for (const q of cov.fl) {
      const r = (k) => {
          const n = Math.sin(q.x * 12.9 + q.y * 7.7 + f * 3.1 + k * 41) * 43758.5;
          return n - Math.floor(n);
        },
        h = Math.max(2, Math.round(q.s * (2.6 + r(1) * 1.7))),
        w = Math.max(1, Math.round(q.s * 0.75)),
        sw = r(2) < 0.25 ? 1 : 0;
      for (let y = 0; y < h; y++) {
        const k = y / h,
          b = Math.max(0, Math.round(w * (1 - k) * (k < 0.2 ? 0.7 : 1)));
        g.fillStyle = k > 0.72 ? '#c9560f' : '#f07c1c';
        g.fillRect(q.x - b + (k > 0.55 ? sw : 0), q.y - y - 1, b * 2 + 1, 1);
        if (k < 0.62) {
          g.fillStyle = k < 0.35 ? '#fee9ab' : '#ffd968';
          const b2 = Math.max(0, b - 1);
          g.fillRect(q.x - b2, q.y - y - 1, b2 * 2 + 1, 1);
        }
      }
    }
    // polvo en los haces
    for (let i = 0; i < 46; i++) {
      const a = Math.sin(i * 91.7) * 43758.5,
        b = Math.sin(i * 37.3) * 24634.6,
        x = ((((a - Math.floor(a)) * W * 0.8 + W * 0.1 + t * (1 + (i % 3))) % W) + W) % W,
        y = (((b - Math.floor(b)) * H + t * (2 + (i % 4))) % H) * 0.92;
      if (Math.sin(t * 1.3 + i) > 0.2 && Math.abs(x - W / 2) < H * 0.4) {
        g.fillStyle = i % 3 ? '#9c7b4d' : '#d3b684';
        g.fillRect(x | 0, y | 0, 1, 1);
      }
    }
  }
  function paintCover(W, H) {
    const im = cv(W, H),
      g = im.getContext('2d'),
      id = g.createImageData(W, H),
      d = id.data,
      hs = (a, b) => {
        const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
        return n - Math.floor(n);
      },
      vn = (x, y) => {
        const i = Math.floor(x),
          j = Math.floor(y),
          sm = (q) => q * q * (3 - 2 * q),
          fx = sm(x - i),
          fy = sm(y - j);
        return (hs(i, j) * (1 - fx) + hs(i + 1, j) * fx) * (1 - fy) + (hs(i, j + 1) * (1 - fx) + hs(i + 1, j + 1) * fx) * fy;
      },
      RV = 0.235, // centro y radio del rosetón, en alturas de pantalla
      RR = Math.min(0.2, (W / H) * 0.44),
      fl = [];
    // cirios: hileras a los lados, más grandes cuanto más cerca
    const cand = [];
    for (let i = 0; i < 72; i++) {
      const s = i % 2 ? 1 : -1,
        k = (i >> 1) / 36,
        v = 0.665 + k * k * 0.3 + hs(i, 3) * 0.02,
        z = 0.22 / (v - 0.42),
        u = (s * (0.27 + hs(i, 7) * 0.3)) / z;
      cand.push({ u, v, h: ((0.022 + hs(i, 9) * 0.055) / z) * 0.9, w: 0.0062 / z });
    }
    cand.sort((a, b) => a.v - b.v);
    const arches = [
      { a: 1.02, s: 0.1, b: 0.99, w: 0.15, k: 0.34 },
      { a: 0.71, s: 0.17, b: 0.82, w: 0.1, k: 0.6 },
      { a: 0.5, s: 0.23, b: 0.715, w: 0.066, k: 0.9 },
    ];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5 - W / 2) / H,
          v = (y + 0.5) / H,
          au = Math.abs(u);
        let c = null;
        const du = u / RR,
          dv = (v - RV) / RR,
          rr = Math.hypot(du, dv);
        for (const A of arches) {
          const inn = v > A.s ? au < A.a : Math.hypot(au + A.a * 0.45, (A.s - v) * 1.05) < A.a * 1.45,
            out = v > A.s ? au - A.a : Math.hypot(au + A.a * 0.45, (A.s - v) * 1.05) - A.a * 1.45;
          if (inn || v > A.b) continue;
          // columna salomónica bajo el arranque, sillería por fuera y arista dorada hacia la luz
          const col = v > A.s && out < A.w,
            px = 1 / H;
          let l,
            tone = [0.5, 0.4, 0.3];
          if (col) {
            const q = (out / A.w) * 2 - 1,
              tw = Math.sin(((v - A.s) / A.w) * 5.2 * Math.sign(u) + Math.asin(Math.max(-1, Math.min(1, q))) * 1.5),
              bs = v > A.b - A.w * 0.55 || v < A.s + A.w * 0.4;
            l = Math.max(0, 0.75 - (q + 0.72) * 0.62) * (bs ? 0.95 : 0.5 + 0.55 * tw);
            tone = [0.86, 0.56, 0.2];
            if (bs && (Math.floor((v - A.s) / px) % 5 === 0 || Math.floor((A.b - v) / px) % 6 === 0)) l *= 0.35;
          } else {
            const m = v > A.s ? out - A.w : out;
            l = m < px * 2.2 ? 1.05 : m < px * 5 ? 0.22 : m < px * 7 ? 0.5 : 0.2 * Math.exp(-m * 7);
            if (m >= px * 7) {
              const bw = 0.12,
                bh = 0.05,
                ry = Math.floor(v / bh),
                fx = (((au / bw + (ry % 2) * 0.5) % 1) + 1) % 1,
                fy = (v / bh) % 1;
              l *= fx < 0.05 || fy < 0.09 ? 0.3 : 0.7 + hs(Math.floor(au / bw + (ry % 2) * 0.5), ry) * 0.6;
            }
            if (m < px * 7) tone = [0.86, 0.56, 0.22];
          }
          c = tone.map((q) => q * l * A.k);
          c[2] += 0.012 * A.k;
          break;
        }
        if (!c) {
          if (v > 0.64) {
            // suelo ajedrezado, alfombra y el rosetón derramado encima
            const z = 0.22 / (v - 0.42),
              X = u * z,
              ch = (Math.floor(X * 9) + Math.floor(z * 16)) & 1;
            let b = ch ? [0.21, 0.18, 0.165] : [0.075, 0.065, 0.075];
            const ax = Math.abs(X);
            if (ax < 0.115) {
              b = ax > 0.106 ? [0.6, 0.38, 0.12] : ax > 0.092 ? [0.16, 0.012, 0.02] : ax > 0.086 ? [0.6, 0.38, 0.12] : [0.36, 0.03, 0.035];
              if (ax < 0.08 && Math.abs(Math.sin(X * 58) * Math.sin(z * 34)) > 0.55) b = [0.5, 0.07, 0.06];
            }
            const gl = glassJ(X * 3.4, (z - 0.74) * 3.6),
              q = Array.isArray(gl) ? gl : [0, 0, 0],
              lit = 0.42 * Math.exp(-ax * 2.4) + 0.05;
            c = b.map((w, m) => w * lit * 1.5 + q[m] * (0.1 + w * 0.8));
          } else {
            const gl = glassJ(du, dv);
            if (Array.isArray(gl)) c = gl.map((q) => q * (0.92 - rr * 0.18));
            else {
              const bh = 0.032,
                bw = 0.075,
                ry = Math.floor(v / bh),
                fx = (((u / bw + (ry % 2) * 0.5) % 1) + 1) % 1,
                st = fx < 0.07 || (v / bh) % 1 < 0.12 ? 0.35 : 0.7 + hs(Math.floor(u / bw + (ry % 2) * 0.5), ry) * 0.5;
              if (gl === 'ring') {
                const a = Math.atan2(dv, du);
                c = [0.86, 0.55, 0.19].map((q) => q * (rr < 1.03 || rr > 1.09 ? 0.95 : Math.sin(a * 40) > 0 ? 0.75 : 0.25) * (0.62 - dv * 0.25));
              } else c = [0.075, 0.066, 0.1].map((q) => q * st * (0.18 + 1.5 * Math.exp(-(rr - 1.1) * 2.1)));
              // retablo en penumbra al fondo
              if (v > 0.52 && au < 0.3) {
                const k =
                  v < 0.532 || v > 0.63
                    ? 1
                    : ((au * 26) % 1 < 0.24 ? 0.85 : 0.14) + (Math.hypot(((au * 26) % 1) - 0.62, (v - 0.56) * 16) < 0.3 ? 0.3 : 0);
                c = [0.62, 0.39, 0.13].map((q) => q * k * 0.62);
              }
            }
          }
        }
        // haces que bajan del rosetón
        if (v > RV) {
          const an = Math.atan2(u, v - RV + 0.12),
            ra = Math.max(0, vn(an * 16 + 40, 3) - 0.34) * 1.5 * Math.exp(-Math.abs(an) * 2.1) * Math.max(0, 1 - (v - RV) * 1.15);
          if (rr > 1) c = c.map((q, m) => q + ra * [0.17, 0.13, 0.12][m]);
        }
        const halo = Math.exp(-Math.max(0, rr - 1) * 3.2) * 0.05;
        c = [c[0] + halo, c[1] + halo * 0.7, c[2] + halo * 1.1];
        // resplandor de las velas
        let w = 0;
        for (const q of cand) {
          const e = Math.hypot(u - q.u, (v - q.v + q.h) * 1.3) / (0.05 + q.w * 5);
          if (e < 3) w += Math.exp(-e * 2) * 0.34;
        }
        w = Math.min(w, 1.1);
        c = [c[0] * (1 + w * 2) + w * 0.13, c[1] * (1 + w * 1.4) + w * 0.06, c[2] * (1 + w * 0.7) + w * 0.018];
        const o = (y * W + x) * 4;
        for (let m = 0; m < 3; m++) d[o + m] = 255 * Math.pow(Math.min(1, c[m] * 1.05), 0.74);
        d[o + 3] = 255;
      }
    PAL.quantize(id, 15);
    g.putImageData(id, 0, 0);
    for (const q of cand) {
      const x = Math.round(W / 2 + q.u * H),
        y = Math.round(q.v * H),
        h = Math.max(2, Math.round(q.h * H)),
        w = Math.max(1, Math.round(q.w * H));
      if (x < -4 || x > W + 4) continue;
      g.fillStyle = '#0b0908';
      g.fillRect(x - w - 1, y - h, w * 2 + 3, h + 1);
      // la cera se enciende por arriba y se apaga hacia el suelo
      ['#d3b684', '#b99763', '#9c7b4d', '#654c31', '#4d3b28'].forEach((c, k) => {
        g.fillStyle = c;
        const a = Math.round((h * k) / 5);
        g.fillRect(x - w, y - h + a, w * 2 + 1, h - a);
      });
      g.fillStyle = '#fee9ab';
      g.fillRect(x - w, y - h, w * 2 + 1, Math.max(1, Math.round(h * 0.16)));
      fl.push({ x, y: y - h, s: Math.max(1, w + 0.6) });
    }
    return { W, H, im, fl, f: -1 };
  }
  function install() {
    const put = (n, c) => document.documentElement.style.setProperty('--' + n, `url(${c.toDataURL()})`);
    put('fr-gold', frame(34, 'gold', 26));
    put('fr-dim', frame(34, 'dim', 26));
    put('fr-thin', frame(16, 'gold', 6));
    put('fr-iron', frame(16, 'dim', 6));
    put('fr-ring', ring(40, 'gold', 1));
    put('fr-ringb', ring(60, 'gold', 1));
    put('tile', retablo().tile);
  }
  return { PRED, predella, medallion, nimbus, door, raster, icon, url, img, itemKey, frame, ring, orb, tenebrario, retablo, install, cover, RAMP, cv, ctx, glow, spr };
})();

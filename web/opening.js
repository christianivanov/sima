// La intro: cuatro cuadros en píxeles dibujados por fórmula, a doce fotogramas por segundo como la animación de siempre.
'use strict';
const OPENING = (() => {
  const TAU = Math.PI * 2,
    clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
    ss = (a, b, v) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v)),
    hs = (a, b) => {
      const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
      return n - Math.floor(n);
    },
    vn = (x, y) => {
      const i = Math.floor(x),
        j = Math.floor(y),
        u = ss(0, 1, x - i),
        v = ss(0, 1, y - j);
      return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v;
    },
    BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47),
    ramp = (s) => s.split(' ').map((h) => (255 << 24) | (parseInt(h.slice(4), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)),
    // de cada materia, cómo se ve a la luz de una vela y cómo a la de la luna
    WARM = [
      ramp('050404 14100d 2a2119 45240c 663610 8a4c15 b0681c d28a2b f8cd72'),
      ramp('050404 160b05 2a1608 663610 8a4c15 d28a2b eaac45 f8cd72 fee9ab'),
      ramp('050404 1e1813 3a2d20 4d3b28 80623d 9c7b4d d3b684 e8d5aa f7ecd0'),
    ],
    COLD = ramp('050404 08090b 060a14 0c1629 142544 1f3c69 2f5f97 4a8cc4 b2ddf2');
  // cuánto dura cada cuadro
  const CUT = [4.2, 3, 5, 4.4];

  let W, H, px, img, mat, base, hot, ice;
  function size(c, vw, vh) {
    const p = Math.max(2, Math.round(Math.min(vh / 230, vw / 190)));
    W = Math.ceil(vw / p);
    H = Math.ceil(vh / p);
    c.width = W;
    c.height = H;
    img = new ImageData(W, H);
    px = new Uint32Array(img.data.buffer);
    mat = new Uint8Array(W * H);
    base = new Float32Array(W * H);
    hot = new Float32Array(W * H);
    ice = new Float32Array(W * H);
  }
  // de luz a color: la más fuerte de las dos elige la escala, y la trama reparte los pasos
  function develop(y0 = 0, y1 = H) {
    for (let y = y0; y < y1; y++)
      for (let x = 0, i = y * W; x < W; x++, i++) {
        const h = base[i] * hot[i],
          c = base[i] * ice[i],
          v = Math.max(h, c) + Math.min(h, c) * 0.35,
          k = clamp(Math.floor((v < 1 ? v : 1 + (v - 1) * 0.3) * 6.4 + BAY[(y & 3) * 4 + (x & 3)] + 0.5), 0, 8);
        // donde se encuentran las dos luces, la frontera también va en trama
        px[i] = h * (1 + BAY[((y + 1) & 3) * 4 + ((x + 2) & 3)] * 1.5) >= c * 0.8 ? WARM[mat[i]][k] : COLD[k];
      }
  }
  function lamp(x, y, r, k) {
    const x0 = Math.max(0, Math.floor(x - r)),
      x1 = Math.min(W - 1, Math.ceil(x + r)),
      y0 = Math.max(0, Math.floor(y - r)),
      y1 = Math.min(H - 1, Math.ceil(y + r));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const d = ((i - x) ** 2 + (j - y) ** 2) / (r * r);
        if (d < 1) hot[j * W + i] += k * (1 - d) * (1 - d);
      }
  }
  const dot = (x, y, c) => x >= 0 && y >= 0 && x < W && y < H && (px[(y | 0) * W + (x | 0)] = c);
  const [F0, F1, F2, F3] = ramp('c9560f f07c1c ffd968 fee9ab');
  // la llama: un núcleo claro, un borde naranja y una punta que baila
  function flame(x, y, s, f) {
    x |= 0;
    y |= 0;
    const h = Math.max(2, Math.round(s * (2.4 + hs(x + f, 3) * 1.5))),
      sw = hs(f, x) < 0.3 ? 1 : 0;
    for (let j = 0; j < h; j++) {
      const k = j / h,
        b = Math.round(s * 0.7 * (1 - k) * (k < 0.2 ? 0.7 : 1));
      for (let i = -b; i <= b; i++) dot(x + i + (k > 0.55 ? sw : 0), y - j, k > 0.72 ? F0 : Math.abs(i) === b && s > 1.4 ? F1 : k < 0.4 ? F3 : F2);
    }
  }
  // esculturas del juego, a tamaño de sello
  const cut = {};
  let geo;
  function body(k, S, scale, yaw, o = {}) {
    const id = [k, S, scale, yaw].join();
    if (cut[id]) return cut[id];
    const c = ART.raster((geo = geo || MODELS.build())[k], { size: S, scale, yaw, cy: 1, pitch: 0.12, ...o });
    return (cut[id] = { S, d: new Uint32Array(ART.ctx(c).getImageData(0, 0, S, S).data.buffer) });
  }
  const HABIT = { tint: [0.3, 0.19, 0.12], warm: [1.8, 1.25, 0.75], fill: 0.08, edge: 0.5 };
  // la pone con los pies en (x,y); dim la hunde en la sombra
  function stand(b, x, y, dim = 1, flip = 0) {
    const { S, d } = b;
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const c = d[j * S + (flip ? S - 1 - i : i)];
        if (c >>> 24 < 128) continue;
        const q = dim >= 1 ? c : (255 << 24) | ((((c >> 16) & 255) * dim) << 16) | ((((c >> 8) & 255) * dim) << 8) | ((c & 255) * dim);
        dot(x - S / 2 + i, y - S + j, q);
      }
  }

  // ── 1 y 2: el pozo. Un cilindro de piedra con una rampa que baja en espiral
  const PIT = 84; // lo que baja la rampa en una vuelta
  let tile;
  function shaft() {
    const R = Math.min(W * 0.47, H * 0.72);
    if (tile?.W === W && tile.R === R) return tile;
    const m = new Uint8Array(W * PIT),
      b = new Float32Array(W * PIT);
    for (let y = 0; y < PIT; y++)
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5 - W / 2) / R,
          i = y * W + x;
        if (Math.abs(u) >= 1) {
          // la roca partida del primer plano
          const e = (Math.abs(u) - 1) * R;
          b[i] = e < 2 ? 0.75 : 0.1 + 0.16 * hs(x >> 2, y >> 2) * Math.exp(-e / 26);
          continue;
        }
        const f = Math.asin(u),
          c = Math.cos(f),
          a = f * R,
          st = Math.floor(a / 7) * 7,
          yr = (((y - (PIT * (st / R)) / TAU) % PIT) + PIT) % PIT;
        let v,
          k = 0;
        if (yr < 2) v = 1.35;
        else if (yr < 9) v = yr < 3 ? 0.3 : ((a % 7) + 7) % 7 < 1 ? 0.28 : 0.8;
        else if (yr < 11) [v, k] = [1.1, 1];
        else if (yr < 17) v = 0.22;
        else {
          // sillares, y un nicho con su santo cada seis
          const row = Math.floor(yr / 7),
            s = a / 15 + (row % 2) * 0.5,
            q = ((((a + 26) % 52) + 52) % 52) - 26,
            top = yr - 34,
            r = top < 0 ? Math.hypot(q, top) : Math.abs(q);
          v = ((s % 1) + 1) % 1 < 0.08 || yr % 7 < 1 ? 0.26 : 0.5 + 0.42 * hs(Math.floor(s), row + 9);
          v *= 0.78 + 0.5 * vn(a * 0.09, y * 0.12);
          if (yr < 66 && r < 11) {
            if (r > 8.5) [v, k] = [q < 0 ? 1.15 : 0.7, 1];
            else {
              const hd = Math.hypot(q, yr - 38) < 3.2,
                bd = yr > 41 && Math.abs(q) < 2.4 + (yr - 41) * 0.12;
              v = hd ? 1 : bd ? 0.62 + (q < 0 ? 0.25 : -0.12) : 0.1;
              k = hd || bd ? 2 : 0;
            }
          } else if (yr >= 66 && yr < 68 && Math.abs(q) < 14) [v, k] = [1.1, 1];
        }
        m[i] = k;
        b[i] = v * (0.42 + 0.58 * c);
      }
    return (tile = { W, R, m, b });
  }
  // la calavera coronada, de frente: devuelve luz y materia, o nada fuera de ella
  function skull(u, v) {
    const a = Math.abs(u);
    // corona de siete puntas
    const arc = v + 0.16 * (1 - u * u * 2),
      tip = Math.abs((((u / 0.17 + 50.5) % 1) - 0.5) * 2);
    if (a < 0.6 && arc < -0.44 && arc > -0.58 - (1 - tip) * 0.26) {
      if (arc > -0.58) return [arc > -0.47 || arc < -0.555 ? 1 : Math.hypot(((u / 0.17 + 50.5) % 1) - 0.5, (arc + 0.51) * 6) < 0.26 ? 1.2 : 0.36, 1];
      return [u < 0 === ((u / 0.17 + 50.5) % 1 < 0.5) ? 0.9 : 0.5, 1];
    }
    const w = v < 0.06 ? 0.63 * Math.sqrt(Math.max(0, 1 - ((v + 0.2) / 0.66) ** 2)) : v < 0.24 ? 0.58 - 0.1 * ss(0.06, 0.24, v) - 0.02 : v < 0.44 ? 0.46 - 0.12 * ss(0.24, 0.44, v) : 0.34 - 0.05 * ss(0.5, 0.86, v);
    if (v > 0.86 - a * a * 0.9 || v < -0.86 || a > w) return null;
    const n = u / w,
      z = Math.sqrt(1 - n * n);
    let l = 0.16 + 0.62 * clamp(z * 0.55 - n * 0.3 - v * 0.42) + 0.05 * vn(u * 14, v * 14);
    // cuencas con la ceja caída hacia dentro, nariz y dientes
    const ex = a - 0.27,
      ey = v - 0.04 - ex * 0.28,
      e = Math.hypot(ex / 0.185, ey / (ey < 0 ? 0.15 : 0.18));
    if (e < 1) return [e > 0.86 && ey > 0 ? 0.3 : 0.015, 0];
    if (e < 1.22) l *= ey < 0 ? 1.35 : 0.8;
    if (v > 0.19 && v < 0.37 && a < (v - 0.17) * 0.52 && a > (v > 0.33 ? 0.018 : 0)) return [0.015, 0];
    if (v > 0.28 && v < 0.5 && a > 0.27) l *= 0.38;
    if (v > 0.47 && v < 0.74 && a < 0.27) {
      const k = (((u / 0.075 + 50.5) % 1) + 1) % 1;
      if (Math.abs(v - 0.6 - u * u * 0.2) < 0.016) return [0.01, 0];
      l = k < 0.14 || k > 0.9 ? 0.05 : l * 1.35;
    }
    // la grieta
    if (Math.abs(u - 0.2 - Math.sin(v * 23) * 0.025) < 0.009 && v < -0.18 && v > -0.42) l *= 0.2;
    return [l, 0];
  }
  function pit(t, cam, dead, face, f) {
    const { R, m, b } = shaft();
    for (let y = 0; y < H; y++) {
      const wy = y + cam,
        r = (((Math.floor(wy) % PIT) + PIT) % PIT) * W,
        sky = (0.72 * Math.exp(-wy / 210) + 0.17) * (1 - dead * 0.35);
      for (let x = 0, i = y * W; x < W; x++, i++) {
        mat[i] = m[r + x];
        base[i] = b[r + x];
        hot[i] = 0;
        ice[i] = sky;
      }
    }
    const who = [],
      gap = 0.3,
      go = t * 0.13;
    for (let n = Math.floor(((cam - 30) / PIT) * TAU / gap); n * gap < ((cam + H + 30) / PIT) * TAU; n++) {
      const a = n * gap + (go % gap);
      if (Math.cos(a) < 0.12) continue;
      const x = W / 2 + Math.sin(a) * R,
        k = Math.floor((a + Math.PI / 2) / TAU),
        fi = a - k * TAU,
        y = Math.floor((k * PIT + (PIT * (Math.floor((fi * R) / 7) * 7)) / R / TAU) - cam) + 1,
        id = n - Math.floor(go / gap);
      who.push({ x, y, id, c: Math.cos(a), out: dead > 0 && y > H * (1.15 - dead * 1.35) + hs(id, 4) * 26 });
    }
    for (const q of who) if (!q.out) {
      lamp(q.x + 4, q.y - 11, 46, 0.3);
      lamp(q.x + 4, q.y - 11, 21, 0.42 + 0.16 * hs(q.id, f));
    }
    if (face) {
      // lo que esperaba al fondo
      const S = Math.min(W * 0.5, H * 0.44),
        cy = H * 0.47 + (1 - face) * 22;
      for (let y = Math.max(0, Math.floor(cy - S * 1.2)); y < Math.min(H, cy + S); y++)
        for (let x = Math.max(0, Math.floor(W / 2 - S)); x < Math.min(W, W / 2 + S); x++) {
          const q = skull((x + 0.5 - W / 2) / S, (y + 0.5 - cy) / S),
            at = y * W + x;
          if (!q || hot[at] > 0.16) continue;
          mat[at] = q[1];
          base[at] = 1;
          ice[at] = ice[at] * 0.4 * (1 - face) + q[0] * face * (q[1] ? 0.2 : 1.2);
          hot[at] = q[1] ? q[0] * face * 0.6 : 0;
        }
    }
    develop();
    const monk = body(42, 24, 10.5, 0.9, HABIT);
    for (const q of who) {
      if (face > 0.3 && q.out) continue;
      stand(monk, q.x | 0, q.y + 1 - ((f + q.id) % 4 < 2 ? 1 : 0), q.out ? 0.3 : 0.55 + 0.45 * q.c);
      if (!q.out) flame(q.x + 4, q.y - 11, 1.1, f + q.id);
      else if (hs(q.id, 8) < 0.7) for (let k = 0; k < 5; k++) dot(q.x + 4 + Math.sin(k + f * 0.7), q.y - 13 - k * 2 - (f % 3), COLD[4]);
    }
    if (face > 0.75)
      for (const s of [-1, 1]) flame(W / 2 + s * Math.min(W * 0.5, H * 0.44) * 0.27, H * 0.47 + Math.min(W * 0.5, H * 0.44) * 0.1, 3 * ss(0.75, 1, face), f);
  }

  // ── 3: la vela que vuelve sola. Encima, nadie; en el agua, quien la lleva
  let hall;
  function gate() {
    if (hall?.W === W && hall.H === H) return hall;
    const sea = Math.floor(H * 0.57),
      m = new Uint8Array(W * sea),
      b = new Float32Array(W * sea),
      c = new Float32Array(W * sea),
      n = 9,
      sw = Math.max(9, Math.floor((Math.min(W, H * 1.5) * 0.62) / n)),
      sh = Math.max(5, Math.floor((sea * 0.34) / n)),
      x0 = Math.floor(W / 2 - sw * n * 0.62),
      px0 = x0 + sw * n,
      gy = sea - sh * n,
      gr = Math.max(20, sea * 0.2),
      gh = gr * 1.25,
      gx = Math.min(px0 + sw * 1.7, W - gr - 9); // centro del arco
    for (let y = 0; y < sea; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          st = clamp(Math.floor((x - x0) / sw) + 1, 0, n),
          fl = sea - st * sh,
          dx = x - gx,
          ay = y - (gy - gh),
          r = ay < 0 ? Math.hypot(dx, ay) : Math.abs(dx);
        // el rayo de luna entra por el arco y cae hacia la izquierda
        const ray = clamp(1 - Math.abs(dx + (y - gy + gh * 0.6) * 1.35) / (gr * 1.1)) * (x < gx + gr ? 1 : 0);
        let v,
          k = 0,
          l = 0.26 + ray * 0.6;
        if (y >= fl) {
          const d = y - fl,
            e = (((x - x0) % sw) + sw) % sw;
          v = d < 2 ? 1.25 : st && st < n && e < 1 ? 0.25 : d % 8 < 1 || (x + (Math.floor(d / 8) % 2) * 9) % 18 < 1 ? 0.24 : 0.5 + 0.3 * hs(x >> 4, d >> 3);
          l = d < 2 ? 0.22 + ray * 1.0 : l * 0.8;
        } else if (r < gr && y < gy) {
          // la noche de Miércoles Santo, con su luna llena
          const mo = Math.hypot(dx + gr * 0.28, y - (gy - gh * 1.15)) / (gr * 0.36);
          v = 1;
          l = mo < 1 ? 1.35 - (vn(x * 0.35, y * 0.35) > 0.62 ? 0.35 : 0) : 0.42 + 0.34 * Math.exp(-(mo - 1) * 1.6) + (hs(x, y) > 0.985 ? 0.8 : 0) - (gy - y < 10 + vn(x * 0.2, 3) * 9 ? 0.34 : 0);
        } else if (r < gr + 6 && y < gy) {
          [v, k] = [r < gr + 2 || r > gr + 4.5 ? 1.2 : 0.5, 1];
          l = 0.22 + (dx < 0 ? 0.16 : 0.3);
        } else {
          const row = Math.floor(y / 9),
            s = x / 21 + (row % 2) * 0.5,
            col = ((((x - gx + 1000) / (gr * 2.6)) % 1) + 1) % 1; // pilastras
          v = s % 1 < 0.05 || y % 9 < 1 ? 0.22 : 0.42 + 0.36 * hs(Math.floor(s), row);
          if (col > 0.44 && col < 0.56) v = 0.35 + 0.9 * (1 - Math.abs(col - 0.485) / 0.075);
          if (col > 0.425 && col <= 0.44) v = 0.12;
          l *= 0.75;
        }
        m[i] = k;
        b[i] = v * (0.7 + 0.45 * vn(x * 0.07, y * 0.09));
        if (r < gr && y < gy && y < fl) b[i] = v;
        c[i] = l;
      }
    return (hall = { W, H, sea, m, b, c, n, sw, sh, x0, gx, gy });
  }
  function upper(g, x, y, f, monk) {
    for (let i = 0; i < W * g.sea; i++) {
      mat[i] = g.m[i];
      base[i] = g.b[i];
      ice[i] = g.c[i];
      hot[i] = 0;
    }
    const fx = x + 8,
      fy = y - 25;
    lamp(fx, fy, 150, 0.42);
    lamp(fx, fy, 70, 0.55 + 0.12 * hs(f, 2));
    lamp(fx, fy, 24, 0.4);
    develop(0, g.sea);
    if (monk) stand(body(42, 58, 23, 0.85, HABIT), x, y + 3, 1);
    else {
      // la cera, y ni una mano que la sostenga
      for (let j = 0; j < 9; j++) for (let i = -1; i <= 1; i++) dot(fx + i, fy + 2 + j, WARM[2][i < 0 ? 8 : i ? 5 : 7]);
      for (let j = 0; j < 3; j++) dot(fx + 1, fy + 4 + j + (f % 9 < 4 ? 1 : 0), WARM[2][8]);
    }
    flame(fx, fy, 2.6, f);
  }
  function rise(t, f) {
    const g = gate(),
      s = clamp(t * 1.75, 0, g.n + 1.2),
      i = Math.floor(s),
      k = ss(0.45, 0.95, s - i),
      x = Math.floor(g.x0 - g.sw / 2 + (i + k) * g.sw),
      y = Math.floor(g.sea - (Math.min(i, g.n) + (i < g.n ? k : 0)) * g.sh - Math.sin(k * Math.PI) * 3);
    upper(g, x, y, f, 1);
    const low = px.slice(0, W * g.sea);
    upper(g, x, y, f, 0);
    for (let j = g.sea; j < H; j++) {
      const d = j - g.sea,
        q = Math.round(Math.sin(j * 0.9 + t * 3.2) * (0.6 + d * 0.035) + Math.sin(j * 0.37 - t * 2.1) * 0.8),
        sy = g.sea - 1 - Math.floor(d * 1.02);
      for (let X = 0; X < W; X++) {
        const c = sy < 0 ? 0xff040405 : low[sy * W + clamp(X + q, 0, W - 1)],
          dim = 0.86 - 0.35 * (d / (H - g.sea)),
          sh = d < 1 ? 1.7 : 1;
        px[j * W + X] =
          (255 << 24) | (Math.min(255, ((c >> 16) & 255) * dim * 1.12 * sh + 7) << 16) | (Math.min(255, ((c >> 8) & 255) * dim * sh + 3) << 8) | Math.min(255, (c & 255) * dim * 0.92 * sh);
      }
    }
  }

  // ── 4: te toca a ti. De frente, al borde, con la cera cayendo
  function you(t, f, cls) {
    const cx = W >> 1,
      S = Math.min(150, Math.floor(Math.min(H * 0.62, W * 0.8))),
      foot = Math.floor(H * 0.74),
      on = ss(0.25, 1.1, t);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          u = x - cx,
          v = y - foot;
        mat[i] = 0;
        hot[i] = 0;
        ice[i] = 0.24;
        if (v >= 0) {
          // el borde de piedra y, debajo, la caída
          const lip = 13 + vn(x * 0.13, 2) * 7;
          base[i] = v < lip ? (v < 2 ? 1.1 : (x + (v > 6 ? 11 : 0)) % 24 < 1 || (v | 0) === 6 ? 0.25 : 0.7 + 0.3 * vn(x * 0.2, y * 0.3)) : v < lip + 2 ? 0.2 : 0.42 * Math.exp(-(v - lip) / 16) * (0.4 + vn(x * 0.25, y * 0.06));
        } else {
          const r = Math.hypot(u, v + S * 0.6),
            a = Math.atan2(v + S * 0.6, u),
            ray = Math.abs(((((a / TAU) * 24 + 0.5) % 1) + 1) % 1 - 0.5) * r * 0.26,
            hr = S * 0.27;
          base[i] = 0.42 + 0.4 * vn(x * 0.05, y * 0.05);
          // el nimbo prende rayo a rayo
          const lit = ((a / TAU + 1.25) % 1) < ss(1, 2.3, t);
          if (lit && r > hr && r < hr * (Math.floor((a / TAU) * 24 + 48.5) % 2 ? 1.55 : 1.3) && ray < 1.5) {
            mat[i] = 1;
            base[i] = 1;
            hot[i] = 1.1;
          } else if (lit && Math.abs(r - hr) < 1.6) {
            mat[i] = 1;
            base[i] = 1;
            hot[i] = 1.25;
          }
        }
      }
    const lx = cx - S * 0.145,
      ly = foot - S * 0.36;
    lamp(lx, ly, S * 2.1, 0.5 * on);
    lamp(lx, ly, S * 0.95, 0.5 * on * (0.94 + 0.1 * hs(f, 5)));
    lamp(lx, ly, S * 0.4, 0.45 * on);
    develop();
    stand(
      body(cls, S, S * 0.4, 0.15, {
        cy: 1.05,
        pitch: 0.06,
        tint: [
          [0.17, 0.14, 0.31],
          [0.16, 0.21, 0.15],
          [0.38, 0.05, 0.05],
        ][cls],
        fill: 0.04,
        edge: 0.9,
      }),
      cx,
      foot + Math.floor(S * 0.1),
      0.12 + 0.88 * on,
    );
    if (on > 0.02) {
      for (let j = 0; j < 12; j++) for (let i = -2; i <= 1; i++) dot(lx + i, ly + 2 + j, WARM[2][i < -1 ? 8 : i < 1 ? 7 : 5]);
      flame(lx, ly, 1 + 2.6 * on, f);
      // las gotas de cera caen al vacío
      for (let k = 0; k < 3; k++) {
        const q = (t * 0.55 + k * 0.37) % 1;
        for (let j = 0; j < 2; j++) dot(lx + k * 2 - 2, ly + 14 + q * q * (H - ly) + j, WARM[2][8]);
      }
    }
    // motas que suben del pozo
    for (let k = 0; k < 40; k++) {
      const q = (hs(k, 1) + t * (0.05 + hs(k, 2) * 0.09)) % 1;
      dot(hs(k, 3) * W + Math.sin(t + k) * 3, H - q * H * 0.8, q < 0.5 ? F1 : F0);
    }
  }

  // ── la función
  let end = null;
  function play({ lines, cls, skip, calm, snd }) {
    return new Promise((done) => {
      const box = document.querySelector('#open'),
        c = box.querySelector('canvas'),
        g = c.getContext('2d'),
        p = box.querySelector('p'),
        h = box.querySelector('h1'),
        b = box.querySelector('button');
      let t0 = 0,
        was = -1,
        shot = -1,
        id;
      const total = CUT.reduce((a, v) => a + v, 0),
        fit = () => size(c, innerWidth, innerHeight);
      fit();
      box.hidden = false;
      h.hidden = true;
      p.textContent = '';
      b.textContent = skip;
      addEventListener('resize', fit);
      end = () => {
        end = null;
        cancelAnimationFrame(id);
        removeEventListener('resize', fit);
        removeEventListener('keydown', key, true);
        box.classList.add('out');
        setTimeout(() => {
          box.hidden = true;
          box.classList.remove('out');
        }, 500);
        tile = hall = null;
        done();
      };
      const key = (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!e.repeat) end?.();
      };
      addEventListener('keydown', key, true);
      // un toque suelto no se la salta: hay que pulsar el botón, o tocar dos veces
      let last = 0;
      box.onpointerdown = (e) => {
        e.stopPropagation();
        if (e.target === b || performance.now() - last < 400) end?.();
        last = performance.now();
      };
      const frame = (now) => {
        if (!end) return;
        id = requestAnimationFrame(frame);
        t0 = t0 || now;
        const T = (now - t0) / 1000,
          f = Math.floor(T * 12);
        if (T >= total) return end();
        if (f === was) return;
        was = f;
        let t = f / 12,
          s = 0;
        while (t >= CUT[s]) t -= CUT[s++];
        if (s !== shot) {
          shot = s;
          p.textContent = lines[s];
          p.style.animation = 'none';
          void p.offsetWidth;
          p.style.animation = '';
          snd(s);
        }
        if (s === 0) pit(T, 8 + t * (calm ? 8 : 24), 0, 0, f);
        else if (s === 1) pit(T, 8 + CUT[0] * (calm ? 8 : 24) + t * 9, ss(0, 0.62, t / CUT[1]), ss(0.45, 0.95, t / CUT[1]), f);
        else if (s === 2) rise(t, f);
        else you(t, f, cls);
        if (s === 3 && t > 2.5 && h.hidden) {
          h.hidden = false;
          snd(4);
        }
        // fundidos por trama, no por transparencia
        const k = Math.min(ss(0, 0.4, t), s === 1 ? 1 : ss(0, 0.3, CUT[s] - t));
        if (k < 1 && !(s === 1 && t < 0.5)) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (BAY[(y & 3) * 4 + (x & 3)] + 0.5 > k) px[y * W + x] = 0xff040405;
        g.putImageData(img, 0, 0);
      };
      id = requestAnimationFrame(frame);
    });
  }
  return { play, stop: () => end?.(), get on() { return !!end; } };
})();

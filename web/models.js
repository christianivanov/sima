// Escultura procedural: cada criatura y objeto se modela aquí con superficies, sin un solo archivo de arte.
'use strict';
const MODELS = (() => {
  let V,
    R = []; // piezas de la malla en curso, para saber dónde doblan codos y rodillas
  const D = { c: [0.8, 0.8, 0.8], em: 0, b: 0, t: 0, pv: [0, 0, 0] };
  const rot = (p, r) => {
    let [x, y, z] = p,
      s,
      c;
    if (r[0]) {
      s = Math.sin(r[0]);
      c = Math.cos(r[0]);
      [y, z] = [c * y - s * z, s * y + c * z];
    }
    if (r[1]) {
      s = Math.sin(r[1]);
      c = Math.cos(r[1]);
      [x, z] = [c * x + s * z, -s * x + c * z];
    }
    if (r[2]) {
      s = Math.sin(r[2]);
      c = Math.cos(r[2]);
      [x, y] = [c * x - s * y, s * x + c * y];
    }
    return [x, y, z];
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    nrm = (a) => {
      const l = Math.hypot(...a) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function vert(p, n, o, c) {
    V.push(...p, ...n, ...(c || o.c), o.em, o.b, o.t, ...o.pv);
  }
  // superficie paramétrica genérica: u da la vuelta, v recorre el eje
  function surf(nu, nv, f, o) {
    o = { ...D, ...o };
    const from = V.length;
    const at = o.at || [0, 0, 0],
      r = o.r || [0, 0, 0],
      P = [],
      C = [];
    for (let j = 0; j <= nv; j++) {
      const row = [];
      let m = [0, 0, 0];
      for (let i = 0; i < nu; i++) {
        const q = rot(f(i / nu, j / nv), r);
        row.push([q[0] + at[0], q[1] + at[1], q[2] + at[2]]);
      }
      row.forEach((q) => {
        m[0] += q[0] / nu;
        m[1] += q[1] / nu;
        m[2] += q[2] / nu;
      });
      P.push(row);
      C.push(m);
    }
    const mid = C.reduce((a, c) => [a[0] + c[0] / C.length, a[1] + c[1] / C.length, a[2] + c[2] / C.length], [0, 0, 0]);
    const N = P.map((row, j) =>
      row.map((p, i) => {
        const a = sub(row[(i + 1) % nu], row[(i + nu - 1) % nu]),
          b = sub(P[Math.min(nv, j + 1)][i], P[Math.max(0, j - 1)][i]);
        let n = cross(a, b);
        if (Math.hypot(...n) < 1e-9) n = sub(p, mid);
        n = nrm(n);
        const out = sub(p, C[j]);
        const ref = Math.hypot(...out) > 1e-4 ? out : sub(p, mid);
        return dot(n, ref) < 0 ? n.map((x) => -x) : n;
      }),
    );
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = (i + 1) % nu,
          a = P[j][i],
          b = P[j][k],
          c = P[j + 1][k],
          d = P[j + 1][i];
        const col = o.g ? [0, 1].map((e) => o.g((j + e) / nv)) : [o.c, o.c];
        let na = N[j][i],
          nb = N[j][k],
          nc = N[j + 1][k],
          nd = N[j + 1][i];
        if (o.flat) {
          let n = nrm(cross(sub(b, a), sub(d, a)));
          if (Math.hypot(...cross(sub(b, a), sub(d, a))) < 1e-9) n = nrm(cross(sub(c, d), sub(d, a)));
          if (dot(n, sub(a, mid)) < 0) n = n.map((x) => -x);
          na = nb = nc = nd = n;
        }
        vert(a, na, o, col[0]);
        vert(b, nb, o, col[0]);
        vert(c, nc, o, col[1]);
        vert(a, na, o, col[0]);
        vert(c, nc, o, col[1]);
        vert(d, nd, o, col[1]);
      }
    if (o.b) R.push({ from, to: V.length, b: o.b, pv: o.pv, limb: o.limb, mid });
  }
  const TAU = Math.PI * 2,
    lerp = (a, b, t) => a + (b - a) * t,
    mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t)),
    mul = (c, k) => c.map((x) => x * k);
  const prof = (pts, v) => {
    const x = v * (pts.length - 1),
      i = Math.min(pts.length - 2, Math.floor(x)),
      t = x - i;
    return [lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t), lerp(pts[i][2] || 0, pts[i + 1][2] || 0, t)];
  };
  const rip = (x) => Math.abs(Math.sin(x * 2.3) * 0.6 + Math.sin(x * 5.1 + 1) * 0.5 + Math.sin(x * 11.7) * 0.35);
  const lathe = (pts, o = {}, seg = 12) =>
    surf(
      seg,
      (pts.length - 1) * (o.sub || 1),
      (u, v) => {
        const [r, y, z] = prof(pts, v),
          a = u * TAU,
          k = o.f ? o.f(a, v) : 1;
        // bajos hechos jirones en todo lo que tenga pliegues
        const j = o.f && o.f.rag ? o.f.rag * Math.pow(1 - v, 5) * rip(a * 3.3) : 0;
        return [Math.sin(a) * r * k * (o.sx || 1), y + j, Math.cos(a) * r * k * (o.sz || 1) + z];
      },
      o,
    );
  const sph = (rx, ry, rz, o = {}, seg = 9) =>
    surf(
      seg,
      Math.max(5, seg - 3),
      (u, v) => {
        const a = u * TAU,
          b = v * Math.PI;
        return [Math.sin(a) * Math.sin(b) * rx, -Math.cos(b) * ry, Math.cos(a) * Math.sin(b) * rz];
      },
      o,
    );
  function tube(path, rad, o = {}, seg = 6) {
    const n = path.length - 1;
    // un tubo de tres puntos que nace en el hombro o en la cadera es un miembro: el del medio es la articulación
    if (n === 2 && o.b > 0 && o.b < 5 && Math.hypot(...sub(path[0], o.pv)) < 0.01) o = { ...o, limb: path };
    surf(
      seg,
      n * 2,
      (u, v) => {
        const x = v * n,
          i = Math.min(n - 1, Math.floor(x)),
          t = x - i,
          p = mix(path[i], path[i + 1], t),
          d = nrm(sub(path[i + 1], path[i])),
          a = u * TAU,
          r = Array.isArray(rad) ? lerp(rad[i], rad[i + 1], t) : rad;
        const s = nrm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
          w = cross(d, s);
        return [0, 1, 2].map((k) => p[k] + (s[k] * Math.cos(a) + w[k] * Math.sin(a)) * r);
      },
      o,
    );
  }
  function box(w, h, d, o = {}) {
    o = { ...D, ...o };
    const at = o.at || [0, 0, 0],
      r = o.r || [0, 0, 0],
      tp = o.tp ?? 1,
      P = [];
    for (const y of [0, 1])
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const k = y ? tp : 1;
        const q = rot([((x * w) / 2) * k, (y - 0.5) * h, ((z * d) / 2) * k], r);
        P.push([q[0] + at[0], q[1] + at[1], q[2] + at[2]]);
      }
    const m = at,
      from = V.length;
    for (const f of [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ]) {
      const [a, b, c, e] = f.map((i) => P[i]);
      let n = nrm(cross(sub(b, a), sub(e, a)));
      const ce = mix(a, c, 0.5);
      if (dot(n, sub(ce, m)) < 0) n = n.map((x) => -x);
      for (const p of [a, b, c, a, c, e]) vert(p, n, o);
    }
    if (o.b) R.push({ from, to: V.length, b: o.b, pv: o.pv, mid: at });
  }
  const horn = (side, x, y, z, s, o) =>
    tube(
      [
        [x * side, y, z],
        [(x + 0.1 * s) * side, y + 0.1 * s, z - 0.02],
        [(x + 0.15 * s) * side, y + 0.24 * s, z],
        [(x + 0.09 * s) * side, y + 0.37 * s, z + 0.05 * s],
      ],
      [0.055 * s, 0.045 * s, 0.028 * s, 0.004],
      { c: [0.72, 0.66, 0.55], ...o },
    );
  const eyes = (y, z, dx, r, c, o = {}, em = 2.2) => {
    for (const s of [-1, 1]) sph(r * 1.35, r, r * 0.7, { at: [dx * s, y, z], c, em, r: [0, 0, s * 0.25], ...o }, 6);
  };
  const ch = (y) => [0, y, 0],
    G = [0.56, 0.4, 0.19],
    BONE = [0.78, 0.71, 0.58],
    IRON = [0.31, 0.31, 0.33],
    DARK = [0.1, 0.09, 0.11],
    WOOD = [0.24, 0.17, 0.12];
  const folds = (n, a) => Object.assign((u, v) => 1 + Math.sin(u * n) * a * (1 - v) + Math.sin(u * (n - 3) + 1) * a * 0.5 * (1 - v), { rag: 0.16 });
  const skull = (y, z, s, o = {}) => {
    sph(0.125 * s, 0.125 * s, 0.14 * s, { at: [0, y, z], c: BONE, ...o }, 9);
    box(0.13 * s, 0.08 * s, 0.1 * s, { at: [0, y - 0.115 * s, z + 0.055 * s], c: mul(BONE, 0.88), tp: 1.25, ...o });
    for (const k of [-1, 1]) sph(0.036 * s, 0.04 * s, 0.03 * s, { at: [k * 0.052 * s, y - 0.005 * s, z + 0.118 * s], ...o, c: DARK, t: 0, em: 0 }, 6);
    box(0.02 * s, 0.035 * s, 0.02 * s, { at: [0, y - 0.055 * s, z + 0.135 * s], c: DARK, ...o, t: 0 });
  };
  const ribs = (y, s, o = {}) => {
    tube(
      [
        [0, y - 0.22 * s, -0.05],
        [0, y + 0.22 * s, -0.07],
      ],
      0.035 * s,
      { c: BONE, ...o },
      5,
    );
    for (let i = 0; i < 4; i++) {
      const w = (0.17 - Math.abs(i - 1.6) * 0.018) * s,
        yy = y + 0.17 * s - i * 0.1 * s;
      tube(
        [
          [0, yy, -0.07],
          [w, yy - 0.01, -0.02],
          [w * 0.85, yy - 0.045 * s, 0.1 * s],
          [0.02, yy - 0.055 * s, 0.13 * s],
        ],
        [0.022 * s, 0.024 * s, 0.022 * s, 0.016 * s],
        { c: BONE, ...o },
        5,
      );
      tube(
        [
          [0, yy, -0.07],
          [-w, yy - 0.01, -0.02],
          [-w * 0.85, yy - 0.045 * s, 0.1 * s],
          [-0.02, yy - 0.055 * s, 0.13 * s],
        ],
        [0.022 * s, 0.024 * s, 0.022 * s, 0.016 * s],
        { c: BONE, ...o },
        5,
      );
    }
  };
  const limb = (a, b, c, r, o) => tube([a, b, c], [r, r * 0.85, r * 0.6], o, 7);
  const legs = (x, h, r, c, boot, o = {}) => {
    for (const [s, b] of [
      [-1, 1],
      [1, 2],
    ]) {
      const pv = [x * s, h, 0];
      limb([x * s, h, 0], [x * s * 1.05, h * 0.5, 0.03], [x * s * 1.05, 0.08, -0.01], r, { c, b, pv, ...o });
      sph(r * 0.95, 0.06, r * 1.9, { at: [x * s * 1.05, 0.05, 0.05], c: boot, b, pv }, 8);
    }
  };

  // hoja de hacha maciza: centro grueso y filo a cero por las dos caras
  const blade = (s, k, o) =>
    surf(
      18,
      2,
      (u, v) => {
        const a = u * TAU,
          r = 0.5 + 0.5 * Math.cos(a),
          e = 1 - Math.abs(v * 2 - 1);
        return [lerp(0.12, r * 0.46, e) * k * s, Math.sin(a) * lerp(0.1, 0.36, r) * e * k, (0.5 - v) * 0.09 * k];
      },
      o,
    );
  // gorguera almidonada: el cuello blanco es lo primero que se lee de lejos
  const ruff = (y, r, c = [0.9, 0.86, 0.76], o = {}) =>
    lathe(
      [
        [r * 0.55, y - 0.045],
        [r, y - 0.02],
        [r * 1.04, y + 0.025],
        [r * 0.5, y + 0.05],
      ],
      { c, f: (a) => 1 + Math.sin(a * 13) * 0.09, sz: 0.95, ...o },
      39,
    );
  // galón dorado en el bajo de una capa: q recorre el ancho, v la altura
  const hem = (half, y, z, o) =>
    surf(
      16,
      1,
      (u, v) => {
        const q = u < 0.5 ? u * 4 - 1 : 3 - u * 4;
        return [q * half * 1.02, y(q) - 0.015 + v * 0.085, z(q) - (u < 0.5 ? -0.012 : 0.045)];
      },
      { c: mul(G, 1.15), ...o },
    );
  // paño abierto: faldones, sobrefaldas y escarcelas. Va de un ángulo a otro, con pliegues, bajo raído y galón
  const panel = (pts, a0, a1, o = {}, seg = 11) => {
    const at = (q, v, k) => {
      const [r, y, z] = prof(pts, v),
        a = lerp(a0, a1, q),
        d = Math.pow(1 - v, 4),
        f = 1 + Math.sin(a * (o.n || 9)) * (o.fold ?? 0.07) * (1 - v);
      return [Math.sin(a) * r * k * f, y + (o.rag || 0) * d * rip(a * 3.1 + (o.k || 0)), Math.cos(a) * r * k * f * (o.sz || 0.84) + z];
    };
    surf(seg * 2, (pts.length - 1) * 2, (u, v) => at(u < 0.5 ? u * 2 : 2 - u * 2, v, u < 0.5 ? 1 : 0.94), o);
    if (o.trim)
      surf(
        seg * 2,
        1,
        (u, v) => {
          const p = at(u < 0.5 ? u * 2 : 2 - u * 2, 0, u < 0.5 ? 1.025 : 0.93);
          return [p[0], p[1] - 0.008 + v * (o.tw || 0.045), p[2]];
        },
        { ...o, t: 0, c: o.trim },
      );
  };
  // pierna calzada: muslo y gemelo, caña con vuelta, rodillera y un pie con forma de pie
  const boots = (x, h, r, c, boot, o = {}) => {
    for (const [s, b] of [
      [-1, 1],
      [1, 2],
    ]) {
      const pv = [x * s, h, 0],
        X = x * s * 1.05,
        k = { b, pv };
      tube([pv, [X, h * 0.52, 0.03], [X, 0.09, -0.012]], [r * 1.12, r * 0.82, r * 0.55], { c, ...o, ...k }, 8);
      tube(
        [
          [X, h * 0.43, 0.022],
          [X, h * 0.28, -0.002],
          [X, 0.06, -0.01],
        ],
        [r * 0.92, r * 0.95, r * 0.66],
        { c: boot, ...k },
        8,
      );
      lathe(
        [
          [r * 0.98, 0],
          [r * 1.12, 0.045],
          [r * 0.9, 0.055],
        ],
        { at: [X, h * 0.4, 0.02], c: o.cuff || mul(boot, 1.35), ...k },
        8,
      );
      sph(r * 0.72, 0.05, r * 1.55, { at: [X, 0.045, 0.055], c: boot, ...k }, 8);
      sph(r * 0.6, 0.055, r * 0.7, { at: [X, 0.05, -0.02], c: mul(boot, 0.8), ...k }, 6);
      if (o.pad) sph(r * 0.72, r * 0.85, r * 0.6, { at: [X, h * 0.53, 0.062], c: o.pad, ...k }, 7);
    }
  };
  const ring = (r, y, h, c, o = {}) =>
    lathe(
      [
        [r * 0.97, y],
        [r * 1.05, y + h / 2],
        [r * 0.97, y + h],
      ],
      { c, sz: 0.8, ...o },
      14,
    );
  // capa de dos caras con el bajo a jirones
  const cape = (w0, w1, y0, y1, z, o, rag = 0.2) => {
    const pv = [0, y1, z],
      lo = (q) => y0 + rip(q * 4) * rag;
    surf(
      16,
      9,
      (u, v) => {
        const q = u < 0.5 ? u * 4 - 1 : 3 - u * 4;
        return [
          q * lerp(w0, w1, Math.pow(v, 0.7)),
          lerp(lo(q), y1, v),
          z - (u < 0.5 ? 0 : 0.028) - 0.09 * (1 - v) - 0.035 * Math.sin(q * 8) * (1 - v) + 0.07 * q * q * v,
        ];
      },
      { t: 1, b: 6, pv, ...o },
    );
    hem(w0, lo, (q) => z - 0.105 - 0.035 * Math.sin(q * 8), { b: 6, pv, c: o.trim || mul(G, 0.9) });
  };
  const M = [];
  // 0 ─ hechicera: corpiño de cordón, falda abierta sobre botas altas, estola y esclavina de plumas
  M[0] = () => {
    const pvW = [0.2, 1.04, 0],
      pvA = [-0.2, 1.04, 0],
      LE = [0.15, 0.11, 0.1],
      GD = mul(G, 0.95),
      h = { b: 5, pv: ch(1.1) };
    boots(0.085, 0.62, 0.074, [0.17, 0.15, 0.2], LE, { cuff: GD });
    lathe(
      [
        [0.165, 0.56],
        [0.175, 0.65],
        [0.138, 0.77],
        [0.148, 0.87],
        [0.185, 0.97],
        [0.155, 1.05],
        [0.07, 1.12],
      ],
      { t: 1, c: [0.52, 0.5, 0.58], sub: 2, sz: 0.78 },
      14,
    );
    // corpiño con cordones
    lathe(
      [
        [0.158, 0.745],
        [0.15, 0.8],
        [0.172, 0.9],
        [0.176, 0.93],
      ],
      { c: [0.12, 0.09, 0.11], sz: 0.8, sub: 2 },
      14,
    );
    for (let i = 0; i < 4; i++) box(0.07 - i * 0.004, 0.013, 0.016, { at: [0, 0.785 + i * 0.035, 0.131 + i * 0.004], r: [0, 0, i % 2 ? 0.45 : -0.45], c: GD });
    // falda: larga y abierta por delante, con otra más corta encima
    panel(
      [
        [0.41, 0.07],
        [0.33, 0.3],
        [0.235, 0.56],
        [0.158, 0.77],
      ],
      0.5,
      TAU - 0.5,
      { t: 1, c: [0.42, 0.4, 0.48], rag: 0.13, trim: GD, n: 9 },
      15,
    );
    panel(
      [
        [0.3, 0.42],
        [0.235, 0.6],
        [0.166, 0.785],
      ],
      0.85,
      TAU - 0.85,
      { t: 1, c: [0.24, 0.22, 0.29], rag: 0.12, trim: mul(G, 0.7), k: 2, n: 7 },
      12,
    );
    // estola estrecha, entre las piernas
    for (const [y, l, c] of [
      [0.52, 0.42, [0.5, 0.45, 0.36]],
      [0.33, 0.04, GD],
      [0.42, 0.025, [0.42, 0.06, 0.06]],
    ])
      box(0.1, l, 0.018, { at: [0, y, 0.2 - (y - 0.52) * 0.24], r: [-0.23, 0, 0], c, tp: 0.85 });
    box(0.026, 0.1, 0.022, { at: [0, 0.42, 0.226], r: [-0.23, 0, 0], c: [0.42, 0.06, 0.06] });
    ring(0.168, 0.735, 0.045, GD);
    sph(0.034, 0.034, 0.02, { at: [0, 0.755, 0.14], c: [0.6, 0.8, 1], em: 1.2 }, 6);
    // esclavina: tres filas de plumas negras
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 13; i++) {
        const a = ((i + (k % 2) * 0.5) / 13) * TAU,
          r = 0.225 - k * 0.045;
        box(0.075, 0.13, 0.014, {
          at: [Math.sin(a) * r, 0.965 + k * 0.045, Math.cos(a) * r * 0.82],
          r: [Math.cos(a) * -0.55, 0, Math.sin(a) * 0.55],
          t: 1,
          c: mul([0.3, 0.28, 0.36], 1 + ((i * 7 + k * 3) % 5) * 0.09),
          tp: 0.6,
        });
      }
    ruff(1.115, 0.175, [0.6, 0.55, 0.46]);
    sph(0.04, 0.045, 0.026, { at: [0, 1.03, 0.185], c: [0.7, 0.85, 1], em: 1.4 }, 6);
    lathe(
      [
        [0.1, 1.09, 0],
        [0.15, 1.17, 0.005],
        [0.165, 1.28, -0.015],
        [0.128, 1.4, -0.055],
        [0.05, 1.485, -0.125],
        [0.005, 1.49, -0.21],
      ],
      { t: 1, c: [0.46, 0.44, 0.52], sub: 2, sz: 1.06, ...h },
      16,
    );
    sph(0.108, 0.13, 0.07, { at: [0, 1.25, 0.112], c: [0.03, 0.025, 0.04], ...h }, 9);
    tube(
      Array.from({ length: 10 }, (_, i) => {
        const a = ((i - 4.5) / 4.5) * 2.5;
        return [Math.sin(a) * 0.115, 1.255 + Math.cos(a) * 0.145, 0.133 - Math.max(0, Math.cos(a)) * 0.045];
      }),
      0.016,
      { c: G, ...h },
      5,
    );
    eyes(1.262, 0.175, 0.042, 0.016, [0.75, 0.88, 1], h, 2.6);
    cape(0.3, 0.17, 0.13, 1.06, -0.15, { c: [0.24, 0.22, 0.29] });
    for (const [s, pv, b, hand] of [
      [1, pvW, 4, [0.33, 0.79, 0.27]],
      [-1, pvA, 3, [-0.3, 0.74, 0.2]],
    ]) {
      const el = [0.29 * s, 0.86, 0.04],
        k = { b, pv };
      tube([pv, el, hand], [0.062, 0.05, 0.034], { t: 1, c: [0.5, 0.48, 0.56], ...k }, 8);
      // manga perdida: se abre en el codo y cuelga
      const q = mix(el, hand, 0.55);
      lathe(
        [
          [0.115, 0],
          [0.075, 0.08],
          [0.05, 0.17],
        ],
        { at: [q[0], q[1] - 0.035, q[2] + 0.05], r: [1.25, 0, 0], t: 1, c: [0.36, 0.34, 0.42], ...k },
        10,
      );
      lathe(
        [
          [0.122, -0.008],
          [0.116, 0.022],
        ],
        { at: [q[0], q[1] - 0.035, q[2] + 0.05], r: [1.25, 0, 0], c: GD, ...k },
        10,
      );
      sph(0.036, 0.04, 0.04, { at: hand, c: [0.13, 0.1, 0.12], ...k }, 6);
    }
    const st = { b: 4, pv: pvW };
    tube(
      [
        [0.34, 0.1, 0.32],
        [0.345, 0.7, 0.285],
        [0.33, 1.2, 0.27],
        [0.35, 1.46, 0.27],
      ],
      [0.014, 0.02, 0.018, 0.024],
      { c: [0.15, 0.1, 0.08], ...st },
    );
    for (const y of [0.62, 0.95, 1.38]) sph(0.03, 0.02, 0.03, { at: [0.343 - (y - 0.6) * 0.012, y, 0.288 - (y - 0.62) * 0.03], c: G, ...st }, 6);
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      tube(
        [
          [0.35, 1.45, 0.27],
          [0.35 + Math.sin(a) * 0.1, 1.55, 0.27 + Math.cos(a) * 0.1],
          [0.35 + Math.sin(a) * 0.03, 1.76, 0.27 + Math.cos(a) * 0.03],
        ],
        [0.02, 0.018, 0.004],
        { c: G, ...st },
        5,
      );
    }
    surf(
      5,
      2,
      (u, v) => {
        const r = [0, 0.055, 0][Math.round(v * 2)],
          a = u * TAU;
        return [Math.sin(a) * r, [-0.09, 0, 0.12][Math.round(v * 2)], Math.cos(a) * r];
      },
      { at: [0.35, 1.6, 0.27], c: [0.72, 0.86, 1], em: 2.4, flat: 1, ...st },
    );
  };
  // 1 ─ cazadora: gabán de cuero partido, una sola hombrera, botas de montar y embozo
  M[1] = () => {
    const W = [0.2, 1.03, 0],
      A = [-0.2, 1.03, 0],
      SK = [0.55, 0.4, 0.32],
      LE = [0.2, 0.145, 0.11],
      LD = [0.12, 0.09, 0.075],
      OX = [0.3, 0.045, 0.045],
      h = { b: 5, pv: ch(1.08) };
    boots(0.09, 0.63, 0.073, [0.19, 0.17, 0.16], LE, { cuff: mul(LE, 1.4), pad: LD });
    for (const [s, b] of [
      [-1, 1],
      [1, 2],
    ])
      lathe(
        [
          [0.082, 0],
          [0.084, 0.03],
        ],
        { at: [0.092 * s, 0.47, 0.012], c: LD, b, pv: [0.09 * s, 0.63, 0] },
        8,
      );
    lathe(
      [
        [0.165, 0.57],
        [0.17, 0.66],
        [0.14, 0.76],
        [0.155, 0.87],
        [0.19, 0.98],
        [0.15, 1.06],
        [0.075, 1.12],
      ],
      { t: 1, c: [0.5, 0.5, 0.47], sub: 2, sz: 0.76 },
      14,
    );
    // coleto de cuero con costillas cosidas
    for (let i = 0; i < 4; i++)
      lathe(
        [
          [0.152 + i * 0.011, 0.775 + i * 0.05],
          [0.163 + i * 0.011, 0.79 + i * 0.05],
          [0.156 + i * 0.011, 0.822 + i * 0.05],
        ],
        { c: mul(LE, 0.8 + (i % 2) * 0.25), sz: 0.79 },
        12,
      );
    panel(
      [
        [0.3, 0.26],
        [0.245, 0.48],
        [0.155, 0.76],
      ],
      0.95,
      TAU - 0.95,
      { t: 1, c: [0.42, 0.42, 0.38], rag: 0.16, trim: LE, tw: 0.03, n: 6, k: 1 },
      13,
    );
    for (const s of [-1, 1]) {
      box(0.1, 0.2, 0.026, { at: [0.115 * s, 0.61, 0.145], r: [-0.22, 0.35 * s, 0.1 * s], c: LE, tp: 0.85 });
      box(0.104, 0.022, 0.032, { at: [0.12 * s, 0.525, 0.162], r: [-0.22, 0.35 * s, 0.1 * s], c: mul(G, 0.8) });
    }
    ring(0.162, 0.72, 0.045, LD);
    box(0.06, 0.055, 0.028, { at: [0, 0.742, 0.134], c: mul(G, 0.9) });
    box(0.075, 0.08, 0.06, { at: [0.155, 0.7, 0.05], c: LE, r: [0, 0.7, 0] });
    tube(
      [
        [-0.15, 1.04, 0.1],
        [0.02, 0.88, 0.162],
        [0.15, 0.74, 0.1],
      ],
      0.017,
      { c: LD },
      5,
    );
    for (let i = 0; i < 4; i++) sph(0.013, 0.013, 0.013, { at: [-0.09 + i * 0.055, 0.985 - i * 0.052, 0.15 + Math.sin(i) * 0.012], c: G }, 5);
    // hombrera de tres láminas en el brazo del arco
    for (let i = 0; i < 3; i++) sph(0.1 - i * 0.008, 0.055, 0.105 - i * 0.008, { at: [-0.215 - i * 0.028, 1.065 - i * 0.045, 0], c: mul(LE, 1.25 - i * 0.2), r: [0, 0, 0.45 + i * 0.12] }, 8);
    // capucha y embozo: solo asoman los ojos
    lathe(
      [
        [0.11, 1.06, 0.015],
        [0.15, 1.15, 0.005],
        [0.155, 1.28, -0.01],
        [0.115, 1.39, -0.045],
        [0.04, 1.455, -0.12],
        [0.004, 1.44, -0.22],
      ],
      { t: 1, c: [0.4, 0.41, 0.37], sub: 2, ...h },
      14,
    );
    sph(0.092, 0.11, 0.065, { at: [0, 1.24, 0.105], c: [0.05, 0.04, 0.04], ...h }, 9);
    box(0.13, 0.04, 0.02, { at: [0, 1.27, 0.163], c: SK, ...h });
    lathe(
      [
        [0.085, 1.13, 0.05],
        [0.1, 1.19, 0.06],
        [0.082, 1.245, 0.075],
      ],
      { c: OX, ...h },
      10,
    );
    eyes(1.272, 0.176, 0.037, 0.013, [0.7, 1, 0.5], h, 2);
    tube(
      [
        [0.1, 1.3, 0.0],
        [0.15, 1.5, -0.1],
        [0.15, 1.62, -0.28],
      ],
      [0.012, 0.028, 0.004],
      { c: OX, ...h },
      6,
    );
    lathe(
      [
        [0.15, 1.02],
        [0.18, 1.075],
        [0.115, 1.14],
      ],
      { c: OX, f: (a) => 1 + Math.sin(a * 5) * 0.06 },
      14,
    );
    // las puntas de la bufanda vuelan detrás de ella
    for (const [x, w, y] of [
      [0.05, 0.055, 0.42],
      [-0.06, 0.045, 0.56],
    ])
      surf(
        8,
        8,
        (u, v) => {
          const q = u < 0.5 ? u * 4 - 1 : 3 - u * 4;
          return [x + q * w * lerp(1.25, 0.8, v), lerp(y + rip(q * 3) * 0.1, 1.09, v), -0.15 - (u < 0.5 ? 0 : 0.016) - (1 - v) * 0.08];
        },
        { c: OX, b: 6, pv: [0, 1.09, -0.15] },
      );
    tube(
      [
        [0.11, 0.74, -0.17],
        [-0.13, 1.17, -0.17],
      ],
      [0.052, 0.066],
      { c: LD },
      8,
    );
    for (let i = 0; i < 5; i++) {
      const x = -0.135 + (i - 2) * 0.022,
        z = -0.17 + (i % 2) * 0.035;
      tube(
        [
          [x, 1.15, z],
          [x - 0.055, 1.3, z],
        ],
        0.007,
        { c: WOOD },
        4,
      );
      box(0.012, 0.065, 0.042, { at: [x - 0.055, 1.3, z], c: [0.62, 0.57, 0.47], r: [0, 0, 0.4] });
    }
    tube([A, [-0.27, 0.89, 0.12], [-0.22, 0.94, 0.34]], [0.056, 0.047, 0.034], { t: 1, c: [0.42, 0.42, 0.38], b: 3, pv: A }, 8);
    tube([W, [0.29, 0.86, 0.02], [0.26, 0.79, 0.2]], [0.056, 0.047, 0.034], { t: 1, c: [0.42, 0.42, 0.38], b: 4, pv: W }, 8);
    for (const [p, r, b, pv] of [
      [[-0.245, 0.91, 0.2], [1.35, 0.35, 0], 3, A],
      [[0.275, 0.825, 0.09], [1.15, -0.1, 0], 4, W],
    ]) {
      lathe(
        [
          [0.05, 0],
          [0.044, 0.06],
          [0.054, 0.12],
        ],
        { at: p, r, c: LE, b, pv },
        7,
      );
    }
    sph(0.034, 0.036, 0.036, { at: [-0.215, 0.94, 0.355], c: LD, b: 3, pv: A }, 6);
    sph(0.034, 0.036, 0.036, { at: [0.255, 0.785, 0.215], c: LD, b: 4, pv: W }, 6);
    const B = { b: 3, pv: A };
    tube(
      [
        [-0.2, 0.42, 0.22],
        [-0.225, 0.52, 0.33],
        [-0.23, 0.72, 0.4],
        [-0.215, 0.94, 0.385],
        [-0.23, 1.16, 0.4],
        [-0.225, 1.36, 0.33],
        [-0.2, 1.46, 0.22],
      ],
      [0.006, 0.018, 0.024, 0.026, 0.024, 0.018, 0.006],
      { c: [0.3, 0.18, 0.11], ...B },
    );
    tube(
      [
        [-0.2, 0.42, 0.22],
        [-0.2, 1.46, 0.22],
      ],
      0.005,
      { c: [0.9, 0.9, 0.8], em: 0.25, ...B },
      4,
    );
    for (const y of [0.72, 1.16]) sph(0.028, 0.02, 0.028, { at: [-0.23, y, 0.4], c: G, ...B }, 5);
  };
  // 2 ─ penitente: hierro negro, capirote de chapa, cuello de lobo y tabardo de sangre
  M[2] = () => {
    const W = [0.27, 1.05, 0],
      A = [-0.27, 1.05, 0],
      ST = [0.33, 0.34, 0.37],
      SD = [0.27, 0.27, 0.3],
      OX = [0.55, 0.52, 0.52],
      GD = mul(G, 0.9),
      h = { b: 5, pv: ch(1.12) };
    boots(0.125, 0.62, 0.092, [0.2, 0.19, 0.2], ST, { cuff: GD, pad: ST });
    for (const [s, b] of [
      [-1, 1],
      [1, 2],
    ])
      lathe(
        [
          [0.022, 0],
          [0.002, 0.09],
        ],
        { at: [0.131 * s, 0.33, 0.105], r: [1.25, 0, 0], c: ST, b, pv: [0.125 * s, 0.62, 0] },
        5,
      );
    // cota y peto: ancho de pecho, estrecho de cintura
    lathe(
      [
        [0.2, 0.55],
        [0.195, 0.66],
        [0.175, 0.75],
      ],
      { c: [0.17, 0.17, 0.19], sz: 0.8 },
      14,
    );
    lathe(
      [
        [0.182, 0.73],
        [0.215, 0.82],
        [0.262, 0.93],
        [0.262, 1.01],
        [0.2, 1.08],
        [0.11, 1.12],
      ],
      { c: SD, sub: 2, sz: 0.78 },
      16,
    );
    for (const s of [-1, 1]) sph(0.125, 0.105, 0.06, { at: [0.1 * s, 0.96, 0.165], c: ST, r: [0.12, 0.35 * s, 0.1 * s] }, 9);
    box(0.03, 0.24, 0.022, { at: [0, 0.93, 0.222], c: GD });
    box(0.13, 0.03, 0.022, { at: [0, 0.975, 0.222], c: GD });
    for (let i = 0; i < 2; i++) ring(0.19 + i * 0.022, 0.745 + i * 0.05, 0.03, i ? ST : GD, { sz: 0.8 });
    // faldón de malla, escarcelas de chapa y tabardo
    panel(
      [
        [0.29, 0.38],
        [0.25, 0.54],
        [0.19, 0.72],
      ],
      0.35,
      TAU - 0.35,
      { c: [0.15, 0.15, 0.17], rag: 0.05, n: 14, fold: 0.04 },
      13,
    );
    for (const [a, w] of [
      [0.85, 0.42],
      [-0.85, 0.42],
      [1.85, 0.44],
      [-1.85, 0.44],
    ])
      for (let i = 0; i < 2; i++)
        panel(
          [
            [0.305 - i * 0.035, 0.46 + i * 0.12],
            [0.225 - i * 0.02, 0.62 + i * 0.12],
          ],
          a - w,
          a + w,
          { c: i ? ST : SD, trim: i ? null : GD, tw: 0.022, fold: 0 },
          4,
        );
    box(0.17, 0.5, 0.018, { at: [0, 0.49, 0.225], r: [-0.13, 0, 0], t: 1, c: OX, tp: 0.8 });
    box(0.176, 0.028, 0.022, { at: [0, 0.255, 0.256], r: [-0.13, 0, 0], c: GD });
    box(0.03, 0.17, 0.022, { at: [0, 0.46, 0.232], r: [-0.13, 0, 0], c: GD });
    box(0.1, 0.028, 0.022, { at: [0, 0.49, 0.228], r: [-0.13, 0, 0], c: GD });
    // cadena del penitente
    for (let i = 0; i < 13; i++) {
      const v = i / 12;
      sph(0.021, 0.014, 0.016, { at: [lerp(-0.22, 0.22, v), 0.9 - Math.sin(v * Math.PI) * 0.13, 0.17 + Math.sin(v * Math.PI) * 0.062], c: [0.3, 0.29, 0.29], r: [0, 0, i % 2 ? 1.2 : 0] }, 5);
    }
    for (const [s, b, pv] of [
      [1, 4, W],
      [-1, 3, A],
    ]) {
      // hombrera de tres láminas con púas, que acompaña a medias al brazo
      for (let i = 0; i < 3; i++) sph(0.15 - i * 0.016, 0.078, 0.15 - i * 0.014, { at: [(0.285 + i * 0.035) * s, 1.09 - i * 0.055, 0], c: i ? SD : ST, r: [0, 0, (-0.35 - i * 0.18) * s] }, 10);
      lathe(
        [
          [0.142, 0],
          [0.15, 0.022],
        ],
        { at: [0.34 * s, 0.965, 0], c: GD, r: [0, 0, -0.62 * s] },
        10,
      );
      for (let k = 0; k < 2; k++)
        lathe(
          [
            [0.024, 0],
            [0.002, 0.15 - k * 0.03],
          ],
          { at: [(0.27 + k * 0.08) * s, 1.15 - k * 0.04, 0], r: [0, 0, -s * (0.3 + k * 0.45)], c: ST },
          6,
        );
      const el = [0.375 * s, 0.86, 0.04],
        hand = [0.36 * s, 0.73, 0.24];
      tube([pv, el, hand], [0.085, 0.066, 0.055], { c: SD, b, pv }, 8);
      sph(0.072, 0.06, 0.075, { at: el, c: ST, b, pv }, 7);
      lathe(
        [
          [0.052, 0],
          [0.066, 0.05],
          [0.088, 0.13],
        ],
        { at: [0.362 * s, 0.745, 0.235], r: [-1.0, 0, 0], c: ST, b, pv },
        8,
      );
      sph(0.062, 0.058, 0.068, { at: [hand[0], hand[1] - 0.012, hand[2] + 0.02], c: SD, b, pv }, 7);
    }
    // cuello de piel
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * TAU;
      sph(0.062, 0.05 + (i % 3) * 0.008, 0.062, { at: [Math.sin(a) * 0.165, 1.1 + (i % 2) * 0.018, Math.cos(a) * 0.13 - 0.02], c: mul([0.15, 0.125, 0.105], 0.8 + (i % 4) * 0.18), r: [a, 0, 0] }, 5);
    }
    // capirote de hierro con aro de espinas
    lathe(
      [
        [0.118, 1.1],
        [0.132, 1.18],
        [0.13, 1.32],
        [0.095, 1.45],
        [0.045, 1.6],
        [0.004, 1.7],
      ],
      { c: SD, sz: 1.06, ...h },
      12,
    );
    box(0.02, 0.34, 0.024, { at: [0, 1.26, 0.139], c: GD, ...h, r: [-0.03, 0, 0] });
    box(0.17, 0.024, 0.04, { at: [0, 1.292, 0.118], c: [1, 0.35, 0.12], em: 2.3, ...h });
    for (let i = 0; i < 5; i++) box(0.012, 0.045, 0.012, { at: [(i - 2) * 0.026, 1.19, 0.137 - Math.abs(i - 2) * 0.004], c: DARK, ...h });
    lathe(
      [
        [0.126, 1.335],
        [0.138, 1.35],
        [0.12, 1.37],
      ],
      { c: GD, sz: 1.06, ...h },
      12,
    );
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      lathe(
        [
          [0.015, 0],
          [0.001, 0.085],
        ],
        { at: [Math.sin(a) * 0.126, 1.35, Math.cos(a) * 0.132], r: [Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9], c: GD, ...h },
        4,
      );
    }
    cape(0.4, 0.22, 0.12, 1.08, -0.17, { c: [0.46, 0.43, 0.43] });
    const X = { b: 4, pv: W };
    tube(
      [
        [0.36, 0.28, 0.17],
        [0.36, 0.8, 0.28],
        [0.36, 1.46, 0.38],
      ],
      [0.018, 0.022, 0.022],
      { c: [0.16, 0.1, 0.075], ...X },
    );
    for (const y of [0.5, 0.95, 1.1]) lathe([[0.027, 0], [0.027, 0.03]], { at: [0.36, y, 0.215 + (y - 0.5) * 0.17], c: SD, ...X }, 6);
    for (const s of [-1, 1]) blade(s, 0.74, { at: [0.36, 1.3, 0.36], r: [0.13, 1.57, 0], c: [0.5, 0.51, 0.54], ...X });
    lathe(
      [
        [0.026, 0],
        [0.002, 0.17],
      ],
      { at: [0.36, 1.44, 0.375], r: [0.13, 0, 0], c: [0.5, 0.51, 0.54], ...X },
      6,
    );
    sph(0.042, 0.047, 0.042, { at: [0.36, 1.3, 0.36], c: G, ...X }, 7);
  };
  // 3 ─ despojo
  M[3] = () => {
    const W = [0.23, 0.92, 0.08],
      A = [-0.23, 0.92, 0.08],
      S = [0.62, 0.66, 0.54];
    legs(0.11, 0.5, 0.065, mul(S, 0.8), mul(S, 0.55), { t: 1 });
    lathe(
      [
        [0.17, 0.44, 0],
        [0.14, 0.58, 0.0],
        [0.2, 0.78, 0.05],
        [0.2, 0.92, 0.1],
        [0.08, 1.02, 0.16],
      ],
      { t: 1, c: S, sub: 2, sz: 0.75, f: (a, v) => 1 + Math.sin(a * 3 + v * 4) * 0.06 },
      12,
    );
    {
      const n = V.length;
      ribs(0.8, 0.92);
      for (let i = n; i < V.length; i += 15) V[i + 2] += 0.09;
    }
    lathe(
      [
        [0.25, 0.28],
        [0.2, 0.42],
        [0.17, 0.56],
      ],
      { c: [0.26, 0.21, 0.19], f: (a, v) => 1 + Math.sin(a * 7) * 0.16 * (1 - v), sz: 0.8 },
      16,
    );
    box(0.1, 0.3, 0.02, { at: [0.13, 0.28, 0.13], c: [0.24, 0.19, 0.17], b: 6, pv: [0, 0.5, 0.1], r: [0, 0.3, 0.1] });
    const h = { b: 5, pv: [0, 0.98, 0.15] };
    sph(0.125, 0.145, 0.14, { at: [0, 1.07, 0.22], t: 1, c: S, ...h }, 9);
    box(0.11, 0.05, 0.08, { at: [0, 0.965, 0.285], c: [0.22, 0.07, 0.07], ...h, r: [0.3, 0, 0] });
    for (let i = -2; i < 3; i++) box(0.015, 0.03, 0.01, { at: [i * 0.021, 0.99, 0.33], c: BONE, ...h });
    eyes(1.09, 0.342, 0.052, 0.021, [1, 0.75, 0.25], h, 1.8);
    tube(
      [
        [-0.06, 1.17, 0.2],
        [-0.12, 1.1, 0.12],
        [-0.12, 0.92, 0.06],
      ],
      [0.03, 0.02, 0.004],
      { c: [0.18, 0.16, 0.14], ...h },
      5,
    );
    tube(
      [
        [0.03, 1.2, 0.18],
        [0.06, 1.13, 0.08],
        [0.09, 0.94, 0.03],
      ],
      [0.03, 0.02, 0.004],
      { c: [0.18, 0.16, 0.14], ...h },
      5,
    );
    for (const [s, p, b] of [
      [1, W, 4],
      [-1, A, 3],
    ]) {
      limb([0.23 * s, 0.92, 0.08], [0.32 * s, 0.7, 0.16], [0.27 * s, 0.52, 0.36], 0.055, { t: 1, c: S, b, pv: p });
      for (let i = -1; i < 2; i++)
        tube(
          [
            [(0.27 + i * 0.03) * s, 0.52, 0.37],
            [(0.27 + i * 0.045) * s, 0.46, 0.46],
            [(0.27 + i * 0.045) * s, 0.39, 0.48],
          ],
          [0.02, 0.016, 0.003],
          { c: [0.3, 0.26, 0.2], b, pv: p },
          4,
        );
    }
  };
  // 4 ─ araña
  const spider = (big) => {
    const S = [0.6, 0.5, 0.52];
    sph(0.21, 0.18, 0.26, { at: [0, 0.38, -0.24], t: 1, c: S }, 12);
    for (let i = 0; i < 7; i++)
      lathe(
        [
          [0.04, 0],
          [0.002, 0.15 + (i % 3) * 0.03],
        ],
        {
          at: [Math.sin(i * 2.4) * 0.11, 0.51, -0.24 + Math.cos(i * 2.4) * 0.14],
          r: [Math.cos(i * 2.4) * 0.6 - 0.3, 0, -Math.sin(i * 2.4) * 0.6],
          c: [0.28, 0.2, 0.22],
        },
        6,
      );
    sph(0.07, 0.035, 0.1, { at: [0, 0.555, -0.26], c: big ? [1, 0.2, 0.3] : [1, 0.35, 0.2], em: big ? 1.3 : 0.8 }, 7);
    sph(0.14, 0.11, 0.16, { at: [0, 0.34, 0.06], t: 1, c: mul(S, 0.8) }, 9);
    sph(0.1, 0.085, 0.1, { at: [0, 0.34, 0.22], t: 1, c: mul(S, 0.65), b: 5, pv: [0, 0.34, 0.1] }, 8);
    for (const [x, y, z, r] of [
      [0.035, 0.385, 0.305, 0.022],
      [0.075, 0.365, 0.285, 0.015],
      [0.03, 0.345, 0.32, 0.013],
    ])
      for (const s of [-1, 1]) sph(r, r, r, { at: [x * s, y, z], c: [1, 0.25, 0.2], em: 2.4, b: 5, pv: [0, 0.34, 0.1] }, 5);
    for (const s of [-1, 1])
      tube(
        [
          [0.04 * s, 0.3, 0.29],
          [0.055 * s, 0.23, 0.36],
          [0.02 * s, 0.15, 0.36],
        ],
        [0.026, 0.022, 0.003],
        { c: [0.75, 0.7, 0.6], b: 5, pv: [0, 0.34, 0.1] },
        5,
      );
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const a = -0.75 + i * 0.5,
          pv = [0.11 * s, 0.34, 0.02 + i * 0.045 - 0.05],
          dx = Math.cos(a) * s,
          dz = Math.sin(a);
        tube(
          [
            pv,
            [pv[0] + dx * 0.24, 0.6, pv[2] + dz * 0.24],
            [pv[0] + dx * 0.44, 0.34, pv[2] + dz * 0.46],
            [pv[0] + dx * 0.56, 0.01, pv[2] + dz * 0.6],
          ],
          [0.034, 0.03, 0.022, 0.004],
          { t: 1, c: mul(S, 0.62), b: 8, pv },
          5,
        );
        sph(0.036, 0.036, 0.036, { at: [pv[0] + dx * 0.24, 0.6, pv[2] + dz * 0.24], c: [0.35, 0.22, 0.22], b: 8, pv }, 5);
      }
  };
  const M3 = M[3];
  M[3] = () => {
    M3();
    const S = [0.56, 0.58, 0.5];
    sph(0.17, 0.14, 0.15, { at: [-0.08, 0.98, -0.04], t: 1, c: S, r: [0.3, 0, 0.4] }, 9);
    for (let i = 0; i < 7; i++)
      tube(
        [
          [-0.16 + i * 0.045, 1.02 + (i % 2) * 0.05, -0.1],
          [-0.24 + i * 0.07, 1.2 + (i % 3) * 0.06, -0.24],
        ],
        [0.012, 0.007],
        { c: [0.3, 0.25, 0.22] },
        4,
      );
    tube(
      [
        [-0.3, 0.55, 0.3],
        [-0.36, 0.3, 0.34],
        [-0.33, 0.06, 0.42],
      ],
      [0.05, 0.04, 0.012],
      { t: 1, c: S, b: 3, pv: [-0.23, 0.92, 0.08] },
      6,
    );
  };
  M[4] = () => spider(0);
  // 5 ─ arquero de hueso
  const bow = (o, x = -0.26) => {
    tube(
      [
        [x + 0.04, 0.36, 0.22],
        [x, 0.58, 0.36],
        [x - 0.02, 0.88, 0.41],
        [x, 1.18, 0.36],
        [x + 0.04, 1.4, 0.22],
      ],
      [0.008, 0.022, 0.026, 0.022, 0.008],
      { c: [0.3, 0.2, 0.15], ...o },
    );
    tube(
      [
        [x + 0.04, 0.36, 0.22],
        [x + 0.04, 1.4, 0.22],
      ],
      0.005,
      { c: [0.9, 0.85, 0.8], em: 0.2, ...o },
      4,
    );
  };
  M[5] = () => {
    const W = [0.21, 1.0, 0],
      A = [-0.21, 1.0, 0],
      o = { t: 0.6, c: BONE };
    for (const [s, b] of [
      [-1, 1],
      [1, 2],
    ]) {
      const pv = [0.09 * s, 0.58, 0];
      tube(
        [
          [0.09 * s, 0.58, 0],
          [0.1 * s, 0.32, 0.03],
          [0.1 * s, 0.06, 0],
        ],
        [0.034, 0.028, 0.024],
        { ...o, b, pv },
        6,
      );
      sph(0.04, 0.04, 0.04, { at: [0.1 * s, 0.32, 0.03], ...o, b, pv }, 6);
      box(0.08, 0.05, 0.17, { at: [0.1 * s, 0.03, 0.04], ...o, b, pv });
    }
    sph(0.13, 0.07, 0.09, { at: [0, 0.6, 0], ...o }, 8);
    ribs(0.86, 1.05, o);
    lathe(
      [
        [0.24, 0.36],
        [0.19, 0.5],
        [0.15, 0.64],
      ],
      { c: [0.3, 0.14, 0.13], f: (a, v) => 1 + Math.sin(a * 6) * 0.18 * (1 - v), sz: 0.8 },
      14,
    );
    for (const s of [-1, 1]) {
      sph(0.06, 0.05, 0.06, { at: [0.21 * s, 1.03, 0], ...o }, 7);
    }
    lathe(
      [
        [0.22, 0.99],
        [0.2, 1.06],
        [0.12, 1.12],
      ],
      { c: [0.32, 0.15, 0.14], f: (a) => 1 + Math.sin(a * 5) * 0.1 },
      14,
    );
    skull(1.25, 0.04, 1.1, { t: 0.5, b: 5, pv: ch(1.1) });
    eyes(1.25, 0.185, 0.058, 0.017, [0.4, 0.9, 1], { b: 5, pv: ch(1.1) }, 2.6);
    lathe(
      [
        [0.15, 1.28, 0.02],
        [0.14, 1.36, 0.02],
        [0.05, 1.44, 0.02],
      ],
      { c: [0.36, 0.33, 0.32], b: 5, pv: ch(1.1) },
      10,
    );
    tube(
      [
        [-0.21, 1.0, 0],
        [-0.3, 0.84, 0.12],
        [-0.27, 0.88, 0.36],
      ],
      [0.03, 0.025, 0.022],
      { ...o, b: 3, pv: A },
      6,
    );
    tube(
      [
        [0.21, 1.0, 0],
        [0.32, 0.84, 0.02],
        [0.24, 0.84, 0.22],
      ],
      [0.03, 0.025, 0.022],
      { ...o, b: 4, pv: W },
      6,
    );
    bow({ b: 3, pv: A }, -0.28);
    tube(
      [
        [0.1, 0.72, -0.13],
        [-0.11, 1.12, -0.13],
      ],
      0.055,
      { c: WOOD },
      7,
    );
  };
  // 6 ─ acólito
  M[6] = () => {
    const W = [0.22, 1.0, 0],
      A = [-0.22, 1.0, 0];
    legs(0.1, 0.55, 0.06, [0.14, 0.12, 0.13], [0.16, 0.12, 0.1]);
    lathe(
      [
        [0.34, 0.1],
        [0.28, 0.32],
        [0.2, 0.62],
        [0.21, 0.86],
        [0.23, 1.0],
        [0.1, 1.12],
      ],
      { t: 1, c: [0.6, 0.58, 0.6], f: folds(8, 0.1), sub: 2, sz: 0.88 },
      24,
    );
    lathe(
      [
        [0.352, 0.095],
        [0.34, 0.15],
      ],
      { c: DARK, f: folds(8, 0.1), sz: 0.88 },
      24,
    );
    box(0.13, 0.62, 0.02, { at: [0, 0.56, 0.245], r: [-0.17, 0, 0], c: [0.13, 0.11, 0.12], tp: 0.8 });
    for (let i = 0; i < 3; i++) box(0.05, 0.05, 0.02, { at: [0, 0.4 + i * 0.17, 0.285 - i * 0.03], r: [-0.17, 0, 0.785], c: [1, 0.5, 0.2], em: 0.9 });
    lathe(
      [
        [0.31, 0.92],
        [0.25, 1.04],
        [0.12, 1.12],
      ],
      { t: 1, c: [0.42, 0.4, 0.42], sz: 0.85 },
      12,
    );
    lathe(
      [
        [0.12, 1.08],
        [0.15, 1.18],
        [0.14, 1.34],
        [0.1, 1.52],
        [0.055, 1.74],
        [0.004, 1.92],
      ],
      { t: 1, c: [0.52, 0.5, 0.52], b: 5, pv: ch(1.1), sz: 1.02 },
      14,
    );
    box(0.17, 0.24, 0.04, { at: [0, 1.25, 0.135], c: [0.8, 0.72, 0.56], b: 5, pv: ch(1.1), tp: 0.75, r: [0.05, 0, 0] });
    eyes(1.27, 0.165, 0.042, 0.021, [1, 0.45, 0.1], { b: 5, pv: ch(1.1) }, 2.6);
    for (const [s, p, b] of [
      [1, W, 4],
      [-1, A, 3],
    ]) {
      limb([0.22 * s, 1.0, 0], [0.33 * s, 0.84, 0.1], [0.24 * s, 0.86, 0.3], 0.07, { t: 1, c: [0.55, 0.53, 0.55], b, pv: p });
      lathe(
        [
          [0.1, 0],
          [0.06, 0.13],
        ],
        { at: [0.25 * s, 0.84, 0.25], r: [1.35, 0, 0], t: 1, c: [0.42, 0.4, 0.42], b, pv: p },
        8,
      );
      sph(0.04, 0.04, 0.04, { at: [0.23 * s, 0.87, 0.34], c: [0.45, 0.32, 0.3], b, pv: p }, 6);
    }
    sph(0.085, 0.085, 0.085, { at: [0, 0.98, 0.46], c: [1, 0.45, 0.12], em: 2, b: 10, pv: [0, 0.98, 0.46] }, 9);
  };
  // 7 ─ bruto
  const brute = (k) => {
    const W = [0.46, 1.22, 0.06],
      A = [-0.46, 1.22, 0.06],
      S = [0.6, 0.52, 0.48],
      rock = k ? [0.3, 0.26, 0.26] : [0.4, 0.37, 0.36];
    legs(0.21, 0.58, 0.15, mul(S, 0.75), [0.2, 0.16, 0.15], { t: 1 });
    lathe(
      [
        [0.27, 0.48, 0],
        [0.31, 0.68, 0.04],
        [0.36, 0.92, 0.06],
        [0.43, 1.14, 0.05],
        [0.36, 1.34, 0.0],
        [0.15, 1.42, 0.02],
      ],
      { t: 1, c: S, sub: 2, sz: 0.78, f: (a, v) => 1 + Math.cos(a * 2) * 0.06 * v },
      16,
    );
    lathe(
      [
        [0.33, 0.42],
        [0.33, 0.56],
        [0.29, 0.64],
      ],
      { c: [0.24, 0.17, 0.14], f: (a, v) => 1 + Math.sin(a * 9) * 0.07 * (1 - v), sz: 0.82 },
      18,
    );
    box(0.16, 0.14, 0.05, { at: [0, 0.58, 0.27], c: G, r: [0, 0, 0.785] });
    for (let i = 0; i < 6; i++)
      lathe(
        [
          [0.055, 0],
          [0.003, 0.2],
        ],
        { at: [(i % 2 ? 1 : -1) * 0.1, 1.0 + i * 0.06, -0.26 + i * 0.025], r: [-1.1 + i * 0.06, 0, 0], c: rock },
        6,
      );
    if (k)
      for (let i = 0; i < 7; i++)
        tube(
          [
            [Math.sin(i * 1.9) * 0.24, 0.75 + i * 0.08, 0.27 + Math.cos(i) * 0.03],
            [Math.sin(i * 1.9 + 0.5) * 0.2, 0.8 + i * 0.08, 0.31],
            [Math.sin(i * 1.9 + 0.9) * 0.26, 0.86 + i * 0.07, 0.28],
          ],
          0.015,
          { c: [1, 0.4, 0.08], em: 2 },
          4,
        );
    const h = { b: 5, pv: [0, 1.36, 0.1] };
    sph(0.155, 0.16, 0.16, { at: [0, 1.46, 0.2], t: 1, c: S, ...h }, 10);
    box(0.2, 0.1, 0.13, { at: [0, 1.38, 0.3], t: 1, c: mul(S, 0.85), ...h, tp: 0.8 });
    for (const s of [-1, 1]) {
      tube(
        [
          [0.065 * s, 1.38, 0.35],
          [0.085 * s, 1.43, 0.4],
          [0.075 * s, 1.52, 0.39],
        ],
        [0.022, 0.018, 0.003],
        { c: BONE, ...h },
        5,
      );
      horn(s, 0.12, 1.54, 0.16, k ? 1.7 : 1.0, { ...h, c: k ? [0.22, 0.18, 0.18] : [0.72, 0.66, 0.55] });
    }
    eyes(1.475, 0.345, 0.06, 0.019, k ? [1, 0.5, 0.1] : [1, 0.3, 0.15], h, 2.4);
    box(0.22, 0.035, 0.06, { at: [0, 1.515, 0.325], c: mul(S, 0.6), t: 1, ...h });
    for (const [s, p, b] of [
      [1, W, 4],
      [-1, A, 3],
    ]) {
      sph(0.2, 0.17, 0.19, { at: [0.46 * s, 1.24, 0.03], t: 1, c: S, b, pv: p }, 9);
      tube(
        [
          [0.46 * s, 1.22, 0.06],
          [0.6 * s, 0.9, 0.14],
          [0.54 * s, 0.58, 0.28],
        ],
        [0.15, 0.13, 0.14],
        { t: 1, c: mul(S, 0.92), b, pv: p },
        9,
      );
      if (!(k && s > 0)) {
        sph(0.17, 0.15, 0.17, { at: [0.54 * s, 0.5, 0.31], c: rock, b, pv: p, flat: 1 }, 7);
      }
      lathe(
        [
          [0.155, 0],
          [0.165, 0.1],
        ],
        { at: [0.57 * s, 0.68, 0.22], r: [0.45, 0, 0], c: [0.26, 0.2, 0.18], b, pv: p },
        9,
      );
    }
    if (k) {
      const X = { b: 4, pv: W };
      sph(0.12, 0.11, 0.12, { at: [0.54, 0.54, 0.3], t: 1, c: S, ...X }, 7);
      tube(
        [
          [0.54, 0.5, 0.0],
          [0.54, 0.54, 0.32],
          [0.54, 0.66, 1.0],
        ],
        0.035,
        { c: WOOD, ...X },
        7,
      );
      box(0.3, 0.52, 0.3, { at: [0.54, 0.68, 1.02], r: [0.17, 0, 0], c: [0.28, 0.26, 0.28], ...X });
      box(0.32, 0.06, 0.32, { at: [0.54, 0.86, 0.99], r: [0.17, 0, 0], c: [1, 0.42, 0.08], em: 1.5, ...X });
      box(0.32, 0.06, 0.32, { at: [0.54, 0.5, 1.05], r: [0.17, 0, 0], c: [1, 0.42, 0.08], em: 1.5, ...X });
    }
  };
  M[7] = () => brute(0);
  // 8 ─ hinchado
  M[8] = () => {
    const S = [0.62, 0.62, 0.42];
    legs(0.15, 0.34, 0.085, mul(S, 0.7), mul(S, 0.5), { t: 1 });
    surf(
      16,
      12,
      (u, v) => {
        const a = u * TAU,
          b = v * Math.PI,
          k = 1 + Math.sin(a * 3 + b * 5) * 0.045 + Math.sin(a * 5 - b * 3) * 0.035;
        return [Math.sin(a) * Math.sin(b) * 0.4 * k, -Math.cos(b) * 0.39 * k, Math.cos(a) * Math.sin(b) * 0.4 * k];
      },
      { at: [0, 0.66, 0], t: 1, c: S, b: 10, pv: [0, 0.66, 0] },
    );
    for (let i = 0; i < 13; i++) {
      const a = i * 2.399,
        y = 1 - ((i + 0.5) / 13) * 1.5,
        r = Math.sqrt(Math.max(0, 1 - y * y));
      sph(
        0.05 + (i % 3) * 0.018,
        0.05 + (i % 3) * 0.018,
        0.05,
        { at: [Math.sin(a) * r * 0.38, 0.66 + y * 0.36, Math.cos(a) * r * 0.38], c: [1, 0.62, 0.12], em: 1.3, b: 10, pv: [0, 0.66, 0] },
        6,
      );
    }
    sph(0.1, 0.1, 0.1, { at: [0, 1.06, 0.16], t: 1, c: S, b: 5, pv: [0, 1, 0.1] }, 8);
    eyes(1.08, 0.245, 0.04, 0.015, [1, 0.9, 0.3], { b: 5, pv: [0, 1, 0.1] }, 2);
    box(0.09, 0.04, 0.03, { at: [0, 1.02, 0.245], c: DARK, b: 5, pv: [0, 1, 0.1] });
    for (const [s, b] of [
      [1, 4],
      [-1, 3],
    ])
      limb([0.32 * s, 0.86, 0.08], [0.46 * s, 0.74, 0.18], [0.42 * s, 0.6, 0.3], 0.055, { t: 1, c: S, b, pv: [0.32 * s, 0.86, 0.08] });
  };
  // 9 ─ espectro
  M[9] = () => {
    lathe(
      [
        [0.06, 0.1, -0.24],
        [0.16, 0.24, -0.12],
        [0.23, 0.48, -0.04],
        [0.22, 0.74, 0],
        [0.22, 0.92, 0],
        [0.1, 1.06, 0.02],
      ],
      { t: 1, c: [0.62, 0.66, 0.7], em: 0.1, f: (a, v) => 1 + Math.sin(a * 7) * 0.2 * (1 - v), sub: 2, sz: 0.85 },
      22,
    );
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      tube(
        [
          [Math.sin(a) * 0.17, 0.5, Math.cos(a) * 0.15],
          [Math.sin(a) * 0.21, 0.26, Math.cos(a) * 0.18 - 0.08],
          [Math.sin(a) * 0.15, 0.02, Math.cos(a) * 0.15 - 0.22],
        ],
        [0.05, 0.035, 0.003],
        { t: 1, c: [0.5, 0.55, 0.6], em: 0.2, b: 6, pv: [0, 0.6, 0] },
        5,
      );
    }
    lathe(
      [
        [0.12, 1.0, 0.02],
        [0.18, 1.1, 0.02],
        [0.18, 1.24, 0],
        [0.11, 1.36, -0.04],
        [0.01, 1.42, -0.12],
      ],
      { t: 1, c: [0.5, 0.54, 0.58], b: 5, pv: ch(1), sub: 2 },
      14,
    );
    skull(1.17, 0.1, 0.95, { b: 5, pv: ch(1), em: 0.3, c: [0.75, 0.95, 1] });
    eyes(1.17, 0.225, 0.05, 0.024, [0.4, 1, 1], { b: 5, pv: ch(1) }, 3);
    for (const [s, b] of [
      [1, 4],
      [-1, 3],
    ]) {
      const pv = [0.21 * s, 0.92, 0];
      limb([0.21 * s, 0.92, 0], [0.34 * s, 0.84, 0.16], [0.27 * s, 0.84, 0.38], 0.055, { t: 1, c: [0.55, 0.6, 0.64], em: 0.1, b, pv });
      for (let i = -1; i < 2; i++)
        tube(
          [
            [(0.27 + i * 0.03) * s, 0.84, 0.39],
            [(0.27 + i * 0.05) * s, 0.84, 0.5],
            [(0.27 + i * 0.05) * s, 0.76, 0.56],
          ],
          [0.018, 0.014, 0.002],
          { c: [0.7, 0.95, 1], em: 0.7, b, pv },
          4,
        );
    }
  };
  // 10 ─ nigromante
  M[10] = () => {
    const W = [0.24, 1.12, 0],
      A = [-0.24, 1.12, 0];
    legs(0.1, 0.6, 0.045, BONE, mul(BONE, 0.8));
    lathe(
      [
        [0.4, 0.12],
        [0.32, 0.36],
        [0.22, 0.7],
        [0.21, 0.94],
        [0.25, 1.12],
        [0.1, 1.24],
      ],
      { t: 1, c: [0.55, 0.52, 0.6], f: folds(10, 0.12), sub: 2, sz: 0.88 },
      28,
    );
    {
      const n = V.length;
      ribs(0.98, 0.95);
      for (let i = n; i < V.length; i += 15) V[i + 2] += 0.11;
    }
    for (const s of [-1, 1]) {
      sph(0.13, 0.09, 0.13, { at: [0.25 * s, 1.15, 0], c: BONE, r: [0, 0, -0.3 * s] }, 8);
      for (let k = 0; k < 3; k++)
        lathe(
          [
            [0.022, 0],
            [0.002, 0.2],
          ],
          { at: [(0.2 + k * 0.06) * s, 1.2 - k * 0.02, -0.03], r: [-0.2, 0, -s * (0.2 + k * 0.35)], c: BONE },
          5,
        );
    }
    skull(1.4, 0.05, 1.15, { b: 5, pv: ch(1.25) });
    eyes(1.4, 0.2, 0.06, 0.023, [0.5, 1, 0.35], { b: 5, pv: ch(1.25) }, 3);
    for (const s of [-1, 1]) {
      tube(
        [
          [0.07 * s, 1.5, 0.0],
          [0.17 * s, 1.68, -0.04],
          [0.15 * s, 1.88, 0.0],
        ],
        [0.028, 0.022, 0.003],
        { c: [0.42, 0.36, 0.3], b: 5, pv: ch(1.25) },
        5,
      );
      tube(
        [
          [0.14 * s, 1.62, -0.03],
          [0.27 * s, 1.72, 0.0],
          [0.3 * s, 1.84, 0.03],
        ],
        [0.02, 0.015, 0.002],
        { c: [0.42, 0.36, 0.3], b: 5, pv: ch(1.25) },
        5,
      );
    }
    surf(
      14,
      8,
      (u, v) => {
        const q = u < 0.5 ? u * 4 - 1 : 3 - u * 4;
        return [q * lerp(0.42, 0.22, v), lerp(0.08 + rip(q * 4) * 0.22, 1.15, v), -0.2 - (u < 0.5 ? 0 : 0.03) - 0.12 * (1 - v)];
      },
      { t: 1, c: [0.3, 0.28, 0.34], b: 6, pv: [0, 1.15, -0.2] },
    );
    limb([-0.24, 1.12, 0], [-0.36, 0.94, 0.1], [-0.3, 0.96, 0.32], 0.06, { t: 1, c: [0.5, 0.48, 0.55], b: 3, pv: A });
    sph(0.1, 0.1, 0.1, { at: [-0.3, 1.1, 0.38], c: [0.45, 1, 0.35], em: 1.7, b: 3, pv: A }, 8);
    limb([0.24, 1.12, 0], [0.36, 0.92, 0.06], [0.36, 0.86, 0.26], 0.06, { t: 1, c: [0.5, 0.48, 0.55], b: 4, pv: W });
    const X = { b: 4, pv: W };
    tube(
      [
        [0.36, 0.06, 0.32],
        [0.37, 0.86, 0.28],
        [0.35, 1.52, 0.27],
      ],
      0.022,
      { c: [0.24, 0.18, 0.16], ...X },
    );
    {
      const n = V.length;
      skull(1.62, 0.27, 0.8, { b: 4, pv: W });
      for (let i = n; i < V.length; i += 15) V[i] += 0.35;
    }
  };
  // jefes
  M[11] = () => {
    const W = [0.62, 2.0, 0],
      A = [-0.62, 2.0, 0],
      o = { c: BONE, t: 0.5 };
    lathe(
      [
        [0.62, 0.05, -0.1],
        [0.52, 0.5, -0.05],
        [0.36, 1.0, 0],
        [0.32, 1.3, 0],
      ],
      { c: [0.22, 0.18, 0.28], f: (a, v) => 1 + Math.sin(a * 9) * 0.16 * (1 - v), sub: 2, sz: 0.85 },
      28,
    );
    ribs(1.72, 2.25, o);
    sph(0.26, 0.13, 0.18, { at: [0, 1.26, 0], ...o }, 9);
    for (const s of [-1, 1]) {
      sph(0.28, 0.19, 0.27, { at: [0.62 * s, 2.06, 0], c: IRON, r: [0, 0, -0.3 * s] }, 10);
      lathe(
        [
          [0.29, 0],
          [0.3, 0.05],
        ],
        { at: [0.64 * s, 1.97, 0], c: G, r: [0, 0, -0.3 * s] },
        12,
      );
      for (let k = 0; k < 4; k++)
        lathe(
          [
            [0.05, 0],
            [0.003, 0.32],
          ],
          { at: [(0.45 + k * 0.12) * s, 2.2 - k * 0.05, 0], r: [0, 0, -s * (0.1 + k * 0.32)], c: BONE },
          6,
        );
    }
    const h = { b: 5, pv: ch(2.15) };
    skull(2.48, 0.1, 2.35, { ...h, t: 0.3 });
    eyes(2.47, 0.41, 0.125, 0.045, [0.4, 0.85, 1], h, 3);
    lathe(
      [
        [0.3, 2.6, 0.06],
        [0.31, 2.7, 0.06],
      ],
      { c: G, ...h },
      14,
    );
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9;
      lathe(
        [
          [0.05, 0],
          [0.004, 0.3 + (i % 3 ? 0 : 0.14)],
        ],
        { at: [Math.sin(a) * 0.29, 2.68, 0.06 + Math.cos(a) * 0.29], r: [Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22], c: G, ...h },
        5,
      );
    }
    sph(0.05, 0.06, 0.03, { at: [0, 2.67, 0.37], c: [0.4, 0.85, 1], em: 2, ...h }, 6);
    surf(
      18,
      10,
      (u, v) => {
        const q = u < 0.5 ? u * 4 - 1 : 3 - u * 4;
        return [
          q * lerp(0.95, 0.55, v),
          lerp(0.05 + rip(q * 4) * 0.45, 2.1, v),
          -0.35 - (u < 0.5 ? 0 : 0.05) - 0.35 * (1 - v) - 0.08 * Math.sin(q * 9) * (1 - v),
        ];
      },
      { c: [0.3, 0.1, 0.16], b: 6, pv: [0, 2.1, -0.3] },
    );
    tube(
      [
        [-0.62, 2.0, 0],
        [-0.85, 1.58, 0.15],
        [-0.72, 1.34, 0.5],
      ],
      [0.08, 0.06, 0.055],
      { ...o, b: 3, pv: A },
      7,
    );
    for (let i = -2; i < 3; i++)
      tube(
        [
          [-0.72 + i * 0.04, 1.33, 0.52],
          [-0.72 + i * 0.07, 1.3, 0.7],
          [-0.72 + i * 0.07, 1.18, 0.78],
        ],
        [0.03, 0.025, 0.004],
        { ...o, b: 3, pv: A },
        5,
      );
    tube(
      [
        [0.62, 2.0, 0],
        [0.88, 1.58, 0.1],
        [0.78, 1.3, 0.42],
      ],
      [0.08, 0.06, 0.055],
      { ...o, b: 4, pv: W },
      7,
    );
    const X = { b: 4, pv: W };
    sph(0.1, 0.09, 0.1, { at: [0.78, 1.3, 0.45], ...o, ...X }, 7);
    tube(
      [
        [0.78, 1.22, 0.2],
        [0.78, 1.34, 0.62],
      ],
      0.04,
      { c: WOOD, ...X },
    );
    box(0.62, 0.09, 0.12, { at: [0.78, 1.36, 0.68], r: [0.28, 0, 0], c: G, ...X });
    surf(
      4,
      5,
      (u, v) => {
        const a = u * TAU,
          k = v > 0.85 ? (1 - v) / 0.15 : 1;
        return [Math.sin(a) * 0.17 * k, v * 2.0, Math.cos(a) * 0.035 * k];
      },
      { at: [0.78, 1.38, 0.72], r: [1.29, 0, 0], c: [0.55, 0.62, 0.7], flat: 1, ...X },
    );
    for (let i = 0; i < 4; i++)
      box(0.05, 0.05, 0.09, { at: [0.78, 1.5 + i * 0.11, 1.05 + i * 0.38], c: [0.4, 0.85, 1], em: 1.8, r: [0.3, 0.785, 0], ...X });
  };
  M[12] = () => {
    const n = V.length;
    spider(1);
    for (let i = n; i < V.length; i += 15) {
      for (const k of [0, 1, 2, 12, 13, 14]) V[i + k] *= 2.7;
    }
    for (const s of [-1, 1]) horn(s, 0.22, 1.1, 0.62, 1.8, { c: [0.28, 0.2, 0.22] });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      sph(
        0.11 + (i % 3) * 0.04,
        0.13,
        0.11,
        { at: [Math.sin(a) * 0.4, 1.38 + Math.cos(i) * 0.1, -0.7 + Math.cos(a) * 0.48], c: [1, 0.35, 0.4], em: 0.9 },
        7,
      );
    }
  };
  M[13] = () => {
    const n = V.length;
    brute(1);
    for (let i = n; i < V.length; i += 15) for (const k of [0, 1, 2, 12, 13, 14]) V[i + k] *= 1.65;
    for (const r of R) {
      r.pv = mul(r.pv, 1.65);
      r.mid = mul(r.mid, 1.65);
      if (r.limb) r.limb = r.limb.map((q) => mul(q, 1.65));
    }
  };
  M[14] = () => {
    const o = { t: 1, c: [0.55, 0.52, 0.62] };
    lathe(
      [
        [0.05, 0.15, -0.3],
        [0.3, 0.5, -0.15],
        [0.45, 1.0, -0.05],
        [0.36, 1.5, 0],
        [0.4, 1.9, 0],
        [0.18, 2.15, 0],
      ],
      { ...o, f: (a, v) => 1 + Math.sin(a * 8) * 0.2 * (1 - v), sub: 2, sz: 0.85 },
      28,
    );
    lathe(
      [
        [0.52, 1.78],
        [0.44, 1.96],
        [0.2, 2.14],
      ],
      { c: G, f: (a) => 1 + Math.abs(Math.sin(a * 4)) * 0.16, sz: 0.85 },
      26,
    );
    for (let i = 0; i < 4; i++) sph(0.05, 0.05, 0.04, { at: [0, 1.0 + i * 0.22, 0.4 - i * 0.015], c: [0.75, 0.5, 1], em: 2 }, 6);
    const h = { b: 5, pv: ch(2.1) };
    sph(0.23, 0.27, 0.23, { at: [0, 2.42, 0], c: [0.05, 0.04, 0.1], ...h }, 12);
    sph(0.15, 0.15, 0.05, { at: [0, 2.42, 0.2], c: [0.8, 0.6, 1], em: 2.4, ...h }, 10);
    sph(0.06, 0.11, 0.04, { at: [0, 2.42, 0.245], c: [0.05, 0.02, 0.1], ...h }, 7);
    lathe(
      [
        [0.27, 2.18],
        [0.33, 2.42],
        [0.24, 2.66],
        [0.05, 2.8],
      ],
      { ...o, ...h, sz: 0.7, at: [0, 0, -0.1] },
      14,
    );
    surf(
      36,
      1,
      (u, v) => {
        const a = u * TAU,
          r = 0.62 + v * 0.06 + (Math.round(u * 36) % 3 ? 0 : v * 0.2);
        return [Math.sin(a) * r, 2.45 + Math.cos(a) * r, -0.28];
      },
      { c: G, em: 0.5 },
    );
    for (const [s, b] of [
      [1, 4],
      [-1, 3],
    ]) {
      const pv = [0.42 * s, 1.85, 0];
      limb([0.42 * s, 1.85, 0], [0.8 * s, 1.6, 0.15], [0.72 * s, 1.75, 0.55], 0.1, { ...o, b, pv });
      sph(0.13, 0.13, 0.13, { at: [0.72 * s, 1.92, 0.6], c: [0.7, 0.5, 1], em: 2, b, pv }, 9);
      limb([0.38 * s, 1.55, 0], [0.85 * s, 1.15, 0.05], [0.98 * s, 1.35, 0.35], 0.08, { ...o, b: 7 - b, pv: [0.38 * s, 1.55, 0] });
      sph(0.09, 0.09, 0.09, { at: [0.98 * s, 1.48, 0.38], c: [0.45, 0.7, 1], em: 2, b: 7 - b, pv: [0.38 * s, 1.55, 0] }, 8);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      surf(
        4,
        2,
        (u, v) => {
          const r = [0, 0.07, 0][Math.round(v * 2)],
            q = u * TAU;
          return [Math.sin(q) * r, [-0.18, 0, 0.18][Math.round(v * 2)], Math.cos(q) * r];
        },
        { at: [Math.sin(a) * 1.0, 0.9, Math.cos(a) * 1.0], c: [0.6, 0.4, 1], em: 1.4, flat: 1, b: 9, pv: [0, 0.9, 0] },
      );
    }
  };
  M[15] = () => {
    tube(
      [
        [0, 0, -0.28],
        [0, 0, 0.16],
      ],
      0.013,
      { c: WOOD, t: 1 },
      5,
    );
    surf(
      4,
      1,
      (u, v) => {
        const a = u * TAU,
          r = (1 - v) * 0.045;
        return [Math.sin(a) * r, Math.cos(a) * r, 0.14 + v * 0.16];
      },
      { c: [0.8, 0.82, 0.88], t: 1, em: 0.2, flat: 1 },
    );
    for (const r of [0, 1.57]) box(0.085, 0.008, 0.11, { at: [0, 0, -0.25], r: [0, 0, r], c: [0.9, 0.88, 0.8], t: 1 });
  };
  M[16] = () => {
    skull(0, 0, 1.35, { t: 1 });
    eyes(0, 0.165, 0.07, 0.036, [1, 1, 1], { t: 1 }, 2.4);
  };
  M[17] = () => {
    lathe(
      [
        [0.1, 0],
        [0.19, 0.1],
        [0.22, 0.24],
        [0.17, 0.38],
        [0.09, 0.44],
        [0.13, 0.5],
        [0.12, 0.5],
        [0.06, 0.42],
      ],
      { t: 1, c: [0.65, 0.62, 0.6], sub: 2 },
      14,
    );
    lathe(
      [
        [0.212, 0.19],
        [0.224, 0.22],
        [0.222, 0.27],
        [0.208, 0.3],
      ],
      { c: [0.7, 0.55, 0.32] },
      14,
    );
    for (const s of [-1, 1])
      tube(
        [
          [0.16 * s, 0.37, 0],
          [0.24 * s, 0.42, 0],
          [0.12 * s, 0.48, 0],
        ],
        0.018,
        { t: 1, c: [0.5, 0.48, 0.46] },
        5,
      );
  };
  M[18] = () => {
    const pv = [0, 0.3, -0.22];
    box(0.78, 0.3, 0.46, { at: [0, 0.15, 0], c: [0.36, 0.23, 0.15] });
    for (const x of [-0.36, 0, 0.36]) box(0.07, 0.33, 0.49, { at: [x, 0.165, 0], t: 1, c: [0.62, 0.6, 0.58] });
    box(0.8, 0.05, 0.48, { at: [0, 0.29, 0], t: 1, c: [0.62, 0.6, 0.58] });
    for (let i = 0; i < 5; i++) {
      const a = -1.25 + i * 0.5,
        b = a + 0.5,
        r = 0.235;
      const y0 = Math.cos(a) * r,
        z0 = Math.sin(a) * r;
      box(0.77, 0.035, 0.125, {
        at: [0, 0.31 + Math.cos(a + 0.25) * r * 0.72, Math.sin(a + 0.25) * r * 0.96],
        r: [a + 0.25, 0, 0],
        c: [0.38, 0.25, 0.16],
        b: 7,
        pv,
      });
      for (const x of [-0.36, 0, 0.36])
        box(0.075, 0.05, 0.13, {
          at: [x, 0.315 + Math.cos(a + 0.25) * r * 0.74, Math.sin(a + 0.25) * r * 0.98],
          r: [a + 0.25, 0, 0],
          t: 1,
          c: [0.62, 0.6, 0.58],
          b: 7,
          pv,
        });
    }
    box(0.13, 0.15, 0.05, { at: [0, 0.31, 0.245], t: 1, c: [0.9, 0.85, 0.7], b: 7, pv });
    box(0.7, 0.02, 0.4, { at: [0, 0.285, 0], c: [1, 0.75, 0.3], em: 0.9 });
  };
  M[19] = () => {
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      tube(
        [
          [Math.sin(a) * 0.26, 0.01, Math.cos(a) * 0.26],
          [Math.sin(a) * 0.1, 0.45, Math.cos(a) * 0.1],
          [Math.sin(a) * 0.18, 0.9, Math.cos(a) * 0.18],
        ],
        [0.028, 0.022, 0.026],
        { c: [0.24, 0.23, 0.25] },
        5,
      );
    }
    lathe(
      [
        [0.05, 0.78],
        [0.18, 0.84],
        [0.26, 0.98],
        [0.27, 1.02],
        [0.22, 0.98],
        [0.02, 0.92],
      ],
      { c: [0.32, 0.3, 0.31] },
      14,
    );
    lathe(
      [
        [0.272, 0.99],
        [0.285, 1.02],
        [0.272, 1.05],
      ],
      { c: G },
      14,
    );
    for (let i = 0; i < 6; i++)
      sph(0.07, 0.05, 0.07, { at: [Math.sin(i * 2.4) * 0.11, 1.01, Math.cos(i * 2.4) * 0.11], c: [1, 0.35, 0.08], em: 1.4, flat: 1 }, 5);
  };
  M[20] = () => {
    const S = [0.4, 0.38, 0.35];
    box(0.98, 0.16, 0.98, { at: [0, 0.08, 0], c: S });
    lathe(
      [
        [0.44, 0.16],
        [0.46, 0.22],
        [0.38, 0.27],
        [0.42, 0.32],
        [0.33, 0.37],
      ],
      { c: S },
      18,
    );
    // fuste torso: el eje serpentea mientras sube
    surf(
      18,
      30,
      (u, v) => {
        const a = u * TAU,
          t = v * TAU * 2.6,
          r = 0.235 + 0.03 * Math.sin(v * Math.PI);
        return [Math.sin(a) * r + Math.sin(t) * 0.075, 0.36 + v * 1.36, Math.cos(a) * r + Math.cos(t) * 0.075];
      },
      { c: S, g: (v) => mix(mul(S, 0.75), S, v) },
    );
    const vine = [];
    for (let i = 0; i <= 26; i++) {
      const v = i / 26,
        t = v * TAU * 2.6;
      vine.push([Math.sin(t + 2.6) * 0.27 + Math.sin(t) * 0.075, 0.38 + v * 1.32, Math.cos(t + 2.6) * 0.27 + Math.cos(t) * 0.075]);
    }
    tube(vine, 0.026, { c: G }, 5);
    for (let i = 2; i < 26; i += 3) sph(0.045, 0.035, 0.045, { at: vine[i], c: mul(G, 0.8) }, 5);
    lathe(
      [
        [0.31, 1.72],
        [0.36, 1.76],
        [0.33, 1.8],
        [0.46, 1.95],
      ],
      { c: G, f: (a) => 1 + Math.abs(Math.sin(a * 4)) * 0.09 },
      24,
    );
    box(0.86, 0.12, 0.86, { at: [0, 2.0, 0], c: G });
    box(0.7, 0.05, 0.7, { at: [0, 2.07, 0], c: [0.2, 0.045, 0.045] });
    box(0.42, 0.06, 0.42, { at: [0, 2.09, 0], r: [0, 0.785, 0], c: mul(G, 1.1) });
    // remate: piña dorada, para que desde arriba no se vea una losa pelada
    lathe(
      [
        [0.09, 2.1],
        [0.15, 2.2],
        [0.12, 2.32],
        [0.01, 2.44],
      ],
      { c: G, f: (a, v) => 1 + Math.sin(a * 6 + v * 9) * 0.12, sub: 2 },
      14,
    );
    for (const [x, z] of [
      [-0.36, -0.36],
      [0.36, -0.36],
      [0.36, 0.36],
      [-0.36, 0.36],
    ])
      sph(0.06, 0.06, 0.06, { at: [x, 2.1, z], c: mul(G, 1.2) }, 6);
  };
  M[21] = () => {
    const o = { t: 1, c: [0.8, 0.78, 0.74] };
    for (let i = 0; i < 4; i++) {
      const a = i * 0.9,
        x = Math.sin(i * 2.4) * 0.22,
        z = Math.cos(i * 2.4) * 0.2;
      tube(
        [
          [x - Math.cos(a) * 0.17, 0.035, z - Math.sin(a) * 0.17],
          [x + Math.cos(a) * 0.17, 0.035, z + Math.sin(a) * 0.17],
        ],
        0.022,
        o,
        5,
      );
      for (const s of [-1, 1]) sph(0.036, 0.03, 0.036, { ...o, at: [x + Math.cos(a) * 0.17 * s, 0.035, z + Math.sin(a) * 0.17 * s] }, 5);
    }
    const n = V.length;
    skull(0, 0, 1, { t: 1 });
    for (let i = n; i < V.length; i += 15) {
      const p = rot([V[i], V[i + 1], V[i + 2]], [0.3, 0.7, 0.5]);
      V[i] = p[0] + 0.05;
      V[i + 1] = p[1] + 0.13;
      V[i + 2] = p[2] + 0.05;
      const m = rot([V[i + 3], V[i + 4], V[i + 5]], [0.3, 0.7, 0.5]);
      V[i + 3] = m[0];
      V[i + 4] = m[1];
      V[i + 5] = m[2];
    }
  };
  M[22] = () => {
    const WAX = [0.66, 0.56, 0.4];
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4,
        r = i ? 0.09 + (i % 4) * 0.045 : 0,
        h = [0.4, 0.2, 0.3, 0.13, 0.25, 0.09, 0.17, 0.06][i],
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      lathe(
        [
          [0.085, 0],
          [0.05, 0.035],
          [0.037, h * 0.6],
          [0.041, h],
          [0.018, h - 0.018],
        ],
        {
          at: [x, 0, z],
          f: (q, v) => 1 + Math.max(0, Math.sin(q * 3 + i)) * 0.28 * (1 - Math.abs(v - 0.5)),
          g: (v) => mix(mul(WAX, 0.62), [0.95, 0.74, 0.44], v * v),
        },
        9,
      );
      for (let k = 0; k < 2; k++) {
        const q = i + k * 2.6;
        tube(
          [
            [x + Math.sin(q) * 0.036, h - 0.01, z + Math.cos(q) * 0.036],
            [x + Math.sin(q) * 0.05, h * 0.55, z + Math.cos(q) * 0.05],
            [x + Math.sin(q) * 0.055, h * 0.3, z + Math.cos(q) * 0.055],
          ],
          [0.012, 0.015, 0.004],
          { c: WAX },
          4,
        );
      }
      if (i < 5)
        lathe(
          [
            [0.01, 0],
            [0.014, 0.025],
            [0.002, 0.09],
          ],
          { at: [x, h + 0.005, z], c: [1, 0.62, 0.22], em: 2.6 },
          5,
        );
    }
    lathe(
      [
        [0.31, 0],
        [0.24, 0.022],
        [0, 0.03],
      ],
      { c: mul(WAX, 0.7), f: (a) => 1 + Math.sin(a * 5) * 0.14 + Math.sin(a * 3) * 0.1 },
      16,
    );
  };
  const skAt = (x, y, z, s, ry, o = {}) => {
    const n = V.length;
    skull(0, 0, s, { t: 1, ...o });
    for (let i = n; i < V.length; i += 15) {
      const p = rot([V[i], V[i + 1], V[i + 2]], [0, ry, 0]),
        m = rot([V[i + 3], V[i + 4], V[i + 5]], [0, ry, 0]);
      V[i] = p[0] + x;
      V[i + 1] = p[1] + y;
      V[i + 2] = p[2] + z;
      V[i + 3] = m[0];
      V[i + 4] = m[1];
      V[i + 5] = m[2];
    }
  };
  // montón de cráneos (criptas)
  M[23] = () => {
    for (const [x, y, z, r] of [
      [-0.2, 0.13, 0.1, -0.5],
      [0.05, 0.13, 0.2, 0.1],
      [0.24, 0.13, 0.02, 0.7],
      [-0.04, 0.13, -0.12, 2.8],
      [-0.08, 0.33, 0.07, -0.2],
      [0.13, 0.33, 0.04, 0.5],
      [0.03, 0.52, 0.04, 0.1],
    ])
      skAt(x, y, z, 1, r);
  };
  M[24] = () => {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4,
        r = i ? 0.17 : 0,
        h = [0.44, 0.24, 0.32, 0.18, 0.27][i],
        s = [0.2, 0.11, 0.14, 0.09, 0.12][i],
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      tube(
        [
          [x, 0, z],
          [x * 1.1 + 0.02, h * 0.6, z],
          [x * 1.15, h, z],
        ],
        [0.036, 0.028, 0.024],
        { c: [0.74, 0.7, 0.58] },
        6,
      );
      lathe(
        [
          [s * 0.85, -0.02],
          [s, 0.015],
          [s * 0.8, s * 0.48],
          [s * 0.35, s * 0.74],
          [0, s * 0.8],
        ],
        { at: [x * 1.15, h, z], t: 1, c: [0.62, 0.6, 0.56] },
        12,
      );
      lathe(
        [
          [s * 0.9, -0.012],
          [0.02, -0.005],
        ],
        { at: [x * 1.15, h, z], c: [0.5, 0.52, 0.3], em: 0.35 },
        12,
      );
      for (let k = 0; k < 4; k++)
        sph(
          s * 0.13,
          s * 0.07,
          s * 0.13,
          { at: [x * 1.15 + Math.sin(k * 1.6 + i) * s * 0.58, h + s * 0.56, z + Math.cos(k * 1.6 + i) * s * 0.58], c: [0.55, 0.5, 0.36], em: 0.12 },
          5,
        );
    }
  };
  // columna salomónica dorada con parra
  const solom = (x, y0, y1, z, r, c1 = G, c2 = [0.4, 0.27, 0.13]) => {
    const h = y1 - y0;
    surf(
      12,
      22,
      (u, v) => {
        const a = u * TAU,
          t = v * TAU * 2.5;
        return [x + Math.sin(a) * r + Math.sin(t) * r * 0.38, y0 + v * h, z + Math.cos(a) * r + Math.cos(t) * r * 0.38];
      },
      { c: c1, g: (v) => mix(c2, c1, 0.5 + 0.5 * Math.sin(v * TAU * 5)) },
    );
    for (const [y, k] of [
      [y0, 1.5],
      [y1, 1.7],
    ])
      lathe(
        [
          [r * k, -0.05],
          [r * k * 1.1, 0],
          [r * k, 0.05],
        ],
        { at: [x, y, z], c: c1 },
        10,
      );
  };
  // ráfaga: rayos alternos rectos y ondulados
  const sunburst = (x, y, z, r, n = 18) => {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n,
        l = r * (i % 2 ? 1 : 0.72);
      box(0.05 * r * 2, l, 0.03, {
        at: [x + (Math.sin(a) * l) / 1.6, y + (Math.cos(a) * l) / 1.6, z],
        r: [0, 0, -a],
        tp: 0.12,
        c: i % 2 ? G : mul(G, 1.35),
      });
    }
    lathe(
      [
        [r * 0.34, 0],
        [r * 0.4, 0.03],
        [r * 0.3, 0.06],
        [0, 0.07],
      ],
      { at: [x, y, z], r: [1.57, 0, 0], c: mul(G, 1.3) },
      16,
    );
  };
  // portal: dos salomónicas, frontón partido, ráfaga y calavera coronada
  M[25] = () => {
    const S = [0.4, 0.38, 0.36];
    for (const s of [-1, 1]) {
      box(0.62, 0.3, 0.5, { at: [1.22 * s, 0.15, 0], c: S });
      box(0.5, 0.24, 0.4, { at: [1.22 * s, 0.4, 0], c: mul(S, 1.15) });
      box(0.2, 0.14, 0.05, { at: [1.22 * s, 0.4, 0.21], c: G });
      solom(1.22 * s, 0.56, 2.1, 0, 0.15);
      box(0.56, 0.16, 0.46, { at: [1.22 * s, 2.24, 0], c: G });
      box(0.68, 0.1, 0.56, { at: [1.22 * s, 2.38, 0], c: S });
      surf(
        10,
        10,
        (u, v) => {
          const q = v * 1.5,
            a = u * TAU,
            r = 0.085 * (1 - v * 0.35);
          const cx = 1.3 - Math.sin(q) * 0.78,
            cy = 2.46 + (1 - Math.cos(q)) * 0.62;
          return [(cx + Math.cos(a) * r) * s, cy + Math.sin(a) * r * 1.2, Math.cos(a) * 0.05 + 0.02 + Math.sin(a) * 0.12];
        },
        { c: G },
      );
      sph(0.12, 0.12, 0.1, { at: [0.52 * s, 3.05, 0.02], c: mul(G, 1.2) }, 9);
      lathe(
        [
          [0.03, 0],
          [0.09, 0.1],
          [0.05, 0.22],
          [0.08, 0.3],
          [0.004, 0.44],
        ],
        { at: [1.4 * s, 2.43, 0], c: G },
        9,
      );
      sph(0.045, 0.06, 0.03, { at: [1.22 * s, 1.4, 0.2], c: [0.6, 0.78, 0.9], em: 1.8 }, 6);
    }
    sunburst(0, 3.02, -0.06, 0.62, 20);
    skull(3.02, 0.12, 1.9);
    eyes(3.02, 0.35, 0.1, 0.04, [0.6, 0.78, 0.9], {}, 2.6);
    lathe(
      [
        [0.2, 0],
        [0.22, 0.09],
      ],
      { at: [0, 3.2, 0.1], c: mul(G, 1.3) },
      12,
    );
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      lathe(
        [
          [0.035, 0],
          [0.003, 0.16],
        ],
        { at: [Math.sin(a) * 0.2, 3.28, 0.1 + Math.cos(a) * 0.2], c: mul(G, 1.3) },
        5,
      );
    }
    surf(
      9,
      14,
      (u, v) => {
        const a = (v - 0.5) * 2.9,
          q = u * TAU,
          r = 1.02 + Math.cos(q) * 0.07;
        return [Math.sin(a) * r, 1.42 + Math.cos(a) * r * 1.02, Math.sin(q) * 0.1];
      },
      { c: mul(G, 0.85) },
    );
  };
  M[26] = () => {
    box(0.72, 0.14, 0.72, { at: [0, 0.07, 0], c: [0.38, 0.37, 0.38] });
    box(0.54, 0.34, 0.54, { at: [0, 0.31, 0], c: [0.46, 0.44, 0.45], tp: 0.8 });
    lathe(
      [
        [0.26, 0.48],
        [0.21, 0.75],
        [0.16, 0.98],
        [0.17, 1.1],
        [0.07, 1.2],
      ],
      { c: [0.5, 0.48, 0.49], f: folds(7, 0.1), sub: 2 },
      18,
    );
    lathe(
      [
        [0.08, 1.16],
        [0.13, 1.26],
        [0.11, 1.38],
        [0.01, 1.48],
      ],
      { c: [0.5, 0.48, 0.49] },
      10,
    );
    sph(0.07, 0.085, 0.05, { at: [0, 1.29, 0.085], c: [0.05, 0.05, 0.06] }, 7);
    for (const s of [-1, 1]) limb([0.16 * s, 1.08, 0], [0.22 * s, 0.92, 0.14], [0.07 * s, 0.9, 0.27], 0.055, { c: [0.5, 0.48, 0.49] });
    surf(
      6,
      2,
      (u, v) => {
        const r = [0, 0.11, 0][Math.round(v * 2)],
          a = u * TAU;
        return [Math.sin(a) * r, [-0.14, 0, 0.18][Math.round(v * 2)], Math.cos(a) * r];
      },
      { at: [0, 1.1, 0.32], t: 1, c: [1, 1, 1], em: 1.2, flat: 1, b: 10, pv: [0, 1.1, 0.32] },
    );
  };
  M[27] = () => {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i) * 0.12,
        s = 0.17 - i * 0.014;
      box(s * 1.2, s, s, {
        at: [Math.sin(a) * r, s * 0.42, Math.cos(a) * r],
        r: [i * 0.5, i * 1.3, i * 0.7],
        t: 1,
        c: mul([0.62, 0.6, 0.58], 0.8 + (i % 3) * 0.12),
        tp: 0.8,
      });
    }
  };
  M[28] = () => {
    surf(
      4,
      6,
      (u, v) => {
        const a = u * TAU,
          k = Math.sin(Math.min(v * 1.15, 1) * Math.PI * 0.5 + (v > 0.87 ? (v - 0.87) * 12 : 0));
        return [Math.sin(a) * 0.06 * Math.max(0.02, 1 - Math.abs(v * 2 - 1) ** 3), Math.cos(a) * 0.015, (v - 0.5) * 0.62];
      },
      { t: 1, c: [0.8, 0.8, 0.85], em: 0.3, flat: 1 },
    );
  };
  M[29] = () => {
    surf(
      4,
      3,
      (u, v) => {
        const a = u * TAU,
          k = [1, 1, 0.8, 0][Math.round(v * 3)];
        return [Math.sin(a) * 0.05 * k, v * 0.55, Math.cos(a) * 0.018 * k];
      },
      { at: [0, 0.16, 0], c: [0.82, 0.84, 0.9], em: 0.12, flat: 1 },
    );
    box(0.24, 0.035, 0.05, { at: [0, 0.16, 0], t: 1, c: [0.7, 0.7, 0.7] });
    tube(
      [
        [0, 0.0, 0],
        [0, 0.15, 0],
      ],
      0.02,
      { c: WOOD },
    );
    sph(0.034, 0.034, 0.034, { at: [0, -0.01, 0], t: 1, c: [0.7, 0.7, 0.7] }, 6);
  };
  M[30] = () => {
    lathe(
      [
        [0.02, 0],
        [0.15, 0.03],
        [0.17, 0.13],
        [0.09, 0.23],
        [0.05, 0.25],
        [0.09, 0.31],
      ],
      { c: [0.42, 0.29, 0.19], f: (a) => 1 + Math.sin(a * 6) * 0.06 },
      14,
    );
    lathe(
      [
        [0.062, 0.235],
        [0.072, 0.255],
        [0.062, 0.275],
      ],
      { t: 1, c: [0.75, 0.75, 0.75] },
      10,
    );
    sph(0.04, 0.04, 0.025, { at: [0, 0.13, 0.155], t: 1, c: [0.75, 0.75, 0.75] }, 6);
  };
  M[31] = () => {
    surf(
      6,
      3,
      (u, v) => {
        const r = [0, 0.13, 0.095, 0][Math.round(v * 3)],
          a = u * TAU;
        return [Math.sin(a) * r, [-0.17, 0.04, 0.1, 0.1][Math.round(v * 3)], Math.cos(a) * r];
      },
      { t: 1, c: [0.65, 0.65, 0.65], flat: 1, em: 0.3 },
    );
  };
  M[32] = () => {
    tube(
      [
        [-0.42, 1.72, 0.05],
        [0.42, 1.72, 0.05],
      ],
      0.028,
      { c: [0.4, 0.34, 0.28] },
      6,
    );
    for (const s of [-1, 1]) sph(0.05, 0.05, 0.05, { at: [0.43 * s, 1.72, 0.05], c: G }, 6);
    surf(
      16,
      7,
      (u, v) => {
        const q = u < 0.5 ? u * 4 - 1 : 3 - u * 4;
        return [q * 0.34, lerp(0.5 + rip(q * 3.4) * 0.3, 1.7, v), 0.05 + (u < 0.5 ? 0.012 : 0) + Math.sin(q * 6) * 0.012];
      },
      { t: 1, c: [0.62, 0.62, 0.62], b: 6, pv: [0, 1.7, 0.05] },
    );
    const e = { c: G, b: 6, pv: [0, 1.7, 0.05] };
    box(0.7, 0.035, 0.012, { at: [0, 1.62, 0.075], ...e });
    for (let i = 0; i < 4; i++) box(0.045, 0.34, 0.012, { at: [0, 1.2, 0.078], r: [0, 0, (i * Math.PI) / 4], ...e });
    lathe(
      [
        [0.12, 0],
        [0.145, 0.012],
        [0.12, 0.024],
      ],
      { at: [0, 1.2, 0.068], r: [1.57, 0, 0], ...e },
      16,
    );
  };
  // variantes del bioma: hielo sucio, hierros, raíces, obelisco
  M[33] = () => {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        r = i ? 0.15 : 0,
        h = [0.7, 0.34, 0.44, 0.26, 0.5, 0.3, 0.2][i],
        w = 0.13 - i * 0.01;
      surf(
        5,
        3,
        (u, v) => {
          const q = u * TAU + v * 0.4,
            k = [1.1, 0.95, 0.6, 0.04][Math.round(v * 3)];
          return [Math.sin(q) * w * k + v * v * 0.06 * Math.sin(a), v * h, Math.cos(q) * w * k];
        },
        {
          at: [Math.sin(a) * r, 0, Math.cos(a) * r],
          r: [Math.cos(a) * (i ? 0.4 : 0.05), 0, -Math.sin(a) * (i ? 0.4 : 0)],
          t: 1,
          c: [0.62, 0.64, 0.66],
          flat: 1,
        },
      );
    }
    skAt(0.2, 0.1, 0.22, 0.9, 0.5, { t: 0 });
  };
  M[34] = () => {
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i) * 0.1,
        h = 0.5 + ((i * 7) % 5) * 0.12;
      tube(
        [
          [Math.sin(a) * r, 0, Math.cos(a) * r],
          [Math.sin(a) * r * 1.9, h, Math.cos(a) * r * 1.9],
        ],
        [0.032, 0.022],
        { t: 1, c: [0.6, 0.55, 0.52] },
        5,
      );
      lathe(
        [
          [0.045, 0],
          [0.002, 0.16],
        ],
        { at: [Math.sin(a) * r * 1.9, h - 0.02, Math.cos(a) * r * 1.9], t: 1, c: [0.7, 0.68, 0.66] },
        4,
      );
    }
    lathe(
      [
        [0.3, 0],
        [0.24, 0.07],
        [0, 0.09],
      ],
      { t: 1, c: [0.4, 0.34, 0.3] },
      10,
    );
    skAt(0.13, 0.78, 0.12, 0.85, 0.4, { t: 0 });
  };
  M[35] = () => {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + (i % 2) * 0.3,
        l = 0.3 + ((i * 5) % 4) * 0.09,
        h = 0.16 + ((i * 3) % 5) * 0.09;
      tube(
        [
          [Math.sin(a) * 0.05, 0.02, Math.cos(a) * 0.05],
          [Math.sin(a) * l * 0.4, h, Math.cos(a) * l * 0.4],
          [Math.sin(a + 0.35) * l * 0.85, h * 0.55, Math.cos(a + 0.35) * l * 0.85],
          [Math.sin(a + 0.6) * l * 1.25, -0.01, Math.cos(a + 0.6) * l * 1.25],
        ],
        [0.075, 0.055, 0.036, 0.01],
        { t: 1, c: [0.62, 0.56, 0.5] },
        6,
      );
    }
    tube(
      [
        [0, 0.05, 0],
        [0.05, 0.34, 0.02],
        [-0.03, 0.58, 0.05],
        [0.06, 0.8, 0],
      ],
      [0.09, 0.06, 0.035, 0.004],
      { t: 1, c: [0.62, 0.56, 0.5] },
      6,
    );
  };
  M[36] = () => {
    surf(
      4,
      3,
      (u, v) => {
        const q = u * TAU + 0.785,
          k = [0.2, 0.17, 0.14, 0.02][Math.round(v * 3)];
        return [Math.sin(q) * k, [0, 0.4, 0.82, 1][Math.round(v * 3)], Math.cos(q) * k];
      },
      { r: [0.06, 0.4, -0.12], t: 1, c: [0.62, 0.6, 0.66], flat: 1 },
    );
    for (let i = 0; i < 5; i++)
      box(0.15 - i * 0.015, 0.1, 0.12, {
        at: [Math.sin(i * 2.4) * 0.27, 0.05, Math.cos(i * 2.4) * 0.27],
        r: [i, i * 2, i * 0.6],
        t: 1,
        c: [0.55, 0.53, 0.6],
        tp: 0.7,
      });
    for (let i = 0; i < 3; i++)
      box(0.24 - i * 0.03, 0.014, 0.24 - i * 0.03, { at: [0.02 + i * 0.03, 0.3 + i * 0.2, 0.01], r: [0.06, 0.4, -0.12], c: G });
  };
  // 37 ─ nicho con cráneos y vela
  M[37] = () => {
    const S = [0.42, 0.39, 0.35];
    surf(
      20,
      1,
      (u, v) => {
        const a = u * TAU,
          k = v ? 1 : 0;
        return [Math.sin(a) * 0.36 * k, 1.02 + Math.cos(a) * (Math.cos(a) > 0 ? 0.52 : 0.46) * k, 0.012];
      },
      { c: [0.012, 0.01, 0.01] },
    );
    for (const s of [-1, 1]) box(0.1, 0.86, 0.13, { at: [0.4 * s, 0.98, 0.05], c: S });
    for (let i = 0; i < 7; i++) {
      const a = -1.35 + i * 0.45;
      box(0.21, 0.13, 0.14, { at: [Math.sin(a) * 0.4, 1.38 + Math.cos(a) * 0.3, 0.05], r: [0, 0, -a], c: mul(S, 0.85 + (i % 3) * 0.1), tp: 0.85 });
    }
    box(0.98, 0.09, 0.24, { at: [0, 0.54, 0.08], c: S });
    box(0.8, 0.05, 0.16, { at: [0, 1.0, 0.05], c: mul(S, 0.7) });
    for (const [x, y, s, r] of [
      [-0.22, 0.71, 1, 0.2],
      [0.03, 0.71, 1.05, -0.15],
      [-0.2, 1.14, 0.9, 0.3],
      [0.02, 1.14, 0.95, 0],
      [0.22, 1.14, 0.88, -0.3],
    ])
      skAt(x, y, 0.05, s, r, { t: 0 });
    lathe(
      [
        [0.075, 0],
        [0.045, 0.03],
        [0.036, 0.16],
        [0.015, 0.15],
      ],
      { at: [0.26, 0.585, 0.11], c: [0.8, 0.62, 0.38] },
      8,
    );
    lathe(
      [
        [0.012, 0],
        [0.018, 0.03],
        [0.002, 0.11],
      ],
      { at: [0.26, 0.745, 0.11], c: [1, 0.6, 0.2], em: 2.8 },
      5,
    );
    for (let i = 0; i < 5; i++)
      tube(
        [
          [-0.42 + i * 0.2, 0.52, 0.2],
          [-0.42 + i * 0.2, 0.42 - (i % 3) * 0.08, 0.2],
        ],
        [0.022, 0.006],
        { c: [0.6, 0.5, 0.36] },
        4,
      );
  };
  // 38 ─ cadenas con grilletes
  M[38] = () => {
    const o = { c: [0.3, 0.27, 0.25], b: 6, pv: [0, 1.8, 0.08] };
    for (const [x, n] of [
      [-0.24, 11],
      [0.02, 15],
      [0.26, 8],
    ]) {
      sph(0.05, 0.05, 0.04, { at: [x, 1.76, 0.03], c: IRON }, 6);
      for (let i = 0; i < n; i++) sph(i % 2 ? 0.013 : 0.034, 0.05, i % 2 ? 0.034 : 0.013, { at: [x, 1.7 - i * 0.078, 0.07], ...o }, 5);
      surf(
        10,
        4,
        (u, v) => {
          const a = u * TAU,
            q = v * TAU;
          return [Math.cos(q) * 0.085 + Math.cos(a) * Math.cos(q) * 0.02, Math.sin(q) * 0.085 + Math.cos(a) * Math.sin(q) * 0.02, Math.sin(a) * 0.02];
        },
        { at: [x, 1.62 - n * 0.078, 0.08], ...o },
      );
    }
  };
  // 39 ─ hornacina con una santa sin cabeza entre dos velas
  M[39] = () => {
    const S = [0.42, 0.39, 0.35],
      T = [0.55, 0.52, 0.47];
    surf(
      20,
      1,
      (u, v) => {
        const a = u * TAU,
          k = v ? 1 : 0;
        return [Math.sin(a) * 0.4 * k, 1.05 + Math.cos(a) * (Math.cos(a) > 0 ? 0.62 : 0.55) * k, 0.012];
      },
      { c: [0.014, 0.012, 0.011] },
    );
    for (const s of [-1, 1]) {
      tube(
        [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [(0.46 + Math.sin(i * 1.7) * 0.018) * s, 0.55 + i * 0.105, 0.1 + Math.cos(i * 1.7) * 0.018]),
        0.055,
        { c: G },
        7,
      );
      box(0.17, 0.09, 0.2, { at: [0.46 * s, 1.44, 0.09], c: S });
    }
    for (let i = 0; i < 9; i++) {
      const a = -1.4 + i * 0.35;
      box(0.19, 0.14, 0.17, { at: [Math.sin(a) * 0.46, 1.46 + Math.cos(a) * 0.33, 0.07], r: [0, 0, -a], c: i % 2 ? G : S });
    }
    box(1.14, 0.1, 0.3, { at: [0, 0.5, 0.11], c: S });
    box(0.9, 0.12, 0.2, { at: [0, 0.4, 0.07], c: mul(S, 0.8), tp: 1.2 });
    lathe(
      [
        [0.2, 0.55, 0.13],
        [0.16, 0.75, 0.13],
        [0.11, 1.02, 0.13],
        [0.12, 1.2, 0.12],
        [0.16, 1.32, 0.12],
        [0.06, 1.42, 0.12],
        [0.05, 1.46, 0.12],
      ],
      { c: T, f: (a, v) => 1 + Math.sin(a * 9) * 0.1 * (1 - v), sub: 2, sz: 0.7 },
      26,
    );
    lathe(
      [
        [0.052, 1.45, 0.12],
        [0.03, 1.48, 0.12],
        [0, 1.47, 0.12],
      ],
      { c: [0.3, 0.05, 0.05] },
      9,
    );
    for (const s of [-1, 1])
      tube(
        [
          [0.14 * s, 1.31, 0.13],
          [0.19 * s, 1.14, 0.2],
          [0.03 * s, 1.1, 0.27],
        ],
        [0.045, 0.04, 0.025],
        { c: T },
        7,
      );
    skAt(0, 1.13, 0.27, 0.72, 0, { t: 0 });
    for (const [x, y, z] of [
      [0.012, 1.4, 0.19],
      [-0.03, 1.33, 0.2],
    ])
      tube(
        [
          [x, y, z],
          [x, y - 0.3, z + 0.015],
        ],
        [0.012, 0.004],
        { c: [0.32, 0.03, 0.03] },
        4,
      );
    for (const s of [-1, 1]) {
      lathe(
        [
          [0.05, 0],
          [0.032, 0.03],
          [0.028, 0.2],
          [0.012, 0.19],
        ],
        { at: [0.33 * s, 0.55, 0.2], c: [0.8, 0.62, 0.38] },
        8,
      );
      lathe(
        [
          [0.011, 0],
          [0.016, 0.03],
          [0.002, 0.1],
        ],
        { at: [0.33 * s, 0.75, 0.2], c: [1, 0.6, 0.2], em: 2.8 },
        5,
      );
    }
  };
  // 40 ─ candelabro de hierro
  M[40] = () => {
    const F = [0.2, 0.18, 0.17],
      fl = (x, y, z, h) => {
        lathe(
          [
            [0.045, 0],
            [0.03, 0.02],
            [0.026, h],
            [0.01, h - 0.01],
          ],
          { at: [x, y, z], g: (v) => mix([0.55, 0.45, 0.32], [0.95, 0.74, 0.44], v) },
          7,
        );
        lathe(
          [
            [0.01, 0],
            [0.016, 0.03],
            [0.002, 0.11],
          ],
          { at: [x, y + h, z], c: [1, 0.6, 0.2], em: 3 },
          5,
        );
        tube(
          [
            [x + 0.03, y + 0.01, z],
            [x + 0.035, y - 0.09, z],
          ],
          [0.012, 0.003],
          { c: [0.6, 0.5, 0.36] },
          4,
        );
      };
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      tube(
        [
          [0, 0.14, 0],
          [Math.sin(a) * 0.12, 0.12, Math.cos(a) * 0.12],
          [Math.sin(a) * 0.2, 0.01, Math.cos(a) * 0.2],
        ],
        [0.028, 0.022, 0.016],
        { c: F },
        5,
      );
    }
    tube(
      [
        [0, 0.1, 0],
        [0, 1.42, 0],
      ],
      0.022,
      { c: F },
      6,
    );
    for (const y of [0.35, 0.8, 1.2]) sph(0.045, 0.035, 0.045, { at: [0, y, 0], c: G }, 7);
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + 0.4,
        x = Math.sin(a),
        z = Math.cos(a);
      tube(
        [
          [0, 1.12, 0],
          [x * 0.16, 1.06, z * 0.16],
          [x * 0.27, 1.18, z * 0.27],
          [x * 0.27, 1.27, z * 0.27],
        ],
        0.016,
        { c: F },
        5,
      );
      lathe(
        [
          [0.02, 0],
          [0.065, 0.02],
        ],
        { at: [x * 0.27, 1.27, z * 0.27], c: G },
        8,
      );
      fl(x * 0.27, 1.29, z * 0.27, 0.1 + (i % 3) * 0.05);
    }
    lathe(
      [
        [0.02, 0],
        [0.075, 0.02],
      ],
      { at: [0, 1.42, 0], c: G },
      8,
    );
    fl(0, 1.44, 0, 0.2);
  };
  // 41 ─ retablo mayor: banco, tres calles, columnas, hornacinas y ático con ráfaga
  M[41] = () => {
    const D2 = [0.3, 0.19, 0.1],
      H = mul(G, 1.3);
    box(3.9, 0.34, 0.34, { at: [0, 0.17, 0.17], c: [0.36, 0.34, 0.31] });
    box(3.7, 0.3, 0.26, { at: [0, 0.49, 0.13], c: D2 });
    for (let i = -3; i <= 3; i++) {
      box(0.4, 0.2, 0.05, { at: [i * 0.52, 0.49, 0.27], c: i % 2 ? G : H });
      sph(0.06, 0.06, 0.04, { at: [i * 0.52, 0.49, 0.3], c: i % 2 ? [0.42, 0.07, 0.06] : H }, 6);
    }
    box(3.6, 1.62, 0.08, { at: [0, 1.45, 0.05], c: D2 });
    for (const x of [-1.72, -0.66, 0.66, 1.72]) {
      box(0.34, 0.14, 0.3, { at: [x, 0.71, 0.18], c: G });
      solom(x, 0.8, 2.12, 0.2, 0.095);
      box(0.36, 0.14, 0.32, { at: [x, 2.22, 0.18], c: H });
    }
    for (const [x, w, h] of [
      [-1.19, 0.34, 0.5],
      [0, 0.46, 0.62],
      [1.19, 0.34, 0.5],
    ]) {
      surf(
        18,
        1,
        (u, v) => {
          const a = u * TAU,
            k = v ? 1 : 0;
          return [x + Math.sin(a) * w * k, 1.38 + Math.cos(a) * (Math.cos(a) > 0 ? h * 1.15 : h) * k, 0.1];
        },
        { c: [0.02, 0.012, 0.01] },
      );
      for (let i = 0; i < 15; i++) {
        const a = -2.3 + i * 0.3285;
        sph(
          0.055,
          0.055,
          0.05,
          { at: [x + Math.sin(a) * (w + 0.04), 1.38 + Math.cos(a) * (Math.cos(a) > 0 ? h * 1.15 + 0.04 : h), 0.13], c: i % 2 ? G : H },
          5,
        );
      }
      const T = x ? [0.46, 0.42, 0.36] : [0.42, 0.08, 0.08],
        k = x ? 0.82 : 1.05;
      lathe(
        [
          [0.17 * k, 0],
          [0.15 * k, 0.2 * k],
          [0.09 * k, 0.5 * k],
          [0.13 * k, 0.72 * k],
          [0.05 * k, 0.8 * k],
        ],
        { at: [x, 0.95, 0.2], c: T, f: (a, v) => 1 + Math.sin(a * 8) * 0.12 * (1 - v), sub: 2, sz: 0.7 },
        20,
      );
      skAt(x, 0.95 + 0.92 * k, 0.21, 0.8 * k, 0, { t: 0 });
      for (let i = 0; i < 9; i++) {
        const a = -1.9 + i * 0.475;
        box(0.022, 0.12 * k, 0.012, { at: [x + Math.sin(a) * 0.2 * k, 0.97 + 0.92 * k + Math.cos(a) * 0.2 * k, 0.15], r: [0, 0, -a], c: H });
      }
      for (const s of [-1, 1])
        tube(
          [
            [x + 0.1 * k * s, 0.95 + 0.66 * k, 0.22],
            [x + 0.15 * k * s, 0.95 + 0.5 * k, 0.3],
            [x + 0.02 * s, 0.95 + 0.48 * k, 0.33],
          ],
          [0.035, 0.03, 0.018],
          { c: T },
          6,
        );
    }
    sph(0.055, 0.065, 0.04, { at: [0, 1.52, 0.36], c: [1, 0.22, 0.12], em: 0.9 }, 7);
    box(3.95, 0.12, 0.4, { at: [0, 2.35, 0.18], c: H });
    box(3.8, 0.08, 0.34, { at: [0, 2.45, 0.16], c: D2 });
    for (const s of [-1, 1]) {
      surf(
        8,
        10,
        (u, v) => {
          const q = v * 1.5,
            a = u * TAU,
            r = 0.09 * (1 - v * 0.3);
          return [(1.85 - Math.sin(q) * 1.05 + Math.cos(a) * r) * s, 2.5 + (1 - Math.cos(q)) * 0.6 + Math.sin(a) * r, 0.16 + Math.sin(a) * 0.1];
        },
        { c: G },
      );
      sph(0.13, 0.13, 0.1, { at: [0.8 * s, 3.08, 0.18], c: H }, 9);
      lathe(
        [
          [0.04, 0],
          [0.1, 0.1],
          [0.05, 0.24],
          [0.09, 0.32],
          [0.004, 0.5],
        ],
        { at: [1.75 * s, 2.5, 0.18], c: H },
        9,
      );
    }
    sunburst(0, 3.05, 0.1, 0.62, 22);
    surf(
      16,
      7,
      (u, v) => {
        const a = u * TAU,
          b = v * Math.PI,
          x = Math.sin(a) * Math.sin(b),
          y = -Math.cos(b);
        return [x * 0.15 * (1 + (y > 0 ? 0.25 * (1 - Math.abs(x)) * -1 : 0)), 3.05 + y * 0.17, 0.2 + Math.cos(a) * Math.sin(b) * 0.09];
      },
      { c: [0.6, 0.06, 0.05], em: 0.55 },
    );
    for (let i = 0; i < 6; i++) {
      const x = [-1.72, -1.2, -0.66, 0.66, 1.2, 1.72][i],
        h = 0.12 + (i % 3) * 0.05;
      lathe(
        [
          [0.045, 0],
          [0.032, 0.03],
          [0.028, h],
          [0.01, h - 0.01],
        ],
        { at: [x, 0.34, 0.42], c: [0.85, 0.66, 0.4] },
        7,
      );
      lathe(
        [
          [0.011, 0],
          [0.018, 0.03],
          [0.002, 0.12],
        ],
        { at: [x, 0.345 + h, 0.42], c: [1, 0.6, 0.2], em: 3 },
        5,
      );
    }
  };
  // 42 ─ el que se ve en el agua: hábito, capucha caída, cara de sombra y la vela en alto
  const habit = (h, w) =>
    lathe(
      [
        [w * 1.5, 0.02],
        [w * 1.28, h * 0.24],
        [w, h * 0.52],
        [w * 0.98, h * 0.72],
        [w * 1.02, h * 0.82],
        [w * 0.5, h * 0.94],
      ],
      { t: 1, c: [0.62, 0.6, 0.6], f: folds(9, 0.12), sub: 2, sz: 0.86 },
      24,
    );
  const cowl = (y, z, r) => {
    lathe(
      [
        [0.25, -0.2],
        [0.2, -0.06],
        [0.15, 0.03],
        [0.165, 0.16],
        [0.14, 0.29],
        [0.06, 0.37],
        [0.004, 0.39],
      ],
      { at: [0, y, z], r: [r, 0, 0], t: 1, c: [0.52, 0.5, 0.5], sz: 1.08 },
      14,
    );
    // el hueco de la capucha
    const [, py, pz] = rot([0, 0.14, 0.12], [r, 0, 0]);
    sph(0.105, 0.135, 0.07, { at: [0, y + py, z + pz], r: [r, 0, 0], c: [0.02, 0.018, 0.02] }, 9);
    const [, ey, ez] = rot([0, 0.165, 0.187], [r, 0, 0]);
    for (const s of [-1, 1]) sph(0.017, 0.012, 0.012, { at: [0.042 * s, y + ey, z + ez], c: [0.75, 0.9, 1], em: 1.7 }, 5);
  };
  const taper = (x, y, z, h, r, flame) => {
    lathe(
      [
        [r * 1.25, 0],
        [r, h * 0.12],
        [r * 0.92, h * 0.94],
        [r * 0.4, h],
      ],
      { at: [x, y, z], c: [0.86, 0.76, 0.56], em: flame ? 0.35 : 0 },
      8,
    );
    if (flame)
      lathe(
        [
          [0.014, 0],
          [0.032, 0.045],
          [0.018, 0.1],
          [0.002, 0.16],
        ],
        { at: [x, y + h, z], c: [1, 0.72, 0.34], em: 3.4 },
        6,
      );
    else box(0.008, 0.035, 0.008, { at: [x, y + h + 0.012, z], c: DARK });
  };
  const rope = (y, r) => {
    lathe(
      [
        [r, y - 0.025],
        [r * 1.09, y],
        [r, y + 0.025],
      ],
      { c: [0.66, 0.58, 0.42], sz: 0.86 },
      16,
    );
    tube(
      [
        [0.07, y, r * 0.86],
        [0.09, y - 0.18, r * 0.98],
        [0.08, y - 0.36, r * 1.12],
      ],
      0.014,
      { c: [0.66, 0.58, 0.42] },
      5,
    );
  };
  M[42] = () => {
    habit(1.36, 0.215);
    rope(0.74, 0.222);
    cowl(1.22, 0.02, 0.18);
    for (const s of [-1, 1]) {
      tube(
        [
          [0.2 * s, 1.08, 0],
          [0.27 * s, 0.9, 0.12],
          [0.06 * s, 0.94, 0.3],
        ],
        [0.075, 0.085, 0.07],
        { t: 1, c: [0.56, 0.54, 0.54] },
        8,
      );
      sph(0.038, 0.045, 0.038, { at: [0.035 * s, 0.95, 0.34], c: [0.5, 0.42, 0.34] }, 6);
    }
    taper(0, 0.93, 0.36, 0.34, 0.03, true);
  };
  // 43 ─ hermano caído: de rodillas, vencido hacia delante, con el cabo apagado entre las manos
  M[43] = () => {
    lathe(
      [
        [0.4, 0.02],
        [0.37, 0.13],
        [0.27, 0.3],
        [0.215, 0.5],
        [0.2, 0.66],
        [0.1, 0.78],
      ],
      { t: 1, c: [0.62, 0.6, 0.6], f: folds(8, 0.13), sub: 2, sz: 1.12 },
      24,
    );
    rope(0.42, 0.25);
    cowl(0.74, 0.1, 0.62);
    for (const s of [-1, 1]) {
      tube(
        [
          [0.19 * s, 0.66, 0.05],
          [0.24 * s, 0.46, 0.2],
          [0.05 * s, 0.44, 0.38],
        ],
        [0.07, 0.08, 0.06],
        { t: 1, c: [0.56, 0.54, 0.54] },
        8,
      );
      sph(0.036, 0.04, 0.036, { at: [0.032 * s, 0.45, 0.42], c: [0.5, 0.44, 0.36] }, 6);
    }
    taper(0.02, 0.44, 0.43, 0.2, 0.034, false);
    // cera derramada de todas las que ya se consumieron ahí
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.2,
        q = 0.42 + (i % 3) * 0.07;
      sph(0.07 - (i % 4) * 0.01, 0.016, 0.06, { at: [Math.sin(a) * q, 0.015, 0.12 + Math.cos(a) * q], c: [0.74, 0.66, 0.5] }, 7);
    }
    for (const [x, z, h] of [
      [-0.42, 0.34, 0.09],
      [0.45, 0.28, 0.06],
      [-0.3, 0.52, 0.05],
    ])
      taper(x, 0.01, z, h, 0.036, false);
  };
  // 44 ─ vela que flota sobre una hoja de cera
  M[44] = () => {
    lathe(
      [
        [0.02, 0.0],
        [0.13, 0.012],
        [0.15, 0.03],
        [0.12, 0.034],
        [0.02, 0.026],
      ],
      { c: [0.72, 0.6, 0.4] },
      9,
    );
    lathe(
      [
        [0.042, 0.02],
        [0.036, 0.1],
        [0.03, 0.17],
        [0.012, 0.18],
      ],
      { c: [0.95, 0.84, 0.6], em: 0.5 },
      8,
    );
  };
  // ── el Matacandelas: una campana de apagar cirios por cabeza y, por cuerpo, la cera de todos los que ha apagado
  const WAX = [0.5, 0.38, 0.25];
  // boca hacia delante y hacia abajo; dentro, el ojo. k es la escala
  const bell = (h, open, k, at = [0, 0, 0], tilt = -1.12) => {
    const o = { ...h, at, r: [tilt, 0, 0] },
      on = (x, y, z) => rot([x * k, y * k, z * k], [tilt, 0, 0]).map((q, i) => q + at[i]);
    lathe([[0.60, 0], [0.63, 0.03], [0.56, 0.1], [0.44, 0.26], [0.375, 0.48], [0.36, 0.7], [0.31, 0.88], [0.18, 0.98], [0.02, 1.0]].map((p) => p.map((q) => q * k)), { ...o, c: G }, 22);
    for (const [r, y, w] of [[0.6, 0.04, 0.045], [0.405, 0.4, 0.022], [0.375, 0.72, 0.03]]) lathe([[r, y - w], [r + w, y], [r, y + w]].map((p) => p.map((q) => q * k)), { ...o, c: mul(G, 1.25) }, 22);
    lathe([[0.56, 0.015], [0.4, 0.1], [0.0, 0.12]].map((p) => p.map((q) => q * k)), { ...o, c: [0.03, 0.025, 0.03] }, 18);
    const e = { ...h, r: [tilt + 1.35, 0, 0] };
    sph(0.31 * k, 0.27 * k, 0.2 * k, { ...e, at: on(0, 0.06, 0), c: open ? [0.5, 0.56, 0.6] : [0.07, 0.06, 0.07], em: open ? 0.12 : 0 }, 14);
    if (open) {
      sph(0.2 * k, 0.2 * k, 0.1 * k, { ...e, at: on(0, -0.07, 0.0), c: [0.08, 0.42, 0.85], em: 0.75 }, 14);
      sph(0.12 * k, 0.12 * k, 0.07 * k, { ...e, at: on(0, -0.125, 0.0), c: [0.3, 0.8, 1], em: 0.8 }, 10);
      sph(0.05 * k, 0.1 * k, 0.05 * k, { ...e, at: on(0, -0.17, 0.0), c: [0.01, 0.01, 0.02] }, 8);
    }
  };
  const snuffer = (open) => () => {
    // capas de cera, de la más vieja y sucia a la última; cada una se derrama sobre la de abajo
    for (const [k, y, r, h, c] of [
      [0, 0.0, 1.08, 0.62, 0.42],
      [1, 0.42, 0.92, 0.6, 0.6],
      [2, 0.86, 0.84, 0.58, 0.78],
      [3, 1.28, 0.8, 0.78, 1],
    ]) {
      const f = (a, v) => 1 + (Math.abs(Math.sin(a * (3.5 + k) + k * 1.7)) * 0.13 + Math.sin(a * 11 + k) * 0.035) * (1 - v);
      lathe([[r * 0.82, y - 0.05], [r, y + 0.03], [r * 0.97, y + h * 0.3], [r * 0.8, y + h * 0.7], [r * (k === 3 ? 0.3 : 0.74), y + h]], { c: mul(WAX, c), f, sub: 2, sz: 0.86 }, 30);
      for (let q = 0; q < 9; q++) {
        const a = q * 0.698 + k * 0.4;
        sph(0.055, 0.12 + ((q * 7) % 4) * 0.045, 0.05, { at: [Math.sin(a) * r * 1.03, y - 0.02, Math.cos(a) * r * 0.9], c: mul(WAX, c * 1.15) }, 6);
      }
    }
    // los cabos que lleva clavados en hombros y faldón; a oscuras, las mechas vuelven a arder
    const stub = (x, y, z, l, r, w) => {
      const tip = rot([0, l + 0.04, 0], r).map((q, k) => q + [x, y, z][k]);
      lathe([[w * 1.35, 0], [w, 0.06], [w * 0.92, l * 0.92], [w * 1.08, l], [0, l + 0.01]], { at: [x, y, z], r, c: [0.72, 0.62, 0.44] }, 7);
      sph(open ? 0.045 : 0.022, open ? 0.1 : 0.05, open ? 0.045 : 0.022, { at: tip, c: open ? [0.15, 0.55, 1] : DARK, em: open ? 0.8 : 0 }, 6);
    };
    for (let i = 0; i < 16; i++) {
      const s = i % 2 ? 1 : -1,
        a = s * (0.95 + (i >> 1) * 0.29),
        q = 0.42 + 0.26 * ((i * 0.382) % 1);
      stub(Math.sin(a) * q, 1.98 - q * 0.55, Math.cos(a) * q * 0.86, 0.26 + 0.34 * ((i * 0.77) % 1), [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4], 0.066);
    }
    for (let i = 0; i < 9; i++) {
      const a = -1.35 + i * 0.34,
        k = i % 3;
      stub(Math.sin(a) * [1.02, 0.9, 0.96][k], [0.3, 0.74, 0.16][k], Math.cos(a) * [0.9, 0.8, 0.84][k], 0.16 + ((i * 0.41) % 1) * 0.16, [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25], 0.06);
    }
    tube([[0, 1.85, -0.22], [0, 2.35, -0.3], [0, 2.6, 0.02]], [0.34, 0.24, 0.2], { c: WAX }, 10);
    const h = { b: 5, pv: ch(2.05) };
    bell(h, open, 1.12, [0, 2.12, 0.66]);
    // el cordón de la Hermandad, al cuello
    lathe([[0.25, 0], [0.31, 0.05], [0.25, 0.1]], { ...h, at: [0, 2.56, -0.28], r: [-1.12, 0, 0], c: [0.5, 0.06, 0.07] }, 12);
    tube([[0.22, 2.42, -0.1], [0.34, 1.9, 0.42], [0.3, 1.45, 0.62]], [0.035, 0.032, 0.03], { c: [0.5, 0.06, 0.07] }, 6);
    lathe([[0.09, 0], [0.05, 0.16], [0.03, 0.2]], { at: [0.3, 1.27, 0.63], c: [0.5, 0.06, 0.07] }, 8);
    // dos brazos demasiado largos, con los dedos de quien pellizca una mecha
    for (const [s, b] of [[-1, 3], [1, 4]]) {
      const pv = [0.6 * s, 1.68, 0.05],
        w = { c: mul(WAX, 1.2), b, pv };
      tube([pv, [1.22 * s, 1.22, 0.3], [0.98 * s, 0.98, 1.02]], [0.19, 0.115, 0.075], w, 9);
      sph(0.12, 0.085, 0.13, { at: [0.97 * s, 0.97, 1.08], ...w }, 8);
      for (let i = -2; i < 3; i++) tube([[(0.97 + i * 0.045) * s, 0.98, 1.14], [(0.96 + i * 0.075) * s, 0.98, 1.36], [(0.94 + i * 0.05) * s, 0.76, 1.46]], [0.036, 0.03, 0.008], w, 5);
      for (let i = 0; i < 4; i++) sph(0.034, 0.13 + (i % 2) * 0.06, 0.034, { at: [(0.78 + i * 0.13) * s, 1.36 - i * 0.07, 0.12 + i * 0.07], ...w }, 5);
    }
  };
  M[45] = snuffer(false);
  M[46] = snuffer(true);
  // ── objetos equipables, para sus ilustraciones: [ranura][base]
  const L = [0.3, 0.2, 0.13],
    L2 = [0.2, 0.13, 0.09],
    ST = [0.42, 0.43, 0.46],
    CL = [0.62, 0.6, 0.58];
  const gemS = (x, y, z, r, em = 0.7) =>
    surf(
      6,
      3,
      (u, v) => {
        const q = [0, 1, 0.75, 0][Math.round(v * 3)] * r,
          a = u * TAU;
        return [Math.sin(a) * q, [-1.2, 0.2, 0.7, 0.8][Math.round(v * 3)] * r, Math.cos(a) * q];
      },
      { at: [x, y, z], t: 1, c: [0.75, 0.75, 0.75], em, flat: 1 },
    );
  const cuffs = (f) => {
    for (const s of [-1, 1]) f(s);
  };
  const ITEMS = [
    [
      () => {
        tube(
          [
            [0, 0, 0],
            [0.02, 0.6, 0],
            [-0.02, 1.2, 0],
            [0, 1.5, 0],
          ],
          [0.04, 0.05, 0.045, 0.055],
          { c: WOOD },
          8,
        );
        for (const y of [0.05, 0.7, 0.8, 1.4])
          lathe(
            [
              [0.055, -0.02],
              [0.075, 0],
              [0.055, 0.02],
            ],
            { at: [0, y, 0], c: G },
            10,
          );
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4 + 0.6;
          tube(
            [
              [0, 1.48, 0],
              [Math.sin(a) * 0.17, 1.6, Math.cos(a) * 0.17],
              [Math.sin(a) * 0.16, 1.78, Math.cos(a) * 0.16],
              [Math.sin(a) * 0.05, 1.92, Math.cos(a) * 0.05],
            ],
            [0.04, 0.035, 0.028, 0.004],
            { c: G },
            6,
          );
        }
        gemS(0, 1.7, 0, 0.12, 1);
      },
      () => {
        tube(
          [
            [0.02, 0, 0],
            [-0.2, 0.22, 0],
            [-0.34, 0.55, 0],
            [-0.3, 0.9, 0],
            [-0.34, 1.25, 0],
            [-0.2, 1.58, 0],
            [0.02, 1.8, 0],
          ],
          [0.012, 0.035, 0.05, 0.06, 0.05, 0.035, 0.012],
          { c: WOOD },
          8,
        );
        for (const y of [0.55, 1.25])
          lathe(
            [
              [0.06, -0.05],
              [0.07, 0],
              [0.06, 0.05],
            ],
            { at: [-0.335, y, 0], c: G },
            9,
          );
        lathe(
          [
            [0.066, -0.13],
            [0.07, 0.13],
          ],
          { at: [-0.305, 0.9, 0], c: L },
          9,
        );
        tube(
          [
            [0.02, 0, 0],
            [0.08, 0.9, 0],
            [0.02, 1.8, 0],
          ],
          0.009,
          { c: [0.8, 0.76, 0.66] },
          4,
        );
        tube(
          [
            [-0.5, 0.9, 0.05],
            [0.12, 0.9, 0.02],
          ],
          0.014,
          { c: WOOD },
          5,
        );
        lathe(
          [
            [0.05, 0],
            [0.002, 0.15],
          ],
          { at: [-0.48, 0.9, 0.05], r: [0, 0, 1.57], c: ST },
          5,
        );
        gemS(-0.27, 1.0, 0.07, 0.055, 0.9);
      },
      () => {
        tube(
          [
            [0, 0, 0],
            [0.01, 0.9, 0],
            [0, 1.72, 0],
          ],
          [0.045, 0.04, 0.045],
          { c: WOOD },
          8,
        );
        for (const y of [0.04, 0.4, 0.48, 1.05])
          lathe(
            [
              [0.05, -0.02],
              [0.065, 0],
              [0.05, 0.02],
            ],
            { at: [0, y, 0], c: G },
            9,
          );
        for (const s of [-1, 1]) blade(s, 1, { at: [0, 1.4, 0], c: s > 0 ? [0.6, 0.62, 0.66] : [0.46, 0.48, 0.52] });
        lathe(
          [
            [0.05, 0],
            [0.004, 0.24],
          ],
          { at: [0, 1.7, 0], c: ST },
          7,
        );
        gemS(0, 1.4, 0.05, 0.075, 0.9);
      },
    ],
    [
      () => {
        lathe(
          [
            [0.27, 0, 0],
            [0.3, 0.12, 0],
            [0.27, 0.32, -0.02],
            [0.17, 0.5, -0.08],
            [0.05, 0.62, -0.18],
            [0.01, 0.64, -0.28],
          ],
          { t: 1, c: [0.55, 0.52, 0.5], sub: 2, f: (a, v) => 1 + Math.sin(a * 6) * 0.05 * (1 - v) },
          20,
        );
        sph(0.19, 0.23, 0.1, { at: [0, 0.23, 0.21], c: [0.015, 0.012, 0.012] }, 12);
        lathe(
          [
            [0.31, -0.02],
            [0.33, 0.03],
            [0.3, 0.07],
          ],
          { c: G, f: (a) => 1 + Math.sin(a * 8) * 0.03 },
          20,
        );
      },
      () => {
        lathe(
          [
            [0.23, 0],
            [0.265, 0.12],
            [0.265, 0.36],
            [0.2, 0.52],
            [0.03, 0.6],
          ],
          { c: ST, sub: 2 },
          16,
        );
        box(0.045, 0.44, 0.05, { at: [0, 0.32, 0.262], c: G });
        box(0.36, 0.05, 0.1, { at: [0, 0.34, 0.225], c: [0.02, 0.015, 0.015] });
        lathe(
          [
            [0.275, 0.1],
            [0.285, 0.13],
            [0.275, 0.16],
          ],
          { c: G },
          16,
        );
        for (const s of [-1, 1]) horn(s, 0.22, 0.4, 0, 0.95, {});
        gemS(0, 0.5, 0.2, 0.05, 0.9);
        for (let i = 0; i < 5; i++)
          for (const s of [-1, 1]) sph(0.014, 0.014, 0.014, { at: [0.09 * s, 0.24 - i * 0.045, 0.25], c: [0.02, 0.02, 0.02] }, 5);
      },
      () => {
        lathe(
          [
            [0.27, 0.1],
            [0.29, 0.14],
            [0.28, 0.26],
            [0.29, 0.3],
          ],
          { c: G, sub: 2 },
          24,
        );
        for (let i = 0; i < 10; i++) {
          const a = (i * TAU) / 10,
            h = i % 2 ? 0.2 : 0.34;
          lathe(
            [
              [0.05, 0],
              [0.035, h * 0.6],
              [0.045, h * 0.7],
              [0.004, h],
            ],
            { at: [Math.sin(a) * 0.285, 0.28, Math.cos(a) * 0.285], r: [Math.cos(a) * 0.14, 0, -Math.sin(a) * 0.14], c: mul(G, 1.15) },
            6,
          );
          if (i % 2 === 0) gemS(Math.sin(a) * 0.3, 0.2, Math.cos(a) * 0.3, 0.04, 0.9);
        }
      },
    ],
    [
      () => {
        lathe(
          [
            [0.42, 0, 0],
            [0.34, 0.3, 0],
            [0.25, 0.6, 0],
            [0.27, 0.8, 0],
            [0.31, 0.95, 0],
            [0.13, 1.05, 0],
          ],
          { t: 1, c: [0.5, 0.48, 0.46], f: folds(9, 0.09), sub: 2, sz: 0.62 },
          26,
        );
        for (const s of [-1, 1])
          lathe(
            [
              [0.17, 0],
              [0.12, 0.2],
              [0.1, 0.42],
            ],
            { at: [0.52 * s, 0.5, 0], r: [0, 0, 0.55 * s], t: 1, c: [0.44, 0.42, 0.4] },
            10,
          );
        box(0.1, 0.7, 0.03, { at: [0, 0.4, 0.23], r: [-0.12, 0, 0], c: G, tp: 0.8 });
        lathe(
          [
            [0.255, 0.57],
            [0.275, 0.61],
            [0.255, 0.65],
          ],
          { c: G, sz: 0.66 },
          18,
        );
        lathe(
          [
            [0.3, 0.86],
            [0.24, 0.98],
            [0.14, 1.05],
          ],
          { c: G, sz: 0.66, f: (a) => 1 + Math.abs(Math.sin(a * 5)) * 0.08 },
          20,
        );
        gemS(0, 0.86, 0.23, 0.055, 0.9);
      },
      () => {
        lathe(
          [
            [0.3, 0.1],
            [0.27, 0.3],
            [0.33, 0.62],
            [0.32, 0.8],
            [0.16, 0.95],
          ],
          { c: ST, sub: 2, sz: 0.68, f: (a) => 1 + Math.pow(Math.abs(Math.cos(a * 0.5)), 12) * 0.12 },
          18,
        );
        for (let i = 0; i < 3; i++)
          lathe(
            [
              [0.31 + i * 0.02, 0.16 - i * 0.09],
              [0.35 + i * 0.02, 0.06 - i * 0.09],
            ],
            { c: mul(ST, 0.85 - i * 0.1), sz: 0.7 },
            16,
          );
        for (const s of [-1, 1]) {
          sph(0.19, 0.15, 0.17, { at: [0.36 * s, 0.82, 0], c: mul(ST, 1.1) }, 10);
          lathe(
            [
              [0.185, 0],
              [0.2, 0.03],
            ],
            { at: [0.38 * s, 0.75, 0], r: [0, 0, -0.35 * s], c: G },
            12,
          );
        }
        tube(
          [
            [-0.2, 0.82, 0.2],
            [0, 0.6, 0.27],
            [0.2, 0.82, 0.2],
          ],
          0.018,
          { c: G },
          5,
        );
        gemS(0, 0.62, 0.26, 0.06, 0.9);
      },
      () => {
        lathe(
          [
            [0.33, 0],
            [0.29, 0.3],
            [0.31, 0.65],
            [0.3, 0.82],
            [0.15, 0.94],
          ],
          { c: mul(ST, 0.8), sub: 5, sz: 0.64, f: (a, v) => 1 + Math.sin(a * 16 + Math.round(v * 20) * 1.57) * 0.035 },
          44,
        );
        for (const s of [-1, 1])
          lathe(
            [
              [0.13, 0],
              [0.12, 0.2],
            ],
            { at: [0.44 * s, 0.62, 0], r: [0, 0, 0.6 * s], c: mul(ST, 0.75), sub: 4, f: (a, v) => 1 + Math.sin(a * 10 + v * 12) * 0.05 },
            20,
          );
        box(0.3, 0.72, 0.03, { at: [0, 0.38, 0.215], t: 1, c: [0.5, 0.48, 0.46] });
        box(0.05, 0.4, 0.02, { at: [0, 0.45, 0.24], c: G });
        box(0.18, 0.05, 0.02, { at: [0, 0.53, 0.24], c: G });
        lathe(
          [
            [0.31, 0.2],
            [0.33, 0.24],
            [0.31, 0.28],
          ],
          { c: L, sz: 0.68 },
          16,
        );
      },
    ],
    [0, 1, 2].map(
      (k) => () =>
        cuffs((s) => {
          const x = 0.24 * s,
            C = k === 1 ? ST : k ? mul(L2, 1.1) : L;
          lathe(
            [
              [0.17, 0],
              [0.13, 0.14],
              [0.1, 0.28],
            ],
            { at: [x, 0, 0], c: C, sub: 2 },
            12,
          );
          lathe(
            [
              [0.175, 0],
              [0.19, 0.03],
              [0.17, 0.06],
            ],
            { at: [x, 0, 0], c: G },
            12,
          );
          sph(0.12, 0.13, 0.08, { at: [x, 0.38, 0], c: C }, 9);
          for (let i = 0; i < 4; i++) {
            const fx = x + (i - 1.5) * 0.055;
            tube(
              [
                [fx, 0.44, 0],
                [fx * 1.02, 0.58, 0.02],
                [fx * 1.03, k === 2 ? 0.74 : 0.68, 0.05],
              ],
              [0.035, 0.032, k === 2 ? 0.004 : 0.024],
              { c: k === 2 ? BONE : C },
              6,
            );
          }
          tube(
            [
              [x - 0.09 * s, 0.36, 0.02],
              [x - 0.18 * s, 0.46, 0.05],
            ],
            [0.04, 0.026],
            { c: C },
            6,
          );
          gemS(x, 0.38, 0.08, 0.04, 0.9);
          if (k === 1)
            for (let i = 0; i < 3; i++)
              lathe(
                [
                  [0.02, 0],
                  [0.002, 0.07],
                ],
                { at: [x + (i - 1) * 0.06, 0.46, 0.06], r: [0.9, 0, 0], c: ST },
                5,
              );
        }),
    ),
    [0, 1, 2].map((k) => () => {
      for (const [x, z] of [
        [-0.17, -0.06],
        [0.17, 0.08],
      ]) {
        const C = k === 1 ? ST : L;
        if (k < 2) {
          lathe(
            [
              [0.15, 0.62],
              [0.12, 0.4],
              [0.1, 0.18],
              [0.11, 0.08],
            ],
            { at: [x, 0, z], c: C, sub: 2 },
            12,
          );
          lathe(
            [
              [0.155, 0.56],
              [0.175, 0.6],
              [0.155, 0.66],
            ],
            { at: [x, 0, z], t: 1, c: [0.6, 0.58, 0.55] },
            12,
          );
        } else
          for (let i = 0; i < 4; i++)
            lathe(
              [
                [0.1, 0],
                [0.11, 0.025],
                [0.1, 0.05],
              ],
              { at: [x, 0.18 + i * 0.12, z], r: [i % 2 ? 0.2 : -0.2, 0, 0], c: L },
              10,
            );
        sph(0.1, 0.09, 0.2, { at: [x, 0.09, z + 0.09], c: k === 2 ? [0.5, 0.38, 0.3] : C }, 9);
        box(0.19, 0.045, 0.42, { at: [x, 0.02, z + 0.08], c: L2 });
        if (k === 1) {
          gemS(x, 0.5, z + 0.13, 0.045, 0.9);
          for (let i = 0; i < 3; i++) box(0.17, 0.04, 0.1, { at: [x, 0.13 - i * 0.015, z + 0.12 + i * 0.07], r: [0.3, 0, 0], c: mul(ST, 1.1) });
        } else gemS(x + 0.1, 0.34, z + 0.05, 0.035, 0.9);
      }
    }),
    [0, 1, 2].map((k) => () => {
      const n = 26;
      for (let i = 0; i < n; i++) {
        const a = -2.5 + (i * 5) / (n - 1);
        sph(
          i % 2 ? 0.026 : 0.017,
          0.022,
          0.018,
          { at: [Math.sin(a) * 0.32, 0.62 + Math.cos(a) * 0.3, 0], c: k === 2 && i % 2 ? [0.42, 0.08, 0.07] : G },
          5,
        );
      }
      if (k === 0) {
        lathe(
          [
            [0.17, 0],
            [0.19, 0.03],
            [0.17, 0.06],
          ],
          { at: [0, 0.2, -0.03], r: [1.57, 0, 0], c: G, f: (a) => 1 + Math.sin(a * 8) * 0.09 },
          24,
        );
        gemS(0, 0.2, 0.05, 0.12, 0.8);
      } else if (k === 1) {
        skAt(0, 0.22, 0, 1.1, 0.15, { t: 0 });
        for (const s of [-1, 1]) sph(0.03, 0.034, 0.02, { at: [0.055 * s, 0.225, 0.14], t: 1, c: [1, 1, 1], em: 1 }, 6);
      } else {
        box(0.24, 0.32, 0.08, { at: [0, 0.18, 0], c: G });
        box(0.15, 0.22, 0.02, { at: [0, 0.18, 0.045], c: [0.06, 0.02, 0.02] });
        gemS(0, 0.18, 0.06, 0.065, 0.9);
        for (const s of [-1, 1]) solom(0.13 * s, 0.05, 0.32, 0.04, 0.022, mul(G, 1.2));
        box(0.3, 0.04, 0.11, { at: [0, 0.36, 0], c: mul(G, 1.2) });
        box(0.3, 0.04, 0.11, { at: [0, 0.01, 0], c: mul(G, 1.2) });
      }
    }),
    [0, 1, 2].map((k) => () => {
      const R = 0.2,
        r = [0.034, 0.05, 0.028][k];
      surf(
        30,
        10,
        (u, v) => {
          const a = u * TAU,
            b = v * TAU,
            q = R + Math.cos(b) * r * (1 + (k === 2 ? Math.sin(a * 9) * 0.35 : 0));
          return [Math.sin(a) * q, Math.sin(b) * r * (k === 1 ? 1.4 : 1), Math.cos(a) * q];
        },
        { at: [0, 0.2, 0], r: [1.3, 0, 0], c: mul(G, 1.25) },
      );
      if (k === 0) {
        lathe(
          [
            [0.03, 0],
            [0.09, 0.05],
            [0.1, 0.09],
          ],
          { at: [0, 0.39, 0.03], c: G },
          10,
        );
        gemS(0, 0.5, 0.03, 0.09, 0.9);
      } else if (k === 1) {
        box(0.2, 0.06, 0.17, { at: [0, 0.42, 0.04], r: [0.25, 0, 0], c: mul(G, 1.1) });
        gemS(0, 0.47, 0.05, 0.07, 0.7);
      } else {
        for (const s of [-1, 0, 1]) gemS(0.09 * s, 0.41 - Math.abs(s) * 0.03, 0.03, 0.05, 0.9);
      }
    }),
  ];
  // altura de la cadera de cada figura; sin cadera (arañas, espectros) el cuerpo se dobla desde el suelo
  const HIP = { 0: 0.62, 1: 0.63, 2: 0.62, 3: 0.5, 5: 0.58, 6: 0.55, 7: 0.58, 8: 0.34, 10: 0.6, 11: 1.12, 13: 0.957 };
  // hasta dónde llega la falda: por debajo, la empujan las rodillas
  const WAIST = { 0: 0.77, 1: 0.74, 2: 0.74, 3: 0.56, 5: 0.64, 6: 0.72, 7: 0.62, 10: 0.78, 11: 1.35, 13: 1.02, 45: 1.2, 46: 1.2 };
  const sst = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // cuatro números más por vértice: la articulación y, en el cuarto, cadera (parte entera) y peso (decimales)
  function joints(i, kx, ky) {
    const n = V.length / 15,
      J = new Float32Array(n * 4),
      hip = HIP[i] || 0,
      own = new Int32Array(n).fill(-1),
      mid = {};
    R.forEach((r, k) => {
      own.fill(k, r.from / 15, r.to / 15);
      if (r.limb) mid[r.b + ':' + r.pv] = r.limb;
    });
    for (let k = 0; k < n; k++) {
      const o = k * 15,
        p = [V[o], V[o + 1], V[o + 2]],
        b = V[o + 10] % 100,
        r = R[own[k]],
        L = r && mid[r.b + ':' + r.pv];
      let j = [0, 0, 0],
        w = 0;
      if (b > 0 && b < 5) {
        if (L) {
          j = L[1];
          if (r.limb) {
            // a lo largo del miembro, el doblez se reparte alrededor de la articulación
            const at = (a, c) => {
                const d = sub(c, a),
                  t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d)));
                return [t, Math.hypot(...sub(p, mix(a, c, t)))];
              },
              [t0, d0] = at(L[0], L[1]),
              [t1, d1] = at(L[1], L[2]);
            w = sst(0.3, 0.7, d0 < d1 ? t0 * 0.5 : 0.5 + t1 * 0.5) * 0.5;
          } else if (b < 3) w = r.mid[1] < L[1][1] * 0.45 ? 1 : 0.5 * sst(L[1][1] * 1.15, L[1][1] * 0.85, r.mid[1]);
          else w = Math.hypot(...sub(r.mid, L[0])) > Math.hypot(...sub(L[1], L[0])) * 0.6 ? 0.5 : 0;
        }
      } else if (i < 15 || i > 44) w = hip ? (b === 5 ? 1 : sst(hip * 0.95, hip * 1.75, p[1])) : Math.min(1, p[1] * 1.2);
      J.set([j[0] * kx, j[1] * ky, j[2] * kx, Math.round(hip * ky * 100) + Math.min(1, w) * 0.98], k * 4);
    }
    return J;
  }
  // todo lo que cuelga por debajo de la cintura y no era un hueso pasa a ser falda
  const skirt = (i) => {
    if (!WAIST[i]) return;
    for (let k = 0; k < V.length; k += 15)
      if (V[k + 10] === 0) {
        V[k + 10] = 11;
        V[k + 12] = 0;
        V[k + 13] = WAIST[i];
        V[k + 14] = 0;
      }
  };
  const run = (f) => {
    V = [];
    R = [];
    f();
    return V;
  };
  const once = {};
  return {
    // malla suelta de un objeto o de un cráneo, para dibujar iconos
    item: (sl, b) => once[sl + ':' + b] || (once[sl + ':' + b] = run(ITEMS[sl][b])),
    mesh: (k) => once[k] || (once[k] = run(() => (k === 'bell' ? bell({}, true, 0.2) : skull(0, 0, 1, { t: 1 })))),
    build() {
      return M.map((f, i) => {
        V = [];
        R = [];
        f();
        skirt(i);
        // figuras más altas y delgadas
        const kx = i < 11 && ![4, 8].includes(i) ? (i === 7 ? 0.95 : 0.86) : 1,
          ky = i < 11 && ![4, 8].includes(i) ? (i === 7 ? 1.08 : 1.16) : i === 11 || i === 14 || i > 44 ? 1.1 : 1,
          j = joints(i, kx, ky);
        if (kx !== 1 || ky !== 1)
          for (let k = 0; k < V.length; k += 15) {
            V[k] *= kx;
            V[k + 1] *= ky;
            V[k + 2] *= kx;
            V[k + 12] *= kx;
            V[k + 13] *= ky;
            V[k + 14] *= kx;
          }
        V.j = j;
        return V;
      });
    },
    count: () => M.length,
  };
})();

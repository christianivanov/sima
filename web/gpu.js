// Render WebGPU: luz calculada en sombreadores de cómputo, partículas que viven en la gráfica y paleta fija con tramado.
'use strict';
const GFX = (() => {
  const LM = 30, // casillas que cubre el mapa de luz
    SNAP = 1.875, // salta de sonda en sonda: así nada parpadea al andar
    N = 64,
    OWN = 8,
    HDR = 'rgba16float',
    WARM = new Set([19, 22, 37, 39, 40, 41]); // mallas con velas del decorado
  const BIO = [
    // ambiente, rim, niebla, gradación, rugosidad de muro, luz de fondo
    { amb: [0.011, 0.012, 0.015], rim: [0.3, 0.3, 0.32], fog: [0.13, 0.12, 0.11], grade: [1.04, 1.0, 0.93], shade: [0.76, 0.98, 1.2], rough: 0.06, bounce: [0.42, 0.33, 0.24] },
    {
      amb: [0.012, 0.015, 0.019],
      rim: [0.36, 0.42, 0.48],
      fog: [0.13, 0.145, 0.16],
      grade: [0.93, 1.0, 1.1],
      shade: [0.76, 0.92, 1.44],
      rough: 0.08,
      bounce: [0.42, 0.42, 0.42],
    },
    {
      amb: [0.013, 0.01, 0.009],
      rim: [0.42, 0.27, 0.18],
      fog: [0.17, 0.11, 0.08],
      grade: [1.08, 0.97, 0.88],
      shade: [1.16, 0.78, 0.94],
      rough: 0.05,
      bounce: [0.46, 0.27, 0.17],
    },
    {
      amb: [0.011, 0.013, 0.01],
      rim: [0.31, 0.34, 0.27],
      fog: [0.12, 0.13, 0.095],
      grade: [0.97, 1.04, 0.88],
      shade: [0.82, 1.12, 0.84],
      rough: 0.17,
      bounce: [0.3, 0.32, 0.2],
    },
    { amb: [0.01, 0.01, 0.014], rim: [0.34, 0.32, 0.42], fog: [0.1, 0.095, 0.125], grade: [1.0, 0.96, 1.08], shade: [0.96, 0.78, 1.46], rough: 0.03, bounce: [0.4, 0.3, 0.36] },
  ];
  let dev,
    ctx,
    cv,
    fmt,
    stamps = false,
    W = 0,
    H = 0,
    hi = false,
    RN = 256,
    lmN = 192,
    TOP = 3,
    TOTAL = 12288,
    MOTES = 420,
    colsB = [],
    banB = [],
    nicB = [],
    chaB = [],
    nicL = [],
    staB = [],
    canB = [],
    slaB = [],
    retB = [],
    winB = [],
    biome = -1,
    wallB = null,
    wallN = 0,
    eye = [0, 0, 0],
    right = [1, 0, 0],
    up = [0, 1, 0],
    lmo = [0, 0],
    head = 0,
    pend = [],
    tick = 0,
    rcOut = 0,
    dbgV = 0,
    mk = null,
    luxT = 0,
    luxBusy = false,
    luxCb = null,
    maps = 0, // cuántos mapas van: una medida del anterior no vale
    prof = null;
  const T = {}, // texturas
    V = {}, // vistas
    B = {}, // búferes
    L = {}, // disposiciones de recursos
    K = {}, // grupos de recursos
    P = {}, // tuberías
    M = [], // dónde empieza cada malla
    vp = new Float32Array(16),
    view = { w: 14, h: 14 },
    gf = new Float32Array(180),
    gi = new Int32Array(gf.buffer);

  // ── recursos
  const U = { get tex() { return GPUTextureUsage.TEXTURE_BINDING; }, get rt() { return GPUTextureUsage.RENDER_ATTACHMENT; }, get st() { return GPUTextureUsage.STORAGE_BINDING; }, get cp() { return GPUTextureUsage.COPY_DST; } };
  function tex(k, w, h, format, usage, levels = 1) {
    T[k]?.destroy();
    T[k] = dev.createTexture({ label: k, size: [w, h], format, usage, mipLevelCount: levels });
    return (V[k] = T[k].createView());
  }
  const buf = (k, size, usage) => {
    B[k]?.destroy();
    return (B[k] = dev.createBuffer({ label: k, size, usage: usage | GPUBufferUsage.COPY_DST }));
  };
  const grp = (layout, ...e) => dev.createBindGroup({ layout, entries: e.map(([binding, r]) => ({ binding, resource: r instanceof GPUBuffer ? { buffer: r } : r })) });

  // con mala red, una descarga suelta puede fallar: se insiste antes de rendirse
  async function get(url, n = 3) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
      throw Error(`${url} ${r.status}`);
    } catch (e) {
      if (n < 2) throw e;
      await new Promise((r) => setTimeout(r, 400 * (4 - n)));
      return get(url, n - 1);
    }
  }
  async function init(canvas) {
    cv = canvas;
    if (!navigator.gpu) return false;
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) return false;
    stamps = ad.features.has('timestamp-query');
    dev = await ad.requestDevice({ requiredFeatures: stamps ? ['timestamp-query'] : [] });
    dev.onuncapturederror = (e) => {
      if (!GFX.errors.includes(e.error.message)) console.error(e.error.message);
      GFX.errors.push(e.error.message);
    };
    ctx = cv.getContext('webgpu');
    fmt = navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({ device: dev, format: fmt, alphaMode: 'opaque' });
    const F = GPUShaderStage.FRAGMENT,
      X = GPUShaderStage.VERTEX,
      C = GPUShaderStage.COMPUTE,
      t2 = (binding, visibility = F) => ({ binding, visibility, texture: {} }),
      layout = (...entries) => dev.createBindGroupLayout({ entries }),
      base = [
        { binding: 0, visibility: F | X | C, buffer: {} },
        { binding: 1, visibility: F | C, sampler: {} },
        { binding: 2, visibility: F, sampler: {} },
        t2(3, F | X | C),
      ];
    L.base = layout(...base);
    L.lit = layout(...base, t2(4), t2(5));
    L.three = layout(t2(0), t2(1), t2(2), t2(3), t2(4));
    L.water = layout(t2(0, C), t2(1, C), { binding: 2, visibility: C, storageTexture: { access: 'write-only', format: HDR } }, { binding: 3, visibility: C, buffer: {} });
    L.post = layout(t2(0), t2(1), t2(2), t2(3));
    L.sum = layout(t2(1));
    L.comp = layout(t2(0, C), t2(1, C), { binding: 2, visibility: C, storageTexture: { access: 'write-only', format: HDR } });
    L.lux = layout(t2(1, C), { binding: 3, visibility: C, buffer: { type: 'storage' } });
    L.sim = layout(
      { binding: 0, visibility: C, buffer: { type: 'storage' } },
      { binding: 1, visibility: C, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: C, buffer: {} },
    );
    L.depth = layout({ binding: 0, visibility: F, texture: { sampleType: 'depth' } });
    L.pts = layout({ binding: 1, visibility: X, buffer: { type: 'read-only-storage' } });

    const names = ['common', 'lit', 'light', 'sim', 'bake', 'pose', 'scene', 'fx', 'post', 'water'],
      src = Object.fromEntries(
        await Promise.all(
          names.map(async (n) => {
            return [n, await (await get(`wgsl/${n}.wgsl`)).text()];
          }),
        ),
      ),
      mod = (label, ...p) => dev.createShaderModule({ label, code: p.map((k) => src[k]).join('\n') }),
      S = {
        light: mod('light', 'common', 'light'),
        sim: mod('sim', 'common', 'sim'),
        bake: mod('bake', 'common', 'bake'),
        scene: mod('scene', 'common', 'lit', 'pose', 'scene'),
        fx: mod('fx', 'common', 'lit', 'fx'),
        post: mod('post', 'common', 'post'),
        water: mod('water', 'common', 'water'),
      },
      wait = [],
      lay = (...g) => dev.createPipelineLayout({ bindGroupLayouts: g }),
      attr = (from, sizes) => {
        let offset = 0;
        return sizes.map((n, i) => {
          const a = { shaderLocation: from + i, offset, format: n === 1 ? 'float32' : 'float32x' + n };
          offset += n * 4;
          return a;
        });
      },
      inst = (n) => ({ arrayStride: n * 16, stepMode: 'instance', attributes: attr(5, Array(n).fill(4)) }),
      MESH = [{ arrayStride: 60, attributes: attr(0, [3, 3, 4, 2, 3]) }, inst(5), { arrayStride: 16, attributes: attr(10, [4]) }],
      WALL = [{ arrayStride: 28, attributes: attr(0, [3, 3, 1]) }],
      OVER = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } },
      ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } },
      KEEP = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
      dep = (w, c = 'less-equal') => ({ format: 'depth24plus', depthWriteEnabled: w, depthCompare: c }),
      ren = (k, m, vs, fs, layout, targets, o = {}) =>
        wait.push(
          dev
            .createRenderPipelineAsync({
              label: k,
              layout,
              vertex: { module: m, entryPoint: vs, buffers: o.b },
              fragment: { module: m, entryPoint: fs, targets, constants: o.c },
              primitive: { topology: o.b === MESH || o.b === WALL || vs === 'full' ? 'triangle-list' : 'triangle-strip' },
              depthStencil: o.d,
            })
            .then((p) => (P[k] = p)),
        ),
      com = (k, m, e, layout, constants) =>
        wait.push(dev.createComputePipelineAsync({ label: k, layout, compute: { module: m, entryPoint: e, constants } }).then((p) => (P[k] = p))),
      h = { format: HDR },
      g = { format: 'rgba8unorm' },
      c0 = lay(L.base, L.comp),
      s0 = lay(L.lit),
      s3 = lay(L.lit, L.three),
      p0 = lay(L.base, L.post);
    com('rcwall', S.light, 'rcwall', c0);
    com('mip', S.light, 'mip', c0);
    for (const top of [3, 4]) for (let i = 0; i <= top; i++) com(`rc${top}${i}`, S.light, 'rc', c0, { I: i, TOP: top });
    com('lux', S.light, 'measure', lay(L.base, L.lux));
    ren('emit', S.light, 'emV', 'emF', lay(L.base), [{ ...h, blend: KEEP }], { b: [inst(2)] });
    ren('sum', S.light, 'full', 'rcsum', lay(L.base, L.sum), [h]);
    ren('torch', S.light, 'torchV', 'torchF', lay(L.base), [{ ...h, blend: ADD }], { b: [inst(2)] });
    com('spawn', S.sim, 'spawn', lay(L.base, L.sim));
    com('fly', S.sim, 'fly', lay(L.base, L.sim));
    com('swell', S.water, 'swell', lay(L.base, L.water));
    ren('bakeF', S.bake, 'full', 'bake', lay(L.base), [g, g], { c: { WALL: 0 } });
    ren('bakeW', S.bake, 'full', 'bake', lay(L.base), [g, g], { c: { WALL: 1 } });
    ren('shadow', S.scene, 'shadowV', 'shadowF', lay(L.base), [{ format: 'r8unorm' }], { b: MESH });
    ren('floor', S.scene, 'floorV', 'floorF', s3, [h, g], { d: dep(true) });
    ren('wall', S.scene, 'wallV', 'wallF', s3, [h, g], { b: WALL, d: dep(true) });
    ren('mesh', S.scene, 'meshV', 'meshF', s0, [h, g], { b: MESH, d: dep(true) });
    ren('wallR', S.scene, 'wallV', 'wallF', s3, [h], { b: WALL, d: dep(true) });
    ren('meshR', S.scene, 'meshV', 'meshF', s0, [h], { b: MESH, d: dep(true) });
    ren('ground', S.fx, 'groundV', 'groundF', s0, [{ ...h, blend: OVER }, { ...g, writeMask: 0 }], { b: [inst(3)], d: dep(false) });
    ren('fx', S.fx, 'fxV', 'fxF', s0, [{ ...h, blend: OVER }], { b: [inst(4)], d: dep(false) });
    ren('pts', S.fx, 'ptV', 'fxF', lay(L.lit, L.pts), [{ ...h, blend: OVER }], { d: dep(false) });
    for (const n of [4, 6, 14]) ren('fog' + n, S.fx, 'full', 'fogF', lay(L.lit, L.depth), [{ ...h, blend: OVER }], { d: dep(false, 'always'), c: { STEPS: n } });
    ren('down0', S.post, 'full', 'down', p0, [h], { c: { FIRST: 1 } });
    ren('down', S.post, 'full', 'down', p0, [h], { c: { FIRST: 0 } });
    ren('up', S.post, 'full', 'upF', p0, [{ ...h, blend: ADD }]);
    ren('comp', S.post, 'full', 'comp', p0, [{ format: fmt }]);
    ren('dbg', S.post, 'full', 'dbg', p0, [{ format: fmt }]);
    for (const k in S)
      S[k].getCompilationInfo().then((r) => {
        for (const m of r.messages) if (m.type === 'error') console.error(`${k}:${m.lineNum}:${m.linePos} ${m.message}`);
      });
    await Promise.all(wait);

    K.lin = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    K.rep = dev.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat' });
    buf('G', gf.byteLength, GPUBufferUsage.UNIFORM);
    buf('GR', gf.byteLength, GPUBufferUsage.UNIFORM); // el mismo mundo, boca abajo
    buf('S', 32, GPUBufferUsage.UNIFORM);
    buf('lux', 4096, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    buf('luxr', 4096, GPUBufferUsage.MAP_READ);
    buf('em', 64 * 256, GPUBufferUsage.STORAGE);
    buf('drip', 1024, GPUBufferUsage.UNIFORM);
    buf('dyn', 1 << 20, GPUBufferUsage.VERTEX);
    tex('occ', N, N, 'r8unorm', U.tex | U.cp, 7);
    tex('wm', N * 2, N * 2, 'r8unorm', U.tex | U.cp);
    tex('h0', 256, 256, HDR, U.tex | U.st | U.rt);
    tex('h1', 256, 256, HDR, U.tex | U.st | U.rt);
    K.water = [0, 1].map((k) => grp(L.water, [0, V['h' + k]], [1, V.wm], [2, V['h' + (1 - k)]], [3, B.drip]));
    tex('nul', 1, 1, HDR, U.tex);
    tex('sh', 1024, 1024, 'r8unorm', U.tex | U.rt);
    tex('lut', 1024, 32, 'rgba8unorm', U.tex | U.cp);
    dev.queue.writeTexture({ texture: T.lut }, PAL.lut(), { bytesPerRow: 4096 }, [1024, 32]);
    // todas las mallas en un solo búfer
    const all = MODELS.build();
    let at = 0;
    all.forEach((m, i) => {
      if (WARM.has(i)) for (let k = 10; k < m.length; k += 15) m[k] += 100;
      M[i] = [at / 15, m.length / 15];
      at += m.length;
    });
    const data = new Float32Array(at);
    all.forEach((m, i) => data.set(m, M[i][0] * 15));
    dev.queue.writeBuffer(buf('mesh', data.byteLength, GPUBufferUsage.VERTEX), 0, data);
    // codos, rodillas y caderas van aparte
    const joint = new Float32Array((at / 15) * 4);
    all.forEach((m, i) => joint.set(m.j, M[i][0] * 4));
    dev.queue.writeBuffer(buf('joint', joint.byteLength, GPUBufferUsage.VERTEX), 0, joint);
    K.base = grp(L.base, [0, B.G], [1, K.lin], [2, K.rep], [3, V.occ]);
    if (stamps) {
      T.q = dev.createQuerySet({ type: 'timestamp', count: 32 });
      buf('q', 256, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC);
      buf('qr', 256, GPUBufferUsage.MAP_READ);
    }
    tune(hi);
    return dev;
  }
  // luz fina para gráficas sobradas: el doble de sondas, una cascada más y el triple de partículas
  function tune(on, few) {
    hi = on;
    RN = hi ? 512 : 256;
    TOP = hi ? 4 : 3;
    lmN = hi ? 384 : 192;
    TOTAL = few ? 4096 : hi ? 32768 : 12288;
    MOTES = few ? 160 : hi ? 1100 : 420;
    if (!dev) return;
    const w = U.tex | U.st;
    tex('sc', RN, RN, HDR, w | U.rt, 6);
    tex('rc0', RN, RN, HDR, w);
    tex('rc1', RN, RN, HDR, w);
    tex('lm', lmN, lmN, HDR, U.tex | U.rt);
    buf('ps', TOTAL * 64, GPUBufferUsage.STORAGE);
    head = 0;
    const mv = Array.from({ length: 6 }, (_, i) => T.sc.createView({ baseMipLevel: i, mipLevelCount: 1 }));
    V.sc0 = mv[0];
    K.wall = grp(L.comp, [0, V.lm], [1, V.nul], [2, mv[0]]);
    K.mip = mv.slice(1).map((v, i) => grp(L.comp, [0, mv[i]], [1, V.nul], [2, v]));
    K.rc = [0, 1].map((k) => grp(L.comp, [0, V.sc], [1, V['rc' + (1 - k)]], [2, V['rc' + k]]));
    K.sum = [0, 1].map((k) => grp(L.sum, [1, V['rc' + k]]));
    K.lux = [0, 1].map((k) => grp(L.lux, [1, V['rc' + k]], [3, B.lux]));
    K.sim = grp(L.sim, [0, B.ps], [1, B.em], [2, B.S]);
    K.pts = grp(L.pts, [1, B.ps]);
    K.lit = [B.G, B.GR].map((g) => grp(L.lit, [0, g], [1, K.lin], [2, K.rep], [3, V.occ], [4, V.lm], [5, V.sh]));
    spy();
  }
  const spy = () => V.gt && (K.dbg = [V.sc, V.rc0, V.rc1, V.lm, V.gt, V.rx, V.rt, V.b1].map((v) => grp(L.post, [0, v], [1, V.nul], [2, V.nul], [3, V.nul])));
  // n = píxeles físicos que ocupa cada píxel del juego. Sobra uno por lado para el desplazamiento fino.
  let ppu = 32,
    css = { w: 1, h: 1, n: 1, d: 1 };
  function resize(w, h, dpr, n) {
    const nw = Math.ceil((w * dpr) / n) + 2,
      nh = Math.ceil((h * dpr) / n) + 2;
    css = { w, h, n, d: dpr };
    cv.style.width = (nw * n) / dpr + 'px';
    cv.style.height = (nh * n) / dpr + 'px';
    if (nw === W && nh === H) return;
    W = nw;
    H = nh;
    // píxeles por casilla: entero y par, elegido para ver unas 9 casillas de alto en apaisado y 9 de ancho en vertical
    const pu = Math.max(16, Math.round(Math.max(W < H ? W / 8.9 : H / 9.8, W / 21, H / 19) / 2) * 2);
    const again = pu !== ppu;
    ppu = pu;
    view.h = H / ppu;
    view.w = W / ppu;
    cv.width = W;
    cv.height = H;
    const w2 = U.tex | U.rt;
    tex('rt', W, H, HDR, w2);
    tex('gt', W, H, 'rgba8unorm', w2);
    tex('rx', W, H, HDR, w2); // a la misma resolución que la escena: un píxel del agua es un píxel del juego
    tex('dp', W, H, 'depth24plus', w2);
    tex('rd', W, H, 'depth24plus', U.rt);
    let a = W,
      b = H;
    for (let i = 0; i < 5; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      tex('b' + i, a, b, HDR, w2);
    }
    const post = (s, bl = V.nul, g = V.nul, lut = V.nul) => grp(L.post, [0, s], [1, bl], [2, g], [3, lut]);
    K.down = [0, 1, 2, 3, 4].map((i) => post(i ? V['b' + (i - 1)] : V.rt));
    K.up = [1, 2, 3, 4].map((i) => post(V['b' + i]));
    K.comp = post(V.rt, V.b0, V.gt, V.lut);
    K.depth = grp(L.depth, [0, V.dp]);
    spy();
    if (biome >= 0) again ? bake() : skins();
  }
  const skins = () => {
    const w = (a, n, r) => [0, 1].map((k) => grp(L.three, [0, a], [1, n], [2, r], [3, V['h' + k]], [4, V.wm]));
    K.fl = w(V.fa, V.fn, V.rx);
    K.wa = w(V.wa, V.wn, V.nul);
  };
  // las baldosas se hornean a la densidad exacta de la pantalla: un téxel, un píxel, sin mezclar tamaños
  function bake() {
    const e = dev.createCommandEncoder();
    gf[43] = biome;
    dev.queue.writeBuffer(B.G, 172, gf, 43, 1);
    for (const [k, s, h] of [
      ['f', 8, Math.sin(PIT)],
      ['w', 4, Math.cos(PIT)],
    ]) {
      const at = ['a', 'n'].map((q) => ({ view: tex(k + q, s * ppu, Math.round(s * ppu * h), 'rgba8unorm', U.tex | U.rt), loadOp: 'clear', storeOp: 'store' })),
        p = e.beginRenderPass({ colorAttachments: at });
      p.setPipeline(k === 'f' ? P.bakeF : P.bakeW);
      p.setBindGroup(0, K.base);
      p.draw(3);
      p.end();
    }
    dev.queue.submit([e.finish()]);
    skins();
  }

  // geometría de muros a partir de la rejilla
  function retNear(at, x, y) {
    const c = x - (x % 11) + 5;
    if (biome === 3) return false;
    for (let i = -2; i <= 2; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(c + i, y + j) === 1)) return false;
    return true;
  }
  let pools = [];
  // recuadro de pantalla que abarca toda el agua a la vista, o nada si no hay
  function shore() {
    let a = 1, b = 1, c = 0, d = 0;
    for (const [i, j] of pools) {
      const p = [raw(i, 0, j), raw(i + 4, 0, j), raw(i, 0, j + 4), raw(i + 4, 0, j + 4)],
        x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])),
        y0 = Math.min(...p.map((q) => q[1])), y1 = Math.max(...p.map((q) => q[1]));
      if (x1 < 0 || y1 < 0 || x0 > 1 || y0 > 1) continue;
      a = Math.min(a, x0); b = Math.min(b, y0); c = Math.max(c, x1); d = Math.max(d, y1);
    }
    // las ondas desvían la mirada unos píxeles: se deja margen
    const x = Math.max(0, Math.floor(a * W) - 16), y = Math.max(0, Math.floor(b * H) - 16);
    return c > a && d > b && [x, y, Math.min(W, Math.ceil(c * W) + 16) - x, Math.min(H, Math.ceil(d * H) + 16) - y];
  }
  function setMap(wall, b, water) {
    maps++;
    dev.queue.writeTexture({ texture: T.wm }, water, { bytesPerRow: N * 2 }, [N * 2, N * 2]);
    still = true;
    if (b !== biome) {
      biome = b;
      bake();
    }
    // dónde hay agua, por bloques de 4×4 casillas: con eso se sabe qué trozo de pantalla necesita reflejo
    pools = [];
    for (let j = 0; j < N; j += 4)
      for (let i = 0; i < N; i += 4) {
        let any = 0;
        for (let y = j * 2; y < j * 2 + 8; y++) for (let x = i * 2; x < i * 2 + 8; x++) any |= water[y * N * 2 + x] > 100;
        if (any) pools.push([i, j]);
      }
    const oc = new Uint8Array(N * N),
      at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 1 : wall[y * N + x]);
    for (let i = 0; i < N * N; i++) oc[i] = wall[i] === 1 ? 255 : wall[i] === 2 ? 130 : 0;
    for (let m = oc, n = N, l = 0; ; l++) {
      dev.queue.writeTexture({ texture: T.occ, mipLevel: l }, m, { bytesPerRow: n }, [n, n]);
      if (n === 1) break;
      const d = new Uint8Array((n * n) / 4);
      n /= 2;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const i = y * 2 * n * 2 + x * 2;
          d[y * n + x] = (m[i] + m[i + 1] + m[i + n * 2] + m[i + n * 2 + 1]) / 4;
        }
      m = d;
    }
    const v = [],
      HT = 1.95;
    colsB = [];
    banB = [];
    nicB = [];
    chaB = [];
    nicL = [];
    staB = [];
    canB = [];
    slaB = [];
    retB = [];
    winB = [];
    const q = (a, b, c, d, n, t) => {
      for (const p of [a, b, c, a, c, d]) v.push(...p, ...n, t);
    };
    const face = (x0, z0, x1, z1, n) => {
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 3; j++) {
          const f = i / 2,
            g = (i + 1) / 2,
            y0 = (HT * j) / 3,
            y1 = (HT * (j + 1)) / 3,
            X = (k) => x0 + (x1 - x0) * k,
            Z = (k) => z0 + (z1 - z0) * k;
          q([X(f), y0, Z(f)], [X(g), y0, Z(g)], [X(g), y1, Z(g)], [X(f), y1, Z(f)], n, 0);
        }
    };
    const hs = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const meds = [],
      win = (x, y) => {
        if (biome === 3 || at(x, y) !== 1 || x % 6 !== 2 || hs(x + 3, y * 7) > 0.62) return false;
        for (let i = -1; i <= 1; i++) for (let j = 0; j <= 3; j++) if ((j === 0) !== (at(x + i, y + j) === 1)) return false;
        for (let i = -4; i <= 4; i++) if ((x + i) % 11 === 5 && retNear(at, x + i, y)) return false;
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
        let near = false;
        for (let j = -2; j <= 2 && !near; j++)
          for (let i = -2; i <= 2; i++)
            if (at(x + i, y + j) !== 1) {
              near = true;
              break;
            }
        if (!near) continue;
        for (let i = 0; i < 2; i++)
          for (let j = 0; j < 2; j++) {
            const a = x + i / 2,
              c = y + j / 2;
            q([a, HT, c], [a + 0.5, HT, c], [a + 0.5, HT, c + 0.5], [a, HT, c + 0.5], [0, 1, 0], 1);
          }
        if (at(x, y + 1) !== 1) {
          face(x, y + 1, x + 1, y + 1, [0, 0, 1]);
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
          const by = (n) => x % 11 >= 5 - n && x % 11 <= 5 + n && retNear(at, x, y);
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
        if (at(x, y - 1) !== 1) face(x + 1, y, x, y, [0, 0, -1]);
        if (at(x + 1, y) !== 1) face(x + 1, y + 1, x + 1, y, [1, 0, 0]);
        if (at(x - 1, y) !== 1) face(x, y, x, y + 1, [-1, 0, 0]);
      }
    // ni alfombras ni lápidas dentro del agua
    const dry = (x, y, a, b) => [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => water[Math.floor((y + j * b * 0.9) * 2) * N * 2 + Math.floor((x + i * a * 0.9) * 2)] < 126));
    slaB = Array.from({ length: slaB.length / 12 }, (_, i) => slaB.slice(i * 12, i * 12 + 12)).filter((s) => s[5] === 15 || dry(...s)).flat();
    wallN = v.length / 7;
    wallB?.destroy();
    wallB = dev.createBuffer({ size: Math.max(28, v.length * 4), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    dev.queue.writeBuffer(wallB, 0, new Float32Array(v));
    fresh = true;
  }
  let still = true, // piso nuevo: el agua empieza quieta
    wk = 0,
    wacc = 0,
    drip = [],
    odd = 0;
  let fresh = true; // piso nuevo: las partículas del anterior se borran
  // cámara
  const FOV = 0.2,
    PIT = Math.asin(0.8125);
  let grid = [0.02, 0.02],
    bo = [0, 0],
    clip = [1, 2],
    off = [0, 0];
  function camera(cx, cz, sh, zoom) {
    const asp = W / H,
      fov = FOV,
      pit = PIT,
      vh = (H / ppu) * zoom;
    const dist = vh / 2 / Math.tan(fov / 2);
    view.h = vh;
    view.w = view.h * asp;
    const gx = view.w / W,
      gz = view.h / H / Math.sin(pit),
      rx = cx + (Math.random() - 0.5) * sh * 0.5,
      rz = cz + (Math.random() - 0.5) * sh * 0.5 + (asp < 1 ? 0.9 : 0.35),
      tx = Math.round(rx / gx) * gx,
      tz = Math.round(rz / gz) * gz,
      ty = 0.4;
    grid = [gx, gz];
    bo = [((Math.round(tx / gx) % 4) + 4) % 4, ((Math.round(tz / gz) % 4) + 4) % 4];
    // lo que sobra al clavar la cámara se devuelve moviendo el lienzo: desplazamiento suave, píxeles quietos
    const ox = -Math.round(((rx - tx) / gx) * css.n) - css.n,
      oy = -Math.round(((rz - tz) / gz) * css.n) - css.n;
    off = [ox / css.d, oy / css.d];
    cv.style.transform = `translate(${off[0]}px,${off[1]}px)`;
    eye = [tx, ty + Math.sin(pit) * dist, tz + Math.cos(pit) * dist];
    const f = [0, -Math.sin(pit), -Math.cos(pit)];
    right = [1, 0, 0];
    up = [0, Math.cos(pit), -Math.sin(pit)];
    const n = dist - 26,
      fa = dist + 34,
      t = 1 / Math.tan(fov / 2),
      A = fa / (n - fa),
      B = (fa * n) / (n - fa),
      d = (v) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    clip = [n, fa];
    const V = [right[0], up[0], -f[0], 0, right[1], up[1], -f[1], 0, right[2], up[2], -f[2], 0, -d(right), -d(up), d(f), 1],
      Pm = [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, A, -1, 0, 0, B, 0];
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += Pm[k * 4 + r] * V[c * 4 + k];
        vp[c * 4 + r] = s;
      }
  }
  // de mundo a la rejilla de píxeles del juego (0..1)
  const raw = (x, y, z) => {
    const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    return [((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w) * 0.5 + 0.5, 0.5 - ((vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w) * 0.5];
  };
  const project = (x, y, z) => {
    const [u, v] = raw(x, y, z);
    return [((u * W * css.n) / css.d + off[0]) / css.w, ((v * H * css.n) / css.d + off[1]) / css.h];
  };
  function unproject(u, v) {
    // rayo de pantalla contra el suelo (y=0.5)
    u = ((u * css.w - off[0]) * css.d) / css.n / W;
    v = ((v * css.h - off[1]) * css.d) / css.n / H;
    const t = Math.tan(FOV / 2),
      a = W / H,
      dx = (u * 2 - 1) * t * a,
      dy = (1 - v * 2) * t,
      pit = PIT,
      d = [dx, -Math.sin(pit) + up[1] * dy, -Math.cos(pit) + up[2] * dy],
      k = (0.5 - eye[1]) / d[1];
    return [eye[0] + d[0] * k, eye[2] + d[2] * k];
  }

  // ── lo que se dibuja cada fotograma se junta primero en un solo búfer
  let dyn = new Float32Array(1 << 18),
    dn = 0;
  const room = (n) => {
      if (dn + n <= dyn.length) return;
      const a = new Float32Array(Math.max(dyn.length * 2, dn + n));
      a.set(dyn);
      dyn = a;
    },
    push = (a, stride) => {
      room(a.length);
      dyn.set(a, dn);
      const r = [dn * 4, a.length / stride];
      dn += a.length;
      return r;
    },
    // solo viaja a la gráfica lo que cabe en cámara, con margen para lo que asoma por alto
    seen = (x, z, cx, cz) => Math.abs(x - cx) < view.w / 2 + 2.4 && Math.abs(z - cz) < view.h / 1.625 + 3,
    herd = (a, cx, cz) => {
      room(a.length);
      const s = dn;
      for (let i = 0; i < a.length; i += 20)
        if (seen(a[i], a[i + 2], cx, cz)) {
          for (let k = 0; k < 20; k++) dyn[dn + k] = a[i + k];
          dn += 20;
        }
      return [s * 4, (dn - s) / 20];
    },
    // el decorado no anda: sus instancias se guardan sin los cuatro números del paso, que aquí van a cero
    near = (b, cx, cz, dim = 1, w = 20) => {
      room((b.length / 16) * w);
      const s = dn;
      for (let i = 0; i < b.length; i += 16)
        if (seen(b[i], b[i + 2], cx, cz)) {
          for (let k = 0; k < w; k++) dyn[dn + k] = k < 16 ? b[i + k] : 0;
          if (dim < 1) for (let k = 8; k < 11; k++) dyn[dn + k] *= dim;
          dn += w;
        }
      return [s * 4, (dn - s) / w];
    };
  // ráfagas de partículas que pide el juego: la gráfica se encarga del resto
  function spawn(a) {
    for (let i = 0; i + 16 <= a.length && pend.length < 256; i += 16) pend.push(a.slice(i, i + 16));
  }

  // pisadas y gotas que pide el juego: el agua hace el resto
  function stir(a) {
    if (a.length && drip.length < 256) drip.push(...a);
  }
  function render(get, t, hud, o) {
    if (biome < 0) return;
    const b = BIO[biome],
      dk = hud[41],
      ecl = hud[45],
      cx = hud[26],
      cz = hud[27],
      low = o.tier > 1,
      far = hud[59] > 0,
      // el agua es parte de las reglas: se dibuja siempre. Lo que se suelta sin potencia es el reflejo, primero un fotograma de cada dos; al otro lado, nunca
      wet = biome !== 2,
      ref = wet && (far || !(o.tier > 1)),
      old = lmo;
    camera(cx, cz, o.shake, o.zoom);
    lmo = [Math.round((cx - LM / 2) / SNAP) * SNAP, Math.round((cz - LM / 2 - 0.5) / SNAP) * SNAP];
    t %= 600;
    // datos del fotograma, en el mismo orden que la estructura Globals
    gf.set(vp, 0);
    gf.set([...eye, t, hud[17], 0, hud[18], dk], 16);
    gf.set([b.amb[0] + 0.012 * dk, b.amb[1] + 0.018 * dk, b.amb[2] + 0.034 * dk, Math.floor(t * 10) / 10], 24);
    gf.set([...b.rim, b.rough, ...b.fog, (1 - dk) * (1 - ecl), ...right, wet + ref, ...up, biome], 28);
    gf.set([...lmo, 1 / LM, clip[1], ...old, 1 / LM, clip[0], ...grid, W, H, ...b.bounce, Math.min(o.dt ?? 0.016, 0.05)], 44);
    gf.set([...b.grade, o.bri || 1.05, ...b.shade, o.fade], 60);
    gi[72] = bo[0];
    gi[73] = bo[1];
    gf[74] = o.tier;
    gf[75] = 0.3 * LM;
    const wv = get(42);
    let n = 0;
    for (let i = 0; i < wv.length && n < 8; i += 6, n++) {
      const [x, z, r, k, s, el] = wv.subarray(i, i + 6),
        c = raw(x, 0, z),
        px = Math.abs(raw(x + 1, 0, z)[0] - c[0]) * W,
        pz = Math.abs(raw(x, 0, z + 1)[1] - c[1]) * H,
        q = r * Math.sqrt(k),
        f = s * (1 - k) * (1 - k);
      gf.set([c[0] * W, c[1] * H, q * px, o.calm ? 0 : f * 7], 76 + n * 4);
      gf.set([el, px / Math.max(pz, 1), 0, 0], 108 + n * 4);
      gf.set([x, z, q, f], 140 + n * 4);
    }
    gf.set([hud[15], hud[0] / hud[1] < 0.35 && !hud[19] ? 1 - hud[0] / hud[1] / 0.35 : 0, hud[19] ? 0.85 : 0, n], 68);
    const steps = wet ? Math.min(2, Math.floor((wacc += Math.min(o.dt ?? 0.016, 0.05) * 60))) : 0;
    wacc = wet ? Math.min(wacc - steps, 1) : 0;
    gf.set([hud[57], hud[58], hud[59], hud[56], 0, Math.min(64, drip.length / 4), 0, 0], 172);
    dev.queue.writeBuffer(B.G, 0, gf);
    if (wet && steps) {
      dev.queue.writeBuffer(B.drip, 0, new Float32Array(drip.slice(0, 256)));
      drip = [];
    }
    if (wet) {
      for (let i = 4; i < 8; i++) gf[i] *= -1;
      gf[176] = 1;
      dev.queue.writeBuffer(B.GR, 0, gf);
    }

    // listas de dibujo
    dn = 0;
    const li = get(34),
      own = dk > 0.01 ? 2 : 1,
      torch = push(li.subarray(0, own * OWN), OWN),
      emit = push(li.subarray(own * OWN), OWN);
    room(nicL.length);
    for (let i = 0; i < nicL.length; i += 8)
      if (Math.abs(nicL[i] - cx) < 15 && Math.abs(nicL[i + 1] - cz) < 14) {
        const k = (1 + Math.sin(t * 12 + i) * 0.08 + Math.sin(t * 29 + i * 3) * 0.05) * (1 - dk) * (1 - ecl);
        dyn.set([nicL[i], nicL[i + 1], nicL[i + 2], 0, nicL[i + 4] * k, nicL[i + 5] * k, nicL[i + 6] * k, 0], dn);
        dn += 8;
        emit[1]++;
      }
    const kin = Array.from({ length: 32 }, (_, i) => [i, herd(get(i), cx, cz)]),
      // en el agua, desde la segunda planta, el héroe no se ve a sí mismo
      odds = [42, herd(get(44), cx, cz)],
      own2 = odds[1][1] ? kin.filter(([i]) => i > 2 || hud[6] < 2) : kin,
      bros = [43, herd(get(45), cx, cz)],
      lily = [44, herd(get(46), cx, cz)],
      col = [20, near(colsB, cx, cz)],
      can = [40, near(canB, cx, cz)],
      nic = [37, near(nicB, cx, cz)],
      ban = [32, near(banB, cx, cz)],
      ret = [41, near(retB, cx, cz)],
      sta = [39, near(staB, cx, cz)],
      cha = [38, near(chaB, cx, cz)],
      slab = push(slaB, 12),
      gr = push(get(33), 12),
      win = near(winB, cx, cz, 1 - Math.max(dk, ecl) * 0.6, 16),
      fx = push(get(32), 16);
    if (dn * 4 > B.dyn.size) buf('dyn', dyn.byteLength, GPUBufferUsage.VERTEX);
    dev.queue.writeBuffer(B.dyn, 0, dyn, 0, dn);

    const e = dev.createCommandEncoder();
    let q = 0;
    if (prof) mk = [];
    const ts = (name) => {
        if (!prof || !stamps || q > 30 || prof.busy) return undefined;
        mk.push(name);
        return { querySet: T.q, beginningOfPassWriteIndex: q++, endOfPassWriteIndex: q++ };
      },
      pass = (name, colors, depth, load) =>
        e.beginRenderPass({
          label: name,
          colorAttachments: colors.map((view) => ({ view, loadOp: load ? 'load' : 'clear', storeOp: 'store', clearValue: [0, 0, 0, name === 'reflejo' ? 0 : 1] })),
          depthStencilAttachment: depth ? (load ? { view: depth, depthReadOnly: true } : { view: depth, depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 1 }) : undefined,
          timestampWrites: ts(name),
        }),
      quads = (p, k, [off, count]) => {
        if (!count) return;
        p.setPipeline(P[k]);
        p.setVertexBuffer(0, B.dyn, off);
        p.draw(4, count);
      },
      figs = (p, k, list) => {
        p.setPipeline(P[k]);
        p.setVertexBuffer(0, B.mesh);
        p.setVertexBuffer(2, B.joint);
        for (const [i, [off, count]] of list)
          if (count) {
            const [first, size] = M[i === 23 ? [23, 33, 34, 35, 36][biome] : biome === 0 && i === 11 ? 45 : biome === 0 && i === 14 ? 46 : i];
            p.setVertexBuffer(1, B.dyn, off);
            p.draw(size, count, first);
          }
      },
      walls = (p, k) => {
        p.setPipeline(P[k]);
        p.setBindGroup(1, K.wa[wk]);
        p.setVertexBuffer(0, wallB);
        p.draw(wallN);
      };

    // 0. partículas
    if (fresh) {
      e.clearBuffer(B.ps);
      fresh = false;
      pend = [];
    }
    let born = 0;
    if (pend.length) {
      const a = new Float32Array(pend.length * 16),
        most = (TOTAL - MOTES) >> 1;
      let k = 0;
      for (const s of pend) {
        // chispas y esquirlas: en la gráfica salen casi gratis, así que van a puñados
        const m = Math.min(Math.round(s[3] * (s[8] === 1 || s[8] === 5 ? (hi ? 4 : TOTAL > 5000 ? 2.5 : 1.4) : 1)), most - born);
        if (m < 1) break;
        a.set(s, k * 16);
        a[k * 16 + 3] = m;
        a[k++ * 16 + 11] = born;
        born += m;
      }
      dev.queue.writeBuffer(B.em, 0, a);
      dev.queue.writeBuffer(B.S, 0, new Uint32Array([head, born, k, MOTES, TOTAL, 0, 0, 0]));
      head = (head + born) % (TOTAL - MOTES);
      pend = [];
    } else dev.queue.writeBuffer(B.S, 0, new Uint32Array([head, 0, 0, MOTES, TOTAL, 0, 0, 0]));
    {
      const p = e.beginComputePass({ label: 'sim', timestampWrites: ts('sim') });
      p.setBindGroup(0, K.base);
      p.setBindGroup(1, K.sim);
      if (born) {
        p.setPipeline(P.spawn);
        p.dispatchWorkgroups(Math.ceil(born / 64));
      }
      p.setPipeline(P.fly);
      p.dispatchWorkgroups(Math.ceil(TOTAL / 64));
      p.end();
    }

    // el agua avanza a pasos fijos: igual a 60 que a 120 imágenes por segundo
    if (still) {
      for (const k of ['h0', 'h1']) e.beginRenderPass({ colorAttachments: [{ view: V[k], loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }).end();
      still = false;
    }
    if (steps) {
      const p = e.beginComputePass({ label: 'agua', timestampWrites: ts('agua') });
      p.setBindGroup(0, K.base);
      p.setPipeline(P.swell);
      for (let i = 0; i < steps; i++) {
        p.setBindGroup(1, K.water[wk]);
        p.dispatchWorkgroups(32, 32);
        wk ^= 1;
      }
      p.end();
    }

    // 1. todo lo que no es la antorcha del héroe va a las cascadas: el coste no depende de cuántas luces haya
    if (!low || tick++ & 1) {
      const w = RN / 8;
      let p = e.beginComputePass({ label: 'rcwall', timestampWrites: ts('emisores') });
      p.setBindGroup(0, K.base);
      p.setPipeline(P.rcwall);
      p.setBindGroup(1, K.wall);
      p.dispatchWorkgroups(w, w);
      p.end();
      if (emit[1]) {
        const r = pass('emit', [V.sc0], null, true);
        r.setBindGroup(0, K.base);
        quads(r, 'emit', emit);
        r.end();
      }
      p = e.beginComputePass({ label: 'cascadas', timestampWrites: ts('cascadas') });
      p.setBindGroup(0, K.base);
      p.setPipeline(P.mip);
      K.mip.forEach((g, i) => {
        p.setBindGroup(1, g);
        p.dispatchWorkgroups(w >> (i + 1) || 1, w >> (i + 1) || 1);
      });
      for (let i = TOP; i >= 0; i--) {
        rcOut = i & 1;
        p.setPipeline(P[`rc${TOP}${i}`]);
        p.setBindGroup(1, K.rc[rcOut]);
        p.dispatchWorkgroups(w, w);
      }
      p.end();
    }
    // la medida vuelve unos fotogramas después, sin parar nunca a la gráfica
    const gauge = luxCb && !luxBusy && ++luxT % 5 === 0 && [...lmo, biome];
    if (gauge) {
      const c = e.beginComputePass({ label: 'medida', timestampWrites: ts('medida') });
      c.setBindGroup(0, K.base);
      c.setBindGroup(1, K.lux[rcOut]);
      c.setPipeline(P.lux);
      c.dispatchWorkgroups(4, 4);
      c.end();
      e.copyBufferToBuffer(B.lux, 0, B.luxr, 0, 4096);
    }
    let p = pass('luz', [V.lm]);
    p.setBindGroup(0, K.base);
    p.setPipeline(P.sum);
    p.setBindGroup(1, K.sum[rcOut]);
    p.draw(3);
    quads(p, 'torch', torch);
    p.end();
    // sombras proyectadas
    p = pass('sombras', [V.sh]);
    if (!(o.tier > 2) && dk < 0.98) {
      p.setBindGroup(0, K.base);
      figs(p, 'shadow', [...kin.filter(([i]) => i > 2 && i < 28 && i !== 15 && i !== 20 && i !== 25), col, can]);
    }
    p.end();
    // reflejo: la misma escena del revés, solo donde puede haber agua
    const sea = ref && (far || !(o.tier > 0) || (odd ^= 1)) && shore();
    if (sea) {
      p = pass('reflejo', [V.rx], V.rd);
      p.setScissorRect(...sea);
      p.setBindGroup(0, K.lit[1]);
      walls(p, 'wallR');
      figs(p, 'meshR', [...own2, odds, lily, col, can, sta, cha, nic, ban, ret]);
      quads(p, 'fx', fx);
      p.end();
    }
    // 2. escena
    p = pass('escena', [V.rt, V.gt], V.dp);
    p.setBindGroup(0, K.lit[0]);
    // de delante atrás: el suelo es lo más caro por píxel y así no se calcula donde lo tapa un muro o una figura
    walls(p, 'wall');
    figs(p, 'mesh', [...kin, bros, lily, col, can, sta, ban, nic, cha, ret]);
    p.setPipeline(P.floor);
    p.setBindGroup(1, K.fl[wk]);
    p.draw(4);
    quads(p, 'ground', slab);
    quads(p, 'ground', gr);
    p.end();
    p = pass('aire', [V.rt], V.dp, true);
    p.setBindGroup(0, K.lit[0]);
    p.setPipeline(P['fog' + (low ? 4 : hi ? 14 : 6)]);
    p.setBindGroup(1, K.depth);
    p.draw(3);
    quads(p, 'fx', win);
    quads(p, 'fx', fx);
    p.setPipeline(P.pts);
    p.setBindGroup(1, K.pts);
    p.draw(4, TOTAL);
    p.end();
    // 3. bloom y composición
    const post = (k, g, view, load) => {
      const r = pass(k, [view], null, load);
      r.setBindGroup(0, K.base);
      r.setBindGroup(1, g);
      r.setPipeline(P[k]);
      r.draw(3);
      r.end();
    };
    for (let i = 0; i < 5; i++) post(i ? 'down' : 'down0', K.down[i], V['b' + i]);
    for (let i = 4; i > 0; i--) post('up', K.up[i - 1], V['b' + (i - 1)], true);
    post(dbgV ? 'dbg' : 'comp', dbgV ? K.dbg[dbgV - 1] : K.comp, ctx.getCurrentTexture().createView());
    const read = prof && stamps && !prof.busy;
    if (read) {
      e.resolveQuerySet(T.q, 0, q, B.q, 0);
      e.copyBufferToBuffer(B.q, 0, B.qr, 0, 256);
    }
    dev.queue.submit([e.finish()]);
    if (gauge) {
      luxBusy = true;
      const at = maps;
      B.luxr.mapAsync(GPUMapMode.READ).then(
        () => {
          if (at === maps) luxCb(gauge[0], gauge[1], LM, new Float32Array(B.luxr.getMappedRange()));
          B.luxr.unmap();
          luxBusy = false;
        },
        () => (luxBusy = false),
      );
    }
    if (read) {
      const names = mk;
      prof.busy = true;
      B.qr.mapAsync(GPUMapMode.READ).then(() => {
        const a = new BigInt64Array(B.qr.getMappedRange()),
          s = {};
        names.forEach((k, i) => (s[k] = (s[k] || 0) + Number(a[i * 2 + 1] - a[i * 2]) / 1e6));
        B.qr.unmap();
        for (const k in s) prof.ms[k] = prof.ms[k] === undefined ? s[k] : prof.ms[k] * 0.9 + s[k] * 0.1;
        prof.busy = false;
      });
    }
  }
  return {
    errors: [],
    // 0 juego · 1 emisores y muros · 2 y 3 las dos últimas cascadas · 4 luz final · 5 normales y siluetas · 6 reflejo · 7 escena sin componer · 8 resplandor
    debug: (n) => (dbgV = n ?? (dbgV + 1) % 9),
    // milisegundos de gráfica por pase, donde el navegador deje medirlos
    profile: (on) => (prof = on ? { ms: {}, busy: false } : null),
    get prof() {
      return prof?.ms;
    },
    fetch: get,
    get dev() {
      return dev;
    },
    // avisa con [x, y, lado, 32×32 luminancias] cada vez que hay una medida nueva de la luz
    gauge: (f) => (luxCb = f),
    init,
    tune,
    resize,
    setMap,
    spawn,
    stir,
    render,
    project,
    unproject,
    get size() {
      return [W, H];
    },
    get info() {
      return { W, H, n: css.n, hi, TOTAL, stamps };
    },
    view,
  };
})();

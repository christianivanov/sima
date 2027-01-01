// Shadeweaver. WebGPU renderer: light solved in compute shaders, particles that live on the GPU, and a fixed palette with dithering.
'use strict';
const GFX = (() => {
  const HOME = new URL('.', document.currentScript.src).href; // the shaders travel with the engine, wherever it is served from
  const LM = 30, // tiles covered by the light map
    SNAP = 1.875, // it moves in whole probe steps, so nothing flickers while walking
    CH = 16, // walls are stored in chunks and only the visible ones are drawn
    STAMPS = 64, // two timestamps per pass
    OWN = 8,
    HDR = 'rgba16float';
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
    N = 64, // tiles per side, a power of two: the game picks it
    game = null, // what each game provides: zones, meshes, palette and decoration
    decor = { props: [], lights: [], slabs: [], beams: [] },
    biome = -1,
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
    maps = 0, // how many maps so far: a reading from the previous one is not valid
    prof = null,
    profBusy = false;
  const T = {}, // textures
    V = {}, // views
    B = {}, // buffers
    L = {}, // bind group layouts
    K = {}, // bind groups
    P = {}, // pipelines
    M = [], // where each mesh starts
    vp = new Float32Array(16),
    view = { w: 14, h: 14 },
    slot = {}; // where each field of Globals lands, read from the shader itself
  let gf, gi;
  // offsets come from the struct in common.wgsl: it is written once, so there are no numbers here to fall out of step
  function globals(src) {
    const S = { f32: [1, 1], vec2f: [2, 2], vec2i: [2, 2], vec3f: [3, 4], vec4f: [4, 4], mat4x4f: [16, 4] },
      body = src.match(/struct Globals \{([^}]*)\}/)[1].replace(/\/\/.*/g, '');
    let n = 0;
    for (const [, k, kind, many] of body.matchAll(/(\w+): (?:array<)?(\w+)(?:, (\d+)>)?/g)) {
      const [size, align] = S[kind];
      n = Math.ceil(n / align) * align;
      slot[k] = n;
      n += size * (many || 1);
    }
    gf = new Float32Array(Math.ceil(n / 4) * 4);
    gi = new Int32Array(gf.buffer);
  }
  const put = (k, v, i = 0) => {
    if (!(k in slot)) throw Error('Shadeweaver: Globals has no ' + k);
    gf.set(v, slot[k] + i * 4);
  };

  // default palette: twelve steps per channel. 32×32×32 colours in a 1024×32 texture
  function flat() {
    const t = new Uint8Array(1024 * 32 * 4),
      step = (v) => Math.round(Math.round((v / 31) * 11) * (255 / 11));
    for (let b = 0; b < 32; b++) for (let g = 0; g < 32; g++) for (let r = 0; r < 32; r++) t.set([step(r), step(g), step(b), 255], (g * 1024 + b * 32 + r) * 4);
    return t;
  }

  // ── resources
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

  // on a bad network a single download can fail: try again before giving up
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
  // ── if the browser loses the GPU (laptop sleep, a driver restart) the engine rebuilds itself:
  // device, map, size and quality. Meanwhile `down` is true and drawing does nothing
  const files = {}, // shaders already downloaded: rebuilding does not depend on the network
    keep = {}, // the last arguments each call was given
    falls = [];
  let down = false;
  const safe = (k, f) => (...a) => {
    keep[k] = a.map((v) => (ArrayBuffer.isView(v) ? v.slice() : v));
    if (!down) return f(...a);
  };
  async function fell(info) {
    if (info.reason === 'destroyed') return;
    down = true;
    const now = performance.now();
    // three losses in a minute is no longer bad luck
    if (falls.push(now) > 2 && now - falls.at(-3) < 6e4) return GFX.onlost?.(info);
    for (let n = 0; n < 6; n++) {
      await new Promise((r) => setTimeout(r, 200 << n));
      try {
        if (!(await init(cv, game))) continue;
        if (keep.tune) tune(...keep.tune);
        if (keep.resize) resize(...keep.resize);
        if (keep.setMap) setMap(...keep.setMap);
        down = false;
        return;
      } catch (e) {
        console.error(e);
      }
    }
    GFX.onlost?.(info);
  }
  async function init(canvas, what) {
    cv = canvas;
    game = what;
    N = game.size || 64;
    if (N & (N - 1) || N < 32 || N > 1024) throw Error('Shadeweaver: the map side must be a power of two from 32 to 1024');
    if (!navigator.gpu) return false;
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) return false;
    stamps = ad.features.has('timestamp-query');
    dev?.destroy(); // starting again, with another game or another map size
    dev = await ad.requestDevice({ requiredFeatures: stamps ? ['timestamp-query'] : [] });
    dev.onuncapturederror = (e) => {
      if (GFX.errors.includes(e.error.message)) return; // one error per frame must not fill the memory
      console.error(e.error.message);
      GFX.errors.push(e.error.message);
    };
    dev.lost.then(fell);
    for (const o of [T, V, B, P]) for (const k in o) delete o[k]; // nothing from the previous device is valid on this one
    W = H = 0;
    biome = -1;
    fresh = true;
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
        t2(8, F | X | C),
        { binding: 9, visibility: F | X | C, sampler: {} },
      ];
    L.base = layout(...base);
    L.lit = layout(...base, t2(4), t2(5), t2(6), t2(7));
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

    const names = ['common', 'lit', 'light', 'sim', 'bake', 'pose', 'scene', 'fx', 'post', 'water', 'tiles', 'dress', 'marks'],
      src = Object.fromEntries(
        await Promise.all(
          names.map(async (n) => {
            const url = game.wgsl?.[n] || `${HOME}wgsl/${n}.wgsl`;
            return [n, (files[url] ??= await (await get(url)).text())];
          }),
        ),
      ),
      _ = ((src.common = src.common.replace('const MAP = 64.', `const MAP = ${N}.`)), globals(src.common)),
      mod = (label, ...p) => dev.createShaderModule({ label, code: p.map((k) => src[k]).join('\n') }),
      S = {
        light: mod('light', 'common', 'light'),
        sim: mod('sim', 'common', 'sim'),
        bake: mod('bake', 'common', 'bake', 'tiles'),
        scene: mod('scene', 'common', 'lit', 'pose', 'scene', 'dress'),
        fx: mod('fx', 'common', 'lit', 'fx', 'marks'),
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
      WALL = [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }] }],
      OVER = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } },
      ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } },
      MAX = { color: { operation: 'max', srcFactor: 'one', dstFactor: 'one' }, alpha: { operation: 'max', srcFactor: 'one', dstFactor: 'one' } },
      KEEP = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
      dep = (w, c = 'less-equal') => ({ format: 'depth24plus', depthWriteEnabled: w, depthCompare: c }),
      ren = (k, m, vs, fs, layout, targets, o = {}) =>
        wait.push(
          dev
            .createRenderPipelineAsync({
              label: k,
              layout,
              vertex: { module: m, entryPoint: vs, buffers: o.b, constants: o.c },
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
    ren('sum', S.light, 'full', 'rcsum', lay(L.base, L.sum), [h, h]);
    ren('torch', S.light, 'torchV', 'torchF', lay(L.base), [{ ...h, blend: ADD }, { ...h, blend: ADD }], { b: [inst(2)] });
    ren('sun', S.light, 'full', 'sunF', lay(L.base), [{ ...h, blend: ADD }, { ...h, blend: ADD }]);
    ren('share', S.light, 'shareV', 'shareF', lay(L.base, L.sum), [{ ...g, blend: ADD }]);
    ren('grain', S.bake, 'full', 'grain', lay(), [{ format: 'r16float' }]);
    com('spawn', S.sim, 'spawn', lay(L.base, L.sim));
    com('fly', S.sim, 'fly', lay(L.base, L.sim));
    com('swell', S.water, 'swell', lay(L.base, L.water));
    ren('bakeF', S.bake, 'full', 'bake', lay(L.base), [g, g], { c: { WALL: 0 } });
    ren('bakeW', S.bake, 'full', 'bake', lay(L.base), [g, g], { c: { WALL: 1 } });
    const shadow = (i) => ren('shadow' + i, S.scene, 'shadowV', 'shadowF', lay(L.base), [{ ...g, writeMask: 1 << i, blend: MAX }], { b: MESH, c: { Q: i } });
    for (const i of [0, 1]) shadow(i);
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
    // only ultra ever uses the last two shadows: they are prepared without making anyone wait
    for (const i of [2, 3]) shadow(i);

    K.lin = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    K.rep = dev.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat' });
    K.wrap = dev.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' });
    buf('G', gf.byteLength, GPUBufferUsage.UNIFORM);
    buf('GR', gf.byteLength, GPUBufferUsage.UNIFORM); // the same world, upside down
    buf('S', 32, GPUBufferUsage.UNIFORM);
    buf('lux', 4096, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    buf('luxr', 4096, GPUBufferUsage.MAP_READ);
    buf('em', 64 * 256, GPUBufferUsage.STORAGE);
    buf('drip', 1024, GPUBufferUsage.UNIFORM);
    buf('dyn', 1 << 20, GPUBufferUsage.VERTEX);
    tex('occ', N, N, 'r8unorm', U.tex | U.cp, Math.log2(N) + 1);
    tex('wm', N * 2, N * 2, 'r8unorm', U.tex | U.cp);
    tex('h0', 256, 256, HDR, U.tex | U.st | U.rt);
    tex('h1', 256, 256, HDR, U.tex | U.st | U.rt);
    K.water = [0, 1].map((k) => grp(L.water, [0, V['h' + k]], [1, V.wm], [2, V['h' + (1 - k)]], [3, B.drip]));
    tex('nul', 1, 1, HDR, U.tex);
    // noise is computed once: from then on each lookup is one read instead of four hashes
    {
      const e = dev.createCommandEncoder(),
        p = e.beginRenderPass({ colorAttachments: [{ view: tex('noise', 256, 256, 'r16float', U.tex | U.rt), loadOp: 'clear', storeOp: 'store' }] });
      p.setPipeline(P.grain);
      p.draw(3);
      p.end();
      dev.queue.submit([e.finish()]);
    }
    tex('sh', 1024, 1024, 'rgba8unorm', U.tex | U.rt);
    tex('lut', 1024, 32, 'rgba8unorm', U.tex | U.cp);
    dev.queue.writeTexture({ texture: T.lut }, (game.palette || flat)(), { bytesPerRow: 4096 }, [1024, 32]);
    // every mesh in a single buffer
    const all = game.models();
    let at = 0;
    all.forEach((m, i) => {
      M[i] = [at / 15, m.length / 15];
      at += m.length;
    });
    const data = new Float32Array(at);
    all.forEach((m, i) => {
      const from = M[i][0] * 15;
      data.set(m, from);
      if (game.warm?.has(i)) for (let k = 10; k < m.length; k += 15) data[from + k] += 100;
    });
    dev.queue.writeBuffer(buf('mesh', data.byteLength, GPUBufferUsage.VERTEX), 0, data);
    // elbows, knees and hips go apart
    const joint = new Float32Array((at / 15) * 4);
    all.forEach((m, i) => joint.set(m.j, M[i][0] * 4));
    dev.queue.writeBuffer(buf('joint', joint.byteLength, GPUBufferUsage.VERTEX), 0, joint);
    K.base = grp(L.base, [0, B.G], [1, K.lin], [2, K.rep], [3, V.occ], [8, V.noise], [9, K.wrap]);
    if (stamps) {
      T.q = dev.createQuerySet({ type: 'timestamp', count: STAMPS });
      buf('q', STAMPS * 8, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC);
      buf('qr', STAMPS * 8, GPUBufferUsage.MAP_READ);
      T.qg = dev.createQuerySet({ type: 'timestamp', count: 2 });
      buf('qg', 16, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC);
      buf('qgr', 16, GPUBufferUsage.MAP_READ);
    }
    tune(hi);
    return dev;
  }
  // fine light for GPUs with room to spare: twice the probes, one more cascade and almost three times the particles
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
    tex('ld', lmN, lmN, HDR, U.tex | U.rt);
    tex('pt', lmN, lmN, 'rgba8unorm', U.tex | U.rt);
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
    K.lit = [B.G, B.GR].map((g) => grp(L.lit, [0, g], [1, K.lin], [2, K.rep], [3, V.occ], [8, V.noise], [9, K.wrap], [4, V.lm], [5, V.sh], [6, V.ld], [7, V.pt]));
    K.share = grp(L.sum, [1, V.ld]);
    spy();
  }
  // automatic quality: 0 is everything and each tier drops some weight, down to top. Feed it the length of each frame and it says when it changes.
  // It looks at the time two out of three frames stay under: a loading hiccup says nothing about the GPU, always running late does
  let gpuMs = 0, // GPU time of the last whole frame measured; 0 if it cannot be known
    gpuT = 0,
    gpuBusy = false;
  function governor(top = 4) {
    let tier = 0,
      run = [],
      cost = [], // GPU time, if known
      slow = 0,
      fine = 0,
      wait = 10, // good windows needed before climbing back
      since = 99;
    const clear = () => ((run = []), (cost = []), (slow = fine = 0)),
      mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
    return {
      get tier() {
        return tier;
      },
      set(t) {
        tier = t;
        wait = 10;
        since = 99;
        clear();
      },
      // ms between frames and, if it can be measured, ms of GPU. When it runs slow but the GPU has time to spare, the processor
      // is to blame: lowering quality would fix nothing and the player would lose it for no reason
      frame(ms, gpu = gpuMs) {
        if (gpu) cost.push(gpu);
        if (run.push(ms) < 50) return false;
        const m = run.sort((a, b) => a - b)[32],
          g = mid(cost) || 0;
        run = [];
        cost = [];
        since++;
        if ((!g || g > 10) && (m > 21 ? tier < top : m > 18.2 && tier < 1)) {
          fine = 0;
          if (++slow < 2) return false;
          // if it had just climbed and could not hold, next time it thinks twice
          if (since < 6) wait = Math.min(wait * 3, 270);
          tier++;
          clear();
          return true;
        }
        slow = 0;
        if ((g ? g > 10 || (m > 17.6 && g > 6) : m > 17.6) || !tier || ++fine < wait) return false;
        tier--;
        since = 0;
        clear();
        return true;
      },
    };
  }
  const spy = () => V.gt && (K.dbg = [V.sc, V.rc0, V.rc1, V.lm, V.gt, V.rx, V.rt, V.b1].map((v) => grp(L.post, [0, v], [1, V.nul], [2, V.nul], [3, V.nul])));
  // n = physical pixels per game pixel. One spare pixel per side is kept for smooth scrolling.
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
    // pixels per tile: a whole even number, chosen to show about 9 tiles of height in landscape and 9 of width in portrait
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
    tex('rx', W, H, HDR, w2); // same resolution as the scene: one pixel of water is one game pixel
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
  // tiles are baked at the exact density of the screen: one texel, one pixel, never mixed sizes
  function bake() {
    const e = dev.createCommandEncoder();
    put('biome', [biome]);
    dev.queue.writeBuffer(B.G, slot.biome * 4, gf, slot.biome, 1);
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

  // wall geometry from the grid
  // ── the sun as a game rule. The CPU answers at once, with the same maths that paints the scene
  let walls0 = null,
    sun0 = null;
  const HIGH = 1.95; // wall height, same as WALL in light.wgsl
  // 1 in full sun, 0 in the shade of a wall, 0.5 behind a column. 0 at night
  function sunlit(x, z) {
    if (!sun0 || !walls0) return 0;
    const len = HIGH * sun0.long,
      n = Math.max(4, Math.ceil(len * 4));
    let open = 1;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * len,
        a = Math.floor(x + sun0.x * t),
        b = Math.floor(z + sun0.z * t);
      if (a < 0 || b < 0 || a >= N || b >= N) break;
      const w = walls0[b * N + a];
      if (w === 1) return 0;
      if (w === 2) open = 0.5;
    }
    return open;
  }
  // where on the floor the shadow of a point at a given height lands
  const shadowOf = (x, z, high) => (sun0 ? [x - sun0.x * high * sun0.long, z - sun0.z * high * sun0.long] : [x, z]);
  const sunAt = (s) => (sun0 = s ? { x: Math.cos(s.from), z: Math.sin(s.from), long: Math.min(s.long, 6) } : null);
  let pools = [];
  // screen rectangle that holds all the water in view, or nothing if there is none
  function shore() {
    let a = 1, b = 1, c = 0, d = 0;
    for (const [i, j] of pools) {
      const p = [raw(i, 0, j), raw(i + 4, 0, j), raw(i, 0, j + 4), raw(i + 4, 0, j + 4)],
        x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])),
        y0 = Math.min(...p.map((q) => q[1])), y1 = Math.max(...p.map((q) => q[1]));
      if (x1 < 0 || y1 < 0 || x0 > 1 || y0 > 1) continue;
      a = Math.min(a, x0); b = Math.min(b, y0); c = Math.max(c, x1); d = Math.max(d, y1);
    }
    // waves bend the view by a few pixels: leave a margin
    const x = Math.max(0, Math.floor(a * W) - 16), y = Math.max(0, Math.floor(b * H) - 16);
    return c > a && d > b && [x, y, Math.min(W, Math.ceil(c * W) + 16) - x, Math.min(H, Math.ceil(d * H) + 16) - y];
  }
  // walls go in chunks, and each chunk is built the first time it comes into view: a huge map loads almost as fast
  // as a small one. Per vertex, three numbers of position and, in four bytes, the normal and whether it is the top face
  const chunks = new Map(),
    wv = new Float32Array(CH * CH * 168 * 4),
    wb = new Int8Array(wv.buffer);
  const solid = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 1 : walls0[y * N + x]) === 1;
  function chunk(i, j) {
    const key = j * 64 + i;
    let c = chunks.get(key);
    if (c) return c;
    let n = 0;
    const put = (p, m) => {
        wv.set(p, n * 4);
        wb.set(m, n++ * 16 + 12);
      },
      quad = (a, b, c, d, m) => {
        for (const p of [a, b, c, a, c, d]) put(p, m);
      },
      face = (x0, z0, x1, z1, m) => {
        for (let i = 0; i < 2; i++)
          for (let j = 0; j < 3; j++) {
            const xa = x0 + ((x1 - x0) * i) / 2,
              xb = x0 + ((x1 - x0) * (i + 1)) / 2,
              za = z0 + ((z1 - z0) * i) / 2,
              zb = z0 + ((z1 - z0) * (i + 1)) / 2,
              y0 = (HIGH * j) / 3,
              y1 = (HIGH * (j + 1)) / 3;
            quad([xa, y0, za], [xb, y0, zb], [xb, y1, zb], [xa, y1, za], m);
          }
      },
      // whatever is more than two tiles away from open space is never seen
      shown = (x, y) => {
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (!solid(x + i, y + j)) return true;
        return false;
      };
    for (let y = j * CH; y < j * CH + CH; y++)
      for (let x = i * CH; x < i * CH + CH; x++) {
        if (!solid(x, y) || !shown(x, y)) continue;
        for (let a = x; a < x + 1; a += 0.5) for (let c = y; c < y + 1; c += 0.5) quad([a, HIGH, c], [a + 0.5, HIGH, c], [a + 0.5, HIGH, c + 0.5], [a, HIGH, c + 0.5], [0, 127, 0, 127]);
        if (!solid(x, y + 1)) face(x, y + 1, x + 1, y + 1, [0, 0, 127, 0]);
        if (!solid(x, y - 1)) face(x + 1, y, x, y, [0, 0, -127, 0]);
        if (!solid(x + 1, y)) face(x + 1, y + 1, x + 1, y, [127, 0, 0, 0]);
        if (!solid(x - 1, y)) face(x, y, x, y + 1, [-127, 0, 0, 0]);
      }
    c = { n, b: null };
    if (n) {
      c.b = dev.createBuffer({ label: 'walls', size: n * 16, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      dev.queue.writeBuffer(c.b, 0, wv, 0, n * 4);
    }
    chunks.set(key, c);
    return c;
  }
  function setMap(wall, b, water) {
    if (!game.zones[b]) throw Error(`Shadeweaver: there is no zone ${b}, the game defines ${game.zones.length}`);
    maps++;
    foci = [];
    walls0 = wall.slice();
    dev.queue.writeTexture({ texture: T.wm }, water, { bytesPerRow: N * 2 }, [N * 2, N * 2]);
    still = true;
    if (b !== biome) {
      biome = b;
      bake();
    }
    // where there is water, in blocks of 4×4 tiles: this tells which part of the screen needs a reflection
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
    for (const c of chunks.values()) c.b?.destroy();
    chunks.clear();
    decor = { props: [], lights: [], slabs: [], beams: [], ...game.dress?.({ at, zone: biome, water, N }) };
    fresh = true;
  }
  let still = true, // new map: the water starts still
    wk = 0,
    wacc = 0,
    drip = [],
    odd = 0;
  let fresh = true; // new map: particles from the previous one are cleared
  // camera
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
    // what is left over when the camera snaps is given back by moving the canvas: smooth scrolling, steady pixels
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
  // from world to the grid of game pixels (0..1)
  const raw = (x, y, z) => {
    const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    return [((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w) * 0.5 + 0.5, 0.5 - ((vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w) * 0.5];
  };
  const project = (x, y, z) => {
    const [u, v] = raw(x, y, z);
    return [((u * W * css.n) / css.d + off[0]) / css.w, ((v * H * css.n) / css.d + off[1]) / css.h];
  };
  function unproject(u, v) {
    // ray from the screen to the floor (y=0.5)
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

  // ── everything drawn in a frame is first gathered in a single buffer
  let dyn = new Float32Array(1 << 18),
    dn = 0,
    reach = 0; // with a low sun, someone off screen can still throw a shadow into view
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
    // only what fits in the camera travels to the GPU, with a margin for what sticks out above
    seen = (x, z, cx, cz) => Math.abs(x - cx) < view.w / 2 + 2.4 + reach && Math.abs(z - cz) < view.h / 1.625 + 3 + reach,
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
    // decoration does not walk: its instances are stored without the four step numbers, set to zero here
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
  // particle bursts the game asks for: the GPU handles the rest
  function spawn(a) {
    for (let i = 0; i + 16 <= a.length && pend.length < 256; i += 16) pend.push(a.slice(i, i + 16));
  }

  // the strongest lights in view earn a shadow. They come and go gradually: a shadow that pops is more visible than one that is missing
  let foci = [];
  const same = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.9;
  const glow = (a, i) => a[i + 4] * 0.35 + a[i + 5] * 0.45 + a[i + 6] * 0.2;
  function pick(li, own, cx, cz, most, dt) {
    const all = [];
    for (let i = own * OWN; i < li.length; i += OWN) {
      const y = glow(li, i);
      if (li[i + 2] > 2.2 && y * li[i + 2] > 1.2 && seen(li[i], li[i + 1], cx, cz)) all.push({ x: li[i], z: li[i + 1], r: li[i + 2], y });
    }
    // whoever already has a shadow defends it: two similar flames that flicker do not steal it from each other
    for (const a of all) a.w = a.y * a.r * (foci.some((f) => same(a, f)) ? 1.35 : 1);
    all.sort((a, b) => b.w - a.w);
    const top = all.slice(0, most);
    foci = foci.filter((f) => {
      const i = top.findIndex((a) => same(a, f));
      if (i >= 0) Object.assign(f, top.splice(i, 1)[0]);
      f.k = Math.min(1, f.k + (i >= 0 ? 7 : -9) * dt);
      return f.k > 0;
    });
    // a new focus waits until the one losing its place has faded out
    for (const a of top) if (foci.length < most) foci.push({ ...a, k: Math.min(1, 7 * dt) });
    gf.fill(0, slot.sl, slot.sl + 16);
    put('sl', [gf[slot.hero], gf[slot.hero + 2], li[2] || 0, (own > 0 && glow(li, 0)) + (own > 1 && glow(li, OWN)) || 0]);
    foci.forEach((f, i) => put('sl', [f.x, f.z, f.r, f.y * f.k], i + 1));
    // the shadow map only covers what is in view, and moves texel by texel so edges do not shimmer
    const span = Math.ceil(Math.max(view.w, view.h / Math.sin(PIT)) / 2) * 2 + 3,
      step = span / 1024;
    put('shr', [Math.round((cx - span / 2) / step) * step, Math.round((cz - span / 2) / step) * step, 1 / span, 0]);
  }
  // footsteps and drips the game asks for: the water does the rest
  function stir(a) {
    if (a.length && drip.length < 256) drip.push(...a);
  }
  /* One frame. The game describes what there is and the engine decides how to draw it:
     hero, at    [x, z] of whoever carries the light and of what the camera looks at
     figures     [{ mesh, data, cast, self, scene, mirror }]: data holds instances of 20 numbers; cast, throws a shadow (yes by default);
                 self, carries the light, so that light gives it no shadow; scene and mirror, visible in the room and in the water (yes by default)
     lights      [x, z, radius, 0, r, g, b, 0]…; the first `carried` ones belong to the hero
     ground, air, waves   what is painted on the floor, what floats, and the shock waves
     dark, snuff          0..1: pitch black, and decoration candles put out
     hurt, low, gray      0..1: blow taken, little life left and colour lost
     sun         { from: heading it comes from, long: shadow length per unit of height, color, sky: light from the sky }; without it, it is night
     tide        [x, z, radius, inside] of the upside-down world */
  const NONE = new Float32Array(0),
    HERE = [0, 0, 0, 0];
  function render(sc, t, o) {
    if (down || biome < 0) return;
    o = { zoom: 1, shake: 0, fade: 1, tier: 0, ...o };
    const b = game.zones[biome],
      dk = sc.dark || 0,
      ecl = sc.snuff || 0,
      [cx, cz] = sc.at || sc.hero,
      tide = sc.tide || HERE,
      lights = sc.lights || NONE,
      own = sc.carried ?? 1,
      sun = sc.sun,
      low = o.tier > 1,
      far = tide[2] > 0,
      // water is part of the rules, so it is always drawn. What goes first on a slow GPU is the reflection, one frame out of two to begin with; on the other side, never
      wet = !b.dry,
      ref = wet && (far || !(o.tier > 1)),
      old = lmo;
    camera(cx, cz, o.shake, o.zoom);
    lmo = [Math.round((cx - LM / 2) / SNAP) * SNAP, Math.round((cz - LM / 2 - 0.5) / SNAP) * SNAP];
    t %= 600;
    const step = Math.min(o.dt ?? 0.016, 0.05);
    put('vp', vp);
    put('eye', eye);
    put('t', [t]);
    put('hero', [sc.hero[0], 0, sc.hero[1]]);
    put('dark', [dk]);
    put('amb', [0.012, 0.018, 0.034].map((n, i) => b.amb[i] + n * dk + (sun?.sky?.[i] || 0)));
    put('tq', [Math.floor(t * 10) / 10]);
    put('rim', b.rim);
    put('rough', [b.rough]);
    put('fog', b.fog);
    put('warm', [(1 - dk) * (1 - ecl)]);
    put('right', right);
    put('wet', [wet + ref]);
    put('up', up);
    put('biome', [biome]);
    put('lmr', [...lmo, 1 / LM, clip[1]]);
    put('old', [...old, 1 / LM, clip[0]]);
    put('px', grid);
    put('air', b.air || [0.1, 0.5]);
    sunAt(sun);
    reach = sun0 ? sun0.long * 1.7 : 0;
    put('sun', sun0 ? [sun0.x, sun0.z, sun0.long, 1] : [0, 0, 0, 0]);
    put('sunc', sun ? [...sun.color, sun.color[0] * 0.35 + sun.color[1] * 0.45 + sun.color[2] * 0.2] : [0, 0, 0, 0]);
    put('res', [W, H]);
    put('bounce', b.bounce);
    put('dt', [step]);
    put('grade', b.grade);
    put('bri', [o.bri || 1.05]);
    put('shade', b.shade);
    put('fade', [o.fade]);
    gi.set(bo, slot.bo);
    put('tier', [o.tier]);
    put('fogk', [0.3 * LM]);
    const wv = sc.waves || NONE;
    let n = 0;
    for (let i = 0; i < wv.length && n < 8; i += 6, n++) {
      const [x, z, r, k, s, el] = wv.subarray(i, i + 6),
        c = raw(x, 0, z),
        px = Math.abs(raw(x + 1, 0, z)[0] - c[0]) * W,
        pz = Math.abs(raw(x, 0, z + 1)[1] - c[1]) * H,
        q = r * Math.sqrt(k),
        f = s * (1 - k) * (1 - k);
      put('wv', [c[0] * W, c[1] * H, q * px, o.calm ? 0 : f * 7], n);
      put('we', [el, px / Math.max(pz, 1), 0, 0], n);
      put('ww', [x, z, q, f], n);
    }
    put('post', [sc.hurt || 0, sc.low || 0, sc.gray || 0, n]);
    const steps = wet ? Math.min(2, Math.floor((wacc += step * 60))) : 0;
    wacc = wet ? Math.min(wacc - steps, 1) : 0;
    put('oth', tide);
    put('mir', [0, Math.min(64, drip.length / 4), 256 / RN, 0]);
    pick(lights, own, cx, cz, o.tier > 0 ? 0 : hi && P.shadow2 && P.shadow3 ? 3 : 1, step);
    dev.queue.writeBuffer(B.G, 0, gf);
    if (wet && steps) {
      dev.queue.writeBuffer(B.drip, 0, new Float32Array(drip.slice(0, 256)));
      drip = [];
    }
    if (wet) {
      for (let i = 4; i < 8; i++) gf[slot.vp + i] *= -1;
      put('mir', [1]);
      dev.queue.writeBuffer(B.GR, 0, gf);
    }

    // draw lists
    dn = 0;
    const torch = push(lights.subarray(0, own * OWN), OWN),
      emit = push(lights.subarray(own * OWN), OWN),
      nicL = decor.lights;
    room(nicL.length);
    for (let i = 0; i < nicL.length; i += 8)
      if (Math.abs(nicL[i] - cx) < 15 && Math.abs(nicL[i + 1] - cz) < 14) {
        const k = (1 + Math.sin(t * 12 + i) * 0.08 + Math.sin(t * 29 + i * 3) * 0.05) * (1 - dk) * (1 - ecl);
        dyn.set([nicL[i], nicL[i + 1], nicL[i + 2], 0, nicL[i + 4] * k, nicL[i + 5] * k, nicL[i + 6] * k, 0], dn);
        dn += 8;
        emit[1]++;
      }
    const cull = (list, f) => list.map((a) => ({ ...a, at: f(a.data, cx, cz) })).filter((a) => a.at[1]),
      figures = cull(sc.figures || [], herd),
      props = cull(decor.props, near),
      slab = push(decor.slabs, 12),
      gr = push(sc.ground || NONE, 12),
      win = near(decor.beams, cx, cz, 1 - Math.max(dk, ecl) * 0.6, 16),
      fx = push(sc.air || NONE, 16);
    if (dn * 4 > B.dyn.size) buf('dyn', dyn.byteLength, GPUBufferUsage.VERTEX);
    dev.queue.writeBuffer(B.dyn, 0, dyn, 0, dn);

    const e = dev.createCommandEncoder();
    let q = 0;
    if (prof) mk = [];
    // one frame out of seven is timed whole, from the first pass to the last: that is what the governor looks at
    const clock = stamps && !prof && !gpuBusy && ++gpuT % 7 === 0;
    const ts = (name) => {
        if (!prof || !stamps || q > STAMPS - 2 || profBusy) return undefined;
        mk.push(name);
        return { querySet: T.q, beginningOfPassWriteIndex: q++, endOfPassWriteIndex: q++ };
      },
      pass = (name, colors, depth, load) =>
        e.beginRenderPass({
          label: name,
          colorAttachments: colors.map((view) => ({ view, loadOp: load ? 'load' : 'clear', storeOp: 'store', clearValue: [0, 0, 0, /reflection|shadows|share/.test(name) ? 0 : 1] })),
          depthStencilAttachment: depth ? (load ? { view: depth, depthReadOnly: true } : { view: depth, depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 1 }) : undefined,
          timestampWrites: clock && (name === 'comp' || name === 'dbg') ? { querySet: T.qg, endOfPassWriteIndex: 1 } : ts(name),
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
        for (const a of list) {
          const [first, size] = M[a.mesh];
          p.setVertexBuffer(1, B.dyn, a.at[0]);
          p.draw(size, a.at[1], first);
        }
      },
      walls = (p, k) => {
        p.setPipeline(P[k]);
        p.setBindGroup(1, K.wa[wk]);
        const a = view.w / 2 + 3,
          b = view.h / 1.625 + 4,
          end = N / CH - 1;
        for (let j = Math.max(0, Math.floor((cz - b) / CH)); j <= Math.min(end, Math.floor((cz + b) / CH)); j++)
          for (let i = Math.max(0, Math.floor((cx - a) / CH)); i <= Math.min(end, Math.floor((cx + a) / CH)); i++) {
            const c = chunk(i, j);
            if (!c.n) continue;
            p.setVertexBuffer(0, c.b);
            p.draw(c.n);
          }
      };

    // 0. particles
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
        // sparks and shards: almost free on the GPU, so they come in handfuls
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
      const p = e.beginComputePass({ label: 'sim', timestampWrites: clock ? { querySet: T.qg, beginningOfPassWriteIndex: 0 } : ts('sim') });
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

    // water advances in fixed steps: the same at 60 as at 120 frames per second
    if (still) {
      for (const k of ['h0', 'h1']) e.beginRenderPass({ colorAttachments: [{ view: V[k], loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }).end();
      still = false;
    }
    if (steps) {
      const p = e.beginComputePass({ label: 'water', timestampWrites: ts('water') });
      p.setBindGroup(0, K.base);
      p.setPipeline(P.swell);
      for (let i = 0; i < steps; i++) {
        p.setBindGroup(1, K.water[wk]);
        p.dispatchWorkgroups(32, 32);
        wk ^= 1;
      }
      p.end();
    }

    // 1. everything except the hero's torch goes to the cascades: the cost does not depend on how many lights there are
    if (!low || tick++ & 1) {
      const w = RN / 8;
      let p = e.beginComputePass({ label: 'rcwall', timestampWrites: ts('emitters') });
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
      p = e.beginComputePass({ label: 'cascades', timestampWrites: ts('cascades') });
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
    // the reading comes back a few frames later, without ever stalling the GPU
    const gauge = luxCb && !luxBusy && ++luxT % 5 === 0 && [...lmo, biome];
    if (gauge) {
      const c = e.beginComputePass({ label: 'readback', timestampWrites: ts('readback') });
      c.setBindGroup(0, K.base);
      c.setBindGroup(1, K.lux[rcOut]);
      c.setPipeline(P.lux);
      c.dispatchWorkgroups(4, 4);
      c.end();
      e.copyBufferToBuffer(B.lux, 0, B.luxr, 0, 4096);
    }
    let p = pass('light', [V.lm, V.ld]);
    p.setBindGroup(0, K.base);
    p.setPipeline(P.sum);
    p.setBindGroup(1, K.sum[rcOut]);
    p.draw(3);
    if (sun) {
      p.setPipeline(P.sun);
      p.draw(3);
    }
    quads(p, 'torch', torch);
    p.end();
    p = pass('share', [V.pt]);
    // without shadows it is enough to clear the shares: nobody gets to look at the map
    const shade = !(o.tier > 2) && dk < 0.98;
    if (shade) {
      p.setBindGroup(0, K.base);
      p.setBindGroup(1, K.share);
      p.setPipeline(P.share);
      p.draw(4, 1 + foci.length);
    }
    p.end();
    // projected shadows
    if (shade) {
      p = pass('shadows', [V.sh]);
      p.setBindGroup(0, K.base);
      // the hero carries the torch, so only the other lights give them a shadow
      const cast = [...figures, ...props].filter((a) => a.cast !== false);
      for (let k = 0; k <= foci.length; k++) figs(p, 'shadow' + k, k ? cast : sun ? cast : cast.filter((a) => !a.self));
      p.end();
    }
    // reflection: the same scene upside down, only where there may be water
    const sea = ref && (far || !(o.tier > 0) || (odd ^= 1)) && shore();
    if (sea) {
      p = pass('reflection', [V.rx], V.rd);
      p.setScissorRect(...sea);
      p.setBindGroup(0, K.lit[1]);
      walls(p, 'wallR');
      figs(p, 'meshR', [...figures, ...props].filter((a) => a.mirror !== false));
      quads(p, 'fx', fx);
      p.end();
    }
    // 2. scene
    p = pass('scene', [V.rt, V.gt], V.dp);
    p.setBindGroup(0, K.lit[0]);
    // front to back: the floor is the most expensive per pixel, and this way it is skipped where a wall or a figure covers it
    walls(p, 'wall');
    figs(p, 'mesh', [...figures, ...props].filter((a) => a.scene !== false));
    p.setPipeline(P.floor);
    p.setBindGroup(1, K.fl[wk]);
    p.draw(4);
    quads(p, 'ground', slab);
    quads(p, 'ground', gr);
    p.end();
    p = pass('air', [V.rt], V.dp, true);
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
    // 3. bloom and final composition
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
    const read = prof && stamps && !profBusy;
    if (read) {
      e.resolveQuerySet(T.q, 0, q, B.q, 0);
      e.copyBufferToBuffer(B.q, 0, B.qr, 0, q * 8);
    }
    if (clock) {
      e.resolveQuerySet(T.qg, 0, 2, B.qg, 0);
      e.copyBufferToBuffer(B.qg, 0, B.qgr, 0, 16);
    }
    dev.queue.submit([e.finish()]);
    if (clock) {
      gpuBusy = true;
      B.qgr.mapAsync(GPUMapMode.READ).then(
        () => {
          const a = new BigInt64Array(B.qgr.getMappedRange()),
            ms = Number(a[1] - a[0]) / 1e6;
          B.qgr.unmap();
          if (ms > 0 && ms < 1000) gpuMs = ms; // some drivers return timestamps that make no sense
          gpuBusy = false;
        },
        () => (gpuBusy = false),
      );
    }
    if (gauge) {
      luxBusy = true;
      const at = maps;
      B.luxr.mapAsync(GPUMapMode.READ).then(
        () => {
          if (at === maps) luxCb?.(gauge[0], gauge[1], LM, new Float32Array(B.luxr.getMappedRange()));
          B.luxr.unmap();
          luxBusy = false;
        },
        () => (luxBusy = false),
      );
    }
    if (read) {
      const names = mk,
        to = prof.ms;
      profBusy = true;
      B.qr.mapAsync(GPUMapMode.READ).then(() => {
        const a = new BigInt64Array(B.qr.getMappedRange()),
          s = {};
        names.forEach((k, i) => (s[k] = (s[k] || 0) + Number(a[i * 2 + 1] - a[i * 2]) / 1e6));
        B.qr.unmap();
        gpuMs = Object.values(s).reduce((x, y) => x + y, 0) || gpuMs;
        for (const k in s) to[k] = to[k] === undefined ? s[k] : to[k] * 0.9 + s[k] * 0.1;
        profBusy = false;
      }, () => (profBusy = false));
    }
  }
  return {
    errors: [],
    // 0 game · 1 emitters and walls · 2 and 3 the last two cascades · 4 final light · 5 normals and silhouettes · 6 reflection · 7 raw scene · 8 glow
    debug: (n) => (dbgV = n ?? (dbgV + 1) % 9),
    // GPU milliseconds per pass, where the browser allows measuring them
    profile: (on) => (prof = on ? { ms: {} } : null),
    get prof() {
      return prof?.ms;
    },
    // GPU milliseconds of a whole frame, always measured; 0 if the browser does not allow it
    get gpuMs() {
      return gpuMs;
    },
    fetch: get,
    get dev() {
      return dev;
    },
    // called with [x, z, side, 32×32 luminances] every time there is a new light reading
    gauge: (f) => (luxCb = f),
    governor,
    // the sun: set it before drawing (render does it too), ask whether it reaches a point and where a shadow lands
    sunAt,
    sunlit,
    shadowOf,
    init,
    tune: safe('tune', tune),
    resize: safe('resize', resize),
    setMap: safe('setMap', setMap),
    // true while rebuilding after losing the GPU: a good moment to hold the game. If it cannot recover, it calls onlost
    get down() {
      return down;
    },
    onlost: null,
    spawn,
    stir,
    render,
    project,
    unproject,
    get size() {
      return [W, H];
    },
    // fires that are casting a shadow right now, with k from 0 to 1 as they come and go
    get foci() {
      return foci;
    },
    get info() {
      return { W, H, n: css.n, hi, TOTAL, stamps };
    },
    view,
  };
})();

// La intro: cinco cuadros esculpidos a la luz de una vela (stage/opening.wgsl), en píxeles gordos y a doce fotogramas por segundo.
'use strict';
const OPENING = (() => {
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
    ss = (a, b, v) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v)),
    // cuánto dura cada cuadro, y qué escultura es
    CUT = [5.2, 5.4, 4.4, 5.4, 5.4],
    CAST = [0, 4, 1, 2, 3],
    // qué suena y cuándo: [cuadro, segundo, sonido]
    CUES = [[0, 0], [1, 0.1], [1, 1.5], [1, 2.9], [2, 0], [2, 2.2], [3, 0], [4, 0.2], [4, 1.1], [4, 2.6]],
    HABIT = [0.31, 0.18, 0.1],
    MINE = [
      [0.2, 0.17, 0.4],
      [0.19, 0.27, 0.16],
      [0.46, 0.05, 0.05],
    ];
  let dev, ub, lut, pipes, ink, ctx, col, geo, sets, W, H;

  // se compila una sola vez, y en segundo plano: el título puede ir adelantándolo
  let ready;
  const load = () => {
    if (dev !== GFX.dev) ready = null; // el motor se rehízo: lo compilado ya no vale
    return (ready ??= (async () => {
      dev = GFX.dev;
      const code = await (await GFX.fetch('stage/opening.wgsl')).text(),
        module = dev.createShaderModule({ label: 'opening', code }),
        make = (entryPoint, targets, constants) =>
          dev.createRenderPipelineAsync({
            label: 'opening ' + entryPoint,
            layout: 'auto',
            vertex: { module, entryPoint: 'vs' },
            fragment: { module, entryPoint, targets, constants },
          }),
        g = { format: 'rgba8unorm' };
      ub = dev.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      lut = dev.createTexture({ size: [1024, 32], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      dev.queue.writeTexture({ texture: lut }, PAL.lut(), { bytesPerRow: 4096 }, [1024, 32]);
      [ink, ...pipes] = await Promise.all([make('ink', [{ format: navigator.gpu.getPreferredCanvasFormat() }]), ...[0, 1, 2, 3, 4].map((S) => make('fs', [g, g], { S }))]);
    })().catch((e) => {
      ready = null;
      throw e;
    }));
  };

  function size(c) {
    const p = Math.max(2, Math.round(Math.min(innerHeight / 176, innerWidth / 132)));
    W = Math.ceil(innerWidth / p);
    H = Math.ceil(innerHeight / p);
    c.width = W;
    c.height = H;
    ctx = c.getContext('webgpu');
    ctx.configure({ device: dev, format: navigator.gpu.getPreferredCanvasFormat(), alphaMode: 'opaque' });
    drop();
    [col, geo] = [0, 1].map(() => dev.createTexture({ size: [W, H], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }));
    const u = { binding: 0, resource: { buffer: ub } },
      group = (p, entries) => dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries });
    sets = [...pipes.map((p) => group(p, [u])), group(ink, [u, ...[col, geo, lut].map((t, i) => ({ binding: i + 1, resource: t.createView() }))])];
  }
  function drop() {
    col?.destroy();
    geo?.destroy();
    col = geo = null;
  }
  function draw(s, t, f, k, habit) {
    dev.queue.writeBuffer(ub, 0, new Float32Array([W, H, t, f, ...k, ...habit, 1]));
    const e = dev.createCommandEncoder(),
      pass = (pipe, set, ...views) => {
        const p = e.beginRenderPass({ colorAttachments: views.map((view) => ({ view, loadOp: 'clear', storeOp: 'store' })) });
        p.setPipeline(pipe);
        p.setBindGroup(0, set);
        p.draw(3);
        p.end();
      };
    pass(pipes[s], sets[s], col.createView(), geo.createView());
    pass(ink, sets[5], ctx.getCurrentTexture().createView());
    dev.queue.submit([e.finish()]);
  }
  // cuatro mandos por cuadro (encendido, mano o apagón, nimbo o mirada) y el fundido, que va por trama
  function mood(s, t) {
    const out = ss(0, 0.35, CUT[s] - t),
      fade = Math.min(ss(0, 0.45, t), out);
    if (s === 1) return [1, ss(2.9, 4.8, t), ss(1.4, 3.1, t), fade];
    if (s === 2) return [t < 2.25 ? 1 - 0.35 * ss(1.4, 2.2, t) : 0, 1 - ss(0.5, 2.2, t), 0, fade];
    if (s === 4) return [ss(0.2, 1, t), 0, ss(1.1, 2.7, t), t < 1 ? fade : out];
    return [1, 0, 0, fade];
  }

  let end = null;
  async function play({ lines, cls, skip, calm, snd }) {
    const box = document.querySelector('#open'),
      c = box.querySelector('canvas'),
      p = box.querySelector('p'),
      h = box.querySelector('h1'),
      b = box.querySelector('button');
    let over,
      id,
      t0 = 0,
      was = -1,
      shot = -1,
      cue = 0;
    const done = new Promise((r) => (over = r)),
      total = CUT.reduce((a, v) => a + v, 0),
      fit = () => size(c),
      key = (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!e.repeat) end?.();
      };
    end = () => {
      end = null;
      cancelAnimationFrame(id);
      removeEventListener('resize', fit);
      removeEventListener('keydown', key, true);
      box.classList.add('out');
      setTimeout(() => {
        box.hidden = true;
        box.classList.remove('out');
        if (!end) drop();
      }, 500);
      over();
    };
    h.hidden = true;
    p.textContent = lines[0]; // si los cuadros aún se están compilando, que haya algo que leer
    b.textContent = skip;
    box.hidden = false;
    addEventListener('keydown', key, true);
    // un toque suelto no se la salta: hay que pulsar el botón, o tocar dos veces
    let last = 0;
    box.onpointerdown = (e) => {
      e.stopPropagation();
      if (e.target === b || performance.now() - last < 400) end?.();
      last = performance.now();
    };
    // si la gráfica no puede con la intro, se entra a jugar sin ella
    try {
      await load();
      if (!end) return done;
      fit();
    } catch (e) {
      console.error(e);
      end?.();
      return done;
    }
    addEventListener('resize', fit);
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
      while (s < 4 && t >= CUT[s]) t -= CUT[s++];
      if (s !== shot) {
        shot = s;
        p.textContent = lines[s];
        p.style.animation = 'none';
        void p.offsetWidth;
        p.style.animation = '';
      }
      while (cue < CUES.length && (CUES[cue][0] < s || (CUES[cue][0] === s && CUES[cue][1] <= t))) snd(cue++);
      draw(CAST[s], calm && s < 2 ? t * 0.4 : t, f, mood(s, t), s === 4 ? MINE[cls] : HABIT);
      if (s === 4 && t > 2.5 && h.hidden) {
        h.hidden = false;
      }
    };
    id = requestAnimationFrame(frame);
    return done;
  }
  return { play, load, stop: () => end?.(), get on() { return !!end; } };
})();

// Bucle principal, controles y HUD.
'use strict';
(async () => {
  const $ = (s) => document.querySelector(s),
    cv = $('#gl'),
    ov = $('#ov'),
    g2 = ov.getContext('2d'),
    fail = (m) => {
      LOAD.done();
      $('#err').hidden = false;
      $('#err').textContent = m;
    };
  let w;
  try {
    // se compila mientras se descarga; si el servidor no declara bien el tipo, se compila después
    const r = fetch('sima.wasm');
    w = (await WebAssembly.instantiateStreaming(r, {}).catch(async () => WebAssembly.instantiate(await (await GFX.fetch('sima.wasm')).arrayBuffer(), {}))).instance.exports;
  } catch (e) {
    console.error(e);
    return fail(TXT.eWasm);
  }
  LOAD(2);
  try {
    const d = await GFX.init(cv);
    if (!d) return fail(TXT.eGl);
    d.lost.then(lost);
    LOAD(2);
  } catch (e) {
    console.error(e);
    return fail(TXT.eGfx + e.message.slice(0, 160));
  }
  const F = (k) => new Float32Array(w.memory.buffer, w.buf(k), w.len(k)),
    str = (n) => new TextDecoder().decode(new Uint8Array(w.memory.buffer, w.out_ptr(), n)),
    data = () => JSON.parse(str(w.ui())),
    code = () => str(w.save());
  const loadCode = (t) => {
    const b = new TextEncoder().encode(t.trim());
    if (b.length < 20) return 0;
    new Uint8Array(w.memory.buffer, w.in_ptr(b.length), b.length).set(b);
    return w.load();
  };
  const LS = {
    get(k) {
      try {
        return localStorage.getItem('sima.' + k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('sima.' + k, v);
      } catch {}
    },
  };
  const opt = Object.assign(
    { auto: matchMedia('(pointer:coarse)').matches, sfx: true, mus: true, shake: true, bars: matchMedia('(pointer:coarse)').matches, q: 0, bri: 1 },
    JSON.parse(LS.get('opt') || '{}'),
  );
  const optset = () => {
    LS.set('opt', JSON.stringify(opt));
    for (const k of ['sfx', 'mus']) SND.set(k, [0, 0.5, 1, 1.6][opt[k] === true ? 2 : +opt[k]]);
    tier = opt.q === 2 ? 3 : 0;
    GFX.tune(opt.q === 3, opt.q === 2);
    size();
  };
  // quién espera cada cinco plantas, en el orden de los textos
  const BOSS = (d) => [4, 1, 2, 3, 0][(d / 5 - 1) % 5];
  let mode = 'title',
    tier = 0,
    dpr = 1,
    VW = 1,
    VH = 1,
    ver = -1,
    time = 0,
    fade = 0,
    last = 0,
    cls = 0,
    hot = null,
    U = null,
    saveT = 0,
    zoomT = 1,
    zoom = 1,
    slowN = 0,
    frames = 0,
    acc = 0;
  ART.predella($('#pred'));
  const setTouch = (t) => document.body.classList.toggle('touch', t);
  setTouch(matchMedia('(pointer:coarse)').matches);
  function size() {
    const tc = document.body.classList.contains('touch');
    for (const [id, a, b] of [
      ['#olife', 66, 52],
      ['#omana', 48, 52],
    ])
      if ($(id).width !== (tc ? a : b)) $(id).width = $(id).height = tc ? a : b;
    VW = innerWidth;
    VH = innerHeight;
    dpr = devicePixelRatio || 1;
    // tamaño del píxel del juego, siempre entero en píxeles físicos para que no baile
    const base = document.body.classList.contains('touch') ? 1.4 : Math.max(1.6, VH / 420);
    const n = Math.max(1, Math.round(dpr * base * [1, 0.75, 1.35, 0.75][opt.q]) + (tier > 3 ? 1 : 0));
    GFX.resize(VW, VH, dpr, n);
    const d = Math.min(devicePixelRatio || 1, 2);
    ov.width = VW * d;
    ov.height = VH * d;
    g2.setTransform(d, 0, 0, d, 0, 0);
    // la talla se escala a saltos: cada píxel suyo ocupa siempre un número entero de píxeles físicos
    const st = 1 / (2 * dpr),
      z = Math.min(1.5, (VW - 8) / 720, Math.max(0.75, VH / 800));
    $('#deck').style.setProperty('--z', Math.max(st, Math.round(z / st) * st * 720 > VW ? Math.floor(z / st) * st : Math.round(z / st) * st));
  }
  addEventListener('resize', () => {
    size();
    if (mode === 'play') frameUp();
  });

  // ── controles
  const keys = {},
    mouse = { x: 0, y: 0, b: 0, on: false },
    btn = {},
    aim = { on: false, x: 0, y: 0 };
  let stick = null;
  const canPlay = () => mode === 'play' && !offer && !F(40)[50] && !UI.isOpen && $('#doors').hidden && $('#dead').hidden;
  addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = e.code;
    if (e.code === 'F2') {
      e.preventDefault();
      GFX.debug();
    }
    if (offer && /^(Digit|Numpad)[1-3]$/.test(k)) {
      boon(+k.slice(-1) - 1);
      return;
    }
    if (mode === 'play' && !e.repeat) {
      const t = { KeyI: 'gear', KeyC: 'gear', KeyG: 'gems', KeyP: 'tree', KeyT: 'tree' }[k];
      if (t) {
        if (UI.isOpen && UI.tab === t) UI.close();
        else openP(t);
        return;
      }
      if (k === 'Tab' || k === 'KeyM') {
        e.preventDefault();
        plan(canPlay() && $('#plan').hidden);
        return;
      }
      if (k === 'Escape' && !$('#plan').hidden) return plan(false);
      if (k === 'Escape') {
        UI.isOpen ? UI.close() : openP('opts');
        return;
      }
      if (k === 'Enter' && !$('#enter').hidden) {
        door();
        return;
      }
    }
    keys[k] = 1;
    if (canPlay() && /Space|Arrow|Tab/.test(k)) {
      e.preventDefault();
      if (document.activeElement !== document.body) document.activeElement.blur();
    }
    SND.start();
  });
  addEventListener('keyup', (e) => {
    keys[e.code] = 0;
  });
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = 0;
    mouse.b = 0;
  });
  addEventListener('contextmenu', (e) => {
    if (!/TEXTAREA/.test(e.target.tagName)) e.preventDefault();
  });
  // los móviles solo dan permiso de audio al levantar el dedo, no al apoyarlo
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(e, () => SND.start(), { capture: true, passive: true });
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch' && !document.body.classList.contains('touch')) setTouch(true);
      else if (e.pointerType === 'mouse' && document.body.classList.contains('touch')) setTouch(false);
    },
    true,
  );
  cv.addEventListener('pointerdown', (e) => {
    if (!canPlay()) return;
    if (e.pointerType === 'mouse') {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.b |= e.button === 2 ? 2 : 1;
      return;
    }
    if (stick) return;
    cv.setPointerCapture(e.pointerId);
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    const s = $('#stick');
    s.hidden = false;
    s.style.left = stick.x + 'px';
    s.style.top = stick.y + 'px';
    s.firstElementChild.style.transform = '';
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.on = true;
    }
    if (stick && e.pointerId === stick.id) {
      let dx = e.clientX - stick.x,
        dy = e.clientY - stick.y;
      const l = Math.hypot(dx, dy),
        m = 46;
      if (l > m * 1.7) {
        stick.x += dx * (1 - (m * 1.7) / l);
        stick.y += dy * (1 - (m * 1.7) / l);
        const s = $('#stick');
        s.style.left = stick.x + 'px';
        s.style.top = stick.y + 'px';
        dx = e.clientX - stick.x;
        dy = e.clientY - stick.y;
      }
      const k = Math.min(1, m / Math.max(1, Math.hypot(dx, dy)));
      dx *= k;
      dy *= k;
      stick.dx = Math.abs(Math.hypot(dx, dy)) < 7 ? 0 : dx / m;
      stick.dy = Math.hypot(dx, dy) < 7 ? 0 : dy / m;
      $('#stick').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
    }
  });
  const upS = (e) => {
    if (e.pointerType === 'mouse') mouse.b &= e.button === 2 ? ~2 : ~1;
    if (stick && e.pointerId === stick.id) {
      stick = null;
      $('#stick').hidden = true;
    }
  };
  addEventListener('pointerup', upS);
  addEventListener('pointercancel', upS);
  const SKB = $('#skills');
  SKB.innerHTML =
    [0, 1, 2, 3, 4, 5]
      .map(
        (k) =>
          `<button data-k="${k}" class="${k ? '' : 'a'}" data-l="${k}"><span></span><i></i>${k === 5 ? '<em></em>' : ''}<em class="key" ${k === 5 ? 'style="left:-2px;right:auto"' : ''}></em></button>`,
      )
      .join('') + '<button data-k="6"><canvas width="60" height="54"></canvas><i></i><em class="key">R</em></button>';
  const SB = [...SKB.children],
    TEN = SB[6].querySelector('canvas');
  SB.forEach((b, k) => {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!canPlay()) return;
      b.setPointerCapture(e.pointerId);
      btn[k] = { id: e.pointerId, x: e.clientX, y: e.clientY };
      b.classList.add('on');
    });
    b.addEventListener('pointermove', (e) => {
      const t = btn[k];
      if (!t || t.id !== e.pointerId || k > 3) return;
      const dx = e.clientX - t.x,
        dy = e.clientY - t.y,
        l = Math.hypot(dx, dy);
      if (l > 16) {
        const m = Math.min(1, l / 70);
        aim.on = k + 1;
        aim.x = (dx / l) * m;
        aim.y = (dy / l) * m;
      } else if (aim.on === k + 1) aim.on = false;
    });
    const u = () => {
      btn[k] = null;
      b.classList.remove('on');
      if (aim.on === k + 1) aim.on = false;
    };
    b.addEventListener('pointerup', u);
    b.addEventListener('pointercancel', u);
  });
  document.querySelectorAll('#nav button').forEach((b) => {
    b.innerHTML = ART.medallion(b.dataset.p);
    b.onclick = () => openP(b.dataset.p);
  });
  const openP = (t) => {
    if (!$('#dead').hidden || F(40)[19]) return;
    release();
    UI.open(t);
  };
  $('#enter').onclick = () => door();
  function release() {
    stick = null;
    $('#stick').hidden = true;
    for (const k in btn) btn[k] = null;
    aim.on = false;
    mouse.b = 0;
    SB.forEach((b) => b.classList.remove('on'));
  }
  function door() {
    release();
    $('#enter').hidden = true;
    save();
    UI.doors();
  }
  let stay = false;
  let pulse = 0;
  function input() {
    if (!canPlay()) {
      w.input(0, 0, 0, 0, 0, 0);
      return;
    }
    let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
      y = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (stick) {
      x = stick.dx;
      y = stick.dy;
    }
    const touch = document.body.classList.contains('touch');
    let b = 0;
    for (let k = 0; k < 7; k++) if (btn[k]) b |= 1 << k;
    if (!touch) b |= mouse.b;
    if (keys.KeyQ) b |= 4;
    if (keys.KeyE) b |= 8;
    if (keys.Space) b |= 16;
    if (keys.KeyF || keys.Digit1) b |= 32;
    if (keys.KeyR) b |= 64;
    const h = F(40);
    if (opt.auto && h[39] > 0) b |= 1;
    let m = 0,
      ax = 0,
      ay = 0;
    if (aim.on) {
      m = 1;
      ax = aim.x;
      ay = aim.y;
    } else if (!touch && mouse.on) {
      // 2: apunta el jugador · 3: el cursor solo orienta y el ataque automático elige
      m = mouse.b || keys.KeyQ || keys.KeyE ? 2 : 3;
      [ax, ay] = GFX.unproject(mouse.x / VW, mouse.y / VH);
    }
    w.input(x, y, ax, ay, m, b);
  }

  // ── HUD
  const mapC = $('#map').getContext('2d'),
    mimg = mapC.createImageData(64, 64),
    put = (e, t) => {
      if (e.textContent !== t) e.textContent = t;
    };
  function minimap(h) {
    const N = 64,
      wl = new Uint8Array(w.memory.buffer, w.wall_ptr(), N * N),
      sn = new Uint8Array(w.memory.buffer, w.seen_ptr(), N * N),
      d = mimg.data,
      px = h[17],
      py = h[18];
    const ox = Math.round(px) - 32,
      oy = Math.round(py) - 32;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const X = x + ox,
          Y = y + oy,
          i = (y * N + x) * 4;
        let a = 0,
          c = 0;
        if (X >= 0 && Y >= 0 && X < N && Y < N && sn[Y * N + X]) {
          const s = wl[Y * N + X];
          c = s ? 205 : 70;
          a = s ? 215 : 150;
        }
        d[i] = c;
        d[i + 1] = c * 0.93;
        d[i + 2] = c * 0.86;
        d[i + 3] = a;
      }
    mapC.putImageData(mimg, 0, 0);
    const ex = h[22] - ox,
      ey = h[23] - oy;
    if (h[21] && sn[(h[23] | 0) * N + (h[22] | 0)]) {
      mapC.fillStyle = '#a9c6d8';
      mapC.fillRect(ex - 2, ey - 2, 4, 4);
    }
    const L = F(39);
    for (let i = 0; i < L.length; i += 6)
      if (L[i + 2] >= 2) {
        mapC.fillStyle = ['', '', '#ffdd55', '#ff8440', '#5fe6c2', '#d48bff'][L[i + 2]];
        mapC.fillRect(L[i] - ox - 1, L[i + 1] - oy - 1, 2, 2);
      }
    mapC.fillStyle = '#fff';
    mapC.beginPath();
    mapC.arc(px - ox, py - oy, 1.8, 0, 7);
    mapC.fill();
  }
  // el plano entero de lo que has pisado: no detiene el juego, se ve a través
  function plan(on) {
    const cvp = $('#plan');
    if (on !== undefined) cvp.hidden = !on;
    if (cvp.hidden) return;
    const N = 64,
      h = F(40),
      wl = new Uint8Array(w.memory.buffer, w.wall_ptr(), N * N),
      sn = new Uint8Array(w.memory.buffer, w.seen_ptr(), N * N),
      wa = new Uint8Array(w.memory.buffer, w.water_ptr(), N * N * 4);
    let a = N, b = N, c = 0, d = 0;
    for (let i = 0; i < N * N; i++)
      if (sn[i]) {
        a = Math.min(a, i % N);
        c = Math.max(c, i % N);
        b = Math.min(b, (i / N) | 0);
        d = Math.max(d, (i / N) | 0);
      }
    const side = Math.max(26, c - a + 3, d - b + 3),
      S = Math.max(2, Math.floor((Math.min(VW * 0.94, VH * 0.72) * Math.min(2, devicePixelRatio)) / side)),
      ox = (a + c + 1 - side) / 2,
      oy = (b + d + 1 - side) / 2,
      g = cvp.getContext('2d'),
      px = (x, y, k, col) => {
        g.fillStyle = col;
        g.fillRect(Math.round((x - ox - k / 2) * S), Math.round((y - oy - k / 2) * S), Math.ceil(k * S), Math.ceil(k * S));
      },
      rhomb = (x, y, k, col) => {
        g.fillStyle = col;
        g.beginPath();
        for (const [i, j] of [[0, -k], [k, 0], [0, k], [-k, 0]]) g.lineTo((x - ox + i) * S, (y - oy + j) * S);
        g.fill();
      };
    if (cvp.width !== side * S) cvp.width = cvp.height = side * S;
    cvp.style.width = cvp.style.height = (side * S) / Math.min(2, devicePixelRatio) + 'px';
    g.clearRect(0, 0, cvp.width, cvp.height);
    for (let y = b; y <= d; y++)
      for (let x = a; x <= c; x++) {
        const i = y * N + x;
        if (!sn[i]) continue;
        px(x + 0.5, y + 0.5, 1, wl[i] ? '#d98a2b' : '#2b2219');
        // el agua honda se marca más: es por donde se cruza
        if (!wl[i])
          for (let k = 0; k < 4; k++) {
            const q = wa[(y * 2 + (k >> 1)) * N * 2 + x * 2 + (k & 1)] / 255;
            if (q > 0.5) px(x + 0.25 + (k & 1) / 2, y + 0.25 + (k >> 1) / 2, 0.5, q > 0.56 ? '#2f8fd0' : '#27455a');
          }
      }
    const L = F(39);
    for (let i = 0; i < L.length; i += 6) if (L[i + 2] >= 2) rhomb(L[i], L[i + 1], 0.6, ['', '', '#ffdd55', '#ff8440', '#5fe6c2', '#d48bff'][L[i + 2]]);
    if (h[21] && sn[(h[23] | 0) * N + (h[22] | 0)]) {
      rhomb(h[22], h[23], 1.5, '#0a0807');
      rhomb(h[22], h[23], 1.1, '#bfe9ff');
    }
    rhomb(h[17], h[18], 1.25, '#0a0807');
    rhomb(h[17], h[18], 0.9, '#fff6d8');
  }
  for (const q of ['#map', '#plan']) $(q).addEventListener('click', () => mode === 'play' && plan($('#plan').hidden));
  // cómo se le hace daño al Matacandelas: se cuenta al acabar su entrada, una vez por partida abierta
  let hint = 0;
  const toast = (t, s, c, h) => {
    const e = $('#toast'),
      d = document.createElement('div');
    if (h) d.className = 'h';
    if (c) d.style.color = c;
    d.append(t);
    if (s) {
      const q = document.createElement('small');
      q.textContent = s;
      d.append(q);
    }
    e.append(d);
    while (e.children.length > 4) e.firstElementChild.remove();
    // lo que tarde en leerse: un nombre se va pronto, dos frases esperan
    const ms = 2300 + Math.max(0, (s || '').length - 24) * 42;
    d.style.setProperty('--ms', ms + 'ms');
    setTimeout(() => d.remove(), ms + 550);
  };
  let hudN = 0,
    busy = 0;
  function hud(h, t) {
    hudN++;
    if (hudN % 3 === 1) {
      ART.orb($('#olife'), h[0] / h[1], h[29] ? 'volt' : 'blood', t);
      ART.orb($('#omana'), h[2] / h[3], 'ice', t + 3);
      ART.tenebrario(TEN, h[40], t, h[42] || h[56]);
      // en agua honda el tenebrario cambia de oficio, y tiene que notarse antes de pulsarlo
      SB[6].classList.toggle('water', !!h[60] && (!!h[56] || (h[40] >= 3 && !h[42])));
      SB[6].classList.toggle('no', h[40] < 3 && !h[42] && !h[56]);
      SB[6].classList.toggle('full', h[40] >= 15);
      document.body.classList.toggle('dark', !!h[42]);
      document.body.classList.toggle('other', !!h[56]);
      if (hint === 1 && !h[50] && h[13] > 0) {
        hint = 2;
        toast(...TXT.tEye, '#8fd0ff');
      }
      if (h[40] >= 7 && !h[50] && !LS.get('ten')) {
        LS.set('ten', 1);
        toast(...TXT.tFirstDark, '#e6cf9a', 1);
      }
    }
    put($('#nlife'), TXT.num(Math.ceil(h[0])));
    put($('#nmana'), TXT.num(Math.floor(h[2])));
    $('#xp').firstElementChild.style.width = h[4] * 100 + '%';
    $('#purge').firstElementChild.style.width = Math.min(100, (h[12] / 0.85) * 100) + '%';
    $('#purge').hidden = h[6] % 5 === 0;
    put($('#floor'), TXT.floor(h[6]));
    put($('#place'), `${TXT.biomes[h[24]]} · ${TXT.level(h[5])}${day ? ' · ' + clock(day.t) : ''}`);
    if (U) {
      for (let k = 0; k < 4; k++) {
        const b = SB[k],
          s = U.slots[k],
          on = s.sk >= 0;
        b.hidden = !on;
        if (on) {
          if (b._s !== s.sk) {
            b._s = s.sk;
            b.firstElementChild.innerHTML = ART.img('s' + s.sk);
            b.style.setProperty('--c', TXT.skc[s.sk]);
          }
          b.classList.toggle('no', !h[29] && h[2] < s.cost);
          b.children[1].style.setProperty('--q', h[31 + k] * 100 + '%');
        }
      }
    }
    if (!SB[4]._s) {
      SB[4]._s = SB[5]._s = 1;
      SB[4].firstElementChild.innerHTML = ART.img('dash');
      SB[5].firstElementChild.innerHTML = ART.img('flask');
      SB[4].style.setProperty('--c', '#c0a26a');
      SB[5].style.setProperty('--c', '#c4343c');
    }
    SB[4].children[1].style.setProperty('--q', h[11] * 100 + '%');
    SB[5].classList.toggle('no', h[10] < 1);
    put(SB[5].querySelector('em'), String(Math.floor(h[10])));
    SB[5].children[1].style.setProperty('--q', (h[10] >= 3 ? 0 : (1 - (h[10] % 1)) * 100) + '%');
    const bo = $('#boss');
    bo.hidden = h[13] < 0;
    if (h[13] >= 0) {
      put(bo.firstElementChild, TXT.boss(h[6], h[14] - 8));
      const [ghost, life, brk] = bo.querySelectorAll('u, i');
      ghost.style.width = life.style.width = h[13] * 100 + '%';
      brk.style.width = (h[47] > 0 ? h[47] : h[46]) * 100 + '%';
      bo.classList.toggle('broken', h[47] > 0);
    }
    const sk = $('#streak');
    sk.hidden = h[48] < 5;
    if (!sk.hidden) {
      put(sk.children[0], String(h[48]));
      put(sk.children[1], TXT.streak);
      sk.children[2].style.width = h[49] * 100 + '%';
    }
    const nt = $('#nav [data-p=tree]'),
      nb = $('#nav [data-p=gear]');
    nt.classList.toggle('dot', h[7] > 0);
    nt.dataset.n = h[7];
    nb.classList.toggle('dot', h[28] >= 26);
    nb.dataset.n = h[28];
    put(
      $('#buffs'),
      [0, 1, 2, 3]
        .filter((k) => h[35 + k] > 0)
        .map((k) => `${TXT.buffs[k][0]} ${Math.ceil(h[35 + k])}s`)
        .join(' · '),
    );
    if (hudN % 8 === 1) {
      minimap(h);
      plan(canPlay() ? undefined : false);
    }
    // fuera de combate y con todo lleno, el cuadro de mando se retira
    if (h[39] > 0 || h[0] < h[1] * 0.98) busy = t;
    $('#deck').classList.toggle('calm', t - busy > 4);
    if (!h[20]) stay = false;
    $('#enter').hidden = !(h[20] && canPlay());
  }
  const RC = ['#b9b0a0', '#8aa5ff', '#ffdd55', '#ff8440', '#5fe6c2', '#d48bff'];
  function overlay(h) {
    g2.clearRect(0, 0, VW, VH);
    if (mode !== 'play') return;
    const B = F(38);
    for (let i = 0; i < B.length; i += 8) {
      const [x, y] = GFX.project(B[i], B[i + 2], B[i + 1]),
        r = B[i + 4],
        W = r === 2 ? 58 : r === 1 ? 40 : 30,
        X = x * VW,
        Y = y * VH;
      if (X < -40 || X > VW + 40) continue;
      g2.fillStyle = '#0009';
      g2.fillRect(X - W / 2 - 1, Y - 1, W + 2, r === 2 ? 7 : 5);
      g2.fillStyle = r === 2 ? '#ffcf4a' : r === 1 ? '#7f9cff' : '#d23a42';
      g2.fillRect(X - W / 2, Y, W * B[i + 3], r === 2 ? 5 : 3);
      if (r === 2 && B[i + 7] > 0) {
        g2.fillStyle = B[i + 7] > 1 ? '#fff6d8' : '#e8894a';
        g2.fillRect(X - W / 2, Y + 7, W * Math.min(1, B[i + 7]), 2);
      }
      if (r === 2) {
        const m = B[i + 5],
          n = TXT.emod.filter((_, k) => (m >> k) & 1).join(', ');
        g2.font = '700 13px "Alegreya Sans",sans-serif';
        g2.textAlign = 'center';
        g2.fillStyle = '#000b';
        g2.fillText(n, X + 1, Y - 5);
        g2.fillStyle = '#ffe08a';
        g2.fillText(n, X, Y - 6);
      }
    }
    if (opt.bars && !h[19] && !h[50]) {
      // vida y maná encima del personaje, para no apartar la vista del combate
      const [x, y] = GFX.project(h[17], 1.95, h[18]),
        W = 56,
        X = Math.round(x * VW - W / 2),
        Y = Math.round(y * VH - 12),
        bar = (o, k, H, a, b) => {
          const q = Math.round(W * Math.max(0, Math.min(1, k)));
          g2.fillStyle = '#160b05';
          g2.fillRect(X - 2, Y + o - 2, W + 4, H + 4);
          g2.fillStyle = '#050404';
          g2.fillRect(X, Y + o, W, H);
          g2.fillStyle = a;
          g2.fillRect(X, Y + o, q, H);
          g2.fillStyle = b;
          g2.fillRect(X, Y + o, q, Math.ceil(H / 3));
        };
      g2.fillStyle = '#8a4c15';
      g2.fillRect(X - 3, Y - 3, W + 6, 15);
      bar(0, h[0] / h[1], 5, h[29] ? '#71499a' : '#a01e1f', h[29] ? '#b48ad6' : '#e0573f');
      bar(7, h[2] / h[3], 2, '#4a8cc4', '#b2ddf2');
    }
    const L = F(39),
      bx = [];
    g2.font = '700 14px "Alegreya Sans",sans-serif';
    g2.textAlign = 'center';
    for (let i = 0; i < L.length; i += 6) {
      const r = L[i + 2];
      if (r === 0 && L[i + 5] > 3.5) continue;
      const [x, y] = GFX.project(L[i], 0.9, L[i + 1]);
      let X = x * VW,
        Y = y * VH;
      const a = L[i + 3],
        nm = L[i + 4];
      let t;
      if (r === 5) t = TXT.tTear[0];
      else if (r === 4) t = a < 11 ? TXT.sk[a][0] : TXT.su[a - 11][0];
      else {
        const s = Math.floor(a / 100),
          q = a % 100;
        t = TXT.item({ slot: s, base: q >= 10 ? 0 : q, u: q >= 10 ? q - 10 : -1, rar: r, nm });
      }
      const W = g2.measureText(t).width + 14;
      for (let k = 0; k < 8 && bx.some((b) => Math.abs(b[0] - X) < (b[2] + W) / 2 && Math.abs(b[1] - Y) < 21); k++) Y -= 21;
      bx.push([X, Y, W]);
      g2.fillStyle = r === 3 ? '#4a1a06ee' : '#0a070bd9';
      g2.fillRect(X - W / 2, Y - 11, W, 20);
      if (r >= 2) {
        g2.strokeStyle = RC[r];
        g2.lineWidth = 1;
        g2.strokeRect(X - W / 2 + 0.5, Y - 10.5, W - 1, 19);
      }
      g2.fillStyle = RC[r];
      g2.fillText(t, X, Y + 4);
    }
    const T = F(35);
    for (let i = 0; i < T.length; i += 6) {
      const k = T[i + 4],
        t = T[i + 5],
        [x, y] = GFX.project(T[i], T[i + 2], T[i + 1]),
        a = Math.min(1, (0.8 - t) * 3),
        pop = k === 1 ? 1 + Math.max(0, 0.18 - t) * 4 : 1;
      const s = (k === 1 ? 25 : k === 9 ? 19 : k > 5 ? 23 : k === 2 ? 21 : 17) * pop;
      g2.globalAlpha = a;
      g2.font = `${Math.round(s * 1.35)}px "Jacquard 12",serif`;
      const tx = k === 8 ? TXT.ambush : k === 7 ? TXT.perfect : k === 6 ? TXT.broken : k === 5 ? TXT.dodged : (k === 3 || k === 4 ? '+' : '') + TXT.num(T[i + 3]);
      g2.fillStyle = '#000';
      g2.fillText(tx, x * VW + 1.5, y * VH + 1.5);
      g2.fillStyle = ['#fff6e6', '#ffd23f', '#ff5a5f', '#7dff9a', '#ff9a5a', '#cfd8ff', '#ffb35a', '#bfe9ff', '#9fc4ff', '#ffc65a'][k];
      g2.fillText(tx, x * VW, y * VH);
    }
    g2.globalAlpha = 1;
    if (h[21] && !h[19]) {
      const [x, y] = GFX.project(h[22], 0.5, h[23]);
      if (x < 0.02 || x > 0.98 || y < 0.03 || y > 0.97) {
        const a = Math.atan2(h[23] - h[18], h[22] - h[17]),
          R = Math.min(VW, VH) * 0.33,
          X = VW / 2 + Math.cos(a) * R,
          Y = VH / 2 + Math.sin(a) * R * 0.92;
        g2.save();
        g2.translate(X, Y);
        g2.rotate(a);
        g2.globalAlpha = 0.75;
        g2.fillStyle = '#c0a26a';
        g2.beginPath();
        g2.moveTo(12, 0);
        g2.lineTo(-7, -7);
        g2.lineTo(-3, 0);
        g2.lineTo(-7, 7);
        g2.fill();
        g2.restore();
      }
    }
  }
  function events() {
    const S = F(36).slice(),
      E = F(37).slice();
    GFX.spawn(F(43));
    GFX.stir(F(47));
    w.flush();
    if (mode !== 'play') return;
    for (let i = 0; i < S.length; i += 4) SND.play(S[i], S[i + 1], S[i + 2], S[i + 3]);
    let re = false;
    for (let i = 0; i < E.length; i += 3) {
      const [k, a, b] = E.subarray(i, i + 3);
      re = true;
      if (k === 7 && a === 12 && !hint) hint = 1;
      if (k === 0) {
        if (b >= 2) {
          const it = data().bag.find((x) => x.id === a);
          if (it) toast(TXT.item(it), it.dd + it.de > 0.02 ? TXT.tUpgrade : '', RC[b]);
        }
      } else if (k === 1) {
        const t = a < 11 ? TXT.sk[a] : TXT.su[a - 11];
        toast(b > 1 ? TXT.tGemUp(t[0], b) : t[0], b > 1 ? '' : (a < 11 ? TXT.tNewSkill : TXT.tNewSup)(t[1]), RC[4]);
      } else if (k === 2)
        toast(
          TXT.tLevel(a),
          TXT.tLinks[a] || TXT.tPoint,
          '#e6cf9a',
          1,
        );
      else if (k === 3) toast(...TXT.tPurged, '', 1);
      else if (k === 4) toast(...TXT.tFull, '#ff7a7a');
      else if (k === 5) {
        if (!F(40)[50]) toast(TXT.tBoss[0], TXT.bossEnd[BOSS(F(40)[6])], RC[2], 1);
        toast(TXT.tBoss[1], '');
      } else if (k === 6) toast(TXT.buffs[a][0], TXT.buffs[a][1], RC[4], 1);
      else if (k === 16) toast(TXT.tPyre[0], TXT.tPyre[1](a), '#ff9a5a');
      else if (k === 17) toast(...TXT.tDawn, '#f8cd72', 1);
      else if ((k === 7 || k === 12) && F(40)[50]) continue;
      else if (k === 7) toast(TXT.boss(F(40)[6], a - 8), TXT.bossQ[a - 8][0], '#ff6b70', 1);
      else if (k === 12) toast(TXT.boss(F(40)[6], a - 8).split(',')[0], TXT.bossQ[a - 8][1], '#ff6b70', 1);
      else if (k === 18) toast(TXT.sign[a - 8][0], TXT.sign[a - 8][1], '#ff9a5a');
      else if (k === 10) toast(TXT.tDark[0], TXT.tDark[1](a), '#a9c6d8', 1);
      else if (k === 13) toast(...TXT.tStreak(a), '#f8cd72', 1);
      else if (k === 11) toast(TXT.tCrash, '', '#f8cd72', 1);
      else if (k === 9) toast(...TXT.tTear, RC[5]);
      else if (k === 19) {
        LS.set('agua', 2);
        toast(TXT.tCross[0], +LS.get('cruces') > 2 ? '' : TXT.tCross[1], '#bfe9ff', 1);
        LS.set('cruces', (+LS.get('cruces') || 0) + 1);
      } else if (k === 20) toast(TXT.tEmerge, '', '#bfe9ff');
      else if (k === 21) toast(...TXT.tDrown, '#ff7a7a', 1);
      else if (k === 22) toast(...TXT.bros[a], '#f8cd72', 1);
      else if (k === 23) toast(...TXT.tNeed(TXT.bros[a][0]), '#9fc4ff');
      else if (k === 8) {
        release();
        save();
        setTimeout(() => {
          if (mode !== 'play' || !F(40)[19]) return;
          const d = F(40)[6];
          $('#deadp').innerHTML = `<i>${TXT.epi[(Math.random() * TXT.epi.length) | 0]}</i><br>${day ? dayEnd(d) : TXT.deadBack(d, Math.floor((d - 1) / 5) * 5 + 1)}`;
          put($('#again'), day ? TXT.dayAgain : TXT.again);
          put($('#share'), TXT.share);
          put($('#home'), TXT.quit);
          $('#share').hidden = $('#home').hidden = !day;
          $('#dead').hidden = false;
        }, 1500);
      }
    }
    if (re) U = data();
  }

  // ── cinemáticas: el núcleo mueve la cámara y los cuerpos; aquí van las bandas y las palabras
  const CI = $('#cine');
  let shown = '',
    law = -1;
  function scene(h) {
    const k = h[50],
      t = h[51],
      d = h[6];
    document.body.classList.toggle('cine', !!k);
    if (!k) {
      if (shown) CI.firstElementChild.innerHTML = shown = '';
      // al acabar el prólogo: en la primera planta, cómo se juega; en las demás, qué hace allí la luz
      if (law === 0) toast(document.body.classList.contains('touch') ? TXT.tMoveTouch : TXT.tMoveKeys, TXT.tGoal);
      else if (law > 0) toast(...TXT.law[law % 5], '#f8cd72', 1);
      law = -1;
      return;
    }
    const z = Math.floor((d - 1) / 5),
      b = BOSS(d),
      name = k < 3 ? TXT.boss(d, h[14] - 8).split(',') : null;
    let a = '',
      c = '';
    if (k === 1 && t > 1.7) [a, c] = [TXT.boss(d, h[14] - 8), TXT.bossQ[b][0]];
    else if (k === 2 && t > 0.5) [a, c] = [name[0], TXT.bossQ[b][1]];
    else if (k === 3 && t > 0.7) [a, c] = [TXT.tBoss[0], TXT.bossEnd[b]];
    else if (k === 4) {
      const L = TXT.zone[z % 5],
        i = Math.min(L.length - 1, Math.floor(t / (h[52] / L.length)));
      [a, c] = [i ? '' : TXT.biomes[h[24]], L[i]];
    }
    const s = a + c;
    if (s !== shown) {
      shown = s;
      const e = CI.querySelector('div');
      e.innerHTML = '';
      if (s) {
        const p = document.createElement('p');
        if (a) {
          const q = document.createElement('b');
          q.textContent = a;
          p.append(q);
        }
        p.append(c);
        e.append(p);
      }
    }
  }
  const skip = () => {
    if (mode !== 'play' || !F(40)[50] || F(40)[51] < 0.35) return false;
    w.skip();
    return true;
  };
  for (const e of ['keydown', 'pointerdown'])
    addEventListener(
      e,
      (v) => {
        if (v.repeat || UI.isOpen || !skip()) return;
        v.stopPropagation();
        v.preventDefault();
      },
      true,
    );

  // ── la vigilia: el reloj, los braseros que quedan y las tres gracias a elegir
  const BO = $('#boons'),
    BI = ['u10', 's1', 's2', 'u17', 'u9', 'flask', 'u15', 'u7'],
    BC = ['#ff7a35', '#a58bff', '#6fc6ff', '#ff6b78', '#e6c98a', '#7dff9a', '#f8cd72', '#e2d6c2'];
  let offer = false;
  function vigil(h) {
    const v = $('#vig'),
      n = Math.ceil(h[54]);
    v.hidden = !(n > 0);
    if (n > 0) {
      put(v.children[0], TXT.vigil);
      put(v.children[1], `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`);
      v.children[2].style.setProperty('--n', Math.max(0, 6 - Math.ceil(Math.max(0, 90 - h[54] - 8) / 14)));
    }
    if (!!h[53] === offer) return;
    offer = !!h[53];
    BO.hidden = !offer;
    if (!offer) return;
    release();
    U = data();
    BO.innerHTML = `<h2>${TXT.boonHead}</h2><div>${U.cards
      .map((c, i) => `<button data-boon="${i}" style="--c:${BC[c]}">${ART.img(BI[c])}<b>${TXT.boons[c][0]}${U.boons[c] ? ' ' + 'I'.repeat(Math.min(U.boons[c] + 1, 3)) + (U.boons[c] > 2 ? '+' : '') : ''}</b><span>${TXT.boons[c][1]}</span><kbd>${i + 1}</kbd></button>`)
      .join('')}</div>`;
    SND.play(35, 0.5);
  }
  const boon = (i) => {
    if (!offer) return;
    w.vigil_pick(i);
  };
  BO.addEventListener('click', (e) => {
    const b = e.target.closest('[data-boon]');
    if (b) boon(+b.dataset.boon);
  });

  // ── partida
  // descenso del día: misma fecha, misma mazmorra y misma clase para todos; no toca la partida guardada
  let day = null;
  function save() {
    if (mode === 'play' && !day) {
      const c = code();
      LS.set('save', c);
      hot = c;
      saveT = 0;
    }
  }
  // el núcleo encuadra según lo que cabe en pantalla
  const frameUp = () => w.view(GFX.view.w / 2, GFX.view.h / 1.625);
  function entered() {
    mode = 'play';
    fade = 0;
    ver = -1;
    frameUp();
    U = data();
    save();
    w.step(0.001);
    const h = F(40),
      d = h[6];
    $('#toast').innerHTML = '';
    // al estrenar una zona, la cámara la presenta; volver a pasar por ella ya no
    const zone = d % 5 === 1 ? Math.floor(d / 5) : -1;
    if (zone >= 0 && !day && !(+LS.get('zone') > zone)) {
      LS.set('zone', zone + 1);
      w.prologue();
      law = zone;
      return;
    }
    if (h[54] > 0) {
      toast(TXT.vigil, TXT.tVigil, '#f8cd72', 1);
      return;
    }
    if (day && d === 1) toast(TXT.day, TXT.dayHint(TXT.classes[day.cls][0]), '#f8cd72', 1);
    else toast(TXT.floor(d), d % 5 === 0 ? TXT.tBig : TXT.place[Math.floor((d - 1) / 5) % 5][(d * 3 + Math.floor(d / 25)) % 4], '', 1);
    if (d === 1 && U.kills === 0)
      setTimeout(
        () =>
          toast(
            document.body.classList.contains('touch') ? TXT.tMoveTouch : TXT.tMoveKeys,
            TXT.tGoal,
          ),
        1500,
      );
  }
  function begin() {
    $('#title').hidden = true;
    $('#hud').hidden = false;
    zoomT = 1;
    entered();
  }
  $('#again').onclick = () => {
    $('#dead').hidden = true;
    if (day) return daily();
    w.respawn();
    entered();
  };
  const today = () => {
    const key = new Date().toISOString().slice(0, 10),
      n = key.split('-').reduce((a, b) => (Math.imul(a, 31) + +b) >>> 0, 7);
    let best = null;
    try {
      best = JSON.parse(LS.get('day') || 'null');
    } catch {}
    return { key, seed: Math.imul(n, 2654435761) >>> 0, cls: Math.floor(Date.parse(key) / 864e5) % 3, best: best?.key === key ? best : null, t: 0 };
  };
  function daily() {
    day = today();
    w.daily(day.cls, day.seed);
    begin();
  }
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const score = (r) => TXT.dayScore(r.depth, r.kills, clock(r.t));
  const dayName = (key) => new Date(key + 'T12:00').toLocaleDateString(TXT.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  function dayEnd(d) {
    const r = { key: day.key, depth: d, kills: data().kills, t: Math.round(day.t) },
      b = day.best,
      up = !b || r.depth > b.depth || (r.depth === b.depth && r.kills > b.kills);
    if (up) LS.set('day', JSON.stringify(r));
    day.last = r;
    return `<b class="res">${score(r)}</b>${up ? (b ? TXT.dayBest : '') : TXT.dayWas(score(b))}`;
  }
  $('#share').onclick = async (e) => {
    const r = day.last,
      text = `Sima · ${dayName(r.key)}\n${score(r)}\n${'🕯️'.repeat(Math.min(r.depth, 20))}`,
      url = location.origin + location.pathname,
      b = e.currentTarget;
    try {
      if (document.body.classList.contains('touch') && navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text + '\n' + url);
        put(b, TXT.copied);
      }
    } catch {}
  };
  $('#home').onclick = () => title();
  // textos fijos de la página: se vuelven a poner al cambiar de idioma
  function labels() {
    put($('#title p'), TXT.tagline);
    put($('#enter'), TXT.enter);
    put($('#dead h2'), TXT.dead);
    put($('#again'), TXT.again);
    document.querySelectorAll('#nav button').forEach((b, i) => b.setAttribute('aria-label', TXT.tabs[i]));
    SB.forEach((b, k) => {
      b.setAttribute('aria-label', k === 6 ? TXT.aDark : k === 5 ? TXT.aFlask : k === 4 ? TXT.aDodge : TXT.aSkill(k + 1));
      if (k < 6) b.querySelector('.key').textContent = TXT.keycaps[k];
    });
    $('#lang').innerHTML = Object.keys(LANG)
      .map((k) => `<button data-lang="${k}" lang="${k}" aria-pressed="${k === TXT.lang}">${LANG[k].name}</button>`)
      .join('') + `<button id="again-open">${TXT.watch}</button>`;
  }
  function setLang(k) {
    TXT.lang = k;
    LS.set('lang', k);
    labels();
  }
  $('#lang').onclick = (e) => {
    if (e.target.id === 'again-open') return void opening();
    const k = e.target.dataset?.lang;
    if (!k) return;
    setLang(k);
    menu();
  };
  function title() {
    mode = 'title';
    // quien no ha visto la intro la tendrá lista para cuando pulse
    if (!LS.get('open')) setTimeout(() => OPENING.load().catch(() => 0), 800);
    day = null;
    law = -1;
    shown = '';
    CI.firstElementChild.innerHTML = $('#toast').innerHTML = '';
    document.body.classList.remove('cine', 'dark');
    release();
    $('#hud').classList.remove('off');
    $('#hud').hidden = true;
    $('#dead').hidden = true;
    $('#doors').hidden = true;
    $('#title').hidden = false;
    zoomT = 0.8;
    demo();
    menu();
  }
  function menu() {
    const has = LS.get('save') || hot;
    $('#go').innerHTML = has
      ? `<button class="big" id="cont">${TXT.cont}</button><button class="big alt" id="new">${TXT.fresh}</button>`
      : `<button class="big" id="new">${TXT.descend}</button>`;
    const td = today();
    $('#go').insertAdjacentHTML(
      'beforeend',
      `<button id="daily"><b>${TXT.day}</b><small>${dayName(td.key)} · ${TXT.classes[td.cls][0]}${td.best ? ' · ' + TXT.floor(td.best.depth) : ''}</small></button>`,
    );
    $('#daily').onclick = daily;
    $('#cls').innerHTML = TXT.classes.map(
      (c, i) =>
        `<button data-c="${i}" class="${i === cls ? 'on' : ''}"><canvas width="220" height="220"></canvas><b>${c[0]}</b><small>${c[1]}</small></button>`,
    ).join('');
    [...$('#cls').children].forEach((b, i) => {
      portraits(b.firstElementChild, i);
      b.onclick = () => {
        cls = i;
        [...$('#cls').children].forEach((q, k) => q.classList.toggle('on', k === i));
        put($('#vow'), TXT.vows[cls]);
      };
    });
    const show = (v) => {
      $('#cls').hidden = $('#vow').hidden = !v;
    };
    put($('#vow'), TXT.vows[cls]);
    show(!has);
    if (has)
      $('#cont').onclick = () => {
        if (loadCode(LS.get('save') || hot)) begin();
        else {
          show(true);
          $('#cont').remove();
        }
      };
    $('#new').onclick = () => {
      if ($('#cls').hidden) {
        show(true);
        $('#new').textContent = TXT.freshSure;
        return;
      }
      LS.set('zone', 0);
      w.new_game(cls, (Math.random() * 4e9) >>> 0, 0);
      if (LS.get('open')) return begin();
      LS.set('open', 1);
      LS.set('zone', 1); // la intro ya cuenta lo que contaba el paseo por las criptas
      opening().then(begin);
    };
  }
  // campana, gota, el coro que se hunde, el soplo, el corazón, los dedos en la mecha, el agua, la llama, el nimbo y el título
  const opening = () =>
    OPENING.play({
      lines: TXT.opening,
      cls,
      skip: TXT.skip,
      calm: !opt.shake || matchMedia('(prefers-reduced-motion: reduce)').matches,
      snd: (k) => SND.play([14, 40, 46, 29, 38, 29, 45, 0, 35, 31][k], [0.8, 1.5, 0.9, 1, 1, 0.9, 0.5, 0.4, 0.8, 0.8][k]),
    });
  function demo() {
    w.new_game((Math.random() * 3) | 0, (Math.random() * 1e9) >>> 0, 1);
    ver = -1;
    fade = 0;
  }
  // retratos: la misma escultura del juego, iluminada con una vela a la izquierda
  let geo;
  const pcache = {};
  function portraits(c, i) {
    const S = 80;
    c.width = c.height = S;
    const g = ART.ctx(c);
    if (!pcache[i]) {
      geo = geo || MODELS.build().slice(0, 3);
      pcache[i] = ART.raster(geo[i], {
        size: S,
        scale: 50,
        cy: 1.0,
        yaw: -0.45,
        pitch: 0.16,
        tint: [
          [0.17, 0.14, 0.31],
          [0.16, 0.21, 0.15],
          [0.38, 0.05, 0.05],
        ][i],
        warm: [1.75, 1.25, 0.8],
        fill: 0.04,
        edge: 0.9,
      });
    }
    const b = g.createRadialGradient(20, 32, 2, 28, 38, 58);
    b.addColorStop(0, '#6a4218');
    b.addColorStop(0.5, '#2a1a0c');
    b.addColorStop(1, '#0a0807');
    g.fillStyle = b;
    g.fillRect(0, 0, S, S);
    for (const x of [6, 13]) {
      g.fillStyle = '#d3b684';
      g.fillRect(x, 60 - x, 3, 30);
      g.fillStyle = '#ffab3a';
      g.fillRect(x, 54 - x, 3, 5);
      g.fillStyle = '#fee9ab';
      g.fillRect(x + 1, 55 - x, 1, 4);
      ART.glow(g, x + 1, 56 - x, 14, '#c9560f', 0.7);
    }
    // nimbo de quince rayos tras la cabeza y una sombra arrojada que despega la figura
    ART.nimbus(g, 41, 25, 36);
    g.globalAlpha = 0.6;
    g.filter = 'brightness(0)';
    g.drawImage(pcache[i], 3, 2);
    g.filter = 'none';
    g.globalAlpha = 1;
    g.drawImage(pcache[i], 0, 0);
    g.putImageData(PAL.quantize(g.getImageData(0, 0, S, S), 18), 0, 0);
  }

  ART.install();
  labels();
  UI.init(w, {
    data,
    code,
    load: (t) => {
      const ok = loadCode(t);
      if (ok) day = null;
      return ok;
    },
    daily: () => !!day,
    opt,
    optset,
    lang: setLang,
    toast: (t) => toast(t, '', '#ff7a7a'),
    closed() {
      U = data();
      save();
      if (!$('#doors').hidden) UI.doors();
    },
    entered,
    quit() {
      save();
      title();
    },
    stay() {
      stay = true;
      const h = F(40);
    },
  });
  function lost(i) {
    if (i.reason === 'destroyed') return;
    save();
    $('#err').hidden = false;
    $('#err').innerHTML = `<div><p>${TXT.eLost[0]}</p><button class="big">${TXT.eLost[1]}</button></div>`;
    $('#err button').onclick = () => location.reload();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      save();
      release();
    }
    SND.pause(document.hidden);
    last = 0;
  });
  addEventListener('pagehide', save);

  function frame(now) {
    requestAnimationFrame(frame);
    if (!last) {
      last = now;
      return;
    }
    let dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    if (!opt.fix && !document.hidden) {
      acc += dt;
      if (++frames >= 50) {
        const ms = (acc / frames) * 1000;
        // a la primera caída pequeña basta con refrescar el reflejo la mitad de veces, que no se nota
        if ((ms > 21 ? tier < 4 : ms > 18.2 && tier < 1) && !opt.q) {
          if (++slowN >= 2) {
            // se va soltando lastre por orden: reflejos, refresco de la luz, sombras y, lo último, resolución
            tier++;
            if (tier === 3) GFX.tune(false, true);
            size();
            slowN = 0;
          }
        } else slowN = 0;
        frames = 0;
        acc = 0;
      }
    }
    if (mode === 'title') {
      if (OPENING.on) return SND.tick(0, false, 0);
      ART.cover($('#cover'), innerWidth, innerHeight, time);
      SND.tick(0, false, 0);
      return;
    }
    const run = !UI.isOpen && $('#doors').hidden;
    if (run) {
      input();
      let r = dt;
      while (r > 0.0005) {
        const d = Math.min(r, 0.033);
        w.step(d);
        r -= d;
      }
      events();
      if (day && !F(40)[19] && !F(40)[50]) day.t += dt;
    }
    const h = F(40);
    if (h[25] !== ver) {
      ver = h[25];
      GFX.setMap(new Uint8Array(w.memory.buffer, w.wall_ptr(), 4096).slice(), h[24], new Uint8Array(w.memory.buffer, w.water_ptr(), 16384).slice());
    }
    fade = Math.min(1, fade + dt * 1.6);
    if (mode === 'play') zoomT = h[50] ? (h[50] === 4 ? 1.12 : 0.74) : h[54] > 0 ? 1.12 : h[13] >= 0 && VW < VH ? 1.15 : 1;
    zoom += (zoomT - zoom) * Math.min(1, dt * 3);
    if (UI.isOpen && !document.body.classList.contains('peek')) {
      SND.tick(0, false, h[24]);
      return;
    }
    GFX.render(F, time, h, { shake: opt.shake ? h[16] : 0, zoom, fade, tier, dt, calm: !opt.shake, bri: [0.92, 1.12, 1.5][opt.bri] });
    overlay(h);
    if (mode === 'play') {
      hud(h, time);
      scene(h);
      vigil(h);
      if (h[60] && h[40] >= 3 && !h[42] && !h[56] && !h[50] && !LS.get('agua')) {
        LS.set('agua', 1);
        toast(...TXT.tWater, '#bfe9ff', 1);
      }
      if (h[55] > 0.9 && !h[50] && !LS.get('veil')) {
        LS.set('veil', 1);
        toast(...TXT.tVeil, '#9fc4ff', 1);
      }
      saveT += dt;
      if (saveT > 10) save();
    }
    SND.tick(mode === 'play' ? h[39] : 0, mode === 'play' && h[13] >= 0, h[24], {
      dark: mode === 'play' && (h[42] || h[56]),
      wet: h[61],
      walk: mode === 'play' && run && h[43] && !h[44] && !h[19],
      play: mode === 'play',
      low: mode === 'play' && run && !h[19] && h[0] / h[1] < 0.35 ? 1 - h[0] / h[1] / 0.35 : 0,
      dt,
    });
  }
  GFX.gauge((x, y, s, a) => new Float32Array(w.memory.buffer, w.lux_ptr(), 3 + 1024).set([x, y, s, ...a]));
  const start = (d) => {
    if (d?.save) {
      hot = d.save;
      if (!LS.get('save')) LS.set('save', d.save);
    }
    optset();
    title();
    w.step(0.016);
    requestAnimationFrame(frame);
    // la portada tarda en pintarse la primera vez: las velas se quedan hasta que ya está en pantalla
    if (LOAD) requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(LOAD.done, 60))));
  };
  // lo que se pinta una sola vez se prepara en la portada, a ratos libres, y no al dar el primer paso
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60));
  const jobs = [
    () => ART.orb($('#olife'), 1, 'blood', 0),
    () => ART.orb($('#omana'), 1, 'ice', 0),
    () => ART.tenebrario(TEN, 0, 0, 0),
    ...['dash', 'flask', ...TXT.skc.map((_, i) => 's' + i)].map((k) => () => ART.img(k)),
    () => {
      for (const f of ['700 13px', '700 14px']) {
        g2.font = f + ' "Alegreya Sans",sans-serif';
        g2.fillText(TXT.emod.join('') + '0123456789', 0, -40);
      }
    },
  ];
  const warm = () => {
    jobs.shift()?.();
    if (jobs.length) idle(warm);
  };
  setTimeout(warm, 900);
  window.SIMA = {
    w,
    F,
    data,
    begin,
    entered,
    start: (c) => {
      w.new_game(c, 777, 0);
      begin();
    },
  };
  start();
})();

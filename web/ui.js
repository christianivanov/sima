// Paneles: equipo, gemas, constelación, ajustes, puertas.
'use strict';
const UI = (() => {
  const $ = (s) => document.querySelector(s),
    RC = ['var(--r0)', 'var(--r1)', 'var(--r2)', 'var(--r3)', 'var(--r4)', 'var(--r5)'];
  let w,
    D,
    tab = 'gear',
    sel = null,
    pick = null,
    hooks,
    tv = { x: 0, y: 0, z: 92, n: null },
    msg = '',
    pop = null; // casilla que acaba de cambiar, para que se note adónde ha ido el objeto
  const call = (f, ...a) => {
    const r = w[f](...a);
    D = hooks.data();
    return r;
  };
  const it = (i, k, s) =>
    i
      ? `<button class="it ${s ? 'sel' : ''} ${pop === k ? 'pop' : ''} ${i.dd !== undefined && i.dd + i.de > 0.02 ? 'up' : ''} ${i.cor ? 'cor' : ''}" style="--c:${RC[i.rar]}" data-it="${k}" aria-label="${TXT.item(i)}">${ART.img(ART.itemKey(i))}${k[0] === 'e' ? `<span class="off" data-off="${k}" title="${TXT.unequip}">×</span>` : ''}</button>`
      : `<button class="it e" data-it="${k}" aria-label="${TXT.slots[+k.slice(1)] || TXT.empty}">${k[0] === 'e' ? ART.img('i' + k.slice(1)) : ''}</button>`;
  const get = (k) => k && (k[0] === 'e' ? D.equip[+k.slice(1)] : D.bag[+k.slice(1)]);
  const pct = (v) => `<span class="${v >= 0 ? 'good' : 'bad'}">${v >= 0 ? '+' : '−'}${TXT.num(Math.abs(v) * 100, 1)}%</span>`;
  // atributo con el rango en que podía salir y lo cerca que quedó del máximo
  const roll = (m, k, i) => {
    const q = m[3] > m[2] ? Math.max(0, Math.min(1, (m[1] - m[2]) / (m[3] - m[2]))) : 1,
      d = m[1] < 10 ? 1 : 0,
      top = m[1] > m[3] * 1.001 ? 'x' : q > 0.92 ? 'p' : '';
    return `<li class="rl ${top}"><span>${TXT.stat(m[0], m[1])}</span>${m[3] > m[2] ? `<small>${TXT.num(m[2], d)}–${TXT.num(m[3], d)}</small><i style="--q:${q}"></i>` : ''}${i ? bench(m, k, i, q) : ''}</li>`;
  };
  // el banco de trabajo: cada atributo se toca por separado
  let sub = -1;
  const bench = (m, k, i, q) => {
    if (i.cor || !i.rar || (i.u >= 0 && k < 3) || m[3] <= m[2]) return '';
    const poor = (n) => (D.embers < i.cc[n] ? 'disabled' : ''),
      cost = (n) => (i.cc[n] ? `<em>${TXT.num(i.cc[n])}</em>` : ''),
      seal = i.seal === k;
    if (sub !== k) return `<button class="tool ${seal ? 'on' : ''}" data-sub="${k}" aria-label="${TXT.bench}">${seal ? TXT.sealed : '⋯'}</button>`;
    const fit = D.vot.map(([s, v], n) => [s, v, n]).filter(([s]) => !i.mods.some((x, n) => n !== k && x[0] === s));
    return `<button class="tool on" data-sub="-1" aria-label="${TXT.close}">×</button><div class="bench">
      <button class="b" data-craft="8" data-p="${k}" ${q > 0.999 ? 'disabled' : poor(8)}>${TXT.polish[0]} ${cost(8)}<small>${TXT.polish[1]}</small></button>
      <button class="b" data-craft="5" data-p="${k}" ${poor(5)}>${seal ? TXT.unseal : TXT.seal[0]} ${cost(5)}<small>${TXT.seal[1]}</small></button>
      ${sel[0] === 'b' ? `<button class="b" data-craft="6" data-p="${k}" ${D.vot.length > 7 ? 'disabled' : poor(6)}>${TXT.votive[0]} ${cost(6)}<small>${TXT.votive[1]}</small></button>` : ''}
      ${fit.map(([s, v, n]) => `<button class="b vo" data-craft="7" data-p="${n * 16 + k}" ${poor(7)}>${TXT.graft(TXT.stat(s, 0).replace(/[+−-]?0([.,]0+)?\s*%?\s*/, '').trim(), Math.round(v * 100))} ${cost(7)}</button>`).join('')}</div>`;
  };
  // qué ganas y qué pierdes, atributo por atributo, si cambias lo puesto por esto
  function versus(i, at = i.to ?? i.slot) {
    const o = D.equip[at],
      m = new Map(),
      put = (q, k) => q?.mods.forEach(([s, v]) => m.set(s, (m.get(s) || 0) + v * k)),
      row = (v, t) => `<li class="${v > 0 ? 'good' : 'bad'}"><i>${v > 0 ? '▲' : '▼'}</i>${t}</li>`,
      sign = (t, v) => (v < 0 ? '−' : '+') + t.replace(/^[+−-]/, '');
    put(i, 1);
    put(o, -1);
    // la armadura propia de la pieza y la de sus afijos son la misma cosa: una sola línea
    const arm = i.slot > 0 && i.slot < 5;
    if (arm) m.set(17, (m.get(17) || 0) + i.val - (o?.val || 0));
    const rows = [...m].filter(([, v]) => Math.abs(v) > 0.05).sort((a, b) => b[1] - a[1]);
    let out = '';
    if (!i.slot) {
      const v = i.val - (o?.val || 0);
      if (Math.abs(v) > 0.05) out += row(v, sign(TXT.baseVal(TXT.num(Math.abs(v), Math.abs(v) < 10 ? 1 : 0), i.slot), v));
    }
    out += rows.map(([s, v]) => row(v, sign(TXT.stat(s, Math.abs(v)), v))).join('');
    if (o && o.u >= 0 && o.u !== i.u) out += `<li class="bad"><i>▼</i>${TXT.uq[o.u][1]}</li>`;
    if (i.u >= 0 && o?.u !== i.u) out += `<li class="good"><i>▲</i>${TXT.uq[i.u][1]}</li>`;
    return `<div class="vs"><small>${o ? TXT.vs(TXT.item(o)) : TXT.vsEmpty}</small><ul>${out || `<li>${TXT.vsSame}</li>`}</ul></div>`;
  }
  // lo que llevas en esa casilla, resumido, para comparar sin ir y volver
  const worn = (i) => {
    const o = D.equip[i.to ?? i.slot];
    return o
      ? `<div class="worn" style="--c:${RC[o.rar]}"><small>${TXT.worn}</small><h3>${TXT.item(o)}</h3><ul>${o.slot < 5 ? `<li>${TXT.baseVal(TXT.num(o.val, o.val < 10 ? 1 : 0), o.slot)}</li>` : ''}${o.mods.map((m) => `<li>${TXT.stat(m[0], m[1])}</li>`).join('')}${o.u >= 0 ? `<li class="fx">${TXT.uq[o.u][1]}</li>` : ''}</ul></div>`
      : '';
  };
  // k: qué objeto se enseña. Si no es el fijado, solo se mira: sin taller ni botones
  function detail(k = sel) {
    const i = get(k),
      peek = k !== sel;
    if (!i)
      return `<div class="detail"><p class="hint" style="margin:0">${TXT.gearHint}</p></div>`;
    const bag = k[0] === 'b',
      c = i.cc,
      own = !bag
        ? `<div class="cmp"><div>${TXT.carries[0](TXT.num(i.ad * 100, 1))}</div><div>${TXT.carries[1](TXT.num(i.ae * 100, 1))}</div></div>`
        : `<div class="cmp"><div>${TXT.swap[0]} ${pct(i.dd)}</div><div>${TXT.swap[1]} ${pct(i.de)}</div></div>`;
    const cr = i.cor
      ? `<p class="t">${TXT.corrupted}</p>`
      : `<div class="acts">${[
          [...TXT.craft[0], i.rar < 2, 0],
          [...TXT.craft[1], i.rar > 0 && i.rar < 3, 1],
          [...TXT.craft[2], i.rar === 2 && i.mods.length < 6, 2],
          [TXT.craft[3][0], TXT.craft[3][1](D.best), i.il < D.best, 3],
        ]
          .filter((x) => x[2])
          .map(
            (x) =>
              `<button class="b" data-craft="${x[3]}" ${D.embers < c[x[3]] ? 'disabled' : ''}>${x[0]} · ${TXT.num(c[x[3]])} ${TXT.embers}<small>${x[1]}</small></button>`,
          )
          .join(
            '',
          )}<button class="b" data-craft="4" ${D.tears ? '' : 'disabled'} style="color:var(--r5)">${TXT.corrupt[0]}<small>${TXT.corrupt[1]}</small></button></div>`;
    return `<div class="detail s" style="--c:${RC[i.rar]}"><button class="cl" data-act="none" aria-label="${TXT.closeDetail}">${TXT.ico('x')}</button><div class="big-it">${ART.img(ART.itemKey(i))}</div><h3>${TXT.item(i)}</h3><div class="t">${TXT.slots[i.slot]} · ${TXT.rarity[i.rar]} · ${TXT.fromFloor(i.il)}</div>${own}<ul>${i.slot < 5 ? `<li>${TXT.baseVal(TXT.num(i.val, i.val < 10 ? 1 : 0), i.slot)}</li>` : ''}${i.slot === 0 ? `<li>${TXT.implicit[i.base]}</li>` : ''}${i.slot > 4 && i.base === 1 ? `<li>${TXT.implicitRes}</li>` : ''}${i.mods.map((m, k) => roll(m, k, peek ? null : i)).join('')}${i.u >= 0 ? `<li class="fx">${TXT.uq[i.u][1]}</li>` : ''}</ul>${bag ? versus(i) : ''}${i.u >= 0 ? `<p class="lore">${TXT.uqLore[i.u]}</p>` : ''}${bag ? worn(i) : ''}${peek ? `<p class="hint" style="margin:10px 0 0">${TXT.pinHint}</p></div>` : `<div class="acts">${bag ? `<button class="b p" data-act="equip">${TXT.equip}</button><button class="b" data-act="melt">${TXT.melt(TXT.num(i.v))}</button>` : `<button class="b" data-act="unequip" ${D.bag.length >= 30 ? 'disabled' : ''}>${TXT.unequip}</button>`}</div>${msg ? `<p class="good" style="margin:10px 0 0;font-weight:700">${msg}</p>` : ''}${cr}</div>`}`;
  }
  // poner o quitar de un gesto: clic derecho, doble clic, dos toques o arrastrar
  function swap(k, second) {
    const i = get(k),
      n = +k.slice(1);
    if (!i) return;
    msg = '';
    sel = null;
    if (k[0] === 'e') {
      if (D.bag.length >= 30) {
        hooks.toast(TXT.bagFull);
        return draw();
      }
      call('unequip', n);
      pop = 'b' + (D.bag.length - 1);
    } else {
      call('equip', n, second ?? (i.to === 7 ? 1 : 0));
      pop = 'e' + D.equip.findIndex((q) => q && q.id === i.id);
    }
    SND.play(27, 0.9);
    draw();
    pop = null;
  }
  const cash = () =>
    `<div class="cash"><div style="color:var(--r3)">${TXT.num(D.embers)} <span>${TXT.embers}</span></div><div style="color:var(--r5)">${D.tears} <span>${TXT.tears(D.tears)}</span></div></div>`;
  function gear() {
    const b = [];
    for (let i = 0; i < 30; i++) b.push(D.bag[i] ? it(D.bag[i], 'b' + i, sel === 'b' + i) : '<div class="it e" style="opacity:.3"></div>');
    const nums = `<div class="nums">${[
      [D.dps],
      [D.life],
      [D.arm],
      [D.res, '%'],
      [D.mana],
      [D.mreg],
      [D.lreg],
      [D.dodge, '%'],
    ]
      .map((x, i) => `<div><b>${TXT.num(x[0])}${x[1] || ''}</b>${TXT.nums[i]}</div>`)
      .join('')}</div>`;
    return `<div class="body"><div class="wrap gear ${get(sel) ? 's' : ''}"><div>${cash()}<div class="doll">${D.equip.map((e, i) => it(e, 'e' + i, sel === 'e' + i)).join('')}</div><h2 style="margin:18px 0 2px">${TXT.bag} <small class="cnt">${D.bag.length}/30</small></h2><p class="hint how">${document.body.classList.contains('touch') ? TXT.howTouch : TXT.howMouse}</p><div class="bag">${b.join('')}</div><div class="acts" style="margin:12px 0 0"><button class="b" data-act="m1" ${D.bag.some((i) => i.rar < 2) ? '' : 'disabled'}>${TXT.meltLow}</button><button class="b" data-act="m2" ${D.bag.some((i) => i.rar === 2 && i.dd + i.de <= 0) ? '' : 'disabled'}>${TXT.meltRare}</button></div></div><div><div id="gd">${detail()}</div>${nums}</div></div></div>`;
  }
  function gems() {
    if (pick) {
      const { s, k } = pick,
        own = (k < 0 ? D.gems : D.sups).map((l, i) => [l, i]).filter((x) => x[0]);
      const cur = k < 0 ? D.slots[s].sk : D.slots[s].su[k],
        tg = TXT.tags[D.slots[s].sk] || 0;
      const used = (i) => D.slots.findIndex((q) => (k < 0 ? q.sk === i : q.su.includes(i)));
      return `<div class="body"><div class="wrap"><div class="acts" style="margin:0 0 14px"><button class="b" data-back>${TXT.back}</button>${cur >= 0 && !(k < 0 && s === 0) ? `<button class="b" data-set="-1">${TXT.leaveEmpty}</button>` : ''}</div><h2>${k < 0 ? TXT.pickSkill : TXT.pickSup(TXT.sk[D.slots[s].sk][0])}</h2><div class="gl">${own
        .map(([l, i]) => {
          const bad = k >= 0 && TXT.need[i] && !(TXT.need[i] & tg),
            u = used(i),
            t = k < 0 ? TXT.sk[i] : TXT.su[i];
          return `<button data-set="${i}" ${bad ? 'disabled style="opacity:.4"' : ''}><div class="gi" style="--c:${k < 0 ? TXT.skc[i] : TXT.suc[i]}">${ART.img((k < 0 ? 's' : 'u') + i)}</div><div><b>${t[0]} · ${l}</b><span>${bad ? TXT.noWork : t[1]}</span>${u >= 0 && i !== cur ? `<span class="good">${TXT.inUse(u + 1)}</span>` : ''}</div></button>`;
        })
        .join('')}</div></div></div>`;
    }
    const ln = D.links,
      unl = [1, 4, 10, 18, 30];
    return `<div class="body"><div class="wrap">${cash()}<p class="hint">${TXT.gemsHint}</p>${D.slots
      .map((s, i) => {
        const has = s.sk >= 0,
          tot = s.d.reduce((a, b) => a + b, 0),
          tg = TXT.tags[s.sk];
        return `<div class="slot"><button class="sk" data-pick="${i},-1"><div class="gi" style="--c:${has ? TXT.skc[s.sk] : '#6d5d68'}">${has ? ART.img('s' + s.sk) : ''}</div><div><b>${has ? TXT.sk[s.sk][0] : TXT.emptySlot}</b><span>${
          has
            ? `<b class="dps">${TXT.num(s.dps)}/s</b> · ${TXT.num(tot, tot < 100 ? 1 : 0)} ${TXT.perHit} ${s.d
                .map((v, e) => (v > tot * 0.08 ? `<i style="color:${TXT.elc[e]};font-style:normal">${TXT.el[e]}</i>` : ''))
                .filter(Boolean)
                .join(', ')} · ${TXT.cost(TXT.num(s.cost, 1), (D.fl >> 16) & 1)} · ${s.crit}% ${TXT.crit}`
            : TXT.tapSkill
        }</span></div></button>${
          has
            ? `<div class="lk">${[0, 1, 2, 3, 4]
                .map((k) => {
                  const u = s.su[k];
                  if (k >= ln)
                    return `<button class="lock" disabled title="${TXT.unlockAt(unl[k])}" style="font:700 13px/1 inherit;padding:0">${TXT.lv} ${unl[k]}</button>`;
                  const bad = u >= 0 && TXT.need[u] && !(TXT.need[u] & tg);
                  return `<button class="${u < 0 ? 'e' : ''} ${bad ? 'off' : ''}" data-pick="${i},${k}" aria-label="${u < 0 ? TXT.emptyLink : TXT.su[u][0]}" style="${u >= 0 ? '--c:' + TXT.suc[u] : ''}">${u >= 0 ? ART.img('u' + u) : '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12" stroke="currentColor" stroke-width="2"/></svg>'}${u >= 0 && !bad ? `<em class="${s.sx[k] >= 1 ? '' : 'lo'}">×${TXT.num(s.sx[k], 2)}</em>` : ''}</button>`;
                })
                .join('')}</div>`
            : ''
        }</div>`;
      })
      .join('')}
      <h2 style="margin-top:22px">${TXT.collection}</h2><p class="hint">${TXT.collectionHint}</p><div class="gl">${[
        ...D.gems.map((l, i) => [l, i, 0]),
        ...D.sups.map((l, i) => [l, i, 1]),
      ]
        .filter((x) => x[0])
        .map(([l, i, u]) => {
          const t = u ? TXT.su[i] : TXT.sk[i],
            id = u ? i + 11 : i,
            c = D.costs[id];
          return `<div><div class="gi" style="--c:${u ? TXT.suc[i] : TXT.skc[i]}">${ART.img((u ? 'u' : 's') + i)}</div><div><b>${t[0]} · ${l}</b><span>${t[1]}</span></div><button class="b" data-up="${id}" ${D.embers < c ? 'disabled' : ''}>${TXT.raise}<small>${TXT.num(c)}</small></button></div>`;
        })
        .join('')}</div></div></div>`;
  }
  function tree() {
    return `<div class="tw"><canvas id="tree"></canvas><div class="tp">${TXT.treeHead(D.pts, D.nodes)}</div><button class="ctr" data-act="ctr" aria-label="${TXT.centre}" title="${TXT.centre}" hidden><svg viewBox="0 0 24 24"><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/></svg></button><div class="ti" id="ti"></div></div>`;
  }
  function opts() {
    const o = hooks.opt;
    const sw = (k, t, s) =>
      `<div class="row"><span>${t}${s ? `<small>${s}</small>` : ''}</span><button class="b ${o[k] ? 'p' : ''}" data-sw="${k}" aria-pressed="${!!o[k]}">${o[k] ? TXT.yes : TXT.no}</button></div>`;
    const vol = (k, t) =>
      `<div class="row"><span>${t}</span><select id="v-${k}">${TXT.vol.map((n, i) => `<option value="${i}" ${(o[k] === true ? 2 : +o[k]) === i ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    return `<div class="body"><div class="wrap" style="max-width:620px"><div class="row"><span>${TXT.oLang}</span><select id="lng">${Object.keys(LANG)
      .map((k) => `<option value="${k}" ${TXT.lang === k ? 'selected' : ''}>${LANG[k].name}</option>`)
      .join('')}</select></div>${sw('auto', ...TXT.oAuto)}<div class="row"><span>${TXT.oFilter[0]}<small>${TXT.oFilter[1]}</small></span><select id="fil">${TXT.filters.map((t, i) => `<option value="${i}" ${D.filter === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div>${vol('mus', TXT.oMusic)}${vol('sfx', TXT.oSfx)}${sw('bars', ...TXT.oBars)}${sw('shake', TXT.oShake)}<div class="row"><span>${TXT.oBri[0]}<small>${TXT.oBri[1]}</small></span><select id="bri">${TXT.bris.map((t, i) => `<option value="${i}" ${o.bri === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div class="row"><span>${TXT.oQua[0]}<small>${TXT.oQua[1]}</small></span><select id="qua">${TXT.quas.map((t, i) => `<option value="${i}" ${o.q === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${hooks.daily() ? '' : `<div class="row"><span>${TXT.oTravel[0]}<small>${TXT.oTravel[1](D.best)}</small></span><span style="display:flex;gap:8px"><input id="dep" type="number" inputmode="numeric" min="1" max="${D.best}" value="${D.depth}" aria-label="${TXT.aFloor}"><button class="b" data-act="go">${TXT.go}</button></span></div>`}<div class="row"><span>${TXT.oReset[0]}<small>${TXT.oReset[1](D.nodes)}</small></span><button class="b" data-act="reset" ${D.nodes && D.embers >= D.nodes * 5 ? '' : 'disabled'}>${TXT.num(D.nodes * 5)} ${TXT.embers}</button></div>
      <div class="row" style="display:block"><span>${TXT.oSave[0]}<small>${TXT.oSave[1]}</small></span><textarea id="code" aria-label="${TXT.aSave}" spellcheck="false">${hooks.code()}</textarea><div class="acts"><button class="b" data-act="copy">${TXT.copy}</button><button class="b" data-act="load">${TXT.loadCode}</button></div></div>
      <div class="row"><span>${TXT.oQuit[0]}<small>${TXT.oQuit[1]}</small></span><button class="b" data-act="quit">${TXT.quit}</button></div>
      <p class="hint" style="margin-top:16px">${TXT.keysHint}</p></div></div>`;
  }
  function draw() {
    over = null;
    const p = $('#panel'),
      sc = p.querySelector('.body')?.scrollTop || 0;
    D = hooks.data();
    p.innerHTML =
      `<div class="tabs">${['gear', 'gems', 'tree', 'opts']
        .map((t, i) => `<button data-tab="${t}" class="${tab === t ? 'on' : ''}">${TXT.tabs[i]}</button>`)
        .join('')}<button class="x" data-close aria-label="${TXT.close}">${TXT.ico('x')}</button></div>` + { gear, gems, tree, opts }[tab]();
    const b = p.querySelector('.body');
    if (b) b.scrollTop = sc;
    if (tab === 'tree') initTree();
  }
  // el botón «atrás» del móvil cierra el panel, como en cualquier otra aplicación
  let trail = false,
    mine = 0; // retrocesos que ha pedido el propio menú al cerrarse
  addEventListener('popstate', () => {
    if (mine) return void mine--;
    if (!trail) return;
    trail = false;
    if (!$('#panel').hidden) close();
  });
  function open(t) {
    if (t) tab = t;
    bro = null;
    if (!trail && document.body.classList.contains('touch')) {
      history.pushState({ panel: 1 }, '');
      trail = true;
    }
    sel = null;
    pick = null;
    msg = '';
    $('#panel').hidden = false;
    $('#hud').classList.add('off');
    draw();
  }
  function close() {
    if (trail) {
      trail = false;
      mine++;
      history.back();
    }
    $('#panel').hidden = true;
    $('#hud').classList.toggle('off', !$('#doors').hidden);
    hooks.closed();
  }

  // ── constelación
  const TC = (s) =>
    s === 7 || s === 11 || s === 20
      ? '#ff7a35'
      : s === 8 || s === 33 || s === 3
        ? '#6fc6ff'
        : s === 9 || s === 13 || s === 30
          ? '#b39bff'
          : s === 0 || s === 1 || s === 4
            ? '#ff5f6d'
            : s === 17 || s === 18 || s === 19
              ? '#d9c08a'
              : s === 14 || s === 15 || s === 6 || s === 12 || s === 22
                ? '#f0e4d0'
                : '#66dcbb';
  // la Hermandad: null cerrada, -1 abierta sin elegir, y si no, el hermano que se mira
  let bro = null;
  const lit = () => TXT.bros.filter((_, k) => (D.bros >> k) & 1).length;
  let nodes = new Float32Array(0),
    tcv,
    sky;
  const nid = (i, j) => {
    for (let k = 0; k < nodes.length; k += 10) if (nodes[k] === i && nodes[k + 1] === j) return k;
    return -1;
  };
  function tinfo() {
    const e = $('#ti');
    if (!e) return;
    const n = tv.n && nid(...tv.n);
    if (!tv.n || n < 0) {
      e.innerHTML =
        bro === null
          ? `<span style="color:var(--dim)">${TXT.treeHint}</span><div class="acts"><button class="b" data-act="bro">${TXT.bro} <small>${lit()}/${TXT.bros.length}</small></button></div>`
          : `<button class="cl" data-act="bro" aria-label="${TXT.close}">${TXT.ico('x')}</button><h3>${TXT.bro} <small>${lit()}/${TXT.bros.length}</small></h3><div class="bros">${TXT.bros.map((_, k) => `<button data-bro="${k}" class="${(D.bros >> k) & 1 ? 'lit' : ''} ${bro === k ? 'on' : ''}" aria-label="${(D.bros >> k) & 1 ? TXT.bros[k][0] : '?'}"></button>`).join('')}</div>${bro < 0 ? `<p>${TXT.broHint}</p>` : (D.bros >> bro) & 1 ? `<p><b>${TXT.bros[bro][0]}</b>${TXT.bros[bro][1]}</p>` : `<p>${TXT.broLost(Math.floor(bro / 2) * 5 + (bro % 2 ? 4 : 2))}</p>`}`;
      return;
    }
    const [, , , , k, s, v, got, can] = nodes.subarray(n, n + 10);
    const c = k === 3 ? '#ffdf6b' : TC(s);
    e.style.setProperty('--c', c);
    e.innerHTML = `<h3>${k === 0 ? TXT.origin : k === 3 ? TXT.keys[s][0] : k === 2 ? TXT.bigMedal : TXT.medal}</h3><div>${k === 0 ? TXT.originText : k === 3 ? TXT.keys[s][1] : TXT.stat(s, v)}</div>${got ? `<div class="good" style="font-weight:700;margin-top:4px">${TXT.gilded}</div>` : can ? `<div class="acts"><button class="b p" data-act="light" ${D.pts ? '' : 'disabled'}>${D.pts ? TXT.gild : TXT.noPoints}</button></div>` : k ? `<div style="color:var(--dim);margin-top:4px">${TXT.farMedal}</div>` : ''}`;
  }
  // el retablo se pinta en una rejilla de píxeles gordos y pasa por la misma paleta que el juego
  let lastT = 0;
  function drawTree() {
    if (!tcv || !tcv.isConnected) return;
    const c = $('#panel .ctr');
    if (c) c.hidden = Math.hypot(tv.x, tv.y) < 1.1 && Math.abs(tv.z - 92) < 26;
    const r = tcv.getBoundingClientRect(),
      f = document.body.classList.contains('touch') ? 1.5 : 2,
      W = Math.max(2, Math.round(r.width / f)),
      H = Math.max(2, Math.round(r.height / f));
    if (tcv.width !== W || tcv.height !== H) {
      tcv.width = W;
      tcv.height = H;
    }
    const g = ART.ctx(tcv),
      z = tv.z / f,
      R = ART.retablo(),
      t = (lastT = performance.now() / 1000),
      sc = Math.max(0.5, Math.round((tv.z / (f === 2 ? 92 : 78)) * 4) / 4);
    g.imageSmoothingEnabled = false;
    // talla de fondo con algo de paralaje
    const S = R.tile.width,
      ox = ((Math.round(-tv.x * z * 0.72 + W / 2) % S) + S) % S,
      oy = ((Math.round(-tv.y * z * 0.72 + H / 2) % S) + S) % S;
    for (let y = oy - S; y < H; y += S) for (let x = ox - S; x < W; x += S) g.drawImage(R.tile, x, y);
    w.tree_view(tv.x - W / 2 / z - 0.8, tv.y - H / 2 / z - 0.8, tv.x + W / 2 / z + 0.8, tv.y + H / 2 / z + 0.8);
    nodes = new Float32Array(w.memory.buffer, w.buf(41), w.len(41)).slice();
    const X = (x) => Math.round((x - tv.x) * z + W / 2),
      Y = (y) => Math.round((y - tv.y) * z + H / 2),
      m = new Map();
    for (let k = 0; k < nodes.length; k += 10) m.set(nodes[k] + ',' + nodes[k + 1], k);
    // resplandor de vela bajo lo ya dorado
    for (let k = 0; k < nodes.length; k += 10)
      if (nodes[k + 7])
        ART.glow(
          g,
          X(nodes[k + 2]),
          Y(nodes[k + 3]),
          z * (nodes[k + 4] === 3 ? 1.9 : nodes[k + 4] === 0 ? 2.6 : 1.15) * (1 + 0.04 * Math.sin(t * 7 + k)),
          '#8a4c15',
          0.62,
        );
    // cordones tallados
    const cord = [[], [], []];
    for (let k = 0; k < nodes.length; k += 10) {
      const i = nodes[k],
        j = nodes[k + 1],
        o = j & 1,
        nb = [
          [i - 1, j],
          [i + 1, j],
          [i - 1 + o, j - 1],
          [i + o, j - 1],
          [i - 1 + o, j + 1],
          [i + o, j + 1],
        ];
      for (let q = 0; q < 6; q++)
        if ((nodes[k + 9] >> q) & 1) {
          const n = m.get(nb[q][0] + ',' + nb[q][1]);
          if (n === undefined || n < k) continue;
          const both = nodes[k + 7] && nodes[n + 7],
            one = nodes[k + 7] || nodes[n + 7],
            x0 = X(nodes[k + 2]),
            y0 = Y(nodes[k + 3]),
            x1 = X(nodes[n + 2]),
            y1 = Y(nodes[n + 3]),
            b = ((((i * 7 + j * 13 + q * 5) % 5) + 5) % 5) / 5 - 0.4;
          cord[both ? 2 : one ? 1 : 0].push([x0, y0, x1, y1, (y1 - y0) * b * 0.55, (x0 - x1) * b * 0.55, i * 3.1 + j * 1.7 + q]);
        }
    }
    const path = (c) => {
      g.beginPath();
      g.moveTo(c[0], c[1]);
      g.bezierCurveTo(
        c[0] + (c[2] - c[0]) * 0.33 + c[4],
        c[1] + (c[3] - c[1]) * 0.33 + c[5],
        c[0] + (c[2] - c[0]) * 0.66 - c[4],
        c[1] + (c[3] - c[1]) * 0.66 - c[5],
        c[2],
        c[3],
      );
    };
    g.lineCap = 'round';
    cord.forEach((L, lv) => {
      for (const [wd, col, dy] of [
        [[4, 5, 7][lv], '#050404', 0],
        [[2, 3, 5][lv], ['#342110', '#663610', '#8a4c15'][lv], 0],
        [[1, 1.4, 2.4][lv], ['#5a3817', '#b0681c', '#eaac45'][lv], -0.6],
        [[0, 0, 1][lv], '#fee9ab', -1.2],
      ]) {
        if (!wd) continue;
        g.lineWidth = wd;
        g.strokeStyle = col;
        for (const c of L) {
          g.save();
          g.translate(0, dy);
          path(c);
          g.stroke();
          g.restore();
        }
      }
      if (lv === 2)
        for (const c of L) {
          // una brasa recorre cada cordón dorado
          const u = (t * 0.35 + c[6] * 0.37) % 1,
            v = 1 - u,
            p = (a, b, d) => v * v * v * a + 3 * v * v * u * (a + (b - a) * 0.33 + d) + 3 * v * u * u * (a + (b - a) * 0.66 - d) + u * u * u * b,
            x = p(c[0], c[2], c[4]),
            y = p(c[1], c[3], c[5]);
          ART.glow(g, x, y, 7, '#f07c1c', 0.9);
          g.fillStyle = '#fff6d8';
          g.fillRect(Math.round(x), Math.round(y) - 1, 2, 2);
        }
    });
    // medallones, los grandes por encima
    const ord = [];
    for (let k = 0; k < nodes.length; k += 10) ord.push(k);
    ord.sort((a, b) => (nodes[a + 4] || 9) - (nodes[b + 4] || 9) || nodes[a + 3] - nodes[b + 3]);
    for (const k of ord) {
      const x = X(nodes[k + 2]),
        y = Y(nodes[k + 3]),
        kd = nodes[k + 4],
        got = nodes[k + 7] || kd === 0 ? 1 : 0,
        can = nodes[k + 8],
        im = R.node(kd, kd === 0 ? 0 : nodes[k + 5], got),
        s = Math.round(im.width * sc);
      if (can) ART.glow(g, x, y, s * 0.95, TC(nodes[k + 5]), 0.34 + 0.2 * Math.sin(t * 3.4 + k));
      g.drawImage(im, x - (s >> 1), y - (s >> 1), s, s);
      if (can && kd < 3 && kd > 0) {
        // piedra apagada pero ya a tu alcance: asoma su color
        g.globalAlpha = 0.55 + 0.25 * Math.sin(t * 3.4 + k);
        g.drawImage(R.node(kd, nodes[k + 5], 1), x - (s >> 1), y - (s >> 1), s, s);
        g.globalAlpha = 1;
      }
      if (tv.n && tv.n[0] === nodes[k] && tv.n[1] === nodes[k + 1]) {
        const h = (s >> 1) + 4 + (Math.sin(t * 6) > 0 ? 1 : 0);
        g.fillStyle = '#f7ecd0';
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          g.fillRect(x + a * h - (a > 0 ? 5 : 0), y + b * h, 6, 2);
          g.fillRect(x + a * h, y + b * h - (b > 0 ? 4 : 0), 2, 6);
        }
      }
    }
    // rótulo de cada calle
    g.font = '600 21px "Grenze Gotisch",serif';
    g.textAlign = 'center';
    TXT.streets.forEach((n, i) => {
      const a = ((i + 0.5) * Math.PI) / 3 - Math.PI,
        x = X(Math.cos(a) * 2.55),
        y = Y(Math.sin(a) * 2.35);
      if (x < -60 || x > W + 60 || y < -20 || y > H + 20) return;
      g.fillStyle = '#050404';
      for (const [q, v] of [
        [-2, 0],
        [2, 0],
        [0, -2],
        [0, 2],
        [2, 2],
      ])
        g.fillText(n, x + q, y + v);
      g.fillStyle = '#f8cd72';
      g.fillText(n, x, y);
    });
    // penumbra en los bordes
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    vg.addColorStop(0, '#0000');
    vg.addColorStop(1, '#000d');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    g.putImageData(PAL.quantize(g.getImageData(0, 0, W, H), 16), 0, 0);
  }
  setInterval(() => {
    if (tab === 'tree' && !$('#panel').hidden && !document.hidden && performance.now() / 1000 - lastT > 0.08) drawTree();
  }, 100);
  function initTree() {
    tcv = $('#tree');
    const pt = new Map();
    let mv = 0,
      pd = 0;
    tcv.onpointerdown = (e) => {
      tcv.setPointerCapture(e.pointerId);
      pt.set(e.pointerId, [e.clientX, e.clientY]);
      mv = 0;
      pd = 0;
    };
    tcv.onpointermove = (e) => {
      const p = pt.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0],
        dy = e.clientY - p[1];
      p[0] = e.clientX;
      p[1] = e.clientY;
      mv += Math.hypot(dx, dy);
      if (pt.size === 1) {
        tv.x -= dx / tv.z;
        tv.y -= dy / tv.z;
      } else {
        const [a, b] = [...pt.values()],
          d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pd) tv.z = Math.max(46, Math.min(170, (tv.z * d) / pd));
        pd = d;
      }
      drawTree();
    };
    tcv.onpointerup = tcv.onpointercancel = (e) => {
      pt.delete(e.pointerId);
      pd = 0;
      if (mv < 9 && e.type === 'pointerup') {
        const r = tcv.getBoundingClientRect(),
          x = (e.clientX - r.left - r.width / 2) / tv.z + tv.x,
          y = (e.clientY - r.top - r.height / 2) / tv.z + tv.y;
        let b = 0.5,
          n = null;
        for (let k = 0; k < nodes.length; k += 10) {
          const d = Math.hypot(nodes[k + 2] - x, nodes[k + 3] - y);
          if (d < b) {
            b = d;
            n = [nodes[k], nodes[k + 1]];
          }
        }
        if (n && tv.n && n[0] === tv.n[0] && n[1] === tv.n[1]) light();
        else {
          tv.n = n;
          drawTree();
          tinfo();
        }
      }
    };
    tcv.onwheel = (e) => {
      e.preventDefault();
      tv.z = Math.max(46, Math.min(170, tv.z * Math.exp(-e.deltaY * 0.0014)));
      drawTree();
    };
    drawTree();
    tinfo();
  }
  function light() {
    if (tv.n && call('tree_alloc', ...tv.n)) {
      SND.play(17, 0.5);
      const t = $('.tp');
      if (t) t.innerHTML = `${TXT.treeHead(D.pts, D.nodes)}`;
    }
    drawTree();
    tinfo();
  }

  function doors() {
    D = hooks.data();
    const e = $('#doors'),
      col = ['#a9b8bd', '#c98f3c', '#b3262b'];
    e.innerHTML = `<h2>${TXT.doorsHead}</h2>${D.depth % 5 ? `<p>${TXT.doorsHint}</p>` : `<p class="lore">${TXT.chron[(D.depth / 5 - 1) % TXT.chron.length]}</p>`}<div class="ds">${D.doors
      .map((d, i) => {
        const n = [...Array(11).keys()].filter((k) => (d.mods >> k) & 1),
          b = d.depth % 5 === 0;
        return `<button class="door" data-door="${i}" style="--c:${col[Math.min(2, n.length < 1 ? 0 : n.length < 3 ? 1 : 2)]}">${ART.door(n.length < 1 ? 'iron' : n.length < 3 ? 'gold' : 'blood')}<b>${TXT.floor(d.depth)}${b ? ' · ' + TXT.bossTag : ''}</b><span class="rw">${b ? TXT.bossLoot : TXT.rew[d.reward][0] + ': ' + TXT.rew[d.reward][1].toLowerCase()}</span><ul>${n.map((k) => `<li>${TXT.mods[k][0]} <small>${TXT.mods[k][1]}</small></li>`).join('') || `<li><small>${TXT.noMods}</small></li>`}</ul>${n.length ? `<span class="bn">${TXT.doorBonus(n.length * 22, n.length * 12)}</span>` : ''}</button>`;
      })
      .join(
        '',
      )}</div><div class="acts" style="justify-content:center"><button class="b" data-dgear>${TXT.review(D.pts)}</button><button class="b" data-dstay>${TXT.stay}</button></div>`;
    e.hidden = false;
    $('#hud').classList.add('off');
  }
  // ── el inventario con el ratón: mirar al pasar, arrastrar para poner o quitar
  let over = null,
    drag = null,
    tap = { k: null, t: 0 };
  const cell = (e) => (tab === 'gear' && !$('#panel').hidden && e.target.closest ? e.target.closest('#panel [data-it]') : null);
  // enciende las casillas donde encaja el objeto
  const fits = (k) => {
    const i = k && k[0] === 'b' && get(k);
    document.querySelectorAll('.doll .it').forEach((q, n) => q.classList.toggle('can', !!i && (n === i.slot || (i.slot === 6 && n === 7))));
  };
  const look = (k) => {
    if (k === over) return;
    over = k;
    fits(k);
    const g = $('#gd');
    if (g) g.innerHTML = detail(get(k) ? k : sel);
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || drag?.on) return;
    const c = cell(e);
    // al salir de una casilla se queda lo último que se miró, salvo que haya algo fijado
    if (c) look(c.dataset.it);
    else if (over && sel) look(null);
    else fits(null);
  });
  document.addEventListener('pointerdown', (e) => {
    const c = cell(e);
    if (e.button || !c || !get(c.dataset.it)) return;
    drag = { k: c.dataset.it, x: e.clientX, y: e.clientY, on: false, el: c, id: e.pointerId };
    // con el dedo, deslizar es desplazar la página: para coger un objeto hay que mantenerlo pulsado un momento
    if (e.pointerType !== 'mouse') {
      drag.hold = setTimeout(() => {
        if (!drag) return;
        lift();
        move(drag.x, drag.y);
        if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
      }, 170);
    }
  });
  // coge el objeto: enseña dónde encaja y, con el dedo, qué se gana y qué se pierde
  function lift() {
    drag.on = true;
    drag.g = drag.el.cloneNode(true);
    drag.g.className = 'it ghost';
    drag.g.removeAttribute('data-it');
    drag.g.style.width = drag.g.style.height = drag.el.offsetWidth + 'px';
    $('#panel').append(drag.g);
    drag.el.classList.add('gone');
    fits(drag.k);
    if (drag.k[0] === 'e') $('.bag').classList.add('can');
    if (!drag.hold) return;
    clearTimeout(tap.w);
    $('#panel .body').scrollTo({ top: 0, behavior: 'smooth' });
    drag.c = document.createElement('div');
    drag.c.className = 'vsc';
    $('#panel').append(drag.c);
    weigh();
  }
  // la tarjeta de comparar mientras se arrastra; sobre un anillo concreto, compara con ese
  function weigh(at) {
    const i = get(drag.k),
      bag = drag.k[0] === 'b';
    if (bag && i.slot === 6) at = at === 6 || at === 7 ? at : i.to;
    else at = undefined;
    if (drag.at === at && drag.c.firstChild) return;
    drag.at = at;
    drag.c.style.setProperty('--c', RC[i.rar]);
    const same = at === undefined || at === i.to;
    drag.c.innerHTML = `<h3>${TXT.item(i)}</h3>${bag ? `${same ? `<div class="cmp"><div>${TXT.swap[0]} ${pct(i.dd)}</div><div>${TXT.swap[1]} ${pct(i.de)}</div></div>` : ''}${versus(i, at)}` : ''}<p class="hint">${bag ? TXT.dropOn : TXT.dropOff}</p>`;
  }
  function move(x, y) {
    // el dedo tapa lo que lleva: el objeto va un poco por encima
    const up = drag.hold ? 34 : 0;
    drag.g.style.transform = `translate(${x}px,${y - up}px) translate(-50%,-50%)`;
    if (drag.c) {
      const s = document.elementFromPoint(x, y - up)?.closest?.('.doll [data-it]')?.dataset.it;
      weigh(s && +s.slice(1));
    }
  }
  // mientras se lleva algo, la página no se desplaza
  document.addEventListener('touchmove', (e) => drag?.on && e.cancelable && e.preventDefault(), { passive: false });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (e.pointerId !== drag.id) return;
    if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > (drag.hold ? 10 : 7)) {
      if (drag.hold) {
        clearTimeout(drag.hold);
        drag = null;
        return;
      }
      lift();
    }
    if (drag.on) move(e.clientX, e.clientY);
  });
  const drop = (e) => {
    if (drag && e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    clearTimeout(d?.hold);
    if (!d?.on) return;
    d.g.remove();
    d.c?.remove();
    d.el.classList.remove('gone');
    $('.bag')?.classList.remove('can');
    fits(null);
    // el clic que sigue a un arrastre no cuenta
    const eat = (q) => q.stopPropagation();
    addEventListener('click', eat, true);
    setTimeout(() => removeEventListener('click', eat, true), 40);
    tap.k = null;
    if (e.type !== 'pointerup') return;
    const t = document.elementFromPoint(e.clientX, e.clientY - (d.hold ? 34 : 0)),
      s = t?.closest('.doll [data-it]')?.dataset.it;
    if (d.k[0] === 'b' && t?.closest('.doll')) swap(d.k, s === 'e7' ? 1 : s === 'e6' ? 0 : undefined);
    else if (d.k[0] === 'e' && t && !t.closest('.doll')) swap(d.k); // fuera del cuerpo todo es zurrón
  };
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);
  document.addEventListener('contextmenu', (e) => {
    const c = cell(e);
    // en el móvil, mantener pulsado también pide el menú: ahí ya se está arrastrando
    if (c && !drag) swap(c.dataset.it);
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !w) return;
    const d = b.dataset;
    const off = e.target.closest('[data-off]');
    if (off) return swap(off.dataset.off);
    if (b.closest('#panel')) {
      msg = '';
      const i = sel && +sel.slice(1);
      if ('close' in d) return close();
      if (d.tab) {
        tab = d.tab;
        pick = null;
        sel = null;
        return draw();
      }
      if (d.it) {
        const now = performance.now(),
          twice = tap.k === d.it && now - tap.t < 380;
        tap = { k: twice ? null : d.it, t: now, w: tap.w };
        clearTimeout(tap.w);
        if (twice && get(d.it)) return swap(d.it);
        const pin = () => {
          sel = get(d.it) ? d.it : null;
          sub = -1;
          draw();
        };
        // en el móvil la ficha tapa la bolsa: espera al posible segundo toque para que no caiga sobre un botón
        if (e.pointerType !== 'touch' || !get(d.it)) return pin();
        tap.w = setTimeout(() => tab === 'gear' && !$('#panel').hidden && pin(), 300);
        return;
      }
      if (d.pick) {
        const [s, k] = d.pick.split(',').map(Number);
        pick = { s, k };
        return draw();
      }
      if ('back' in d) {
        pick = null;
        return draw();
      }
      if (d.set) {
        if (pick.k < 0) call('set_skill', pick.s, +d.set);
        else call('set_sup', pick.s, pick.k, +d.set);
        pick = null;
        SND.play(16, 0.6);
        return draw();
      }
      if (d.up) {
        if (call('up_gem', +d.up)) SND.play(16, 0.8);
        return draw();
      }
      if (d.craft) {
        const r = call('craft', sel[0] === 'b' ? 1 : 0, i, +d.craft, +d.p || 0);
        if (r === 6) sel = null;
        if (r >= 6) sub = -1;
        if (r) {
          SND.play(r === 5 && +d.craft === 4 ? 21 : r > 1 ? 15 : 14, 0.7);
          msg = (+d.craft === 4 && TXT.corruptR[r]) || (r === 6 && TXT.votiveDone) || '';
        }
        return draw();
      }
      if (d.bro) {
        bro = +d.bro;
        SND.play(16, 0.4);
        return tinfo();
      }
      if (d.sub) {
        sub = +d.sub;
        return draw();
      }
      if (d.sw) {
        hooks.opt[d.sw] = !hooks.opt[d.sw];
        hooks.optset();
        return draw();
      }
      switch (d.act) {
        case 'none':
          sel = null;
          draw();
          break;
        case 'equip': {
          const u = get(sel).id;
          call('equip', i, get(sel).to === 7 ? 1 : 0);
          const n = D.equip.findIndex((q) => q && q.id === u);
          sel = 'e' + n;
          SND.play(27, 0.9);
          draw();
          break;
        }
        case 'unequip':
          call('unequip', i);
          sel = null;
          draw();
          break;
        case 'melt':
          call('melt', i);
          sel = D.bag.length ? 'b' + Math.min(i, D.bag.length - 1) : null;
          SND.play(13);
          draw();
          break;
        case 'm1':
          call('melt_upto', 1);
          sel = null;
          SND.play(13);
          draw();
          break;
        case 'm2':
          for (let k = D.bag.length - 1; k >= 0; k--) if (D.bag[k].rar === 2 && D.bag[k].dd + D.bag[k].de <= 0) w.melt(k);
          sel = null;
          SND.play(13);
          draw();
          break;
        case 'light':
          light();
          break;
        case 'bro':
          bro = bro === null ? -1 : null;
          tv.n = null;
          tinfo();
          break;
        case 'ctr':
          tv.x = tv.y = 0;
          tv.z = 92;
          tv.n = null;
          drawTree();
          tinfo();
          break;
        case 'reset':
          call('tree_reset');
          draw();
          break;
        case 'go':
          call('travel', Math.max(1, +$('#dep').value || 1));
          close();
          hooks.entered();
          break;
        case 'copy': {
          const c = $('#code');
          navigator.clipboard?.writeText(c.value).then(
            () => {
              b.textContent = TXT.copied;
            },
            () => {
              c.select();
              b.textContent = TXT.copyHand;
            },
          );
          break;
        }
        case 'load':
          if (hooks.load($('#code').value)) {
            close();
            hooks.entered();
          } else b.textContent = TXT.badCode;
          break;
        case 'quit':
          close();
          hooks.quit();
          break;
      }
      return;
    }
    if (d.door) {
      $('#doors').hidden = true;
      $('#hud').classList.remove('off');
      w.pick_door(+d.door);
      hooks.entered();
    } else if ('dgear' in d) {
      open(D.pts ? 'tree' : 'gear');
    } else if ('dstay' in d) {
      $('#doors').hidden = true;
      $('#hud').classList.remove('off');
      hooks.stay();
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'lng') {
      hooks.lang(e.target.value);
      msg = '';
      draw();
    }
    if (e.target.id === 'fil') call('set_filter', +e.target.value);
    if (e.target.id === 'bri') {
      hooks.opt.bri = +e.target.value;
      hooks.optset();
    }
    if (e.target.id.startsWith('v-')) {
      hooks.opt[e.target.id.slice(2)] = +e.target.value;
      hooks.optset();
    }
    if (e.target.id === 'qua') {
      hooks.opt.q = +e.target.value;
      hooks.optset();
    }
  });
  addEventListener('resize', () => {
    if (!$('#panel').hidden && tab === 'tree') drawTree();
  });
  return {
    init(wasm, h) {
      w = wasm;
      hooks = h;
    },
    open,
    close,
    doors,
    get isOpen() {
      return !$('#panel').hidden;
    },
    get tab() {
      return tab;
    },
    redraw() {
      if (!$('#panel').hidden) draw();
    },
  };
})();

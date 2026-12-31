// Nombres, descripciones e iconos.
'use strict';
const TXT = (() => {
  const elc = ['#e9dcc4', '#ff7a35', '#74c4ff', '#b9a5ff'];
  const skc = ['#ff6a2a', '#a58bff', '#6fc6ff', '#d8c08a', '#c9b48e', '#e2d6c2', '#c98a5a', '#9c86ff', '#7fd4e8', '#ff4f22', '#e8dccb'];
  const suc = [
    '#7fe0c4',
    '#7fe0c4',
    '#7fe0c4',
    '#7fe0c4',
    '#7fe0c4',
    '#7fe0c4',
    '#d79bff',
    '#e6c98a',
    '#e6c98a',
    '#d79bff',
    '#ff7a35',
    '#74c4ff',
    '#b9a5ff',
    '#ff6b78',
    '#ff6b78',
    '#ff7a35',
    '#ff6b78',
    '#ff6b78',
  ];
  // por atributo: [es porcentaje, lleva decimales]
  const unit = [[0, 0], [1, 0], [0, 0], [1, 0], [0, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [0, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 0], [1, 0], [1, 0], [1, 0], [0, 1], [1, 0], [1, 0], [1, 0], [0, 0]];
  const load = () => {
    try {
      return localStorage.getItem('sima.lang');
    } catch {
      return null;
    }
  };
  // la primera vez, el idioma del navegador
  const own = (navigator.language || '').slice(0, 2);
  let lang = LANG[load()] ? load() : LANG[own] ? own : 'en';
  const L = () => LANG[lang];
  // crear un formateador cuesta mil veces más que usarlo: uno por idioma y número de decimales
  const fmts = {};
  const num = (v, d = 0) => {
    const a = Math.abs(v),
      f = (x, m) => (fmts[lang + m] ??= new Intl.NumberFormat(L().locale, { maximumFractionDigits: m })).format(x);
    if (a >= 1e6) return f(v / 1e6, 2) + ' M';
    if (a >= 1e4) return f(v / 1e3, 1) + ' k';
    return f(v, d);
  };
  const stat = (i, v) => L().stat(num(v, unit[i][1] ? (v < 10 ? 1 : 0) : 0), unit[i][0], L().stats[i]);
  const syl = [
      ['Vor', 'Mal', 'Ish', 'Gor', 'Ulth', 'Sar', 'Nek', 'Az', 'Bel', 'Dro'],
      ['ga', 'the', 'ra', 'mo', 'zu', 'ri', 'ka', 'lo'],
      ['th', 'nar', 'x', 'dun', 'rak', 'mir', 'gul', 'zeth'],
    ];
  // el Matacandelas no tiene nombre: nadie que lo viera de cerca volvió para ponérselo
  const boss = (d, t) => (t === 4 ? '' : syl[0][(d * 7) % 10] + syl[1][(d * 3) % 8] + syl[2][(d * 5) % 8] + ', ') + L().bossT[t];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  function item(it) {
    const l = L();
    if (it.u >= 0) return l.uq[it.u][0];
    const b = l.base[it.slot][it.base];
    if (it.rar === 0) return b;
    const nm = it.nm % 10000;
    return it.rar === 1 ? l.magic(b, l.adj[nm % l.adj.length], it.slot, it.base) : l.rare(b, l.of[(nm >> 5) % l.of.length]);
  }
  // iconos: trazos en una caja de 24
  const I = {
    s0: '<path d="M12 3c1 4 6 5 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-8z"/>',
    s1: '<path d="M13 2 6 13h5l-2 9 9-13h-6l3-7z"/>',
    s2: '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10M12 6l-2.500-2M12 6l2.500-2M12 18l-2.500 2M12 18l2.500 2M7 9l-3 .5M7 9 6.500 6M17 15l3-.5M17 15l.5 3M17 9l3 .5M17 9l.5-3M7 15l-3-.5M7 15l-.5 3" fill="none" stroke-width="1.600"/>',
    s3: '<path d="M12 21 12 4M12 3l-2.500 4h5zM11 20 5 6M4.200 4.500 3.800 9l4.300-1.800zM13 20 19 6M19.800 4.500l.4 4.500-4.300-1.800z"/>',
    s4: '<path d="M6 3l-1 9M12 2l-1 12M18 3l-1 9M4 12l1 4 2-3.500zM10 14l1 5 2-4.500zM16 12l1 4 2-3.500z"/><path d="M4 21h16" fill="none"/>',
    s5: '<path d="M12 12c0-3 5-3 5 1s-8 6-10 0 3-10 8-9 7 6 6 10M12 12c0 3-5 2-4-2" fill="none" stroke-width="2"/>',
    s6: '<path d="M12 2l-3 6 4 3-5 5 3 1-2 5 8-8-4-1 4-5-4-2z"/>',
    s7: '<circle cx="12" cy="12" r="6"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2" fill="none"/>',
    s8: '<path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM9 13a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm6 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" fill-rule="evenodd"/>',
    s9: '<path d="M14 9a6 6 0 1 1-6 6c0-3 3-3 6-6z" transform="translate(-2 0)"/><path d="M14 9l7-7M17 12l5-5M11 6l4-4" fill="none" stroke-width="2"/>',
    s10: '<path d="M3 20C14 19 20 13 21 3 17 10 12 14 3 20z"/><path d="M3 14c7-1 11-5 12-11" fill="none"/>',
    u0: '<path d="M4 12h6M10 12l9-7M10 12h10M10 12l9 7" fill="none" stroke-width="2"/>',
    u1: '<path d="M3 6l7 5-4 5 8 3 7-7" fill="none" stroke-width="2"/><circle cx="10" cy="11" r="2"/><circle cx="6" cy="16" r="2"/><circle cx="14" cy="19" r="2"/>',
    u2: '<path d="M2 12h17M16 8l5 4-5 4" fill="none" stroke-width="2"/><path d="M9 5v14M13 5v14" fill="none"/>',
    u3: '<path d="M12 21v-8L5 5M12 13l7-8M5 5v5M5 5h5M19 5v5M19 5h-5" fill="none" stroke-width="2"/>',
    u4: '<path d="M4 8h11a5 5 0 0 1 0 10H8M8 4 4 8l4 4" fill="none" stroke-width="2"/>',
    u5: '<circle cx="12" cy="12" r="8" fill="none" stroke-width="2"/><circle cx="12" cy="12" r="2.500"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" fill="none"/>',
    u6: '<path d="M8 5a9 9 0 0 0 0 14M12 7a6 6 0 0 0 0 10M4 3a13 13 0 0 0 0 18" fill="none" stroke-width="2"/><circle cx="17" cy="12" r="3"/>',
    u7: '<path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6M4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5" fill="none" stroke-width="2"/>',
    u8: '<path d="M3 9h6V3M21 9h-6V3M3 15h6v6M21 15h-6v6" fill="none" stroke-width="2"/><circle cx="12" cy="12" r="2"/>',
    u9: '<path d="M3 5l7 7-7 7M12 5l7 7-7 7" fill="none" stroke-width="2.500"/>',
    u13: '<path d="M20 3 9 14l-2-2-2 5-2 4 4-2 5-2-2-2L21 4z"/>',
    u14: '<path d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/>',
    u15: '<path d="M12 1l2.500 6L20 4l-2 5.500 5 2.500-5 2.500L20 20l-5.500-3L12 23l-2.500-6L4 20l2-5.500L1 12l5-2.500L4 4l5.500 3z"/>',
    u16: '<path d="M5 2c9 0 14 4 15 10-4-3-7-3-10-2v12H7V9C4 8 4 5 5 2z"/>',
    u17: '<path d="M6 10V6a2 2 0 0 1 3-1 2 2 0 0 1 4-1 2 2 0 0 1 3 1 2 2 0 0 1 3 2v7a6 6 0 0 1-6 6h-2c-3 0-6-3-7-7 0-2 1-3 2-3z"/>',
    dash: '<path d="M14 4c3 2 5 5 5 8s-2 6-5 8c1-3 1-5 0-6H3M9 10H4M10 18H6" fill="none" stroke-width="2.200"/>',
    flask: '<path d="M9 2h6v2h-1v5a7 7 0 1 1-4 0V4H9z"/>',
    i0: '<path d="M20 3 9 14M7 12l5 5M9 15l-5 6" fill="none" stroke-width="2.400"/>',
    i1: '<path d="M4 20V11a8 8 0 0 1 16 0v9h-5v-7H9v7z"/>',
    i2: '<path d="M7 3l5 3 5-3 4 4-3 4v10H6V11L3 7z"/>',
    i3: '<path d="M7 21v-6l-3-4 2-1 2 2V4h2v6l1-7h2l0 7 2-6 2 1-2 8 0 8z"/>',
    i4: '<path d="M8 3h6v10l6 4v4H7z"/>',
    i5: '<path d="M5 3c0 6 3 9 7 9s7-3 7-9" fill="none" stroke-width="1.800"/><path d="M12 12l4 5-4 5-4-5z"/>',
    i6: '<circle cx="12" cy="15" r="6.500" fill="none" stroke-width="2.200"/><path d="M12 2l3.500 3.500L12 9 8.500 5.500z"/>',
    bag: '<path d="M8 7a4 4 0 0 1 8 0h3l1 13H4L5 7zM10 7h4a2 2 0 0 0-4 0z" fill-rule="evenodd"/>',
    gem: '<path d="M6 3h12l4 6-10 13L2 9z"/>',
    star: '<circle cx="12" cy="4" r="2.500"/><circle cx="4" cy="13" r="2.500"/><circle cx="20" cy="13" r="2.500"/><circle cx="12" cy="20" r="2.500"/><path d="M12 4 4 13l8 7 8-7zM4 13h16" fill="none"/>',
    gear: '<path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke-width="2.400"/>',
    x: '<path d="M5 5l14 14M19 5 5 19" fill="none" stroke-width="2.400"/>',
  };
  I.u10 = I.s0;
  I.u11 = I.s2;
  I.u12 = I.s1;
  I.i7 = I.i6;
  const ico = (k, c = 'currentColor') =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${c}" stroke="${c}" stroke-width="1.200" stroke-linecap="round" stroke-linejoin="round">${I[k] || ''}</svg>`;
  const api = {
    raw: (k) => I[k] || '',
    elc,
    skc,
    suc,
    stat,
    num,
    item,
    boss,
    ico,
    cap,
    tags: [27, 25, 26, 25, 26, 6, 30, 27, 25, 26, 31],
    need: [8, 1, 1, 1, 1, 1, 16, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    get lang() {
      return lang;
    },
    set lang(k) {
      if (LANG[k]) lang = k;
      document.documentElement.lang = lang;
    },
  };
  // las tablas se leen siempre del idioma activo
  for (const k in LANG.en) if (!(k in api)) Object.defineProperty(api, k, { get: () => L()[k] });
  api.lang = lang;
  return api;
})();

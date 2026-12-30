// Comprueba que todos los idiomas tienen la misma forma: node tools/lang.mjs
import fs from 'fs';
const LANG = new Function(fs.readFileSync(new URL('../web/lang.js', import.meta.url), 'utf8') + ';return LANG')(),
  bad = [];
const cmp = (a, b, p) => {
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b)) bad.push(p + ': distinto tipo');
  else if (a && typeof a === 'object')
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in a) || !(k in b)) bad.push(`${p}.${k}: falta`);
      else cmp(a[k], b[k], `${p}.${k}`);
    }
};
for (const k in LANG) cmp(LANG.en, LANG[k], k);
console.log(bad.join('\n') || 'idiomas: ' + Object.keys(LANG).join(', '));
process.exit(bad.length ? 1 : 0);

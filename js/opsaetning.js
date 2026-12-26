// Fælles opsætning + kodning af opsætningen i linket.
// Linkformat (version 1), alle mål i mm:
//   ?v=1&l=300&b=200&h=150[&bl=280&bb=180]&n=2&nh=70-70&sa=50&type=gitter|enkelt&laas=1|0&t=3
// tp er tilpasningen ved skrå kasse: bund, niveau (standard, udelades) eller vaeg.
// sb udelades, når slidsbredden er lig papykkelsen.
// vl og vt er de valgte strimmelpositioner for langsgående og tværgående strimler.
//   Niveauer adskilles af "_", indeks (0-baseret) af ".". "*" = alle positioner, "-" = ingen.
//   Parametrene udelades, når alle positioner har en strimmel.
// pt er skillepladernes tykkelse. Den udelades, når den er lig papykkelsen t. (tp er tilpasningen.)
// bl/bb udelades når bunden har samme mål som toppen. nh er højden på hvert niveau, adskilt af "-".

export const STANDARD = {
  l: 300, b: 200, h: 150,
  bundMindre: false, bl: 280, bb: 180,
  n: 2, nh: [72, 72],
  sa: 50,
  type: 'gitter',
  laas: true,
  t: 3,
  pt: null,
  sb: null,
  tp: 'niveau',
  valg: null,
};

const tal = (v, fallback) => {
  const x = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(x) ? x : fallback;
};

export function laesLink(search = location.search, hash = location.hash) {
  let q = new URLSearchParams(search);
  if (![...q.keys()].length && hash.includes('=')) {
    q = new URLSearchParams(hash.replace(/^#\/?\??/, ''));
  }
  if (![...q.keys()].length) return { ...STANDARD, nh: [...STANDARD.nh] };
  const o = { ...STANDARD };
  o.l = tal(q.get('l'), o.l);
  o.b = tal(q.get('b'), o.b);
  o.h = tal(q.get('h'), o.h);
  o.bundMindre = q.has('bl') || q.has('bb');
  o.bl = tal(q.get('bl'), o.l);
  o.bb = tal(q.get('bb'), o.b);
  o.n = Math.max(1, Math.min(8, Math.round(tal(q.get('n'), o.n))));
  if (q.get('nh')) {
    o.nh = q.get('nh').split(/[-,]/).map((s) => tal(s, 0)).filter((x) => x > 0);
  } else {
    o.nh = [];
  }
  while (o.nh.length < o.n) o.nh.push(o.nh.length ? o.nh[o.nh.length - 1] : Math.round((o.h - (o.n - 1) * o.t) / o.n));
  o.nh = o.nh.slice(0, o.n);
  o.sa = tal(q.get('sa'), o.sa);
  o.type = q.get('type') === 'enkelt' ? 'enkelt' : 'gitter';
  o.laas = q.get('laas') !== '0';
  o.t = tal(q.get('t'), o.t);
  o.sb = q.has('sb') ? tal(q.get('sb'), null) : null;
  o.pt = q.has('pt') ? tal(q.get('pt'), null) : null;
  if (o.pt != null && !(o.pt > 0)) o.pt = null;
  const tp = q.get('tp') ?? q.get('tilpasning');
  o.tp = ['bund', 'niveau', 'vaeg'].includes(tp) ? tp : 'niveau';
  o.valg = laesValg(q.get('vl'), q.get('vt'), o.n);
  return o;
}

function laesRetning(tekst) {
  if (tekst == null) return null;
  return tekst.split('_').map((del) => {
    if (del === '*' || del === '') return null;
    if (del === '-') return [];
    return [...new Set(del.split('.').map((x) => Number(x)).filter((k) => Number.isInteger(k) && k >= 0))].sort((a, b) => a - b);
  });
}

function laesValg(vl, vt, n) {
  if (vl == null && vt == null) return null;
  const L = laesRetning(vl) || [];
  const T = laesRetning(vt) || [];
  const valg = [];
  for (let i = 0; i < n; i++) valg.push({ langs: L[i] ?? null, tvaers: T[i] ?? null });
  return valg.every((v) => v.langs == null && v.tvaers == null) ? null : valg;
}

const fmt = (x) => String(Math.round(x * 10) / 10);

export function kodLink(o, base = location.href.split(/[?#]/)[0]) {
  const p = new URLSearchParams();
  p.set('v', '1');
  p.set('l', fmt(o.l)); p.set('b', fmt(o.b)); p.set('h', fmt(o.h));
  if (o.bundMindre) { p.set('bl', fmt(o.bl)); p.set('bb', fmt(o.bb)); }
  p.set('n', String(o.n));
  p.set('nh', o.nh.slice(0, o.n).map(fmt).join('-'));
  p.set('sa', fmt(o.sa));
  p.set('type', o.type);
  if (o.type === 'enkelt') p.set('laas', o.laas ? '1' : '0');
  p.set('t', fmt(o.t));
  if (o.sb != null && o.sb !== '' && Number(o.sb) !== Number(o.t)) p.set('sb', fmt(Number(o.sb)));
  if (o.pt != null && o.pt !== '' && Number(o.pt) > 0 && Number(o.pt) !== Number(o.t)) p.set('pt', fmt(Number(o.pt)));
  if (o.bundMindre && o.tp && o.tp !== 'niveau') p.set('tp', o.tp);
  const kodRetning = (key) => {
    if (!Array.isArray(o.valg)) return null;
    let nogen = false;
    const dele = [];
    for (let i = 0; i < o.n; i++) {
      const liste = o.valg[i] && o.valg[i][key];
      if (!Array.isArray(liste)) dele.push('*');
      else { nogen = true; dele.push(liste.length ? [...liste].sort((a, b) => a - b).join('.') : '-'); }
    }
    return nogen ? dele.join('_') : null;
  };
  if (o.type !== 'enkelt') {
    const vl = kodRetning('langs');
    const vt = kodRetning('tvaers');
    if (vl) p.set('vl', vl);
    if (vt) p.set('vt', vt);
  }
  return `${base}?${p.toString()}`;
}

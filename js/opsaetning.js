// Fælles opsætning + kodning af opsætningen i linket.
// Linkformat (version 1), alle mål i mm:
//   ?v=1&l=300&b=200&h=150[&bl=280&bb=180]&n=2&nh=72-72&sa=50[&sab=80]&type=gitter|enkelt&laas=1|0&t=3
// Parametre udelades, når de svarer til den tidligere adfærd:
//   sab  = fælles slidsafstand langs bredden. Udelades når lig sa.
//   nsa  = slidsafstand langs længden pr. niveau, adskilt af "-". Udelades når alle niveauer har sa.
//   nsb  = slidsafstand langs bredden pr. niveau, adskilt af "-". Udelades når alle niveauer har sab (eller sa).
//   nt   = skillevæggenes (strimlernes) papykkelse pr. niveau, adskilt af "-". Udelades når alle har tykkelsen t.
//   pt   = fælles tykkelse for niveaudelerne (skillepladerne). Udelades når lig t (og niveauer ikke varierer). (tp er tilpasningen.)
//   np   = niveaudelernes tykkelse pr. niveau (pladen oven på niveauet), adskilt af "-". Udelades når alle plader har samme tykkelse.
//   sb   = slidsbredde. Udelades når den følger niveauets skillevægstykkelse.
//   il, ib = indsatsens længde og bredde, hvis mindre end kassen.
//   luft = ønsket fri luft til toppen af kassen. Udelades når 0.
//   tp   = tilpasning ved skrå kasse: bund, niveau (standard, udelades) eller vaeg.
//   vl, vt = valgte strimmelpositioner for langsgående og tværgående strimler.

export const STANDARD = {
  l: 300, b: 200, h: 150,
  bundMindre: false, bl: 280, bb: 180,
  n: 2, nh: [72, 72],
  nt: [3, 3],
  np: [null, null],
  nsa: [50, 50],
  nsb: [50, 50],
  sa: 50,
  sab: 50,
  il: null,
  ib: null,
  luft: 0,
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

export function maksIndsatsMaal(o) {
  return {
    l: o.bundMindre ? Math.min(o.l, o.bl) : o.l,
    b: o.bundMindre ? Math.min(o.b, o.bb) : o.b,
  };
}

function laesListe(tekst) {
  if (!tekst) return [];
  return tekst.split('-').map((s) => tal(s, 0));
}

// Fylder en liste op til n værdier. Manglende værdier gentager den sidste gyldige, ellers fallback.
function fyldListe(liste, n, fallback, gyldig = (x) => x > 0) {
  const ud = liste.slice(0, n).map((x) => (gyldig(x) ? x : null));
  while (ud.length < n) ud.push(null);
  for (let i = 0; i < n; i++) {
    if (ud[i] == null) ud[i] = i > 0 && ud[i - 1] != null ? ud[i - 1] : fallback;
  }
  return ud;
}

export function laesLink(search = location.search, hash = location.hash) {
  let q = new URLSearchParams(search);
  if (![...q.keys()].length && hash.includes('=')) {
    q = new URLSearchParams(hash.replace(/^#\/?\??/, ''));
  }
  if (![...q.keys()].length) {
    return { ...STANDARD, nh: [...STANDARD.nh], nt: [...STANDARD.nt], np: [...STANDARD.np], nsa: [...STANDARD.nsa], nsb: [...STANDARD.nsb] };
  }
  const o = { ...STANDARD };
  o.l = tal(q.get('l'), o.l);
  o.b = tal(q.get('b'), o.b);
  o.h = tal(q.get('h'), o.h);
  o.bundMindre = q.has('bl') || q.has('bb');
  o.bl = tal(q.get('bl'), o.l);
  o.bb = tal(q.get('bb'), o.b);
  o.n = Math.max(1, Math.min(8, Math.round(tal(q.get('n'), o.n))));
  o.t = tal(q.get('t'), o.t);
  if (!(o.t > 0)) o.t = STANDARD.t;
  o.pt = q.has('pt') ? tal(q.get('pt'), null) : null;
  if (o.pt != null && !(o.pt > 0)) o.pt = null;
  const ptEff = o.pt ?? o.t;

  o.nt = fyldListe(laesListe(q.get('nt')), o.n, o.t);
  o.t = o.nt[0] ?? o.t;

  // np: tykkelse på niveaudeleren oven på hvert niveau. null = følg fælles pt, ellers t.
  if (q.get('np')) {
    const raa = laesListe(q.get('np'));
    o.np = [];
    for (let i = 0; i < o.n; i++) o.np.push(raa[i] > 0 ? raa[i] : null);
  } else {
    o.np = Array.from({ length: o.n }, () => null);
  }

  o.luft = q.has('luft') ? Math.max(0, tal(q.get('luft'), 0)) : 0;

  if (q.get('nh')) {
    o.nh = q.get('nh').split(/[-,]/).map((s) => tal(s, 0)).filter((x) => x > 0);
  } else {
    o.nh = [];
  }
  while (o.nh.length < o.n) {
    o.nh.push(o.nh.length ? o.nh[o.nh.length - 1] : Math.max(1, Math.round((o.h - (o.n - 1) * ptEff - o.luft) / o.n)));
  }
  o.nh = o.nh.slice(0, o.n);

  o.sa = tal(q.get('sa'), o.sa);
  if (!(o.sa > 0)) o.sa = STANDARD.sa;
  o.sab = q.has('sab') ? tal(q.get('sab'), o.sa) : o.sa;
  if (!(o.sab > 0)) o.sab = o.sa;
  o.nsa = q.get('nsa') ? fyldListe(laesListe(q.get('nsa')), o.n, o.sa) : Array.from({ length: o.n }, () => o.sa);
  o.nsb = q.get('nsb') ? fyldListe(laesListe(q.get('nsb')), o.n, o.sab) : Array.from({ length: o.n }, () => o.sab);

  o.il = q.has('il') ? tal(q.get('il'), null) : null;
  if (o.il != null && !(o.il > 0)) o.il = null;
  o.ib = q.has('ib') ? tal(q.get('ib'), null) : null;
  if (o.ib != null && !(o.ib > 0)) o.ib = null;

  o.type = q.get('type') === 'enkelt' ? 'enkelt' : 'gitter';
  o.laas = q.get('laas') !== '0';
  o.sb = q.has('sb') ? tal(q.get('sb'), null) : null;
  if (o.sb != null && !(o.sb > 0)) o.sb = null;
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
const ens = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-9;

// Effektiv tykkelse på niveaudeleren oven på niveau i.
export function pladeTykkelseFor(o, i) {
  const v = Array.isArray(o.np) ? o.np[i] : null;
  if (v != null && v !== '' && Number(v) > 0) return Number(v);
  if (o.pt != null && o.pt !== '' && Number(o.pt) > 0) return Number(o.pt);
  const t0 = Array.isArray(o.nt) && Number(o.nt[0]) > 0 ? Number(o.nt[0]) : Number(o.t);
  return t0 > 0 ? t0 : 3;
}

export function kodLink(o, base = location.href.split(/[?#]/)[0]) {
  const p = new URLSearchParams();
  p.set('v', '1');
  p.set('l', fmt(o.l)); p.set('b', fmt(o.b)); p.set('h', fmt(o.h));
  if (o.bundMindre) { p.set('bl', fmt(o.bl)); p.set('bb', fmt(o.bb)); }
  p.set('n', String(o.n));
  p.set('nh', o.nh.slice(0, o.n).map(fmt).join('-'));

  const nsa = Array.from({ length: o.n }, (_, i) => (Array.isArray(o.nsa) && Number(o.nsa[i]) > 0 ? Number(o.nsa[i]) : Number(o.sa) || 50));
  const nsb = Array.from({ length: o.n }, (_, i) => (Array.isArray(o.nsb) && Number(o.nsb[i]) > 0 ? Number(o.nsb[i]) : Number(o.sab) || nsa[i]));
  const sa = nsa[0];
  const sab = nsb[0];
  p.set('sa', fmt(sa));
  if (!ens(sab, sa)) p.set('sab', fmt(sab));
  if (o.type !== 'enkelt') {
    if (nsa.some((v) => !ens(v, sa))) p.set('nsa', nsa.map(fmt).join('-'));
    if (nsb.some((v) => !ens(v, sab))) p.set('nsb', nsb.map(fmt).join('-'));
  }

  p.set('type', o.type);
  if (o.type === 'enkelt') p.set('laas', o.laas ? '1' : '0');

  const ntListe = [];
  for (let i = 0; i < o.n; i++) {
    const v = Array.isArray(o.nt) ? Number(o.nt[i]) : Number(o.t);
    ntListe.push(v > 0 ? v : Number(o.t) || 3);
  }
  const tBasis = ntListe[0] ?? Number(o.t) ?? 3;
  const ntAfviger = ntListe.some((v) => !ens(v, tBasis));
  p.set('t', fmt(tBasis));
  if (ntAfviger) p.set('nt', ntListe.map(fmt).join('-'));

  if (o.sb != null && o.sb !== '' && Number(o.sb) > 0 && (ntAfviger || !ens(Number(o.sb), tBasis))) {
    p.set('sb', fmt(Number(o.sb)));
  }

  // Niveaudelere: kun pladerne oven på niveau 1..n-1 tæller.
  const plader = [];
  for (let i = 0; i < o.n - 1; i++) plader.push(pladeTykkelseFor(o, i));
  if (plader.length) {
    const alleEns = plader.every((v) => ens(v, plader[0]));
    if (alleEns) {
      if (ntAfviger || !ens(plader[0], tBasis)) p.set('pt', fmt(plader[0]));
    } else {
      p.set('np', plader.map(fmt).join('-'));
    }
  }

  const maks = maksIndsatsMaal(o);
  if (o.il != null && o.il !== '' && Number(o.il) > 0 && (Number(o.il) < maks.l - 1e-9 || Number(o.il) < o.l - 1e-9)) {
    p.set('il', fmt(Number(o.il)));
  }
  if (o.ib != null && o.ib !== '' && Number(o.ib) > 0 && (Number(o.ib) < maks.b - 1e-9 || Number(o.ib) < o.b - 1e-9)) {
    p.set('ib', fmt(Number(o.ib)));
  }
  if (o.luft != null && Number(o.luft) > 1e-9) {
    p.set('luft', fmt(Number(o.luft)));
  }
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

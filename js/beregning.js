// Papindsats Beregning – målliste ud fra kassens indvendige mål.
//
// Input er opsætningen fra opsaetning.js (alle mål i mm):
//   l, b, h            indvendig længde, bredde og højde ved toppen
//   bundMindre, bl, bb bundmål, hvis bunden er mindre end toppen
//   n, nh              antal niveauer og højden på hvert (frit valg pr. niveau)
//   sa, sab            ønsket slidsafstand langs længden (sa) og langs bredden (sab, standard = sa)
//   il, ib             valgfri indsatslængde og -bredde (samme for alle niveauer, maks. kassens mindste mål)
//   luft               valgfri ønsket fri luft til toppen af kassen (mm, standard 0)
//   type               'gitter' | 'enkelt'
//   laas               true = enkelt væg låses med låsestrimmel
//   t, nt              papykkelse: fælles t eller liste nt pr. niveau for rumdelerne
//   pt                 valgfri papykkelse for skillepladerne mellem niveauerne; standard = t
//   sb                 valgfri slidsbredde; standard = niveauets strimmeltykkelse
//   valg               valgfri liste pr. niveau: { langs: [indeks...], tvaers: [indeks...] }
//   tilpasning         'bund' | 'niveau' (standard) | 'vaeg'
//
// Koordinater i mm: x = længde, z = bredde, y = højde. Origo i kassens bund, centrum.

const EPS = 0.01;
const r2 = (x) => Math.round(x * 100) / 100;
const fmtDa = (x) => String(Math.round(x * 10) / 10).replace('.', ',');

export function kasseMaal(o, y) {
  const bl = o.bundMindre ? o.bl : o.l;
  const bb = o.bundMindre ? o.bb : o.b;
  const f = o.h > 0 ? Math.max(0, Math.min(1, y / o.h)) : 0;
  return { l: bl + (o.l - bl) * f, b: bb + (o.b - bb) * f };
}

function fag(span, d) {
  if (!(d > 0) || span + 1e-9 < 2 * d) return { centre: [], afstand: d, kant: span / 2, antal: 1 };
  let m = Math.floor((span + 1e-9) / d) - 1;
  m = Math.max(m, 1);
  const kant = (span - (m - 1) * d) / 2;
  const centre = [];
  for (let i = 0; i < m; i++) centre.push(kant + i * d);
  return { centre, afstand: d, kant, antal: m + 1 };
}

function hjoerner(bundlaengde, toplaengde, hoejde) {
  const L = Math.max(bundlaengde, toplaengde);
  const b0 = (L - bundlaengde) / 2;
  const t0 = (L - toplaengde) / 2;
  return [[b0, 0], [b0 + bundlaengde, 0], [t0 + toplaengde, hoejde], [t0, hoejde]].map(([u, v]) => [r2(u), r2(v)]);
}

function omridsMedSlidser(bundlaengde, toplaengde, hoejde, centre, fraOven, s) {
  const dybde = hoejde / 2;
  const [bl, br, tr, tl] = hjoerner(bundlaengde, toplaengde, hoejde);
  const pts = [];
  const cs = [...centre].sort((a, b) => a - b);
  if (fraOven) {
    pts.push(bl, br, tr);
    for (let i = cs.length - 1; i >= 0; i--) {
      const c = cs[i];
      pts.push([c + s / 2, hoejde], [c + s / 2, hoejde - dybde], [c - s / 2, hoejde - dybde], [c - s / 2, hoejde]);
    }
    pts.push(tl);
  } else {
    pts.push(tl, bl);
    for (const c of cs) {
      pts.push([c - s / 2, 0], [c - s / 2, dybde], [c + s / 2, dybde], [c + s / 2, 0]);
    }
    pts.push(br, tr);
  }
  return pts.map(([u, v]) => [r2(u), r2(v)]);
}

function slidser(centre, s, h, fra) {
  return centre.map((c) => ({
    center: r2(c),
    start: r2(c - s / 2),
    slut: r2(c + s / 2),
    bredde: r2(s),
    dybde: r2(h / 2),
    fra,
  }));
}

function staaende(bundLen, topLen, h, centre, fraOven, s) {
  const L = Math.max(bundLen, topLen);
  return {
    laengde: r2(L),
    laengdeBund: r2(bundLen),
    laengdeTop: r2(topLen),
    trapez: Math.abs(bundLen - topLen) > 1e-6,
    hjoerner: hjoerner(bundLen, topLen, h),
    omrids: omridsMedSlidser(bundLen, topLen, h, centre, fraOven, s),
    omridsMedSlidser: true,
  };
}

export function beregn(o) {
  const advarsler = [];
  const n = Math.max(1, Math.round(Number(o.n) || 1));

  const tBase = Number(o.t);
  const nt = [];
  for (let i = 0; i < n; i++) {
    const raw = Array.isArray(o.nt) && o.nt[i] != null ? Number(o.nt[i]) : tBase;
    nt.push(raw > 0 ? raw : (tBase > 0 ? tBase : 3));
  }
  const t = nt[0];
  const ntAfviger = nt.some((x) => Math.abs(x - t) > 1e-9);

  const ptAngivet = !(o.pt == null || o.pt === '');
  let ptFaelles = ptAngivet ? Number(o.pt) : t;
  if (!(ptFaelles > 0)) ptFaelles = t;
  // Niveaudeleren oven på niveau i har niveauets egen tykkelse (np), ellers den fælles pt, ellers t.
  const np = [];
  for (let i = 0; i < n; i++) {
    const raw = Array.isArray(o.np) && o.np[i] != null && o.np[i] !== '' ? Number(o.np[i]) : null;
    np.push(raw != null && raw > 0 ? raw : ptFaelles);
  }
  const brugtePlader = np.slice(0, Math.max(0, n - 1));
  const pt = brugtePlader.length ? brugtePlader[0] : ptFaelles;
  const pladerVarierer = brugtePlader.some((x) => Math.abs(x - pt) > 1e-9);
  const pladeAfviger = pladerVarierer || Math.abs(pt - t) > 1e-9 || (ntAfviger && (ptAngivet || brugtePlader.some((x) => Math.abs(x - t) > 1e-9)));

  const sbAngivet = !(o.sb == null || o.sb === '');
  const sbFast = sbAngivet ? Number(o.sb) : null;

  const saFaelles = Number(o.sa);
  const sabFaelles = o.sab == null || o.sab === '' ? saFaelles : Number(o.sab);
  // Slidsafstand pr. niveau: nsa langs længden, nsb langs bredden. Mangler de, gælder sa/sab for alle niveauer.
  const nsa = [], nsb = [];
  for (let i = 0; i < n; i++) {
    const a = Array.isArray(o.nsa) && Number(o.nsa[i]) > 0 ? Number(o.nsa[i]) : saFaelles;
    const c = Array.isArray(o.nsb) && Number(o.nsb[i]) > 0 ? Number(o.nsb[i]) : sabFaelles;
    nsa.push(a > 0 ? a : 50);
    nsb.push(c > 0 ? c : 50);
  }
  const saLangs = nsa[0];
  const saBredde = nsb[0];
  const slidsAfviger = nsa.some((x) => Math.abs(x - saLangs) > 1e-9) || nsb.some((x) => Math.abs(x - saBredde) > 1e-9);

  const tilpasning = ['bund', 'niveau', 'vaeg'].includes(o.tilpasning) ? o.tilpasning : 'niveau';

  // Indsatsens længde og bredde må aldrig overstige kassens mindste indvendige mål.
  const maxL = o.bundMindre ? Math.min(o.l, o.bl) : o.l;
  const maxB = o.bundMindre ? Math.min(o.b, o.bb) : o.b;
  let fastL = null;
  let fastB = null;
  if (o.il != null && o.il !== '') {
    const il = Number(o.il);
    if (il > maxL + EPS) {
      advarsler.push(`Indsatsens længde blev begrænset til ${fmtDa(maxL)} mm for ikke at blive større end kassen.`);
      fastL = maxL;
    } else if (il > 0 && (il < maxL - 1e-9 || il < o.l - 1e-9)) {
      fastL = Math.min(il, maxL);
    }
  }
  if (o.ib != null && o.ib !== '') {
    const ib = Number(o.ib);
    if (ib > maxB + EPS) {
      advarsler.push(`Indsatsens bredde blev begrænset til ${fmtDa(maxB)} mm for ikke at blive større end kassen.`);
      fastB = maxB;
    } else if (ib > 0 && (ib < maxB - 1e-9 || ib < o.b - 1e-9)) {
      fastB = Math.min(ib, maxB);
    }
  }
  const indsatsMindre = fastL != null || fastB != null;

  // Fri luft til toppen og højdebegrænsning, så indsatsen aldrig er højere end kassen.
  const pladeHoejde = brugtePlader.reduce((a, x) => a + x, 0);
  let luft = Math.max(0, Number(o.luft) || 0);
  const maksLuft = Math.max(0, o.h - pladeHoejde);
  if (luft > maksLuft + EPS) {
    advarsler.push(`Fri luft til toppen blev begrænset til ${fmtDa(maksLuft)} mm, så skillepladerne kan være i kassen.`);
    luft = maksLuft;
  }
  const tilgaengelig = Math.max(0, o.h - pladeHoejde - luft);

  const hoejder = (o.nh || []).slice(0, n).map(Number);
  while (hoejder.length < n) hoejder.push(hoejder.length ? hoejder[hoejder.length - 1] : Math.max(1, (tilgaengelig) / n));

  const raaSum = hoejder.reduce((a, b) => a + (b > 0 ? b : 0), 0);
  if (raaSum > tilgaengelig + EPS) {
    let over = raaSum - tilgaengelig;
    for (let i = n - 1; i >= 0 && over > 1e-9; i--) {
      const kanFjerne = Math.max(0, hoejder[i] - 1);
      const fjern = Math.min(kanFjerne, over);
      hoejder[i] = r2(hoejder[i] - fjern);
      over -= fjern;
    }
    if (over > EPS) {
      for (let i = n - 1; i >= 0 && over > 1e-9; i--) {
        const fjern = Math.min(Math.max(0, hoejder[i]), over);
        hoejder[i] = r2(hoejder[i] - fjern);
        over -= fjern;
      }
    }
    advarsler.push(`Niveauhøjderne blev begrænset, så indsatsen${luft > EPS ? ` og ${fmtDa(luft)} mm fri luft` : ''} holder sig inden for kassens højde på ${fmtDa(o.h)} mm.`);
  }

  const brugtNiveauer = hoejder.reduce((a, b) => a + b, 0);
  const samlet = brugtNiveauer + pladeHoejde;
  const restHoejde = Math.max(0, tilgaengelig - brugtNiveauer);

  if (!(tBase > 0) && !(Array.isArray(o.nt) && o.nt.some((x) => Number(x) > 0))) advarsler.push('Papykkelsen skal være større end 0.');
  if (ptAngivet && !(Number(o.pt) > 0)) advarsler.push('Skillepladernes tykkelse skal være større end 0. Niveau 1s papykkelse bruges i stedet.');
  if (sbAngivet && !(sbFast > 0)) advarsler.push('Slidsbredden skal være større end 0.');
  if (o.type !== 'enkelt' && (nsa.some((x) => !(x > 0)) || nsb.some((x) => !(x > 0)))) advarsler.push('Slidsafstanden skal være større end 0.');
  if (o.bundMindre && (o.bl > o.l || o.bb > o.b)) advarsler.push('Bundmålet er større end topmålet. Tjek målene.');
  if (hoejder.some((x) => !(x > 0))) advarsler.push('Alle niveauer skal have en højde større end 0.');
  if (luft <= EPS && samlet < o.h - EPS) {
    advarsler.push(`Der er ${(o.h - samlet).toFixed(1)} mm luft over øverste niveau.`);
  }

  const niveauer = [];
  const dele = [];
  let y = 0;

  for (let i = 0; i < n; i++) {
    const h = hoejder[i];
    const tNiv = nt[i];
    // Alle strimler i samme niveau har tykkelsen tNiv, så den krydsende strimmels tykkelse er også tNiv.
    const sNiv = sbFast != null && sbFast > 0 ? sbFast : tNiv;

    const kBund = tilpasning === 'bund' ? kasseMaal(o, 0) : kasseMaal(o, y);
    const kTop = tilpasning === 'vaeg' ? kasseMaal(o, y + h) : kBund;
    const mBund = { l: fastL != null ? fastL : kBund.l, b: fastB != null ? fastB : kBund.b };
    const mTop = { l: fastL != null ? fastL : kTop.l, b: fastB != null ? fastB : kTop.b };
    const m = mBund;
    const niv = { nr: i + 1, y: r2(y), h: r2(h), t: r2(tNiv), sb: r2(sNiv), pladeT: i < n - 1 ? r2(np[i]) : null, l: r2(m.l), b: r2(m.b), lTop: r2(mTop.l), bTop: r2(mTop.b) };
    niveauer.push(niv);

    if (o.type !== 'enkelt') {
      const langsL = fag(m.l, nsa[i]); // slidser langs længden -> tværgående strimler (rumlængde)
      const langsB = fag(m.b, nsb[i]); // slidser langs bredden -> langsgående strimler (rumbredde)
      niv.fagL = { antal: langsL.antal, afstand: r2(langsL.afstand), kant: r2(langsL.kant) };
      niv.fagB = { antal: langsB.antal, afstand: r2(langsB.afstand), kant: r2(langsB.kant) };
      niv.slidsafstandLaengde = r2(langsL.afstand);
      niv.slidsafstandBredde = r2(langsB.afstand);
      niv.kantafstandLaengde = r2(langsL.kant);
      niv.kantafstandBredde = r2(langsB.kant);

      const posTvaers = langsL.centre.map((c) => -m.l / 2 + c);
      const posLangs = langsB.centre.map((c) => -m.b / 2 + c);

      const offL = (Math.max(m.l, mTop.l) - m.l) / 2;
      const offB = (Math.max(m.b, mTop.b) - m.b) / 2;
      const slidserPaaLangs = posTvaers.map((x) => x + m.l / 2 + offL);
      const slidserPaaTvaers = posLangs.map((z) => z + m.b / 2 + offB);

      const valgNiv = Array.isArray(o.valg) ? o.valg[i] : null;
      const liste_alle = (antal) => new Set(Array.from({ length: antal }, (_, k) => k));
      const vaelg = (liste, antal, navn) => {
        if (!Array.isArray(liste)) return liste_alle(antal);
        const set = new Set();
        for (const v of liste) {
          const k = Number(v);
          if (Number.isInteger(k) && k >= 0 && k < antal) set.add(k);
          else advarsler.push(`Niveau ${i + 1}: position ${v} findes ikke blandt de ${antal} mulige ${navn} positioner.`);
        }
        return set;
      };
      const valgtLangs = vaelg(valgNiv && valgNiv.langs, posLangs.length, 'langsgående');
      const valgtTvaers = vaelg(valgNiv && valgNiv.tvaers, posTvaers.length, 'tværgående');

      niv.positioner = {
        langs: posLangs.map((z, k) => ({ indeks: k, z: r2(z), valgt: valgtLangs.has(k) })),
        tvaers: posTvaers.map((x, k) => ({ indeks: k, x: r2(x), valgt: valgtTvaers.has(k) })),
      };

      // Alle mulige slidser skæres i hver valgt strimmel, også hvor der ikke står en krydsende strimmel.
      posLangs.forEach((z, idx) => {
        if (!valgtLangs.has(idx)) return;
        dele.push({
          id: `N${i + 1}-L${idx + 1}`, nr: `N${i + 1}-L`, navn: `Langsgående strimmel ${idx + 1}`,
          type: 'strimmel', niveau: i + 1, retning: 'langs', positionIndeks: idx,
          ...staaende(m.l, mTop.l, h, slidserPaaLangs, true, sNiv), hoejde: r2(h), tykkelse: r2(tNiv),
          slidser: slidser(slidserPaaLangs, sNiv, h, 'oven'),
          slidsafstand: r2(langsL.afstand), kantafstand: r2(langsL.kant),
          pos: { x: 0, y: r2(y), z: r2(z) },
        });
      });
      posTvaers.forEach((x, idx) => {
        if (!valgtTvaers.has(idx)) return;
        dele.push({
          id: `N${i + 1}-T${idx + 1}`, nr: `N${i + 1}-T`, navn: `Tværgående strimmel ${idx + 1}`,
          type: 'strimmel', niveau: i + 1, retning: 'tvaers', positionIndeks: idx,
          ...staaende(m.b, mTop.b, h, slidserPaaTvaers, false, sNiv), hoejde: r2(h), tykkelse: r2(tNiv),
          slidser: slidser(slidserPaaTvaers, sNiv, h, 'neden'),
          slidsafstand: r2(langsB.afstand), kantafstand: r2(langsB.kant),
          pos: { x: r2(x), y: r2(y), z: 0 },
        });
      });
      const antalLangs = posLangs.filter((_, k) => valgtLangs.has(k)).length;
      const antalTvaers = posTvaers.filter((_, k) => valgtTvaers.has(k)).length;
      niv.antalDele = antalLangs + antalTvaers;
      if (niv.antalDele === 0) advarsler.push(`Niveau ${i + 1}: slidsafstanden er så stor, at der ikke bliver nogen strimler.`);
    } else {
      const laast = !!o.laas;
      dele.push({
        id: `N${i + 1}-V1`, nr: `N${i + 1}-V`, navn: laast ? 'Enkelt væg, låst' : 'Enkelt væg, fritstående',
        type: 'vaeg', niveau: i + 1, retning: 'tvaers',
        ...staaende(m.b, mTop.b, h, laast ? [Math.max(m.b, mTop.b) / 2] : [], false, sNiv), hoejde: r2(h), tykkelse: r2(tNiv),
        slidser: laast ? slidser([Math.max(m.b, mTop.b) / 2], sNiv, h, 'neden') : [],
        pos: { x: 0, y: r2(y), z: 0 },
      });
      niv.antalDele = 1;
      if (laast) {
        dele.push({
          id: `N${i + 1}-K1`, nr: `N${i + 1}-K`, navn: 'Låsestrimmel',
          type: 'laas', niveau: i + 1, retning: 'langs',
          ...staaende(m.l, mTop.l, h, [Math.max(m.l, mTop.l) / 2], true, sNiv), hoejde: r2(h), tykkelse: r2(tNiv),
          slidser: slidser([Math.max(m.l, mTop.l) / 2], sNiv, h, 'oven'),
          pos: { x: 0, y: r2(y), z: 0 },
        });
        niv.antalDele = 2;
      }
    }

    const top = y + h;
    if (i < n - 1) {
      const kPm = kasseMaal(o, top);
      const pm = { l: fastL != null ? fastL : kPm.l, b: fastB != null ? fastB : kPm.b };
      dele.push({
        id: `P${i + 1}`, nr: `P${i + 1}`, navn: `Skilleplade ${i + 1}`, type: 'plade', niveau: i + 1,
        retning: 'vandret',
        laengde: r2(pm.l), bredde: r2(pm.b), hoejde: r2(np[i]), tykkelse: r2(np[i]),
        omrids: [[0, 0], [r2(pm.l), 0], [r2(pm.l), r2(pm.b)], [0, r2(pm.b)]],
        slidser: [],
        pos: { x: 0, y: r2(top), z: 0 },
      });
      y = top + np[i];
    } else {
      y = top;
    }
  }

  const varianter = new Map();
  for (const d of dele) {
    const sig = JSON.stringify([d.laengde, d.hoejde, d.tykkelse, d.omrids, d.slidser]);
    if (!varianter.has(d.nr)) varianter.set(d.nr, []);
    const liste = varianter.get(d.nr);
    if (!liste.includes(sig)) liste.push(sig);
    d._sig = sig;
  }
  for (const d of dele) {
    const liste = varianter.get(d.nr);
    if (liste.length > 1) {
      const bogstav = String.fromCharCode(65 + liste.indexOf(d._sig));
      d.nr = `${d.nr}${bogstav}`;
      d.navn = `${d.navn} ${bogstav}`;
    }
    delete d._sig;
  }

  const grupper = new Map();
  for (const d of dele) {
    if (!grupper.has(d.nr)) {
      grupper.set(d.nr, {
        nr: d.nr, navn: d.navn.replace(/ \d+$/, ''), type: d.type, niveau: d.niveau, retning: d.retning,
        antal: 0, laengde: d.laengde, laengdeBund: d.laengdeBund, laengdeTop: d.laengdeTop, trapez: d.trapez,
        bredde: d.bredde, hoejde: d.hoejde, tykkelse: d.tykkelse,
        hjoerner: d.hjoerner, omrids: d.omrids, omridsMedSlidser: d.omridsMedSlidser,
        slidser: d.slidser, slidsafstand: d.slidsafstand, kantafstand: d.kantafstand, ids: [],
      });
    }
    const g = grupper.get(d.nr);
    g.antal += 1;
    g.ids.push(d.id);
  }

  return {
    kasse: {
      l: o.l, b: o.b, h: o.h,
      bl: o.bundMindre ? o.bl : o.l, bb: o.bundMindre ? o.bb : o.b,
      t, nt: nt.map(r2), ntAfviger, pt: r2(pt), pladeAfviger, pladerVarierer,
      np: brugtePlader.map(r2),
      sb: sbFast != null ? r2(sbFast) : r2(t),
      saLangs: r2(saLangs), saBredde: r2(saBredde), slidsAfviger,
      nsa: nsa.map(r2), nsb: nsb.map(r2),
      il: fastL != null ? r2(fastL) : null,
      ib: fastB != null ? r2(fastB) : null,
      indsatsMindre, maxL: r2(maxL), maxB: r2(maxB),
      luft: r2(luft), tilgaengeligHoejde: r2(tilgaengelig), restHoejde: r2(restHoejde),
      pladeHoejde: r2(pladeHoejde), brugtNiveauer: r2(brugtNiveauer),
      tilpasning,
    },
    niveauer,
    dele,
    maalliste: [...grupper.values()],
    advarsler,
    samletHoejde: r2(samlet),
  };
}

export function tilSkabeloner(resultat, ekstra = {}) {
  const k = resultat.kasse;
  const ekstraLinjer = [];
  if (k.indsatsMindre) {
    const ilTxt = k.il != null ? fmtDa(k.il) : fmtDa(k.l);
    const ibTxt = k.ib != null ? fmtDa(k.ib) : fmtDa(k.b);
    ekstraLinjer.push(`Indsats (centreret i kassen): ${ilTxt} × ${ibTxt} mm`);
  }
  if (k.luft > EPS) {
    ekstraLinjer.push(`Fri luft til toppen: ${fmtDa(k.luft)} mm`);
  }
  if (k.ntAfviger) {
    ekstraLinjer.push(`Skillevægge pr. niveau: ${resultat.niveauer.map((nv) => `N${nv.nr} ${fmtDa(nv.t)} mm`).join(', ')}`);
  }
  if (k.pladerVarierer) {
    ekstraLinjer.push(`Niveaudelere: ${k.np.map((x, i) => `oven på N${i + 1} ${fmtDa(x)} mm`).join(', ')}`);
  }
  if (k.slidsAfviger) {
    ekstraLinjer.push(`Slidsafstand pr. niveau: ${resultat.niveauer.filter((nv) => nv.slidsafstandLaengde != null).map((nv) => `N${nv.nr} ${fmtDa(nv.slidsafstandLaengde)}/${fmtDa(nv.slidsafstandBredde)} mm`).join(', ')} (langs længden/langs bredden)`);
  } else if (Math.abs(k.saLangs - k.saBredde) > 1e-9) {
    ekstraLinjer.push(`Slidsafstand: ${fmtDa(k.saLangs)} mm langs længden, ${fmtDa(k.saBredde)} mm langs bredden`);
  }

  return {
    qrUrl: ekstra.qrUrl || '',
    kasse: {
      laengde: k.l, bredde: k.b, hoejde: k.h,
      laengdeBund: k.bl, breddeBund: k.bb,
      papTykkelse: k.t,
      pladeTykkelse: k.pt ?? k.t,
      pladerVarierer: !!k.pladerVarierer,
      niveauer: resultat.niveauer.length,
      linjer: ekstraLinjer,
    },
    noter: [
      resultat.kasse.tilpasning === 'bund'
        ? 'Stående dele er lodrette rektangler, og alle niveauer er målt efter kassens bundmål.'
        : resultat.kasse.tilpasning === 'vaeg'
          ? 'Stående dele følger kassens skrå sider og er trapezformede.'
          : 'Stående dele er lodrette rektangler og målt ved bunden af deres niveau.',
      k.indsatsMindre
        ? 'Indsatsen er mindre end kassen og centreret med samme længde og bredde på alle niveauer.'
        : null,
      k.pladerVarierer
        ? 'Niveaudelerne er målt ved deres underside og kan have forskellig tykkelse.'
        : k.pladeAfviger || k.ntAfviger
          ? `Skilleplader er målt ved deres underside (tykkelse ${fmtDa(k.pt)} mm).`
          : 'Skilleplader er målt ved deres underside.',
      'Slidsdybden er halvdelen af niveauhøjden.',
      ...resultat.niveauer
        .filter((nv) => nv.slidsafstandLaengde != null)
        .map((nv) => Math.abs(nv.slidsafstandLaengde - nv.slidsafstandBredde) > 1e-9
          ? `Niveau ${nv.nr}: slidsafstand ${nv.slidsafstandLaengde} mm langs længden og ${nv.slidsafstandBredde} mm langs bredden, første slids ${nv.kantafstandLaengde} mm fra enden langs længden og ${nv.kantafstandBredde} mm langs bredden.`
          : `Niveau ${nv.nr}: slidsafstand ${nv.slidsafstandLaengde} mm, første slids ${nv.kantafstandLaengde} mm fra enden langs længden og ${nv.kantafstandBredde} mm langs bredden.`),
      ...resultat.advarsler,
    ].filter(Boolean),
    dele: resultat.maalliste.map((d) => ({
      nr: d.nr,
      type: d.navn,
      antal: d.antal,
      niveau: d.niveau,
      plade: d.type === 'plade',
      tykkelse: d.tykkelse,
      laengde: d.laengde,
      bredde: d.type === 'plade' ? d.bredde : d.hoejde,
      laengdeNavn: 'Længde',
      breddeNavn: d.type === 'plade' ? 'Bredde' : 'Højde',
      slidser: d.slidser.map((q) => ({
        center: q.center, bredde: q.bredde, dybde: q.dybde,
        fra: q.fra === 'oven' ? 'top' : 'bund',
      })),
      omrids: d.omrids,
      omridsMedSlidser: !!d.omridsMedSlidser,
    })),
  };
}

if (typeof globalThis !== 'undefined') {
  globalThis.PapindsatsBeregning = { beregn, tilSkabeloner, kasseMaal };
}

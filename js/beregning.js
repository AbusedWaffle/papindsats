// Papindsats Beregning – målliste ud fra kassens indvendige mål.
//
// Input er opsætningen fra opsaetning.js (alle mål i mm):
//   l, b, h            indvendig længde, bredde og højde ved toppen
//   bundMindre, bl, bb bundmål, hvis bunden er mindre end toppen
//   n, nh              antal niveauer og højden på hvert
//   sa                 ønsket slidsafstand
//   type               'gitter' | 'enkelt'
//   laas               true = enkelt væg låses med låsestrimmel
//   t                  papykkelse for rumdelerne (strimler, vægge, låsestrimler)
//   pt                 valgfri papykkelse for skillepladerne mellem niveauerne; standard = t
//   sb                 valgfri slidsbredde; standard = t
//   valg               valgfri liste pr. niveau: { langs: [indeks...], tvaers: [indeks...] }
//                      Indeks er 0-baseret blandt de mulige positioner i den retning.
//                      Mangler valg, eller mangler en retning, står der en strimmel i alle positioner.
//                      En tom liste betyder ingen strimler i den retning.
//   tilpasning         'bund'   = lodrette rektangler, alle niveauer efter kassens bundmål
//                      'niveau' = lodrette rektangler, hvert niveau efter sin egen bund (standard)
//                      'vaeg'  = trapezformede dele, der følger kassens skrå sider
//
// Output har samme form som den midlertidige geometri.js, så visningen kan skifte direkte:
//   { kasse, niveauer, dele, maalliste, advarsler, samletHoejde }
// dele: én post pr. fysisk del, til 3D.
// maalliste: ens dele samlet med antal, til skabeloner og målvisning.
//
// Koordinater i mm: x = længde, z = bredde, y = højde. Origo i kassens bund, centrum.
//
// Regler:
// - Kassens indvendige mål interpoleres lineært fra bund til top.
// - Stående dele er lodrette rektangler, målt ved bunden af deres niveau (tilpasning 'niveau').
//   'bund': alle niveauer måles ved kassens bund. 'vaeg': delene følger de skrå sider,
//   så længden i bunden og toppen af delen er kassens mål i de to højder.
// - Ved trapez er laengde den største af bund- og toplængden, og u = 0 er venstre kant
//   af den længste kant. hjoerner er de fire yderhjørner uden slidser.
// - Skillepladen mellem to niveauer måles ved sin underside.
// - Slidserne har præcis den valgte afstand og er centreret, så resten ligger ligeligt ved enderne.
// - Slidsbredde = papykkelse, medmindre sb er angivet. Slidsdybde = halvdelen af niveauhøjden.
// - Langsgående strimler har slidser fra oven, tværgående fra neden.
// - Enkelt væg står på tværs af længden, midt i niveauet.
//   Låst: én låsestrimmel langs længden, midt på væggen. Væggens slids går fra neden,
//   låsestrimlens fra oven. Fritstående: væggen alene, uden slidser.

const EPS = 0.01;
const r2 = (x) => Math.round(x * 100) / 100;

export function kasseMaal(o, y) {
  const bl = o.bundMindre ? o.bl : o.l;
  const bb = o.bundMindre ? o.bb : o.b;
  const f = o.h > 0 ? Math.max(0, Math.min(1, y / o.h)) : 0;
  return { l: bl + (o.l - bl) * f, b: bb + (o.b - bb) * f };
}

// Præcis den valgte afstand, centreret, så resten ligger ligeligt ved enderne.
// Returnerer slidsernes centre målt fra delens ene ende, samt afstanden fra kanten til første center.
function fag(span, d) {
  if (!(d > 0) || span + 1e-9 < 2 * d) return { centre: [], afstand: d, kant: span / 2, antal: 1 };
  let m = Math.floor((span + 1e-9) / d) - 1;
  m = Math.max(m, 1);
  const kant = (span - (m - 1) * d) / 2;
  const centre = [];
  for (let i = 0; i < m; i++) centre.push(kant + i * d);
  return { centre, afstand: d, kant, antal: m + 1 };
}

// Yderhjørner af en stående del: bundlaengde nederst, toplaengde øverst, centreret.
function hjoerner(bundlaengde, toplaengde, hoejde) {
  const L = Math.max(bundlaengde, toplaengde);
  const b0 = (L - bundlaengde) / 2;
  const t0 = (L - toplaengde) / 2;
  return [[b0, 0], [b0 + bundlaengde, 0], [t0 + toplaengde, hoejde], [t0, hoejde]].map(([u, v]) => [r2(u), r2(v)]);
}

// Omrids af en stående del i dens eget plan: u langs delen, v opad.
// Slidserne er skåret ud af konturen. Enderne kan være skrå.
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


  // Felter for en stående del. bundLen og topLen er delens længde nederst og øverst.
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
  const t = Number(o.t);
  const ptAngivet = !(o.pt == null || o.pt === '');
  let pt = ptAngivet ? Number(o.pt) : t;
  if (!(pt > 0)) pt = t;
  const pladeAfviger = Math.abs(pt - t) > 1e-9;
  const s = o.sb == null || o.sb === '' ? t : Number(o.sb);
  const n = Math.max(1, Math.round(Number(o.n) || 1));
  const tilpasning = ['bund', 'niveau', 'vaeg'].includes(o.tilpasning) ? o.tilpasning : 'niveau';
  const hoejder = (o.nh || []).slice(0, n).map(Number);
  while (hoejder.length < n) hoejder.push(hoejder.length ? hoejder[hoejder.length - 1] : (o.h - (n - 1) * pt) / n);

  const samlet = hoejder.reduce((a, b) => a + b, 0) + (n - 1) * pt;
  if (!(t > 0)) advarsler.push('Papykkelsen skal være større end 0.');
  if (ptAngivet && !(Number(o.pt) > 0)) advarsler.push('Skillepladernes tykkelse skal være større end 0. Papykkelsen bruges i stedet.');
  if (!(s > 0)) advarsler.push('Slidsbredden skal være større end 0.');
  if (!(o.sa > 0)) advarsler.push('Slidsafstanden skal være større end 0.');
  if (samlet > o.h + EPS) advarsler.push(`Niveauerne og skillepladerne er tilsammen ${samlet.toFixed(1)} mm høje, men kassen er kun ${o.h} mm indvendig.`);
  else if (samlet < o.h - EPS) advarsler.push(`Der er ${(o.h - samlet).toFixed(1)} mm luft over øverste niveau.`);
  if (o.bundMindre && (o.bl > o.l || o.bb > o.b)) advarsler.push('Bundmålet er større end topmålet. Tjek målene.');
  if (hoejder.some((x) => !(x > 0))) advarsler.push('Alle niveauer skal have en højde større end 0.');

  const niveauer = [];
  const dele = [];
  let y = 0;

  for (let i = 0; i < n; i++) {
    const h = hoejder[i];
    const mBund = tilpasning === 'bund' ? kasseMaal(o, 0) : kasseMaal(o, y);
    const mTop = tilpasning === 'vaeg' ? kasseMaal(o, y + h) : mBund;
    const m = mBund; // mål ved delens bund, som slidserne placeres efter
    const niv = { nr: i + 1, y: r2(y), h: r2(h), l: r2(m.l), b: r2(m.b), lTop: r2(mTop.l), bTop: r2(mTop.b) };
    niveauer.push(niv);

    if (o.type !== 'enkelt') {
      const langsL = fag(m.l, o.sa); // slidser langs længden -> tværgående strimler
      const langsB = fag(m.b, o.sa); // slidser langs bredden -> langsgående strimler
      niv.fagL = { antal: langsL.antal, afstand: r2(langsL.afstand), kant: r2(langsL.kant) };
      niv.fagB = { antal: langsB.antal, afstand: r2(langsB.afstand), kant: r2(langsB.kant) };
      niv.slidsafstandLaengde = r2(langsL.afstand);
      niv.slidsafstandBredde = r2(langsB.afstand);
      niv.kantafstandLaengde = r2(langsL.kant);
      niv.kantafstandBredde = r2(langsB.kant);

      const posTvaers = langsL.centre.map((c) => -m.l / 2 + c);
      const posLangs = langsB.centre.map((c) => -m.b / 2 + c);

      // Slidscentre måles fra venstre kant af delens længste kant.
      const offL = (Math.max(m.l, mTop.l) - m.l) / 2;
      const offB = (Math.max(m.b, mTop.b) - m.b) / 2;
      const slidserPaaLangs = posTvaers.map((x) => x + m.l / 2 + offL);
      const slidserPaaTvaers = posLangs.map((z) => z + m.b / 2 + offB);

      const valgNiv = Array.isArray(o.valg) ? o.valg[i] : null;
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
      const liste_alle = (antal) => new Set(Array.from({ length: antal }, (_, k) => k));
      const valgtLangs = vaelg(valgNiv && valgNiv.langs, posLangs.length, 'langsgående');
      const valgtTvaers = vaelg(valgNiv && valgNiv.tvaers, posTvaers.length, 'tværgående');

      niv.positioner = {
        langs: posLangs.map((z, k) => ({ indeks: k, z: r2(z), valgt: valgtLangs.has(k) })),
        tvaers: posTvaers.map((x, k) => ({ indeks: k, x: r2(x), valgt: valgtTvaers.has(k) })),
      };

      // Alle mulige slidser skæres i hver valgt strimmel, også hvor der ikke står en krydsende strimmel.
      const slidserPaaLangsValgt = slidserPaaLangs;
      const slidserPaaTvaersValgt = slidserPaaTvaers;

      posLangs.forEach((z, idx) => {
        if (!valgtLangs.has(idx)) return;
        dele.push({
          id: `N${i + 1}-L${idx + 1}`, nr: `N${i + 1}-L`, navn: `Langsgående strimmel ${idx + 1}`,
          type: 'strimmel', niveau: i + 1, retning: 'langs', positionIndeks: idx,
          ...staaende(m.l, mTop.l, h, slidserPaaLangsValgt, true, s), hoejde: r2(h), tykkelse: r2(t),
          slidser: slidser(slidserPaaLangsValgt, s, h, 'oven'),
          slidsafstand: r2(langsL.afstand), kantafstand: r2(langsL.kant),
          pos: { x: 0, y: r2(y), z: r2(z) },
        });
      });
      posTvaers.forEach((x, idx) => {
        if (!valgtTvaers.has(idx)) return;
        dele.push({
          id: `N${i + 1}-T${idx + 1}`, nr: `N${i + 1}-T`, navn: `Tværgående strimmel ${idx + 1}`,
          type: 'strimmel', niveau: i + 1, retning: 'tvaers', positionIndeks: idx,
          ...staaende(m.b, mTop.b, h, slidserPaaTvaersValgt, false, s), hoejde: r2(h), tykkelse: r2(t),
          slidser: slidser(slidserPaaTvaersValgt, s, h, 'neden'),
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
        ...staaende(m.b, mTop.b, h, laast ? [(Math.max(m.b, mTop.b)) / 2] : [], false, s), hoejde: r2(h), tykkelse: r2(t),
        slidser: laast ? slidser([(Math.max(m.b, mTop.b)) / 2], s, h, 'neden') : [],
        pos: { x: 0, y: r2(y), z: 0 },
      });
      niv.antalDele = 1;
      if (laast) {
        dele.push({
          id: `N${i + 1}-K1`, nr: `N${i + 1}-K`, navn: 'Låsestrimmel',
          type: 'laas', niveau: i + 1, retning: 'langs',
          ...staaende(m.l, mTop.l, h, [Math.max(m.l, mTop.l) / 2], true, s), hoejde: r2(h), tykkelse: r2(t),
          slidser: slidser([Math.max(m.l, mTop.l) / 2], s, h, 'oven'),
          pos: { x: 0, y: r2(y), z: 0 },
        });
        niv.antalDele = 2;
      }
    }

    const top = y + h;
    if (i < n - 1) {
      const pm = kasseMaal(o, top);
      dele.push({
        id: `P${i + 1}`, nr: `P${i + 1}`, navn: `Skilleplade ${i + 1}`, type: 'plade', niveau: i + 1,
        retning: 'vandret',
        laengde: r2(pm.l), bredde: r2(pm.b), hoejde: r2(pt), tykkelse: r2(pt),
        omrids: [[0, 0], [r2(pm.l), 0], [r2(pm.l), r2(pm.b)], [0, r2(pm.b)]],
        slidser: [],
        pos: { x: 0, y: r2(top), z: 0 },
      });
      y = top + pt;
    } else {
      y = top;
    }
  }

  // Hvis strimler med samme grundnummer ikke er ens, får hver variant sit eget nummer.
  const varianter = new Map();
  for (const d of dele) {
    const sig = JSON.stringify([d.laengde, d.hoejde, d.omrids, d.slidser]);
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
    kasse: { l: o.l, b: o.b, h: o.h, bl: o.bundMindre ? o.bl : o.l, bb: o.bundMindre ? o.bb : o.b, t, pt, pladeAfviger, sb: s, tilpasning },
    niveauer,
    dele,
    maalliste: [...grupper.values()],
    advarsler,
    samletHoejde: r2(samlet),
  };
}

// Til skabeloner.js: dele med felterne nr, type, antal, laengde, bredde, slidser.
export function tilSkabeloner(resultat, ekstra = {}) {
  const k = resultat.kasse;
  return {
    qrUrl: ekstra.qrUrl || '',
    kasse: {
      laengde: k.l, bredde: k.b, hoejde: k.h,
      laengdeBund: k.bl, breddeBund: k.bb,
      papTykkelse: k.t,
      pladeTykkelse: k.pt ?? k.t,
      niveauer: resultat.niveauer.length,
    },
    noter: [
      resultat.kasse.tilpasning === 'bund'
        ? 'Stående dele er lodrette rektangler, og alle niveauer er målt efter kassens bundmål.'
        : resultat.kasse.tilpasning === 'vaeg'
          ? 'Stående dele følger kassens skrå sider og er trapezformede.'
          : 'Stående dele er lodrette rektangler og målt ved bunden af deres niveau.',
      k.pladeAfviger
        ? `Skilleplader er målt ved deres underside. Skillepladernes tykkelse er ${String(k.pt).replace('.', ',')} mm, rumdelernes ${String(k.t).replace('.', ',')} mm.`
        : 'Skilleplader er målt ved deres underside.',
      'Slidsdybden er halvdelen af niveauhøjden.',
      ...resultat.niveauer
        .filter((nv) => nv.slidsafstandLaengde != null)
        .map((nv) => `Niveau ${nv.nr}: slidsafstand ${nv.slidsafstandLaengde} mm, første slids ${nv.kantafstandLaengde} mm fra enden langs længden og ${nv.kantafstandBredde} mm langs bredden.`),
      ...resultat.advarsler,
    ],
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

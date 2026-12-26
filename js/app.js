import { laesLink, kodLink, maksIndsatsMaal, pladeTykkelseFor } from './opsaetning.js';
import { beregn, tilSkabeloner } from './beregning.js';
import { Visning } from './visning.js';
import qrcode from '../vendor/qrcode.mjs';

const $ = (id) => document.getElementById(id);
let o = laesLink();
const visning = new Visning($('laerred'));
let begraensningsNote = '';

const r1 = (x) => Math.round(x * 10) / 10;
const mm = (x) => r1(x).toLocaleString('da-DK');

function pladeSum() {
  let s = 0;
  for (let i = 0; i < o.n - 1; i++) s += pladeTykkelseFor(o, i);
  return s;
}

function tilgaengeligTilNiveauer() {
  const plader = pladeSum();
  const luft = Math.max(0, Number(o.luft) || 0);
  return Math.max(0, o.h - plader - luft);
}

// Sikrer at listerne nh, nt, np, nsa og nsb har længde >= o.n og gyldige værdier.
// Et nyt niveau overtager værdierne fra niveauet under.
function sikrNiveauLister() {
  if (!Array.isArray(o.nt)) o.nt = [];
  while (o.nt.length < o.n) o.nt.push(o.nt.length ? o.nt[o.nt.length - 1] : (o.t || 3));
  if (!Array.isArray(o.np)) o.np = [];
  while (o.np.length < o.n) o.np.push(o.np.length ? o.np[o.np.length - 1] : null);
  if (!Array.isArray(o.nsa)) o.nsa = [];
  while (o.nsa.length < o.n) o.nsa.push(o.nsa.length ? o.nsa[o.nsa.length - 1] : (o.sa || 50));
  if (!Array.isArray(o.nsb)) o.nsb = [];
  while (o.nsb.length < o.n) o.nsb.push(o.nsb.length ? o.nsb[o.nsb.length - 1] : (o.sab || o.sa || 50));
  if (!Array.isArray(o.nh)) o.nh = [];
  while (o.nh.length < o.n) {
    const brugt = o.nh.reduce((a, b) => a + (Number(b) > 0 ? Number(b) : 0), 0);
    const rest = Math.max(1, r1(tilgaengeligTilNiveauer() - brugt));
    o.nh.push(rest);
  }
  o.t = o.nt[0] || o.t || 3;
}

// Klemmer kun det overskydende fra toppen, hvis fx kassens højde eller fri luft ændres,
// så brugerens individuelle valg på de lavere niveauer ikke overskrives.
function klemIndenForKassen() {
  sikrNiveauLister();
  const maks = maksIndsatsMaal(o);
  if (o.il != null && Number(o.il) > maks.l) {
    o.il = r1(maks.l);
    $('il').value = o.il;
    begraensningsNote = `Indsatsens længde kan højst være ${mm(maks.l)} mm.`;
  }
  if (o.ib != null && Number(o.ib) > maks.b) {
    o.ib = r1(maks.b);
    $('ib').value = o.ib;
    begraensningsNote = `Indsatsens bredde kan højst være ${mm(maks.b)} mm.`;
  }

  const plader = pladeSum();
  const maksLuft = Math.max(0, r1(o.h - plader - o.n));
  if (Number(o.luft) > maksLuft) {
    o.luft = maksLuft;
    $('luft').value = o.luft;
    begraensningsNote = `Fri luft kan højst være ${mm(maksLuft)} mm med ${o.n} niveauer.`;
  }

  const tilg = tilgaengeligTilNiveauer();
  const sum = o.nh.slice(0, o.n).reduce((a, b) => a + (Number(b) > 0 ? Number(b) : 0), 0);
  if (sum > tilg + 0.01) {
    let over = sum - tilg;
    for (let i = o.n - 1; i >= 0 && over > 1e-6; i--) {
      const kanFjerne = Math.max(0, o.nh[i] - 1);
      const fjern = Math.min(kanFjerne, over);
      o.nh[i] = r1(o.nh[i] - fjern);
      over -= fjern;
    }
    for (let i = 0; i < o.n; i++) {
      const el = document.querySelector(`#niveauListe input[data-niveau="${i}"]`);
      if (el && document.activeElement !== el) el.value = o.nh[i];
    }
  }
}

function talFelt(tekst, vaerdi, attrs, vedInput) {
  const lab = document.createElement('label');
  lab.textContent = tekst;
  const inp = document.createElement('input');
  inp.type = 'number';
  for (const [k, v] of Object.entries(attrs)) inp.dataset[k] = String(v.dataset ?? v);
  inp.min = attrs.min ?? '0.5';
  inp.step = attrs.step ?? '0.1';
  inp.inputMode = 'decimal';
  inp.value = vaerdi ?? '';
  inp.addEventListener('input', () => vedInput(inp));
  lab.appendChild(inp);
  return lab;
}


// Små tegninger ved felterne i hvert niveau. De er kun pynt; teksten er feltets navn.
const FELT_IKONER = {
  hoejde: `
    <rect x="6" y="8" width="26" height="28" rx="1" fill="#e6cba4" stroke="#7a4e24" stroke-width="1.4"/>
    <line x1="34" y1="8" x2="46" y2="8" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="34" y1="36" x2="46" y2="36" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="43" y1="11.5" x2="43" y2="32.5" stroke="#1f6f9a" stroke-width="1.5"/>
    <path d="M43 8l-2.6 4.4h5.2z" fill="#1f6f9a"/>
    <path d="M43 36l-2.6-4.4h5.2z" fill="#1f6f9a"/>`,
  skillevaeg: `
    <path d="M17 13 L24 7 H34 L27 13 Z" fill="#f0d7b0" stroke="#7a4e24" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M27 13 L34 7 V32 L27 38 Z" fill="#c9a36a" stroke="#7a4e24" stroke-width="1.2" stroke-linejoin="round"/>
    <rect x="17" y="13" width="10" height="25" fill="#e6cba4" stroke="#7a4e24" stroke-width="1.3"/>
    <line x1="17" y1="11" x2="17" y2="3.5" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="34" y1="6" x2="34" y2="3.5" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="12" y1="4.5" x2="39" y2="4.5" stroke="#1f6f9a" stroke-width="1.4"/>
    <path d="M17 4.5l4.2-2.3v4.6z" fill="#1f6f9a"/>
    <path d="M34 4.5l-4.2-2.3v4.6z" fill="#1f6f9a"/>`,
  niveaudeler: `
    <rect x="8" y="21" width="4.5" height="17" fill="#e6cba4" stroke="#7a4e24" stroke-width="1.2"/>
    <rect x="30" y="21" width="4.5" height="17" fill="#e6cba4" stroke="#7a4e24" stroke-width="1.2"/>
    <rect x="5" y="13" width="34" height="8" fill="#d7b27a" stroke="#7a4e24" stroke-width="1.3"/>
    <line x1="40" y1="13" x2="51" y2="13" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="40" y1="21" x2="51" y2="21" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="47.5" y1="7" x2="47.5" y2="27" stroke="#1f6f9a" stroke-width="1.4"/>
    <path d="M47.5 13l-2.3-4.2h4.6z" fill="#1f6f9a"/>
    <path d="M47.5 21l-2.3 4.2h4.6z" fill="#1f6f9a"/>`,
  slidsLaengde: `
    <rect x="4" y="15" width="48" height="25" fill="#f7efe3" stroke="#7a4e24" stroke-width="1.3"/>
    <line x1="20" y1="15" x2="20" y2="40" stroke="#8a5a2b" stroke-width="1.7"/>
    <line x1="36" y1="15" x2="36" y2="40" stroke="#8a5a2b" stroke-width="1.7"/>
    <line x1="4" y1="27.5" x2="52" y2="27.5" stroke="#c4a574" stroke-width="1.2"/>
    <line x1="20" y1="12" x2="20" y2="4" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="36" y1="12" x2="36" y2="4" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="23.2" y1="7.5" x2="32.8" y2="7.5" stroke="#1f6f9a" stroke-width="1.5"/>
    <path d="M20 7.5l4.2-2.4v4.8z" fill="#1f6f9a"/>
    <path d="M36 7.5l-4.2-2.4v4.8z" fill="#1f6f9a"/>`,
  slidsBredde: `
    <rect x="4" y="5" width="38" height="35" fill="#f7efe3" stroke="#7a4e24" stroke-width="1.3"/>
    <line x1="4" y1="16.5" x2="42" y2="16.5" stroke="#8a5a2b" stroke-width="1.7"/>
    <line x1="4" y1="28.5" x2="42" y2="28.5" stroke="#8a5a2b" stroke-width="1.7"/>
    <line x1="16.5" y1="5" x2="16.5" y2="40" stroke="#c4a574" stroke-width="1.2"/>
    <line x1="29.5" y1="5" x2="29.5" y2="40" stroke="#c4a574" stroke-width="1.2"/>
    <line x1="44" y1="16.5" x2="53" y2="16.5" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="44" y1="28.5" x2="53" y2="28.5" stroke="#1f6f9a" stroke-width="1"/>
    <line x1="49.5" y1="19.6" x2="49.5" y2="25.4" stroke="#1f6f9a" stroke-width="1.5"/>
    <path d="M49.5 16.5l-2.4 4.2h4.8z" fill="#1f6f9a"/>
    <path d="M49.5 28.5l-2.4-4.2h4.8z" fill="#1f6f9a"/>`,
};

function feltIkon(navn) {
  const span = document.createElement('span');
  span.className = 'felt-ikon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 56 44" width="48" height="38" focusable="false" aria-hidden="true">${FELT_IKONER[navn]}</svg>`;
  return span;
}

function niveauFelt(linjer, ikon, inp) {
  const lab = document.createElement('label');
  lab.className = 'niveau-felt';
  const top = document.createElement('span');
  top.className = 'felt-top';
  top.appendChild(feltIkon(ikon));
  const tekst = document.createElement('span');
  tekst.className = 'felt-tekst';
  linjer.forEach((linje, idx) => {
    const s = document.createElement('span');
    s.className = idx === 0 ? 'felt-navn' : 'felt-under';
    s.textContent = idx === 0 ? linje + ' ' : linje;
    tekst.appendChild(s);
  });
  top.appendChild(tekst);
  lab.appendChild(top);
  lab.appendChild(inp);
  return lab;
}

function niveauFelter() {
  sikrNiveauLister();
  const boks = $('niveauListe');
  boks.innerHTML = '';
  const gitter = o.type !== 'enkelt';
  for (let i = 0; i < o.n; i++) {
    const kort = document.createElement('div');
    kort.className = 'niveau-kort';

    const titel = document.createElement('p');
    titel.className = 'niveau-titel';
    titel.textContent = `Niveau ${i + 1}`;
    kort.appendChild(titel);

    const felter = document.createElement('div');
    felter.className = 'niveau-felter';

    // Højde
    const inpH = document.createElement('input');
    inpH.type = 'number'; inpH.min = '1'; inpH.step = '1'; inpH.inputMode = 'decimal';
    inpH.value = o.nh[i] ?? '';
    inpH.dataset.niveau = String(i);
    inpH.addEventListener('input', () => {
      begraensningsNote = '';
      const raw = parseFloat(inpH.value.replace(',', '.'));
      if (!Number.isFinite(raw) || raw <= 0) return;
      const andre = o.nh.slice(0, o.n).reduce((s, v, idx) => idx === i ? s : s + (Number(v) > 0 ? Number(v) : 0), 0);
      const maksH = Math.max(1, r1(tilgaengeligTilNiveauer() - andre));
      let val = raw;
      if (val > maksH) {
        val = maksH;
        inpH.value = String(val);
        begraensningsNote = `Niveau ${i + 1} kan højst være ${mm(maksH)} mm med den nuværende kassehøjde og fri luft.`;
      }
      o.nh[i] = val;
      opdater(false);
    });
    felter.appendChild(niveauFelt(['Højde', '(mm)'], 'hoejde', inpH));

    // Skillevæggenes tykkelse
    const inpT = document.createElement('input');
    inpT.type = 'number'; inpT.min = '0.5'; inpT.step = '0.1'; inpT.inputMode = 'decimal';
    inpT.value = o.nt[i] ?? o.t;
    inpT.dataset.tykkelse = String(i);
    inpT.addEventListener('input', () => {
      begraensningsNote = '';
      const raw = parseFloat(inpT.value.replace(',', '.'));
      if (!Number.isFinite(raw) || raw <= 0) return;
      o.nt[i] = raw;
      if (i === 0) o.t = raw;
      opdater(false);
    });
    felter.appendChild(niveauFelt(['Skillevægge', 'tykkelse (mm)'], 'skillevaeg', inpT));

    // Niveaudelerens tykkelse: pladen oven på dette niveau. Øverste niveau har ingen.
    if (i < o.n - 1) {
      const inpP = document.createElement('input');
      inpP.type = 'number'; inpP.min = '0.5'; inpP.step = '0.1'; inpP.inputMode = 'decimal';
      inpP.value = pladeTykkelseFor(o, i);
      inpP.dataset.plade = String(i);
      inpP.addEventListener('input', () => {
        begraensningsNote = '';
        const raw = parseFloat(inpP.value.replace(',', '.'));
        if (!Number.isFinite(raw) || raw <= 0) return;
        o.np[i] = raw;
        opdater(false);
      });
      felter.appendChild(niveauFelt(['Niveaudeler', 'ovenpå (mm)'], 'niveaudeler', inpP));
      if (gitter) {
        const fyld = document.createElement('span');
        fyld.className = 'niveau-fyld';
        fyld.setAttribute('aria-hidden', 'true');
        felter.appendChild(fyld);
      }
    } else {
      const note = document.createElement('p');
      note.className = 'niveau-note';
      note.textContent = o.n > 1 ? 'Ingen niveaudeler oven over øverste niveau.' : 'Ét niveau har ingen niveaudeler.';
      felter.appendChild(note);
    }

    if (gitter) {
      const lavSlids = (linjer, ikon, liste, navn) => {
        const inp = document.createElement('input');
        inp.type = 'number'; inp.min = '5'; inp.step = '1'; inp.inputMode = 'decimal';
        inp.value = liste[i] ?? '';
        inp.dataset[navn] = String(i);
        inp.addEventListener('input', () => {
          begraensningsNote = '';
          const raw = parseFloat(inp.value.replace(',', '.'));
          if (!Number.isFinite(raw) || raw <= 0) return;
          liste[i] = raw;
          if (i === 0) { if (navn === 'nsa') o.sa = raw; else o.sab = raw; }
          opdater(false);
        });
        return niveauFelt(linjer, ikon, inp);
      };
      felter.appendChild(lavSlids(['Slidsafstand', 'langs længden (mm)'], 'slidsLaengde', o.nsa, 'nsa'));
      felter.appendChild(lavSlids(['Slidsafstand', 'langs bredden (mm)'], 'slidsBredde', o.nsb, 'nsb'));
    }

    kort.appendChild(felter);
    boks.appendChild(kort);
  }
}

function opdaterGraenserOgOversigt(r) {
  const maks = maksIndsatsMaal(o);
  const ilEl = $('il');
  const ibEl = $('ib');
  ilEl.max = String(r1(maks.l));
  ibEl.max = String(r1(maks.b));
  ilEl.placeholder = `Maks. ${mm(maks.l)}`;
  ibEl.placeholder = `Maks. ${mm(maks.b)}`;

  const plader = pladeSum();
  const maksLuft = Math.max(0, r1(o.h - plader - o.n));
  $('luft').max = String(maksLuft);

  const ilBrugt = r.kasse.il ?? maks.l;
  const ibBrugt = r.kasse.ib ?? maks.b;
  const friL = Math.max(0, r1(maks.l - ilBrugt));
  const friB = Math.max(0, r1(maks.b - ibBrugt));
  const pladsDele = [];
  if (friL > 0) pladsDele.push(`${mm(friL)} mm fri i længden (${mm(friL / 2)} mm pr. side)`);
  if (friB > 0) pladsDele.push(`${mm(friB)} mm fri i bredden (${mm(friB / 2)} mm pr. side)`);
  $('indsatsPlads').textContent = pladsDele.length
    ? `Centreret i kassen: ${pladsDele.join(' · ')}.`
    : `Indsatsen fylder kassen (indvendig maks. ${mm(maks.l)} × ${mm(maks.b)} mm${o.bundMindre ? ' ved bunden' : ''}). Lad felterne stå tomme for fuld størrelse.`;

  // Dynamisk max på hvert niveauhøjde-felt
  const tilg = r.kasse.tilgaengeligHoejde;
  for (let i = 0; i < o.n; i++) {
    const inp = document.querySelector(`#niveauListe input[data-niveau="${i}"]`);
    if (!inp) continue;
    const andre = o.nh.slice(0, o.n).reduce((s, v, idx) => idx === i ? s : s + (Number(v) > 0 ? Number(v) : 0), 0);
    const maksH = Math.max(1, r1(tilg - andre));
    inp.max = String(maksH);
    if (document.activeElement !== inp && Number(inp.value) !== o.nh[i]) inp.value = o.nh[i];
  }

  const hTotal = Math.max(1, o.h);
  const pctNiv = Math.min(100, (r.kasse.brugtNiveauer / hTotal) * 100);
  const pctPlade = Math.min(100 - pctNiv, (r.kasse.pladeHoejde / hTotal) * 100);
  const pctLuft = Math.min(100 - pctNiv - pctPlade, (r.kasse.luft / hTotal) * 100);

  const detaljer = [`Kasse ${mm(o.h)} mm`];
  if (r.kasse.pladeHoejde > 0) detaljer.push(`skilleplader ${mm(r.kasse.pladeHoejde)} mm`);
  if (r.kasse.luft > 0) detaljer.push(`fri luft ${mm(r.kasse.luft)} mm`);

  $('hoejdeOversigt').innerHTML =
    `<div class="pladslinje"><span><strong>Højde til niveauer:</strong> ${mm(r.kasse.brugtNiveauer)} af ${mm(tilg)} mm</span><span><strong>Tilbage:</strong> ${mm(r.kasse.restHoejde)} mm</span></div>` +
    `<div class="pladsdetaljer">${detaljer.join(' · ')}</div>` +
    `<div class="pladsbar" aria-hidden="true"><span class="bar-niv" style="width:${pctNiv.toFixed(1)}%"></span><span class="bar-plade" style="width:${pctPlade.toFixed(1)}%"></span><span class="bar-luft" style="width:${pctLuft.toFixed(1)}%"></span></div>` +
    (begraensningsNote ? `<div class="pladsnote">${begraensningsNote}</div>` : '');
}

function skrivFelter() {
  sikrNiveauLister();
  for (const k of ['l', 'b', 'h', 'bl', 'bb', 'n', 'luft']) $(k).value = o[k];
  $('il').value = o.il ?? '';
  $('ib').value = o.ib ?? '';
  $('sb').value = o.sb ?? '';
  $('bundMindre').checked = o.bundMindre;
  $('bundfelter').hidden = !o.bundMindre;
  $('tilpasvalg').hidden = !o.bundMindre;
  document.querySelector(`input[name=tp][value="${o.tp || 'niveau'}"]`).checked = true;
  document.querySelector(`input[name=type][value="${o.type}"]`).checked = true;
  document.querySelector(`input[name=laas][value="${o.laas ? '1' : '0'}"]`).checked = true;
  $('laasvalg').hidden = o.type !== 'enkelt';
  niveauFelter();
}

function maalliste(r) {
  const liste = r.maalliste || [];
  let html = '<table><thead><tr><th>Nr.</th><th>Del</th><th>Niveau</th><th class="tal">Længde</th><th class="tal">Højde/bredde</th><th class="tal">Antal</th></tr></thead><tbody>';
  for (const d of liste) {
    const anden = d.type === 'plade' ? d.bredde : d.hoejde;
    const niv = d.type === 'plade' ? `mellem ${d.niveau} og ${d.niveau + 1}` : d.niveau;
    const visTyk = (d.type === 'plade' && r.kasse.pladeAfviger) || (d.type !== 'plade' && r.kasse.ntAfviger);
    const tyk = visTyk ? ` <span class="hjaelp">(${mm(d.tykkelse)} mm)</span>` : '';
    html += `<tr><td>${d.nr}</td><td>${d.navn.replace(/ \d+$/, '')}${tyk}</td><td>${niv}</td><td class="tal">${mm(d.laengde)}</td><td class="tal">${mm(anden)}</td><td class="tal">${d.antal}</td></tr>`;
  }
  html += '</tbody></table>';
  const fag = r.niveauer.filter((n) => n.slidsafstandLaengde != null).map((n) => `Niveau ${n.nr}: slidsafstand ${mm(n.slidsafstandLaengde)} mm langs længden (første slids ${mm(n.kantafstandLaengde)} mm fra enden) og ${mm(n.slidsafstandBredde)} mm langs bredden (første ${mm(n.kantafstandBredde)} mm fra enden)`);
  if (fag.length) html += `<p class="hjaelp">${fag.join('<br>')}</p>`;
  const tykTxt = r.kasse.ntAfviger
    ? `Skillevægge pr. niveau: ${r.niveauer.map((nv) => `N${nv.nr} ${mm(nv.t)} mm`).join(', ')}`
    : `Papykkelse, skillevægge: ${mm(r.kasse.t)} mm`;
  const pladeTxt = r.kasse.pladerVarierer
    ? `. Niveaudelere: ${r.kasse.np.map((x, i) => `oven på N${i + 1} ${mm(x)} mm`).join(', ')}`
    : (r.kasse.pladeAfviger || r.kasse.ntAfviger) && r.niveauer.length > 1 ? `. Niveaudelere: ${mm(r.kasse.pt)} mm` : '';
  const ekstra = [];
  if (r.kasse.indsatsMindre) {
    ekstra.push(`Indsats (centreret): ${mm(r.kasse.il ?? r.kasse.maxL)} × ${mm(r.kasse.ib ?? r.kasse.maxB)} mm`);
  }
  if (r.kasse.luft > 0) {
    ekstra.push(`Valgt fri luft øverst: ${mm(r.kasse.luft)} mm`);
  }
  html += `<p class="hjaelp">Samlet højde af niveauer og skilleplader: ${mm(r.samletHoejde)} mm af ${mm(r.kasse.h)} mm. ${tykTxt}${pladeTxt}.${ekstra.length ? ' ' + ekstra.join('. ') + '.' : ''}</p>`;
  $('maalliste').innerHTML = html;
}

let sidsteResultat = null;

function rensValg(r) {
  if (!Array.isArray(o.valg) || o.type === 'enkelt') return;
  let aendret = false;
  if (o.valg.length > r.niveauer.length) aendret = true;
  o.valg = r.niveauer.map((niv, i) => {
    const v = o.valg[i] || {};
    const ud = {};
    for (const retning of ['langs', 'tvaers']) {
      const liste = v[retning];
      if (!Array.isArray(liste) || !niv.positioner) { ud[retning] = null; continue; }
      const antal = niv.positioner[retning].length;
      const gyldig = liste.filter((k) => k < antal);
      if (gyldig.length !== liste.length) aendret = true;
      ud[retning] = gyldig.length === antal && gyldig.every((k, j) => k === j) ? null : gyldig;
    }
    return ud;
  });
  if (o.valg.every((v) => v.langs == null && v.tvaers == null)) o.valg = null;
  return aendret;
}

function sikrValg(r) {
  if (!Array.isArray(o.valg)) o.valg = r.niveauer.map(() => ({ langs: null, tvaers: null }));
  while (o.valg.length < r.niveauer.length) o.valg.push({ langs: null, tvaers: null });
}

function valgte(r, niveau, retning) {
  return r.niveauer[niveau].positioner[retning].filter((p) => p.valgt).map((p) => p.indeks);
}

function saetRetning(r, niveau, retning, liste) {
  sikrValg(r);
  const antal = r.niveauer[niveau].positioner[retning].length;
  o.valg[niveau][retning] = liste.length === antal ? null : liste;
  if (o.valg.every((v) => v.langs == null && v.tvaers == null)) o.valg = null;
}

function skiftPosition(pos) {
  const r = sidsteResultat;
  if (!r || !Number.isInteger(pos.indeks) || !r.niveauer[pos.niveau - 1]?.positioner) return;
  const nu = valgte(r, pos.niveau - 1, pos.retning);
  const ny = nu.includes(pos.indeks) ? nu.filter((k) => k !== pos.indeks) : [...nu, pos.indeks].sort((a, b) => a - b);
  saetRetning(r, pos.niveau - 1, pos.retning, ny);
  opdater(false);
}

function passerMoenster(r, niveauer, retninger, hver) {
  for (const i of niveauer) {
    if (!r.niveauer[i]?.positioner) continue;
    for (const retning of retninger) {
      const antal = r.niveauer[i].positioner[retning].length;
      const forventet = Array.from({ length: antal }, (_, k) => k).filter((k) => k % hver === 0);
      const nu = valgte(r, i, retning);
      if (nu.length !== forventet.length || nu.some((k, j) => k !== forventet[j])) return false;
    }
  }
  return true;
}

let sidstTrykket = null;

function opdaterKnapmarkering(r) {
  const knapper = [...document.querySelectorAll('#strimmelvalg button[data-hver]')];
  if (!knapper.length || o.type === 'enkelt' || !r?.niveauer) return;
  const nv = $('valgNiveau').value;
  const ret = $('valgRetning').value;
  const niveauer = nv === 'alle' || nv === '' ? r.niveauer.map((_, i) => i) : [Number(nv) - 1];
  const retninger = ret === 'begge' ? ['langs', 'tvaers'] : [ret];
  let markeret = null;
  // Den knap, man sidst har trykket på, bliver ved med at være markeret,
  // så længe valget stadig svarer til den. Ellers vælges det mønster, der passer.
  if (sidstTrykket && passerMoenster(r, niveauer, retninger, sidstTrykket)) markeret = sidstTrykket;
  else {
    for (const hver of [1, 2, 3]) {
      if (passerMoenster(r, niveauer, retninger, hver)) { markeret = hver; break; }
    }
  }
  for (const b of knapper) {
    const paa = Number(b.dataset.hver) === markeret;
    b.classList.toggle('valgt', paa);
    b.setAttribute('aria-pressed', paa ? 'true' : 'false');
  }
}

function opdaterStrimmelvalg(r) {
  $('strimmelvalg').hidden = o.type === 'enkelt';
  const sel = $('valgNiveau');
  const foer = sel.value;
  sel.innerHTML = '<option value="alle">Alle niveauer</option>' + r.niveauer.map((n) => `<option value="${n.nr}">Niveau ${n.nr}</option>`).join('');
  sel.value = [...sel.options].some((x) => x.value === foer) ? foer : 'alle';
}

function opdaterSkjul(r) {
  const el = $('skjulNiveauer');
  el.max = String(Math.max(0, r.niveauer.length - 1));
  if (Number(el.value) > Number(el.max)) el.value = el.max;
  el.disabled = r.niveauer.length < 2;
  visning.saetSkjulte(Number(el.value));
  const k = Number(el.value);
  $('skjulTekst').textContent = k === 0 ? 'Skjul niveauer fra oven' : k === 1 ? 'Øverste niveau er skjult' : `De ${k} øverste niveauer er skjult`;
}

async function hentPdf() {
  if (!window.PapindsatsSkabeloner) throw new Error('Skabelonmodulet er ikke indlæst');
  const data = tilSkabeloner(sidsteResultat, { qrUrl: kodLink(o) });
  const bytes = await window.PapindsatsSkabeloner.lavSkabelonerPdf(data);
  return new Blob([bytes], { type: 'application/pdf' });
}

function tegnQr(url) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
}

function opdater(skrivNiveauer = true) {
  klemIndenForKassen();
  if (skrivNiveauer) niveauFelter();
  $('bundfelter').hidden = !o.bundMindre;
  $('tilpasvalg').hidden = !o.bundMindre;
  $('laasvalg').hidden = o.type !== 'enkelt';
  const r = beregn({ ...o, tilpasning: o.bundMindre ? (o.tp || 'niveau') : 'niveau', valg: o.type === 'enkelt' ? undefined : (o.valg || undefined) });
  if (rensValg(r)) {
    Object.assign(r, beregn({ ...o, tilpasning: o.bundMindre ? (o.tp || 'niveau') : 'niveau', valg: o.valg || undefined }));
  }
  sidsteResultat = r;
  visning.byg(o, r);
  opdaterGraenserOgOversigt(r);
  opdaterStrimmelvalg(r);
  opdaterKnapmarkering(r);
  opdaterSkjul(r);
  $('advarsler').innerHTML = r.advarsler.map((a) => `<p>${a}</p>`).join('');
  maalliste(r);
  const url = kodLink(o);
  $('link').value = url;
  tegnQr(url);
  history.replaceState(null, '', url);
}

function tal(el, fallback) {
  const v = parseFloat(el.value.replace(',', '.'));
  return Number.isFinite(v) ? v : fallback;
}

for (const k of ['l', 'b', 'h', 'bl', 'bb']) {
  $(k).addEventListener('input', () => {
    begraensningsNote = '';
    const v = tal($(k), o[k]);
    if (v > 0) o[k] = v;
    opdater(false);
  });
}

$('il').addEventListener('input', () => {
  begraensningsNote = '';
  const raw = $('il').value.trim();
  if (raw === '') { o.il = null; opdater(false); return; }
  const v = parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return;
  const maks = maksIndsatsMaal(o).l;
  if (v > maks) {
    o.il = r1(maks);
    $('il').value = String(o.il);
    begraensningsNote = `Indsatsens længde kan højst være ${mm(maks)} mm.`;
  } else {
    o.il = v;
  }
  opdater(false);
});

$('ib').addEventListener('input', () => {
  begraensningsNote = '';
  const raw = $('ib').value.trim();
  if (raw === '') { o.ib = null; opdater(false); return; }
  const v = parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return;
  const maks = maksIndsatsMaal(o).b;
  if (v > maks) {
    o.ib = r1(maks);
    $('ib').value = String(o.ib);
    begraensningsNote = `Indsatsens bredde kan højst være ${mm(maks)} mm.`;
  } else {
    o.ib = v;
  }
  opdater(false);
});

$('luft').addEventListener('input', () => {
  begraensningsNote = '';
  const raw = $('luft').value.trim();
  if (raw === '') { o.luft = 0; opdater(false); return; }
  const v = parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(v) || v < 0) return;
  const maksLuft = Math.max(0, r1(o.h - pladeSum() - o.n));
  if (v > maksLuft) {
    o.luft = maksLuft;
    $('luft').value = String(o.luft);
    begraensningsNote = `Fri luft kan højst være ${mm(maksLuft)} mm.`;
  } else {
    o.luft = v;
  }
  opdater(false);
});

$('sb').addEventListener('input', () => {
  const v = parseFloat($('sb').value.replace(',', '.'));
  o.sb = Number.isFinite(v) && v > 0 ? v : null;
  opdater(false);
});
for (const r of document.querySelectorAll('input[name=tp]')) r.addEventListener('change', () => { o.tp = r.value; opdater(false); });
$('n').addEventListener('input', () => {
  begraensningsNote = '';
  const n = Math.max(1, Math.min(8, Math.round(tal($('n'), o.n))));
  o.n = n;
  sikrNiveauLister();
  opdater(true);
});
$('bundMindre').addEventListener('change', () => {
  begraensningsNote = '';
  o.bundMindre = $('bundMindre').checked;
  if (o.bundMindre && (o.bl >= o.l || o.bb >= o.b)) { o.bl = Math.round(o.l * 0.9); o.bb = Math.round(o.b * 0.9); $('bl').value = o.bl; $('bb').value = o.bb; }
  opdater(false);
});
for (const r of document.querySelectorAll('input[name=type]')) r.addEventListener('change', () => { o.type = r.value; opdater(true); });
for (const r of document.querySelectorAll('input[name=laas]')) r.addEventListener('change', () => { o.laas = r.value === '1'; opdater(false); });

$('skjulNiveauer').addEventListener('input', () => { if (sidsteResultat) opdaterSkjul(sidsteResultat); });
$('visMulige').addEventListener('change', () => visning.saetMulige($('visMulige').checked));
$('valgNiveau').addEventListener('change', () => opdaterKnapmarkering(sidsteResultat));
$('valgRetning').addEventListener('change', () => opdaterKnapmarkering(sidsteResultat));
for (const b of document.querySelectorAll('#strimmelvalg button[data-hver]')) {
  b.addEventListener('click', () => {
    const r = sidsteResultat;
    if (!r) return;
    const hver = Number(b.dataset.hver);
    sidstTrykket = hver;
    const nv = $('valgNiveau').value;
    const ret = $('valgRetning').value;
    const niveauer = nv === 'alle' ? r.niveauer.map((_, i) => i) : [Number(nv) - 1];
    const retninger = ret === 'begge' ? ['langs', 'tvaers'] : [ret];
    for (const i of niveauer) {
      if (!r.niveauer[i]?.positioner) continue;
      for (const retning of retninger) {
        const antal = r.niveauer[i].positioner[retning].length;
        saetRetning(r, i, retning, Array.from({ length: antal }, (_, k) => k).filter((k) => k % hver === 0));
      }
    }
    opdater(false);
  });
}
{
  const c = $('laerred');
  let start = null;
  c.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; });
  c.addEventListener('pointerup', (e) => {
    if (!start) return;
    const flyttet = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    start = null;
    if (flyttet > 6 || o.type === 'enkelt') return;
    const pos = visning.findPosition(e.clientX, e.clientY);
    if (pos) skiftPosition(pos);
  });
}
$('visKasse').addEventListener('change', () => visning.saetKasse($('visKasse').checked));
$('nulstil').addEventListener('click', () => visning.nulstilKamera(o));
$('kopier').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('link').value); $('kopier').textContent = 'Kopieret'; }
  catch { $('link').select(); $('kopier').textContent = 'Markér og kopiér'; }
  setTimeout(() => { $('kopier').textContent = 'Kopiér'; }, 1500);
});
window.addEventListener('popstate', () => { o = laesLink(); skrivFelter(); opdater(false); });

skrivFelter();
opdater(false);
window.papindsats = { hent: () => o, visning, hentPdf, resultat: () => sidsteResultat };

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

let pdfUrl = null;
async function lavPdf(vis) {
  const status = $('pdfStatus');
  status.textContent = 'Laver PDF…';
  try {
    const blob = await hentPdf();
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = URL.createObjectURL(blob);
    if (vis) {
      $('pdfVisning').src = pdfUrl;
      $('pdfVisning').hidden = false;
    } else {
      const a = document.createElement('a');
      a.href = pdfUrl;
      a.download = `papindsats-${o.l}x${o.b}x${o.h}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
    }
    status.textContent = '';
  } catch (e) {
    status.textContent = 'PDF kunne ikke laves: ' + e.message;
  }
}
$('hentPdf').addEventListener('click', () => lavPdf(false));
$('visPdf').addEventListener('click', () => lavPdf(true));

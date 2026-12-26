// Printbare A4-skabeloner i 1:1 til papindsatser.
// Kan bruges i browseren og i Node.
//
// lavSkabelonerPdf(data, libs) -> Promise<Uint8Array>
//
// data:
// {
//   qrUrl: "https://...",          // linket som QR-koden skal indeholde
//   eksempel: false,               // true viser mærket EKSEMPEL
//   kasse: {
//     laengde, bredde, hoejde,     // indvendige mål øverst, mm
//     laengdeBund, breddeBund,     // valgfri, hvis bunden er mindre
//     papTykkelse,
//     niveauer,
//     linjer: ["ekstra linje", ...] // valgfri tekst på forsiden
//   },
//   noter: ["antagelse", ...],      // valgfri, vises under "Beregning og antagelser"
//   dele: [{
//     nr, type, antal,
//     laengde, bredde,             // delens udstrækning i mm
//     laengdeNavn, breddeNavn,     // fx "Længde" og "Højde"
//     slidser: [{ center, bredde, dybde, fra: "top"|"bund" }],
//     foldelinjer: [{ fra: [u, v], til: [u, v] }],
//     omrids: [[u, v], ...],       // valgfri klippekontur. Udelades den, laves et rektangel med slidsudskæringer.
//     omridsMedSlidser: false,     // true hvis omridset allerede indeholder slidserne
//     noter: ["..."]
//   }]
// }
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PapindsatsSkabeloner = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {

const MM = 72 / 25.4; // 1 mm i PDF-punkter
const A4W = 210, A4H = 297;

function normaliser(data) {
  if (!data || !data.kasse || !Array.isArray(data.dele)) throw new Error("Skabelondata mangler kasse eller dele");
  const k = data.kasse;
  const dele = data.dele.map((d) => {
    const len = d.laengde;
    const h = d.bredde;
    const slidser = (d.slidser || []).map((q) => ({
      c: q.center != null ? q.center : q.c,
      b: q.bredde != null ? q.bredde : (k.papTykkelse || 3),
      dybde: q.dybde,
      fra: q.fra || "top",
    }));
    const del = {
      id: d.id,
      nr: d.nr,
      type: d.type,
      antal: d.antal,
      len, h,
      lenNavn: d.laengdeNavn || "Længde",
      hNavn: d.breddeNavn || "Højde",
      slidser,
      foldelinjer: d.foldelinjer || [],
      slidsLinjer: d.slidsLinjer || [],
      noter: d.noter || [],
      omridsMedSlidser: !!d.omridsMedSlidser,
      niveau: d.niveau,
      plade: !!d.plade || d.breddeNavn === "Bredde",
      tykkelse: d.tykkelse,
    };
    const givet = d.omrids && d.omrids.length ? d.omrids.map((p) => [p[0], p[1]]) : null;
    if (givet && !(slidser.length && !d.omridsMedSlidser && erRektangel(givet, len, h))) del.omrids = givet;
    else del.omrids = lavOmrids(len, h, slidser);
    return del;
  });
  return {
    qrUrl: data.qrUrl || "",
    eksempel: !!data.eksempel,
    kasse: k,
    noter: data.noter || [],
    dele: nummererForskellige(dele),
  };
}

function delSignatur(d) {
  const slidser = (d.slidser || []).map((q) => [q.c, q.b, q.dybde, q.fra].join(",")).sort().join(";");
  const omrids = (d.omrids || []).map((p) => p[0].toFixed(2) + "," + p[1].toFixed(2)).join(";");
  return [d.len, d.h, d.type, slidser, omrids].join("|");
}

// Strimler med samme nummer, men forskellig form eller forskellige slidser, får hver sit nummer.
function nummererForskellige(dele) {
  const oprindelige = dele.map((d) => d.nr);
  const grupper = new Map();
  dele.forEach((d, i) => {
    const nr = oprindelige[i];
    if (!grupper.has(nr)) grupper.set(nr, []);
    grupper.get(nr).push(d);
  });
  const ud = [];
  const set = new Set();
  dele.forEach((d, idx) => {
    const nr = oprindelige[idx];
    if (set.has(nr)) return;
    set.add(nr);
    const gruppe = grupper.get(nr);
    const klynger = [];
    for (const g of gruppe) {
      const sig = delSignatur(g);
      let k = klynger.find((x) => x.sig === sig);
      if (!k) {
        k = { sig, dele: [] };
        klynger.push(k);
      }
      k.dele.push(g);
    }
    if (klynger.length === 1) {
      const samlet = klynger[0].dele[0];
      samlet.antal = klynger[0].dele.reduce((n, x) => n + (Number(x.antal) || 0), 0);
      ud.push(samlet);
    } else klynger.forEach((k, i) => {
      const samlet = k.dele[0];
      samlet.antal = k.dele.reduce((n, x) => n + (Number(x.antal) || 0), 0);
      const eget = k.dele.find((x) => x.id && x.id !== nr);
      samlet.nr = eget ? eget.id : nr + (i + 1);
      ud.push(samlet);
    });
  });
  return ud;
}

function erRektangel(pts, len, h) {
  if (pts.length !== 4) return false;
  const hjoerner = [[0, 0], [len, 0], [len, h], [0, h]];
  return hjoerner.every((hj) => pts.some((p) => Math.abs(p[0] - hj[0]) < 0.05 && Math.abs(p[1] - hj[1]) < 0.05));
}

function lavOmrids(len, h, slidser) {
  const pts = [];
  const top = slidser.filter((q) => q.fra === "top").sort((a, b) => a.c - b.c);
  const bund = slidser.filter((q) => q.fra !== "top").sort((a, b) => a.c - b.c);
  // Start nederst til venstre, rundt mod uret, med udskæringer.
  pts.push([0, 0]);
  for (const q of bund) {
    const hb = q.b / 2;
    pts.push([q.c - hb, 0], [q.c - hb, q.dybde], [q.c + hb, q.dybde], [q.c + hb, 0]);
  }
  pts.push([len, 0], [len, h]);
  for (const q of [...top].reverse()) {
    const hb = q.b / 2;
    pts.push([q.c + hb, h], [q.c + hb, h - q.dybde], [q.c - hb, h - q.dybde], [q.c - hb, h]);
  }
  pts.push([0, h]);
  return pts;
}

function erSlidsKant(p, q, slidser, h) {
  for (const s of slidser) {
    const hb = s.b / 2 + 1e-6;
    const inX = (x) => Math.abs(x - s.c) <= hb;
    const side = Math.abs(p[0] - q[0]) < 1e-6 && inX(p[0]) && Math.abs(p[0] - s.c) > 1e-6;
    if (side) {
      const bund = s.fra === "top" ? h - s.dybde : s.dybde;
      const lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]);
      if (s.fra === "top" && lo >= bund - 1e-6 && hi <= h + 1e-6) return true;
      if (s.fra !== "top" && hi <= bund + 1e-6 && lo >= -1e-6) return true;
    }
    if (Math.abs(p[1] - q[1]) < 1e-6 && inX(p[0]) && inX(q[0])) {
      const bund = s.fra === "top" ? h - s.dybde : s.dybde;
      if (Math.abs(p[1] - bund) < 1e-6) return true;
    }
  }
  return false;
}

function kasseLinje(k, del) {
  let s = fmt(k.laengde) + " × " + fmt(k.bredde) + " × " + fmt(k.hoejde) + " mm (indvendig L × B × H)";
  if (k.laengdeBund != null && k.breddeBund != null && (k.laengdeBund !== k.laengde || k.breddeBund !== k.bredde)) {
    s += ", bund " + fmt(k.laengdeBund) + " × " + fmt(k.breddeBund) + " mm";
  }
  const pap = del && del.tykkelse != null ? del.tykkelse : k.papTykkelse;
  if (pap != null) s += ", pap " + fmt(pap) + " mm";
  if (pladeAfviger(k) && !k.pladerVarierer) s += ", skilleplader " + fmt(k.pladeTykkelse) + " mm";
  return s;
}

function pladeAfviger(k) {
  return k.pladeTykkelse != null && k.papTykkelse != null && Math.abs(k.pladeTykkelse - k.papTykkelse) > 1e-9;
}

function fmt(x) {
  return (Math.round(x * 100) / 100).toString().replace(".", ",");
}


// Del en strimmel, så overlap-zonen så vidt muligt ikke rammer en slids.
function overlapFri(d, graenser) {
  if (graenser.length < 2) return true;
  const z0 = graenser[1][0], z1 = graenser[0][1];
  return (d.slidser || []).every((sl) => z1 <= sl.c - sl.b / 2 - 2 + 1e-6 || z0 >= sl.c + sl.b / 2 + 2 - 1e-6);
}

function delGraenser(d, n, uLen) {
  const lig = (d.len + (n - 1) * OVERLAP) / n;
  const ud = [];
  if (n === 1) return [[0, d.len]];
  const slidser = (d.slidser || []).map((sl) => [sl.c - sl.b / 2 - 2, sl.c + sl.b / 2 + 2]);
  function fri(z0, z1) {
    return slidser.every(([s0, s1]) => z1 <= s0 + 1e-6 || z0 >= s1 - 1e-6);
  }
  if (n === 2) {
    const lo = Math.max(OVERLAP, d.len + OVERLAP - uLen);
    const hi = Math.min(uLen, d.len);
    let bedst = lig, bedstAfstand = Infinity;
    for (let sEnd = lo; sEnd <= hi + 1e-9; sEnd += 0.5) {
      if (!fri(sEnd - OVERLAP, sEnd)) continue;
      const afstand = Math.abs(sEnd - lig);
      if (afstand < bedstAfstand) { bedstAfstand = afstand; bedst = sEnd; }
    }
    return [[0, bedst], [bedst - OVERLAP, d.len]];
  }
  for (let i = 0; i < n; i++) {
    const a = i * (lig - OVERLAP);
    ud.push([a, a + lig]);
  }
  return ud;
}

// ---------- Opdeling på ark ----------
const MARGIN = 10;
const OVERLAP = 20;
// Tegneområde (mm, y opad)
const OMRAADE = { x0: 8, x1: 202, y0: 35, y1: 256 };
const DIM_PLADS = 7; // plads til mållinjer omkring delen

function opdel(d) {
  const availW = OMRAADE.x1 - OMRAADE.x0 - 2 * DIM_PLADS;
  const availH = OMRAADE.y1 - OMRAADE.y0 - 2 * DIM_PLADS;
  // Orientering: delens længde langs den akse, hvor den passer bedst.
  const kandidater = [];
  for (const rot of [false, true]) {
    const uLen = rot ? availH : availW; // plads langs delens længde
    const vLen = rot ? availW : availH;
    if (d.h > vLen) continue;
    let n = 1;
    while (n * uLen - (n - 1) * OVERLAP < d.len - 1e-9) n++;
    kandidater.push({ rot, n, uLen });
  }
  kandidater.sort((a, b) => a.n - b.n || (a.rot === b.rot ? 0 : a.rot ? 1 : -1));
  let k = kandidater[0];
  if (k && k.n === 2) {
    const bedre = kandidater.find((c) => c.n === 2 && overlapFri(d, delGraenser(d, 2, c.uLen)));
    if (bedre) k = bedre;
  }
  if (k) {
    const graenser = delGraenser(d, k.n, k.uLen);
    const ark = [];
    for (let i = 0; i < k.n; i++) {
      const a = graenser[i][0], b = graenser[i][1];
      ark.push({ del: d, idx: i, antal: k.n, rot: k.rot, a, b, segLen: b - a, va: 0, vb: d.h, toDimensioner: false, kol: i, raek: 0, kolonner: k.n, raekker: 1 });
    }
    return ark;
  }
  // Begge led er større end ét ark: del i et gitter af ark med overlap.
  return opdelGitter(d, availW, availH);
}

function antalArk(size, avail) {
  let n = 1;
  while (n * avail - (n - 1) * OVERLAP < size - 1e-9) n++;
  return n;
}

function opdelGitter(d, availW, availH) {
  const kandidater = [];
  for (const rot of [false, true]) {
    const uLen = rot ? availH : availW;
    const vLen = rot ? availW : availH;
    const nu = antalArk(d.len, uLen);
    const nv = antalArk(d.h, vLen);
    kandidater.push({ rot, nu, nv, n: nu * nv });
  }
  kandidater.sort((a, b) => a.n - b.n || (a.rot === b.rot ? 0 : a.rot ? 1 : -1));
  const k = kandidater[0];
  const uLen = k.rot ? availH : availW;
  const vLen = k.rot ? availW : availH;
  const segLen = (d.len + (k.nu - 1) * OVERLAP) / k.nu;
  const segH = (d.h + (k.nv - 1) * OVERLAP) / k.nv;
  const ark = [];
  let idx = 0;
  for (let iv = 0; iv < k.nv; iv++) {
    for (let iu = 0; iu < k.nu; iu++) {
      const a = iu * (segLen - OVERLAP);
      const va = iv * (segH - OVERLAP);
      ark.push({
        del: d, idx, antal: k.nu * k.nv, rot: k.rot,
        a, b: a + segLen, segLen,
        va, vb: va + segH, segH,
        toDimensioner: true,
        kol: iu, raek: iv, kolonner: k.nu, raekker: k.nv,
      });
      idx++;
    }
  }
  return ark;
}

// ---------- Tegning ----------
let rgb, degrees;
let SORT, GRAA, LYSEGRAA, BLAA, ROED, STREG;
function initFarver(PDFLib) {
  rgb = PDFLib.rgb;
  degrees = PDFLib.degrees;
  SORT = rgb(0, 0, 0);
  GRAA = rgb(0.45, 0.45, 0.45);
  LYSEGRAA = rgb(0.92, 0.92, 0.92);
  BLAA = rgb(0.1, 0.25, 0.6);
  ROED = rgb(0.75, 0.1, 0.1);
  STREG = {
  klip: { thickness: 0.5 * MM, color: SORT },
  slids: { thickness: 0.5 * MM, color: SORT, dashArray: [3 * MM, 1.5 * MM] },
  fold: { thickness: 0.4 * MM, color: SORT, dashArray: [6 * MM, 1.5 * MM, 0.6 * MM, 1.5 * MM] },
  };
}

async function lavSkabelonerPdf(data, libs) {
  const { PDFDocument, StandardFonts } = libs.PDFLib;
  const QRCode = libs.QRCode;
  initFarver(libs.PDFLib);
  const model = normaliser(data);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Papindsats – A4-skabeloner 1:1");
  pdf.setSubject("Printbare skabeloner til papindsatser.");
  pdf.setCreator("Papindsats Skabeloner");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fed = await pdf.embedFont(StandardFonts.HelveticaBold);
  const qr = QRCode.create(model.qrUrl, { errorCorrectionLevel: "M" });

  const alleArk = [];
  for (const d of model.dele) alleArk.push(...opdel(d));

  const ctx = { pdf, font, fed, qr, model };
  tegnForside(ctx, alleArk);
  let sideNr = 1;
  const sideTotal = alleArk.length + 1;
  for (const ark of alleArk) {
    sideNr++;
    tegnArk(ctx, ark, sideNr, sideTotal);
  }

  const bytes = await pdf.save();
  bytes.arkOversigt = alleArk.map((a, i) => ({ maerke: a.maerke, side: i + 2, nr: a.del.nr, type: a.del.type, ark: a.idx + 1, af: a.antal, roteret: a.rot, fra: a.a, til: a.b }));
  return bytes;
}

function tekst(page, ctx, s, x, y, size = 9, o = {}) {
  const f = o.fed ? ctx.fed : ctx.font;
  page.drawText(s, { x: x * MM, y: y * MM, size, font: f, color: o.farve || SORT, rotate: o.rot ? degrees(o.rot) : undefined });
}
function bredde(ctx, s, size, fed) { return (fed ? ctx.fed : ctx.font).widthOfTextAtSize(s, size) / MM; }
function linje(page, x1, y1, x2, y2, stil) {
  page.drawLine({ start: { x: x1 * MM, y: y1 * MM }, end: { x: x2 * MM, y: y2 * MM }, ...stil });
}
function rekt(page, x, y, w, h, o) {
  page.drawRectangle({ x: x * MM, y: y * MM, width: w * MM, height: h * MM, ...o });
}

function tegnQR(page, ctx, x, y, str) {
  const m = ctx.qr.modules;
  const n = m.size, quiet = 4;
  const mod = str / (n + 2 * quiet);
  rekt(page, x, y, str, str, { color: rgb(1, 1, 1) });
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m.get(r, c)) rekt(page, x + (c + quiet) * mod, y + str - (r + quiet + 1) * mod, mod + 0.01, mod + 0.01, { color: SORT });
  }
}

function sideRamme(page) {
  // Tynd ramme 5 mm fra kanten: viser arkets grænse, klippes ikke.
  rekt(page, 5, 5, A4W - 10, A4H - 10, { borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.2 * MM });
}

function eksempelMaerke(page, ctx) {
  if (!ctx.model.eksempel) return;
  rekt(page, 12, 288, 186, 6, { color: rgb(1, 0.93, 0.75), borderColor: ROED, borderWidth: 0.3 * MM });
  const s = "EKSEMPEL – eksempelkasse, ikke produktionsmål";
  tekst(page, ctx, s, 105 - bredde(ctx, s, 9, true) / 2, 289.6, 9, { fed: true, farve: ROED });
}

function signatur(page, ctx, x, y) {
  tekst(page, ctx, "Signaturforklaring:", x, y, 8, { fed: true });
  const poster = [
    ["klip", "Klippelinje (fuldt optrukket)"],
    ["slids", "Slids (stiplet)"],
    ["fold", "Foldelinje (streg-prik)"],
  ];
  let yy = y - 4.2;
  for (const [k, navn] of poster) {
    linje(page, x, yy + 1, x + 16, yy + 1, STREG[k]);
    tekst(page, ctx, navn, x + 18, yy, 8);
    yy -= 4.0;
  }
  linje(page, x, yy + 1, x + 16, yy + 1, { thickness: 0.2 * MM, color: BLAA });
  tekst(page, ctx, "Mållinje (klippes ikke)", x + 18, yy, 8, { farve: BLAA });
}

function kontrolmaal(page, ctx, x, y) {
  // Vandret 100 mm linje med endestreger og delstreger pr. 10 mm.
  const stil = { thickness: 0.3 * MM, color: SORT };
  linje(page, x, y, x + 100, y, stil);
  for (let i = 0; i <= 10; i++) {
    const h = i % 5 === 0 ? 3 : 1.8;
    linje(page, x + i * 10, y - h, x + i * 10, y + h, stil);
  }
  tekst(page, ctx, "Kontrolmål 100 mm", x + 50 - bredde(ctx, "Kontrolmål 100 mm", 9, true) / 2, y + 4.5, 9, { fed: true });
  tekst(page, ctx, "Mål efter print: skal være præcis 100 mm", x + 50 - bredde(ctx, "Mål efter print: skal være præcis 100 mm", 7) / 2, y - 7, 7);
}

function sidefod(page, ctx, sideNr, sideTotal) {
  linje(page, 10, 32, 200, 32, { thickness: 0.2 * MM, color: GRAA });
  signatur(page, ctx, 12, 28);
  kontrolmaal(page, ctx, 92, 18);
  const s = "Side " + sideNr + " af " + sideTotal;
  tekst(page, ctx, s, 198 - bredde(ctx, s, 7), 8, 7, { farve: GRAA });
  tekst(page, ctx, "Print i 100 % (faktisk størrelse) – ikke \"tilpas til side\"", 12, 8, 7, { farve: GRAA });
}

function hoved(page, ctx, linjer, titel) {
  eksempelMaerke(page, ctx);
  tekst(page, ctx, titel, 12, 281, 14, { fed: true });
  let y = 275;
  for (const [k, v] of linjer) {
    tekst(page, ctx, k, 12, y, 9.5, { fed: true });
    tekst(page, ctx, v, 40, y, 9.5);
    y -= 4.6;
  }
  // QR
  const qs = 27;
  tegnQR(page, ctx, 169, 259.5, qs);
  const t1 = "Scan: alle skabeloner";
  const t2 = "og kassens visualisering";
  tekst(page, ctx, t1, 169 + qs / 2 - bredde(ctx, t1, 6) / 2, 256.8, 6);
  // t2 udelades
}

function tegnArk(ctx, ark, sideNr, sideTotal) {
  const page = ctx.pdf.addPage([A4W * MM, A4H * MM]);
  const d = ark.del;
  sideRamme(page);
  hoved(page, ctx, [
    ["Målestok:", "1:1"],
    ["Type:", d.type],
    ["Nummer:", d.nr + "   (antal: " + d.antal + " stk.)"],
    ["Kasse:", kasseLinje(ctx.model.kasse, d)],
    ["Delens mål:", fmt(d.len) + " × " + fmt(d.h) + " mm (" + d.lenNavn.toLowerCase() + " × " + d.hNavn.toLowerCase() + ")"],
    ["Ark:", ark.antal > 1 ? (ark.idx + 1) + " af " + ark.antal + " for del " + d.nr + " – samles med overlap " + OVERLAP + " mm" : "1 af 1 – delen er på ét ark"],
  ], "Papindsats – skabelon " + d.nr);
  sidefod(page, ctx, sideNr, sideTotal);

  // Transformation fra delkoordinater (u, v) til side (mm)
  const segLen = ark.segLen;
  const va = ark.va == null ? 0 : ark.va;
  const vb = ark.vb == null ? d.h : ark.vb;
  const segH = ark.toDimensioner ? ark.segH : d.h;
  let T;
  if (!ark.rot) {
    const ox = (OMRAADE.x0 + OMRAADE.x1) / 2 - segLen / 2 - ark.a;
    const oy = (OMRAADE.y0 + OMRAADE.y1) / 2 - segH / 2 - va;
    T = (u, v) => [ox + u, oy + v];
  } else {
    // u opad på siden, v mod venstre? v mod højre: roter 90 grader mod uret: (u,v) -> (-v, u)
    const cx = (OMRAADE.x0 + OMRAADE.x1) / 2, cy = (OMRAADE.y0 + OMRAADE.y1) / 2;
    const ox = cx + segH / 2 + va;
    const oy = cy - segLen / 2 - ark.a;
    T = (u, v) => [ox - v, oy + u];
  }
  ark.T = T;

  // Klip til segmentet: vi tegner kun det, der ligger inden for [a, b] langs u.
  const a = ark.a, b = ark.b;
  const eps = 1e-6;

  // Overlap-zoner (lysegrå), tegnes først
  const zoner = [];
  const venstreNabo = ark.toDimensioner ? ark.kol > 0 : ark.idx > 0;
  const hoejreNabo = ark.toDimensioner ? ark.kol < ark.kolonner - 1 : ark.idx < ark.antal - 1;
  if (venstreNabo) zoner.push([a, a + OVERLAP, "forrige"]);
  if (hoejreNabo) zoner.push([b - OVERLAP, b, "næste"]);
  const v0z = ark.toDimensioner ? va - 3 : -3;
  const v1z = ark.toDimensioner ? vb + 3 : d.h + 3;
  for (const [z0, z1] of zoner) {
    const p = [T(z0, v0z), T(z1, v0z), T(z1, v1z), T(z0, v1z)];
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    rekt(page, Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), { color: LYSEGRAA });
  }
  if (ark.toDimensioner) {
    const vandret = [];
    if (ark.raek > 0) vandret.push([va, va + OVERLAP]);
    if (ark.raek < ark.raekker - 1) vandret.push([vb - OVERLAP, vb]);
    for (const [z0, z1] of vandret) {
      const p = [T(a - 3, z0), T(b + 3, z0), T(b + 3, z1), T(a - 3, z1)];
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      rekt(page, Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), { color: LYSEGRAA });
    }
  }

  // Omrids
  const pts = d.omrids;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const slids = d.slidser.length && !d.omridsMedSlidser ? erSlidsKant(p, q, d.slidser, d.h) : (d.omridsMedSlidser && d.slidser.length && erSlidsKant(p, q, d.slidser, d.h));
    tegnKlippet(page, T, p, q, a, b, va, vb, slids ? STREG.slids : STREG.klip);
  }

  for (const f of d.foldelinjer) {
    tegnKlippet(page, T, f.fra, f.til, a, b, va, vb, STREG.fold);
  }
  for (const linjePunkter of d.slidsLinjer) {
    for (let i = 0; i < linjePunkter.length - 1; i++) {
      tegnKlippet(page, T, linjePunkter[i], linjePunkter[i + 1], a, b, va, vb, STREG.slids);
    }
  }

  // Segmentets ender, der ikke er delens kant: tynd grå stiplet "arkkant" (klippes ikke af delen)
  for (const [u, aktiv] of [[a, ark.toDimensioner ? ark.kol > 0 : ark.idx > 0], [b, ark.toDimensioner ? ark.kol < ark.kolonner - 1 : ark.idx < ark.antal - 1]]) {
    if (!aktiv) continue;
    const p1 = T(u, ark.toDimensioner ? va - 3 : -3), p2 = T(u, ark.toDimensioner ? vb + 3 : d.h + 3);
    linje(page, p1[0], p1[1], p2[0], p2[1], { thickness: 0.2 * MM, color: GRAA, dashArray: [1 * MM, 1 * MM] });
  }

  // Samlemærker: kryds inde i overlap-zonen, samme del-koordinat på begge ark
  const samlinger = [];
  if (ark.toDimensioner ? ark.kol > 0 : ark.idx > 0) samlinger.push({ u: a + OVERLAP / 2, navn: "K" + ark.kol });
  if (ark.toDimensioner ? ark.kol < ark.kolonner - 1 : ark.idx < ark.antal - 1) samlinger.push({ u: b - OVERLAP / 2, navn: "K" + (ark.kol + 1) });
  if (!ark.toDimensioner) {
    for (const sm of samlinger) sm.navn = sm.navn.replace("K", "S");
  }
  const vLo = ark.toDimensioner ? va : 0;
  const vHi = ark.toDimensioner ? vb : d.h;
  const ind = Math.min(12, (vHi - vLo) / 4);
  for (const s of samlinger) {
    const p1 = T(s.u, vLo), p2 = T(s.u, vHi);
    linje(page, p1[0], p1[1], p2[0], p2[1], { thickness: 0.25 * MM, color: ROED, dashArray: [4 * MM, 1.5 * MM, 0.5 * MM, 1.5 * MM] });
    for (const v of [vLo + ind, vHi - ind]) {
      const [x, y] = T(s.u, v);
      page.drawCircle({ x: x * MM, y: y * MM, size: 2 * MM, borderColor: ROED, borderWidth: 0.3 * MM, color: rgb(1, 1, 1) });
      const st = { thickness: 0.3 * MM, color: ROED };
      linje(page, x - 3.5, y, x + 3.5, y, st);
      linje(page, x, y - 3.5, x, y + 3.5, st);
    }
    const lab = "Samlemærke " + s.navn;
    const w = bredde(ctx, lab, 7, true);
    if (!ark.rot) {
      // lodret tekst langs samlelinjen, under det øverste kryds
      const [lx, ly] = T(s.u + 1.2, vHi - ind - 4.5);
      tekst(page, ctx, lab, lx, ly - w, 7, { fed: true, farve: ROED, rot: 90 });
    } else {
      const [cx, ly] = T(s.u, vHi - ind - 4.5);
      tekst(page, ctx, lab, cx - w / 2, ly - 2.2, 7, { fed: true, farve: ROED });
    }
  }
  // Overlap-tekst
  for (const [z0, z1, hvilken] of zoner) {
    const um = (z0 + z1) / 2;
    const s = "Overlap " + OVERLAP + " mm";
    const [x, y] = T(um - 5, (vLo + vHi) / 2); // ved siden af samlelinjen, inde i den grå zone
    if (!ark.rot) tekst(page, ctx, s, x - 1.2, y - bredde(ctx, s, 7) / 2, 7, { farve: GRAA, rot: 90 });
    else tekst(page, ctx, s, x - bredde(ctx, s, 7) / 2, y - 1, 7, { farve: GRAA });
  }

  if (ark.toDimensioner) {
    const raekker = [];
    if (ark.raek > 0) raekker.push({ v: va + OVERLAP / 2, navn: "R" + ark.raek });
    if (ark.raek < ark.raekker - 1) raekker.push({ v: vb - OVERLAP / 2, navn: "R" + (ark.raek + 1) });
    for (const r of raekker) {
      const p1 = T(a, r.v), p2 = T(b, r.v);
      linje(page, p1[0], p1[1], p2[0], p2[1], { thickness: 0.25 * MM, color: ROED, dashArray: [4 * MM, 1.5 * MM, 0.5 * MM, 1.5 * MM] });
      for (const u of [a + Math.min(12, (b - a) / 4), b - Math.min(12, (b - a) / 4)]) {
        const [x, y] = T(u, r.v);
        page.drawCircle({ x: x * MM, y: y * MM, size: 2 * MM, borderColor: ROED, borderWidth: 0.3 * MM, color: rgb(1, 1, 1) });
        const st = { thickness: 0.3 * MM, color: ROED };
        linje(page, x - 3.5, y, x + 3.5, y, st);
        linje(page, x, y - 3.5, x, y + 3.5, st);
      }
      const lab = "Samlemærke " + r.navn;
      const [lx, ly] = T((a + b) / 2, r.v + 2.2);
      tekst(page, ctx, lab, lx - bredde(ctx, lab, 7, true) / 2, ly, 7, { fed: true, farve: ROED });
    }
    for (const v of [va, vb]) {
      const kant = (v === va && ark.raek > 0) || (v === vb && ark.raek < ark.raekker - 1);
      if (!kant) continue;
      const p1 = T(a - 3, v), p2 = T(b + 3, v);
      linje(page, p1[0], p1[1], p2[0], p2[1], { thickness: 0.2 * MM, color: GRAA, dashArray: [1 * MM, 1 * MM] });
    }
  }

  // Mål
  maalDel(page, ctx, ark, T);

  // Noter
  let ny = OMRAADE.y0 - 0; // ikke brugt

  // Oplysninger og QR-kode inde på selve delen, så de følger med, når den klippes ud.
  tegnDelMaerke(page, ctx, ark, T);
}

// ---------- Mærke inde på delen ----------
// Lys grå, fuldt optrukket tekst og en QR-kode inde på selve delen, så nummer og
// oplysninger følger med, når skabelonen klippes ud. Mærket holdes fri af slidser,
// slidsmål, overlap-zoner, samlemærker og delens kanter.
const MAERKE_GRAA = () => rgb(0.55, 0.55, 0.55);
const QR_MIN = 18; // mm inklusive lys kant
const QR_MAAL = 20;

function skaerer(a, b, c, d) {
  const k = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = k(c, d, a), d2 = k(c, d, b), d3 = k(a, b, c), d4 = k(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function iPolygon(u, v, pts) {
  let inde = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ui, vi] = pts[i], [uj, vj] = pts[j];
    if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inde = !inde;
  }
  return inde;
}
// Rektanglet ligger helt inde i omridset og mindst 'kant' mm fra enhver kant.
function indeIDel(r, pts, kant) {
  const R = { u0: r.u0 - kant, u1: r.u1 + kant, v0: r.v0 - kant, v1: r.v1 + kant };
  const hj = [[R.u0, R.v0], [R.u1, R.v0], [R.u1, R.v1], [R.u0, R.v1]];
  if (!hj.every(([u, v]) => iPolygon(u, v, pts))) return false;
  const mider = [[(R.u0 + R.u1) / 2, R.v0], [(R.u0 + R.u1) / 2, R.v1], [R.u0, (R.v0 + R.v1) / 2], [R.u1, (R.v0 + R.v1) / 2], [(R.u0 + R.u1) / 2, (R.v0 + R.v1) / 2]];
  if (!mider.every(([u, v]) => iPolygon(u, v, pts))) return false;
  const kanter = [[hj[0], hj[1]], [hj[1], hj[2]], [hj[2], hj[3]], [hj[3], hj[0]]];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    for (const [x, y] of kanter) if (skaerer(x, y, p, q)) return false;
  }
  // En slids kan ligge helt inde i rektanglet uden at krydse dets kanter (mundingen ligger på kanten).
  // Så ligger mindst ét hjørne af omridset inde i rektanglet.
  for (const [u, v] of pts) {
    if (u > R.u0 + 1e-6 && u < R.u1 - 1e-6 && v > R.v0 + 1e-6 && v < R.v1 - 1e-6) return false;
  }
  return true;
}
function overlapper(a, b) {
  return a.u0 < b.u1 - 1e-9 && b.u0 < a.u1 - 1e-9 && a.v0 < b.v1 - 1e-9 && b.v0 < a.v1 - 1e-9;
}

function niveauTekst(d) {
  if (d.niveau == null) return null;
  return d.plade ? "Mellem niveau " + d.niveau + " og " + (Number(d.niveau) + 1) : "Niveau " + d.niveau;
}

function maerkeLinjer(ctx, d, ark, k, fuld) {
  const nr = String(d.nr);
  if (!fuld) return [{ t: nr, size: 11, fed: true }];
  const linjer = [{ t: nr, size: 10, fed: true }];
  if (d.type) linjer.push({ t: String(d.type), size: 7 });
  const niv = niveauTekst(d);
  if (niv) linjer.push({ t: niv, size: 7 });
  linjer.push({ t: fmt(d.len) + " × " + fmt(d.h) + " mm (" + d.lenNavn.toLowerCase() + " × " + d.hNavn.toLowerCase() + ")", size: 7 });
  let kasse = "Kasse " + fmt(k.laengde) + " × " + fmt(k.bredde) + " × " + fmt(k.hoejde) + " mm";
  if (k.laengdeBund != null && k.breddeBund != null && (k.laengdeBund !== k.laengde || k.breddeBund !== k.bredde)) {
    kasse += ", bund " + fmt(k.laengdeBund) + " × " + fmt(k.breddeBund) + " mm";
  }
  linjer.push({ t: kasse, size: 7 });
  const tyk = d.tykkelse != null ? d.tykkelse : (d.plade && k.pladeTykkelse != null ? k.pladeTykkelse : k.papTykkelse);
  if (tyk != null) {
    let s = "Pap " + fmt(tyk) + " mm";
    if (d.plade && pladeAfviger(k)) s = "Skilleplade " + fmt(tyk) + " mm (rumdelere " + fmt(k.papTykkelse) + " mm)";
    else if (!d.plade && pladeAfviger(k)) s = "Pap " + fmt(tyk) + " mm (skilleplader " + fmt(k.pladeTykkelse) + " mm)";
    linjer.push({ t: s, size: 7 });
  }
  if (ark.antal > 1) linjer.push({ t: "Ark " + (ark.idx + 1) + " af " + ark.antal, size: 7 });
  return linjer;
}

function linjeHoejde(l) { return l.size * 0.3528 * 1.32; }

function tekstBlok(ctx, linjer) {
  const w = Math.max(...linjer.map((l) => bredde(ctx, l.t, l.size, l.fed)));
  const h = linjer.reduce((s, l) => s + linjeHoejde(l), 0);
  return { w, h };
}

// Forhindringer i delkoordinater: overlap-zoner med samlemærker og slidsmål, der står inde i delen.
function forhindringer(ctx, ark) {
  const d = ark.del;
  const ud = [];
  const a = ark.a, b = ark.b;
  const va = ark.va == null ? 0 : ark.va, vb = ark.vb == null ? d.h : ark.vb;
  const venstre = ark.toDimensioner ? ark.kol > 0 : ark.idx > 0;
  const hoejre = ark.toDimensioner ? ark.kol < ark.kolonner - 1 : ark.idx < ark.antal - 1;
  if (venstre) ud.push({ u0: a - 1, u1: a + OVERLAP + 3, v0: -10, v1: d.h + 10 });
  if (hoejre) ud.push({ u0: b - OVERLAP - 3, u1: b + 1, v0: -10, v1: d.h + 10 });
  if (ark.toDimensioner) {
    if (ark.raek > 0) ud.push({ u0: -10, u1: d.len + 10, v0: va - 1, v1: va + OVERLAP + 3 });
    if (ark.raek < ark.raekker - 1) ud.push({ u0: -10, u1: d.len + 10, v0: vb - OVERLAP - 3, v1: vb + 1 });
  }
  // Selve slidserne, med lidt luft omkring.
  for (const s of d.slidser) {
    const hb = s.b / 2 + 2;
    if (s.fra === "top") ud.push({ u0: s.c - hb, u1: s.c + hb, v0: d.h - (s.dybde || 0) - 2, v1: d.h + 5 });
    else ud.push({ u0: s.c - hb, u1: s.c + hb, v0: -5, v1: (s.dybde || 0) + 2 });
  }
  // Slidsmål står inde i delen på roterede ark, når slidsen går fra bunden, tæt på kanten over for slidserne.
  if (ark.rot) {
    for (const s of d.slidser) {
      if (s.fra === "top") continue;
      if (s.c < a - 1e-6 || s.c > b + 1e-6) continue;
      const lab = "Slids " + fmt(s.b) + " mm, dybde " + fmt(s.dybde) + " mm";
      const w = bredde(ctx, lab, 7);
      const u0 = s.c - s.b / 2 - 2.5;
      // rot 90: grundlinjen ligger ved v = d.h - 3.2, tegnene går mod lavere v.
      ud.push({ u0: u0 - 1.5, u1: u0 + w + 1.5, v0: d.h - 3.2 - 3.2, v1: d.h - 3.2 + 1.2 });
    }
  }
  return ud;
}

function tegnDelMaerke(page, ctx, ark, T) {
  const d = ark.del;
  const k = ctx.model.kasse;
  const harQr = !!ctx.model.qrUrl;
  const hind = forhindringer(ctx, ark);
  const a = ark.a, b = ark.b;
  const va = ark.va == null ? 0 : ark.va, vb = ark.vb == null ? d.h : ark.vb;

  // Den frie halvdel: væk fra slidserne.
  let friV0 = 0, friV1 = d.h;
  const oven = d.slidser.filter((s) => s.fra === "top");
  const neden = d.slidser.filter((s) => s.fra !== "top");
  if (oven.length) friV1 = Math.min(friV1, d.h - Math.max(...oven.map((s) => s.dybde || 0)));
  if (neden.length) friV0 = Math.max(friV0, Math.max(...neden.map((s) => s.dybde || 0)));
  friV0 = Math.max(friV0, va);
  friV1 = Math.min(friV1, vb);

  const passer = (r) => indeIDel(r, d.omrids, 2) && !hind.some((h) => overlapper(r, h))
    && r.u0 >= a - 1e-6 && r.u1 <= b + 1e-6 && r.v0 >= va - 1e-6 && r.v1 <= vb + 1e-6;

  // Find en placering for et mærke af størrelsen w × h (langs u × langs v).
  function find(w, h) {
    if (w <= 0 || h <= 0) return null;
    // Med slidser bliver mærket i den frie halvdel. Ellers må hele delen bruges.
    const omraader = d.slidser.length ? [[friV0, friV1]] : [[friV0, friV1], [Math.max(0, va), Math.min(d.h, vb)]];
    for (let oi = 0; oi < omraader.length; oi++) {
      const [lo, hi] = omraader[oi];
      if (hi - lo < h + 4) continue;
      const uStart = Math.max(a, 0), uSlut = Math.min(b, d.len);
      if (uSlut - uStart < w + 4) continue;
      const cu = (uStart + uSlut) / 2, cv = (lo + hi) / 2;
      let bedst = null;
      for (let u = uStart + 2; u + w <= uSlut - 2 + 1e-9; u += 2) {
        for (let v = lo + 2; v + h <= hi - 2 + 1e-9; v += 1) {
          const r = { u0: u, u1: u + w, v0: v, v1: v + h };
          const afstand = Math.hypot((u + w / 2 - cu) / Math.max(1, uSlut - uStart), (v + h / 2 - cv) / Math.max(1, hi - lo));
          if (bedst && afstand >= bedst.afstand) continue;
          if (!passer(r)) continue;
          bedst = { r, afstand };
        }
      }
      if (bedst) return bedst.r;
    }
    return null;
  }

  const fuld = maerkeLinjer(ctx, d, ark, k, true);
  const kunNr = maerkeLinjer(ctx, d, ark, k, false);
  const fb = tekstBlok(ctx, fuld);
  const nb = tekstBlok(ctx, kunNr);
  const gap = 3;
  const forsoeg = [];
  if (harQr) {
    for (const q of [QR_MAAL, QR_MIN]) {
      forsoeg.push({ linjer: fuld, qr: q, layout: "ved", w: q + gap + fb.w, h: Math.max(q, fb.h) });
      forsoeg.push({ linjer: fuld, qr: q, layout: "over", w: Math.max(q, fb.w), h: q + gap + fb.h });
    }
    for (const q of [QR_MAAL, QR_MIN]) {
      forsoeg.push({ linjer: kunNr, qr: q, layout: "ved", w: q + gap + nb.w, h: Math.max(q, nb.h) });
      forsoeg.push({ linjer: kunNr, qr: q, layout: "over", w: Math.max(q, nb.w), h: q + gap + nb.h });
    }
  } else {
    forsoeg.push({ linjer: fuld, qr: 0, layout: "tekst", w: fb.w, h: fb.h });
  }
  forsoeg.push({ linjer: kunNr, qr: 0, layout: "tekst", w: nb.w, h: nb.h });
  // Mindste nummer, hvis delen er meget lille.
  forsoeg.push({ linjer: [{ t: String(d.nr), size: 8, fed: true }], qr: 0, layout: "tekst", w: tekstBlok(ctx, [{ t: String(d.nr), size: 8, fed: true }]).w, h: tekstBlok(ctx, [{ t: String(d.nr), size: 8, fed: true }]).h });

  for (const f of forsoeg) {
    const r = find(f.w, f.h);
    if (!r) continue;
    tegnMaerkeIndhold(page, ctx, ark, T, f, r);
    ark.maerke = { qr: f.qr, layout: f.layout, w: f.w, h: f.h, linjer: f.linjer.map((l) => l.t), r, rot: ark.rot, hind };
    return;
  }
}

function tegnMaerkeIndhold(page, ctx, ark, T, f, r) {
  const farve = MAERKE_GRAA();
  const blok = tekstBlok(ctx, f.linjer);
  let qrR = null, tekstU, tekstVTop;
  if (f.layout === "ved") {
    qrR = { u0: r.u0, v0: (r.v0 + r.v1) / 2 - f.qr / 2 };
    tekstU = r.u0 + f.qr + 3;
    tekstVTop = (r.v0 + r.v1) / 2 + blok.h / 2;
  } else if (f.layout === "over") {
    qrR = { u0: (r.u0 + r.u1) / 2 - f.qr / 2, v0: r.v1 - f.qr };
    tekstU = (r.u0 + r.u1) / 2 - blok.w / 2;
    tekstVTop = r.v1 - f.qr - 3;
  } else {
    tekstU = (r.u0 + r.u1) / 2 - blok.w / 2;
    tekstVTop = (r.v0 + r.v1) / 2 + blok.h / 2;
  }
  if (qrR) {
    const hjoerner = [T(qrR.u0, qrR.v0), T(qrR.u0 + f.qr, qrR.v0), T(qrR.u0, qrR.v0 + f.qr), T(qrR.u0 + f.qr, qrR.v0 + f.qr)];
    tegnQR(page, ctx, Math.min(...hjoerner.map((p) => p[0])), Math.min(...hjoerner.map((p) => p[1])), f.qr);
  }
  let vTop = tekstVTop;
  for (const l of f.linjer) {
    const lh = linjeHoejde(l);
    const w = bredde(ctx, l.t, l.size, l.fed);
    const u = f.layout === "over" || f.layout === "tekst" ? tekstU + (blok.w - w) / 2 : tekstU;
    const ned = l.size * 0.3528 * 0.8; // fra linjens top til grundlinjen
    const [x, y] = T(u, vTop - ned + (ark.rot ? 0 : 0));
    if (!ark.rot) tekst(page, ctx, l.t, x, y, l.size, { fed: l.fed, farve });
    else tekst(page, ctx, l.t, x, y, l.size, { fed: l.fed, farve, rot: 90 });
    vTop -= lh;
  }
}

// Tegn linjestykke p->q, klippet til a <= u <= b
function tegnKlippet(page, T, p, q, a, b, va, vb, stil) {
  let t0 = 0, t1 = 1;
  const du = q[0] - p[0];
  const dv = q[1] - p[1];
  function skaer(p0, delta, lo, hi) {
    if (Math.abs(delta) < 1e-9) return p0 >= lo - 1e-6 && p0 <= hi + 1e-6;
    let ta = (lo - p0) / delta, tb = (hi - p0) / delta;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    return t0 < t1 - 1e-9;
  }
  if (!skaer(p[0], du, a, b)) return;
  if (!skaer(p[1], dv, va, vb)) return;
  const P = [p[0] + du * t0, p[1] + (q[1] - p[1]) * t0];
  const Q = [p[0] + du * t1, p[1] + (q[1] - p[1]) * t1];
  const A = T(P[0], P[1]), B = T(Q[0], Q[1]);
  // stiplet streg skal fortsætte mønsteret: dashPhase ud fra afstand fra linjens start
  let s = stil;
  if (stil.dashArray) {
    const afstand = Math.hypot(P[0] - p[0], P[1] - p[1]) * MM;
    s = { ...stil, dashPhase: afstand };
  }
  linje(page, A[0], A[1], B[0], B[1], s);
}

function pil(page, x, y, dx, dy) {
  // lille fyldt pil med spids i (x,y), retning (dx,dy)
  const l = 2.2, w = 0.7;
  const bx = x - dx * l, by = y - dy * l;
  const pth = "M " + x * MM + " " + (-y * MM) + " L " + (bx - dy * w) * MM + " " + (-(by + dx * w) * MM) + " L " + (bx + dy * w) * MM + " " + (-(by - dx * w) * MM) + " Z";
  page.drawSvgPath(pth, { color: BLAA });
}

function maalDel(page, ctx, ark, T) {
  const d = ark.del;
  const maalStil = { thickness: 0.2 * MM, color: BLAA };
  const hjaelp = { thickness: 0.15 * MM, color: BLAA };
  // Mållinje for hele længden: kun hvis hele delen er på arket; ellers delmål fra segmentstart.
  const helDel = ark.antal === 1;
  const off = 8; // afstand fra delens kant
  // Længdemål under delen (v = -off). Retning afhænger af rotation.
  const u0 = helDel ? 0 : ark.a, u1 = helDel ? d.len : ark.b;
  const vBund = ark.toDimensioner ? ark.va : 0;
  {
    const A = T(u0, vBund - off), B = T(u1, vBund - off);
    linje(page, A[0], A[1], B[0], B[1], maalStil);
    for (const u of [u0, u1]) {
      const p = T(u, vBund - 1.5), q = T(u, vBund - off - 2);
      linje(page, p[0], p[1], q[0], q[1], hjaelp);
    }
    const dirx = Math.sign(B[0] - A[0]), diry = Math.sign(B[1] - A[1]);
    pil(page, A[0], A[1], -dirx, -diry);
    pil(page, B[0], B[1], dirx, diry);
    const vaerdi = fmt(u1 - u0) + " mm";
    const lab = helDel ? d.lenNavn + " " + vaerdi : "Delmål på dette ark: " + vaerdi;
    const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
    if (!ark.rot) tekst(page, ctx, lab, mx - bredde(ctx, lab, 8) / 2, my - 4, 8, { farve: BLAA });
    else tekst(page, ctx, lab, mx - 1.5, my - bredde(ctx, lab, 8) / 2, 8, { farve: BLAA, rot: 90 });
  }
  // Tværmål (højde/bredde) til venstre for delens start – kun på første ark, ved delens venstre kant
  if (ark.toDimensioner ? ark.kol === 0 : ark.idx === 0) {
    const o2 = 8;
    const vA = ark.toDimensioner ? ark.va : 0;
    const vB = ark.toDimensioner ? ark.vb : d.h;
    const A = T(-o2, vA), B = T(-o2, vB);
    linje(page, A[0], A[1], B[0], B[1], maalStil);
    for (const v of [vA, vB]) {
      const p = T(-1.5, v), q = T(-o2 - 2, v);
      linje(page, p[0], p[1], q[0], q[1], hjaelp);
    }
    const dirx = Math.sign(B[0] - A[0]), diry = Math.sign(B[1] - A[1]);
    pil(page, A[0], A[1], -dirx, -diry);
    pil(page, B[0], B[1], dirx, diry);
    const lab = ark.toDimensioner ? "Delmål på dette ark: " + fmt(ark.vb - ark.va) + " mm" : d.hNavn + " " + fmt(d.h) + " mm";
    const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
    if (!ark.rot) tekst(page, ctx, lab, mx - 1.5, my - bredde(ctx, lab, 8) / 2, 8, { farve: BLAA, rot: 90 });
    else tekst(page, ctx, lab, mx - bredde(ctx, lab, 8) / 2, my + 1.5, 8, { farve: BLAA });
  }
  // Slidsmål: markér slidsbredde og position ved slidser, der er på dette ark
  for (const s of d.slidser) {
    if (s.c < ark.a - 1e-6 || s.c > ark.b + 1e-6) continue;
    const fra = s.fra;
    const vTekst = fra === "top" ? d.h + 3 : -3;
    const [x, y] = T(s.c, vTekst);
    const lab = "Slids " + fmt(s.b) + " mm, dybde " + fmt(s.dybde) + " mm";
    if (!ark.rot) {
      if (fra === "top") tekst(page, ctx, lab, x - bredde(ctx, lab, 7) / 2, y + 0.5, 7, { farve: BLAA });
      else tekst(page, ctx, lab, x - bredde(ctx, lab, 7) / 2, y - 3, 7, { farve: BLAA });
    } else {
      // roteret: v = 0 (bunden) ligger til højre, v = h til venstre
      const w = bredde(ctx, lab, 7);
      if (fra === "bund") {
        // inde i delen, tæt på kanten over for slidserne, så midten af den frie halvdel er fri til mærket
        const [ix, iy] = T(s.c - s.b / 2 - 2.5, d.h - 3.2);
        tekst(page, ctx, lab, ix, iy - w / 2, 7, { farve: BLAA, rot: 90 });
      }
      else tekst(page, ctx, lab, x - 1.5, y + w / 2, 7, { farve: BLAA, rot: 270 });
    }
  }
  // Noter om delen uden for omridset, så de ikke tegnes af på pappet.
  const noter = [...d.noter];
  if (ark.antal > 1) {
    noter.push("Grå zone = overlap " + OVERLAP + " mm: læg zonerne oven på hinanden, så samlemærkerne dækker hinanden, og tape.");
    noter.push("Grå stiplet linje = arkets kant i overlappet (klippes ikke af delen).");
  }
  const ua = ark.a, ub = ark.b;
  const vlav = ark.va == null ? 0 : ark.va;
  const vhoj = ark.vb == null ? d.h : ark.vb;
  const hjoerner = [T(ua, vlav), T(ub, vlav), T(ub, vhoj), T(ua, vhoj)];
  const minX = Math.min(...hjoerner.map((q) => q[0]));
  const maxX = Math.max(...hjoerner.map((q) => q[0]));
  const minY = Math.min(...hjoerner.map((q) => q[1]));
  const maxY = Math.max(...hjoerner.map((q) => q[1]));
  const titel = "Om delen " + d.nr;
  function linjerMedBredde(maxB) {
    const ud = [{ t: titel, fed: true, size: 9 }];
    for (const n of noter) {
      for (const lin of ombryd(ctx, n, 8, Math.max(20, maxB))) ud.push({ t: lin, fed: false, size: 8 });
    }
    return ud;
  }
  function skrivVandret(linjer, x, yTop) {
    let yy = yTop;
    for (const lin of linjer) {
      tekst(page, ctx, lin.t, x, yy, lin.size, { fed: lin.fed });
      yy -= lin.fed ? 5 : 4.2;
    }
  }
  const vandret = linjerMedBredde(Math.min(180, Math.max(40, maxX - minX)));
  const blokH = 5 + vandret.length * 4.2;
  const under = minY - 18;
  const over = maxY + 8;
  if (under - blokH >= 34) {
    skrivVandret(vandret, 14, under);
  } else if (over + 4 <= 248 && over + blokH <= 250) {
    skrivVandret(vandret, 14, Math.min(246, over + blokH - 4));
  } else if (minX - 10 >= 32) {
    const linjer = linjerMedBredde(Math.max(30, maxY - minY - 8));
    let x = minX - 14;
    for (const lin of linjer) {
      tekst(page, ctx, lin.t, x, minY + 4, lin.size, { fed: lin.fed, rot: 90 });
      x -= lin.fed ? 4.6 : 3.8;
    }
  } else if (202 - maxX >= 12) {
    const plads = 202 - (maxX + 3);
    const linjer = linjerMedBredde(Math.max(30, maxY - minY - 8));
    let x = maxX + 4;
    for (const lin of linjer) {
      if (x > 203) break;
      tekst(page, ctx, lin.t, x, minY + 4, lin.size, { fed: lin.fed, rot: 90 });
      x += lin.fed ? 4.6 : 3.8;
    }
  } else if (minX - 8 >= 16) {
    const linjer = linjerMedBredde(Math.max(30, maxY - minY - 8));
    let x = minX - 4;
    for (const lin of linjer) {
      tekst(page, ctx, lin.t, x, maxY - 4, lin.size, { fed: lin.fed, rot: 270 });
      x -= lin.fed ? 4.6 : 3.8;
    }
  } else {
    skrivVandret(vandret, 12, 246);
  }
}

function ombryd(ctx, s, size, maxB) {
  const ord = s.split(" ");
  const ud = [];
  let cur = "";
  for (const o of ord) {
    const f = cur ? cur + " " + o : o;
    if (bredde(ctx, f, size) <= maxB || !cur) cur = f;
    else { ud.push(cur); cur = o; }
  }
  if (cur) ud.push(cur);
  if (ud.length) ud[0] = "• " + ud[0];
  for (let i = 1; i < ud.length; i++) ud[i] = "  " + ud[i];
  return ud;
}

function tegnForside(ctx, alleArk) {
  const page = ctx.pdf.addPage([A4W * MM, A4H * MM]);
  sideRamme(page);
  eksempelMaerke(page, ctx);
  tekst(page, ctx, "Papindsatser – printbare skabeloner", 12, 270, 17, { fed: true });
  tekst(page, ctx, "Målestok 1:1 · A4 · alle mål i mm", 12, 263, 10);

  const qs = 32;
  tegnQR(page, ctx, 164, 240, qs);
  tekst(page, ctx, "Scan for alle skabeloner", 164 + qs / 2 - bredde(ctx, "Scan for alle skabeloner", 6.5) / 2, 236.5, 6.5);
  tekst(page, ctx, "og kassens visualisering", 164 + qs / 2 - bredde(ctx, "og kassens visualisering", 6.5) / 2, 233.5, 6.5);

  let y = 255;
  const lin = (s, o = {}) => { tekst(page, ctx, s, o.x || 12, y, o.size || 9.5, o); y -= o.dy || 5; };
  const model = ctx.model;
  const k = model.kasse;
  lin("Kasse og dele", { fed: true, size: 12, dy: 6.5 });
  lin("Kasse øverst (indvendig): " + fmt(k.laengde) + " × " + fmt(k.bredde) + " × " + fmt(k.hoejde) + " mm (L × B × H)");
  if (k.laengdeBund != null && k.breddeBund != null) {
    lin("Bund (indvendig): " + fmt(k.laengdeBund) + " × " + fmt(k.breddeBund) + " mm");
  }
  if (k.pladerVarierer) {
    lin("Paptykkelse, skillevægge: " + fmt(k.papTykkelse) + " mm");
    lin("Tykkelse, niveaudelere: se listen nedenfor");
  } else if (pladeAfviger(k)) {
    lin("Paptykkelse, rumdelere: " + fmt(k.papTykkelse) + " mm");
    lin("Tykkelse, skilleplader: " + fmt(k.pladeTykkelse) + " mm");
  } else lin("Paptykkelse: " + fmt(k.papTykkelse) + " mm");
  if (k.niveauer != null) {
    const plader = Math.max(0, k.niveauer - 1);
    lin("Niveauer: " + k.niveauer + ", adskilt af " + plader + (plader === 1 ? " skilleplade" : " skilleplader"));
  }
  for (const ekstra of (k.linjer || [])) lin(ekstra);
  lin("Målestok: 1:1", { dy: 8 });

  lin("Deleliste", { fed: true, size: 12, dy: 6.5 });
  const kol = [12, 26, 92, 122, 146];
  const rk = (v, o = {}) => { v.forEach((t, i) => tekst(page, ctx, t, kol[i], y, 9, o)); y -= 5; };
  rk(["Nr.", "Type", "Mål (mm)", "Antal", "Ark"], { fed: true });
  linje(page, 12, y + 3.6, 160, y + 3.6, { thickness: 0.2 * MM, color: GRAA });
  for (const d of model.dele) {
    const n = alleArk.filter((a) => a.del === d).length;
    rk([d.nr, d.type, fmt(d.len) + " × " + fmt(d.h), String(d.antal), String(n)]);
  }
  y -= 3;
  if (model.noter.length) {
    lin("Beregning og antagelser", { fed: true, size: 12, dy: 6.5 });
    for (const note of model.noter) {
      for (const stykke of ombryd(ctx, note, 8.5, 180)) lin(stykke, { size: 8.5, dy: 4.4 });
    }
  }
  y -= 3;
  lin("Sådan bruges skabelonerne", { fed: true, size: 12, dy: 6.5 });
  const brug = [
    "1. Print i 100 % (faktisk størrelse). Vælg ikke \"tilpas til side\".",
    "2. Mål kontrolmålet på hvert ark. Det skal være præcis 100 mm.",
    "3. Klip langs klippelinjerne (fuldt optrukket) og slidserne (stiplet).",
    "4. Lange dele er delt over flere ark. Læg overlap-zonerne (" + OVERLAP + " mm) oven på",
    "    hinanden, så samlemærkerne dækker hinanden, og tape arkene sammen.",
    "5. Læg skabelonen på pappet, tegn af, og skær ud.",
  ];
  for (const s of brug) lin(s, { size: 8.5, dy: 4.4 });
  y -= 3;
  if (model.qrUrl) {
    const qrTekst = "QR-koden åbner: " + model.qrUrl;
    let rest = qrTekst;
    while (rest) {
      let n = rest.length;
      while (n > 1 && bredde(ctx, rest.slice(0, n), 8) > 186) n--;
      lin(rest.slice(0, n), { size: 8, farve: GRAA, dy: 4 });
      rest = rest.slice(n);
    }
  }

  // sidefod på forsiden
  linje(page, 10, 32, 200, 32, { thickness: 0.2 * MM, color: GRAA });
  signatur(page, ctx, 12, 28);
  kontrolmaal(page, ctx, 92, 18);
  tekst(page, ctx, "Side 1 af " + (alleArk.length + 1), 180, 8, 7, { farve: GRAA });
  tekst(page, ctx, "Print i 100 % (faktisk størrelse)", 12, 8, 7, { farve: GRAA });
}

return { lavSkabelonerPdf };
});

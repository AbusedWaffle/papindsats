// Three.js-visning: gennemsigtig kasse med indsatsen indeni.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';

const PAP = 0xc9a36a;
const PAP_KANT = 0x7a5a32;
const PLADE = 0xd8b684;

export class Visning {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe9e4dc);
    this.scene.fog = new THREE.Fog(0xe9e4dc, 2500, 6000);

    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 20000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 50;
    this.controls.maxDistance = 8000;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a890, 1.1));
    const sol = new THREE.DirectionalLight(0xfff6ea, 2.2);
    sol.position.set(400, 900, 500);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0004;
    this.sol = sol;
    this.scene.add(sol);
    const fyld = new THREE.DirectionalLight(0xdfe8ff, 0.5);
    fyld.position.set(-600, 300, -400);
    this.scene.add(fyld);

    this.gulv = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), new THREE.ShadowMaterial({ opacity: 0.18 }));
    this.gulv.rotation.x = -Math.PI / 2;
    this.gulv.position.y = -0.5;
    this.gulv.receiveShadow = true;
    this.scene.add(this.gulv);

    this.model = new THREE.Group();
    this.scene.add(this.model);
    this.dele = [];
    this.eksploderet = 0;
    this.visKasse = true;
    this.foerste = true;
    this.mulige = [];
    this.visMulige = false;
    this.skjulte = 0;
    this.antalNiveauer = 1;
    this.muligMat = new THREE.MeshStandardMaterial({ color: 0x3d7ea6, transparent: true, opacity: 0.22, roughness: 0.8, depthWrite: false, side: THREE.DoubleSide });
    this.tomMat = new THREE.MeshStandardMaterial({ color: 0x3d7ea6, transparent: true, opacity: 0.08, roughness: 0.8, depthWrite: false, side: THREE.DoubleSide });

    this.papMat = new THREE.MeshStandardMaterial({ color: PAP, roughness: 0.92, metalness: 0 });
    this.pladeMat = new THREE.MeshStandardMaterial({ color: PLADE, roughness: 0.9, metalness: 0 });

    const loop = () => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    loop();
    new ResizeObserver(() => this.tilpas()).observe(canvas.parentElement);
    this.tilpas();
  }

  tilpas() {
    const el = this.canvas.parentElement;
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  ryd() {
    for (const c of [...this.model.children]) {
      this.model.remove(c);
      c.traverse((n) => { if (n.geometry) n.geometry.dispose(); });
    }
    this.dele = [];
    this.mulige = [];
  }

  byg(o, resultat) {
    this.ryd();
    const k = resultat.kasse;
    this.bygKasse(k, o.t);

    for (const d of resultat.dele) {
      let mesh;
      if (d.type === 'plade') {
        const g = new THREE.BoxGeometry(d.laengde, d.tykkelse, d.bredde);
        mesh = new THREE.Mesh(g, this.pladeMat);
        mesh.position.set(d.pos.x, d.pos.y + d.tykkelse / 2, d.pos.z);
      } else {
        const shape = new THREE.Shape(d.omrids.map(([u, v]) => new THREE.Vector2(u - d.laengde / 2, v)));
        const g = new THREE.ExtrudeGeometry(shape, { depth: d.tykkelse, bevelEnabled: false });
        g.translate(0, 0, -d.tykkelse / 2);
        mesh = new THREE.Mesh(g, this.papMat);
        if (d.retning === 'tvaers') mesh.rotation.y = Math.PI / 2;
        mesh.position.set(d.pos.x, d.pos.y, d.pos.z);
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const kanter = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), new THREE.LineBasicMaterial({ color: PAP_KANT, transparent: true, opacity: 0.55 }));
      mesh.add(kanter);
      mesh.userData = { del: d, basis: mesh.position.clone() };
      this.model.add(mesh);
      this.dele.push(mesh);
    }
    this.antalNiveauer = resultat.niveauer.length;
    this.bygMulige(resultat);
    this.saetEksploderet(this.eksploderet);
    this.opdaterSynlighed();

    if (this.foerste) { this.nulstilKamera(o); this.foerste = false; }
    this.tilpasSkygge(k);
  }

  // Gennemsigtige flader på alle mulige strimmelpositioner, også dem uden strimmel.
  bygMulige(resultat) {
    this.mulige = [];
    const t = resultat.kasse.t;
    for (const niv of resultat.niveauer) {
      if (!niv.positioner) continue;
      for (const retning of ['langs', 'tvaers']) {
        for (const p of niv.positioner[retning]) {
          const bund = retning === 'langs' ? niv.l : niv.b;
          const top = retning === 'langs' ? niv.lTop : niv.bTop;
          const L = Math.max(bund, top);
          const b0 = (L - bund) / 2, t0 = (L - top) / 2;
          const shape = new THREE.Shape([
            new THREE.Vector2(b0 - L / 2, 0), new THREE.Vector2(b0 + bund - L / 2, 0),
            new THREE.Vector2(t0 + top - L / 2, niv.h), new THREE.Vector2(t0 - L / 2, niv.h),
          ]);
          const dybde = (niv.t ?? t) + 1.2;
          const g = new THREE.ExtrudeGeometry(shape, { depth: dybde, bevelEnabled: false });
          g.translate(0, 0, -dybde / 2);
          const mesh = new THREE.Mesh(g, p.valgt ? this.muligMat : this.tomMat);
          if (retning === 'tvaers') mesh.rotation.y = Math.PI / 2;
          const pos = retning === 'langs' ? { x: 0, y: niv.y, z: p.z } : { x: p.x, y: niv.y, z: 0 };
          mesh.position.set(pos.x, pos.y, pos.z);
          mesh.renderOrder = 1;
          mesh.userData = { del: { type: 'strimmel', niveau: niv.nr, retning }, basis: mesh.position.clone(), position: { niveau: niv.nr, retning, indeks: p.indeks, valgt: p.valgt } };
          const kanter = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: 0x2b5f80, transparent: true, opacity: p.valgt ? 0.7 : 0.35 }));
          mesh.add(kanter);
          mesh.visible = this.visMulige;
          this.model.add(mesh);
          this.mulige.push(mesh);
        }
      }
    }
  }

  saetMulige(vis) {
    this.visMulige = vis;
    this.opdaterSynlighed();
  }

  // Skjuler de øverste niveauer, så man kan se ned i dem nedenunder.
  saetSkjulte(antal) {
    this.skjulte = Math.max(0, antal | 0);
    this.opdaterSynlighed();
  }

  opdaterSynlighed() {
    const hoejeste = this.antalNiveauer - this.skjulte;
    for (const m of this.dele) {
      const d = m.userData.del;
      m.visible = d.type === 'plade' ? d.niveau < hoejeste : d.niveau <= hoejeste;
    }
    for (const m of this.mulige) m.visible = this.visMulige && m.userData.del.niveau <= hoejeste;
  }

  // Finder positionen under et klik. Returnerer { niveau, retning, indeks, valgt } eller null.
  findPosition(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(p, this.camera);
    const maal = [];
    if (this.visMulige) maal.push(...this.mulige.filter((m) => m.visible));
    maal.push(...this.dele.filter((m) => m.visible && m.userData.del.type === 'strimmel'));
    const hit = ray.intersectObjects(maal, false)[0];
    if (!hit) return null;
    const u = hit.object.userData;
    if (u.position) return { ...u.position };
    const d = u.del;
    return { niveau: d.niveau, retning: d.retning, indeks: d.positionIndeks, valgt: true };
  }

  bygKasse(k, t) {
    // Ydre kasse: indvendige mål + papykkelse, så væggene har tykkelse.
    const gruppe = new THREE.Group();
    const bund = { l: k.bl + 2 * t, b: k.bb + 2 * t };
    const top = { l: k.l + 2 * t, b: k.b + 2 * t };
    const H = k.h + t;
    const hjoerner = (m, y) => [
      [-m.l / 2, y, -m.b / 2], [m.l / 2, y, -m.b / 2], [m.l / 2, y, m.b / 2], [-m.l / 2, y, m.b / 2],
    ];
    const B = hjoerner(bund, -t), T = hjoerner(top, k.h);
    const flader = [
      [B[0], B[3], B[2], B[1]], // bund
      [B[0], B[1], T[1], T[0]],
      [B[1], B[2], T[2], T[1]],
      [B[2], B[3], T[3], T[2]],
      [B[3], B[0], T[0], T[3]],
    ];
    const pos = [];
    for (const f of flader) {
      for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...f[i]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xb58a55, transparent: true, opacity: 0.16, roughness: 0.6, metalness: 0,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const skal = new THREE.Mesh(g, mat);
    skal.renderOrder = 2;
    gruppe.add(skal);

    const linjer = [];
    for (let i = 0; i < 4; i++) {
      linjer.push(...B[i], ...B[(i + 1) % 4]);
      linjer.push(...T[i], ...T[(i + 1) % 4]);
      linjer.push(...B[i], ...T[i]);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(linjer, 3));
    const kant = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x6b4a28, transparent: true, opacity: 0.7 }));
    kant.renderOrder = 3;
    gruppe.add(kant);
    this.kasseGruppe = gruppe;
    gruppe.visible = this.visKasse;
    this.model.add(gruppe);
  }

  tilpasSkygge(k) {
    const r = Math.max(k.l, k.b, k.h) * 1.5;
    const c = this.sol.shadow.camera;
    c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 5000;
    c.updateProjectionMatrix();
  }

  saetEksploderet(v) {
    this.eksploderet = v;
    // Lodret: hvert niveau løftes, og skillepladen lægger sig midt mellem niveauerne.
    const loft = 110;
    for (const m of this.dele) {
      const d = m.userData.del;
      const b = m.userData.basis;
      let dy, dx = 0, dz = 0;
      if (d.type === 'plade') {
        dy = (d.niveau - 0.5) * loft * v;
      } else {
        dy = (d.niveau - 1) * loft * v;
        // Vandret: strimlerne i et niveau glider ud langs deres egen tværretning.
        const ud = 0.45 * v;
        if (d.retning === 'langs') dz = b.z * ud + Math.sign(b.z) * 25 * v;
        else dx = b.x * ud + Math.sign(b.x) * 25 * v;
        if (d.type === 'laas') dz = -45 * v;
        if (d.type === 'vaeg') dx = 45 * v;
      }
      m.position.set(b.x + dx, b.y + dy, b.z + dz);
    }
    for (const m of this.mulige) {
      const d = m.userData.del;
      const b = m.userData.basis;
      const dy = (d.niveau - 1) * loft * v;
      const ud = 0.45 * v;
      let dx = 0, dz = 0;
      if (d.retning === 'langs') dz = b.z * ud + Math.sign(b.z) * 25 * v;
      else dx = b.x * ud + Math.sign(b.x) * 25 * v;
      m.position.set(b.x + dx, b.y + dy, b.z + dz);
    }
  }

  saetKasse(vis) {
    this.visKasse = vis;
    if (this.kasseGruppe) this.kasseGruppe.visible = vis;
  }

  nulstilKamera(o) {
    const stoerrelse = Math.max(o.l, o.b, o.h * 1.2);
    const afstand = stoerrelse * (this.camera.aspect < 1 ? 2.6 : 2.0);
    const maal = new THREE.Vector3(0, o.h * 0.4, 0);
    this.controls.target.copy(maal);
    this.camera.position.set(afstand * 0.75, maal.y + afstand * 0.62, afstand * 0.85);
    this.controls.update();
  }
}

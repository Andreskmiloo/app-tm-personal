// Ambientes: decoración, aire (partículas), color y obstáculos. Con cámara solo se dibujan encima de tu lugar.
import * as T from "./tres.js";
import { azar } from "./reglas.js";
import { dibujado, fundir, tinta, tono, vaciar } from "./dron.js";

export const PISO = -1.35;
const uno = (l, r) => l[Math.floor(r() * l.length)];
const juntar = (...piezas) => { const g = new T.Group(); for (const [m, x = 0, y = 0, z = 0] of piezas) { m.position.set(x, y, z); g.add(m); } return g; };
const bola = (r, c, a = 16) => dibujado(new T.SphereGeometry(r, a, Math.ceil(a * 0.7)), c);
const palo = (r1, r2, h, c, lados = 12) => dibujado(new T.CylinderGeometry(r1, r2, h, lados), c);
const punta = (r, h, c, lados = 12) => dibujado(new T.ConeGeometry(r, h, lados), c);

// Cada adorno nace apoyado en y = 0 y mide entre 1 y 4 metros
const JUGUETES = ["#f0381e", "#2fa8f0", "#ffffff", "#ffcb1f", "#2fcf9f"];
const ADORNOS = [
  [ // Juguetes
    (r) => { const a = 0.9 + r() * 0.8; return juntar([dibujado(new T.BoxGeometry(a, a, a), uno(JUGUETES, r)), 0, a / 2], [dibujado(new T.BoxGeometry(a * 0.8, a * 0.8, a * 0.8), uno(JUGUETES, r)), 0, a * 1.4], [punta(a * 0.55, a, uno(JUGUETES, r), 4), 0, a * 2.3]); },
    (r) => { const g = new T.Group(); for (let i = 0; i < 5; i++) { const t = new T.TorusGeometry(0.75 - i * 0.12, 0.17, 10, 26); t.rotateX(Math.PI / 2); const m = dibujado(t, JUGUETES[i]); m.position.y = 0.17 + i * 0.32; g.add(m); } g.add(juntar([bola(0.22, "#f0381e"), 0, 1.9])); return g; },
    (r) => { const h = 1.8 + r() * 1.6, c = uno(JUGUETES, r); return juntar([palo(0.42, 0.42, h, c, 6), 0, h / 2], [punta(0.42, 0.7, "#ffe2b0", 6), 0, h + 0.35], [punta(0.14, 0.24, c, 6), 0, h + 0.61]); },
  ],
  [ // Selva
    (r) => { const h = 1.6 + r() * 1.4; return juntar([palo(0.16, 0.26, h, "#8a5a33"), 0, h / 2], [bola(0.85, "#3f9d3a"), 0, h + 0.3], [bola(0.6, "#58b947"), 0.6, h], [bola(0.55, "#2f8a3c"), -0.55, h + 0.1, 0.2]); },
    (r) => { const h = 0.9 + r() * 0.9, s = new T.SphereGeometry(0.75, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); const g = juntar([palo(0.17, 0.24, h, "#fff3dc"), 0, h / 2], [dibujado(s, uno(["#f0381e", "#ff8a1f", "#7a35d6"], r)), 0, h - 0.05]);
      for (let i = 0; i < 6; i++) { const a = i * 1.05, p = new T.Mesh(new T.SphereGeometry(0.1, 8, 6), new T.MeshBasicMaterial({ color: "#ffffff" })); p.position.set(Math.sin(a) * 0.52, h + 0.47, Math.cos(a) * 0.52); g.add(p); } return g; },
    (r) => { const h = 1.1 + r(), c = uno(["#ff5fa8", "#ffd21f", "#ffffff"], r), g = juntar([palo(0.05, 0.07, h, "#3f9d3a"), 0, h / 2], [bola(0.2, "#ff8a1f"), 0, h + 0.1]); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, p = bola(0.2, c, 10); p.scale.z = 0.5; p.position.set(Math.cos(a) * 0.33, h + 0.1 + Math.sin(a) * 0.33, 0); g.add(p); } return g; },
  ],
  [ // Espacio
    (r) => { const h = 1.7 + r() * 0.8, g = juntar([palo(0.36, 0.45, h, "#ffffff", 18), 0, h / 2 + 0.35], [punta(0.37, 0.8, "#f0381e", 18), 0, h + 0.75], [bola(0.17, "#2fa8f0"), 0, h * 0.7 + 0.35, 0.33]); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, f = dibujado(new T.BoxGeometry(0.07, 0.75, 0.45), "#f0381e"); f.position.set(Math.sin(a) * 0.55, 0.38, Math.cos(a) * 0.55); f.rotation.y = a; g.add(f); } return g; },
    (r) => { const g = new T.Group(), c = uno(["#2fcf9f", "#ff5fa8", "#7ad7ff"], r); for (let i = 0; i < 4; i++) { const h = 0.8 + r() * 1.6, m = dibujado(new T.ConeGeometry(0.24, h, 5), c); m.position.set((r() - 0.5) * 0.9, h / 2 - 0.05, (r() - 0.5) * 0.7); m.rotation.z = (r() - 0.5) * 0.6; g.add(m); } return g; },
    (r) => { const c = uno(["#ff8a1f", "#7a35d6", "#2fa8f0"], r), t = new T.TorusGeometry(1.05, 0.09, 8, 40); t.rotateX(1.25); const y = 2.6 + r() * 1.2; return juntar([bola(0.65, c, 24), 0, y], [dibujado(t, "#ffe2b0"), 0, y]); },
  ],
  [ // Océano
    (r) => { const g = new T.Group(), c = uno(["#ff5fa8", "#ff8a1f", "#f0381e"], r); for (let i = 0; i < 6; i++) { const h = 0.8 + r() * 1.5, a = i * 1.05, m = juntar([palo(0.1, 0.16, h, c, 8), 0, h / 2], [bola(0.17, c, 10), 0, h]); m.position.set(Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28); m.rotation.set(Math.cos(a) * 0.32, 0, -Math.sin(a) * 0.32); g.add(m); } return g; },
    (r) => { const g = new T.Group(), n = 5 + Math.floor(r() * 4); for (let i = 0; i < n; i++) { const m = bola(0.24, i % 2 ? "#3f9d3a" : "#8fd422", 10); m.scale.set(0.8, 1.4, 0.4); m.position.set(Math.sin(i * 0.9) * 0.2, 0.3 + i * 0.44, 0); g.add(m); } return g; },
    (r) => { const c = uno(["#ffd21f", "#ff8a1f", "#7a35d6"], r), g = new T.Group(); for (let i = 0; i < 3; i++) { const p = juntar([bola(0.3, c, 14)], [(() => { const q = new T.ConeGeometry(0.24, 0.36, 4); q.rotateZ(-Math.PI / 2); return dibujado(q, c); })(), -0.42], [new T.Mesh(new T.SphereGeometry(0.06, 8, 6), new T.MeshBasicMaterial({ color: "#17130d" })), 0.17, 0.07, 0.22]); p.children[0].scale.set(1.25, 0.85, 0.55); p.position.set(i * 0.8 - 0.8, 1.7 + r() * 1.3, r() * 0.6); g.add(p); } return g; },
  ],
  [ // Estadio
    (r) => { const h = 5 + r(), g = juntar([palo(0.1, 0.16, h, "#e9ecf2"), 0, h / 2], [dibujado(new T.BoxGeometry(1.7, 1, 0.22), "#3a4150"), 0, h + 0.4]); for (let i = 0; i < 6; i++) { const l = new T.Mesh(new T.SphereGeometry(0.19, 10, 8), new T.MeshBasicMaterial({ color: "#fff6c9" })); l.position.set((i % 3 - 1) * 0.52, h + 0.4 + (i > 2 ? 0.24 : -0.24), 0.14); g.add(l); } return g; },
    (r) => { const g = new T.Group(), c = uno(["#f0381e", "#2747e0", "#ffcb1f"], r); for (let i = 0; i < 3; i++) { const b = dibujado(new T.BoxGeometry(0.75, 1.5, 0.03), i % 2 ? "#ffffff" : c); b.position.set(i * 1.05 - 0.65, 2.1, 0); const p = palo(0.03, 0.03, 2.9, "#e9ecf2", 6); p.position.set(i * 1.05 - 1.05, 1.45, 0); g.add(b, p); } return g; },
    (r) => { const g = new T.Group(), c = uno(["#f0381e", "#2747e0"], r); for (let n = 0; n < 3; n++) for (let i = 0; i <= 2 - n; i++) { const t = new T.TorusGeometry(0.27, 0.13, 8, 18); t.rotateX(Math.PI / 2); const m = dibujado(t, (n + i) % 2 ? "#ffffff" : c); m.position.set(i * 0.8 + n * 0.4 - 0.8, 0.13 + n * 0.27, 0); g.add(m); } return g; },
  ],
  [ // Fábrica
    (r) => { const g = new T.Group(), e = 0.8 + r() * 0.5, rueda = new T.Group(); rueda.userData.vivo = true; rueda.userData.gira = r() < 0.5 ? 0.5 : -0.5; const d = new T.CylinderGeometry(e, e, 0.3, 24); d.rotateX(Math.PI / 2); rueda.add(dibujado(d, "#ff8a1f")); const o = new T.CylinderGeometry(e * 0.35, e * 0.35, 0.36, 16); o.rotateX(Math.PI / 2); rueda.add(dibujado(o, "#39444a"));
      for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, k = dibujado(new T.BoxGeometry(0.28, 0.3, 0.3), "#ff8a1f"); k.position.set(Math.cos(a) * (e + 0.1), Math.sin(a) * (e + 0.1), 0); k.rotation.z = a; rueda.add(k); } fundir(rueda); rueda.position.y = 1.7; g.add(rueda, juntar([palo(0.13, 0.2, 1.7, "#59666b"), 0, 0.85, -0.25])); return g; },
    (r) => { const h = 2.4 + r() * 1.5, c = uno(["#2fcf9f", "#f0381e", "#ffcb1f"], r), k = new T.TorusGeometry(0.5, 0.2, 10, 14, Math.PI); return juntar([palo(0.2, 0.2, h, c), -0.5, h / 2], [palo(0.2, 0.2, h, c), 0.5, h / 2], [dibujado(k, c), 0, h], [palo(0.27, 0.27, 0.16, "#e3e8ea"), -0.5, h * 0.6], [palo(0.27, 0.27, 0.16, "#e3e8ea"), 0.5, h * 0.35]); },
    (r) => { const g = new T.Group(); for (let i = 0; i < 3; i++) { const c = uno(["#2fa8f0", "#ffcb1f", "#f0381e"], r), b = juntar([palo(0.34, 0.34, 0.95, c, 18), 0, 0.48], [palo(0.36, 0.36, 0.07, "#e3e8ea", 18), 0, 0.3], [palo(0.36, 0.36, 0.07, "#e3e8ea", 18), 0, 0.68]); b.position.set(i === 2 ? 0 : i * 0.8 - 0.4, i === 2 ? 0.96 : 0, 0); g.add(b); } return g; },
  ],
];

function graderias() { // tribunas del estadio, con público
  const g = new T.Group(), r = azar(5);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2, tramo = new T.Group(); tramo.position.set(Math.sin(a) * 23, PISO, -4 + Math.cos(a) * 21); tramo.rotation.y = a + Math.PI;
    for (let f = 0; f < 4; f++) {
      const e = dibujado(new T.BoxGeometry(8.6, 0.9, 1.3), f % 2 ? "#ffffff" : "#2747e0"); e.position.set(0, 0.45 + f * 0.9, -f * 1.3); tramo.add(e);
      for (let k = 0; k < 9; k++) if (r() < 0.8) { const p = new T.Mesh(new T.CapsuleGeometry(0.2, 0.3, 2, 6), new T.MeshToonMaterial({ color: uno(["#f0381e", "#ffcb1f", "#2fcf9f", "#ff5fa8", "#2fa8f0", "#ffffff"], r), gradientMap: tono })); p.position.set(k * 0.92 - 3.7 + r() * 0.2, 1.2 + f * 0.9, -f * 1.3); tramo.add(p); }
    }
    g.add(tramo);
  }
  return g;
}

const DATOS = [
  { cielo: "#8ed4f4", piso: ["#fff3cf", "#ffdf83"], tinte: "#ffcb1f", aire: JUGUETES, cae: -0.25, sol: "#ffffff", nubes: true },
  { cielo: "#a9e3d6", piso: ["#86c851", "#79bb46"], tinte: "#58b947", aire: ["#8fd422", "#ffd21f", "#58b947"], cae: -0.3, sol: "#fff4c9", nubes: true },
  { cielo: "#241a52", piso: ["#8f86b8", "#857cad"], tinte: "#3b2a8c", aire: ["#ffffff", "#ffe2b0", "#7ad7ff"], cae: 0.04, sol: "#e6dcff", estrellas: true },
  { cielo: "#2d9fd0", piso: ["#f3dca6", "#ecd193"], tinte: "#1585c4", aire: ["#ffffff", "#c9f0ff"], cae: 0.45, sol: "#d8f4ff", bolas: true },
  { cielo: "#ffab73", piso: ["#5b6070", "#555a69"], tinte: "#ff8a1f", aire: ["#f0381e", "#ffcb1f", "#ffffff", "#2747e0"], cae: -0.35, sol: "#fff0d6", nubes: true, tribunas: true },
  { cielo: "#39505a", piso: ["#7b8a8f", "#6f7e83"], tinte: "#ff8a1f", aire: ["#ffcb1f", "#ff8a1f", "#fff6c9"], cae: 0.5, sol: "#ffe9cf" },
];

export function crearAmbiente(escena, n, conCamara) {
  const d = DATOS[n], g = new T.Group(), r = azar(41 + n * 17); escena.add(g);
  const sol = new T.DirectionalLight(d.sol, 2.4); sol.position.set(3, 6, 4);
  g.add(sol, new T.HemisphereLight("#ffffff", d.tinte, 1.7));

  // Con cámara: pocos adornos y más cerca, para que tu lugar se siga viendo
  const cuantos = conCamara ? 9 : 26;
  for (let i = 0; i < cuantos; i++) {
    const a = (i + r() * 0.5) / cuantos * Math.PI * 2, l = conCamara ? 12.2 + r() * 1.6 : 13.5 + r() * (d.tribunas ? 3 : 8), m = ADORNOS[n][i % 3](r);
    m.scale.setScalar(conCamara ? 0.75 : 1 + r() * 0.5); m.position.set(Math.sin(a) * l, PISO, Math.cos(a) * l); m.rotation.y = a + Math.PI + (r() - 0.5); g.add(m);
  }
  if (!conCamara) {
    if (d.tribunas) g.add(graderias());
    const c = document.createElement("canvas"); c.width = c.height = 64; const p = c.getContext("2d");
    p.fillStyle = d.piso[0]; p.fillRect(0, 0, 64, 64); p.fillStyle = d.piso[1];
    if (n === 0) { p.fillRect(0, 0, 32, 32); p.fillRect(32, 32, 32, 32); } else for (const [x, y, s] of [[14, 18, 9], [44, 10, 6], [50, 44, 11], [20, 50, 7]]) { p.beginPath(); p.arc(x, y, s, 0, 7); p.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(24, 24); t.anisotropy = 4;
    const suelo = new T.Mesh(new T.CircleGeometry(32, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t })); suelo.position.y = PISO - 0.01; g.add(suelo);
    if (d.nubes) for (let i = 0; i < 9; i++) {
      const nube = new T.Group(), a = i / 9 * 6.28 + r(); nube.position.set(Math.sin(a) * 27, 6 + r() * 8, Math.cos(a) * 27);
      for (let k = 0; k < 3; k++) { const s = new T.Mesh(new T.SphereGeometry(1.4 + r(), 14, 10), new T.MeshBasicMaterial({ color: "#ffffff" })); s.position.set((k - 1) * 1.8, r() * 0.5, 0); nube.add(s); }
      nube.lookAt(0, nube.position.y, 0); g.add(nube);
    }
    if (d.estrellas) {
      const p3 = []; for (let i = 0; i < 500; i++) { const y = r() * 1.05 - 0.05, a = r() * 6.28, l = Math.sqrt(1 - Math.min(1, y * y)); p3.push(Math.sin(a) * l * 45, y * 45, Math.cos(a) * l * 45); }
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(p3, 3)); g.add(new T.Points(geo, new T.PointsMaterial({ color: "#ffffff", size: 2.2, sizeAttenuation: false })));
    }
  }

  const ruedas = []; g.traverse((x) => { if (x.userData.gira) ruedas.push(x); });
  fundir(g, 0.03);

  // Aire: motas que flotan por todo el lugar
  const N = 60, aire = new T.InstancedMesh(d.bolas ? new T.SphereGeometry(0.05, 8, 6) : n === 2 ? new T.OctahedronGeometry(0.035) : new T.BoxGeometry(0.07, 0.012, 0.05), new T.MeshBasicMaterial(), N);
  aire.frustumCulled = false; g.add(aire);
  const motas = Array.from({ length: N }, (_, i) => { const a = r() * 6.28, l = 2 + r() * 8; aire.setColorAt(i, new T.Color(uno(d.aire, r))); return { x: Math.sin(a) * l, y: r() * 6, z: Math.cos(a) * l, f: r() * 6, v: 0.6 + r() * 0.8 }; });
  const o = new T.Object3D();
  return {
    grupo: g, aire, cielo: d.cielo, tinte: d.tinte,
    animar(t, dt) {
      for (const w of ruedas) w.rotation.z += w.userData.gira * dt;
      if (!aire.visible) return;
      motas.forEach((m, i) => {
        o.position.set(m.x + Math.sin(t * 0.7 + m.f) * 0.3, PISO + ((m.y + d.cae * m.v * t) % 6 + 6) % 6, m.z + Math.cos(t * 0.6 + m.f) * 0.3);
        o.rotation.set(t * m.v + m.f, m.f, t * m.v * 0.7); o.scale.setScalar(d.bolas ? 0.5 + m.v : 1); o.updateMatrix(); aire.setMatrixAt(i, o.matrix);
      });
      aire.instanceMatrix.needsUpdate = true;
    },
    soltar() { vaciar(g); },
  };
}
// Obstáculo flotante de radio r, con el aspecto del ambiente
export function crearObstaculo(n, r, i) {
  const g = new T.Group();
  if (n === 0) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 8; const p = c.getContext("2d");
    for (let k = 0; k < 8; k++) { p.fillStyle = k % 2 ? "#ffffff" : JUGUETES[(i + (k >> 1)) % 2 ? 1 : 3]; p.fillRect(k * 16, 0, 16, 8); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const geo = new T.SphereGeometry(r, 24, 16);
    const m = new T.Mesh(geo, new T.MeshToonMaterial({ map: t, gradientMap: tono })); m.add(new T.Mesh(geo, tinta)); g.add(m);
  }
  if (n === 1) { g.add(bola(r, "#3f9d3a", 20)); for (let k = 0; k < 9; k++) { const a = k * 2.4, y = 1 - (k + 0.5) / 4.5, l = Math.sqrt(1 - y * y), f = bola(r * 0.2, k % 3 ? "#ff5fa8" : "#ffd21f", 8); f.position.set(Math.cos(a) * l * r, y * r, Math.sin(a) * l * r); g.add(f); } }
  if (n === 2) { const m = dibujado(new T.IcosahedronGeometry(r, 1), "#8b8399"); g.add(m); for (let k = 0; k < 6; k++) { const a = k * 2.4, y = 1 - (k + 0.5) / 3, l = Math.sqrt(1 - y * y), f = dibujado(new T.SphereGeometry(r * 0.24, 10, 8), "#6a6280", false); f.position.set(Math.cos(a) * l * r * 0.86, y * r * 0.86, Math.sin(a) * l * r * 0.86); g.add(f); } }
  if (n === 3) { g.add(bola(r * 0.82, "#ff8a1f", 20)); for (let k = 0; k < 16; k++) { const a = k * 2.4, y = 1 - (k + 0.5) / 8, l = Math.sqrt(1 - y * y), v = new T.Vector3(Math.cos(a) * l, y, Math.sin(a) * l), f = punta(r * 0.11, r * 0.34, "#ffe2b0", 6); f.position.copy(v).multiplyScalar(r * 0.9); f.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v); g.add(f); }
    for (const l of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(r * 0.17, 10, 8), new T.MeshBasicMaterial({ color: "#17130d" })); e.position.set(l * r * 0.33, r * 0.2, r * 0.72); g.add(e); } }
  if (n === 4) { g.add(bola(r, "#ffffff", 20)); for (let k = 0; k < 12; k++) { const a = k * 2.4, y = 1 - (k + 0.5) / 6, l = Math.sqrt(1 - y * y), v = new T.Vector3(Math.cos(a) * l, y, Math.sin(a) * l), f = dibujado(new T.CylinderGeometry(r * 0.24, r * 0.24, 0.02, 5), "#24262b", false); f.position.copy(v).multiplyScalar(r * 0.985); f.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v); g.add(f); } }
  if (n === 5) { g.add(palo(r * 0.72, r * 0.72, r * 1.35, "#f0381e", 20)); for (const y of [-0.35, 0.35]) { const b = palo(r * 0.76, r * 0.76, r * 0.14, "#ffcb1f", 20); b.position.y = y * r; g.add(b); } g.rotation.set(0.5, i, 0.4); }
  return g;
}

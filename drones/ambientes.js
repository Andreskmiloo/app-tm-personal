// Recintos cerrados y sobrios. Con cámara no se dibuja ninguno: solo quedan la pista y las sombras sobre tu lugar.
import * as T from "./tres.js";
import { azar } from "./reglas.js";
import { dibujado, fundir, matBrillo, vaciar } from "./dron.js";

export const PISO = -1.35;
const CENTRO = -6; // la arena está al frente del jugador
const caja = (x, y, z, c) => dibujado(new T.BoxGeometry(x, y, z), c);
const tubo = (r, h, c, lados = 16) => dibujado(new T.CylinderGeometry(r, r, h, lados), c);
const luz = (x, y, z, c) => new T.Mesh(new T.BoxGeometry(x, y, z), new T.MeshBasicMaterial({ color: c }));
const poner = (g, m, x, y, z, giro = 0) => { m.position.set(x, y, z); m.rotation.y = giro; g.add(m); return m; };
const charco = (g, x, z, t, c, o) => poner(g, new T.Mesh(new T.PlaneGeometry(t, t).rotateX(-Math.PI / 2), matBrillo(c, o)), x, PISO + 0.012, z);

function carro(c) { // silueta limpia, sin detalles que distraigan
  const g = new T.Group(), s = new T.Shape(); [[-2.05, 0.2], [-2.05, 0.62], [-1.2, 0.74], [-0.55, 1.16], [0.75, 1.18], [1.55, 0.82], [2.05, 0.76], [2.05, 0.2]].forEach(([x, y]) => s.lineTo(x, y));
  const f = new T.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.12, bevelSegments: 2 }); f.translate(0, 0, -0.75); g.add(dibujado(f, c));
  poner(g, caja(1.75, 0.3, 1.66, "#050507"), 0.12, 0.97, 0); for (const x of [-1.3, 1.3]) for (const z of [-0.8, 0.8]) { const r = tubo(0.33, 0.2, "#0a0a0c", 20); r.rotation.x = Math.PI / 2; r.position.set(x, 0.33, z); g.add(r); }
  poner(g, luz(0.04, 0.05, 1.5, "#ff2030"), 2.13, 0.68, 0); return g;
}
function letrero() { // un solo mural, al fondo
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const g = c.getContext("2d"); g.textAlign = "center"; g.textBaseline = "middle"; g.font = '210px "Sedgwick Ave Display", Impact, sans-serif';
  g.fillStyle = "#7d0a13"; g.fillText("ENJAMBRE", 520, 140); g.fillStyle = "#f2b632"; g.fillText("ENJAMBRE", 512, 130);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.Mesh(new T.PlaneGeometry(9, 2.25), new T.MeshLambertMaterial({ map: t, transparent: true, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.25 }));
}
function paredes(g, medio, alto, color, franja) {
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, p = new T.Group(); poner(p, caja(medio * 2, alto, 0.3, color), 0, alto / 2, 0); poner(p, caja(medio * 2, 0.9, 0.34, franja), 0, 0.45, 0); poner(p, luz(medio * 2, 0.05, 0.36, i % 2 ? "#f2b632" : "#d9121f"), 0, 0.94, 0);
    p.position.set(-Math.sin(a) * medio, PISO, CENTRO - Math.cos(a) * medio); p.rotation.y = a; g.add(p);
  }
}

const RECINTOS = [
  { // Parqueadero subterráneo
    fondo: "#08080a", piso: "#2a2a2f", contra: "#d9121f",
    armar(g) {
      paredes(g, 15, 4.9, "#1d1d21", "#26262b");
      poner(g, new T.Mesh(new T.PlaneGeometry(30, 30).rotateX(Math.PI / 2), new T.MeshLambertMaterial({ color: "#17171a" })), 0, PISO + 4.9, CENTRO); // techo: solo se ve desde abajo
      for (const x of [-11.5, 11.5]) for (const z of [-10.5, 0, 10.5]) { poner(g, caja(0.8, 4.9, 0.8, "#2b2b30"), x, PISO + 2.45, CENTRO + z); poner(g, caja(0.84, 0.9, 0.84, "#8a681f"), x, PISO + 0.75, CENTRO + z); }
      for (const x of [-7, 0, 7]) for (const z of [-9, 0, 9]) { poner(g, luz(0.16, 0.07, 3.4, "#fff1d6"), x, PISO + 4.78, CENTRO + z); charco(g, x, CENTRO + z, 8, "#ffe2b0", 0.16); }
      for (let i = -4; i <= 4; i++) poner(g, luz(0.09, 0.012, 4, "#8f8a7c"), i * 2.9, PISO + 0.006, CENTRO - 12.6);
      [["#101014", -7.25], ["#3a0a0e", -4.35], ["#101014", 4.35], ["#1c1c22", 7.25]].forEach(([c, x]) => poner(g, carro(c), x, PISO, CENTRO - 12.5, Math.PI / 2)); poner(g, letrero(), 0, PISO + 2.9, CENTRO - 14.8);
    },
  },
  { // Bodega
    fondo: "#090a0b", piso: "#33322f", contra: "#ff7a2a",
    armar(g) {
      paredes(g, 16, 7.4, "#202427", "#2a2f33");
      for (let i = -7; i <= 7; i++) for (const s of [-1, 1]) { poner(g, caja(0.12, 7.4, 0.12, "#2d3337"), s * 15.75, PISO + 3.7, CENTRO + i * 2.1); poner(g, caja(0.12, 7.4, 0.12, "#2d3337"), i * 2.1, PISO + 3.7, CENTRO + s * 15.75); }
      poner(g, new T.Mesh(new T.PlaneGeometry(32, 32).rotateX(Math.PI / 2), new T.MeshLambertMaterial({ color: "#121416" })), 0, PISO + 7.4, CENTRO);
      for (const z of [-10, -3.3, 3.3, 10]) { poner(g, caja(32, 0.24, 0.2, "#34393d"), 0, PISO + 6.9, CENTRO + z); for (const x of [-8, 0, 8]) { poner(g, tubo(0.34, 0.2, "#17191b"), x, PISO + 6.5, CENTRO + z); poner(g, luz(0.42, 0.05, 0.42, "#ffd9a0"), x, PISO + 6.38, CENTRO + z); charco(g, x, CENTRO + z, 7, "#ffc87a", 0.2); } }
      [["#7a0c15", -9, 0], ["#1c2023", -9, 2.5], ["#1c2023", 0, 0], ["#8a681f", 9, 0]].forEach(([c, x, y]) => { poner(g, caja(6, 2.4, 2.4, c), x, PISO + 1.2 + y, CENTRO - 13.6); for (let k = -5; k <= 5; k++) poner(g, caja(0.08, 2.2, 0.06, "#0d0e10"), x + k * 0.52, PISO + 1.2 + y, CENTRO - 12.4); });
    },
  },
  { // Pista de noche, cerrada por un muro de contención
    fondo: "#050507", piso: "#1f1f23", contra: "#f2b632",
    armar(g) {
      const N = 44, R = 12; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, x = Math.sin(a) * R, z = CENTRO + Math.cos(a) * R, w = 2 * Math.PI * R / N + 0.03; poner(g, caja(w, 0.95, 0.34, i % 4 < 2 ? "#7a0c15" : "#2a2a2f"), x, PISO + 0.47, z, a); poner(g, luz(w, 0.04, 0.36, "#c9952a"), x, PISO + 0.97, z, a); if (i % 2 === 0) poner(g, tubo(0.035, 2.2, "#3a3a41", 6), Math.sin(a) * 12.2, PISO + 1.9, CENTRO + Math.cos(a) * 12.2); }
      for (const y of [1.7, 2.3, 2.95]) { const t = new T.TorusGeometry(12.2, 0.016, 5, 90).rotateX(Math.PI / 2); poner(g, dibujado(t, "#3a3a41"), 0, PISO + y, CENTRO); }
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a) * 15, z = CENTRO + Math.cos(a) * 15, p = new T.Group(); poner(p, tubo(0.13, 8.4, "#2f2f35"), 0, 4.2, 0); poner(p, caja(2.5, 0.95, 0.2, "#1a1a1e"), 0, 8.3, 0); for (let k = 0; k < 8; k++) poner(p, luz(0.44, 0.32, 0.04, "#fff4dc"), (k % 4 - 1.5) * 0.58, 8.3 + (k > 3 ? 0.22 : -0.22), 0.12); p.position.set(x, PISO, z); p.rotation.y = a + Math.PI; g.add(p); charco(g, x * 0.5, CENTRO + (z - CENTRO) * 0.5, 13, "#fff0d0", 0.22); }
    },
  },
];

function textura(base) { // concreto liso con grano muy suave
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), r = azar(8); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.5 ? "rgba(255,255,255,.025)" : "rgba(0,0,0,.07)"; g.fillRect(r() * 128, r() * 128, 2, 2); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(16, 16); t.anisotropy = 4; return t;
}

export function crearAmbiente(escena, n, conCamara) {
  const d = RECINTOS[n], g = new T.Group(); escena.add(g);
  const sol = new T.DirectionalLight("#fff0d8", 2.5), contra = new T.DirectionalLight(d.contra, 0.8), q = sol.shadow.camera; sol.position.set(3, 11, -3); sol.target.position.set(0, PISO, CENTRO); contra.position.set(-5, 3, -16); contra.target.position.set(0, 0, CENTRO);
  q.left = q.bottom = -9; q.right = q.top = 9; q.near = 1; q.far = 24; sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.bias = -0.002;
  g.add(sol, sol.target, contra, contra.target, new T.HemisphereLight("#d9dce6", "#2a2022", 1));
  if (conCamara) { const s = new T.Mesh(new T.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.45 })); s.position.set(0, PISO, CENTRO); s.receiveShadow = true; g.add(s); }
  else { d.armar(g); const s = new T.Mesh(new T.PlaneGeometry(44, 44).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: textura(d.piso), roughness: 0.55, metalness: 0.1, envMapIntensity: 0.35 })); s.position.set(0, PISO - 0.01, CENTRO); s.receiveShadow = true; g.add(s); fundir(g); }
  return { grupo: g, sol, cielo: d.fondo, soltar() { sol.dispose(); vaciar(g); } };
}

// Construye un dron en 3D a partir de su diseño. El frente mira hacia -Z y mide cerca de 1 metro.
import * as T from "./tres.js";
import { COLORES, TAMANOS } from "./reglas.js";

export const tono = (() => { // tres escalones de luz, como dibujo animado
  const t = new T.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, T.RedFormat);
  t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true;
  return t;
})();
// Contorno negro: la misma pieza, un poco más gorda y al revés
const tintas = new Map();
export function tintaDe(grosor) {
  const g = grosor.toFixed(3);
  if (!tintas.has(g)) {
    const m = new T.MeshBasicMaterial({ color: "#17130d", side: T.BackSide }); m.userData.tinta = true;
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${g};`); };
    m.customProgramCacheKey = () => "tinta" + g; tintas.set(g, m);
  }
  return tintas.get(g);
}
export const tinta = tintaDe(0.018);
export const dibujado = (geo, color, borde = true) => {
  const m = new T.Mesh(geo, new T.MeshToonMaterial({ color, gradientMap: tono }));
  if (borde) m.add(new T.Mesh(geo, tinta));
  return m;
};

// Junta todas las piezas quietas de un grupo en tres mallas como mucho (con luz, planas y contorno).
// Es lo que más ayuda en el celular: cada malla suelta es una orden de dibujo. Lo marcado "vivo" no se toca.
const matToon = new T.MeshToonMaterial({ vertexColors: true, gradientMap: tono }), matMetal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.3 }), matPlano = new T.MeshBasicMaterial({ vertexColors: true });
export function fundir(raiz, grosor = 0.018, { metal = false, sombra = false } = {}) {
  raiz.updateMatrixWorld(true);
  const inv = raiz.matrixWorld.clone().invert(), cubos = { toon: [], plano: [], tinta: [] }, fuera = [];
  const andar = (x) => {
    if (x !== raiz && x.userData.vivo) return;
    const m = x.material;
    if (x.isMesh && !x.isInstancedMesh && !m.map && !m.transparent) { cubos[m.userData.tinta ? "tinta" : m.isMeshToonMaterial ? "toon" : "plano"].push([x.geometry, inv.clone().multiply(x.matrixWorld), m.color]); fuera.push(x); }
    x.children.forEach(andar);
  };
  andar(raiz); fuera.forEach((x) => x.removeFromParent());
  const v = new T.Vector3(), nm = new T.Matrix3();
  for (const k in cubos) {
    const l = cubos[k]; if (!l.length) continue;
    const nv = l.reduce((a, [g]) => a + g.attributes.position.count, 0), ni = l.reduce((a, [g]) => a + (g.index ? g.index.count : g.attributes.position.count), 0);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = k === "tinta" ? null : new Float32Array(nv * 3), ind = new Uint32Array(ni);
    let a = 0, b = 0;
    for (const [g, mat, c] of l) {
      const p = g.attributes.position, n = g.attributes.normal; nm.getNormalMatrix(mat);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mat).toArray(pos, (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nor, (a + i) * 3);
        if (col) c.toArray(col, (a + i) * 3);
      }
      const q = g.index ? g.index.count : p.count; for (let i = 0; i < q; i++) ind[b + i] = a + (g.index ? g.index.getX(i) : i);
      a += p.count; b += q; g.dispose();
    }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("normal", new T.BufferAttribute(nor, 3));
    if (col) geo.setAttribute("color", new T.BufferAttribute(col, 3)); geo.setIndex(new T.BufferAttribute(ind, 1));
    const m = new T.Mesh(geo, k === "tinta" ? tintaDe(grosor) : k === "toon" ? (metal ? matMetal : matToon) : matPlano); m.castShadow = sombra && k === "toon"; raiz.add(m);
  }
  return raiz;
}
export function vaciar(g) { // saca un grupo de la escena y libera su memoria
  g.removeFromParent();
  g.traverse((x) => {
    x.geometry?.dispose(); const m = x.material;
    if (m && !m.userData.tinta && m !== matToon && m !== matPlano && m !== matMetal) { m.map?.dispose(); m.dispose(); }
    if (x.isInstancedMesh) x.dispose();
  });
}

// Mancha de luz suave: neón bajo el dron, farolas y focos
export const brillo = (() => { let t; return () => { if (t) return t; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,.45)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); t = new T.CanvasTexture(c); return t; }; })();
export const matBrillo = (color, o = 1) => new T.MeshBasicMaterial({ map: brillo(), color, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog: false });

const PI = Math.PI;
const lienzo = (w, h, pintar) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  pintar(c.getContext("2d"));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
};
const poligono = (g, puntos) => { g.beginPath(); puntos.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
const circulo = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

function pintarPatron(tipo, base, det) {
  return lienzo(128, 128, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.fillStyle = det;
    if (tipo === 1) { g.fillRect(40, 0, 16, 128); g.fillRect(72, 0, 16, 128); }
    if (tipo === 2) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) g.fillRect(i * 22, j * 22, 22, 22);
    if (tipo === 3) for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) circulo(g, 12 + i * 26 + (j % 2) * 13, 12 + j * 26, 8);
    if (tipo === 4) poligono(g, [[78, 6], [34, 70], [62, 70], [48, 122], [96, 52], [68, 52]]);
  });
}
function pintarCara(tipo, luz) {
  return lienzo(256, 128, (g) => {
    g.fillStyle = "#17130d"; g.fillRect(0, 0, 256, 128);
    g.fillStyle = g.strokeStyle = luz; g.lineWidth = 14; g.lineCap = "round";
    if (tipo === 0) for (const x of [82, 174]) { g.beginPath(); g.ellipse(x, 62, 17, 25, 0, 0, 7); g.fill(); }
    if (tipo === 1) for (const s of [-1, 1]) poligono(g, [[14, 58], [70, 28], [66, 88], [28, 92]].map(([x, y]) => [128 + s * x, y]));
    if (tipo === 2) for (const x of [82, 174]) { g.beginPath(); g.arc(x, 78, 24, PI * 1.05, PI * 1.95); g.stroke(); }
    if (tipo === 3) { circulo(g, 128, 62, 36); g.fillStyle = "#17130d"; circulo(g, 128, 62, 14); }
    if (tipo === 4) for (let i = 0; i < 7; i++) g.fillRect(56 + i * 21, i % 2 ? 50 : 40, 13, i % 2 ? 28 : 48);
  });
}

export function crearDron(d) {
  const grupo = new T.Group(), nave = new T.Group(), escala = TAMANOS[d.tamano].escala; grupo.add(nave); grupo.scale.setScalar(escala);
  const color = (i) => COLORES[i][1];
  const toon = (c) => (new T.MeshToonMaterial({ color: c, gradientMap: tono }));
  const plano = (o) => (new T.MeshBasicMaterial(o));
  const mCuerpo = new T.MeshStandardMaterial({ map: pintarPatron(d.patron, color(d.cuerpo), color(d.detalle)), metalness: 0.55, roughness: 0.24 });
  const mDet = toon(color(d.detalle)), mBase = toon(color(d.cuerpo)), mNegro = toon("#26262c");
  const mLuz = plano({ color: color(d.luces) });
  const mDisco = plano({ color: color(d.detalle), transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false });

  const pieza = (geo, mat, x = 0, y = 0, z = 0, borde = true, padre = nave) => {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z);
    if (borde) m.add(new T.Mesh(geo, tinta));
    padre.add(m); return m;
  };

  // Cuerpo, con el patrón proyectado desde arriba
  const manta = d.forma === 3, rx = manta ? 0.17 : 0.2, rz = manta ? 0.34 : 0.27;
  const gCuerpo = new T.SphereGeometry(1, 28, 18); gCuerpo.scale(rx, 0.135, rz);
  const p = gCuerpo.attributes.position, uv = gCuerpo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / rx / 2 + 0.5, 0.5 - p.getZ(i) / rz / 2);
  pieza(gCuerpo, mCuerpo).castShadow = true;
  const neon = new T.Mesh(new T.PlaneGeometry(1.9, 1.9).rotateX(-PI / 2), matBrillo(color(d.luces), 0.55)); neon.position.y = -0.2; nave.add(neon);
  // Visera con cara
  const gCara = new T.SphereGeometry(1, 20, 12, PI * 1.5 - 0.95, 1.9, PI * 0.3, PI * 0.36);
  gCara.scale(rx * 1.05, 0.142, rz * 1.05);
  pieza(gCara, plano({ map: (pintarCara(d.cara, color(d.luces))) }), 0, 0, 0, false);
  // Tobera y llama del turbo
  const gTob = new T.CylinderGeometry(0.06, 0.085, 0.13, 14); gTob.rotateX(PI / 2);
  pieza(gTob, mNegro, 0, 0, rz);
  const gLlama = new T.ConeGeometry(0.075, 0.42, 12); gLlama.rotateX(PI / 2); gLlama.translate(0, 0, 0.21);
  const llama = pieza(gLlama, plano({ color: ["#ff8a1f", "#8fd422", "#f0381e", "#2fa8f0"][d.turbo] }), 0, 0, rz + 0.06, false);
  llama.visible = false; llama.userData.vivo = true;

  // Motores: [x, z, radio de hélice]
  let puestos;
  if (d.forma === 2) puestos = [0, 1, 2, 3, 4, 5].map((i) => { const a = (i + 0.5) * PI / 3; return [Math.sin(a) * 0.46, Math.cos(a) * 0.46, 0.16]; });
  else if (manta) puestos = [[-0.4, 0.08, 0.17], [0.4, 0.08, 0.17]];
  else puestos = [[-0.36, -0.32, 0.22], [0.36, -0.32, 0.22], [-0.36, 0.32, 0.22], [0.36, 0.32, 0.22]];

  if (manta) {
    const s = new T.Shape();
    s.moveTo(0, 0.42); s.quadraticCurveTo(0.3, 0.3, 0.7, -0.2); s.quadraticCurveTo(0.42, -0.26, 0.16, -0.36); s.lineTo(-0.16, -0.36);
    s.quadraticCurveTo(-0.42, -0.26, -0.7, -0.2); s.quadraticCurveTo(-0.3, 0.3, 0, 0.42);
    const g = new T.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
    g.rotateX(-PI / 2); pieza(g, mBase, 0, -0.03, 0);
    for (const l of [-1, 1]) { const a = new T.BoxGeometry(0.03, 0.2, 0.16); a.rotateZ(-l * 0.35); pieza(a, mDet, l * 0.17, 0.12, 0.3); }
  }
  const helices = [];
  const palas = [2, 3, 4, 6][d.helices];
  puestos.forEach(([x, z, r], i) => {
    if (!manta) {
      const b = new T.BoxGeometry(d.forma === 2 ? 0.05 : 0.075, 0.05, Math.hypot(x, z)); b.rotateY(Math.atan2(x, z));
      pieza(b, mNegro, x / 2, 0, z / 2);
    }
    pieza(new T.CylinderGeometry(0.055, 0.065, 0.11, 14), mDet, x, 0.04, z);
    pieza(new T.SphereGeometry(0.036, 10, 8), mLuz, x, -0.045, z, false);
    if (d.forma === 1 || manta) { const a = new T.TorusGeometry(r + 0.045, 0.026, 8, 28); a.rotateX(PI / 2); pieza(a, mBase, x, 0.1, z); }
    const h = new T.Group(); h.userData.vivo = true; h.position.set(x, 0.115, z); nave.add(h);
    for (let k = 0; k < palas; k++) {
      let g;
      if (d.helices === 2) { g = new T.SphereGeometry(1, 10, 6); g.scale(r * 0.42, 0.008, r * 0.24); g.translate(r * 0.56, 0, 0); }
      else if (d.helices === 3) { g = new T.CylinderGeometry(r * 0.5, r * 0.5, 0.012, 3); g.translate(r * 0.5, 0, 0); }
      else { g = new T.BoxGeometry(r * 0.94, 0.012, 0.05); g.translate(r * 0.5, 0, 0); }
      g.rotateY(k * 2 * PI / palas); pieza(g, mDet, 0, 0, 0, false, h);
    }
    const g = new T.CircleGeometry(r, 24); g.rotateX(-PI / 2);
    helices.push({ h, disco: pieza(g, mDisco, 0, 0.004, 0, false, h), sentido: i % 2 ? 1 : -1 });
  });

  // Patas
  if (!manta) for (const l of [-1, 1]) { const g = new T.CapsuleGeometry(0.018, 0.3, 4, 8); g.rotateX(PI / 2); pieza(g, mNegro, l * 0.13, -0.18, 0); }

  // Accesorio de adorno
  let gira = null; const ac = d.accesorio;
  if (ac === 1) { pieza(new T.CylinderGeometry(0.01, 0.014, 0.26, 8), mNegro, 0.07, 0.24, 0.08); pieza(new T.SphereGeometry(0.038, 12, 10), mLuz, 0.07, 0.38, 0.08); }
  if (ac === 2) {
    pieza(new T.CylinderGeometry(0.125, 0.105, 0.075, 20, 1), mDet, 0, 0.165, 0);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; pieza(new T.ConeGeometry(0.036, 0.1, 6), mDet, Math.sin(a) * 0.1, 0.24, Math.cos(a) * 0.1); }
  }
  if (ac === 3) for (const l of [-1, 1]) { const g = new T.ConeGeometry(0.045, 0.22, 10); g.rotateZ(-l * 0.5); g.rotateX(-0.2); pieza(g, mDet, l * 0.13, 0.17, -0.08); }
  if (ac === 4) {
    const s = new T.Shape(); s.moveTo(-0.13, 0); s.quadraticCurveTo(0.02, 0.1, 0.13, 0.25); s.quadraticCurveTo(0.1, 0.1, 0.15, 0); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }); g.translate(0, 0, -0.015); g.rotateY(-PI / 2); pieza(g, mDet, 0, 0.11, 0.02);
  }
  if (ac === 5) {
    pieza(new T.SphereGeometry(0.125, 18, 10, 0, PI * 2, 0, PI / 2), mDet, 0, 0.09, 0.02);
    pieza(new T.CylinderGeometry(0.01, 0.01, 0.07, 6), mNegro, 0, 0.235, 0.02);
    gira = new T.Group(); gira.userData.vivo = true; gira.position.set(0, 0.27, 0.02); nave.add(gira);
    pieza(new T.BoxGeometry(0.24, 0.014, 0.045), mLuz, 0, 0, 0, true, gira);
  }
  // Módulos instalados: también se ven en el dron
  for (const m of d.modulos) {
    if (m === 0) { const g = new T.TorusGeometry(0.06, 0.024, 8, 16, PI); g.rotateX(PI / 2); pieza(g, mBase, 0, -0.17, -0.1); }
    if (m === 1) for (const l of [-1, 1]) pieza(new T.BoxGeometry(0.035, 0.14, 0.26), mDet, l * (rx + 0.02), 0, 0);
    if (m === 2) for (const l of [-1, 1]) { const g = new T.CylinderGeometry(0.02, 0.02, 0.24, 8); g.rotateX(PI / 2); pieza(g, mNegro, l * 0.07, -0.13, -0.2); }
    if (m === 3) { pieza(new T.BoxGeometry(0.1, 0.035, 0.035), mLuz, 0, 0.13, 0.17); pieza(new T.BoxGeometry(0.035, 0.036, 0.1), mLuz, 0, 0.13, 0.17); }
    if (m === 4) { const g = new T.BoxGeometry(0.4, 0.014, 0.13); g.rotateX(0.35); pieza(g, toon("#2747e0"), 0, 0.17, 0.27); }
  }

  const grosor = 0.004 + 0.008 / escala;
  helices.forEach(({ h }) => fundir(h)); if (gira) fundir(gira, grosor);
  fundir(nave, grosor, { metal: true, sombra: true });

  return {
    grupo, nave,
    // giroX y giroZ inclinan el dron; turbo muestra la llama; lento es para el taller
    animar(dt, t, { giroX = 0, giroZ = 0, turbo = false, lento = false } = {}) {
      for (const { h, disco, sentido } of helices) { h.rotation.y += sentido * dt * (lento ? 5 : 38); disco.visible = !lento; }
      if (gira) gira.rotation.y += dt * 9;
      const k = 1 - Math.exp(-dt * 9);
      nave.rotation.x += (giroX - nave.rotation.x) * k; nave.rotation.z += (giroZ - nave.rotation.z) * k;
      nave.position.y = Math.sin(t * 2.6) * 0.03;
      llama.visible = turbo; if (turbo) llama.scale.set(1, 1, 0.8 + Math.random() * 0.6);
    },
    soltar() { vaciar(grupo); },
  };
}

// Reserva de partículas para estelas y estallidos: dos mallas para todo el juego.
export function crearParticulas(escena, tope = 220) {
  const o = new T.Object3D(), c = new T.Color(), cero = new T.Matrix4().makeScale(0, 0, 0);
  const grupos = [new T.BoxGeometry(1, 1, 1), new T.SphereGeometry(0.6, 10, 8)].map((geo) => {
    const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial(), tope);
    m.frustumCulled = false; escena.add(m);
    for (let i = 0; i < tope; i++) { m.setMatrixAt(i, cero); m.setColorAt(i, c); }
    m.visible = false; return { m, sig: 0, activas: 0, vivas: Array(tope).fill(null) };
  });
  const soltar = (pos, color, { bola = false, vel = [0, 0, 0], tam = 0.05, vida = 0.7, peso = 0 } = {}) => {
    const g = grupos[bola ? 1 : 0], i = g.sig; g.sig = (i + 1) % tope; g.activas = 1; g.m.visible = true;
    g.vivas[i] = { p: pos.clone(), v: vel, tam, vida, total: vida, peso, r: Math.random() * 6 };
    g.m.setColorAt(i, c.set(color)); g.m.instanceColor.needsUpdate = true;
  };
  return {
    soltar,
    estallar(pos, color, n = 16) {
      for (let i = 0; i < n; i++) soltar(pos, i % 3 ? color : "#ffffff", {
        vel: [0, 0, 0].map(() => (Math.random() - 0.5) * 5), tam: 0.05 + Math.random() * 0.06, vida: 0.5 + Math.random() * 0.4, peso: 4,
      });
    },
    limpiar() { for (const g of grupos) { g.vivas.fill(null); for (let i = 0; i < tope; i++) g.m.setMatrixAt(i, cero); g.m.instanceMatrix.needsUpdate = true; g.activas = 0; } },
    mover(dt) {
      for (const g of grupos) {
        if (!g.activas) continue; let n = 0;
        g.vivas.forEach((a, i) => {
          if (!a) return; n++;
          a.vida -= dt; a.v[1] -= a.peso * dt;
          a.p.x += a.v[0] * dt; a.p.y += a.v[1] * dt; a.p.z += a.v[2] * dt;
          o.position.copy(a.p); o.rotation.set(a.r + a.vida * 5, a.r, a.vida * 4); o.scale.setScalar(Math.max(0, a.vida / a.total) * a.tam);
          o.updateMatrix(); g.m.setMatrixAt(i, o.matrix);
          if (a.vida <= 0) g.vivas[i] = null;
        });
        g.m.instanceMatrix.needsUpdate = true; g.activas = n; g.m.visible = n > 0;
      }
    },
  };
}

// Dibuja el circuito de la ronda: aros, trampas, impulsores, obstáculos y la guía de puntos.
import * as T from "./tres.js";
import { AROS, BRAZO, RAYO, META, centroAro, anguloBarrera, estadoLaser } from "./reglas.js";
import { dibujado, fundir, matBrillo, tinta, vaciar } from "./dron.js";
import { crearObstaculo } from "./ambientes.js";

const MARCA = ["#ff5fa8", "#8fd422", "#7ad7ff", "#2fcf9f", "#f2b632", "#ff5a1f", "#f2b632"]; // barreras: un color por ambiente
const base = new T.Matrix4(), vx = new T.Vector3(), vy = new T.Vector3(), vz = new T.Vector3();
const orientar = (o, m) => { o.position.fromArray(m.p); o.quaternion.setFromRotationMatrix(base.makeBasis(vx.fromArray(m.lado), vy.fromArray(m.alto), vz.fromArray(m.t).negate())); };

function crearAro(color, opaco) {
  const g = new T.Group();
  if (!opaco) { g.add(new T.Mesh(new T.TorusGeometry(0.62, 0.05, 8, 36), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 }))); return g; }
  // Los aros brillan solos: se leen igual de noche, sobre la cámara o contra el cielo
  const a = new T.Mesh(new T.TorusGeometry(0.62, 0.06, 10, 40), new T.MeshBasicMaterial({ color })); a.add(new T.Mesh(a.geometry, tinta)); g.add(a);
  for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.TorusGeometry(0.62, 0.067, 8, 6, 0.42), new T.MeshBasicMaterial({ color: "#ffd45e" })); b.rotation.z = i * Math.PI / 3; g.add(b); }
  g.add(new T.Mesh(new T.PlaneGeometry(2.3, 2.3), matBrillo("#ff1a2b", 0.35)));
  return fundir(g, 0.02, { sombra: true });
}

export function crearPista(escena, pi, ambiente) {
  const g = new T.Group(); escena.add(g);
  const aroYa = crearAro("#ff1a2b", true), aroLuego = crearAro("#f2b632", false); g.add(aroYa, aroLuego);
  const fijas = new T.Group(), vivas = []; g.add(fijas);

  pi.obst.forEach((o, i) => { const m = crearObstaculo(ambiente, o.r, i); m.position.fromArray(o.p); fijas.add(m); });
  for (const t of pi.trampas) {
    if (t.tipo === "barrera") {
      const b = new T.Group(); b.add(dibujado(new T.CylinderGeometry(0.11, 0.11, 0.2, 16).rotateX(Math.PI / 2), "#33302b"));
      for (let k = 0; k < 5; k++) { const p = dibujado(new T.BoxGeometry(BRAZO / 5, 0.13, 0.09), k % 2 ? "#16161a" : MARCA[ambiente]); p.position.x = (k + 0.5) * BRAZO / 5; b.add(p); }
      fundir(b, 0.016, { sombra: true }); const eje = new T.Group(); orientar(eje, t); eje.add(b); g.add(eje); vivas.push((seg) => { b.rotation.z = anguloBarrera(t, seg); });
    }
    if (t.tipo === "laser") {
      const e = new T.Group(); orientar(e, t); g.add(e);
      const postes = new T.Group(); orientar(postes, t); fijas.add(postes);
      for (const l of [-1, 1]) { const c = dibujado(new T.SphereGeometry(0.13, 14, 10), "#33302b"), d = new T.Mesh(new T.SphereGeometry(0.075, 10, 8), new T.MeshBasicMaterial({ color: "#ff2a4d" })); c.position.x = l * (RAYO + 0.08); d.position.x = l * RAYO; postes.add(c, d); }
      const geo = new T.CylinderGeometry(1, 1, RAYO * 2, 10).rotateZ(Math.PI / 2);
      const halo = new T.Mesh(geo, new T.MeshBasicMaterial({ color: "#ff2a4d", transparent: true, opacity: 0.4, depthWrite: false })), nucleo = new T.Mesh(geo, new T.MeshBasicMaterial({ color: "#ffffff" })); e.add(halo, nucleo);
      vivas.push((seg) => { const x = estadoLaser(t, seg); nucleo.visible = x === "si"; halo.visible = x === "si" || (x === "aviso" && Math.floor(seg * 12) % 2 === 0); const w = x === "si" ? 0.05 + Math.sin(seg * 40) * 0.008 : 0.012; halo.scale.set(1, w, w); nucleo.scale.set(1, 0.018, 0.018); });
    }
    if (t.tipo === "impulsor") {
      const eje = new T.Group(), v = new T.Group(); orientar(eje, t); eje.add(v); g.add(eje);
      for (let k = 0; k < 8; k++) { const f = new T.Mesh(new T.ConeGeometry(0.1, 0.3, 3).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: k % 2 ? "#ffffff" : "#17e07a" })), a = k * Math.PI / 4; f.position.set(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0); v.add(f); }
      fundir(v, 0.016); vivas.push((seg) => { v.rotation.z = seg * 1.6; v.position.z = -((seg * 0.9) % 0.24); });
    }
  }
  fundir(fijas, 0.02, { sombra: true });

  const N = 20, puntos = new T.InstancedMesh(new T.SphereGeometry(0.035, 8, 6), new T.MeshBasicMaterial({ color: "#f2b632" }), N), o = new T.Object3D();
  puntos.frustumCulled = false; g.add(puntos);
  const deAro = (m, i, seg) => { orientar(m, pi.aros[i % AROS]); m.position.fromArray(centroAro(pi, i, seg)); };
  return {
    pi, aroYa,
    mover(seg, hechos, corre, quieto) {
      aroYa.visible = puntos.visible = corre; aroLuego.visible = corre && hechos + 1 < META;
      deAro(aroYa, hechos, seg); deAro(aroLuego, hechos + 1, seg);
      if (!quieto) aroYa.scale.setScalar(1 + Math.sin(seg * 6) * 0.03);
      for (const f of vivas) f(seg);
      if (corre) {
        const fase = quieto ? 0 : (seg * 1.4) % 1;
        for (let i = 0; i < N; i++) { const u = (hechos - 0.4 + (i + fase) / N * 2) / AROS; o.position.fromArray(pi.en(u)); o.scale.setScalar(1.25 - i / N); o.updateMatrix(); puntos.setMatrixAt(i, o.matrix); }
        puntos.instanceMatrix.needsUpdate = true;
      }
    },
    soltar() { vaciar(g); },
  };
}

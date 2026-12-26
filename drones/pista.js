// El circuito cerrado: cinta en el piso con bordes de luz, los diez aros sobre su base y unas pocas trampas.
import * as T from "./tres.js";
import { AROS, BRAZO, RAYO, META, centroAro, anguloBarrera, estadoLaser } from "./reglas.js";
import { dibujado, fundir, matBrillo, vaciar } from "./dron.js";
import { PISO } from "./ambientes.js";

const base = new T.Matrix4(), vx = new T.Vector3(), vy = new T.Vector3(), vz = new T.Vector3();
const orientar = (o, m) => { o.position.fromArray(m.p); o.quaternion.setFromRotationMatrix(base.makeBasis(vx.fromArray(m.lado), vy.fromArray(m.alto), vz.fromArray(m.t).negate())); };
const plano = (geo, color, mas = {}) => new T.Mesh(geo, new T.MeshBasicMaterial({ color, ...mas }));

// Tira pegada al piso entre dos distancias del centro de la pista
function cinta(pi, a, b, y, mat) {
  const N = 140, pos = [], ind = [];
  for (let i = 0; i <= N; i++) { const m = pi.marco(i / N), l = Math.hypot(m.lado[0], m.lado[2]) || 1; for (const k of [a, b]) pos.push(m.p[0] + m.lado[0] / l * k, y, m.p[2] + m.lado[2] / l * k); if (i < N) ind.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); return new T.Mesh(g, mat);
}

export function crearPista(escena, pi) {
  const g = new T.Group(); escena.add(g); const fijas = new T.Group(), vivas = [], carrera = pi.juego === "carrera"; g.add(fijas);
  if (carrera) {
    const dos = { side: T.DoubleSide };
    g.add(cinta(pi, -1.05, 1.05, PISO + 0.004, new T.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.42, depthWrite: false, ...dos })));
    fijas.add(cinta(pi, -1.1, -1.04, PISO + 0.014, new T.MeshBasicMaterial({ color: "#d9121f", ...dos })), cinta(pi, 1.04, 1.1, PISO + 0.014, new T.MeshBasicMaterial({ color: "#c9952a", ...dos })));
    const s = pi.salida, meta = new T.Group(); for (let i = 0; i < 12; i++) for (let k = 0; k < 2; k++) { const q = plano(new T.PlaneGeometry(0.17, 0.17).rotateX(-Math.PI / 2), (i + k) % 2 ? "#e9e4d8" : "#0c0c0e"); q.position.set((i - 5.5) * 0.17, 0, k * 0.17); meta.add(q); }
    meta.position.set(s.p[0], PISO + 0.018, s.p[2]); meta.rotation.y = Math.atan2(-s.t[0], -s.t[2]); fijas.add(meta);
  }
  const aro = new T.TorusGeometry(0.62, 0.018, 8, 44), pie = (p, m = fijas) => { const h = Math.max(0.05, p[1] - 0.62 - PISO), t = dibujado(new T.CylinderGeometry(0.022, 0.022, h, 8), "#3a3a42"), b = dibujado(new T.CylinderGeometry(0.17, 0.2, 0.05, 18), "#1c1c21"); t.position.set(p[0], PISO + h / 2, p[2]); b.position.set(p[0], PISO + 0.025, p[2]); m.add(t, b); return t; };
  const moviles = [];
  if (carrera) pi.aros.forEach((a, i) => {
    if (a.mueve) { const m = dibujado(aro, "#5c5c66"); orientar(m, a); m.castShadow = true; g.add(m); moviles.push([m, i]); return; }
    const m = dibujado(aro.clone(), "#5c5c66"); orientar(m, a); fijas.add(m); pie(a.p);
  });
  // El aro que toca: encendido en rojo. El siguiente: dorado y fino
  const aroYa = plano(new T.TorusGeometry(0.62, 0.05, 10, 44), "#ff2434"), aroLuego = plano(new T.TorusGeometry(0.62, 0.04, 8, 40), "#f2b632"), halo = new T.Mesh(new T.PlaneGeometry(2.1, 2.1), matBrillo("#ff1a2b", 0.22)); aroYa.add(halo); g.add(aroYa, aroLuego);

  for (const o of pi.obst) { const e = dibujado(new T.SphereGeometry(o.r, 28, 18), "#2a2a30"), b = plano(new T.TorusGeometry(o.r * 1.01, 0.014, 6, 40).rotateX(Math.PI / 2), "#f2b632"); e.position.fromArray(o.p); b.position.fromArray(o.p); fijas.add(e, b); pie([o.p[0], o.p[1] - o.r + 0.62, o.p[2]]); }
  for (const t of pi.trampas) {
    const eje = new T.Group(); orientar(eje, t);
    if (t.tipo === "barrera") {
      const b = new T.Group(), c = dibujado(new T.CylinderGeometry(0.09, 0.09, 0.16, 18).rotateX(Math.PI / 2), "#2a2a30"), v = dibujado(new T.BoxGeometry(BRAZO, 0.09, 0.07), "#c9952a"), l = plano(new T.BoxGeometry(BRAZO * 0.96, 0.03, 0.08), "#ff2434"); v.position.x = l.position.x = BRAZO / 2; b.add(c, v, l); fundir(b, { sombra: true });
      eje.add(b); g.add(eje); pie([t.p[0], t.p[1] + 0.55, t.p[2]]); vivas.push((seg) => { b.rotation.z = anguloBarrera(t, seg); });
    }
    if (t.tipo === "laser") {
      g.add(eje); for (const l of [-1, 1]) { const q = t.p.map((x, i) => x + t.lado[i] * l * (RAYO + 0.06)), c = dibujado(new T.CylinderGeometry(0.06, 0.06, 0.34, 14), "#2a2a30"); c.position.fromArray(q); fijas.add(c); pie([q[0], q[1] + 0.46, q[2]]); }
      const geo = new T.CylinderGeometry(1, 1, RAYO * 2, 10).rotateZ(Math.PI / 2), nube = plano(geo, "#ff2a3d", { transparent: true, opacity: 0.35, depthWrite: false }), nucleo = plano(geo, "#ffd9dc"); eje.add(nube, nucleo);
      vivas.push((seg) => { const x = estadoLaser(t, seg); nucleo.visible = x === "si"; nube.visible = x !== "no"; const w = x === "si" ? 0.04 : 0.008; nube.scale.set(1, w, w); nucleo.scale.set(1, 0.012, 0.012); });
    }
    if (t.tipo === "impulsor") { const a = plano(new T.TorusGeometry(0.55, 0.03, 8, 40), "#2fd08a"), b = plano(new T.TorusGeometry(0.43, 0.014, 6, 36), "#2fd08a"); eje.add(a, b); fijas.add(eje); pie([t.p[0], t.p[1] + 0.07, t.p[2]]); }
  }
  fundir(fijas, { sombra: true });

  const deAro = (m, i, seg) => { orientar(m, pi.aros[i % AROS]); m.position.fromArray(centroAro(pi, i, seg)); };
  return {
    pi, aroYa,
    mover(seg, hechos, corre) {
      aroYa.visible = corre; aroLuego.visible = corre && carrera && hechos + 1 < META; deAro(aroYa, hechos, seg); deAro(aroLuego, hechos + 1, seg);
      for (const [m, i] of moviles) m.position.fromArray(centroAro(pi, i, seg)); for (const f of vivas) f(seg);
    },
    soltar() { vaciar(g); },
  };
}

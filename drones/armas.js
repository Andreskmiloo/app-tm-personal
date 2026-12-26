// Las armas de Batalla. Cada celular simula todos los disparos, pero solo decide los golpes que recibe él
// (y los de los rivales del juego); el golpe viaja luego por la red. Así nadie discute quién le dio a quién.
import * as T from "./tres.js";
import { ARMAS, caminoPrisma, lejosDelCamino } from "./reglas.js";
import { dibujado, tinta, fundir, vaciar } from "./dron.js";

const PULSO = 0, PRISMA = 1, BURBUJA = 2, VORTICE = 3, BUMERAN = 4;
const geoPulso = new T.CapsuleGeometry(0.04, 0.24, 4, 8).rotateX(Math.PI / 2), geoBola = new T.SphereGeometry(1, 20, 14), geoRayo = new T.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2);
const ARRIBA = new T.Vector3(0, 1, 0), tmp = new T.Vector3(), d = new T.Vector3();
const vidrio = (color, o) => new T.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false });

export function crearArmas(escena, chispas) {
  const vivos = [], grupo = new T.Group(); escena.add(grupo);
  const quitar = (s) => { s.m.removeFromParent(); s.m.traverse((x) => { x.geometry && x.geometry !== geoPulso && x.geometry !== geoBola && x.geometry !== geoRayo && x.geometry.dispose(); if (x.material && !x.material.userData.tinta && !x.material.vertexColors) x.material.dispose(); }); };

  function lanzar(arma, de, desde, hacia, color, obst, cuantos = 1) {
    const a = ARMAS[arma], dir = hacia.clone().normalize(), nuevo = (m, extra) => { grupo.add(m); vivos.push({ arma, de, m, color, v: dir.clone().multiplyScalar(a.vel), t: 0, dados: new Set(), ...extra }); };
    if (arma === PULSO) {
      const lado = d.crossVectors(dir, ARRIBA).normalize();
      for (let i = 0; i < cuantos; i++) { const m = new T.Mesh(geoPulso, new T.MeshBasicMaterial({ color })); m.add(new T.Mesh(geoPulso, tinta)); m.position.copy(desde).addScaledVector(lado, cuantos > 1 ? (i - 0.5) * 0.24 : 0); m.lookAt(tmp.copy(m.position).add(dir)); nuevo(m); }
    }
    if (arma === PRISMA) {
      const camino = caminoPrisma(desde.toArray(), dir.toArray(), obst), g = new T.Group();
      camino.slice(1).forEach((b, i) => { const c = ["#ff2a4d", "#ffd21f", "#17c96b", "#2fa8f0"][i % 4]; for (const [w, mat] of [[0.05, vidrio(c, 0.55)], [0.018, new T.MeshBasicMaterial({ color: "#ffffff" })]]) { const m = new T.Mesh(geoRayo, mat); m.position.fromArray(camino[i]); tmp.fromArray(b); m.lookAt(tmp); m.scale.set(w, w, tmp.distanceTo(m.position)); g.add(m); } chispas.estallar(tmp.fromArray(b), c, 4); });
      nuevo(g, { camino });
    }
    if (arma === BURBUJA) { const m = new T.Mesh(geoBola, vidrio("#8fe3ff", 0.6)); m.add(new T.Mesh(geoBola, new T.MeshBasicMaterial({ color: "#ffffff" }))); m.children[0].scale.setScalar(0.4); m.scale.setScalar(0.1); m.position.copy(desde); nuevo(m); }
    if (arma === VORTICE) { const g = new T.Group(), n = new T.Mesh(geoBola, new T.MeshBasicMaterial({ color: "#17130d" })); n.scale.setScalar(0.12); g.add(n); for (let i = 0; i < 3; i++) { const r = new T.Mesh(new T.TorusGeometry(0.26 + i * 0.16, 0.035, 6, 26, 4.4), vidrio(["#7a35d6", "#ff5fa8", "#2fa8f0"][i], 0.85)); r.rotation.x = Math.PI / 2 + i * 0.25; g.add(r); } g.position.copy(desde); g.scale.setScalar(0.4); nuevo(g); }
    if (arma === BUMERAN) { const g = new T.Group(); for (const s of [-1, 1]) { const p = dibujado(new T.BoxGeometry(0.3, 0.05, 0.09), s < 0 ? color : "#ffffff"); p.position.set(0.09, 0, s * 0.1); p.rotation.y = s * 0.85; g.add(p); } fundir(g, 0.014); g.position.copy(desde); nuevo(g, { casa: desde.clone() }); }
  }

  // blancos: [{ id, pos, vel, radio, mio, listo }]; "mio" = este celular decide sus golpes. alDar(blanco, de, arma)
  function mover(dt, blancos, obst, alDar) {
    for (let i = vivos.length - 1; i >= 0; i--) {
      const s = vivos[i], p = s.m.position; s.t += dt; let fin = false;
      // Los rivales del juego no se pelean entre ellos; nadie se pega a sí mismo
      const pega = (b, cerca, marca = "") => { if (b.id === s.de || !b.listo || s.dados.has(b.id + marca) || (b.bot && s.de !== "yo") || !cerca) return false; s.dados.add(b.id + marca); if (b.mio) alDar(b, s.de, s.arma); return true; };
      if (s.arma === PULSO) {
        p.addScaledVector(s.v, dt); fin = s.t > 1.2;
        if (obst.some((o) => tmp.fromArray(o.p).distanceTo(p) < o.r)) { chispas.estallar(p, "#ffffff", 4); fin = true; }
        else if (blancos.some((b) => pega(b, b.pos.distanceTo(p) < b.radio + 0.2))) { chispas.estallar(p, s.color, 6); fin = true; }
      } else if (s.arma === PRISMA) {
        if (s.t < 0.13) for (const b of blancos) if (pega(b, lejosDelCamino(b.pos.toArray(), s.camino) < b.radio + 0.1)) chispas.estallar(b.pos, "#ff2a4d", 8);
        s.m.children.forEach((m, k) => { const w = (k % 2 ? 0.018 : 0.05) * Math.max(0, 1 - s.t / 0.32); m.scale.x = m.scale.y = w; }); fin = s.t > 0.32;
      } else if (s.arma === BURBUJA) {
        if (!s.abre) {
          s.v.y -= 2.4 * dt; p.addScaledVector(s.v, dt); s.m.scale.setScalar(0.1 + Math.sin(s.t * 18) * 0.012);
          if (s.t > 1.15 || obst.some((o) => tmp.fromArray(o.p).distanceTo(p) < o.r + 0.1) || blancos.some((b) => b.id !== s.de && b.listo && !(b.bot && s.de !== "yo") && b.pos.distanceTo(p) < b.radio + 0.55)) { s.abre = s.t; chispas.estallar(p, "#8fe3ff", 14); }
        } else { const k = s.t - s.abre; s.m.scale.setScalar(Math.min(1.3, 0.1 + k * 7)); s.m.material.opacity = 0.5 * (1 - k / 0.5); s.m.children[0].visible = false; for (const b of blancos) pega(b, b.pos.distanceTo(p) < 1.3); fin = k > 0.5; }
      } else if (s.arma === VORTICE) {
        s.m.rotation.y -= dt * 11;
        if (!s.abre) { p.addScaledVector(s.v, dt); if (s.t > 0.85 || obst.some((o) => tmp.fromArray(o.p).distanceTo(p) < o.r + 0.2) || blancos.some((b) => b.id !== s.de && b.listo && b.pos.distanceTo(p) < 0.9)) s.abre = s.t; }
        else {
          const k = s.t - s.abre; s.m.scale.setScalar(Math.min(1.5, 0.4 + k * 4) * Math.min(1, (2.3 - k) * 4));
          for (const b of blancos) {
            if (b.id === s.de || !b.mio || !b.listo || (b.bot && s.de !== "yo")) continue; const l = d.subVectors(p, b.pos).length();
            if (l < 3) b.vel.addScaledVector(d, dt * 26 * (1 - l / 3.4) / Math.max(l, 0.35));
          }
          for (const b of blancos) pega(b, b.pos.distanceTo(p) < b.radio + 0.32); fin = k > 2.25;
          if (Math.random() < 0.5) { d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2.4); chispas.soltar(tmp.copy(p).add(d), "#ff5fa8", { bola: true, vel: d.multiplyScalar(-2.2).toArray(), tam: 0.05, vida: 0.42 }); }
        }
      } else if (s.arma === BUMERAN) {
        const vuelve = s.t > 0.75; if (vuelve) { s.v.lerp(d.subVectors(s.casa, p).setLength(10), Math.min(1, dt * 7)); }
        p.addScaledVector(s.v, dt); s.m.rotation.y += dt * 24; for (const b of blancos) if (pega(b, b.pos.distanceTo(p) < b.radio + 0.24, vuelve ? "v" : "i")) chispas.estallar(p, s.color, 6);
        fin = s.t > 2.4 || (vuelve && p.distanceTo(s.casa) < 0.35);
      }
      if (fin) { quitar(s); vivos.splice(i, 1); }
    }
  }
  return { lanzar, mover, vivos, limpiar() { vivos.splice(0).forEach(quitar); }, soltar() { this.limpiar(); vaciar(grupo); } };
}

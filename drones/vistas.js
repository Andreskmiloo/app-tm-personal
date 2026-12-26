// Las cuatro vistas. "Tu lugar" pone el ojo donde está el jugador; las otras siguen al dron.
import * as T from "./tres.js";
import { PISO } from "./ambientes.js";

export const VISTAS = [["lugar", "Tu lugar"], ["persecucion", "Persecución"], ["dron", "Desde el dron"], ["arriba", "Desde arriba"]];
export const nombreVista = (v) => VISTAS.find(([k]) => k === v)?.[1] ?? "";
export const siguienteVista = (v) => VISTAS[(VISTAS.findIndex(([k]) => k === v) + 1) % VISTAS.length][0];

const meta = new T.Vector3(), mira = new T.Vector3(), miraSuave = new T.Vector3(), d = new T.Vector3(), q = new T.Quaternion(), eu = new T.Euler();
let abre = 0;
// nave: { pos, vel, giro, alza, rollo, escala, turbo }. "corte" es true al estrenar vista: sin transición
export function colocarOjo(vista, ojo, nave, dt, obst, corte) {
  const s = Math.sin(nave.giro), c = Math.cos(nave.giro), k = corte ? 1 : 1 - Math.exp(-dt * 7);
  if (vista === "persecucion") {
    const lejos = 0.95 + nave.escala * 1.3;
    meta.set(nave.pos.x + s * lejos, nave.pos.y + 0.28 + nave.escala * 0.45 - Math.sin(nave.alza) * lejos * 0.6, nave.pos.z + c * lejos);
    for (const o of obst) { d.fromArray(o.p); const f = o.r + 0.18 - d.distanceTo(meta); if (f > 0) meta.addScaledVector(d.subVectors(meta, d).normalize(), f); }
    meta.y = Math.max(PISO + 0.18, meta.y); ojo.position.lerp(meta, k);
    mira.set(nave.pos.x - s * 1.6, nave.pos.y + Math.sin(nave.alza) * 1.2, nave.pos.z - c * 1.6); if (corte) miraSuave.copy(mira); else miraSuave.lerp(mira, 1 - Math.exp(-dt * 11)); ojo.up.set(0, 1, 0); ojo.lookAt(miraSuave);
    ojo.rotateZ(nave.rollo * 0.12);
  } else if (vista === "dron") {
    ojo.position.set(nave.pos.x - s * 0.1, nave.pos.y + 0.03, nave.pos.z - c * 0.1);
    q.setFromEuler(eu.set(nave.alza * 0.8, nave.giro, nave.rollo * 0.45, "YXZ")); if (corte) ojo.quaternion.copy(q); else ojo.quaternion.slerp(q, 1 - Math.exp(-dt * 16));
  } else if (vista === "arriba") {
    const alto = ojo.aspect < 1 ? 9.5 : 7.5; // la imagen vertical necesita más altura para ver lo mismo de ancho
    meta.set(nave.pos.x * 0.8, alto, nave.pos.z * 0.8 - 1.2 + alto * 0.32); ojo.position.lerp(meta, corte ? 1 : 1 - Math.exp(-dt * 4)); q.setFromEuler(eu.set(-1.26, 0, 0, "YXZ")); ojo.quaternion.copy(q);
  }
}
const ANGULO = { lugar: [68, 54], persecucion: [74, 62], dron: [96, 80], arriba: [60, 50] };
// Lente: en "Tu lugar" con cámara iguala el ángulo de la imagen real; en las otras se abre un poco con el turbo
export function ajustarLente(vista, ojo, video, gradosLente, turbo, dt) {
  abre += ((turbo && vista !== "lugar" && vista !== "arriba" ? 9 : 0) - abre) * Math.min(1, dt * 6);
  let fov = ANGULO[vista][ojo.aspect < 1 ? 0 : 1] + abre;
  if (vista === "lugar" && video?.videoWidth) {
    const w = video.videoWidth, h = video.videoHeight, foco = Math.max(w, h) / 2 / Math.tan(gradosLente * Math.PI / 360), alto = innerHeight / Math.max(innerWidth / w, innerHeight / h);
    fov = 2 * Math.atan(alto / 2 / foco) * 180 / Math.PI;
  }
  if (Math.abs(fov - ojo.fov) > 0.05) { ojo.fov = fov; ojo.updateProjectionMatrix(); }
}

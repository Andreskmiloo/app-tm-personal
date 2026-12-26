// El juego: une cámara, pista, controles, vistas, armas, rivales y marcador.
import * as T from "./tres.js";
import {
  COLORES, PUNTOS, ARMAS, AROS, META, VUELTAS, BONO_META, DURA_JUEGO, JUEGOS, AMBIENTES, TAMANOS, limpiarDiseno, rendimiento, ronda, semilla,
  pista, guiaSegura, centroAro, toca, cruza, lugar, azar, ordenar, leerJugador, acordar, tuercasPorRonda,
} from "./reglas.js";
import { crearDron, crearParticulas, dibujado, fundir, matBrillo } from "./dron.js";
import { PISO, crearAmbiente } from "./ambientes.js";
import { crearPista } from "./pista.js";
import { crearArmas } from "./armas.js";
import { mando, sensor, leer, desvio, arrastre, escuchar, centrarSensor, soltarTodo, preparar, curva } from "./controles.js";
import { VISTAS, nombreVista, siguienteVista, colocarOjo, ajustarLente } from "./vistas.js";
import { abrirTaller, diseno, garaje, preferencias, guardar, ganar } from "./taller.js";
import * as son from "./sonido.js";
import * as red from "./red.js";

const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const entre = (v, a, b) => Math.min(b, Math.max(a, v));
const vuelta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ARRIBA = V(0, 1, 0), quieto = matchMedia("(prefers-reduced-motion: reduce)").matches, { nota, acorde } = son;
const memoria = {
  poner(k, v) { try { sessionStorage.setItem(k, v); } catch { /* */ } },
  sacar(k) { try { const v = sessionStorage.getItem(k); sessionStorage.removeItem(k); return v; } catch { return null; } },
};

// ---------- Pintor: baja la resolución solo si el celular no da ----------
const pintor = new T.WebGLRenderer({ canvas: $("lienzo"), alpha: true, antialias: true, powerPreference: "high-performance" });
pintor.autoClear = false;
const DPR = [2, 1.6, 1.3, 1].map((x) => Math.min(x, devicePixelRatio || 1)).filter((x, i, l) => l.indexOf(x) === i);
const calidad = { nivel: 0, suma: 0, n: 0, calma: 0 };
function medir() { pintor.setPixelRatio(DPR[Math.min(calidad.nivel, DPR.length - 1)]); pintor.setSize(innerWidth, innerHeight, false); ojo.aspect = innerWidth / innerHeight; ojo.updateProjectionMatrix(); }
function vigilar(ms) { // cada 60 cuadros: si el promedio pasa de 22 ms, un escalón menos
  if (ms > 250) return; calidad.suma += ms; if (++calidad.n < 60) return;
  const m = calidad.suma / calidad.n; calidad.n = calidad.suma = 0;
  if (calidad.calma-- > 0) return;
  // Si bajar no sirvió, el tope no es el dibujo sino el modo de bajo consumo (30 cuadros): se devuelve la calidad
  if (calidad.antes && m > calidad.antes * 0.93 && m < 36) { calidad.nivel = 0; calidad.calma = 1e9; calidad.antes = 0; medir(); aligerar(); return; }
  calidad.antes = 0;
  if (m > 22 && calidad.nivel < DPR.length + 1) { calidad.antes = m; calidad.nivel++; calidad.calma = 1; medir(); aligerar(); }
}
const aligerar = () => { if (j) for (const a of Object.values(j.ambs)) { a.sol.castShadow = calidad.nivel < 2; } };

// Sombras duras y reflejos rojos y dorados para el metal de los drones
pintor.shadowMap.enabled = true; pintor.shadowMap.type = T.PCFShadowMap;
const reflejos = (() => {
  const e = new T.Scene(), g = new T.PMREMGenerator(pintor); e.background = new T.Color("#08080b");
  for (const [x, y, z, an, al, c, f] of [[0, 6, 0, 6, 2, "#ffffff", 5], [-6, 1.5, 0, 1.5, 8, "#ff1a2b", 5], [6, 1.5, 1, 1.5, 8, "#ffb52e", 5], [0, 1, 7, 8, 0.8, "#fff1d0", 4]]) { const m = new T.Mesh(new T.BoxGeometry(an, 0.3, al), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(f) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateX(Math.PI / 2); e.add(m); }
  const t = g.fromScene(e, 0.02).texture; g.dispose(); return t;
})();
const taller = new T.Scene(), ojoTaller = new T.PerspectiveCamera(32, 1, 0.1, 30), base = new T.Group(); taller.add(base); taller.environment = reflejos;
{
  const foco = new T.SpotLight("#ffe2b0", 90, 14, 0.5, 0.35), rojo = new T.DirectionalLight("#ff1a2b", 3.2), oro = new T.DirectionalLight("#ffb52e", 1.6); foco.position.set(1.8, 5, 2.4); foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); foco.shadow.bias = -0.002; rojo.position.set(-4, 1.6, -3); oro.position.set(4, 1, -3); taller.add(foco, rojo, oro, new T.HemisphereLight("#b9bfd6", "#1a0508", 0.5));
  const plato = new T.Group(), a = dibujado(new T.CylinderGeometry(0.86, 0.92, 0.1, 48), "#141418"), aro = new T.Mesh(new T.TorusGeometry(0.87, 0.02, 8, 64).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: "#f2b632" })), disco = new T.Mesh(new T.CircleGeometry(0.85, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: "#1b1b20", metalness: 0.5, roughness: 0.45 }));
  a.position.y = -0.4; aro.position.y = -0.35; disco.position.y = -0.348; disco.receiveShadow = true; plato.add(a, aro); base.add(fundir(plato), disco);
  const n = new T.Mesh(new T.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), matBrillo("#d9121f", 0.8)); n.position.y = -0.47; taller.add(n);
}
let muestra = null, giroMuestra = 0.55, arrastrando = false;
// En el taller el dron se ve siempre del mismo alto; el tamaño solo se insinúa
const mostrar = (d) => { muestra?.soltar(); muestra = crearDron(d); muestra.grupo.scale.setScalar([0.72, 0.88, 1.04][d.tamano]); base.add(muestra.grupo); };

const mundo = new T.Scene(); mundo.environment = reflejos; mundo.environmentIntensity = 0.7;
const ojo = new T.PerspectiveCamera(60, 1, 0.04, 80), chispas = crearParticulas(mundo, 150), armas = crearArmas(mundo, chispas);
const capsula = new T.Group(); mundo.add(capsula); capsula.visible = false; // en batalla: recarga y repara
{
  const p = [[0.14, 0.3, "#2fcf9f", 0], [0.06, 0.07, "#ffffff", 0.185]].map(([r, h, c, y]) => { const m = dibujado(new T.CylinderGeometry(r, r, h, 18), c); m.position.y = y; return m; });
  capsula.add(...p, dibujado(new T.CylinderGeometry(0.147, 0.147, 0.09, 18), "#ffffff")); fundir(capsula);
}
const jaula = (() => { const m = new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshBasicMaterial({ color: "#8fe3ff", transparent: true, opacity: 0.38, depthWrite: false })); return () => { const c = m.clone(); mundo.add(c); c.visible = false; return c; }; })();
const geoSombra = new T.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
const crearSombra = () => { const s = new T.Mesh(geoSombra, new T.MeshBasicMaterial({ color: "#000", transparent: true, depthWrite: false })); mundo.add(s); return s; };
const ponerSombra = (s, p, escala) => { const h = p.y - PISO; s.position.set(p.x, PISO + 0.01, p.z); s.scale.setScalar(escala * (0.8 + h * 0.2)); s.material.opacity = entre(0.42 - h * 0.08, 0.1, 0.42); };

// ---------- Permisos y cámara ----------
let permisos = null, imagen = null, despierto = null; const dado = { camera: false, motion: false };
const mirarPermisos = async () => { if (permisos?.state) for (const k in dado) dado[k] = (await permisos.state(k)) === "granted"; };
window.claude?.use?.("permissions").then((p) => { permisos = p; return mirarPermisos(); }).catch(() => {});
const pedirSensor = () => { // iPhone exige pedirlo dentro del toque
  const D = window.DeviceOrientationEvent; if (typeof D?.requestPermission !== "function") return Promise.resolve();
  return D.requestPermission().catch(() => {});
};
// Primero autoriza Claude y luego el navegador. Si Claude acepta, la página se recarga: dejamos la nota para seguir
async function pedirPermisos(...cuales) {
  const faltan = cuales.filter((k) => !dado[k]); if (!permisos?.request || !faltan.length) return;
  memoria.poner("enjambre.volver", "1");
  try { await permisos.request(faltan); await mirarPermisos(); } catch { /* lo dirá el navegador, o se vuela sin eso */ }
  memoria.sacar("enjambre.volver");
}
async function pedirCamara() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin cámara");
  imagen = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  $("video").srcObject = imagen; await $("video").play().catch(() => {});
}
function soltarCamara() { imagen?.getTracks().forEach((t) => t.stop()); imagen = null; $("video").srcObject = null; $("video").hidden = true; }

// ---------- Partida ----------
let j = null; // todo lo de la partida en curso; null en el taller
const rivales = new Map(), mirada = { q: new T.Quaternion(), giro: 0, alza: 0 };
const enCarrera = () => j.juego === "carrera", vibrar = (ms) => { if (preferencias.vibrar) try { navigator.vibrate?.(ms); } catch { /* */ } };
const color = (d, k) => COLORES[d[k]][1], tres = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
function avisar(t, ms = 1600) { const a = $("aviso"); a.textContent = t; a.classList.add("si"); clearTimeout(avisar.t); avisar.t = setTimeout(() => a.classList.remove("si"), ms); }
const nombreDe = (r) => r?.d.nombre || "un dron";

// ---- Rivales: jugadores de la sala o del propio juego
function crearRival(id, d, extra) {
  const dron = crearDron(d), et = document.createElement("span"); mundo.add(dron.grupo); et.textContent = d.nombre || "Sin nombre"; $("etiquetas").append(et);
  const r = { id, d, dron, et, sombra: crearSombra(), jaula: jaula(), t: TAMANOS[d.tamano], pos: V(0, 0.5, -6), vel: V(), meta3: V(), giro: 0, giroMeta: 0, puntos: 0, aros: 0, meta: 0, fuera: false, escudos: 3, caido: 0, preso: 0, visto: 0, estela: 0, ...extra };
  rivales.set(id, r); return r;
}
function quitarRival(id) { const r = rivales.get(id); if (!r) return; r.dron.soltar(); r.et.remove(); for (const m of [r.sombra, r.jaula]) { m.removeFromParent(); } r.sombra.material.dispose(); rivales.delete(id); }
function ponerBots() {
  [["Chispa", 7], ["Tornillo", 31]].forEach(([nombre, s], i) => {
    const r = azar(s), al = (n) => Math.floor(r() * n), d = limpiarDiseno({ nombre, tamano: i, forma: [2, 3][i], cuerpo: [10, 13][i], detalle: [11, 12][i], luces: [9, 0][i], patron: 1, cara: [1, 3][i], accesorio: [1, 4][i], helices: al(3), arma: [2, 4][i] });
    crearRival("bot" + i, d, { bot: true, u: 0, paseo: i * 40, ritmo: [1.75, 2.15][i], tiro: 4 + i * 2, freno: 0, hecha: -1, lado: [-0.22, 0.24][i] });
  });
}
const mudos = new Map(); // quien dejó de mandar datos: se quita hasta que vuelva a hablar
function alCambiarSala(lista) {
  if (!j) return;
  const ids = new Set(lista.map((p) => p.id)), partidas = [];
  for (const id of [...rivales.keys()]) if (!ids.has(id)) { avisar(`Salió ${nombreDe(rivales.get(id))}`); quitarRival(id); }
  for (const { id, datos } of lista) {
    const p = leerJugador(datos); if (!p) continue; partidas.push(p);
    let r = rivales.get(id); if (mudos.get(id) === datos || r?.datos === datos) continue; mudos.delete(id); // nada nuevo de este jugador
    const clave = JSON.stringify(p.diseno) ?? "";
    if (r && r.clave !== clave) { quitarRival(id); r = null; }
    if (!r) {
      if (rivales.size >= 9) continue; // más drones no caben en la arena ni en el celular
      r = crearRival(id, limpiarDiseno(p.diseno), { clave, tiroN: p.tiro.n, golpeN: p.golpe.n }); r.pos.fromArray(p.pos); r.giro = p.giro; avisar(`Entró ${nombreDe(r)}`);
    }
    r.datos = datos; r.meta3.fromArray(p.pos); r.vel.fromArray(p.vel); r.giroMeta = p.giro; r.visto = 0; r.escudos = p.escudos; r.preso = p.preso ? 0.4 : 0;
    r.misma = p.ronda === j.ronda.n && p.t0 === j.t0; r.puntos = r.misma ? p.puntos : 0; r.aros = r.misma ? p.aros : 0; r.meta = r.misma ? p.meta : 0; r.fuera = r.misma && p.fuera;
    if (p.tiro.n !== r.tiroN) { r.tiroN = p.tiro.n; if (r.misma && !enCarrera() && p.tiro.desde && p.tiro.hacia) disparoDe(r, V(...p.tiro.desde), V(...p.tiro.hacia), p.tiro.arma, p.tiro.pulsos); }
    if (p.golpe.n !== r.golpeN) { r.golpeN = p.golpe.n; if (r.misma && p.golpe.de === red.miId()) acierto(r, p.golpe.derribo); }
  }
  const manda = acordar(j, partidas, Date.now());
  if (manda !== j) { // entró a una partida que ya estaba andando
    if (manda.juego !== j.juego || manda.ambiente !== j.ambiente) avisar(`Aquí se juega ${manda.juego} en ${AMBIENTES[manda.ambiente]}`, 3500);
    j.t0 = manda.t0; j.ronda = { n: -1, fase: "listos", seg: -4 }; j.juego = manda.juego; if (manda.ambiente !== j.ambiente) { j.ambiente = manda.ambiente; soltarAmbientes(); }
    ponerAmbiente();
  }
}

// ---- Ambiente: ligero sobre la cámara, completo en las vistas 3D. Se arma una vez y luego solo se prende o apaga
function ponerAmbiente() {
  const conVideo = !!imagen && preferencias.vista === "lugar", k = conVideo ? "ligero" : "completo";
  j.ambs[k] ??= crearAmbiente(mundo, j.ambiente, conVideo); j.amb = j.ambs[k];
  for (const x in j.ambs) j.ambs[x].grupo.visible = x === k;
  $("video").hidden = !conVideo; mundo.background = conVideo ? null : new T.Color(j.amb.cielo); mundo.fog = conVideo ? null : new T.Fog(j.amb.cielo, 18, 60); j.conVideo = conVideo; aligerar();
}
const soltarAmbientes = () => { for (const k in j.ambs) j.ambs[k].soltar(); j.ambs = {}; };
function ponerPista(sem, juego) {
  j.pista?.soltar(); const pi = pista(sem, juego); if (juego === "practica") pi.trampas = pi.obst = [];
  j.pi = pi; j.pista = crearPista(mundo, pi, j.ambiente);
}

// ---- Vista
function cambiarVista(v) {
  preferencias.vista = v; guardar("preferencias", preferencias); if (!j) return;
  if (v === "lugar") { // que al volver el dron quede al frente, sin salir disparado
    const g = Math.atan2(-j.pos.x, -j.pos.z), a = Math.asin(entre(j.pos.y / (j.pos.length() || 1), -1, 1)); j.lejos = entre(j.pos.length(), 1.5, 12); mirada.giro = g; mirada.alza = a; j.ajuste = sensor.hay ? g - sensor.giro : 0; mirada.q.setFromEuler(eu.set(a, g, 0, "YXZ"));
  }
  j.corte = true; j.alza = 0; centrarSensor(); arrastre(); ponerAmbiente(); vestir(); avisar(nombreVista(v), 1100);
}
const eu = new T.Euler(), qa = new T.Quaternion();
function mirarLugar(dt) {
  if (sensor.hay) mirada.q.slerp(qa.setFromAxisAngle(ARRIBA, j.ajuste).multiply(sensor.cruda), 1 - Math.exp(-dt * 26));
  else { const [x, y] = arrastre(); mirada.giro += x * 0.0045 * preferencias.sensibilidad; mirada.alza = entre(mirada.alza + y * 0.0045 * preferencias.sensibilidad, -1.3, 1.3); mirada.q.setFromEuler(eu.set(mirada.alza, mirada.giro, 0, "YXZ")); }
  ojo.position.set(0, 0, 0); ojo.quaternion.copy(mirada.q);
}
function centrar() { centrarSensor(); if (j) { j.centrando = true; j.alza = 0; } if (!sensor.hay) mirada.giro = mirada.alza = 0; }
const alCentrado = () => { if (j && (j.centrando || j.ajuste === null)) { j.ajuste = -sensor.giro0; j.centrando = false; } };

// ---- Pelea
const blancos = () => [{ id: "yo", pos: j.pos, vel: j.vel, radio: j.r.radio, mio: true, listo: !j.caido && !j.salvo }, ...[...rivales.values()].map((r) => ({ id: r.id, pos: r.pos, vel: r.vel, radio: r.t.radio, mio: !!r.bot, bot: r.bot, listo: r.caido <= 0 && !r.salvo }))];
function disparoDe(r, desde, hacia, arma, pulsos) { armas.lanzar(arma, r.id, desde, hacia, color(r.d, "luces"), j.pi.obst, pulsos); sonar(arma, 0.45); }
const sonar = (arma, k = 1) => [() => nota(900, 180, 0.13, "square", 0.06 * k), () => { nota(1900, 500, 0.22, "sawtooth", 0.06 * k); nota(2600, 900, 0.16, "sine", 0.06 * k, 0.05); }, () => nota(260, 620, 0.2, "sine", 0.16 * k), () => nota(120, 480, 0.5, "triangle", 0.15 * k), () => nota(500, 760, 0.3, "triangle", 0.12 * k)][arma]();
function alDar(b, de, arma) {
  if (b.id === "yo") return recibir(de, arma);
  const r = rivales.get(b.id); if (!r) return; const dano = ARMAS[arma].dano; r.escudos -= dano; if (arma === 2) r.preso = 2; r.salvo = 0.5;
  const cae = r.escudos <= 0; if (cae) { r.caido = 3; r.escudos = 3; } acierto(r, cae);
}
function acierto(r, derribo) {
  sumar(derribo ? PUNTOS.derribo : PUNTOS.impacto); avisar(derribo ? `Tumbaste a ${nombreDe(r)} +${PUNTOS.derribo}` : `Le diste a ${nombreDe(r)} +${PUNTOS.impacto}`);
  if (derribo) chispas.estallar(r.pos, color(r.d, "cuerpo"), 26); nota(derribo ? 300 : 700, derribo ? 60 : 1000, derribo ? 0.4 : 0.1, "square", 0.09);
}
function recibir(de, arma) {
  const dano = ARMAS[arma].dano; if (arma === 2) { j.preso = 2; avisar("Atrapado en una burbuja"); }
  j.escudos -= dano; j.sinGolpe = 0; j.salvo = Math.max(j.salvo, 0.5); const cae = j.escudos <= 0; j.golpe = [j.golpe[0] + 1, de, cae ? 1 : 0];
  const r = rivales.get(de); if (r?.bot) r.puntos += cae ? PUNTOS.derribo : PUNTOS.impacto; golpeado(cae); if (cae) { j.caido = 2.5; j.preso = 0; avisar(`Te tumbó ${nombreDe(r)}`, 2200); }
}
function golpeado(fuerte) {
  vibrar(fuerte ? 220 : 70); nota(220, 50, 0.3, "sawtooth", 0.12); chispas.estallar(j.pos, color(diseno, "cuerpo"), fuerte ? 26 : 10); j.sacude = 1; $("golpe").classList.remove("si"); void $("golpe").offsetWidth; $("golpe").classList.add("si"); pintarEscudos();
}
function apuntado() { // el rival más cercano al centro de la pantalla; si no hay, el que esté delante del dron
  let mejor = null, max = 0.965; const buscar = (origen, dir) => { for (const r of rivales.values()) { if (r.caido > 0) continue; const c = t1.copy(r.pos).sub(origen).normalize().dot(dir); if (c > max) { max = c; mejor = r; } } };
  if (preferencias.vista !== "arriba") buscar(ojo.position, t2.set(0, 0, -1).applyQuaternion(ojo.quaternion));
  if (!mejor) { max = 0.88; buscar(j.pos, frenteDron(t2)); } return mejor;
}
const frenteDron = (v) => v.set(-Math.sin(j.giro) * Math.cos(j.alza), Math.sin(j.alza), -Math.cos(j.giro) * Math.cos(j.alza));
function disparar() {
  if (enCarrera() || j.caido || j.preso || j.ronda.fase !== "juego" || j.espera > 0) return;
  const a = j.r.arma; if (j.energia < a.gasto) { j.espera = 0.25; nota(140, 120, 0.1); return; }
  j.energia -= a.gasto; j.espera = a.espera * j.r.cadencia; const r = apuntado(), hacia = V();
  if (r) { hacia.copy(r.pos).sub(j.pos); if (a.vel) { const t = hacia.length() / a.vel; hacia.addScaledVector(r.vel, Math.min(t, 1)); if (diseno.arma === 2) hacia.y += 1.2 * t * t; } }
  else if (preferencias.vista === "lugar" && preferencias.control === "apuntar") hacia.set(0, 0, -1).applyQuaternion(ojo.quaternion); else frenteDron(hacia);
  if (hacia.lengthSq() < 1e-4) hacia.set(0, 0, -1); hacia.normalize();
  armas.lanzar(diseno.arma, "yo", j.pos.clone(), hacia, color(diseno, "luces"), j.pi.obst, j.r.pulsos); j.tiro = [j.tiro[0] + 1, tres(j.pos), tres(hacia), j.r.pulsos, diseno.arma]; sonar(diseno.arma); vibrar(12);
}
function saltar() { // turbo de un toque
  const t = j?.r.turbo; if (!t?.salto || j.pausa || j.caido || j.preso || j.fuera || j.energia < t.gasto || j.ronda.fase === "listos") return;
  j.energia -= t.gasto; j.practico = true; chispas.estallar(j.pos, "#2fa8f0", 10); const dir = V().copy(j.vel);
  if (dir.length() < 0.4) frenteDron(dir); j.pos.add(dir.setLength(t.salto)); limitar(j.pos); if (preferencias.vista === "lugar") j.lejos = entre(j.pos.length(), 1.5, 12);
  chispas.estallar(j.pos, "#2fa8f0", 10); nota(300, 1400, 0.16, "sine", 0.14);
}
const limitar = (p) => { p.y = entre(p.y, PISO + 0.15, 2.7); const x = p.x, z = p.z + 6, l = Math.hypot(x, z); if (l > 9) { p.x = x * 9 / l; p.z = z * 9 / l - 6; } };
function chocar(pos, vel, radio) { // empuja hacia afuera, rebota y devuelve la fuerza del golpe
  let fuerza = 0;
  for (const o of j.pi.obst) {
    t1.fromArray(o.p); t2.subVectors(pos, t1); const d = t2.length() || 1, falta = o.r + radio - d; if (falta <= 0) continue;
    t2.divideScalar(d); pos.addScaledVector(t2, falta); const v = vel.dot(t2); if (v < 0) { vel.addScaledVector(t2, -1.5 * v); fuerza = Math.max(fuerza, -v); }
  }
  return fuerza;
}
function choque(que) { // en carrera cada choque cuesta un escudo; sin escudos, quedas fuera
  if (j.salvo > 0 || j.meta || j.fuera || j.ronda.fase !== "juego") return;
  j.escudos--; j.sinGolpe = 0; j.salvo = 1.5; j.vel.multiplyScalar(-0.35); golpeado(j.escudos <= 0);
  if (j.escudos > 0) return avisar(`${que}. ${j.escudos === 1 ? "Te queda 1 choque" : `Te quedan ${j.escudos} choques`}`);
  j.fuera = true; j.fin = j.ronda.seg; avisar("Quedaste fuera de la carrera", 3500);
}

// ---- Puntos, aros y rondas
function sumar(n) { j.puntos += n; pintarPuntos(); }
function pintarPuntos() { $("puntos").textContent = !j.practica && enCarrera() ? `${j.aros}/${META}` : j.practica ? "" : j.puntos; $("vuelta").textContent = !j.practica && enCarrera() ? `Vuelta ${Math.min(VUELTAS, Math.floor(j.aros / AROS) + 1)} de ${VUELTAS}` : ""; }
function pasarAro() {
  j.racha = j.t - j.ultimoAro < 3 ? j.racha + 1 : 0; j.ultimoAro = j.t; j.aros++; chispas.estallar(j.pista.aroYa.position, "#f0381e", 16); vibrar(25);
  const k = 520 * (1 + Math.min(j.racha, 6) * 0.09); acorde([k, k * 1.25, k * 1.5], 0.12, 0.06); sumar(PUNTOS.aro + (j.racha ? PUNTOS.racha : 0));
  if (j.aros >= META) {
    j.meta = j.ronda.seg; j.fin = j.meta; const puesto = [...rivales.values()].filter((r) => r.meta && r.meta < j.meta).length;
    sumar(BONO_META[puesto] ?? 0); avisar(`Meta: ${puesto + 1}.º lugar en ${segundos(j.meta)}`, 5000); acorde([523, 659, 784, 1046], 0.2, 0.11);
  } else if (j.aros % AROS === 0) avisar(j.aros / AROS === VUELTAS - 1 ? "Última vuelta" : `Vuelta ${j.aros / AROS + 1}`);
}
const segundos = (s) => `${s.toFixed(1).replace(".", ",")} s`;
function cobrar() { const t = tuercasPorRonda(j.puntos); if (j.puntos > garaje.record) garaje.record = j.puntos; ganar(t); return t; }
function salida() { // a la línea de salida, cada uno un poco corrido para no taparse
  const s = j.pi.salida; j.pos.fromArray(s.p).addScaledVector(t1.fromArray(s.t), -0.35).addScaledVector(t2.fromArray(s.lado), (Math.random() - 0.5) * 0.7); j.vel.set(0, 0, 0); j.giro = Math.atan2(-s.t[0], -s.t[2]); j.alza = 0; j.lejos = j.pos.length(); j.corte = true;
}
function nuevaRonda(r) {
  j.sem = semilla(j.t0, r.n); armas.limpiar(); ponerPista(j.sem, j.juego);
  Object.assign(j, { puntos: 0, aros: 0, meta: 0, fuera: false, fin: 0, racha: 0, capsulas: 0, sinCapsula: 3, pagado: false, ultimoAro: -99, caido: 0, preso: 0, salvo: 1, impulso: 0, escudos: j.r.escudos, energia: j.r.energia });
  for (const b of rivales.values()) { b.puntos = b.aros = b.meta = b.u = b.caido = b.preso = b.freno = 0; b.fuera = false; b.hecha = -1; if (b.bot) { b.escudos = 3; b.pos.fromArray(j.pi.salida.p).addScaledVector(t1.fromArray(j.pi.salida.lado), b.lado * 2.4); } }
  salida(); vestir(); pintarPuntos(); pintarEscudos(); $("podio").hidden = true; ponerCapsula();
}
function ponerCapsula() { capsula.position.fromArray(lugar(j.sem, 100 + j.capsulas)); }
function llevarRonda() {
  if (j.practica) return practicar();
  const ahora = Date.now(); let r = ronda(ahora, j.t0); const antes = j.ronda;
  if (r.n !== antes.n) nuevaRonda(r);
  // Jugando solo no hay que esperar el reloj después de llegar o quedar fuera
  if (preferencias.modo === "solo" && j.fin && r.fase === "juego" && r.seg > j.fin + 2.6) { j.t0 -= r.resta * 1000; r = ronda(ahora, j.t0); }
  j.ronda = r; const s = Math.ceil(r.resta);
  if (r.fase !== antes.fase && r.fase === "juego" && r.seg < 2) { avisar(enCarrera() ? "¡Ya! Cruza el aro rojo" : "¡Ya! Apunta y dispara", 1800); nota(880, 880, 0.4, "triangle", 0.2); }
  if (r.fase === "listos" && s !== j.cuenta && s <= 3) { j.cuenta = s; nota(440, 440, 0.15, "triangle", 0.2); } if (r.fase !== "listos") j.cuenta = 0;
  escribir("cuenta", r.fase === "listos" ? (s > 3 ? "Listos" : String(s)) : "");
  if (r.fase === "podio" && !j.pagado) {
    j.pagado = true; const g = cobrar(); armas.limpiar(); $("podio").hidden = false; lista($("podio-lista"), 6); j.pie = `Ganaste ${g} ${g === 1 ? "tuerca" : "tuercas"} para el taller.`; acorde([523, 659, 784], 0.22, 0.13);
  }
  escribir("reloj", r.fase === "podio" ? "Fin" : r.fase === "listos" ? "1:30" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
  if (r.fase === "podio") escribir("podio-pie", `${j.pie} Otra ronda en ${s} s.`);
}
const escritos = {}; // tocar la página solo cuando cambia algo: en el celular se nota
function escribir(id, t) { if (escritos[id] !== t) { escritos[id] = t; $(id).textContent = t; } }
function lista(ol, tope) {
  const carrera = enCarrera(), dato = (p) => !carrera ? p.puntos : p.meta ? segundos(p.meta) : p.fuera ? "Fuera" : `${p.aros}/${META}`;
  const todos = ordenar([{ yo: true, nombre: diseno.nombre || "Tú", puntos: j.puntos, aros: j.aros, meta: j.meta, fuera: j.fuera },
    ...[...rivales.values()].map((r) => ({ nombre: r.d.nombre || "Sin nombre", puntos: r.puntos, aros: r.aros, meta: r.meta, fuera: r.fuera }))], j.juego).slice(0, tope);
  const clave = JSON.stringify(todos.map((p) => [p.nombre, dato(p)])); if (ol.dataset.c === clave) return; ol.dataset.c = clave;
  ol.replaceChildren(...todos.map((p) => { const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("b"); if (p.yo) li.className = "yo"; a.textContent = p.nombre; b.textContent = dato(p); li.append(a, b); return li; }));
}
function pintarEscudos() { $("escudos").replaceChildren(...Array.from({ length: j.r.escudos }, (_, i) => { const e = document.createElement("i"); if (i >= j.escudos) e.className = "no"; return e; })); $("escudos").setAttribute("aria-label", `Escudos: ${Math.max(0, j.escudos)}`); }

// ---- Práctica: tres pasos cortos, una sola vez
const PASOS = [
  () => ["palancas", "mixto"].includes(esquema()) ? "Mantén Avanzar. Las flechas giran" : esquema() === "inclinar" ? "Inclina el celular hacia adelante para avanzar" : esquema() === "volante" ? "Mantén Avanzar y gira el celular como un timón" : preferencias.vista === "lugar" ? "Tu dron va hacia donde miras. Muévelo" : "Mantén Avanzar y dirige girando el celular",
  () => "Ahora cruza el aro rojo", () => j.r.turbo.salto ? "Toca Salto" : "Mantén Turbo",
];
function practicar() {
  j.ronda = { n: -1, fase: "practica", seg: j.t, resta: 0 }; escribir("cuenta", ""); escribir("reloj", "Práctica"); escribir("paso", PASOS[j.practica - 1]());
  const listo = j.practica === 1 ? j.camino > 2 : j.practica === 2 ? j.aros > 0 : j.practico && j.t - j.pasoT > 0.6; if (!listo) return;
  acorde([660, 880], 0.14, 0.08); j.pasoT = j.t; j.practico = false; if (++j.practica > 3) acabarPractica();
}
function acabarPractica() { if (!j?.practica) return; j.practica = 0; preferencias.practica = true; guardar("preferencias", preferencias); j.t0 = Date.now(); j.ronda = { n: -1, fase: "practica", seg: 0 }; vestir(); }
function empezarPractica() { j.practica = 1; j.camino = 0; j.pasoT = j.t; j.practico = false; j.aros = 0; j.meta = 0; j.fuera = false; j.fin = 0; j.caido = 0; j.preso = 0; j.pagado = true; armas.limpiar(); ponerPista(11, "practica"); salida(); vestir(); pintarPuntos(); $("podio").hidden = true; }

// ---------- Entrar y salir ----------
const CON_PALANCAS = ["palancas", "mixto", "inclinar"]; // botones o inclinación: frente, reversa y giro
const esquema = () => mando.conPad || (["volante", "inclinar", "mixto"].includes(preferencias.control) && !sensor.hay) ? "palancas" : preferencias.control;
const conGiro = (e) => sensor.hay && ["volante", "apuntar", "inclinar"].includes(e); // el celular dirige: bastan dos pedales
const gdesvio = () => { const d = desvio(), k = preferencias.gsens; return { giro: d.giro * k * (preferencias.ginvertir ? -1 : 1), rollo: d.rollo * k * (preferencias.ginvertir ? -1 : 1), alza: d.alza * k }; };
function vestir() { // la pantalla muestra solo los controles que sirven
  const e = esquema(), giro = conGiro(e); if (j) { j.esquema = e; j.congiro = giro; } mando.pedalesDeAltura = giro && e === "inclinar";
  $("acelera").textContent = mando.pedalesDeAltura ? "Sube" : "Avanzar"; $("freno").textContent = mando.pedalesDeAltura ? "Baja" : e === "apuntar" && preferencias.vista === "lugar" ? "Reversa" : "Freno";
  $("vuelo").className = `${e === "mixto" ? "palancas mixto" : e}${giro ? " congiro" : ""} ${j?.juego ?? preferencias.juego} v-${preferencias.vista}${preferencias.zurdo ? " zurdo" : ""}${j?.practica ? " practica" : ""}`; $("vuelo").style.setProperty("--e", preferencias.botones);
  if (j) { $("turbo").textContent = j.r.turbo.salto ? "Salto" : "Turbo"; $("pulso").textContent = j.r.arma.nombre; }
}
async function volar(conCamara) {
  if (volar.ocupado || j) return; volar.ocupado = true; $("problema").textContent = ""; son.encender(preferencias.sonido); const botones = [$("con-camara"), $("sin-camara")]; botones.forEach((b) => { b.disabled = true; });
  try {
    if (conCamara) { await pedirPermisos("camera", "motion"); const s = pedirSensor(); await pedirCamara(); await s; } else if (preferencias.control !== "palancas") { await pedirPermisos("motion"); await pedirSensor(); }
    if (conCamara) preferencias.vista = "lugar";
    j = {
      r: rendimiento(diseno), t: 0, t0: Date.now(), ronda: { n: -1, fase: "listos", seg: -4 }, juego: preferencias.juego, ambiente: preferencias.ambiente, ambs: {}, pos: V(0, 0, -3), vel: V(), blanco: V(), antes: [0, 0, 0], giro: 0, alza: 0, rollo: 0, lejos: 3.5, ajuste: null,
      puntos: 0, aros: 0, meta: 0, fin: 0, espera: 0, caido: 0, preso: 0, salvo: 1, impulso: 0, sinGolpe: 0, sacude: 0, tiro: [0], golpe: [0, "", 0], envio: 0, tabla: 0, estela: 0, camino: 0, practica: 0, corte: true, pagado: true, dron: crearDron(diseno), sombra: crearSombra(), jaula: jaula(),
    };
    j.energia = j.r.energia; j.escudos = j.r.escudos; mundo.add(j.dron.grupo); mirada.giro = mirada.alza = 0; soltarTodo(); escuchar(true); ponerPista(1, "practica"); ponerAmbiente(); chispas.limpiar();
    if (preferencias.modo === "online") {
      if (!await red.entrar(preferencias.sala, alCambiarSala, () => { for (const id of [...rivales.keys()]) quitarRival(id); avisar("Se cortó la sala. Sigues volando por tu cuenta", 3500); })) { terminar(); $("problema").textContent = "El modo online no está disponible aquí ahora. Abre el enlace con tu cuenta de Claude, o juega solo."; return; }
      setTimeout(() => { if (j && preferencias.modo === "online" && !rivales.size) avisar("Eres el primero. Los demás entran con la misma palabra de sala", 5000); }, 6500);
    } else { ponerBots(); if (!preferencias.practica) empezarPractica(); }
    if (!j) return;
    $("salida").close(); $("taller").hidden = true; $("vuelo").hidden = false; document.body.classList.add("en-vuelo"); medir(); vestir(); pintarEscudos(); pintarPuntos(); pintor.compile(mundo, ojo);
    navigator.wakeLock?.request("screen").then((w) => { if (j) despierto = w; else w.release(); }).catch(() => {});
    setTimeout(() => { if (j && !sensor.hay) { vestir(); if (matchMedia("(pointer: coarse)").matches) avisar("Giroscopio apagado: actívalo en Pausa", 4500); } }, 1600);
  } catch (e) {
    if (j) { console.error(e); terminar(); $("problema").textContent = "No se pudo empezar la partida. Prueba otra vez."; return; } soltarCamara();
    $("problema").textContent = e?.name === "NotFoundError" ? "Este aparato no tiene cámara. Puedes volar sin ella." : "No hay permiso para usar la cámara aquí. Abre este enlace en Safari o Chrome (no dentro de la app de Claude) y acepta el permiso, o vuela sin cámara.";
  } finally { volar.ocupado = false; botones.forEach((b) => { b.disabled = false; }); }
}
function terminar() {
  if (!j) return; if (!j.pagado && j.puntos) cobrar();
  red.salir(); mudos.clear(); soltarCamara(); escuchar(false); soltarTodo(); armas.limpiar(); despierto?.release().catch(() => {}); despierto = null; for (const id of [...rivales.keys()]) quitarRival(id);
  soltarAmbientes(); j.pista?.soltar(); j.dron.soltar(); j.sombra.removeFromParent(); j.sombra.material.dispose(); j.jaula.removeFromParent(); capsula.visible = false; mundo.background = mundo.fog = null; chispas.limpiar(); j = null; son.motor(0, false, true);
  if ($("ajustes").open) $("ajustes").close(); $("vuelo").hidden = true; $("podio").hidden = true; $("aviso").classList.remove("si"); $("taller").hidden = false; document.body.classList.remove("en-vuelo"); for (const k in escritos) delete escritos[k];
}

// ---------- Cada cuadro ----------
const t1 = V(), t2 = V(), quiero = V(), alAro = V(), viejo = V(), guia = V();
// Adónde quiere ir el jugador: devuelve una velocidad y ajusta giro y alza del dron
function dirigir(dt, max) {
  const { izq, der } = mando, e = j.esquema, vista = preferencias.vista, lugar3 = vista === "lugar", inv = preferencias.invertir ? -1 : 1, s = preferencias.sensibilidad, atras = der.y < -0.05, gas = atras ? der.y * 0.6 : Math.max(der.y, preferencias.autoavance ? 0.72 : 0);
  j.ritmo = j.r.respuesta; let alto = false; // el jugador está mandando la altura a mano
  if (e === "apuntar" && lugar3) {
    t2.set(0, 0, -1).applyQuaternion(mirada.q);
    if (Math.abs(der.y) > 0.05) j.lejos = entre(j.lejos + der.y * 6 * dt, 1.4, 12.5);
    else if (j.busca) { const l = alAro.copy(j.busca).length(); if (alAro.dot(t2) / l > 0.955) j.lejos += (l - j.lejos) * Math.min(1, dt * 6); } // iguala la distancia de lo que miras
    j.blanco.copy(t2).multiplyScalar(j.lejos); limitar(j.blanco); quiero.copy(j.blanco).sub(j.pos).multiplyScalar(3.6).clampLength(0, max * 1.25);
    if (j.busca && preferencias.ayuda < 2 && quiero.lengthSq() > 0.3) { alAro.copy(j.busca).sub(j.pos); const v = quiero.length(); if (alAro.length() < 2.4 && quiero.dot(alAro) / (v * alAro.length() || 1) > 0.2) quiero.lerp(alAro.setLength(v), preferencias.ayuda ? 0.3 : 0.6); }
    t1.copy(quiero); const g = t1.lengthSq() > 0.6 ? Math.atan2(-t1.x, -t1.z) : Math.atan2(-t2.x, -t2.z); j.giro += vuelta(g - j.giro) * Math.min(1, dt * 6); j.alza = 0; return;
  }
  if (CON_PALANCAS.includes(e)) {
    if (e === "mixto" && !lugar3) { const d = gdesvio(), z = preferencias.gquieta; j.giro -= curva(entre(d.giro / 0.6, -1, 1), z) * 2.4 * dt; izq.y = entre(izq.y + curva(entre(d.alza / 0.55, -1, 1), z), -1, 1); }
    const ref = lugar3 ? Math.atan2(-t1.set(0, 0, -1).applyQuaternion(mirada.q).x, -t1.z) : vista === "arriba" ? 0 : j.giro, x = entre(der.x + (lugar3 || vista === "arriba" ? izq.x : 0), -1, 1), y = atras ? der.y * 0.7 : der.y; // viéndolo desde afuera, las flechas lo mueven hacia ese lado
    quiero.set(x * (ref === j.giro && !lugar3 ? 0.55 : 1), 0, -y).clampLength(0, 1).applyAxisAngle(ARRIBA, ref).multiplyScalar(max); j.alza = 0;
    if (!lugar3 && vista !== "arriba") j.giro -= (izq.x * 2.5 + x * 2.1) * s * dt; else if (quiero.lengthSq() > 0.5) j.giro += vuelta(Math.atan2(-quiero.x, -quiero.z) - j.giro) * Math.min(1, dt * 5);
    if (!sensor.hay && !lugar3) { const [ax] = arrastre(); j.giro -= ax * 0.005 * s; } quiero.y = izq.y * inv * max * 0.65; alto = Math.abs(izq.y) > 0.05;
  } else { // apuntar en 3D y volante: el dron avanza solo y se dirige con el celular
    if (sensor.hay) { const d = gdesvio(), g = e === "volante" ? d.rollo / 0.75 : d.giro / 0.62; j.giro -= curva(entre(g, -1, 1), preferencias.gquieta) * 2.9 * dt; j.alza += (curva(entre(d.alza * 1.5 * inv, -1, 1), preferencias.gquieta) * 0.9 - j.alza) * Math.min(1, dt * 9); arrastre(); }
    else { const [ax, ay] = arrastre(); j.giro -= ax * 0.0065 * s; j.alza = entre(j.alza - ay * 0.005 * s * inv, -0.9, 0.9); }
    j.giro -= izq.x * 2.5 * s * dt;
    // Freno: primero detiene de golpe; si lo sigues pisando ya quieto, da reversa. Sin pisar nada, el dron se desliza hasta parar
    const alFrente = -j.vel.x * Math.sin(j.giro) - j.vel.z * Math.cos(j.giro), corre = atras && alFrente > 0.35; j.parado = !atras ? 0 : corre ? 0.4 : Math.max(0, (j.parado || 0) - dt); // un instante detenido antes de retroceder
    const frenando = corre || j.parado > 0, k = frenando ? 0 : gas;
    frenteDron(quiero).multiplyScalar(max * k); quiero.y = Math.sin(j.alza) * max * Math.max(Math.abs(k), 0.5) + izq.y * inv * max * 0.6; alto = Math.abs(izq.y) > 0.05;
    if (frenando) j.ritmo = 10; else if (!k) j.ritmo = 1.8;
  }
  // Ayuda: endereza hacia el aro, busca su altura y frena en las curvas
  const a = [1, 0.5, 0][preferencias.ayuda], v = quiero.length(); if (!a || !j.busca || atras || Math.hypot(quiero.x, quiero.z) < 0.4) return; // en reversa manda solo el jugador
  alAro.copy(j.busca).sub(j.pos); const lejos = alAro.length() || 1, dg = vuelta(Math.atan2(-alAro.x, -alAro.z) - j.giro); alAro.divideScalar(lejos);
  if (Math.abs(dg) < 2 && lejos > 0.25 && !(CON_PALANCAS.includes(e) && (lugar3 || vista === "arriba"))) j.giro += entre(dg, -0.8, 0.8) * a * 2.6 * dt;
  if (quiero.dot(alAro) / v > 0.25) quiero.lerp(t1.copy(alAro).multiplyScalar(v), a * 0.45);
  if (!alto) { const y = entre((j.busca.y - j.pos.y) * 3, -max * 0.6, max * 0.6); quiero.y += (y - quiero.y) * a * 0.8; }
  quiero.multiplyScalar(1 - a * (lejos < 1.8 ? 0.85 : 0.5) * entre(Math.abs(dg) - 0.35, 0, 1));
}
function volarCuadro(dt) {
  j.t += dt; leer(); if (esquema() !== j.esquema || conGiro(j.esquema) !== j.congiro) vestir();
  if (j.esquema === "inclinar") { const d = gdesvio(), z = preferencias.gquieta; mando.der.x = entre(mando.der.x + curva(entre(d.rollo / 0.5, -1, 1), z), -1, 1); mando.der.y = entre(mando.der.y + curva(entre(-d.alza / 0.42, -1, 1), z), -1, 1); } llevarRonda();
  const r = j.ronda, seg = r.seg, practica = r.fase === "practica", juega = r.fase === "juego" || practica, vista = preferencias.vista, lugar3 = vista === "lugar", corre = juega && (practica || enCarrera()) && !j.meta && !j.fuera, pelea = r.fase === "juego" && !enCarrera();
  j.pista.mover(seg, practica ? 0 : j.aros, corre || (r.fase === "listos" && enCarrera())); j.busca = corre ? j.pista.aroYa.position : null; if (corre && preferencias.ayuda < 2 && !practica) j.busca = guia.fromArray(guiaSegura(j.pi, j.aros, j.pos.toArray(), j.vel.length(), seg));
  if (lugar3) mirarLugar(dt);

  // Energía, escudos y turbo
  const tb = j.r.turbo, puede = !j.caido && !j.preso && !j.fuera && r.fase !== "listos"; j.turbo = mando.turbo && !tb.salto && puede && (j.turbo ? j.energia > 0 : j.energia > 10); if (j.turbo) j.practico = true;
  j.energia = entre(j.energia + (j.turbo ? -tb.gasto : j.r.recarga) * dt, 0, j.r.energia); for (const k of ["espera", "salvo", "preso", "impulso"]) j[k] = Math.max(0, j[k] - dt); j.sacude = Math.max(0, j.sacude - dt * 2); j.sinGolpe += dt;
  const rep = j.r.repara[j.juego]; if (rep && juega && !practica && j.sinGolpe > rep && j.escudos < j.r.escudos && puede) { j.escudos++; j.sinGolpe = 0; pintarEscudos(); }

  // Movimiento
  const max = j.r.velocidad * (j.turbo ? tb.empuje : 1) * (j.impulso ? 1.45 : 1); viejo.copy(j.pos);
  if (r.fase === "listos") { j.vel.set(0, 0, 0); arrastre(); j.giro = Math.atan2(-j.pi.salida.t[0], -j.pi.salida.t[2]); if (lugar3) j.lejos = j.pos.length(); }
  else if (j.caido || j.fuera) {
    j.vel.y -= 6 * dt; j.vel.x *= 0.97; j.vel.z *= 0.97; j.giro += dt * (j.pos.y > PISO + 0.2 ? 8 : 0); arrastre();
    if (j.caido && (j.caido -= dt) <= 0) { j.caido = 0; j.salvo = 2; j.escudos = j.r.escudos; j.energia = j.r.energia; salida(); pintarEscudos(); }
  } else if (j.preso) { arrastre(); j.vel.lerp(t1.set(0, 0.35, 0), Math.min(1, dt * 3)); j.giro += dt * 2; }
  else { dirigir(dt, max); j.vel.lerp(quiero, 1 - Math.exp(-dt * j.ritmo));
    // Sin derrape: va hacia donde apunta la nariz
    if (!lugar3 && vista !== "arriba" && Math.abs(mando.der.x) < 0.1) { t1.set(Math.cos(j.giro), 0, -Math.sin(j.giro)); j.vel.addScaledVector(t1, -j.vel.dot(t1) * (1 - Math.exp(-dt * 5))); }
    if (j.impulso) j.vel.addScaledVector(frenteDron(t1), dt * 3); }
  j.pos.addScaledVector(j.vel, dt); limitar(j.pos); j.camino += viejo.distanceTo(j.pos);
  const p = j.pos.toArray(), a = viejo.toArray();
  if (!j.caido && !j.fuera) {
    if (chocar(j.pos, j.vel, j.r.radio) > 1.1) { if (enCarrera()) choque("Chocaste"); else { j.sacude = 0.6; nota(160, 70, 0.12, "square", 0.1); } }
    for (const t of j.pi.trampas) { if (t.tipo === "impulsor") { if (!j.impulso && cruza(a, p, t.p, t.t, 0.55)) { j.impulso = 1; nota(300, 1200, 0.3, "sawtooth", 0.09); chispas.estallar(j.pos, "#17c96b", 10); } } else if (toca(t, p, j.r.radio * 0.8, seg)) choque(t.tipo === "laser" ? "Tocaste el láser" : "Te dio la barrera"); }
  }
  if (corre && (!practica || j.practica === 2)) { const i = practica ? 0 : j.aros; if (cruza(a, p, centroAro(j.pi, i, seg), j.pi.aros[i % AROS].t, j.r.hueco)) { if (practica) { j.aros = 1; chispas.estallar(j.pos, "#f0381e", 16); } else pasarAro(); } }
  j.sinCapsula -= dt; capsula.visible = pelea && j.sinCapsula < 0; if (capsula.visible) { capsula.rotation.set(0.35, j.t * 1.5, 0); if (!j.caido && j.pos.distanceTo(capsula.position) < j.r.radio + 0.45) { j.capsulas++; j.sinCapsula = 7; j.energia = j.r.energia; j.escudos = Math.min(j.r.escudos, j.escudos + 1); pintarEscudos(); chispas.estallar(j.pos, "#2fcf9f", 14); avisar("Energía llena y un escudo más"); nota(400, 1200, 0.25, "sine", 0.16); ponerCapsula(); } }

  // Dron propio y ojo
  const c = Math.cos(j.giro), s = Math.sin(j.giro), lado = j.vel.x * c - j.vel.z * s, avance = j.vel.x * s + j.vel.z * c; j.rollo += (entre(-lado * 0.13 + entre(vuelta(j.giro - (j.giroAntes ?? j.giro)) / Math.max(dt, 1e-3), -3, 3) * 0.16, -0.75, 0.75) - j.rollo) * Math.min(1, dt * 7); j.giroAntes = j.giro;
  const g = j.dron.grupo; g.position.copy(j.pos); g.rotation.y = j.giro; j.dron.animar(dt, j.t, { giroX: entre(avance * 0.09, -0.55, 0.55) + j.sacude * Math.sin(j.t * 40) * 0.35, giroZ: j.rollo, turbo: j.turbo || j.impulso > 0 });
  g.scale.setScalar(j.r.escala * (vista === "arriba" ? 1.7 : 1)); g.visible = vista !== "dron" && (!j.salvo || quieto || Math.floor(j.t * 11) % 3 > 0); ponerSombra(j.sombra, j.pos, j.r.escala * (vista === "arriba" ? 1.5 : 1)); j.jaula.visible = j.preso > 0 && vista !== "dron"; j.jaula.position.copy(j.pos); j.jaula.scale.setScalar(j.r.escala * 0.75 + 0.05);
  soltarEstela(j, diseno, j.pos, j.vel, dt, j.r.escala);
  if (!lugar3) colocarOjo(vista, ojo, { pos: j.pos, vel: j.vel, giro: j.giro, alza: j.alza, rollo: j.rollo, escala: j.r.escala }, dt, j.pi.obst, j.corte); j.corte = false;
  ajustarLente(vista, ojo, j.conVideo ? $("video") : null, preferencias.lente, j.turbo || j.impulso > 0, dt); ojo.updateMatrixWorld();

  for (const x of [...rivales.values()]) if (!x.bot && x.visto > 7) { avisar(`Se desconectó ${nombreDe(x)}`); mudos.set(x.id, x.datos); quitarRival(x.id); } else moverRival(x, dt, seg, practica);
  if (mando.pulso) disparar(); armas.mover(dt, armas.vivos.length ? blancos() : [], j.pi.obst, alDar);
  son.motor(j.vel.length(), j.turbo, j.caido > 0 || j.fuera);

  // Pantalla
  $("energia").style.transform = `scaleX(${(j.energia / j.r.energia).toFixed(3)})`; $("mira").classList.toggle("fija", pelea && !!apuntado()); flecha($("flecha-aro"), corre ? j.pista.aroYa.position : null); flecha($("flecha-dron"), lugar3 ? j.pos : null);
  if ((j.tabla -= dt) < 0 && !practica) { j.tabla = 0.4; lista($("tabla"), 4); }
  if ((j.envio -= dt) < 0 && preferencias.modo === "online" && r.n >= 0) {
    j.envio = 1 / 15;
    red.enviar({ p: tres(j.pos), v: tres(j.vel), y: +j.giro.toFixed(2), a: j.puntos, r: r.n, e: j.caido || j.fuera ? 0 : j.escudos, o: j.fuera ? 1 : 0, b: j.preso > 0 ? 1 : 0, f: j.tiro, h: j.golpe, t0: j.t0, i: j.aros, m: +j.meta.toFixed(2), g: [JUEGOS.indexOf(j.juego), j.ambiente], d: diseno });
  }
}
function soltarEstela(q, d, pos, vel, dt, escala) {
  if (!d.estela || calidad.nivel >= DPR.length || vel.lengthSq() < 1.4 || (q.estela -= dt) > 0) return; q.estela = 0.06; t1.copy(pos).addScaledVector(vel, -0.05);
  chispas.soltar(t1, color(d, "luces"), { bola: true, tam: 0.04 + escala * 0.03, vida: 0.35 });
}
function moverRival(r, dt, seg, practica) {
  const juega = j.ronda.fase === "juego";
  if (r.bot) {
    r.salvo = Math.max(0, (r.salvo ?? 0) - dt); r.preso = Math.max(0, r.preso - dt);
    if (r.caido > 0 || r.fuera) { r.vel.y -= 6 * dt; if (r.caido > 0 && (r.caido -= dt) <= 0) { r.vel.set(0, 0, 0); r.salvo = 1.5; } }
    else if (r.preso) r.vel.lerp(t1.set(0, 0.35, 0), Math.min(1, dt * 3));
    else if (enCarrera() && !practica) {
      if (juega && !r.meta && (r.freno -= dt) < 0) {
        const nivel = [0.85, 1, 1.3][preferencias.ayuda]; r.u += r.ritmo * nivel * (0.85 + 0.3 * Math.sin(j.t * 0.6 + r.lado * 20)) * dt / j.pi.largo; const hechos = Math.floor(r.u * AROS - 0.6) + 1;
        if (hechos > r.aros) { r.aros = Math.min(META, hechos); r.puntos += PUNTOS.aro; if (r.aros >= META) r.meta = seg; }
        const tr = Math.floor(r.u * AROS - 1.1); // al pasar cada tramo con trampa, a veces falla
        if (tr > r.hecha) { r.hecha = tr; const t = j.pi.trampas.find((x) => x.antesDe === tr % AROS + 1); if (t && t.tipo !== "impulsor" && Math.random() < 0.09) { r.freno = 1.1; r.escudos--; chispas.estallar(r.pos, color(r.d, "cuerpo"), 10); if (r.escudos <= 0) r.fuera = true; } }
      }
      const m = j.pi.marco(r.u), i = Math.round(r.u * AROS - 0.6), cerca = Math.exp(-(((r.u * AROS - 0.6 - i) * 2.6) ** 2)); t1.fromArray(m.p).addScaledVector(t2.fromArray(m.lado), r.lado * (1 - cerca * 0.6)); t1.y += Math.sin(j.t * 2 + r.lado * 9) * 0.06;
      if (i >= 0) { const a = j.pi.aros[i % AROS]; if (a.mueve) t1.add(t2.fromArray(centroAro(j.pi, i, seg)).sub(alAro.fromArray(a.p)).multiplyScalar(cerca)); }
      viejo.copy(r.pos); r.pos.lerp(t1, 1 - Math.exp(-dt * 7)); r.vel.copy(r.pos).sub(viejo).divideScalar(Math.max(dt, 1e-3)); r.giro += vuelta(Math.atan2(-m.t[0], -m.t[2]) - r.giro) * Math.min(1, dt * 8);
    } else {
      t1.fromArray(lugar(j.sem ?? 5, 200 + r.paseo)).sub(r.pos); if (t1.length() < 0.6) r.paseo++; r.vel.lerp(t1.setLength(juega ? r.ritmo * 1.1 : 0.4), Math.min(1, dt * 1.8));
      t1.copy(j.pos).sub(r.pos); r.giro += vuelta(Math.atan2(-t1.x, -t1.z) - r.giro) * Math.min(1, dt * 3);
      if (juega && (r.tiro -= dt) < 0 && !j.caido) { r.tiro = [3.4, 2.6, 1.8][preferencias.ayuda] + Math.random() * 2.6; const a = r.d.arma, h = t1.clone(); if (ARMAS[a].vel) h.addScaledVector(j.vel, h.length() / ARMAS[a].vel * 0.7); h.normalize(); h.x += (Math.random() - 0.5) * 0.18; h.y += (Math.random() - 0.5) * 0.14 + (a === 2 ? 0.1 : 0); disparoDe(r, r.pos.clone(), h, a, 1); }
    }
    if (!enCarrera() || practica || r.fuera || r.caido > 0) { r.pos.addScaledVector(r.vel, dt); limitar(r.pos); if (r.caido <= 0 && !r.fuera) chocar(r.pos, r.vel, r.t.radio); }
  } else {
    r.visto += dt; r.caido = r.escudos ? 0 : 1; if (r.visto < 0.4) r.meta3.addScaledVector(r.vel, dt); // se adelanta un poco para tapar la demora de la red
    if (r.pos.distanceToSquared(r.meta3) > 9) r.pos.copy(r.meta3); else r.pos.lerp(r.meta3, 1 - Math.exp(-dt * 12)); r.giro += vuelta(r.giroMeta - r.giro) * Math.min(1, dt * 12);
  }
  const c = Math.cos(r.giro), s = Math.sin(r.giro), g = r.dron.grupo, k = r.t.escala * (preferencias.vista === "arriba" ? 1.7 : 1); g.position.copy(r.pos); g.rotation.y = r.giro; g.scale.setScalar(k);
  r.dron.animar(dt, j.t + r.sombra.id, { giroX: entre((r.vel.x * s + r.vel.z * c) * 0.09, -0.55, 0.55), giroZ: r.caido > 0 || r.fuera ? 2.6 : entre(-(r.vel.x * c - r.vel.z * s) * 0.1, -0.6, 0.6) });
  ponerSombra(r.sombra, r.pos, k); r.jaula.visible = r.preso > 0; r.jaula.position.copy(r.pos); r.jaula.scale.setScalar(r.t.escala * 0.75 + 0.05); soltarEstela(r, r.d, r.pos, r.vel, dt, r.t.escala);
  t1.copy(r.pos); t1.y += k * 0.55 + 0.08; t1.project(ojo); const ve = t1.z < 1 && Math.abs(t1.x) < 1.05 && Math.abs(t1.y) < 1.05; if (r.et.hidden === ve) r.et.hidden = !ve;
  if (ve) r.et.style.transform = `translate(${((t1.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - t1.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
}
function flecha(el, punto) { // señala en el borde lo que quedó fuera de la vista
  if (!punto) { if (!el.hidden) el.hidden = true; return; }
  t1.copy(punto).applyMatrix4(ojo.matrixWorldInverse); const detras = t1.z > -0.05; t2.copy(t1).applyMatrix4(ojo.projectionMatrix);
  if (!detras && Math.abs(t2.x) < 0.97 && Math.abs(t2.y) < 0.97) { if (!el.hidden) el.hidden = true; return; }
  let x = t1.x, y = -t1.y; if (detras) y *= 0.3; const l = Math.hypot(x, y) || 1; x /= l; y /= l;
  const w = innerWidth / 2 - 46, h = Math.max(50, innerHeight / 2 - 200), k = Math.min(w / Math.max(Math.abs(x), 1e-3), h / Math.max(Math.abs(y), 1e-3));
  el.hidden = false; el.style.transform = `translate(${(innerWidth / 2 + x * k).toFixed(1)}px, ${(innerHeight / 2 + y * k - 30).toFixed(1)}px)`; el.firstElementChild.style.transform = `rotate(${Math.atan2(y, x).toFixed(2)}rad)`;
}

let antes = 0, par = false;
function cuadro(ms) {
  requestAnimationFrame(cuadro); const real = ms - antes, dt = Math.min(0.05, Math.max(0.001, real / 1000)); 
  if (j) {
    antes = ms; if (j.pausa) { j.t0 += real; return; }
    vigilar(real); volarCuadro(dt); if (!j) return; chispas.mover(dt); if (j.conVideo) pintor.setClearColor("#0a0508", 0.28); else pintor.setClearColor("#000", 0);
    pintor.clear(); pintor.setViewport(0, 0, innerWidth, innerHeight); pintor.render(mundo, ojo); return;
  }
  if ((par = !par) && !arrastrando) return; antes = ms; // en el taller basta la mitad de los cuadros: menos calor y batería
  const c = $("plataforma").getBoundingClientRect(); if (!c.width || !c.height) return; if (!quieto && !arrastrando) giroMuestra += dt * 0.5; base.rotation.y = giroMuestra; muestra.animar(dt, quieto ? 0 : ms / 1000, { lento: true });
  ojoTaller.aspect = c.width / c.height; const d = 3.35 / Math.min(1, ojoTaller.aspect * 0.95); ojoTaller.position.set(0, d * 0.42, d * 0.9); ojoTaller.lookAt(0, -0.06, 0); ojoTaller.updateProjectionMatrix();
  pintor.setClearColor("#000", 0); pintor.clear(); pintor.setViewport(c.left, innerHeight - c.bottom, c.width, c.height); pintor.render(taller, ojoTaller);
}

// ---------- Botones y hojas ----------
{
  const p = $("plataforma"); let x = 0;
  p.addEventListener("pointerdown", (e) => { arrastrando = true; x = e.clientX; try { p.setPointerCapture(e.pointerId); } catch { /* */ } });
  p.addEventListener("pointermove", (e) => { if (arrastrando) { giroMuestra += (e.clientX - x) * 0.012; x = e.clientX; } }); for (const f of ["pointerup", "pointercancel"]) p.addEventListener(f, () => { arrastrando = false; });
}
const abrirAjustes = () => {
  if ($("ajustes").open) return; for (const k of ["control", "ayuda"]) for (const r of document.getElementsByName("aj-" + k)) r.checked = r.value === String(preferencias[k]);
  for (const k of ["sensibilidad", "gsens", "gquieta", "botones", "lente"]) $("aj-" + k).value = preferencias[k]; for (const k of ["zurdo", "autoavance", "invertir", "ginvertir", "vibrar", "sonido"]) $("aj-" + k).checked = preferencias[k];
  $("ajustes").classList.toggle("en-pausa", !!j); $("ajustes-t").textContent = !j ? "Ajustes" : preferencias.modo === "solo" ? "Pausa" : "Ajustes (la partida sigue)"; if (j) { soltarTodo(); if (preferencias.modo === "solo") { j.pausa = true; son.motor(0, false, true); } } $("ajustes").showModal(); $("ajustes").scrollTop = 0; if (!j) escuchar(true); if (!nivel) verNivel();
};
$("ajustes").addEventListener("input", (e) => {
  const k = (e.target.id || e.target.name).replace("aj-", ""); if (e.target.type === "checkbox") preferencias[k] = e.target.checked; else if (e.target.name === "aj-control") preferencias.control = e.target.value; else preferencias[e.target.name === "aj-ayuda" ? "ayuda" : k] = Number(e.target.value);
  guardar("preferencias", preferencias); if (k === "sonido") son.volumen(preferencias.sonido); if (j) { j.alza = 0; vestir(); }
});
$("ajustes").addEventListener("close", () => { if (j) { j.pausa = false; antes = performance.now(); centrarSensor(); soltarTodo(); } });
$("aj-seguir").addEventListener("click", () => $("ajustes").close());
// Nivel del giroscopio: el punto se mueve con el celular, para ver que funciona y dejarlo en cero
let nivel = 0;
function verNivel() {
  if (!$("ajustes").open) { nivel = 0; if (!j) escuchar(false); return; } nivel = requestAnimationFrame(verNivel);
  const si = sensor.hay && performance.now() - sensor.vez < 1500, d = gdesvio(), x = entre((preferencias.control === "volante" || preferencias.control === "inclinar" ? d.rollo : d.giro) / 0.6, -1, 1), y = entre(-d.alza / 0.5, -1, 1);
  $("nivel-punto").style.transform = si ? `translate(${(x * 40).toFixed(1)}px, ${(y * 40).toFixed(1)}px)` : ""; $("nivel").classList.toggle("si", si);
  escribir("nivel-t", si ? "Giroscopio activo. Sostén el celular cómodo y toca Calibrar." : "Giroscopio apagado. Tócalo para activarlo; solo funciona en Safari o Chrome del celular."); escribir("calibrar", si ? "Calibrar" : "Activar giroscopio");
}
$("calibrar").addEventListener("click", async () => {
  if (sensor.hay && performance.now() - sensor.vez < 1500) { centrar(); return; }
  if (permisos?.request && !dado.motion) { guardar("preferencias", preferencias); await pedirPermisos("motion"); } await pedirSensor(); escuchar(true);
});
$("aj-salir").addEventListener("click", terminar);
$("aj-practica").addEventListener("click", () => { preferencias.practica = false; guardar("preferencias", preferencias); $("ajustes").close(); if (j && preferencias.modo === "solo") empezarPractica(); });
$("abrir-ajustes").addEventListener("click", abrirAjustes); $("pausa").addEventListener("click", abrirAjustes); $("vista").addEventListener("click", () => cambiarVista(siguienteVista(preferencias.vista))); $("centrar").addEventListener("click", centrar); $("saltar-practica").addEventListener("click", acabarPractica);
preparar({ turbo: saltar, vista: () => cambiarVista(siguienteVista(preferencias.vista)), pausa: abrirAjustes, centrar, centrado: alCentrado }, () => !!j && !j.pausa);
addEventListener("resize", medir);
document.addEventListener("visibilitychange", () => { son.dormir(document.hidden || !j); if (document.hidden) { soltarTodo(); if (j && preferencias.modo === "solo" && !$("ajustes").open) abrirAjustes(); } else if (j && imagen) $("video").play().catch(() => {}); });

const UNA_DE = { modo: ["solo", "online"], juego: JUEGOS, control: ["volante", "apuntar", "inclinar", "mixto", "palancas"], vista: VISTAS.map(([k]) => k), ambiente: AMBIENTES.map((_, i) => i), ayuda: [0, 1, 2] };
for (const k in UNA_DE) if (!UNA_DE[k].includes(preferencias[k])) preferencias[k] = UNA_DE[k][0];
for (const [k, a, b] of [["sensibilidad", 0.5, 1.8], ["gsens", 0.4, 2.2], ["gquieta", 0.01, 0.25], ["botones", 0.8, 1.3], ["lente", 54, 80]]) preferencias[k] = entre(preferencias[k], a, b);
$("ambientes").innerHTML = AMBIENTES.map((n, i) => `<label><input type="radio" name="ambiente" value="${i}"><span>${n}</span></label>`).join("");
$("sala").value = preferencias.sala = preferencias.sala.slice(0, 20);
const EXPLICA = { apuntar: "Giroscopio: el dron va hacia donde apuntas el celular. Avanzar a la izquierda, freno a la derecha.", volante: "Giroscopio: gira el celular como un timón. Avanzar a la izquierda, freno y reversa a la derecha.", inclinar: "Giroscopio: adelante avanza, atrás da reversa, a los lados gira. Los pulgares suben y bajan.", mixto: "Botones para moverte y giroscopio para afinar la puntería.", palancas: "Sin giroscopio: todo con botones fijos." };
const pintarSalida = () => { for (const k of ["modo", "juego", "control", "ambiente"]) for (const r of document.getElementsByName(k)) r.checked = r.value === String(preferencias[k]); escribir("control-t", EXPLICA[preferencias.control]); $("fila-sala").hidden = preferencias.modo !== "online"; };
$("salida").addEventListener("change", (e) => { if (e.target.type !== "radio") return; const k = e.target.name; preferencias[k] = k === "ambiente" ? Number(e.target.value) : e.target.value; guardar("preferencias", preferencias); pintarSalida(); });
$("sala").addEventListener("input", (e) => { preferencias.sala = e.target.value; guardar("preferencias", preferencias); });
$("seguir-asi").addEventListener("click", () => document.body.classList.add("asi"));
const abrirSalida = (t = "") => { $("problema").textContent = t; pintarSalida(); $("salida").showModal(); $("salida").scrollTop = 0; };
$("a-volar").addEventListener("click", () => abrirSalida()); $("cerrar-salida").addEventListener("click", () => $("salida").close()); $("con-camara").addEventListener("click", () => volar(true)); $("sin-camara").addEventListener("click", () => { if (preferencias.vista === "lugar") preferencias.vista = "persecucion"; volar(false); });

document.fonts?.load('80px "Sedgwick Ave Display"').catch(() => {}); medir(); abrirTaller(mostrar); mostrar(diseno); $("a-volar").disabled = false; $("a-volar").textContent = "Volar"; requestAnimationFrame(cuadro);
if (memoria.sacar("enjambre.volver")) abrirSalida("Permiso listo. Ahora sí, toca cómo quieres volar.");
window.Enjambre = { partida: () => j, rivales, ojo, mirada, sensor, mando, armas, calidad, pintor, mundo, chocar: choque, alDar, preferencias, vista: cambiarVista }; // para las pruebas

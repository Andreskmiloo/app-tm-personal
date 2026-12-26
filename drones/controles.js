// Todo lo que el jugador toca, inclina o aprieta. El juego solo lee "mando" y pide el sensor.
import * as T from "./tres.js";

const $ = (id) => document.getElementById(id);
const entre = (v, a, b) => Math.min(b, Math.max(a, v));
// Suave cerca del centro, fuerte al fondo y sin temblor en reposo
export const curva = (v, muerta = 0.08) => { const a = Math.abs(v); return a < muerta ? 0 : Math.sign(v) * Math.min(1, (a - muerta) / (1 - muerta)) ** 1.5; };

// izq: x gira, y sube y baja. der: x va de lado, y avanza (+) o da reversa (-)
export const mando = { izq: { x: 0, y: 0 }, der: { x: 0, y: 0 }, turbo: false, pulso: false, conPad: false, pedalesDeAltura: false };
const dedos = { izq: { x: 0, y: 0 }, der: { x: 0, y: 0 } }, teclas = new Set();
let pedalIzq = false, pedalDer = false, turboDedo = false, pulsoDedo = false, padAntes = [], avisos = {}, activo = () => false, arrastreX = 0, arrastreY = 0;

// ---------- Sensor de orientación ----------
export const sensor = { hay: false, cruda: new T.Quaternion(), giro: 0, alza: 0, rollo: 0, giro0: 0, alza0: 0, rollo0: 0, centrarYa: true, cuarto: 0 };
const eu = new T.Euler(), q = new T.Quaternion(), Z = new T.Vector3(0, 0, 1), v = new T.Vector3(), alFrente = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
function alOrientar(e) {
  if (e.alpha == null || e.beta == null || e.gamma == null) return;
  const r = Math.PI / 180, pantalla = (window.orientation ?? screen.orientation?.angle ?? 0) * r;
  sensor.cruda.setFromEuler(eu.set(e.beta * r, e.alpha * r, -e.gamma * r, "YXZ")).multiply(alFrente).multiply(q.setFromAxisAngle(Z, -pantalla + sensor.cuarto));
  if (sensor.centrarYa) { // si el navegador informa mal cómo está girada la pantalla, el horizonte sale de lado: se endereza en cuartos de vuelta
    const lado = v.set(1, 0, 0).applyQuaternion(sensor.cruda).y, alto = v.set(0, 1, 0).applyQuaternion(sensor.cruda).y, g = Math.round(Math.atan2(lado, alto) / (Math.PI / 2)) * Math.PI / 2;
    if (g && Math.hypot(lado, alto) > 0.5) { sensor.cuarto -= g; sensor.cruda.multiply(q.setFromAxisAngle(Z, -g)); }
  }
  v.set(0, 0, -1).applyQuaternion(sensor.cruda); sensor.giro = Math.atan2(-v.x, -v.z); sensor.alza = Math.asin(entre(v.y, -1, 1));
  v.set(1, 0, 0).applyQuaternion(sensor.cruda); sensor.rollo = Math.asin(entre(-v.y, -1, 1));
  sensor.hay = true; sensor.vez = performance.now();
  if (sensor.centrarYa) { sensor.centrarYa = false; sensor.giro0 = sensor.giro; sensor.alza0 = sensor.alza; sensor.rollo0 = entre(sensor.rollo, -0.35, 0.35); avisos.centrado?.(); }
}
export const centrarSensor = () => { sensor.centrarYa = true; };
export const escuchar = (si) => { sensor.hay = false; sensor.centrarYa = true; sensor.cuarto = 0; window[si ? "addEventListener" : "removeEventListener"]("deviceorientation", alOrientar); };
const vuelta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Desvíos respecto al centro: a la derecha y hacia arriba son positivos
// k: sensibilidad del giroscopio. Al centrar, la inclinación con que lo sostienes pasa a ser "derecho"
export const desvio = () => ({ giro: vuelta(sensor.giro0 - sensor.giro), alza: sensor.alza - sensor.alza0, rollo: sensor.rollo - sensor.rollo0 });

export function arrastre() { const r = [arrastreX, arrastreY]; arrastreX = arrastreY = 0; return r; }

// ---------- Lectura por cuadro ----------
// Un botón es todo o nada; esta rampa cortísima evita el tirón sin que se sienta lento
const rampa = { ix: 0, iy: 0, dx: 0, dy: 0 }; let antes = 0;
const suave = (k, meta, paso) => (rampa[k] += entre(meta - rampa[k], -paso, paso));
const eje = (mas, menos) => (teclas.has(mas) ? 1 : 0) - (teclas.has(menos) ? 1 : 0);
export function leer() {
  let pad = null; try { pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.axes.length >= 2) ?? null; } catch { /* no permitido aquí */ }
  const a = (i) => curva(pad?.axes[i] ?? 0, 0.14), b = (i) => !!pad?.buttons[i]?.pressed;
  const ya = performance.now(), paso = Math.min(0.05, (ya - antes) / 1000) * 8; antes = ya; const suma = (x, y) => entre(x + y, -1, 1), pedal = pedalDer ? -1 : pedalIzq ? 1 : 0, sube = mando.pedalesDeAltura ? pedal : 0; // si pisas los dos, gana el freno
  mando.izq.x = suma(suave("ix", suma(dedos.izq.x, eje("ArrowRight", "ArrowLeft")), paso), a(0)); mando.izq.y = suma(suave("iy", suma(dedos.izq.y + sube, eje("ArrowUp", "ArrowDown")), paso), -a(1));
  mando.der.x = suma(suave("dx", eje("KeyD", "KeyA"), paso), a(2)); mando.der.y = suma(suave("dy", suma(dedos.der.y + pedal - sube, eje("KeyW", "KeyS")), paso), -a(3));
  mando.turbo = turboDedo || teclas.has("ShiftLeft") || b(7) || b(0); mando.pulso = pulsoDedo || teclas.has("Space") || b(5) || b(2);
  if (pad) {
    if (pad.axes.some((x) => Math.abs(x) > 0.4)) mando.conPad = true;
    const ahora = [b(7) || b(0), b(3), b(9), b(1)], [t, vi, pa, ce] = ahora.map((x, i) => x && !padAntes[i]); padAntes = ahora;
    if (t) avisos.turbo(); if (vi) avisos.vista(); if (pa) avisos.pausa(); if (ce) avisos.centrar();
  } else { mando.conPad = false; padAntes = []; }
  return mando;
}
const sueltas = [];
export function soltarTodo() { sueltas.forEach((f) => f()); teclas.clear(); turboDedo = pulsoDedo = pedalIzq = pedalDer = false; for (const b of document.querySelectorAll(".pedal, .accion")) b.classList.remove("viva"); for (const k in rampa) rampa[k] = 0; arrastreX = arrastreY = 0; mando.conPad = false; }

// ---------- Pantalla táctil ----------
// Grupo de botones fijos. El dedo puede deslizarse de uno a otro sin levantarse, y en las esquinas de la cruceta aprieta dos
function grupo(id, lado) {
  const g = $(id), d = dedos[lado], dedosAqui = new Map(), botones = [...g.children];
  const contar = () => {
    let x = 0, y = 0; for (const [a, b] of dedosAqui.values()) { x += a; y += b; } d.x = entre(x, -1, 1); d.y = entre(y, -1, 1);
    for (const b of botones) b.classList.toggle("viva", { sube: d.y > 0, baja: d.y < 0, izquierda: d.x < 0, derecha: d.x > 0 }[b.dataset.b]);
  };
  const leerDedo = (e) => {
    const c = g.getBoundingClientRect(), x = (e.clientX - c.left) / c.width * 2 - 1, y = 1 - (e.clientY - c.top) / c.height * 2;
    dedosAqui.set(e.pointerId, lado === "der" ? [0, y >= -0.14 ? 1 : -1] : [Math.abs(x) > 0.34 ? Math.sign(x) : 0, Math.abs(y) > 0.34 ? Math.sign(y) : 0]); contar();
  };
  const soltar = (e) => { if (dedosAqui.delete(e.pointerId)) contar(); };
  g.addEventListener("pointerdown", (e) => { try { g.setPointerCapture(e.pointerId); } catch { /* dedo ya suelto */ } leerDedo(e); });
  g.addEventListener("pointermove", (e) => { if (dedosAqui.has(e.pointerId)) leerDedo(e); });
  for (const f of ["pointerup", "pointercancel", "lostpointercapture"]) g.addEventListener(f, soltar);
  sueltas.push(() => { dedosAqui.clear(); contar(); });
}
function sostener(boton, si, no) {
  boton.addEventListener("pointerdown", (e) => { try { boton.setPointerCapture(e.pointerId); } catch { /* */ } boton.classList.add("viva"); si(); });
  for (const f of ["pointerup", "pointercancel", "lostpointercapture"]) boton.addEventListener(f, () => { boton.classList.remove("viva"); no(); });
}

// acciones: { turbo, vista, pausa, centrar, centrado }; estaActivo dice si hay vuelo en marcha
export function preparar(acciones, estaActivo) {
  avisos = acciones; activo = estaActivo; grupo("cruz", "izq"); grupo("marcha", "der");
  sostener($("acelera"), () => { pedalIzq = true; }, () => { pedalIzq = false; });
  sostener($("freno"), () => { pedalDer = true; }, () => { pedalDer = false; });
  sostener($("turbo"), () => { turboDedo = true; avisos.turbo(); }, () => { turboDedo = false; });
  sostener($("pulso"), () => { pulsoDedo = true; }, () => { pulsoDedo = false; });
  let id = null, x = 0, y = 0; const m = $("mirar");
  m.addEventListener("pointerdown", (e) => { if (id !== null) return; id = e.pointerId; x = e.clientX; y = e.clientY; try { m.setPointerCapture(id); } catch { /* */ } });
  m.addEventListener("pointermove", (e) => { if (e.pointerId !== id) return; arrastreX += e.clientX - x; arrastreY += e.clientY - y; x = e.clientX; y = e.clientY; });
  for (const f of ["pointerup", "pointercancel", "lostpointercapture"]) m.addEventListener(f, (e) => { if (e.pointerId === id) id = null; });
  sueltas.push(() => { id = null; });
  addEventListener("keydown", (e) => {
    if (!activo()) return;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (e.repeat) return; teclas.add(e.code);
    if (e.code === "ShiftLeft") avisos.turbo(); if (e.code === "KeyV") avisos.vista(); if (e.code === "KeyC") avisos.centrar(); if (e.code === "KeyP" || e.code === "Escape") { e.preventDefault(); avisos.pausa(); }
  });
  addEventListener("keyup", (e) => teclas.delete(e.code));
  addEventListener("blur", soltarTodo);
  // Al girar el celular cambia el centro; sin esto el dron se iría de lado
  (screen.orientation ?? window).addEventListener?.(screen.orientation ? "change" : "orientationchange", () => { centrarSensor(); soltarTodo(); });
  // iPhone: ni lupa ni selección al dejar el dedo quieto. Los botones de un toque conservan su clic
  $("vuelo").addEventListener("touchstart", (e) => { if (!e.target.closest(".toque")) e.preventDefault(); }, { passive: false });
  $("vuelo").addEventListener("contextmenu", (e) => e.preventDefault());
}

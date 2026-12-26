// Menú del taller: estilo, mejoras, turbos y módulos. Guarda todo en este navegador.
import {
  COLORES, ESTILO, MEJORAS, TURBOS, ARMAS, MODULOS, NIVEL_MAX, PUNTOS_TOPE, MODULOS_A_LA_VEZ,
  DISENO_INICIAL, precioPunto, limpiarDiseno, limpiarGaraje,
} from "./reglas.js";

const $ = (id) => document.getElementById(id);
const leer = (k) => { try { return JSON.parse(localStorage.getItem("enjambre." + k)); } catch { return null; } };
export const guardar = (k, v) => { try { localStorage.setItem("enjambre." + k, JSON.stringify(v)); } catch { /* sin memoria: se juega igual */ } };

export const garaje = limpiarGaraje(leer("garaje"));
export let diseno = limpiarDiseno(leer("diseno") ?? DISENO_INICIAL, garaje.puntos);
diseno.modulos = diseno.modulos.filter((m) => garaje.modulos.includes(m));
if (!garaje.turbos.includes(diseno.turbo)) diseno.turbo = 0;
if (!garaje.armas.includes(diseno.arma)) diseno.arma = 0;
export const preferencias = {
  modo: "solo", sala: "", juego: "carrera", ambiente: 0, control: "volante", version: 0, vista: "lugar", ayuda: 0,
  sensibilidad: 1, gsens: 1, gquieta: 0.06, ginvertir: false, botones: 1, lente: 66, zurdo: false, autoavance: false, invertir: false, vibrar: true, sonido: true, practica: false,
};
{ // lo guardado solo entra si es del mismo tipo que el valor de fábrica
  const g = leer("preferencias") ?? {};
  for (const k in preferencias) if (typeof g[k] === typeof preferencias[k] && !Number.isNaN(g[k])) preferencias[k] = g[k];
  // Versión 2: se maneja con giroscopio y pedales. Se cambia una sola vez; después manda lo que elija el jugador
  if (preferencias.version < 2) { preferencias.version = 2; preferencias.control = "volante"; guardar("preferencias", preferencias); }
}

let pestana = "estilo", alCambiar = () => {};
const libres = () => garaje.puntos - MEJORAS.reduce((s, [k]) => s + diseno[k], 0);

export function ganar(tuercas) { garaje.tuercas += tuercas; guardar("garaje", garaje); pintar(); }

const SECCIONES = [
  ["tamano", "Tamaño"], ["forma", "Forma"], ["cuerpo", "Color del cuerpo"], ["detalle", "Color de detalle"], ["luces", "Color de luces"],
  ["patron", "Dibujo"], ["cara", "Frente"], ["helices", "Hélices"], ["accesorio", "Accesorio"], ["estela", "Estela al volar"],
];
const boton = (clave, i, dentro, extra = "") =>
  `<button data-a="poner" data-k="${clave}" data-i="${i}" aria-pressed="${diseno[clave] === i}" ${extra}>${dentro}</button>`;

// Lista de cosas de las que solo se lleva una a la vez
const deUno = (lista, clave, mias) => lista.map((t, i) => {
  const puesto = diseno[clave] === i;
  return `<div class="fila ${puesto ? "puesto" : ""}"><span><b>${t.nombre}</b>${t.texto}</span>${mias.includes(i)
    ? `<button data-a="llevar" data-k="${clave}" data-i="${i}" ${puesto ? "disabled" : ""}>${puesto ? "Puesto" : "Poner"}</button>` : compra(clave, i, t.precio)}</div>`;
}).join("");

const PANELES = {
  estilo: () => SECCIONES.map(([k, titulo]) => `<h3>${titulo}</h3>` + (ESTILO[k]
    ? `${k === "tamano" ? "<p>Micro mide 20 cm y es el más ágil. Pequeño, 40 cm. Grande, 80 cm, y aguanta un golpe más.</p>" : ""}<div class="opciones">${ESTILO[k].map((n, i) => boton(k, i, n)).join("")}</div>`
    : `<div class="colores">${COLORES.map(([n, c], i) => boton(k, i, "", `style="background:${c}" aria-label="${n}"`)).join("")}</div>`)).join(""),

  mejoras: () => {
    const quedan = libres(), precio = precioPunto(garaje.puntos), tope = garaje.puntos >= PUNTOS_TOPE;
    return `<p>Reparte tus puntos como quieras y cámbialos cuando quieras. Te ${quedan === 1 ? "queda 1 punto" : `quedan ${quedan} puntos`} de ${garaje.puntos}.</p>` +
      MEJORAS.map(([k, n, t]) => `<div class="fila"><span><b>${n}</b>${t}</span><span class="nivel">
        <button data-a="nivel" data-k="${k}" data-i="-1" aria-label="Quitar a ${n}" ${diseno[k] ? "" : "disabled"}>−</button>
        ${Array.from({ length: NIVEL_MAX }, (_, i) => `<i class="${i < diseno[k] ? "si" : ""}"></i>`).join("")}
        <button data-a="nivel" data-k="${k}" data-i="1" aria-label="Sumar a ${n}, nivel ${diseno[k]}" ${quedan && diseno[k] < NIVEL_MAX ? "" : "disabled"}>+</button></span></div>`).join("") +
      `<div class="fila"><span><b>Un punto más</b>${tope ? "Ya tienes todos los que se pueden usar" : `Hasta llegar a ${PUNTOS_TOPE}`}</span>${
        tope ? "" : compra("punto", 0, precio)}</div>`;
  },

  turbos: () => deUno(TURBOS, "turbo", garaje.turbos),
  armas: () => "<p>Se usan en Batalla. Apunta a un rival y suelta.</p>" + deUno(ARMAS, "arma", garaje.armas),

  modulos: () => `<p>Lleva hasta ${MODULOS_A_LA_VEZ} a la vez.</p>` + MODULOS.map((m, i) => {
    const mio = garaje.modulos.includes(i), puesto = diseno.modulos.includes(i), lleno = diseno.modulos.length >= MODULOS_A_LA_VEZ;
    return `<div class="fila ${puesto ? "puesto" : ""}"><span><b>${m.nombre}</b>${m.texto}</span>${
      mio ? `<button data-a="modulo" data-i="${i}" ${!puesto && lleno ? "disabled" : ""}>${puesto ? "Quitar" : lleno ? "Sin espacio" : "Poner"}</button>` : compra("modulo", i, m.precio)}</div>`;
  }).join(""),
};
const compra = (que, i, precio) => garaje.tuercas >= precio
  ? `<button class="compra" data-a="comprar" data-k="${que}" data-i="${i}">${precio} tuercas</button>`
  : `<button disabled>Faltan ${precio - garaje.tuercas}</button>`;

function pintar() {
  $("tuercas").textContent = garaje.tuercas;
  $("panel").innerHTML = PANELES[pestana](); // solo textos del propio juego; el nombre va en su campo
  $("panel").setAttribute("aria-labelledby", "p-" + pestana);
  for (const b of $("pestanas").children) { const si = b.dataset.p === pestana; b.setAttribute("aria-selected", si); b.tabIndex = si ? 0 : -1; }
}
function aplicar() { guardar("diseno", diseno); guardar("garaje", garaje); pintar(); alCambiar(diseno); }

const ACCIONES = {
  poner: (k, i) => { diseno[k] = i; },
  nivel: (k, i) => { if (i < 0 ? diseno[k] > 0 : libres() > 0 && diseno[k] < NIVEL_MAX) diseno[k] += i; },
  llevar: (k, i) => { diseno[k] = i; },
  modulo: (_, i) => { diseno.modulos = diseno.modulos.includes(i) ? diseno.modulos.filter((m) => m !== i) : [...diseno.modulos, i].slice(0, MODULOS_A_LA_VEZ); },
  comprar: (k, i) => {
    const precio = k === "punto" ? precioPunto(garaje.puntos) : { turbo: TURBOS, arma: ARMAS, modulo: MODULOS }[k][i].precio;
    if (garaje.tuercas < precio) return;
    garaje.tuercas -= precio;
    if (k === "punto") garaje.puntos++;
    if (k === "turbo") { garaje.turbos.push(i); diseno.turbo = i; }
    if (k === "arma") { garaje.armas.push(i); diseno.arma = i; }
    if (k === "modulo") { garaje.modulos.push(i); if (diseno.modulos.length < MODULOS_A_LA_VEZ) diseno.modulos.push(i); }
  },
};

export function abrirTaller(cambio) {
  alCambiar = cambio;
  $("nombre").value = diseno.nombre;
  $("nombre").addEventListener("input", (e) => { diseno.nombre = limpiarDiseno({ nombre: e.target.value }).nombre; guardar("diseno", diseno); });
  $("pestanas").addEventListener("click", (e) => { const p = e.target.dataset.p; if (p) { pestana = p; pintar(); $("panel").scrollTop = 0; } });
  $("pestanas").addEventListener("keydown", (e) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!paso) return;
    const todos = Object.keys(PANELES); pestana = todos[(todos.indexOf(pestana) + paso + todos.length) % todos.length];
    pintar(); $("p-" + pestana).focus();
  });
  $("panel").addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const { a, k, i } = b.dataset;
    ACCIONES[a](k, Number(i)); aplicar();
    ($("panel").querySelector(`[data-a="${a}"][data-i="${i}"]${k ? `[data-k="${k}"]` : ""}:not(:disabled)`) ?? $("panel")).focus({ preventScroll: true });
  });
  $("azar").addEventListener("click", () => {
    const al = (n) => Math.floor(Math.random() * n);
    for (const k in ESTILO) if (k !== "tamano") diseno[k] = al(ESTILO[k].length);
    diseno.cuerpo = al(COLORES.length);
    diseno.detalle = (diseno.cuerpo + 1 + al(COLORES.length - 1)) % COLORES.length;
    diseno.luces = [0, 1, 2, 3, 4, 5, 7, 8, 9, 12][al(10)]; // sin tonos apagados: las luces deben verse
    aplicar();
  });
  pintar();
}

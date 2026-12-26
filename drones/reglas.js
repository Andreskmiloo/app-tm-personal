// Reglas del juego, sin pantalla ni red. Corre igual en el navegador y en Node.

export const COLORES = [
  ["Tomate", "#f0381e"], ["Mandarina", "#ff8a1f"], ["Limón", "#ffd21f"], ["Lima", "#8fd422"],
  ["Menta", "#2fcf9f"], ["Cielo", "#2fa8f0"], ["Azul", "#2747e0"], ["Uva", "#7a35d6"],
  ["Chicle", "#ff5fa8"], ["Blanco", "#ffffff"], ["Plata", "#aeb4bd"], ["Negro", "#1b1b20"], ["Oro", "#f2b632"], ["Sangre", "#b30d18"],
];

// Cada opción de estilo y sus valores. El número guardado es la posición en la lista.
export const ESTILO = {
  tamano: ["Micro", "Pequeño", "Grande"],
  forma: ["Cuadro", "Avispa", "Araña", "Manta"],
  helices: ["Dos palas", "Tres palas", "Pétalo", "Sierra"],
  patron: ["Liso", "Franjas", "Damero", "Puntos", "Rayo"],
  cara: ["Tranquilo", "Bravo", "Feliz", "Cíclope", "Robot"],
  accesorio: ["Ninguno", "Antena", "Corona", "Cuernos", "Aleta", "Gorra"],
  estela: ["Ninguna", "Confeti", "Burbujas", "Cubos"],
};

export const JUEGOS = ["carrera", "batalla"];
export const AMBIENTES = ["Juguetes", "Selva", "Espacio", "Océano", "Estadio", "Fábrica", "Calle"];
export const ORDEN_AMBIENTES = [6, 4, 5, 2, 3, 1, 0]; // como se muestran en el menú
export const AROS = 10, VUELTAS = 3, META = AROS * VUELTAS;
// escala del modelo, radio de choque en metros y cuánto cambia el vuelo
export const TAMANOS = [
  { escala: 0.22, radio: 0.1, velocidad: 1.1, respuesta: 1.35, escudos: 3 },
  { escala: 0.42, radio: 0.17, velocidad: 1, respuesta: 1, escudos: 3 },
  { escala: 0.8, radio: 0.28, velocidad: 0.95, respuesta: 0.75, escudos: 4 },
];
export const BONO_META = [40, 25, 10]; // puntos extra por llegar primero, segundo o tercero

export const NIVEL_MAX = 4;
export const PUNTOS_INICIO = 4;
export const PUNTOS_TOPE = 8; // menos que 3 x 4: ningún dron puede tenerlo todo al máximo
export const precioPunto = (tengo) => 60 + (tengo - PUNTOS_INICIO) * 40;

export const MEJORAS = [
  ["motor", "Motor", "Vuela más rápido"],
  ["bateria", "Batería", "Más energía para el turbo y los pulsos"],
  ["agilidad", "Agilidad", "Frena y gira con más precisión"],
];

// empuje: cuánto multiplica la velocidad. gasto: energía por segundo.
// Con "salto" (metros), el turbo es un toque y "gasto" se cobra una vez.
export const TURBOS = [
  { nombre: "Clásico", texto: "Empuje parejo mientras lo mantienes", empuje: 1.7, gasto: 26, precio: 0 },
  { nombre: "Eco", texto: "Empuja menos, pero dura mucho más", empuje: 1.4, gasto: 11, precio: 80 },
  { nombre: "Cohete", texto: "El más fuerte; se traga la batería", empuje: 2.5, gasto: 58, precio: 160 },
  { nombre: "Salto", texto: "Un toque y apareces 2,5 metros adelante", empuje: 1, gasto: 28, salto: 2.5, precio: 220 },
];

// gasto: energía por disparo. espera: segundos entre disparos. dano: escudos que quita.
export const ARMAS = [
  { nombre: "Pulso", texto: "Disparos rápidos de energía", gasto: 12, espera: 0.38, dano: 1, vel: 13, precio: 0 },
  { nombre: "Prisma", texto: "Láser instantáneo que rebota en los obstáculos", gasto: 26, espera: 1.2, dano: 1, vel: 0, precio: 140 },
  { nombre: "Burbuja", texto: "Granada que encierra al rival y lo deja flotando", gasto: 30, espera: 1.6, dano: 0, vel: 7.5, precio: 120 },
  { nombre: "Vórtice", texto: "Abre un remolino que se traga a los que estén cerca", gasto: 38, espera: 2.4, dano: 1, vel: 7, precio: 200 },
  { nombre: "Bumerán", texto: "Atraviesa todo y pega al ir y al volver", gasto: 22, espera: 1, dano: 1, vel: 9, precio: 170 },
];

export const MODULOS_A_LA_VEZ = 2;
export const MODULOS = [
  { nombre: "Imán", texto: "Los aros te cuentan desde más lejos", precio: 90 },
  { nombre: "Blindaje", texto: "Un escudo más", precio: 120 },
  { nombre: "Doble cañón", texto: "Pulso dispara de a dos; las demás armas, más seguido", precio: 180 },
  { nombre: "Reparador", texto: "Recupera un escudo cada tanto si no te golpean", precio: 150 },
  { nombre: "Panel solar", texto: "La batería se recarga 50 % más rápido", precio: 110 },
];

const entero = (v, min, max, sino = min) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : sino;
const texto = (v, largo) =>
  typeof v === "string" ? v.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").trim().slice(0, largo) : "";

export const DISENO_INICIAL = {
  nombre: "", tamano: 1, forma: 0, helices: 0, patron: 1, cara: 1, accesorio: 1, estela: 1,
  cuerpo: 11, detalle: 0, luces: 12,
  motor: 1, bateria: 1, agilidad: 1, turbo: 0, arma: 0, modulos: [],
};

// Deja cualquier diseño (guardado o llegado de otro jugador) dentro de lo permitido.
export function limpiarDiseno(d, puntos = PUNTOS_TOPE) {
  d = d && typeof d === "object" ? d : {};
  const r = { nombre: texto(d.nombre, 14) };
  for (const k in ESTILO) r[k] = entero(d[k], 0, ESTILO[k].length - 1, DISENO_INICIAL[k]);
  for (const k of ["cuerpo", "detalle", "luces"]) r[k] = entero(d[k], 0, COLORES.length - 1, DISENO_INICIAL[k]);
  let quedan = puntos;
  for (const [k] of MEJORAS) quedan -= r[k] = Math.min(quedan, entero(d[k], 0, NIVEL_MAX));
  r.turbo = entero(d.turbo, 0, TURBOS.length - 1);
  r.arma = entero(d.arma, 0, ARMAS.length - 1);
  r.modulos = Array.isArray(d.modulos)
    ? [...new Set(d.modulos.filter((m) => Number.isInteger(m) && MODULOS[m]))].slice(0, MODULOS_A_LA_VEZ) : [];
  return r;
}

export function limpiarGaraje(g) {
  g = g && typeof g === "object" ? g : {};
  const lista = (v, de) => [...new Set((Array.isArray(v) ? v : []).filter((i) => Number.isInteger(i) && de[i]))];
  return {
    tuercas: entero(g.tuercas, 0, 999999, 100),
    puntos: entero(g.puntos, PUNTOS_INICIO, PUNTOS_TOPE),
    turbos: [...new Set([0, ...lista(g.turbos, TURBOS)])],
    armas: [...new Set([0, ...lista(g.armas, ARMAS)])],
    modulos: lista(g.modulos, MODULOS),
    record: entero(g.record, 0, 999999),
  };
}

export function rendimiento(d) {
  const tiene = (m) => d.modulos.includes(m), t = TAMANOS[d.tamano];
  return {
    escala: t.escala, radio: t.radio,
    velocidad: (3.2 + 0.6 * d.motor) * t.velocidad,
    respuesta: (3 + 1.1 * d.agilidad) * t.respuesta,
    energia: 60 + 20 * d.bateria,
    recarga: (9 + 2 * d.bateria) * (tiene(4) ? 1.5 : 1),
    hueco: tiene(0) ? 0.85 : 0.6,
    escudos: t.escudos + (tiene(1) ? 1 : 0),
    arma: ARMAS[d.arma], pulsos: tiene(2) && d.arma === 0 ? 2 : 1, cadencia: tiene(2) && d.arma ? 0.62 : 1,
    repara: { carrera: tiene(3) ? 25 : 0, batalla: tiene(3) ? 10 : 0 },
    turbo: TURBOS[d.turbo],
  };
}

// ---- Rondas y circuito: salen del reloj y de "t0", así todos ven lo mismo sin un servidor que mande.
export const DURA_LISTOS = 4, DURA_JUEGO = 90, DURA_PODIO = 12;
// seg: segundos desde que empezó el juego de esta ronda (negativo durante la cuenta regresiva)
export function ronda(ahora, t0) {
  const largo = DURA_LISTOS + DURA_JUEGO + DURA_PODIO, s = Math.max(0, (ahora - t0) / 1000);
  const n = Math.floor(s / largo), seg = s - n * largo - DURA_LISTOS;
  return seg < 0 ? { n, seg, fase: "listos", resta: -seg }
    : seg < DURA_JUEGO ? { n, seg, fase: "juego", resta: DURA_JUEGO - seg } : { n, seg, fase: "podio", resta: DURA_JUEGO + DURA_PODIO - seg };
}
export function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const semilla = (t0, n) => (Math.floor(t0 / 1000) * 31 + n * 7919) >>> 0;

// ---- Circuito cerrado frente al jugador (que está en el origen mirando hacia -Z). Todo depende solo de "sem".
const TAU = Math.PI * 2;
const resta3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const largo3 = (a) => Math.hypot(a[0], a[1], a[2]);
const punto3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mas3 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const uno3 = (a) => { const l = largo3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function pista(sem, juego = "carrera") {
  const r = azar(sem), f = [r() * TAU, r() * TAU, r() * TAU, r() * TAU], sentido = r() < 0.5 ? 1 : -1;
  const crudo = (u) => {
    const a = sentido * u * TAU, k = 1 + 0.12 * Math.sin(2 * a + f[0]) + 0.07 * Math.sin(3 * a + f[1]);
    return [5.4 * k * Math.sin(a), 0.55 + 0.62 * Math.sin(a + f[2]) + 0.28 * Math.sin(2 * a + f[3]), -6.2 + 3.2 * k * Math.cos(a)];
  };
  // Tabla por longitud: así los aros quedan a la misma distancia uno de otro
  const N = 256, tabla = [0]; for (let i = 1; i <= N; i++) tabla[i] = tabla[i - 1] + largo3(resta3(crudo(i / N), crudo((i - 1) / N)));
  const largo = tabla[N];
  const en = (u) => { // u: vueltas recorridas
    const q = (u - Math.floor(u)) * largo; let a = 0, b = N;
    while (b - a > 1) { const m = (a + b) >> 1; if (tabla[m] <= q) a = m; else b = m; }
    return crudo((a + (q - tabla[a]) / (tabla[b] - tabla[a])) / N);
  };
  const marco = (u) => { // hacia dónde va la pista ahí, y sus ejes de lado y de alto
    const t = uno3(resta3(en(u + 0.004), en(u - 0.004))), lado = uno3([-t[2], 0, t[0]]);
    return { p: en(u), t, lado, alto: [lado[1] * t[2] - lado[2] * t[1], lado[2] * t[0] - lado[0] * t[2], lado[0] * t[1] - lado[1] * t[0]] };
  };
  const aros = Array.from({ length: AROS }, (_, i) => {
    const m = marco((i + 0.6) / AROS);
    return { ...m, mueve: i % 3 === 2 ? { eje: r() < 0.5 ? m.lado : [0, 1, 0], w: TAU / (3 + r() * 1.2), fase: r() * TAU } : null };
  });
  const mezcla = ["barrera", "laser", "impulsor", "barrera", "laser", "impulsor"];
  for (let i = 5; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [mezcla[i], mezcla[k]] = [mezcla[k], mezcla[i]]; }
  // Los tres primeros tramos van limpios para tomar ritmo
  const trampas = juego === "carrera" ? mezcla.map((tipo, i) => ({ tipo, antesDe: i + 4, ...marco((i + 3 + 1.1) / AROS), fase: r() * TAU, w: (r() < 0.5 ? 1 : -1) * TAU / (3 + r() * 0.8) })) : [];

  // Obstáculos flotantes: cerca de la pista de carreras, nunca encima
  const curva = Array.from({ length: 120 }, (_, i) => en(i / 120)), obst = [], quiero = juego === "batalla" ? 8 : 5;
  for (let i = 0; i < 600 && obst.length < quiero; i++) {
    const a = r() * TAU, l = Math.sqrt(r()), radio = 0.34 + r() * 0.24, p = [Math.sin(a) * l * 6.4, -0.6 + r() * 2.4, -6.2 + Math.cos(a) * l * 3.6];
    const cerca = Math.min(...curva.map((c) => largo3(resta3(c, p))));
    const libre = largo3(resta3(p, en(0))) > 2.2 && (juego === "batalla" || cerca > radio + 0.85);
    if (libre && obst.every((o) => largo3(resta3(o.p, p)) > 1.7)) obst.push({ p, r: radio });
  }
  return { sem, juego, largo, en, marco, aros, trampas, obst, salida: marco(0) };
}
// Centro del aro i en el segundo "seg"
export function centroAro(pi, i, seg) {
  const a = pi.aros[i % AROS];
  return a.mueve ? mas3(a.p, a.mueve.eje, Math.sin(seg * a.mueve.w + a.mueve.fase) * 0.45) : a.p;
}
// Lugar al azar dentro de la arena: cápsulas y paseo de los rivales en batalla
export function lugar(sem, i) {
  const r = azar((sem ^ Math.imul(i + 1, 2654435761)) >>> 0), a = r() * TAU, l = Math.sqrt(r());
  return [Math.sin(a) * l * 5.2, -0.4 + r() * 2.1, -6 + Math.cos(a) * l * 3];
}

export const BRAZO = 1.05, RAYO = 1.25, CICLO_LASER = 2.8;
export const anguloBarrera = (t, seg) => t.fase + seg * t.w;
export function estadoLaser(t, seg) {
  const x = (((seg + t.fase) % CICLO_LASER) + CICLO_LASER) % CICLO_LASER;
  return x < 1.1 ? "si" : x > CICLO_LASER - 0.6 ? "aviso" : "no";
}
const alTramo = (p, a, b) => { // distancia de un punto a un segmento
  const d = resta3(b, a), k = Math.min(1, Math.max(0, punto3(resta3(p, a), d) / punto3(d, d)));
  return largo3(resta3(p, mas3(a, d, k)));
};
export function toca(t, p, radio, seg) {
  if (t.tipo === "barrera") {
    const a = anguloBarrera(t, seg), punta = mas3(mas3(t.p, t.lado, Math.cos(a) * BRAZO), t.alto, Math.sin(a) * BRAZO);
    return alTramo(p, t.p, punta) < 0.07 + radio;
  }
  return t.tipo === "laser" && estadoLaser(t, seg) === "si" && alTramo(p, mas3(t.p, t.lado, -RAYO), mas3(t.p, t.lado, RAYO)) < 0.04 + radio;
}
// Punto hacia el que conviene volar: el aro, o el lado libre de la trampa que haya antes. Lo usa la ayuda de vuelo.
export function guiaSegura(pi, hechos, pos, rapidez, seg) {
  const i = hechos % AROS, a = pi.aros[i], c = centroAro(pi, i, seg + 0.15), falta = punto3(resta3(pos, c), a.t);
  for (const t of pi.trampas) {
    if (t.tipo === "impulsor" || t.antesDe !== i) continue; const d = resta3(pos, t.p), al = punto3(d, t.t); if (al > 0.15 || al < -1.7 || largo3(d) > 1.9) continue;
    if (t.tipo === "laser") return mas3(mas3(t.p, t.alto, 0.52), t.t, 0.35);
    const an = anguloBarrera(t, seg + Math.min(0.8, Math.max(0, -al) / Math.max(1.2, rapidez))); return mas3(mas3(mas3(t.p, t.lado, -Math.cos(an) * 0.62), t.alto, -Math.sin(an) * 0.62), t.t, 0.35);
  }
  // Se pasó sin cruzarlo: lo cruza de vuelta, que también vale. Si no, apunta un poco más allá para cruzarlo derecho
  return falta > 0.12 ? mas3(c, a.t, -0.5) : falta > -0.8 ? mas3(c, a.t, 0.6) : mas3(c, a.t, -0.3);
}
// ¿Pasó de un lado al otro del disco entre dos cuadros?
export function cruza(antes, ahora, centro, normal, radio) {
  const a = punto3(resta3(antes, centro), normal), b = punto3(resta3(ahora, centro), normal);
  if (a * b > 0 || a === b) return false;
  return largo3(resta3(mas3(antes, resta3(ahora, antes), a / (a - b)), centro)) < radio;
}

// Orden: quien llegó antes a la meta, luego quien lleva más aros; los eliminados, al final.
export const ordenar = (lista, juego) => [...lista].sort((a, b) => juego === "carrera"
  ? (a.meta || 1e9) - (b.meta || 1e9) || (a.fuera ? 1 : 0) - (b.fuera ? 1 : 0) || b.aros - a.aros || b.puntos - a.puntos : b.puntos - a.puntos);

export const PUNTOS = { aro: 10, racha: 2, impacto: 5, derribo: 15 };
export const tuercasPorRonda = (puntos) => Math.round(puntos / 5);

// ---- Lo que llega de otros jugadores nunca se usa sin pasar por aquí.
const num = (v, m) => (Number.isFinite(v) ? Math.min(m, Math.max(-m, v)) : 0);
const vec = (v, m) =>
  Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every(Number.isFinite) ? v.slice(0, 3).map((x) => num(x, m)) : null;
export function leerJugador(p) {
  if (!p || typeof p !== "object") return null;
  const pos = vec(p.p, 15);
  if (!pos) return null;
  const f = Array.isArray(p.f) ? p.f : [], h = Array.isArray(p.h) ? p.h : [];
  return {
    pos, vel: vec(p.v, 25) || [0, 0, 0], giro: num(p.y, 1e4),
    puntos: entero(p.a, 0, 99999), ronda: entero(p.r, 0, 1e9), escudos: entero(p.e, 0, 5), fuera: p.o === 1, preso: p.b === 1,
    aros: entero(p.i, 0, META), meta: Number.isFinite(p.m) && p.m > 0 ? num(p.m, DURA_JUEGO) : 0,
    juego: JUEGOS[entero(p.g?.[0], 0, 1)], ambiente: entero(p.g?.[1], 0, AMBIENTES.length - 1),
    t0: Number.isFinite(p.t0) ? p.t0 : 0,
    tiro: { n: entero(f[0], 0, 1e9), desde: vec(f[1], 15), hacia: vec(f[2], 1), pulsos: entero(f[3], 1, 2), arma: entero(f[4], 0, ARMAS.length - 1) },
    golpe: { n: entero(h[0], 0, 1e9), de: texto(h[1], 64), derribo: h[2] === 1 },
    diseno: p.d,
  };
}
// Reloj común: manda la partida que empezó primero, si la hora es creíble. Ella pone también juego y ambiente.
export function acordar(mia, suyas, ahora) {
  return suyas.reduce((m, p) => (p.t0 > ahora - 864e5 && p.t0 < m.t0 ? p : m), mia);
}

// Camino del Prisma: tramos rectos que rebotan en los obstáculos. Sale igual en todos los celulares.
export function caminoPrisma(desde, hacia, obst, rebotes = 3, alcance = 16) {
  const puntos = [desde]; let p = desde, d = uno3(hacia), queda = alcance;
  for (let i = 0; i <= rebotes; i++) {
    let mejor = null;
    for (const o of obst) {
      const m = resta3(p, o.p), b = punto3(m, d), c = punto3(m, m) - o.r * o.r, D = b * b - c; if (c < 0 || b > 0 || D < 0) continue;
      const t = -b - Math.sqrt(D); if (t > 1e-4 && t < queda && (!mejor || t < mejor.t)) mejor = { t, o };
    }
    if (!mejor) { puntos.push(mas3(p, d, queda)); break; }
    p = mas3(p, d, mejor.t); queda -= mejor.t; puntos.push(p);
    const n = uno3(resta3(p, mejor.o.p)); d = uno3(mas3(d, n, -2 * punto3(d, n))); p = mas3(p, n, 0.002);
  }
  return puntos;
}
export const lejosDelCamino = (p, puntos) => Math.min(...puntos.slice(1).map((b, i) => alTramo(p, puntos[i], b)));

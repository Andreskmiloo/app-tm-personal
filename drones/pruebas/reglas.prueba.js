// node drones/pruebas/reglas.prueba.js
import assert from "node:assert/strict";
import * as R from "../reglas.js";

const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let n = 0; const prueba = (t, f) => { f(); n++; console.log("bien:", t); };

prueba("un diseño dañado queda dentro de lo permitido", () => {
  for (const malo of [null, 5, "x", [], { motor: 9, bateria: 9, agilidad: 9, modulos: [1, 1, 99, 2, 3], forma: -4, cuerpo: NaN, nombre: "<b>\u202ehola que largo nombre" }]) {
    const l = R.limpiarDiseno(malo);
    assert(l.motor + l.bateria + l.agilidad <= R.PUNTOS_TOPE); assert(l.modulos.length <= 2); assert(l.nombre.length <= 14);
    for (const k in R.ESTILO) assert(R.ESTILO[k][l[k]] !== undefined, k);
    R.rendimiento(l);
  }
});
prueba("un garaje dañado también", () => {
  for (const malo of [null, { tuercas: -5, turbos: "no", modulos: [7, 1.5, 0], puntos: 99 }]) { const g = R.limpiarGaraje(malo); assert(g.tuercas >= 0 && g.puntos <= 8 && g.turbos.includes(0)); assert(g.modulos.every((m) => R.MODULOS[m])); }
});
prueba("datos falsos de otros jugadores no rompen ni se salen de límites", () => {
  for (const malo of [null, 3, {}, { p: "x" }, { p: [1, NaN, 2] }, { p: [1] }]) assert.equal(R.leerJugador(malo), null);
  const p = R.leerJugador({ p: [1e9, 0, -1e9], v: "z", y: Infinity, a: -4, e: 99, f: [1, [1, 2], null], h: "x", g: "q", t0: "ya", m: -3, i: 1e6 });
  assert.deepEqual(p.pos, [15, 0, -15]); assert.equal(p.escudos, 5); assert.equal(p.aros, R.META); assert.equal(p.tiro.desde, null); assert(R.JUEGOS.includes(p.juego));
});
prueba("manda la partida más antigua y se ignoran horas imposibles", () => {
  const ahora = 1e12, mia = { t0: ahora };
  assert.equal(R.acordar(mia, [{ t0: ahora - 5000 }, { t0: ahora - 9e9 }, { t0: ahora + 5 }], ahora).t0, ahora - 5000); assert.equal(R.acordar(mia, [], ahora), mia);
});
prueba("las fases de la ronda van en orden", () => {
  const f = [0, 3.9, 4, 93.9, 94, 105.9, 106].map((s) => R.ronda(s * 1000, 0)); assert.deepEqual(f.map((x) => x.fase), ["listos", "listos", "juego", "juego", "podio", "podio", "listos"]); assert.equal(f[6].n, 1);
});
prueba("el orden de llegada es correcto", () => {
  const l = [{ id: "fuera", aros: 28, fuera: true, puntos: 9 }, { id: "corre", aros: 5, puntos: 0 }, { id: "2", aros: 30, meta: 41, puntos: 0 }, { id: "1", aros: 30, meta: 39, puntos: 0 }];
  assert.deepEqual(R.ordenar(l, "carrera").map((x) => x.id), ["1", "2", "corre", "fuera"]);
});
prueba("500 circuitos: iguales para todos, dentro de la arena y siempre con paso", () => {
  for (let s = 1; s <= 500; s++) {
    const a = R.pista(s * 7919), b = R.pista(s * 7919);
    assert.deepEqual(a.aros.map((_, i) => R.centroAro(a, i, 12.3)), b.aros.map((_, i) => R.centroAro(b, i, 12.3)));
    for (let k = 0; k < 200; k++) {
      const p = a.en(k / 200); assert(Math.abs(p[0]) < 7.2 && p[1] > -0.7 && p[1] < 1.9 && p[2] < -1.8 && p[2] > -11, `fuera ${s} ${p}`);
      for (const o of a.obst) assert(d(p, o.p) > o.r + 0.6);
    }
    for (let i = 0; i < R.AROS; i++) for (const t of a.trampas) assert(d(a.aros[i].p, t.p) > 0.9, `trampa sobre aro ${s} ${i} ${d(a.aros[i].p, t.p)}`);
    for (const t of a.trampas) { assert(d(t.p, a.salida.p) > 1.2); for (let seg = 0; seg < 12; seg += 0.4) assert([[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([x, y]) => !R.toca(t, t.p.map((v, i) => v + t.lado[i] * x + t.alto[i] * y), 0.28, seg)), "sin paso"); }
  }
});
prueba("cruzar cuenta por dentro del aro y no por fuera", () => {
  assert(R.cruza([0, 0, 1], [0.2, 0, -1], [0, 0, 0], [0, 0, 1], 0.6)); assert(!R.cruza([2, 0, 1], [2, 0, -1], [0, 0, 0], [0, 0, 1], 0.6)); assert(!R.cruza([0, 0, 2], [0, 0, 1], [0, 0, 0], [0, 0, 1], 0.6));
});
console.log(`${n} pruebas de reglas: todo bien`);

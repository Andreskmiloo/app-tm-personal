/* Pruebas de la logica del chef. Uso: node pruebas/chef.prueba.js */
'use strict';
const assert = require('assert');
const L = require('../chef/logica.js');
const base = require('../chef/base.json');
let n = 0;
const prueba = (nombre, f) => { f(); n++; console.log('ok  ' + nombre); };
const persona = (x) => Object.assign({ id: 'a', nombre: 'A', tipo: 'mayor', alergias: '', noGusta: '', gusta: '' }, x);
const nada = L.resumenGustos([], [], '2026-12-23');
const todos = (menu) => menu.dias.flatMap((d) => L.MOMENTOS.map((m) => d[m]).filter(Boolean));

prueba('los platos base tienen forma correcta y niveles', () => {
  base.platos.forEach((p) => { const q = L.limpiarPlato(p); assert(q, p.nombre); assert(q.nivel.every((x) => x > 0)); assert(L.MOMENTOS.includes(p.momento)); assert(q.pasos.length === p.pasos.length); });
});
prueba('fechas: lunes, cambio de mes y de año', () => {
  assert.equal(L.lunes('2026-12-23'), '2026-12-21');
  assert.equal(L.lunes('2026-12-27'), '2026-12-21');
  assert.equal(L.sumar('2026-12-31', 1), '2027-01-01');
  assert(!L.esFecha('2026-02-30'));
});
prueba('un plato con alergeno nunca aparece en el menu', () => {
  const casos = { huevo: /huevo|tortilla|pericos/i, leche: /leche|yogur|cuajada|queso/i, 'Alergia al pescado': /tilapia|trucha|at[uú]n|pescado/i, gluten: /pan |avena|trigo/i, lácteos: /leche|yogur|cuajada/i };
  Object.entries(casos).forEach(([al, re]) => {
    const menu = L.menuBase(base.platos, '2026-12-21', [persona({ alergias: al })], nada);
    assert(todos(menu).length >= 14, al + ' deja muy pocos platos');
    todos(menu).forEach((p) => assert(!p.ing.some((i) => re.test(i[0] + ' ')), al + ' en ' + p.nombre));
  });
});
prueba('alergias: sinonimos, plurales, ajustes y negaciones', () => {
  const p = { nombre: 'Arroz', ing: [['Arroz', 1, 'g']], aj: { deportista: 'Agrega un puñado de almendras' } };
  assert.equal(L.choques(p, [persona({ alergias: 'nueces' })]).length, 1);
  assert.equal(L.choques({ nombre: 'Arroz sin queso', ing: [['Arroz', 1, 'g']] }, [persona({ alergias: 'leche' })]).length, 0);
  assert.equal(L.choques({ nombre: 'x', ing: [['Camarones', 1, 'g']] }, [persona({ alergias: 'mariscos' })]).length, 1);
  assert.equal(L.choques({ nombre: 'x', ing: [['Maní', 1, 'g']] }, [persona({ alergias: 'mani, fresa' })]).length, 1);
  assert.equal(L.choques({ nombre: 'x', ing: [['Limones', 1, 'und']] }, [persona({ alergias: 'limón' })]).length, 1);
  assert.equal(L.choques({ nombre: 'Manzana', ing: [['Manzana', 1, 'und']] }, [persona({ alergias: 'maní' })]).length, 0);
});
prueba('menu de 7 dias completo, variado y sin repetir proteina en almuerzos seguidos', () => {
  const m = L.menuBase(base.platos, '2026-12-21', [], nada);
  assert.equal(todos(m).length, 28);
  assert.equal(new Set(m.dias.map((d) => d.almuerzo.nombre)).size, 7);
  for (let i = 1; i < 7; i++) assert.notEqual(m.dias[i].almuerzo.prot, m.dias[i - 1].almuerzo.prot);
});
prueba('aprende: lo rechazado sale y lo que gusta entra', () => {
  const m = L.menuBase(base.platos, '2026-12-21', [], nada), fuera = m.dias[0].almuerzo.nombre;
  const g = L.resumenGustos([{ plato: fuera, persona: 'a', voto: -1 }, { plato: fuera, persona: 'b', voto: -1 }, { plato: 'Trucha con arroz y brócoli', persona: 'a', voto: 1 }], [], '2026-12-23');
  const m2 = L.menuBase(base.platos, '2026-12-21', [], g).dias.map((d) => d.almuerzo.nombre);
  assert(!m2.includes(fuera)); assert(m2.includes('Trucha con arroz y brócoli'));
});
prueba('una respuesta dañada de Claude no pasa', () => {
  [null, undefined, 'hola', {}, { dias: [] }, { dias: 'x' }, { dias: [null, 3] }, { dias: [{ almuerzo: { nombre: 'x' } }] }].forEach((r) => assert.equal(L.revisarPropuesta(r, base.platos, []).ok, false));
  assert.equal(L.limpiarPlato({ nombre: 'x', ing: [['Arroz', 1, 'g'], { oculto: 'mani' }] }), null);
});
prueba('propuesta con alergeno: se rechaza ese plato y se cubre con uno base', () => {
  const fam = [persona({ alergias: 'maní' })];
  const r = L.revisarPropuesta({ dias: [{ desayuno: 'de2', almuerzo: { nombre: 'Pollo con salsa', ing: [['Pollo', 300, 'g', 'Carnes y pescado'], ['Maní', 50, 'g', 'Granos y despensa']] } }] }, base.platos, fam);
  assert(r.ok); assert.equal(r.rechazos.length, 1); assert.equal(r.dias[0].desayuno.id, 'de2');
  const m = L.menuBase(base.platos, '2026-12-21', fam, nada, r.dias);
  assert.equal(m.dias[0].desayuno.id, 'de2'); assert.equal(todos(m).length, 28);
  todos(m).forEach((p) => assert.equal(L.choques(p, fam).length, 0));
});
prueba('gasto: semana y mes cuadran al cambiar de mes', () => {
  const g = [{ fecha: '2026-11-29', valor: 5 }, { fecha: '2026-11-30', valor: 10 }, { fecha: '2026-12-01', valor: 20 }, { fecha: '2026-12-06', valor: 40 }, { fecha: '2026-12-07', valor: 80 }, { fecha: '2026-12-02', valor: 'x' }];
  const r = L.resumenGasto(g, '2026-12-02', 100);
  assert.equal(r.semana, 70); assert.equal(r.mes, 140); assert.equal(r.queda, 30);
});
prueba('lee pesos como se escriben', () => {
  assert.equal(L.leerPesos('$ 25.000'), 25000); assert.equal(L.leerPesos('25 mil'), 25000); assert.equal(L.leerPesos('1.250.000'), 1250000);
  assert.equal(L.leerPesos('12,5k'), 12500); assert.equal(L.leerPesos('8500'), 8500); assert.equal(L.leerPesos('25.000,00'), 25000); assert.equal(L.leerPesos('-5'), 0); assert.equal(L.leerPesos('hola'), 0);
});
prueba('descuentos: estado, vigencia y primer sabado', () => {
  const d = (id) => base.descuentos.find((x) => x.id === id);
  assert.equal(L.estadoDescuento(d('exito-martes'), '2026-12-23'), 'por confirmar');
  assert.equal(L.estadoDescuento(d('jumbo-martes-bp'), '2026-12-23'), 'confirmado');
  assert.equal(L.estadoDescuento(d('jumbo-martes-bp'), '2027-01-05'), 'vencido');
  assert.equal(L.estadoDescuento(Object.assign({}, d('exito-martes'), { confirmado: '2026-12-20' }), '2026-12-23'), 'confirmado');
  assert.equal(L.estadoDescuento({ oficial: true, hasta: '2026-12-31', dias: [2] }, '2026-12-23'), 'por confirmar');
  assert(L.aplica(d('colsubsidio-sabado'), '2027-01-02')); assert(!L.aplica(d('colsubsidio-sabado'), '2027-01-09'));
  assert(!L.descuentosDe(base.descuentos, '2027-01-05', '2027-01-05').some((x) => x.donde === 'Jumbo' && x.hasta));
});
prueba('mejor dia: ignora tarjetas que no tiene', () => {
  assert.equal(L.mejorDia(base.descuentos, 'Frutas y verduras', '2026-12-23', '').d.id, 'exito-martes');
  assert.equal(L.mejorDia(base.descuentos, 'Frutas y verduras', '2026-12-23', 'Olímpica').d.id, 'olimpica-miercoles');
});
prueba('hallazgos web: sin enlace seguro, sin dia valido o vencidos no entran como ciertos', () => {
  const r = L.limpiarHallazgos({ promos: [{ donde: 'A', que: 'x', url: 'javascript:alert(1)' }, { donde: 'B', que: 'y', url: 'https://b.co/x', dias: [2, 9, 'z'], pct: 300 }, { donde: 'C', que: 'z', url: 'https://c.co', hasta: '2026-01-01' }] }, 'super', '2026-12-23');
  assert.equal(r.length, 1); assert.deepEqual(r[0].dias, [2]); assert.equal(r[0].pct, 0); assert.equal(L.estadoDescuento(r[0], '2026-12-23'), 'por confirmar');
});
prueba('avisos: persona mayor que come poco o baja de peso', () => {
  const p = persona({ pesos: [{ fecha: '2026-09-01', kg: 50 }, { fecha: '2026-12-20', kg: 47 }], medicinas: 'Warfarina' });
  const c = [1, 2, 3].map((i) => ({ fecha: '2026-12-22', quien: { a: 'poco' } }));
  assert.equal(L.avisos(p, c, '2026-12-23').length, 3);
  assert.equal(L.avisos(persona({}), [], '2026-12-23').length, 0);
});
prueba('lista de mercado suma cantidades', () => {
  const pl = L.limpiarPlato({ nombre: 'x', ing: [['Papa', 600, 'g', 'Frutas y verduras']] });
  const l = L.listaMercado({ dias: [{ almuerzo: pl, comida: pl }] });
  assert.equal(l[0].items.length, 1); assert.equal(L.cantidad(l[0].items[0]), '1,2 kg');
});
prueba('saca JSON entre texto', () => {
  assert.deepEqual(L.sacarJson('Listo:\n```json\n{"promos":[1]}\n``` fin'), { promos: [1] }); assert.equal(L.sacarJson('nada'), null);
});
const precios = require('../chef/precios.json');
prueba('precios: cada ingrediente base tiene regla y el costo suma sus filas', () => {
  base.platos.forEach((p) => p.ing.forEach((i) => assert(precios.ing[i[0]], i[0])));
  base.platos.forEach((p) => { const c = L.costoPlato(p, precios, '2026-12-23'); assert(c.faltan <= 1, p.nombre + ' sin precios'); assert(c.total > 1500 && c.total < 90000, p.nombre + ' ' + c.total); });
});
prueba('precios: la rebaja de un solo dia no se usa los demas dias', () => {
  const x = { ing: { Papa: [{ t: 'O', n: 'Papa', p: 800, l: 1000, d: 20, g: .8, w: 3, u: 'https://o.co' }, { t: 'J', n: 'Papa', p: 900, l: 900, d: 0, g: .9, u: 'https://j.co' }] } };
  assert.equal(L.precioIng(['Papa', 100, 'g'], x, '2026-12-23').tienda, 'O');
  assert.equal(L.precioIng(['papas', 100, 'g'], x, '2026-12-24').tienda, 'J');
  assert.equal(L.precioIng(['Papa', 2, 'und'], x, '2026-12-23'), null);
});
prueba('ofertas: enlace seguro, descuento coherente y cortes de asar bien clasificados', () => {
  assert(precios.ofertas.length > 100);
  precios.ofertas.forEach((o) => {
    assert(L.urlSegura(o.u), o.n); assert(o.l >= o.p && Math.abs((1 - o.p / o.l) * 100 - o.d) < 1, o.n);
    assert(o.d >= 5 || (o.cat === 'Carnes de asar' && o.k), o.n + ' sin rebaja');
  });
  const asar = precios.ofertas.filter((o) => o.cat === 'Carnes de asar');
  ['res', 'pollo', 'cerdo'].forEach((a) => assert(asar.some((o) => o.a === a), a));
  asar.forEach((o) => { assert(/^(res|pollo|cerdo)$/.test(o.a), o.n); assert(!/apanad|jam[oó]n|ahumad|rellen|soya|salchich/i.test(o.n), o.n); if (o.a === 'res') assert(!/pollo|cerdo|fazenda/i.test(o.n), o.n); });
});
prueba('mejores cortes: el kilo mas barato, sin marinados', () => {
  const o = [{ a: 'pollo', n: 'Pechuga Marinada', k: 9000 }, { a: 'pollo', n: 'Pechuga sin piel', k: 20000 }, { a: 'pollo', n: 'Pechuga', k: 23000 }, { a: 'cerdo', n: 'Punta de anca de cerdo', k: 1 }];
  const r = L.mejoresCortes(o); assert.equal(r.length, 1); assert.equal(r[0].o.k, 20000);
  assert(L.mejoresCortes(precios.ofertas).length >= 7);
});
prueba('asados: le tocan res, pollo y cerdo, con tope de 3 carnes rojas y asado el domingo', () => {
  const fam = [persona({ id: 'd', tipo: 'deportista', gusta: 'churrasco, punta de anca, baby beef, carne de res, pollo asado, cerdo asado' })];
  [fam, []].forEach((f) => {
    const m = L.menuBase(base.platos, '2026-12-21', f, nada);
    assert(L.contarRojas(m.dias) <= L.TOPE_ROJA, 'rojas ' + L.contarRojas(m.dias)); assert(m.dias[6].almuerzo.asar);
  });
  const m = L.menuBase(base.platos, '2026-12-21', fam, nada), a = todos(m).filter((p) => p.asar);
  assert(a.length >= 4, 'asados ' + a.length); assert(a.some((p) => p.prot === 'pollo')); assert(L.contarRojas(m.dias) >= 2);
});
prueba('ningun plato con carne pasa de una hora de preparacion', () => {
  base.platos.filter((p) => /res|pollo|cerdo/.test(p.prot)).forEach((p) => assert(p.min > 0 && p.min <= 60, p.nombre + ' ' + p.min));
});
prueba('busqueda de carnes: lo que queda a mas de una hora sale', () => {
  const x = (min) => ({ donde: 'A' + min, que: 'churrasco', url: 'https://b.co/x', min });
  const r = L.limpiarHallazgos({ promos: [x(35), x(61), x('60'), x(null), x('cerca')] }, 'super', '2026-12-23', 60);
  assert.deepEqual(r.map((d) => d.min), [35, 60, undefined, undefined]);
  assert.equal(L.limpiarHallazgos({ promos: [x(90)] }, 'super', '2026-12-23').length, 1);
});
console.log(n + ' pruebas correctas');

#!/usr/bin/env node
/* Escoge las rebajas que de verdad valen la pena para avisar al celular.
 * Uso: node herramientas/avisos.js [--no "lentejas,ahuyama"] [--antes precios-anteriores.json]
 * Cuenta como buena si la tienda anuncia 20 % o mas y ademas el precio queda 15 % por debajo de lo normal en las otras tiendas.
 * --antes deja por fuera lo que ya estaba igual en la lectura pasada. Nada personal vive en este archivo: los gustos llegan como parametro. */
'use strict';
const fs = require('fs'), path = require('path'), L = require('../chef/logica.js');
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : ''; };
const $ = (v) => '$' + Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, '.');
function escoger(precios, base, hoy, no, antes) {
  const fuera = L.partes(no).map(L.norm), sec = {};
  base.platos.concat(base.loncheras).forEach((p) => p.ing.forEach((i) => { sec[i[0]] = i[3]; })); base.nuevos.forEach((x) => { sec[x.n] = x.sec; });
  return Object.keys(precios.ing).map((k) => {
    if (fuera.some((x) => x && (L.norm(k).includes(x) || x.includes(L.norm(k)))) || /canela|guascas|cilantro|apio/i.test(k)) return null;
    const kilo = precios.ing[k].some((r) => r.g), cant = kilo ? 1000 : 1, l = L.comparar([k, cant, kilo ? 'g' : 'und'], precios, hoy).filter((r) => !r.m);
    if (l.length < 3 || l[0].d < 20) return null;
    const otros = l.slice(1).map((r) => r.valor), med = otros[Math.floor((otros.length - 1) / 2)], baja = 1 - l[0].valor / med;
    if (baja < .15) return null;
    const y = antes && L.comparar([k, cant, kilo ? 'g' : 'und'], antes, hoy).filter((r) => !r.m)[0];
    if (y && y.tienda === l[0].tienda && Math.abs(y.valor - l[0].valor) < l[0].valor * .03 && y.d === l[0].d) return null;
    return { k, tienda: l[0].tienda, valor: Math.round(l[0].valor), d: l[0].d, normal: Math.round(med), kilo, url: l[0].u, producto: l[0].n, clase: l[0].clase, v: baja * (sec[k] === 'Carnes y pescado' ? 1.6 : /yogur|leche|papa|arroz|queso|kéfir/i.test(k) ? 1.3 : 1) };
  }).filter(Boolean).sort((a, b) => b.v - a.v);
}
function mensaje(l) {
  let t = ''; for (const x of l) { const p = `${x.k} ${$(x.valor)}${x.kilo ? '/kg' : ' c/u'} en ${x.tienda} (-${x.d}%)`; if ((t + '; ' + p).length > 165) break; t += (t ? '; ' : '') + p; }
  return t ? 'Buenos precios hoy: ' + t + '.' : '';
}
module.exports = { escoger, mensaje };
if (require.main === module) {
  const lee = (f) => JSON.parse(fs.readFileSync(f)), r = path.join(__dirname, '../chef/'), precios = lee(r + 'precios.json'), l = escoger(precios, lee(r + 'base.json'), precios.fecha, arg('no'), arg('antes') ? lee(arg('antes')) : null);
  console.log(JSON.stringify({ fecha: precios.fecha, aviso: mensaje(l), detalle: l.slice(0, 8).map((x) => `${x.k}: ${$(x.valor)}${x.kilo ? ' el kilo' : ' la unidad'} en ${x.tienda}, -${x.d} %, normal ${$(x.normal)}. ${x.producto} ${x.url}`) }, null, 2));
}

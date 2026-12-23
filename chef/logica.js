/* Logica del chef: fechas, alergias, menu, gustos, gasto y descuentos.
 * Funciones puras. Corre en el navegador (window.Logica) y en Node (require). */
(function (raiz) {
  'use strict';

  var MOMENTOS = ['desayuno', 'almuerzo', 'onces', 'comida'];
  var TIPOS = ['mayor', 'deportista', 'adulto'];
  var SECCIONES = ['Frutas y verduras', 'Carnes y pescado', 'Lácteos y huevos', 'Granos y despensa', 'Panadería'];

  /* ---------- texto ---------- */
  function norm(t) {
    return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function corto(t, n) { return String(t == null ? '' : t).trim().slice(0, n); }
  function partes(t) {
    return (Array.isArray(t) ? t : String(t || '').split(/[,;\n]| y /)).map(function (x) { return String(x).trim(); }).filter(Boolean);
  }

  /* ---------- fechas: siempre texto AAAA-MM-DD en hora local ---------- */
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function texto(d) { return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); }
  function fecha(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function esFecha(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && texto(fecha(s)) === s; }
  function sumar(s, n) { var d = fecha(s); d.setDate(d.getDate() + n); return texto(d); }
  function dia(s) { return fecha(s).getDay(); }                       // 0 domingo ... 6 sabado
  function lunes(s) { return sumar(s, -((dia(s) + 6) % 7)); }
  function dias(a, b) { return Math.round((fecha(b) - fecha(a)) / 864e5); }

  /* ---------- alergias: regla dura ---------- */
  var LACTEOS = 'leche queso cuajada yogur yogurt kumis mantequilla crema suero arequipe requeson natilla ricota mozzarella parmesano campesino lacteo kefir';
  var TRIGO = 'trigo pan pasta espagueti fideo macarron harina galleta cebada centeno avena tostada cuscus salvado ponque torta gluten';
  var MARISCOS = 'marisco camaron langostino langosta cangrejo jaiba calamar pulpo mejillon almeja ostra';
  var PESCADO = 'pescado atun salmon tilapia mojarra trucha bagre sardina merluza bocachico basa robalo corvina anchoa';
  var NUECES = 'nuez nueces almendra maranon avellana pistacho pecana macadamia merey fruto seco frutos secos';
  var GRUPOS = {
    leche: LACTEOS, lactosa: LACTEOS, lacteo: LACTEOS, queso: LACTEOS,
    gluten: TRIGO, trigo: TRIGO, celiaco: TRIGO, celiaca: TRIGO, celiaquia: TRIGO, celiaquismo: TRIGO,
    marisco: MARISCOS, camaron: MARISCOS, pescado: PESCADO,
    mani: 'mani cacahuate cacahuete', cacahuate: 'mani cacahuate cacahuete',
    nuez: NUECES, nueces: NUECES, almendra: NUECES, 'fruto seco': NUECES, 'frutos secos': NUECES,
    huevo: 'huevo clara yema mayonesa tortilla omelet perico', soya: 'soya soja tofu', soja: 'soya soja tofu',
    cerdo: 'cerdo tocino jamon chicharron longaniza chorizo costilla', ajonjoli: 'ajonjoli sesamo tahini'
  };
  function singular(p) { return p.length > 4 && /[^s]es$/.test(p) && /[dlnrzj]es$/.test(p) ? p.slice(0, -2) : (p.length > 3 && /s$/.test(p) ? p.slice(0, -1) : p); }
  function terminos(alergia) {
    var a = norm(alergia).replace(/^(alergia|alergica|alergico|intolerancia|intolerante) (a |al )?(la |el |los |las )?/, '');
    if (!a) return [];
    var salida = [a, singular(a)];
    [a, singular(a)].concat(a.split(' ')).forEach(function (k) {
      var g = GRUPOS[k] || GRUPOS[singular(k)];
      if (g) salida = salida.concat(g.split(' ').filter(function (x) { return x !== 'fruto' && x !== 'frutos' && x !== 'seco' && x !== 'secos'; }), g === NUECES ? ['fruto seco', 'frutos secos'] : []);
    });
    return salida.filter(function (x, i) { return x && salida.indexOf(x) === i; });
  }
  function contiene(textoNormal, termino) {
    return new RegExp('(^| )' + termino + '(s|es)?( |$)').test(textoNormal);
  }
  function sinNegados(t) { return norm(t).replace(/(^| )(sin|ni) [a-z]+/g, ' '); }   // «sin queso» no cuenta como queso
  /* Devuelve [{persona, alergia, halla}] con todo lo prohibido que aparece en el plato. */
  function choques(plato, familia) {
    var ing = (plato.ing || []).map(function (x) { return norm(x[0]); }).concat((Array.isArray(plato.casa) ? plato.casa : []).map(norm));
    var aj = plato.aj || {};
    var libre = sinNegados([plato.nombre, listaPasos(plato.pasos).join(' . '), plato.antes || '', aj.mayor, aj.deportista, aj.adulto].join(' . '));
    var salida = [];
    (familia || []).forEach(function (p) {
      partes(p.alergias).forEach(function (al) {
        var t = terminos(al).filter(function (x) { return contiene(libre, x) || ing.some(function (i) { return contiene(i, x); }); })[0];
        if (t) salida.push({ persona: p.nombre, alergia: al, halla: t });
      });
    });
    return salida;
  }
  function choquesTexto(t, familia) { return choques({ nombre: t }, familia); }

  /* ---------- plato: solo pasa lo que tiene forma correcta ---------- */
  /* Pasos de la receta. Acepta la lista o el texto corrido de los menus guardados antes. */
  function listaPasos(x) {
    var l = Array.isArray(x) ? x : String(x || '').replace(/([.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/g, '$1\n').split('\n');
    return l.filter(function (t) { return typeof t === 'string'; }).map(function (t) { return corto(t, 260); }).filter(Boolean).slice(0, 12);
  }
  /* Minutos para el reloj de un paso: el tiempo mas largo que nombra. */
  function minutosPaso(t) {
    var m = 0; String(t || '').replace(/(\d+)\s*min/g, function (_, n) { m = Math.max(m, +n); });
    return m >= 2 && m <= 90 ? m : 0;
  }
  function nivel(x) {
    if (typeof x === 'string') x = { bajo: 1, medio: 2, alto: 3 }[norm(x)];
    x = Math.round(Number(x)); return x >= 1 && x <= 3 ? x : 0;       // 0: sin dato
  }
  function limpiarPlato(p) {
    if (!p || typeof p !== 'object' || typeof p.nombre !== 'string' || !p.nombre.trim() || !Array.isArray(p.ing)) return null;
    var ing = p.ing.map(function (x) {
      if (!Array.isArray(x) || !String(x[0] || '').trim()) return null;
      var c = Number(x[1]);
      return [corto(x[0], 60), isFinite(c) && c > 0 ? c : 0, corto(x[2], 16), SECCIONES.indexOf(x[3]) >= 0 ? x[3] : 'Granos y despensa'];
    });
    if (!ing.length || ing.length > 25 || ing.indexOf(null) >= 0) return null;   // un ingrediente ilegible podria esconder una alergia
    var c = Number(p.costo), aj = p.aj || {}, n = Array.isArray(p.nivel) ? p.nivel : [];
    return {
      id: corto(p.id, 40) || 'c-' + norm(p.nombre).replace(/ /g, '-').slice(0, 36), nombre: corto(p.nombre, 90), ing: ing,
      costo: isFinite(c) && c > 0 && c < 500000 ? Math.round(c) : 0, nivel: [nivel(n[0]), nivel(n[1]), nivel(n[2])],
      aj: { mayor: corto(aj.mayor, 260), deportista: corto(aj.deportista, 260), adulto: corto(aj.adulto, 260) },
      pasos: listaPasos(p.pasos), casa: (Array.isArray(p.casa) ? p.casa : []).filter(function (x) { return typeof x === 'string'; }).map(function (x) { return corto(x, 30); }).filter(Boolean).slice(0, 10), antes: corto(p.antes, 160), min: Math.max(0, Math.min(300, Math.round(Number(p.min)) || 0)), prot: corto(p.prot, 20), asar: p.asar === true
    };
  }

  /* ---------- lo aprendido ---------- */
  function resumenGustos(gustos, comidas, hoy) {
    var platos = {}, recientes = {};
    (gustos || []).forEach(function (g) {
      var k = norm(g.plato); if (!k) return;
      var r = platos[k] = platos[k] || { plato: g.plato, total: 0, personas: {} };
      r.personas[g.persona || 'todos'] = Number(g.voto) > 0 ? 1 : -1;
    });
    Object.keys(platos).forEach(function (k) { var r = platos[k]; r.total = Object.keys(r.personas).reduce(function (s, p) { return s + r.personas[p]; }, 0); });
    (comidas || []).forEach(function (c) {
      var k = norm(c.plato), d = dias(c.fecha, hoy);
      if (d >= 0 && (recientes[k] == null || d < recientes[k])) recientes[k] = d;
    });
    var lista = Object.keys(platos).map(function (k) { return platos[k]; });
    return { platos: platos, recientes: recientes,
             si: lista.filter(function (x) { return x.total > 0; }), no: lista.filter(function (x) { return x.total < 0; }) };
  }

  /* ---------- menu con los platos base ---------- */
  /* Carne roja es res y cerdo: unas 3 porciones por semana como mucho (WCRF). El pollo asado no gasta ese cupo. */
  var ROJA = { res: 1, cerdo: 1 }, TOPE_ROJA = 3;
  function contarRojas(dias) {
    return (dias || []).reduce(function (s, d) { return s + MOMENTOS.filter(function (m) { return d && d[m] && ROJA[d[m].prot]; }).length; }, 0);
  }
  function gustaAsado(familia) {
    return (familia || []).some(function (x) { return partes(x.gusta).some(function (g) { return /churrasco|punta de anca|baby|carne|\bres\b|asad|pollo|cerdo/.test(norm(g)); }); });
  }
  /* c: rojas ya puestas, tope, gusta, domingo (almuerzo del domingo), vispera (sabado) y proteinas de las comidas anteriores. */
  function ajusteAsado(p, c) {
    if (ROJA[p.prot]) {
      if (c.rojas >= c.tope) return -12;
      if (!c.domingo && (c.vispera || c.antes.some(function (x) { return ROJA[x]; }))) return -5;   // no dos seguidas, ni el dia antes del asado
    }
    return p.asar ? (c.gusta ? 3 : 0) + (c.domingo ? 6 + (c.gusta && p.prot === 'res' ? 3 : 0) : 0) : 0;
  }
  /* Sopas, cremas y caldos: a quien no le gustan casi, le tocan maximo TOPE_SOPA por semana. */
  var TOPE_SOPA = 1;
  function esSopa(p) { return /^(sopas?|cremas?|caldos?|changua|ajiaco|consome|sancocho|mazamorra|cuchuco)\b/.test(norm(p && p.nombre)); }
  function pocasSopas(familia) { return (familia || []).some(function (p) { return partes(p.noGusta).some(function (x) { return esSopa({ nombre: x }); }); }); }
  function esRoja(p) { return !!(p && ROJA[p.prot]); }
  /* Numero estable entre 0 y 1: hace que cada semana salga distinta, pero que la misma semana no cambie al recargar. */
  function azar(t) { var n = 7; for (var i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 100003; return n / 100003; }
  /* Sorteo del dia: cambia por completo de una fecha a la siguiente. */
  function dado(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  function puntaje(plato, familia, saber, usados, protAntes) {
    var k = norm(plato.nombre), t = 0;
    if (saber.platos[k]) t += 3 * saber.platos[k].total;
    if (saber.recientes[k] != null && saber.recientes[k] < 10) t -= (10 - saber.recientes[k]) * .4;
    t -= 6 * (usados[k] || 0);
    if (plato.prot && protAntes && protAntes.indexOf(plato.prot) >= 0) t -= 5;
    t -= (plato.nivel[0] + plato.nivel[1] + plato.nivel[2] - 3) * .8;
    t -= plato.costo / 9000;
    var todo = norm(plato.nombre + ' ' + plato.ing.map(function (x) { return x[0]; }).join(' '));
    (familia || []).forEach(function (p) {
      partes(p.noGusta).forEach(function (x) { if (esSopa({ nombre: x })) t -= esSopa(plato) ? 6 : 0; else if (contiene(todo, singular(norm(x)))) t -= 40; });      // lo que no le gusta solo sale si no queda nada mas
      t += Math.min(3, 1.5 * partes(p.gusta).filter(function (x) { return contiene(todo, singular(norm(x))); }).length);
    });
    return t;
  }
  function escoger(base, momento, familia, saber, usados, protAntes, fuera, extra) {
    var mejor = null, mt = -Infinity;
    base.forEach(function (p) {
      if (p.momento !== momento || (fuera || []).indexOf(norm(p.nombre)) >= 0 || choques(p, familia).length) return;
      var t = puntaje(p, familia, saber, usados, protAntes) + (extra ? extra(p) : 0);
      if (t > mt) { mt = t; mejor = p; }
    });
    return mejor ? limpiarPlato(mejor) : null;
  }
  function menuBase(base, inicio, familia, saber, propuesto) {
    var usados = {}, protAntes = [], salida = [], rojas = contarRojas(propuesto), gusta = gustaAsado(familia), pocas = pocasSopas(familia);
    var sopas = pocas ? (propuesto || []).reduce(function (s, d) { return s + MOMENTOS.filter(function (m) { return d && esSopa(d[m]); }).length; }, 0) : -99;
    var guarda = propuesto && propuesto[6] && propuesto[6].almuerzo ? 0 : 1;                        // un cupo queda para el asado del domingo
    function asado(i, m, antes) {
      var domingo = i === 6 && m === 'almuerzo', c = { rojas: rojas, tope: TOPE_ROJA - (domingo ? 0 : guarda), domingo: domingo, vispera: i === 5 && guarda, antes: antes, gusta: gusta };
      return function (p) { return ajusteAsado(p, c) + 1.2 * azar(inicio + p.nombre) - (sopas >= TOPE_SOPA && esSopa(p) ? 40 : 0); };
    }
    for (var i = 0; i < 7; i++) {
      var d = { fecha: sumar(inicio, i) }, hoyProt = [];
      MOMENTOS.forEach(function (m) {
        var p = propuesto && propuesto[i] && propuesto[i][m], antes = m === 'desayuno' || m === 'onces' ? [] : protAntes.concat(hoyProt);
        if (!p) { p = escoger(base, m, familia, saber, usados, antes, [], asado(i, m, antes)); if (p && ROJA[p.prot]) rojas++; if (esSopa(p)) sopas++; }
        d[m] = p || null;
        if (p) { usados[norm(p.nombre)] = (usados[norm(p.nombre)] || 0) + 1; if (m === 'almuerzo' || m === 'comida') hoyProt.push(p.prot); }
      });
      protAntes = hoyProt; salida.push(d);
    }
    return { inicio: inicio, dias: salida };
  }
  /* Revisa los dias que propone Claude. Lo roto o prohibido se descarta y se cubre con un plato base. */
  function revisarPropuesta(respuesta, base, familia) {
    var lista = respuesta && (Array.isArray(respuesta) ? respuesta : respuesta.dias), rechazos = [], utiles = 0;
    if (!Array.isArray(lista) || !lista.length) return { ok: false, dias: [], rechazos: [], utiles: 0 };
    var porId = {}; base.forEach(function (p) { porId[p.id] = p; });
    var salida = lista.slice(0, 7).map(function (d) {
      var r = {};
      MOMENTOS.forEach(function (m) {
        var x = d && d[m]; if (!x) return;
        var ref = typeof x === 'string' ? x : (Array.isArray(x.ing) ? '' : x.id);
        var p = ref ? limpiarPlato(porId[ref]) : limpiarPlato(x);
        if (!p) { rechazos.push({ momento: m, motivo: 'incompleto' }); return; }
        var c = choques(p, familia);
        if (c.length) { rechazos.push({ momento: m, plato: p.nombre, motivo: c[0].alergia }); return; }
        r[m] = p; utiles++;
      });
      return r;
    });
    return { ok: utiles > 0, dias: salida, rechazos: rechazos, utiles: utiles };
  }
  function costoMenu(menu) {
    return (menu && menu.dias || []).reduce(function (s, d) { return s + MOMENTOS.reduce(function (a, m) { return a + (d[m] ? d[m].costo : 0); }, 0); }, 0);
  }

  /* ---------- partes del plato: v verdura o fruta, c proteina, g harina ---------- */
  var SAZON = /\b(limon(es)?|canela|cilantro|guascas?|cebolla larga|ajos?|laurel|comino|perejil|hierbabuena|aceite|sal|vinagre)\b/, GRANO = /\b(lentejas?|frijol(es)?|garbanzos?|atun|soya|tofu)\b/;
  var HARINA = /\b(arroz|papas?|yucas?|platanos?|arepas?|pan(es)?|tortillas?|avena|mazorcas?|pasta|espaguetis?|quinua|almojabanas?)\b/, FRUTA = /\b(bananos?|papaya|mangos?|fresas?|mandarinas?|manzanas?|peras?|pina|melon|sandia|naranjas?|guayabas?|granadillas?|uvas?|moras?|duraznos?|kiwis?)\b/;
  var PORCION = { mayor: { v: 35, c: 35, g: 30 }, deportista: { v: 30, c: 30, g: 40 }, adulto: { v: 50, c: 25, g: 25 } };
  function parteDe(x) {
    var n = norm(x[0]); if (SAZON.test(n)) return '';
    if (GRANO.test(n) || x[3] === 'Carnes y pescado' || x[3] === 'Lácteos y huevos') return 'c';
    return HARINA.test(n) ? 'g' : x[3] === 'Frutas y verduras' ? 'v' : '';
  }
  /* Que ocupa cada parte del plato segun la persona. Solo cuentan las partes que la receta trae. */
  function partesPlato(p, tipo) {
    var r = { v: [], c: [], g: [] }, base = PORCION[tipo] || PORCION.adulto;
    (p && p.ing || []).forEach(function (x) { var k = parteDe(x); if (k) r[k].push({ n: x[0], w: (x[3] === 'Carnes y pescado' ? 1e6 : /^huevos?$/.test(norm(x[0])) ? 1e5 : 0) + (norm(x[2]) === 'g' ? x[1] : 0) }); });
    var hay = ['v', 'c', 'g'].filter(function (k) { return r[k].length; }), t = hay.reduce(function (s, k) { return s + base[k]; }, 0);
    return hay.map(function (k) {
      var que = r[k].slice().sort(function (a, b) { return b.w - a.w; }).map(function (x) { return x.n; }), fr = que.filter(function (n) { return FRUTA.test(norm(n)); }).length;
      return { k: k, pct: Math.round(base[k] / t * 100), que: que, fruta: k !== 'v' || !fr ? 0 : fr === que.length ? 2 : 1 };
    });
  }

  /* ---------- lista de mercado ---------- */
  function claveIng(nombre, unidad) { return singular(norm(nombre)) + '|' + singular(norm(unidad)); }
  function listaMercado(menu) {
    var junto = {};
    (menu && menu.dias || []).forEach(function (d) {
      MOMENTOS.forEach(function (m) {
        if (!d[m]) return;
        d[m].ing.forEach(function (x) {
          var k = claveIng(x[0], x[2]);
          var r = junto[k] = junto[k] || { clave: k, nombre: x[0], cant: 0, unidad: x[2], seccion: x[3] };
          r.cant += x[1];
        });
      });
    });
    return SECCIONES.map(function (s) {
      return { seccion: s, items: Object.keys(junto).map(function (k) { return junto[k]; }).filter(function (x) { return x.seccion === s; })
        .sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); }) };
    }).filter(function (s) { return s.items.length; });
  }
  /* ---------- precios en linea ---------- */
  function buscarPrecio(nombre, precios) {
    var t = precios && precios.ing || {}; if (t[nombre]) return t[nombre];
    var n = singular(norm(nombre));
    var k = Object.keys(t).filter(function (x) { return singular(norm(x)) === n; })[0]; return k ? t[k] : [];
  }
  /* Rebaja de un solo dia de la semana (w) o con fecha de vencimiento (h): fuera de eso vale el precio normal, si se conoce. */
  function alDia(r, hoy) {
    if (r.h && hoy && hoy > r.h) return r.l > r.p ? { f: r.l / r.p, p: r.l, d: 0 } : null;
    return r.w != null && hoy && dia(hoy) !== r.w && r.p ? { f: r.l / r.p, p: r.l, d: 0 } : { f: 1, p: r.p, d: r.d };
  }
  /* Lo que hace distinto a un producto del mismo nombre. */
  function clase(n) { n = norm(n); return [['ternera', /vitelo|ternera/], ['congelado', /congelad|\bcong\b/], ['importado', /importad|\bimp\b/], ['marinado', /marinad|\bmdo\b/]].filter(function (c) { return c[1].test(n); }).map(function (c) { return c[0]; }); }
  /* El mismo ingrediente en cada tienda, del mas barato al mas caro. Las plazas (m) van marcadas: es precio al por mayor. */
  function comparar(x, precios, hoy) {
    var u = norm(x[2]);
    return buscarPrecio(x[0], precios).map(function (r) {
      var a = alDia(r, hoy), por = u === 'g' || u === 'ml' ? r.g : r.und; if (!a || !por || !(x[1] > 0)) return null;
      var paquete = r.e ? 0 : r.p / por, valor = por * a.f * x[1];            // cuanto trae el paquete, en la unidad de la receta
      return { valor: valor, caja: paquete ? Math.ceil(x[1] / paquete - 1e-6) * a.p : valor, tienda: r.t, n: r.n, u: r.u, p: a.p, d: a.d, ahorro: a.d ? valor * (r.l / r.p - 1) : 0, e: r.e || '', clase: clase(r.n), m: r.m ? 1 : 0, x: r.x || null, propio: !!r.propio };
    }).filter(Boolean).sort(function (a, b) { return a.valor - b.valor; });
  }
  /* solo: una tienda, o varias en lista. Sin eso gana la mas barata al detal; las plazas solo cuentan si se piden. */
  function precioIng(x, precios, hoy, solo) {
    var t = solo ? [].concat(solo) : null;
    return comparar(x, precios, hoy).filter(function (r) { return t ? t.indexOf(r.tienda) >= 0 : !r.m; })[0] || null;
  }

  /* ---------- donde conviene comprar ---------- */
  function combinaciones(l, n) {
    if (!n) return [[]]; var s = [];
    l.forEach(function (x, i) { combinaciones(l.slice(i + 1), n - 1).forEach(function (r) { s.push([x].concat(r)); }); }); return s;
  }
  var MENOR = 1500, POCO = 500;
  /* Compara la misma lista en todas las tiendas y decide a cuantas vale la pena ir.
     ings: [[nombre, cantidad, unidad]]. o: {tiendas, min, pct}. Otra tienda entra solo si ahorra min pesos y pct de la compra.
     Lo que falta y cuesta menos de MENOR no obliga a otro viaje: se consigue en cualquier tienda. */
  function comprar(ings, precios, hoy, o) {
    o = o || {}; var min = o.min != null ? o.min : 4000, pct = o.pct || .04;
    var tabla = ings.map(function (x) {
      var v = {}; comparar(x, precios, hoy).forEach(function (r) { if (!r.m && !v[r.tienda] && (!o.tiendas || o.tiendas.indexOf(r.tienda) >= 0)) v[r.tienda] = r; });
      var l = Object.keys(v).map(function (t) { return v[t]; }).sort(function (a, b) { return a.valor - b.valor; });
      return { x: x, v: v, mejor: l[0] || null };
    });
    var tiendas = []; tabla.forEach(function (f) { Object.keys(f.v).forEach(function (t) { if (tiendas.indexOf(t) < 0) tiendas.push(t); }); });
    function plan(set) {
      var suma = {}, r = { tiendas: set, total: 0, costo: 0, caja: 0, menores: [], faltan: [], elige: [] };
      function de(f, l) { return l.map(function (t) { return f.v[t]; }).filter(Boolean).sort(function (a, b) { return a.valor - b.valor; })[0]; }
      tabla.forEach(function (f) { var e = de(f, set); if (e) suma[e.tienda] = (suma[e.tienda] || 0) + e.valor; });
      var fuerte = set.slice().sort(function (a, b) { return (suma[b] || 0) - (suma[a] || 0); })[0];
      tabla.forEach(function (f, i) {
        var e = de(f, set), m = f.v[fuerte]; if (e && m && m.valor - e.valor < POCO) e = m;           // por unos pesos no se parte la compra
        r.elige[i] = e || null;
        if (e) { r.total += e.valor; r.costo += e.valor; r.caja += e.caja; }
        else if (f.mejor) { if (f.mejor.valor < MENOR) { r.menores.push(f.x[0]); r.costo += f.mejor.valor * 2; } else { r.faltan.push(f.x[0]); r.costo += f.mejor.valor; } }
      });
      // uno o dos detalles se consiguen en la esquina; varias cosas ya son otra compra
      if (r.menores.length > 2 || r.costo - r.total - r.faltan.reduce(function (s, n) { return s + tabla.filter(function (f) { return f.x[0] === n; })[0].mejor.valor; }, 0) > 5000) { r.faltan = r.faltan.concat(r.menores); r.menores = []; }
      r.tiendas = set.filter(function (t) { return r.elige.some(function (e) { return e && e.tienda === t; }); });
      return r;
    }
    function mejor(n) { return combinaciones(tiendas, n).map(plan).sort(function (a, b) { return a.faltan.length - b.faltan.length || a.costo - b.costo; })[0]; }
    var solas = tiendas.map(function (t) { return plan([t]); }).sort(function (a, b) { return a.faltan.length - b.faltan.length || a.costo - b.costo; });
    var p = solas[0] || plan([]), una = p, dos = tiendas.length > 1 ? mejor(2) : null, dif = 0, porque = '';
    for (var n = 2; n <= 3 && n <= tiendas.length; n++) {
      var q = n === 2 ? dos : mejor(n);
      if (q.faltan.length < p.faltan.length || (q.faltan.length === p.faltan.length && p.costo - q.costo >= Math.max(min, p.costo * pct))) p = q; else break;
    }
    if (dos) dif = una.costo - dos.costo;
    function lista(l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0] || ''; }
    function baja(l) { return l.map(function (x) { return x.toLowerCase(); }); }
    function $(v) { return '$' + Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, '.'); }
    if (p.tiendas.length === 1) {
      var otra = dos && dos.tiendas.filter(function (t) { return t !== p.tiendas[0]; })[0];
      porque = una.faltan.length ? 'Es la que más tiene de tu lista. Falta ' + lista(baja(una.faltan)) + '.' : p.menores.length ? 'Tiene casi todo.' : 'Tiene todo.';
      if (dos && dos.tiendas.length > 1 && dif > 0 && !una.faltan.length) porque += dos.tiendas.indexOf(p.tiendas[0]) >= 0 ? ' Ir también a ' + otra + ' solo ahorra ' + $(dif) + ': no vale el viaje.' : ' Repartir la compra entre ' + lista(dos.tiendas) + ' solo ahorra ' + $(dif) + ': no vale el viaje.';
    } else if (p.tiendas.length > 1) {
      porque = una.faltan.length ? 'Ninguna tienda lo tiene todo: en ' + una.tiendas[0] + ' falta ' + lista(baja(una.faltan)) + '.' : 'Ahorras ' + $(una.costo - p.costo) + ' frente a comprar todo en ' + una.tiendas[0] + ', la mejor de las que tienen todo. Vale el viaje.';
    }
    if (p.menores.length) porque += ' ' + lista(p.menores) + (p.menores.length > 1 ? ' los consigues' : ' lo consigues') + ' en cualquier tienda cercana.';
    var filas = tabla.map(function (f, i) { return { nombre: f.x[0], cant: f.x[1], unidad: f.x[2], r: p.elige[i], menor: !p.elige[i] && f.mejor && f.mejor.valor < MENOR ? f.mejor : null }; });
    return { tiendas: p.tiendas, total: p.total + filas.reduce(function (s, f) { return s + (f.menor ? f.menor.valor : 0); }, 0), caja: p.caja, filas: filas, menores: p.menores, sin: tabla.filter(function (f) { return !f.mejor; }).map(function (f) { return f.x[0]; }), faltan: p.faltan, ahorro: p.tiendas.length > 1 ? una.costo - p.costo : 0, porque: porque, solas: solas };
  }
  /* El kilo mas barato de cada corte para asar. Deja fuera lo marinado, que suele traer sal. */
  var CORTES = [['Punta de anca', 'res', /punta (de )?anca/], ['Churrasco', 'res', /churrasco/], ['Chata o New York', 'res', /\bchatas?\b|new york/], ['Baby beef', 'res', /baby beef/],
    ['Chuleta de cerdo', 'cerdo', /chuleta/], ['Lomo de cerdo', 'cerdo', /\blomo\b|canon/], ['Pechuga de pollo', 'pollo', /pechuga/], ['Muslo y contramuslo', 'pollo', /muslo|pernil/], ['Entraña', 'res', /entrana/], ['Colita de cuadril', 'res', /colita|cuadril/], ['Para asar o sirloin', 'res', /sirloin|para asar|asar especial/], ['Costilla de cerdo', 'cerdo', /costilla/]];
  function mejoresCortes(ofertas) {
    return CORTES.map(function (c) {
      var l = (ofertas || []).filter(function (o) { var n = norm(o.n); return !o.m && o.a === c[1] && o.k > 0 && c[2].test(n) && !/marinad|\bmdo\b|chuleta de pechuga/.test(n); }).sort(function (a, b) { return a.k - b.k; });
      return l.length ? { corte: c[0], a: c[1], o: l[0] } : null;
    }).filter(Boolean);
  }
  /* Lista de hoy: sin lo vencido, y con el precio normal si la rebaja es de otro dia. */
  function vigentes(ofertas, hoy) {
    return (ofertas || []).map(function (o) {
      var a = alDia(o, hoy); if (!a) return null; if (a.d === o.d) return o;
      var c = Object.assign({}, o, { p: a.p, d: 0 }); if (o.k) c.k = Math.round(o.k * a.f); return o.a ? c : null;
    }).filter(Boolean);
  }
  function costoPlato(p, precios, hoy, solo) {
    var filas = p.ing.map(function (x) { return { nombre: x[0], cant: x[1], unidad: x[2], r: precioIng(x, precios, hoy, solo) }; });
    return { filas: filas, total: filas.reduce(function (s, f) { return s + (f.r ? f.r.valor : 0); }, 0), faltan: filas.filter(function (f) { return !f.r; }).length };
  }
  /* Agrupa por tienda lo que hay que comprar. Lo que no tiene precio en linea queda de ultimo, sin tienda. */
  function porTienda(filas) {
    var g = {};
    (filas || []).forEach(function (f) {
      var t = f.r ? f.r.tienda : '', x = g[t] = g[t] || { tienda: t, filas: [], suma: 0, ahorro: 0, max: 0, rebajas: 0 };
      x.filas.push(f); if (!f.r) return;
      x.suma += f.r.valor; x.ahorro += f.r.ahorro || 0; if (f.r.d) { x.rebajas++; x.max = Math.max(x.max, f.r.d); }
    });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return (a.tienda === '') - (b.tienda === '') || b.suma - a.suma; });
  }
  function resumenTiendas(ofertas) {
    var g = {};
    (ofertas || []).forEach(function (o) { var x = g[o.t] = g[o.t] || { t: o.t, n: 0, max: 0 }; var d = o.d || (o.x ? o.x[2] : 0); if (o.m) x.m = 1; if (d > 0) { x.n++; x.max = Math.max(x.max, d); } });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.n - a.n; });
  }
  function cantidad(x) {
    if (!x.cant) return x.unidad || 'al gusto';
    if (x.unidad === 'g' && x.cant >= 1000) return String(Math.round(x.cant / 100) / 10).replace('.', ',') + ' kg';
    if (x.unidad === 'ml' && x.cant >= 1000) return String(Math.round(x.cant / 100) / 10).replace('.', ',') + ' l';
    var u = x.unidad; if (/^(manojo|tallo|lata|tajada|astilla|pizca|taza|diente|hoja|rama|bolsa)s?$/.test(u)) u = u.replace(/s$/, '') + (x.cant > 1 ? 's' : '');
    return String(Math.round(x.cant * 10) / 10).replace('.', ',') + (u ? ' ' + u : '');
  }

  /* ---------- gasto ---------- */
  function sumaGastos(gastos, desde, hasta) {
    return (gastos || []).reduce(function (s, g) { var v = Number(g.valor); return s + (g.fecha >= desde && g.fecha <= hasta && isFinite(v) ? v : 0); }, 0);
  }
  function finDeMes(s) { var d = fecha(s); return texto(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); }
  function resumenGasto(gastos, hoy, presupuestoSemana) {
    var l = lunes(hoy), semana = sumaGastos(gastos, l, sumar(l, 6)), p = Number(presupuestoSemana) || 0;
    var mes = sumaGastos(gastos, hoy.slice(0, 8) + '01', finDeMes(hoy));
    var diasMes = +finDeMes(hoy).slice(8);
    return { semana: semana, mes: mes, presupuesto: p, presupuestoMes: Math.round(p / 7 * diasMes), queda: p ? p - semana : null, parte: p ? semana / p : 0 };
  }
  function leerPesos(t) {
    var s = String(t == null ? '' : t).trim().toLowerCase().replace(/\s|\$/g, ''), mil = /(mil|k)$/.test(s);
    s = s.replace(/(mil|k)$/, '');
    if (mil) { var m = Number(s.replace(',', '.')); return isFinite(m) && m > 0 ? Math.round(m * 1000) : 0; }
    s = s.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(/,\d{1,2}$/, '');
    var n = Number(s); return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  /* ---------- semaforo de lo comido ---------- */
  function semaforo(comidas, desde, hasta) {
    var s = [0, 0, 0], n = [0, 0, 0];
    (comidas || []).forEach(function (c) {
      if (c.fecha < desde || c.fecha > hasta || !Array.isArray(c.nivel)) return;
      for (var i = 0; i < 3; i++) if (c.nivel[i]) { s[i] += c.nivel[i]; n[i]++; }
    });
    return s.map(function (x, i) { if (!n[i]) return 0; var m = x / n[i]; return m < 1.5 ? 1 : m < 2.2 ? 2 : 3; });
  }

  /* ---------- nutricion estimada (tabla USDA) y meta de peso ---------- */
  function gramos(x, tabla) {
    var u = norm(x[2]), t = tabla && tabla[x[0]];
    return u === 'g' || u === 'ml' ? x[1] : t && t[2] ? x[1] * t[2] : 0;
  }
  function nutrientes(ing, tabla) {
    return (ing || []).reduce(function (s, x) { var t = tabla && tabla[x[0]], g = t ? gramos(x, tabla) : 0; return t ? { prot: s.prot + t[0] * g / 100, kcal: s.kcal + t[1] * g / 100 } : s; }, { prot: 0, kcal: 0 });
  }
  function medio(r) { return Array.isArray(r) && r.length === 2 ? (r[0] + r[1]) / 2 : 0; }
  function ultimoPeso(per) { var l = (per.pesos || []).filter(function (x) { return Number(x.kg) > 0 && esFecha(x.fecha); }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; }); return l[0] || null; }
  var PARTE = { mayor: .24, deportista: .43, adulto: .33 }, EDAD = 20;
  /* Lo que necesita y lo que le da el menu en un dia. Energia: Mifflin-St Jeor por actividad, y 10 % mas mientras sube de peso. Proteina: 1,6 g por kilo. */
  function metaDia(per, f, platos, tabla) {
    var u = ultimoPeso(per), kg = u ? +u.kg : medio(per.rangoPeso), cm = +per.talla || medio(per.rangoTalla), meta = +per.meta || 0; if (!kg) return null;
    var tipo = dia(f) === 0 ? 'partido' : (per.entrena || []).indexOf(dia(f)) >= 0 ? 'entreno' : 'descanso', sube = meta > kg;
    var kcal = (10 * kg + 6.25 * (cm || 178) - 5 * EDAD + 5) * { descanso: 1.5, entreno: 1.75, partido: 1.8 }[tipo] * (sube ? 1.1 : 1);
    var da = (platos || []).filter(Boolean).reduce(function (s, p) { var n = nutrientes(p.ing, tabla); return { prot: s.prot + n.prot * PARTE[per.tipo], kcal: s.kcal + n.kcal * PARTE[per.tipo] }; }, { prot: 0, kcal: 0 });
    var r = { kg: kg, cm: cm, meta: meta, aprox: !u || !per.talla, tipo: tipo, prot: Math.round(1.6 * kg), kcal: Math.round(kcal / 50) * 50, da: { prot: Math.round(da.prot), kcal: Math.round(da.kcal / 50) * 50 } };
    r.falta = { prot: Math.max(0, r.prot - r.da.prot), kcal: Math.max(0, r.kcal - r.da.kcal) };
    if (sube) { r.semana = [kg * .0025, kg * .005]; r.meses = [Math.round((meta - kg) / r.semana[1] / 4.35), Math.round((meta - kg) / r.semana[0] / 4.35)]; }
    return r;
  }
  /* Que sumar para cubrir lo que falta: la combinacion mas barata de 1 a 3 opciones que llega cerca. op: [{prot, kcal, costo}] */
  function completar(falta, op) {
    if (falta.kcal < 150 && falta.prot < 10) return [];
    var l = [1, 2, 3].reduce(function (s, n) { return s.concat(combinaciones(op, n)); }, []).map(function (c) {
      var k = c.reduce(function (s, x) { return s + x.kcal; }, 0), p = c.reduce(function (s, x) { return s + x.prot; }, 0), q = c.reduce(function (s, x) { return s + x.costo; }, 0);
      return { c: c, v: q + Math.max(0, falta.kcal * .85 - k) * 15 + Math.max(0, falta.prot - p) * 200 + Math.max(0, k - falta.kcal * 1.25) * 6 };
    }).sort(function (a, b) { return a.v - b.v; });
    return l.length ? l[0].c : [];
  }
  /* Fruta, snack y alimento nuevo de cada dia. Cambian con la fecha, prefieren lo que tiene rebaja y saltan lo que no gusta. */
  function recomendarHoy(b, precios, hoy, per, saber) {
    var no = partes(per && per.noGusta).map(function (x) { return singular(norm(x)); });
    function gusta(n) { var v = saber && saber.platos[norm(n)]; return !(v && v.total < 0) && !no.some(function (x) { return contiene(norm(n), x); }) && !choques({ nombre: n, ing: [[n, 1, 'g']] }, per ? [per] : []).length; }
    function sirve(l) { return l.every(function (x) { return gusta(x[0]); }); }
    var frutas = [['Banano', 1, 'und'], ['Papaya', 250, 'g'], ['Manzana', 1, 'und'], ['Piña', 200, 'g'], ['Mango', 1, 'und'], ['Fresa', 150, 'g'], ['Mandarina', 2, 'und'], ['Pera', 1, 'und']].concat(b.nuevos.filter(function (x) { return x.fruta; }).map(function (x) { return [x.n, x.cant, x.unidad]; }))
      .filter(function (x) { return gusta(x[0]); }).map(function (x) { return { ing: x, r: precioIng(x, precios, hoy) }; }).filter(function (x) { return x.r; }).sort(function (a, c) { return a.r.valor * (1 - a.r.d / 100) - c.r.valor * (1 - c.r.d / 100); });
    var cinco = frutas.slice(0, 5).sort(function (a, c) { return dado(hoy + c.ing[0]) - dado(hoy + a.ing[0]); });
    var nuevos = b.nuevos.filter(function (x) { return gusta(x.n) && !(saber && saber.platos[norm(x.n)]); }).map(function (x) { return { x: x, r: precioIng([x.n, x.cant, x.unidad], precios, hoy) }; }).filter(function (x) { return x.r && (!cinco[0] || cinco[0].ing[0] !== x.x.n); })
      .sort(function (a, c) { return dado(hoy + c.x.n) + (c.r.d >= 15 ? .4 : 0) - dado(hoy + a.x.n) - (a.r.d >= 15 ? .4 : 0); });
    var sn = b.loncheras.filter(function (x) { return gusta(x.nombre) && sirve(x.ing); }).sort(function (a, c) { return (dia(hoy) === 0 ? /partido/.test(c.cuando) - /partido/.test(a.cuando) : 0) || dado(hoy + c.id) - dado(hoy + a.id); });
    return { fruta: cinco[0] || null, frutas: frutas.slice(0, 4), nuevo: nuevos[0] || null, snack: sn[0] || null };
  }

  /* ---------- avisos de salud: nunca dan dosis ni diagnostico ---------- */
  function avisos(persona, comidas, hoy) {
    var t = norm([persona.condiciones, persona.medicinas].join(' ')), s = [];
    if (/warfarina|coumadin|anticoagul/.test(t)) s.push('Toma anticoagulante: mantén parecida cada semana la cantidad de hojas verdes y consulta al médico antes de cambiarla.');
    if (/diabet|azucar|insulina|metformina/.test(t)) s.push('Diabetes o azúcar alta: no saltarse comidas y pedir al médico o nutricionista la cantidad de harinas.');
    if (/rinon|renal|dialisis/.test(t)) s.push('Riñón: la proteína, el potasio y el sodio los fija el médico. Este menú no reemplaza esa indicación.');
    if (persona.tragar || /disfagia|atora|atragant/.test(t)) s.push('Dificultad para tragar: la textura segura la define fonoaudiología o el médico. Evita granos sueltos, nueces y trozos secos.');
    if (persona.tipo === 'mayor') {
      var ult = (comidas || []).filter(function (c) { var d = dias(c.fecha, hoy); return d >= 0 && d < 3 && c.quien && c.quien[persona.id]; });
      var poco = ult.filter(function (c) { return c.quien[persona.id] !== 'todo'; }).length;
      if (poco >= 3) s.unshift('Comió poco en ' + poco + ' comidas de los últimos 3 días. Ofrece porciones pequeñas y más seguidas; si sigue así, llama al médico.');
    }
    var pesos = (persona.pesos || []).filter(function (x) { return Number(x.kg) > 0 && esFecha(x.fecha) && dias(x.fecha, hoy) >= 0 && dias(x.fecha, hoy) <= 183; })
      .sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    if (persona.tipo === 'mayor' && pesos.length > 1) {
      var max = Math.max.apply(null, pesos.map(function (x) { return +x.kg; })), fin = +pesos[pesos.length - 1].kg;
      if ((max - fin) / max >= .05) s.unshift('Bajó ' + (Math.round((max - fin) * 10) / 10).toString().replace('.', ',') + ' kg en los últimos meses (5 % o más). Conviene una cita médica pronto.');
    }
    return s;
  }

  /* ---------- descuentos ---------- */
  function urlSegura(u) { return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ''; }
  /* confirmado: tiene fuente y vigencia escrita que cubre hoy, o lo confirmo la persona hace menos de 60 dias */
  function estadoDescuento(d, hoy) {
    if (esFecha(d.hasta) && d.hasta < hoy) return 'vencido';
    if (esFecha(d.confirmado) && dias(d.confirmado, hoy) >= 0 && dias(d.confirmado, hoy) <= 60) return 'confirmado';
    if (d.oficial === true && urlSegura(d.url) && esFecha(d.hasta) && (!esFecha(d.desde) || d.desde <= hoy)) return 'confirmado';
    return 'por confirmar';
  }
  function aplica(d, f) {
    if (esFecha(d.desde) && f < d.desde || esFecha(d.hasta) && f > d.hasta) return false;
    if (!Array.isArray(d.dias) || (d.dias.length && d.dias.indexOf(dia(f)) < 0)) return false;
    return !d.primero || +f.slice(8) <= 7;                            // primer sabado del mes
  }
  function unirDescuentos(base, propios) {
    var por = {};
    base.concat(propios || []).forEach(function (d) { por[d.id] = Object.assign({}, por[d.id], d); });
    return Object.keys(por).map(function (k) { return por[k]; }).filter(function (d) { return !d.oculto; });
  }
  function descuentosDe(lista, f, hoy) {
    return lista.filter(function (d) { return aplica(d, f) && estadoDescuento(d, hoy) !== 'vencido'; }).sort(function (a, b) {
      var x = estadoDescuento(a, hoy) === 'confirmado' ? 0 : 1, y = estadoDescuento(b, hoy) === 'confirmado' ? 0 : 1;
      return x - y || (b.pct || 0) - (a.pct || 0);
    });
  }
  /* Los proximos 7 dias de cada tienda: que rebaja hay cada dia y cual es la mayor. */
  function semanaTiendas(lista, hoy) {
    var g = {};
    [0, 1, 2, 3, 4, 5, 6].forEach(function (i) {
      descuentosDe(lista, sumar(hoy, i), hoy).forEach(function (d) {
        var k = norm(d.donde), x = g[k] = g[k] || { donde: d.donde, dias: [0, 1, 2, 3, 4, 5, 6].map(function (n) { return { f: sumar(hoy, n), max: 0, l: [] }; }) };
        x.dias[i].l.push(d); x.dias[i].max = Math.max(x.dias[i].max, d.pct || 0);
      });
    });
    function peso(x) { return x.dias[0].max * 100 + Math.max.apply(null, x.dias.map(function (y) { return y.max; })); }
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return peso(b) - peso(a); });
  }
  function tieneTarjeta(d, tarjetas) {
    if (!d.tarjeta) return true;
    var t = partes(tarjetas).map(norm); return t.some(function (x) { return x.length > 2 && (norm(d.tarjeta).indexOf(x) >= 0 || x.indexOf(norm(d.tarjeta)) >= 0); });
  }
  /* Mejor dia de los proximos 7 para comprar una seccion, contando solo tarjetas que la persona tiene. */
  function mejorDia(lista, seccion, hoy, tarjetas) {
    var mejor = null;
    for (var i = 0; i < 7; i++) {
      descuentosDe(lista, sumar(hoy, i), hoy).forEach(function (d) {
        if ((d.secciones || []).indexOf(seccion) < 0 || !tieneTarjeta(d, tarjetas) || !d.pct) return;
        var v = d.pct + (estadoDescuento(d, hoy) === 'confirmado' ? 8 : 0);
        if (!mejor || v > mejor.v) mejor = { v: v, fecha: sumar(hoy, i), d: d };
      });
    }
    return mejor;
  }
  /* tope: minutos maximos de viaje. Lo que pasa de ahi sale; lo que no trae tiempo queda sin el dato. */
  function limpiarHallazgos(respuesta, tipo, hoy, tope) {
    var l = respuesta && (Array.isArray(respuesta) ? respuesta : respuesta.promos);
    if (!Array.isArray(l)) return [];
    return l.slice(0, 15).map(function (x) {
      if (!x || !String(x.donde || '').trim() || !String(x.que || '').trim() || !urlSegura(x.url)) return null;
      var ds = Array.isArray(x.dias) ? x.dias.map(Number).filter(function (n, i, a) { return n >= 0 && n <= 6 && n % 1 === 0 && a.indexOf(n) === i; }) : [];
      var pct = Number(x.pct);
      var d = { id: 'w-' + norm(tipo + ' ' + x.donde + ' ' + x.que).replace(/ /g, '-').slice(0, 90), tipo: tipo, donde: corto(x.donde, 60), que: corto(x.que, 160), dias: ds,
        pct: pct > 0 && pct <= 100 ? Math.round(pct) : 0, tarjeta: corto(x.tarjeta, 60), nota: corto(x.nota, 200), url: urlSegura(x.url),
        secciones: (Array.isArray(x.secciones) ? x.secciones : []).filter(function (s) { return SECCIONES.indexOf(s) >= 0; }), visto: hoy };
      var min = Math.round(Number(x.min)); if (min > 0 && min < 600) d.min = min;
      if (x.domicilio === true) d.domicilio = true;
      if (tope && d.min > tope && !d.domicilio) return null;
      if (esFecha(x.desde)) d.desde = x.desde;
      if (esFecha(x.hasta)) d.hasta = x.hasta;
      return d.hasta && d.hasta < hoy ? null : d;
    }).filter(Boolean);
  }
  /* Saca el JSON de una respuesta que puede traer texto alrededor. */
  function sacarJson(t) {
    var s = String(t || ''), i = s.search(/[\[{]/); if (i < 0) return null;
    for (var j = s.length; j > i; j--) { if (s[j - 1] !== '}' && s[j - 1] !== ']') continue; try { return JSON.parse(s.slice(i, j)); } catch (e) { /* sigue */ } }
    return null;
  }

  var api = { MOMENTOS: MOMENTOS, TIPOS: TIPOS, SECCIONES: SECCIONES, norm: norm, partes: partes, texto: texto, fecha: fecha, esFecha: esFecha, sumar: sumar, dia: dia, lunes: lunes, dias: dias,
    terminos: terminos, choques: choques, choquesTexto: choquesTexto, limpiarPlato: limpiarPlato, listaPasos: listaPasos, minutosPaso: minutosPaso, parteDe: parteDe, partesPlato: partesPlato, claveIng: claveIng, porTienda: porTienda, resumenTiendas: resumenTiendas, semanaTiendas: semanaTiendas, resumenGustos: resumenGustos, esSopa: esSopa, comparar: comparar, comprar: comprar, vigentes: vigentes, nutrientes: nutrientes, ultimoPeso: ultimoPeso, metaDia: metaDia, completar: completar, recomendarHoy: recomendarHoy, escoger: escoger, menuBase: menuBase,
    revisarPropuesta: revisarPropuesta, costoMenu: costoMenu, listaMercado: listaMercado, cantidad: cantidad, alDia: alDia, precioIng: precioIng, costoPlato: costoPlato, mejoresCortes: mejoresCortes, contarRojas: contarRojas, esRoja: esRoja, TOPE_ROJA: TOPE_ROJA, sumaGastos: sumaGastos, resumenGasto: resumenGasto, leerPesos: leerPesos,
    semaforo: semaforo, avisos: avisos, urlSegura: urlSegura, estadoDescuento: estadoDescuento, aplica: aplica, unirDescuentos: unirDescuentos, descuentosDe: descuentosDe,
    tieneTarjeta: tieneTarjeta, mejorDia: mejorDia, limpiarHallazgos: limpiarHallazgos, sacarJson: sacarJson };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.Logica = api;
})(typeof self !== 'undefined' ? self : this);

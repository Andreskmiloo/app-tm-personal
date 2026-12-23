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
  function esRoja(p) { return !!(p && ROJA[p.prot]); }
  /* Numero estable entre 0 y 1: hace que cada semana salga distinta, pero que la misma semana no cambie al recargar. */
  function azar(t) { var n = 7; for (var i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 100003; return n / 100003; }
  function puntaje(plato, familia, saber, usados, protAntes) {
    var k = norm(plato.nombre), t = 0;
    if (saber.platos[k]) t += 3 * saber.platos[k].total;
    if (saber.recientes[k] != null && saber.recientes[k] < 10) t -= (10 - saber.recientes[k]) * .4;
    t -= 6 * (usados[k] || 0);
    if (plato.prot && protAntes && protAntes.indexOf(plato.prot) >= 0) t -= 2.5;
    t -= (plato.nivel[0] + plato.nivel[1] + plato.nivel[2] - 3) * .8;
    t -= plato.costo / 9000;
    var todo = norm(plato.nombre + ' ' + plato.ing.map(function (x) { return x[0]; }).join(' '));
    (familia || []).forEach(function (p) {
      partes(p.noGusta).forEach(function (x) { if (contiene(todo, singular(norm(x)))) t -= 5; });
      partes(p.gusta).forEach(function (x) { if (contiene(todo, singular(norm(x)))) t += 1.5; });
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
    var usados = {}, protAntes = [], salida = [], rojas = contarRojas(propuesto), gusta = gustaAsado(familia);
    var guarda = propuesto && propuesto[6] && propuesto[6].almuerzo ? 0 : 1;                        // un cupo queda para el asado del domingo
    function asado(i, m, antes) {
      var domingo = i === 6 && m === 'almuerzo', c = { rojas: rojas, tope: TOPE_ROJA - (domingo ? 0 : guarda), domingo: domingo, vispera: i === 5 && guarda, antes: antes, gusta: gusta };
      return function (p) { return ajusteAsado(p, c) + 1.2 * azar(inicio + p.nombre); };
    }
    for (var i = 0; i < 7; i++) {
      var d = { fecha: sumar(inicio, i) }, hoyProt = [];
      MOMENTOS.forEach(function (m) {
        var p = propuesto && propuesto[i] && propuesto[i][m], antes = m === 'desayuno' || m === 'onces' ? [] : protAntes.concat(hoyProt);
        if (!p) { p = escoger(base, m, familia, saber, usados, antes, [], asado(i, m, antes)); if (p && ROJA[p.prot]) rojas++; }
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
  /* Rebaja de un solo dia de la semana (w): los demas dias vale el precio normal. */
  function alDia(r, hoy) { return r.w != null && hoy && dia(hoy) !== r.w && r.p ? { f: r.l / r.p, p: r.l, d: 0 } : { f: 1, p: r.p, d: r.d }; }
  /* solo: nombre de una tienda para mirar unicamente ahi. */
  function precioIng(x, precios, hoy, solo) {
    var u = norm(x[2]), l = buscarPrecio(x[0], precios).filter(function (r) { return !solo || r.t === solo; }).map(function (r) {
      var a = alDia(r, hoy), por = u === 'g' || u === 'ml' ? r.g : r.und;
      return por && x[1] > 0 ? { valor: por * a.f * x[1], tienda: r.t, n: r.n, u: r.u, p: a.p, d: a.d, ahorro: a.d && r.p ? por * x[1] * (r.l / r.p - 1) : 0, e: r.e || '' } : null;
    }).filter(Boolean).sort(function (a, b) { return a.valor - b.valor; });
    if (!l.length) return null;
    var r = l[0]; if (l[1] && l[1].valor < r.valor * 1.7) r.otra = l[1];
    return r;
  }
  /* El kilo mas barato de cada corte para asar. Deja fuera lo marinado, que suele traer sal. */
  var CORTES = [['Punta de anca', 'res', /punta (de )?anca/], ['Churrasco', 'res', /churrasco/], ['Chata o New York', 'res', /\bchatas?\b|new york/], ['Baby beef', 'res', /baby beef/],
    ['Chuleta de cerdo', 'cerdo', /chuleta/], ['Lomo de cerdo', 'cerdo', /\blomo\b|canon/], ['Pechuga de pollo', 'pollo', /pechuga/], ['Muslo y contramuslo', 'pollo', /muslo|pernil/]];
  function mejoresCortes(ofertas) {
    return CORTES.map(function (c) {
      var l = (ofertas || []).filter(function (o) { var n = norm(o.n); return o.a === c[1] && o.k > 0 && c[2].test(n) && !/marinad|\bmdo\b|chuleta de pechuga/.test(n); }).sort(function (a, b) { return a.k - b.k; });
      return l.length ? { corte: c[0], a: c[1], o: l[0] } : null;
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
    (ofertas || []).forEach(function (o) { var x = g[o.t] = g[o.t] || { t: o.t, n: 0, max: 0 }; if (o.d > 0) { x.n++; x.max = Math.max(x.max, o.d); } });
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
    terminos: terminos, choques: choques, choquesTexto: choquesTexto, limpiarPlato: limpiarPlato, listaPasos: listaPasos, minutosPaso: minutosPaso, parteDe: parteDe, partesPlato: partesPlato, claveIng: claveIng, porTienda: porTienda, resumenTiendas: resumenTiendas, semanaTiendas: semanaTiendas, resumenGustos: resumenGustos, escoger: escoger, menuBase: menuBase,
    revisarPropuesta: revisarPropuesta, costoMenu: costoMenu, listaMercado: listaMercado, cantidad: cantidad, alDia: alDia, precioIng: precioIng, costoPlato: costoPlato, mejoresCortes: mejoresCortes, contarRojas: contarRojas, esRoja: esRoja, TOPE_ROJA: TOPE_ROJA, sumaGastos: sumaGastos, resumenGasto: resumenGasto, leerPesos: leerPesos,
    semaforo: semaforo, avisos: avisos, urlSegura: urlSegura, estadoDescuento: estadoDescuento, aplica: aplica, unirDescuentos: unirDescuentos, descuentosDe: descuentosDe,
    tieneTarjeta: tieneTarjeta, mejorDia: mejorDia, limpiarHallazgos: limpiarHallazgos, sacarJson: sacarJson };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.Logica = api;
})(typeof self !== 'undefined' ? self : this);

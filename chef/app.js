/* Interfaz del chef: pantallas, guardado privado y conversaciones con Claude. */
(function () {
  'use strict';
  var L = window.Logica, $ = function (i) { return document.getElementById(i); };
  var NOMBRE = { desayuno: 'Desayuno', almuerzo: 'Almuerzo', onces: 'Onces', comida: 'Comida' };
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  var NIVEL = ['sin dato', 'baja', 'media', 'alta'], NUTRI = ['Grasa', 'Sal', 'Azúcar'];
  var LISTAS = ['comidas', 'gastos', 'gustos', 'descuentos', 'menus', 'cocina', 'vistos'];
  var CLASES = { super: 'Supermercados', plaza: 'Plazas', restaurante: 'Restaurantes', domicilio: 'Domicilios' };

  function perfilNuevo() {
    return { familia: [
      { id: 'mayor', tipo: 'mayor', nombre: 'Persona mayor', alergias: '', noGusta: '', gusta: '', condiciones: '', medicinas: '', pesos: [] },
      { id: 'deportista', tipo: 'deportista', nombre: 'Deportista', alergias: '', noGusta: '', gusta: '', condiciones: '', medicinas: '', pesos: [] },
      { id: 'adulto', tipo: 'adulto', nombre: 'Adulto', alergias: '', noGusta: '', gusta: '', condiciones: '', medicinas: '', pesos: [] }
    ], zona: '', viaje: 60, presupuesto: 0, tarjetas: '', partidoHora: '', busqueda: {}, sinTiendas: [], viajeMin: 4000 };
  }
  var S = { perfil: perfilNuevo(), comidas: [], gastos: [], gustos: [], descuentos: [], menus: [], cocina: [], vistos: [], platos: [], descBase: [], base: { loncheras: [], nuevos: [], nutricion: {} }, leidos: { ing: {}, ofertas: [] }, precios: { ing: {}, ofertas: [] } };
  var nube = { estado: 'cargando', db: null, uid: null, cola: {} };
  var vista = 'hoy', fechaVer = null, quien = 1, pestOf = 'productos', filtro = { q: '', cat: 'Todas', a: 'todas', tienda: 'Todas', orden: 'pct', n: 40 };
  var muestra = null, voz = null, dictado = null, puedeBuscar = false;
  var chat = { turnos: [], ocupado: false, parcial: '', ctl: null, oyendo: false, base: '', borrador: '' };
  var tarea = '', abierto = null, tareaCtl = null;
  /* mom: comida que se mira. parteSel: parte del plato tocada. modoT: comprar todo en esa tienda. diaT: dia elegido por tienda. */
  var mom = momentoAhora(), parteSel = '', modoT = '', modoS = '', diaT = {}, relojes = {}, audio = null;
  function momentoAhora() { var x = new Date().getHours(); return x < 10 ? 'desayuno' : x < 15 ? 'almuerzo' : x < 18 ? 'onces' : 'comida'; }

  /* ---------- utilidades ---------- */
  function h(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function hoy() { return L.texto(new Date()); }
  function dia() { return fechaVer || hoy(); }
  function pesos(n) { return '$' + Math.round(n || 0).toString().replace(/\B(?=(\d{3})+$)/g, '.'); }
  function larga(f) { var d = L.fecha(f); return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]; }
  function mayus(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function link(u, t) { u = L.urlSegura(u); return u ? '<a href="' + h(u) + '" target="_blank" rel="noopener">' + h(t) + '</a>' : h(t); }
  function pers(i) { return S.perfil.familia.filter(function (p) { return p.id === i; })[0]; }
  var relojToast;
  function toast(t, accion, f) {
    var e = $('toast'); e.textContent = ''; e.append(t);
    if (accion) { var b = document.createElement('button'); b.className = 'bt3'; b.textContent = accion; b.onclick = function () { e.hidden = true; f(); }; e.append(b); }
    e.hidden = false; clearTimeout(relojToast); relojToast = setTimeout(function () { e.hidden = true; }, 6000);
  }

  /* ---------- guardado: un documento por registro en el espacio privado ---------- */
  function ruta(l, i) { return 'data/users/' + nube.uid + (l === 'perfil' ? '/perfil' : '/lists/' + l + '/' + i); }
  function escribir(l, i, doc) {
    if (nube.estado !== 'listo') return;
    var r = ruta(l, i), copia = doc && JSON.parse(JSON.stringify(doc));
    var f = function () { return copia ? nube.db.doc(r).set(copia) : nube.db.doc(r).delete(); };
    nube.cola[r] = (nube.cola[r] || Promise.resolve()).then(f).catch(function (e) {
      toast(e && e.code === 'quota_exceeded' ? 'No hay más espacio para guardar.' : 'Un cambio no se guardó.', 'Reintentar', function () { escribir(l, i, copia); });
    });
  }
  function poner(l, doc) {
    var k = l === 'menus' ? 'inicio' : 'id', i = S[l].findIndex(function (x) { return x[k] === doc[k]; });
    if (i >= 0) S[l][i] = doc; else S[l].push(doc);
    escribir(l, doc[k], doc);
  }
  function quitar(l, i) { S[l] = S[l].filter(function (x) { return x.id !== i; }); escribir(l, i, null); }
  function guardarPerfil() { escribir('perfil', '', S.perfil); }
  function limite(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('tiempo')); }, ms); })]); }
  function conectar() {
    if (!window.claude || !window.claude.use) { nube.estado = 'no'; pintar(); return; }
    nube.estado = 'cargando';
    limite(Promise.all([window.claude.use('user'), window.claude.use('db')]), 65000).then(function (r) {
      if (!r[0] || !r[1]) { nube.estado = 'no'; return; }
      nube.db = r[1];
      return r[0].id().then(function (u) {
        if (!u) { nube.estado = 'no'; return; }
        nube.uid = u;
        var desde = L.sumar(hoy(), -190), pre = 'data/users/' + u;
        return limite(Promise.all([nube.db.doc(pre + '/perfil').get()].concat(LISTAS.map(function (l) {
          var c = nube.db.collection(pre + '/lists/' + l);
          return (l === 'comidas' || l === 'gastos' || l === 'cocina' ? c.where('fecha', '>=', desde) : c).limit(1000).get();
        }))), 20000).then(function (f) {
          // sin confirmacion del servidor no se escribe, para no pisar lo guardado
          if (f.some(function (x) { return x.metadata && x.metadata.fromCache; })) throw new Error('sin confirmar');
          if (f[0].exists) S.perfil = Object.assign(perfilNuevo(), JSON.parse(JSON.stringify(f[0].data())));
          LISTAS.forEach(function (l, i) { S[l] = f[i + 1].docs.map(function (d) { return JSON.parse(JSON.stringify(d.data())); }); });
          mezclar(); nube.estado = 'listo';
        });
      });
    }).catch(function () { nube.estado = 'error'; }).then(pintar);
  }
  function capacidades() {
    if (!window.claude || !window.claude.use) return;
    window.claude.use('sample').then(function (s) {
      muestra = s; if (!s) return;
      return s.limits().then(function (l) { puedeBuscar = !!(l && l.webSearch); }, function () { /* sin dato */ });
    }).catch(function () { /* sin Claude */ }).then(pintar);
    window.claude.use('tts').then(function (t) { voz = t; if (t && vista === 'hoy') pintar(); }).catch(function () { /* sin voz */ });
    window.claude.use('dictation').then(function (d) {
      dictado = d; if (!d) return;
      function pon(t) { chat.borrador = t; if ($('chat-t')) $('chat-t').value = t; }
      d.onPartial(function (x) { pon((chat.base ? chat.base + ' ' : '') + x.text); });
      d.onFinal(function (x) { chat.base = (chat.base + ' ' + x.text).trim(); pon(chat.base); });
      d.onState(function (x) {
        chat.oyendo = x.state === 'listening';
        if (vista === 'chef') pintar();
      });
      if (vista === 'chef') pintar();
    }).catch(function () { /* sin dictado */ });
  }

  /* ---------- compra: precios leidos mas los que anota la persona ---------- */
  /* Un precio anotado vale 21 dias. Sirve para tiendas que no dejan leer su pagina, como Exito. */
  function mezclar() {
    var ing = Object.assign({}, S.leidos.ing);
    S.vistos.forEach(function (v) {
      if (L.dias(v.fecha, hoy()) > 21 || !ing[v.ing]) return;
      var kilo = v.unidad === 'g', g = kilo ? v.precio / v.cant : 0, t = S.base.nutricion[v.ing], r = { t: v.tienda, n: 'Precio que anotaste el ' + larga(v.fecha), p: Math.round(kilo ? g * 1000 : v.precio), d: 0, u: '', propio: 1, e: kilo ? 'por kilo' : '' };
      r.l = r.p; if (kilo) { r.g = g; if (t && t[2]) r.und = g * t[2]; } else r.und = v.precio / v.cant;
      ing[v.ing] = ing[v.ing].filter(function (x) { return x.t !== v.tienda; }).concat([r]);
    });
    S.precios = Object.assign({}, S.leidos, { ing: ing });
  }
  function tiendas() { var l = []; Object.keys(S.precios.ing).forEach(function (k) { S.precios.ing[k].forEach(function (r) { if (!r.m && l.indexOf(r.t) < 0) l.push(r.t); }); }); return l; }
  function activas() { var no = S.perfil.sinTiendas || [], l = tiendas().filter(function (t) { return no.indexOf(t) < 0; }); return l.length ? l : tiendas(); }
  /* modo vacio: lo que conviene. Una tienda: todo ahi. */
  function compra(ing, modo) {
    if (!modo) return L.comprar(ing, S.precios, hoy(), { tiendas: activas(), min: S.perfil.viajeMin });
    var filas = ing.map(function (x) { return { nombre: x[0], cant: x[1], unidad: x[2], r: L.precioIng(x, S.precios, hoy(), modo) }; });
    return { modo: modo, tiendas: [modo], filas: filas, total: filas.reduce(function (a, f) { return a + (f.r ? f.r.valor : 0); }, 0), caja: filas.reduce(function (a, f) { return a + (f.r ? f.r.caja : 0); }, 0), sin: filas.filter(function (f) { return !f.r; }).map(function (f) { return f.nombre; }) };
  }
  function costoDe(ing) { var c = compra(ing, ''); return { total: c.total, faltan: c.sin.length + c.faltan.length, tiendas: c.tiendas }; }

  /* ---------- menu ---------- */
  function saber() { return L.resumenGustos(S.gustos, S.comidas, hoy()); }
  /* Menu de la semana. Lo guardado se revisa siempre contra las alergias actuales. */
  function menu(inicio) {
    var m = S.menus.filter(function (x) { return x.inicio === inicio; })[0];
    var prop = m && Array.isArray(m.dias) && m.dias.map(function (d) {
      var r = {};
      L.MOMENTOS.forEach(function (k) { var p = alCorriente(L.limpiarPlato(d && d[k])); if (p && !L.choques(p, S.perfil.familia).length) r[k] = p; });
      return r;
    });
    var s = L.menuBase(S.platos, inicio, S.perfil.familia, saber(), prop || null);
    s.compra = m && m.compra || {}; s.extra = m && m.extra || []; s.origen = m && m.origen || 'base'; return s;
  }
  /* Un plato base guardado antes toma los ingredientes y pasos actuales de base.json. */
  function alCorriente(p) { return p && S.platos.filter(function (x) { return x.nombre === p.nombre; })[0] || p; }
  function menuDia(f) { return menu(L.lunes(f)).dias[(L.dia(f) + 6) % 7]; }
  function guardarPlato(f, m, plato) {
    var s = menu(L.lunes(f)); s.dias[(L.dia(f) + 6) % 7][m] = plato; poner('menus', s);
  }
  function cambiar(f, m) {
    var s = menu(L.lunes(f)), d = s.dias[(L.dia(f) + 6) % 7], antes = d[m], usados = {};
    s.dias.forEach(function (x) { if (x[m]) usados[L.norm(x[m].nombre)] = 1; });
    var fuera = (cambiar.fuera[f + m] = cambiar.fuera[f + m] || []);
    if (antes) fuera.push(L.norm(antes.nombre));
    var rojas = L.contarRojas(s.dias) - (L.esRoja(antes) ? 1 : 0);
    function tope(p) { return L.esRoja(p) && rojas >= L.TOPE_ROJA ? -12 : 0; }
    var n = L.escoger(S.platos, m, S.perfil.familia, saber(), usados, [], fuera, tope);
    if (!n) { cambiar.fuera[f + m] = antes ? [L.norm(antes.nombre)] : []; n = L.escoger(S.platos, m, S.perfil.familia, saber(), usados, [], cambiar.fuera[f + m], tope); }
    if (!n) { toast('No hay otro plato base seguro. Pídele uno al chef.'); return; }
    guardarPlato(f, m, n); cerrar(); pintar();
    toast('Cambiado por ' + n.nombre + '.', antes ? 'Deshacer' : '', function () { guardarPlato(f, m, antes); pintar(); });
  }
  cambiar.fuera = {};
  function votar(plato, persona, voto) {
    var i = 'g-' + (persona + '-' + L.norm(plato)).replace(/ /g, '-').slice(0, 90);
    var ya = S.gustos.filter(function (g) { return g.id === i; })[0];
    if (ya && ya.voto === voto) { quitar('gustos', i); return; }
    poner('gustos', { id: i, plato: plato, persona: persona, voto: voto, fecha: hoy() });
  }
  function voto(plato, persona) { var g = S.gustos.filter(function (x) { return x.persona === persona && L.norm(x.plato) === L.norm(plato); })[0]; return g ? g.voto : 0; }

  /* ---------- piezas ---------- */
  function niveles(n) { return '<span class="niv">' + NUTRI.map(function (t, i) { return '<span class="n' + (n[i] || 0) + '">' + t + ' ' + (i === 2 ? NIVEL[n[i] || 0].replace(/a$/, 'o') : NIVEL[n[i] || 0]) + '</span>'; }).join('') + '</span>'; }
  function seg(a, items, act, extra) {
    return '<div class="seg" role="group">' + items.map(function (x) { return '<button data-a="' + a + '" data-v="' + h(x[0]) + '" aria-pressed="' + (String(x[0]) === String(act)) + '"' + (extra || '') + '>' + h(x[1]) + '</button>'; }).join('') + '</div>';
  }
  function avisoNube() {
    if (nube.estado === 'error') return '<div class="banda"><div class="aviso">No pude leer lo guardado. Para no borrarlo, los cambios de ahora no se guardan. <button class="bt2" data-a="reconectar">Reintentar</button></div></div>';
    if (nube.estado === 'no') return '<div class="banda"><div class="caja">Aquí puedes mirar y probar, pero nada se guarda. Ábrela en Claude con tu cuenta.</div></div>';
    return '';
  }
  function cabeza(t, sub, extra) {
    return '<header class="banda mango pila"><div class="arriba"><h1>' + h(t) + '</h1><button class="bt2" data-a="familia">Familia</button></div>' + (sub ? '<p>' + sub + '</p>' : '') + (extra || '') + '</header>' + avisoNube();
  }
  /* El plato: guia visual de proporciones. Cada parte se dibuja segun lo que trae la receta: [fondo, ancho, alto, trama, giro, color en la lista]. */
  var TRAMA = {
    verdura: ['#2f9e4f', 46, 46, '<path d="M6 24C10 6 26 6 32 14 26 28 14 30 6 24Z" fill="#6cc64f"/><path d="M7 24 29 14" stroke="#2f9e4f" stroke-width="2"/><circle cx="36" cy="36" r="8" fill="#ff8a1f"/><circle cx="36" cy="36" r="4" fill="#ffab52"/>'],
    fruta: ['#ff9a3d', 40, 40, '<circle cx="12" cy="12" r="9" fill="#ffd15c"/><circle cx="12" cy="12" r="3" fill="#ff9a3d"/><circle cx="31" cy="29" r="7" fill="#e0405f"/><path d="M28 27l1 1M34 27l-1 1M31 31v1" stroke="#ffd7dd" stroke-width="2" stroke-linecap="round"/>'],
    res: ['#8a3b22', 26, 26, '<path d="M0 7H26" stroke="#4a1a0e" stroke-width="6"/><path d="M0 14H26" stroke="#b9603c" stroke-width="3"/>', 38],
    cerdo: ['#d7906f', 26, 26, '<path d="M0 7H26" stroke="#9c5537" stroke-width="5"/><path d="M0 14H26" stroke="#f0bfa4" stroke-width="3"/>', 38],
    pollo: ['#e2a64c', 26, 26, '<path d="M0 7H26" stroke="#a5681f" stroke-width="5"/><path d="M0 14H26" stroke="#f7d18a" stroke-width="3"/>', 38],
    pescado: ['#f4c3a6', 28, 18, '<path d="M0 12q7-10 14 0t14 0" stroke="#dc8f6c" stroke-width="3" fill="none"/>'],
    huevo: ['#fffaf0', 52, 52, '<circle cx="26" cy="26" r="13" fill="#ffb61f"/><circle cx="22" cy="22" r="4" fill="#ffe08a"/>', 0, '#ffb61f'],
    grano: ['#9a6a35', 24, 22, '<ellipse cx="7" cy="6" rx="5" ry="3.500" fill="#6f4518"/><ellipse cx="18" cy="11" rx="5" ry="3.500" fill="#c48f50"/><ellipse cx="8" cy="17" rx="5" ry="3.500" fill="#7d5120"/>'],
    lacteo: ['#fffdf6', 40, 22, '<path d="M0 12q10-10 20 0t20 0" stroke="#e7d9b8" stroke-width="4" fill="none"/>', 0, '#eadfc4'],
    arroz: ['#fff0c4', 22, 20, '<path d="M4 5l6 3M14 3l4 5M5 15l5-3M14 15l6-1" stroke="#e3bd62" stroke-width="3.500" stroke-linecap="round"/>'],
    papa: ['#f6cb55', 34, 32, '<rect x="3" y="4" width="15" height="12" rx="5" fill="#ffe18c"/><rect x="18" y="17" width="14" height="11" rx="5" fill="#e6ae2b"/>', 14],
    pan: ['#f0cf8c', 34, 34, '<circle cx="10" cy="10" r="5" fill="#c98b3f"/><circle cx="26" cy="22" r="4" fill="#d9a35a"/><circle cx="12" cy="27" r="2.500" fill="#c98b3f"/>']
  };
  function trama(x, p) {
    var n = L.norm(x.que[0]);
    if (x.k === 'c') return TRAMA[p.prot] ? p.prot : 'pollo';
    if (x.k === 'v') return x.fruta === 2 ? 'fruta' : 'verdura';
    return /arroz|avena|quinua/.test(n) ? 'arroz' : /papa|yuca|platano|mazorca/.test(n) ? 'papa' : 'pan';
  }
  function dibujo(l, p) {
    var a = -90, C = 170, R = 118, s = '', def = '', tot = l.reduce(function (z, x) { return z + x.pct; }, 0);
    function pt(g, r) { return (C + r * Math.cos(g * Math.PI / 180)).toFixed(1) + ' ' + (C + r * Math.sin(g * Math.PI / 180)).toFixed(1); }
    l.forEach(function (x) {
      var T = TRAMA[trama(x, p)], b = a + 360 * x.pct / tot, m = (a + b) / 2 * Math.PI / 180, solo = l.length === 1;
      var d = solo ? 'M170 52A118 118 0 1 1 169.900 52Z' : 'M' + C + ' ' + C + 'L' + pt(a, R) + 'A' + R + ' ' + R + ' 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + pt(b, R) + 'Z';
      def += '<pattern id="t-' + x.k + '" width="' + T[1] + '" height="' + T[2] + '" patternUnits="userSpaceOnUse"' + (T[4] ? ' patternTransform="rotate(' + T[4] + ')"' : '') + '>' + T[3] + '</pattern>';
      s += '<g class="trozo' + (x.k === parteSel ? ' sale' : '') + '" data-a="parte" data-v="' + x.k + '" style="--x:' + (solo ? 0 : 15 * Math.cos(m)).toFixed(1) + 'px;--y:' + (solo ? 0 : 15 * Math.sin(m)).toFixed(1) + 'px"><path d="' + d + '" fill="' + T[0] + '" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="' + d + '" fill="url(#t-' + x.k + ')"/></g>';
      a = b;
    });
    return '<svg viewBox="0 0 340 344" aria-hidden="true"><defs>' + def + '</defs><ellipse cx="176" cy="184" rx="160" ry="156" fill="#d99a00"/><circle cx="170" cy="170" r="156" fill="#fff"/><circle cx="170" cy="170" r="134" fill="#f3e9f7"/><path d="M40 118A140 140 0 0 1 118 40" stroke="#cf1c55" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M300 222A140 140 0 0 1 222 300" stroke="#cf1c55" stroke-width="7" fill="none" stroke-linecap="round"/>' + s + '</svg>';
  }
  function clase(x) { return { v: ['verdura', 'fruta y verdura', 'fruta'][x.fruta], c: 'proteína', g: 'harina' }[x.k]; }
  function nombreParte(x) { return x.k === 'v' ? ['Verdura', 'Fruta y verdura', 'Fruta'][x.fruta] : x.que[0]; }
  function enLista(l) { l = l.map(function (n, i) { return i ? n.charAt(0).toLowerCase() + n.slice(1) : n; }); return l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0] || ''; }
  /* Lo que se lee debajo del plato: la porcion de la persona, o la parte que toco. */
  function textoPlato(p, per) {
    var x = L.partesPlato(p, per.tipo).filter(function (y) { return y.k === parteSel; })[0];
    if (!x) return '<b>' + h(per.nombre) + ':</b> ' + h(p.aj[per.tipo]);
    return '<b>' + (mom === 'onces' ? mayus(clase(x)) + ':</b> ' : h(per.nombre) + ':</b> ' + (x.pct === 100 ? 'todo el plato' : 'cerca del ' + x.pct + ' % del plato') + ' es ' + clase(x) + '. ') + h(enLista(x.que)) + '.';
  }
  function platoVivo(p, per) {
    var l = L.partesPlato(p, per.tipo); if (!l.length) return '';
    return '<div class="pila"><div class="plato"><div class="leyenda">' + l.map(function (x) { return '<button data-a="parte" data-v="' + x.k + '" aria-pressed="' + (x.k === parteSel) + '"><i style="background:' + (TRAMA[trama(x, p)][5] || TRAMA[trama(x, p)][0]) + '"></i><span>' + h(nombreParte(x)) + '<small>' + (mom !== 'onces' ? x.pct + ' % del plato' : x.k === 'v' ? h(enLista(x.que)) : mayus(clase(x))) + '</small></span></button>'; }).join('') + '</div>' + dibujo(l, p) + '</div>' +
      seg('quien', S.perfil.familia.map(function (x, i) { return [i, x.nombre]; }), quien) + '<p id="plato-t" aria-live="polite">' + textoPlato(p, per) + '</p></div>';
  }
  function metaProteina(p) {
    var m = p.tipo === 'deportista' && L.metaDia(p, hoy(), [], S.base.nutricion), w = L.ultimoPeso(p), kg = m ? m.kg : w ? +w.kg : 0;
    if (/rinon|renal|dialisis/.test(L.norm(p.condiciones))) return 'Proteína: la cantidad la fija su médico por el riñón.';
    if (p.tipo === 'adulto') return 'Verdura primero, carne sin grasa visible y nada de salero en la mesa.';
    if (!kg) return 'Escribe el peso en Familia para calcular su proteína diaria.';
    var g = Math.round(kg * (p.tipo === 'deportista' ? 1.6 : 1)), n = p.tipo === 'deportista' ? 4 : 5;
    return 'Proteína: ' + (p.tipo === 'mayor' ? 'al menos ' : 'unos ') + g + ' g al día, repartidos en ' + n + ' momentos de ' + Math.round(g / n) + ' g.';
  }
  function partido(f) {
    var x = S.perfil.partidoHora, dep = S.perfil.familia.filter(function (p) { return p.tipo === 'deportista'; })[0];
    if (!dep || (L.dia(f) !== 0 && L.dia(f) !== 6)) return '';
    if (L.dia(f) === 6) return '<div class="caja pila"><h3>Mañana hay vóley</h3><p>Esta noche: buena porción de arroz, papa o pasta con carne magra, y agua. Deja el asado pesado para después del partido.</p></div>';
    function hr(min) { if (!/^\d\d:\d\d$/.test(x)) return ''; var t = (+x.slice(0, 2) * 60 + +x.slice(3) + min + 1440) % 1440, H = Math.floor(t / 60); return ' (' + (H % 12 || 12) + ':' + ('0' + t % 60).slice(-2) + (H < 12 ? ' a. m.' : ' p. m.') + ')'; }
    return '<div class="caja pila"><h3>Domingo de vóley</h3><p><b>3 horas antes' + hr(-180) + ':</b> comida completa con arroz o papa y carne magra, poca grasa.</p><p><b>1 hora antes' + hr(-60) + ':</b> banano o arepa sola.</p><p><b>Durante:</b> agua a sorbos en cada pausa.</p><p><b>Al terminar:</b> aquí va el asado, con papa y verdura.</p>' + (x ? '' : '<button class="bt3" data-a="familia">Poner la hora del partido</button>') + '</div>';
  }

  /* ---------- pantallas ---------- */
  var V = {};
  /* ---------- tiendas: cada una con su color y su icono. Son colores de esta app, no logos ---------- */
  var TIENDAS = [[/jumbo/, '#1d7a3c', '#fff', 'carro'], [/olimpica/, '#1f5fbf', '#fff', 'canasta'], [/exito/, '#ffcf3d', '#2b1038', 'bolsa'], [/carulla/, '#5b7a10', '#fff', 'hoja'], [/makro/, '#243b73', '#fff', 'carro'], [/\bd1\b/, '#d4372c', '#fff', 'bolsa'], [/\bara\b/, '#e8621a', '#2b1038', 'bolsa'], [/campesin|plaza/, '#8a4b1f', '#fff', 'hoja'], [/colsubsidio/, '#0e7c86', '#fff', 'canasta']];
  var DIBUJO_T = {
    carro: '<path d="M2 4h3l3 11h10l3-8H6"/><circle cx="9.500" cy="19.500" r="1.500"/><circle cx="16.500" cy="19.500" r="1.500"/>',
    canasta: '<path d="M3 10h18l-2 10H5zM7 10l4-6M17 10l-4-6M9 14v3M15 14v3"/>',
    bolsa: '<path d="M5 8h14l1 13H4zM9 11V7a3 3 0 0 1 6 0v4"/>',
    hoja: '<path d="M5 19C3 9 10 4 20 4c0 10-5 17-15 15zM5 19l8-8"/>',
    local: '<path d="M4 11v9h16v-9M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5"/>'
  };
  function tono(n) { var k = L.norm(n); return TIENDAS.filter(function (t) { return t[0].test(k); })[0] || [0, '#6a3d7c', '#fff', 'local']; }
  function pinta(n) { var t = tono(n); return ' style="--t:' + t[1] + ';--s:' + t[2] + '"'; }
  function svg(d) { return '<svg class="ln" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  function insignia(n) { return '<span class="ti"' + pinta(n) + '>' + svg(DIBUJO_T[tono(n)[3]]) + '</span>'; }
  function mapa(t) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t + ' Bogotá'); }
  /* Un puesto de mercado: toldo del color de la tienda, letrero y lo que va adentro. */
  function puesto(n, o) {
    return '<section class="puesto"' + pinta(n) + (o.caja ? ' data-caja' : '') + '><span class="toldo"></span>' + (o.pct ? '<span class="pct cuelga">' + o.pct + '</span>' : '') + '<div class="letrero">' + insignia(n) + '<h3>' + h(n) + '</h3></div>' + o.cuerpo + '</section>';
  }
  /* El mismo producto en las demas tiendas, para la cantidad que pide la receta. */
  function esDe(l) { return 'Es ' + l.map(function (x) { return x === 'ternera' ? 'de ternera' : x; }).join(' y ').replace(' y importado', ' e importado'); }
  function enOtras(x) {
    var no = S.perfil.sinTiendas || [], l = L.comparar([x.nombre, x.cant, x.unidad], S.precios, hoy()).filter(function (r) { return no.indexOf(r.tienda) < 0; }), v = [];
    l = l.filter(function (r) { return v.indexOf(r.tienda) < 0 && v.push(r.tienda); }); if (l.length < 2) return '';
    return '<details class="otras"><summary>Comparar en ' + l.length + ' tiendas</summary>' + l.map(function (r) {
      return '<div class="renglon">' + insignia(r.tienda) + '<span><b>' + h(r.tienda) + '</b>' + (r.m ? ', al por mayor' : '') + '<br><small>' + link(r.u, r.n) + (r.clase.length ? '. ' + esDe(r.clase) : '') + '</small></span><b>' + pesos(r.valor) + '</b></div>';
    }).join('') + '<button class="bt3" data-a="anotar" data-v="' + h(x.nombre) + '">Anotar otro precio que vi</button></details>';
  }
  function filaCompra(x, c) {
    var r = x.r, q = x.menor, val = r ? r.valor : q ? q.valor : 0, t = '<span><b>' + h(x.nombre) + '</b>, ' + h(L.cantidad(x)) + '</span><b>' + (r ? pesos(val) : q ? 'cerca de ' + pesos(val) : '') + '</b>';
    return '<div class="item">' + (c ? '<label class="tic" for="' + c.id + '"><input type="checkbox" id="' + c.id + '" ' + c.dato + ' data-val="' + val + '"' + (c.si ? ' checked' : '') + '>' + t + '</label>' : '<div class="tic">' + t + '</div>') +
      '<small>' + (r ? (r.d ? '<span class="pct mini">-' + r.d + ' %</span> ' : '') + link(r.u, r.n) + ', ' + pesos(r.p) + (r.e ? ' ' + r.e : '') + (r.clase.length ? '. ' + esDe(r.clase) : '') + (r.x ? '. Llevando ' + r.x[0] + ' o más: ' + pesos(r.x[1]) : '') : q ? 'Lo consigues en cualquier tienda' : 'No lo vi en línea' + (c && c.solo ? ' en ' + h(c.solo) : '') + '. Búscalo en la plaza') + (NOTA[x.nombre] ? '. ' + NOTA[x.nombre] : '') + '</small>' + enOtras(x) + '</div>';
  }
  /* Que tienda conviene y por que. */
  function veredicto(c, donde) {
    if (!c.tiendas.length) return '';
    var t = c.tiendas, uno = t.length === 1;
    return '<div class="veredicto"><div class="fila">' + t.map(insignia).join('') + '<h3>' + (c.modo ? (c.modo === 'Plazas' ? 'En plaza, al por mayor' : 'Todo en ' + h(c.modo)) : uno ? 'Compra ' + (c.faltan.length || c.menores.length ? 'en ' : 'todo en ') + h(t[0]) : 'Ve a ' + h(t.slice(0, -1).join(', ') + ' y ' + t[t.length - 1])) + '</h3></div>' +
      '<p>' + (c.modo === 'Plazas' ? 'Precio promedio al por mayor' + (S.precios.plazas && S.precios.plazas.hasta ? ' de la semana que terminó el ' + larga(S.precios.plazas.hasta) : '') + ', según el DANE. Al detal suele costar más: úsalo para comparar.' : c.modo ? (c.sin.length ? 'Ahí no vi ' + h(enLista(c.sin).toLowerCase()) + '.' : 'Tiene todo.') : h(c.porque)) + '</p>' +
      (c.caja > c.total * 1.1 && c.modo !== 'Plazas' ? '<p class="sub">Usas ' + pesos(c.total) + '. En caja pagas cerca de ' + pesos(c.caja) + ', porque hay productos que vienen en paquete y te sobra para otros días.</p>' : '') + '</div>';
  }
  function modos(ing) {
    var r = compra(ing, ''), l = [['', 'Lo que conviene', r.total, r.sin.length + r.faltan.length + r.menores.length]].concat(r.solas.map(function (x) { return [x.tiendas[0], x.tiendas[0], x.total, x.faltan.length + x.menores.length + r.sin.length]; }).filter(function (x) { return x[0]; }));
    var z = compra(ing, 'Plazas'); if (z.total) l.push(['Plazas', 'Plazas', z.total, z.sin.length]);
    return '<div class="modos" role="group" aria-label="Dónde comprar">' + l.map(function (x) { return '<button data-a="modo" data-v="' + h(x[0]) + '" aria-pressed="' + (x[0] === modoT) + '">' + (x[0] ? insignia(x[0]) : '') + '<span>' + h(x[1]) + '<b>' + pesos(x[2]) + '</b>' + (x[3] ? '<small>le falta' + (x[3] > 1 ? 'n ' + x[3] : ' 1') + '</small>' : '<small>tiene todo</small>') + '</span></button>'; }).join('') + '</div>';
  }
  /* Un puesto por tienda con lo que se compra ahi. casilla(fila, i) da los datos para marcar; sin ella solo se mira. */
  function puestos(filas, casilla) {
    var n = 0;
    return '<div class="puestos">' + L.porTienda(filas).map(function (g) {
      var antes = '', cuerpo = g.filas.map(function (x) {
        var s = x.sec && x.sec !== antes ? '<p class="secc"><b>' + x.sec + '</b>' + mejorAqui(x.sec, g.tienda) + '</p>' : ''; antes = x.sec;
        return s + filaCompra(x, casilla && casilla(x, n++));
      }).join('');
      return puesto(g.tienda || (g.filas.every(function (x) { return x.menor; }) ? 'Tienda del barrio' : 'Por buscar'), { caja: casilla, pct: g.max ? (g.rebajas > 1 ? 'hasta ' : '') + '-' + g.max + ' %' : '', cuerpo:
        '<p class="cuenta"><span class="cifra suma">' + (g.tienda ? pesos(g.suma) : g.filas.some(function (x) { return x.menor; }) ? pesos(g.filas.reduce(function (a, x) { return a + (x.menor ? x.menor.valor : 0); }, 0)) : 'Sin precio') + '</span> <span class="sub"><span class="cuantos">' + g.filas.length + (g.filas.length === 1 ? ' producto' : ' productos') + '</span></span>' + (g.ahorro >= 50 ? '<span class="ahorro">Con las rebajas ahorras ' + pesos(g.ahorro) + '</span>' : '') + '</p>' + (casilla ? '<div class="barra"><i style="width:0"></i></div>' : '') + cuerpo + (g.tienda ? '<p class="pie">' + link(mapa(g.tienda === 'Plazas' ? 'plaza de mercado' : g.tienda), g.tienda === 'Plazas' ? 'Ver plazas cercanas' : 'Ver la sede más cercana') + '</p>' : '') });
    }).join('') + '</div>';
  }
  function mejorAqui(sec, tienda) {
    var k = L.norm(tienda), md = tienda && L.mejorDia(descuentos().filter(function (d) { return L.norm(d.donde).indexOf(k) >= 0; }), sec, hoy(), S.perfil.tarjetas);
    return md ? '<br>Mejor día aquí: ' + (md.fecha === hoy() ? 'hoy' : larga(md.fecha)) + ', ' + md.d.pct + ' %. ' + h(md.d.que.split(/[.:]/)[0]) + ' (' + L.estadoDescuento(md.d, hoy()) + ')' : '';
  }
  /* Lo que falta comprar cambia al marcar, sin volver a dibujar la pantalla. */
  function cuentas() {
    var falta = 0, n = 0, hay = 0;
    document.querySelectorAll('.puesto[data-caja]').forEach(function (s) {
      var c = s.querySelectorAll('input[type=checkbox]'), q = 0, v = 0, su = s.querySelector('.suma');
      c.forEach(function (i) { if (!i.checked) { q++; v += +i.dataset.val || 0; } });
      s.classList.toggle('lista', !q); su.textContent = !q ? 'Listo' : v ? pesos(v) : 'Sin precio';
      s.querySelector('.cuantos').textContent = q ? 'por ' + q + (q === 1 ? ' producto' : ' productos') : 'Ya tienes todo lo de aquí';
      s.querySelector('.barra i').style.width = Math.round((c.length - q) / c.length * 100) + '%'; falta += v; n += q; hay += c.length;
    });
    if ($('falta')) $('falta').innerHTML = !n && hay ? '<b>Ya tienes todo.</b>' : 'Te falta comprar <b>' + n + (n === 1 ? ' ingrediente' : ' ingredientes') + '</b>, <b>' + pesos(falta) + '</b>. Marca lo que ya tengas.';
  }
  function notaPrecios() { var d = S.precios.fecha ? L.dias(S.precios.fecha, hoy()) : 0; return '<p class="sub">El valor es lo que cuesta la cantidad que usas. ' + (S.precios.fecha ? 'Precios vistos en línea el ' + larga(S.precios.fecha) + (d > 7 ? ', hace ' + d + ' días: pueden haber cambiado' : '') + '.' : '') + '</p>'; }

  /* ---------- receta ---------- */
  function marca(f, m, p) { var d = S.cocina.filter(function (x) { return x.id === f; })[0], k = d && d.m && d.m[m]; return k && k.n === p.nombre ? k : { n: p.nombre, t: {}, p: [] }; }
  function marcar(f, m, k) { var d = S.cocina.filter(function (x) { return x.id === f; })[0] || { id: f, fecha: f, m: {} }; d.m[m] = k; poner('cocina', d); }
  function despensa(p) { return p.casa && p.casa.length ? '<p><b>De tu despensa:</b> ' + h(enLista(p.casa).toLowerCase()) + '. No están en la cuenta.</p>' : ''; }
  function servir(p, votos) {
    return '<h' + (votos ? 2 : 3) + '>Cómo servirlo</h' + (votos ? 2 : 3) + '><div class="sirve">' + S.perfil.familia.map(function (x) {
      var v = voto(p.nombre, x.id), yo = L.norm(x.nombre) === 'yo' ? 'me' : 'le';
      return '<div><p><b>' + h(x.nombre) + '.</b> ' + h(p.aj[x.tipo]) + '</p>' + (votos ? '<small>' + h(metaProteina(x)) + '</small><div class="fila"><button class="ch" data-a="voto" data-p="' + h(x.id) + '" data-v="1" aria-pressed="' + (v > 0) + '">' + mayus(yo) + ' gustó</button><button class="ch" data-a="voto" data-p="' + h(x.id) + '" data-v="-1" aria-pressed="' + (v < 0) + '">No ' + yo + ' gustó</button></div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function receta(p, f, m) {
    var k = marca(f, m, p), ya = menu(L.lunes(f)).compra, c = compra(p.ing, modoT), l = L.listaPasos(p.pasos), hayReloj = false;
    return '<div class="receta"><div class="pila"><h2>Ingredientes</h2>' + niveles(p.nivel) + modos(p.ing) + veredicto(c) + '<p id="falta" aria-live="polite"></p>' +
      puestos(c.filas, function (x, i) { var q = L.claveIng(x.nombre, x.unidad); return { id: 'r-' + i, dato: 'data-r="' + h(q) + '"', si: q in k.t ? k.t[q] : ya[q], solo: modoT }; }) + despensa(p) + notaPrecios() + '</div>' +
      '<div class="pila"><div class="tit"><h2>Preparación</h2><b id="pa-n"></b></div>' + (p.antes ? '<p class="caja"><b>Empieza antes.</b> ' + h(p.antes) + '</p>' : '') + (l.length ? '<div class="barra"><i id="pa-b" style="width:0"></i></div><ol class="pasos" id="pa-l">' + l.map(function (t, i) {
        var min = L.minutosPaso(t); if (min) hayReloj = true;
        return '<li><button class="paso" data-a="paso" data-v="' + i + '" aria-pressed="' + !!k.p[i] + '"><span class="num">' + (i + 1) + '</span><span>' + h(t) + '</span></button>' + (min || voz ? '<div class="fila util">' + (min ? '<button class="bt2" data-a="reloj" data-v="' + i + '" data-min="' + min + '">Reloj de ' + min + ' min</button>' : '') + (voz ? '<button class="bt3 oir" data-a="oir" data-v="' + i + '">Escuchar</button>' : '') + '</div>' : '') + '</li>';
      }).join('') + '</ol><p class="sub">Toca cada paso cuando lo termines.' + (hayReloj ? ' El reloj suena si dejas esta página abierta.' : '') + '</p>' : '<p>Este plato no trae pasos. Pídeselos al chef.</p>') + servir(p, true) + (f > hoy() ? '' : '<button class="bt" data-a="comimos" data-m="' + m + '">' + (S.comidas.some(function (c) { return c.fecha === f && c.momento === m; }) ? 'Editar lo anotado' : 'Anotar que lo comimos') + '</button>') + '</div></div>';
  }
  /* Marca el paso en que van y el avance, sin volver a dibujar la pantalla. */
  function pasosAl(mover) {
    var o = $('pa-l'); if (!o) return;
    var li = [].slice.call(o.children), k = marca(dia(), mom, menuDia(dia())[mom]), n = 0, act = -1;
    li.forEach(function (e, i) { var si = !!k.p[i]; if (si) n++; else if (act < 0) act = i; e.classList.toggle('hecho', si); e.firstChild.setAttribute('aria-pressed', si); });
    li.forEach(function (e, i) { e.classList.toggle('actual', i === act); });
    $('pa-n').textContent = act < 0 ? 'Listo, a servir' : n ? 'Paso ' + (act + 1) + ' de ' + li.length : li.length + ' pasos';
    $('pa-b').style.width = Math.round(n / li.length * 100) + '%';
    if (mover && act >= 0) li[act].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  /* Relojes de cocina: suenan solo con la pagina abierta. */
  function llave(n) { return dia() + '|' + mom + '|' + n; }
  function sonar() {
    try { [0, 0.35, 0.7].forEach(function (s) { var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + s; o.frequency.value = 880; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.3); }); } catch (e) { /* sin sonido */ }
    try { navigator.vibrate([250, 120, 250]); } catch (e) { /* sin vibracion */ }
  }
  function tictac() {
    var hay = false, ya = Date.now();
    Object.keys(relojes).forEach(function (k) { var r = relojes[k]; if (r.fin > ya) hay = true; else if (!r.listo) { r.listo = true; sonar(); toast('Se cumplió el tiempo del paso ' + r.paso + '.'); } });
    document.querySelectorAll('[data-a="reloj"]').forEach(function (b) {
      var r = relojes[llave(b.dataset.v)], q = r ? Math.max(0, Math.ceil((r.fin - ya) / 1000)) : 0;
      b.textContent = !r ? 'Reloj de ' + b.dataset.min + ' min' : r.listo ? 'Tiempo cumplido' : Math.floor(q / 60) + ':' + ('0' + q % 60).slice(-2) + ', parar';
      b.className = 'bt2' + (r ? r.listo ? ' suena' : ' corre' : '');
    });
    clearTimeout(tictac.t); if (hay) tictac.t = setTimeout(tictac, 500);
  }

  var ICONO_M = {
    desayuno: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.500a2.500 2.500 0 0 1 0 5H17M8 3v3M12.500 3v3"/>',
    almuerzo: '<circle cx="12" cy="12" r="5"/><path d="M3 4v5M3 9v11M21 4v16M21 4c-2 1-2.500 4-2.500 7H21"/>',
    onces: '<path d="M12 8c-3-2-8-1-8 5 0 4 3 8 5.500 8 1 0 1.500-.500 2.500-.500s1.500 .500 2.500 .500C17 21 20 17 20 13c0-6-5-7-8-5zM12 8c0-2 1-4 3-5"/>',
    comida: '<path d="M3 12h18a9 9 0 0 1-6 8H9a9 9 0 0 1-6-8zM9 8c0-2 1.500-2 1.500-4M14 8c0-2 1.500-2 1.500-4"/>'
  };
  V.hoy = function () {
    var f = dia(), d = menuDia(f), per = S.perfil.familia[quien] || S.perfil.familia[0], p = d[mom], g = L.resumenGasto(S.gastos, hoy(), S.perfil.presupuesto);
    function anotada(m) { return S.comidas.some(function (c) { return c.fecha === f && c.momento === m; }); }
    var av = S.perfil.familia.reduce(function (a, x) { return a.concat(L.avisos(x, S.comidas, hoy()).map(function (t) { return [x.nombre, t]; })); }, []);
    var t = '<header class="banda mango pila"><div class="arriba"><button class="bt2" data-a="dia" data-v="-1" aria-label="Día anterior">‹</button><b>' + (f === hoy() ? 'Hoy, ' : '') + larga(f) + '</b><button class="bt2" data-a="dia" data-v="1" aria-label="Día siguiente">›</button><button class="bt2" data-a="familia">Familia</button></div>' +
      '<div class="momentos" role="group" aria-label="Comida del día">' + L.MOMENTOS.map(function (m) { var si = anotada(m); return '<button data-a="mom" data-v="' + m + '" aria-pressed="' + (m === mom) + '">' + svg(ICONO_M[m]) + '<span>' + NOMBRE[m] + '</span>' + (si ? '<small>Anotada</small>' : '') + '</button>'; }).join('') + '</div>';
    if (p) {
      var c = compra(p.ing, modoT); c.faltan = c.sin.length;
      t += '<div class="heroe"><div class="pila"><h1>' + h(p.nombre) + '</h1><p class="datos">' + (p.min ? '<span><b>' + p.min + ' min</b> en la cocina</span>' : '') + '<span><b>' + textoCosto(c, p) + '</b> para los tres</span></p><div class="fila">' + (f > hoy() ? '' : '<button class="bt" data-a="comimos" data-m="' + mom + '">' + (anotada(mom) ? 'Editar lo anotado' : 'Lo comimos') + '</button>') + '<button class="bt2" data-a="cambiar" data-m="' + mom + '">Cámbialo</button></div></div>' + platoVivo(p, per) + '</div>';
    } else t += '<h1>' + NOMBRE[mom] + ' por definir</h1><p>No hay un plato base sin alergias para este momento. Pídele uno al chef.</p><button class="bt" data-a="ir" data-v="chef">Hablar con el chef</button>';
    t += '</header>' + avisoNube();
    if (av.length) t += '<section class="banda pila">' + av.map(function (x) { return '<div class="' + (/poco en|Bajó/.test(x[1]) ? 'aviso' : 'caja') + '"><b>' + h(x[0]) + '.</b> ' + h(x[1]) + '</div>'; }).join('') + '</section>';
    if (p) t += '<section class="banda">' + receta(p, f, mom) + '</section>';
    var man = menuDia(L.sumar(f, 1)), rem = L.MOMENTOS.map(function (m) { return man[m]; }).filter(function (x) { return x && /noche/.test(x.antes || ''); });
    return t + '<section class="banda pila">' + rem.map(function (x) { return '<div class="caja"><h3>Para mañana</h3><p>' + h(x.antes) + ' Es para ' + h(x.nombre.charAt(0).toLowerCase() + x.nombre.slice(1)) + '.</p></div>'; }).join('') + (f === hoy() ? paraTi() : '') + partido(f) + tarjetasHoy() +
      '<div class="caja pila"><div class="fila entre"><h3>Gasto de la semana</h3><b>' + pesos(g.semana) + (g.presupuesto ? ' de ' + pesos(g.presupuesto) : '') + '</b></div>' + (g.presupuesto ? barra(g.parte) : '<button class="bt3" data-a="familia">Poner un presupuesto semanal</button>') + '</div>' +
      '<p class="sub">Los niveles de grasa, sal y azúcar son estimados. El chef orienta la comida, no reemplaza al médico ni al nutricionista.</p>' + guias() + '</section>';
  };
  var GUIAS = [
    ['OMS', 'https://www.who.int/es/news-room/fact-sheets/detail/healthy-diet', 'menos de 5 g de sal al día y azúcares libres por debajo del 10 % de la energía.'],
    ['ESPEN', 'https://ueaeprints.uea.ac.uk/83181/7/1_s2.0_S0261561422000346_main.pdf', 'en personas mayores, al menos 1 g de proteína por kilo al día y evitar dietas muy restrictivas.'],
    ['Morton y otros, 2018', 'https://pubmed.ncbi.nlm.nih.gov/28698222/', 'cerca de 1,6 g de proteína por kilo al día para ganar músculo entrenando fuerza.'],
    ['Iraki y otros, 2019', 'https://pubmed.ncbi.nlm.nih.gov/31247944/', 'para ganar músculo, comer 10 a 20 % más de lo que se gasta y subir de 0,25 a 0,5 % del peso por semana.'],
    ['Mifflin y otros, 1990', 'https://pubmed.ncbi.nlm.nih.gov/2305711/', 'fórmula usada para estimar la energía del día.'],
    ['Cleveland Clinic', 'https://health.clevelandclinic.org/when-do-men-stop-growing', 'la mayoría de los hombres deja de crecer cerca de los 18 años.'],
    ['USDA', 'https://fdc.nal.usda.gov/', 'proteína y energía de cada alimento, de su tabla SR Legacy de 2018.'],
    ['DANE, SIPSA', 'https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas', 'precios al por mayor en plazas y frigoríficos de Bogotá.'],
    ['WCRF', 'https://www.wcrf.org/diet-activity-and-cancer/cancer-prevention-recommendations/limit-red-and-processed-meat/', 'res y cerdo cuentan como carne roja: unas 3 porciones por semana, de 350 a 500 g ya cocida.'],
    ['ICBF', 'https://www.icbf.gov.co/guias-alimentarias-basadas-en-alimentos-para-la-poblacion-colombiana-mayor-de-2-anos', 'guías alimentarias para la población colombiana.']];
  function guias() { return '<details class="caja"><summary style="cursor:pointer;min-height:44px;display:flex;align-items:center"><b>De dónde salen estas recomendaciones</b></summary>' + GUIAS.map(function (g) { return '<p>' + link(g[1], g[0]) + ': ' + g[2] + '</p>'; }).join('') + '</details>'; }
  /* El mapa se abre solo si la persona lo toca, y solo lleva el nombre de la tienda. */
  function mapas() { return '<p class="sub">Para que la compra quede a menos de una hora, mira la sede más cercana en el mapa: ' + activas().map(function (t) { return link(mapa(t), t); }).join(', ') + '.</p>'; }
  function cortes() {
    var l = L.mejoresCortes(L.vigentes(S.precios.ofertas, hoy())); if (!l.length) return '';
    return '<div class="caja"><h2>El kilo más barato para asar</h2>' + l.map(function (x) { return '<div class="renglon">' + insignia(x.o.t) + '<span><b>' + h(x.corte) + '</b><br><small>' + link(x.o.u, x.o.t + ': ' + x.o.n) + (x.o.d ? '' : ', sin rebaja') + '</small></span><span class="der"><b class="precio">' + pesos(x.o.k) + '</b>' + (x.o.d ? '<span class="pct mini">-' + x.o.d + ' %</span>' : '') + '</span></div>'; }).join('') + mapas() + '</div>';
  }
  function textoCosto(c, x) { return c.total ? pesos(c.total) + (c.faltan ? ' o más' : '') : (x.costo ? 'aprox. ' + pesos(x.costo) : 'sin precio'); }
  function barra(p) { return '<div class="barra"><i style="width:' + Math.min(100, Math.round(p * 100)) + '%"></i></div>'; }
  function descuentos() { return L.unirDescuentos(S.descBase, S.descuentos); }
  function tarjetasHoy() {
    var asado = L.mejoresCortes(L.vigentes(S.precios.ofertas, hoy())); asado = ['res', 'cerdo', 'pollo'].map(function (a) { return asado.filter(function (x) { return x.a === a; }).sort(function (x, y) { return x.o.k - y.o.k; })[0]; }).filter(Boolean);
    var l = descuentos(), a = L.descuentosDe(l, hoy(), hoy()).slice(0, 3), b = L.descuentosDe(l, L.sumar(hoy(), 1), hoy()).slice(0, 3);
    function f(t, x) { return '<div><h3>' + t + '</h3>' + (x.length ? x.map(function (d) { return '<div class="renglon">' + insignia(d.donde) + '<span><b>' + h(d.donde) + '</b><br>' + h(d.que) + (d.tarjeta ? '. Con ' + h(d.tarjeta) : '') + '. <span class="sub">' + mayus(L.estadoDescuento(d, hoy())) + '</span></span>' + (d.pct ? '<span class="pct">' + d.pct + ' %</span>' : '') + '</div>'; }).join('') : '<p class="sub">Sin descuento fijo conocido.</p>') + '</div>'; }
    return '<div class="caja pila"><h2>Dónde conviene comprar</h2><div class="dos una">' + f('Hoy', a) + f('Mañana', b) + '</div>' + (asado.length ? '<div><h3>Para asar, el kilo más barato</h3>' + asado.map(function (x) { return '<div class="renglon">' + insignia(x.o.t) + '<span><b>' + h(x.corte) + '</b><br><small>' + link(x.o.u, x.o.t + ': ' + x.o.n) + '</small></span><span class="der"><b class="precio">' + pesos(x.o.k) + '</b>' + (x.o.d ? '<span class="pct mini">-' + x.o.d + ' %</span>' : '') + '</span></div>'; }).join('') + '</div>' : '') + '<button class="bt2" data-a="ver-asar">Ver todas las carnes de asar</button></div>';
  }

  var pestSem = 'semana', ORDEN = ['res', 'cerdo', 'pollo'];
  function todasLasComidas() {
    var o = S.platos.slice().sort(function (a, b) { return (b.asar === true) - (a.asar === true) || (a.asar ? ORDEN.indexOf(a.prot) - ORDEN.indexOf(b.prot) : 0) || L.MOMENTOS.indexOf(a.momento) - L.MOMENTOS.indexOf(b.momento); }), antes = '';
    return cabeza('Todas las comidas', o.length + ' recetas para los tres, con ingredientes, tienda y precio', segSem()) + '<section class="banda">' + o.map(function (p) {
      var g = p.asar ? 'Carnes de asar' : NOMBRE[p.momento], c = compra(p.ing, ''), k = { total: c.total, faltan: c.sin.length }, no = L.choques(p, S.perfil.familia)[0], t = g !== antes ? '<h2 style="margin-top:22px">' + g + '</h2>' : ''; antes = g;
      return t + '<details class="comida"><summary><b>' + h(p.nombre) + '</b><b>' + textoCosto(k, p) + '</b></summary>' + (no ? '<p class="aviso">No usar: contiene ' + h(no.halla) + ', prohibido para ' + h(no.persona) + '.</p>' : '<button class="bt" data-a="poner-hoy" data-i="' + h(p.id) + '">Poner en el menú de ' + (dia() === hoy() ? 'hoy' : larga(dia())) + '</button>') +
        '<div class="receta"><div class="pila"><h3>Ingredientes</h3>' + niveles(p.nivel) + veredicto(c) + puestos(c.filas) + despensa(p) + '</div><div class="pila"><h3>Preparación, ' + p.min + ' minutos</h3>' + (p.antes ? '<p><b>Empieza antes.</b> ' + h(p.antes) + '</p>' : '') + '<ol class="simple">' + L.listaPasos(p.pasos).map(function (x) { return '<li>' + h(x) + '</li>'; }).join('') + '</ol>' + servir(p) + '</div></div></details>';
    }).join('') + '</section>';
  }
  function segSem() { return seg('pest-sem', [['semana', 'Esta semana'], ['todas', 'Todas las comidas'], ['gasto', 'Gasto']], pestSem); }
  V.semana = function () {
    if (pestSem === 'todas') return todasLasComidas();
    if (pestSem === 'gasto') return gastoVista();
    var ini = L.lunes(dia()), m = menu(ini), costo = 0, faltan = 0, pre = S.perfil.presupuesto, lista = itemsMercado(m), c = compra(lista.map(function (x) { return [x.nombre, x.cant, x.unidad]; }), modoS);
    function enEsas(p) { return p.ing.reduce(function (a, x) { var r = L.precioIng(x, S.precios, hoy(), c.tiendas) || L.precioIng(x, S.precios, hoy()); if (r) a.total += r.valor; else a.faltan++; return a; }, { total: 0, faltan: 0 }); }
    m.dias.forEach(function (d) { L.MOMENTOS.forEach(function (k) { if (d[k]) { var y = enEsas(d[k]); costo += y.total; faltan += y.faltan; } }); });
    var fin = L.sumar(ini, 6), t = cabeza('Menú de la semana', 'Del ' + larga(ini) + ' al ' + larga(fin),
      segSem() + '<div class="fila entre"><button class="bt2" data-a="sem" data-v="-7">‹ Anterior</button><button class="bt2" data-a="sem" data-v="7">Siguiente ›</button></div><div><span class="cifra">' + pesos(costo) + '</span> <span class="sub">en ingredientes para los tres' + (pre ? ', de ' + pesos(pre) + ' de presupuesto' : '') + (faltan ? '. Hay ingredientes sin precio en línea' : '') + '</span></div>' + (pre ? barra(costo / pre) : '') + (pre && costo > pre ? '<p><b>Se pasa por ' + pesos(costo - pre) + '.</b> Cambia un plato caro: el pollo, el huevo y los granos cuestan menos.</p>' : '') +
      (muestra ? '<div class="fila"><button class="bt" data-a="armar"' + (tarea ? ' disabled' : '') + '>' + (tarea || 'Que el chef arme la semana') + '</button>' + (tarea ? '<button class="bt3" data-a="parar">Parar</button>' : '') + '</div>' : ''));
    var roj = L.contarRojas(m.dias);
    t += '<section class="banda"><p class="' + (roj > L.TOPE_ROJA ? 'aviso' : 'sub') + '">Carne roja esta semana, contando res y cerdo: ' + roj + (roj === 1 ? ' comida' : ' comidas') + '. Lo recomendado es máximo ' + L.TOPE_ROJA + '.' + (roj > L.TOPE_ROJA ? ' Cambia una por pollo, pescado o granos.' : '') + ' Toca un plato para ver su receta.</p><div class="dias-sem">' + m.dias.map(function (d) {
      return '<div class="dia' + (d.fecha === hoy() ? ' es-hoy' : '') + '"><h2>' + mayus(larga(d.fecha)) + (d.fecha === hoy() ? ', hoy' : '') + '</h2>' + L.MOMENTOS.map(function (k) { return d[k] ? '<button data-a="plato" data-m="' + k + '" data-f="' + d.fecha + '">' + svg(ICONO_M[k]) + '<span><small>' + NOMBRE[k] + '</small>' + h(d[k].nombre) + '</span><b>' + textoCosto(enEsas(d[k]), d[k]) + '</b></button>' : ''; }).join('') + '</div>';
    }).join('') + '</div></section><section class="banda pila"><h2>Lista de mercado por tienda</h2>' + (porComer(m).length < 7 ? '<p>Para las comidas de hoy al domingo.</p>' : '') + modos(lista.map(function (x) { return [x.nombre, x.cant, x.unidad]; })).replace(/data-a="modo"/g, 'data-a="modo-s"').replace(/aria-pressed="\w+"/g, '') + veredicto(c) + '<p id="falta" aria-live="polite"></p>' +
      (m.extra.length ? '<div class="caja"><b>Agregaste para ti</b>' + m.extra.map(function (x, i) { return '<div class="ing"><span>' + h(x[0]) + ', ' + h(L.cantidad({ cant: x[1], unidad: x[2] })) + '</span><button class="bt3" data-a="extra-no" data-i="' + i + '">Quitar</button></div>'; }).join('') + '</div>' : '') +
      puestos(filasMercado(m, c), function (x, i) { return { id: 'c-' + i, dato: 'data-c="' + h(x.clave) + '"', si: m.compra[x.clave] }; }) + '<button class="bt2" data-a="copiar">Copiar la lista</button></section>';
    return t;
  };
  /* En la semana que corre solo cuenta de hoy en adelante: lo de los dias pasados ya no hay que comprarlo. */
  function porComer(m) { var l = m.dias.filter(function (d) { return d.fecha >= hoy(); }); return l.length ? l : m.dias; }
  function itemsMercado(m) {
    var l = [], d = porComer(m).concat(m.extra.length ? [{ almuerzo: { ing: m.extra } }] : []);
    L.listaMercado({ dias: d }).forEach(function (s) { s.items.forEach(function (x) { l.push({ nombre: x.nombre, cant: x.cant, unidad: x.unidad, clave: x.clave, sec: s.seccion }); }); }); return l;
  }
  function filasMercado(m, c) {
    var l = itemsMercado(m); c = c || compra(l.map(function (x) { return [x.nombre, x.cant, x.unidad]; }), modoS);
    return l.map(function (x, i) { return Object.assign(x, { r: c.filas[i].r, menor: c.filas[i].menor }); });
  }
  V.ofertas = function () {
    var t = cabeza('Comprar', '', seg('pest', [['productos', 'Ofertas'], ['dias', 'Por día'], ['web', 'Buscar cerca']], pestOf));
    if (pestOf === 'productos') {
      var cats = ['Todas', 'Carnes de asar', 'Carnes y pollo', 'Pescado', 'Frutas y verduras', 'Lácteos y huevos', 'Despensa', 'Panadería', 'Congelados y listos', 'Bebidas', 'Pasabocas'];
      t += '<section class="banda pila">' + frutasHoy() + '<h2>Productos y rebajas</h2><p>Toca una tienda para ver solo lo suyo. Precios de Bogotá vistos en línea el ' + (S.precios.fecha ? larga(S.precios.fecha) : 'día de la consulta') + ': abre el enlace antes de comprar.</p><div class="tira">' + L.resumenTiendas(L.vigentes(S.precios.ofertas, hoy())).map(function (x) {
        return '<button class="puesto" data-a="tienda" data-v="' + h(x.t) + '" aria-pressed="' + (filtro.tienda === x.t) + '"' + pinta(x.t) + '><span class="toldo"></span><span class="letrero">' + insignia(x.t) + '<b>' + h(x.t) + '</b></span><span class="cuenta"><span class="cifra">' + (x.max ? 'hasta -' + x.max + ' %' : x.m ? 'Por mayor' : 'Precio fijo') + '</span><span class="sub">' + (x.n ? x.n + ' con rebaja' : x.m ? 'para comparar' : 'casi sin rebajas') + '</span></span></button>';
      }).join('') + '</div><label for="of-q">Buscar o comparar un producto<input id="of-q" type="search" value="' + h(filtro.q) + '" placeholder="churrasco, arroz, papaya"></label>' + seg('cat', cats.map(function (c) { return [c, c]; }), filtro.cat) + (filtro.cat === 'Carnes de asar' ? seg('animal', [['todas', 'Todas'], ['res', 'Res'], ['pollo', 'Pollo'], ['cerdo', 'Cerdo']], filtro.a) + cortes() : '') +
        '<label for="of-o">Ordenar<select id="of-o"><option value="pct">Mayor descuento</option><option value="kilo"' + (filtro.orden === 'kilo' ? ' selected' : '') + '>Menor precio por kilo</option><option value="precio"' + (filtro.orden === 'precio' ? ' selected' : '') + '>Menor precio</option></select></label><div id="of-l" class="pila">' + listaOfertas() + '</div>' + sinLectura() + '</section>';
    } else if (pestOf === 'dias') {
      t += '<section class="banda pila"><p>Toca un día en cada tienda para ver qué rebaja hay. «Confirmado» tiene fuente con vigencia escrita, o lo confirmaste tú. Lo demás hay que verificarlo en la tienda.</p><button class="bt2" data-a="desc-nuevo">Agregar un descuento</button><div class="puestos ancho">' + L.semanaTiendas(descuentos(), hoy()).map(function (x) {
        var k = L.norm(x.donde), i = diaT[k] != null && x.dias[diaT[k]].l.length ? diaT[k] : x.dias.findIndex(function (y) { return y.l.length; }), s = x.dias[i];
        return puesto(x.donde, { pct: s.max ? s.max + ' %' : '', cuerpo: '<div class="dias7">' + x.dias.map(function (y, n) {
          var w = L.dia(y.f); return '<button data-a="dia7" data-d="' + h(k) + '" data-v="' + n + '" aria-pressed="' + (n === i) + '"' + (y.l.length ? '' : ' disabled') + ' aria-label="' + larga(y.f) + (y.l.length ? y.max ? ', ' + y.max + ' %' : ', hay venta' : ', sin descuento conocido') + '"><small>' + (n ? mayus(DIAS[w]).slice(0, 2) : 'Hoy') + '</small><b>' + (y.l.length ? y.max ? y.max + ' %' : 'Sí' : '') + '</b></button>';
        }).join('') + '</div><p class="secc"><b>' + (i === 0 ? 'Hoy, ' : i === 1 ? 'Mañana, ' : '') + (i < 2 ? larga(s.f) : mayus(larga(s.f))) + '</b></p>' + s.l.map(function (d) { return fichaDesc(d, s.l.length > 1); }).join('') + '<p class="pie">' + link(mapa(x.donde), 'Ver la sede más cercana') + '</p>' });
      }).join('') + '</div><p class="sub">D1 no publica un día fijo de rebaja: maneja precio bajo todos los días.</p></section>';
    } else {
      var u = S.perfil.busqueda || {};
      t += '<section class="banda pila"><p>El chef busca en la web promociones vigentes en ' + h(S.perfil.zona || 'Bogotá') + '. Solo envía esa zona, nunca nombres ni datos de salud. Usa tu cupo de Claude.</p>' + (S.perfil.zona ? '' : '<button class="bt3" data-a="familia">Escribir mi barrio o localidad</button>') +
        (muestra && puedeBuscar ? '<div class="auto">' + [['carnes', 'Carnes para asar', 'Res, pollo y cerdo. ' + (S.perfil.zona ? 'A máximo ' + viaje() + ' minutos de ' + h(S.perfil.zona) + '.' : 'Escribe tu barrio para limitarla a ' + viaje() + ' minutos.')], ['super', 'Supermercados'], ['plaza', 'Plazas de mercado'], ['restaurante', 'Restaurantes'], ['domicilio', 'Domicilios']].map(function (x) {
          var d = u[x[0]] ? L.dias(u[x[0]], hoy()) : null;
          return '<div class="caja pila"><h3>' + x[1] + '</h3>' + (x[2] ? '<p>' + x[2] + '</p>' : '') + '<small>' + (d == null ? 'Sin buscar todavía' : d > 7 ? 'Última búsqueda hace ' + d + ' días. Conviene actualizar' : d ? 'Buscado hace ' + d + (d > 1 ? ' días' : ' día') : 'Buscado hoy') + '</small><button class="bt" data-a="buscar" data-v="' + x[0] + '"' + (tarea ? ' disabled' : '') + '>Buscar</button></div>';
        }).join('') + '</div>' + (tarea ? '<p role="status">' + h(tarea) + ' <button class="bt3" data-a="parar">Parar</button></p>' : '') : '<div class="caja">La búsqueda web no está disponible en esta vista.</div>');
      var w = S.descuentos.filter(function (d) { return /^w-/.test(d.id) && d.que && !d.oculto && L.estadoDescuento(d, hoy()) !== 'vencido'; });
      if (w.length) t += '<h2>Encontrado</h2><div class="puestos ancho">' + w.map(function (d) { return puesto(d.donde, { pct: d.pct ? d.pct + ' %' : '', cuerpo: fichaDesc(d) }); }).join('') + '</div>';
      t += '</section>';
    }
    return t;
  };
  function fichaDesc(d, conPct) {
    var e = L.estadoDescuento(d, hoy());
    return '<div class="item"><p>' + (conPct && d.pct ? '<span class="pct mini">' + d.pct + ' %</span> ' : '') + h(d.que) + (d.tarjeta ? '. <b>Con ' + h(d.tarjeta) + '</b>' : '') + '</p>' + (/^w-/.test(d.id) ? '<small>' + (d.dias.length ? d.dias.map(function (x) { return mayus(DIAS[x]); }).join(', ') : 'Sin día fijo') + (d.hasta ? ', hasta el ' + larga(d.hasta) : '') + (d.nota ? '. ' + h(d.nota) : '') + '</small>' + (d.domicilio ? '<small>Llevan a domicilio</small>' : '') + (d.min ? '<small>A unos ' + d.min + ' minutos en transporte público, tiempo estimado</small>' : '') : '') +
      '<span class="est ' + (e === 'confirmado' ? 'n1' : 'n2') + '">' + mayus(e) + '</span><small>' + link(d.url, d.fuente || (d.visto ? 'Fuente, vista el ' + larga(d.visto) : 'Agregado por ti')) + '</small><div class="fila">' + (e === 'confirmado' ? '' : '<button class="bt3" data-a="desc-si" data-i="' + h(d.id) + '">Sí funciona</button>') + '<button class="bt3" data-a="desc-no" data-i="' + h(d.id) + '">Quitar</button></div></div>';
  }
  function listaOfertas() {
    var q = L.norm(filtro.q), asar = filtro.cat === 'Carnes de asar', l = L.vigentes(S.precios.ofertas, hoy()).filter(function (o) { return (filtro.cat === 'Todas' || o.cat === filtro.cat) && (asar || q || o.d > 0 || o.x || filtro.tienda === o.t) && (!asar || filtro.a === 'todas' || o.a === filtro.a) && (filtro.tienda === 'Todas' || o.t === filtro.tienda) && (!q || q.split(' ').every(function (w) { return L.norm(o.n).indexOf(w) >= 0; })); });
    l.sort(function (a, b) { return filtro.orden === 'precio' ? a.p - b.p : filtro.orden === 'kilo' ? (a.k || 1e9) - (b.k || 1e9) : (filtro.cat === 'Todas' && !q ? (b.cat === 'Carnes de asar') - (a.cat === 'Carnes de asar') : 0) || (b.d || (b.x ? b.x[2] : 0)) - (a.d || (a.x ? a.x[2] : 0)); });
    var cmp = q.length > 2 ? Object.keys(S.precios.ing).filter(function (k) { return L.norm(k).indexOf(q) >= 0; }).sort(function (a, b) { return L.norm(a).indexOf(q) - L.norm(b).indexOf(q) || a.length - b.length; }).slice(0, 3).map(comparador).join('') : '';
    if (!l.length) return cmp || '<div class="caja">No hay ofertas con ese filtro' + (filtro.tienda === 'Todas' ? '' : ' en ' + h(filtro.tienda)) + '.</div>';
    return cmp + '<b>' + l.length + (l.length === 1 ? ' producto' : ' productos') + (filtro.tienda === 'Todas' ? '' : ' en ' + h(filtro.tienda)) + '</b><div class="auto">' + l.slice(0, filtro.n).map(function (o) {
      return '<a class="oferta" href="' + h(L.urlSegura(o.u)) + '" target="_blank" rel="noopener"><span class="fila entre"><span class="marca">' + insignia(o.t) + '<b>' + h(o.t) + '</b></span>' + (o.d ? '<span class="pct">-' + o.d + ' %</span>' : o.x ? '<span class="pct">-' + o.x[2] + ' %</span>' : '<small>' + (o.m ? 'Al por mayor' : 'Sin rebaja') + '</small>') + '</span><h3>' + h(o.n) + '</h3><span><span class="precio">' + pesos(o.p) + '</span>' + (o.d ? ' <s>' + pesos(o.l) + '</s>' : '') + '</span>' + (o.e ? '<small>Precio por kilo</small>' : o.k ? '<small>' + pesos(o.k) + ' por kilo</small>' : '') + (o.x ? '<small class="est n1">Llevando ' + o.x[0] + ' o más: ' + pesos(o.x[1]) + ' cada uno</small>' : '') + (o.h ? '<small class="est n2">Hasta el ' + larga(o.h) + '</small>' : '') + (o.w != null ? '<small class="est n2">Rebaja de los ' + DIAS[o.w] + '</small>' : '') + (/marinad|\bmdo\b/i.test(o.n) ? '<small class="est n2">Marinado: suele traer sal</small>' : '') + '</a>';
    }).join('') + '</div>' + (l.length > filtro.n ? '<button class="bt2" data-a="mas">Ver más</button>' : '');
  }

  V.gasto = function () { vista = 'semana'; pestSem = 'gasto'; return gastoVista(); };
  function gastoVista() {
    var g = L.resumenGasto(S.gastos, hoy(), S.perfil.presupuesto), l = L.lunes(hoy()), sem = L.semaforo(S.comidas, l, L.sumar(l, 6));
    var t = cabeza('Gasto y diario', '', segSem() + '<div class="dos"><div><span class="cifra">' + pesos(g.semana) + '</span><br><span class="sub">esta semana' + (g.presupuesto ? ', de ' + pesos(g.presupuesto) : '') + '</span></div><div><span class="cifra">' + pesos(g.mes) + '</span><br><span class="sub">este mes' + (g.presupuesto ? ', de ' + pesos(g.presupuestoMes) : '') + '</span></div></div>' + (g.presupuesto ? barra(g.parte) + '<p><b>' + (g.queda >= 0 ? 'Quedan ' + pesos(g.queda) + ' esta semana' : 'Te pasaste por ' + pesos(-g.queda)) + '</b></p>' : '') + '<div class="fila"><button class="bt" data-a="gasto">Anotar un gasto</button><button class="bt2" data-a="comida-libre">Anotar una comida</button></div>');
    var hoyM = hoy().slice(0, 8) + '01', por = {};
    S.gastos.forEach(function (x) { if (x.fecha >= hoyM && x.fecha <= hoy()) por[x.tipo] = (por[x.tipo] || 0) + x.valor; });
    var claves = Object.keys(por).sort(function (a, b) { return por[b] - por[a]; });
    t += '<section class="banda pila">' + (sem.some(Boolean) ? '<div class="caja pila"><h3>Lo comido esta semana</h3>' + niveles(sem) + '<small>Promedio estimado de lo que anotaste.</small></div>' : '') +
      (claves.length ? '<div class="caja pila"><h3>En qué se fue este mes</h3>' + claves.map(function (k) { return '<div><div class="fila entre"><span>' + h(k) + '</span><b>' + pesos(por[k]) + '</b></div>' + barra(por[k] / por[claves[0]]) + '</div>'; }).join('') + '</div>' : '');
    var fs = S.gastos.concat(S.comidas).map(function (x) { return x.fecha; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort().reverse().slice(0, 45);
    if (!fs.length) t += '<div class="caja pila"><h3>Tu diario empieza aquí</h3><p>Anota cada compra y cada comida. Con eso el chef compara contra tu presupuesto y aprende qué comen.</p></div>';
    fs.forEach(function (f) {
      t += '<div class="dia diario"><h2>' + mayus(larga(f)) + '</h2>' + S.comidas.filter(function (c) { return c.fecha === f; }).sort(function (a, b) { return L.MOMENTOS.indexOf(a.momento) - L.MOMENTOS.indexOf(b.momento); }).map(function (c) {
        return '<button data-a="ed-comida" data-i="' + h(c.id) + '"><span class="sub">' + NOMBRE[c.momento] + '</span><span>' + h(c.plato) + '<br><small>' + S.perfil.familia.map(function (p) { return c.quien && c.quien[p.id] ? h(p.nombre) + ': ' + c.quien[p.id] : ''; }).filter(Boolean).join(', ') + '</small></span></button>';
      }).join('') + S.gastos.filter(function (x) { return x.fecha === f; }).map(function (x) { return '<button data-a="ed-gasto" data-i="' + h(x.id) + '"><b>' + pesos(x.valor) + '</b><span>' + h(x.donde || x.tipo) + (x.nota ? '<br><small>' + h(x.nota) + '</small>' : '') + '</span></button>'; }).join('') + '</div>';
    });
    return t + '</section>';
  }

  /* ---------- apartado de la persona deportista ---------- */
  function yo() { return S.perfil.familia.filter(function (p) { return p.tipo === 'deportista'; })[0]; }
  function num(n) { return String(Math.round(n * 10) / 10).replace('.', ','); }
  function delDia() { return L.recomendarHoy(S.base, S.precios, hoy(), yo(), saber()); }
  function baja(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
  function cantDe(x) { return L.cantidad({ cant: x[1], unidad: x[2] }); }
  function enTienda(r) { return '<div class="renglon">' + insignia(r.tienda) + '<span><b>' + h(r.tienda) + '</b><br><small>' + link(r.u, r.n) + ', ' + pesos(r.p) + (r.e ? ' ' + r.e : '') + (r.clase.length ? '. ' + esDe(r.clase) : '') + '</small></span><span class="der"><b class="precio">' + pesos(r.valor) + '</b>' + (r.d ? '<span class="pct mini">-' + r.d + ' %</span>' : '') + '</span></div>'; }
  function boton(x, sec) { return '<button class="bt2" data-a="agregar" data-p="' + h(x[0]) + '" data-v="' + x[1] + '" data-m="' + h(x[2]) + '" data-l="' + h(sec || 'Frutas y verduras') + '">Agregar a la lista</button>'; }
  function paraTi() {
    var r = delDia(); if (!r.fruta && !r.snack) return '';
    return '<div class="caja pila"><h2>Para ti, hoy</h2>' + (r.fruta ? '<p><b>Fruta:</b> ' + h(baja(r.fruta.ing[0])) + ' en ' + h(r.fruta.r.tienda) + ', ' + pesos(r.fruta.r.valor) + ' la porción' + (r.fruta.r.d ? ', con ' + r.fruta.r.d + ' % menos' : '') + '.</p>' : '') + (r.snack ? '<p><b>Snack:</b> ' + h(baja(r.snack.nombre)) + '.</p>' : '') + (r.nuevo ? '<p><b>Para probar:</b> ' + h(baja(r.nuevo.x.n)) + ' en ' + h(r.nuevo.r.tienda) + '.</p>' : '') + '<button class="bt2" data-a="ir" data-v="yo">Ver mi plan</button></div>';
  }
  function frutasHoy() {
    var l = delDia().frutas; if (!l.length) return '';
    return '<div class="caja"><h2>La fruta más barata hoy</h2>' + l.map(function (x) { return '<div class="renglon">' + insignia(x.r.tienda) + '<span><b>' + h(x.ing[0]) + '</b>, ' + h(cantDe(x.ing)) + '<br><small>' + link(x.r.u, x.r.tienda + ': ' + x.r.n) + '</small></span><span class="der"><b class="precio">' + pesos(x.r.valor) + '</b>' + (x.r.d ? '<span class="pct mini">-' + x.r.d + ' %</span>' : '') + '</span></div>'; }).join('') + '<p class="sub">Precio de una porción.</p></div>';
  }
  /* El mismo producto en todas las tiendas, por kilo o por unidad. */
  function comparador(k) {
    var kilo = S.precios.ing[k].some(function (r) { return r.g; }), l = L.comparar([k, kilo ? 1000 : 1, kilo ? 'g' : 'und'], S.precios, hoy()); if (!l.length) return '';
    var max = l[l.length - 1].valor;
    return '<div class="caja"><h3>' + h(k) + ': precio ' + (kilo ? 'por kilo o litro' : 'por unidad') + '</h3>' + l.map(function (r) { return '<div class="renglon">' + insignia(r.tienda) + '<span><b>' + h(r.tienda) + '</b>' + (r.m ? ', al por mayor' : '') + '<br><small>' + link(r.u, r.n) + (r.clase.length ? '. ' + esDe(r.clase) : '') + '</small><span class="barra" style="display:block;height:8px;margin-top:4px"><i style="width:' + Math.round(r.valor / max * 100) + '%"></i></span></span><b class="precio">' + pesos(r.valor) + '</b></div>'; }).join('') + '<button class="bt3" data-a="anotar" data-v="' + h(k) + '">Anotar otro precio que vi</button></div>';
  }
  function sinLectura() {
    return '<div class="caja pila"><h3>Tiendas que no dejan leer sus precios</h3><p>Abre su página y, si ves un buen precio, anótalo aquí para compararlo.</p><div class="fila">' + [['Éxito', 'https://www.exito.com/'], ['Ara, folleto de la semana', 'https://aratiendas.com/folleto-app/'], ['Zapatoca', 'https://www.mercadozapatoca.com/'], ['PriceSmart', 'https://www.pricesmart.com/es-co']].map(function (x) { return link(x[1], x[0]); }).join('') + '</div><button class="bt2" data-a="anotar">Anotar un precio que vi</button></div>';
  }
  function grafica(l, meta) {
    if (l.length < 2) return '';
    var v = l.map(function (x) { return +x.kg; }).concat(meta), a = Math.min.apply(null, v) - 1, b = Math.max.apply(null, v) + 1, d0 = l[0].fecha, dt = Math.max(1, L.dias(d0, l[l.length - 1].fecha));
    function X(f) { return 34 + L.dias(d0, f) / dt * 278; } function Y(k) { return 12 + (b - k) / (b - a) * 116; }
    return '<svg class="grafica" viewBox="0 0 330 146" role="img" aria-label="Peso de ' + num(l[0].kg) + ' a ' + num(l[l.length - 1].kg) + ' kilos"><path d="M34 ' + Y(meta) + 'H322" stroke="var(--hoja)" stroke-width="2" stroke-dasharray="6 5"/><text x="4" y="' + (Y(meta) + 4) + '" font-size="12" fill="var(--hoja)">' + num(meta) + '</text><polyline points="' + l.map(function (x) { return X(x.fecha) + ',' + Y(x.kg); }).join(' ') + '" fill="none" stroke="var(--guayaba)" stroke-width="3"/>' + l.map(function (x) { return '<circle cx="' + X(x.fecha) + '" cy="' + Y(x.kg) + '" r="4" fill="var(--guayaba)"/>'; }).join('') + '<text x="4" y="' + (Y(l[0].kg) + 4) + '" font-size="12" fill="var(--ink2)">' + num(l[0].kg) + '</text></svg>';
  }
  function medidor(t, da, meta, u) { return '<div><div class="fila entre"><b>' + t + '</b><span>' + (da >= meta ? da + ' ' + u + ', te bastan ' + meta : da + ' de ' + meta + ' ' + u) + '</span></div>' + barra(da / meta) + '</div>'; }
  var CONSEJO = {
    descanso: 'Hoy descansas: plato normal, con proteína en las cuatro comidas.',
    entreno: 'Hoy entrenas: arroz, papa o pan en dos comidas, banano una hora antes y proteína después.',
    partido: 'Hoy juegas: come completo tres horas antes, con poca grasa, y deja el asado para después.'
  };
  V.yo = function () {
    var y = yo(), d = menuDia(hoy()), m = L.metaDia(y, hoy(), L.MOMENTOS.map(function (k) { return d[k]; }), S.base.nutricion), u = L.ultimoPeso(y), r = delDia(), l = (y.pesos || []).slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    var meta = y.meta || 0, ini = l.length ? +l[0].kg : m ? m.kg : 0, van = meta && m ? Math.max(0, Math.min(1, (m.kg - ini) / Math.max(.1, meta - ini))) : 0;
    var t = cabeza(meta ? (m && m.kg >= meta ? 'Llegaste a ' + num(meta) + ' kg' : 'Camino a ' + num(meta) + ' kg') : 'Mi plan', '', (m ? '<div class="kilos"><span class="cifra">' + (u ? num(m.kg) : y.rangoPeso ? y.rangoPeso[0] + ' a ' + y.rangoPeso[1] : num(m.kg)) + ' kg</span><span>' + (u ? mayus('el ') + larga(u.fecha) : 'Aproximado') + (meta > m.kg ? '. Faltan cerca de ' + num(meta - m.kg) : '') + '</span></div>' + (l.length > 1 && meta > ini ? barra(van) : '') : '<p>Escribe tu peso y estatura para calcular tu plan.</p>') +
      '<form data-f="peso" class="pesar"><label for="yo-k">Peso hoy, kg<input id="yo-k" inputmode="decimal" placeholder="' + (m ? num(m.kg) : '') + '"></label><label for="yo-e">Estatura, cm<input id="yo-e" inputmode="decimal" value="' + (y.talla || '') + '" placeholder="' + (m && m.cm ? num(m.cm) : '') + '"></label><button class="bt">Guardar</button></form>' +
      (m && m.meses ? '<p>A un ritmo sano, de ' + Math.round(m.semana[0] * 1000 / 10) * 10 + ' a ' + Math.round(m.semana[1] * 1000 / 10) * 10 + ' g por semana, son unos <b>' + (m.meses[0] === m.meses[1] ? m.meses[0] : m.meses[0] + ' a ' + m.meses[1]) + ' meses</b>. Más rápido suele ser grasa.</p>' : ''));
    t += avisoNube() + '<section class="banda pila">' + (m && m.aprox ? '<p class="sub">Estas cuentas usan un peso o estatura aproximados. Mejoran cuando escribas los exactos.</p>' : '') + (l.length > 1 ? '<div class="caja"><h3>Tu peso</h3>' + grafica(l, meta || +l[l.length - 1].kg) + '<p class="sub">Pésate una vez por semana, en ayunas.</p></div>' : '');
    if (m) {
      var op = S.base.loncheras.filter(function (x) { return !L.choques({ nombre: x.nombre, ing: x.ing }, [y]).length; }).map(function (x) { var n = L.nutrientes(x.ing, S.base.nutricion); return { x: x, prot: n.prot, kcal: n.kcal, costo: compra(x.ing, '').total }; }), suma = L.completar(m.falta, op);
      t += '<h2>Tu día</h2><p>' + CONSEJO[m.tipo] + '</p><div><b>Qué días entrenas</b><div class="semd" role="group" aria-label="Días de entrenamiento">' + [1, 2, 3, 4, 5, 6, 0].map(function (n) { return '<button data-a="entrena" data-v="' + n + '" aria-label="' + mayus(DIAS[n]) + (n ? '' : ', vóley') + '" aria-pressed="' + (!n || (y.entrena || []).indexOf(n) >= 0) + '"' + (n ? '' : ' disabled') + '>' + mayus(DIAS[n]).slice(0, 2) + '</button>'; }).join('') + '</div></div>' +
        '<div class="caja pila"><h3>Lo que te da el menú de hoy</h3>' + medidor('Proteína', m.da.prot, m.prot, 'g') + medidor('Energía', m.da.kcal, m.kcal, 'kcal') + '<small>Estimado con tu parte de cada receta, sin contar aceite ni lo que agregues.</small>' + (suma.length ? '<h3>Para completar, agrega</h3>' + suma.map(function (o) { return '<div class="ing"><span><b>' + h(o.x.nombre) + '</b><br><small>' + Math.round(o.prot) + ' g de proteína, ' + Math.round(o.kcal / 10) * 10 + ' kcal</small></span><b>' + pesos(o.costo) + '</b></div>'; }).join('') : '<p><b>Con el menú de hoy alcanzas.</b></p>') + '</div>';
    }
    t += '<h2>Para comprar hoy</h2><div class="tresc">' +
      (r.fruta ? '<div class="caja pila"><span class="momento">Fruta de hoy</span><h3>' + h(r.fruta.ing[0]) + ', ' + h(cantDe(r.fruta.ing)) + '</h3>' + enTienda(r.fruta.r) + boton(r.fruta.ing) + '</div>' : '') +
      (r.snack ? '<div class="caja pila"><span class="momento">Snack de hoy</span><h3>' + h(r.snack.nombre) + '</h3><p>' + h(r.snack.cuando) + '.</p><button class="bt2" data-a="agregar" data-i="' + h(r.snack.id) + '">Agregar a la lista</button></div>' : '') +
      (r.nuevo ? '<div class="caja pila"><span class="momento">Alimento nuevo</span><h3>' + h(r.nuevo.x.n) + '</h3><p>' + h(r.nuevo.x.porque) + ' ' + h(r.nuevo.x.como) + '</p>' + enTienda(r.nuevo.r) + boton([r.nuevo.x.n, r.nuevo.x.cant, r.nuevo.x.unidad], r.nuevo.x.sec) + '<div class="fila"><button class="ch" data-a="gusto-n" data-p="' + h(r.nuevo.x.n) + '" data-v="1">Me gustó</button><button class="ch" data-a="gusto-n" data-p="' + h(r.nuevo.x.n) + '" data-v="-1">No me gusta</button></div></div>' : '') + '</div>';
    t += '<div><h2>Loncheras para llevar</h2><p>Todas son para una persona. Con pollo, huevo, atún, leche o yogur lleva una pila de gel frío: sin frío aguantan unas 2 horas.</p>' + S.base.loncheras.map(function (x) {
      var n = L.nutrientes(x.ing, S.base.nutricion), c = compra(x.ing, ''), no = L.choques({ nombre: x.nombre, ing: x.ing }, [y])[0]; if (no) return '';
      return '<details class="comida"><summary><b>' + h(x.nombre) + '</b><b>' + pesos(c.total) + '</b></summary><div class="pila"><p>' + h(x.cuando) + '. Cerca de ' + Math.round(n.prot) + ' g de proteína y ' + Math.round(n.kcal / 10) * 10 + ' kcal.' + (x.frio ? '' : ' No necesita nevera.') + '</p><ol class="simple">' + x.pasos.map(function (p) { return '<li>' + h(p) + '</li>'; }).join('') + '</ol>' + veredicto(c) + puestos(c.filas) + '<button class="bt2" data-a="agregar" data-i="' + h(x.id) + '">Agregar a la lista</button></div></details>';
    }).join('') + '</div>';
    var bo = S.precios.loncheras || []; if (bo.length) t += '<h2>Loncheras con rebaja, para cargar la comida</h2><div class="auto">' + bo.slice(0, 6).map(function (o) { return '<a class="oferta" href="' + h(L.urlSegura(o.u)) + '" target="_blank" rel="noopener"><span class="fila entre"><span class="marca">' + insignia(o.t) + '<b>' + h(o.t) + '</b></span>' + (o.d ? '<span class="pct">-' + o.d + ' %</span>' : '') + '</span><h3>' + h(o.n) + '</h3><span><span class="precio">' + pesos(o.p) + '</span>' + (o.d ? ' <s>' + pesos(o.l) + '</s>' : '') + '</span></a>'; }).join('') + '</div>';
    if (y.metaTalla) t += '<div class="caja pila"><h2>Sobre medir ' + num(y.metaTalla / 100) + ' m</h2><p>La comida no puede prometerte eso. A los 20 años los huesos casi siempre ya terminaron de crecer; en pocos casos queda algún centímetro. Un médico lo confirma con una radiografía.</p><p>Lo que sí está en tus manos para el vóley: espalda y piernas fuertes, buena postura, dormir de 8 a 10 horas y comer suficiente. Con eso ganas salto, que en la red vale como estatura.</p></div>';
    return t + partido(L.sumar(hoy(), (7 - L.dia(hoy())) % 7)) + '<p class="sub">Son cálculos generales. No reemplazan al médico ni al nutricionista. Consulta antes si tienes alguna condición de salud.</p>' + guias() + '</section>';
  };
  V.chef = function () {
    var t = cabeza('Tu chef', chat.turnos.length ? '' : 'Dime qué tienes en la nevera, cuánto quieres gastar o qué se te antoja.');
    t += '<section class="banda pila">';
    if (!muestra) t += '<div class="caja">El chef que conversa necesita Claude y no está disponible en esta vista. El menú, los precios y el diario funcionan igual.</div>';
    else {
      if (!chat.turnos.length) t += '<div class="fila">' + ['Un asado para subir masa sin pasarnos de grasa', 'Tengo pollo y ahuyama, ¿qué hago?', 'Almuerzo para los tres por menos de $20.000', 'Mi persona mayor está comiendo poco'].map(function (x) { return '<button class="bt2" data-a="sugerida" data-v="' + h(x) + '">' + h(x) + '</button>'; }).join('') + '</div>';
      t += '<div class="pila" id="chat-l">' + chat.turnos.map(turno).join('') + (chat.ocupado ? '<div class="msj el" id="chat-p">' + h(chat.parcial || 'Pensando…') + '</div>' : '') + '</div>' +
        '<form class="escribe" id="chat-f"><label for="chat-t">Mensaje<textarea id="chat-t" rows="1">' + h(chat.borrador) + '</textarea></label>' + (dictado ? '<button type="button" class="bt2" data-a="mic">' + (chat.oyendo ? 'Listo' : 'Hablar') + '</button>' : '<span></span>') + (chat.ocupado ? '<button type="button" class="bt" data-a="parar-chat">Parar</button>' : '<button class="bt">Enviar</button>') + '</form>' +
        (chat.turnos.length ? '<button class="bt3" data-a="limpiar-chat">Empezar otra conversación</button>' : '');
    }
    var s = saber();
    t += '<h2>Lo que he aprendido</h2>';
    if (!S.gustos.length) t += '<p class="sub">Todavía nada. Marca «me gustó» o «no me gustó» en los platos y el menú cambia con eso.</p>';
    else t += '<div class="caja">' + S.gustos.map(function (g) { return '<div class="ing"><span>' + h(g.plato) + '<br><small>' + h(g.persona === 'todos' ? 'Todos' : (pers(g.persona) || {}).nombre || '') + (g.voto > 0 ? ': le gusta' : ': no le gusta') + '</small></span><button class="bt3" data-a="olvidar" data-i="' + h(g.id) + '">Olvidar</button></div>'; }).join('') + '</div>';
    return t + '</section>';
  };
  function turno(x, i) {
    if (x.rol === 'user') return '<div class="msj yo">' + h(x.texto) + '</div>';
    return '<div class="msj el">' + h(x.texto) + '</div>' + (x.alerta ? '<div class="aviso">' + h(x.alerta) + '</div>' : '') + (x.fichas || []).map(function (f, j) {
      var b = f.hecho ? '<span class="est n1">Guardado</span>' : '<button class="bt" data-a="ficha" data-i="' + i + '" data-j="' + j + '">';
      if (f.clase === 'plato') return '<div class="caja pila"><span class="momento">' + NOMBRE[f.momento] + ', ' + larga(f.fecha) + '</span><h3>' + h(f.plato.nombre) + '</h3>' + niveles(f.plato.nivel) + (function (c) { return veredicto(c) + puestos(c.filas); })(compra(f.plato.ing, '')) + '<div class="fila">' + b + (f.hecho ? '<button class="bt3" data-a="plato" data-m="' + f.momento + '" data-f="' + f.fecha + '">Ver la receta</button>' : 'Poner en el menú</button>') + '</div></div>';
      if (f.clase === 'gasto') return '<div class="caja pila"><h3>' + pesos(f.valor) + ' en ' + h(f.donde) + '</h3><div>' + b + (f.hecho ? '' : 'Anotar gasto</button>') + '</div></div>';
      return '<div class="caja pila"><h3>' + h((pers(f.persona) || {}).nombre) + (f.voto > 0 ? ': le gusta ' : ': no le gusta ') + h(f.plato) + '</h3><div>' + b + (f.hecho ? '' : 'Recordarlo</button>') + '</div></div>';
    }).join('') + (voz ? '<button class="bt3" data-a="leer" data-i="' + i + '">Escuchar</button>' : '');
  }

  /* Vuelve a dibujar la vista y devuelve el foco al mismo control. */
  function mismo(e) {
    if (!e || !$('app').contains(e)) return '';
    if (e.id) return '#' + CSS.escape(e.id);
    return e.dataset.a ? '[data-a="' + e.dataset.a + '"]' + ['v', 'm', 'p', 'i', 'd', 'j'].map(function (k) { return e.dataset[k] == null ? '' : '[data-' + k + '="' + CSS.escape(e.dataset[k]) + '"]'; }).join('') : '';
  }
  function pintar() {
    if (!S.platos.length) return;
    var act = document.activeElement, foco = mismo(act), pos = foco && act.selectionStart, e;
    if ($('chat-t')) chat.borrador = $('chat-t').value;
    $('app').innerHTML = V[vista]();
    document.querySelectorAll('.seg').forEach(function (s) { var b = s.querySelector('[aria-pressed="true"]'); if (b && b.offsetLeft + b.offsetWidth > s.offsetLeft + s.clientWidth) s.scrollLeft = b.offsetLeft - s.offsetLeft - 16; });
    document.querySelectorAll('nav button').forEach(function (b) { if (b.dataset.v === vista) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    cuentas(); pasosAl(); tictac();
    if (foco && (e = $('app').querySelector(foco))) { e.focus({ preventScroll: true }); try { if (pos != null) e.setSelectionRange(pos, pos); } catch (x) { /* no aplica */ } }
  }
  function ir(v) { if (!V[v]) v = 'hoy'; vista = v; if (location.hash !== '#' + v) try { history.replaceState(null, '', '#' + v); } catch (e) { /* sin historial */ } pintar(); scrollTo(0, 0); }

  /* ---------- ventanas ---------- */
  function abrir(tipo, arg, valores) {
    abierto = { tipo: tipo, arg: arg }; $('dlg').innerHTML = D[tipo](arg);
    if (valores) Object.keys(valores).forEach(function (k) { var e = $(k); if (e) { if (e.type === 'checkbox') e.checked = valores[k]; else e.value = valores[k]; } });
    if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0;
  }
  function cerrar() { abierto = null; if ($('dlg').open) $('dlg').close(); }
  function campo(i, t, v, extra) { return '<label for="' + i + '">' + t + '<input id="' + i + '" value="' + h(v) + '" ' + (extra || '') + '></label>'; }
  function opcion(i, t, v, l) { return '<label for="' + i + '">' + t + '<select id="' + i + '">' + l.map(function (x) { return '<option value="' + h(x[0]) + '"' + (String(x[0]) === String(v) ? ' selected' : '') + '>' + h(x[1]) + '</option>'; }).join('') + '</select></label>'; }
  function titulo(t) { return '<div class="tit"><h2 id="dlg-t">' + h(t) + '</h2><button type="button" class="bt3" data-a="cerrar">Cerrar</button></div>'; }
  var NOTA = { 'Yogur natural sin azúcar': 'Confirma en la etiqueta que no tenga azúcar añadida.', 'Carne molida magra': 'Escoge la que diga menos grasa en la etiqueta.', 'Pechuga de pollo': 'Que no sea marinada: suele traer sal.', 'Contramuslo de pollo sin piel': 'Que no sea marinado: suele traer sal.' };
  var D = {
    comida: function (a) {
      var c = a.i ? S.comidas.filter(function (x) { return x.id === a.i; })[0] || {} : a.c, op = [['todo', 'Comió todo'], ['poco', 'Comió poco'], ['nada', 'No quiso'], ['', 'No estaba']];
      return '<form data-f="comida">' + titulo(a.i ? 'Editar comida' : 'Anotar comida') + campo('co-p', 'Qué comieron', c.plato || '', 'required maxlength="90"') + '<div class="dos">' + opcion('co-m', 'Momento', c.momento, L.MOMENTOS.map(function (m) { return [m, NOMBRE[m]]; })) + campo('co-f', 'Fecha', c.fecha || hoy(), 'type="date" required max="' + hoy() + '"') + '</div>' +
        S.perfil.familia.map(function (p) { return opcion('co-q-' + p.id, h(p.nombre), c.quien ? c.quien[p.id] || '' : 'todo', op); }).join('') +
        '<div class="dos">' + NUTRI.map(function (t, i) { return opcion('co-n' + i, t, (c.nivel || [0, 0, 0])[i], [[0, 'No sé'], [1, 'Bajo'], [2, 'Medio'], [3, 'Alto']]); }).join('') + '</div>' +
        (a.i ? '' : '<label for="co-v">Si comieron afuera o pidieron, cuánto costó<input id="co-v" inputmode="decimal" placeholder="Vacío si fue en casa"></label>') + '<div class="fila"><button class="bt">Guardar</button>' + (a.i ? '<button type="button" class="bt2" data-a="borrar" data-l="comidas" data-i="' + h(a.i) + '">Borrar</button>' : '') + '</div></form>';
    },
    gasto: function (a) {
      var g = a.i ? S.gastos.filter(function (x) { return x.id === a.i; })[0] || {} : { fecha: hoy(), tipo: 'Supermercado' };
      return '<form data-f="gasto">' + titulo(a.i ? 'Editar gasto' : 'Anotar un gasto') + campo('ga-v', 'Valor', g.valor ? pesos(g.valor) : '', 'required inputmode="decimal" placeholder="25.000"') + '<div class="dos">' + opcion('ga-t', 'Tipo', g.tipo, ['Supermercado', 'Plaza', 'Carnicería', 'Restaurante', 'Domicilio', 'Otro'].map(function (x) { return [x, x]; })) + campo('ga-f', 'Fecha', g.fecha, 'type="date" required max="' + hoy() + '"') + '</div>' + campo('ga-d', 'Dónde', g.donde || '', 'maxlength="60"') + campo('ga-n', 'Nota', g.nota || '', 'maxlength="120"') + '<div class="fila"><button class="bt">Guardar</button>' + (a.i ? '<button type="button" class="bt2" data-a="borrar" data-l="gastos" data-i="' + h(a.i) + '">Borrar</button>' : '') + '</div></form>';
    },
    descuento: function () {
      return '<form data-f="descuento">' + titulo('Agregar un descuento') + campo('de-d', 'Almacén o restaurante', '', 'required maxlength="60"') + campo('de-q', 'Qué está en descuento', '', 'required maxlength="160"') + '<div class="dos">' + opcion('de-w', 'Día', L.dia(hoy()), DIAS.map(function (d, i) { return [i, mayus(d)]; })) + campo('de-p', 'Porcentaje', '', 'type="number" min="1" max="100"') + '</div>' + opcion('de-s', 'Sección', '', [['', 'Otra']].concat(L.SECCIONES.map(function (s) { return [s, s]; }))) + campo('de-t', 'Tarjeta necesaria, si la pide', '', 'maxlength="60"') + '<button class="bt">Guardar</button></form>';
    },
    anotar: function (a) {
      var l = Object.keys(S.precios.ing).sort(function (x, y) { return x.localeCompare(y, 'es'); });
      return '<form data-f="anotar">' + titulo('Anotar un precio que vi') + '<p class="sub">Sirve para Éxito, tu carnicería o cualquier tienda. Entra en la comparación por 21 días.</p>' + opcion('an-i', 'Producto', a.v || '', l.map(function (x) { return [x, x]; })) + campo('an-t', 'Tienda', '', 'required maxlength="30" list="an-l" placeholder="Éxito"') + '<datalist id="an-l">' + ['Éxito', 'Carnicería del barrio', 'Zapatoca', 'PriceSmart', 'Oxxo'].concat(tiendas()).map(function (x) { return '<option value="' + h(x) + '">'; }).join('') + '</datalist>' + campo('an-p', 'Precio', '', 'required inputmode="decimal" placeholder="12.900"') + '<div class="dos">' + campo('an-c', 'Cuánto trae', '1', 'required inputmode="decimal"') + opcion('an-u', 'Medida', 'kilo', [['kilo', 'Kilos'], ['libra', 'Libras de 500 g'], ['g', 'Gramos o ml'], ['und', 'Unidades']]) + '</div><button class="bt">Guardar</button></form>';
    },
    familia: function () {
      var P = S.perfil;
      return '<form data-f="familia">' + titulo('Familia y cocina') + '<p class="sub">Queda en tu espacio privado. Lo que escribas en alergias no vuelve a aparecer en el menú.</p>' + campo('fa-z', 'Barrio o localidad (sin dirección)', P.zona, 'maxlength="60"') + campo('fa-v', 'Viaje máximo para comprar carne, en minutos', viaje(), 'type="number" min="10" max="180"') + campo('fa-b', 'Presupuesto semanal de comida', P.presupuesto ? pesos(P.presupuesto) : '', 'inputmode="decimal" placeholder="400.000"') + campo('fa-t', 'Tarjetas que tienen para descuentos', P.tarjetas, 'placeholder="Banco Popular, Olímpica" maxlength="160"') + campo('fa-h', 'Hora del partido del domingo', P.partidoHora, 'type="time"') + campo('fa-m', 'Cuánto debe ahorrar ir a otra tienda para que valga la pena', pesos(P.viajeMin), 'inputmode="decimal"') + '<fieldset class="caja" style="border:0;margin:0"><legend class="momento">Tiendas donde puedes comprar</legend>' + tiendas().map(function (t, i) { return '<label class="tic si" for="fa-s-' + i + '"><input type="checkbox" id="fa-s-' + i + '"' + ((P.sinTiendas || []).indexOf(t) < 0 ? ' checked' : '') + '><span>' + h(t) + '</span></label>'; }).join('') + '</fieldset>' +
        P.familia.map(function (p) {
          var k = 'fa-' + p.id + '-', w = (p.pesos || []).slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })[0];
          return '<fieldset class="caja pila" style="border:0;margin:0"><legend class="momento">' + h(p.nombre) + '</legend><div class="dos">' + campo(k + 'n', 'Nombre', p.nombre, 'required maxlength="30"') + campo(k + 'k', 'Peso en kg' + (w ? ' (último: ' + String(w.kg).replace('.', ',') + ')' : ''), '', 'type="number" step="0.1" min="25" max="250"') + '</div>' + (p.tipo === 'deportista' ? '<div class="dos">' + campo(k + 'e', 'Estatura en cm', p.talla || '', 'type="number" min="120" max="220"') + campo(k + 'q', 'Peso meta en kg', p.meta || '', 'type="number" min="40" max="150"') + '</div>' : '') + campo(k + 'a', 'Alergias o prohibidos', p.alergias, 'placeholder="maní, mariscos" maxlength="300"') + campo(k + 'g', 'Le gusta', p.gusta, 'maxlength="300"') + campo(k + 'x', 'No le gusta', p.noGusta, 'maxlength="300"') + campo(k + 'c', 'Condiciones de salud', p.condiciones, 'maxlength="300"') + campo(k + 'm', 'Medicinas', p.medicinas, 'maxlength="300"') + (p.tipo === 'mayor' ? '<label class="tic" for="' + k + 't"><input type="checkbox" id="' + k + 't"' + (p.tragar ? ' checked' : '') + '><span>Se atora o le cuesta tragar</span></label>' : '') + '</fieldset>';
        }).join('') + '<button class="bt">Guardar</button></form>';
    }
  };
  function val(i) { return $(i) ? $(i).value.trim() : ''; }
  var F = {
    comida: function (a) {
      var v = a.i ? S.comidas.filter(function (x) { return x.id === a.i; })[0] : {}, q = {}, f = val('co-f');
      if (!L.esFecha(f)) return toast('Revisa la fecha.');
      S.perfil.familia.forEach(function (p) { if (val('co-q-' + p.id)) q[p.id] = val('co-q-' + p.id); });
      var c = Object.assign({}, v, { id: a.i || (a.c && a.c.id) || id(), plato: val('co-p'), momento: val('co-m'), fecha: f, quien: q, nivel: [0, 1, 2].map(function (i) { return +val('co-n' + i); }) });
      var costo = val('co-v'), n = L.leerPesos(costo);
      if (costo && !n) return toast('No entendí el valor. Escribe por ejemplo 25.000.');
      poner('comidas', c); if (n) poner('gastos', { id: id(), valor: n, fecha: f, tipo: 'Restaurante', donde: c.plato, nota: '' });
      cerrar(); pintar(); toast('Comida anotada.');
    },
    gasto: function (a) {
      var n = L.leerPesos(val('ga-v')); if (!n) return toast('No entendí el valor. Escribe por ejemplo 25.000.');
      if (!L.esFecha(val('ga-f'))) return toast('Revisa la fecha.');
      poner('gastos', { id: a.i || id(), valor: n, tipo: val('ga-t'), fecha: val('ga-f'), donde: val('ga-d'), nota: val('ga-n') }); cerrar(); pintar(); toast('Gasto anotado.');
    },
    descuento: function () {
      poner('descuentos', { id: 'm-' + id(), tipo: 'super', donde: val('de-d'), que: val('de-q'), dias: [+val('de-w')], pct: Math.min(100, +val('de-p') || 0), tarjeta: val('de-t'), secciones: val('de-s') ? [val('de-s')] : [], confirmado: hoy(), fuente: 'Agregado por ti' });
      cerrar(); pintar(); toast('Descuento guardado.');
    },
    anotar: function () {
      var n = L.leerPesos(val('an-p')), c = Number(val('an-c').replace(',', '.')), u = val('an-u'), t = val('an-t').slice(0, 30); if (!n) return toast('No entendí el precio. Escribe por ejemplo 12.900.');
      if (!(c > 0)) return toast('Escribe cuánto trae, por ejemplo 1.');
      var i = val('an-i'); poner('vistos', { id: L.norm(i + ' ' + t).replace(/ /g, '-').slice(0, 90), ing: i, tienda: t, precio: n, cant: u === 'kilo' ? c * 1000 : u === 'libra' ? c * 500 : c, unidad: u === 'und' ? 'und' : 'g', fecha: hoy() });
      mezclar(); cerrar(); pintar(); toast('Precio anotado. Ya entra en la comparación.');
    },
    peso: function () {
      var y = yo(), kg = Number(val('yo-k').replace(',', '.')), cm = Number(val('yo-e').replace(',', '.')); if (cm > 0 && cm < 3) cm *= 100;
      if (val('yo-k') && !(kg >= 35 && kg <= 200)) return toast('Revisa el peso, en kilos.'); if (val('yo-e') && !(cm >= 120 && cm <= 220)) return toast('Revisa la estatura, en centímetros.');
      if (kg) y.pesos = (y.pesos || []).filter(function (x) { return x.fecha !== hoy(); }).concat({ fecha: hoy(), kg: kg }).slice(-60); if (cm) y.talla = Math.round(cm);
      guardarPerfil(); pintar(); toast('Guardado.');
    },
    familia: function () {
      var P = S.perfil, b = val('fa-b'), n = L.leerPesos(b); if (b && !n) return toast('No entendí el presupuesto. Escribe por ejemplo 400.000.');
      P.zona = val('fa-z'); P.viaje = Math.min(180, Math.max(10, Math.round(+val('fa-v')) || 60)); P.presupuesto = n; P.tarjetas = val('fa-t'); P.partidoHora = val('fa-h'); P.viajeMin = L.leerPesos(val('fa-m')); P.sinTiendas = tiendas().filter(function (t, i) { return !$('fa-s-' + i).checked; });
      P.familia.forEach(function (p) {
        var k = 'fa-' + p.id + '-', kg = +val(k + 'k');
        p.nombre = val(k + 'n') || p.nombre; p.alergias = val(k + 'a'); p.gusta = val(k + 'g'); p.noGusta = val(k + 'x'); p.condiciones = val(k + 'c'); p.medicinas = val(k + 'm');
        if (p.tipo === 'deportista') { var cm = +val(k + 'e'), mt = +val(k + 'q'); if (cm >= 120 && cm <= 220) p.talla = Math.round(cm); if (mt >= 40 && mt <= 150) p.meta = mt; }
        if ($(k + 't')) p.tragar = $(k + 't').checked;
        if (kg >= 25 && kg <= 250) p.pesos = (p.pesos || []).filter(function (x) { return x.fecha !== hoy(); }).concat({ fecha: hoy(), kg: kg }).slice(-60);
      });
      guardarPerfil(); cerrar(); pintar(); toast(nube.estado === 'listo' ? 'Guardado.' : 'Listo, pero esta vista no guarda.');
    }
  };

  /* ---------- Claude ---------- */
  function reglas() {
    var s = saber(), P = S.perfil, r = L.resumenGasto(S.gastos, hoy(), P.presupuesto);
    return 'Eres el chef de una familia en Bogotá. Escribe en español de Colombia, claro, corto y sin emojis.\nPERSONAS:\n' + P.familia.map(function (p) {
      var w = (p.pesos || []).slice(-1)[0], base = { mayor: 'más de 90 años: proteína en cada comida, textura blanda, porciones pequeñas y seguidas, líquidos; NO restringir tanto que baje de peso; nada con riesgo de atorarse', deportista: '20 años, quiere subir masa muscular y rendir en vóley los domingos; le encanta la carne de asar en cortes sin grasa visible: churrasco, punta de anca, baby beef, y también pollo y cerdo asados; suficiente energía, cerca de 1,6 g de proteína por kg al día y carbohidrato alrededor del entrenamiento; no recortarle energía', adulto: '60 años: poca sal, poca grasa saturada, mucha verdura y fibra, porción moderada' }[p.tipo];
      return '- ' + p.tipo + ' (' + p.nombre + '), ' + base + '.' + (w ? ' Pesa ' + w.kg + ' kg.' : '') + (p.alergias ? ' ALERGIAS O PROHIBIDO, JAMÁS USAR: ' + p.alergias + '.' : '') + (p.condiciones ? ' Condiciones: ' + p.condiciones + '.' : '') + (p.medicinas ? ' Medicinas: ' + p.medicinas + '.' : '') + (p.tragar ? ' Le cuesta tragar.' : '') + (p.gusta ? ' Le gusta: ' + p.gusta + '.' : '') + (p.noGusta ? ' NO LE GUSTA, no lo uses: ' + p.noGusta + (L.esSopa({ nombre: L.partes(p.noGusta).filter(function (x) { return L.esSopa({ nombre: x }); })[0] }) ? ' (sopas: máximo una por semana)' : '') + '.' : '') + (p.meta ? ' Meta: ' + p.meta + ' kg, subiendo despacio.' : '');
    }).join('\n') + '\nREGLAS: un mismo plato base para los tres con ajuste para cada uno. Bajo en grasa, sal y azúcar añadida: sin fritos, cubos de caldo, embutidos ni gaseosa. Carne roja (res y cerdo sumados) máximo 3 porciones por semana; si quieren más asado, que sea de pollo sin piel. Los demás días pescado, huevo y granos. Platos con carne: máximo una hora de preparación. Pasos de 3 a 6, cortos, con cantidades y minutos; carne, pollo, cerdo, pescado y huevo bien cocidos para la persona mayor. En casa van los básicos que se usan, como ajo o comino. Económico. Nunca des dosis ni cambies medicinas; con diabetes, riñón, anticoagulante o dificultad para tragar, remite al médico. Nunca inventes precios, descuentos ni cifras nutricionales exactas.' +
      '\nLE GUSTÓ: ' + (s.si.map(function (x) { return x.plato; }).slice(-15).join('; ') || 'sin datos') + '\nRECHAZADO: ' + (s.no.map(function (x) { return x.plato; }).slice(-15).join('; ') || 'sin datos') +
      '\nCOMIDO HACE POCO: ' + (Object.keys(s.recientes).filter(function (k) { return s.recientes[k] < 7; }).slice(0, 20).join('; ') || 'sin datos') +
      (P.presupuesto ? '\nPRESUPUESTO SEMANAL: ' + pesos(P.presupuesto) + ', gastado ' + pesos(r.semana) : '');
  }
  var FORMA = '{"nombre":"","ing":[["Ingrediente",cantidad_numero,"g|ml|und","' + L.SECCIONES.join('|') + '"]],"nivel":[grasa,sal,azucar],"prot":"res|pollo|pescado|cerdo|huevo|grano|lacteo","min":30,"aj":{"mayor":"","deportista":"","adulto":""},"pasos":["paso con cantidades y minutos"],"casa":["ajo"]}';
  function preciosTexto() {
    return Object.keys(S.precios.ing).map(function (k) { var x = (S.precios.ing[k] || []).filter(function (r) { return !r.m; })[0]; return x ? k + ': ' + x.n + ' ' + pesos(x.p) + (x.e ? ' ' + x.e : '') + ' en ' + x.t + (x.d ? ' (-' + x.d + '%)' : '') : ''; }).filter(Boolean).join('; ');
  }
  function errorIA(e) {
    var c = e && e.code; if (c === 'cancelled' || c === 'aborted' || (e && e.name === 'AbortError')) return 'Detenido.';
    return c === 'rate_limited' ? 'Llegaste al límite de Claude por ahora. Prueba más tarde.' : c === 'not_granted' ? 'Falta tu permiso para usar Claude en esta página.' : 'Claude no respondió bien. Prueba de nuevo.';
  }
  function armarSemana() {
    if (tarea) return;
    var ini = L.lunes(dia()), catalogo = S.platos.filter(function (p) { return !L.choques(p, S.perfil.familia).length; }).map(function (p) { return p.id + ' ' + p.nombre; }).join('\n');
    var dias = [], ctl = tareaCtl = new AbortController(), rech = 0, utiles = 0;
    function parte(desde, n, texto) {
      tarea = texto; pintar();
      return muestra(reglas() + '\n\nPLATOS CONOCIDOS (id y nombre):\n' + catalogo + '\n\nPRECIOS EN LÍNEA:\n' + preciosTexto() + (dias.length ? '\n\nYA ELEGIDO, no repetir: ' + JSON.stringify(dias) : '') +
        '\n\nArma ' + n + ' días desde ' + larga(L.sumar(ini, desde)) + '. Cada día lleva desayuno, almuerzo, onces y comida. Usa ids conocidos en la mayoría y crea máximo 3 platos nuevos con ingredientes para tres personas. Reparte los asados entre res, pollo y cerdo. El sábado en la noche carga carbohidrato para el vóley; el domingo deja la carne de asar para después del partido. nivel va de 1 bajo a 3 alto. Responde SOLO JSON: {"dias":[{"desayuno":"id" o plato,"almuerzo":...,"onces":...,"comida":...}]}. Plato nuevo: ' + FORMA, { signal: ctl.signal, cache: false }).then(function (r) {
        var x = L.revisarPropuesta(L.sacarJson(r.text), S.platos, S.perfil.familia); rech += x.rechazos.length; utiles += x.utiles;
        for (var i = 0; i < n; i++) dias.push(x.dias[i] || {});
      });
    }
    parte(0, 4, 'Armando lunes a jueves…').then(function () { return parte(4, 3, 'Armando viernes a domingo…'); }).then(function () {
      if (!utiles) { toast('La respuesta llegó incompleta. Tu menú sigue igual.'); return; }
      var antes = S.menus.filter(function (x) { return x.inicio === ini; })[0], m = L.menuBase(S.platos, ini, S.perfil.familia, saber(), dias); m.origen = 'chef'; m.compra = {}; m.extra = antes && antes.extra || [];
      poner('menus', m); toast('Semana lista.' + (rech ? ' Cambié ' + rech + ' platos que no pasaron la revisión.' : ''), antes ? 'Deshacer' : '', function () { poner('menus', antes); pintar(); });
    }).catch(function (e) { toast(errorIA(e) + ' Tu menú sigue igual.'); }).then(function () { tarea = ''; tareaCtl = null; pintar(); });
  }
  function viaje() { return +S.perfil.viaje || 60; }
  function buscar(tipo) {
    if (tarea) return;
    var cerca = tipo === 'carnes' && S.perfil.zona ? viaje() : 0;
    var que = { carnes: 'carnes para asar en supermercados y carnicerías: res (churrasco, punta de anca, baby beef, chatas), pollo (pechuga, contramuslo) y cerdo (lomo, chuleta)', super: 'mercado en supermercados y cadenas (Éxito, Carulla, Jumbo, Metro, Olímpica, D1, Ara, Ísimo, Makro, Colsubsidio, Cafam)', plaza: 'plazas distritales de mercado y mercados campesinos', restaurante: 'restaurantes con comida saludable o carne asada, y promociones por día de la semana', domicilio: 'domicilios de comida (Rappi, DiDi Food)' }[tipo];
    var zona = L.norm(S.perfil.zona).replace(/\d+/g, '').trim() || 'Bogotá', ctl = tareaCtl = new AbortController();
    tarea = 'Buscando. Puede tardar un par de minutos…'; pintar();
    muestra('Hoy es ' + larga(hoy()) + ' de ' + hoy().slice(0, 4) + '. Busca en la web descuentos vigentes de ' + que + ' cerca de ' + zona + ', Bogotá, Colombia. Prefiere la página oficial de cada negocio. ' + (cerca ? 'Solo sitios a los que se llegue desde ' + zona + ' en máximo ' + cerca + ' minutos en transporte público, o que lleven a domicilio allí. En "min" pon tu estimación de ese viaje en minutos, o null si no la sabes; en "domicilio" pon true solo si la fuente dice que llevan a domicilio. ' : '') + 'Incluye solo lo que esté escrito en una fuente que encontraste y descarta lo vencido o de otro país. No inventes. Responde SOLO JSON: {"promos":[{"donde":"","que":"","dias":[0 domingo a 6 sábado; vacío si no hay día fijo],"pct":numero o 0,"tarjeta":"","secciones":[de esta lista: ' + L.SECCIONES.join(', ') + '],"desde":"AAAA-MM-DD o vacío","hasta":"AAAA-MM-DD o vacío","nota":"condiciones",' + (cerca ? '"min":numero o null,"domicilio":true o false,' : '') + '"url":"https://..."}]}', { webSearch: true, signal: ctl.signal, cache: false }).then(function (r) {
      var l = L.limpiarHallazgos(L.sacarJson(r.text), tipo === 'carnes' ? 'super' : tipo, hoy(), cerca);
      var sitios = (r.sources || []).map(function (x) { try { return new URL(x.url).hostname; } catch (e) { return ''; } });
      l = l.filter(function (d) { return sitios.indexOf(new URL(d.url).hostname) >= 0; });      // solo enlaces que la busqueda de verdad trajo
      l.forEach(function (d) { var v = S.descuentos.filter(function (x) { return x.id === d.id; })[0]; if (v && v.oculto) return; if (v && v.confirmado) d.confirmado = v.confirmado; poner('descuentos', d); });
      S.perfil.busqueda = Object.assign({}, S.perfil.busqueda); S.perfil.busqueda[tipo] = hoy(); guardarPerfil();
      toast(l.length ? 'Encontré ' + l.length + '. Confírmalos antes de ir.' : 'No encontré promociones vigentes con fuente.');
    }).catch(function (e) { toast(errorIA(e)); }).then(function () { tarea = ''; tareaCtl = null; pintar(); });
  }
  function preguntar(t) {
    t = String(t || '').trim(); if (!t || chat.ocupado || !muestra) return;
    chat.turnos.push({ rol: 'user', texto: t }); chat.borrador = ''; chat.base = ''; if ($('chat-t')) $('chat-t').value = '';
    chat.ocupado = true; chat.parcial = ''; chat.ctl = new AbortController(); pintar(); alFinal();
    var fichas = [], d = menuDia(hoy()), texto = { type: 'string' };
    var hist = chat.turnos.slice(-13).filter(function (x) { return x.texto; }).map(function (x) { return { role: x.rol, content: x.texto }; });
    while (hist.length && hist[0].role !== 'user') hist.shift();
    hist[0] = { role: 'user', content: reglas() + '\nHOY: ' + hoy() + ', ' + larga(hoy()) + '. MENÚ DE HOY: ' + L.MOMENTOS.map(function (m) { return NOMBRE[m] + ': ' + (d[m] ? d[m].nombre : 'nada'); }).join('; ') + '\nPRECIOS EN LÍNEA (' + (S.precios.fecha || '') + '): ' + preciosTexto() + '\nDESCUENTOS DE HOY: ' + (L.descuentosDe(descuentos(), hoy(), hoy()).map(function (x) { return x.donde + ' ' + x.pct + '% ' + x.que + ' (' + L.estadoDescuento(x, hoy()) + ')'; }).join('; ') || 'ninguno') +
      '\nCuando propongas un plato concreto usa proponer_plato: la persona ve la ficha con ingredientes y precios y decide si guardarla. No digas que quedó guardado. Texto plano sin markdown, máximo 120 palabras.\n\nMENSAJE: ' + hist[0].content };
    muestra(hist, { signal: chat.ctl.signal, cache: false, onText: function (x) { chat.parcial = x.text; if ($('chat-p')) $('chat-p').textContent = x.text; }, tools: [
      { name: 'proponer_plato', description: 'Muestra una ficha de plato para tres personas con botón de guardar.', inputSchema: { type: 'object', properties: { fecha: { type: 'string', description: 'AAAA-MM-DD' }, momento: { type: 'string', enum: L.MOMENTOS }, plato: { type: 'object', description: 'Con esta forma: ' + FORMA + '. nivel de 1 bajo a 3 alto.' } }, required: ['fecha', 'momento', 'plato'] }, execute: function (x) {
        var p = L.limpiarPlato(x.plato); if (!p) throw new Error('Plato incompleto: usa la forma exacta.');
        var c = L.choques(p, S.perfil.familia); if (c.length) throw new Error('Prohibido: contiene ' + c[0].halla + ' y alguien tiene restricción de ' + c[0].alergia + '. Propón otro.');
        fichas.push({ clase: 'plato', plato: p, fecha: L.esFecha(x.fecha) ? x.fecha : hoy(), momento: L.MOMENTOS.indexOf(x.momento) >= 0 ? x.momento : 'almuerzo' });
        var k = compra(p.ing, ''); return { ficha: 'mostrada', costo_en_linea: Math.round(k.total), tiendas: k.tiendas, por_que: k.porque, ingredientes_sin_precio: k.sin };
      } },
      { name: 'proponer_gasto', description: 'Ficha para anotar un gasto que la persona contó.', inputSchema: { type: 'object', properties: { valor: { type: 'number' }, donde: texto }, required: ['valor', 'donde'] }, execute: function (x) { var v = Math.round(Number(x.valor)); if (!(v > 0)) throw new Error('Valor inválido'); fichas.push({ clase: 'gasto', valor: v, donde: String(x.donde).slice(0, 60) }); return { ficha: 'mostrada' }; } },
      { name: 'recordar_gusto', description: 'Ficha para recordar que a alguien le gusta o no un plato o ingrediente.', inputSchema: { type: 'object', properties: { persona: { type: 'string', enum: S.perfil.familia.map(function (p) { return p.id; }) }, plato: texto, gusta: { type: 'boolean' } }, required: ['persona', 'plato', 'gusta'] }, execute: function (x) { if (!pers(x.persona)) throw new Error('Persona desconocida'); fichas.push({ clase: 'gusto', persona: x.persona, plato: String(x.plato).slice(0, 90), voto: x.gusta ? 1 : -1 }); return { ficha: 'mostrada' }; } }
    ] }).then(function (r) { fin(r.text); }, function (e) { fin(e && e.text ? e.text : errorIA(e)); });
    function fin(tx) {
      var c = L.choquesTexto(tx, S.perfil.familia);
      chat.turnos.push({ rol: 'assistant', texto: tx || 'Aquí está.', fichas: fichas, alerta: c.length ? 'Ojo: el texto menciona ' + c[0].halla + ' y ' + c[0].persona + ' tiene restricción de ' + c[0].alergia + '.' : '' });
      chat.ocupado = false; chat.ctl = null; if (vista === 'chef') { pintar(); alFinal(); }
    }
  }
  function alFinal() { var l = $('chat-l'); if (l && l.lastElementChild) l.lastElementChild.scrollIntoView({ block: 'nearest' }); }

  /* ---------- acciones ---------- */
  var A = {
    ir: function (d) { if (d.v === 'semana' && pestSem === 'gasto') pestSem = 'semana'; ir(d.v); },
    anotar: function (d) { abrir('anotar', { v: d.v || '' }); }, 'modo-s': function (d) { modoS = d.v; pintar(); },
    entrena: function (d) { var y = yo(), l = y.entrena || [], n = +d.v; y.entrena = l.indexOf(n) >= 0 ? l.filter(function (x) { return x !== n; }) : l.concat(n); guardarPerfil(); pintar(); },
    'gusto-n': function (d) { var n = d.p; votar(n, yo().id, +d.v); pintar(); toast(+d.v > 0 ? 'Anotado: te gustó. Mañana sale otro.' : 'Listo, no vuelve a salir.'); },
    agregar: function (d) { var l = d.i ? S.base.loncheras.filter(function (x) { return x.id === d.i; })[0].ing : [[d.p, +d.v, d.m, d.l]], s = menu(L.lunes(hoy())); s.extra = s.extra.concat(l); poner('menus', s); toast('Agregado a tu lista de mercado.', 'Ver lista', function () { pestSem = 'semana'; fechaVer = null; ir('semana'); $('falta').scrollIntoView({ block: 'center' }); }); },
    'extra-no': function (d) { var s = menu(L.lunes(dia())); s.extra = s.extra.filter(function (x, i) { return i !== +d.i; }); poner('menus', s); pintar(); }, familia: function () { abrir('familia'); }, cerrar: cerrar, reconectar: function () { conectar(); pintar(); },
    dia: function (d) { fechaVer = L.sumar(dia(), +d.v); if (fechaVer === hoy()) fechaVer = null; pintar(); }, sem: function (d) { fechaVer = L.sumar(dia(), +d.v); pintar(); },
    quien: function (d) { quien = +d.v; pintar(); }, plato: function (d) { fechaVer = d.f === hoy() ? null : d.f; mom = d.m; parteSel = ''; ir('hoy'); },
    mom: function (d) { mom = d.v; parteSel = ''; pintar(); }, modo: function (d) { modoT = d.v; pintar(); }, tienda: function (d) { filtro.tienda = filtro.tienda === d.v ? 'Todas' : d.v; filtro.n = 40; pintar(); }, dia7: function (d) { diaT[d.d] = +d.v; pintar(); },
    parte: function (d) {
      parteSel = parteSel === d.v ? '' : d.v;
      document.querySelectorAll('.leyenda button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === parteSel); });
      document.querySelectorAll('.trozo').forEach(function (g) { g.classList.toggle('sale', g.dataset.v === parteSel); });
      $('plato-t').innerHTML = textoPlato(menuDia(dia())[mom], S.perfil.familia[quien] || S.perfil.familia[0]);
    },
    paso: function (d) { var f = dia(), k = marca(f, mom, menuDia(f)[mom]), i = +d.v; for (var j = 0; j < i; j++) k.p[j] = !!k.p[j]; k.p[i] = !k.p[i]; marcar(f, mom, k); pasosAl(k.p[i]); },
    reloj: function (d) {
      var k = llave(d.v); if (relojes[k]) delete relojes[k];
      else { relojes[k] = { fin: Date.now() + d.min * 6e4, paso: +d.v + 1 }; try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { /* sin sonido */ } }
      tictac();
    },
    oir: function (d) { voz.speak(L.listaPasos(menuDia(dia())[mom].pasos)[+d.v], { language: 'es' }).catch(function () { toast('No pude leerlo en voz alta.'); }); },
    cambiar: function (d) { cambiar(d.f || dia(), d.m); },
    comimos: function (d) {
      var f = d.f || dia(), p = menuDia(f)[d.m], ya = S.comidas.filter(function (c) { return c.fecha === f && c.momento === d.m; })[0];
      if (f > hoy()) return toast('Ese día todavía no llega.');
      abrir('comida', ya ? { i: ya.id } : { c: { id: f + '-' + d.m, plato: p ? p.nombre : '', momento: d.m, fecha: f, nivel: p ? p.nivel : [0, 0, 0] } });
    },
    'comida-libre': function () { abrir('comida', { c: { momento: 'almuerzo', fecha: hoy() } }); }, gasto: function () { abrir('gasto', {}); },
    'ed-comida': function (d) { abrir('comida', { i: d.i }); }, 'ed-gasto': function (d) { abrir('gasto', { i: d.i }); },
    borrar: function (d) { var x = S[d.l].filter(function (y) { return y.id === d.i; })[0]; quitar(d.l, d.i); cerrar(); pintar(); toast('Borrado.', 'Deshacer', function () { poner(d.l, x); pintar(); }); },
    voto: function (d) { var f = dia(), p = menuDia(f)[mom]; guardarPlato(f, mom, p); votar(p.nombre, d.p, +d.v); pintar(); },   // el voto no cambia el plato que se mira
    'pest-sem': function (d) { pestSem = d.v; pintar(); scrollTo(0, 0); },
    'poner-hoy': function (d) { var p = S.platos.filter(function (x) { return x.id === d.i; })[0]; guardarPlato(dia(), p.momento, L.limpiarPlato(p)); mom = p.momento; parteSel = ''; ir('hoy'); toast(p.nombre + ' quedó en el menú.'); },
    olvidar: function (d) { var g = S.gustos.filter(function (x) { return x.id === d.i; })[0]; quitar('gustos', d.i); pintar(); toast('Olvidado.', 'Deshacer', function () { poner('gustos', g); pintar(); }); },
    pest: function (d) { pestOf = d.v; pintar(); }, cat: function (d) { filtro.cat = d.v; filtro.n = 40; pintar(); }, animal: function (d) { filtro.a = d.v; filtro.n = 40; pintar(); },
    'ver-asar': function () { pestOf = 'productos'; filtro.cat = 'Carnes de asar'; filtro.a = 'todas'; filtro.q = ''; filtro.n = 40; ir('ofertas'); }, mas: function () { filtro.n += 40; $('of-l').innerHTML = listaOfertas(); },
    'desc-nuevo': function () { abrir('descuento'); },
    'desc-si': function (d) { var x = S.descuentos.filter(function (y) { return y.id === d.i; })[0] || { id: d.i }; poner('descuentos', Object.assign({}, x, { confirmado: hoy() })); pintar(); toast('Confirmado por 60 días.'); },
    'desc-no': function (d) { var x = S.descuentos.filter(function (y) { return y.id === d.i; })[0] || { id: d.i }; poner('descuentos', Object.assign({}, x, { oculto: true })); pintar(); toast('Quitado.', 'Deshacer', function () { poner('descuentos', Object.assign({}, x, { oculto: false })); pintar(); }); },
    armar: armarSemana, buscar: function (d) { buscar(d.v); }, parar: function () { if (tareaCtl) tareaCtl.abort(); },
    copiar: function () {
      var t = L.porTienda(filasMercado(menu(L.lunes(dia())))).map(function (g) { return (g.tienda || 'Por buscar') + '\n' + g.filas.map(function (x) { return '- ' + x.nombre + ', ' + L.cantidad(x) + (x.r ? ', ' + pesos(x.r.valor) : ''); }).join('\n'); }).join('\n\n');
      navigator.clipboard.writeText(t).then(function () { toast('Lista copiada.'); }, function () { toast('Tu navegador no dejó copiar.'); });
    },
    sugerida: function (d) { preguntar(d.v); }, 'parar-chat': function () { if (chat.ctl) chat.ctl.abort(); }, 'limpiar-chat': function () { if (chat.ctl) chat.ctl.abort(); chat.turnos = []; pintar(); },
    mic: function () { if (chat.oyendo) { dictado.stop().catch(function () { /* nada */ }); return; } chat.base = val('chat-t'); dictado.start().catch(function (e) { if (e && e.code === 'not_granted') dictado = null; pintar(); }); },
    leer: function (d) { voz.speak(chat.turnos[d.i].texto.slice(0, 2000), { language: 'es' }).catch(function () { toast('No pude leerlo en voz alta.'); }); },
    ficha: function (d) {
      var f = chat.turnos[d.i].fichas[d.j]; if (f.hecho) return;
      if (f.clase === 'plato') { if (L.choques(f.plato, S.perfil.familia).length) return toast('Ese plato ya no es seguro para la familia.'); guardarPlato(f.fecha, f.momento, f.plato); }
      else if (f.clase === 'gasto') poner('gastos', { id: id(), valor: f.valor, donde: f.donde, tipo: 'Otro', fecha: hoy(), nota: '' });
      else if (voto(f.plato, f.persona) !== f.voto) votar(f.plato, f.persona, f.voto);
      f.hecho = true; pintar();
    }
  };
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](b.dataset); });
  document.addEventListener('submit', function (e) { e.preventDefault(); if (e.target.id === 'chat-f') return preguntar(val('chat-t')); var f = e.target.dataset.f; if (F[f]) F[f](abierto && abierto.arg || {}); });
  document.addEventListener('keydown', function (e) { if (e.target.id === 'chat-t' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); preguntar(val('chat-t')); } });
  document.addEventListener('input', function (e) { if (e.target.id === 'of-q') { filtro.q = e.target.value; filtro.n = 40; $('of-l').innerHTML = listaOfertas(); } });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'of-o') { filtro.orden = t.value; $('of-l').innerHTML = listaOfertas(); }
    else if (t.dataset.c) { var m = menu(L.lunes(dia())); m.compra[t.dataset.c] = t.checked; poner('menus', m); cuentas(); }
    else if (t.dataset.r) { var f = dia(), k = marca(f, mom, menuDia(f)[mom]); k.t[t.dataset.r] = t.checked; marcar(f, mom, k); cuentas(); }
  });
  $('dlg').addEventListener('close', function () { abierto = null; });
  addEventListener('hashchange', function () { var v = location.hash.slice(1); if (V[v] && v !== vista) ir(v); });

  /* ---------- arranque: recupera lo que estaba abierto tras una actualizacion ---------- */
  function empezar(previo) {
    previo = previo || {};
    Promise.all(['base.json', 'precios.json'].map(function (x) { return fetch(x).then(function (r) { if (!r.ok) throw new Error(x); return r.json(); }); })).then(function (r) {
      S.platos = r[0].platos; S.base = r[0]; S.descBase = r[0].descuentos; S.leidos = r[1]; mezclar();
      S.platos.forEach(function (p) { var c = compra(p.ing, ''); if (c.total && c.sin.length < 3) p.costo = Math.round(c.total); });
      vista = V[location.hash.slice(1)] ? location.hash.slice(1) : V[previo.vista] ? previo.vista : 'hoy';
      if (previo.borrador) chat.borrador = previo.borrador;
      if (L.MOMENTOS.indexOf(previo.mom) >= 0) mom = previo.mom; if (L.esFecha(previo.fechaVer)) fechaVer = previo.fechaVer; if (previo.relojes) relojes = previo.relojes;
      if (tiendas().concat('Plazas').indexOf(previo.modoT) >= 0) modoT = previo.modoT;
      if (Array.isArray(previo.turnos)) chat.turnos = previo.turnos;
      pintar(); capacidades(); conectar();
      if (previo.abierto && D[previo.abierto.tipo]) { var n = 0, t = setInterval(function () { if (nube.estado !== 'cargando' || n++ > 40) { clearInterval(t); abrir(previo.abierto.tipo, previo.abierto.arg, previo.valores); } }, 300); }
    }).catch(function () { $('app').innerHTML = '<div class="banda mango"><h1>Chef de la casa</h1><p>No pude cargar los platos. Vuelve a abrir la página.</p></div>'; });
  }
  var hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(function () {
    var v = {}; if (abierto) $('dlg').querySelectorAll('input,select,textarea').forEach(function (e) { if (e.id) v[e.id] = e.type === 'checkbox' ? e.checked : e.value; });
    return { vista: vista, mom: mom, modoT: modoT, relojes: relojes, fechaVer: fechaVer, borrador: $('chat-t') ? $('chat-t').value : chat.borrador, turnos: JSON.parse(JSON.stringify(chat.turnos.slice(-12))), abierto: abierto ? JSON.parse(JSON.stringify(abierto)) : null, valores: v };
  });
  if (hot && hot.ready) hot.ready(empezar); else empezar(hot && hot.data);
})();

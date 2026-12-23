/* Interfaz del chef: pantallas, guardado privado y conversaciones con Claude. */
(function () {
  'use strict';
  var L = window.Logica, $ = function (i) { return document.getElementById(i); };
  var NOMBRE = { desayuno: 'Desayuno', almuerzo: 'Almuerzo', onces: 'Onces', comida: 'Comida' };
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  var NIVEL = ['sin dato', 'baja', 'media', 'alta'], NUTRI = ['Grasa', 'Sal', 'Azúcar'];
  var LISTAS = ['comidas', 'gastos', 'gustos', 'descuentos', 'menus'];
  var CLASES = { super: 'Supermercados', plaza: 'Plazas', restaurante: 'Restaurantes', domicilio: 'Domicilios' };

  function perfilNuevo() {
    return { familia: [
      { id: 'mayor', tipo: 'mayor', nombre: 'Persona mayor', alergias: '', noGusta: '', gusta: '', condiciones: '', medicinas: '', pesos: [] },
      { id: 'deportista', tipo: 'deportista', nombre: 'Deportista', alergias: '', noGusta: '', gusta: '', condiciones: '', medicinas: '', pesos: [] },
      { id: 'adulto', tipo: 'adulto', nombre: 'Adulto', alergias: '', noGusta: '', gusta: '', condiciones: '', medicinas: '', pesos: [] }
    ], zona: '', viaje: 60, presupuesto: 0, tarjetas: '', partidoHora: '', busqueda: {} };
  }
  var S = { perfil: perfilNuevo(), comidas: [], gastos: [], gustos: [], descuentos: [], menus: [], platos: [], descBase: [], precios: { ing: {}, ofertas: [] } };
  var nube = { estado: 'cargando', db: null, uid: null, cola: {} };
  var vista = 'hoy', fechaVer = null, quien = 1, pestOf = 'productos', filtro = { q: '', cat: 'Todas', a: 'todas', tienda: 'Todas', orden: 'pct', n: 40 };
  var muestra = null, voz = null, dictado = null, puedeBuscar = false;
  var chat = { turnos: [], ocupado: false, parcial: '', ctl: null, oyendo: false, base: '', borrador: '' };
  var tarea = '', abierto = null, tareaCtl = null;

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
          return (l === 'comidas' || l === 'gastos' ? c.where('fecha', '>=', desde) : c).limit(1000).get();
        }))), 20000).then(function (f) {
          // sin confirmacion del servidor no se escribe, para no pisar lo guardado
          if (f.some(function (x) { return x.metadata && x.metadata.fromCache; })) throw new Error('sin confirmar');
          if (f[0].exists) S.perfil = Object.assign(perfilNuevo(), JSON.parse(JSON.stringify(f[0].data())));
          LISTAS.forEach(function (l, i) { S[l] = f[i + 1].docs.map(function (d) { return JSON.parse(JSON.stringify(d.data())); }); });
          nube.estado = 'listo';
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
    window.claude.use('tts').then(function (t) { voz = t; }).catch(function () { /* sin voz */ });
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

  /* ---------- menu ---------- */
  function saber() { return L.resumenGustos(S.gustos, S.comidas, hoy()); }
  /* Menu de la semana. Lo guardado se revisa siempre contra las alergias actuales. */
  function menu(inicio) {
    var m = S.menus.filter(function (x) { return x.inicio === inicio; })[0];
    var prop = m && Array.isArray(m.dias) && m.dias.map(function (d) {
      var r = {};
      L.MOMENTOS.forEach(function (k) { var p = L.limpiarPlato(d && d[k]); if (p && !L.choques(p, S.perfil.familia).length) r[k] = p; });
      return r;
    });
    var s = L.menuBase(S.platos, inicio, S.perfil.familia, saber(), prop || null);
    s.compra = m && m.compra || {}; s.origen = m && m.origen || 'base'; return s;
  }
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
  /* El plato: guia visual de proporciones, dibujado como almuerzo servido. */
  function dibujo(tipo) {
    var pr = { mayor: [35, 35, 30], deportista: [30, 30, 40], adulto: [50, 25, 25] }[tipo], a = -90, C = 170, R = 118;
    function pt(g, r) { return (C + r * Math.cos(g * Math.PI / 180)).toFixed(1) + ' ' + (C + r * Math.sin(g * Math.PI / 180)).toFixed(1); }
    var fill = ['#2f9e4f', '#8a3b22', '#fff0c4'], pat = ['v', 'c', 'g'], txt = ['Verdura', 'Proteína', tipo === 'mayor' ? 'Puré o arroz' : 'Arroz o papa'];
    var s = '', et = '';
    pr.forEach(function (p, i) {
      var b = a + p * 3.6, d = 'M' + C + ' ' + C + 'L' + pt(a, R) + 'A' + R + ' ' + R + ' 0 ' + (p > 50 ? 1 : 0) + ' 1 ' + pt(b, R) + 'Z', m = (a + b) / 2, q = pt(m, 72).split(' ');
      s += '<path d="' + d + '" fill="' + fill[i] + '" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="' + d + '" fill="url(#p-' + pat[i] + ')"/>';
      var w = txt[i].length * 8.2 + 18;
      et += '<rect x="' + (q[0] - w / 2) + '" y="' + (q[1] - 14) + '" width="' + w + '" height="28" rx="8" fill="#fff"/><text x="' + q[0] + '" y="' + (+q[1] + 5) + '" text-anchor="middle" font-size="15" font-weight="700" fill="#2b1038">' + txt[i] + '</text>';
      a = b;
    });
    return '<svg viewBox="0 0 340 344" role="img" aria-label="Plato: ' + pr[0] + ' % verdura, ' + pr[1] + ' % proteína, ' + pr[2] + ' % harina"><defs>' +
      '<pattern id="p-v" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M6 24C10 6 26 6 32 14 26 28 14 30 6 24Z" fill="#6cc64f"/><path d="M7 24 29 14" stroke="#2f9e4f" stroke-width="2"/><circle cx="36" cy="36" r="8" fill="#ff8a1f"/><circle cx="36" cy="36" r="4" fill="#ffab52"/></pattern>' +
      '<pattern id="p-c" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 7H26" stroke="#4a1a0e" stroke-width="6"/><path d="M0 14H26" stroke="#b9603c" stroke-width="3"/></pattern>' +
      '<pattern id="p-g" width="22" height="20" patternUnits="userSpaceOnUse"><path d="M4 5l6 3M14 3l4 5M5 15l5-3M14 15l6-1" stroke="#e3bd62" stroke-width="3.500" stroke-linecap="round"/></pattern></defs>' +
      '<ellipse cx="176" cy="184" rx="160" ry="156" fill="#d99a00"/><circle cx="170" cy="170" r="156" fill="#fff"/><circle cx="170" cy="170" r="132" fill="#f3e9f7"/><path d="M40 118A140 140 0 0 1 118 40" stroke="#cf1c55" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M300 222A140 140 0 0 1 222 300" stroke="#cf1c55" stroke-width="7" fill="none" stroke-linecap="round"/>' + s + et + '</svg>';
  }
  function metaProteina(p) {
    var w = (p.pesos || []).slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })[0], kg = w ? +w.kg : 0;
    if (/rinon|renal|dialisis/.test(L.norm(p.condiciones))) return 'Proteína: la cantidad la fija su médico por el riñón.';
    var f = p.tipo === 'deportista' ? 1.6 : 1;
    if (p.tipo === 'adulto') return 'Verdura primero, carne sin grasa visible y nada de salero en la mesa.';
    if (!kg) return 'Escribe el peso en Familia para calcular su proteína diaria.';
    var g = Math.round(kg * f), n = p.tipo === 'deportista' ? 4 : 5;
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
  V.hoy = function () {
    var f = dia(), d = menuDia(f), p = S.perfil.familia[quien] || S.perfil.familia[0], g = L.resumenGasto(S.gastos, hoy(), S.perfil.presupuesto);
    var av = S.perfil.familia.reduce(function (a, x) { return a.concat(L.avisos(x, S.comidas, hoy()).map(function (t) { return [x.nombre, t]; })); }, []);
    var t = '<header class="banda mango"><div class="arriba"><button class="bt2" data-a="dia" data-v="-1" aria-label="Día anterior">‹</button><b>' + (f === hoy() ? 'Hoy, ' : '') + larga(f) + '</b><button class="bt2" data-a="dia" data-v="1" aria-label="Día siguiente">›</button><button class="bt2" data-a="familia">Familia</button></div>' +
      '<div class="heroe"><div class="pila"><h1>' + h(d.almuerzo ? d.almuerzo.nombre : 'Almuerzo por definir') + '</h1>' + seg('quien', S.perfil.familia.map(function (x, i) { return [i, x.nombre]; }), quien) +
      '<p><b>' + h(p.nombre) + ':</b> ' + h(d.almuerzo ? d.almuerzo.aj[p.tipo] : '') + '</p><p class="sub">' + h(metaProteina(p)) + '</p></div><div>' + dibujo(p.tipo) + '</div></div></header>' + avisoNube() + '<section class="banda pila">';
    if (av.length) t += av.map(function (x) { return '<div class="' + (/poco en|Bajó/.test(x[1]) ? 'aviso' : 'caja') + '"><b>' + h(x[0]) + '.</b> ' + h(x[1]) + '</div>'; }).join('');
    t += partido(f) + '<div>';
    L.MOMENTOS.forEach(function (m) {
      var x = d[m], ya = S.comidas.filter(function (c) { return c.fecha === f && c.momento === m; })[0];
      t += '<article class="comida"><div class="fila entre"><span class="momento">' + NOMBRE[m] + '</span>' + (ya ? '<span class="est n1">Anotado</span>' : '') + '</div>';
      if (!x) t += '<p>No hay un plato base sin alergias para este momento. Pídele uno al chef.</p></article>';
      else {
        var c = L.costoPlato(x, S.precios, hoy());
        t += '<button class="plato-n" data-a="plato" data-m="' + m + '">' + h(x.nombre) + '</button><p>' + h(x.aj[p.tipo]) + '</p>' + niveles(x.nivel) +
          '<div class="fila"><button class="bt" data-a="plato" data-m="' + m + '">Ingredientes y precios, ' + textoCosto(c, x) + '</button><button class="bt2" data-a="comimos" data-m="' + m + '">' + (ya ? 'Editar' : 'Lo comimos') + '</button><button class="bt2" data-a="cambiar" data-m="' + m + '">Cámbialo</button></div></article>';
      }
    });
    t += '</div>' + tarjetasHoy() + '<div class="caja pila"><div class="fila entre"><h3>Gasto de la semana</h3><b>' + pesos(g.semana) + (g.presupuesto ? ' de ' + pesos(g.presupuesto) : '') + '</b></div>' + (g.presupuesto ? barra(g.parte) : '<button class="bt3" data-a="familia">Poner un presupuesto semanal</button>') + '</div>' +
      '<p class="sub">Los niveles de grasa, sal y azúcar son estimados. El chef orienta la comida, no reemplaza al médico ni al nutricionista.</p>' + guias() + '</section>';
    return t;
  };
  var GUIAS = [
    ['OMS', 'https://www.who.int/es/news-room/fact-sheets/detail/healthy-diet', 'menos de 5 g de sal al día y azúcares libres por debajo del 10 % de la energía.'],
    ['ESPEN', 'https://ueaeprints.uea.ac.uk/83181/7/1_s2.0_S0261561422000346_main.pdf', 'en personas mayores, al menos 1 g de proteína por kilo al día y evitar dietas muy restrictivas.'],
    ['Morton y otros, 2018', 'https://pubmed.ncbi.nlm.nih.gov/28698222/', 'cerca de 1,6 g de proteína por kilo al día para ganar músculo entrenando fuerza.'],
    ['WCRF', 'https://www.wcrf.org/diet-activity-and-cancer/cancer-prevention-recommendations/limit-red-and-processed-meat/', 'res y cerdo cuentan como carne roja: unas 3 porciones por semana, de 350 a 500 g ya cocida.'],
    ['ICBF', 'https://www.icbf.gov.co/guias-alimentarias-basadas-en-alimentos-para-la-poblacion-colombiana-mayor-de-2-anos', 'guías alimentarias para la población colombiana.']];
  function guias() { return '<details class="caja"><summary style="cursor:pointer;min-height:44px;display:flex;align-items:center"><b>De dónde salen estas recomendaciones</b></summary>' + GUIAS.map(function (g) { return '<p>' + link(g[1], g[0]) + ': ' + g[2] + '</p>'; }).join('') + '</details>'; }
  /* El mapa se abre solo si la persona lo toca, y solo lleva el nombre de la tienda. */
  function mapas() { return '<p class="sub">Para que la compra quede a menos de una hora, mira la sede más cercana en el mapa: ' + ['Jumbo', 'Olímpica'].map(function (t) { return link('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t + ' Bogotá'), t); }).join(', ') + '.</p>'; }
  function cortes() {
    var l = L.mejoresCortes(S.precios.ofertas); if (!l.length) return '';
    return '<div class="caja"><h2>El kilo más barato para asar</h2>' + l.map(function (x) { return '<div class="ing"><b>' + h(x.corte) + '</b><b>' + pesos(x.o.k) + '</b><small style="grid-column:1/-1">' + link(x.o.u, x.o.t + ': ' + x.o.n) + (x.o.d ? ' (-' + x.o.d + ' %)' : ', sin rebaja') + '</small></div>'; }).join('') + mapas() + '</div>';
  }
  function textoCosto(c, x) { return c.total ? pesos(c.total) + (c.faltan ? ' o más' : '') : (x.costo ? 'aprox. ' + pesos(x.costo) : 'sin precio'); }
  function barra(p) { return '<div class="barra"><i style="width:' + Math.min(100, Math.round(p * 100)) + '%"></i></div>'; }
  function descuentos() { return L.unirDescuentos(S.descBase, S.descuentos); }
  function tarjetasHoy() {
    var asado = L.mejoresCortes(S.precios.ofertas); asado = ['res', 'cerdo', 'pollo'].map(function (a) { return asado.filter(function (x) { return x.a === a; }).sort(function (x, y) { return x.o.k - y.o.k; })[0]; }).filter(Boolean);
    var l = descuentos(), a = L.descuentosDe(l, hoy(), hoy()).slice(0, 3), b = L.descuentosDe(l, L.sumar(hoy(), 1), hoy()).slice(0, 3);
    function f(t, x) { return '<div class="pila"><h3>' + t + '</h3>' + (x.length ? x.map(function (d) { return '<p><b>' + h(d.donde) + (d.pct ? ' ' + d.pct + ' %' : '') + '.</b> ' + h(d.que) + (d.tarjeta ? '. Con ' + h(d.tarjeta) : '') + '. <span class="sub">' + mayus(L.estadoDescuento(d, hoy())) + '</span></p>'; }).join('') : '<p class="sub">Sin descuento fijo conocido.</p>') + '</div>'; }
    return '<div class="caja pila"><h2>Dónde conviene comprar</h2><div class="dos">' + f('Hoy', a) + f('Mañana', b) + '</div>' + (asado.length ? '<div><h3>Para asar, el kilo más barato</h3>' + asado.map(function (x) { return '<p><b>' + h(x.corte) + ', ' + pesos(x.o.k) + '</b> en ' + link(x.o.u, x.o.t) + (x.o.d ? ' (-' + x.o.d + ' %)' : '') + '</p>'; }).join('') + '</div>' : '') + '<button class="bt2" data-a="ver-asar">Ver todas las carnes de asar</button></div>';
  }

  var pestSem = 'semana', ORDEN = ['res', 'cerdo', 'pollo'];
  function todasLasComidas() {
    var o = S.platos.slice().sort(function (a, b) { return (b.asar === true) - (a.asar === true) || (a.asar ? ORDEN.indexOf(a.prot) - ORDEN.indexOf(b.prot) : 0) || L.MOMENTOS.indexOf(a.momento) - L.MOMENTOS.indexOf(b.momento); }), antes = '';
    return cabeza('Todas las comidas', o.length + ' recetas para los tres, con ingredientes, tienda y precio', segSem()) + '<section class="banda">' + o.map(function (p) {
      var g = p.asar ? 'Carnes de asar' : NOMBRE[p.momento], c = L.costoPlato(p, S.precios, hoy()), no = L.choques(p, S.perfil.familia)[0], t = g !== antes ? '<h2 style="margin-top:22px">' + g + '</h2>' : ''; antes = g;
      return t + '<details class="comida" style="display:block"><summary class="fila entre" style="cursor:pointer;min-height:44px"><b style="flex:1">' + h(p.nombre) + '</b><b>' + textoCosto(c, p) + '</b></summary>' + (no ? '<p class="aviso">No usar: contiene ' + h(no.halla) + ', prohibido para ' + h(no.persona) + '.</p>' : '') + tablaIng(p) + '<button class="bt2" data-a="receta" data-i="' + h(p.id) + '">Ver porciones y preparación</button></details>';
    }).join('') + '</section>';
  }
  function segSem() { return seg('pest-sem', [['semana', 'Esta semana'], ['todas', 'Todas las comidas']], pestSem); }
  V.semana = function () {
    if (pestSem === 'todas') return todasLasComidas();
    var ini = L.lunes(dia()), m = menu(ini), costo = 0, faltan = 0, pre = S.perfil.presupuesto;
    m.dias.forEach(function (d) { L.MOMENTOS.forEach(function (k) { if (d[k]) { var c = L.costoPlato(d[k], S.precios, hoy()); costo += c.total; faltan += c.faltan; } }); });
    var fin = L.sumar(ini, 6), t = cabeza('Menú de la semana', 'Del ' + larga(ini) + ' al ' + larga(fin),
      segSem() + '<div class="fila entre"><button class="bt2" data-a="sem" data-v="-7">‹ Anterior</button><button class="bt2" data-a="sem" data-v="7">Siguiente ›</button></div><div><span class="cifra">' + pesos(costo) + '</span> <span class="sub">en ingredientes para los tres' + (pre ? ', de ' + pesos(pre) + ' de presupuesto' : '') + (faltan ? '. Hay ingredientes sin precio en línea' : '') + '</span></div>' + (pre ? barra(costo / pre) : '') + (pre && costo > pre ? '<p><b>Se pasa por ' + pesos(costo - pre) + '.</b> Cambia un plato caro: el pollo, el huevo y los granos cuestan menos.</p>' : '') +
      (muestra ? '<div class="fila"><button class="bt" data-a="armar"' + (tarea ? ' disabled' : '') + '>' + (tarea || 'Que el chef arme la semana') + '</button>' + (tarea ? '<button class="bt3" data-a="parar">Parar</button>' : '') + '</div>' : ''));
    var roj = L.contarRojas(m.dias);
    t += '<section class="banda"><p class="' + (roj > L.TOPE_ROJA ? 'aviso' : 'sub') + '">Carne roja esta semana, contando res y cerdo: ' + roj + (roj === 1 ? ' comida' : ' comidas') + '. Lo recomendado es máximo ' + L.TOPE_ROJA + '.' + (roj > L.TOPE_ROJA ? ' Cambia una por pollo, pescado o granos.' : '') + '</p>' + m.dias.map(function (d) {
      return '<div class="dia"><h2>' + mayus(larga(d.fecha)) + (d.fecha === hoy() ? ', hoy' : '') + '</h2>' + L.MOMENTOS.map(function (k) { return d[k] ? '<button data-a="plato" data-m="' + k + '" data-f="' + d.fecha + '"><span class="sub">' + NOMBRE[k] + '</span><span>' + h(d[k].nombre) + '</span></button>' : ''; }).join('') + '</div>';
    }).join('') + '</section><section class="banda pila"><h2>Lista de mercado</h2>';
    L.listaMercado(m).forEach(function (s) {
      var md = L.mejorDia(descuentos(), s.seccion, hoy(), S.perfil.tarjetas);
      t += '<div class="caja"><h3>' + s.seccion + '</h3>' + (md ? '<p class="sub">Mejor día: ' + larga(md.fecha) + ' en ' + h(md.d.donde) + ', ' + md.d.pct + ' % (' + L.estadoDescuento(md.d, hoy()) + ')</p>' : '') +
        s.items.map(function (x, i) {
          var c = L.precioIng([x.nombre, x.cant, x.unidad], S.precios, hoy()), k = 'c-' + s.seccion.slice(0, 3) + i;
          return '<label class="tic" for="' + k + '"><input type="checkbox" id="' + k + '" data-c="' + h(x.clave) + '"' + (m.compra[x.clave] ? ' checked' : '') + '><span>' + h(x.nombre) + ', ' + h(L.cantidad(x)) + '<br><small>' + (c ? h(c.tienda) : 'Sin precio en línea') + '</small></span><b>' + (c ? pesos(c.valor) : '') + '</b></label>';
        }).join('') + '</div>';
    });
    return t + '<button class="bt2" data-a="copiar">Copiar la lista</button></section>';
  };

  V.ofertas = function () {
    var t = cabeza('Ofertas', '', seg('pest', [['productos', 'Productos'], ['dias', 'Por día'], ['web', 'Buscar cerca']], pestOf));
    if (pestOf === 'productos') {
      var cats = ['Todas', 'Carnes de asar', 'Carnes y pollo', 'Pescado', 'Frutas y verduras', 'Lácteos y huevos', 'Despensa', 'Panadería', 'Congelados y listos', 'Bebidas', 'Pasabocas'];
      var ts = ['Todas'].concat(S.precios.ofertas.map(function (o) { return o.t; }).filter(function (x, i, a) { return a.indexOf(x) === i; }));
      t += '<section class="banda pila"><p>Precios publicados en las tiendas en línea el ' + (S.precios.fecha ? larga(S.precios.fecha) : 'día de la consulta') + '. Pueden cambiar o variar en tu tienda: abre el enlace antes de comprar.</p>' +
        '<label for="of-q">Buscar producto<input id="of-q" type="search" value="' + h(filtro.q) + '" placeholder="churrasco, arroz, papaya"></label>' + seg('cat', cats.map(function (c) { return [c, c]; }), filtro.cat) + (filtro.cat === 'Carnes de asar' ? seg('animal', [['todas', 'Todas'], ['res', 'Res'], ['pollo', 'Pollo'], ['cerdo', 'Cerdo']], filtro.a) + cortes() : '') +
        '<div class="dos"><label for="of-t">Tienda<select id="of-t">' + ts.map(function (x) { return '<option' + (x === filtro.tienda ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></label><label for="of-o">Ordenar<select id="of-o"><option value="pct">Mayor descuento</option><option value="kilo"' + (filtro.orden === 'kilo' ? ' selected' : '') + '>Menor precio por kilo</option><option value="precio"' + (filtro.orden === 'precio' ? ' selected' : '') + '>Menor precio</option></select></label></div><div id="of-l" class="pila">' + listaOfertas() + '</div></section>';
    } else if (pestOf === 'dias') {
      var l = descuentos();
      t += '<section class="banda pila"><p>«Confirmado» tiene fuente con vigencia escrita, o lo confirmaste tú. Lo demás hay que verificarlo en la tienda.</p><button class="bt2" data-a="desc-nuevo">Agregar un descuento</button>';
      for (var i = 0; i < 7; i++) {
        var f = L.sumar(hoy(), i), x = L.descuentosDe(l, f, hoy());
        t += '<div class="dia"><h2>' + (i === 0 ? 'Hoy, ' : i === 1 ? 'Mañana, ' : '') + (i < 2 ? larga(f) : mayus(larga(f))) + '</h2>' + (x.length ? '<div class="auto">' + x.map(tarjetaDesc).join('') + '</div>' : '<p class="sub">Sin descuento fijo conocido.</p>') + '</div>';
      }
      t += '<p class="sub">D1 y Ara no publican un día fijo que haya podido comprobar.</p></section>';
    } else {
      var u = S.perfil.busqueda || {};
      t += '<section class="banda pila"><p>El chef busca en la web promociones vigentes en ' + h(S.perfil.zona || 'Bogotá') + '. Solo envía esa zona, nunca nombres ni datos de salud. Usa tu cupo de Claude.</p>' + (S.perfil.zona ? '' : '<button class="bt3" data-a="familia">Escribir mi barrio o localidad</button>') +
        (muestra && puedeBuscar ? '<div class="auto">' + [['carnes', 'Carnes para asar', 'Res, pollo y cerdo. ' + (S.perfil.zona ? 'A máximo ' + viaje() + ' minutos de ' + h(S.perfil.zona) + '.' : 'Escribe tu barrio para limitarla a ' + viaje() + ' minutos.')], ['super', 'Supermercados'], ['plaza', 'Plazas de mercado'], ['restaurante', 'Restaurantes'], ['domicilio', 'Domicilios']].map(function (x) {
          var d = u[x[0]] ? L.dias(u[x[0]], hoy()) : null;
          return '<div class="caja pila"><h3>' + x[1] + '</h3>' + (x[2] ? '<p>' + x[2] + '</p>' : '') + '<small>' + (d == null ? 'Sin buscar todavía' : d > 7 ? 'Última búsqueda hace ' + d + ' días. Conviene actualizar' : d ? 'Buscado hace ' + d + (d > 1 ? ' días' : ' día') : 'Buscado hoy') + '</small><button class="bt" data-a="buscar" data-v="' + x[0] + '"' + (tarea ? ' disabled' : '') + '>Buscar</button></div>';
        }).join('') + '</div>' + (tarea ? '<p role="status">' + h(tarea) + ' <button class="bt3" data-a="parar">Parar</button></p>' : '') : '<div class="caja">La búsqueda web no está disponible en esta vista.</div>');
      var w = S.descuentos.filter(function (d) { return /^w-/.test(d.id) && d.que && !d.oculto && L.estadoDescuento(d, hoy()) !== 'vencido'; });
      if (w.length) t += '<h2>Encontrado</h2><div class="auto">' + w.map(tarjetaDesc).join('') + '</div>';
      t += '</section>';
    }
    return t;
  };
  function tarjetaDesc(d) {
    var e = L.estadoDescuento(d, hoy());
    return '<div class="oferta"><div class="fila entre"><h3>' + h(d.donde) + '</h3>' + (d.pct ? '<span class="pct">' + d.pct + ' %</span>' : '') + '</div><p>' + h(d.que) + '</p>' + (d.tarjeta ? '<p><b>Con ' + h(d.tarjeta) + '</b></p>' : '') + (/^w-/.test(d.id) ? '<small>' + (d.dias.length ? d.dias.map(function (x) { return mayus(DIAS[x]); }).join(', ') : 'Sin día fijo') + (d.hasta ? ', hasta el ' + larga(d.hasta) : '') + (d.nota ? '. ' + h(d.nota) : '') + '</small>' + (d.domicilio ? '<small>Llevan a domicilio</small>' : '') + (d.min ? '<small>A unos ' + d.min + ' minutos en transporte público, tiempo estimado</small>' : '') : '') +
      '<span class="est ' + (e === 'confirmado' ? 'n1' : 'n2') + '">' + mayus(e) + '</span><small>' + link(d.url, d.fuente || (d.visto ? 'Fuente, vista el ' + larga(d.visto) : 'Agregado por ti')) + '</small><div class="fila">' + (e === 'confirmado' ? '' : '<button class="bt3" data-a="desc-si" data-i="' + h(d.id) + '">Sí funciona</button>') + '<button class="bt3" data-a="desc-no" data-i="' + h(d.id) + '">Quitar</button></div></div>';
  }
  function listaOfertas() {
    var q = L.norm(filtro.q), asar = filtro.cat === 'Carnes de asar', l = S.precios.ofertas.filter(function (o) { return (filtro.cat === 'Todas' || o.cat === filtro.cat) && (asar || q || o.d > 0) && (!asar || filtro.a === 'todas' || o.a === filtro.a) && (filtro.tienda === 'Todas' || o.t === filtro.tienda) && (!q || q.split(' ').every(function (w) { return L.norm(o.n).indexOf(w) >= 0; })); });
    l.sort(function (a, b) { return filtro.orden === 'precio' ? a.p - b.p : filtro.orden === 'kilo' ? (a.k || 1e9) - (b.k || 1e9) : (filtro.cat === 'Todas' && !q ? (b.cat === 'Carnes de asar') - (a.cat === 'Carnes de asar') : 0) || b.d - a.d; });
    if (!l.length) return '<div class="caja">No hay ofertas con ese filtro.</div>';
    return '<b>' + l.length + (l.length === 1 ? ' producto' : ' productos') + '</b><div class="auto">' + l.slice(0, filtro.n).map(function (o) {
      return '<a class="oferta" href="' + h(L.urlSegura(o.u)) + '" target="_blank" rel="noopener"><span class="fila entre"><small>' + h(o.t) + '</small>' + (o.d ? '<span class="pct">-' + o.d + ' %</span>' : '<small>Sin rebaja</small>') + '</span><h3>' + h(o.n) + '</h3><span><span class="precio">' + pesos(o.p) + '</span>' + (o.d ? ' <s>' + pesos(o.l) + '</s>' : '') + '</span>' + (o.e ? '<small>Precio por kilo</small>' : o.k ? '<small>' + pesos(o.k) + ' por kilo</small>' : '') + (o.w != null ? '<small class="est n2">Rebaja de los ' + DIAS[o.w] + '</small>' : '') + (/marinad|\bmdo\b/i.test(o.n) ? '<small class="est n2">Marinado: suele traer sal</small>' : '') + '</a>';
    }).join('') + '</div>' + (l.length > filtro.n ? '<button class="bt2" data-a="mas">Ver más</button>' : '');
  }

  V.gasto = function () {
    var g = L.resumenGasto(S.gastos, hoy(), S.perfil.presupuesto), l = L.lunes(hoy()), sem = L.semaforo(S.comidas, l, L.sumar(l, 6));
    var t = cabeza('Gasto y diario', '', '<div class="dos"><div><span class="cifra">' + pesos(g.semana) + '</span><br><span class="sub">esta semana' + (g.presupuesto ? ', de ' + pesos(g.presupuesto) : '') + '</span></div><div><span class="cifra">' + pesos(g.mes) + '</span><br><span class="sub">este mes' + (g.presupuesto ? ', de ' + pesos(g.presupuestoMes) : '') + '</span></div></div>' + (g.presupuesto ? barra(g.parte) + '<p><b>' + (g.queda >= 0 ? 'Quedan ' + pesos(g.queda) + ' esta semana' : 'Te pasaste por ' + pesos(-g.queda)) + '</b></p>' : '') + '<div class="fila"><button class="bt" data-a="gasto">Anotar un gasto</button><button class="bt2" data-a="comida-libre">Anotar una comida</button></div>');
    var hoyM = hoy().slice(0, 8) + '01', por = {};
    S.gastos.forEach(function (x) { if (x.fecha >= hoyM && x.fecha <= hoy()) por[x.tipo] = (por[x.tipo] || 0) + x.valor; });
    var claves = Object.keys(por).sort(function (a, b) { return por[b] - por[a]; });
    t += '<section class="banda pila">' + (sem.some(Boolean) ? '<div class="caja pila"><h3>Lo comido esta semana</h3>' + niveles(sem) + '<small>Promedio estimado de lo que anotaste.</small></div>' : '') +
      (claves.length ? '<div class="caja pila"><h3>En qué se fue este mes</h3>' + claves.map(function (k) { return '<div><div class="fila entre"><span>' + h(k) + '</span><b>' + pesos(por[k]) + '</b></div>' + barra(por[k] / por[claves[0]]) + '</div>'; }).join('') + '</div>' : '');
    var fs = S.gastos.concat(S.comidas).map(function (x) { return x.fecha; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort().reverse().slice(0, 45);
    if (!fs.length) t += '<div class="caja pila"><h3>Tu diario empieza aquí</h3><p>Anota cada compra y cada comida. Con eso el chef compara contra tu presupuesto y aprende qué comen.</p></div>';
    fs.forEach(function (f) {
      t += '<div class="dia"><h2>' + mayus(larga(f)) + '</h2>' + S.comidas.filter(function (c) { return c.fecha === f; }).sort(function (a, b) { return L.MOMENTOS.indexOf(a.momento) - L.MOMENTOS.indexOf(b.momento); }).map(function (c) {
        return '<button data-a="ed-comida" data-i="' + h(c.id) + '"><span class="sub">' + NOMBRE[c.momento] + '</span><span>' + h(c.plato) + '<br><small>' + S.perfil.familia.map(function (p) { return c.quien && c.quien[p.id] ? h(p.nombre) + ': ' + c.quien[p.id] : ''; }).filter(Boolean).join(', ') + '</small></span></button>';
      }).join('') + S.gastos.filter(function (x) { return x.fecha === f; }).map(function (x) { return '<button data-a="ed-gasto" data-i="' + h(x.id) + '"><b>' + pesos(x.valor) + '</b><span>' + h(x.donde || x.tipo) + (x.nota ? '<br><small>' + h(x.nota) + '</small>' : '') + '</span></button>'; }).join('') + '</div>';
    });
    return t + '</section>';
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
      if (f.clase === 'plato') return '<div class="caja pila"><span class="momento">' + NOMBRE[f.momento] + ', ' + larga(f.fecha) + '</span><h3>' + h(f.plato.nombre) + '</h3>' + niveles(f.plato.nivel) + tablaIng(f.plato) + '<div>' + b + (f.hecho ? '' : 'Poner en el menú</button>') + '</div></div>';
      if (f.clase === 'gasto') return '<div class="caja pila"><h3>' + pesos(f.valor) + ' en ' + h(f.donde) + '</h3><div>' + b + (f.hecho ? '' : 'Anotar gasto</button>') + '</div></div>';
      return '<div class="caja pila"><h3>' + h((pers(f.persona) || {}).nombre) + (f.voto > 0 ? ': le gusta ' : ': no le gusta ') + h(f.plato) + '</h3><div>' + b + (f.hecho ? '' : 'Recordarlo</button>') + '</div></div>';
    }).join('') + (voz ? '<button class="bt3" data-a="leer" data-i="' + i + '">Escuchar</button>' : '');
  }

  function pintar() {
    if (!S.platos.length) return;
    var act = document.activeElement, foco = act && act.id && $('app').contains(act) ? act.id : '', pos = foco && act.selectionStart;
    if ($('chat-t')) chat.borrador = $('chat-t').value;
    $('app').innerHTML = V[vista]();
    document.querySelectorAll('.seg').forEach(function (s) { var b = s.querySelector('[aria-pressed="true"]'); if (b && b.offsetLeft + b.offsetWidth > s.offsetLeft + s.clientWidth) s.scrollLeft = b.offsetLeft - s.offsetLeft - 16; });
    document.querySelectorAll('nav button').forEach(function (b) { if (b.dataset.v === vista) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (foco && $(foco)) { $(foco).focus({ preventScroll: true }); try { if (pos != null) $(foco).setSelectionRange(pos, pos); } catch (e) { /* no aplica */ } }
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
  function tablaIng(p) {
    var c = L.costoPlato(p, S.precios, hoy());
    return '<div>' + c.filas.map(function (x) {
      return '<div class="ing"><span><b>' + h(x.nombre) + '</b>, ' + h(L.cantidad({ cant: x.cant, unidad: x.unidad })) + '</span><b>' + (x.r ? pesos(x.r.valor) : '') + '</b><small style="grid-column:1/-1">' + (x.r ? link(x.r.u, x.r.tienda + ': ' + x.r.n) + ', ' + pesos(x.r.p) + (x.r.e ? ' ' + x.r.e : '') + (x.r.d ? ' (-' + x.r.d + ' %)' : '') + (x.r.otra ? '. En ' + link(x.r.otra.u, x.r.otra.tienda) + ' esa cantidad sale en ' + pesos(x.r.otra.valor) : '') : 'Sin precio en línea. Búscalo en plaza o D1') + (NOTA[x.nombre] ? '. ' + NOTA[x.nombre] : '') + '</small></div>';
    }).join('') + '<div class="ing"><b>Lo que usa la receta</b><b>' + textoCosto(c, p) + '</b></div></div>';
  }
  var D = {
    plato: function (a) {
      var p = a.i ? S.platos.filter(function (x) { return x.id === a.i; })[0] : menuDia(a.f)[a.m]; if (!p) return '<div>' + titulo('Sin plato') + '</div>';
      return '<div>' + titulo(p.nombre) + niveles(p.nivel) + (p.min ? '<p class="sub">' + p.min + ' minutos, para tres personas</p>' : '') +
        '<div class="caja pila">' + S.perfil.familia.map(function (x) { var v = voto(p.nombre, x.id); return '<div><p><b>' + h(x.nombre) + '.</b> ' + h(p.aj[x.tipo]) + '</p><div class="fila"><button class="bt3" data-a="voto" data-p="' + h(x.id) + '" data-v="1" aria-pressed="' + (v > 0) + '">' + (v > 0 ? 'Le gustó, anotado' : 'Le gustó') + '</button><button class="bt3" data-a="voto" data-p="' + h(x.id) + '" data-v="-1" aria-pressed="' + (v < 0) + '">' + (v < 0 ? 'No le gustó, anotado' : 'No le gustó') + '</button></div></div>'; }).join('') + '</div>' +
        '<h3>Ingredientes, dónde comprarlos y precio</h3>' + tablaIng(p) + '<p class="sub">El valor grande es lo que cuesta la cantidad usada. Al lado de la tienda está el precio del producto completo' + (S.precios.fecha ? ', consultado el ' + larga(S.precios.fecha) : '') + '.</p>' +
        (p.pasos ? '<h3>Preparación</h3><p>' + h(p.pasos) + '</p>' : '') + (a.i ? (L.choques(p, S.perfil.familia).length ? '' : '<button class="bt" data-a="poner-hoy" data-i="' + h(a.i) + '">Poner en el menú de ' + (dia() === hoy() ? 'hoy' : larga(dia())) + '</button>') + '</div>' : '<div class="fila"><button class="bt" data-a="comimos" data-m="' + a.m + '" data-f="' + a.f + '">Lo comimos</button><button class="bt2" data-a="cambiar" data-m="' + a.m + '" data-f="' + a.f + '">Cámbialo</button></div></div>');
    },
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
    familia: function () {
      var P = S.perfil;
      return '<form data-f="familia">' + titulo('Familia y cocina') + '<p class="sub">Queda en tu espacio privado. Lo que escribas en alergias no vuelve a aparecer en el menú.</p>' + campo('fa-z', 'Barrio o localidad (sin dirección)', P.zona, 'maxlength="60"') + campo('fa-v', 'Viaje máximo para comprar carne, en minutos', viaje(), 'type="number" min="10" max="180"') + campo('fa-b', 'Presupuesto semanal de comida', P.presupuesto ? pesos(P.presupuesto) : '', 'inputmode="decimal" placeholder="400.000"') + campo('fa-t', 'Tarjetas que tienen para descuentos', P.tarjetas, 'placeholder="Banco Popular, Olímpica" maxlength="160"') + campo('fa-h', 'Hora del partido del domingo', P.partidoHora, 'type="time"') +
        P.familia.map(function (p) {
          var k = 'fa-' + p.id + '-', w = (p.pesos || []).slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })[0];
          return '<fieldset class="caja pila" style="border:0;margin:0"><legend class="momento">' + h(p.nombre) + '</legend><div class="dos">' + campo(k + 'n', 'Nombre', p.nombre, 'required maxlength="30"') + campo(k + 'k', 'Peso en kg' + (w ? ' (último: ' + String(w.kg).replace('.', ',') + ')' : ''), '', 'type="number" step="0.1" min="25" max="250"') + '</div>' + campo(k + 'a', 'Alergias o prohibidos', p.alergias, 'placeholder="maní, mariscos" maxlength="300"') + campo(k + 'g', 'Le gusta', p.gusta, 'maxlength="300"') + campo(k + 'x', 'No le gusta', p.noGusta, 'maxlength="300"') + campo(k + 'c', 'Condiciones de salud', p.condiciones, 'maxlength="300"') + campo(k + 'm', 'Medicinas', p.medicinas, 'maxlength="300"') + (p.tipo === 'mayor' ? '<label class="tic" for="' + k + 't"><input type="checkbox" id="' + k + 't"' + (p.tragar ? ' checked' : '') + '><span>Se atora o le cuesta tragar</span></label>' : '') + '</fieldset>';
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
    familia: function () {
      var P = S.perfil, b = val('fa-b'), n = L.leerPesos(b); if (b && !n) return toast('No entendí el presupuesto. Escribe por ejemplo 400.000.');
      P.zona = val('fa-z'); P.viaje = Math.min(180, Math.max(10, Math.round(+val('fa-v')) || 60)); P.presupuesto = n; P.tarjetas = val('fa-t'); P.partidoHora = val('fa-h');
      P.familia.forEach(function (p) {
        var k = 'fa-' + p.id + '-', kg = +val(k + 'k');
        p.nombre = val(k + 'n') || p.nombre; p.alergias = val(k + 'a'); p.gusta = val(k + 'g'); p.noGusta = val(k + 'x'); p.condiciones = val(k + 'c'); p.medicinas = val(k + 'm');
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
      return '- ' + p.tipo + ' (' + p.nombre + '), ' + base + '.' + (w ? ' Pesa ' + w.kg + ' kg.' : '') + (p.alergias ? ' ALERGIAS O PROHIBIDO, JAMÁS USAR: ' + p.alergias + '.' : '') + (p.condiciones ? ' Condiciones: ' + p.condiciones + '.' : '') + (p.medicinas ? ' Medicinas: ' + p.medicinas + '.' : '') + (p.tragar ? ' Le cuesta tragar.' : '') + (p.gusta ? ' Le gusta: ' + p.gusta + '.' : '') + (p.noGusta ? ' No le gusta: ' + p.noGusta + '.' : '');
    }).join('\n') + '\nREGLAS: un mismo plato base para los tres con ajuste para cada uno. Bajo en grasa, sal y azúcar añadida: sin fritos, cubos de caldo, embutidos ni gaseosa. Carne roja (res y cerdo sumados) máximo 3 porciones por semana; si quieren más asado, que sea de pollo sin piel. Los demás días pescado, huevo y granos. Platos con carne: máximo una hora de preparación. Económico. Nunca des dosis ni cambies medicinas; con diabetes, riñón, anticoagulante o dificultad para tragar, remite al médico. Nunca inventes precios, descuentos ni cifras nutricionales exactas.' +
      '\nLE GUSTÓ: ' + (s.si.map(function (x) { return x.plato; }).slice(-15).join('; ') || 'sin datos') + '\nRECHAZADO: ' + (s.no.map(function (x) { return x.plato; }).slice(-15).join('; ') || 'sin datos') +
      '\nCOMIDO HACE POCO: ' + (Object.keys(s.recientes).filter(function (k) { return s.recientes[k] < 7; }).slice(0, 20).join('; ') || 'sin datos') +
      (P.presupuesto ? '\nPRESUPUESTO SEMANAL: ' + pesos(P.presupuesto) + ', gastado ' + pesos(r.semana) : '');
  }
  var FORMA = '{"nombre":"","ing":[["Ingrediente",cantidad_numero,"g|ml|und","' + L.SECCIONES.join('|') + '"]],"nivel":[grasa,sal,azucar],"prot":"res|pollo|pescado|cerdo|huevo|grano|lacteo","min":30,"aj":{"mayor":"","deportista":"","adulto":""},"pasos":""}';
  function preciosTexto() {
    return Object.keys(S.precios.ing).map(function (k) { var u = S.precios.ing[k], x = u && u[0]; return x ? k + ': ' + x.n + ' ' + pesos(x.p) + (x.e ? ' ' + x.e : '') + ' en ' + x.t + (x.d ? ' (-' + x.d + '%)' : '') : ''; }).filter(Boolean).join('; ');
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
      var antes = S.menus.filter(function (x) { return x.inicio === ini; })[0], m = L.menuBase(S.platos, ini, S.perfil.familia, saber(), dias); m.origen = 'chef'; m.compra = {};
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
        var k = L.costoPlato(p, S.precios, hoy()); return { ficha: 'mostrada', costo_en_linea: k.total, ingredientes_sin_precio: k.faltan };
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
    ir: function (d) { ir(d.v); }, familia: function () { abrir('familia'); }, cerrar: cerrar, reconectar: function () { conectar(); pintar(); },
    dia: function (d) { fechaVer = L.sumar(dia(), +d.v); if (fechaVer === hoy()) fechaVer = null; pintar(); }, sem: function (d) { fechaVer = L.sumar(dia(), +d.v); pintar(); },
    quien: function (d) { quien = +d.v; pintar(); }, plato: function (d) { abrir('plato', { f: d.f || dia(), m: d.m }); },
    cambiar: function (d) { cambiar(d.f || dia(), d.m); },
    comimos: function (d) {
      var f = d.f || dia(), p = menuDia(f)[d.m], ya = S.comidas.filter(function (c) { return c.fecha === f && c.momento === d.m; })[0];
      if (f > hoy()) return toast('Ese día todavía no llega.');
      abrir('comida', ya ? { i: ya.id } : { c: { id: f + '-' + d.m, plato: p ? p.nombre : '', momento: d.m, fecha: f, nivel: p ? p.nivel : [0, 0, 0] } });
    },
    'comida-libre': function () { abrir('comida', { c: { momento: 'almuerzo', fecha: hoy() } }); }, gasto: function () { abrir('gasto', {}); },
    'ed-comida': function (d) { abrir('comida', { i: d.i }); }, 'ed-gasto': function (d) { abrir('gasto', { i: d.i }); },
    borrar: function (d) { var x = S[d.l].filter(function (y) { return y.id === d.i; })[0]; quitar(d.l, d.i); cerrar(); pintar(); toast('Borrado.', 'Deshacer', function () { poner(d.l, x); pintar(); }); },
    voto: function (d) { 
      var a = abierto.arg, y = $('dlg').scrollTop, p = a.i ? S.platos.filter(function (x) { return x.id === a.i; })[0] : menuDia(a.f)[a.m];
      if (!a.i) guardarPlato(a.f, a.m, p);                             // el voto no debe cambiar el plato que se esta mirando
      votar(p.nombre, d.p, +d.v); abrir('plato', a); $('dlg').scrollTop = y; pintar();
    },
    'pest-sem': function (d) { pestSem = d.v; pintar(); scrollTo(0, 0); }, receta: function (d) { abrir('plato', { i: d.i }); },
    'poner-hoy': function (d) { var p = S.platos.filter(function (x) { return x.id === d.i; })[0]; guardarPlato(dia(), p.momento, L.limpiarPlato(p)); cerrar(); ir('hoy'); toast(p.nombre + ' quedó en el menú.'); },
    olvidar: function (d) { var g = S.gustos.filter(function (x) { return x.id === d.i; })[0]; quitar('gustos', d.i); pintar(); toast('Olvidado.', 'Deshacer', function () { poner('gustos', g); pintar(); }); },
    pest: function (d) { pestOf = d.v; pintar(); }, cat: function (d) { filtro.cat = d.v; filtro.n = 40; pintar(); }, animal: function (d) { filtro.a = d.v; filtro.n = 40; pintar(); },
    'ver-asar': function () { pestOf = 'productos'; filtro.cat = 'Carnes de asar'; filtro.a = 'todas'; filtro.q = ''; filtro.n = 40; ir('ofertas'); }, mas: function () { filtro.n += 40; $('of-l').innerHTML = listaOfertas(); },
    'desc-nuevo': function () { abrir('descuento'); },
    'desc-si': function (d) { var x = S.descuentos.filter(function (y) { return y.id === d.i; })[0] || { id: d.i }; poner('descuentos', Object.assign({}, x, { confirmado: hoy() })); pintar(); toast('Confirmado por 60 días.'); },
    'desc-no': function (d) { var x = S.descuentos.filter(function (y) { return y.id === d.i; })[0] || { id: d.i }; poner('descuentos', Object.assign({}, x, { oculto: true })); pintar(); toast('Quitado.', 'Deshacer', function () { poner('descuentos', Object.assign({}, x, { oculto: false })); pintar(); }); },
    armar: armarSemana, buscar: function (d) { buscar(d.v); }, parar: function () { if (tareaCtl) tareaCtl.abort(); },
    copiar: function () {
      var t = L.listaMercado(menu(L.lunes(dia()))).map(function (s) { return s.seccion + '\n' + s.items.map(function (x) { var c = L.precioIng([x.nombre, x.cant, x.unidad], S.precios, hoy()); return '- ' + x.nombre + ', ' + L.cantidad(x) + (c ? ', ' + pesos(c.valor) + ' en ' + c.tienda : ''); }).join('\n'); }).join('\n\n');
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
    if (t.id === 'of-t') { filtro.tienda = t.value; $('of-l').innerHTML = listaOfertas(); } else if (t.id === 'of-o') { filtro.orden = t.value; $('of-l').innerHTML = listaOfertas(); }
    else if (t.dataset.c) { var m = menu(L.lunes(dia())); m.compra[t.dataset.c] = t.checked; poner('menus', m); }
  });
  $('dlg').addEventListener('close', function () { abierto = null; });
  addEventListener('hashchange', function () { var v = location.hash.slice(1); if (V[v] && v !== vista) ir(v); });

  /* ---------- arranque: recupera lo que estaba abierto tras una actualizacion ---------- */
  function empezar(previo) {
    previo = previo || {};
    Promise.all(['base.json', 'precios.json'].map(function (x) { return fetch(x).then(function (r) { if (!r.ok) throw new Error(x); return r.json(); }); })).then(function (r) {
      S.platos = r[0].platos; S.descBase = r[0].descuentos; S.precios = r[1];
      S.platos.forEach(function (p) { var c = L.costoPlato(p, S.precios, hoy()); if (c.total && c.faltan < 3) p.costo = Math.round(c.total); });
      vista = V[location.hash.slice(1)] ? location.hash.slice(1) : V[previo.vista] ? previo.vista : 'hoy';
      if (previo.borrador) chat.borrador = previo.borrador;
      if (Array.isArray(previo.turnos)) chat.turnos = previo.turnos;
      pintar(); capacidades(); conectar();
      if (previo.abierto && D[previo.abierto.tipo]) { var n = 0, t = setInterval(function () { if (nube.estado !== 'cargando' || n++ > 40) { clearInterval(t); abrir(previo.abierto.tipo, previo.abierto.arg, previo.valores); } }, 300); }
    }).catch(function () { $('app').innerHTML = '<div class="banda mango"><h1>Chef de la casa</h1><p>No pude cargar los platos. Vuelve a abrir la página.</p></div>'; });
  }
  var hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(function () {
    var v = {}; if (abierto) $('dlg').querySelectorAll('input,select,textarea').forEach(function (e) { if (e.id) v[e.id] = e.type === 'checkbox' ? e.checked : e.value; });
    return { vista: vista, borrador: $('chat-t') ? $('chat-t').value : chat.borrador, turnos: JSON.parse(JSON.stringify(chat.turnos.slice(-12))), abierto: abierto ? JSON.parse(JSON.stringify(abierto)) : null, valores: v };
  });
  if (hot && hot.ready) hot.ready(empezar); else empezar(hot && hot.data);
})();

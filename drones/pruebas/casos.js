const { prueba, abrir, espera, afirmar } = require("./juego.prueba.js");

// Piloto automático: maneja solo con lo que tiene una persona (inclinar el celular y las palancas)
const PILOTO = async () => {
  const T = await import("./tres.js"), R = await import("./reglas.js"), E = window.Enjambre, teclas = new Set();
  if (window.sinDibujo) E.pintor.render = () => {};
  const tecla = (c, si) => { if (teclas.has(c) !== !!si) { teclas[si ? "add" : "delete"](c); dispatchEvent(new KeyboardEvent(si ? "keydown" : "keyup", { code: c })); } };
  const z = new T.Quaternion(), q = new T.Quaternion(), e = new T.Euler(), inv = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2).invert(), g = 180 / Math.PI;
  const celular = (giro, alza, rollo) => { q.setFromEuler(e.set(alza, giro, -rollo, "YXZ")).multiply(z.setFromAxisAngle(new T.Vector3(0, 0, 1), (window.orientation ?? screen.orientation?.angle ?? 0) / g)).multiply(inv); e.setFromQuaternion(q, "YXZ"); const ev = new Event("deviceorientation"); Object.assign(ev, { alpha: e.y * g, beta: e.x * g, gamma: -e.z * g }); dispatchEvent(ev); };
  let sg = 0, sa = 0; const c = (v, m) => Math.min(m, Math.max(-m, v));
  window.piloto = { celular, meta: null, atacar: false }; if (window.conSensor !== false) celular(0, 0, 0);
  const paso = () => {
    requestAnimationFrame(paso); const j = E.partida(); if (!j || !j.pi || window.piloto.quieto) return; let m;
    if (j.juego === "batalla" && j.ronda.fase === "juego") { const r = [...E.rivales.values()].find((x) => x.caido <= 0); m = r ? r.pos.clone() : new T.Vector3(0, 0.5, -6); if (r && m.distanceTo(j.pos) < 2) m.add(new T.Vector3(1.5, 0.3, 0)); tecla("Space", true); }
    else { // sigue la pista, esquiva la barrera por el lado libre y pasa sobre el láser
      const i = j.aros % 10, a = j.pi.aros[i], ce = new T.Vector3(...R.centroAro(j.pi, i, j.ronda.seg + 0.2)), t = new T.Vector3(...a.t), falta = j.pos.clone().sub(ce).dot(t);
      m = ce.clone().addScaledVector(t, falta > -0.7 ? 0.5 : -0.35); if (falta > 0.1) m = ce.clone().addScaledVector(t, -0.5);
      for (const tr of j.pi.trampas) { if (tr.antesDe !== i) continue; const p = new T.Vector3(...tr.p), d = j.pos.clone().sub(p), al = d.dot(new T.Vector3(...tr.t)); if (d.length() > 1.6 || al > 0.12) continue; if (tr.tipo === "barrera") { const an = R.anguloBarrera(tr, j.ronda.seg + Math.max(0.05, -al / Math.max(1, j.vel.length()))); m = p.clone().addScaledVector(new T.Vector3(...tr.lado), -Math.cos(an) * 0.65).addScaledVector(new T.Vector3(...tr.alto), -Math.sin(an) * 0.65).addScaledVector(new T.Vector3(...tr.t), 0.3); } if (tr.tipo === "laser") m = p.clone().addScaledVector(new T.Vector3(...tr.alto), 0.55).addScaledVector(new T.Vector3(...tr.t), 0.3); }
    }
    const d = m.clone().sub(j.pos), v = E.preferencias.vista, u = j.esquema, dir = Math.atan2(-d.x, -d.z), dg = Math.atan2(Math.sin(dir - j.giro), Math.cos(dir - j.giro)), al = Math.atan2(d.y, Math.hypot(d.x, d.z));
    if (u === "apuntar" && v === "lugar") { const aj = j.ajuste ?? 0; celular(Math.atan2(-m.x, -m.z) - aj, Math.asin(c(m.y / m.length(), 1)), 0); const l = m.length() - j.lejos; tecla("KeyW", false); tecla("ArrowUp", l > 0.12); tecla("ArrowDown", l < -0.12); }
    else if (u === "palancas") {
      const ref = v === "lugar" ? Math.atan2(-new T.Vector3(0, 0, -1).applyQuaternion(E.mirada.q).x, -new T.Vector3(0, 0, -1).applyQuaternion(E.mirada.q).z) : v === "arriba" ? 0 : j.giro, r = d.clone().applyAxisAngle(new T.Vector3(0, 1, 0), -ref);
      if (v === "lugar" || v === "arriba") { tecla("KeyD", r.x > 0.08); tecla("KeyA", r.x < -0.08); tecla("KeyW", r.z < -0.08); tecla("KeyS", r.z > 0.08); } else { tecla("ArrowRight", dg < -0.12); tecla("ArrowLeft", dg > 0.12); tecla("KeyW", Math.abs(dg) < 0.9); }
      tecla("ArrowUp", d.y > 0.1); tecla("ArrowDown", d.y < -0.1);
    } else { sg = c(dg * 0.9, 0.62); sa = c(al * 0.75, 0.66); const s = E.sensor; if (u === "volante") celular(s.giro0, s.alza0 + sa, -c(dg * 1.1, 0.75)); else celular(s.giro0 + sg, s.alza0 + sa, 0); tecla("ArrowDown", Math.abs(dg) > 0.9); }
  };
  const av = document.querySelector("#aviso"); window.golpes = []; new MutationObserver(() => { if (/Choc|láser|barrera|fuera/.test(av.textContent)) golpes.push(E.partida()?.aros + ":" + av.textContent.split(".")[0]); }).observe(av, { childList: true });
  paso();
};
const dato = (p) => p.evaluate(() => { const j = Enjambre.partida(); return j && { fase: j.ronda.fase, n: j.ronda.n, seg: j.ronda.seg, aros: j.aros, meta: j.meta, fuera: j.fuera, puntos: j.puntos, escudos: j.escudos, juego: j.juego, amb: j.ambiente, t0: j.t0, sem: j.sem, vista: Enjambre.preferencias.vista, esq: j.esquema, rivales: [...Enjambre.rivales.values()].map((r) => ({ n: r.d.nombre, a: r.aros, p: r.puntos, f: r.fuera, m: r.meta })) }; });

prueba("arranque y taller", async () => {
  const p = await abrir({ garaje: { tuercas: 900 } }); await espera(500); await p.foto("taller-estilo");
  for (const t of ["mejoras", "turbos", "armas", "modulos"]) { await p.click("#p-" + t); await espera(150); await p.foto("taller-" + t); }
  await p.click('[data-k="modulo"][data-i="0"]'); await p.click('[data-k="modulo"][data-i="1"]'); await p.click('[data-k="modulo"][data-i="4"]');
  afirmar(await p.locator('#panel button:has-text("Sin espacio")').count() === 1, "el tercer módulo debía quedar sin espacio");
  await p.click('[data-a="modulo"][data-i="0"]'); await p.click("#p-armas"); await p.click('[data-k="arma"][data-i="3"]'); await p.click("#p-mejoras");
  await p.click('[data-k="punto"]'); for (let i = 0; i < 6; i++) { const b = p.locator('[data-k="motor"][data-i="1"]'); if (await b.isEnabled()) await b.click(); }
  await p.fill("#nombre", "<img src=x onerror=alert(1)>"); await p.click("#p-estilo"); await p.click('[data-k="tamano"][data-i="0"]'); await p.click('[data-k="forma"][data-i="3"]');
  const antes = await p.evaluate(() => [localStorage["enjambre.diseno"], localStorage["enjambre.garaje"]]); await p.reload(); await p.waitForFunction(() => window.Enjambre);
  const g = JSON.parse(antes[1]), d = JSON.parse(antes[0]); afirmar(g.tuercas === 900 - 90 - 120 - 110 - 200 - 60, "tuercas mal: " + g.tuercas); afirmar(d.arma === 3 && d.modulos.join() === "1" && d.forma === 3 && d.tamano === 0, "diseño mal " + antes[0]); afirmar(d.motor + d.bateria + d.agilidad <= g.puntos, "puntos de más");
  await p.click("#azar"); afirmar(await p.evaluate(() => JSON.parse(localStorage["enjambre.diseno"]).arma) === 3, "al recargar se perdió el arma"); await p.volar(); await espera(400); afirmar(await p.locator("#vuelo img").count() === 0, "el nombre se metió como código");
});
prueba("práctica de la primera vez", async () => {
  const p = await abrir({ prefs: { practica: false }, sensores: true }); await p.evaluate(() => { window.sinDibujo = false; }); await p.volar(); await espera(300); await p.foto("practica");
  await p.evaluate(PILOTO); await p.waitForFunction(() => Enjambre.partida().practica === 3, null, { timeout: 40000 }); await p.locator("#turbo").dispatchEvent("pointerdown"); await p.waitForFunction(() => !Enjambre.partida().practica, null, { timeout: 15000 }); await p.locator("#turbo").dispatchEvent("pointerup");
  afirmar((await dato(p)).fase === "listos", "tras la práctica debía empezar la cuenta");
});
prueba("fotos de ambientes", async () => {
  const p = await abrir(); await p.volar(); for (let a = 6; a >= 0; a--) { if (a < 6) { await p.evaluate((n) => { document.querySelector("#aj-salir").click(); Enjambre.preferencias.ambiente = n; }, a); await p.volar(); } await p.empezar(); await espera(1500); await p.foto("amb-" + a); }
  console.log("  ", JSON.stringify(await p.evaluate(() => ({ ll: Enjambre.pintor.info.render.calls, tri: Enjambre.pintor.info.render.triangles }))));
});
for (const [vista, control] of [["lugar", "apuntar"], ["lugar", "palancas"], ["lugar", "volante"], ["persecucion", "apuntar"], ["persecucion", "palancas"], ["persecucion", "volante"], ["dron", "apuntar"], ["dron", "palancas"], ["dron", "volante"], ["arriba", "apuntar"], ["arriba", "palancas"], ["arriba", "volante"]])
  prueba(`carrera completa ${vista} ${control}`, async () => {
    const p = await abrir({ prefs: { control }, sensores: true }); await p.evaluate(() => { window.sinDibujo = true; }); await p.volar(); await p.evaluate((v) => Enjambre.vista(v), vista); await p.evaluate(PILOTO); await p.empezar();
    let r; for (let i = 0; i < 95; i++) { await espera(1000); r = await dato(p); if (r.meta || r.fuera || r.fase === "podio") break; }
    console.log("  ", await p.evaluate(() => (window.golpes || []).join(", ")), `aros ${r.aros} meta ${r.meta.toFixed(1)} escudos ${r.escudos} | rivales`, r.rivales.map((x) => `${x.a}/${x.m ? x.m.toFixed(0) : x.f ? "fuera" : "-"}`).join(" ")); afirmar(r.esq === control, "esquema " + r.esq); afirmar(r.aros >= 12, "el piloto casi no avanza");
  });
const TOQUE = async (p) => { const c = await p.context().newCDPSession(p); return (type, pts) => c.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) }); };

prueba("toques con dos pulgares", async () => {
  const p = await abrir({ prefs: { control: "palancas", juego: "batalla" } }); await p.volar(); await p.empezar(); const t = await TOQUE(p), m = () => p.evaluate(() => JSON.parse(JSON.stringify(Enjambre.mando)));
  await t("touchStart", [[1, 120, 230]]); await t("touchMove", [[1, 120, 160]]); await t("touchStart", [[1, 120, 160], [2, 760, 230]]); await t("touchMove", [[1, 120, 160], [2, 830, 230]]); await espera(120); let x = await m(); await p.foto("dos-pulgares");
  afirmar(x.izq.y > 0.8 && x.der.x > 0.8, "las dos palancas a la vez: " + JSON.stringify(x)); await t("touchMove", [[1, 400, 60], [2, 830, 230]]); await espera(80); x = await m(); afirmar(x.izq.x > 0.5 && x.izq.y > 0.15, "salirse de la palanca debe seguir mandando"); await t("touchEnd", []); await espera(100); x = await m(); afirmar(!x.izq.x && !x.izq.y && !x.der.x && !x.der.y, "al soltar debe volver al centro");
  const antes = await p.evaluate(() => Enjambre.partida().tiro[0]), b = await p.locator("#pulso").boundingBox(); await t("touchStart", [[1, b.x + b.width / 2, b.y + b.height / 2]]); await espera(900); await t("touchEnd", []); afirmar(await p.evaluate(() => Enjambre.partida().tiro[0]) >= antes + 2, "mantener el botón debe disparar seguido");
  await p.tap("#vista"); await espera(100); afirmar(await p.evaluate(() => Enjambre.preferencias.vista) === "dron", "el botón Vista no cambió"); await p.evaluate(() => { Enjambre.preferencias.zurdo = true; Enjambre.vista("persecucion"); }); await espera(100); await p.foto("zurdo");
  // En todos los tamaños y modos, ningún botón tapa a otro
  for (const [w, h] of [[852, 393], [852, 340], [734, 300], [393, 760], [667, 330]]) for (const control of ["apuntar", "palancas", "volante"]) for (const juego of ["carrera", "batalla"]) for (const zurdo of [false, true]) {
    await p.setViewportSize({ width: w, height: h }); const e = await p.evaluate(([c, ju, z]) => { const v = document.querySelector("#vuelo"); v.className = `${c} ${ju} v-lugar${z ? " zurdo" : ""}`; const q = ["#turbo", "#pulso", "#base-izq", "#base-der", "#centrar", "#pausa", "#vista", ".marcador"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, r.left, r.top, r.right, r.bottom]; }).filter((r) => r[3] > r[1]); const mal = []; for (const a of q) { if (a[1] < 0 || a[2] < 0 || a[3] > innerWidth + 1 || a[4] > innerHeight + 1) mal.push(a[0] + " fuera"); for (const b of q) if (a[0] < b[0] && a[1] < b[3] - 3 && b[1] < a[3] - 3 && a[2] < b[4] - 3 && b[2] < a[4] - 3) { const redondos = !/marcador|centrar/.test(a[0] + b[0]); if (!redondos || Math.hypot((a[1] + a[3] - b[1] - b[3]) / 2, (a[2] + a[4] - b[2] - b[4]) / 2) < (a[3] - a[1] + b[3] - b[1]) / 2 - 2) mal.push(a[0] + b[0]); } } return mal; }, [control, juego, zurdo]); afirmar(!e.length, `${w}x${h} ${control} ${juego} ${zurdo ? "zurdo" : ""}: ${e.join(", ")}`);
  }
});
prueba("trampas, tres choques y fuera", async () => {
  const p = await abrir(); await p.volar(); await p.empezar(); await p.waitForFunction(() => Enjambre.partida().ronda.fase === "juego");
  const r = await p.evaluate(async () => { const j = Enjambre.partida(), T = [], poner = (q) => { j.pos.fromArray(q); j.vel.set(0, 0, 0); j.salvo = 0; }, ver = async (tipo) => { const t = j.pi.trampas.find((x) => x.tipo === tipo); for (let i = 0; i < 200; i++) { poner(t.p); await new Promise(requestAnimationFrame); if (j.escudos < ver.antes || j.fuera) break; } T.push([tipo, j.escudos, j.fuera]); ver.antes = j.escudos; }; ver.antes = j.escudos;
    const im = j.pi.trampas.find((x) => x.tipo === "impulsor"); for (let i = 0; i < 40 && !j.impulso; i++) { poner(im.p.map((v, k) => v - im.t[k] * 0.1)); j.vel.fromArray(im.t.map((v) => v * 9)); await new Promise(requestAnimationFrame); } const imp = j.impulso; await ver("laser"); await ver("barrera"); const o = j.pi.obst[0]; for (let i = 0; i < 60 && !j.fuera; i++) { poner([o.p[0] + o.r + 0.2, o.p[1], o.p[2]]); j.vel.set(-6, 0, 0); await new Promise(requestAnimationFrame); } return { T, imp, fuera: j.fuera, escudos: j.escudos }; });
  console.log("  ", JSON.stringify(r)); afirmar(r.imp > 0, "el impulsor no impulsa"); afirmar(r.T[0][1] === 2 && r.T[1][1] === 1, "láser o barrera no quitan escudo"); afirmar(r.fuera, "al tercer choque debía quedar fuera"); await p.waitForFunction(() => Enjambre.partida().ronda.fase === "podio", null, { timeout: 9000 }); await p.foto("podio"); afirmar(await p.locator("#podio-lista li").count() === 3, "podio incompleto");
});
for (let arma = 0; arma < 5; arma++) prueba(`batalla con arma ${arma}`, async () => {
  const p = await abrir({ prefs: { juego: "batalla", ambiente: 6 }, garaje: { tuercas: 0, armas: [0, 1, 2, 3, 4] }, sensores: true }); await p.evaluate((a) => { localStorage["enjambre.diseno"] = JSON.stringify({ arma: a, bateria: 4 }); }, arma); await p.reload(); await p.waitForFunction(() => window.Enjambre); await p.volar(); await p.evaluate(PILOTO); await p.empezar();
  for (let i = 0; i < 30; i++) { await espera(1000); if (i === 2 || i === 5) await p.foto(`batalla-${arma}-${i}`); if ((await dato(p)).puntos >= 25) break; } const r = await dato(p); console.log("  ", `puntos ${r.puntos} escudos ${r.escudos} rivales ${r.rivales.map((x) => x.p)}`); afirmar(r.puntos > 0, "el arma nunca acertó");
  const e = await p.evaluate(async (a) => { const j = Enjambre.partida(); j.caido = 0; j.salvo = 0; j.preso = 0; j.escudos = 3; const n = j.golpe[0]; Enjambre.alDar({ id: "yo" }, "bot0", a); return { esc: j.escudos, preso: j.preso, n: j.golpe[0] - n }; }, arma); afirmar(e.n === 1 && (arma === 2 ? e.preso > 0 && e.esc === 3 : e.esc === 2), "golpe recibido mal " + JSON.stringify(e));
  afirmar(await p.evaluate(() => Enjambre.armas.vivos.length < 30), "se acumulan disparos");
});
prueba("permiso negado y sala no disponible", async () => {
  let p = await abrir({ camara: false, sala: false }); await p.click("#a-volar"); await p.click("#con-camara"); await p.waitForFunction(() => document.querySelector("#problema").textContent.includes("Safari")); await p.foto("sin-permiso"); afirmar(!(await dato(p)), "no debía empezar");
  await p.locator('label:has(input[value="online"])').click(); await p.click("#sin-camara"); await p.waitForFunction(() => document.querySelector("#problema").textContent.includes("online no está disponible")); afirmar(await p.locator("#sin-camara").isEnabled(), "botón trabado"); await p.locator('label:has(input[value="solo"])').click(); await p.click("#sin-camara"); await p.waitForFunction(() => Enjambre.partida());
});
prueba("cámara, vistas seguidas y memoria", async () => {
  const p = await abrir({ sensores: true }); await p.volar(true); await p.waitForFunction(() => document.querySelector("#video").videoWidth > 0); await p.empezar(); await espera(1200); await p.foto("camara"); afirmar(await p.locator("#video").isVisible(), "no se ve la cámara");
  await p.evaluate(async () => { const V = ["persecucion", "dron", "arriba", "lugar"]; for (let i = 0; i < 40; i++) { Enjambre.vista(V[i % 4]); await new Promise(requestAnimationFrame); } }); afirmar(await p.locator("#video").isVisible() && await p.evaluate(() => document.querySelector("#video").srcObject.active && Enjambre.partida().pos.toArray().every(Number.isFinite)), "se perdió la cámara o la posición");
  for (const v of ["persecucion", "dron", "arriba"]) { await p.evaluate((x) => Enjambre.vista(x), v); await espera(700); await p.foto("vista-" + v); } const pista = await p.evaluate(() => { window.guardada = document.querySelector("#video").srcObject; document.querySelector("#aj-salir").click(); return window.guardada.getTracks().every((t) => t.readyState === "ended"); }); afirmar(pista, "la cámara quedó encendida al salir");
  const mem = []; for (let i = 0; i < 10; i++) { await p.volar(); await espera(150); await p.evaluate(() => document.querySelector("#aj-salir").click()); await espera(60); mem.push(await p.evaluate(() => [Enjambre.pintor.info.memory.geometries, Enjambre.pintor.info.memory.textures, Enjambre.mundo.children.length, document.querySelectorAll("#etiquetas span").length].join("/"))); } console.log("  ", mem.join(" ")); const n = (s, i) => +s.split("/")[i]; for (let i = 0; i < 4; i++) afirmar(n(mem[9], i) <= n(mem[2], i) + 1, "la memoria crece: " + mem.join(" "));
});
prueba("pausa y girar el celular", async () => {
  const p = await abrir({ sensores: true }); await p.volar(); await p.empezar(); await espera(500); await p.tap("#pausa"); await espera(100); const a = await dato(p); await p.foto("pausa"); await espera(1500); await p.locator('label:has(input[name="aj-ayuda"][value="2"])').click(); await p.click("#aj-seguir"); await espera(100); const b = await dato(p); afirmar(b.seg - a.seg < 0.5, `la pausa no detuvo el reloj ${a.seg} ${b.seg}`); afirmar(await p.evaluate(() => Enjambre.preferencias.ayuda) === 2, "no guardó la ayuda");
  await p.setViewportSize({ width: 393, height: 760 }); await espera(200); afirmar(await p.locator("#girar").isVisible(), "falta el aviso de girar"); await p.foto("girar"); await p.click("#seguir-asi"); await espera(300); await p.foto("vertical"); await p.setViewportSize({ width: 852, height: 340 }); await espera(200); afirmar(!(await p.locator("#girar").isVisible()), "el aviso no se quita");
});
prueba("control Bluetooth", async () => {
  const p = await abrir({ prefs: { control: "apuntar", juego: "batalla" }, sensores: true }); await p.volar(); await p.empezar(); await p.evaluate(() => { const b = Array.from({ length: 17 }, () => ({ pressed: false })); window.pad = { connected: true, axes: [0, 0, 1, -1], buttons: b }; navigator.getGamepads = () => [window.pad]; }); await espera(300); const r = await dato(p); afirmar(r.esq === "palancas", "el control debía mandar"); await p.evaluate(() => { window.pad.buttons[3].pressed = true; }); await espera(200); afirmar(await p.evaluate(() => Enjambre.preferencias.vista) === "dron", "el botón de vista del control no sirve");
});
prueba("online tres jugadores", async () => {
  const a = await abrir({ prefs: { modo: "online", juego: "batalla", ambiente: 2, sala: "Parche 1" }, sensores: true }); await a.fill("#nombre", "Ana"); await a.volar(); await espera(1200); const cx = a.context();
  const b = await abrir({ contexto: cx, sensores: true }); await b.evaluate(() => { Object.assign(Enjambre.preferencias, { modo: "online", juego: "carrera", ambiente: 0, sala: "parche1" }); }); await b.fill("#nombre", "Beto"); await b.volar(); await espera(900);
  let x = await dato(a), y = await dato(b); afirmar(x.t0 === y.t0 && x.sem === y.sem && y.juego === "batalla" && y.amb === 2, `no quedaron en la misma partida ${JSON.stringify([x, y])}`); afirmar(x.rivales[0].n === "Beto" && y.rivales[0].n === "Ana", "no se ven");
  // misma hora de inicio para las dos y Ana le dispara a Beto
  await a.evaluate(() => { Enjambre.partida().t0 -= 0; }); await a.waitForFunction(() => Enjambre.partida().ronda.fase === "juego", null, { timeout: 8000 }); await b.evaluate(() => { const j = Enjambre.partida(); window.fijo = setInterval(() => { j.pos.set(0, 0.6, -5); j.vel.set(0, 0, 0); j.lejos = 5; }, 5); }); await a.evaluate(() => { const j = Enjambre.partida(); j.r.escudos = 3; window.fijo = setInterval(() => { j.pos.set(0, 0.6, -3); j.vel.set(0, 0, 0); j.giro = 0; j.lejos = 3; }, 5); Enjambre.vista("persecucion"); }); await espera(1800); await a.evaluate(() => dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }))); await espera(5000); await a.foto("online"); await a.evaluate(() => dispatchEvent(new KeyboardEvent("keyup", { code: "Space" }))); await espera(600);
  x = await dato(a); y = await dato(b); console.log("  ", `Ana ${x.puntos}, vista por Beto ${y.rivales[0].p}; escudos de Beto ${y.escudos}`); afirmar(x.puntos >= 15, "Ana no recibió puntos por sus aciertos"); afirmar(x.puntos === y.rivales[0].p, "los puntajes no coinciden");
  const c = await abrir({ contexto: cx }); await c.evaluate(() => { Object.assign(Enjambre.preferencias, { modo: "online", sala: "parche1" }); }); await c.volar(); await espera(900); afirmar((await dato(c)).rivales.length === 2 && (await dato(a)).rivales.length === 2, "el tercero no ve a todos"); await b.evaluate(() => document.querySelector("#aj-salir").click()); await espera(500); afirmar((await dato(a)).rivales.length === 1, "quien sale debe desaparecer"); await c.close(); await espera(8200); afirmar((await dato(a)).rivales.length === 0, "cerrar la página debe sacarlo");
});
prueba("salto y tamaños", async () => {
  const p = await abrir({ garaje: { tuercas: 0, turbos: [0, 3] } }); await p.evaluate(() => { localStorage["enjambre.diseno"] = JSON.stringify({ turbo: 3, tamano: 2 }); }); await p.reload(); await p.waitForFunction(() => window.Enjambre); await p.volar(); await p.empezar(); await p.waitForFunction(() => Enjambre.partida().ronda.fase === "juego"); const r = await p.evaluate(() => { const j = Enjambre.partida(), a = j.pos.clone(), e = j.energia; dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftLeft" })); return [a.distanceTo(j.pos), e - j.energia, j.r.escudos]; }); afirmar(r[0] > 1.5 && r[1] === 28 && r[2] === 4, "salto o tamaño mal " + r);
});
prueba("horizonte derecho en cualquier giro", async () => {
  const p = await abrir({ sensores: true }); await p.volar(); for (const [a, b, c] of [[0, 90, 0], [40, 0.01, -90], [40, 0.01, 90], [200, 70, 0]]) { await p.evaluate(() => document.querySelector("#centrar").click()); await p.sensar(a, b, c); await p.sensar(a, b, c); const r = await p.evaluate(() => { const q = Enjambre.sensor.cruda, x = 2 * (q.x * q.y + q.z * q.w), y = 1 - 2 * (q.x * q.x + q.z * q.z); return [x, y]; }); afirmar(Math.abs(r[0]) < 0.05 && r[1] > 0.3, `horizonte torcido con ${[a, b, c]}: ${r}`); }
});
prueba("trabajo por cuadro", async () => {
  const p = await abrir({ prefs: { juego: "batalla" }, sensores: true }); await p.evaluate(() => { window.sinDibujo = true; }); await p.volar(); await p.evaluate(PILOTO); await p.empezar(); const c = await p.context().newCDPSession(p); await c.send("Emulation.setCPUThrottlingRate", { rate: 4 }); await c.send("Performance.enable"); const m = async () => Object.fromEntries((await c.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  const a = await m(), f0 = await p.evaluate(() => { window.cuadros = 0; const f = () => { cuadros++; requestAnimationFrame(f); }; f(); return 0; }); await espera(6000); const b = await m(), n = await p.evaluate(() => cuadros) - f0, ms = (b.TaskDuration - a.TaskDuration) / n * 1000; console.log("  ", `${ms.toFixed(1)} ms por cuadro sin dibujar, ${(n / 6).toFixed(0)} cuadros por segundo`); afirmar(ms < 14, "demasiado trabajo por cuadro");
});

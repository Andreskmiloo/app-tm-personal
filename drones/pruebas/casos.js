const { prueba, abrir, espera, afirmar } = require("./juego.prueba.js");

// Piloto automático: maneja solo con lo que tiene una persona (inclinar el celular y las palancas)
const PILOTO = async () => {
  const T = await import("./tres.js"), R = await import("./reglas.js"), E = window.Enjambre, teclas = new Set();
  if (window.sinDibujo) E.pintor.render = () => {};
  const tecla = (c, si) => { if (teclas.has(c) !== !!si) { teclas[si ? "add" : "delete"](c); dispatchEvent(new KeyboardEvent(si ? "keydown" : "keyup", { code: c })); } };
  const q = new T.Quaternion(), e = new T.Euler(), inv = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2).invert(), g = 180 / Math.PI;
  const celular = (giro, alza, rollo) => { q.setFromEuler(e.set(alza, giro, -rollo, "YXZ")).multiply(inv); e.setFromQuaternion(q, "YXZ"); const ev = new Event("deviceorientation"); Object.assign(ev, { alpha: e.y * g, beta: e.x * g, gamma: -e.z * g }); dispatchEvent(ev); };
  let sg = 0, sa = 0; const c = (v, m) => Math.min(m, Math.max(-m, v));
  window.piloto = { celular, meta: null, atacar: false }; if (window.conSensor !== false) celular(0, 0, 0);
  const paso = () => {
    requestAnimationFrame(paso); const j = E.partida(); if (!j || !j.pi || window.piloto.quieto) return; let m;
    if (j.juego === "batalla" && j.ronda.fase === "juego") { const r = [...E.rivales.values()].find((x) => x.caido <= 0); m = r ? r.pos.clone() : new T.Vector3(0, 0.5, -6); if (r && m.distanceTo(j.pos) < 2) m.add(new T.Vector3(1.5, 0.3, 0)); tecla("Space", true); }
    else { // sigue la pista, esquiva la barrera por el lado libre y pasa sobre el láser
      const i = j.aros % 10, a = j.pi.aros[i], ce = new T.Vector3(...R.centroAro(j.pi, i, j.ronda.seg + 0.2)), t = new T.Vector3(...a.t), falta = j.pos.clone().sub(ce).dot(t);
      m = ce.clone().addScaledVector(t, falta > -0.7 ? 0.5 : -0.35); if (falta > 0.1) m = ce.clone().addScaledVector(t, -0.9);
      for (const tr of j.pi.trampas) { const p = new T.Vector3(...tr.p), d = j.pos.clone().sub(p), al = d.dot(new T.Vector3(...tr.t)); if (d.length() > 1.6 || al > 0.12) continue; if (tr.tipo === "barrera") { const an = R.anguloBarrera(tr, j.ronda.seg + Math.max(0.05, -al / Math.max(1, j.vel.length()))); m = p.clone().addScaledVector(new T.Vector3(...tr.lado), -Math.cos(an) * 0.65).addScaledVector(new T.Vector3(...tr.alto), -Math.sin(an) * 0.65).addScaledVector(new T.Vector3(...tr.t), 0.3); } if (tr.tipo === "laser") m = p.clone().addScaledVector(new T.Vector3(...tr.alto), 0.55).addScaledVector(new T.Vector3(...tr.t), 0.3); }
    }
    const d = m.clone().sub(j.pos), v = E.preferencias.vista, u = j.esquema, dir = Math.atan2(-d.x, -d.z), dg = Math.atan2(Math.sin(dir - j.giro), Math.cos(dir - j.giro)), al = Math.atan2(d.y, Math.hypot(d.x, d.z));
    if (u === "apuntar" && v === "lugar") { const aj = j.ajuste ?? 0; celular(Math.atan2(-m.x, -m.z) - aj, Math.asin(c(m.y / m.length(), 1)), 0); const l = m.length() - j.lejos; tecla("KeyW", false); tecla("ArrowUp", l > 0.12); tecla("ArrowDown", l < -0.12); }
    else if (u === "palancas") {
      const ref = v === "lugar" ? Math.atan2(-new T.Vector3(0, 0, -1).applyQuaternion(E.mirada.q).x, -new T.Vector3(0, 0, -1).applyQuaternion(E.mirada.q).z) : v === "arriba" ? 0 : j.giro, r = d.clone().applyAxisAngle(new T.Vector3(0, 1, 0), -ref);
      if (v === "lugar" || v === "arriba") { tecla("KeyD", r.x > 0.08); tecla("KeyA", r.x < -0.08); tecla("KeyW", r.z < -0.08); tecla("KeyS", r.z > 0.08); } else { tecla("ArrowRight", dg < -0.12); tecla("ArrowLeft", dg > 0.12); tecla("KeyW", Math.abs(dg) < 0.9); }
      tecla("ArrowUp", d.y > 0.1); tecla("ArrowDown", d.y < -0.1);
    } else { sg = c(dg * 0.9, 0.62); sa = c(al * 0.75, 0.66); const s = E.sensor; if (u === "volante") celular(s.giro0, s.alza0 + sa, -c(dg * 1.1, 0.75)); else celular(s.giro0 + sg, s.alza0 + sa, 0); tecla("ArrowDown", Math.abs(dg) > 0.9); }
  };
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
for (const [vista, control] of [["lugar", "apuntar"], ["lugar", "palancas"], ["lugar", "volante"], ["persecucion", "apuntar"], ["persecucion", "palancas"], ["persecucion", "volante"], ["dron", "apuntar"], ["dron", "palancas"], ["dron", "volante"], ["arriba", "apuntar"], ["arriba", "palancas"], ["arriba", "volante"]])
  prueba(`carrera completa ${vista} ${control}`, async () => {
    const p = await abrir({ prefs: { control }, sensores: true }); await p.evaluate(() => { window.sinDibujo = true; }); await p.volar(); await p.evaluate((v) => Enjambre.vista(v), vista); await p.evaluate(PILOTO); await p.empezar();
    let r; for (let i = 0; i < 95; i++) { await espera(1000); r = await dato(p); if (r.meta || r.fuera || r.fase === "podio") break; }
    console.log("  ", `aros ${r.aros} meta ${r.meta.toFixed(1)} escudos ${r.escudos} | rivales`, r.rivales.map((x) => `${x.a}/${x.m ? x.m.toFixed(0) : x.f ? "fuera" : "-"}`).join(" ")); afirmar(r.esq === control, "esquema " + r.esq); afirmar(r.aros >= 12, "el piloto casi no avanza");
  });

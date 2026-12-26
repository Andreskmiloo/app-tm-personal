// Prueba el juego en Chromium con tamaño de iPhone 15 Pro, cámara y sensores simulados y una sala en vivo de mentira.
// node drones/pruebas/juego.prueba.js [filtro] [carpeta-para-capturas]
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");
const { chromium } = require("playwright");
const raiz = path.join(__dirname, ".."), filtro = process.argv[2] || "", capturas = process.argv[3];
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const servidor = http.createServer((q, r) => { const f = path.join(raiz, q.url === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0])); if (!f.startsWith(raiz) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "text/plain" }).end(fs.readFileSync(f)); });

// Sala en vivo simulada entre pestañas
const SALA = () => {
  const canal = new BroadcastChannel("sala"), yo = Math.random().toString(36).slice(2), salas = new Map();
  canal.onmessage = ({ data: m }) => { const s = salas.get(m.sala); if (!s || m.id === yo) return; if (m.fin) s.gente.delete(m.id); else { if (!s.gente.has(m.id) || m.hola) setTimeout(() => s.decir(), 5); s.gente.set(m.id, m.p); } s.avisar(); };
  const unir = async (sala) => {
    const s = { gente: new Map(), mio: {}, oyentes: new Set(), decir(hola) { canal.postMessage({ sala, id: yo, p: s.mio, hola }); }, avisar() { const peers = [{ peer: yo, sameTab: true, kind: "viewer", presence: s.mio }, ...[...s.gente].map(([peer, presence]) => ({ peer, sameTab: false, kind: "viewer", presence }))]; s.oyentes.forEach((f) => f({ peers })); } };
    salas.set(sala, s); s.decir(true);
    return { onPeers(f) { s.oyentes.add(f); setTimeout(() => s.avisar(), 0); return () => s.oyentes.delete(f); }, async presence(p) { s.mio = JSON.parse(JSON.stringify({ ...s.mio, ...p })); if (JSON.stringify(s.mio).length > 4096) throw new Error("grande"); s.decir(); }, async leave() { canal.postMessage({ sala, id: yo, fin: true }); salas.delete(sala); } };
  };
  addEventListener("pagehide", () => { for (const sala of salas.keys()) canal.postMessage({ sala, id: yo, fin: true }); });
  window.claude = { use: async (n) => (n === "room" ? { join: unir } : null) };
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const afirmar = (x, t) => { if (!x) throw new Error(t); };
let nav, bien = 0; const fallas = [], errores = [];
const libs = new Map(); // three.js y letras: se bajan con curl, que sí conoce el proxy de esta máquina
async function abrir({ ancho = 852, alto = 340, camara = true, sala = true, prefs = {}, garaje, contexto, sensores = false } = {}) {
  const cx = contexto ?? await nav.newContext({ viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, permissions: camara ? ["camera"] : [] });
  if (!contexto) {
    await cx.route(/^https:/, (r) => { const u = r.request().url(); try { if (!libs.has(u)) libs.set(u, execFileSync("curl", ["-sfL", "--max-time", "30", "-A", "Mozilla/5.0 Chrome/140", u], { maxBuffer: 1e8 })); return r.fulfill({ body: libs.get(u), headers: { "content-type": /\.js/.test(u) ? "text/javascript" : /css2/.test(u) ? "text/css" : "font/woff2", "access-control-allow-origin": "*" } }); } catch { return r.abort(); } });
    if (sala) await cx.addInitScript(SALA);
    if (!camara) await cx.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("no", "NotAllowedError"); }; });
  }
  const p = await cx.newPage(); p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errores.push(e.stack || String(e))); p.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) errores.push(m.text()); });
  await p.addInitScript(([pr, g]) => { if (sessionStorage.sembrado) return; sessionStorage.sembrado = 1; localStorage.setItem("enjambre.preferencias", JSON.stringify({ version: 2, practica: true, sonido: false, ...pr })); if (g) localStorage.setItem("enjambre.garaje", JSON.stringify(g)); }, [prefs, garaje]);
  await p.goto(`http://127.0.0.1:${servidor.address().port}/`); await p.waitForFunction(() => window.Enjambre);
  p.sensar = (alpha, beta, gamma = 0) => p.evaluate(([a, b, c]) => { const e = new Event("deviceorientation"); Object.assign(e, { alpha: a, beta: b, gamma: c }); dispatchEvent(e); }, [alpha, beta, gamma]);
  p.volar = async (con = false) => { await p.click("#a-volar"); await p.click(con ? "#con-camara" : "#sin-camara"); await p.waitForFunction(() => Enjambre.partida() && !document.querySelector("#vuelo").hidden); if (sensores) await p.sensar(0, 90, 0); };
  p.foto = async (n) => { if (capturas) await p.screenshot({ path: path.join(capturas, n + ".png") }); };
  p.empezar = () => p.evaluate(() => { const j = Enjambre.partida(); j.t0 = Date.now() - 4000 - (j.ronda.n > 0 ? j.ronda.n * 106000 : 0); });
  return p;
}
const pruebas = [];
const prueba = (n, f) => pruebas.push([n, f]);
module.exports = { prueba, abrir, espera, afirmar };
require("./casos.js");
(async () => {
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  nav = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  for (const [n, f] of pruebas) {
    if (filtro && !n.includes(filtro)) continue; const antes = errores.length, t = Date.now();
    try { await f(); if (errores.length > antes) throw new Error("errores en la consola: " + errores.slice(antes, antes + 3).join(" | ")); bien++; console.log(`bien: ${n} (${((Date.now() - t) / 1000).toFixed(0)} s)`); } catch (e) { fallas.push(n); console.log(`FALLA: ${n}\n   ${String(e.stack || e).slice(0, 900)}\n   ${errores.slice(antes, antes + 3).join("\n   ").slice(0, 700)}`); }
    for (const c of nav.contexts()) await c.close();
  }
  await nav.close(); servidor.close(); console.log(`${bien} bien, ${fallas.length} con falla`); process.exit(fallas.length ? 1 : 0);
})();

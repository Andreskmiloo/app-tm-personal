// Sonidos hechos al vuelo, sin archivos. En iPhone el audio solo arranca dentro de un toque.
let ctx = null, todo = null, zumba = null, vol = null;
export function encender(si) {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  if (!ctx) {
    ctx = new A(); todo = ctx.createGain(); todo.connect(ctx.destination);
    zumba = ctx.createOscillator(); zumba.type = "sawtooth"; const f = ctx.createBiquadFilter(); f.frequency.value = 520;
    vol = ctx.createGain(); vol.gain.value = 0; zumba.connect(f).connect(vol).connect(todo); zumba.start();
  }
  ctx.resume?.().catch(() => {}); volumen(si);
}
export const volumen = (si) => { if (todo) todo.gain.value = si ? 1 : 0; };
export const dormir = (si) => { if (si) ctx?.suspend?.().catch(() => {}); else ctx?.resume?.().catch(() => {}); };
export function motor(velocidad, turbo, callado) {
  if (!vol) return;
  zumba.frequency.setTargetAtTime(70 + velocidad * 11 + (turbo ? 45 : 0), ctx.currentTime, 0.05); vol.gain.setTargetAtTime(callado ? 0 : 0.032, ctx.currentTime, 0.1);
}
export function nota(desde, hasta, dura = 0.14, tipo = "square", v = 0.08, espera = 0) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime + espera, o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo;
  o.frequency.setValueAtTime(desde, t); o.frequency.exponentialRampToValueAtTime(hasta, t + dura);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dura); o.connect(g).connect(todo); o.start(t); o.stop(t + dura);
}
export const acorde = (notas, dura, paso, v = 0.16) => notas.forEach((f, i) => nota(f, f, dura, "triangle", v, i * paso));

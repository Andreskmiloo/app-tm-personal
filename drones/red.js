// Conexión entre jugadores. El juego solo conoce entrar(), enviar(), salir() y miId().
// Hoy usa la sala en vivo de los artifacts de Claude; para otro servidor basta reescribir este archivo.
let sala = null, nombrada = null, quitar = null, yo = "";
if (self.claude?.use) self.claude.use("room").then((r) => { sala = r; }, () => {});

const codigo = (t) => "sala-" + (t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "").slice(0, 20) || "abierta");

// alCambiar recibe la lista { id, datos } de los demás. alFallar avisa que se perdió la sala.
export async function entrar(nombre, alCambiar, alFallar) {
  if (!sala) return false;
  try { nombrada = await sala.join(codigo(nombre)); } catch { nombrada = null; return false; }
  quitar = nombrada.onPeers(({ peers }) => {
    yo = peers.find((p) => p.sameTab)?.peer ?? yo;
    alCambiar(peers.filter((p) => !p.sameTab && p.kind === "viewer").map((p) => ({ id: p.peer, datos: p.presence })));
  }, () => { nombrada = null; alFallar(); });
  return true;
}
export const enviar = (datos) => { nombrada?.presence(datos).catch(() => {}); };
export const miId = () => yo;
export function salir() {
  quitar?.(); quitar = null;
  nombrada?.leave().catch(() => {}); nombrada = null;
}

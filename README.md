# aTempok
ayuda a rutas de tm y ver rutas

## A Tiempo

App para moverse en SITP y TransMilenio en Bogotá:

- Entrada sin contraseña (solo tu nombre por ahora) y pantalla de inicio tipo Uber.
- Mapa real de Bogotá y Soacha con filtros de paraderos, estaciones y recargas, y vista de pantalla completa.
- Mi ubicación: paraderos cercanos, próximos buses y rutas desde donde estás (si el navegador la permite).
- Pantalla de inicio «¿A dónde vas?»: eliges el destino (buscar, lugares guardados o el mapa); sale desde tu ubicación o desde Casa.
- Recomienda la mejor ruta de ida y de vuelta entre dos puntos, con transbordos; si no hay ruta directa, lo dice.
- Rutinas por día: dice a qué hora salir para llegar al paradero unos minutos antes del bus.
- Tráfico estimado con el horario oficial por hora y con los buses en vivo; alertas oficiales en hora pico.
- Lo que he aprendido: mejor ruta por rutina, tráfico típico por franja y mediciones en vivo.
- Buses en vivo cada 2 minutos, con movimiento estimado entre lecturas; «Buses que me sirven» muestra a la vez las 3 opciones más rápidas.
- Todas las rutas, con una vista 3D de cuánto tarda cada una y sus paraderos.
- Horarios, próximas salidas y último bus de cada ruta.
- Datos en vivo (llegadas, buses y alertas) con el conector de Croma, con tope de consultas para cuidar los créditos.
- Comparación con moto y saldo estimado de la tarjeta.
- Jarvis: asistente que responde por texto o por voz (próximos viajes, planear, ver una ruta, buses en vivo, alertas y llegadas). Usa el uso de Claude de quien lo abre.
- Mapa 3D con relieve de los cerros, sombras, edificios (donde OpenStreetMap los tiene) y cielo según la hora del sol.
- Paraderos agrupados en burbujas al alejar el mapa; botón 2D/3D y vuelo de entrada a tu ubicación.
- Abrir el tramo a pie o la ruta en Waze.
- Atajos de teclado: J Jarvis, V en vivo, R rutas, Esc volver.
- Voy en camino: guía paso a paso del viaje, avisa antes de bajarse (vibra si el teléfono lo permite).
- Ya perdí este bus: compara esperar el siguiente en el mismo paradero o caminar a otro, sin volver a ofrecer el bus perdido.
- Saldo para ida y vuelta, y la taquilla con menos desvío para recargar.
- En el mapa se distingue la última señal real del bus de su posición estimada.

La app es una página que se publica como artifact privado de Claude. No lleva llaves ni datos personales:
los lugares y rutinas de cada persona se guardan en su espacio privado de la base del artifact y en su navegador.

## Archivos

| Archivo | Qué hace |
|---|---|
| `index.html` | Estructura, estilos, iconos y logo |
| `app.js` | Interfaz: mapa, tarjeta de hoy, planear, paraderos, rutinas, ajustes, en vivo |
| `planificador.js` | Búsqueda de rutas por rondas sobre la red compacta (corre en navegador y en Node) |
| `trabajador.js` | Corre el planificador en segundo plano |
| `red/` | Red de transporte compacta: paraderos, rutas, secuencias, viajes por tipo de día y recorridos |
| `mapa/` | Mapa base empaquetado: teselas vectoriales (`t/`), relieve (`r/`) y letras |
| `herramientas/` | Scripts que arman `red/` y `mapa/` |
| `pruebas/` | Pruebas del planificador |

## Cómo se arman los datos

Requiere Python 3 con `duckdb` y `mapbox-vector-tile`.

```bash
# 1. Red de transporte, desde el GTFS oficial de TransMilenio
curl -L -o GTFS.zip https://gtfs.transmilenio.gov.co/GTFS.zip
mkdir gtfs && unzip -q GTFS.zip -d gtfs
python herramientas/red.py gtfs red

# 2. Mapa base (baja unas 270 teselas de Bogotá, las adelgaza y las empaqueta)
python herramientas/teselas.py teselas-crudas mapa red/base.json
```

El GTFS y las teselas crudas no se guardan en el repositorio.

## Pruebas

```bash
node pruebas/planificador.prueba.js
```

## En vivo

La app usa el conector de Croma de quien la abre. En esta instalación el conector se llama `api tm`
(constante `SERVIDOR` en `app.js`). Herramientas que llama: `transmilenio_stop_arrivals`,
`transmilenio_vehicles` y `transmilenio_alerts`. Planear rutas y ver horarios no gasta créditos.

## Fuentes

- Horarios y recorridos: datos abiertos de TransMilenio S.A. (GTFS).
- En vivo: Croma.
- Mapa: © OpenStreetMap, OpenMapTiles y OpenFreeMap. Dibujado con MapLibre GL JS.

# Enjambre

Juego de drones en realidad aumentada para celular (carpeta `drones/`). Se juega acostado, en Safari o Chrome.

- **Taller:** estilo, tamaño, mejoras, turbos, armas y módulos. Se compran con tuercas que se ganan volando. Se guarda en el navegador.
- **Carrera:** 30 aros en 3 vueltas, en un circuito cerrado con una barrera, un láser y un impulsor. Tres choques y quedas fuera.
- **Batalla:** cinco armas (Pulso, Prisma, Burbuja, Vórtice y Bumerán), escudos y cápsulas de energía.
- **Solo** contra dos rivales del juego u **Online** por sala. Tres recintos cerrados: Parqueadero, Bodega y Pista.
- **Vistas:** tu lugar (cámara), persecución, desde el dron y desde arriba.
- **Giroscopio:** cuatro modos (Apuntar, Volante, Inclinar y Mixto), con calibración, sensibilidad, zona quieta e inversión.
- **De fábrica:** el celular dirige como un timón, con Avanzar a la izquierda y Freno a la derecha (si se mantiene, da reversa).
- **Sin giroscopio:** botones fijos con cruceta, Avanzar y Reversa. También control Bluetooth y teclado (V vista, C centrar, P pausa).

La cámara solo se muestra en pantalla: la imagen no se guarda ni se envía. El dron sigue el giro del celular, no los pasos,
y no reconoce paredes ni muebles.

| Archivo | Qué hace |
|---|---|
| `drones/reglas.js` | Reglas puras: circuito, trampas, rondas, precios y revisión de datos ajenos |
| `drones/juego.js` | Une todo: partida, cámara, rivales, marcador y dibujo |
| `drones/controles.js`, `vistas.js` | Toques, sensores, control Bluetooth; las cuatro cámaras |
| `drones/dron.js`, `pista.js`, `armas.js`, `ambientes.js` | Modelos 3D |
| `drones/taller.js`, `sonido.js`, `red.js` | Menú y guardado, sonidos, sala en vivo |

No hay servidor que mande: el circuito y las trampas salen de la hora y una semilla, así que todos ven lo mismo, y cada
celular decide los golpes que recibe. Alguien con conocimientos podría hacer trampa en su propio puntaje.

```bash
node drones/pruebas/reglas.prueba.js
node drones/pruebas/juego.prueba.js            # todo, en Chromium (requiere Playwright)
node drones/pruebas/juego.prueba.js "online"   # solo las que tengan esa palabra
```

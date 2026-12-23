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
node pruebas/chef.prueba.js
```

## En vivo

La app usa el conector de Croma de quien la abre. En esta instalación el conector se llama `api tm`
(constante `SERVIDOR` en `app.js`). Herramientas que llama: `transmilenio_stop_arrivals`,
`transmilenio_vehicles` y `transmilenio_alerts`. Planear rutas y ver horarios no gasta créditos.

## Chef de la casa

App aparte, en `chef/`. Da la receta del día para tres tipos de persona (mayor, deportista y adulto), arma la semana,
dice en qué tienda conviene comprar y por qué, y tiene un apartado para subir de peso jugando vóley: meta, snacks,
loncheras, fruta y un alimento nuevo cada día. No comparte datos ni código con A Tiempo.

- `chef/index.html`, `chef/app.js`: pantallas. `chef/logica.js`: funciones puras, con pruebas.
- `chef/base.json`: recetas, loncheras, alimentos nuevos, descuentos con su fuente y nutrición por 100 g (USDA SR Legacy
  2018). En cada plato, `pasos` es una lista, `casa` son los básicos que no entran en la cuenta y `antes` avisa el remojo.
- `chef/precios.json`: lo arma `herramientas/precios.py` con Jumbo, Olímpica, D1, Colsubsidio, Makro, Carulla, el folleto
  de Ara y los precios al por mayor de plazas (DANE).
- Se publica como artifact privado con `db`, `user`, `sample` (con `webSearch`), `dictation` y `tts`. Alergias, gustos, pesos,
  estatura, barrio y gastos quedan solo en `data/users/<id>/`, nunca en el código.

Actualizar precios (unos 2 minutos), probar y ver qué vale la pena avisar:

```bash
python3 herramientas/precios.py chef/base.json chef/precios.json
node pruebas/chef.prueba.js
node herramientas/avisos.js
```

Para no equivocarse con los precios:

- **Olímpica cambia por ciudad.** Sin escoger ciudad muestra Barranquilla. El lector fija Bogotá, y si no puede, no la usa.
- **Carulla** muestra el precio de la porción junto al de lista por kilo. Vale el precio por gramo de la página.
- **Ara** publica el folleto como imagen. Cada jueves hay que leerlo y pasarlo a `herramientas/folleto-ara.json`. El sitio
  <https://aratiendas.com/folleto-app/> trae un `manifest.json` con las páginas.
- **Plazas** es precio al por mayor (`m`): sirve para comparar y nunca gana la recomendación.
- Éxito, Zapatoca y PriceSmart no permiten lectura automática. En la app se puede anotar a mano un precio visto.

Reglas que el código hace cumplir: otra tienda entra solo si ahorra $4.000 y 4 % de la compra; un alimento prohibido no
aparece; lo que no gusta queda por fuera; máximo una sopa si no gustan y 3 comidas con res o cerdo por semana.

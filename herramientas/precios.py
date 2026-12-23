#!/usr/bin/env python3
"""Arma chef/precios.json con precios publicos de tiendas y plazas de Bogota.

Uso: python3 herramientas/precios.py chef/base.json chef/precios.json
- Catalogos publicos de Jumbo, Olimpica, D1, Colsubsidio y Makro. Carulla pide no usar su API: se leen sus paginas de producto.
- Plazas y frigorificos: precio al por mayor de la semana, del boletin SIPSA del DANE. Se marca con m para no confundirlo con el precio al detal.
- Ara publica su folleto como imagen: se pasa a mano a herramientas/folleto-ara.json y aqui solo se suma.
- Exito, Zapatoca y PriceSmart no permiten lectura automatica: no se leen ni se rodea su bloqueo.
- Pocas consultas a la vez y con pausa. Olimpica pide no usar & ni % en las direcciones: se respeta. Sus precios cambian por ciudad: se fija Bogota.
- Un producto solo sirve para calcular una receta si su nombre o unidad dice cuanto trae.
"""
import datetime, io, json, os, re, subprocess, sys, tempfile, threading, time, unicodedata, zipfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

HOY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=5)).date()   # Bogota
J, O, D, K, M, C = 'www.jumbocolombia.com', 'www.olimpica.com', 'www.d1.com.co', 'www.mercadocolsubsidio.com', 'tienda.makro.com.co', 'www.carulla.com'
TIENDA = {J: 'Jumbo', O: 'Olímpica', D: 'D1', K: 'Colsubsidio', M: 'Makro', C: 'Carulla'}
TURNO = {h: threading.Semaphore(10 if h == C else 5) for h in TIENDA}      # Carulla tarda unos 2 segundos por pagina

def norm(t):
    t = unicodedata.normalize('NFD', t.lower())
    return re.sub(r'[^a-z0-9]+', ' ', ''.join(c for c in t if not unicodedata.combining(c))).strip()

GALLETAS = {}

def ciudad(host, punto):
    """Escoge Bogota como lo hace la pagina de la tienda. Sin esto Olimpica muestra precios de Barranquilla."""
    f = tempfile.mkstemp()[1]
    cuerpo = json.dumps({'public': {'country': {'value': 'COL'}, 'geoCoordinates': {'value': punto}}})
    subprocess.run(['curl', '-sS', '-m', '20', '-c', f, '-X', 'POST', '-H', 'content-type: application/json', '-d', cuerpo, f'https://{host}/api/sessions'], capture_output=True)
    if 'vtex_segment' in open(f).read(): GALLETAS[host] = f
    else: print('sin ciudad en', host, ': no se usa', file=sys.stderr)

def bajar(url, vale=len):
    """Texto de una direccion publica. Reintenta una vez si la respuesta no sirve."""
    h = url.split('/')[2]
    if h == O and h not in GALLETAS: return ''
    for intento in range(2):
        with TURNO.get(h) or threading.Lock():
            t = subprocess.run(['curl', '-sSL', '-m', '25'] + (['-b', GALLETAS[h]] if h in GALLETAS else []) + [url], capture_output=True).stdout.decode('utf-8', 'replace')
            time.sleep(.2)
        if vale(t): return t
        time.sleep(1.2)
    print('sin respuesta', url[:110], file=sys.stderr)
    return ''

def pedir(host, ruta):
    t = bajar(f'https://{host}/api/catalog_system/pub/products/search/{ruta}', lambda t: t.startswith('['))
    return json.loads(t) if t else []

def medir(nombre, porkg):
    """Cuanto trae, segun el nombre: gramos (o ml) y unidades."""
    n = norm(nombre); crudo = nombre.lower().replace(',', '.'); g = und = None
    if porkg: g = 1000.0
    elif re.search(r'\bx ?(1 )?k(g|ilo|l)\b|\bkg$', n) and not re.search(r'\d ?kg', n.replace('1 kg', '')): g = 1000.0
    else:
        q = re.findall(r'(\d+(?:\.\d+)?)\s*(kg|kilos?|gramos|grs?|g|lts?|litros?|l|ml)\b', crudo)
        if q:
            v, u = q[-1]; g = float(v) * (1000 if u[0] in 'k' or u in ('l', 'lt', 'lts', 'litro', 'litros') else 1)
    q = re.search(r'x ?(\d+) ?(unds?|unidades|uns?)\b|(\d+) ?(unds?|unidades|uns?|u)\b', n)
    if q: und = int(q.group(1) or q.group(3))
    elif not g and re.search(r'\bunidad\b', n): und = 1
    return g, und

def producto(host, nombre, precio, lista, url, porkg, cat):
    nombre = re.sub(r'\s+', ' ', nombre).strip()
    if nombre.isupper() or nombre.islower(): nombre = nombre.capitalize()
    g, und = medir(nombre, porkg)
    return dict(t=TIENDA[host], n=nombre, p=round(precio), l=round(max(precio, lista)), d=round((1 - precio / lista) * 100) if lista > precio else 0, u=url, g=g, und=und, porkg=porkg, cat=cat)

def leer(host, p):
    i = p['items'][0]; o = i['sellers'][0]['commertialOffer']; precio = float(o['Price'])
    if o['AvailableQuantity'] <= 0 or precio < 300 or precio in (100000.0,): return None
    x = producto(host, p['productName'], precio, float(o['ListPrice']), quote(p['link'].replace('http://', 'https://'), safe=':/%?=&'), i['measurementUnit'] == 'kg', (p['categories'] or [''])[0])
    q = re.fullmatch(r'\d+(\.\d+)?', str((p.get('unit_multiplier') or [''])[0])); u = norm(str((p.get('measurement_unit') or [''])[0]))      # peso segun la ficha, si el nombre no lo dice
    if q and not x['g'] and re.match('gramo|mililitro', u) and float(q[0]) >= 20: x['g'] = float(q[0])
    elif q and not x['und'] and not x['g'] and u.startswith('unidad'): x['und'] = int(float(q[0]))
    if host == O and x['g'] == 1000 and not re.search(r'\d', x['n']) and re.search(FRESCO + '|fruta', norm(x['cat'])): x['porkg'] = True      # «X Kg» sin numero: se vende por peso
    return x

# D1 y Colsubsidio tienen catalogos cortos: se leen completos una vez, solo comida
ENTERO = {D: ['pollo-carne-y-pescado', 'frutas-y-verduras', 'lacteos-y-huevos', 'despensa', 'panaderia-y-reposteria'],
          K: ['pollo-carne-y-pescado', 'frutas-y-verduras', 'lacteos-huevos-y-refrigerados', 'despensa', 'panaderia-y-pasteleria', 'congelados']}
CATALOGO = {}

def catalogo(tarea):
    host, cat = tarea; salida = []
    for desde in range(0, 1100, 50):
        l = pedir(host, f'{cat}?_from={desde}&_to={desde + 49}')
        salida += [x for x in (leer(host, p) for p in l) if x]
        if len(l) < 50: break
    return salida

def objeto(t, i):
    """El objeto JSON que empieza en la llave t[i]."""
    try: return json.JSONDecoder().raw_decode(t, i)[0]
    except ValueError: return None

def makro(ruta, cat=''):
    """Productos de una pagina de Makro. Trae los datos incrustados en la pagina."""
    t = bajar(f'https://{M}/{ruta}', lambda t: '__next_f' in t); salida = []
    p = ''.join(json.loads('"' + x + '"') for x in re.findall(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', t))
    for m in re.finditer(r'"product":(\{"name":)', p):
        d = objeto(p, m.start(1))
        if not d or not d.get('price') or d['price'] < 300 or d.get('isAvailable') is False or (d.get('stock') or 1) <= 0: continue
        x = producto(M, d['name'], float(d['price']), float(d['price']), f"https://{M}/p/{d['slug']}", d.get('unit') == 'KG', cat)
        u, q = d.get('subUnit'), d.get('subQty') or 0
        if not x['g'] and q > 1 and u in ('G', 'ML', 'KG', 'L'): x['g'] = q * (1000.0 if u in ('KG', 'L') else 1)
        for c in (d.get('promotion') or {}).get('conditions') or []:          # rebaja llevando varias unidades
            if (d['promotion'].get('isActive') and c.get('price') and c['price'] < d['price']):
                if (c.get('quantity') or 1) <= 1: x['l'] = x['p']; x['p'] = round(c['price']); x['d'] = round((1 - x['p'] / x['l']) * 100)
                else: x['x'] = [c['quantity'], round(c['price']), round((1 - c['price'] / d['price']) * 100)]
                break
        salida.append(x)
    return salida

def direcciones():
    """Todas las paginas de producto de Carulla, segun su mapa del sitio."""
    m = re.findall(r'https://[^<]*/sitemap/product-\d+\.xml', bajar(f'https://{C}/sitemap/sitemap.xml'))
    with ThreadPoolExecutor(4) as e: return sorted({u for t in e.map(bajar, m) for u in re.findall(r'https://[^<]*/p(?=<)', t)})

def carulla(u):
    t = bajar(u, lambda t: '</html>' in t)
    for ld in re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', t, re.S):
        try: p = json.loads(ld)
        except ValueError: continue
        if p.get('@type') != 'Product' or not p.get('offers'): continue
        o = p['offers'][0] if isinstance(p['offers'], list) else p['offers']
        if 'InStock' not in o.get('availability', '') or not o.get('price') or o['price'] < 300: return None
        z = t[t.find('"lowPrice"'):][:4000]
        lista = re.search(r'"listPrice":([\d.]+)', z); neto = re.search(r'"Factor Neto","values":\["([\d.,]+) ?([A-Z]+)"', z); cat = re.search(r'"position":1,"item":"/([a-z-]+)', t)
        kilo = '"measurementUnit":"kg"' in z; precio = float(o['price'])
        if kilo:        # el precio viene por la porcion minima (0,5 kg) y el de lista por kilo: vale el precio por gramo que muestra la pagina
            pum = re.search(r'\(\s*Gr\s*a\s*\$\s*([\d.]+,\d+)\s*\)', re.sub(r'<[^>]+>', '', t)); porcion = re.search(r'"unitMultiplier":([\d.]+)', z)
            precio = float(pum[1].replace('.', '').replace(',', '.')) * 1000 if pum else precio / min(1.0, float(porcion[1]) if porcion else 1.0)
        x = producto(C, p['name'], precio, float(lista[1]) if lista else 0, u, kilo, (cat[1] if cat else '').replace('-', ' '))
        if neto and not x['porkg']:
            v = float(neto[1].replace(',', '.'))
            if neto[2] in ('G', 'ML', 'KG', 'L') and v > 0: x['g'] = v * (1000 if neto[2] in ('KG', 'L') else 1)
            elif neto[2] in ('U', 'UN') and not x['und']: x['und'] = int(v)
        return x
    return None

# ingrediente: (busqueda, debe tener, no debe tener, gramos por unidad de receta, tamaño maximo en g)
R = {
 'Churrasco de res': ('churrasco', 'churrasco', 'pollo|pavo|kit|combo|papa|cerdo|ranchera|hambur', 0, 2700), 'Punta de anca': ('punta de anca|punta anca', 'punta (de )?anca', 'cerdo|fazenda|bufalo|hamburguesa|american|ranchera', 0, 2700),
 'Baby beef': ('baby beef', 'baby beef', 'soya|ranchera', 0, 2700), 'Lomo ancho de res': ('lomo ancho|chata', r'lomo ancho|\bchatas?\b|bife', 'cordero|uruguay|american|cerdo|vassel|rta|ranchera|paleta|cadera|punta|hambur', 0, 2700),
 'Pechuga de pollo': ('pechuga sin piel|pechuga|filete pechuga', 'sin piel|filetes? |trozos? |campesina', '^(?!.*pechuga)|chuleta|pinpon|bbq|especia|apanad|ahumad|jamon|pavo|cocid|desmech|nugget|snack|perro|gato|rellen|adobad|marinad|mdo|bbq|con piel|broaster|empaniz', 0, 2500), 'Muslo de pollo sin piel': ('muslo', 'muslo', 'pavo', 0, 2500),
 'Tilapia': ('filete tilapia|tilapia', 'filete.*tilapia|tilapia.*filete', 'apanad', 0, 1500), 'Trucha': ('trucha', 'trucha', 'ahumad|salsa', 0, 1500), 'Carne magra de res': ('muchacho|centro de pierna|bola de pierna|centro pierna', r'muchacho|(bola|centro) (de )?pierna|\bbota\b|posta de pierna', 'rellen|ahumad|cerdo|pollo|hambur|molid|marinad|ranchera|zapato', 0, 2700),
 'Carne molida magra': ('carne molida especial|carne molida baja grasa', 'molida.*(especial|baja en grasa|magra|95)', 'cerdo|cordero|adobad|soya|hamburg|fusion|pavo', 0, 2500), 'Lomo de cerdo': ('lomo cerdo|lomo de cerdo|canon cerdo', 'lomo.*cerdo|cerdo.*lomo', 'ahumad|canad|rellen|adobad|bbq|jamon|perro|cena|tajad', 0, 2500),
 'Chuleta de cerdo': ('chuleta cerdo', 'chuleta.*cerdo|cerdo.*chuleta', 'ahumad|adobad|bbq|apanad|rellen|pavo|con piel|prim prov', 0, 2500), 'Contramuslo de pollo sin piel': ('contramuslo sin piel|contramuslo', 'contra ?muslo.*sin piel', 'marinad|mdo|pavo|chuzo|adobad|filete', 0, 2600),
 'Atún en agua': ('atun agua', 'atun.*agua', '3und|4und|x3|x4|x 3|x 4|rallado|gato', 1, 200), 'Huevo': ('huevo|huevo aa', '^huevo', 'codorniz|liquid|chocolat|sorpresa|molde|kosher', 1, 0),
 'Leche descremada': ('leche descremada', '^leche.*descremada', 'semi|chocolate|avena|polvo|x6|6 ?und|x 6|condensada', 0, 1200), 'Yogur natural sin azúcar': ('yogur griego|yogur natural|yogurt natural', 'griego.*natural|natural.*griego|natural.*sin (dulce|azucar)', 'bebible|vainilla|sabor|fruta|cereal|helado|arandan', 0, 1800),
 'Cuajada': ('cuajada', 'cuajada', 'chicharron|yogur', 0, 600), 'Queso campesino bajo en sal': ('queso campesino', 'queso.*campesino', 'arepa', 0, 600), 'Pan integral': ('pan integral', '^pan .*integral', 'pasas|uva|nuez|nueces|arandano|fruto|bosque|perro|hambur', 28, 800),
 'Arepa de maíz': ('arepa', 'arepa', 'queso|mantequilla|harina|dulce|parrilla|pasaboca|mezcla|choclo|huevo|yuca|chocolo|mini|tosti', 1, 0), 'Tortilla de maíz': ('tortilla maiz', 'tortilla.*maiz|maiz.*tortilla', 'chip|snack|pasaboca|frita', 1, 0),
 'Avena en hojuelas': ('avena hojuelas', 'avena.*hojuela|hojuela.*avena', 'chocolate|frutos|granola|x12', 0, 1100), 'Arroz': ('arroz', '^arroz', 'leche|integral|pollo|paca|bulto|vinagre|harina|chino|parboil|bolsa|coco', 0, 3100), 'Lentejas': ('lenteja', '^lenteja', 'san jorge|roja|zanahoria|papa', 0, 1100),
 'Fríjol cargamanto': ('frijol cargamanto', 'frijol.*cargamanto', 'hidratad|lista|antioquen', 0, 1100), 'Garbanzo': ('garbanzo', '^garbanzo', 'fresco|san jorge|coruna|natural|harina|hidratad', 0, 1100),
 'Papaya': ('papaya', '^papaya', 'jugo|pulpa|gel', 0, 2100), 'Banano': ('banano', '^banano', 'bocadillo|baby|rinonera|trekking', 120, 2100), 'Manzana': ('manzana', '^manzana', 'pure|jugo', 150, 2100), 'Piña': ('pina', '^pina', 'trozo|rodaja|picada|cuadros|almibar|kari|colada|jugo|lata|mermelad|congelad|paleta|deshidrat|chefs', 0, 2100), 'Mango': ('mango', '^mango', 'congelad|pulpa|viche|azucar|biche|chutney|salsa|jugo|hit', 300, 2100), 'Fresa': ('fresa', '^fresa', 'congelad|pulpa', 0, 1100),
 'Mandarina': ('mandarina', '^mandarina', 'jugo', 120, 2100), 'Pera': ('pera', '^pera', 'asiatica|forelle', 160, 2100), 'Limón': ('limon', r'^limon(es)?\b', 'amarillo|mandarina|importado|mani|jugo|zumo', 60, 2100), 'Tomate': ('tomate chonto', '^tomate.*(chonto|milano|larga vida|rio grande)', 'cherry|arbol|colavita|pelad|lata|seco', 120, 2100),
 'Cebolla larga': ('cebolla larga', '^cebolla.*(larga|junca)', 'picad', 60, 1100), 'Cebolla cabezona': ('cebolla cabezona|cebolla blanca', '^cebolla.*cabezona|^paquete cebolla|^cabezona blanca', 'roja|encurtid', 150, 2100), 'Cilantro': ('cilantro', '^cilantro', 'granaroma|ebron|badia|escama', 40, 1100), 'Zanahoria': ('zanahoria', '^zanahoria', 'baby|palito|rallad', 100, 2100),
 'Ahuyama': ('ahuyama', '^ahuyama', 'crema|semilla', 0, 4100), 'Espinaca': ('espinaca', '^espinaca', 'baby|congelad|crema', 0, 1100), 'Habichuela': ('habichuela', '^habichuela', 'congelad|lata|enlatad', 0, 1100), 'Brócoli': ('brocoli', '^brocoli', 'congelad|germinad', 0, 1100), 'Lechuga': ('lechuga', '^lechuga.*(batavia|crespa|romana|lisa)', 'morada|mixta', 1, 1100),
 'Pepino': ('pepino', '^pepino cohombro', 'encurtid|vinagre', 300, 2100), 'Aguacate': ('aguacate|aguacate hass', '^aguacate', 'aceite|pulpa|plancha', 220, 2100), 'Papa': ('papa pastusa', '^papa (pastusa|sabanera|nevada|r12|capira|unica|parda|pareja)', 'frita|francesa|congelad', 0, 3100), 'Papa criolla': ('papa criolla', '^papa criolla', 'congelad|frita|freir|chip|precocid', 0, 2100), 'Yuca': ('yuca', '^yuca', 'congelad|frita|mccain|rapi|matera|monterojo|chip|palito', 0, 2100),
 'Plátano verde': ('platano verde', '^platano.*(verde|harton)|^platano x', 'congelad|chip|maduro|guineo|asar|tajad|x ?140|pasaboca', 250, 2100), 'Mazorca': ('mazorca', '^mazorca', 'congelad|lata|precocid|vacio', 250, 2100), 'Calabacín': ('calabacin', '^(calabacin|zukini|zucchini)', 'rallad|espagu', 250, 1100), 'Pimentón': ('pimenton', '^pimenton', 'ahumad|dulce|picante|lata|badia|molido|polvo|encurtid|asado', 150, 1100), 'Remolacha': ('remolacha', '^remolacha', 'cocid|encurtid|rallad|lata', 0, 1100),
 'Entraña de res': ('entrana', 'entrana', 'cerdo|marinad|hambur', 0, 2700), 'Maní sin sal': ('mani sin sal|mani', '^mani.*(sin sal|natural)', 'dulce|crema|mantequilla|garapin|confit|limon|chile|pasas|mezcla|arandano|barra', 0, 1100),
 'Cacao en polvo sin azúcar': ('cacao polvo|cocoa', '(cacao|cocoa).*(sin azucar|puro|100)|100.*cacao', 'splenda|light|mezcla|instant|galleta|leche|chocolatina|mani|barra|tableta|nibs|bebida', 0, 600), 'Quinua': ('quinua|quinoa', '^quinu?o?a', 'barra|galleta|snack|crispi|pop|hojuela|lonchera|mix|harina|chocolate|pasta', 0, 1100),
 'Queso cottage': ('cottage|queso cottage', 'cottage', 'pan|dip', 0, 600), 'Kéfir natural': ('kefir', 'kefir', 'fresa|mora|mango|arandano|frut|vainilla|coco|agua|durazno|maracuya', 0, 1100), 'Almendras': ('almendras|almendra', '^almendras?', 'leche|bebida|choco|harina|garapin|crema|aceite|barra|confit|sal ', 0, 600),
 'Crema de maní sin azúcar': ('crema de mani|mantequilla de mani', '(crema|mantequilla).*mani.*(sin azucar|natural|100|sin dulce)', 'choco|barra|galleta', 0, 1100), 'Salmón': ('salmon', 'salmon', 'whiskas|pouch|felix|ahumad|perro|gato|enlatad|lata|croquet|hambur|pate|trucha|carpaccio|marinad', 0, 1600),
 'Sardinas en salsa de tomate': ('sardina', 'sardina.*tomate', 'picante|gato', 0, 450), 'Pechuga de pavo': ('pechuga pavo|filete pavo', '(pechuga|filete).*pavo', 'jamon|ahumad|cocid|navid|adob|marinad|mari |hambur|tajad|cena|rellen|deli', 0, 2600), 'Semillas de chía': ('chia', '^(semillas? )?(de )?chia', 'galleta|barra|pan|avena|mini|tostad|yog|ajonjoli', 0, 1100),
 'Tofu': ('tofu', 'tofu', 'salsa|snack', 0, 600), 'Uvas pasas': ('uvas pasas', '^(uvas? )?pasas?|^uvas? pasas?', 'choco|mani|mezcla|pan|ciruela', 0, 1100), 'Arándanos': ('arandano', '^arandanos?', 'seco|deshidrat|congelad|jugo|te |yog|bebida|pulpa', 0, 1100), 'Kiwi': ('kiwi', '^kiwi', 'jugo|congelad|pulpa', 90, 1100),
 'Uchuva': ('uchuva', '^uchuva', 'choco|deshidrat|congelad|mermelad|pasa', 0, 1100), 'Guayaba': ('guayaba', '^guayaba', 'pulpa|jugo|bocadillo|mermelad|congelad|hoja', 120, 2100), 'Naranja': ('naranja', '^naranja', 'jugo|refresc|bebida|mermelad|zumo|aroma|pomelo|tangelo', 200, 3100), 'Melón': ('melon', '^melon', 'jugo|pulpa|semilla|trozo', 0, 2600),
 'Uvas': ('uva', '^uvas?', 'pasa|jugo|gaseosa|vino|aceite|bebida|congelad', 0, 1100), 'Granadilla': ('granadilla', '^granadilla', 'pulpa', 110, 1100),
 'Guascas': ('guascas', 'guasca', 'caldo|ajiaco|sopa|condimento|saysa', 20, 1100), 'Champiñones': ('champinon', '^champinon', 'zenu|enlatad|salsa|crema|conserva|lata|frasco|vinagre|salmuera', 0, 600), 'Arveja verde': ('arveja', '^arveja', 'vaina|seca|zenu|natural|coruna|alfresco|diana|zanahoria|500 ?g|granel|despensa|lata|congelad|enlatad|1000|partida|amarilla', 0, 1100), 'Apio': ('apio', '^apio', 'polvo|sal |palito', 50, 1100), 'Canela': ('canela', 'canela', 'avena|te |azucar|galleta|infusion|incienso|vela|esencia|extracto', 1, 60),
}

def miercoles(x):
    """Miercoles de plaza: la rebaja de frutas y verduras de Olimpica dura solo ese dia."""
    return HOY.weekday() == 2 and x['t'] == 'Olímpica' and x['d'] >= 15 and 'frutas y verduras' in norm(x['cat'])

FRESCO = r'pollo carnes? y pescado'            # nombre de la seccion en varias tiendas: no dice que animal es
COMIDA = re.compile(FRESCO + '|frutas y verduras|despensa|lacteos|panaderia|congelados')
URLS, FOLLETO, PAGINAS, SECCIONES = [], [], {}, {}

def pagina(u):
    if u not in PAGINAS: PAGINAS[u] = carulla(u)
    x = PAGINAS[u]
    return x if x and COMIDA.search(norm(x['cat'])) else None

def palabras(u): return norm(u.split('/')[-2])

def valor(k, x, peso, tope):
    """Precio por gramo o por unidad de receta. None si el producto no dice cuanto trae."""
    n = norm(x['n']); r = {c: x[c] for c in 'tnpldu'}
    if k in ('Huevo', 'Arepa de maíz', 'Tortilla de maíz'):
        if not x['und'] or x['und'] < 4 or x['und'] > 30: return None
        r['und'] = x['p'] / x['und']
    elif k == 'Lechuga':                        # se compra entera: el precio es por lechuga, no por gramo
        q = re.search(r'(\d+) ?gr?', n)
        r['und'] = x['p'] / 1000 * (float(q.group(1)) if q else 450) if x['porkg'] or x['g'] == 1000 else x['p']
        if x['porkg']: r['e'] = 'por kilo'
    elif k == 'Atún en agua':
        if not x['g'] or not 90 <= x['g'] <= tope: return None
        r['und'] = x['p']
    elif not x['g'] and peso > 1 and x['und'] == 1 and k not in ('Apio', 'Cilantro', 'Cebolla larga', 'Guascas'): r['und'] = x['p']      # se vende por unidad: banano, pepino, mazorca
    else:
        if not x['g'] or x['g'] > tope: return None
        r['g'] = x['p'] / x['g']
        if peso: r['und'] = r['g'] * peso
        if x['porkg']: r['e'] = 'por kilo'
    if miercoles(x): r['w'] = 3
    for c in ('h', 'x'):
        if x.get(c): r[c] = x[c]
    return r

def unidad(r): return r.get('und') or r['g']

def ingrediente(k):
    qs, si, no, peso, tope = R[k]; salida = []
    # lo fresco se busca en su seccion: asi no entran enlatados, especias ni jugos
    zona = {'Frutas y verduras': 'fruta', 'Carnes y pescado': FRESCO}.get(SECCIONES.get(k)) if k != 'Atún en agua' else None
    def sirve(n): return re.search(si, n) and not (no and re.search(no, n)) and not re.search(r'descontinu|inactiv|\b(gatos?|perros?|mascotas?)\b', n)
    def buscar(host):
        if host in CATALOGO: return [x for x in CATALOGO[host] if not zona or re.search(zona, norm(x['cat']))]
        if host == M: return [x for q in qs.split('|') for x in makro('search?name=' + quote(q))]
        if host == C: return [x for x in map(pagina, sorted((u for u in URLS if sirve(palabras(u))), key=len)[:4]) if x and (not zona or re.search(zona, norm(x['cat'])))]
        vistos = []
        for q in qs.split('|'): vistos += pedir(host, q.replace(' ', '%20') + '?_from=0&_to=49' if host == J else q.replace(' ', '-'))
        if host == O and ' ' in qs: vistos += pedir(host, qs.split(' ')[0])
        return [x for x in (leer(host, p) for p in vistos) if x and 'supermercado' in norm(x['cat'])]
    for host in list(TIENDA) + ['Ara']:
        buenos = [r for r in (valor(k, x, peso, tope) for x in (FOLLETO if host == 'Ara' else buscar(host)) if sirve(norm(x['n']))) if r]
        if not buenos: continue
        # un precio absurdamente bajo casi siempre es un error de catalogo: se exige al menos 30 % de la mediana
        buenos.sort(key=unidad); med = unidad(buenos[(len(buenos) - 1) // 2])
        salida.append(next(r for r in buenos if unidad(r) >= .3 * med))
    if len(salida) > 2:         # muy por encima de las demas tiendas: es otro producto o una presentacion especial
        med = sorted(map(unidad, salida))[(len(salida) - 1) // 2]; salida = [r for r in salida if unidad(r) <= 3.5 * med]
    if k in PLAZAS: salida.append(PLAZAS[k])
    salida.sort(key=unidad)
    return k, [{c: (round(v, 3) if isinstance(v, float) else v) for c, v in r.items() if v != ''} for r in salida]

# ---------- plazas y frigorificos: precio al por mayor, DANE ----------
MES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split()
PLAZAS, SEMANA, ANTES = {}, {}, {}
SIPSA = {'Punta de anca': 'carne de res punta de anca', 'Churrasco de res': 'carne de res chatas', 'Lomo ancho de res': 'carne de res chatas', 'Carne magra de res': 'carne de res (muchacho|bola de pierna|centro de pierna|cadera|bota)',
 'Carne molida magra': 'carne de res molida murillo', 'Lomo de cerdo': 'carne de cerdo lomo sin hueso', 'Pechuga de pollo': 'pechuga de pollo', 'Tilapia': 'tilapia filete', 'Trucha': 'trucha', 'Huevo': 'huevo rojo a$',
 'Cuajada': 'queso cuajada', 'Queso campesino bajo en sal': 'queso campesino', 'Avena en hojuelas': 'avena en hojuelas', 'Arroz': 'arroz de primera', 'Lentejas': 'lenteja', 'Fríjol cargamanto': 'frijol cargamanto rojo', 'Garbanzo': 'garbanzo',
 'Papaya': 'papaya', 'Banano': 'banano (uraba|criollo)', 'Manzana': 'manzana', 'Piña': 'pina', 'Mango': 'mango', 'Fresa': 'fresa', 'Mandarina': 'mandarina', 'Pera': 'pera', 'Limón': 'limon', 'Tomate': 'tomate (chonto|larga vida)',
 'Cebolla larga': 'cebolla junca', 'Cebolla cabezona': 'cebolla cabezona blanca', 'Cilantro': 'cilantro', 'Zanahoria': 'zanahoria', 'Ahuyama': 'ahuyama', 'Espinaca': 'espinaca', 'Habichuela': 'habichuela', 'Brócoli': 'brocoli',
 'Lechuga': 'lechuga batavia', 'Pepino': 'pepino cohombro', 'Aguacate': 'aguacate', 'Papa': 'papa (parda|unica|superior|capira|sabanera)', 'Papa criolla': 'papa criolla', 'Yuca': 'yuca', 'Plátano verde': 'platano harton verde',
 'Mazorca': 'chocolo mazorca', 'Calabacín': 'calabacin', 'Kiwi': 'kiwi', 'Uchuva': 'uchuva', 'Guayaba': 'guayaba pera', 'Naranja': 'naranja', 'Melón': 'melon cantalup', 'Uvas': 'uva', 'Granadilla': 'granadilla', 'Arándanos': 'arandano', 'Pimentón': 'pimenton', 'Remolacha': 'remolacha', 'Apio': 'apio'}

def boletin():
    """Anexo del boletin semanal mas reciente. La semana va de sabado a viernes."""
    v = HOY - datetime.timedelta(days=(HOY.weekday() - 4) % 7 or 7); f = lambda d: f'{d.day:02d}{MES[d.month - 1]}'
    for _ in range(5):
        s = v - datetime.timedelta(days=6)
        for fin in (f'-{v.year}', str(v.year)):
            url = f'https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSASemanal-{f(s)}{f(v)}{fin}.xlsx'
            for espera in (0, 3, 6):
                time.sleep(espera); r = subprocess.run(['curl', '-sSL', '-m', '40', '-w', '%{stderr}%{http_code}', url], capture_output=True)
                if zipfile.is_zipfile(io.BytesIO(r.stdout)): return s, v, url, r.stdout
                if r.stderr.strip().endswith(b'404'): break
        v -= datetime.timedelta(days=7)
    return None

def filas(b):
    """Filas (producto, mercado, precio medio) de todas las hojas del anexo."""
    z = zipfile.ZipFile(io.BytesIO(b)); X = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    txt = [''.join(t.text or '' for t in si.iter(X + 't')) for si in ET.fromstring(z.read('xl/sharedStrings.xml'))]
    for h in z.namelist():
        if not re.match(r'xl/worksheets/sheet\d+\.xml', h): continue
        for fila in ET.fromstring(z.read(h)).iter(X + 'row'):
            c = {}
            for e in fila.iter(X + 'c'):
                v = e.find(X + 'v')
                if v is not None and v.text: c[re.match('[A-Z]+', e.get('r'))[0]] = txt[int(v.text)] if e.get('t') == 's' else v.text
            if 'Bogot' in str(c.get('B', '')) and re.fullmatch(r'\d+(\.\d+)?', str(c.get('E', ''))): yield c['A'].strip(), re.sub(r'^Bogotá, D\.C\., ', '', c['B']).strip(), float(c['E'])

ASAR_PLAZA = {'res': 'carne de res (punta de anca|chatas|lomo fino|centro de pierna)', 'cerdo': 'carne de cerdo (lomo sin hueso|costilla|pernil sin hueso)', 'pollo': 'pechuga de pollo|muslos de pollo sin rabadilla|pierna pernil sin rabadilla'}

def plazas():
    """Llena PLAZAS con el mercado mas barato de cada producto y devuelve los cortes para asar."""
    b = boletin()
    if not b:           # el DANE no respondio: siguen los precios de plaza de la lectura pasada, con su fecha
        print('sin boletin de plazas: uso el anterior', file=sys.stderr)
        SEMANA.update(ANTES.get('plazas') or {}); PLAZAS.update({k: r for k, l in ANTES.get('ing', {}).items() for r in l if r.get('m')})
        return [x for x in ANTES.get('ofertas', []) if x.get('m')]
    SEMANA.update(desde=b[0].isoformat(), hasta=b[1].isoformat(), u=b[2]); todo = [(norm(p), p, m, v) for p, m, v in filas(b[3])]
    def menor(patron): return min((x for x in todo if re.match(patron, x[0])), key=lambda x: x[3], default=None)
    def hacer(x): return dict(t='Plazas', n=f'{x[1]}. {x[2]}', p=round(x[3]), l=round(x[3]), d=0, u=b[2], m=1)
    for k, patron in SIPSA.items():
        x = menor(patron)
        if not x: continue
        r = hacer(x); peso = 450 if k == 'Lechuga' else R[k][3]
        if k == 'Huevo': r['und'] = x[3]
        else:
            r['g'] = x[3] / 1000; r['e'] = 'por kilo'
            if peso: r['und'] = r['g'] * peso
        PLAZAS[k] = r
    salida = []
    for a, patron in ASAR_PLAZA.items():
        for q in sorted({x[0] for x in todo if re.match(patron, x[0])}):
            x = menor(re.escape(q).replace('\\ ', ' ') + '$'); r = hacer(x); r.update(cat='Carnes de asar', a=a, k=r['p'], e='por kilo'); salida.append(r)
    return salida

def folleto():
    """Productos del folleto de Ara. Vencido el folleto solo queda el precio regular, si lo decia."""
    f = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'folleto-ara.json'))); vence = f['hasta'] < HOY.isoformat()
    TIENDA['Ara'] = 'Ara'
    for n, p, l, cat in f['productos']:
        if vence and not l: continue
        x = producto('Ara', n, float(l if vence else p), float(l), f['url'], False, cat)
        if not vence: x['h'] = f['hasta']
        FOLLETO.append(x)
    del TIENDA['Ara']

# cortes para asar, por animal. Lo ahumado, relleno, apanado o adobado no entra: trae sal o grasa de mas
CORTE = {'res': r'churrasco|punta (de )?anca|baby beef|\bchatas?\b|\bbife|lomo (fino|ancho|viche|biche)|solomo|asado de tira|picana|entrana|tomahawk|t bone|new york|ojo de|sobrebarriga|costilla|vacio argentino|colita de cuadril|sirloin|\bpara asar\b|asar especial|parrillada',
         'cerdo': r'chuleta|lomo|lomito|canon|solomito|costilla|bondiola|pernil|punta (de )?anca|brocheta|chuzo',
         'pollo': r'pechuga|muslo|pernil|pierna|\balas?\b|pollo.*(entero|sin viscera)|medio pollo|churrasco|chuzo|brocheta'}
NOASAR = r'apanad|nugget|rell|jamon|ahum|soya|colanta|zenu|suprema|cena|fantasia|desmech|croquet|milanesa|hambur|molid|salchi|chorizo|tajad|sals|galantina|carcasa|descontin|inactiv|empaniz|broaster|adobad|bbq|finas h|sopa|caldo|perro|gato|especialidad|navid|pavo|cordero|conejo|pescad|snack|chicharron|tocin|ranchera|galleta|hueso|colageno'
ASADOS = ['churrasco', 'punta de anca', 'baby beef', 'chatas', 'bife', 'new york', 'asado de tira', 'lomo fino', 'sobrebarriga', 'costilla res', 'lomo cerdo', 'canon cerdo', 'chuleta cerdo', 'solomito cerdo', 'costilla cerdo',
          'pernil cerdo', 'bondiola', 'pechuga sin piel', 'pechuga pollo', 'contramuslo', 'muslo pollo', 'pernil pollo', 'alas pollo', 'pollo entero', 'chuzo']

def animal(n, cat):
    """Devuelve res, cerdo o pollo si es un corte para asar; si no, vacio."""
    c = re.sub(FRESCO, '', norm(cat).replace('carne y pollo', ''))
    if re.search(NOASAR, n + ' ' + c) or not re.search(r'carne|res\b|cerdo|pollo|aves', c + ' ' + n): return ''
    a = 'cerdo' if re.search('cerdo|fazenda', n + ' ' + c) else 'pollo' if re.search(r'pollo|aves|pechuga|muslo', n + ' ' + c) else 'res'
    return a if re.search(CORTE[a], n) else ''

def fila(x, nombre):
    """Registro de la lista. Todo con rebaja desde 5 %; los cortes para asar entran tambien sin rebaja si se sabe el kilo."""
    n = norm(x['n']); c = 'Pescado' if 'pescad' in norm(x['cat']).replace('pollo carne y pescado', '') else nombre
    a = animal(n, x['cat']) if c == 'Carnes y pollo' else ''
    r = {k: x[k] for k in 'tnpldu'}; r['cat'] = 'Carnes de asar' if a else c
    if a: r['a'] = a
    if miercoles(x): r['w'] = 3
    if x['porkg']: r['k'] = x['p']; r['e'] = 'por kilo'
    elif x['g'] and x['g'] >= 100 and c in ('Carnes y pollo', 'Pescado', 'Frutas y verduras'): r['k'] = round(x['p'] / x['g'] * 1000)
    if a and r.get('k', 0) > {'res': 200000, 'cerdo': 60000, 'pollo': 45000}[a]: return None      # curados o precios de relleno del catalogo
    return r if x['d'] >= 5 or (a and r.get('k')) else None

def fila(x, nombre, siempre=False):
    """Registro de la lista. Todo con rebaja desde 5 %; los cortes para asar entran tambien sin rebaja si se sabe el kilo."""
    c = 'Pescado' if re.search('pescad|marisco', re.sub(FRESCO, '', norm(x['cat']))) else nombre
    a = animal(norm(x['n']), x['cat']) if c == 'Carnes y pollo' else ''
    r = {k: x[k] for k in 'tnpldu'}; r['cat'] = 'Carnes de asar' if a else c
    if a: r['a'] = a
    if miercoles(x): r['w'] = 3
    if x['porkg']: r['k'] = x['p']; r['e'] = 'por kilo'
    elif x['g'] and x['g'] >= 100 and c in ('Carnes y pollo', 'Pescado', 'Frutas y verduras'): r['k'] = round(x['p'] / x['g'] * 1000)
    for k in ('h', 'x'):
        if x.get(k): r[k] = x[k]
    if a and r.get('k', 0) > {'res': 200000, 'cerdo': 60000, 'pollo': 45000}[a]: return None      # curados o precios de relleno del catalogo
    return r if siempre or x['d'] >= 5 or x.get('x') or (a and r.get('k')) else None

def asados(tarea):
    host, q = tarea; salida = []
    for p in pedir(host, q.replace(' ', '%20') + '?_from=0&_to=49' if host == J else q.replace(' ', '-')):
        x = leer(host, p)
        if not x or 'supermercado' not in norm(x['cat']): continue
        r = fila(x, 'Carnes y pollo')
        if r and r['cat'] == 'Carnes de asar': salida.append(r)
    return salida

CATS = [('carne-y-pollo', 'pollo-carne-y-pescado', 'Carnes y pollo'), ('pescados-y-mariscos', None, 'Pescado'), ('frutas-y-verduras', 'frutas-y-verduras', 'Frutas y verduras'),
        ('lacteos-huevos-y-refrigerados', 'huevos-y-derivados-lacteos', 'Lácteos y huevos'), ('despensa', 'despensa', 'Despensa'), ('panaderia-y-pasteleria', 'panaderia', 'Panadería'),
        (None, 'refrigerados', 'Lácteos y huevos'), ('platos-preparados', 'congelados', 'Congelados y listos'), ('bebidas', 'bebidas', 'Bebidas'), ('pasabocas', 'pasabocas-y-helados', 'Pasabocas')]

def ofertas(tarea):
    host, slug, nombre = tarea; salida = []; paso = 50 if host == J else 10
    for pag in range(8 if host == J else 1):
        fin = f'?O=OrderByBestDiscountDESC&_from={pag * paso}&_to={pag * paso + paso - 1}' if host == J else '?O=OrderByBestDiscountDESC'
        l = pedir(host, f'supermercado/{slug}{fin}'); con = 0
        for p in l:
            x = leer(host, p)
            if not x or x['d'] < 5: continue
            con += 1; r = fila(x, nombre)
            if r: salida.append(r)
        if len(l) < paso or not con: break
    return salida

# secciones de Makro: codigo de la direccion, animal para reconocer los cortes, nombre en la app
SECCION = [('CP_04/CP_04_02/CP_04_02_01', 'carne de res', 'Carnes y pollo'), ('CP_04/CP_04_02/CP_04_02_03', 'carne de cerdo', 'Carnes y pollo'), ('CP_04/CP_04_02/CP_04_02_05', 'pollo', 'Carnes y pollo'), ('CP_04/CP_04_02/CP_04_02_04', 'pescado', 'Pescado'),
           ('CP_01/CP_01_03/CP_01_03_01', '', 'Frutas y verduras'), ('CP_01/CP_01_03/CP_01_03_02', '', 'Frutas y verduras'), ('CP_01/CP_01_03/CP_01_03_03', '', 'Frutas y verduras'),
           ('CP_01/CP_01_01/CP_01_01_01', '', 'Lácteos y huevos'), ('CP_01/CP_01_01/CP_01_01_02', '', 'Lácteos y huevos'), ('CP_01/CP_01_01/CP_01_01_05', '', 'Lácteos y huevos'),
           ('CP_01/CP_01_02/CP_01_02_02', '', 'Panadería'), ('CP_01/CP_01_02/CP_01_02_03', '', 'Despensa'), ('CP_01/CP_01_02/CP_01_02_06', '', 'Despensa'), ('CP_01/CP_01_02/CP_01_02_08', '', 'Despensa'), ('CP_01/CP_01_02/CP_01_02_10', '', 'Despensa')]
def seccion(s): return [r for r in (fila(x, s[2]) for x in makro('ca/a/b/c/' + s[0], s[1])) if r]

def rubro(cat):
    n = norm(cat)
    for patron, nombre in ((FRESCO, 'Carnes y pollo'), ('fruta', 'Frutas y verduras'), ('lacteo|huevo', 'Lácteos y huevos'), ('panaderia', 'Panadería'), ('congelad', 'Congelados y listos')):
        if re.search(patron, n): return nombre
    return 'Despensa'

def bolsos(tarea):
    """Loncheras para llevar comida. Fuera los pasabocas que se llaman lonchera y los modelos para niños."""
    host, q = tarea; salida = []
    for p in pedir(host, q):
        x = leer(host, p); n = norm(x['n']) if x else ''
        if re.search(r'^(lonchera|bolso termico)', n) and x['p'] >= 12000 and not re.search(r'kids|infantil|liciencia|licencia|peppa|stitch|luna|scribe|unicorn|dino|mermaid|minecraft|melody|electric|surtid|\bund?\b.*\bg\b', n): salida.append({c: x[c] for c in 'tnpldu'})
    return salida

def main(base, destino):
    b0 = json.load(open(base)); SECCIONES.update({i[0]: i[3] for p in b0['platos'] + b0['loncheras'] for i in p['ing']}); SECCIONES.update({x['n']: x['sec'] for x in b0['nuevos']})
    for k in ('Tofu', 'Sardinas en salsa de tomate'): SECCIONES[k] = ''        # cada tienda los pone en una seccion distinta
    usados = sorted(SECCIONES)
    falta = [u for u in usados if u not in R]
    if falta: print('ingredientes sin regla:', falta)
    sub = ['frutas-y-verduras/frutas', 'frutas-y-verduras/verduras', 'pollo-carne-y-pescado/aves', 'pollo-carne-y-pescado/carne-de-cerdo', 'pollo-carne-y-pescado/carnes-de-res-y-otras', 'pollo-carne-y-pescado/pescaderia',
           'despensa/arroces-empacados-y-granel', 'despensa/granos', 'despensa/cereales', 'despensa/carnes-enlatadas', 'despensa/aceites', 'despensa/harinas', 'desayuno/lacteos', 'desayuno/arepas', 'desayuno/pan-empacado']
    nom = {'frutas-y-verduras': 'Frutas y verduras', 'pollo-carne-y-pescado': 'Carnes y pollo', 'despensa': 'Despensa'}
    tareas = [(J, a, n) for a, b, n in CATS if a] + [(O, b, n) for a, b, n in CATS if b] + [(O, s, nom.get(s.split('/')[0], 'Panadería' if 'pan' in s or 'arepa' in s else 'Lácteos y huevos')) for s in sub]
    tareas += [(J, 'carne-y-pollo/carne-res', 'Carnes y pollo')]
    if os.path.exists(destino): ANTES.update(json.load(open(destino)))
    folleto(); ciudad(O, '-74.0347065,4.68755026')         # punto de la tienda de Bogota que usa su propio selector
    with ThreadPoolExecutor(30) as e:
        rev = e.submit(plazas); dirs = e.submit(direcciones); b = e.map(ofertas, tareas); c = e.map(asados, [(h, q) for q in ASADOS for h in (J, O)]); s = e.map(seccion, SECCION)
        lon = e.map(bolsos, [(J, 'lonchera?_from=0&_to=49'), (J, 'lonchera%20termica?_from=0&_to=49'), (J, 'lonchera%20totto?_from=0&_to=49'), (O, 'lonchera'), (O, 'lonchera-termica'), (O, 'bolso-termico'), (D, 'lonchera?_from=0&_to=20')])
        t = [(h, x) for h in ENTERO for x in ENTERO[h]]
        for (h, _), l in zip(t, list(e.map(catalogo, t))): CATALOGO.setdefault(h, []).extend(l)
        de_plaza = rev.result(); URLS.extend(dirs.result())
        cortes = sorted((u for u in URLS if re.search('^(churrasco|punta de anca|baby beef|chata|bife|lomo|chuleta|costilla|solomito|pernil|bondiola|filete de pechuga|pechuga|muslo|contramuslo|asado de tira|new york|picana)', palabras(u)) and not re.search(NOASAR, palabras(u))), key=len)[:40]
        ing = dict(e.map(ingrediente, [u for u in usados if u in R])); list(e.map(pagina, cortes))
        of = [x for l in list(b) + list(c) + list(s) for x in l]; lon = sorted({(x['t'], re.sub(r'\b(azul|morad[oa]|negr[oa]|rosad[oa]|glitter|roj[oa]|verde|gris|black|beige|neo|eternity|checks|dark)\b', '', norm(x['n'])).split('  ')[0].strip()): x for l in lon for x in l}.values(), key=lambda x: (-x['d'], x['p']))[:16]
    vistos_c = [x for x in PAGINAS.values() if x and COMIDA.search(norm(x['cat']))]
    of += [r for r in (fila(x, rubro(x['cat']), h == D and bool(re.search(FRESCO + '|frutas', norm(x['cat'])))) for h, l in list(CATALOGO.items()) + [(C, vistos_c), ('Ara', FOLLETO)] for x in l) if r] + de_plaza
    unicos = {}
    for x in of:
        k = x['u'] if x['t'] not in ('Plazas', 'Ara') else x['n']
        if k not in unicos or x['cat'] == 'Carnes de asar': unicos[k] = x
    of = sorted(unicos.values(), key=lambda x: -x['d'])
    with open(destino, 'w') as f:
        f.write('{"fecha":"%s",\n"plazas":%s,\n"ing":{\n' % (HOY.isoformat(), json.dumps(SEMANA)) + ',\n'.join(json.dumps(k, ensure_ascii=False) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in ing.items()) + '},\n"loncheras":' + json.dumps(lon, ensure_ascii=False, separators=(',', ':')) + ',\n"ofertas":[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in of) + '\n]}\n')
    print(len(ing), 'ingredientes;', 'sin precio:', [k for k, v in ing.items() if not v])
    for t in list(TIENDA.values()) + ['Ara', 'Plazas']: print(f"{t}: {sum(any(r['t'] == t for r in v) for v in ing.values())} ingredientes, {sum(x['t'] == t for x in of)} en la lista, {sum(x['t'] == t and (x['d'] > 0 or 'x' in x) for x in of)} con rebaja")

if __name__ == '__main__': main(*sys.argv[1:3])

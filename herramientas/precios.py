#!/usr/bin/env python3
"""Arma chef/precios.json con el catalogo publico de Jumbo y Olimpica.

Uso: python3 herramientas/precios.py chef/base.json chef/precios.json
- Solo consultas publicas, con pausa entre una y otra. Olimpica pide no usar & ni % en las direcciones: se respeta.
- Un producto solo sirve para calcular una receta si su nombre o unidad dice cuanto trae.
"""
import datetime, json, re, subprocess, sys, time, unicodedata
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

HOY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=5)).date()   # Bogota
J, O = 'www.jumbocolombia.com', 'www.olimpica.com'
TIENDA = {J: 'Jumbo', O: 'Olímpica'}

def norm(t):
    t = unicodedata.normalize('NFD', t.lower())
    return re.sub(r'[^a-z0-9]+', ' ', ''.join(c for c in t if not unicodedata.combining(c))).strip()

def pedir(host, ruta):
    for intento in range(2):
        r = subprocess.run(['curl', '-sSL', '-m', '25', f'https://{host}/api/catalog_system/pub/products/search/{ruta}'], capture_output=True, text=True)
        time.sleep(.3)
        try:
            d = json.loads(r.stdout)
            return d if isinstance(d, list) else []
        except ValueError:
            time.sleep(1)
    print('sin respuesta', host, ruta, file=sys.stderr)
    return []

def leer(host, p):
    i = p['items'][0]; o = i['sellers'][0]['commertialOffer']
    precio, lista = float(o['Price']), float(o['ListPrice'])
    if o['AvailableQuantity'] <= 0 or precio < 300 or precio in (100000.0,): return None
    nombre = re.sub(r'\s+', ' ', p['productName']).strip()
    if nombre.isupper(): nombre = nombre.capitalize()
    m = float(i['unitMultiplier'] or 1); porkg = i['measurementUnit'] == 'kg'
    n = norm(nombre); g = None
    crudo = nombre.lower().replace(',', '.')
    if porkg: g = 1000.0
    elif re.search(r'\bx ?(1 )?k(g|ilo|l)\b|\bkg$', n) and not re.search(r'\d ?kg', n.replace('1 kg', '')): g = 1000.0
    else:
        q = re.findall(r'(\d+(?:\.\d+)?)\s*(kg|kilos?|gramos|grs?|g|lts?|litros?|l|ml)\b', crudo)
        if q:
            v, u = q[-1]; g = float(v) * (1000 if u[0] in 'k' or u in ('l', 'lt', 'lts', 'litro', 'litros') else 1)
    und = None
    q = re.search(r'x ?(\d+) ?(unds?|unidades|un)\b|(\d+) ?(unds?|unidades|un)\b', n)
    if q: und = int(q.group(1) or q.group(3))
    d = round((1 - precio / lista) * 100) if lista > precio else 0
    return dict(t=TIENDA[host], n=nombre, p=round(precio), l=round(lista), d=d, u=quote(p['link'].replace('http://', 'https://'), safe=':/%?=&'), g=g, und=und, porkg=porkg, cat=(p['categories'] or [''])[0])

# ingrediente: (busqueda, debe tener, no debe tener, gramos por unidad de receta, tamaño maximo en g)
R = {
 'Churrasco de res': ('churrasco', 'churrasco', 'pollo|pavo|kit|combo|papa', 0, 2500), 'Punta de anca': ('punta de anca', 'punta (de )?anca', 'cerdo|fazenda|bufalo|hamburguesa|american', 0, 2500),
 'Baby beef': ('baby beef', 'baby beef', 'soya', 0, 2500), 'Lomo ancho de res': ('lomo ancho', 'lomo ancho|chata|bife', 'cordero|uruguay|american|cerdo|vassel|rta', 0, 2500),
 'Pechuga de pollo': ('pechuga sin piel|pechuga', 'pechuga', 'apanad|ahumad|jamon|pavo|cocid|desmech|nugget|snack|perro|gato|rellen|adobad|marinad|mdo|bbq|con piel|broaster|empaniz', 0, 2500), 'Muslo de pollo sin piel': ('muslo', 'muslo', 'pavo', 0, 2500),
 'Tilapia': ('tilapia', 'tilapia', 'apanad', 0, 1500), 'Trucha': ('trucha', 'trucha', 'ahumad|salsa', 0, 1500), 'Carne magra de res': ('muchacho', 'muchacho', 'rellen', 0, 2500),
 'Carne molida magra': ('carne molida especial|carne molida baja grasa', 'molida.*(especial|baja en grasa)', 'cerdo|cordero|adobad|soya|hamburg|fusion|pavo', 0, 2500), 'Lomo de cerdo': ('lomo cerdo|canon cerdo', 'lomo.*cerdo|cerdo.*lomo', 'ahumad|canad|rellen|adobad|bbq|jamon|perro|cena|tajad', 0, 2500),
 'Chuleta de cerdo': ('chuleta cerdo', 'chuleta.*cerdo|cerdo.*chuleta', 'ahumad|adobad|bbq|apanad|rellen|pavo|con piel|prim prov', 0, 2500), 'Contramuslo de pollo sin piel': ('contramuslo sin piel|contramuslo', 'contra ?muslo.*sin piel', 'marinad|mdo|pavo|chuzo|adobad|filete', 0, 2600),
 'Atún en agua': ('atun agua', 'atun.*agua', '3und|4und|x3|x4|x 3|x 4|rallado|gato', 1, 200), 'Huevo': ('huevo', '^huevo', 'codorniz|liquid|chocolat|sorpresa|molde|kosher', 1, 0),
 'Leche descremada': ('leche descremada', 'leche.*descremada', 'semi|polvo|x6|6 ?und|x 6|condensada', 0, 1200), 'Yogur natural sin azúcar': ('yogur griego|yogur natural|yogurt natural', 'griego.*natural|natural.*griego|natural.*sin (dulce|azucar)', 'bebible|vainilla|sabor|fruta|cereal|helado|arandan', 0, 1800),
 'Cuajada': ('cuajada', 'cuajada', 'chicharron|yogur', 0, 600), 'Queso campesino bajo en sal': ('queso campesino', 'queso.*campesino', 'arepa', 0, 600), 'Pan integral': ('pan integral', '^pan .*integral', 'pasas|uva|nuez|nueces|arandano|fruto|bosque|perro|hambur', 28, 800),
 'Arepa de maíz': ('arepa', 'arepa', 'queso|mantequilla|harina|dulce|parrilla|pasaboca|mezcla|choclo|huevo|yuca|chocolo|mini|tosti', 1, 0), 'Tortilla de maíz': ('tortilla maiz', 'tortilla.*maiz|maiz.*tortilla', 'chip|snack|pasaboca|frita', 1, 0),
 'Avena en hojuelas': ('avena hojuelas', 'avena.*hojuela|hojuela.*avena', 'chocolate|frutos|granola|x12', 0, 1100), 'Arroz': ('arroz', '^arroz', 'leche|integral|pollo|paca|bulto|vinagre|harina|chino|parboil|bolsa|coco', 0, 3100), 'Lentejas': ('lenteja', '^lenteja', 'san jorge|roja|zanahoria|papa', 0, 1100),
 'Fríjol cargamanto': ('frijol cargamanto', 'frijol.*cargamanto', 'hidratad|lista|antioquen', 0, 1100), 'Garbanzo': ('garbanzo', '^garbanzo', 'fresco|san jorge|coruna|natural|harina|hidratad', 0, 1100),
 'Papaya': ('papaya', '^papaya', 'jugo|pulpa|gel', 0, 2100), 'Banano': ('banano', '^banano', 'bocadillo|baby|rinonera|trekking', 120, 2100), 'Manzana': ('manzana', '^manzana', 'pure|jugo', 150, 2100), 'Piña': ('pina', '^pina', 'trozo|rodaja|picada|colada|jugo|lata|mermelad|congelad|paleta|deshidrat|chefs', 0, 2100), 'Mango': ('mango', '^mango', 'congelad|pulpa|viche|azucar|biche|chutney|salsa|jugo|hit', 300, 2100), 'Fresa': ('fresa', '^fresa', 'congelad|pulpa', 0, 1100),
 'Mandarina': ('mandarina', '^mandarina', 'jugo', 120, 2100), 'Pera': ('pera', '^pera', 'asiatica|forelle', 160, 2100), 'Limón': ('limon', '^limon', 'amarillo|mandarina|importado', 60, 2100), 'Tomate': ('tomate chonto', '^tomate.*(chonto|milano|larga vida|rio grande)', 'cherry|arbol|colavita', 120, 2100),
 'Cebolla larga': ('cebolla larga', '^cebolla.*larga', '', 60, 1100), 'Cebolla cabezona': ('cebolla cabezona', '^cebolla.*cabezona|^paquete cebolla', '', 150, 2100), 'Cilantro': ('cilantro', '^cilantro', 'granaroma|ebron|badia|escama', 40, 1100), 'Zanahoria': ('zanahoria', '^zanahoria', 'baby|palito|rallad', 100, 2100),
 'Ahuyama': ('ahuyama', '^ahuyama', 'crema|semilla', 0, 4100), 'Espinaca': ('espinaca', '^espinaca', 'baby|congelad', 0, 1100), 'Habichuela': ('habichuela', '^habichuela', 'congelad', 0, 1100), 'Brócoli': ('brocoli', '^brocoli', 'congelad|germinad', 0, 1100), 'Lechuga': ('lechuga', '^lechuga.*(batavia|crespa|romana|lisa)', 'morada|mixta', 1, 1100),
 'Pepino': ('pepino', '^pepino cohombro', '', 300, 2100), 'Aguacate': ('aguacate', '^aguacate', 'aceite|pulpa|plancha', 220, 2100), 'Papa': ('papa pastusa', '^papa (pastusa|sabanera|nevada|r12|capira|unica|parda)', '', 0, 3100), 'Papa criolla': ('papa criolla', '^papa criolla', 'congelad|frita', 0, 2100), 'Yuca': ('yuca', '^yuca', 'mccain|rapi|matera|monterojo|chip|palito', 0, 2100),
 'Plátano verde': ('platano verde', '^platano.*verde', 'congelad|chip', 250, 2100), 'Mazorca': ('mazorca', '^mazorca', '', 250, 2100), 'Calabacín': ('calabacin', '^calabacin', '', 250, 1100), 'Pimentón': ('pimenton', '^pimenton', 'ahumad|dulce|picante|lata', 150, 1100), 'Remolacha': ('remolacha', '^remolacha', 'cocid', 0, 1100),
 'Guascas': ('guascas', 'guasca', '', 20, 1100), 'Champiñones': ('champinon', '^champinon', 'enlatad|salsa|crema|conserva', 0, 600), 'Arveja verde': ('arveja', '^arveja', 'seca|zenu|alfresco|diana|zanahoria|500 g|granel', 0, 1100), 'Apio': ('apio', '^apio', '', 50, 1100), 'Canela': ('canela', 'canela', 'avena|te |azucar|galleta|infusion|incienso|vela', 1, 60),
}

def miercoles(x):
    """Miercoles de plaza: la rebaja de frutas y verduras de Olimpica dura solo ese dia."""
    return HOY.weekday() == 2 and x['t'] == 'Olímpica' and x['d'] >= 15 and 'frutas y verduras' in norm(x['cat'])

def ingrediente(k):
    qs, si, no, peso, tope = R[k]; salida = []
    for host in (J, O):
        vistos = []
        for q in qs.split('|'): vistos += pedir(host, q.replace(' ', '%20') + '?_from=0&_to=49' if host == J else q.replace(' ', '-'))
        if host == O and ' ' in qs: vistos += pedir(host, qs.split(' ')[0])
        buenos = []
        for p in vistos:
            x = leer(host, p)
            if not x: continue
            n = norm(x['n'])
            if re.search('descontinu|inactiv', n) or not re.search(si, n) or (no and re.search(no, n)) or not re.search('supermercado', norm(x['cat'])): continue
            r = {c: x[c] for c in 'tnpldu'}
            if k in ('Huevo', 'Arepa de maíz', 'Tortilla de maíz'):
                if not x['und'] or x['und'] < 4 or x['und'] > 30: continue
                r['und'] = x['p'] / x['und']
            elif k == 'Lechuga':                        # se compra entera: el precio es por lechuga, no por gramo
                q = re.search(r'(\d+) ?gr?', n)
                r['und'] = x['p'] / 1000 * (float(q.group(1)) if q else 450) if x['porkg'] or x['g'] == 1000 else x['p']
                if x['porkg']: r['e'] = 'por kilo'
            elif k == 'Atún en agua':
                if not x['g'] or not 90 <= x['g'] <= tope: continue
                r['und'] = x['p']
            else:
                if not x['g'] or x['g'] > tope: continue
                r['g'] = x['p'] / x['g']
                if peso: r['und'] = r['g'] * peso
                if x['porkg']: r['e'] = 'por kilo'
            if miercoles(x): r['w'] = 3
            buenos.append(r)
        buenos.sort(key=lambda r: r.get('g') or r['und'])
        # un precio absurdamente bajo casi siempre es un error de catalogo: se exige al menos 30 % de la mediana
        if buenos:
            med = sorted(r.get('g') or r['und'] for r in buenos)[(len(buenos) - 1) // 2]
            buenos = [r for r in buenos if (r.get('g') or r['und']) >= .3 * med]
            salida.append({c: (round(v, 3) if isinstance(v, float) else v) for c, v in buenos[0].items() if v != ''})
    salida.sort(key=lambda r: r.get('g') or r['und'])
    return k, salida

# cortes para asar, por animal. Lo ahumado, relleno, apanado o adobado no entra: trae sal o grasa de mas
CORTE = {'res': r'churrasco|punta (de )?anca|baby beef|\bchatas?\b|\bbife|lomo (fino|ancho|viche|biche)|solomo|asado de tira|picana|entrana|tomahawk|t bone|new york|ojo de|sobrebarriga|costilla',
         'cerdo': r'chuleta|lomo|lomito|canon|solomito|costilla|bondiola|pernil|punta (de )?anca|brocheta|chuzo',
         'pollo': r'pechuga|muslo|pernil|pierna|\balas?\b|pollo.*(entero|sin viscera)|medio pollo|churrasco|chuzo|brocheta'}
NOASAR = r'apanad|nugget|rell|jamon|ahum|soya|colanta|zenu|suprema|cena|fantasia|desmech|croquet|milanesa|hambur|molid|salchi|chorizo|tajad|sals|galantina|carcasa|descontin|inactiv|empaniz|broaster|adobad|bbq|finas h|sopa|caldo|perro|gato|especialidad|navid|pavo|cordero|conejo|pescad|snack|chicharron|tocin'
ASADOS = ['churrasco', 'punta de anca', 'baby beef', 'chatas', 'bife', 'new york', 'asado de tira', 'lomo fino', 'sobrebarriga', 'costilla res', 'lomo cerdo', 'canon cerdo', 'chuleta cerdo', 'solomito cerdo', 'costilla cerdo',
          'pernil cerdo', 'bondiola', 'pechuga sin piel', 'pechuga pollo', 'contramuslo', 'muslo pollo', 'pernil pollo', 'alas pollo', 'pollo entero', 'chuzo']

def animal(n, cat):
    """Devuelve res, cerdo o pollo si es un corte para asar; si no, vacio."""
    c = norm(cat).replace('carne y pollo', '').replace('pollo carne y pescado', '')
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

def main(base, destino):
    usados = sorted({i[0] for p in json.load(open(base))['platos'] for i in p['ing']})
    falta = [u for u in usados if u not in R]
    if falta: print('ingredientes sin regla:', falta)
    sub = ['frutas-y-verduras/frutas', 'frutas-y-verduras/verduras', 'pollo-carne-y-pescado/aves', 'pollo-carne-y-pescado/carne-de-cerdo', 'pollo-carne-y-pescado/carnes-de-res-y-otras', 'pollo-carne-y-pescado/pescaderia',
           'despensa/arroces-empacados-y-granel', 'despensa/granos', 'despensa/cereales', 'despensa/carnes-enlatadas', 'despensa/aceites', 'despensa/harinas', 'desayuno/lacteos', 'desayuno/arepas', 'desayuno/pan-empacado']
    nom = {'frutas-y-verduras': 'Frutas y verduras', 'pollo-carne-y-pescado': 'Carnes y pollo', 'despensa': 'Despensa'}
    tareas = [(J, a, n) for a, b, n in CATS if a] + [(O, b, n) for a, b, n in CATS if b] + [(O, s, nom.get(s.split('/')[0], 'Panadería' if 'pan' in s or 'arepa' in s else 'Lácteos y huevos')) for s in sub]
    tareas += [(J, 'carne-y-pollo/carne-res', 'Carnes y pollo')]
    with ThreadPoolExecutor(6) as e:
        a = e.map(ingrediente, [u for u in usados if u in R]); b = e.map(ofertas, tareas); c = e.map(asados, [(h, q) for q in ASADOS for h in (J, O)])
        ing = dict(a); of = [x for l in list(b) + list(c) for x in l]
    vistos = {}
    for x in of: vistos.setdefault(x['u'], x) if x['cat'] != 'Carnes de asar' else vistos.__setitem__(x['u'], x)
    of = sorted(vistos.values(), key=lambda x: -x['d'])
    hoy = HOY.isoformat()
    with open(destino, 'w') as f:
        f.write('{"fecha":"%s",\n"ing":{\n' % hoy + ',\n'.join(json.dumps(k, ensure_ascii=False) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in ing.items()) + '},\n"ofertas":[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in of) + '\n]}\n')
    print(len(ing), 'ingredientes;', 'sin precio:', [k for k, v in ing.items() if not v]); print(len(of), 'ofertas')

if __name__ == '__main__': main(*sys.argv[1:3])

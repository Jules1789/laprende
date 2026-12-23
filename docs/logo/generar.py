"""Dibuja el logotipo de Laprende. Uso: python docs/logo/generar.py"""
from math import sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT, APP = ROOT / 'docs/logo', ROOT / 'public/marca'
MARK = '#5b2ba6'

# Símbolo: la caja, y dos pinzas que entran y se encuentran formando la L.
SYMBOL = ('M106 12H194A50 50 0 0 1 244 62V150H119L75 194H244A50 50 0 0 1 194 244H62'
          'A50 50 0 0 1 12 194V62A50 50 0 0 1 62 12V181L106 137Z')
# Hasta 32 px: trazos más anchos y alineados a la cuadrícula de 16 px.
SMALL = ('M112 0H208A48 48 0 0 1 256 48V144H134L70 208H256A48 48 0 0 1 208 256H48'
         'A48 48 0 0 1 0 208V48A48 48 0 0 1 48 0V186L112 122Z')
# Íconos del teléfono: fondo completo, porque el sistema recorta las esquinas.
TILE = 'M56 0H104V138L56 186ZM256 152H118L70 200H256Z'
TILE_ROUND = 'M66 0H112V130L66 176ZM256 144H126L80 190H256Z'  # más al centro, para recorte circular

# Letras: trazo de 22, círculos de 51 y 29.
def ring(cx):
    return (f'M{cx} -91A51 51 0 1 0 {cx} 11A51 51 0 1 0 {cx} -91Z'
            f'M{cx} -69A29 29 0 1 1 {cx} -11A29 29 0 1 1 {cx} -69Z')
def stem(x, top, bottom):
    return f'M{x} {top}H{x + 22}V{bottom}H{x}Z'

K = sqrt(29**2 - 11**2)
J = 51 + sqrt(51**2 - 11**2)
C45 = sqrt(.5)
LETTERS = {  # ancho y piezas, desde el borde izquierdo
    'l': (47, ['M0 -151H22V-26A13 13 0 0 0 35 -13H47V9H35A35 35 0 0 1 0 -26Z']),
    'a': (103, [ring(51), stem(81, -89, 9)]),
    'p': (103, [ring(52), stem(0, -89, 53)]),
    'r': (56, [stem(0, -89, 9), 'M11 -70.33A53 53 0 0 1 53 -91H56V-69H53A31 31 0 0 0 22 -38H11Z']),
    'e': (102, [f'M{J:.2f} -29A51 51 0 1 0 {51 + 51 * C45:.2f} {-40 + 51 * C45:.2f}L{51 + 29 * C45:.2f} {-40 + 29 * C45:.2f}'
                f'A29 29 0 0 1 {51 - K:.2f} -29ZM{51 - K:.2f} -51A29 29 0 0 1 {51 + K:.2f} -51Z']),
    'n': (98, [stem(0, -89, 9), 'M11 -72.93A49 49 0 0 1 98 -42V9H76V-42A27 27 0 0 0 22 -42H11Z']),
    'd': (103, [ring(51), stem(81, -151, 9)]),
}
GAPS = [15, 32, 25, 9, 24, 26, 26]  # espacio óptico entre cada par

def word():
    x, out = 0, []
    for letter, gap in zip('laprende', GAPS + [0]):
        width, parts = LETTERS[letter]
        out += [f'<path fill-rule="evenodd" transform="translate({x} 0)" d="{p}"/>' for p in parts]
        x += width + gap
    return ''.join(out), x

def svg(body, box, title='Laprende'):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n'

def lockup(color, ink=None):
    # La l llega al borde superior de la caja, la línea base coincide con la L y la p baja hasta el borde.
    letters, width = word()
    s = 182 / 160
    return svg(f'<path fill="{color}" d="{SYMBOL}"/><g fill="{ink or color}" transform="translate(300 {194 - 9 * s:.2f}) scale({s})">{letters}</g>',
               f'0 0 {300 + width * s + 12:.0f} 256')

def save(path, text):
    path.write_text(text, encoding='utf-8', newline='\n')

if __name__ == '__main__':
    APP.mkdir(exist_ok=True)
    for name, color, ink in [('violeta', MARK, '#1c1730'), ('negro', '#000', None), ('blanco', '#fff', None)]:
        save(OUT / f'laprende-{name}.svg', lockup(color, ink))
        save(OUT / f'simbolo-{name}.svg', svg(f'<path fill="{color}" d="{SYMBOL}"/>', '0 0 256 256'))
    save(APP / 'logo.svg', lockup(MARK, '#1c1730'))
    save(APP / 'icono.svg', svg(f'<path fill="{MARK}" d="{SMALL}"/>', '0 0 256 256'))
    for name, d in [('mosaico', TILE), ('mosaico-circular', TILE_ROUND)]:
        save(OUT / f'{name}.svg', svg(f'<path fill="{MARK}" d="M0 0H256V256H0Z"/><path fill="#fff" d="{d}"/>', '0 0 256 256'))

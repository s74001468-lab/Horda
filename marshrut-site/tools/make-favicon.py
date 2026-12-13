# Значок сайта Хорда: python3 tools/make-favicon.py
# Пишет static/favicon.svg, static/favicon.ico (PNG 16, 32, 48 внутри) и static/apple-touch-icon.png (180 px, без прозрачных углов).
# Знак тот же, что в шапке сайта (LOGO в src/js/app.js): синий квадрат, кольцо и хорда с двумя точками.
# Линии толще, чем в шапке: в 16 px тонкое кольцо пропадает. Без зависимостей: растр считается по расстоянию до фигур.
import math, os, struct, zlib

here = os.path.dirname(os.path.abspath(__file__)) + '/../static/'
BLUE, WHITE, GOLD = (0x2F, 0x4B, 0xFF), (255, 255, 255), (0xFF, 0xC8, 0x3A)
A, B, C, R = (6.0, 16.9), (19.5, 7.5), (14.0, 14.0), 8.5  # концы хорды, центр и радиус кольца в поле 28 на 28


def look(size):
    """Толщины под размер: чем мельче значок, тем жирнее линии"""
    small = size <= 16
    return {'ring': 2.5 if small else 2.0, 'ring_a': 0.62 if small else 0.5, 'chord': 3.3 if small else 2.8, 'dot': 3.1 if small else 2.7}


def svg(k, rx=8):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">'
            f'<rect width="28" height="28" rx="{rx}" fill="#2F4BFF"/>'
            f'<circle cx="14" cy="14" r="8.5" fill="none" stroke="#fff" stroke-opacity="{k["ring_a"]}" stroke-width="{k["ring"]}"/>'
            f'<path d="M6 16.9L19.5 7.5" stroke="#FFC83A" stroke-width="{k["chord"]}" stroke-linecap="round"/>'
            f'<circle cx="6" cy="16.9" r="{k["dot"]}" fill="#fff"/><circle cx="19.5" cy="7.5" r="{k["dot"]}" fill="#fff"/></svg>\n')


def seg_dist(px, py, a, b):
    ax, ay, bx, by = a[0], a[1], b[0], b[1]
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def inside_round_rect(x, y, rx):
    if rx <= 0:
        return 0 <= x <= 28 and 0 <= y <= 28
    qx, qy = abs(x - 14) - (14 - rx), abs(y - 14) - (14 - rx)
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - rx <= 0


def over(dst, color, alpha):
    """Слой поверх точки. dst: [r, g, b, a] с умноженным альфа-каналом"""
    for i in range(3):
        dst[i] = color[i] * alpha + dst[i] * (1 - alpha)
    dst[3] = alpha + dst[3] * (1 - alpha)


def raster(size, rx, ss=5):
    k = look(size)
    rows = []
    for j in range(size):
        row = bytearray([0])  # фильтр строки PNG: без фильтра
        for i in range(size):
            acc = [0.0, 0.0, 0.0, 0.0]
            for sj in range(ss):
                for si in range(ss):
                    x, y = (i + (si + 0.5) / ss) * 28 / size, (j + (sj + 0.5) / ss) * 28 / size
                    p = [0.0, 0.0, 0.0, 0.0]
                    if inside_round_rect(x, y, rx):
                        over(p, BLUE, 1.0)
                        if abs(math.hypot(x - C[0], y - C[1]) - R) <= k['ring'] / 2:
                            over(p, WHITE, k['ring_a'])
                        if seg_dist(x, y, A, B) <= k['chord'] / 2:
                            over(p, GOLD, 1.0)
                        if math.hypot(x - A[0], y - A[1]) <= k['dot'] or math.hypot(x - B[0], y - B[1]) <= k['dot']:
                            over(p, WHITE, 1.0)
                    for c in range(4):
                        acc[c] += p[c]
            a = acc[3] / (ss * ss)
            row += bytes([round(acc[c] / acc[3]) if acc[3] else 0 for c in range(3)] + [round(a * 255)])
        rows.append(bytes(row))
    return b''.join(rows)


def png(size, rx):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
    head = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)  # 8 бит, RGBA
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', head) + chunk(b'IDAT', zlib.compress(raster(size, rx), 9)) + chunk(b'IEND', b'')


def ico(images):
    """Файл ICO с картинками PNG внутри: так понимают все нынешние браузеры"""
    out, offset = struct.pack('<HHH', 0, 1, len(images)), 6 + 16 * len(images)
    for size, data in images:
        out += struct.pack('<BBBBHHII', size % 256, size % 256, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    return out + b''.join(data for _, data in images)


os.makedirs(here, exist_ok=True)
open(here + 'favicon.svg', 'w', encoding='utf-8').write(svg(look(32)))
open(here + 'favicon.ico', 'wb').write(ico([(s, png(s, 8)) for s in (16, 32, 48)]))
open(here + 'apple-touch-icon.png', 'wb').write(png(180, 0))
for name in ('favicon.svg', 'favicon.ico', 'apple-touch-icon.png'):
    print(name, os.path.getsize(here + name), 'байт')

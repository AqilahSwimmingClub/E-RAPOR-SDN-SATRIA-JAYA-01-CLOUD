"""Tema pemandangan: peta, kota keyboard, langit cita-cita, danau senja, pondok senja,
sains semesta, purnama magnolia, negeri purnama. Semua digambar sendiri."""
import random, math
from dasar import *

def halus(titik, tutup=True):
    """Kurva halus (Catmull-Rom -> Bezier) melalui titik-titik."""
    n = len(titik); p = titik
    d = f'M{f(p[0][0])} {f(p[0][1])}'
    rng = range(n) if tutup else range(n - 1)
    for i in rng:
        p0 = p[(i - 1) % n] if tutup or i > 0 else p[i]
        p1 = p[i]; p2 = p[(i + 1) % n]
        p3 = p[(i + 2) % n] if tutup or i + 2 < n else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f'C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}'
    return d + ('Z' if tutup else '')

def awan(x, y, s, warna='#ffffff', op=1):
    b = [(0, 0, 60), (55, -25, 50), (105, 0, 55), (40, 20, 50), (-45, 15, 40), (150, 20, 38)]
    return f'<g fill="{warna}" opacity="{op}">' + ''.join(f'<circle cx="{f(x+dx*s)}" cy="{f(y+dy*s)}" r="{f(r*s)}"/>' for dx, dy, r in b) + '</g>'

def palem(x, y, s, flip=1, batang='#7a5230', daun='#2f8a3c'):
    g = f'<g transform="translate({x} {y}) scale({flip*s} {s})">'
    g += f'<path d="M0 0Q-10 -120 18 -230" stroke="{batang}" stroke-width="16" fill="none" stroke-linecap="round"/>'
    for r in (-160, -120, -75, -30, 10, 50):
        g += f'<path d="M18 -230q70 -40 150 10q-80 -20 -150 0Z" fill="{daun}" transform="rotate({r} 18 -230)"/>'
    return g + '</g>'

# --------------------------------------------------------------------------- 1 Peta Petualangan
def peta():
    a = random.Random(5)
    isi = ['<defs><radialGradient id="laut" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#5fd6d8"/><stop offset=".6" stop-color="#22a9bd"/><stop offset="1" stop-color="#11798f"/></radialGradient>'
           '<linearGradient id="pasir" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dfae"/><stop offset="1" stop-color="#e2c486"/></linearGradient></defs>',
           f'<rect width="{W}" height="{H}" fill="url(#laut)"/>']
    # riak laut
    isi.append('<g fill="none" stroke="#e8fbfb" stroke-width="2.5" opacity=".55" stroke-linecap="round">' + ''.join(
        f'<path d="M{f(x)} {f(y)}q12 -8 24 0t24 0"/>' for x, y in [(a.uniform(0, W), a.uniform(80, 900)) for _ in range(70)]) + '</g>')
    benua = {
        'utara': [(190, 170), (330, 120), (520, 130), (610, 200), (560, 270), (470, 330), (430, 400), (360, 420), (300, 340), (220, 290), (170, 230)],
        'selatan': [(430, 460), (520, 450), (590, 520), (560, 610), (500, 700), (455, 790), (430, 700), (410, 560)],
        'eropa': [(720, 170), (820, 140), (900, 170), (880, 240), (800, 280), (740, 250)],
        'afrika': [(760, 310), (880, 300), (960, 360), (990, 440), (930, 560), (880, 660), (840, 640), (810, 520), (740, 420)],
        'asia': [(910, 150), (1080, 110), (1280, 120), (1420, 190), (1400, 280), (1310, 340), (1200, 360), (1110, 330), (1020, 290), (950, 250)],
        'australia': [(1230, 560), (1330, 530), (1420, 570), (1430, 640), (1340, 680), (1250, 650)],
        'kutub': [(560, 60), (700, 40), (800, 70), (700, 95)],
    }
    for nama, p in benua.items():
        d = halus(p)
        isi.append(f'<path d="{d}" fill="#0f6f80" opacity=".35" transform="translate(6 8)"/>')
        isi.append(f'<path d="{d}" fill="url(#pasir)" stroke="#c49a5a" stroke-width="3"/>')
        cx = sum(x for x, _ in p) / len(p); cy = sum(y for _, y in p) / len(p)
        for _ in range(5):  # hutan
            x, y = cx + a.uniform(-50, 50), cy + a.uniform(-35, 35)
            isi.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(a.uniform(14,30))}" ry="{f(a.uniform(9,18))}" fill="#4f9a4a" opacity=".8"/>')
    # gunung bersalju di asia & amerika utara
    for gx, gy, s in [(1140, 200, 1), (1220, 180, 1.2), (1300, 215, .9), (300, 230, .9), (370, 210, 1)]:
        isi.append(f'<path d="M{gx-60*s} {gy+40*s}L{gx} {gy-50*s}L{gx+60*s} {gy+40*s}Z" fill="#8a9aa8"/><path d="M{gx-22*s} {gy-17*s}L{gx} {gy-50*s}L{gx+22*s} {gy-17*s}L{gx+8*s} {gy-22*s}L{gx} {gy-12*s}L{gx-9*s} {gy-22*s}Z" fill="#ffffff"/>')
    # kapal layar
    for _ in range(12):
        x, y, s = a.uniform(80, 1500), a.uniform(120, 860), a.uniform(.7, 1.2)
        isi.append(f'<g transform="translate({f(x)} {f(y)}) scale({f(s)})"><path d="M-22 0H22L14 10H-14Z" fill="#7a4b2a"/><path d="M0 -2V-40L18 -6Z" fill="#fffaf0"/><path d="M-2 -6V-32L-16 -6Z" fill="#f4e6c8"/></g>')
    # mawar angin
    isi.append('<g transform="translate(1440 430)" opacity=".85"><circle r="56" fill="none" stroke="#f6eccf" stroke-width="3"/>'
               f'<polygon points="{bintang(0,0,70,14,4,-90)}" fill="#f6eccf"/><polygon points="{bintang(0,0,42,10,4,-45)}" fill="#d9b779"/>'
               '<text y="-78" text-anchor="middle" font-size="22" font-weight="700" fill="#f6eccf" font-family="Georgia,serif">U</text></g>')
    # pantai & pohon kelapa di bawah
    isi.append(f'<path d="M0 880Q300 820 620 900T1200 880T1600 860V1000H0Z" fill="url(#pasir)"/>')
    isi.append('<path d="M0 880Q300 820 620 900T1200 880T1600 860" fill="none" stroke="#ffffff" stroke-width="6" opacity=".7"/>')
    isi.append(palem(90, 990, 1.25) + palem(1510, 980, 1.2, -1) + palem(760, 980, .75) + palem(260, 900, .8, -1))
    # bingkai kayu
    isi.append(f'<rect x="0" y="0" width="{W}" height="18" fill="#7b4a26"/><rect x="0" y="{H-18}" width="{W}" height="18" fill="#7b4a26"/>')
    simpan('peta', svg(''.join(isi)))

# --------------------------------------------------------------------------- 2 Kota Keyboard
def kibor():
    a = random.Random(9)
    c, s = math.cos(math.radians(30)), math.sin(math.radians(30))
    U = 175
    def iso(x, y, z=0):
        return 800 + (x - y) * c * U, -330 + (x + y) * s * U - z * U
    isi = [f'<rect width="{W}" height="{H}" fill="#5d6168"/>']
    # garis jalan putus-putus di antara tuts
    garis = []
    for i in range(-6, 14):
        x0, y0 = iso(i - .22, -6); x1, y1 = iso(i - .22, 14)
        garis.append(f'<path d="M{f(x0)} {f(y0)}L{f(x1)} {f(y1)}"/>')
        x0, y0 = iso(-6, i - .22); x1, y1 = iso(14, i - .22)
        garis.append(f'<path d="M{f(x0)} {f(y0)}L{f(x1)} {f(y1)}"/>')
    isi.append(f'<g stroke="#e9e3c7" stroke-width="3" stroke-dasharray="16 14" opacity=".7">{"".join(garis)}</g>')
    huruf = 'QWERTYUIOPASDFGHJKLZXCVBNM1234567890'
    tuts = []
    for gx in range(-3, 10):
        for gy in range(-3, 10):
            x, y = gx, gy
            pts = lambda z: [iso(x, y, z), iso(x + .56, y, z), iso(x + .56, y + .56, z), iso(x, y + .56, z)]
            atas = pts(.24); bawah = pts(0)
            P = lambda q: ' '.join(f'{f(px)},{f(py)}' for px, py in q)
            kiri = [bawah[3], bawah[2], atas[2], atas[3]]
            kanan = [bawah[1], bawah[2], atas[2], atas[1]]
            tx, ty = iso(x + .28, y + .28, .24)
            if not (-200 < tx < W + 200 and -200 < ty < H + 260):
                continue
            hrf = huruf[(gx * 7 + gy * 3) % len(huruf)]
            tuts.append((ty, f'<polygon points="{P(kiri)}" fill="#a8a296"/><polygon points="{P(kanan)}" fill="#c9c3b6"/>'
                         f'<polygon points="{P(atas)}" fill="#e2ddd0" stroke="#cfc9bb" stroke-width="2"/>'
                         f'<text font-size="50" font-weight="700" fill="#8e877a" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" '
                         f'transform="matrix({f(c)} {f(s)} {f(-c)} {f(s)} {f(tx)} {f(ty+12)})">{hrf}</text>'))
    # mobil kecil di jalan
    mobil = []
    for _ in range(40):
        gx, gy = a.randint(-3, 9), a.randint(-3, 9)
        sepanjang_x = a.random() < .5
        t = a.uniform(0, .6)
        x, y = (gx + t, gy - .22) if sepanjang_x else (gx - .22, gy + t)
        px, py = iso(x, y)
        if not (0 < px < W and 0 < py < H):
            continue
        warna = a.choice(['#e04a3a', '#f2c230', '#3a7fd6', '#3aa65a', '#ffffff', '#f08a24'])
        sudut = 30 if sepanjang_x else -30 + 180
        mobil.append((py, f'<g transform="translate({f(px)} {f(py)}) rotate({sudut})"><rect x="-20" y="-10" width="40" height="20" rx="5" fill="{warna}"/><rect x="-6" y="-9" width="16" height="18" rx="3" fill="#2d3640" opacity=".7"/></g>'))
    for _, g in sorted(tuts, key=lambda t: t[0]):
        isi.append(g)

    simpan('kibor', svg(''.join(isi)))

# --------------------------------------------------------------------------- 3 Langit Cita-cita
def citacita():
    a = random.Random(13)
    isi = ['<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f8de0"/><stop offset=".6" stop-color="#8cc9f2"/><stop offset="1" stop-color="#d7eefb"/></linearGradient></defs>',
           f'<rect width="{W}" height="{H}" fill="url(#l)"/>']
    for x, y, s in [(120, 120, 1.1), (560, 70, .8), (1050, 150, 1.3), (1380, 80, .9), (300, 330, .7), (1240, 360, .8), (820, 300, .6)]:
        isi.append(awan(x, y, s, '#ffffff', .95))
    # kota di kejauhan
    kota = []
    for i in range(70):
        x = i * 24 + a.uniform(-6, 6); h = a.uniform(40, 120) if a.random() < .85 else a.uniform(150, 260)
        kota.append(f'<rect x="{f(x)}" y="{f(820-h)}" width="{f(a.uniform(18,30))}" height="{f(h+200)}"/>')
    isi.append(f'<g fill="#9fbfd8">{"".join(kota)}</g>')
    rumah = []
    for i in range(40):
        x = i * 42 + a.uniform(-8, 8); y = 870 + a.uniform(-20, 30)
        warna = a.choice(['#f2f4f6', '#e4ebf0', '#d6e2ea', '#eaf0f3'])
        atap = a.choice(['#5a7da0', '#8a6e5c', '#4d6f8f', '#9a5c4a'])
        rumah.append(f'<rect x="{f(x)}" y="{f(y)}" width="38" height="60" fill="{warna}"/><path d="M{f(x-4)} {f(y)}L{f(x+19)} {f(y-18)}L{f(x+42)} {f(y)}Z" fill="{atap}"/><rect x="{f(x+8)}" y="{f(y+14)}" width="8" height="8" fill="#7aa6c8"/>')
    isi.append(''.join(rumah) + f'<rect x="0" y="930" width="{W}" height="70" fill="#7f9d6e"/>')
    # tiang listrik
    isi.append('<g stroke="#4a5560" stroke-width="10" stroke-linecap="round"><path d="M140 1000V420"/><path d="M90 470H190M100 520H180" stroke-width="7"/></g>'
               '<path d="M90 470Q600 560 1600 500M100 520Q620 600 1600 560" fill="none" stroke="#4a5560" stroke-width="2.5"/>')
    tulis = [('E = mc²', 1290, 560, 44, -4), ('a² + b² = c²', 230, 640, 36, 3), ('∑ i = n(n+1)/2', 420, 230, 32, -3),
             ('lim (1 + 1/n)ⁿ = e', 1140, 260, 30, 2), ('Belajar hari ini,', 640, 470, 40, -2), ('sukses esok hari!', 680, 520, 40, -2),
             ('Langkah kecil setiap hari', 960, 640, 26, 3), ('FOKUS', 300, 180, 34, -6), ('Disiplin = Sukses', 1350, 680, 28, -3)]
    isi.append('<g fill="#ffffff" font-family="Comic Sans MS,Chalkboard SE,Segoe Print,cursive,sans-serif" font-weight="700" stroke="#2a5f8f" stroke-width="1" paint-order="stroke">' + ''.join(
        f'<text x="{x}" y="{y}" font-size="{u}" transform="rotate({r} {x} {y})">{t}</text>' for t, x, y, u, r in tulis) + '</g>')
    # catatan tempel & pesawat kertas & bintang
    isi.append('<g transform="translate(1390 230) rotate(6)"><rect x="-90" y="-70" width="180" height="150" fill="#ffe57a"/><g font-family="Comic Sans MS,Chalkboard SE,cursive,sans-serif" font-size="20" fill="#5b4a10" font-weight="700">'
               '<text x="-74" y="-36">RENCANA</text><text x="-74" y="-6">✓ Belajar</text><text x="-74" y="22">✓ Berlatih</text><text x="-74" y="50">✓ Berprestasi</text></g></g>')
    isi.append('<g transform="translate(980 420) rotate(-15)"><path d="M0 0L90 -30L60 30L40 10Z" fill="#ffffff" stroke="#2a5f8f" stroke-width="3"/><path d="M40 10L90 -30" stroke="#2a5f8f" stroke-width="3"/></g>'
               '<path d="M900 450q-60 20 -110 0t-100 10" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="8 10"/>')
    for x, y in [(520, 140), (1500, 420), (860, 220), (180, 400), (1180, 470)]:
        isi.append(f'<polygon points="{bintang(x,y,16,6)}" fill="#ffe57a"/>')
    simpan('citacita', svg(''.join(isi)))

# --------------------------------------------------------------------------- 4 Danau Senja
def atap(cx, y, w, h, warna):
    return f'<path d="M{f(cx-w/2-30)} {f(y)}Q{f(cx-w/4)} {f(y-6)} {f(cx)} {f(y-h)}Q{f(cx+w/4)} {f(y-6)} {f(cx+w/2+30)} {f(y)}Z" fill="{warna}"/>'

def danau():
    isi = ['<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d4a7a"/><stop offset=".35" stop-color="#b05f7a"/><stop offset=".62" stop-color="#f19a5c"/><stop offset="1" stop-color="#f7c98a"/></linearGradient>'
           '<linearGradient id="air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8a477"/><stop offset="1" stop-color="#4a5b86"/></linearGradient>'
           '<radialGradient id="mt" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d8"/><stop offset=".55" stop-color="#ffe7a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd38a" stop-opacity="0"/></radialGradient></defs>',
           f'<rect width="{W}" height="{H}" fill="url(#l)"/>',
           '<circle cx="1240" cy="470" r="190" fill="url(#mt)"/><circle cx="1240" cy="470" r="88" fill="#fff3d0"/>']
    for x, y, w in [(200, 200, 340), (700, 130, 300), (1040, 260, 380), (1350, 170, 260), (420, 360, 260)]:
        isi.append(f'<path d="M{x} {y}q{w*.25} -40 {w*.5} -10q{w*.3} -36 {w*.5} 10q-{w*.4} 30 -{w} 0Z" fill="#f4a07c" opacity=".75"/>'
                   f'<path d="M{x+20} {y+6}q{w*.4} 16 {w*.9} -4" stroke="#ffd2a6" stroke-width="5" fill="none" opacity=".8"/>')
    isi.append('<path d="M0 560L220 420L380 500L560 360L760 470L940 400L1120 500L1300 430L1600 520V640H0Z" fill="#6c6a9a"/>'
               '<path d="M0 600L260 520L520 590L800 500L1100 580L1400 520L1600 580V640H0Z" fill="#4f5a86"/>'
               '<path d="M0 640Q200 560 420 610T900 600T1600 620V650H0Z" fill="#2f4a5c"/>')
    isi.append(f'<rect x="0" y="640" width="{W}" height="{H-640}" fill="url(#air)"/>')
    isi.append('<g stroke="#ffe7c0" stroke-linecap="round" opacity=".7">' + ''.join(
        f'<path d="M{1240-w/2} {y}H{1240+w/2}" stroke-width="{4 if i%2 else 6}"/>' for i, (y, w) in enumerate([(660, 220), (690, 160), (720, 240), (755, 130), (790, 180), (830, 90), (870, 120)])) + '</g>')
    # paviliun bertingkat (umum, digambar sendiri)
    p = '<g transform="translate(560 0)">'
    p += '<rect x="-14" y="150" width="28" height="60" fill="#d9a441"/><path d="M0 120V150" stroke="#d9a441" stroke-width="8"/>'
    for i, (y, w) in enumerate([(230, 170), (320, 230), (410, 290)]):
        p += f'<rect x="{-w/2+20}" y="{y-10}" width="{w-40}" height="{(90 if i<2 else 120)}" fill="#3b2f3a"/>'
        p += ''.join(f'<rect x="{x}" y="{y+12}" width="16" height="30" fill="#f6c46a" opacity=".8"/>' for x in range(int(-w/2+40), int(w/2-40), 34))
        p += atap(0, y, w, 40, '#26252f')
    p += '</g>'
    isi.append(p)
    # gerbang merah & dermaga kayu
    isi.append('<g fill="#c8372d"><rect x="840" y="470" width="20" height="190"/><rect x="980" y="470" width="20" height="190"/><rect x="820" y="490" width="200" height="16"/></g>'
               '<path d="M800 466Q920 440 1040 466L1046 478Q920 456 794 478Z" fill="#2a2830"/>')
    isi.append('<path d="M0 760L520 650H700L0 1000Z" fill="#8a5a34"/><g stroke="#5e3a1f" stroke-width="4">'
               + ''.join(f'<path d="M{f(520*t)} {f(760-110*t)}L{f(700*t)} {f(1000-350*t)}"/>' for t in [i/9 for i in range(10)]) + '</g>'
               '<g fill="#6e4426">' + ''.join(f'<rect x="{x}" y="{y}" width="14" height="{h}"/>' for x, y, h in [(80, 640, 160), (240, 610, 140), (390, 585, 110), (520, 560, 90)]) + '</g>'
               '<path d="M80 650L540 565" stroke="#6e4426" stroke-width="10"/>')
    # dahan pinus
    isi.append('<path d="M1600 40Q1400 60 1260 150" stroke="#2a2626" stroke-width="16" fill="none"/>' + ''.join(
        f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="34" fill="#1f3a32"/>' for x, y, rx in [(1300, 130, 90), (1420, 80, 110), (1540, 60, 90), (1360, 170, 70)]))
    simpan('danau', svg(''.join(isi)))

# --------------------------------------------------------------------------- 5 Pondok Senja
def pondok():
    a = random.Random(17)
    isi = ['<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3c8c"/><stop offset=".3" stop-color="#d4507a"/><stop offset=".55" stop-color="#f58a3c"/><stop offset=".75" stop-color="#ffc35a"/></linearGradient>'
           '<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fae3c"/><stop offset="1" stop-color="#3f6e2a"/></linearGradient></defs>',
           f'<rect width="{W}" height="{H}" fill="url(#l)"/>',
           '<circle cx="300" cy="610" r="70" fill="#fff2b8"/><circle cx="300" cy="610" r="130" fill="#fff2b8" opacity=".25"/>',
           f'<rect x="0" y="620" width="760" height="40" fill="#f6b25a" opacity=".8"/><path d="M200 640H400M240 652H360" stroke="#fff2b8" stroke-width="4"/>']
    for x, y, w in [(60, 180, 360), (520, 110, 420), (980, 220, 300), (300, 330, 300), (1200, 120, 340)]:
        isi.append(f'<path d="M{x} {y}q{w*.3} -36 {w*.55} -6q{w*.25} -30 {w*.45} 8q-{w*.5} 24 -{w} -2Z" fill="#e2547a" opacity=".85"/>'
                   f'<path d="M{x+10} {y+4}q{w*.45} 14 {w*.9} -2" stroke="#ffb27a" stroke-width="5" fill="none"/>')
    isi.append('<path d="M0 640Q300 600 700 660T1600 620V1000H0Z" fill="url(#r)"/>')
    # pohon
    for x, y, s in [(760, 560, 1), (1520, 470, 1.4), (110, 590, .8), (1130, 420, 1.1)]:
        isi.append(f'<g transform="translate({x} {y}) scale({s})"><rect x="-10" y="0" width="20" height="120" fill="#3a2a22"/>'
                   '<circle cx="0" cy="-30" r="70" fill="#2c3c2a"/><circle cx="-50" cy="10" r="50" fill="#33452e"/><circle cx="50" cy="0" r="55" fill="#2a3a28"/></g>')
    # pondok
    k = '<g transform="translate(1000 430)">'
    k += '<rect x="70" y="-120" width="40" height="110" fill="#6b4a3a"/><rect x="330" y="-110" width="40" height="100" fill="#6b4a3a"/>'
    k += '<path d="M-40 40L210 -90L470 40Z" fill="#4c4552"/><path d="M-40 40L210 -90L470 40" stroke="#3a3440" stroke-width="10" fill="none"/>'
    k += '<rect x="0" y="40" width="420" height="190" fill="#c9a06a"/><path d="M-60 120H480V140H-60Z" fill="#5a4038"/>'
    k += ''.join(f'<rect x="{x}" y="{y}" width="56" height="60" fill="#ffcf5e" stroke="#6b4a3a" stroke-width="6"/>' for x, y in [(30, 60), (150, 60), (270, 60), (30, 155), (330, 155)])
    k += '<rect x="170" y="150" width="70" height="80" fill="#7a4a30"/><path d="M180 0L210 -40L240 0Z" fill="#ffcf5e"/>'
    k += ''.join(f'<rect x="{x}" y="140" width="8" height="90" fill="#5a4038"/>' for x in range(-50, 480, 60)) + '</g>'
    isi.append(k)
    # jalan setapak batu
    isi.append('<path d="M1180 660Q1000 760 820 840T600 1000H900Q980 860 1240 660Z" fill="#a08a6a"/>')
    isi.append('<g fill="#c8b48e">' + ''.join(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(a.uniform(18,34))}" ry="{f(a.uniform(8,14))}"/>'
                                         for x, y in [(1150 - i * 45 + a.uniform(-25, 25), 690 + i * 26) for i in range(12)]) + '</g>')
    # bunga
    bunga = []
    for _ in range(260):
        x, y = a.uniform(0, W), a.uniform(700, 1000)
        if 620 < x < 1240 and y < 1000 - (x - 600) * .55: continue
        bunga.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(a.uniform(4,9))}" fill="{a.choice(["#f06292", "#ff8fb1", "#ffffff", "#b388ff", "#ffd54f", "#e57373"])}"/>')
    isi.append(''.join(bunga))
    simpan('pondok', svg(''.join(isi)))

# --------------------------------------------------------------------------- 6 Sains Semesta
def sains():
    a = random.Random(19)
    isi = ['<defs><radialGradient id="l" cx=".5" cy=".5" r=".8"><stop offset="0" stop-color="#1b2450"/><stop offset="1" stop-color="#05070f"/></radialGradient>'
           '<radialGradient id="mt" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2a0"/><stop offset=".4" stop-color="#ffa22a"/><stop offset=".75" stop-color="#e2531a" stop-opacity=".6"/><stop offset="1" stop-color="#e2531a" stop-opacity="0"/></radialGradient>'
           '<radialGradient id="sel" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#7fd6c8" stop-opacity=".7"/><stop offset="1" stop-color="#2a6a8a" stop-opacity=".25"/></radialGradient>'
           '<radialGradient id="cahaya" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5aa8ff" stop-opacity=".55"/><stop offset="1" stop-color="#5aa8ff" stop-opacity="0"/></radialGradient></defs>',
           f'<rect width="{W}" height="{H}" fill="url(#l)"/>']
    isi.append('<g fill="#ffffff">' + ''.join(f'<circle cx="{f(a.uniform(0,W))}" cy="{f(a.uniform(0,H))}" r="{f(a.uniform(.6,2.2))}" opacity="{f(a.uniform(.3,1))}"/>' for _ in range(260)) + '</g>')
    # bima sakti
    isi.append('<path d="M600 1000Q900 600 1600 380V470Q1000 650 760 1000Z" fill="#8aa2ff" opacity=".08"/>')
    # jaring heksagon kiri atas
    hx = []
    for i in range(7):
        for j in range(5):
            cx, cy = 60 + i * 70 + (35 if j % 2 else 0), 60 + j * 60
            hx.append(f'<polygon points="{" ".join(f"{f(cx+34*math.cos(math.radians(60*k+30)))},{f(cy+34*math.sin(math.radians(60*k+30)))}" for k in range(6))}"/>')
    isi.append(f'<g fill="none" stroke="#7a5ae0" stroke-width="1.5" opacity=".35">{"".join(hx)}</g>')
    # atom
    at = '<g transform="translate(330 250)"><circle r="190" fill="url(#cahaya)"/><g fill="none" stroke="#7cc4ff" stroke-width="5">'
    at += ''.join(f'<ellipse rx="200" ry="70" transform="rotate({r})"/>' for r in (0, 60, 120)) + '</g>'
    for i in range(14):
        ang = i * 2.39996; rr = 18 * math.sqrt(i + 1) * .9
        at += f'<circle cx="{f(rr*math.cos(ang))}" cy="{f(rr*math.sin(ang))}" r="19" fill="{"#e2463c" if i%2 else "#3c6fe2"}" stroke="#ffffff" stroke-opacity=".4" stroke-width="2"/>'
    at += '<circle cx="200" cy="0" r="12" fill="#9fdcff"/><circle cx="-100" cy="-150" r="12" fill="#9fdcff"/><circle cx="-80" cy="160" r="12" fill="#9fdcff"/></g>'
    isi.append(at)
    # magnet & bandul
    isi.append('<g transform="translate(1260 170) rotate(-25)"><path d="M-110 0A110 110 0 0 0 110 0V-150H50V0A50 50 0 0 1 -50 0V-150H-110Z" fill="#c23a2c"/>'
               '<rect x="-110" y="-190" width="60" height="44" fill="#d9dde3"/><rect x="50" y="-190" width="60" height="44" fill="#d9dde3"/></g>'
               '<path d="M1380 260L1440 420" stroke="#d9dde3" stroke-width="3"/><circle cx="1445" cy="440" r="32" fill="#9aa3ad"/><circle cx="1435" cy="430" r="10" fill="#ffffff" opacity=".6"/>')
    isi.append('<g stroke="#ffb347" stroke-width="2.5" opacity=".7">' + ''.join(
        f'<path d="M1120 120L{f(1120+math.cos(math.radians(t))*a.uniform(40,110))} {f(120+math.sin(math.radians(t))*a.uniform(40,110))}"/>' for t in range(0, 360, 12)) + '</g>')
    # matahari & orbit planet
    isi.append('<circle cx="1560" cy="760" r="330" fill="url(#mt)"/><circle cx="1560" cy="760" r="150" fill="#ffb02e"/>')
    isi.append('<g fill="none" stroke="#c9d4ff" stroke-width="1.5" opacity=".35">' + ''.join(
        f'<ellipse cx="1560" cy="760" rx="{r}" ry="{r*.42}" transform="rotate(-12 1560 760)"/>' for r in (300, 420, 540, 680, 820)) + '</g>')
    for x, y, r, c1, c2 in [(1240, 720, 22, '#c98a5a', '#8a5a3a'), (1120, 830, 34, '#3c8ae2', '#2fa86a'), (980, 690, 28, '#d2643c', '#a8442a'),
                            (860, 880, 46, '#e2b07a', '#b8865a'), (1290, 600, 18, '#c8c0b0', '#8a8478')]:
        isi.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c1}"/><path d="M{x-r} {y}A{r} {r} 0 0 0 {x+r} {y}Z" fill="{c2}" opacity=".7"/>')
    isi.append('<ellipse cx="860" cy="880" rx="86" ry="16" fill="none" stroke="#e8d2a8" stroke-width="5" transform="rotate(-12 860 880)"/>')
    # sel hidup
    s = '<g transform="translate(260 760)"><ellipse rx="230" ry="160" fill="url(#sel)" stroke="#9fe6da" stroke-width="4"/>'
    s += '<circle r="70" fill="#7a4ac8"/><circle r="30" fill="#a77ae8"/>'
    s += ''.join(f'<ellipse cx="{x}" cy="{y}" rx="32" ry="14" fill="#e08a3a" transform="rotate({r} {x} {y})"/>' for x, y, r in [(-130, -40, 20), (120, 60, -30), (-60, 100, 10), (140, -60, 40)])
    s += ''.join(f'<path d="M-110 {y}q30 -20 60 0t60 0t60 0t60 0" stroke="#5ac8d8" stroke-width="5" fill="none"/>' for y in (-110, 130)) + '</g>'
    isi.append(s)
    simpan('sains', svg(''.join(isi)))

# --------------------------------------------------------------------------- 7 Purnama Magnolia
def purnama():
    a = random.Random(29)
    isi = ['<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070f"/><stop offset=".6" stop-color="#121a33"/><stop offset="1" stop-color="#1d2846"/></linearGradient>'
           '<radialGradient id="b" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#e8edf6"/><stop offset=".6" stop-color="#cfd8ea" stop-opacity=".5"/><stop offset="1" stop-color="#cfd8ea" stop-opacity="0"/></radialGradient></defs>',
           f'<rect width="{W}" height="{H}" fill="url(#l)"/>']
    langit = []
    langit.append('<circle cx="800" cy="380" r="360" fill="url(#b)"/><circle cx="800" cy="380" r="200" fill="#f4f6fb"/>')
    langit.append('<g fill="#d6dde9" opacity=".35"><circle cx="740" cy="330" r="40"/><circle cx="860" cy="430" r="28"/><circle cx="820" cy="300" r="18"/></g>')
    langit.append('<path d="M300 620L420 500L520 560L640 470L760 560L880 480L1000 560L1120 490L1300 620Z" fill="#6c7896"/><path d="M420 500L450 530L480 520L520 560L470 540ZM640 470L670 510L700 500L760 560L700 530ZM880 480L910 510L950 520L1000 560L940 540Z" fill="#ffffff" opacity=".85"/>')
    # tebing kiri-kanan
    langit.append('<path d="M0 0H210L240 200L200 420L260 560L230 640H0Z" fill="#2c2622"/><path d="M60 0L90 300L70 640M150 40L170 380" stroke="#4a3f36" stroke-width="10" fill="none"/>')
    langit.append('<path d="M1600 0H1380L1350 180L1400 360L1340 520L1380 640H1600Z" fill="#2c2622"/><path d="M1520 0L1490 300L1520 640M1440 60L1420 360" stroke="#4a3f36" stroke-width="10" fill="none"/>')
    # tebing pohon & pohon
    langit.append('<path d="M760 640Q900 560 1080 560Q1180 580 1200 640Z" fill="#26201d"/>')
    pohon = '<g transform="translate(940 560)"><path d="M0 0Q-20 -90 30 -170Q60 -220 20 -280M30 -170Q100 -200 160 -260M10 -120Q-80 -150 -140 -210" stroke="#2a1d1a" stroke-width="22" fill="none" stroke-linecap="round"/>'
    for _ in range(60):
        x, y = a.uniform(-200, 130), a.uniform(-330, -150)
        pohon += f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(a.uniform(20,40))}" fill="{a.choice(["#8a1f34", "#a6243e", "#6e1828", "#b83350"])}"/>'
    for _ in range(26):
        x, y = a.uniform(30, 260), a.uniform(-380, -190)
        r = a.uniform(-40, 40)
        pohon += (f'<g transform="translate({f(x)} {f(y)}) rotate({f(r)})"><ellipse cx="-10" cy="0" rx="10" ry="22" fill="#f4f2ee" transform="rotate(-25)"/>'
                  '<ellipse cx="10" cy="0" rx="10" ry="22" fill="#ffffff" transform="rotate(25)"/><ellipse cx="0" cy="-4" rx="9" ry="24" fill="#e9e6f0"/></g>')
    pohon += '<ellipse cx="90" cy="-8" rx="44" ry="22" fill="#f0f2f6"/><circle cx="56" cy="-16" r="16" fill="#f0f2f6"/><path d="M128 -6q30 10 10 22" stroke="#f0f2f6" stroke-width="12" fill="none" stroke-linecap="round"/></g>'
    langit.append(pohon)
    salju = ''.join(f'<circle cx="{f(a.uniform(0,W))}" cy="{f(a.uniform(0,640))}" r="{f(a.uniform(1,3.2))}"/>' for _ in range(220))
    langit.append(f'<g fill="#ffffff" opacity=".8">{salju}</g>')
    adegan = ''.join(langit)
    isi.append(adegan)
    # danau & pantulan
    isi.append(f'<rect x="0" y="640" width="{W}" height="360" fill="#0d1428"/>')
    isi.append(f'<g transform="translate(0 1280) scale(1 -1)" opacity=".42">{adegan}</g>')
    isi.append('<g stroke="#cfd8ea" opacity=".35">' + ''.join(f'<path d="M{f(a.uniform(0,W))} {f(y)}h{f(a.uniform(40,200))}" stroke-width="2"/>' for y in [a.uniform(650, 1000) for _ in range(60)]) + '</g>')
    isi.append('<path d="M0 640H1600" stroke="#cfd8ea" stroke-width="2" opacity=".5"/><path d="M0 1000V880Q120 860 260 900T520 1000Z" fill="#1a1715"/><path d="M1600 1000V900Q1460 870 1300 920T1100 1000Z" fill="#1a1715"/>')
    simpan('purnama', svg(''.join(isi)))

# --------------------------------------------------------------------------- 8 Negeri Purnama
def negeri():
    a = random.Random(31)
    isi = ['<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070b16"/><stop offset=".55" stop-color="#16213a"/><stop offset="1" stop-color="#2a3a4a"/></linearGradient>'
           '<radialGradient id="b" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff9e6"/><stop offset=".5" stop-color="#f6e7c0"/><stop offset=".56" stop-color="#e8d6a0" stop-opacity=".45"/><stop offset="1" stop-color="#e8d6a0" stop-opacity="0"/></radialGradient>'
           '<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3e2b0"/><stop offset="1" stop-color="#5d7a8c"/></linearGradient></defs>',
           f'<rect width="{W}" height="{H}" fill="url(#l)"/>']
    isi.append('<g fill="#ffffff">' + ''.join(f'<circle cx="{f(a.uniform(0,W))}" cy="{f(a.uniform(0,600))}" r="{f(a.uniform(.6,2.4))}" opacity="{f(a.uniform(.3,1))}"/>' for _ in range(240)) + '</g>')
    isi.append('<circle cx="420" cy="230" r="230" fill="url(#b)"/><circle cx="420" cy="230" r="118" fill="#fbf1d2"/><g fill="#e6d4a2" opacity=".5"><circle cx="380" cy="200" r="22"/><circle cx="460" cy="260" r="16"/></g>')
    for x, y, w in [(560, 300, 520), (900, 220, 420), (1200, 360, 380), (80, 380, 360), (700, 420, 300)]:
        isi.append(f'<path d="M{x} {y}q{w*.2} -60 {w*.45} -20q{w*.2} -50 {w*.4} 0q{w*.2} -10 {w*.15} 30q-{w*.5} 20 -{w} -10Z" fill="#2c3a5a"/>'
                   f'<path d="M{x+10} {y-14}q{w*.2} -50 {w*.4} -16" stroke="#e8c47a" stroke-width="6" fill="none" opacity=".8"/>')
    isi.append('<g stroke="#ffffff" stroke-width="2" fill="none" opacity=".25"><path d="M900 120q120 40 240 -10t260 20"/><path d="M1000 160q140 30 260 -20"/></g>')
    # kastel & menara di kejauhan
    menara = []
    for x, h, w in [(160, 220, 30), (200, 300, 40), (250, 180, 30), (1040, 160, 24), (1080, 230, 34), (1120, 150, 24), (1380, 120, 20), (1410, 170, 26), (1450, 110, 20), (700, 120, 20), (730, 160, 24)]:
        menara.append(f'<rect x="{x-w/2}" y="{700-h}" width="{w}" height="{h}"/><path d="M{x-w/2-6} {700-h}L{x} {700-h-w*1.8}L{x+w/2+6} {700-h}Z"/>')
    isi.append(f'<g fill="#33405e">{"".join(menara)}<path d="M0 700L120 640L300 660L480 620L700 650L900 610L1100 650L1300 620L1600 660V720H0Z"/></g>')
    isi.append('<g fill="#f6c46a" opacity=".85">' + ''.join(f'<rect x="{x}" y="{y}" width="5" height="8"/>' for x, y in [(196, 470), (206, 520), (1076, 520), (1406, 560), (726, 600), (246, 560)]) + '</g>')
    # sungai berkelok
    isi.append(f'<path d="M0 760Q400 700 760 740T1600 730V1000H0Z" fill="#1d2a24"/>')
    isi.append('<path d="M600 720Q800 760 700 820T900 1000H1240Q1000 900 1060 820T820 720Z" fill="url(#s)" opacity=".9"/>')
    isi.append('<g stroke="#fff3c8" stroke-linecap="round" opacity=".6">' + ''.join(f'<path d="M{x} {y}h{w}" stroke-width="3"/>' for x, y, w in [(760, 760, 60), (720, 820, 80), (820, 880, 100), (900, 940, 120), (980, 980, 90)]) + '</g>')
    for x, y, s in [(80, 820, 1.2), (330, 790, .9), (1360, 800, 1.3), (1520, 840, 1), (500, 900, .8)]:
        isi.append(f'<g transform="translate({x} {y}) scale({s})" fill="#121a17"><rect x="-8" y="0" width="16" height="90"/><circle cx="0" cy="-30" r="60"/><circle cx="-44" cy="6" r="40"/><circle cx="44" cy="0" r="44"/></g>')
    isi.append('<g fill="#e8f2a0">' + ''.join(f'<circle cx="{f(a.uniform(0,W))}" cy="{f(a.uniform(760,1000))}" r="{f(a.uniform(1.5,3))}" opacity="{f(a.uniform(.4,.9))}"/>' for _ in range(50)) + '</g>')
    simpan('negeri', svg(''.join(isi)))

if __name__ == '__main__':
    peta(); kibor(); citacita(); danau(); pondok(); sains(); purnama(); negeri()

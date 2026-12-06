"""Tema bermotif: coretan sekolah, doodle buku, biru ilmu, papan tulis sains, lab kimia, kertas matematika."""
import random, math
from dasar import *

SEMUA = list(IKON)

def coretan():
    a = random.Random(11)
    warna = ['#e8542f', '#f29d1b', '#2e9e57', '#2878d0', '#8a4fd0', '#d8407e', '#14a3b8']
    grid = ''.join(f'<path d="M{x} 0V{H}" />' for x in range(0, W + 1, 32)) + ''.join(f'<path d="M0 {y}H{W}" />' for y in range(0, H + 1, 32))
    isi = (f'<rect width="{W}" height="{H}" fill="#fbfdff"/>'
           f'<g stroke="#bcd7ee" stroke-width="1.2">{grid}</g>'
           + pola_ikon(a, SEMUA, warna, ukuran=(56, 76), kolom=15, baris=9, garis=3))
    simpan('coretan', svg(isi, defs_ikon(SEMUA)))

def doodle():
    a = random.Random(23)
    nama = ['bukaBuku', 'buku', 'bintang', 'lampu', 'kaca', 'kacamata', 'pusaran', 'pensil', 'laptop', 'jam', 'buku', 'bintang', 'pusaran']
    titik = ''.join(f'<circle cx="{f(a.uniform(0,W))}" cy="{f(a.uniform(0,H))}" r="{f(a.uniform(2,4.5))}"/>' for _ in range(160))
    isi = (f'<rect width="{W}" height="{H}" fill="#ffffff"/><g fill="#1d1d1f">{titik}</g>'
           + pola_ikon(a, nama, ['#1d1d1f'], ukuran=(60, 84), kolom=15, baris=9, garis=3.2, teks_tiap=0, isi_ikon=(.35, ['#ffffff'])))
    simpan('doodle', svg(isi, defs_ikon(sorted(set(nama)))))

def biruilmu():
    a = random.Random(37)
    nama = ['bola', 'mikroskop', 'lampu', 'bukaBuku', 'jangka', 'segitiga', 'dna', 'grafik', 'roda', 'pasir', 'labu', 'toga', 'kalkulator', 'atom', 'pensil', 'kaca', 'nada']
    isi = (f'<defs><radialGradient id="r" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#2a6fb5"/><stop offset="1" stop-color="#174d86"/></radialGradient></defs>'
           f'<rect width="{W}" height="{H}" fill="url(#r)"/>'
           + pola_ikon(a, nama, ['#7cc0ef', '#9fd3f6', '#5eaee6'], ukuran=(58, 86), kolom=15, baris=9, garis=3.2, teks_tiap=6))
    simpan('biruilmu', svg(isi, defs_ikon(nama)))

def papantulis():
    a = random.Random(41)
    nama = ['labu', 'mikroskop', 'atom', 'tabung', 'bola', 'dna', 'kaca', 'grafik', 'roda', 'jangka', 'kalkulator', 'labu', 'tabung']
    debu = ''.join(f'<circle cx="{f(a.uniform(0,W))}" cy="{f(a.uniform(0,H))}" r="{f(a.uniform(.6,1.8))}"/>' for _ in range(420))
    coret = []
    for _ in range(46):
        x, y = a.uniform(0, W), a.uniform(0, H)
        t = a.choice(['H₂O', 'NaCl', 'CO₂', 'C₆H₁₂O₆', 'pH 7', 'v = s/t', 'F = m·a', 'E = mc²', 'Fe', 'O₂', 'λ', 'Δx', '2H₂ + O₂', 'mol', 'Σ'])
        coret.append(f'<text x="{f(x)}" y="{f(y)}" font-size="{f(a.uniform(18,30))}" transform="rotate({f(a.uniform(-15,15))} {f(x)} {f(y)})">{t}</text>')
    warna = ['#f2f2f2', '#ffffff', '#f06aa5', '#9ad94b', '#f4b63c', '#6fb7f2']
    isi = (f'<rect width="{W}" height="{H}" fill="#17191b"/><g fill="#ffffff" opacity=".18">{debu}</g>'
           f'<g fill="#d9dde0" opacity=".55" font-family="Comic Sans MS,Chalkboard SE,Segoe Print,cursive,sans-serif">{"".join(coret)}</g>'
           + pola_ikon(a, nama, warna, ukuran=(78, 112), kolom=11, baris=7, garis=3, teks_tiap=0,
                       isi_ikon=(.45, ['#f06aa5', '#9ad94b', '#f4b63c', '#6fb7f2'])))
    simpan('papantulis', svg(isi, defs_ikon(sorted(set(nama)))))

def ubin(x, y, nomor, simbol, nama, warna, rot, u=120):
    return (f'<g transform="translate({x} {y}) rotate({rot})"><rect x="{-u/2}" y="{-u/2}" width="{u}" height="{u}" rx="6" fill="{warna}" stroke="#ffffff" stroke-width="4"/>'
            f'<text x="{-u/2+12}" y="{-u/2+30}" font-size="24" fill="#24323a" font-weight="700">{nomor}</text>'
            f'<text x="0" y="16" font-size="58" fill="#24323a" font-weight="800" text-anchor="middle">{simbol}</text>'
            f'<text x="0" y="{u/2-12}" font-size="14" fill="#24323a" font-weight="700" text-anchor="middle" letter-spacing="1">{nama}</text></g>')

def kimia():
    a = random.Random(53)
    coret = []
    for _ in range(70):
        x, y = a.uniform(0, W), a.uniform(0, H)
        t = a.choice(['CH₃–CH₂–OH', 'C=O', 'NH₂', 'H₂SO₄', 'CₙH₂ₙ', 'Ca(OH)₂', '→', 'pH', 'mol/L', 'Na⁺ + Cl⁻', 'C₆H₆', 'OH'])
        coret.append(f'<text x="{f(x)}" y="{f(y)}" font-size="{f(a.uniform(16,26))}" transform="rotate({f(a.uniform(-20,20))} {f(x)} {f(y)})">{t}</text>')
    heks = []
    for _ in range(14):
        cx, cy, r = a.uniform(0, W), a.uniform(0, H), a.uniform(22, 36)
        p = ' '.join(f'{f(cx+r*math.cos(math.radians(60*i)))},{f(cy+r*math.sin(math.radians(60*i)))}' for i in range(6))
        heks.append(f'<polygon points="{p}"/><circle cx="{f(cx+r*1.9)}" cy="{f(cy)}" r="6"/><path d="M{f(cx+r)} {f(cy)}H{f(cx+r*1.75)}"/>')
    isi = [f'<rect width="{W}" height="{H}" fill="#1e3b34"/>',
           f'<g fill="#e7efe9" opacity=".33" font-family="Comic Sans MS,Chalkboard SE,Segoe Print,cursive,sans-serif">{"".join(coret)}</g>',
           f'<g fill="none" stroke="#e7efe9" stroke-width="2.5" opacity=".42">{"".join(heks)}</g>']
    # labu bundar ungu
    isi.append('<g transform="translate(1180 230)"><path d="M-30 -150H30V-70A110 110 0 1 1 -30 -70Z" fill="#c7d6ef" fill-opacity=".35" stroke="#3a4f86" stroke-width="7"/>'
               '<path d="M-104 30A106 106 0 0 0 104 30Z" fill="#b48ad8"/>'
               '<ellipse cx="-40" cy="-20" rx="16" ry="34" fill="#ffffff" opacity=".45"/><rect x="-42" y="-168" width="84" height="22" rx="6" fill="#3a4f86"/></g>')
    # labu erlenmeyer jingga
    isi.append('<g transform="translate(470 330)"><path d="M-26 -170H26V-60L110 100Q118 120 96 120H-96Q-118 120 -110 100L-26 -60Z" fill="#e8f0f2" fill-opacity=".3" stroke="#f3f3ee" stroke-width="7"/>'
               '<path d="M-74 30H74L106 96Q112 112 96 112H-96Q-112 112 -106 96Z" fill="#ef7a3f"/><circle cx="-30" cy="70" r="10" fill="#ffd1b0"/><circle cx="18" cy="52" r="7" fill="#ffd1b0"/>'
               '<rect x="-36" y="-188" width="72" height="20" rx="5" fill="#f3f3ee"/></g>')
    # rak tabung reaksi
    t = '<g transform="translate(160 720)"><rect x="-20" y="40" width="300" height="16" fill="#f3f3ee"/><rect x="-20" y="120" width="300" height="16" fill="#f3f3ee"/>'
    for i, c in enumerate(['#8fe0c8', '#f08aa0', '#f4d35e', '#7ec8f2']):
        t += f'<rect x="{i*68}" y="-30" width="34" height="170" rx="17" fill="#e8f0f2" fill-opacity=".25" stroke="#f3f3ee" stroke-width="5"/><rect x="{i*68+5}" y="{60+i*8}" width="24" height="{75-i*8}" rx="12" fill="{c}"/>'
    isi.append(t + '</g>')
    # kartu rumus hijau
    isi.append('<g transform="translate(1250 600) rotate(-3)"><rect x="-190" y="-70" width="380" height="140" rx="10" fill="#bfe3b0" stroke="#ffffff" stroke-width="6"/>'
               '<text x="0" y="22" font-size="58" fill="#1f2b22" font-family="Trebuchet MS,Verdana,sans-serif" text-anchor="middle">CH₃CONH₂</text></g>')
    # ubin unsur
    isi.append('<g font-family="Trebuchet MS,Verdana,sans-serif">'
               + ubin(900, 760, 7, 'N', 'NITROGEN', '#8fcdf0', -14) + ubin(1040, 870, 26, 'Fe', 'BESI', '#9fd6f2', 12)
               + ubin(760, 900, 3, 'Li', 'LITIUM', '#f6a8a0', -8) + ubin(1460, 860, 20, 'Ca', 'KALSIUM', '#f2a7b7', 16)
               + ubin(1500, 120, 8, 'O', 'OKSIGEN', '#f7d58a', 10) + ubin(110, 140, 6, 'C', 'KARBON', '#b8e3a8', -12) + '</g>')
    # bunga cat air pojok
    isi.append('<g transform="translate(70 470)" opacity=".9">' + ''.join(
        f'<ellipse cx="0" cy="-48" rx="22" ry="52" fill="{c}" transform="rotate({r})"/>' for r, c in zip(range(0, 360, 45), ['#f28c38', '#e5603a', '#f4b942', '#3fa7a0'] * 2))
        + '<circle r="16" fill="#3a6bb5"/></g>')
    simpan('kimia', svg(''.join(isi)))

def matematika():
    a = random.Random(67)
    isi = [f'<rect width="{W}" height="{H}" fill="#1f5a57"/>']
    warna = ['#2c7470', '#8fcfcf', '#3f8f8a', '#19504d', '#a9dcdc', '#5fb3b0']
    for _ in range(46):
        x, y = a.uniform(-80, W), a.uniform(-80, H)
        w, h = a.uniform(120, 300), a.uniform(90, 260)
        isi.append(f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="{a.choice(warna)}" transform="rotate({f(a.uniform(-6,6))} {f(x+w/2)} {f(y+h/2)})"/>')
    for _ in range(14):  # kertas kuning
        x, y = a.uniform(-40, W), a.uniform(-40, H)
        w, h = a.uniform(110, 190), a.uniform(110, 190)
        tr = f'transform="rotate({f(a.uniform(-10,10))} {f(x+w/2)} {f(y+h/2)})"'
        isi.append(f'<g {tr}><rect x="{f(x+6)}" y="{f(y+8)}" width="{f(w)}" height="{f(h)}" fill="#000" opacity=".15"/>'
                   f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="#f6c933"/>'
                   + (f'<path d="M{f(x+18)} {f(y+h*.45)}H{f(x+w-18)}M{f(x+18)} {f(y+h*.62)}H{f(x+w-18)}M{f(x+18)} {f(y+h*.79)}H{f(x+w-30)}" stroke="#d9a915" stroke-width="3"/>' if a.random() < .5 else '')
                   + '</g>')
    # buku catatan kotak-kotak dengan spiral
    nb = '<g transform="translate(820 230) rotate(4)"><rect x="0" y="0" width="150" height="230" fill="#f4dc6a"/>'
    nb += ''.join(f'<path d="M0 {y}H150" stroke="#c9ae35" stroke-width="1.5"/>' for y in range(14, 230, 14))
    nb += ''.join(f'<path d="M{x} 0V230" stroke="#c9ae35" stroke-width="1.5"/>' for x in range(14, 150, 14))
    nb += ''.join(f'<circle cx="{x}" cy="-4" r="5" fill="none" stroke="#33413f" stroke-width="2.5"/>' for x in range(12, 150, 16)) + '</g>'
    isi.append(nb)
    # pensil
    for _ in range(9):
        x, y, r = a.uniform(0, W), a.uniform(0, H), a.uniform(-60, 60)
        c = a.choice(['#f6c933', '#f6c933', '#ef8a5b', '#ffffff'])
        isi.append(f'<g transform="translate({f(x)} {f(y)}) rotate({f(r)})"><rect x="-8" y="-90" width="16" height="150" fill="{c}"/><path d="M-8 60L0 84L8 60Z" fill="#f2d6a8"/><path d="M-3 76L0 84L3 76Z" fill="#333"/><rect x="-8" y="-98" width="16" height="10" fill="#e5737a"/></g>')
    # lingkaran & tanda
    for _ in range(26):
        x, y = a.uniform(0, W), a.uniform(0, H)
        k = a.random()
        if k < .35:
            isi.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(a.uniform(8,20))}" fill="{a.choice(["#f6c933", "#ef8636", "#ffffff", "#9fe0e0"])}"/>')
        elif k < .6:
            r = a.uniform(28, 48)
            isi.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="none" stroke="#f6c933" stroke-width="{f(r*.45)}"/>')
        else:
            s = a.uniform(14, 26)
            isi.append(f'<path d="M{f(x-s)} {f(y)}H{f(x+s)}M{f(x)} {f(y-s)}V{f(y+s)}" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>')
    tulis = []
    for _ in range(38):
        x, y = a.uniform(0, W), a.uniform(0, H)
        t = a.choice(['2.36', '3²', '#', 'x + y', '12', '½', '7 × 8', '∠A', '100%', '√2', 'π', '1, 2, 3', '=', '9', 'a + b'])
        tulis.append(f'<text x="{f(x)}" y="{f(y)}" font-size="{f(a.uniform(26,52))}" fill="{a.choice(["#ffffff", "#f6c933", "#e9fbfb"])}" transform="rotate({f(a.uniform(-12,12))} {f(x)} {f(y)})">{t}</text>')
    isi.append(f'<g font-family="Comic Sans MS,Chalkboard SE,Segoe Print,cursive,sans-serif" font-weight="700">{"".join(tulis)}</g>')
    for _ in range(16):
        x, y = a.uniform(0, W), a.uniform(0, H)
        isi.append(f'<polygon points="{bintang(x,y,a.uniform(12,22),a.uniform(5,8))}" fill="{a.choice(["#9fe0e0", "#f6c933", "#2a5e5a"])}"/>')
    simpan('matematika', svg(''.join(isi)))

if __name__ == '__main__':
    coretan(); doodle(); biruilmu(); papantulis(); kimia(); matematika()

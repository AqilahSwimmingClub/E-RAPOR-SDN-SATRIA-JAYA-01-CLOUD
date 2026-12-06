"""Bahan bersama untuk ilustrasi tema asli e-Rapor (v1.4.41). Semua bentuk digambar sendiri."""
import math, random, os

KELUAR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'tema')
W, H = 1600, 1000

def svg(isi, defs=''):
    return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
            f'viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">'
            + (f'<defs>{defs}</defs>' if defs else '') + isi + '</svg>\n')

def simpan(nama, teks):
    with open(os.path.join(KELUAR, nama + '.svg'), 'w') as f:
        f.write(teks)
    print(nama, len(teks), 'byte')

def f(n):
    """Angka ringkas."""
    return ('%.1f' % n).rstrip('0').rstrip('.')

def bintang(cx, cy, R, r, n=5, rot=-90):
    t = []
    for i in range(n * 2):
        a = math.radians(rot + i * 180 / n)
        rr = R if i % 2 == 0 else r
        t.append(f'{f(cx + rr * math.cos(a))},{f(cy + rr * math.sin(a))}')
    return ' '.join(t)

# ---------------------------------------------------------------- ikon garis 64x64 (digambar sendiri)
IKON = {
 'bukaBuku': '<path d="M6 16Q20 10 32 18Q44 10 58 16V50Q44 44 32 52Q20 44 6 50ZM32 18V52M12 24H26M12 31H26M12 38H24M38 24H52M38 31H52M38 38H50"/>',
 'buku': '<path d="M14 8H50V56H14ZM20 8V56M26 20H44M26 27H40"/>',
 'pensil': '<path d="M12 52L16 40L44 12L52 20L24 48ZM16 40L24 48M40 16L48 24M12 52L18 50"/>',
 'bintang': f'<polygon points="{bintang(32,33,22,9)}"/>',
 'lampu': '<path d="M32 8A16 16 0 0 1 42 38V46H22V38A16 16 0 0 1 32 8ZM24 51H40M27 56H37M27 30L32 36L37 30"/>',
 'kaca': '<circle cx="26" cy="26" r="15"/><path d="M37 37L55 55"/>',
 'bola': '<circle cx="32" cy="30" r="18"/><path d="M14 30H50M32 12Q21 30 32 48Q43 30 32 12M32 48V56M22 57H42"/>',
 'atom': '<ellipse cx="32" cy="32" rx="26" ry="9"/><ellipse cx="32" cy="32" rx="26" ry="9" transform="rotate(60 32 32)"/><ellipse cx="32" cy="32" rx="26" ry="9" transform="rotate(120 32 32)"/><circle cx="32" cy="32" r="3.5"/>',
 'labu': '<path d="M26 8H38M28 8V24L12 52Q10 57 16 57H48Q54 57 52 52L36 24V8M18 43H46"/>',
 'segitiga': '<path d="M8 55V9L54 55ZM17 46V31L32 46Z"/>',
 'roket': '<path d="M32 5Q47 18 44 40H20Q17 18 32 5ZM20 40L11 51L22 46M44 40L53 51L42 46M27 46L32 57L37 46"/><circle cx="32" cy="23" r="5"/>',
 'pesawat': '<path d="M6 30L58 10L40 54L30 36ZM30 36L58 10"/>',
 'kalkulator': '<rect x="14" y="6" width="36" height="52" rx="4"/><rect x="20" y="12" width="24" height="10"/><path d="M21 31H25M30 31H34M39 31H43M21 40H25M30 40H34M39 40H43M21 49H25M30 49H34M39 49H43"/>',
 'jam': '<circle cx="32" cy="35" r="20"/><path d="M32 35V23M32 35L41 40M17 12L11 18M47 12L53 18"/>',
 'apel': '<path d="M32 20Q20 12 14 24Q8 40 22 54Q28 58 32 54Q36 58 42 54Q56 40 50 24Q44 12 32 20ZM32 20Q32 12 38 7"/>',
 'nada': '<path d="M23 46V14L51 8V40"/><circle cx="17" cy="46" r="6"/><circle cx="45" cy="40" r="6"/>',
 'toga': '<path d="M4 26L32 14L60 26L32 38ZM16 32V44Q32 52 48 44V32M56 28V42"/>',
 'laptop': '<path d="M12 14H52V42H12ZM4 48H60L56 54H8Z"/>',
 'mikroskop': '<path d="M14 57H50M22 57V51H42V57M36 51Q50 42 44 26M24 9L34 6L41 30L31 33ZM29 37L41 34M18 44H40"/>',
 'bus': '<path d="M6 16H54Q58 16 58 22V44H6ZM10 22H20V32H10ZM24 22H34V32H24ZM38 22H48V32H38Z"/><circle cx="17" cy="46" r="5"/><circle cx="47" cy="46" r="5"/>',
 'bolaKaki': '<circle cx="32" cy="32" r="20"/><path d="M12 32H52M32 12Q20 32 32 52M32 12Q44 32 32 52"/>',
 'kacamata': '<circle cx="20" cy="35" r="10"/><circle cx="44" cy="35" r="10"/><path d="M30 33Q32 29 34 33M10 33L4 27M54 33L60 27"/>',
 'jangka': '<path d="M32 18L16 56M32 18L48 56M22 41H42M32 6V14"/><circle cx="32" cy="16" r="4"/>',
 'dna': '<path d="M22 6Q42 16 22 32Q2 48 22 58M42 6Q22 16 42 32Q62 48 42 58M27 12H37M28 24H36M28 40H36M27 52H37"/>',
 'grafik': '<path d="M8 56H58M14 56V40H22V56M28 56V28H36V56M42 56V16H50V56"/>',
 'roda': '<circle cx="32" cy="32" r="15"/><circle cx="32" cy="32" r="6"/><path d="M32 8V17M32 47V56M8 32H17M47 32H56M15 15L21 21M43 43L49 49M15 49L21 43M43 21L49 15"/>',
 'pasir': '<path d="M16 6H48M16 58H48M20 6Q20 26 32 32Q44 26 44 6M20 58Q20 38 32 32Q44 38 44 58"/>',
 'gunting': '<circle cx="18" cy="47" r="7"/><circle cx="46" cy="47" r="7"/><path d="M23 42L48 8M41 42L16 8"/>',
 'pusaran': '<path d="M32 32Q38 28 34 22Q26 18 22 28Q20 40 34 42Q48 40 46 24Q42 10 26 12"/>',
 'tabung': '<path d="M24 6H40M27 6V52Q27 58 32 58Q37 58 37 52V6M27 34H37"/>',
}
TEKS_IKON = ['ABC', '123', '2+2', 'E=mc²', 'π', 'a²+b²', '√9=3', 'H₂O', '%', '÷', '×', '∑']

def defs_ikon(nama, lebar_garis=3):
    return ''.join(f'<symbol id="{n}" viewBox="0 0 64 64">{IKON[n]}</symbol>' for n in nama)

def taburan(acak, kolom, baris, isi, margin=0):
    """Posisi berjitter di grid, menutup kanvas termasuk tepi (agar bagian terpotong tetap terisi)."""
    lebar, tinggi = W / kolom, H / baris
    for b in range(baris + 1):
        for k in range(kolom + 1):
            x = (k + (0.5 if b % 2 else 0)) * lebar + acak.uniform(-.28, .28) * lebar
            y = b * tinggi + acak.uniform(-.28, .28) * tinggi
            yield x, y

def pola_ikon(acak, nama_ikon, warna, ukuran=(58, 80), kolom=16, baris=10, garis=3, teks_tiap=7,
              warna_teks=None, font='Comic Sans MS,Chalkboard SE,Segoe Print,cursive,sans-serif', isi_ikon=None):
    """Taburan ikon garis + sesekali angka/rumus tulisan tangan."""
    hasil = []
    for i, (x, y) in enumerate(taburan(acak, kolom, baris, None)):
        u = acak.uniform(*ukuran); rot = acak.uniform(-28, 28)
        w = acak.choice(warna)
        if teks_tiap and i % teks_tiap == 3:
            t = acak.choice(TEKS_IKON)
            hasil.append(f'<text x="{f(x)}" y="{f(y)}" fill="{warna_teks or w}" font-family="{font}" '
                         f'font-size="{f(u*.42)}" font-weight="700" text-anchor="middle" transform="rotate({f(rot)} {f(x)} {f(y)})">{t}</text>')
            continue
        n = acak.choice(nama_ikon)
        isi = 'none'
        if isi_ikon and acak.random() < isi_ikon[0]:
            isi = acak.choice(isi_ikon[1])
        hasil.append(f'<use xlink:href="#{n}" x="{f(x-u/2)}" y="{f(y-u/2)}" width="{f(u)}" height="{f(u)}" '
                     f'stroke="{w}" fill="{isi}" transform="rotate({f(rot)} {f(x)} {f(y)})"/>')
    return f'<g stroke-width="{garis}" stroke-linecap="round" stroke-linejoin="round">' + ''.join(hasil) + '</g>'

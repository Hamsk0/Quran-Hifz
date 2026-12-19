"""Construit fonts/Sajda.woff2 : un seul signe, ۩ (U+06E9), dessiné pour cette appli en forme de mihrab.
Usage : python build_sajda.py sortie.woff2   (fonttools, brotli)"""
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
K, X, BASE, W = 1.28, 360, 930, 620  # échelle, axe de symétrie, bas du dessin, largeur du signe (repère : y vers le bas)
pen = T2CharStringPen(W * K, None)
def shape(points, reverse=False):
    """moitié droite [(x, y) ou (x1, y1, x2, y2, x, y)] de haut en bas, complétée par symétrie"""
    segs, cur = [], points[0]
    for p in points[1:]:
        segs.append((cur, p if len(p) == 6 else None, p[-2:])); cur = p[-2:]
    m = lambda x, y: (-x, y)
    segs.append((cur, None, m(*cur)))
    for a, c, b in reversed(segs[:-1]): segs.append((m(*b), (*m(c[2], c[3]), *m(c[0], c[1]), *m(*a)) if c else None, m(*a)))
    if reverse: segs = [(b, (c[2], c[3], c[0], c[1], *a) if c else None, a) for a, c, b in reversed(segs)]
    f = lambda x, y: (round((x + W / 2) * K), round((BASE - y) * K - 235))
    pen.moveTo(f(*segs[0][0]))
    for a, c, b in segs:
        if a == b: continue
        pen.curveTo(f(*c[:2]), f(*c[2:4]), f(*b)) if c else pen.lineTo(f(*b))
    pen.closePath()
# contour extérieur, son vide intérieur, puis la niche pleine
shape([(0, 70), (48, 190, 95, 235, 150, 272), (205, 305, 238, 345, 238, 400), (238, 450, 205, 478, 170, 488), (170, 850), (175, 885, 205, 905, 262, 930)])
shape([(0, 150), (40, 235, 80, 275, 128, 305), (178, 335, 208, 365, 208, 400), (208, 435, 180, 456, 140, 460), (140, 855), (143, 875, 155, 890, 172, 902)], True)
shape([(0, 222), (14, 270, 32, 292, 62, 305), (120, 330, 155, 362, 155, 396), (155, 425, 130, 440, 96, 442), (96, 868)])
fb = FontBuilder(1000, isTTF=False)
fb.setupGlyphOrder(['.notdef', 'sajda']); fb.setupCharacterMap({0x6E9: 'sajda'})
e = T2CharStringPen(500, None)
fb.setupCFF('QuranHifzSajda', {}, {'.notdef': e.getCharString(), 'sajda': pen.getCharString()}, {})
fb.setupHorizontalMetrics({'.notdef': (500, 0), 'sajda': (round(W * K), round((W / 2 - 262) * K))})
fb.setupHorizontalHeader(ascent=1100, descent=-400)
fb.setupNameTable({'familyName': 'Quran Hifz Sajda', 'styleName': 'Regular', 'psName': 'QuranHifzSajda'})
fb.setupOS2(sTypoAscender=1100, sTypoDescender=-400, usWinAscent=1100, usWinDescent=400); fb.setupPost()
fb.font.flavor = 'woff2'; fb.save(sys.argv[1])

"""Agrandit le soukoun de Médine (U+06E1, petite tête de « khâ ») dans la police Amiri Quran, pour qu'il se voie mieux.
Le signe est agrandi autour de son point d'accroche : il reste au même endroit au-dessus de la lettre. Rien d'autre ne change.
Usage : python build_sukun.py AmiriQuran-original.woff2 sortie.woff2 [facteur]   (fonttools, brotli)"""
import sys
from fontTools.ttLib import TTFont

src, out = sys.argv[1], sys.argv[2]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 1.5
f = TTFont(src)
NAME = f.getBestCmap()[0x6E1]

# point d'accroche du signe sur la lettre (le même dans toutes les tables)
ax = ay = None
gpos = f['GPOS'].table
subs = [(l.LookupType, st.ExtSubTable if l.LookupType == 9 else st) for l in gpos.LookupList.Lookup for st in l.SubTable]
for _, s in subs:
    if hasattr(s, 'MarkCoverage') and NAME in s.MarkCoverage.glyphs:
        a = s.MarkArray.MarkRecord[s.MarkCoverage.glyphs.index(NAME)].MarkAnchor
        assert ax is None or (ax, ay) == (a.XCoordinate, a.YCoordinate)
        ax, ay = a.XCoordinate, a.YCoordinate
assert ax is not None
sc = lambda x, y: (round(ax + (x - ax) * K), round(ay + (y - ay) * K))

g = f['glyf'][NAME]
assert not g.isComposite()
g.coordinates.__init__([sc(x, y) for x, y in g.coordinates])
g.recalcBounds(f['glyf'])
f['hmtx'][NAME] = (f['hmtx'][NAME][0], g.xMin)

# un signe posé sur le soukoun s'accroche au nouveau dessin
for _, s in subs:
    if hasattr(s, 'Mark2Coverage') and NAME in s.Mark2Coverage.glyphs:
        for a in s.Mark2Array.Mark2Record[s.Mark2Coverage.glyphs.index(NAME)].Mark2Anchor:
            if a: a.XCoordinate, a.YCoordinate = sc(a.XCoordinate, a.YCoordinate)

f.flavor = 'woff2'
f.save(out)
print(NAME, 'agrandi x', K, 'autour de', (ax, ay))

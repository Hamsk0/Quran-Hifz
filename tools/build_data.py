"""Construit data/quran-hafs.json à partir des fichiers officiels Tanzil (texte inchangé).
Usage : python build_data.py uthmani.txt quran-data.js sortie.json
La basmala d'ouverture (sourates 2 à 114, sauf 9) est séparée du verset 1 : elle est affichée au-dessus."""
import json, re, sys
src, meta, out = sys.argv[1:4]
raw = open(src, encoding='utf-8').read()
verses = [[] for _ in range(114)]
for line in raw.splitlines():
    m = re.match(r'(\d+)\|(\d+)\|(.*)$', line)
    if m:
        s, a, t = int(m[1]), int(m[2]), m[3]
        assert len(verses[s-1]) == a-1
        verses[s-1].append(t)
sura = re.findall(r"^\s*\[(\d+), (\d+), \d+, \d+, '([^']+)', \"([^\"]+)\", '[^']*', '(Meccan|Medinan)'\]", open(meta, encoding='utf-8').read(), re.M)
assert len(sura) == 114 and sum(map(len, verses)) == 6236
assert [int(x[1]) for x in sura] == [len(v) for v in verses]
basmalas = []
for i in range(1, 114):
    if i == 8: continue
    w = verses[i][0].split(' ')
    basmalas.append(' '.join(w[:4])); verses[i][0] = ' '.join(w[4:])
    assert w[0].startswith('ب') and verses[i][0]
assert len(basmalas) == 112
bas = {i+1: b for i, b in zip([i for i in range(1, 114) if i != 8], basmalas)}
# Noms entièrement vocalisés, au génitif car affichés après « سُورَةُ ». Vérifiés lettre à lettre avec Tanzil.
import os
titles = open(os.path.join(os.path.dirname(__file__), 'titles.txt'), encoding='utf-8').read().split('\n')[:114]
plain = lambda t: re.sub('[\u064b-\u0653\u0670]', '', t)
# Les métadonnées de Tanzil ont des hamzas fautives (ابراهيم، الانسان، الإنفطار، الإنشقاق) : nos noms font foi.
bare = lambda t: re.sub('[أإآ]', 'ا', plain(t))
assert [bare(t) for t in titles] == [bare(x[2]) for x in sura]
notice = '\n'.join(l for l in raw.splitlines() if l.startswith('#'))
json.dump({'id': 'hafs', 'name': 'حفص عن عاصم', 'source': 'Tanzil Project - https://tanzil.net', 'notice': notice,
  'basmala': verses[0][0], 'basmalaVariants': {k: v for k, v in bas.items() if v != verses[0][0]},
  'suras': [{'name': plain(t), 'title': t, 'latin': x[3], 'ayat': v} for t, v, x in zip(titles, verses, sura)]},
  open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('ok', len(set(basmalas)), {k for k, v in bas.items() if v != verses[0][0]})

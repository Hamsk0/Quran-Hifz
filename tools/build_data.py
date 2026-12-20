"""Construit data/quran-hafs.json à partir du texte du Complexe du Roi Fahd (Médine), recopié sans aucun changement.
Usage : python build_data.py Quran_text.csv quran-data.js sortie.json
- Quran_text.csv : dans https://quranenc.com/downloads/assets/Hafs_20.zip (texte de Médine, version 20) ;
- quran-data.js : https://tanzil.net/res/text/metadata/quran-data.js (seulement les noms en lettres latines et le nombre de versets).
L'adaptation à la police se fait à l'affichage (forFont dans js/text.js)."""
import csv, json, os, re, sys
src, meta, out = sys.argv[1:4]
verses = [[] for _ in range(114)]
for r in csv.DictReader(open(src, encoding='utf-8-sig', newline='')):
    s, a = int(r['sura']), int(r['aya'])
    assert len(verses[s-1]) == a-1
    verses[s-1].append(r['uthmani'])
sura = re.findall(r"^\s*\[(\d+), (\d+), \d+, \d+, '([^']+)', \"([^\"]+)\", '[^']*', '(Meccan|Medinan)'\]", open(meta, encoding='utf-8').read(), re.M)
assert len(sura) == 114 and sum(map(len, verses)) == 6236
assert [int(x[1]) for x in sura] == [len(v) for v in verses]
# Noms entièrement vocalisés, au génitif car affichés après « سُورَةُ ».
titles = open(os.path.join(os.path.dirname(__file__), 'titles.txt'), encoding='utf-8').read().split('\n')[:114]
plain = lambda t: re.sub('[\u064b-\u0653\u0670]', '', t)
# Les métadonnées ont des hamzas fautives (ابراهيم، الانسان، الإنفطار، الإنشقاق) : nos noms font foi.
bare = lambda t: re.sub('[أإآ]', 'ا', plain(t))
assert [bare(t) for t in titles] == [bare(x[2]) for x in sura]
basmala = verses[0][0]
# Sourates 95 et 97 : la basmala commence par un ب doublé, car la sourate précédente finit par cette lettre.
double = basmala.replace('بِ', 'بِّ', 1)
json.dump({'id': 'hafs', 'name': 'حفص عن عاصم', 'source': 'King Fahd Glorious Quran Printing Complex, Uthmanic Hafs v20 - https://quranenc.com',
  'notice': 'Uthmanic Hafs text v20 (KFGQPC), published by QuranEnc.com. Unmodified copy.',
  'basmala': basmala, 'basmalaVariants': {'95': double, '97': double},
  'suras': [{'name': plain(t), 'title': t, 'latin': x[3], 'ayat': v} for t, v, x in zip(titles, verses, sura)]},
  open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('ok')

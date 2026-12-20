// Outils de texte : chiffres arabes-orientaux, normalisation sans tashkil.
export const toEastern = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export const toWestern = s => String(s)
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660)
  .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6F0);

// Squelette consonantique : mêmes lettres pour le texte uthmani, la transcription et la saisie.
export function skeleton(s) {
  return s.replace(/[أإآٱ]/g, 'ا').replace(/ى|ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
    .replace(/[^ا-غف-ي ]/g, '').replace(/ +/g, ' ').trim();
}

// Nom de sourate en lettres latines, quelle que soit la façon de l'écrire (Yacine = Yasin, Moulk = Mulk).
export function latin(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^\s*(sourate|surah?|sura)\s+/, '')
    .replace(/^\s*(al|el|an|en|ar|er|as|es|ash|ach|at|et|az|ez|ad|ed|adh)[\s'’-]+(?=\S)/, '').replace(/[^a-z]/g, '')
    .replace(/ch/g, 's').replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/ph/g, 'f').replace(/ou|oo|w/g, 'u').replace(/dj/g, 'j')
    .replace(/h/g, '').replace(/y/g, 'i').replace(/ee/g, 'i').replace(/(.)\1+/g, '$1');
}

// Le texte de Médine est codé pour sa propre police : ici, le même dessin avec la nôtre.
// Tanwin décalés (Médine emploie 0657, 065E, 0656), rond des lettres muettes, petit « sîn » sous le « sâd » de 52:37,
// « yâ » final sans points, espace avant les signes d'arrêt. Le trait au-dessus des mots de prosternation (06E4) n'est pas affiché :
// notre police le dessinerait comme un allongement, ce qui ferait mal lire.
const OPEN = { '\u0657': '\u08f0', '\u065e': '\u08f1', '\u0656': '\u08f2', '\u0652': '\u06df', '\u00a0': ' ', '\u06e4': '' };
export const forFont = s => s.replace(/[\u0657\u065e\u0656\u0652\u00a0\u06e4]/g, c => OPEN[c]).replace(/ص\u06dc(?=\u064eي)/g, 'ص\u06e3')
  .replace(/ي(?=[^ء-ي\u0671\u0640]*(?:[\s\u0621]|$))/g, 'ى')
  .replace(/[\u06d6-\u06db\u06e9]|(?<!ص\u064f?)\u06dc/g, ' $&');

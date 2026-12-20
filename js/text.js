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

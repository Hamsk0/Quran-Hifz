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

// Lectures disponibles. Pour ajouter Warsh plus tard : fichier data/quran-warsh.json
// (même structure), une entrée ici, et un choix dans les paramètres.
// Le micro compare au texte de « recognition » (le modèle est entraîné sur Hafs).
const pad = n => String(n).padStart(3, '0');
export const READINGS = {
  hafs: {
    text: 'data/quran-hafs.json',
    audio: (sura, aya) => `https://everyayah.com/data/Hudhaify_128kbps/${pad(sura)}${pad(aya)}.mp3`,
    reciter: 'عَلِيٌّ الْحُذَيْفِيُّ',
  },
};

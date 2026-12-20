# القرآن الكريم — lecture du Coran en très grand

Appli web installable (PWA) pour lire, écouter et apprendre le Coran verset par verset, pensée pour la malvoyance.
Menus en français ; Coran et noms des sourates en arabe. Aucun compte, aucun serveur, aucune clé : les réglages et la voix captée restent sur le téléphone.

## Publier sur GitHub Pages

1. Sur <https://github.com/new>, créer un dépôt **public** nommé `Quran-Hifz`, vide (sans README).
2. Dans un terminal ouvert dans ce dossier :
   - `git init -b main`
   - `git add .`
   - `git commit -m "Première version"`
   - `git remote add origin https://github.com/Hamsk0/Quran-Hifz.git`
   - `git push -u origin main`
3. Sur la page du dépôt : **Settings → Pages → Branch : `main`, dossier `/ (root)` → Save**.
4. Attendre une à deux minutes. L'adresse est `https://Hamsk0.github.io/Quran-Hifz/`.

## Installer sur le téléphone (Samsung, Chrome)

1. Ouvrir l'adresse ci-dessus dans **Chrome**, connecté au Wi-Fi.
2. Menu **⋮** en haut à droite → **Ajouter à l'écran d'accueil** → **Installer**.
3. Ouvrir l'appli depuis l'icône jaune et noire.
4. Toucher le micro jaune, puis **تحميل** : le modèle (environ 190 Mo) se télécharge une seule fois.
5. Autoriser le microphone quand Chrome le demande.

## Modifier l'appli

Après chaque modification, augmenter `VERSION` dans `sw.js` (`quran-hifz-v2`, etc.), sinon le téléphone garde l'ancienne version.
La nouvelle version apparaît à la deuxième ouverture.

| Fichier | Rôle |
|---|---|
| `js/app.js` | accueil, recherche, lecture, réglages |
| `js/player.js` | audio, répétition, lecture continue |
| `js/follow.js` | cadre bleu qui suit le mot récité |
| `js/listen.js` | fenêtre du micro |
| `js/recognizer.js`, `js/speech.js`, `js/matcher.js` | transcription et recherche du verset |
| `js/readings.js` | lectures disponibles ; c'est ici que Warsh s'ajoutera |
| `sw.js` | fonctionnement sans internet |
| `tools/build_data.py` | fabrique le fichier JSON à partir du texte officiel de Médine |
| `tools/build_times.py` | calcule le minutage des mots d'un récitateur (`data/hafs-hudhaify.json`) |

## Sources et licences

- **Texte** : Complexe du Roi Fahd (Médine), texte Hafs version 20, publié par [QuranEnc.com](https://quranenc.com), recopié sans modification dans `data/quran-hafs.json`. `forFont` (`js/text.js`) ne change que le codage de quelques signes au moment de l'affichage, pour la police Amiri Quran. Noms de sourates en lettres latines : métadonnées de [Tanzil](https://tanzil.net).
- **Police** : [Amiri Quran](https://github.com/aliftype/amiri) 1.003, licence SIL OFL (`fonts/OFL.txt`), avec un soukoun de Médine (ۡ) agrandi 1,7 fois pour mieux le voir (`tools/build_sukun.py`). Le signe de prosternation ۩ (`fonts/Sajda.woff2`) est dessiné pour cette appli par `tools/build_sajda.py`.
- **Audio** : Ali Al-Huthayfi, en ligne depuis [everyayah.com](https://everyayah.com). Le minutage des mots a été calculé pour cette appli avec le modèle ci-dessous.
- **Reconnaissance** : [mrmuminov/quran-fastconformer-ctc-ar](https://huggingface.co/mrmuminov/quran-fastconformer-ctc-ar), CC BY 4.0, dérivé de [nvidia/stt_ar_fastconformer_hybrid_large_pcd_v1.0](https://huggingface.co/nvidia/stt_ar_fastconformer_hybrid_large_pcd_v1.0), CC BY 4.0.
- **Moteur** : [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), licence MIT.

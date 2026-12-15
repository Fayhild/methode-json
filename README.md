# Minimalist Japanese Vocabulary Trainer (GitHub-Backed)

Application web statique minimaliste (hébergée sur GitHub Pages) dédiée à l'apprentissage actif du vocabulaire japonais, sans spoiler, sans algorithme SRS et sans stockage navigateur (`localStorage`, `sessionStorage` et `IndexedDB` ne sont jamais utilisés).

---

## 1. Structure des données dans le dépôt GitHub

L'application lit et synchronise directement votre dépôt GitHub via l'API REST GitHub :

```text
├── source/              # Lecture seule (immuable)
│   ├── jlptn5.json      # ex: ["学校", "川", "煙草"]
│   ├── jlptn4.json
│   └── jlptn3.json
└── work/                # Créé et géré automatiquement par l'application
    ├── jlptn5.json      # Copie active avec étoiles de difficulté (ex: ["学校****", "煙草"])
    ├── jlptn4.json
    ├── jlptn3.json
    ├── known.json       # Mots maîtrisés sans astérisques (ex: ["川", "手"])
    └── bookmarks.json   # Repères visuels par fichier (ex: {"jlptn5.json": ["学校"]})
```

### Règles de fonctionnement
- **`/source/` est immuable** : l'application n'y écrit jamais. Tout nouveau fichier `.json` ajouté dans `/source/` apparaît automatiquement comme onglet à la connexion.
- **Format JSON brut compatible Python** : simples tableaux plats de chaînes de caractères où les `*` en fin de chaîne indiquent la difficulté (`"学校****"`).
- **Ordre d'origine préservé** : le mode aléatoire, les tris et les filtres n'affectent que l'affichage en mémoire. La sauvegarde dans `/work/` conserve strictement l'ordre du tableau JSON pour garder des diffs Git propres.
- **Session en RAM uniquement** : vos identifiants et modifications restent en mémoire vive jusqu'au clic sur **Enregistrer** (`Ctrl + S` / `Cmd + S`).

---

## 2. Générer un GitHub Fine-Grained Personal Access Token

1. Ouvrez **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Cliquez sur **Generate new token**.
3. Configurez :
   - **Token name** : par exemple `jp-vocab-trainer`
   - **Expiration** : selon votre préférence
   - **Repository access** : sélectionnez **Only select repositories** puis choisissez uniquement votre dépôt de vocabulaire
   - **Permissions → Repository permissions → Contents** : sélectionnez **Read and write**
4. Générez le token (`github_pat_...`) et enregistrez-le dans votre gestionnaire de mots de passe (le formulaire de connexion est compatible avec l'autofill PC et mobile).

---

## 3. Déployer avec GitHub Pages

1. Poussez ce projet sur la branche `main` (ou `master`) de votre dépôt GitHub.
2. Dans votre dépôt GitHub, allez dans **Settings → Pages**.
3. Sous **Build and deployment → Source**, choisissez **GitHub Actions**.
4. Le workflow `.github/workflows/deploy.yml` compile automatiquement l'application et la déploie à chaque `git push`.
5. Si votre site est hébergé sur `https://<utilisateur>.github.io/<depot>/`, le champ `owner/repo` de l'écran de connexion est pré-rempli automatiquement.

---

## 4. Raccourcis clavier (Desktop)

| Touche | Action |
| --- | --- |
| `↑` / `↓` ou `K` / `J` | Mot précédent / suivant |
| `Entrée` ou `Espace` | Copier le mot et ouvrir/actualiser l'onglet Jisho |
| `+` ou `*` | Ajouter une étoile `*` |
| `-` | Retirer une étoile `*` |
| `M` | Poser / retirer un marque-page |
| `B` | Aller au marque-page suivant (en boucle) |
| `I` | Copier le prompt IA dans le presse-papier |
| `Shift + Suppr` (ou `Shift + Backspace`) | Marquer comme connu (`→ work/known.json`) |
| `Ctrl + Z` / `Cmd + Z` | Annuler la dernière action |
| `Ctrl + S` / `Cmd + S` | Enregistrer (commit) les fichiers modifiés sur GitHub |

---

## Développement local

```bash
npm install
npm run dev
npm test
npm run build
```

# Awards du Dîner de Noël

**Un seul lien : https://sukunasty.github.io/awards-noel/**

L'accueil propose trois entrées : **Jury**, **Maître de cérémonie** (code requis) et **Écran de révélation** (à ouvrir sur l'ordinateur relié à l'écran de la salle, bouton « Plein écran »).

Les codes (PIN des jurés, code MC) se trouvent dans le Google Sheet « Awards Noël » (onglets Jurés et Paramètres).

---

Trois pages synchronisées, un seul lien :

| Page | Adresse | Qui | Rôle |
|---|---|---|---|
| Jury | `…/` | les 4 jurés (prénom + PIN) | noter chaque convive, sans voir les notes des autres |
| Maître de cérémonie | `…/#mc` | la personne du récap (code MC) | voir la synthèse des notes, gérer les jeux, **piloter la révélation** |
| Révélation | `…/#ecran` | projecteur / Canva | affiche en direct ce que le MC déclenche, et rien d'autre |

- `index.html` : l'application (jurés + espace MC à l'adresse `…/#mc`)
- `backend/Code.js` : le script Google qui stocke les notes dans un Google Sheet

> Tant que `API_URL` est vide dans `index.html`, l'app tourne en **mode démo** : tout reste sur l'appareil. Pour tester la synchronisation, ouvrez les 3 pages dans des onglets du même navigateur.

---

## Étape 1 — Le Google Sheet (5 min)

1. Ouvrez [sheets.new](https://sheets.new) et nommez le fichier « Awards Noël ».
2. Menu **Extensions > Apps Script**. Effacez le contenu, collez tout `backend/Code.js`, puis enregistrez (icône disquette).
3. En haut, choisissez la fonction **installer**, puis cliquez sur **Exécuter**. Autorisez l'accès : *Paramètres avancés > Accéder au projet*.
4. De retour dans le Sheet, 5 onglets ont été créés :
   - **Paramètres** : le `CODE_MC`, à donner uniquement au maître de cérémonie
   - **Jurés** : les 4 jurés et leur PIN. Vous pouvez changer les PIN, ou ajouter et retirer des jurés.
   - **Convives** : les 37 convives. Vous pouvez en ajouter ou en retirer.
   - **Jeux** : les jeux. Le MC peut aussi les gérer depuis l'app.
   - **Notes** : rempli automatiquement. Ne le partagez avec personne.
5. Dans Apps Script : **Déployer > Nouveau déploiement**, type **Application Web**
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde**
   - Cliquez sur **Déployer**, puis copiez l'URL qui finit par `/exec`.

⚠️ Si vous modifiez `Code.js` plus tard, faites **Déployer > Gérer les déploiements > Modifier > Nouvelle version**. Sinon l'ancien code reste actif.

## Étape 2 — GitHub Pages (5 min)

1. Sur github.com : **New repository**, nommé par exemple `awards-noel`, en **Public**.
2. Cliquez sur **Add file > Upload files** et glissez `index.html` et le dossier `backend`. Validez avec **Commit**.
3. Ouvrez `index.html` dans GitHub et cliquez sur le crayon pour le modifier. Remplacez `const API_URL = '';` par `const API_URL = 'https://script.google.com/macros/s/…/exec';`, puis **Commit**.
4. **Settings > Pages** : Source = *Deploy from a branch*, Branch = `main`, dossier `/ (root)`, puis **Save**.
5. Après 1 à 2 minutes, l'app est en ligne à l'adresse `https://VOTRE-PSEUDO.github.io/awards-noel/`.
   - Lien des jurés : `https://VOTRE-PSEUDO.github.io/awards-noel/`
   - Lien du MC : `https://VOTRE-PSEUDO.github.io/awards-noel/#mc`
   - Écran de révélation : `https://VOTRE-PSEUDO.github.io/awards-noel/#ecran`

## Étape 3 — Affichage dans Canva

L'écran de révélation (`…/#ecran`) est la page à afficher dans Canva ou au projecteur.

**Intégration directe (à tester en premier).** Dans la présentation Canva, collez le lien `…/#ecran` sur une slide, ou passez par *Applications > Intégrer*. Si Canva l'affiche en cadre interactif, lancez le **mode Présentation**. L'écran suit alors en direct les clics du MC sur son téléphone. Canva n'intègre pas tous les sites : s'il affiche une simple carte-lien, passez à la solution suivante.

**Solution fiable.**
- **Slide « Jury »** : un QR code vers le lien des jurés (*Applications > QR Code*).
- **Slide « Révélation »** : un bouton (n'importe quel élément, puis clic droit > *Lien*) vers `…/#ecran`. Pendant la présentation, cliquez dessus : l'écran s'ouvre. Cliquez une fois dans la page pour la passer en plein écran. Le MC pilote ensuite depuis son téléphone (`…/#mc`, onglet *Révélation*).

## Le jour J

- **Avant la soirée** : donnez à chaque juré son prénom et son PIN, en privé. Le MC les retrouve dans l'onglet *Jurés* de l'app. Donnez le `CODE_MC` au MC seulement.
- **Pendant la soirée** : quand un nouveau jeu commence, le MC le crée dans l'onglet *Jeux* (nom et critères). Les jurés le voient apparaître en moins de 30 s. À la fin du jeu, le MC clique sur **Clore les votes**.
- **Suivi** : le MC voit le nombre de notes de chaque juré et les notes manquantes, par exemple « ALAN (manque Laurine) ».
- **Révélation** (onglet *Révélation* du MC) :
  1. Ouvrez l'écran de révélation sur le projecteur. Il affiche « La révélation va bientôt commencer ».
  2. Choisissez le jeu, puis **Préparer ce jeu sur l'écran**. Les votes de ce jeu se ferment et le titre s'affiche.
  3. Appuyez sur **Révéler** pour chaque étape : 3e place (suspense, puis nom), 2e, 1re avec confettis, et le podium. Le MC voit à l'avance le nom de l'étape suivante, la salle non.
  4. **Revenir à l'écran d'attente** entre deux jeux.
- L'écran public n'affiche jamais le classement complet ni les notes des convives hors podium. Seul le MC les voit, dans l'onglet *Suivi des notes*.

## Égalités et jeux de départage

- Quand deux convives ou plus ont la même moyenne sur une place du podium (1re, 2e ou 3e), la révélation de ce jeu est **bloquée**.
- Le MC voit l'alerte (onglets *Suivi des notes* et *Révélation*) et clique sur **Créer le jeu de départage**. Il choisit le nom, écrit les règles (affichées aux jurés et sur l'écran) et définit le ou les critères.
- Les jurés ne peuvent noter que les ex æquo dans ce jeu. Son résultat fixe l'ordre entre eux, puis la révélation se débloque.
- Si le départage finit lui-même à égalité, le MC peut en créer un autre.

## La grande révélation

- Dans l'onglet *Révélation*, choisissez **★ La grande révélation — gagnant de la soirée** une fois tous les jeux révélés (ex. Tenue, puis Secret Santa).
- **Score de la soirée** : le cumul des scores de chaque jeu, ramenés sur 20 (une personne à 18/20 en Tenue et 16/20 en Secret Santa totalise 34 points). Les jeux de départage ne comptent pas dans ce cumul.
- L'écran passe sur **fond bleu foncé Ecobank**. Les couleurs se règlent dans `index.html` (`--eco-bleu` et `--eco-encre`, actuellement #17496F et #0E3150) : remplacez-les par les codes exacts de la charte.
- Une égalité au podium de la soirée se départage de la même façon.

## Règles de calcul

- Chaque critère est noté de 1 à 5. Le total d'un juré vaut 5 × le nombre de critères (/20 pour 4 critères).
- **Score final = moyenne des totaux des jurés.** Un juré noté ne se note pas lui-même : il reçoit donc 3 notes au lieu de 4. La moyenne évite de le pénaliser.
- En cas d'égalité, les convives sont **ex æquo** et révélés ensemble.
- Un juré peut corriger sa note tant que les votes du jeu sont ouverts.

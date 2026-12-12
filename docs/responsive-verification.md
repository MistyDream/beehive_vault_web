# Vérification des parcours du MVP sur petit et grand écran

[WEB-27](https://github.com/MistyDream/beehive_vault_web/issues/27) complète les [règles de mise en page](cross-cutting-rules.md#responsive), le [parcours CSV](csv-import.md) et le [rapport mensuel](monthly-report.md).

## Résultats en émulation

Les tests montent l’application Nuxt en français avec des données fictives et des réponses HTTP enregistrées dans le processus de test. Happy DOM simule le DOM et les changements de dimensions. Le scénario de navigation compile les styles des composants contrôlés avec Vue et Tailwind. Les liens sont suivis avec le routeur Nuxt à partir du `href` rendu.

Chaque colonne indique la largeur et la hauteur en pixels CSS. **OK** signifie que les assertions indiquées ont réussi. La taille 720 × 450 correspond à l’espace disponible après un zoom théorique à 200 % sur 1 440 × 900. Le zoom du navigateur reste à essayer.

| Écran et étape        | Environnement et interaction                                       | 320 × 640 | 390 × 844 | 720 × 450 | 1 440 × 900 |
| --------------------- | ------------------------------------------------------------------ | --------- | --------- | --------- | ----------- |
| 1. Foyer              | Happy DOM, clic sur Plus ou menu latéral, puis sélection           | OK        | OK        | OK        | OK          |
| 2. Vue d’ensemble     | Happy DOM, lecture des styles et liens                             | OK        | OK        | OK        | OK          |
| 3. Comptes et détail  | Happy DOM, navigation et lecture des valeurs                       | OK        | OK        | OK        | OK          |
| 4. Transactions       | Happy DOM, lien filtré et liste                                    | OK        | OK        | OK        | OK          |
| 5. Import CSV         | Happy DOM, fichier, sélection, changement de largeur et soumission | OK        | OK        | OK        | OK          |
| 6. Rapport et sources | Happy DOM, styles du graphique et navigation par la liste          | OK        | OK        | OK        | OK          |

| Écran et étape | Dimensions et interaction                                                           | Résultat dans Happy DOM                                       |
| -------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 7. Filtres     | 1 440 → 320 → 1 440, saisie, fermeture et validation                                | OK, brouillon, requête et focus                               |
| 8. Solde       | 390 × 844 → 844 × 390, champ actif, zone visible simulée de 180 px décalée de 34 px | OK, saisie, défilement demandé, annulation et retour du focus |
| 9. Rapport     | 1 440 → 390, lien du Sankey puis retour navigateur simulé                           | OK, focus sur la ligne de même destination                    |

Relancer avec `yarn test test/nuxt/responsive.spec.ts test/nuxt/transactions-browsing.spec.ts test/nuxt/csv-preview.spec.ts`. Les tests ne mesurent ni la géométrie des éléments ni le défilement réel.

## Reproduction

Utiliser un foyer fictif en EUR avec un nom long, un compte actif nommé par exemple `Checking` répété douze fois sans espace et une dépense sans catégorie du mois courant. Pour éprouver la liste, prendre un libellé de 500 caractères et un solde de `-9876543210.12`. Réserver les captures aux données fictives.

1. Ouvrir le menu du foyer ou « Plus », changer de foyer et sélectionner le même foyer. Lire le nom complet et vérifier la présence de la navigation adaptée.
2. Sur l’accueil, lire le nom du compte et son montant. Contrôler les liens vers les comptes, le rapport et les totaux de revenus et dépenses. Les tests vérifient leur hauteur minimale déclarée de 44 px.
3. Suivre « Comptes », ouvrir le compte, lire son solde et l’opération récente. Le nom, le libellé et le montant doivent pouvoir passer sur plusieurs lignes.
4. Suivre le lien vers les transactions du compte. Comparer le libellé et le signe, puis ouvrir l’import depuis Transactions. Essayer aussi l’entrée depuis le détail du compte pour contrôler sa présélection.
5. Choisir le compte et un fichier UTF-8 comme celui ci-dessous. Associer les trois en-têtes, choisir uniquement la première opération valide, filtrer la sélection et choisir « Dépense ». Passer en paysage, choisir « Paiement », revenir en portrait, vérifier le récapitulatif et confirmer. Une seule ligne doit partir avec le texte original. Les tests couvrent également un libellé de 500 caractères et un montant à quatre décimales.

   ```csv
   Booking;Description;Amount
   10/01/2026;Store;-9876543,1234
   11/01/2026;Deposit;120,00
   ```

6. Revenir à l’accueil et ouvrir le rapport d’un mois contenant des flux positifs par catégorie. À partir de 1 024 px le Sankey complète les listes. En dessous, contrôler les barres et ouvrir une ligne. Vérifier les bornes du mois, la nature et la catégorie ou `uncategorized=true` dans Transactions.
7. Sur ordinateur, rechercher `Store`, choisir compte, nature, catégorie et date personnalisée sans appliquer. Réduire la largeur, ouvrir « Filtres », modifier la nature, fermer et rouvrir. Retrouver les choix initiaux. Élargir avant de valider, puis contrôler la requête et le focus sur le premier filtre visible.
8. Ouvrir la mise à jour du solde, saisir `-9876543,12` et tourner l’appareil sans quitter le champ. Avec le clavier ouvert, parcourir le dialogue jusqu’aux deux actions. Annuler et vérifier le retour du focus au déclencheur.
9. Ouvrir les sources depuis un nœud du Sankey, réduire la fenêtre et revenir au rapport. Retrouver la même catégorie dans la liste avec le focus.

## Contrôles en navigateur à compléter

Aucun navigateur interactif, appareil physique ou serveur API réel n’était disponible dans le bac à sable. Chaque ligne ci-dessous reste à exécuter sur les écrans indiqués, dans les deux thèmes.

| Écrans       | Navigateur et matériel proposés                        | Largeur ou mode                         | Interaction                           | Résultat    |
| ------------ | ------------------------------------------------------ | --------------------------------------- | ------------------------------------- | ----------- |
| Étapes 1 à 9 | Chromium, émulation mobile                             | 320 et 390 px, portrait et paysage      | Tactile simulé, clavier               | Non exécuté |
| Étapes 1 à 9 | Safari sur iPhone et Chrome sur Android, matériel réel | Largeur CSS relevée sur place, rotation | Tactile et clavier virtuel            | Non exécuté |
| Étapes 1 à 9 | Firefox et Chromium sur ordinateur                     | 1 440 px puis zoom navigateur à 200 %   | Souris, Tab, Maj + Tab, Entrée, Échap | Non exécuté |

À chaque étape, comparer `document.documentElement.scrollWidth` à `document.documentElement.clientWidth`. La largeur de défilement ne doit pas dépasser la largeur visible. Inspecter le rectangle de chaque action isolée ou de son libellé cliquable avec `getBoundingClientRect()` et contrôler les deux dimensions de 44 px minimum. Vérifier visuellement les grands nombres, le focus au-dessus de la barre fixe et l’accès à la validation et à l’annulation par défilement vertical, clavier ouvert.

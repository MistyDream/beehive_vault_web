# Vérification des parcours du MVP sur petit et grand écran

[WEB-27](https://github.com/MistyDream/beehive_vault_web/issues/27) complète les [règles de mise en page](cross-cutting-rules.md#responsive), le [parcours CSV](csv-import.md) et le [rapport mensuel](monthly-report.md).

## Résultats locaux sous Happy DOM

Les tests montent l’application Nuxt en français avec des données fictives et des réponses HTTP enregistrées dans le processus de test. Happy DOM simule le DOM et les changements de dimensions. Le scénario de navigation compile les styles des composants contrôlés avec Vue et Tailwind. Les liens sont suivis avec le routeur Nuxt à partir du `href` rendu.

Chaque colonne indique la largeur et la hauteur en pixels CSS. **OK** signifie que les assertions indiquées ont réussi. La taille 720 × 450 correspond à l’espace disponible après un zoom théorique à 200 % sur 1 440 × 900. Le zoom du navigateur reste à essayer.

| Écran et étape        | Environnement et interaction                                       | 320 × 640 | 390 × 844 | 720 × 450 | 1 440 × 900 |
| --------------------- | ------------------------------------------------------------------ | --------- | --------- | --------- | ----------- |
| 1. Foyer              | Happy DOM, clic sur Plus ou menu latéral, puis sélection           | OK        | OK        | OK        | OK          |
| 2. Vue d’ensemble     | Happy DOM, lecture des styles et liens                             | OK        | OK        | OK        | OK          |
| 3. Comptes et détail  | Happy DOM, navigation et lecture des valeurs                       | OK        | OK        | OK        | OK          |
| 4. Transactions       | Happy DOM, lien filtré, liste, détail et retour                    | OK        | OK        | OK        | OK          |
| 5. Import CSV         | Happy DOM, fichier, sélection, changement de largeur et soumission | OK        | OK        | OK        | OK          |
| 6. Rapport et sources | Happy DOM, styles du graphique et navigation par la liste          | OK        | OK        | OK        | OK          |

| Écran et étape | Dimensions et interaction                                                           | Résultat dans Happy DOM                                       |
| -------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 7. Filtres     | 1 440 → 320 → 1 440, saisie, fermeture et validation                                | OK, brouillon, requête et focus                               |
| 8. Solde       | 390 × 844 → 844 × 390, champ actif, zone visible simulée de 180 px décalée de 34 px | OK, saisie, défilement demandé, annulation et retour du focus |
| 9. Rapport     | 1 440 → 390, lien du Sankey puis retour navigateur simulé                           | OK, focus sur la ligne de même destination                    |
| 10. Menu Plus  | 390 px, avec ou sans élargissement à 1 440 px, activation puis Échap                | OK, focus sur Plus ou sur le menu du foyer                    |

Relancer avec `yarn test test/nuxt/responsive.spec.ts test/nuxt/transactions-browsing.spec.ts test/nuxt/csv-preview.spec.ts`. Les tests ne mesurent ni la géométrie des éléments ni le défilement réel.

## Reproduction

Reprendre les étapes de création et d’import du [parcours MVP](../test/e2e/journey.mjs) dans un foyer fictif en EUR au nom long. Pour ces essais, utiliser un seul compte courant actif nommé `Checking` répété douze fois sans espace. Préparer une catégorie de dépense pour les filtres et importer une dépense sans catégorie du mois courant avec un libellé de 500 caractères et un solde final de `-9876543210.12`. Réserver les captures aux données fictives.

1. Ouvrir le menu du foyer ou « Plus », changer de foyer et sélectionner le même foyer. Lire le nom complet et vérifier la présence de la navigation adaptée.
2. Sur l’accueil, lire le nom du compte et son montant. Vérifier que le découvert apparaît en valeur absolue dans « Dettes », avec des actifs nuls et un patrimoine net négatif. Contrôler les liens vers les comptes, le rapport et les totaux de revenus et dépenses. Les tests vérifient leur hauteur minimale déclarée de 44 px.
3. Suivre « Comptes », ouvrir le compte, lire son solde et l’opération récente. Le nom, le libellé et le montant doivent pouvoir passer sur plusieurs lignes.
4. Suivre le lien vers les transactions du compte. Ouvrir la dépense dont le libellé est `Store` répété 100 fois sans espace. À 320 px, contrôler la largeur de la page après chargement du détail. Vérifier que le titre et le nom du compte passent à la ligne et que le signe et le montant restent lisibles. Revenir à la liste et ouvrir l’import. Essayer aussi l’entrée depuis le détail du compte pour contrôler sa présélection.
5. Choisir le compte et un fichier UTF-8 comme celui ci-dessous. Sélectionner le point-virgule, les dates jour/mois/année et la virgule décimale. Associer les trois en-têtes, cocher uniquement la ligne 2, filtrer sur « Sélectionnées » et choisir « Dépense ». Passer en paysage, choisir « Paiement », revenir en portrait, vérifier le récapitulatif et confirmer. La confirmation doit renvoyer le texte et le format de l’aperçu avec le nom du fichier et la seule ligne 2 (`expense`, `standard`). Les tests couvrent également un libellé de 500 caractères et un montant à quatre décimales.

   ```csv
   Booking;Description;Amount
   10/01/2026;Store;-9876543,1234
   11/01/2026;Deposit;120,00
   ```

6. Revenir à l’accueil et ouvrir le rapport d’un mois contenant des flux positifs par catégorie. À partir de 1 024 px le Sankey complète les listes. En dessous, contrôler les barres et ouvrir une ligne. Vérifier les bornes du mois, la nature et la catégorie ou `uncategorized=true` dans Transactions.
7. Sur ordinateur, rechercher `Store`, choisir compte, nature, catégorie et date personnalisée sans appliquer. Réduire la largeur, ouvrir « Filtres », modifier la nature, fermer et rouvrir. Retrouver les choix initiaux. Élargir avant de valider, puis contrôler la requête et le focus sur le premier filtre visible.
8. Ouvrir la mise à jour du solde, saisir `-9876543,12` et tourner l’appareil sans quitter le champ. Avec le clavier ouvert, parcourir le dialogue jusqu’aux deux actions. Annuler et vérifier le retour du focus au déclencheur.
9. Ouvrir les sources depuis un nœud du Sankey, réduire la fenêtre et revenir au rapport. Après restauration de la position de défilement, retrouver la même catégorie dans la liste avec le focus visible.
10. À 390 px, atteindre « Plus » avec Tab, ouvrir avec Entrée et fermer avec Échap. Vérifier le retour du focus sur « Plus ». Rouvrir, élargir à 1 440 px avant de fermer avec Échap, puis vérifier que le focus est visible sur le bouton du foyer et qu’Entrée ouvre son menu.

## Mesures Chromium sur la PR

Après approbation, le testeur exécute `tester-pr --scenario responsive` et publie les résultats dans un rapport séparé sur la PR. Les mesures sont en attente. Pour chaque écran, indiquer la version de Chromium, le thème, les dimensions observées, le mode d’interaction, les mesures et le résultat. Signaler les étapes non exécutées.

| Étapes | Largeurs en pixels CSS          | Interaction              | Contrôle principal                                              |
| ------ | ------------------------------- | ------------------------ | --------------------------------------------------------------- |
| 1 à 6  | 320 et 390 en émulation mobile  | Tactile simulé, clavier  | Navigation, valeurs, actions, confirmation CSV et sources       |
| 1 à 6  | 1 440 à 100 % puis zoom à 200 % | Souris et clavier        | Recomposition, valeurs, actions et passage du Sankey aux listes |
| 7      | 1 440 → 320 → 1 440             | Clavier, clic            | Brouillon de filtres, annulation et validation                  |
| 8      | 390 × 844 → 844 × 390           | Saisie, rotation simulée | Solde, champ actif et accès aux deux actions                    |
| 9      | 1 440 → 390                     | Clic, retour navigateur  | Position et focus sur la ligne source                           |
| 10     | 390 puis 390 → 1 440            | Tab, Entrée, Échap       | Focus sur Plus puis sur le bouton du foyer                      |

Répéter dans les thèmes clair et sombre. Pour le zoom, partir de 1 440 × 900 et régler le zoom de page du navigateur à 200 %. Consigner séparément toute simulation par réduction de la fenêtre ou du champ visible.

À chaque étape, comparer `document.documentElement.scrollWidth` à `document.documentElement.clientWidth`. La largeur de défilement ne doit pas dépasser la largeur visible. Inspecter le rectangle de chaque action isolée ou de son libellé cliquable avec `getBoundingClientRect()` et contrôler les deux dimensions de 44 px minimum. Vérifier visuellement les grands nombres, le focus au-dessus de la barre fixe et l’accès à la validation et à l’annulation par défilement vertical, clavier ouvert.

## Essais sur appareils physiques

Aucun essai sur matériel réel n’a été réalisé lors du codage. Pour compléter l’émulation, reprendre les étapes 1 à 6 et 8 sur iPhone avec Safari et sur Android avec Chrome. Relever le modèle, la version du navigateur, les dimensions CSS avant et après rotation et le résultat au toucher avec le clavier virtuel du système ouvert. Vérifier que la saisie reste intacte et que les actions sont accessibles sans refermer le clavier.

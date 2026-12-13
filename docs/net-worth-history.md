# Évolution du patrimoine

[Ouvrir la maquette interactive](wireframes/net-worth-history.html) · [Vue d’ensemble](overview.md) · [Règles communes](cross-cutting-rules.md)

## Parcours

Le lien « Voir l’évolution » sous le patrimoine net de la vue d’ensemble ouvre `/net-worth/history`. La page reprend le cadre habituel du foyer actif. Le retour « Vue d’ensemble » replace le focus sur le lien de départ. Conserver les autres accès de la page, notamment la composition des comptes. Aucun nouvel élément dans la navigation principale.

La maquette s’ouvre sur le détail. Le lien de retour montre le point d’entrée. Les montants fictifs et la date du 30 juin 2026 permettent de comparer les variantes hors ligne. Le sélecteur au bas de la maquette sert à simuler les états, il est réservé au prototype.

- **6 mois** par défaut. Du premier jour du cinquième mois précédent à aujourd’hui, granularité `month`. Afficher la date réellement retournée pour chaque point, y compris le dernier mois en cours.
- **7 jours**. D’aujourd’hui moins six jours civils à aujourd’hui inclus, granularité `day`. Calculer ces bornes dans le fuseau du foyer en tenant compte des changements d’heure.
- Afficher les bornes, le pas et le fuseau. Annoncer la période sélectionnée par `aria-pressed`. La dernière date est sélectionnée au chargement, même si sa valeur est inconnue. Conserver le choix pendant une reprise.

## Courbe avec Apache ECharts

Appliquer l’[ADR-0005](adr/0005-use-apache-echarts.md) dès ce parcours. La maquette HTML illustre le comportement hors ligne. Dans l’application, utiliser une primitive de courbe réutilisable avec `vue-echarts` et les imports modulaires d’`echarts`, chargée à la demande avec le moteur SVG. Le Sankey du rapport mensuel reste inchangé.

Conserver une position sur l’axe des dates pour chaque point. Transmettre `null` pour une valeur inconnue et régler `connectNulls: false`. Un zéro connu apparaît sur la ligne zéro. Garder les points isolés visibles. Synchroniser le repère du graphique, le curseur accessible, l’infobulle et le tableau à partir de la même date. Les infobulles reprennent les chaînes d’origine formatées dans la devise du foyer.

## Lecture et accès aux données

Appeler `GET /api/households/{household_id}/net-worth/history?dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD&granularity=day` via le proxy Nuxt, avec `month` pour la période mensuelle. L’API utilise le préfixe `/v1`. Les plafonds de 366 jours ou 120 mois touchés sont des maxima inclusifs. Le chemin de la page reste indépendant du foyer. À chaque changement de période ou de foyer, invalider les lectures obsolètes et effacer les anciens montants.

Lire `dateFrom`, `dateTo`, `granularity`, `currency`, `timezone`, `complete` et les `points` dans leur ordre d’origine. Utiliser les chaînes exactes `assets`, `liabilities` et `netWorth` avec le format monétaire local, deux décimales au minimum en EUR et jusqu’à quatre décimales significatives après la virgule. Aucun calcul de solde ni conversion des montants en nombres flottants. Pour le tracé seul, utiliser une échelle en entiers de précision arbitraire et convertir les coordonnées une fois bornées.

- Afficher une courbe du net avec une ligne zéro et un repère de sélection. Interrompre le tracé à chaque valeur inconnue. Signaler les points isolés. Ne jamais prolonger une valeur ou interpoler.
- Date, net, actifs et dettes restent lisibles ensemble. Le curseur « Date consultée » accepte les flèches et les touches Début et Fin, avec la date localisée dans `aria-valuetext`. Prévoir aussi des boutons précédent et suivant avec des cibles de 44 px. Le tableau « Détail par date » reste consultable indépendamment du graphique. Sur mobile, replier les cellules en lignes libellées avec les mêmes en-têtes accessibles.
- Quand `complete` vaut `false`, expliquer les dates manquantes. Pour chaque point avec `missingAccountCount > 0`, indiquer le nombre de comptes concernés et « Indisponible » pour les trois valeurs nulles. Si toute la période est inconnue, conserver les dates et proposer de changer de période. Une série de zéros est une série renseignée. Si `points` est vide, proposer l’autre période sans curseur ni tracé.
- Au chargement, annoncer l’attente. En cas d’échec, afficher une alerte traduite selon `code` ou `type` et le bouton « Réessayer ». Restaurer le focus après la reprise. Respecter les deux thèmes et les traductions du client.

## Vérification de l’intégration graphique

Vérifier le rendu SVG dans la figure et l’absence de chargement global d’ECharts sur une page sans graphique. Tester l’ouverture directe sous Nuxt, le redimensionnement et le changement de thème en conservant la date active. Avec une valeur à quatre décimales, comparer l’infobulle, le récapitulatif et le tableau à la même réponse API. Vérifier une interruption entre deux valeurs connues et un zéro réel dans un test de composant.

## Scénario de recette

Le scénario navigateur `net-worth-history` utilise le foyer temporaire en EUR, fuseau Europe/Paris. Ses repères de lecture sont communs aux deux thèmes. Conserver les libellés accessibles en français pour cette locale.

1. Depuis la vue d’ensemble, ouvrir le lien au clavier. Retarder la réponse puis simuler une panne HTTP 503. Vérifier `role="status"` et `data-testid="wealth-loading"` pendant la lecture, puis l’alerte et la reprise.
2. Comparer les six lignes mensuelles à la réponse API. Le tableau comporte une ligne `tbody tr[data-date]` par date ISO. Chaque montant seul, devise comprise, est identifié par `data-amount` valant `assets`, `liabilities` ou `netWorth`. L’explication de la série incomplète porte `data-testid="history-incomplete"`. Le graphique est un SVG dans une figure.
3. Passer à sept jours. Deux comptes ouverts quatre jours avant aujourd’hui rendent les deux premières dates inconnues. L’épargne de 1 000,1234 € et l’emprunt de 1 200,00 € donnent un net de −199,8766 €. Le revenu de 400,00 € porte le net à 200,1234 € le lendemain. Comparer chaque cellule à la réponse.
4. Parcourir ces quatre dates avec le curseur. Le récapitulatif `data-testid="history-selection"` expose la date ISO par `data-date` et les trois mêmes repères de montant. Vérifier que les inconnues ne deviennent jamais zéro.
5. En thème sombre à 390 px, consulter les sept lignes sans débordement horizontal. Passer à un foyer sans compte. Vérifier les zéros connus sans message d’incomplétude.

Compléter par des tests ciblés de composant pour une série entièrement inconnue, une série sans point, un point isolé entre deux trous, une réponse tardive de l’ancien foyer et un changement d’heure. Vérifier visuellement les ruptures du tracé et le focus à 320 px dans les deux thèmes.

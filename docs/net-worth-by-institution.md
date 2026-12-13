# Patrimoine par établissement

[Ouvrir la maquette interactive](wireframes/net-worth-by-institution.html) · [Vue d’ensemble](overview.md) · [Règles communes](cross-cutting-rules.md)

## Parcours proposé

Ajouter « Par établissement » dans le bloc de composition du patrimoine de la vue d’ensemble en conservant « Voir les comptes » et les regroupements actuels par rôle. Le lien ouvre `/net-worth/by-institution`. Cette vue complète le catalogue de gestion des établissements, accessible séparément. Préserver les autres liens du tableau de bord.

La maquette s’ouvre sur le détail. « Vue d’ensemble » permet d’essayer l’entrée du parcours. Les comptes et établissements sont fictifs. Le sélecteur de simulation au bas de la page et la fiche abrégée du compte sont réservés au prototype.

1. Lire le patrimoine net, les actifs et les dettes de chaque groupe, même replié. Ouvrir le premier groupe par défaut. Les boutons des groupes sont indépendants, accessibles par Entrée et Espace, avec `aria-expanded` et `aria-controls`. « Tout déplier » devient « Tout replier » lorsque tous les groupes sont ouverts.
2. Chaque compte affiche son nom, son type traduit, son solde et sa contribution signée. Expliquer qu’un emprunt peut avoir un solde positif et diminuer le patrimoine. Garder les signes lisibles sans dépendre de la couleur. Sur mobile, empiler les valeurs avec leur libellé et conserver une cible d’au moins 44 px.
3. Le lien d’un compte ouvre la fiche existante `/accounts/{accountId}`. Au retour navigateur, restaurer les groupes dépliés, la position et le focus sur le lien du compte. Si le compte a disparu, replacer le focus sur son groupe ou le titre de la page. « Vue d’ensemble » retrouve le point d’entrée.
4. Isoler cet état par foyer et par entrée d’historique. Au changement de foyer, effacer anciens groupes et sélection avant toute nouvelle lecture. Ignorer les réponses tardives. Les URL de page restent indépendantes du foyer.

## Données et états

Lire `GET /api/households/{household_id}/net-worth/by-institution` et le catalogue global `GET /api/institutions` via le proxy Nuxt. L’API utilise le préfixe `/v1`. Associer `groups[].institutionId` au champ `id` du catalogue pour obtenir `name`. Un identifiant nul désigne « Sans établissement ». Si un identifiant non nul est inconnu, conserver le groupe distinct et signaler le nom indisponible.

- Conserver l’ordre API des groupes, UUID croissants puis groupe sans établissement. Conserver les comptes actifs triés par nom puis identifiant. Inclure les soldes nuls. Respecter `currency` et les chaînes décimales exactes, avec deux à quatre décimales en EUR. Utiliser directement `assets`, `liabilities` et `netWorth` de chaque groupe. Aucun cumul dans le navigateur.
- Pour chaque compte, utiliser `id`, `name`, `kind`, `calculatedBalance` pour le solde brut et `economicBalance` pour la contribution. Ne déduire aucun signe du type de compte. Ne convertir aucun montant en nombre flottant.
- Tant que les lectures sont en cours, annoncer le chargement. Si l’une échoue, proposer une alerte traduite selon `code` ou `type` et « Réessayer ». Ne pas confondre une erreur de catalogue et une absence d’établissement. Pour `groups: []`, afficher « Aucun compte actif » et un accès aux comptes. Préserver les deux thèmes et les traductions.

## Scénario de recette

Le scénario navigateur `net-worth-by-institution` prépare deux entrées de catalogue avec l’outil d’administration dans une base jetable. Les libellés accessibles ci-dessous correspondent au français.

1. Ouvrir le lien depuis la vue d’ensemble au clavier. Retarder la lecture puis simuler une réponse 503. Vérifier `role="status"` et `data-testid="wealth-loading"`, puis l’alerte et la reprise.
2. Vérifier trois sections `data-testid="institution-group"`. Le nom accessible du bouton de chaque section contient le nom du groupe. Les montants, devise incluse, sont isolés dans des éléments `data-amount` valant `assets`, `liabilities` ou `netWorth` dans le bouton. Comparer les trois valeurs de chaque groupe à la réponse API sans imposer l’ordre alphabétique des banques.
3. Contrôler chaque lien de compte, son nom et ses deux valeurs isolées par `data-amount="calculatedBalance"` et `data-amount="economicBalance"`. Canal Bank réunit une épargne de 1 000,1234 € et un prêt de 1 500,50 €, soit −500,3766 € nets. Park Bank réunit un découvert de 20,25 € et une réserve de 250,00 €, soit 229,75 € nets. « Sans établissement » contient le compte initial à zéro et un compte à 15,00 €.
4. Tout ouvrir, consulter le prêt, puis utiliser le retour navigateur. Vérifier le focus sur le lien d’origine et les trois groupes ouverts. Replier un groupe au clavier, puis vérifier les montants et le repli tactile à 390 px en thème sombre.
5. Basculer vers le foyer vide. Vérifier « Aucun compte actif », la disparition des sections et celle du lien du prêt.

Compléter par des tests ciblés sur une panne du catalogue, un identifiant inconnu, un compte archivé, une carte créditrice, deux comptes homonymes, un ancien foyer qui répond tardivement et la disparition du compte au retour. Vérifier le défilement restauré, les libellés longs et le focus visible à 320 px dans les deux thèmes.

À 320 × 640 px, ouvrir au clavier le dernier compte d’un établissement qui en contient au moins neuf. Le renommer pour qu’il passe en tête du même groupe, puis revenir avec le navigateur. Après la transition et le chargement, vérifier que le lien renommé a le focus et reste visible au-dessus de la barre mobile. Répéter en déplaçant le compte en fin de liste, puis sans modifier son nom pour vérifier que la position est conservée lorsque le lien reste visible.

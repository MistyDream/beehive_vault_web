# Catalogue des fonctionnalités du client Web

À la révision Web `9e02d8f`, le client permet de suivre le patrimoine du foyer et de retrouver les opérations qui expliquent ses flux. La [feuille de route](roadmap.md) donne les révisions comparées, les preuves par étape et les conditions de livraison.

## Lire les statuts

- **Prévu** désigne un besoin retenu dont le parcours reste à définir. **Conçu** indique que le parcours et ses états sont décrits. Une maquette peut illustrer cette conception.
- **En développement** signale une implémentation partielle. **Intégré** signifie que l’écran ou le comportement existe dans le client et utilise le contrat indiqué. Une route API seule ne suffit pas.
- **Disponible avec l’API réelle** suppose aussi un essai d’intégration concluant. **Validé en usage réel** demande un bilan de l’utilisation régulière sur un cycle mensuel complet avec des données représentatives. La **livraison** du MVP fait l’objet d’une décision distincte.
- **Différé** désigne une fonctionnalité exclue du premier MVP Web. La version historique des portefeuilles d’investissement reste accessible sous le tag `v0.1.0`.

## Intégré au client

### Navigation, foyer et accès à l’API

- Navigation sur ordinateur et mobile, thèmes clair et sombre avec choix local, interface en français et en anglais.
- [Foyer actif](active-household.md) avec création, sélection, mémorisation locale et changement de foyer. Le client vérifie le dernier choix dans la liste des foyers au démarrage. Les URL de page restent indépendantes du foyer.
- Le [client HTTP](../src/plugins/api.ts) utilise le préfixe `/api` sur la même origine. Le [proxy Nuxt](../server/api/%5B...path%5D.ts) relaie les requêtes vers la version 1 de l’API. Les routes ci-dessous sont celles de l’API. Les erreurs métier suivent les Problem Details RFC 9457, avec `type`, `code` et les erreurs de champ. Les montants restent des chaînes décimales exactes.

### Vue d’ensemble et patrimoine

- **[Vue d’ensemble](overview.md).** Le résumé actuel (`GET /v1/households/{household_id}/summary`) fournit `assets`, `liabilities`, `netWorth` et `currency`. L’accueil présente aussi les comptes par rôle, les flux du mois courant et les principales catégories de dépenses. Le choix du mois appartient au rapport dédié.
- **[Historique](net-worth-history.md).** « Voir l’évolution » ouvre `/net-worth/history`. La courbe interactive et le tableau présentent six mois ou sept jours. Le client demande `GET /v1/households/{household_id}/net-worth/history` avec `dateFrom`, `dateTo` et `granularity` (`month` ou `day`). Si `complete` vaut `false`, les dates de `points` avec `missingAccountCount` positif conservent leurs montants `null`. La courbe s’interrompt à ces dates et conserve les vrais zéros.
- **[Répartition par établissement](net-worth-by-institution.md).** « Par établissement » ouvre `/net-worth/by-institution`. La lecture `GET /v1/households/{household_id}/net-worth/by-institution` fournit `currency` et `groups`. Chaque groupe présente ses actifs, ses dettes et son patrimoine net. Le nom vient du catalogue via `institutionId`. La valeur `null` désigne « Sans établissement ». Déplier le groupe révèle les comptes actifs (`accounts`), même à solde nul. Chaque ligne affiche le solde brut (`calculatedBalance`), la contribution signée (`economicBalance`) et un lien vers la fiche du compte.

### Référentiels et comptes

- **Établissements.** Le menu du foyer et « Plus » ouvrent le catalogue global en lecture seule (`GET /v1/institutions`, champs `id` et `name`). Le rattachement d’un compte est facultatif. Aucune création libre d’établissement.
- **Catégories.** Les mêmes menus permettent de consulter, créer, renommer et archiver les catégories du foyer. Leur nature (`kind`) est immuable. Les catégories archivées restent visibles dans l’historique.
- **[Comptes](accounts.md).** Liste groupée avec sous-totaux fournis par l’API, création avec solde initial dans la devise du foyer, détail, opérations récentes et modification. L’archivage exige un solde calculé nul. Les comptes archivés ont leur propre liste et restent consultables. La restauration invite à vérifier le solde.
- **Rapprochements.** Depuis la fiche d’un compte actif, ajouter un solde daté après le dernier, sans date future. Depuis l’historique, corriger `amount`, `balanceDate` ou les deux via `PATCH /v1/households/{household_id}/accounts/{account_id}/balances/{balance_id}`. La source est conservée. La date peut changer le dernier rapprochement, sans être future ni déjà utilisée. [La correction est testée en simulation](../test/nuxt/account-detail-page.spec.ts) et reste à valider avec l’API réelle en phase 8.

### Transactions et transferts

- **[Consultation](transactions.md).** Chronologie consolidée, recherche, filtres par période, compte, nature et catégorie, détail dédié et retour à la liste. La pagination progressive utilise `page`, `limit` et `total`. Chaque transfert apparaît une seule fois.
- **Revenus et dépenses.** Création et modification manuelles avec compte, date, libellé, catégorie facultative et note. L’utilisateur précise le montant nominal positif (`amount`) et l’effet (`standard` ou `reversal`). L’API fournit `economicAmount` et `accountAmount`. Après import, seules la nature, la catégorie et la note restent modifiables.
- **Transferts.** Création, consultation et modification des mouvements source et destination, avec dates, libellés et notes propres. Le client passe par les [routes de transfert](../src/composables/useTransactionApi.ts). L’API traite les deux mouvements de façon atomique à la création, à la modification et à la suppression.
- **Suppression.** Confirmation individuelle depuis le détail, suppression logique sans restauration ni action en masse. Une transaction supprimée sort des rapports de flux. Sa suppression ne change le solde actuel que si la transaction est strictement postérieure au dernier rapprochement, qui couvre toute sa journée.

### Import CSV

Le [parcours de conception](csv-import.md) a été validé le 11 novembre 2026 avec clarification du vocabulaire des mouvements. L’[écran intégré](../src/components/transactions/CsvImportScreen.vue) s’ouvre depuis Transactions ou depuis un compte actif présélectionné.

1. **Aperçu sans écriture.** `POST /v1/households/{household_id}/accounts/{account_id}/imports/csv/preview` reçoit le texte UTF-8 `csv` et le `format`. Les lignes `valid` affichent le montant du fichier (`signedAmount`). Les lignes `rejected` indiquent leurs erreurs et restent exclues de la sélection.
2. **Confirmation explicite.** Après récapitulatif, `POST /v1/households/{household_id}/accounts/{account_id}/imports/csv/confirm` reçoit les mêmes `csv` et `format`, le `fileName` et les `rows` sélectionnées. Chaque ligne précise `line`, `nature` et `effect`. Aucun choix ne se déduit du signe. L’API revalide l’ensemble avant écriture atomique, sans catégorie ni transfert.
3. **Résultat par ligne.** La réponse contient `accountId` et `rows` avec `line`, `status` et `transactionId`. L’écran distingue `imported` de `duplicate` et propose les transactions du compte. En cas de réponse incertaine, réessayer à l’identique. La déduplication porte sur le même compte, le texte exact et la première ligne physique de l’enregistrement, même après suppression logique. Des fichiers différents peuvent se recouvrir.

### Rapport mensuel et sources

Le [rapport mensuel](monthly-report.md) utilise `GET /v1/households/{household_id}/monthly-flows/{month}` pour un mois civil (`YYYY-MM`), sans mois futur ni comparaison temporelle. Il affiche revenus, dépenses, flux net, nombres d’opérations et ventilation par catégorie. Les transferts et les opérations supprimées sont exclus des totaux. Les listes à barres servent aussi de repli quand une correction négative empêche le Sankey sur ordinateur.

Les revenus, les dépenses et chaque catégorie ouvrent Transactions avec `dateFrom`, `dateTo` et `nature`. Une catégorie ajoute `categoryId` ou `uncategorized=true` pour « Non catégorisé ». Le lien vers toutes les opérations du mois transmet seulement les dates. Le flux net reste un indicateur sans lien.

## Conçu — session

La [maquette de session](session.md) de Web #25 simule connexion, reprise, expiration et déconnexion. Les [tests de la maquette](../test/unit/session-wireframe.spec.ts) portent sur le prototype hors ligne. Le [contrat de session proposé dans API #15](https://github.com/MistyDream/beehive_vault_api/blob/22abf93a8bbe29df2b1dc99e5adc9316dbd9d41f/docs/client-contracts.md#authentification-et-accès-aux-foyers) n’est pas implémenté.

Aujourd’hui, `GET /v1/households` retourne tous les foyers de l’installation. L’usage reste local et individuel. L’authentification et le contrôle d’accès aux foyers sont requis côté API et Web **avant tout accès partagé**.

## Validation du MVP en cours

Les [règles communes](cross-cutting-rules.md) guident les états de chargement, de vide, d’erreur et de succès. Les [contrôles sous Happy DOM](responsive-verification.md) ont réussi en simulation. Le [scénario navigateur](../test/e2e/journey.mjs) est automatisé.

La [phase 8](roadmap.md#phase-8--validation-du-mvp) reste ouverte. Le bilan du cycle mensuel doit notamment couvrir les imports CSV, les rapprochements et le rapport mensuel. Avant de décider de la livraison, il faut aussi compléter les contrôles automatisés par les rapports navigateur, les essais sur appareils physiques et les vérifications d’accessibilité (cible WCAG 2.2 AA). Le propriétaire testera personnellement le produit avant tout déploiement sur un serveur.

## Différées après le MVP

- synchronisation bancaire ;
- budgets, objectifs et opérations récurrentes ;
- suivi détaillé des investissements et des titres ;
- multidevise ;
- partage familial, invitations et permissions ;
- pièces jointes, justificatifs et tags ;
- restauration des transactions supprimées ;
- analyses financières avancées.

Cette liste ne fixe aucun ordre de priorité. Le choix attendra le bilan du cycle mensuel et tiendra compte des difficultés rencontrées.

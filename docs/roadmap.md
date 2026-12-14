# Feuille de route du client web

La feuille de route suit des tranches verticales. La conception précède
l'implémentation afin que les parcours et la hiérarchie de l'information ne
soient pas dictés par les composants historiques.

## État actuel

Sur `reboot/web-foundation`, les parcours des phases 2 à 7 sont intégrés au client. Les derniers écrans ajoutés sont l’historique du patrimoine et sa répartition par établissement. **La phase 8 reste ouverte** pour vérifier les parcours en conditions réelles et décider de la livraison du MVP.

Ce bilan compare le Web `9e02d8f` du 13 décembre 2026 aux [routes](https://github.com/MistyDream/beehive_vault_api/blob/22abf93a8bbe29df2b1dc99e5adc9316dbd9d41f/docs/api.md) et [contrats client](https://github.com/MistyDream/beehive_vault_api/blob/22abf93a8bbe29df2b1dc99e5adc9316dbd9d41f/docs/client-contracts.md) de l’API `22abf93`. Le [catalogue Web](features.md) détaille les fonctions et leurs limites.

- ✅ indique une étape réalisée dans son périmètre, qu’il s’agisse de conception (phase 0), de contrats API (phase 1) ou d’implémentation Web (phases 2 à 7).
- 🚧 indique une vérification partielle. Les tests automatisés ne suffisent à établir ni la validation en usage réel ni la livraison.
- ⬜ indique une validation ou une décision encore attendue.

## Phase 0 — Conception ✅

### 0.1 — Audit de la version `0.1.0` ✅

- inventorier les parcours, composants et dépendances historiques ;
- distinguer le socle générique du domaine des portefeuilles d'investissement ;
- identifier les acquis d'accessibilité et de responsive design à préserver.

### 0.2 — Fondation de la reconstruction ✅

- confirmer Nuxt, Vue, TypeScript et l'internationalisation ;
- définir la stratégie de proxy et de versionnement de l'API ;
- documenter les contraintes du nouveau domaine financier ;
- établir la feuille de route de la reconstruction.

### 0.3 — Navigation et vue d'ensemble ✅

- définir l'architecture de la navigation sur ordinateur et mobile ;
- hiérarchiser le patrimoine, les comptes et les flux du mois courant ;
- exclure les transactions récentes et le choix du mois de la vue d'ensemble ;
- valider les wireframes fonctionnels sur ordinateur et mobile.

### 0.4 — Direction visuelle ✅

- adopter une identité chaleureuse et précise ;
- définir les thèmes clair et sombre ;
- choisir la palette, la typographie, les surfaces et les arrondis ;
- définir la densité et l'usage du motif alvéolaire ;
- valider la vue d'ensemble dans les deux thèmes et formats.

### 0.5 — Audit des composants génériques ✅

- classer les composants historiques à conserver, adapter, remplacer ou supprimer ;
- identifier les primitives nécessaires au nouveau design system ;
- vérifier leur accessibilité et leur comportement responsive ;
- définir l'ordre de migration des composants retenus.

Les décisions détaillées sont consignées dans l'[audit des composants génériques](component-audit.md).

### 0.6 — Parcours et états restants ✅

#### 0.6.1 — Foyer actif ✅

- concevoir la création, la sélection et la persistance du foyer actif ;
- traiter le démarrage avec zéro, un ou plusieurs foyers ;
- valider le [wireframe ordinateur et mobile](active-household.md).

#### 0.6.2 — Comptes ✅

- documenter la [liste, le détail et les formulaires](accounts.md) ;
- valider provisoirement les wireframes de la liste, du détail, de la création et du rapprochement sur ordinateur et mobile ;
- définir le rapprochement, l'archivage et les établissements référencés ;
- identifier les prérequis API nécessaires à l'implémentation.

#### 0.6.3 — Transactions ✅

- concevoir et documenter la [liste, le détail et les formulaires](transactions.md) ;
- distinguer les revenus, dépenses et transferts ;
- préserver le contexte pendant la consultation et la modification ;
- valider provisoirement les wireframes sur ordinateur et mobile ;
- identifier les prérequis API nécessaires à l'implémentation.

#### 0.6.4 — Rapport mensuel ✅

- concevoir et documenter le [rapport mensuel](monthly-report.md) ;
- valider provisoirement le Sankey sur ordinateur et les listes à barres sur mobile ;
- représenter les transactions non catégorisées ;
- permettre de remonter aux transactions sources.

#### 0.6.5 — Règles transversales ✅

- documenter les [états de chargement, vide, erreur et succès](cross-cutting-rules.md) ;
- définir les règles de contenu et de formatage financier ;
- viser WCAG 2.2 AA sur les parcours du MVP.

**Résultat attendu :** le client dispose d'une architecture de l'information, d'une direction visuelle et de parcours suffisamment définis pour commencer la reconstruction sans dépendre du domaine historique.

## Phase 1 — Prérequis API ✅

### 1.1 — Liste des foyers ✅

- ajouter la route permettant de retrouver les foyers existants ;
- définir le contrat nécessaire au premier lancement et à la sélection du foyer.

### 1.2 — Erreurs RFC 9457 ✅

- migrer les erreurs consommées par le client vers les Problem Details ;
- stabiliser les types, codes et champs exploitables par l'interface.

### 1.3 — Contrats consommés par le client ✅

- confirmer les routes et représentations nécessaires aux premiers parcours ;
- documenter les éventuels écarts entre les besoins web et l'API existante ;
- catalogue global d'établissements : ✅ implémenté ;
- validation et correction des soldes : ✅ implémentées ;
- cycle de vie et sous-totaux des comptes : ✅ implémentés ;
- consolider les opérations, leurs montants et leur pagination avec `total` : ✅ implémenté.

**Résultat attendu :** le client peut retrouver un foyer, traiter les erreurs
et construire les premiers parcours Comptes et Transactions à partir de
contrats stables.

## Phase 2 — Fondation technique ✅

### 2.1 — Nettoyage du domaine historique ✅

- retirer les pages et composants propres aux portefeuilles d'investissement ;
- conserver uniquement les fondations génériques validées par l'audit.

### 2.2 — Accès à l'API ✅

- configurer le proxy serveur Nuxt ;
- masquer la version de l'API au navigateur ;
- introduire les types du socle financier ;
- préserver les montants décimaux de bout en bout.

### 2.3 — Socle d'interface ✅

- adapter les tokens aux thèmes validés ;
- mettre en place la nouvelle structure de navigation ;
- migrer les premières primitives du design system ;
- mettre à niveau les scripts de vérification et les tests.

**Résultat attendu :** le client dispose d'un socle exécutable aligné avec la
nouvelle API et la direction visuelle.

## Phase 3 — Foyer actif ✅

### 3.1 — Premier lancement ✅

- créer un foyer lorsqu'il n'en existe aucun ;
- présenter les états de chargement, d'erreur et de reprise du parcours.

### 3.2 — Sélection du foyer ✅

- retrouver et sélectionner un foyer existant ;
- conserver le contexte actif ;
- permettre de changer de foyer depuis le menu prévu à cet effet.

**Résultat attendu :** l'utilisateur rejoint un foyer actif de façon fiable à
chaque ouverture de l'application.

## Phase 4 — Vue d'ensemble et patrimoine ✅

### 4.1 — Patrimoine actuel ✅

- afficher le patrimoine net ;
- distinguer les actifs et les dettes ;
- regrouper les comptes par rôle financier ;
- fournir les accès vers les comptes sources.

### 4.2 — Mois en cours ✅

- afficher les revenus, dépenses et flux net du mois courant ;
- présenter les principales catégories de dépenses ;
- fournir l'accès vers l'analyse mensuelle détaillée ;
- ne pas afficher d'action contextuelle tant qu'aucune règle métier ne permet
  d'identifier une intervention nécessaire.

### 4.3 — Historique du patrimoine ✅

Depuis « Voir l’évolution », la [page d’historique](../src/pages/net-worth/history.vue) ouvre `/net-worth/history`. Elle présente six mois par défaut ou sept jours dans le fuseau du foyer. La courbe et le tableau distinguent les dates sans valeur des zéros connus. Les [tests de l’historique](../test/nuxt/net-worth-history.spec.ts) couvrent notamment les interruptions de la courbe et le changement de foyer.

### 4.4 — Répartition par établissement ✅

Depuis « Par établissement », la [page de répartition](../src/pages/net-worth/by-institution.vue) ouvre `/net-worth/by-institution`. Elle présente les totaux actuels de chaque groupe et les comptes sources. Les [tests de répartition](../test/nuxt/net-worth-by-institution.spec.ts) couvrent le groupe sans établissement, les contributions signées et le retour depuis un compte.

Ces deux écrans consomment des [lectures API distinctes](../src/composables/useReportApi.ts), déjà intégrées. Le catalogue global des établissements sert à retrouver les noms.

La vue d’ensemble répond ainsi à la question « Où en suis-je aujourd’hui ? » et donne accès à l’évolution du patrimoine et aux comptes qui le composent.

## Phase 5 — Comptes et référentiels ✅

### 5.1 — Comptes et rapprochements ✅

- Lister les comptes par rôle, créer un compte avec son solde initial, le consulter et le modifier.
- Consulter les opérations récentes, le dernier rapprochement, le solde calculé et l’historique des soldes.
- Ajouter un rapprochement depuis la fiche et corriger le montant ou la date depuis l’historique. Les [tests du formulaire](../test/nuxt/account-balance-form.spec.ts) et de la [fiche](../test/nuxt/account-detail-page.spec.ts) couvrent la correction. Sa validation avec l’API réelle reste en 8.2.
- Archiver à solde calculé nul, consulter les comptes archivés séparément et les restaurer avec une invitation à vérifier le solde.

### 5.2 — Établissements et catégories ✅

Le menu du foyer et « Plus » donnent accès au [catalogue global en lecture seule](../test/nuxt/institutions-page.spec.ts) et aux [catégories du foyer](../test/nuxt/categories-page.spec.ts). L’utilisateur peut créer, renommer et archiver une catégorie en conservant sa nature et les références historiques.

## Phase 6 — Transactions ✅

### 6.1 — Consultation ✅

La [liste](../src/pages/transactions/index.vue) propose recherche, filtres et pagination progressive. Elle affiche une seule opération par transfert. Le détail s’ouvre sur une page dédiée avec retour à la liste filtrée.

### 6.2 — Transactions ordinaires ✅

Le [formulaire](../src/components/transactions/TransactionForm.vue) permet de créer et modifier les revenus et dépenses, de choisir leur effet et de traiter les erreurs de saisie. Les données bancaires d’une opération importée restent protégées.

### 6.3 — Transferts et suppressions ✅

La création et la modification d’un transfert portent sur ses deux mouvements. Depuis le détail, l’utilisateur confirme la suppression logique d’une transaction ou du transfert entier, sans restauration. Les [tests des transactions](../test/nuxt/transactions-browsing.spec.ts) couvrent ces parcours, les filtres et les retours à la liste.

### 6.4 — Import CSV ✅

La [conception du 11 novembre 2026](csv-import.md) a précédé l’[implémentation](../src/components/transactions/CsvImportScreen.vue). Les [tests CSV](../test/nuxt/csv-preview.spec.ts) couvrent séparément l’aperçu, la confirmation et le résultat.

1. **Aperçu** (Web #10). Choisir un compte actif, le fichier et le format, puis examiner les lignes valides et rejetées sans écriture.
2. **Confirmation** (Web #11). Sélectionner les lignes valides, préciser leur nature et leur effet, puis confirmer le récapitulatif. L’API revalide et enregistre la sélection de façon atomique.
3. **Résultat** (Web #11). Distinguer chaque ajout (`imported`) de chaque doublon (`duplicate`) et accéder aux transactions du compte. Une réponse manquante ou incomplète laisse le résultat incertain et permet de réessayer à l’identique.

## Phase 7 — Flux mensuels ✅

### 7.1 — Rapport mensuel ✅

Depuis la vue d’ensemble, le [rapport](../src/components/reports/MonthlyReportContent.vue) permet de changer de mois et de consulter revenus, dépenses, flux net et ventilation par catégorie. Les listes à barres incluent « Non catégorisé ». Le Sankey les complète sur grand écran lorsque les données le permettent.

### 7.2 — Transactions sources ✅

Les [tests du rapport](../test/nuxt/monthly-report.spec.ts) vérifient les liens des revenus, dépenses et catégories vers les transactions du mois, y compris le filtre `uncategorized=true`. Le lien vers toutes les opérations du mois conserve aussi les transferts. Le flux net n’a pas de liste distincte.

## Phase 8 — Validation du MVP

### 8.1 — Qualité des parcours 🚧

- **Parcours navigateur.** Le [scénario automatisé](../test/e2e/journey.mjs) utilise un [relevé fictif](../test/e2e/statement.csv), Chrome, Nuxt, l’API Rust et PostgreSQL. Il couvre la création du foyer et des comptes, les opérations, l’import, la catégorisation, les soldes et le rapport avec ses sources à 1 440 × 900 et 390 × 844. Le [guide](development.md) décrit les résultats attendus. Les deux écrans patrimoniaux ont leurs propres scénarios dans les fiches [historique](net-worth-history.md) et [répartition](net-worth-by-institution.md). Le dépôt ne fournit pas de bilan navigateur commun aux révisions comparées.
- **Responsive.** [WEB-27](https://github.com/MistyDream/beehive_vault_web/issues/27) consigne les [contrôles réussis sous Happy DOM](responsive-verification.md). Le document laisse les mesures Chromium à un rapport séparé et les essais sur appareils physiques à compléter. Distinguer zoom réel, émulation et essais tactiles sur iPhone et Android.
- **Accessibilité.** La cible reste [WCAG 2.2 AA](cross-cutting-rules.md). Avant de conclure, déterminer les écarts à corriger à partir des essais au clavier et au lecteur d’écran, du focus, des contrastes, du zoom et des cibles de 44 × 44 px dans les deux thèmes.

### 8.2 — Usage représentatif ⬜

Utiliser le client régulièrement pendant **un cycle mensuel complet** avec des données représentatives du foyer. Suivre les opérations courantes, importer les relevés CSV, rapprocher les comptes et vérifier le rapport mensuel en remontant aux transactions sources. Vérifier en particulier avec l’API réelle qu’une correction de date peut changer le dernier rapprochement et le solde calculé. Consigner les difficultés rencontrées pour décider des ajustements nécessaires.

### 8.3 — Décision de livraison ⬜

Pour décider de la livraison du MVP, examiner le bilan du cycle mensuel et les quatre éléments de recette suivants.

- Les résultats des contrôles automatisés.
- Les rapports navigateur précisant les révisions testées.
- Les résultats des essais sur appareils physiques.
- Le bilan des vérifications d’accessibilité.

Le propriétaire testera également le produit lui-même **avant tout déploiement sur un serveur**.

## Session — conception uniquement

[Web #25](https://github.com/MistyDream/beehive_vault_web/issues/25) décrit la [maquette de session](session.md) fondée sur la proposition API #15. La reconnexion ramène à la vue d’ensemble, chaque onglet garde son foyer et une déconnexion incertaine après rechargement exige une confirmation si la session subsiste. Ces choix de conception sont acquis.

L’API actuelle expose tous les foyers de l’installation. L’usage reste donc local et individuel. **Avant tout accès partagé**, intégrer l’authentification et le contrôle d’accès aux foyers côté API et Web.

## Après le MVP

L’ordre de priorité des [fonctionnalités différées](features.md#différées-après-le-mvp) reste ouvert jusqu’au bilan du cycle mensuel. Les difficultés observées pendant ce cycle guideront le choix des prochaines fonctionnalités.

## Suivi documentaire

[WEB-24](https://github.com/MistyDream/beehive_vault_web/issues/24) se termine à l’intégration de la PR Web. [API #18](https://github.com/MistyDream/beehive_vault_api/issues/18) suit séparément la mise à jour des statuts du tableau de bord et du catalogue d’établissements. Le bilan commun attend les deux intégrations.

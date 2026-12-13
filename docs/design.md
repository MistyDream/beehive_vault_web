# Chantier de conception

La reconstruction comprend une nouvelle passe de conception avant l'implémentation des parcours. Elle doit améliorer l'expérience sans perdre les acquis d'accessibilité, de responsive design et d'identité visuelle de la version `0.1.0`.

Les décisions prises pendant cette passe sont consignées dans la [direction visuelle](visual-direction.md).

## Objectifs

- rendre le patrimoine et les flux du mois compréhensibles dès l'accueil ;
- guider un premier utilisateur depuis la création du foyer jusqu'à sa première vue consolidée ;
- réduire la densité et la complexité des écrans de gestion ;
- permettre de remonter d'un total financier à ses comptes ou transactions sources ;
- conserver une expérience cohérente sur mobile et ordinateur ;
- viser WCAG 2.2 AA pour les parcours du MVP.

## Écrans à concevoir en priorité

1. [création ou sélection du foyer](active-household.md) — structure et wireframe validés ;
2. navigation générale et [vue d'ensemble](overview.md) — structure validée ;
3. [liste et détail des comptes](accounts.md) — structure et wireframes validés provisoirement ;
4. [liste, détail et formulaires des transactions](transactions.md) — structure et wireframes validés provisoirement ;
5. [rapport mensuel et accès aux transactions sources](monthly-report.md) — structure et wireframe validés provisoirement ;
6. gestion des catégories et établissements.

## Livrables attendus

- architecture de l'information ;
- parcours principaux et cas limites ;
- wireframes mobile et ordinateur ;
- hiérarchie visuelle du tableau de bord ;
- inventaire des composants conservés, adaptés, remplacés ou supprimés ;
- états de chargement, vide, erreur et succès ;
- règles de contenu, de formatage financier et d'accessibilité.

La structure de la vue d'ensemble et la [direction visuelle](visual-direction.md) sont validées. L'[audit des composants génériques](component-audit.md) définit le socle à préserver, les éléments à reconstruire et leur ordre de migration.
La structure et le wireframe du [foyer actif](active-household.md) sont également validés.
Les parcours des [comptes](accounts.md), des [transactions](transactions.md) et du [rapport mensuel](monthly-report.md) disposent également de wireframes validés provisoirement.
Les [règles transversales](cross-cutting-rules.md) harmonisent les états, le contenu financier, le responsive et l'accessibilité. La phase de conception fournit désormais un socle suffisant pour commencer la reconstruction ; les référentiels encore planifiés seront précisés avant leur tranche d'implémentation.

## Session — décisions de navigation

Les [parcours de session](session.md) et leur [maquette interactive](wireframes/session.html) décrivent la connexion, la reprise du foyer actif, l’expiration et la déconnexion selon la proposition API #15. Le propriétaire a tranché la destination après reconnexion, le choix du foyer par onglet et la confirmation de déconnexion après rechargement. Ces décisions précèdent l’implémentation.

## Import CSV — parcours validé

Le [parcours d’import CSV](csv-import.md) et sa [maquette interactive](wireframes/csv-import.html) couvrent le compte, le fichier, la configuration, la sélection, la confirmation et les reprises sur ordinateur et mobile. Le parcours et les autres choix ont été validés par l’utilisateur le 11 novembre 2026, avec une demande de clarification du vocabulaire du type de mouvement, désormais ajusté. Cette référence guide Web #10 et Web #11 ; les mots exacts de l’ajustement n’ont pas reçu d’approbation distincte avant présentation. Ce livrable n’implémente aucune fonctionnalité Web.

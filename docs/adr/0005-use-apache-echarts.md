# ADR-0005 — Utiliser Apache ECharts pour les nouveaux graphiques

- Statut : Accepté
- Date : 2026-12-13

## Contexte

L’[audit des composants](../component-audit.md) avait reporté le choix d’une bibliothèque commune. L’[historique du patrimoine](../net-worth-history.md) fournit le premier cas d’usage. La courbe doit représenter des valeurs négatives, des zéros connus et des dates sans valeur, tout en restant consultable au clavier et sur mobile.

Le [rapport mensuel](../monthly-report.md) dispose déjà d’un Sankey en SVG et d’une représentation accessible par listes. Son fonctionnement reste inchangé.

## Décision

Adopter [Apache ECharts](https://github.com/apache/echarts) avec [Vue ECharts](https://github.com/ecomfe/vue-echarts) et le rendu SVG par défaut. Le [ticket Web #12](https://github.com/MistyDream/beehive_vault_web/issues/12) introduit `echarts`, `vue-echarts` et le premier composant de courbe réutilisable. Les autres types de graphiques seront introduits selon les besoins.

- Isoler la configuration ECharts dans une primitive Vue du design system, conformément à l’[ADR-0004](0004-organize-components-by-responsibility.md). Le composant métier garde la responsabilité des requêtes, de la période et de la sélection. Son interface avec la primitive expose les données à tracer et la sélection, sans transmettre une configuration ECharts complète.
- Charger la primitive à la demande sur les pages concernées. Utiliser les [imports modulaires](https://echarts.apache.org/handbook/en/basics/import/) depuis `echarts/core`, enregistrer `LineChart`, `SVGRenderer` et les seuls composants nécessaires. Sélectionner explicitement le moteur `svg` à l’initialisation. Préserver le chargement direct de la page sous Nuxt et le redimensionnement du conteneur.
- Utiliser les tokens du thème actif pour les tracés, axes, sélections et infobulles. Réagir aux changements de thème sans perdre la date sélectionnée. Localiser les libellés, dates et montants.
- Préserver les chaînes décimales de l’API selon l’[ADR-0002](0002-preserve-decimal-strings.md). Calculer la géométrie à précision exacte avant de convertir uniquement les coordonnées bornées en nombres JavaScript. Retrouver les montants par la date ou l’index du point source pour les infobulles, le récapitulatif et le tableau. Ne jamais déduire une valeur financière d’une coordonnée.
- Fournir un résumé et une alternative complète selon les [règles d’accessibilité](../cross-cutting-rules.md). Pilotage au clavier et au toucher, consultation sans survol et focus visible restent à la charge de l’application.

## Conséquences

La même intégration peut servir à de futurs graphiques. Elle ajoute deux dépendances à maintenir. La vérification inclut le chargement à la demande, le rendu SVG, les deux thèmes et l’accès aux données indépendamment du graphique. Les maquettes HTML autonomes restent des références visuelles hors ligne.

## Alternatives considérées

Le SVG développé sur mesure reste adapté au Sankey existant. L’étendre à chaque nouvelle vue demanderait de maintenir les axes et interactions communs. Chart.js privilégie le rendu Canvas. Unovis permet une composition fine, avec davantage d’assemblage pour les interactions envisagées. ECharts réunit un rendu SVG, des imports modulaires et plusieurs familles de graphiques. Highcharts et Nuxt Charts restent écartés du nouveau socle.

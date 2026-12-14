# Vérification de l’accessibilité des parcours du MVP

Le 13 décembre 2026, [WEB-26](https://github.com/MistyDream/beehive_vault_web/issues/26) porte sur les écrans intégrés à partir de la révision Web `9e02d8f9d0b6ce7c69d2407a81d7f4c000d0013b`, avec les corrections de cette PR. Les contrats API comparés sont `api.md` et `client-contracts.md` à la révision `22abf93a8bbe29df2b1dc99e5adc9316dbd9d41f`. La cible est celle des [règles transversales](cross-cutting-rules.md#accessibilité) et des [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/).

**Résultats locaux.** Reprise sur `d24f3a739d20177f9797121e913d75cb8dfb4a73` avec les corrections ci-dessous. Nuxt 3.19.0, Vitest 4.1.11 et Happy DOM 20.12.0. Les 432 tests des 59 fichiers passent. Relancer avec `yarn test`. Les tests de parcours montent l’application, simulent des événements et utilisent des réponses HTTP synthétiques dans le processus Nuxt. Certains tests de formulaire injectent directement une erreur typée. Le contrôle de style compile des composants avec Vue et Tailwind. Prettier, ESLint et la compilation Nuxt réussissent. La compilation hors réseau signale que Manrope n’a pas pu être récupérée.

**Navigateur et lecteur d’écran.** Aucun utilisé au codage. Les mentions **OK** concernent uniquement les assertions décrites. Après le [premier relevé du testeur](#mesures-du-testeur-sur-la-pr), les mesures sur les écrans corrigés et les essais humains sont **à faire**. Aucune conclusion de conformité ne découle de ces tests.

## Rejeu et preuves par écran

Utiliser deux foyers fictifs `Personal` et `Other`, en EUR, fuseau `Europe/Paris`. Garder le second vide. Dans le premier, reprendre les données du [parcours de référence](../test/e2e/journey.mjs) avec `Checking` et `Savings` au 31 juillet 2025, puis les opérations d’août. Effectuer les suppressions après la lecture du rapport. Pour les états transitoires, retarder la réponse de la requête concernée, la faire échouer puis la laisser réussir. Les liens ci-dessous donnent les jeux d’essai et les assertions.

### Changement de foyer et accueil

- **OK · 2.4.1, 2.4.2, 2.4.3.** Vérifier [le lien d’évitement et sa cible](../test/nuxt/default-layout.spec.ts). Depuis la barre latérale ou « Plus », changer de foyer. Le document n’avait pas de titre spécifique et l’accueil ne reprenait pas le focus. Les [tests de navigation](../test/nuxt/responsive.spec.ts) vérifient le titre localisé et le focus sur le titre principal de la sélection puis de l’accueil. Les retours avec ancre des deux vues de patrimoine gardent leur cible. Les titres d’onglets évitent les noms de comptes, les libellés bancaires et les noms de fichiers.
- **OK · 2.1.1, 2.4.3, 4.1.2.** Sur ordinateur, ouvrir le menu du foyer par Flèche bas, appuyer sur Fin puis immédiatement sur Échap. Répéter avec Tab et Maj + Tab. Le menu sans nom pouvait ignorer la fermeture pendant l’animation. Il porte le nom du foyer, attend son positionnement avant de cibler la première action et devient inerte à la fermeture. Le test `names the household menu and supports Escape and Tab during opening` vérifie le passage par le déclencheur et l’absence d’annulation des deux tabulations. Le déplacement natif vers le contrôle suivant ou précédent reste à vérifier en navigateur. Sur mobile, fermer « Plus » avec Échap, y compris après élargissement.
- **OK · 4.1.3.** Partir d’une liste de foyers vide et créer `Personal`. La confirmation était envoyée avant le montage de la zone d’annonce. Le test `announces the first household creation across the layout change` vérifie que la même zone polie reste montée et contient « Le foyer a été créé. » après activation du foyer. Répéter avec un foyer supplémentaire lors de l’écoute.
- **OK · 3.3.1, 4.1.3.** [Attente, erreur, reprise et liste vide](../test/nuxt/active-household-gate.spec.ts) menant à la création. Simuler un rejet du fuseau lors de la [création](../test/nuxt/household-creation-form.spec.ts). Le champ signalé retrouve désormais le focus après réactivation.
- **OK · 2.4.4.** Sur un [mois vide](../test/nuxt/current-month-summary.spec.ts), les deux liens « 0,00 € » étaient indiscernables hors contexte. Chaque lien contient désormais aussi la nature du flux. [L’accueil](../test/nuxt/overview-page.spec.ts) expose l’attente et une alerte avec reprise en cas de panne.

### Comptes et rapprochements

- **OK · 2.1.1, 2.4.3.** Retarder le catalogue des établissements sur la fiche puis sur la création. Ouvrir le menu du foyer par Flèche bas et laisser arriver les données. Le titre captait le focus du menu. Il ne le prend désormais que si aucun contrôle n’a le focus. Les [tests de navigation](../test/nuxt/responsive.spec.ts) vérifient que l’action reste ciblée et qu’Échap rend le focus au déclencheur sur les deux pages.
- **OK · 2.4.3, 3.3.1, 3.3.3.** Valider la [création](../test/nuxt/account-form.spec.ts) sans nom ni solde, puis un [rapprochement](../test/nuxt/account-balance-form.spec.ts) sans montant ni date. Seul le premier champ recevait le focus. Le résumé le reçoit désormais et chaque lien rejoint le champ correspondant, avec son message local. Corriger le solde et soumettre à nouveau pour vérifier le focus direct sur le nom. En [modification](../test/nuxt/account-edit-form.spec.ts), renvoyer deux erreurs de validation sur l’établissement puis le nom et vérifier les liens dans l’ordre du formulaire après réactivation.
- **OK · 1.3.1, 3.3.2, 4.1.3.** Ouvrir les [comptes actifs et archivés](../test/nuxt/accounts-page.spec.ts) dans les deux foyers. Vérifier messages vides distincts, attente puis erreur avec reprise. Dans la création et le dialogue de solde, effacer la date et valider. La date était exigée à la soumission sans être indiquée comme obligatoire. Le champ natif expose maintenant cet état et le libellé affiche le même repère que les autres champs requis.
- **OK · 2.4.3, 3.3.1, 3.3.3.** Simuler `422 validation_error` sur `#/balanceDate` à la [création](../test/nuxt/account-form.spec.ts), puis sur `#/institutionId` en [modification](../test/nuxt/account-edit-form.spec.ts). La tentative de focus précédait la réactivation. Les tests observent maintenant le champ actif et son état au moment du focus.
- **OK · 2.4.3, 4.1.2.** Ouvrir « Mettre à jour le solde », saisir `-9876543,12`, annuler et retrouver le déclencheur. Ajouter un solde postérieur au premier, puis corriger le plus ancien avec une date déjà utilisée. Vérifier [la conservation de la saisie et le message local](../test/nuxt/account-balance-form.spec.ts), puis [le retour du focus après correction ou annulation de l’archivage](../test/nuxt/account-detail-page.spec.ts).

### Transactions et transferts

Preuves dans [les tests de saisie, de consultation et de suppression](../test/nuxt/transactions-browsing.spec.ts).

- **OK · 1.3.1, 3.3.1, 3.3.2, 4.1.3.** Comparer liste vide et recherche infructueuse. Retarder la liste, provoquer une erreur et réessayer avec les filtres conservés. Soumettre une opération incomplète, suivre le lien du résumé vers le libellé, puis changer de nature. Vérifier le texte du type de mouvement et son erreur associée.
- **OK · 3.3.1, 3.3.2.** Choisir « Transfert », saisir `120,1250`, sélectionner deux fois le même compte, puis corriger la destination et simuler le rejet de son libellé. Les dates modifiables de l’opération et des deux mouvements sont désormais marquées obligatoires. Les bornes de filtre restent facultatives.
- **OK · 2.1.1, 2.4.3, 3.3.4, 4.1.2, 4.1.3.** Pour chaque type, ouvrir « Supprimer », vérifier le nom du dialogue et la description des conséquences. Annuler puis recommencer avec Échap. Le focus revient à l’action sans écriture. Confirmer, retarder la réponse puis provoquer une panne. Le bouton désactivé était seul à indiquer l’attente et le focus ne rejoignait pas l’erreur. Une zone de statut annonce la suppression et l’alerte reçoit le focus en cas d’échec. Réessayer et retrouver la liste filtrée après succès.

### Import CSV

Utiliser ce fichier UTF-8 sans modifier ses octets entre deux passages.

```csv
Booking;Description;Amount
10/08/2025;Store;-12,50
11/08/2025;Market;-20,00
12/08/2025;Invalid;0
```

1. Depuis `Checking`, choisir le fichier, le point-virgule, les dates jour/mois/année et la virgule décimale. Associer deux fois la même colonne, suivre le lien du résumé puis corriger. Lire les deux lignes valides et le rejet de la ligne 4. Sélectionner la ligne 2 et filtrer sur « Sélectionnées ». Désélectionner puis resélectionner après retrait du filtre.
2. Continuer sans classification, suivre le lien vers la ligne, choisir « Dépense » puis « Paiement ». Vérifier le récapitulatif et confirmer la ligne 2 seule. Attendre une nouvelle ligne et aucun doublon.
3. Reprendre le même relevé sur le même compte, sélectionner et classer les deux lignes valides, puis confirmer. Attendre une ligne importée et un doublon. Reconfirmer à l’identique pour obtenir deux doublons et aucune nouvelle ligne. Vérifier le statut détaillé de chaque ligne.

- **OK · 2.4.3, 3.3.1, 3.3.4, 4.1.2.** [Aperçu et confirmation](../test/nuxt/csv-preview.spec.ts) couvrent aussi fichier sans données, absence de compte actif, lignes masquées, pagination, réponse perdue et reprise. Les boutons exposent le numéro, le libellé et l’état de sélection. Le focus suit les titres d’étape et les liens d’erreur.
- **OK · 4.1.3.** Le bilan était inséré déjà rempli, avec un risque d’annonce manquée. Le test `announces pending, mixed and duplicate results in existing live regions` vérifie le compte de sélection, l’attente et le remplissage de la même zone atomique préparée dès la confirmation. Il contrôle aussi le focus sur « Résultat » et la notification polie.
- **OK · 2.5.8, 4.1.2.** Après confirmation, inspecter la fermeture de la notification. Le bouton de 20 px nommé « Close toast » a maintenant un nom traduit et des classes de 44 × 44 px. La cible du projet dépasse le minimum AA de 24 px, qui admet des exceptions. La géométrie effective reste à mesurer.
- **OK · 2.4.3, 2.4.7.** Reconfirmer avant la disparition de la première notification. Son bouton restait accessible avec une opacité nulle. La pile reste dépliée. Le test `shows stacked toast actions` charge les styles de vue-sonner et du composant, cible les deux boutons et vérifie leur opacité. Après deux confirmations supplémentaires puis une fermeture, il contrôle que les notifications hors limite ou en cours de retrait ont `visibility: hidden`. Vérifier en navigateur que Tab saute ces notifications et que chaque contour reste visible.
- **Non applicable** au retour du focus après fermeture d’un dialogue de confirmation (2.4.3). La confirmation CSV constitue une étape de page. Le sélecteur de fichiers natif et l’absence de piège au clavier sur tout le parcours (2.1.2) restent à essayer.

### Rapport mensuel et patrimoine

- **OK · 1.1.1, 1.3.1, 2.1.1, 2.4.3.** [Rapport mensuel](../test/nuxt/monthly-report.spec.ts) d’août 2025. Ouvrir le sélecteur de mois et fermer avec Échap. Comparer les liens du Sankey aux listes par nature, catégorie, montant et destination. Le SVG décoratif est masqué et la légende décrit la répartition. Consulter une source puis revenir après réduction de largeur. Tester aussi la panne et la reprise sur la même période. **Non applicable** au mois vide pour les liens du graphique absent. Les totaux et l’explication du vide restent contrôlés.
- **OK · 1.1.1, 1.3.1, 4.1.2, 4.1.3.** [Historique](../test/nuxt/net-worth-history.spec.ts) sur six mois puis sept jours. Parcourir une valeur négative, une date inconnue et un zéro. Le curseur nommé expose la date, la synthèse polie varie et le tableau nommé contient les en-têtes et toutes les dates. Essayer aussi une série vide, l’attente, une erreur puis la reprise.
- **OK · 2.4.3, 4.1.2, 4.1.3.** [Répartition par établissement](../test/nuxt/net-worth-by-institution.spec.ts). Déplier un groupe, comparer son état à la liste reliée, ouvrir le prêt et revenir. Vérifier le retour sur le lien, le groupe ou le titre si la source disparaît. Essayer un foyer sans compte actif et une panne du catalogue. **Non applicable** pour une alternative graphique, cette page présente directement les groupes et leurs comptes.

## Contrastes et repères visuels locaux

[Le test de contraste](../test/nuxt/contrast.spec.ts) lit les triplets RVB de [la feuille de thème](../src/assets/css/main.css), compose les fonds translucides puis calcule le rapport des luminances relatives majorées de 0,05. Les seuils s’appliquent avant arrondi. Les valeurs suivantes sont données dans l’ordre **clair / sombre**, pour 1. Les [tests de styles compilés](../test/nuxt/responsive.spec.ts) vérifient aussi des usages des couleurs dans les composants.

- **OK · 1.4.3, texte normal ≥ 4,5.** Sur le fond de page, texte principal 13,03 / 14,58 et texte secondaire 4,89 / 8,45. Le petit texte doré des comptes passe de 3,57 à 5,47 en clair, avec 9,24 en sombre. Survoler les liens du rapport et des archives. Le soulignement remplace l’éclaircissement insuffisant. La navigation active sur fond latéral sélectionné reste à 5,19 / 6,88.
- **OK · 1.4.3.** Ouvrir la suppression. Le libellé sur fond danger passe de 2,56 à 6,07 en sombre et reste à 6,41 en clair. Au survol sur carte, 5,23 / 5,21. Sur les fonds teintés à 10 % des erreurs et des badges CSV, rouge 5,23 / 5,02 et vert 4,92 / 6,26.
- **OK · 1.4.3.** Sélectionner une date incomplète dans l’historique. Le texte secondaire sur la ligne teintée à 20 % passe de 4,21 à 4,82 en sombre et reste à 4,62 en clair. Retarder le chargement. Seul le squelette décoratif pulse désormais, le message conserve son opacité.
- **OK · 1.4.11, 2.4.7.** Parcourir au clavier boutons, dates et lignes de comptes. Sur carte, le doré de focus passe de 2,03 à 5,91 en clair et vaut 8,22 en sombre. La bordure de date passe de 1,86 / 1,95 à 5,28 / 6,57. Seuil de 3 pour les repères nécessaires. Les titres et résumés ciblés retrouvent un contour. Le survol d’un bouton principal ou destructif ne remplace plus son anneau par une ombre.
- **OK · 1.4.1.** Comparer la navigation active, le mois choisi, la période et la date courante du tableau sans couleur. Un soulignement complète les changements de teinte.

## Mesures du testeur sur la PR

**Échec initial · WCAG 1.4.3.** Sur `d24f3a7` avec l’API `22abf93`, le scénario `accessibility` signale 13 couples écran et thème pour `color-contrast`. Le relevé fournit les sélecteurs, sans rapports chiffrés, instant de mesure ni version du navigateur. Les fondus reproduits dans les styles peuvent expliquer ces écarts même lorsque les couleurs finales passent le seuil. Pour le rejeu, utiliser les données synthétiques ci-dessus et contrôler chaque cible dès son apparition puis après stabilisation.

| Écran et thèmes signalés             | Rejeu et cibles                                                                                                                       | Correction et régression locale                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Rapprochement, clair et sombre       | Depuis les comptes, ouvrir `Checking` puis « Mettre à jour le solde ». Lire la fiche, le titre, les aides, les champs et les boutons. | Page et dialogue opaques à l’ouverture.                                             |
| Solde enregistré, clair et sombre    | Valider un solde à une date plus récente. Observer le titre de la notification en clair et les dernières aides du dialogue en sombre. | Fin du dialogue sans fondu et notification sans transition d’opacité.               |
| Suppression, clair et sombre         | Ouvrir `Store` puis « Supprimer ». Contrôler le lien de retour, le titre, les actions et les détails de l’opération.                  | Page et dialogue opaques.                                                           |
| Détail du transfert, clair et sombre | Ouvrir le transfert de `Checking` à `Savings`. Lire les deux mouvements, y compris les montants signés.                               | Page opaque dès la navigation.                                                      |
| Aperçu CSV, clair                    | Sélectionner la ligne 2 puis « Dépense ». Observer `#csv-effect-2` dès son activation.                                                | Bordure discontinue pendant la désactivation, texte opaque avant et après le choix. |
| Résultat CSV, clair                  | Confirmer la ligne 2 et lire immédiatement le titre de la notification.                                                               | Notification sans transition d’opacité.                                             |
| Chargement, clair et sombre          | Retarder l’historique de patrimoine. Lire le lien de retour et, en clair, la description et la période active.                        | Page opaque pendant l’attente.                                                      |
| Erreur et reprise, clair             | Faire échouer cette requête puis réessayer. Vérifier la description sous le titre.                                                    | Page opaque pendant l’erreur et la reprise.                                         |

**OK local · 1.4.3.** Les [tests de styles](../test/nuxt/responsive.spec.ts) appliquent les classes de début d’entrée et de fin de sortie à la page de compte et à son dialogue à 390 et 1 440 px. Leur opacité passait à zéro. Elle reste à 1, seul le voile derrière le dialogue apparaît progressivement. Le test du champ « Effet » vérifie le passage de désactivé à actif sans le fondu depuis 60 %. Le [test des notifications empilées](../test/nuxt/csv-preview.spec.ts) vérifie que la transition de 400 ms de Sonner ne porte plus sur l’opacité. Les couleurs de thème donnent 4,94 / 6,29 pour le sélecteur désactivé, 13,03 / 14,58 une fois actif et 14,09 / 12,98 pour le titre sur fond de carte. Happy DOM ne mesure ni les images intermédiaires ni le rendu derrière le voile.

**À refaire** avec le scénario `accessibility` sur la révision approuvée. Pour chaque écran ci-dessus, publier séparément le SHA, le navigateur et sa version, le système, le thème, les dimensions CSS, le zoom, l’état, l’interaction, le critère, la valeur observée et le verdict. Joindre la capture ou le relevé pour chaque écart. Marquer explicitement les cas non exécutés et justifier chaque cas non applicable.

Reprendre les états nominaux, vides, en attente et en erreur dans les deux thèmes, sur ordinateur puis en disposition mobile. Contrôler les couleurs effectives, y compris transparences, survol, sélection, focus et erreur. Mesurer les cibles et vérifier que le focus ne disparaît ni sous la barre fixe ni derrière une notification (2.4.11). Reprendre le [protocole responsive](responsive-verification.md) à 320 px et à 200 % (1.4.4, 1.4.10). Noter la police effectivement chargée.

## Essais humains

**À faire** sur chaque écran, une fois au clavier seul puis avec lecteur d’écran, par exemple NVDA avec Firefox ou VoiceOver avec Safari. Consigner les versions du lecteur et du navigateur, les réglages, les touches, l’élément ciblé et les mots réellement entendus pour chaque étape.

1. Suivre le lien d’évitement. Parcourir les actions dans les deux sens avec Tab et Maj + Tab, activer avec Entrée ou Espace et changer les radios et le curseur aux flèches. Vérifier l’ordre, la visibilité et l’absence de piège (2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.4.11).
2. Dans chaque dialogue, contrôler le nom, l’entrée et le confinement du focus. Tester annulation, Échap quand la fermeture est permise et retour au déclencheur. Sur succès avec navigation, vérifier le nouveau contexte (2.4.3, 4.1.2).
3. Écouter les noms, l’état requis, les erreurs, les résultats et les notifications. Relever les annonces absentes, interrompues ou répétées, surtout à la confirmation CSV. Lire les deux rapports sans survol ni accès visuel aux tracés, en utilisant les en-têtes et les liens des sources (1.1.1, 1.3.1, 3.3.1, 4.1.2, 4.1.3).

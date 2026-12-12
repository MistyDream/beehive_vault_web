# Transactions

- Statut : conception fonctionnelle validée provisoirement
- Dernière mise à jour le 12 décembre 2026
- Liste, détail, formulaires et suppression : structure validée provisoirement

## Wireframes de référence

- [liste des transactions](wireframes/transactions.html) ;
- [détail d'une transaction ou d'un transfert](wireframes/transaction-detail.html) ;
- [création et modification](wireframes/transaction-form.html) ;
- [confirmation de suppression](wireframes/transaction-delete-dialog.html).

Ces wireframes couvrent les formats ordinateur et mobile. Ils fixent la hiérarchie des parcours principaux sans constituer une spécification au pixel près. Les espacements, la densité et les détails visuels seront ajustés pendant l'implémentation réelle.

## Rôle

La page Transactions sert à consulter et maintenir les mouvements du foyer. Elle ne remplace pas le rapport mensuel : elle privilégie la recherche, les filtres et les opérations de gestion plutôt que l'analyse d'une période.

Elle répond principalement à trois besoins :

1. retrouver un mouvement récent ou précis ;
2. comprendre son effet et son rattachement ;
3. créer, corriger ou supprimer une transaction sans perdre le contexte de consultation.

## Liste

### Périmètre par défaut

Une ouverture directe depuis la navigation principale affiche toutes les transactions du foyer, des plus récentes aux plus anciennes, sans imposer le mois courant.

Une arrivée depuis un autre écran conserve son contexte :

- depuis un compte, le filtre du compte est actif ;
- depuis un rapport mensuel, les bornes du mois sont actives ;
- depuis une catégorie du rapport, la période, la nature et la catégorie sont actives.

Les filtres sont représentés dans l'URL. Le retour depuis un détail ou un formulaire doit restaurer les filtres, la pagination déjà chargée et, lorsque possible, la position de défilement.

### Organisation

Les transactions sont regroupées par date de comptabilisation. Les groupes et leurs lignes suivent le tri stable fourni par l'API, du mouvement le plus récent au plus ancien.

Chaque ligne affiche uniquement :

- une petite icône de catégorie ou une icône neutre ;
- le libellé ;
- la catégorie et le compte pour un revenu ou une dépense ;
- les comptes source et destination pour un transfert ;
- le montant exprimé comme un effet économique compréhensible ;
- la nature en libellé secondaire lorsque le contexte le nécessite.

Une catégorie absente est nommée explicitement « Non catégorisé ». La note et l'origine manuelle ou importée restent sur la page de détail, sauf lorsqu'elles justifient une intervention visible.

Les icônes aident au parcours visuel sans porter seules la signification. Une catégorie sans icône stable utilise un pictogramme neutre. Leur modèle définitif dépendra de la conception du référentiel des catégories.

### Montants

- un revenu nominal est présenté comme une entrée ;
- une dépense nominale est présentée comme une sortie ;
- un transfert affiche son montant nominal sans couleur positive ou négative ;
- un remboursement ou une correction conserve son effet inverse sans changer artificiellement de nature ;
- les comptes de dette ne doivent jamais obliger le navigateur à reconstruire les règles comptables internes de l'API.

L'affichage associe toujours le signe, le libellé de nature et le contexte du compte. La couleur seule ne distingue jamais une entrée d'une sortie.

### Pagination

La première requête charge 50 mouvements. Une action « Afficher plus » ajoute la page suivante à la liste existante afin de préserver les groupes par date et la continuité de lecture.

La V1 n'affiche ni nombre total de résultats ni numéros de page. Elle n'introduit pas de défilement infini : le chargement reste déclenché explicitement par l'utilisateur.

## Filtres

La V1 expose uniquement :

- la recherche par libellé ou note ;
- la période ;
- le compte ;
- la nature : revenu, dépense ou transfert ;
- la catégorie, avec « Non catégorisé ».

Le filtre de période propose toutes les dates par défaut, le mois courant, le mois précédent et une période personnalisée. Une période reçue depuis un rapport peut afficher directement le mois correspondant.

Le filtre technique de source reste absent tant que l'import et la synchronisation ne créent pas de besoin utilisateur. La catégorie sélectionnée doit rester compatible avec la nature du mouvement.

Sur ordinateur, la recherche et les filtres forment une barre compacte. Sur mobile, la recherche reste visible et un bouton « Filtres » ouvre un panneau dédié. Les filtres actifs sont annoncés, visibles et supprimables individuellement.

## Détail

Le MVP utilise une page dédiée pour les transactions et les transferts. Cette structure commune aux formats ordinateur et mobile facilite les liens directs et laisse suffisamment d'espace aux deux mouvements d'un transfert.

### Revenu ou dépense

La page présente :

1. le libellé, la catégorie et la nature ;
2. le montant et son effet ;
3. la date ;
4. le compte, avec un lien vers celui-ci ;
5. l'origine ;
6. la note éventuelle ;
7. les actions de modification et de suppression.

### Transfert

Le transfert est consulté comme une seule opération. La page présente son montant nominal puis les deux mouvements avec, pour chacun :

- son rôle source ou destination ;
- son compte ;
- son montant signé sur le compte ;
- sa date ;
- son libellé ;
- sa note éventuelle.

L'utilisateur ne consulte, ne modifie et ne supprime jamais l'un des deux mouvements comme une transaction autonome.

## Création et modification

« Ajouter une transaction » apparaît uniquement dans l'en-tête de la page Transactions. Il ouvre une page dédiée et ne devient pas une action globale de la vue d'ensemble.

Le premier contrôle choisit entre dépense, revenu et transfert. La dépense est sélectionnée par défaut. Le même écran sert à la création et à la modification, avec un titre et une action finale adaptés.

### Revenu ou dépense

La [maquette interactive](wireframes/transaction-form.html) présente les parcours de création et de modification sur ordinateur et mobile. [Web #5](https://github.com/MistyDream/beehive_vault_web/issues/5) couvre uniquement les revenus et les dépenses. Les transferts et la suppression relèvent de [Web #6](https://github.com/MistyDream/beehive_vault_web/issues/6).

#### Type de mouvement

Après le choix de la nature, deux boutons radio permettent de préciser le sens du mouvement. Ils reprennent les termes de [l’import CSV](csv-import.md#décisions-de-référence-et-validation).

| Nature  | Type de mouvement   | `effect`   | Effet sur le rapport mensuel |
| ------- | ------------------- | ---------- | ---------------------------- |
| Dépense | Paiement            | `standard` | Augmente les dépenses        |
| Dépense | Remboursement reçu  | `reversal` | Réduit les dépenses          |
| Revenu  | Revenu reçu         | `standard` | Augmente les revenus         |
| Revenu  | Remboursement versé | `reversal` | Réduit les revenus           |

Par exemple, pour un achat de 80 € remboursé à hauteur de 20 €, saisir une dépense de 20 € et choisir « Remboursement reçu ». Les dépenses du mois du remboursement diminuent de 20 €. Pour rendre un trop-perçu de salaire, choisir « Revenu » puis « Remboursement versé ».

- À la création, « Dépense » et « Paiement » sont présélectionnés.
- À la modification, reprendre la nature et l’effet enregistrés, y compris pour un remboursement. Modifier la note seule conserve l’effet.
- Après un changement de nature, effacer le choix du mouvement, demander une nouvelle sélection avant l’enregistrement et remettre toute catégorie incompatible à « Non catégorisé ». Conserver le compte, le montant, la date, le libellé et la note. Changer uniquement le type de mouvement conserve aussi la catégorie.
- Afficher les deux choix côte à côte lorsque la largeur le permet et les empiler sur mobile. Le groupe porte le nom « Type de mouvement ». Le clavier permet de passer d’une option à l’autre avec les flèches. Une phrase sous les choix explique l’effet sélectionné et les technologies d’assistance annoncent sa mise à jour.

#### Saisie et enregistrement

Le formulaire propose ensuite le compte, le montant, la date de comptabilisation, le libellé, la catégorie facultative et la note facultative. À la création, seuls les comptes actifs sont proposés. Une création ouverte depuis un compte le présélectionne. Initialiser la date dans le fuseau du foyer et afficher sa devise en lecture seule. Filtrer les catégories selon la nature du mouvement.

Saisir un montant strictement positif, même pour un remboursement. Pour une dépense remboursée de 20,50 €, transmettre `nature: "expense"`, `amount: "20.50"` et `effect: "reversal"`. Préserver jusqu’à quatre décimales sans conversion en nombre flottant. L’API détermine les signes de `economicAmount` et de `accountAmount`, y compris pour un compte de dette.

La création utilise `POST /v1/households/{household_id}/transactions`. La modification utilise `PATCH /v1/households/{household_id}/transactions/{transaction_id}`. En cas de rejet, conserver la saisie et le choix du mouvement, puis associer les erreurs aux champs concernés. Après une réussite, actualiser la liste et le détail et restaurer les filtres au retour à la liste.

### Transfert

Le formulaire contient :

- le montant nominal strictement positif et la devise du foyer ;
- le compte, la date, le libellé et la note facultative du mouvement source ;
- le compte, la date, le libellé et la note facultative du mouvement destination.

Les comptes doivent être différents. La création, la modification et la suppression passent toujours par les routes atomiques du transfert.

En modification, une transaction ordinaire ne peut pas devenir un transfert et inversement.

## Suppression

La suppression est individuelle et utilise un dialogue simple. Elle ne demande ni saisie de confirmation ni deuxième avertissement.

Pour un revenu ou une dépense, le dialogue indique « Cette transaction sera retirée des rapports concernés. Le solde actuel ne peut changer que si la transaction est postérieure à la date du dernier rapprochement. »

Le dernier rapprochement couvre toute la journée. La suppression d’une transaction datée de ce jour ou d’un jour antérieur laisse donc le solde actuel inchangé. Seules les transactions des jours suivants interviennent dans le calcul du solde par l’API. Le client ne recalcule aucun montant.

Pour un transfert, le dialogue rappelle que les deux mouvements seront supprimés ensemble.

L'API réalise une suppression logique, mais aucune restauration n'est exposée dans la V1. L'interface présente donc l'action comme non annulable. Les actions en masse sont exclues.

## Transactions importées

Le [parcours d’import CSV](csv-import.md) est une référence de conception validée le 11 novembre 2026, avec vocabulaire du type de mouvement clarifié à la demande ; il n’est pas implémenté dans le client Web. Le contrat API prévoit :

- le compte, la date, le libellé et le montant bancaires resteront en lecture seule ;
- la nature, la catégorie et la note resteront modifiables ;
- l'origine importée deviendra visible lorsqu'elle explique ces restrictions.

## États

| Situation             | Comportement attendu                                                                         |
| --------------------- | -------------------------------------------------------------------------------------------- |
| Chargement initial    | Conserver la forme de la barre de filtres et de plusieurs groupes datés avec des squelettes. |
| Chargement suivant    | Conserver la liste visible et placer l'attente près de « Afficher plus ».                    |
| Aucun mouvement       | Expliquer le premier mouvement et proposer uniquement « Ajouter une transaction ».           |
| Aucun résultat filtré | Conserver les filtres, expliquer l'absence de résultat et proposer de les effacer.           |
| Échec de la liste     | Afficher l'erreur et « Réessayer » sans perdre les filtres.                                  |
| Mutation réussie      | Actualiser les données concernées et afficher une notification discrète.                     |
| Mutation échouée      | Conserver le formulaire ou le dialogue et relier les Problem Details aux champs concernés.   |
| Changement de foyer   | Ne jamais conserver ni révéler les transactions du foyer précédent.                          |

## Responsive et accessibilité

- conserver le même ordre de lecture et les mêmes informations essentielles sur ordinateur et mobile ;
- réduire les espacements avant de réduire la taille du texte ;
- conserver des lignes compactes et des cibles tactiles d'au moins 44 par 44 pixels ;
- utiliser des titres de groupes datés sémantiques ;
- fournir à chaque ligne un nom accessible comprenant le libellé, le montant et le compte ;
- ne pas utiliser la couleur, l'icône ou le signe comme seule explication de la nature ;
- annoncer le nombre de filtres actifs et les résultats actualisés ;
- placer le focus sur le titre après navigation et dans le dialogue après son ouverture ;
- restituer le focus à l'action d'origine après la fermeture d'un dialogue.

## Contrat API disponible

La collection utilise une enveloppe `items`, `page`, `limit` et `total`. Le Web détermine si une page suivante existe avec ces valeurs ; aucun `hasMore` redondant n'est nécessaire. Le total compte les opérations logiques après application des filtres, un transfert ne comptant qu'une fois.

Chaque élément possède `operationType` égal à `transaction` ou `transfer`. Une transaction ordinaire incorpore des résumés compacts de son compte et de sa catégorie actuelle, même lorsqu'ils sont archivés. Un transfert incorpore ses deux mouvements et leurs comptes ; la date source constitue sa date canonique de classement.

Les réponses distinguent :

- `amount`, montant nominal strictement positif ;
- `effect`, égal à `standard` ou `reversal` ;
- `economicAmount`, effet signé sur le patrimoine ;
- `accountAmount`, montant signé appliqué au compte.

À la création, le montant nominal et l’effet sont obligatoires. En modification, chacun conserve sa valeur si le champ correspondant est omis. L’API dérive les signes propres au type de compte. Un transfert conserve un montant nominal positif et reste économiquement neutre.

Les montants utilisent des chaînes décimales avec au maximum quatre chiffres après le séparateur. Le contrat ne reçoit pas de métadonnée d'icône pendant le MVP : chaque catégorie possède un pictogramme neutre de repli côté client.

Les Problem Details RFC 9457 déjà disponibles relient les erreurs aux formulaires. Les filtres actuels, les routes de détail et le cycle atomique des transferts restent conservés.

## Suite

Le contrat API nécessaire à ce parcours est disponible. La liste et le détail sont disponibles depuis [Web #4](https://github.com/MistyDream/beehive_vault_web/issues/4). Les règles et wireframes restent provisoires jusqu'à leur validation en usage réel.
